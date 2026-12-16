import {msg,uiText,uiOption,uiAttr} from './i18n.mjs';
import {normalize} from './research-core.mjs';
export const evidenceKinds=['tafsir-excerpt','translation','word'];
export function validateNoorEvidence(value){
 if(value?.format!=='mansour-noor-evidence-v1'||value.completeCorpus!==false||!Array.isArray(value.records)||value.records.length>10000)throw Error('Invalid evidence archive');
 const ids=new Set();
 for(const r of value.records){
  let url;try{url=new URL(r.requestURL)}catch{throw Error('Invalid source URL')}
  if(url.hostname!=='apiquran.inoor.ir'||url.protocol!=='https:'||!evidenceKinds.includes(r.kind)||typeof r.id!=='string'||ids.has(r.id)||typeof r.title!=='string'||typeof r.text!=='string'||r.text.length>100000||!/^[a-f0-9]{64}$/.test(r.responseSha256)||!Number.isFinite(Date.parse(r.retrievedAt)))throw Error('Invalid evidence record');ids.add(r.id);
 }
 return value;
}
export async function renderNoorEvidence({data,plain,notebook,onOpenNote}){
 const archive=validateNoorEvidence(await data('evidence/noor.json')),root=document.createElement('section');root.className='noor-evidence';
 const el=(tag,value)=>{const n=document.createElement(tag);uiText(n,value);return n};
 root.append(el('h3',msg('noor.title')),el('p',msg('noor.scope',archive.records.length)));
 const controls=document.createElement('div');controls.className='nb-tool-fields';root.append(controls);
 const query=document.createElement('input');query.type='search';query.dir='auto';const qlabel=el('label',msg('noor.search'));qlabel.append(query);controls.append(qlabel);
 const kind=document.createElement('select'),label=el('label',msg('noor.kind'));kind.append(uiOption(msg('noor.all'),''));for(const k of evidenceKinds)kind.append(uiOption(msg('noor.kind.'+k),k));label.append(kind);controls.append(label);
 const status=el('p','');status.setAttribute('role','status');root.append(status);const list=document.createElement('div');root.append(list);let limit=20;
 const prepared=archive.records.map(r=>({...r,display:plain(plain(r.text))}));
 const more=el('button',msg('noor.more'));more.onclick=()=>{limit+=20;render()};root.append(more);
 function render(){const q=normalize(query.value),rows=prepared.filter(r=>(!kind.value||r.kind===kind.value)&&normalize(r.title+' '+r.book+' '+r.display).includes(q));uiText(status,msg('noor.results',rows.length));list.replaceChildren();more.hidden=rows.length<=limit;
  for(const r of rows.slice(0,limit)){const card=document.createElement('details');card.className='source-card';card.append(el('summary',r.title));card.append(el('p',msg('noor.kind.'+r.kind)));
   const locator=[r.book, r.volume==null?'':String(msg('noor.volume',r.volume)),r.page==null?'':String(msg('noor.page',r.page)),r.context].filter(Boolean).join(' · ');
   card.append(el('p',locator));const body=el('div',r.display);body.dir='auto';body.className='najm-archive-text';card.append(body);
   card.append(el('p',msg('noor.identifier',r.nativeId)));
   const capture=el('button',msg('noor.capture'));capture.onclick=()=>{const id=notebook?.capture({title:r.title.slice(0,200),body:String(msg('noor.kind.'+r.kind))+'\n'+r.display+'\n\nمنبع: '+locator+'\n'+String(msg('noor.identifier',r.nativeId)),ref:null});if(id)onOpenNote(id)};card.append(capture);list.append(card);
  }
 }
 query.oninput=kind.onchange=()=>{limit=20;render()};render();return root;
}
