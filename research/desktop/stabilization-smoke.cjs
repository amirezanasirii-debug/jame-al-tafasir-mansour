const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
module.exports=async(win,app,out)=>{
  const wc=win.webContents,run=code=>wc.executeJavaScript(code),delay=ms=>new Promise(r=>setTimeout(r,ms)),errors=[],checks=[];
  wc.on('console-message',(_event,level,message)=>{if(level>=3)errors.push(message)});
  async function wait(code){for(let i=0;i<200;i++){if(await run('Boolean('+code+')').catch(()=>false))return;await delay(100)}throw Error('Timed out: '+code)}
  const click=s=>run('document.querySelector('+JSON.stringify(s)+').click();true');
  const viewport=(width,height=832)=>wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width,height,mobile:width<760,deviceScaleFactor:1});
  async function shot(name){const image=await wc.debugger.sendCommand('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await fs.writeFile(path.join(out,name+'.png'),Buffer.from(image.data,'base64'))}
  try{
    await wait("document.body.classList.contains('living-folio') && document.querySelector('#orbit-bottom-nav')");
    const status=await run('window.MansourAI.getStatus()');
    assert.equal(typeof status.configured,'boolean');
    assert.ok(!('key' in status)&&!('apiKey' in status));
    checks.push('Isolated Electron Gemini bridge returns only key status');
    wc.debugger.attach('1.3');await wc.debugger.sendCommand('Page.enable');await viewport(1280,900);
    await click('[data-shell-dest=reader-mushaf]');
    await wait("!document.querySelector('#reader').hidden && document.querySelector('.mushaf-leaf').getBoundingClientRect().height>100");
    await shot('desktop-mushaf');
    await click('#mns-zen-toggle');assert.equal(await run("document.body.classList.contains('mns-zen')"),true);
    await click('.mns-zen-exit');assert.equal(await run("document.body.classList.contains('mns-zen')"),false);
    await click('[data-shell-dest=reader-qa]');
    await wait("document.body.dataset.mode==='investigate' && document.querySelector('.qa-form')");
    await run("const form=document.querySelector('.qa-form');form.querySelector('input').value='الله';form.requestSubmit();true");
    await wait("document.querySelector('.qa-answer .note-actions button:nth-child(2)')");
    await click('.qa-answer .note-actions button:nth-child(2)');
    await wait("document.body.dataset.view==='notebook'");
    const citation=await run("JSON.parse(localStorage.getItem('mansour-notebook-v1')).notes.find(n=>n.id===localStorage.getItem('mansour-active-note')).citation");
    assert.ok(citation?.documentId&&citation?.range?.end>citation?.range?.start);
    await run("[...document.querySelectorAll('#nb-editor button')].find(b=>b.textContent==='بازکردن منبع فیش').click();true");
    await wait("window.getSelection().toString().length>0 && document.body.dataset.mode==='investigate'");
    assert.equal(await run('window.getSelection().toString().length'),citation.range.end-citation.range.start);
    checks.push('Desktop Mushaf, focus mode, Q&A capture and exact source return');await shot('desktop-source');
    await run("document.querySelector('#search').value='\"بسم الله\" -الله';document.querySelector('#search-form').requestSubmit();true");
    await wait("document.querySelector('#search-results button')");
    assert.equal(await run("document.querySelectorAll('#search-results .search-item').length"),0);
    await run("document.querySelector('#search').value='\"بسم الله\" +الرحمن';document.querySelector('#search-form').requestSubmit();true");
    await wait("document.querySelector('#search-results .search-item')");checks.push('Exact phrase and required/excluded operators run in the real search UI');
    await wc.debugger.sendCommand('Page.addScriptToEvaluateOnNewDocument',{source:"Object.defineProperty(window,'MansourAndroid',{value:{saveDocument:(name,text,type)=>{window.testSavedDocument={name,text,type}}}})"});
    await viewport(393);await wc.loadURL('jame://app/research.html');
    await wait("document.querySelector('.android-adaptive #orbit-bottom-nav')");await delay(250);
    for(const [route,view] of [['study','reader'],['mushaf','reader'],['search','library'],['notebook','notebook'],['home','home']]){
      await click('[data-orbit-dest='+route+']');assert.equal(await run('document.body.dataset.view'),view);
      assert.equal(await run("document.querySelector('#orbit-bottom-nav [aria-current=page]').dataset.orbitDest"),route);
    }
    assert.equal(await run("document.querySelectorAll('.adaptive-nav').length"),1);
    assert.equal(await run("document.querySelector('.adaptive-nav')===document.querySelector('#orbit-bottom-nav')"),true);
    assert.ok(await run("document.querySelector('#orbit-bottom-nav').getBoundingClientRect().height>40"));
    await shot('android-home');checks.push('All five Android routes work with one shared bottom navigation');
    await click('[data-orbit-dest=mushaf]');
    await run("const page=document.querySelector('.mushaf-pages select');page.value='604';page.dispatchEvent(new Event('change'));true");
    await wait("document.querySelectorAll('.mushaf-cartouche').length===3");await shot('android-page-604');
    for(const width of [320,393,600]){await viewport(width);await delay(100);assert.ok(await run('document.documentElement.scrollWidth<=innerWidth+1'))}
    await viewport(393);checks.push('Mushaf page 604 and small/tablet viewport bounds');
    for(const locale of ['en','ar','fa-IR']){
      await run(`(async()=>{const {switchLocale}=await import('./i18n.mjs');switchLocale('${locale}')})()`);
      assert.equal(await run('document.documentElement.dir'),locale==='en'?'ltr':'rtl');
      assert.equal(await run("getComputedStyle(document.querySelector('.mushaf-text')).direction"),'rtl');
      if(locale==='en')assert.equal(await run("document.querySelector('[data-orbit-dest=home]').textContent.trim()"),'Home');
    }
    checks.push('Orbit locale labels switch and Quran stays RTL');
    const beforeNotebook=await run("localStorage.getItem('mansour-notebook-v1')");
    await run("localStorage.setItem('mansour-research-v1','{damaged-original');true");await wc.reload();
    await wait("document.querySelector('#personal-recovery button') && document.querySelector('#orbit-bottom-nav')");
    await click('#bookmark');assert.equal(await run("localStorage.getItem('mansour-research-v1')"),'{damaged-original');
    await click('#personal-recovery button');assert.equal(await run('window.testSavedDocument.text'),'{damaged-original');
    assert.equal(await run("localStorage.getItem('mansour-notebook-v1')"),beforeNotebook);
    checks.push('Corrupt legacy storage stays intact, raw recovery works, research notebook survives reload');
    assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(out,'report.json'),JSON.stringify({ok:true,checks,errors,scope:'Actual Electron; Android host simulated; isolated data'},null,2));app.exit(0);
  }catch(error){await shot('failure').catch(()=>{});const state=await run("({view:document.body.dataset.view,mode:document.body.dataset.mode,research:document.querySelector('#research-body')?.innerHTML})").catch(()=>null);await fs.writeFile(path.join(out,'report.json'),JSON.stringify({ok:false,checks,errors,error:String(error.stack),state},null,2));app.exit(1)}
};
