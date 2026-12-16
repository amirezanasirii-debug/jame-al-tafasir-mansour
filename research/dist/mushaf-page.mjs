import {msg, localizedNumber, joinText, uiAttr, uiText} from './i18n.mjs';
import lineHints from './line-hints.mjs';

export function printedPieces(row) {
  const hint=lineHints[row.id];
  if(!hint)return null;
  const [first,...cuts]=hint;
  const words=row.text_original.split(/(?<=\s)(?=\S)/u);
  const starts=[0,...cuts];
  if(starts.some((start,i)=>start>words.length || (i && start<=starts[i-1])))return null;
  return starts.map((start,i)=>({line:first+i,text:words.slice(start,starts[i+1]).join('')}));
}

// Preserve the shipped edition's page breaks and verse order, including pages with several surahs.
export function indexPages(ayahs) {
  const pages = new Map();
  for (const verse of ayahs) {
    if (!pages.has(verse.page)) pages.set(verse.page, []);
    pages.get(verse.page).push(verse);
  }
  return pages;
}

// Original eight-petal ornament. No external images or network dependencies.
function rosette(){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','-32 -32 64 64');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('focusable','false');
  const petals=Array.from({length:8},(_,n)=>'<g transform="rotate('+n*45+')">'+
    '<path d="M0 -30 Q4 -25 9 -22 Q6 -13 0 -7 Q-6 -13 -9 -22 Q-4 -25 0 -30Z" fill="#17615f" stroke="#e1be73" stroke-width="1.25"/>'+
    '<path d="M0 -24 Q7 -19 0 -12 Q-7 -19 0 -24Z" fill="#fae8ae"/>'+
    '<circle cy="-18" r="1.9" fill="#b77042"/></g>').join('');
  svg.innerHTML=petals+'<circle r="9" fill="#153f4e" stroke="#efcb7d" stroke-width="2"/><circle r="4" fill="#f3d89e"/>';
  return svg;
}

export function setupMushaf({reader,content,load,plain,selected,go,preferences,remember,openVerseTools}) {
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
    toolbar.scrollIntoView({block:'start'});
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
  const divider=make('span','mushaf-rule');
  divider.setAttribute('aria-hidden','true');
  names.lang='ar'; names.dir='rtl'; meta.append(names,divider,juz);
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
  glossSwitch.type='checkbox'; glossSwitch.checked=preferences.mushafInterlinear ?? !window.MansourAndroid;
  const glossName=make('span',''); uiText(glossName,msg('research.translation'));
  const edition=make('small','mushaf-edition');
  caption.append(glossSwitch,glossName);
  uiAttr(glossSwitch,'aria-label',msg('mushaf.interlinear'));
  const display=make('details','mushaf-display');
  edition.dir='auto';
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
  const family=make('label','mushaf-family');
  const familyTitle=make('span','');
  uiText(familyTitle,msg('mushaf.typeface'));
  const faces=document.createElement('select');
  for(const [id,title] of [['naskh','شهرزاد'],['amiri','أميري قرآن']]){
    faces.append(new Option(title,id));
  }
  faces.value=preferences.mushafFont==='amiri'?'amiri':'naskh';
  paper.dataset.face=faces.value;
  faces.onchange=()=>{
    preferences.mushafFont=faces.value;
    paper.dataset.face=faces.value;
    remember();fitLines();
  };
  family.append(familyTitle,faces);
  display.append(options,size,family);
  const toolbar=make('div','mushaf-toolbar');
  const switchBar=make('div','mushaf-switchbar');
  switchBar.append(caption);
  toolbar.append(controls,switchBar);
  if(window.MansourAndroid){
    const focus=make('button','mushaf-focus');
    focus.type='button';
    uiAttr(focus,'aria-label',msg('research.focused_reading'));
    uiAttr(focus,'title',msg('research.focused_reading'));
    focus.innerHTML='<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path/></svg>';
    toolbar.append(focus);
    const active=()=>document.body.classList.contains('mushaf-only');
    function setFocus(on){
      document.body.classList.toggle('mushaf-only',on);
      focus.setAttribute('aria-pressed',String(on));
      focus.querySelector('path').setAttribute('d',on
        ? 'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6'
        : 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6');
    }
    setFocus(false);
    focus.onclick=()=>{
      setFocus(!active());
      toolbar.scrollIntoView({block:'start'});
    };
    const previousBack=window.jameBack;
    window.jameBack=()=>{
      if(active()&&!document.querySelector('dialog[open]')){
        setFocus(false);
        return true;
      }
      return previousBack?.()??false;
    };
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape' && active() && !document.querySelector('dialog[open]'))setFocus(false);
    });
    for(const event of ['mansour-route','mansour-leave'])document.addEventListener(event,()=>{
      if(active()&&(event==='mansour-leave'||document.body.dataset.mode!=='read'||!reader.classList.contains('with-mushaf')))setFocus(false);
    });
  }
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
  glossSwitch.onchange=()=>{preferences.mushafInterlinear=glossSwitch.checked;remember();lastPage=undefined;render();};
  translation.addEventListener('change',fillTranslations);
  function change(enabled) {
    preferences.mushafPage=enabled; remember(); render();
    document.dispatchEvent(new Event('mansour-route'));
    if(enabled) toolbar.scrollIntoView({block:'start'});
  }
  canvas.prepend(toolbar,edition,paper,format,display);
  let lastPage;
  let fitFrame;
  // Fit each row from actual glyph metrics. Distribute spare width between words,
  // including spaces across verse boundaries. Short ending lines remain centered.
  function fitLines(){
    cancelAnimationFrame(fitFrame);
    fitFrame=requestAnimationFrame(()=>{
      if(!paper.classList.contains('ruled')||!panel.clientWidth)return;
      const lines=[...panel.querySelectorAll('.print-line')];
      const width=panel.getBoundingClientRect().width;
      const zoom=Number(scale.value)/100;
      const opening=paper.classList.contains('opening-leaf');
      const base=width*(paper.dataset.face==='amiri' ? (opening ? .066 : .059) : (opening ? .077 : .069));
      const target=width-5;
      for(const row of lines){
        row.classList.add('measuring');
        row.style.fontSize=base+'px';
        row.style.wordSpacing='0px';
      }
      const measure=row=>[...row.children].reduce((w,el)=>w+el.getBoundingClientRect().width,0);
      const sizes=lines.map(row=>{
        const length=measure(row);
        const size=Math.max(14,Math.min(base,base*target/Math.max(1,length+(row.children.length-1)*base*.14)));
        const spaces=[...row.children].reduce((count,el)=>count+(el.textContent.trim().match(/\s+/gu)||[]).length,0);
        return {size,spaces};
      });
      lines.forEach((row,i)=>row.style.fontSize=sizes[i].size+'px');
      const lengths=lines.map(measure);
      lines.forEach((row,i)=>{
        const {size,spaces}=sizes[i];
        const gapCount=row.children.length-1;
        const spare=target-lengths[i];
        const extra=Math.max(0,Math.min(size*.25,(spare-gapCount*size*.14)/Math.max(1,spaces+gapCount)));
        const adjusted=spare<0 ? size*(target-2)/lengths[i] : size;
        row.style.fontSize=(adjusted*zoom)+'px';
        row.style.wordSpacing=(extra*zoom)+'px';
        row.style.columnGap=((size*.14+extra)*zoom)+'px';
      });
      // Marker borders, font hinting and fractional spaces can otherwise push
      // the last word to a second line. Intentional magnification still reflows.
      const widths=lines.map(row=>measure(row)+(row.children.length-1)*parseFloat(row.style.columnGap));
      lines.forEach((row,i)=>{
        if(zoom<=1 && widths[i]>width-2){
          const factor=(width-5)/widths[i];
          row.style.fontSize=parseFloat(row.style.fontSize)*factor+'px';
          row.style.columnGap=parseFloat(row.style.columnGap)*factor+'px';
          row.style.wordSpacing=parseFloat(row.style.wordSpacing)*factor+'px';
        }
        row.classList.remove('measuring');
      });
    });
  }
  let measuredWidth;
  if(window.ResizeObserver)new ResizeObserver(([entry])=>{
    if(entry.contentRect.width!==measuredWidth){measuredWidth=entry.contentRect.width;fitLines()}
  }).observe(panel);
  document.fonts?.ready.then(fitLines);
  document.fonts?.addEventListener('loadingdone',fitLines);
  // Magnification uses a continuous paragraph so large text wraps at words
  // instead of leaving an isolated fragment after every printed line.
  let enlarged=Number(scale.value)>100;
  scale.addEventListener('input',()=>{
    const nextSize=Number(scale.value)>100;
    if(nextSize!==enlarged){
      enlarged=nextSize;
      lastPage=undefined;
      render();
    }else if(!enlarged)fitLines();
  });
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
      let chapter, paragraph, printedLine, lineBox;
      const segments=glossSwitch.checked || enlarged ? null : pageRows.map(printedPieces);
      const ruled=Boolean(segments?.every(Boolean));
      paper.classList.toggle('ruled',ruled);
      paper.classList.toggle('flow-type',!ruled&&!glossSwitch.checked);
      paper.classList.toggle('opening-leaf',verse.page<=2);
      for (const [rowIndex,row] of pageRows.entries()) {
        if (row.surah_id!==chapter) {
          chapter=row.surah_id;
          printedLine=undefined;
          const name=content.surahs[chapter-1].name_ar;
          chapters.push(name);
          if (row.number===1) {
            const surah=content.surahs[chapter-1];
            const heading=make('h3','mushaf-cartouche');
            const title=make('span','mushaf-surah-name'),label=make('span','mushaf-seal'),count=make('span','mushaf-seal');
            title.textContent='سُورَةُ '+name;label.textContent=chapter.toLocaleString('ar-EG');
            count.textContent=surah.ayah_count.toLocaleString('ar-EG')+' آية';
            heading.append(rosette(),label,title,count,rosette());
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
        const marker=make('span','mushaf-marker');
        marker.textContent=row.number.toLocaleString('ar-EG',{useGrouping:false});
        const unit=make('button','mushaf-unit');unit.type='button';unit.dataset.verseId=row.id;
        const nameForVerse=content.surahs[chapter-1].name_ar;
        uiAttr(unit,'aria-label',joinText(nameForVerse,' · ',msg('research.verse'),' ',localizedNumber(row.number),' · ',row.text_original,' · ',msg('mushaf.verseTools')));
        unit.onclick=()=>{
          go(row.surah_id,row.number);
          if (document.body.classList.contains('focus-reading')) document.getElementById('focus-reading').click();
          if (openVerseTools) return openVerseTools(row);
          inspector.open=true;
          const summary=inspector.querySelector('summary');
          summary.focus({preventScroll:true});
          inspector.scrollIntoView({block:'start'});
        };
        if(ruled){
          const pieces=segments[rowIndex];
          for(const [index,piece] of pieces.entries()){
            if(printedLine!==piece.line){
              printedLine=piece.line;
              lineBox=make('span','print-line');
              lineBox.dataset.line=String(printedLine);
              paragraph.append(lineBox);
            }
            const section=index===0?unit:unit.cloneNode(false);
            if(index>0) uiAttr(section,'aria-label',joinText(nameForVerse,' · ',msg('research.verse'),' ',localizedNumber(row.number),' · ',piece.text));
            section.onclick=unit.onclick;
            if(index>0) section.tabIndex=-1;
            section.textContent=piece.text;
            if(index===pieces.length-1)section.append(piece.text?'\u00a0':'',marker);
            lineBox.append(section);
          }
          continue;
        }
        const words=make('span','mushaf-ayah'); words.textContent=row.text_original;
        const line=make('span','mushaf-verse-line');
        line.append(words,'\u00a0',marker);
        unit.append(line,gloss(row));
        paragraph.append(unit,' ');
      }
      panel.replaceChildren(sheet);
      if(ruled)fitLines();
      names.textContent=chapters.join(' · ');
      uiText(foot,localizedNumber(verse.page));
      lastPage=verse.page;
      fillTranslations();
    }
    uiText(juz,joinText(msg('research.juz'),' ',localizedNumber(verse.juz)));
    for(const mark of panel.querySelectorAll('[aria-current=true]')) mark.removeAttribute('aria-current');
    for(const mark of panel.querySelectorAll('[data-verse-id="'+verse.id+'"]'))mark.setAttribute('aria-current','true');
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
