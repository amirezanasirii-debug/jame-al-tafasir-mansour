import {documentBlocks,inlineRuns} from './research-document.mjs';
export async function makeWord(title, text, references = []) {
  const {Document, Paragraph, TextRun, FootnoteReferenceRun, HeadingLevel, Packer, Table, TableRow, TableCell} = await import('./vendor/docx.mjs');
  const para = (value, heading, bullet=false) => new Paragraph({bidirectional:true, alignment:'right', heading,
    ...(bullet?{bullet:{level:0}}:{}), children:inlineRuns(value).map(run=>new TextRun({...run,italics:run.italic,rightToLeft:true}))});
  const children = [para(title || 'یادداشت پژوهشی', HeadingLevel.TITLE)];
  const footnotes = {};
  for(const block of documentBlocks(text)){
    if(block.type==='table'){
      children.push(new Table({visuallyRightToLeft:true,rows:block.rows.map((row,i)=>new TableRow({tableHeader:i===0,children:row.map(cell=>new TableCell({children:[para(cell)]}))}))}));
      continue;
    }
    const line=block.text;
    if (line.startsWith('منبع:') && line.slice(5).trim()) {
      const ref=line.slice(5).trim(), id=Object.keys(footnotes).length+1;
      footnotes[id]={children:[para(ref)]};
      children.push(new Paragraph({bidirectional:true,children:[new TextRun({text:'منبع',rightToLeft:true}),new FootnoteReferenceRun(id)]}));
      continue;
    }
    children.push(para(line,block.type==='heading'?[null,HeadingLevel.HEADING_1,HeadingLevel.HEADING_2,HeadingLevel.HEADING_3][block.level]:undefined,block.type==='bullet'));
  }
  if (references.length) children.push(para('منابع',HeadingLevel.HEADING_1));
  for(const ref of new Set(references)) children.push(para(ref));
  return Packer.toBlob(new Document({footnotes,sections:[{children}]}));
}
export async function saveBinary(name,blob) {
  if (!blob) throw Error('فایل ساخته نشد.');
  if (window.MansourAndroid) {
    const reader=new FileReader();
    const encoded=await new Promise((ok,fail)=>{reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=fail;reader.readAsDataURL(blob)});
    window.MansourAndroid.saveDocument(name,encoded,blob.type);
  } else {
    const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=name;link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
}
