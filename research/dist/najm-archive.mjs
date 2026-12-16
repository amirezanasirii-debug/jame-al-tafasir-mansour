import {msg,uiText} from './i18n.mjs';

export function validNajmRecord(record,surah,verse) {
  return record?.schemaVersion===1 && record.sura===surah && record.ayah===verse &&
    record.source?.sourceURL===`https://quran.najm.ac/verse/${String(surah).padStart(3,'0')}${String(verse).padStart(3,'0')}/tafsir` &&
    record.generatedSummary?.generated===true && typeof record.generatedSummary.text==='string' && record.generatedSummary.text.length<=100000 &&
    Array.isArray(record.qiraats) && record.qiraats.length<=100 && record.qiraats.every(q=>Array.isArray(q.words)&&q.words.every(w=>typeof w==='string'));
}
export async function renderNajmArchive({ayah,data,notebook,onOpenNote,go}) {
  const root=document.createElement('section');root.className='najm-archive';
  const el=(tag,label)=>{const n=document.createElement(tag);uiText(n,label);return n;};
  root.append(el('h3',msg('najm.title')),el('p',msg('najm.coverage')));
  if(ayah.surah_id!==2||ayah.number!==255){const b=el('button',msg('najm.openRecovered'));b.onclick=()=>go(2,255);root.append(el('p',msg('najm.unavailable')),b);return root;}
  const record=await data('najm/002255.json');
  if(!validNajmRecord(record,2,255))throw Error(String(msg('najm.invalid')));
  root.append(el('p',msg('najm.generated')));
  function section(key,text,open=false){const d=document.createElement('details');d.open=open;d.className='source-card';d.append(el('summary',msg('najm.'+key)));const p=el('div',text);p.className='najm-archive-text';p.dir='auto';d.append(p);root.append(d);return d;}
  const summary=section('summary',record.generatedSummary.text,true);
  const capture=el('button',msg('najm.capture'));
  capture.onclick=()=>{const id=notebook?.capture({title:String(msg('najm.noteTitle')),body:String(msg('najm.generated'))+'\n\n'+record.generatedSummary.text+'\n\n[[2:255]]',ref:null});if(id)onOpenNote(id)};
  summary.append(capture);
  if(record.generatedWordMeaningsPanel?.text)section('words',String(msg('najm.partialWords'))+'\n\n'+record.generatedWordMeaningsPanel.text);
  const qiraats=document.createElement('details');qiraats.className='source-card';qiraats.append(el('summary',msg('najm.qiraats')));
  for(const q of record.qiraats){const d=document.createElement('details');d.append(el('summary',q.qiraat_name||q.qiraat_name_en||String(q.qiraat_id)));const p=el('p',q.words.join(' '));p.lang='ar';p.dir='rtl';p.className='najm-reading';d.append(p);qiraats.append(d)}root.append(qiraats);
  return root;
}
