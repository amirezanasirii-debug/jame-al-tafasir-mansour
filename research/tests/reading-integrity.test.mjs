import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as core from '../dist/research-core.mjs';
import {matchesSearchQuery6} from '../dist/search-engine-6.mjs';

const content=JSON.parse(readFileSync(new URL('../dist/content.json',import.meta.url)));
test('common spelling finds the same Quran verses without changing the displayed text',()=>{
  const texts=content.ayahs.map(v=>v.text_original);
  const hits=q=>content.ayahs.filter(v=>matchesSearchQuery6(v.text_original,q)).map(v=>v.id);
  const ids=hits('القرآن');
  assert.ok(ids.length>=50);
  assert.deepEqual(ids,hits('ٱلْقُرْءَان'));
  assert.deepEqual(hits('آمنوا'),hits('ءامنوا'));
  assert.deepEqual(content.ayahs.map(v=>v.text_original),texts);
});
test('direct verse references support all three digit sets and reject overflow',()=>{
  for(const q of ['2:255','۲ : ۲۵۵','٢:٢٥٥','۲:٢55'])assert.deepEqual(core.verseReference(q,content.surahs),[2,255]);
  for(const q of ['0:1','1:8','115:1','2:0','2:287'])assert.equal(core.verseReference(q,content.surahs),false);
  for(const q of ['الرحمن','12','2:','https://example.org','کتاب ۲:۲۵۵'])assert.equal(core.verseReference(q,content.surahs),null);
  for(const row of content.ayahs)assert.deepEqual(core.verseReference(row.surah_id+':'+row.number,content.surahs),[row.surah_id,row.number]);
});
const snapshot=(text,folder)=>({format:'mansour-research-v1',notes:[{id:'one',ayahId:1,text}],bookmarks:[1],bookmarkRows:[{id:'verse-1',ayah:1,folder,color:'#234567'}]});
test('repeated imports keep local edits and preserve both conflicting texts and bookmark folders once',()=>{
  const local=snapshot('new','local'), incoming=snapshot('old','imported');
  const next=core.mergeBackup(local,incoming);
  assert.deepEqual(next.notes.map(n=>n.text),['new','old']);
  assert.deepEqual(next.bookmarkRows.map(r=>r.folder),['local','imported']);
  assert.equal(new Set(next.notes.map(n=>n.id)).size,2);
  assert.deepEqual(core.mergeBackup(next,incoming),next);
  assert.deepEqual(core.mergeBackup(local,local),local);
  assert.deepEqual(local,snapshot('new','local'));
});
test('merging cannot silently make imported folder rows invisible',()=>{
  const incoming=snapshot('a','imported'); incoming.bookmarks=[];
  assert.deepEqual(core.mergeBackup({format:incoming.format,notes:[],bookmarks:[]},incoming).bookmarks,[1]);
});
import {createVerseDrafts} from '../dist/personal-store.mjs';
test('a verse draft survives a restart and does not overwrite another window',()=>{
  const values=new Map();
  const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  const original=createVerseDrafts(storage);
  assert.equal(original.get(1),undefined);
  assert.ok(original.set(1,'draft'));
  const other=createVerseDrafts(storage);
  assert.equal(other.get(1),'draft');
  assert.equal(other.get(2),undefined);
  assert.ok(other.set(1,'edited elsewhere'));
  assert.equal(original.delete(1),false);
  assert.equal(original.unsaved(1),true);
  assert.equal(createVerseDrafts(storage).get(1),'edited elsewhere');
  assert.ok(other.delete(1));
  assert.equal(values.size,0);
});
test('when draft storage is full, the in-memory text is retained and marked unsaved',()=>{
  const drafts=createVerseDrafts({getItem:()=>null,setItem:()=>{throw Error('quota')}});
  drafts.get(1);
  assert.equal(drafts.set(1,'draft'),false);
  assert.equal(drafts.get(1),'draft');
  assert.equal(drafts.unsaved(1),true);
});
