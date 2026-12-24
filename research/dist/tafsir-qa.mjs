import {normalize} from './research-core.mjs';

const STOP_WORDS = new Set([
  'چیست','چیه','چرا','چگونه','چطور','کدام','کیست','کجا','این','ان','ایه','در','از','به','با','را','و','که','است','هست','شد','شود','می','برای','درباره','مورد','تفسیر','قران','ما','من','فی','عن','علی','الی','هل','ماذا','کیف'
]);

const INTENT_HINTS = [
  {triggers: ['نزول','شان','سبب','علت'], hints: ['نزول','نازل','سبب','شان','هنگام','مکه','مدینه']},
  {triggers: ['معنی','معنا','مفهوم','مقصود','منظور'], hints: ['معنی','معنا','مقصود','مراد','اشاره','یعنی']},
  {triggers: ['حکم','احکام','تکلیف','وظیفه','فقه'], hints: ['حکم','احکام','واجب','حرام','جائز','تکلیف','دستور','امر','نهی']},
  {triggers: ['پیام','نکته','درس','نتیجه','هدف'], hints: ['پیام','نکته','درس','عبرت','هدایت','نتیجه','آموزنده']},
  {triggers: ['داستان','قصه','مصداق','کی','چه کسی'], hints: ['داستان','قصه','قوم','پیامبر','یاران','واقعه']}
];

export const QUICK_QUESTIONS = [
  'شأن و سبب نزول این آیه چیست؟',
  'معنای واژه‌ها و مقصود اصلی آیه چیست؟',
  'پیام‌ها و نکات تربیتی این آیه چیست؟',
  'احکام و وظایف بیان‌شده در این آیه چیست؟',
  'داستان یا مصداق تاریخی این آیه چیست؟'
];

export function extractQueryTerms(question) {
  const clean = normalize(String(question || ''));
  const tokens = clean.match(/[\p{L}\p{N}]+/gu) || [];
  const core = tokens.filter(t => t.length >= 2 && !STOP_WORDS.has(t));
  const expanded = new Set(core);
  for (const {triggers, hints} of INTENT_HINTS) {
    if (core.some(t => triggers.includes(t))) {
      for (const h of hints) expanded.add(h);
    }
  }
  return {clean, core, expanded: [...expanded]};
}

export function passageRanges(value) {
  const text=String(value??''),spans=[];
  for(const line of text.matchAll(/[^\r\n]+/g)){
    let start=line.index,end=start+line[0].length;
    while(start<end&&/\s/u.test(text[start]))start++;
    while(end>start&&/\s/u.test(text[end-1]))end--;
    while(start<end){
      let stop=Math.min(start+650,end);
      if(stop<end){const space=text.lastIndexOf(' ',stop);stop=space>start?space:end;}
      spans.push({excerpt:text.slice(start,stop),start,end:stop});
      start=stop;while(start<end&&/\s/u.test(text[start]))start++;
    }
  }
  return spans;
}

export function searchTafsirPassages(question, sources) {
  const {clean, core, expanded} = extractQueryTerms(question);
  if (!core.length) return [];
  const hits = [];
  for (const src of sources || []) {
    for (const span of passageRanges(src.text)) {
      const chunk=span.excerpt;
      const norm = normalize(chunk);
      let score = 0;
      const matched = [];
      if (clean.length >= 4 && norm.includes(clean)) score += 12;
      for (const term of core) {
        if (norm.includes(term)) { score += 4; matched.push(term); }
      }
      for (const hint of expanded) {
        if (!core.includes(hint) && norm.includes(hint)) score += 1.5;
      }
      if (matched.length > 0 && score >= 4) {
        hits.push({
          bookId: src.bookId,
          bookTitle: src.bookTitle,
          volume: src.volume ?? '—',
          page: src.page ?? '—',
          excerpt: chunk,
          ref: src.ref ? {...src.ref,range:{start:span.start,end:span.end,unit:'utf16'}} : null,
          score,
          matchedTerms: [...new Set(matched)]
        });
      }
    }
  }
  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, 8);
}

export async function renderTafsirQA({assistant,ayah, label, content, offlineManifest, data, plain, copyText, toast, notebook, onOpenNote}) {
  const root = document.createElement('div');
  root.className = 'qa-panel';

  const intro = document.createElement('p');
  intro.className = 'footnote';
  intro.textContent = 'پرسش خود را دربارهٔ این آیه بنویسید؛ پاسخ‌ها به‌صورت کاملاً آفلاین و عیناً از متن تفاسیر معتبر همین آیه با ذکر منبع استخراج می‌شوند.';

  const form = document.createElement('form');
  form.className = 'search-box qa-form';
  const input = document.createElement('input');
  input.type = 'search';
  input.placeholder = 'مثلاً: شأن نزول این آیه چیست؟ یا مقصود از واژهٔ ... چیست؟';
  input.setAttribute('aria-label', 'پرسش از تفسیر');
  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.className = 'primary';
  submit.textContent = 'یافتن پاسخ';
  form.append(input, submit);

  const chips = document.createElement('div');
  chips.className = 'qa-chips';
  for (const q of QUICK_QUESTIONS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'qa-chip';
    b.textContent = q;
    b.onclick = () => { input.value = q; runQuery(); };
    chips.append(b);
  }

  const status = document.createElement('p');
  status.className = 'footnote';
  status.setAttribute('role', 'status');
  const results = document.createElement('div');
  results.className = 'qa-results';

  root.append(intro, form, chips, status, results);

  let cachedSources = null,queryTicket=0;
  async function loadAllSources() {
    if (cachedSources) return cachedSources;
    const collected = [];
    const bookIndex=content.books.findIndex(b=>b.id==='moyassar');
    const moyassar=content.books[bookIndex];
    const moyassarEntry = moyassar?.entries.find(e => e.ayah_id === ayah.id);
    if (moyassarEntry?.text) {
      collected.push({bookId:'moyassar',bookTitle:moyassar.title,text:plain(moyassarEntry.text),ref:{source:'moyassar',title:moyassar.title,surah:ayah.surah_id,verse:ayah.number,edition:moyassar.version,documentId:'content.json',sectionId:`books/${bookIndex}/entries/${moyassar.entries.indexOf(moyassarEntry)}`}});
    }
    const bookEntries = Object.entries(offlineManifest?.books || {});
    await Promise.allSettled(bookEntries.map(async ([id, title]) => {
      try {
        const d = await data(`offline/tafsir/${id}/${ayah.surah_id}.json`, true);
        const rows = d?.[ayah.number] || [];
        for (const [groupIndex,group] of rows.entries()) {
          for (const [pageIndex,p] of (group.pages || []).entries()) {
            if (p.text) {
              collected.push({
                bookId: id,
                bookTitle: group.title || title,
                volume: group.volume,
                page: p.page,
                text: plain(p.text),
                ref:{source:id,title:group.title||title,surah:ayah.surah_id,verse:ayah.number,edition:offlineManifest.version,documentId:`offline/tafsir/${id}/${ayah.surah_id}.json`,sectionId:`${ayah.number}/${groupIndex}/pages/${pageIndex}`,volume:group.volume,page:p.page}
              });
            }
          }
        }
      } catch { /* skip missing book */ }
    }));
    cachedSources = collected;
    return collected;
  }

  async function runQuery() {
    const ticket=++queryTicket;
    const q = input.value.trim();
    results.replaceChildren();
    if (!q) { status.textContent = 'ابتدا پرسش خود را بنویسید یا یکی از پرسش‌های آماده را بزنید.'; return; }
    status.textContent = 'در حال جست‌وجو در تفاسیر این آیه…';
    let sources;
    try{sources=await loadAllSources();}catch{if(ticket===queryTicket)status.textContent='بارگیری منابع انجام نشد؛ دوباره تلاش کنید.';return;}
    if(ticket!==queryTicket||!root.isConnected)return;
    const hits = searchTafsirPassages(q, sources);
    if (!hits.length) {
      status.textContent = `از میان ${sources.length} بخش تفسیری این آیه، پاسخ مستقیمی با این واژه‌ها یافت نشد.`;
      const emptyBox = document.createElement('div');
      emptyBox.className = 'empty';
      emptyBox.textContent = 'پاسخ دقیقی با این عبارت در تفاسیر بارگذاری‌شدهٔ این آیه پیدا نشد. عبارت ساده‌تری بنویسید یا تب «تفاسیر» را بررسی کنید.';
      results.append(emptyBox);
      return;
    }
    status.textContent = `${hits.length} پاسخ مستند از تفاسیر ${label} یافت شد:`;
    for (const hit of hits) {
      const card = document.createElement('article');
      card.className = 'ref-card qa-answer';
      const title = document.createElement('h3');
      title.textContent = `${hit.bookTitle} · جلد ${hit.volume} · صفحهٔ ${hit.page}`;
      const body = document.createElement('div');
      body.className = 'source-text';
      body.textContent = hit.excerpt;
      const actions = document.createElement('div');
      actions.className = 'note-actions';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.textContent = 'کپی پاسخ با ارجاع';
      copyBtn.onclick = async () => {
        const refText = `پرسش: ${q}\n\nپاسخ (${hit.bookTitle}، ج ${hit.volume}، ص ${hit.page} — ${label}):\n${hit.excerpt}`;
        try { await copyText(refText); toast('پاسخ و ارجاع دقیق کپی شد.'); }
        catch { toast('کپی خودکار انجام نشد.'); }
      };
      actions.append(copyBtn);

      if (notebook && hit.ref?.edition && hit.ref.documentId && hit.ref.sectionId) {
        const noteBtn = document.createElement('button');
        noteBtn.type = 'button';
        noteBtn.textContent = 'ذخیره در فیش پژوهشی';
        noteBtn.onclick = () => {
          const id = notebook.capture({
            ref: hit.ref,
            title: `پرسش و پاسخ: ${q}`,
            body: `[[${ayah.surah_id}:${ayah.number}]]\n\nپرسش: ${q}\n\nپاسخ مستند:\n${hit.excerpt}\nمنبع: ${hit.bookTitle} · جلد ${hit.volume} · صفحهٔ ${hit.page}`
          });
          if (id && onOpenNote) onOpenNote(id);
        };
        actions.append(noteBtn);
      }

      card.append(title, body, actions);
      results.append(card);
    }
  }

  form.onsubmit = (e) => { e.preventDefault(); runQuery(); };
  assistant?.(root,{ayah,label:String(label),content,data,plain,loadAllSources});
  return root;
}
