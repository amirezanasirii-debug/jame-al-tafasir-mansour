import test from 'node:test';
import assert from 'node:assert/strict';
import {createPersonalStore,PERSONAL_KEY} from '../dist/personal-store.mjs';
const valid={format:PERSONAL_KEY,notes:[],bookmarks:[]};
function storage(raw=null){let current=raw;return{getItem:()=>current,setItem:(_,v)=>{current=v}}}
test('unreadable personal data stays byte-for-byte recoverable and cannot be overwritten',()=>{
  for(const raw of ['{broken','',JSON.stringify({notes:[]})]){
    const disk=storage(raw),store=createPersonalStore(disk);
    assert.equal(store.blocked,true);assert.equal(store.commit({...valid,bookmarks:[1]}).status,'blocked');
    assert.equal(disk.getItem(),raw);assert.equal(store.raw,raw);
  }
});
test('concurrent updates are refreshed before writing; invalid concurrent data locks writes',()=>{
  const disk=storage(JSON.stringify(valid)),store=createPersonalStore(disk);
  disk.setItem(PERSONAL_KEY,JSON.stringify({...valid,bookmarks:[2]}));
  assert.equal(store.commit({...valid,bookmarks:[1]}).status,'conflict');assert.deepEqual(store.model.bookmarks,[2]);
  disk.setItem(PERSONAL_KEY,'{interrupted');
  assert.equal(store.commit(valid).status,'blocked');assert.equal(disk.getItem(),'{interrupted');
});
test('quota failure does not commit or replace the visible personal model',()=>{
  const disk=storage(JSON.stringify(valid)),store=createPersonalStore(disk),before=disk.getItem();
  disk.setItem=()=>{throw Error('quota')};
  assert.equal(store.commit({...valid,bookmarks:[1]}).status,'error');assert.equal(disk.getItem(),before);assert.deepEqual(store.model,valid);
});
