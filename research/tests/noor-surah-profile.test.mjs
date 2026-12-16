import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateNoorSurahProfile} from '../dist/noor-surah-profile.mjs';

test('all Quran surah introductions are available as original offline text', () => {
  const manifest=JSON.parse(readFileSync(new URL('../dist/noor-corpus/surah-profiles/manifest.json',import.meta.url)));
  assert.equal(manifest.completeCount,114);
  for(let surah=1;surah<=114;surah++){
    const raw=JSON.parse(readFileSync(new URL(`../dist/noor-corpus/surah-profiles/${surah}.json`,import.meta.url)));
    const record=validateNoorSurahProfile(raw,surah);
    assert.ok(record.sections.some(section=>section.Text.trim().length>20),surah);
    assert.match(record.sha256,/^[a-f0-9]{64}$/);
  }
});
