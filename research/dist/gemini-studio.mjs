import {msg,uiText,uiAttr,interfaceLocale} from './i18n.mjs';
import {nativeClient,request} from './gemini-client.mjs';
import {collectPageEvidence,verseScope} from './gemini-grounding.mjs';
import {buildGeminiPrompt} from './gemini-prompts.mjs';
import {renderAnswer} from './gemini-renderer.mjs';

const $=id=>document.getElementById(id);
const phrase=k=>msg('gm.'+k);
const t=k=>String(phrase(k));
const node=(tag,cls='',key)=>{
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(key)uiText(el,phrase(key));
  return el;
};
function button(key,fn,cls=''){
  const b=node('button',cls,key);
  b.type='button';b.onclick=fn;return b;
}
function status(){
  const el=node('p','gm-status');
  el.setAttribute('role','status');return el;
}
function field(label,input){
  const l=node('label');
  l.append(node('span','',label),input);return l;
}
function optionList(values,initial,literal=false){
  const select=node('select');
  for(const v of values){
    const opt=node('option','',literal?null:v);
    if(literal)opt.textContent=v;
    opt.value=v;select.append(opt);
  }
  if(values.includes(initial))select.value=initial;
  return select;
}
const prefsKey='mansour-gemini-preferences';
function readPrefs(){
  try{return JSON.parse(localStorage.getItem(prefsKey))||{};}catch{return {};}
}
const models=['gemini-helium','gemini-4-neon'];
const levels=['minimal','low','medium'];
function options(){
  const {model,thinkingLevel}=readPrefs();
  return {model:models.includes(model)?model:models[0],thinkingLevel:levels.includes(thinkingLevel)?thinkingLevel:'low'};
}

let client,env;
const controllers=new Map();
function stopAll(){
  for(const c of controllers.values())c.abort();
  controllers.clear();
}
function track(owner){
  const c=new AbortController();
  controllers.set(owner,c);
  return c;
}
function label(id,s){
  return ['['+id+']',s.bookTitle,s.volume!=null&&s.volume!=='—'?t('volume')+' '+s.volume:'',
    s.page!=null&&s.page!=='—'?(s.pdf?'PDF ':t('pageNo')+' ')+s.page:''].filter(Boolean).join(' · ');
}
async function availability(box,configure){
  const paint=k=>uiText(box,phrase(k));
  try{
    const info=await client?.getStatus();
    const ready=!!info?.configured;
    box.replaceChildren();
    paint(!client?'web':ready?(info.source==='env'?'env':'ready'):'need');
    box.classList.toggle('gm-ready',ready);
    if(info?.maskedHint)box.append(' ',info.maskedHint);
    if(configure)configure.hidden=!client||ready;
    return ready;
  }catch{paint('failed');return false;}
}

export function setupGemini(context){
  client=nativeClient();env=context;
  const settings=node('section','gm gm-settings');
  settings.id='gm-settings';
  const state=status(),key=node('input');
  key.type='password';key.autocomplete='off';key.spellcheck=false;
  key.maxLength=512;key.dir='ltr';key.id='gm-key';
  const model=optionList(models,options().model,true);
  const level=optionList(levels,options().thinkingLevel);
  const mode=optionList(['offline','online'],readPrefs().defaultMode);
  const persist=()=>{
    try{
      localStorage.setItem(prefsKey,JSON.stringify({model:model.value,thinkingLevel:level.value,defaultMode:mode.value}));
    }catch{uiText(state,phrase('localError'));}
  };
  for(const item of [model,level,mode])item.onchange=persist;
  const grid=node('div','gm-grid');
  grid.append(field('model',model),field('level',level),field('default',mode));
  let hideTimer;
  function hide(){key.type='password';uiText(show,phrase('show'));clearTimeout(hideTimer);}
  const show=button('show',()=>{
    if(key.type==='text')return hide();
    key.type='text';uiText(show,phrase('hide'));hideTimer=setTimeout(hide,8000);
  });
  const bar=node('div','gm-actions'),result=status();
  async function save(remove){
    hide();persist();stopAll();
    const value=key.value.trim();key.value='';
    test.disabled=del.disabled=true;
    const c=track(settings);
    try{
      if(remove||value)await client.setApiKey(remove?'':value);
      if(remove){mode.value='offline';persist();}
      const ready=await availability(state);
      result.replaceChildren();
      if(!remove&&ready&&!c.signal.aborted){
        uiText(result,phrase('busy'));
        await request(client,options(),{test:true,signal:c.signal});
        uiText(result,phrase('ok'));
      }
    }catch{uiText(result,phrase(c.signal.aborted?'stopped':'failed'));}
    finally{controllers.delete(settings);test.disabled=del.disabled=false;}
  }
  const test=button('test',()=>save(false),'gm-primary');
  const del=button('remove',()=>save(true));
  const row=node('div','gm-key');
  row.append(field('key',key),show);bar.append(test,del);
  settings.append(node('h3','','studio'),state);
  if(client)settings.append(node('p','','privacy'),row,grid,bar,result);
  $('settings').querySelector('.section-intro').after(settings);
  availability(state);
  document.addEventListener('mansour-view',()=>{
    for(const box of document.querySelectorAll('.gm-panel,.gm-page>div'))box.ongmcheck?.();
  });
  document.addEventListener('mansour-leave',()=>{key.value='';hide();stopAll();});
  window.addEventListener('pagehide',()=>{key.value='';stopAll();});
  new MutationObserver(()=>{
    for(const [owner,c] of controllers)if(!owner.isConnected)c.abort();
  }).observe(document.body,{childList:true,subtree:true});
}

export function verseAssistant(root,params){
  const original=node('div','gm-local');
  original.append(...root.childNodes);
  const tabs=node('div','gm gm-tabs');
  const remote=node('section','gm gm-panel');
  const local=button('offline',()=>change(false));
  const online=button('online',()=>change(true));
  tabs.append(local,online);root.append(tabs,original,remote);
  function change(ai){
    if(online.getAttribute('aria-pressed')===String(ai))return;
    local.setAttribute('aria-pressed',String(!ai));
    online.setAttribute('aria-pressed',String(ai));
    remote.hidden=!ai;original.hidden=ai;
    controllers.get(remote)?.abort();remote.replaceChildren();
    if(ai)panel(remote,params,null);
  }
  change(!!client&&readPrefs().defaultMode==='online');
}

export function pageAssistant(target,page){
  const id='gm-'+target.id;
  const prev=$(id);
  if(prev){controllers.get(prev.lastElementChild)?.abort();prev.remove();}
  if(!page?.text?.trim())return;
  const box=node('details','gm gm-page');box.id=id;
  const area=node('div');
  box.append(node('summary','','page'),area);
  box.ontoggle=()=>{
    if(box.open&&!area.childElementCount)panel(area,null,page);
    if(!box.open)controllers.get(area)?.abort();
  };
  target.before(box);
}

function panel(box,params,page){
  const state=status();
  const configure=button('config',()=>{
    env.setView('settings');
    $('gm-settings').scrollIntoView({block:'center'});$('gm-key')?.focus();
  });
  const ask=node('textarea');ask.maxLength=1500;ask.rows=3;ask.dir='auto';
  uiAttr(ask,'placeholder',phrase('question'));
  const goals=node('div','gm-actions');
  let chosen='summary',rev=0,timer,scope,ready=false;
  const goalsByKey=new Map();
  for(const k of ['summary','compare','context','ethics','words']){
    const b=button(k,()=>{
      chosen=k;ask.value=t(k);refresh();
      for(const [name,item] of goalsByKey)item.setAttribute('aria-pressed',String(name===k));
    });
    goalsByKey.set(k,b);goals.append(b);
  }
  const text=node('div','gm-text');
  const card=node('article','gm-answer'),head=node('div','gm-head');
  const badges=node('div','gm-badges'),details=node('details'),sources=node('div');
  const caption=node('summary','','sources');
  const send=button('send',submit,'gm-primary');
  const stop=button('stop',()=>controllers.get(box)?.abort());
  const model=node('bdi');model.dir='ltr';
  const actions=node('div','gm-actions'),feedback=status();
  const notice=node('p','gm-notice',page?'pageNotice':'notice');
  details.append(caption,sources);
  head.append(node('strong','','response'),model,stop);
  card.append(head,text,node('p','gm-notice','verify'),actions);
  card.hidden=true;configure.hidden=true;send.disabled=true;
  box.append(state,configure);
  if(!client){availability(state);return;}
  box.ongmcheck=()=>availability(state,configure).then(ok=>{ready=ok;send.disabled=!ready||!scope||controllers.has(box);});
  if(!page)box.append(goals,field('question',ask));
  box.append(badges,notice,send,feedback,card,details);
  box.ongmcheck();
  function showSources(map){
    sources.replaceChildren();badges.replaceChildren();
    const counts=new Map();
    for(const [id,s] of Object.entries(map)){
      counts.set(s.bookTitle,(counts.get(s.bookTitle)||0)+1);
      const article=node('article','gm-source');
      article.dataset.cite=id;article.tabIndex=-1;
      const title=node('strong');title.textContent=label(id,s);
      const excerpt=node('p');excerpt.dir='auto';excerpt.textContent=s.excerpt;
      if(s.lang)excerpt.lang=s.lang;
      article.append(title);
      if(s.heading)article.append(document.createTextNode(' · '+s.heading));
      article.append(excerpt);
      if(s.truncated)article.append(node('small','','truncated'));
      sources.append(article);
    }
    for(const [name,n] of counts){
      const badge=node('span');badge.textContent=name+' ('+n.toLocaleString(interfaceLocale())+')';
      badges.append(badge);
    }
  }
  function jump(id){
    details.open=true;
    const source=sources.querySelector('[data-cite="'+id+'"]');
    source.focus();source.scrollIntoView({block:'center'});
  }
  function refresh(){
    const ticket=++rev;
    clearTimeout(timer);scope=null;send.disabled=true;card.hidden=true;
    uiText(caption,phrase('sources'));feedback.replaceChildren();showSources({});
    timer=setTimeout(async()=>{
      if(!box.isConnected||ticket!==rev)return;
      const question=page?t('page'):ask.value.trim()||t(chosen);
      const mode=page?'page_summary':chosen==='compare'?'compare':'qa';
      try{
        const result=page?{anchor:{label:page.bookTitle},evidenceMap:collectPageEvidence(page)}:
          await verseScope({...params,t,question,mode,translation:$('translation').value,
            selected:[$('tafsir-one').value,$('tafsir-two').value],words:chosen==='words'});
        if(ticket!==rev||!box.isConnected)return;
        showSources(result.evidenceMap);
        if(mode==='compare'){
          const anchor=node('article','gm-source');
          for(const value of [result.anchor.label,result.anchor.arabic,result.anchor.translation]){
            if(!value)continue;
            const p=node('p');p.dir='auto';p.textContent=value;anchor.append(p);
          }
          sources.prepend(anchor);
        }
        if(!Object.keys(result.evidenceMap).length){uiText(feedback,phrase('empty'));return;}
        scope={...result,mode,question};
        send.disabled=!ready;
      }catch{if(ticket===rev)uiText(feedback,phrase('empty'));}
    },160);
  }
  function lock(busy){
    stop.hidden=!busy;send.disabled=busy||!scope||!ready;ask.disabled=busy;
    goals.querySelectorAll('button').forEach(b=>b.disabled=busy);
  }
  async function submit(){
    if(!scope||!ready||controllers.has(box))return;
    const current=scope,{evidenceMap:map,question}=current;
    const c=track(box),opts=options();lock(true);
    model.textContent=opts.model;card.hidden=false;
    text.replaceChildren();actions.replaceChildren();
    uiText(feedback,phrase('busy'));uiText(caption,phrase('sent'));
    try{
      let shown=0;
      const raw=await request(client,{...opts,...buildGeminiPrompt(current)},{
        signal:c.signal,onDelta:chunk=>{
          const end=chunk.lastIndexOf('\n');
          if(end<=shown||c.signal.aborted||!box.isConnected)return;
          shown=end;
          renderAnswer(text,chunk.slice(0,end),map,{jump,t,label});
        }
      });
      if(c.signal.aborted||!box.isConnected)return;
      const out=renderAnswer(text,raw,map,{jump,t,label});
      feedback.replaceChildren();
      if(!out.ids.length && raw.trim()==='در منابع انتخاب‌شدهٔ این آیه/صفحه، پاسخ مستقیمی برای این بخش یافت نشد.')return;
      if(!out.valid || (current.mode==='compare' && new Set(out.ids.map(id=>map[id].bookId)).size<2)){
        uiText(feedback,phrase('invalid'));return;
      }
      const refLine=id=>label(id,map[id])+'\n'+map[id].excerpt;
      const refs=out.ids.map(refLine);
      const body=[t('response')+' · '+opts.model,current.anchor.label,question,out.text,...refs].join('\n\n');
      actions.append(button(page?'pageSave':'save',()=>{
        const ref=out.ids.map(id=>map[id].ref).find(Boolean);
        const id=env.notebook.capture({title:question,body,ref});
        uiText(feedback,phrase(id?'saved':'localError'));
      }),button(page?'pageCopy':'copy',async()=>{
        const copy=[t('response')+' · '+opts.model,current.anchor.label,question,out.text,t('sent'),...Object.keys(map).map(refLine)].join('\n\n');
        try{await env.copyText(copy);uiText(feedback,phrase('copied'));}
        catch{uiText(feedback,phrase('localError'));}
      }));
      if(!page)actions.append(button('again',()=>{ask.focus();ask.select();}));
    }catch{
      card.hidden=true;text.replaceChildren();
      uiText(feedback,phrase(c.signal.aborted?'stopped':'failed'));
    }finally{controllers.delete(box);lock(false);}
  }
  ask.oninput=refresh;
  if(!page)goals.firstChild.click();else refresh();
}
