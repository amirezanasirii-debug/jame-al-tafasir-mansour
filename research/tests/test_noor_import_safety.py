import contextlib
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("corpus_importer", Path(__file__).resolve().parents[1] / "scripts/import-noor-corpus.py")
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class ImportSafety(unittest.TestCase):
    def test_bad_json_is_preserved(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d)/"1.json"; p.write_bytes(b'{damaged')
            with self.assertRaises(ValueError): m.load_verse(p, 1, 1)
            self.assertEqual(p.read_bytes(), b'{damaged')

    def test_wrong_address_is_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"1.json"
            p.write_text(json.dumps({"format":"mansour-noor-verse-v1","surah":2,"verse":1,"categories":{}}))
            before=p.read_bytes()
            with self.assertRaises(ValueError): m.load_verse(p,1,1)
            self.assertEqual(p.read_bytes(),before)

    def test_dry_run_never_calls_network_or_writes(self):
        with patch.object(m,'noor_tool',side_effect=AssertionError('network')), patch.object(m,'write_json',side_effect=AssertionError('write')), patch('sys.argv',['importer','--all','--dry-run','--kinds',*m.KINDS]), contextlib.redirect_stdout(io.StringIO()) as output:
            m.main()
        report=json.loads(output.getvalue())
        self.assertEqual(report['examinedVerses'],6236)
        self.assertEqual(report['networkRequests'],0)
        self.assertEqual(report['fileWrites'],0)
        self.assertGreater(report['plannedVerses'],0)

    def test_atomic_write_failure_keeps_original(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'data.json';p.write_bytes(b'{"original":true}')
            with patch.object(m.os,'replace',side_effect=OSError('simulated disk failure')):
                with self.assertRaises(OSError):m.write_json(p,{'replacement':True})
            self.assertEqual(p.read_bytes(),b'{"original":true}')

    def test_failed_refresh_retains_existing_text_and_records_rejection(self):
        with tempfile.TemporaryDirectory() as d:
            out=Path(d);p=out/'1/1.json';p.parent.mkdir()
            old={'kind':'translations','received':1,'expected':2,'complete':False,'items':[{'Text':'كِتاب یحیی'}],'pages':[]}
            p.write_text(json.dumps({'format':'mansour-noor-verse-v1','surah':1,'verse':1,'categories':{'translations':old}}),encoding='utf-8');before=p.read_bytes()
            bad={'received':0,'expected':None,'complete':False,'items':[],'pages':[],'error':{'httpStatus':None}}
            with patch.object(m,'OUT',out),patch.object(m,'noor_tool',return_value=object()),patch.object(m,'import_surah_index'),patch.object(m,'fetch_category',return_value=bad),patch('sys.argv',['importer','--surah','1','--verse-end','1','--kinds','translations']),contextlib.redirect_stdout(io.StringIO()):
                with self.assertRaises(SystemExit):m.main()
            self.assertEqual(p.read_bytes(),before)
            self.assertEqual(len(list((out/'rejected').rglob('*.json'))),1)
            self.assertEqual(json.loads((out/'manifest.json').read_text())['counts']['translations']['items'],1)

    def test_complete_refresh_cannot_remove_or_rewrite_old_records(self):
        previous={'received':1,'complete':False,'items':[{'Text':'original'}]}
        replacement={'received':1,'complete':True,'items':[{'Text':'changed'}]}
        self.assertTrue(m.keep_existing_section(previous,replacement))
        replacement['items']=[{'Text':'original'},{'Text':'added'}]
        self.assertFalse(m.keep_existing_section(previous,replacement))

    def test_existing_null_document_is_not_a_new_verse(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'1.json';p.write_text('null')
            with self.assertRaises(ValueError):m.load_verse(p,1,1)
            self.assertEqual(p.read_text(),'null')

if __name__ == '__main__': unittest.main()
