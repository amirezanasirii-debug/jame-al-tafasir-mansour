import assert from 'node:assert/strict';
import test from 'node:test';
import {quoteRange} from '../dist/quote-range.mjs';
import {NOTEBOOK_KEY,validateNotebook} from '../dist/notebook.mjs';

test('a repeated excerpt retains its actual UTF-16 offset and survives notebook export/import',()=>{
  const text='یک 🌿 یک';
  const start=text.lastIndexOf('یک'),end=text.length;
  const range=quoteRange(text,start,end,'یک');
  assert.deepEqual(range,{start:6,end:8,unit:'utf16'});
  assert.equal(quoteRange(text,2,4,'یک'),null);
  assert.equal(quoteRange(text,start,end+1,'یک'),null);
  const citation={surah:2,verse:1,source:'21',title:'تفسیر',edition:'1',documentId:'offline/tafsir/21/2.json',sectionId:'1/0/pages/0',range};
  const note={id:'test',title:'test',text:'یک',tags:'',updatedAt:'2026-01-01',citation};
  assert.deepEqual(validateNotebook({format:NOTEBOOK_KEY,notes:[note]}).notes[0].citation,citation);
});
