// Run via the existing refresh smoke entry point in a disposable portable copy.
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const delay = ms => new Promise(resolve => setTimeout(resolve,ms));
module.exports = async (win,app,out) => {
  const wc = win.webContents;
  const run = code => wc.executeJavaScript(code);
  const send = (method,params) => wc.debugger.sendCommand(method,params);
  const results = [];
  async function wait(code) {
    for (let i=0;i<220;i++) {if (await run(code).catch(()=>false)) return; await delay(150);}
    throw Error('Timed out: '+code+'; '+await run("document.body.dataset.error || location.href"));
  }
  async function shot(name) {
    const result = await send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});
    await fs.writeFile(path.join(out,name+'.png'),Buffer.from(result.data,'base64'));
  }
  async function viewport(width,height=832) {
    await send('Emulation.setDeviceMetricsOverride',{width,height,mobile:true,deviceScaleFactor:1});
    await delay(70);
  }
  const click = selector => run('document.querySelector('+JSON.stringify(selector)+').click();true');
  const nav = key => click('.adaptive-nav [data-action='+key+']');
  const fab = '.adaptive-commands > button';
  try {
    await wait("document.body.classList.contains('living-folio')");
    wc.debugger.attach('1.3');
    await viewport(393);
    assert.equal(await run("!!document.querySelector('.adaptive-nav')"),false);
    await shot('before-home');
    await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument',{source:"Object.defineProperty(window,'MansourAndroid',{value:Object.freeze({})});"});
    await wc.loadURL('jame://app/research.html?adaptiveSmoke');
    await wait("document.querySelector('.adaptive-nav') && document.querySelector('main').offsetHeight < innerHeight");
    await delay(400);
    await shot('home');
    async function bounds() {
      return run(`(()=>{const rect=s=>document.querySelector(s).getBoundingClientRect();
        const button=rect('.adaptive-commands>button'),footer=rect('.adaptive-dock'),main=rect('main');
        return {x:Math.round(button.x),y:Math.round(button.y),gap:Math.round(footer.top-main.bottom),
          width:innerWidth,overflow:document.querySelector('main').scrollWidth-main.width};})()`);
    }
    const initial = await bounds();
    await click(fab); await delay(100);
    const expanded = await bounds();
    assert.equal(initial.x,expanded.x);assert.equal(initial.y,expanded.y);assert.ok(Math.abs(expanded.gap)<=1);
    await shot('quick-actions');
    assert.equal(await run('window.jameBack()'),true);
    assert.equal(await run("document.activeElement.matches('.adaptive-commands>button')"),true);
    for (const width of [320,360,393,430,600]) {
      await viewport(width);
      for (const scale of [100,150,200]) {
        await run("document.documentElement.style.fontSize='"+scale+"%'");
        await delay(70);
        const geometry = await bounds();
        results.push({width,scale,...geometry});
        assert.ok(geometry.overflow<=1,JSON.stringify(geometry));
        assert.ok(Math.abs(geometry.gap)<=1);
      }
    }
    await run("document.documentElement.style.fontSize='100%'"); await viewport(393);
    for (const dest of ['library','lexicon','notebook','search','tafsir']) {
      await nav('home'); await click('.adaptive-rail [data-action='+dest+']');
      await delay(100);
      assert.notEqual(await run('document.body.dataset.view'),'home',dest);
    }
    await nav('read'); await delay(140);
    await click('.mushaf-formats button');
    await run("document.querySelector('.mushaf-pages select').value=1;document.querySelector('.mushaf-pages select').onchange();true");
    await run("document.querySelector('main').scrollTo(0,0)");
    assert.equal(await run("document.querySelectorAll('.mushaf-ayah').length"),7);
    assert.equal(await run("document.querySelectorAll('.mushaf-basmala').length"),0);
    await shot('reader');
    const leafKey=key=>run("document.querySelector('#reader').dispatchEvent(new KeyboardEvent('keydown',{key:"+JSON.stringify(key)+",bubbles:true,cancelable:true}));true");
    await leafKey('ArrowLeft');
    assert.equal(await run("document.querySelectorAll('.mushaf-ayah').length"),5);
    await click('.mushaf-unit[data-verse-id=\"9\"]');
    assert.equal(await run("document.querySelector('#verse').value"),'2');
    assert.equal(await run("document.querySelector('.verse-inspector').open"),true);
    assert.equal(await run("document.querySelector('#quran-text').textContent === document.querySelectorAll('.mushaf-ayah')[1].textContent"),true);
    await wait("document.querySelector('[data-gloss=\"9\"]').textContent.trim() && document.querySelector('[data-gloss=\"9\"]').textContent===document.querySelector('#translation-text').textContent");
    await click('.mushaf-ribbon button:first-child');
    await click('.mushaf-pages [data-page-action=last]');
    assert.equal(await run("document.querySelectorAll('.mushaf-cartouche').length"),3);
    assert.equal(await run("document.querySelectorAll('.mushaf-basmala').length"),3);
    assert.equal(await run("Array.from(document.querySelectorAll('.mushaf-cartouche .mushaf-seal:last-child')).map(s=>s.textContent).join(',')"),'٤,٥,٦');
    await wait("Array.from(document.querySelectorAll('.mushaf-interlinear')).every(g=>g.textContent.trim())");
    assert.equal(await run("document.querySelector('.mushaf-pages button:last-child').disabled"),true);
    await shot('page-604');
    await click('.mushaf-ribbon button:nth-child(2)');
    assert.equal(await run("document.querySelector('.mushaf-pages select').value"),'2');
    assert.equal(await run("document.querySelector('#verse').value"),'2');
    await leafKey('ArrowRight');
    assert.equal(await run("document.querySelector('.mushaf-pages [data-page-action=first]').disabled"),true);
    await run("document.querySelector('.mushaf-pages select').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));true");
    assert.equal(await run("document.querySelector('.mushaf-pages select').value"),'1');
    await click('.mushaf-pages [data-page-action=next]');
    await shot('page-2');
    const text = await run("document.querySelector('.home-verse').textContent");
    const contrast = [];
    for(const name of ['ivory','sepia','midnight','amoled','high-contrast']) {
      await click('[data-choice='+name+']'); await delay(180);
      const colors=await run(`(()=>{
        const style=s=>getComputedStyle(document.querySelector(s));
        return [style('.mushaf-text').color,style('.mushaf-leaf').backgroundColor,style('.adaptive-nav [aria-current]').color,style('.adaptive-nav [aria-current]').backgroundColor];
      })()`);
      const luminance=rgb=>rgb.match(/[\d.]+/g).slice(0,3).map(Number).map(x=>x/255).map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4).reduce((n,x,i)=>n+x*[0.2126,0.7152,0.0722][i],0);
      const ratio=(a,b)=>(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
      const [ink,paper,navInk,navBg]=colors.map(luminance);
      const row={name,colors,quran:ratio(ink,paper),activeTab:ratio(navInk,navBg)};
      contrast.push(row);assert.ok(row.quran>=4.5 && row.activeTab>=4.5,JSON.stringify(row));
    }
    await click('[data-choice=ivory]');
    await viewport(832,393);assert.ok((await bounds()).overflow<=1);await viewport(393);
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    assert.equal(await run("getComputedStyle(document.querySelector('.adaptive-nav button')).transitionDuration"),'0s');
    for (const locale of ['en','ar','fa-IR']) {
      await run(`(()=>{const s=document.querySelector('[data-interface-locale]');s.value='${locale}';s.onchange()})()`);
      assert.equal(await run('document.documentElement.dir'),locale==='en'?'ltr':'rtl');
      assert.equal(await run("document.querySelector('.home-verse').textContent"),text);
      assert.equal(await run("getComputedStyle(document.querySelector('.mushaf-text')).direction"),'rtl');
    }
    await nav('more'); await delay(80);
    assert.equal(await run("document.querySelector('#tools-drawer').open && document.querySelector('.adaptive-dock').hidden"),true);
    await run('window.jameBack()');await nav('investigate');await delay(350);
    assert.equal(await run("document.querySelector('.adaptive-commands').hidden"),true);
    await shot('evidence');
    await click('#tabs [data-tab=tafsir]');
    await wait("document.querySelector('.fusion-trail') && document.querySelector('.fusion-cards button')");
    assert.equal(await run("(()=>{const cards=document.querySelector('.fusion-sources').getBoundingClientRect();return [...document.querySelectorAll('#tafsir-controls>label')].every(label=>{const r=label.getBoundingClientRect();return r.width>=80&&r.bottom<=cards.top;});})()"),true);
    await click('.fusion-sources summary');
    await click('.fusion-cards button[data-source=moyassar]');
    await wait("document.querySelector('.capture-source[data-source=moyassar]:not(:disabled)')");
    await click('.fusion-trail summary');
    const capturedQuote=await run(`(()=>{
      const text=document.querySelector('.capture-source[data-source=moyassar]').parentElement.querySelector('.source-text');
      const fold=text.closest('details');if(fold)fold.open=true;
      const range=document.createRange();range.setStart(text.firstChild,10);range.setEnd(text.firstChild,42);
      window.getSelection().removeAllRanges();window.getSelection().addRange(range);
      return range.toString();
    })()`);
    await click('.capture-source[data-source=moyassar]');
    await wait("document.body.dataset.view==='notebook'");
    await nav('investigate');
    await run("const t=document.querySelector('.fusion-trail');t.open=false;true");
    await delay(80);
    await click('.fusion-trail summary');
    await wait("document.querySelector('.fusion-trail li button')");
    await run("document.querySelector('.fusion-trail').scrollIntoView({block:'start'});true");
    await shot('citation-trail');
    await nav('compose');
    await wait("document.body.dataset.view==='notebook'");
    await run("[...document.querySelectorAll('#nb-editor button')].find(b=>b.textContent==='بازکردن منبع فیش').click();true");
    await wait("document.body.dataset.mode==='investigate' && window.getSelection().toString().length===32");
    assert.equal(await run('window.getSelection().toString()'),capturedQuote);
    const stored=await run("JSON.parse(localStorage.getItem('mansour-notebook-v1')).notes.find(n=>n.id===localStorage.getItem('mansour-active-note')).citation");
    assert.deepEqual(stored.range,{start:10,end:42,unit:'utf16'});
    assert.equal(stored.documentId,'content.json');
    await shot('restored-source');
    const notebookBeforeMissing=await run("localStorage.getItem('mansour-notebook-v1')");
    await run(`document.dispatchEvent(new CustomEvent('mansour-open-evidence',{detail:${JSON.stringify({...stored,edition:'missing-test-edition'})}}));true`);
    await wait("document.querySelector('#toast').textContent.includes('متن این منبع در بستهٔ فعلی موجود نیست')");
    assert.equal(await run("localStorage.getItem('mansour-notebook-v1')"),notebookBeforeMissing);
    await nav('more');
    await run("const search=document.querySelector('.fusion-menu-search');search.value='کتابخانه';search.dispatchEvent(new Event('input'));true");
    assert.equal(await run("document.querySelectorAll('#drawer-items button:not([hidden])').length"),1);
    await click('#drawer-items button:not([hidden])');
    await run("(()=>{const field=document.querySelector('#group-library');if(!field.checked)field.click();})()");
    await wait("document.querySelector('.fusion-shelf summary')");
    await click('.fusion-shelf summary');
    await shot('grouped-library');
    await nav('compose');await delay(200);await shot('notebook');
    await fs.writeFile(path.join(out,'results.json'),JSON.stringify({testedAt:new Date().toISOString(),environment:'Windows Electron; native Android host presence simulated for layout only',checks:['stable navigation and no overflow at five widths and three text scales','five theme contrast checks','three interface locales preserve canonical Quran','reduced motion','source selectors do not overlap','partial quotation persisted with exact UTF16 range','saved note returns to same source and selected quotation','missing edition reports unavailable and preserves notebook','drawer command search','grouped library'],initial,expanded,results,contrast},null,2));
    await fs.rm(path.join(out,'error.txt'),{force:true});
    app.exit(0);
  } catch(e) {
    await fs.writeFile(path.join(out,'error.txt'),String(e.stack));
    await fs.writeFile(path.join(out,'failure-state.json'),JSON.stringify(await run(`({view:document.body.dataset.view,mode:document.body.dataset.mode,selection:window.getSelection().toString(),sources:[...document.querySelectorAll('.capture-source')].map(b=>({...b.dataset,text:b.parentElement.querySelector('.source-text')?.textContent})),notes:JSON.parse(localStorage.getItem('mansour-notebook-v1'))})`),null,2));
    if(wc.debugger.isAttached()) await shot('failure').catch(()=>{});
    app.exit(1);
  }
};
