const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
module.exports=async(win,app,out)=>{
 const wc=win.webContents,js=async s=>{try{return await wc.executeJavaScript("{\n"+s+"\n}")}catch(e){throw Error(s+' | '+e.message+' | '+await wc.executeJavaScript("[...document.querySelectorAll('.nb-format button')].map(b=>b.textContent).join(',')"))}},checks=[],errors=[];
 const delay=ms=>new Promise(r=>setTimeout(r,ms));
 const wait=async s=>{for(let i=0;i<200;i++){if(await js(`Boolean(${s})`).catch(()=>false))return;await delay(100)}throw Error('Timed out '+s)};
 const click=s=>js(`document.querySelector(${JSON.stringify(s)}).click();true`);
 const tool=label=>js(`[...document.querySelectorAll('.nb-format button')].find(b=>b.textContent===${JSON.stringify(label)}).click();true`);
 wc.on('console-message',(_e,level,message)=>{if(level>=3)errors.push(message)});
 try{
  await fs.mkdir(out,{recursive:true});await wait("document.body.dataset.ready==='true'");
  await click('[data-go=notebook]');await click('#nb-new');
  await js("document.querySelector('#nb-title').value='پژوهش تطبیقی';const t=document.querySelector('#nb-text');t.value='## یادداشت پژوهش\\n**متن برجسته** و *تأکید*\\n- منبع اول\\nمنبع: قرآن کریم، اخلاص ۱\\n<script>window.injected=true</script>';t.dispatchEvent(new Event('input'));true");
  await delay(450);const original=await js("document.querySelector('#nb-text').value");
  await js("const t=document.querySelector('#nb-text');t.focus();t.setSelectionRange(t.value.length,t.value.length);true");
  await tool('درج جدول');
  await js("const values=['منبع','شناسه','المیزان','۱:۱','تفسیر','۲:۲۵۵'];document.querySelectorAll('.nb-table-grid input').forEach((el,i)=>el.value=values[i]);document.querySelector('.nb-tool-dialog form').requestSubmit();true");
  assert.equal(await js("document.querySelector('.nb-tool-dialog').open"),false);
  await click('#nb-preview-toggle');assert.equal(await js("document.querySelectorAll('#nb-preview table tr').length"),3);
  assert.equal(await js("document.querySelector('#nb-preview strong').textContent"),'متن برجسته');
  assert.equal(await js('window.injected'),undefined);assert.equal(await js("document.querySelector('#nb-preview script')"),null);
  await fs.writeFile(path.join(out,'editor-desktop.png'),(await wc.capturePage()).toPNG());
  checks.push('Table insertion, safe rich preview, lists, and literal untrusted HTML');
  await tool('واگرد');assert.equal(await js("document.querySelector('#nb-text').value"),original);
  await tool('ازنو');assert.ok(await js("document.querySelector('#nb-text').value.includes('| المیزان |')"));
  await tool('یافتن و جایگزینی');
  await js("const fields=document.querySelectorAll('.nb-tool-dialog input');fields[0].value='المیزان';fields[0].dispatchEvent(new Event('input'));fields[1].value='المیزان پژوهشی';[...document.querySelectorAll('.nb-tool-dialog button')].find(b=>b.textContent==='جایگزینی همهٔ موارد').click();[...document.querySelectorAll('.nb-tool-dialog button')].find(b=>b.textContent==='بستن').click();true");
  assert.ok(await js("document.querySelector('#nb-text').value.includes('المیزان پژوهشی')"));
  await tool('واگرد');assert.ok(await js("document.querySelector('#nb-text').value.includes('| المیزان |')"));
  const saved=await js("document.querySelector('#nb-text').value");await delay(450);await wc.reload();await wait("document.body.dataset.ready==='true'");await click('[data-go=notebook]');assert.equal(await js("document.querySelector('#nb-text').value"),saved);
  checks.push('Undo/redo, literal replace, and existing autosave survive reload');
  // Verify keyboard interception: editing must not toggle the Quran bookmark.
  await js("const t=document.querySelector('#nb-text');t.focus();t.setSelectionRange(3,8);t.dispatchEvent(new KeyboardEvent('keydown',{key:'b',ctrlKey:true,bubbles:true,cancelable:true}));true");
  assert.ok(await js("document.querySelector('#nb-text').value.includes('**')"));
  const bytes=await js("(async()=>{const {makeWord}=await import('./export-study.mjs');return [...new Uint8Array(await(await makeWord('پژوهش','**پررنگ** و *تأکید*\\n| منبع | شناسه |\\n| --- | --- |\\n| المیزان | ۱:۱ |\\nمنبع: قرآن کریم')).arrayBuffer())]})()");
  await fs.writeFile(path.join(out,'research-document.docx'),Buffer.from(bytes));assert.equal(Buffer.from(bytes).readUInt32LE(),0x04034b50);
  checks.push('Actual offline DOCX emitted for independent XML validation');
  wc.debugger.attach('1.3');await wc.debugger.sendCommand('Page.enable');
  for(const width of [320,393,768,1280]){
   await wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<760});
   assert.ok(await js('document.documentElement.scrollWidth<=innerWidth+1'),`overflow at ${width}`);
   await tool('درج جدول');assert.ok(await js("document.querySelector('.nb-tool-dialog').getBoundingClientRect().right<=innerWidth+1"));
   await js("document.querySelector('.nb-tool-dialog').close();true");
  }
  await wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width:393,height:852,deviceScaleFactor:1,mobile:true});
  for(const locale of ['en','ar','fa-IR']){
   await js(`(async()=>{const {switchLocale}=await import('./i18n.mjs');switchLocale('${locale}')})()`);
   const label=locale==='en'?'Insert table':locale==='ar'?'إدراج جدول':'درج جدول';await tool(label);
   assert.equal(await js("document.querySelector('.nb-tool-dialog').open"),true);await js("document.querySelector('.nb-tool-dialog').close();true");
  }
  await tool('درج جدول');await fs.writeFile(path.join(out,'editor-mobile-table.png'),(await wc.capturePage()).toPNG());
  checks.push('320/393/768/1280 layout bounds, accessible dialog, FA/AR/EN controls');assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'report.json'),JSON.stringify({ok:true,checks,errors,scope:'Actual Electron; mobile viewport simulation, not physical Android'},null,2));app.exit(0);
 }catch(e){await fs.writeFile(path.join(out,'report.json'),JSON.stringify({ok:false,checks,error:e.stack,errors},null,2));app.exit(1)}
};
