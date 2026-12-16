import {uiText,uiAttr,msg} from './i18n.mjs';
import {matches} from './research-core.mjs';

const address = a => a.surah_id + ':' + a.number;
export function concordanceIndex(data, ayahs) {
  const hits = new Map();
  for (const ayah of ayahs) {
    const unique = new Map();
    for (const [form,...ids] of Object.values(data.verses[address(ayah)])) {
      for (const id of ids) {
        if (!unique.has(id)) unique.set(id,new Set());
        unique.get(id).add(data.forms[form]);
      }
    }
    for (const [id,forms] of unique) {
      if (!hits.has(id)) hits.set(id,[]);
      hits.get(id).push({ayah,forms:[...forms].join('، ')});
    }
  }
  return hits;
}

export function rootPanel({load,ayahs,select}) {
  let pending;
  return function panel(verse) {
    const box = document.createElement('details');
    box.className='root-atlas';
    function add(parent,tag,text) {
      const element=document.createElement(tag);
      if (text!==undefined) uiText(element,text);
      parent.append(element);
      return element;
    }
    add(box,'summary',msg('atlas.title'));
    const body=add(box,'div');
    let started=false;
    box.ontoggle=async()=>{
      if (!box.open || started) return;
      started=true;
      uiText(body,msg('word-reader.loading_root_occurrences'));
      let index;
      try {
        pending ??= load('concordance.json').then(data=>({data,hits:concordanceIndex(data,ayahs)}));
        index=await pending;
      } catch {
        pending=null; started=false;
        uiText(body,msg('atlas.error'));
        return;
      }
      const {data,hits}=index;
      body.replaceChildren();
      add(body,'p',msg('atlas.hint'));
      const rows=Object.values(data.verses[address(verse)]);
      const local=[...new Set(rows.flatMap(row=>row.slice(1)))];
      const search=add(body,'input');
      search.type='search'; search.name='root'; search.autocomplete='off'; search.spellcheck=false;
      for(const attr of ['placeholder','aria-label'])uiAttr(search,attr,msg('atlas.find'));
      const options=add(body,'div'); options.className='root-choices';
      const status=add(body,'p');
      status.setAttribute('role','status');
      const list=add(body,'section');
      const more=add(body,'button',msg('atlas.more'));
      more.hidden=true;
      function show(button,id) {
        for(const el of options.children) el.setAttribute('aria-pressed',String(el===button));
        const found=hits.get(id);
        uiText(status,msg('atlas.count',data.roots[id],found.length));
        list.replaceChildren();
        let cursor=0;
        function next(){
          const end=Math.min(cursor+10,found.length);
          while(cursor<end){
            const {ayah,forms}=found[cursor++];
            const hit=add(list,'button');
            add(hit,'small',msg('word-reader.surah_0_verse_1',ayah.surah_id,ayah.number));
            add(hit,'strong',forms).lang='ar';
            add(hit,'span',ayah.text_original).lang='ar';
            hit.onclick=()=>select(ayah.surah_id,ayah.number);
          }
          more.hidden=cursor===found.length;
        }
        more.onclick=next;
        next();
      }
      function filter(){
        const query=search.value.trim();
        const ids=query?[...hits.keys()].filter(id=>matches(data.roots[id],query)):local;
        options.replaceChildren();
        list.replaceChildren();
        more.hidden=true;
        uiText(status,msg('atlas.choices',ids.length));
        for(const id of ids) {
          const button=add(options,'button',data.roots[id]);
          button.lang='ar';
          button.setAttribute('aria-pressed','false');
          button.onclick=()=>show(button,id);
        }
      }
      search.oninput=filter;
      filter();
    };
    return box;
  };
}
