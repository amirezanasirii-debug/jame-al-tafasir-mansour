import {msg, localizedNumber, joinText, uiAttr, uiText} from './i18n.mjs';

// Preserve the shipped edition's page breaks and verse order, including pages with several surahs.
export function indexPages(ayahs) {
  const pages = new Map();
  for (const verse of ayahs) {
    if (!pages.has(verse.page)) pages.set(verse.page, []);
    pages.get(verse.page).push(verse);
  }
  return pages;
}

export function setupMushaf({reader,content,load,plain,selected,go,preferences,remember}) {
  const pages = indexPages(content.ayahs);
  const canvas = reader.querySelector('.folio-canvas');
  const make = (tag,cls) => Object.assign(document.createElement(tag),{className:cls});
  const btn = (parent,title,action) => {
    const b=make('button',''); b.type='button'; uiText(b,msg(title)); b.onclick=action; parent.append(b); return b;
  };
  const format = make('div','mushaf-formats');
  const paper = make('article','mushaf-leaf');
  const panel = make('div','mushaf-text');
  panel.lang='ar'; panel.dir='rtl';
  const foot=make('footer','mushaf-folio-number');
  const controls=make('nav','mushaf-pages');
  uiAttr(controls,'aria-label',msg('mushaf.pages'));
  const picker=make('select','');
  uiAttr(picker,'aria-label',msg('mushaf.page'));
  function goPage(page) {
    const verse=pages.get(page)?.[0];
    if (!verse) return;
    go(verse.surah_id,verse.number);
    paper.scrollIntoView({block:'start'});
  }
  function pageButton(key, glyph, action) {
    const button=make('button','mushaf-turn');
    button.type='button';button.dataset.pageAction=key;
    uiAttr(button,'aria-label',msg('mushaf.'+key));uiAttr(button,'title',msg('mushaf.'+key));
    const symbol=make('span','');symbol.setAttribute('aria-hidden','true');symbol.textContent=glyph;
    button.append(symbol);button.onclick=action;controls.append(button);return button;
  }
  const firstPage=content.ayahs[0].page,lastPrintedPage=content.ayahs.at(-1).page;
  const first=pageButton('first','⇥',()=>goPage(firstPage));
  const previous=pageButton('previous','→',()=>goPage(selected().page-1));
  for (const page of pages.keys()) {
    const option=new Option('',String(page));
    uiText(option,joinText(msg('mushaf.page'),' ',localizedNumber(page)));
    picker.append(option);
  }
  picker.onchange=()=>goPage(Number(picker.value));
  controls.append(picker);
  const next=pageButton('next','←',()=>goPage(selected().page+1));
  const last=pageButton('last','⇤',()=>goPage(lastPrintedPage));
  previous.setAttribute('aria-keyshortcuts','ArrowRight');next.setAttribute('aria-keyshortcuts','ArrowLeft');
  document.addEventListener('keydown',event=>{
    if (!['ArrowLeft','ArrowRight'].includes(event.key) || event.defaultPrevented ||
        event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.isComposing) return;
    if (reader.hidden || !reader.classList.contains('with-mushaf') ||
        document.body.dataset.mode!=='read' || document.querySelector('dialog[open],.commands-open')) return;
    if (event.target.closest?.('input,textarea,select,button,a,summary,[contenteditable]:not([contenteditable=false])')) return;
    const direction=event.key==='ArrowLeft'?1:-1;
    if (!pages.has(selected().page+direction)) return;
    event.preventDefault();
    goPage(selected().page+direction);
  });
  const meta=make('header','mushaf-running-head');
  const names=make('span',''),juz=make('span','');
  names.lang='ar'; names.dir='rtl'; meta.append(names,juz);
  paper.append(meta,panel,foot);
  let swipeX=null,swipeY=null;
  paper.addEventListener('touchstart',e=>{
    if(e.touches.length!==1){swipeX=null;return;}
    swipeX=e.touches[0].clientX;swipeY=e.touches[0].clientY;
  },{passive:true});
  paper.addEventListener('touchend',e=>{
    if(swipeX===null||!e.changedTouches.length)return;
    const dx=e.changedTouches[0].clientX-swipeX,dy=e.changedTouches[0].clientY-swipeY;
    swipeX=null;swipeY=null;
    if(Math.abs(dx)<60||Math.abs(dy)>45)return;
    const direction=dx>0?1:-1;
    if(pages.has(selected().page+direction))goPage(selected().page+direction);
  },{passive:true});
  const book=btn(format,'mushaf.book',()=>change(true));
  const study=btn(format,'mushaf.study',()=>change(false));
  const address=btn(format,'study.choose_surah_and_verse',()=>document.querySelector('.folio-location').click());
  address.className='mushaf-jump';
  const inspector=reader.querySelector('.verse-inspector');
  const translation=document.getElementById('translation');
  const caption=make('label','mushaf-caption');
  const glossSwitch=document.createElement('input');
  glossSwitch.type='checkbox'; glossSwitch.checked=preferences.mushafInterlinear!==false;
  const glossName=make('span',''); uiText(glossName,msg('mushaf.interlinear'));
  const edition=make('small','mushaf-edition');
  caption.append(glossSwitch,glossName,edition);
  const display=make('details','mushaf-display');
  const options=make('summary','');
  uiText(options,msg('study.quick_reading_settings'));
  const size=make('label','mushaf-size');
  const scale=document.createElement('input');
  scale.type='range';scale.min='75';scale.max='200';scale.step='5';
  const percent=Number(preferences.mushafScale);
  scale.value=Number.isFinite(percent) && percent>=75 && percent<=200 ? percent : 100;
  const sizeText=make('span','');uiText(sizeText,msg('mushaf.size'));
  const sizeValue=make('output','');
  function scalePaper() {
    paper.style.setProperty('--mushaf-scale',Number(scale.value)/100);
    uiText(sizeValue,joinText(localizedNumber(Number(scale.value)),'٪'));
  }
  scale.oninput=scalePaper;
  scale.onchange=()=>{preferences.mushafScale=Number(scale.value);remember();};
  size.append(sizeText,scale,sizeValue);scalePaper();
  display.append(options,caption,size);
  const ribbon=make('div','mushaf-ribbon');
  const ribbonStatus=make('output','');
  ribbonStatus.setAttribute('aria-live','polite');
  function savedVerse() {
    const mark=preferences.mushafRibbon;
    return mark && content.ayahs.find(v=>v.surah_id===mark.surah && v.number===mark.verse);
  }
  function showRibbon() {
    const saved=savedVerse();
    returnButton.disabled=!saved;
    uiText(ribbonStatus,saved ? joinText(content.surahs[saved.surah_id-1].name_ar,' · ',msg('research.verse'),' ',localizedNumber(saved.number),' · ',msg('mushaf.page'),' ',localizedNumber(saved.page)) : msg('mushaf.noRibbon'));
  }
  btn(ribbon,'mushaf.placeRibbon',()=>{
    const verse=selected();
    preferences.mushafRibbon={surah:verse.surah_id,verse:verse.number};
    remember();showRibbon();
  });
  const returnButton=btn(ribbon,'mushaf.returnRibbon',()=>{
    const verse=savedVerse();
    if (verse) {
      go(verse.surah_id,verse.number);
      panel.querySelector('[aria-current=true]')?.focus({preventScroll:true});
      panel.querySelector('[aria-current=true]')?.scrollIntoView({block:'center'});
    }
  });
  ribbon.append(ribbonStatus);display.append(ribbon);showRibbon();
  let translationRun=0;
  async function fillTranslations() {
    const run=++translationRun;
    const show=glossSwitch.checked;
    paper.classList.toggle('interlinear',show);
    edition.textContent=show ? translation.selectedOptions[0]?.textContent || '' : '';
    const glosses=[...panel.querySelectorAll('[data-gloss]')];
    for (const el of glosses) el.textContent='';
    if (!show || !glosses.length) return;
    const choice=translation.value,book=content.books.find(b=>b.id===choice);
    const entries=new Map();
    if (book) {
      const wanted=new Set(glosses.map(el=>Number(el.dataset.gloss)));
      for (const entry of book.entries) if (wanted.has(entry.ayah_id)) entries.set(entry.ayah_id,entry.text);
    } else if (choice.startsWith('noor:')) {
      const chapters=new Set(glosses.map(el=>Number(el.dataset.chapter)));
      await Promise.allSettled([...chapters].map(async id=>{
        let chunk;
        try { chunk=await load('research-data/'+id+'.json',true); } catch { return; }
        for (const el of glosses.filter(g=>Number(g.dataset.chapter)===id)) {
          const row=chunk?.translations?.[el.dataset.ayah]?.find(r=>String(r.bookId)===choice.slice(5));
          if (row) entries.set(Number(el.dataset.gloss),row.text);
        }
      }));
    }
    if (run!==translationRun) return;
    for (const el of glosses) {
      const raw=entries.get(Number(el.dataset.gloss));
      if (raw) { el.lang=book?.language||'fa'; el.textContent=plain(raw); }
      else { el.removeAttribute('lang');uiText(el,msg('reading-pane.no_translation_for_this_verse_in_the')); }
    }
  }
  function gloss(row) {
    const el=make('span','mushaf-interlinear');
    el.dir='auto';el.dataset.gloss=row.id;el.dataset.chapter=row.surah_id;el.dataset.ayah=row.number;
    return el;
  }
  glossSwitch.onchange=()=>{preferences.mushafInterlinear=glossSwitch.checked;remember();fillTranslations();};
  translation.addEventListener('change',fillTranslations);
  function change(enabled) {
    preferences.mushafPage=enabled; remember(); render();
    document.dispatchEvent(new Event('mansour-route'));
    if(enabled) paper.scrollIntoView({block:'start'});
  }
  canvas.prepend(controls,paper,format,display);
  let lastPage;
  let previousMarker;
  function render() {
    const verse=selected();
    const enabled=preferences.mushafPage ?? (!preferences.folioFormat && preferences.readingMode!=='single');
    reader.classList.toggle('with-mushaf',enabled);
    book.setAttribute('aria-pressed',String(enabled));study.setAttribute('aria-pressed',String(!enabled));
    if (!enabled) return;
    const pageRows=pages.get(verse.page);
    if (!pageRows) return;
    if (lastPage!==verse.page) {
      const sheet=document.createDocumentFragment();
      const chapters=[];
      let chapter, paragraph;
      for (const row of pageRows) {
        if (row.surah_id!==chapter) {
          chapter=row.surah_id;
          const name=content.surahs[chapter-1].name_ar;
          chapters.push(name);
          if (row.number===1) {
            const surah=content.surahs[chapter-1];
            const heading=make('h3','mushaf-cartouche');
            const title=make('span','mushaf-surah-name'),label=make('span','mushaf-seal'),count=make('span','mushaf-seal');
            title.textContent='سُورَةُ '+name;label.textContent='آياتها';count.textContent=surah.ayah_count.toLocaleString('ar-EG');
            heading.append(label,title,count);
            sheet.append(heading);
            if (surah.bismillah) {
              const opening=make('div','mushaf-basmala'),arabic=make('span','');
              arabic.textContent=surah.bismillah;opening.append(arabic);
              if (surah.bismillah===content.ayahs[0].text_original) opening.append(gloss(content.ayahs[0]));
              sheet.append(opening);
            }
          }
          paragraph=make('p','mushaf-lines');sheet.append(paragraph);
        }
        const words=make('span','mushaf-ayah'); words.textContent=row.text_original;
        const marker=make('span','mushaf-marker');
        marker.textContent=row.number.toLocaleString('ar-EG',{useGrouping:false});
        const unit=make('button','mushaf-unit');unit.type='button';unit.dataset.verseId=row.id;
        uiAttr(unit,'aria-label',joinText(content.surahs[chapter-1].name_ar,' · ',msg('research.verse'),' ',localizedNumber(row.number),' · ',row.text_original,' · ',msg('mushaf.verseTools')));
        unit.onclick=()=>{
          go(row.surah_id,row.number);
          if (document.body.classList.contains('focus-reading')) document.getElementById('focus-reading').click();
          inspector.open=true;
          const summary=inspector.querySelector('summary');
          summary.focus({preventScroll:true});
          inspector.scrollIntoView({block:'start'});
        };
        const line=make('span','mushaf-verse-line');
        line.append(words,'\u00a0',marker);
        unit.append(line,gloss(row));
        paragraph.append(unit,' ');
      }
      panel.replaceChildren(sheet);
      names.textContent=chapters.join(' · ');
      uiText(foot,localizedNumber(verse.page));
      lastPage=verse.page;
      fillTranslations();
    }
    uiText(juz,joinText(msg('research.juz'),' ',localizedNumber(verse.juz)));
    previousMarker?.removeAttribute('aria-current');
    previousMarker=panel.querySelector('[data-verse-id="'+verse.id+'"]');
    previousMarker?.setAttribute('aria-current','true');
    picker.value=verse.page;
    previous.disabled=!pages.has(verse.page-1);
    next.disabled=!pages.has(verse.page+1);
    first.disabled=verse.page===firstPage;last.disabled=verse.page===lastPrintedPage;
  }
  document.addEventListener('mansour-verse',render);
  if(!document.querySelector('link[href$="mushaf-page.css"]'))document.head.append(Object.assign(document.createElement('link'),{rel:'stylesheet',href:'mushaf-page.css'}));
  render();
  return {setEnabled:change,isEnabled:()=>reader.classList.contains('with-mushaf')};
}
