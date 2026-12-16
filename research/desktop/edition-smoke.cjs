const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
module.exports=async(win,app,out)=>{
 const wc=win.webContents, checks=[], remote=[];
 const js=code=>wc.executeJavaScript('(()=>{'+code+'})()');
 const wait=async condition=>{
  for(let n=0;n<250;n++){
   if(await js('return Boolean('+condition+')').catch(()=>false))return;
   await new Promise(r=>setTimeout(r,120));
  }
  throw Error('Timed out '+condition);
 };
 const select=async(s,v)=>js("for(const [id,val] of [['surah',"+s+"],['verse',"+v+"]]){const e=document.getElementById(id);e.value=val;e.dispatchEvent(new Event('change'))}return true");
 const snapshot=()=>js("return {data: JSON.parse(localStorage.getItem('mansour-research-v1')), prefs: JSON.parse(localStorage.getItem('mansour-research-v1-prefs')), note: document.querySelector('#note-text').value, verse:document.querySelector('#verse').value, surah:document.querySelector('#surah').value}");
 const save=async(name,value)=>fs.writeFile(path.join(out,name),JSON.stringify(value,null,2));
 try{
  await fs.mkdir(out,{recursive:true});
  await wait("document.body.dataset.ready==='true'");
  wc.session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(info,cb)=>{remote.push(info.resourceType);cb({cancel:true})});
  {
   const before=JSON.parse(await fs.readFile(path.join(out,'before.json'),'utf8'));
   const now=await snapshot();
   assert.deepEqual(now.data,before.data);assert.ok(before.note);assert.equal(now.note,before.note);
   assert.equal(now.surah,'2');assert.equal(now.verse,'41');assert.equal(now.prefs.theme,before.prefs.theme);
   checks.push('Preserved 6.2.3 note, bookmark, theme, current verse');
   await js("document.querySelector('[data-shell-dest=reader-mushaf]').click();return true");
   await wait("document.querySelector('.mushaf-unit') && !document.querySelector('#reader').hidden");
   await js("document.querySelector('.mushaf-unit').click();return true");
   checks.push('Mushaf opened');
   await js("document.querySelector('.mushaf-formats button:nth-child(2)').click();document.querySelector('.reading-formats button:nth-child(2)').click();return true");
   await wait("document.querySelector('.verse-study')");
   await js("document.querySelector('.verse-study').click();return true");
   await wait("document.querySelector('.research-card').getClientRects().length>0");
   for(const [s,v] of [[2,41],[3,159]]){
    const doc=JSON.parse(await fs.readFile(path.join(__dirname,'..','dist','noor-corpus',String(s),v+'.json'),'utf8'));
    await select(s,v);
    await js("document.querySelector('[data-tab=noor]').click();return true");
    await wait("document.querySelector('.noor-corpus')?.dataset.verse==='"+s+":"+v+"'");
    for(const k of ['translations','commentaries','words']){
     const r=doc.categories[k].items[0];
     if(k==='commentaries')assert.ok(r.detail && r.Text.length>300);
     const needle=r.Text.slice(-70).trim().split(/\s+/).slice(-5).join(' ');
     const value=await js("const box=document.querySelector('.noor-corpus'),sel=box.querySelector('select'),input=box.querySelector('input');sel.value="+JSON.stringify(k)+";sel.dispatchEvent(new Event('change'));input.value="+JSON.stringify(needle)+";input.dispatchEvent(new Event('input'));return [...box.querySelectorAll('.najm-archive-text')].map(e=>e.textContent)");
     assert.ok(value.some(t=>t.replace(/\s+/g,' ' ).includes(needle)),k+' '+s+':'+v);
     assert.equal(await js("return document.querySelectorAll('.noor-corpus a').length"),0);
     checks.push([s,v,k,r.key,needle]);
     if(k==='commentaries'){
      await js("document.querySelector('.noor-corpus-list').scrollIntoView({block:'center'});return true");
      await new Promise(r=>setTimeout(r,450));
      await fs.writeFile(path.join(out,'verse-'+s+'-'+v+'.png'),(await wc.capturePage()).toPNG());
     }
    }
   }
   await select(1,2);
   await js("document.querySelector('[data-tab=words]').click();return true");
   await wait("document.querySelector('.root-atlas')?.getClientRects().length>0");
   await js("document.querySelector('.root-atlas summary').click();return true");
   await wait("document.querySelector('.root-atlas input')");
   await js("const i=document.querySelector('.root-atlas input');i.value='حَمْد';i.dispatchEvent(new Event('input'));[...document.querySelectorAll('.root-choices button')].find(b=>b.textContent==='حمد').click();return true");
   await wait("document.querySelector('.root-atlas section span')");
   assert.equal(await js("return document.querySelector('.root-atlas section span').textContent"),JSON.parse(await fs.readFile(path.join(__dirname,'..','dist','content.json'),'utf8')).ayahs[1].text_original);
   await js("document.querySelector('.root-atlas input').scrollIntoView({block:'center'});return true");
   await new Promise(r=>setTimeout(r,550));
   await fs.writeFile(path.join(out,'roots.png'),(await wc.capturePage()).toPNG());
   await js("document.querySelector('.root-atlas section button:nth-child(2)').click();return true");
   await wait("document.querySelector('#surah').value!=='1'");
   checks.push('Root search with diacritics, canonical verse text and navigation');
   await select(1,1);
   await js("document.querySelector('.mushaf-formats button:nth-child(2)').click();document.querySelector('.reading-formats button:nth-child(2)').click();return true");
   await wait("document.querySelector('#verse-stream .verse-row .stream-mark')");
   await js("document.querySelector('.verse-row[data-ayah=\"3\"] .stream-mark').click();return true");
   assert.ok((await snapshot()).data.bookmarks.includes(3));
   assert.equal((await snapshot()).verse,'1');
   await js("document.querySelector('.verse-row[data-ayah=\"3\"] .stream-mark').click();return true");
   assert.deepEqual((await snapshot()).data.bookmarks,before.data.bookmarks);
   checks.push('Card bookmark toggles the requested verse without moving the reader');
   wc.debugger.attach('1.3');
   for(const width of [1440,390,320]){
    await wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width,height:860,mobile:width<760,deviceScaleFactor:1});
    await js("document.querySelector('#verse-stream').scrollIntoView({block:'center'});return true");
    await new Promise(r=>setTimeout(r,700));
    const metrics=await js("const verse=document.querySelector('.verse-row .stream-arabic'),mark=document.querySelector('.verse-row .stream-mark');return {width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,mark:mark.getBoundingClientRect().width,ink:getComputedStyle(verse).color,bg:getComputedStyle(verse.parentNode).backgroundColor,format:document.querySelector('#reader').dataset.format}");
    checks.push(metrics);
    await fs.writeFile(path.join(out,'reader-'+width+'.png'),(await wc.capturePage()).toPNG());
    assert.ok(metrics.overflow<=1 && metrics.mark>=44,JSON.stringify(metrics));
    if(width===1440){
     await js("document.querySelector('#theme').click();return true");
     await new Promise(r=>setTimeout(r,550));
     await fs.writeFile(path.join(out,'day.png'),(await wc.capturePage()).toPNG());
    }
   }
   wc.debugger.detach();
   assert.deepEqual(remote,[]);
  }
  await save('upgrade.json',{ok:true,version:app.getVersion(),checks,remote});app.exit(0);
 }catch(e){await save('failure.json',{error:e.stack,checks,remote});app.exit(1)}
};
