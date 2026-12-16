import {icon} from './adaptive-icons.mjs';
import {interfaceLocale,localizedNumber} from './i18n.mjs';
import {normalize} from './research-core.mjs';

const words={
  'fa-IR':['دفتر تدبر','بستن','آیهٔ','آیهٔ قبل','آیهٔ بعد','ترجمه','یادداشت ذخیره شد.','نام یا شمارهٔ سوره','شمارهٔ جزء','نتیجه‌ای پیدا نشد.','پاک کردن','صفحهٔ','خواندن و یادداشت','یادداشت این آیه','نویسه'],
  ar:['دفتر التدبر','إغلاق','الآية','الآية السابقة','الآية التالية','الترجمة','تم حفظ الملاحظة.','اسم السورة أو رقمها','رقم الجزء','لا توجد نتائج.','مسح','الصفحة','القراءة والتدوين','ملاحظة الآية','حرفاً'],
  en:['Reflection journal','Close','Verse','Previous verse','Next verse','Translation','Note saved.','Surah name or number','Juz number','No matches.','Clear','Page','Read and reflect','Verse note','characters']
};
const text=()=>words[interfaceLocale()]||words['fa-IR'];
const num=n=>String(localizedNumber(n));
function node(tag,cls=''){
  const el=document.createElement(tag);
  el.className=cls;
  if(tag==='button')el.type='button';
  return el;
}

export function matchesIndex(query,number,name=''){
  const term=normalize(query).replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)%16));
  if(!term)return true;
  if(/^\d+$/.test(term))return Number(term)===number;
  const key=term.replace(/^(?:سوره|سورۃ|جز[ءئ]?)\s+/, '');
  return /^\d+$/.test(key)?Number(key)===number:normalize(name).includes(key);
}

export function indexFilter(bar,draw){
  const box=node('div','chapter-filter'),field=node('input'),reset=node('button'),info=node('span');
  field.type='search';field.dir='auto';field.maxLength=64;
  reset.innerHTML=icon('close');
  info.setAttribute('role','status');
  box.append(field,reset,info);bar.after(box);
  field.oninput=()=>draw();
  reset.onclick=()=>{field.value='';draw();field.focus()};
  return (active,changed=false)=>{
    if(changed)field.value='';
    box.hidden=active===2;
    const t=text();
    field.placeholder=t[7+Math.min(active,1)];
    field.setAttribute('aria-label',field.placeholder);
    reset.setAttribute('aria-label',t[10]);
    reset.hidden=!field.value;
    info.textContent='';
    return {term:field.value.trim(),empty:()=>{info.textContent=t[9]}};
  };
}

// The original controls keep their listeners and use the same draft and backup keys.
export function setupReflections({selected,content,go,discardDraft,draftStatus}){
  const id=s=>document.getElementById(s);
  const field=id('note-text'), save=id('save-note'), label=document.querySelector('label[for=note-text]');
  const dock=field.parentNode;
  const dialog=node('dialog','reflection');
  dialog.setAttribute('aria-labelledby','reflection-title');
  const head=node('div','rf-head'),title=node('h2'),close=node('button');
  title.id='reflection-title';close.innerHTML=icon('close');close.autofocus=true;
  close.onclick=()=>dialog.close();head.append(title,close);
  const spread=node('div','rf-spread'),paper=node('section','rf-paper'),editor=node('div','rf-editor');
  const address=node('div','rf-address'),verse=node('p','rf-verse');
  verse.dir='rtl';verse.lang='ar';verse.tabIndex=0;
  address.setAttribute('aria-live','polite');
  const translation=node('details','rf-meaning'),caption=node('summary'),meaning=node('p');
  meaning.dir='auto';translation.append(caption,meaning);
  const nav=node('div','rf-nav'),prev=node('button'),next=node('button'),page=node('span');
  nav.append(prev,page,next);
  paper.append(address,verse,translation,nav);
  const foot=node('div','rf-status'),count=node('span'),actions=node('div','rf-actions');
  spread.append(paper,editor);dialog.append(head,spread);document.body.append(dialog);
  const launchers=[];
  function launcher(host){
    if(!host)return;
    const open=node('button','reflect-open');
    open.innerHTML=icon('pen');
    open.append(node('span'));
    open.setAttribute('aria-haspopup','dialog');
    open.onclick=show;
    host.append(open);launchers.push(open);
  }
  launcher(document.querySelector('#home .open-folio'));
  if(!window.MansourAndroid)launcher(document.querySelector('.verse-inspector'));
  function labels(){
    const t=text();
    title.textContent=t[0];
    close.setAttribute('aria-label',t[1]);
    for(const b of launchers)b.querySelector('span').textContent=t[0];
    prev.textContent=t[3];next.textContent=t[4];
    editor.setAttribute('aria-label',t[13]);
  }
  function counter(){
    count.textContent=num(field.value.length)+' '+text()[14];
  }
  function updateMeaning(){
    if(!dialog.open)return;
    const edition=id('translation').selectedOptions[0]?.textContent;
    caption.textContent=edition||text()[5];meaning.textContent=id('translation-text').textContent;
  }
  new MutationObserver(updateMeaning).observe(id('translation-text'),{childList:true,subtree:true,characterData:true});
  function render(){
    if(!dialog.open)return;
    const a=selected(),t=text();
    address.textContent=content.surahs[a.surah_id-1].name_ar+' · '+t[2]+' '+num(a.number);
    verse.textContent=a.text_original;verse.scrollTop=0;
    page.textContent=t[11]+' '+num(a.page);
    prev.disabled=a.id===1;next.disabled=a.id===content.ayahs.length;
    counter();updateMeaning();
    field.removeAttribute('aria-invalid');
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
      verse.animate([{opacity:.45,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:180,easing:'ease-out'});
  }
  function move(step){
    const a=content.ayahs[selected().id-1+step];
    if(!a)return;
    go(a.surah_id,a.number);
    if(prev.disabled)next.focus({preventScroll:true});
    else if(next.disabled)prev.focus({preventScroll:true});
  }
  prev.onclick=()=>move(-1);next.onclick=()=>move(1);
  field.dir='auto';
  field.addEventListener('input',()=>{if(dialog.open){counter();field.removeAttribute('aria-invalid')}});
  discardDraft.addEventListener('click',counter);
  function show(){
    if(dialog.open||document.querySelector('dialog[open]'))return;
    labels();foot.append(draftStatus,count);actions.append(save,discardDraft);
    editor.append(label,field,foot,actions);
    dialog.showModal();render();dialog.scrollTop=0;
  }
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    dock.append(label,field,save,discardDraft,draftStatus);
    field.removeAttribute('aria-invalid');
  });
  document.addEventListener('keydown',event=>{
    if(!dialog.open)return;
    if(event.ctrlKey||event.metaKey){
      if(event.key.toLowerCase()==='s'||event.key==='Enter'){
        event.preventDefault();event.stopPropagation();save.click();
      }
    }
  },true);
  document.addEventListener('mansour-reflect',show);
  document.addEventListener('mansour-verse',render);
  new MutationObserver(labels).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  labels();
  return {
    feedback(message,error=false){
      if(!dialog.open)return;
      draftStatus.textContent=String(message||text()[6]);
      field.setAttribute('aria-invalid',String(error));
      if(error)field.focus();
      counter();
    }
  };
}
