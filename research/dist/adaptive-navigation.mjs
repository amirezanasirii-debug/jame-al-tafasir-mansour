import {DESTINATIONS, ROUTES, messages} from './adaptive-labels.mjs';
import {matchesIndex,indexFilter} from './reflections.mjs';
import {icon} from './adaptive-icons.mjs';

const icons = {home:'home', read:'book', investigate:'layers', compose:'pen', more:'grid',
  library:'library', tafsir:'layers', lexicon:'type', search:'search', notebook:'pen'};

import {localizedNumber,interfaceLocale} from './i18n.mjs';

// Locally drawn contour lines on the edges of the reading surface.
function contours(){
  const layer=document.createElement('div');
  layer.className='ink-tides';
  layer.setAttribute('aria-hidden','true');
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 400 320');
  svg.setAttribute('preserveAspectRatio','none');
  for(let i=0;i<34;i++){
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',`M-12 ${16+i*4} C${135-i*2} ${48+i*4},${68-i*3} ${-12+i*2},${270-i*3} -12 M412 ${105+i*4} C${298+i*3} ${116+i*6},${409-i*3} ${278+i*2},${160+i*4} 332`);
    svg.append(path);
  }
  layer.append(svg);
  return layer;
}

function browseQuran(hub,rail,side,content,go,navigate,selected){
  const bar=document.createElement('div'), list=document.createElement('div');
  bar.className='folio-switch';
  list.className='folio-index';
  hub.append(bar,list,rail,side);
  const filter=indexFilter(bar,draw);
  const chapters=content.surahs.map(s=>content.ayahs.find(a=>a.surah_id===s.id));
  const parts=Array.from({length:30},(_,i)=>content.ayahs.find(a=>a.juz===i+1));
  const titles={
    'fa-IR':['سوره‌ها','جزءها','میز پژوهش','همهٔ سوره‌ها','همهٔ جزءها','آیه','صفحه','جزء'],
    ar:['السور','الأجزاء','البحث والدراسة','كل السور','كل الأجزاء','آية','صفحة','الجزء'],
    en:['Surahs','Juz','Research','All surahs','All parts','verses','Page','Juz']
  };
  let active=0,expanded=false;
  const tabs=[0,1,2].map(n=>{
    const button=document.createElement('button');
    button.type='button';
    button.onclick=()=>{active=n;expanded=false;draw(true)};
    bar.append(button);
    return button;
  });
  function draw(changed){
    const query=filter(active,changed===true);
    const t=titles[interfaceLocale()]||titles['fa-IR'];
    tabs.forEach((b,n)=>{b.textContent=t[n];b.setAttribute('aria-pressed',String(n===active))});
    list.hidden=active===2;
    rail.hidden=side.hidden=!list.hidden;
    list.replaceChildren();
    if(list.hidden)return;
    const all=active===0?chapters:parts;
    const items=query.term?all.filter(a=>matchesIndex(query.term,active?a.juz:a.surah_id,active?'':content.surahs[a.surah_id-1].name_ar)):all;
    if(!items.length)query.empty();
    const current=selected();
    const num=n=>String(localizedNumber(n));
    const fragment=document.createDocumentFragment();
    for(const a of items.slice(0,expanded||query.term?items.length:6)){
      const s=content.surahs[a.surah_id-1];
      const row=document.createElement('button');
      row.type='button';
      row.className='index-leaf';
      const seal=document.createElement('span'),name=document.createElement('b'),info=document.createElement('small');
      seal.textContent=num(active?a.juz:s.id);
      name.textContent=active?t[7]+' '+num(a.juz):s.name_ar;
      if(!active)name.lang='ar';
      info.textContent=(active?s.name_ar+' · '+num(a.number):num(s.ayah_count)+' '+t[5])+'   ·   '+t[6]+' '+num(a.page);
      if(active?current.juz===a.juz:current.surah_id===s.id)row.setAttribute('aria-current','location');
      row.append(seal,name,info);
      row.insertAdjacentHTML('beforeend',icon('chevron'));
      row.onclick=()=>{go(a.surah_id,a.number);navigate('read');requestAnimationFrame(()=>document.querySelector('main').scrollTo(0,0))};
      fragment.append(row);
    }
    if(!expanded&&!query.term&&items.length>6){
      const more=document.createElement('button');
      more.type='button';more.textContent=t[3+active];more.className='index-more';
      more.onclick=()=>{expanded=true;draw();list.children[6].focus()};
      fragment.append(more);
    }
    list.append(fragment);
  }
  draw();
  document.addEventListener('mansour-view',e=>{if(e.detail==='home')draw()});
  new MutationObserver(draw).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
}

export function setupAdaptiveNavigation({mode, view, home, reader, notebook, content, go, selected}) {
  const body = document.body;
  const main = document.querySelector('main');
  const oldHeader = main.querySelector('.topbar');
  const select = selector => document.querySelector(selector);
  const make = (tag, className) => Object.assign(document.createElement(tag), {className});
  const stylesheet = Object.assign(document.createElement('link'), {rel:'stylesheet', href:'adaptive-navigation.css'});
  document.head.append(stylesheet);
  const labels = [];
  function label(node, key, attribute) {
    labels.push({node, key, attribute});
  }
  function translate() {
    const copy = messages(document.documentElement.lang);
    for (const {node, key, attribute} of labels) {
      if (attribute) node.setAttribute(attribute, copy[key]);
      else node.textContent = copy[key];
    }
  }
  function button(parent, key, shape, run, withText = true) {
    const el = make('button', 'adaptive-action');
    el.type = 'button';
    el.dataset.action = key;
    el.innerHTML = icon(shape);
    if (withText) {
      const caption = document.createElement('span');
      label(caption, key);
      el.append(caption);
    } else label(el, key, 'aria-label');
    el.onclick = run;
    parent.append(el);
    return el;
  }
  const head = make('header', 'adaptive-header');
  const brand = button(head, 'app', 'book', () => view('home'));
  brand.classList.add('adaptive-brand');
  const appearance = button(head, 'readSettings', 'type', () => oldHeader.querySelector('.study-nav button:last-child').click(), false);
  const more = select('#tools-menu');
  head.append(more);
  main.prepend(head);
  const tools = make('details', 'adaptive-tools');
  const summary = document.createElement('summary');
  label(summary, 'accessibilityTitle');
  main.append(tools);
  tools.append(summary, oldHeader);
  // The original buttons retain their handlers, including the reader's history trail.
  oldHeader.append(select('.mobile-trail'));
  const drawer = select('#tools-drawer');
  let moreOpener = more;
  more.addEventListener('pointerdown', () => { moreOpener = more; });
  drawer.addEventListener('close', () => moreOpener.focus());
  const hub = make('div', 'adaptive-split');
  const rail = make('nav', 'adaptive-rail');
  label(rail, 'accessibilityTitle', 'aria-label');
  const session = home.querySelector('.open-folio');
  const side = home.querySelector('.session-sidebar');
  const paper = make('div', 'adaptive-paper');
  session.before(hub);
  hub.append(paper, rail);
  paper.append(session);
  hub.append(side);
  hub.after(home.querySelector('.observatory-head'));
  const cover = make('div','adaptive-cover');
  const sessionLabel = make('span','adaptive-session-label');
  label(sessionLabel,'currentStudy');
  const heading = session.querySelector('h2');
  const address = session.querySelector('.folio-address');
  const jump = session.querySelector('.jump-home');
  const identity = make('div','adaptive-identity');
  cover.append(sessionLabel,identity,jump);
  const search=home.querySelector('.command-line');
  search.setAttribute('role','search');
  search.querySelector('input').maxLength=180;
  search.addEventListener('submit',()=>{
    const panel=select('#fts-panel');
    if(!search.querySelector('input').value.trim())return;
    panel.querySelector('input[name=term]').blur();
    // The view restores its old scroll offset on the next frame.
    requestAnimationFrame(()=>{
      if(body.dataset.view==='library')panel.querySelector('[role=status]').scrollIntoView({block:'start'});
    });
  });
  search.querySelector('button').insertAdjacentHTML('afterbegin',icon('search'));
  session.prepend(contours(),search);
  const translation=make('p','home-translation');
  translation.dir='auto';
  const original=select('#translation-text');
  const translationChoice=select('#translation');
  const copyTranslation=()=>{translation.textContent=original.textContent;translation.title=translationChoice.selectedOptions[0]?.textContent||''};
  new MutationObserver(copyTranslation).observe(original,{childList:true,subtree:true,characterData:true});
  copyTranslation();
  const passage=make('div','home-passage');
  passage.tabIndex=0;
  const verse=session.querySelector('.home-verse');
  verse.before(passage);
  passage.append(verse,translation);
  identity.append(heading,address);
  session.querySelector('.open-heading').replaceWith(cover);
  browseQuran(hub,rail,side,content,go,navigate,selected);
  const railActions = {
    library: () => view('library'),
    tafsir: () => { navigate('investigate'); select('#tabs [data-tab=tafsir]').click(); },
    lexicon: () => view('words'),
    search: () => home.querySelector('[data-command=source-search]').click(),
    notebook: notebook && (() => mode('compose'))
  };
  for (const key of DESTINATIONS) {
    const action = button(rail, key, icons[key], railActions[key]);
    action.disabled = !railActions[key];
  }
  for (const key of ['surah','verse']) select('#' + key).closest('label').hidden = false;
  const readerTools = make('details','adaptive-reader-tools');
  const readerSummary = document.createElement('summary');
  label(readerSummary,'readSettings');
  readerTools.append(readerSummary);
  const command = reader.querySelector('.reader-command');
  readerTools.append(command.querySelector('.reader-find'), command.querySelector('.folio-controls'),
    reader.querySelector('.reading-formats'),reader.querySelector('.verse-tool-menu'));
  const sheets=make('div','folio-sheets');
  const profile=select('#surah-profile');
  sheets.append(readerTools,profile);
  profile.querySelector('summary').after(select('.surah-dossier'));
  command.append(sheets);
  for(const sheet of [readerTools,profile]){
    sheet.addEventListener('toggle',()=>{
      if(sheet.open) (sheet===profile ? readerTools : profile).open=false;
    });
  }
  reader.addEventListener('click',event=>{
    if(event.target.closest('.verse-study')) requestAnimationFrame(()=>{
      const panel=reader.querySelector('.research-card');
      if(panel?.getClientRects().length) panel.scrollIntoView({block:'start'});
    });
  });
  const related = make('nav','adaptive-related');
  label(related,'evidence','aria-label');
  button(related,'tafsir','book',railActions.tafsir);
  button(related,'evidence','layers',() => {
    navigate('investigate');
    select('#tabs [data-tab=noor]').click();
  });
  button(related,'notes','pen',() => {
    navigate('investigate');
    const draft = reader.querySelector('.folio-draft');
    draft.open = true;
    select('#note-text').focus();
  });
  const relatedAnchor = reader.querySelector('.folio-draft') || reader.querySelector('.quran-card');
  if (relatedAnchor) relatedAnchor.before(related);
  else reader.append(related);

  const dock = make('footer', 'adaptive-dock');
  const floating = make('div', 'adaptive-commands');
  const nav = make('nav', 'adaptive-nav');
  label(nav, 'app', 'aria-label');
  const choices = make('div', 'adaptive-choices');
  choices.id = 'adaptive-quick-actions';
  const toggle = button(floating, 'openCommands', 'grid', () => expand(choices.hidden), false);
  toggle.setAttribute('aria-controls', choices.id);
  function expand(open, restore = false) {
    choices.hidden = !open;
    dock.classList.toggle('commands-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', messages(document.documentElement.lang)[open ? 'closeCommands' : 'openCommands']);
    if (open) choices.querySelector('button').focus({preventScroll:true});
    else if (restore) toggle.focus({preventScroll:true});
  }
  function navigate(route) {
    expand(false);
    tools.open = false;
    if (route === 'more') {
      moreOpener = nav.querySelector('[data-action=more]');
      more.click();
    } else {
      if (route === 'home') view('home');
      else mode(route);
      const target = route === 'investigate' ? reader.querySelector('.research-card') :
        select('.view:not([hidden])');
      if (target) {
        target.tabIndex = -1;
        target.focus({preventScroll:true});
        if (route === 'investigate') requestAnimationFrame(() => {
          if (document.activeElement === target) target.scrollIntoView({block:'start'});
        });
      }
    }
    sync();
  }
  for (const [key, route] of [['openReading','read'],['openNotes','compose'],['openEvidence','investigate']]) {
    button(choices, key, icons[route], () => navigate(route), false);
  }
  floating.append(choices);
  for (const route of ROUTES) button(nav, route, icons[route], () => navigate(route));
  head.insertBefore(floating,appearance);
  dock.append(nav);
  body.append(dock);
  body.classList.add('android-adaptive');
  expand(false);

  function sync() {
    const dialog = select('dialog[open]');
    const screen = body.dataset.view;
    const investigation = screen === 'reader' && body.dataset.mode === 'investigate';
    const current = drawer.open ? 'more' : screen === 'reader' ? body.dataset.mode :
      screen === 'notebook' ? 'compose' : screen === 'home' ? 'home' : 'more';
    for (const el of nav.children) {
      if(el.hasAttribute('data-orbit-dest'))continue;
      if (el.dataset.action === current) el.setAttribute('aria-current','page');
      else el.removeAttribute('aria-current');
    }
    const editor = document.activeElement?.matches('textarea,input:not([type]),input[type=text],input[type=number],input[type=search],[contenteditable=true]');
    const suspended = Boolean(dialog || editor || investigation || document.hidden || body.classList.contains('native-away'));
    if (suspended) expand(false);
    floating.hidden = suspended;
    dock.hidden = Boolean(dialog || editor);
    measure();
  }
  function measure() {
    const height = dock.offsetHeight;
    main.style.setProperty('--adaptive-dock-size', height + 'px');
    main.style.setProperty('--adaptive-head-size', head.offsetHeight + 'px');
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    hub.classList.toggle('narrow-rail',main.clientWidth < 22.2 * rem);
  }
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(measure);
    ro.observe(dock);
    ro.observe(head);
  }
  new MutationObserver(sync).observe(body, {attributes:true,attributeFilter:['data-mode','data-view']});
  new MutationObserver(records => {
    if (records.some(r => r.target.tagName === 'DIALOG')) sync();
  }).observe(body, {subtree:true,attributes:true,attributeFilter:['open']});
  new MutationObserver(() => { translate(); expand(false); }).observe(document.documentElement, {attributes:true,attributeFilter:['lang']});
  document.addEventListener('focusin', sync);
  document.addEventListener('focusout', () => queueMicrotask(sync));
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('mansour-host-visibility', e => {body.classList.toggle('native-away', !e.detail);sync();});
  window.addEventListener('resize', measure);
  document.addEventListener('pointerdown', e => { if (!choices.hidden && !floating.contains(e.target)) expand(false); }, true);
  document.addEventListener('focusin', e => { if (!choices.hidden && !floating.contains(e.target)) expand(false); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !choices.hidden) {e.preventDefault();expand(false, true);}
  });
  const back = window.jameBack;
  window.jameBack = () => {
    if (!choices.hidden) {expand(false, true);return true;}
    return typeof back === 'function' ? back() : false;
  };
  appearance.setAttribute('aria-haspopup','dialog');

  // Use the reader's existing actions so drafts, bookmarks and citations share one state.
  const sheet=make('dialog','verse-dialog verse-sheet');
  sheet.setAttribute('aria-labelledby','sheet-address');
  const top=make('div','sheet-heading');
  const title=make('h2','');
  title.id='sheet-address';
  top.append(title);
  const close=button(top,'dismiss','close',()=>sheet.close(),false);
  close.autofocus=true;
  const preview=make('div','sheet-passage');
  preview.tabIndex=0;
  const arabic=make('p','');
  arabic.dir='rtl';arabic.lang='ar';
  const meaning=make('p','');
  meaning.dir='auto';
  const edition=make('small','');
  preview.append(arabic,meaning,edition);
  const actions=make('div','sheet-actions');
  sheet.append(top,preview,actions);
  body.append(sheet);
  function sheetAction(key,shape,run) {
    return button(actions,key,shape,()=>{sheet.close();run()});
  }
  sheetAction('tafsir','layers',railActions.tafsir);
  sheetAction('notes','pen',()=>document.dispatchEvent(new Event('mansour-reflect')));
  const bookmark=sheetAction('markVerse','bookmark',()=>select('#bookmark').click());
  const copyButton=sheetAction('copyVerse','book',()=>select('#copy').click());
  sheet.addEventListener('click',event=>{
    if(event.target!==sheet)return;
    const rect=sheet.getBoundingClientRect();
    if(event.clientY<rect.top || event.clientX<rect.left || event.clientX>rect.right)sheet.close();
  });
  const updateMeaning=()=>{
    meaning.textContent=original.textContent;
    copyButton.disabled=!meaning.textContent;
    edition.textContent=translationChoice.selectedOptions[0]?.textContent || '';
  };
  new MutationObserver(()=>{if(sheet.open)updateMeaning()}).observe(original,{childList:true,subtree:true,characterData:true});
  function openVerseTools(row) {
    const copy=messages(document.documentElement.lang);
    title.textContent=content.surahs[row.surah_id-1].name_ar+' · '+copy.verseNumber+' '+localizedNumber(row.number);
    arabic.textContent=row.text_original;
    updateMeaning();
    bookmark.querySelector('span').textContent=select('#bookmark').textContent;
    sheet.showModal();
    preview.scrollTop=0;
    sheet.scrollTop=0;
  }
  translate();
  sync();
  return {openVerseTools};
}
