import {searchTafsirPassages, passageRanges} from './tafsir-qa.mjs';

const limit=12000;
export function collectPageEvidence({text='',...metadata}) {
  if(!text.trim()) return {};
  return {S1:{...metadata,excerpt:text.slice(0,limit),truncated:text.length>limit}};
}

// Reserve space for each selected work before taking a second passage.
export function collectVerseEvidence({question='',sources,selected=[],supplements=[],mode='qa'}) {
  const ids=[...new Set(selected.filter(Boolean))];
  const groups=new Map();
  for(const src of sources) {
    if(!src.text?.trim() || (mode==='compare' && !ids.includes(src.bookId))) continue;
    const rows=groups.get(src.bookId)??[];
    rows.push(src);
    groups.set(src.bookId,rows);
  }
  if(mode==='compare' && (ids.length!==2 || ids.some(id=>!groups.has(id))))return {};
  const queues=[];
  for(const id of new Set([...ids,...groups.keys()])) {
    const rows=groups.get(id);
    if(!rows)continue;
    const hits=searchTafsirPassages(question,rows);
    const fallback=rows.flatMap(({text,ref,...src})=>passageRanges(text).slice(0,3).map(({excerpt,start,end})=>({
      ...src,excerpt,ref:ref && {...ref,range:{start,end,unit:'utf16'}}
    })));
    queues.push(hits.length?hits:fallback);
  }
  queues.push(...supplements.filter(s=>s.excerpt?.trim()).map(s=>[s]));
  const evidenceMap={};
  let count=0,remaining=limit;
  while(queues.some(q=>q.length) && count<12 && remaining>0){
    for(const q of queues){
      if(count>=12 || remaining<1)break;
      const s=q.shift();
      if(!s)continue;
      const excerpt=s.excerpt.slice(0,Math.min(remaining,1200));
      const ref=s.ref?.range ? {...s.ref,range:{...s.ref.range,end:s.ref.range.start+excerpt.length}} : s.ref;
      evidenceMap['S'+(++count)]={...s,excerpt,ref,truncated:excerpt.length!==s.excerpt.length};
      remaining-=excerpt.length;
    }
  }
  return evidenceMap;
}

export function parseAndVerifyCitations(rawText,evidenceMap) {
  const ids=new Set(), invalid=[], parts=[];
  let pos=0;
  for(const m of rawText.matchAll(/\[\s*[sS][^\]\n]*\]/g)) {
    if(m.index>pos)parts.push({text:rawText.slice(pos,m.index)});
    for(const token of m[0].slice(1,-1).split(/[,،]/)){
      const id=token.trim();
      if(/^S[1-9]\d*$/.test(id) && Object.hasOwn(evidenceMap,id)){
        ids.add(id);parts.push({id});
      }else{invalid.push(id);parts.push({invalid:true});}
    }
    pos=m.index+m[0].length;
  }
  if(pos<rawText.length)parts.push({text:rawText.slice(pos)});
  return {parts,ids:[...ids],invalid};
}

export async function verseScope({ayah,label,content,data,plain,loadAllSources,selected,translation,question,mode,words,hadith,t}) {
  const s=ayah.surah_id,v=ayah.number;
  const anchor={label:label+' ('+s+':'+v+')',arabic:ayah.text_original};
  const supplements=[];
  const add=(bookId,bookTitle,excerpt,meta={})=>supplements.push({bookId,bookTitle,excerpt,...meta});
  if(translation?.startsWith('noor:')){
    const d=await data('research-data/'+s+'.json',true);
    anchor.translation=d?.translations?.[v]?.find(r=>String(r.bookId)===translation.slice(5))?.text;
  }else{
    anchor.translation=content.books.find(b=>b.kind==='translation' && b.id===translation)?.entries.find(e=>e.ayah_id===ayah.id)?.text;
  }
  if(mode!=='compare'){
    add('quran',anchor.label,anchor.arabic,{lang:'ar'});
    if(anchor.translation)add(translation,document.querySelector('#translation option:checked')?.textContent||t('translation'),anchor.translation);
    if(words || /ریشه|واژه|صرف|اعراب|جذر|root|word/i.test(question)){
      const lex=(await data('full-words/surahs/'+s+'.json',true))?.verses?.[v];
      const grammar=(await data('grammar/surahs/'+s+'.json',true))?.verses?.[v];
      add('words',t('words'),lex?.words?.map(w=>[w.arabic,w.root].filter(Boolean).join(' · ')).join('\n'));
      add('grammar',t('grammar'),grammar?.erab?.nodes?.map(n=>{
        const a=n.attributes||{};
        return [n.Word,a.Pos,a.Case,a.Root,a.Affix,a.DervT].filter(v=>v&&v!=='*').join(' · ');
      }).filter(Boolean).join('\n'));
    }
    if(hadith || /روای|رواي|حدیث|حديث|hadith/i.test(question)){
      const rows=(await data('offline/hadith/'+s+'.json',true))?.[v]||[];
      for(const r of rows.slice(0,2))add('hadith',r.title||t('hadith'),plain(r.text),{volume:r.volume,page:r.page});
    }
  }
  return {anchor,evidenceMap:collectVerseEvidence({sources:await loadAllSources(),mode,selected,supplements,question})};
}
