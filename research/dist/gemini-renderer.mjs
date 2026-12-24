import {parseAndVerifyCitations} from './gemini-grounding.mjs';

function appendText(parent,text){
  for(const chunk of text.split(/(\*\*[^*]+\*\*)/)){
    if(chunk.startsWith('**')&&chunk.endsWith('**')){
      const bold=document.createElement('strong');
      bold.textContent=chunk.slice(2,-2);
      parent.append(bold);
    }else parent.append(document.createTextNode(chunk));
  }
}

export function renderAnswer(host,raw,map,{jump,t,label}){
  const used=new Set(),output=[];
  let valid=true;
  host.replaceChildren();
  for(const line of raw.trim().split(/\r?\n/)){
    if(!line.trim())continue;
    const header=/^#{1,4}\s/.test(line);
    const el=document.createElement(header?'h4':'p');
    el.dir='auto';
    const content=line.replace(/^#{1,4}\s+/,'').replace(/^[-*] /,'• ');
    const parsed=parseAndVerifyCitations(content,map);
    const unavailable=content==='در منابع انتخاب‌شدهٔ این آیه/صفحه، پاسخ مستقیمی برای این بخش یافت نشد.';
    // Uncited headings may only be structural labels, never arbitrary model claims.
    if(header&&!parsed.ids.length&&!parsed.invalid.length){
      if(!/^(گزارش|جمع‌بندی|پاسخ کوتاه|محور بحث|مقدمات|شواهد مؤلف|نکات کلیدی|گزارش منابع|نقاط اشتراک|تفاوت‌ها|حدود شواهد|Summary|Evidence|Differences|الخلاصة|الشواهد)$/.test(content.trim()))continue;
    }
    const unsupported=!header&&!unavailable&&!parsed.ids.length;
    if(unsupported||parsed.invalid.length)valid=false;
    if(unsupported){
      el.textContent=t('unsupported');
      el.className='gm-warning';
    }else for(const p of parsed.parts){
      if(p.id){
        used.add(p.id);
        const button=document.createElement('button');
        button.type='button';button.className='gm-ref';
        button.textContent=label(p.id,map[p.id]);
        button.onclick=()=>jump(p.id);
        el.append(button);
      }else if(p.invalid)appendText(el,' '+t('invalid')+' ');
      else appendText(el,p.text);
    }
    host.append(el);
    output.push(content);
  }
  return {valid:valid&&used.size>0,ids:[...used],text:output.join('\n')};
}
