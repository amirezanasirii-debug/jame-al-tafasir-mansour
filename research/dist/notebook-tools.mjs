import {msg,uiText,uiAttr} from './i18n.mjs';
import {tableMarkdown,literalMatches,replaceLiteral,MAX_NOTE_LENGTH} from './research-document.mjs';

export function setupNotebookTools(host,{toast}) {
  const text=host.querySelector('#nb-text'),bar=host.querySelector('.nb-format');
  if(!text||!bar)return;
  const button=(parent,key,action)=>{const b=document.createElement('button');b.type='button';uiText(b,msg('editor.'+key));b.onclick=action;parent.append(b);return b};
  const dialog=document.createElement('dialog');dialog.className='nb-tool-dialog';host.append(dialog);
  let savedSelection=[0,0],history=[],position=-1,restoring=false;
  const state=()=>({text:text.value,start:text.selectionStart,end:text.selectionEnd});
  const record=()=>{if(restoring||history[position]?.text===text.value)return;history=history.slice(0,position+1);history.push(state());if(history.length>40)history.shift();position=history.length-1;sync()};
  const undo=button(bar,'undo',()=>restore(-1)),redo=button(bar,'redo',()=>restore(1));
  function sync(){undo.disabled=text.readOnly||position<=0;redo.disabled=text.readOnly||position>=history.length-1;table.disabled=text.readOnly;}
  function restore(step){if(text.readOnly||!history[position+step])return;position+=step;const s=history[position];restoring=true;text.value=s.text;text.dispatchEvent(new Event('input',{bubbles:true}));restoring=false;showText();text.focus();text.setSelectionRange(s.start,s.end);sync();}
  function showText(){if(text.hidden)host.querySelector('#nb-preview-toggle').click();}
  function insert(value){if(text.readOnly)return;if(text.value.length-(savedSelection[1]-savedSelection[0])+value.length>MAX_NOTE_LENGTH){toast(msg('editor.tooLong'));return false;}showText();text.setRangeText(value,...savedSelection,'end');text.dispatchEvent(new Event('input',{bubbles:true}));text.focus();return true;}
  function open(key){if(document.querySelector('dialog[open]'))return false;savedSelection=[text.selectionStart,text.selectionEnd];dialog.replaceChildren();const h=document.createElement('h2');h.id='nb-tool-title';uiText(h,msg('editor.'+key));dialog.append(h);dialog.setAttribute('aria-labelledby',h.id);return true;}
  const field=(parent,key,type='text',value='')=>{const label=document.createElement('label'),input=document.createElement('input');uiText(label,msg('editor.'+key));input.type=type;input.value=value;input.dir='auto';label.append(input);parent.append(label);return input;};
  const close=()=>button(dialog,'close',()=>dialog.close());
  const table=button(bar,'table',()=>{
    if(text.readOnly||!open('table'))return;
    const form=document.createElement('form');dialog.append(form);
    const dimensions=document.createElement('div');dimensions.className='nb-tool-fields';form.append(dimensions);
    const rows=field(dimensions,'rows','number','2'),cols=field(dimensions,'columns','number','2');
    rows.min=1;rows.max=20;cols.min=1;cols.max=8;rows.required=cols.required=true;
    const grid=document.createElement('div');grid.className='nb-table-grid';form.append(grid);
    const draw=()=>{if(!rows.checkValidity()||!cols.checkValidity())return;const old=new Map([...grid.querySelectorAll('input')].map(i=>[i.dataset.cell,i.value]));grid.replaceChildren();grid.style.setProperty('--columns',cols.value);
      for(let r=0;r<=+rows.value;r++)for(let c=0;c<+cols.value;c++){const i=document.createElement('input');i.dir='auto';i.maxLength=2000;i.dataset.cell=r+':'+c;i.value=old.get(i.dataset.cell)||'';uiAttr(i,'aria-label',msg(r===0?'editor.headerCell':'editor.bodyCell',r||c+1,c+1));grid.append(i);}}
    rows.onchange=cols.onchange=draw;draw();
    const submit=button(form,'insert',()=>{});submit.type='submit';
    form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity())return;draw();const values=[...grid.querySelectorAll('input')].map(i=>i.value),data=[];for(let i=0;i<values.length;i+=+cols.value)data.push(values.slice(i,i+ +cols.value));if(insert('\n'+tableMarkdown(data)+'\n'))dialog.close();};
    close();dialog.showModal();grid.querySelector('input').focus();
  });
  button(bar,'find',()=>{
    if(!open('find'))return;
    const query=field(dialog,'query'),replacement=field(dialog,'replacement');replacement.maxLength=MAX_NOTE_LENGTH;
    const status=document.createElement('p');status.setAttribute('role','status');dialog.append(status);
    const update=()=>{const count=literalMatches(text.value,query.value).length;uiText(status,msg('editor.matches',count));next.disabled=!count;replace.disabled=text.readOnly||!count;};
    const next=button(dialog,'next',()=>{const found=literalMatches(text.value,query.value),start=found.find(i=>i>=savedSelection[1])??found[0];if(start===undefined)return;showText();text.setSelectionRange(start,start+query.value.length);savedSelection=[start,start+query.value.length];uiText(status,msg('editor.position',found.indexOf(start)+1,found.length));});
    const replace=button(dialog,'replaceAll',()=>{try{if(text.readOnly)return;const result=replaceLiteral(text.value,query.value,replacement.value);text.value=result.text;text.dispatchEvent(new Event('input',{bubbles:true}));update();}catch{uiText(status,msg('editor.tooLong'));}});
    query.oninput=update;update();close();dialog.showModal();query.focus();
  });
  text.addEventListener('input',record);
  host.addEventListener('mansour-note-open',()=>{history=[state()];position=0;sync();});
  // Capture before the global Quran bookmark shortcut: Ctrl+B belongs to the active editor.
  host.addEventListener('keydown',e=>{
    if(e.target!==text||text.readOnly||e.isComposing||!(e.ctrlKey||e.metaKey)||e.altKey)return;
    const k=e.key.toLowerCase(), action=k==='z'?()=>restore(e.shiftKey?1:-1):k==='y'?()=>restore(1):k==='b'?()=>bar.querySelector('[data-wrap="**"]').click():k==='i'?()=>bar.querySelector('[data-wrap="*"]').click():null;
    if(action){e.preventDefault();e.stopPropagation();action();}
  },true);
  // Existing formatting buttons use the same autosave and history pipeline.
  bar.querySelectorAll('[data-wrap],[data-prefix]').forEach(b=>b.addEventListener('click',record));
  history=[state()];position=0;sync();
}
