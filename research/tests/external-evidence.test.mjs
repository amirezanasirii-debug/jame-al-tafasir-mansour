import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validateNoorEvidence} from '../dist/noor-evidence.mjs';
import {validNajmRecord} from '../dist/najm-archive.mjs';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url),'utf8'));
test('Noor evidence retains source identities and explicit partial coverage',()=>{
 const data=validateNoorEvidence(read('../dist/evidence/noor.json'));
 assert.ok(data.records.length>10);assert.equal(data.completeCorpus,false);
 assert.ok(data.records.every(r=>['tafsir-excerpt','translation','word'].includes(r.kind)));
 const clone=structuredClone(data);clone.records[0].requestURL='https://untrusted.example/test';assert.throws(()=>validateNoorEvidence(clone));
 const duplicate=structuredClone(data);duplicate.records.push(duplicate.records[0]);assert.throws(()=>validateNoorEvidence(duplicate));
});
test('Najm archive is bound to the recovered verse and marks generated text',()=>{
 const r=read('../dist/najm/002255.json');assert.equal(validNajmRecord(r,2,255),true);
 assert.equal(validNajmRecord(r,2,254),false);assert.equal(validNajmRecord({...r,generatedSummary:{...r.generatedSummary,generated:false}},2,255),false);
 assert.deepEqual(r.excludedPlaceholderFields.sort(),['tafsir','translation']);
 assert.equal(r.qiraats.length,23);
});
