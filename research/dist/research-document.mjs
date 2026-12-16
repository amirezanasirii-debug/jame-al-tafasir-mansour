// A deliberately small Markdown dialect shared by the reader and DOCX export.
// Text is always literal data; HTML, scripts and remote resources are never interpreted.
export const MAX_NOTE_LENGTH = 100000;
export function inlineRuns(text) {
  return String(text).split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g).filter(Boolean).map(part =>
    part.startsWith('**') && part.endsWith('**') ? {text:part.slice(2,-2),bold:true} :
    part.startsWith('*') && part.endsWith('*') ? {text:part.slice(1,-1),italic:true} : {text:part});
}
function cells(line) {
  const raw=line.trim().slice(1,-1),out=[''];
  for(let i=0;i<raw.length;i++) {
    if(raw[i]==='\\' && ['\\','|'].includes(raw[i+1]))out[out.length-1]+=raw[++i];
    else if(raw[i]==='|')out.push('');
    else out[out.length-1]+=raw[i];
  }
  return out.map(s=>s.trim());
}
const tableLine = line => /^\s*\|.*\|\s*$/.test(line);
export function documentBlocks(text) {
  const lines=String(text).split('\n'), blocks=[];
  for(let i=0;i<lines.length;i++) {
    const line=lines[i];
    if(tableLine(line) && tableLine(lines[i+1]||'') && cells(lines[i+1]).every(s=>/^:?-{3,}:?$/.test(s))) {
      const rows=[cells(line)];i++;
      while(tableLine(lines[i+1]||''))rows.push(cells(lines[++i]));
      const width=Math.max(...rows.map(r=>r.length));
      blocks.push({type:'table',rows:rows.map(r=>Array.from({length:width},(_,j)=>r[j]||''))});continue;
    }
    const heading=/^(#{1,3})\s+(.*)$/.exec(line), bullet=/^\s*[-*] (.*)$/.exec(line), quote=/^>\s?(.*)$/.exec(line);
    blocks.push(heading?{type:'heading',level:heading[1].length,text:heading[2]}:bullet?{type:'bullet',text:bullet[1]}:quote?{type:'quote',text:quote[1]}:{type:'paragraph',text:line});
  }
  return blocks;
}
export function tableMarkdown(rows) {
  if(!Array.isArray(rows)||rows.length<2||rows.length>21||rows.some(r=>!Array.isArray(r)||r.length<1||r.length>8||r.length!==rows[0].length))throw Error('Invalid table dimensions');
  const encode = row=>'| '+row.map(c=>String(c).replace(/\\/g,'\\\\').replace(/\|/g,'\\|').replace(/[\r\n]/g,' ')).join(' | ')+' |';
  return [encode(rows[0]),encode(rows[0].map(()=>'---')),...rows.slice(1).map(encode)].join('\n');
}
export function literalMatches(text,query) {
  const matches=[];if(!query)return matches;
  for(let i=0;(i=text.indexOf(query,i))!==-1;i+=query.length)matches.push(i);
  return matches;
}
export function replaceLiteral(text,query,replacement) {
  const count=literalMatches(text,query).length;
  if(text.length+count*(replacement.length-query.length)>MAX_NOTE_LENGTH)throw Error('Note exceeds size limit');
  return {text:query?text.split(query).join(replacement):text,count};
}
export function renderDocument(host,text) {
  host.replaceChildren();let list;
  const inline=(node,value)=>{for(const run of inlineRuns(value)){const el=document.createElement(run.bold?'strong':run.italic?'em':'span');el.textContent=run.text;node.append(el);}};
  for(const block of documentBlocks(text)) {
    if(block.type==='table') {
      list=null;const wrap=document.createElement('div'),table=document.createElement('table');wrap.className='nb-document-table';wrap.tabIndex=0;
      block.rows.forEach((row,i)=>{const tr=document.createElement('tr');for(const cell of row){const td=document.createElement(i?'td':'th');if(!i)td.scope='col';inline(td,cell);tr.append(td)}table.append(tr)});
      wrap.append(table);host.append(wrap);continue;
    }
    if(block.type==='bullet') {if(!list){list=document.createElement('ul');host.append(list)}const li=document.createElement('li');inline(li,block.text);list.append(li);continue;}
    list=null;const node=document.createElement(block.type==='heading'?'h'+(block.level+1):block.type==='quote'?'blockquote':'p');inline(node,block.text||'\u00a0');host.append(node);
  }
}
