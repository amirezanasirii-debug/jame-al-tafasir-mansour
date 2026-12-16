export const COURT_KEY = 'mansour-research-court-v1';
export const emptyCourt = () => ({format: COURT_KEY, pins: [], question: '', sources: []});

export function validateCourt(value) {
  if (value?.format !== COURT_KEY || !Array.isArray(value.pins) || value.pins.length > 2 ||
      new Set(value.pins).size !== value.pins.length ||
      value.pins.some(id => !Number.isInteger(id) || id < 1 || id > 6236) ||
      typeof value.question !== 'string' || value.question.length > 4000 ||
      !Array.isArray(value.sources) || value.sources.length > 1000) {
    throw Error('پروندهٔ پژوهش معتبر نیست');
  }
  const ids = new Set();
  for (const s of value.sources) {
    if (!s || typeof s.id !== 'string' || !s.id || ids.has(s.id) ||
        !value.pins.includes(s.ayahId) ||
        !['kind', 'title', 'author', 'edition', 'locator', 'excerpt'].every(k => typeof s[k] === 'string') ||
        !s.title.trim() || !s.locator.trim() || s.title.length > 200 || s.locator.length > 200 ||
        s.kind.length > 60 || s.author.length > 200 || s.edition.length > 200 || s.excerpt.length > 4000) {
      throw Error('مأخذ دستی معتبر نیست');
    }
    ids.add(s.id);
  }
  return value;
}

export function createCourtStore(storage) {
  let raw = storage.getItem(COURT_KEY), model = emptyCourt(), blocked = false;
  try { if (raw) model = validateCourt(JSON.parse(raw)); } catch { blocked = true; }
  return {
    get model() { return model; },
    get blocked() { return blocked; },
    save(next) {
      if (blocked) return 'blocked';
      if (storage.getItem(COURT_KEY) !== raw) return 'conflict';
      try {
        validateCourt(next);
        const value = JSON.stringify(next);
        storage.setItem(COURT_KEY, value);
        raw = value;
        model = next;
        return 'saved';
      } catch { return 'error'; }
    }
  };
}

export function courtMarkdown(model, ayahs, surahs) {
  validateCourt(model);
  const escape = s => String(s).replace(/\\/g, '\\\\').replace(/([*_\`\[\]#>])/g, '\\$1');
  const parts = ['# پروندهٔ پژوهش · جامع التفاسیر منصور'];
  if (model.question) parts.push('## پرسش\n' + escape(model.question));
  for (const id of model.pins) {
    const a = ayahs[id - 1];
    if (!a) continue;
    parts.push('## قرآن کریم · ' + escape(surahs[a.surah_id - 1].name_ar) + ' ' + a.number);
    parts.push('### متن آیه\n' + escape(a.text_original));
    parts.push('### مأخذ دستی / تأییدنشده');
    const sources = model.sources.filter(s => s.ayahId === id);
    for (const s of sources) {
      parts.push('- ' + escape(s.title) + '؛ ' + escape(s.locator) +
        (s.author ? '؛ ' + escape(s.author) : '') +
        (s.edition ? '؛ ' + escape(s.edition) : '') +
        (s.excerpt ? '\n  - گزیدهٔ واردشده: ' + escape(s.excerpt) : ''));
    }
    if (!sources.length) parts.push('برای این آیه مأخذ دستی ثبت نشده است.');
  }
  return parts.join('\n\n') + '\n';
}

export function setupResearchCourt({content, selected, go, download, toast, load, translation = () => ''}) {
  const store = createCourtStore(localStorage);
  const reader = document.getElementById('reader');
  const inspector = reader?.querySelector('.verse-inspector');
  if (!reader || !inspector) return {store, open() {}};
  const make = (tag, value, className) => {
    const el = document.createElement(tag);
    if (value !== undefined) el.textContent = value;
    if (className) el.className = className;
    return el;
  };
  const action = (host, label, handler) => {
    const b = make('button', label);
    b.type = 'button';
    b.onclick = handler;
    host.append(b);
    return b;
  };
  const tools = make('div', undefined, 'court-entry');
  const status = make('span');
  status.setAttribute('role', 'status');
  inspector.append(tools);
  const pinButton = action(tools, 'سنجاق آیه برای پژوهش', () => {
    const id = selected()?.id, m = store.model;
    if (!id) return;
    if (m.pins.includes(id)) return toast('این آیه سنجاق شده است.');
    if (m.pins.length >= 2) return toast('پرونده دو آیه دارد؛ یکی را از خود پرونده بردارید.');
    save({...m, pins: [...m.pins, id]});
  });
  action(tools, 'پروندهٔ پژوهش', open);
  tools.append(status);
  const bar = make('div', undefined, 'court-proofbar');
  const count = make('span');
  bar.append(count);
  action(bar, 'نمایش پرونده', open);
  reader.append(bar);
  const dialog = make('dialog', undefined, 'court-dialog');
  dialog.setAttribute('aria-label', 'پروندهٔ پژوهش جامع التفاسیر منصور');
  document.body.append(dialog);
  let origin = null, removed = null;

  function save(next) {
    const result = store.save(next);
    if (result !== 'saved') {
      toast(result === 'conflict' ? 'پرونده در جای دیگری تغییر کرده؛ صفحه را تازه‌سازی کنید.' :
        'پرونده ذخیره نشد؛ داده‌ها را بررسی کنید.');
      return;
    }
    refreshBar();
    if (dialog.open) render();
  }
  function refreshBar() {
    const pins = store.model.pins;
    bar.hidden = !pins.length;
    count.textContent = pins.length + ' از ۲ آیهٔ سنجاق‌شده';
    pinButton.disabled = store.blocked || pins.length >= 2 || pins.includes(selected()?.id);
    status.textContent = store.blocked ? 'پروندهٔ ذخیره‌شده خوانده نشد؛ داده‌های قبلی حفظ شده‌اند.' :
      pins.includes(selected()?.id) ? 'این آیه سنجاق شده است.' : '';
  }
  function open() {
    if (store.blocked) return toast('پروندهٔ ذخیره‌شده خوانده نشد.');
    origin = {id: selected()?.id, focus: document.activeElement};
    render();
    dialog.showModal();
  }
  function back() {
    const previous = origin;
    dialog.close();
    if (previous?.id) {
      const a = content.ayahs[previous.id - 1];
      go(a.surah_id, a.number);
      requestAnimationFrame(() => {
        const target = reader.querySelector('.mushaf-unit[data-verse-id="' + a.id + '"]');
        if (target) { target.focus({preventScroll: true}); target.scrollIntoView({block: 'center'}); }
        else previous.focus?.focus?.({preventScroll: true});
      });
    }
  }
  dialog.addEventListener('close', () => { origin = null; });

  function render() {
    const model = store.model;
    dialog.replaceChildren();
    const header = make('header', undefined, 'court-head');
    header.append(make('h2', 'پروندهٔ پژوهش · جامع التفاسیر منصور'));
    action(header, 'بازگشت به مصحف', back);
    dialog.append(header);
    const question = make('textarea');
    question.value = model.question;
    question.maxLength = 4000;
    question.placeholder = 'پرسش پژوهش را اینجا بنویسید…';
    question.setAttribute('aria-label', 'پرسش پژوهش');
    question.onchange = () => save({...store.model, question: question.value});
    dialog.append(question);
    const filter = make('select');
    filter.setAttribute('aria-label', 'بخش‌های پرونده');
    for (const [value, title] of [['all', 'همهٔ بخش‌ها'], ['text', 'متن و برگردان'], ['sources', 'فقط مآخذ']]) {
      const option = make('option', title);
      option.value = value;
      filter.append(option);
    }
    dialog.append(filter);
    const grid = make('div', undefined, 'court-grid');
    dialog.append(grid);
    const draw = () => {
      grid.replaceChildren();
      for (const id of model.pins) {
        const a = content.ayahs[id - 1];
        if (!a) continue;
        const card = make('article', undefined, 'court-card');
        card.append(make('h3', content.surahs[a.surah_id - 1].name_ar + ' · آیهٔ ' + a.number));
        action(card, 'برداشتن سنجاق', () => {
          removed = {id, sources: store.model.sources.filter(s => s.ayahId === id)};
          save({...store.model, pins: store.model.pins.filter(x => x !== id),
            sources: store.model.sources.filter(s => s.ayahId !== id)});
        });
        action(card, 'خواندن متن‌های این آیه', () => {
          dialog.close();
          go(a.surah_id, a.number);
          document.querySelector('[data-tab="noor"]')?.click();
          reader.querySelector('.research-card')?.scrollIntoView({block: 'start'});
        });
        if (filter.value !== 'sources') {
          const arabic = make('p', a.text_original, 'court-arabic');
          arabic.lang = 'ar'; arabic.dir = 'rtl';
          card.append(arabic);
          const note = make('p', 'برگردان از ترجمهٔ منتخب برنامه');
          note.className = 'court-translation';
          card.append(note);
          const choice = translation();
          const translationPromise = choice.startsWith('noor:') ?
            load('research-data/' + a.surah_id + '.json', true).then(data =>
              data?.translations?.[a.number]?.find(t => String(t.bookId) === choice.slice(5))?.text) :
            Promise.resolve(content.books.find(b => b.id === choice)?.entries.find(e => e.ayah_id === a.id)?.text);
          translationPromise.then(text => {
            if (!note.isConnected) return;
            note.textContent = typeof text === 'string' && text ? text : 'برای این آیه برگردانی در دادهٔ فعلی پیدا نشد.';
          }).catch(() => { note.textContent = 'برگردان در دادهٔ فعلی در دسترس نیست.'; });
        }
        if (filter.value !== 'text') {
          card.append(make('h4', 'مآخذ دستی / تأییدنشده'));
          for (const s of model.sources.filter(x => x.ayahId === id)) {
            const p = make('p', [s.title, s.locator, s.author, s.edition, s.excerpt].filter(Boolean).join(' · '));
            p.dir = 'auto'; card.append(p);
            action(card, 'ویرایش مأخذ', () => sourceForm(s));
            action(card, 'برداشتن مأخذ', () => {
              removed = {source: s};
              save({...store.model, sources: store.model.sources.filter(x => x.id !== s.id)});
            });
          }
          action(card, 'افزودن مأخذ دستی', () => sourceForm(null, id));
        }
        grid.append(card);
      }
      if (!model.pins.length) grid.append(make('p', 'برای آغاز، آیه‌ای را در مصحف سنجاق کنید.'));
    };
    filter.onchange = draw;
    draw();
    const footer = make('div', undefined, 'court-actions');
    dialog.append(footer);
    action(footer, 'بازگرداندن برداشت آخر', () => {
      if (!removed) return;
      const value = removed; removed = null;
      const current = store.model;
      if (value.id && current.pins.length < 2) save({...current,
        pins: [...current.pins, value.id], sources: [...current.sources, ...value.sources]});
      else if (value.source && current.pins.includes(value.source.ayahId))
        save({...current, sources: [...current.sources, value.source]});
    });
    action(footer, 'خروجی Markdown', () =>
      download('mansour-research-court.md', courtMarkdown(store.model, content.ayahs, content.surahs),
        'text/markdown;charset=utf-8'));
    action(footer, 'نمای چاپ', () => {
      dialog.classList.add('court-printing');
      window.print();
      setTimeout(() => dialog.classList.remove('court-printing'), 1000);
    });
  }

  function sourceForm(existing, ayahId) {
    const source = existing || {id: crypto.randomUUID(), ayahId, kind: 'کتاب', title: '', author: '',
      edition: '', locator: '', excerpt: ''};
    const form = make('form', undefined, 'court-source-form');
    for (const [key, label, required] of [
      ['kind', 'نوع', false], ['title', 'نام اثر', true], ['author', 'مؤلف یا مترجم', false],
      ['edition', 'نسخه یا چاپ', false], ['locator', 'محل نقل', true],
      ['excerpt', 'گزیدهٔ اختیاری', false]
    ]) {
      const wrapper = make('label', label);
      const field = make(key === 'excerpt' ? 'textarea' : 'input');
      field.name = key; field.value = source[key]; field.required = required;
      field.maxLength = key === 'excerpt' ? 4000 : key === 'kind' ? 60 : 200;
      wrapper.append(field); form.append(wrapper);
    }
    form.onsubmit = event => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const next = {...source};
      for (const key of ['kind', 'title', 'author', 'edition', 'locator', 'excerpt'])
        next[key] = form.elements[key].value.trim();
      const model = store.model;
      save({...model, sources: existing ? model.sources.map(s => s.id === source.id ? next : s) :
        [...model.sources, next]});
    };
    const submit = make('button', 'ثبت مأخذ تأییدنشده');
    submit.type = 'submit'; form.append(submit);
    action(form, 'انصراف', render);
    dialog.replaceChildren(form);
    form.querySelector('input[name=title]').focus();
  }
  document.addEventListener('mansour-verse', refreshBar);
  refreshBar();
  return {store, open};
}
