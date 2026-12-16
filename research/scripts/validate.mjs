import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
import {validateNoorVerse,hasNoorContent,CORPUS_KINDS} from '../dist/noor-corpus.mjs';
import {validateNoorSurahProfile} from '../dist/noor-surah-profile.mjs';
const root=new URL('../dist/',import.meta.url);const json=p=>JSON.parse(fs.readFileSync(new URL(p,root),'utf8'));
const content=json('content.json');if(content.surahs.length!==114||content.ayahs.length!==6236)throw Error('Quran inventory invalid');
const manifest=json('offline/manifest.json');let tafsirFiles=0,missing=[];for(const book of Object.keys(manifest.books))for(let s=1;s<=114;s++){const file=`offline/tafsir/${book}/${s}.json`;if(fs.existsSync(new URL(file,root))){json(file);tafsirFiles++;}else missing.push(file);}
for(let s=1;s<=114;s++){json(`research-data/${s}.json`);json(`offline/hadith/${s}.json`);if(!fs.existsSync(new URL(`audio/minshawi/${String(s).padStart(3,'0')}.mp3`,root)))throw Error('Missing local audio '+s);}
const mizan=json('almizan/catalog.json');for(const v of mizan.volumes)json(`almizan/${v.volume}.json`);
let noorCorpus=null;
if(fs.existsSync(new URL('noor-corpus/manifest.json',root))){
 const archive=json('noor-corpus/manifest.json'),kinds=CORPUS_KINDS.map(([key])=>key),counts=Object.fromEntries(kinds.map(key=>[key,{completeVerses:0,items:0}]));
 if(archive.format!=='mansour-noor-corpus-v1'||!Array.isArray(archive.coverage)||archive.coverage.length>6236)throw Error('Noor corpus manifest invalid');
 const verses=new Set();
 for(const entry of archive.coverage){
  const key=entry.surah+':'+entry.verse;if(verses.has(key))throw Error('Repeated Noor verse '+key);verses.add(key);
  const surah=content.surahs[entry.surah-1];if(!surah||entry.verse<1||entry.verse>surah.ayah_count)throw Error('Noor verse outside Quran '+key);
  const verse=validateNoorVerse(json('noor-corpus/'+entry.surah+'/'+entry.verse+'.json'),entry.surah,entry.verse);
  for(const [kind,section] of Object.entries(verse.categories)){counts[kind].items+=section.received;if(section.complete)counts[kind].completeVerses++;}
 }
 if(JSON.stringify(counts)!==JSON.stringify(archive.counts))throw Error('Noor corpus counts mismatch');
 let failedVerseFiles=0;
 for(const directory of fs.readdirSync(new URL('noor-corpus/',root),{withFileTypes:true})){
  if(!directory.isDirectory()||!/^\d+$/.test(directory.name))continue;
  for(const name of fs.readdirSync(new URL(`noor-corpus/${directory.name}/`,root))){
   if(!/^\d+\.json$/.test(name))continue;
   const key=Number(directory.name)+':'+Number(name.slice(0,-5));
   if(verses.has(key))continue;
   const failed=validateNoorVerse(json(`noor-corpus/${directory.name}/${name}`),Number(directory.name),Number(name.slice(0,-5)));
   if(hasNoorContent(failed))throw Error('Unlisted Noor content '+key);
   failedVerseFiles++;
  }
 }
 if(failedVerseFiles!==(archive.failedVerseFiles||0))throw Error('Noor failed-file count mismatch');
 noorCorpus={verseFiles:archive.coverage.length,failedVerseFiles,fullCorpus:archive.fullCorpus,counts};
}
const report={version:JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url),'utf8')).version,quran:{surahs:114,ayahs:6236,sha256:crypto.createHash('sha256').update(fs.readFileSync(new URL('content.json',root))).digest('hex')},catalog:json('research-data/catalog.json').length,tafsirFiles,missingTafsirFiles:missing,mizanVolumes:mizan.volumes.length,audioFiles:114,noorCorpus,scope:'Build/data integrity checks only; missing tafsir files shown as unavailable in UI.'};
if(fs.existsSync(new URL('noor-corpus/surah-profiles/manifest.json',root))){
 const profiles=json('noor-corpus/surah-profiles/manifest.json');
 if(profiles.format!=='mansour-noor-surah-profiles-v1'||profiles.completeCount!==114||profiles.completeIds.length!==114)throw Error('Surah profiles incomplete');
 for(let surah=1;surah<=114;surah++)validateNoorSurahProfile(json(`noor-corpus/surah-profiles/${surah}.json`),surah);
 report.noorSurahProfiles=114;
}
if(report.quran.sha256!=='c8d548299cfefcf9993a1d5e200c7e305ca897a57f611113f909df8db6a8d237')throw Error('Canonical text differs from 6.2.3');
fs.writeFileSync(new URL('../BUILD_REPORT.json',import.meta.url),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
