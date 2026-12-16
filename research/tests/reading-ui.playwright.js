// Serve research/dist on 127.0.0.1:8793. Run with playwright-cli run-code --filename=tests/reading-ui.playwright.js.
async page => {
  // A new context keeps this test separate from the user's saved reading state.
  const context = await page.context().browser().newContext({viewport:{width:390,height:844}});
  try {
    const screen = await context.newPage();
    const errors = [];
    screen.on('pageerror',error=>errors.push(error.message));
    await screen.addInitScript(()=>{ window.MansourAndroid={copyText(t){window.lastCopy=t}} });
    const check = (condition,description)=>{if(!condition)throw Error(description)};
    const first = selector=>screen.locator(selector).first();
    const click = selector=>first(selector).click();
    const ready = async()=>{
      await first('[data-orbit-dest=mushaf]').waitFor();
      await screen.evaluate(()=>document.fonts.ready);
    };
    await screen.goto('http://127.0.0.1:8793/research.html');
    await ready();
    const filter=first('.chapter-filter input');
    await filter.fill('۱۱۴');
    check(await screen.locator('.index-leaf').count()===1,'surah filter');
    await filter.fill('البقره');
    check(await screen.locator('.index-leaf').count()===1,'Arabic name filter');
    await click('.chapter-filter button');
    await click('#home .reflect-open');
    await click('#save-note');
    check(await first('#note-text').getAttribute('aria-invalid')==='true','blank journal entry');
    await first('#note-text').fill('پیش‌نویس حمد');
    await click('.rf-nav button:last-child');
    check(await first('#note-text').inputValue()==='','journal crossed verses');
    await click('.rf-nav button:first-child');
    check(await first('#note-text').inputValue()==='پیش‌نویس حمد','journal draft lost');
    await screen.keyboard.press('Control+s');
    check(await screen.evaluate(()=>JSON.parse(localStorage.getItem('mansour-research-v1')).notes[0].ayahId===1),'shortcut saved wrong verse');
    await screen.keyboard.press('Escape');
    await first('.folio-draft #note-text').waitFor({state:'attached'});
    await click('[data-orbit-dest=mushaf]');
    const picker='.mushaf-pages select', toggle='.mushaf-caption input';
    for (const width of [320,390,768]) {
      await screen.setViewportSize({width,height:844});
      for (const pageNumber of [1,3,48,282,345,346,604]) {
        await first(picker).selectOption(String(pageNumber));
        await screen.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
        const layout=await screen.evaluate(()=>{
          const panel=document.querySelector('.mushaf-text');
          const controls=document.querySelector('.mushaf-pages');
          const ids=[...panel.querySelectorAll('.mushaf-marker')].map(mark=>mark.closest('button').dataset.verseId);
          // Ornamental seals can extend beyond the text column into the page margin.
          // Check actual content against the leaf and both scrolling containers.
          const leaf=panel.closest('.mushaf-leaf');
          const bounds=leaf.getBoundingClientRect();
          const main=document.querySelector('main');
          const overflow=Math.max(main.scrollWidth-main.clientWidth,leaf.scrollWidth-leaf.clientWidth,
            ...[...panel.querySelectorAll('button,.mushaf-marker')].map(element=>{
              const rect=element.getBoundingClientRect();
              return Math.max(bounds.left-rect.left,rect.right-bounds.right);
            }));
          return {
            overflow,
            controls:controls.offsetHeight, lines:panel.querySelectorAll('.print-line').length,
            complete:ids.length===new Set(ids).size && ids.length===new Set([...panel.querySelectorAll('button')].map(el=>el.dataset.verseId)).size,
            seals:ids.length
          };
        });
        const at=width+'px page '+pageNumber;
        check(layout.overflow<=1 && layout.controls<=55,at+' overflow');
        check(layout.complete && layout.seals && (pageNumber!==604 || layout.seals===15),at+' seals');
        if([3,48].includes(pageNumber))check(layout.lines===15,at+' line count');
      }
    }
    await first(picker).selectOption('1');
    await click('.mushaf-focus');
    check(!await first('.adaptive-header').isVisible(),'focus mode header');
    await screen.evaluate(()=>window.jameBack());
    check(await first('.adaptive-header').isVisible(),'back should exit focus mode');
    await click('.adaptive-header [data-action=readSettings]');
    await first('.reading-options fieldset select').selectOption('amiri');
    const scale=first('.reading-options fieldset:last-of-type input[type=range]');
    const setSize=value=>scale.evaluate((e,value)=>{
      e.value=value;e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'));
    },value);
    await setSize(150);
    check(await first('.mushaf-leaf.flow-type[data-face=amiri]').count()===1,'zoom and font');
    await setSize(100);
    check(await first('.mushaf-leaf.ruled').count()===1,'restore line layout');
    await first('.reading-options fieldset select').selectOption('naskh');
    await click('.reading-options .primary');
    await click(toggle);
    await first('.mushaf-interlinear:not(:empty)').waitFor();
    check(await screen.locator('.mushaf-unit .mushaf-interlinear').count()===7,'translations');
    await click(toggle);
    const verse='.mushaf-unit[data-verse-id="2"]';
    await click(verse);
    await click('.verse-sheet [data-action=markVerse]');
    await click(verse);
    await click('.verse-sheet [data-action=copyVerse]');
    check(await screen.evaluate(()=>window.lastCopy?.includes(document.querySelector('#quran-text').textContent)),'wrong verse copied');
    await click(verse);
    await click('.verse-sheet [data-action=notes]');
    await first('#note-text').fill('آزمون منصور');
    await click('#save-note');
    await screen.reload();
    await ready();
    check(await first('#note-text').inputValue()==='آزمون منصور','note persistence');
    check(await screen.evaluate(()=>JSON.parse(localStorage.getItem('mansour-research-v1')).bookmarks.includes(2)),'bookmark persistence');
    await click('[data-orbit-dest=home]');
    await click('.adaptive-header [data-action=readSettings]');
    await screen.locator('.quick-themes button').nth(2).click();
    const color=await first('.mushaf-unit[aria-current=true]').evaluate(el=>getComputedStyle(el).backgroundColor);
    check(color==='rgba(0, 0, 0, 0)','theme obscures selected Quran text');
    await click('.reading-options input[type=checkbox]');
    await click('.reading-options .primary');
    check(await first(toggle).isChecked(),'settings not synchronized');
    await first('.command-line input').fill('رحمت');
    await click('.command-line button');
    await first('.fts-results .search-item').waitFor();
    check(await first('#fts-panel input[name=term]').inputValue()==='رحمت','search term');
    const home='[data-orbit-dest=home]';
    await click(home);
    const jump=async address=>{
      await first('.command-line input').fill(address);
      await click('.command-line button');
    };
    await jump('۱:۸');
    check(await first('#home').isVisible(),'invalid address changed location');
    await jump('۲:۲۵۵');
    await first('.mushaf-unit[data-verse-id="262"][aria-current=true]').waitFor();
    check(await first(picker).inputValue()==='42','incorrect page');
    await click('.mushaf-unit[data-verse-id="262"]');
    await click('.verse-sheet [data-action=notes]');
    await first('#note-text').fill('پیش‌نویس آزمایشی');
    await screen.reload();
    await ready();
    check(await first('#note-text').inputValue()==='پیش‌نویس آزمایشی','lost draft');
    await click(home);
    await jump('القرآن');
    await first('.fts-results .search-item').waitFor();
    check((await first('.fts-results .search-item').innerText()).includes('قرآن کریم'),'no Arabic verses');
    await first('#fts-panel input[name=term]').fill('');
    await screen.waitForTimeout(500);
    check(await screen.locator('.fts-results .search-item').count()===0,'stale results');
    await screen.evaluate(()=>{localStorage.setItem('mansour-notebook-v1','{corrupt')});
    await screen.reload();
    await ready();
    await click('[data-orbit-dest=notebook]');
    await screen.evaluate(()=>window.MansourAndroid.saveDocument=(name,text)=>{window.recovery=text});
    await click('#nb-recovery');
    check(await screen.evaluate(()=>window.recovery==='{corrupt' && localStorage.getItem('mansour-notebook-v1')===window.recovery),'raw recovery failed');
    check(!errors.length,errors.join('\n'));
    return 'Passed mobile reading, translation, tools, storage, settings and search';
  } finally {await context.close()}
}
