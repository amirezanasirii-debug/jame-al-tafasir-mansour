async page=>{
  const ctx=await page.context().browser().newContext({viewport:{width:390,height:844}});
  try{
    const p=await ctx.newPage();
    await p.addInitScript(()=>{window.MansourAndroid={}});
    await p.goto('http://127.0.0.1:8793/research.html');
    await p.locator('[data-orbit-dest=mushaf]').first().click();
    await p.evaluate(async()=>{
      await document.fonts.load('24px "Scheherazade New"','أحمد');await document.fonts.load('600 12px Amiri','١٢');await document.fonts.ready;
      const {setupMushaf}=await import('./mushaf-page.mjs');
      const content=await fetch('content.json').then(r=>r.json());
      const root=document.createElement('section');
      root.className='research-workspace';
      root.innerHTML='<div class="folio-canvas"></div><details class="verse-inspector"><summary></summary></details>';
      const original=document.querySelector('#reader'); original.id='previous-reader';original.hidden=true; original.before(root);
      root.id='reader';
      let current=content.ayahs[0];
      setupMushaf({reader:root,content,load:async()=>null,plain:v=>v,selected:()=>current,preferences:{},remember(){},go(s,v){current=content.ayahs.find(a=>a.surah_id===s&&a.number===v)}});
      window.scanPage=async(width,first,last)=>{
        root.style.width=width+'px';
        const select=root.querySelector('.mushaf-pages select');await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const stats={width,actual:root.querySelector('.mushaf-leaf').clientWidth,pages:0,seals:0,lines:0,wrapped:[],overflow:[],badSeal:[]};
        for(let i=first;i<=last;i++){
          select.value=i;select.onchange();
          root.querySelector('.mushaf-caption input').onchange();
          await new Promise(r=>requestAnimationFrame(r));
          const list=root.querySelectorAll('.print-line'), leaf=root.querySelector('.mushaf-leaf');
          stats.lines+=list.length;
          stats.pages++;
          const markers=[...root.querySelectorAll('.mushaf-marker')].map(e=>Number(e.closest('button').dataset.verseId));
          const expected=content.ayahs.filter(a=>a.page===i).map(a=>a.id);
          stats.seals+=markers.length;
          if(markers.join()!==expected.join())stats.badSeal.push(i);
          for(const row of list){
            const boxes=[...row.children].map(c=>c.getBoundingClientRect());
            const linePx=parseFloat(getComputedStyle(row).lineHeight);
            if(Math.max(...boxes.map(b=>b.top))-Math.min(...boxes.map(b=>b.top))>linePx*.6 || boxes.some(b=>b.height>1.55*linePx))stats.wrapped.push([i,row.dataset.line]);
          }
          if(leaf.scrollWidth>leaf.clientWidth+1)stats.overflow.push(i);
        }
        return stats;
      }
    });
    const output=[];await p.setViewportSize({width:900,height:1140});
    for(const width of [358,294,650])output.push(await p.evaluate(w=>window.scanPage(w,1,604),width));
    for(const entry of output){
      if(entry.seals!==6236 || entry.wrapped.length || entry.overflow.length || entry.badSeal.length){
        throw Error(JSON.stringify(entry));
      }
    }
    return output;
  } finally {await ctx.close()}
}
