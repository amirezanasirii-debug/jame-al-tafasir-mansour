import {joinText, localizedNumber, msg, uiAttr, uiText} from './i18n.mjs';
import {normalize} from './research-core.mjs';

function element(tag, label, className) {
  const node=document.createElement(tag);
  if (label!==undefined) uiText(node,label);
  if (className) node.className=className;
  return node;
}

export function detailsFor(label, className, open=false) {
  const details=element('details',undefined,className);
  details.append(element('summary',label));
  details.open=open;
  return details;
}

export function wireResearchMenu(dialog, items) {
  const field=element('input');
  field.type='search';
  field.className='fusion-menu-search';
  uiAttr(field,'aria-label',msg('fusion.findCommand'));
  uiAttr(field,'placeholder',msg('fusion.findCommand'));
  const empty=element('p',msg('fusion.noCommands'),'footnote');
  empty.setAttribute('role','status');empty.hidden=true;
  items.before(field);items.after(empty);
  const buttons=[...items.querySelectorAll('button')];
  function filter() {
    const query=normalize(field.value.trim());
    for (const button of buttons) button.hidden=!normalize(button.textContent).includes(query);
    empty.hidden=buttons.some(b=>!b.hidden);
  }
  field.addEventListener('input',filter);
  dialog.addEventListener('close',()=>{field.value='';filter();});
  document.addEventListener('mansour-view',({detail})=>{
    for (const b of buttons) {
      if (b.dataset.destination===detail) b.setAttribute('aria-current','page');
      else b.removeAttribute('aria-current');
    }
  });
  dialog.addEventListener('keydown',e=>{
    if(e.key==='Escape' && field.value) {
      e.preventDefault();e.stopPropagation();field.value='';filter();field.focus();return;
    }
    const visible=buttons.filter(b=>!b.hidden);
    if(!visible.length) return;
    const index=visible.indexOf(document.activeElement);
    if(index<0 && document.activeElement!==field) return;
    if(document.activeElement===field && !['ArrowDown','ArrowUp'].includes(e.key)) return;
    if(!['Home','End','ArrowDown','ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const next=e.key==='Home'?0:e.key==='End'?visible.length-1:
      e.key==='ArrowDown'?(index+1)%visible.length:(index<=0?visible.length-1:index-1);
    visible[next].focus();
  });
}

export function sourceCards(select) {
  const group=detailsFor(msg('fusion.sources'),'fusion-sources');
  const cards=element('div',undefined,'fusion-cards');
  for (const option of select.options) {
    if (!option.value) continue;
    const card=element('button',option.textContent);
    card.type='button';card.dataset.source=option.value;
    card.onclick=()=>{
      select.value=option.value;
      select.dispatchEvent(new Event('change',{bubbles:true}));
    };
    cards.append(card);
  }
  function sync() {
    for(const card of cards.children) card.setAttribute('aria-pressed',String(card.dataset.source===select.value));
  }
  select.addEventListener('change',sync);
  group.addEventListener('toggle',sync);
  group.append(cards);sync();
  return group;
}

export function prepareEvidence(node, ayah, notebook, openNotebook) {
  const columns=node.classList.contains('tafsir-columns');
  if (!columns) return node;
  const buttons=[...node.querySelectorAll('.capture-source:not(:disabled)')];
  for (const text of node.querySelectorAll('.source-text')) {
    if(text.textContent.length<=600) continue;
    const fold=detailsFor(msg('fusion.fullExcerpt'),'fusion-long');
    const preview=element('span',text.textContent.slice(0,200).trimEnd()+'…','fusion-preview');
    fold.firstChild.append(preview);
    text.before(fold);fold.append(text);
  }
  const shell=element('div',undefined,'fusion-research');
  const steps=detailsFor(msg('fusion.trail'),'fusion-trail',false);
  const list=element('ol');
  list.append(element('li',joinText(msg('research.verse'),' ',localizedNumber(ayah.surah_id),' / ',localizedNumber(ayah.number))),
    element('li',msg(buttons.length?'fusion.located':'fusion.noExcerpt')));
  const saved=element('li');
  function refreshNotes() {
    const notes=notebook?.cited(ayah.surah_id,ayah.number) || [];
    saved.replaceChildren(element('span',notes.length?msg('fusion.saved',notes.length):msg('fusion.unfiled')));
    for (const note of notes) {
      const link=element('button',note.title || msg('folio.untitled_note'));
      link.type='button';link.onclick=()=>openNotebook(note.id);saved.append(link);
    }
  }
  steps.addEventListener('toggle',()=>{if(steps.open)refreshNotes();});
  refreshNotes();
  list.append(saved);steps.append(list);shell.append(steps,node);
  return shell;
}

export function groupLibrary(list, books, openGroups) {
  const cards=[...list.children];
  const shelves=new Map();
  for (let i=0;i<books.length && i<cards.length;i++) {
    const subject=books[i].subjects?.[0] || '';
    if(!shelves.has(subject)) {
      const shelf=detailsFor(subject || msg('fusion.uncategorized'),'fusion-shelf',openGroups.has(subject));
      shelf.addEventListener('toggle',()=>{if(shelf.isConnected) {
        if(shelf.open) openGroups.add(subject);else openGroups.delete(subject);
      }});
      shelves.set(subject,shelf);list.append(shelf);
    }
    shelves.get(subject).append(cards[i]);
  }
}
