import {DESTINATIONS, ROUTES, messages} from './adaptive-labels.mjs';
import {icon} from './adaptive-icons.mjs';

const icons = {home:'home', read:'book', investigate:'layers', compose:'pen', more:'grid',
  library:'library', tafsir:'layers', lexicon:'type', search:'search', notebook:'pen'};

export function setupAdaptiveNavigation({mode, view, home, reader, notebook}) {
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
  paper.append(session, side);
  hub.after(home.querySelector('.observatory-head'));
  const cover = make('div','adaptive-cover');
  const sessionLabel = make('span','adaptive-session-label');
  label(sessionLabel,'currentStudy');
  const heading = session.querySelector('h2');
  const address = session.querySelector('.folio-address');
  const jump = session.querySelector('.jump-home');
  const identity = make('div','adaptive-identity');
  cover.append(sessionLabel, identity);
  identity.append(heading,address);
  session.querySelector('.open-heading').replaceWith(cover);
  session.querySelector('.welcome-actions').append(jump);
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
  command.append(readerTools);
  const related = make('nav','adaptive-related');
  label(related,'evidence','aria-label');
  button(related,'tafsir','book',railActions.tafsir);
  button(related,'evidence','layers',() => {
    navigate('investigate');
    select('#tabs [data-tab=references]').click();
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
  const toggle = button(floating, 'openCommands', 'search', () => expand(choices.hidden), false);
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
  dock.append(floating, nav);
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
  translate();
  sync();
}
