import test from 'node:test';
import assert from 'node:assert/strict';
import {documentBlocks,inlineRuns,tableMarkdown,literalMatches,replaceLiteral} from '../dist/research-document.mjs';
import {validateNotebook,NOTEBOOK_KEY} from '../dist/notebook.mjs';
test('table round trip preserves Arabic, pipes and backslashes without interpreting HTML',()=>{
 const rows=[['المصدر','شناسه'],['سُبْحَانَ | الله','a\\|b\\'],['<script>alert(1)</script>','x']];
 assert.deepEqual(documentBlocks(tableMarkdown(rows)),[{type:'table',rows}]);
});
test('only explicit table headers turn notes into tables; uneven rows are padded',()=>{
 assert.equal(documentBlocks('| literal |')[0].type,'paragraph');
 assert.equal(documentBlocks('| text |\n| |')[0].type,'paragraph');
 assert.deepEqual(documentBlocks('| A | B |\n| --- | --- |\n| x |')[0].rows,[['A','B'],['x','']]);
 assert.throws(()=>tableMarkdown([['a'],['b','c']]));
});
test('shared document grammar preserves exact source citation and safe inline formatting',()=>{
 const blocks=documentBlocks('## عنوان\n- **قوی** و *تأکید*\n> نقل قول\nمنبع: المیزان، ۲:۲۵۵');
 assert.equal(blocks[0].level,2);assert.equal(blocks[1].type,'bullet');assert.equal(blocks[2].type,'quote');
 assert.equal(blocks[3].text,'منبع: المیزان، ۲:۲۵۵');
 assert.deepEqual(inlineRuns('**قوی** <img onerror=x>'),[{text:'قوی',bold:true},{text:' <img onerror=x>'}]);
});
test('literal replacement respects diacritics, non-overlap, empty queries and size limit',()=>{
 assert.deepEqual(literalMatches('الله اللَّه الله','الله'),[0,12]);
 assert.deepEqual(replaceLiteral('aa aaa','aa','$&'),{text:'$& $&a',count:2});
 assert.deepEqual(replaceLiteral('text','','new'),{text:'text',count:0});
 assert.throws(()=>replaceLiteral('x'.repeat(100000),'x','xx'));
});
test('new formatting uses the existing note schema and keeps exact citation ranges on backup',()=>{
 const note={id:'legacy',title:'فیش',text:tableMarkdown([['منبع'],['المیزان']]),tags:'',updatedAt:'2026-12-04T00:00:00Z',citation:{surah:2,verse:255,source:'1',title:'المیزان',documentId:'doc',sectionId:'s',range:{start:0,end:12,unit:'utf16'}}};
 const restored=validateNotebook(JSON.parse(JSON.stringify({format:NOTEBOOK_KEY,notes:[note]}))).notes[0];
 assert.deepEqual(restored.citation,note.citation);assert.equal(restored.text,note.text);
});
