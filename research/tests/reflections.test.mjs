import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesIndex} from '../dist/reflections.mjs';

test('chapter filter accepts all supported digit sets without prefix collisions',()=>{
  for(const n of ['۲','٢','2','سوره ۲','جزء ۲','الْبَقَرَةِ','بقره','بقرة']){
    assert.ok(matchesIndex(n,2,'البَقَرَة'),n);
    assert.equal(matchesIndex(n,20,'طه'),false,n);
  }
});
test('chapter filter accepts Arabic variants while preserving the original name',()=>{
  assert.ok(matchesIndex('يس',36,'يسٓ'));
  assert.ok(matchesIndex('آل عمران',3,'آل عِمْرَان'));
  assert.equal(matchesIndex('۱۱۵',114,'الناس'),false);
  assert.equal(matchesIndex('غیرموجود',1,'الفاتحة'),false);
});
