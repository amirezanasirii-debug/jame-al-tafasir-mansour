import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {concordanceIndex} from '../dist/concordance.mjs';
const data=JSON.parse(readFileSync(new URL('../dist/concordance.json',import.meta.url)));

test('offline concordance joins every numbered verse and resolves each form and root',()=>{
  const ayahs=Object.keys(data.verses).map(k=>{
    const [surah_id,number]=k.split(':').map(Number);
    assert.ok(surah_id>0 && surah_id<=114 && number>0);
    return {surah_id,number};
  });
  assert.equal(ayahs.length,6236);
  let count=0;
  for(const verse of Object.values(data.verses)){
    for(const [form,...roots] of Object.values(verse)){
      assert.ok(data.forms[form].trim());
      assert.ok(roots.length && new Set(roots).size===roots.length);
      for(const id of roots) assert.ok(data.roots[id].trim());
      count+=roots.length;
    }
  }
  assert.equal(count,118411);
  const hits=concordanceIndex(data,ayahs);
  assert.equal(hits.size,1905);
  for (const list of hits.values()) assert.equal(new Set(list.map(x=>x.ayah)).size,list.length);
  assert.equal(data.verses['1:2'][2].length,5);
  const key=Number(Object.keys(data.roots).find(id=>data.roots[id]==='حمد'));
  assert.equal(hits.get(key)[0].ayah.number,2);
  assert.ok(hits.get(key).some(h=>h.ayah.surah_id===6 && h.ayah.number===1));
});
