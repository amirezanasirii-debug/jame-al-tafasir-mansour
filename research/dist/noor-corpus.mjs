import {normalize} from './research-core.mjs';


export const CORPUS_KINDS = [
  ['translations', 'ترجمه‌ها'],
  ['commentaries', 'تفسیر و گزیده‌ها'],
  ['words', 'واژگان']
];

export const hasNoorContent = value => Object.values(value?.categories || {})
  .some(section => section?.complete || section?.received > 0);

export function validateNoorVerse(value, surah, verse) {
  if (!Number.isInteger(surah) || surah < 1 || surah > 114 ||
      !Number.isInteger(verse) || verse < 1 || verse > 286 ||
      value?.format !== 'mansour-noor-verse-v1' || value.surah !== surah ||
      value.verse !== verse || typeof value.categories !== 'object' ||
      value.categories === null || Array.isArray(value.categories)) throw Error('بستهٔ متن آیه معتبر نیست.');
  for (const [kind, section] of Object.entries(value.categories)) {
    if (!CORPUS_KINDS.some(([key]) => key === kind) || !section ||
        !Array.isArray(section.items) || !Array.isArray(section.pages) ||
        !Number.isInteger(section.received) || section.received !== section.items.length ||
        section.items.length > 10000 || typeof section.complete !== 'boolean' ||
        section.items.some(row => !row || typeof row !== 'object' || Array.isArray(row)) ||
        (section.expected != null && (!Number.isInteger(section.expected) || section.expected < 0)) ||
        (section.complete && (section.expected !== section.received || section.error || section.unverified))) {
      throw Error('بخش متن آیه معتبر نیست.');
    }
  }
  return value;
}

// The index belongs to the open verse view only. Original records remain untouched.
// Normalize each record once, not again on every keystroke or pagination click.
export function createNoorSearch(items) {
  const indexed = items.map(row => ({row, text: normalize([
    row.Text, row.Roots, ...(Array.isArray(row.WordRoots)?row.WordRoots:[]), row.Brief, row.BookTitle, row.bookTitle, row.AuthorFullName,
    row.SurahTitle, row.RelatedTypeTitle, row.Title, row.SubjectPath,
    row.ProperNameTitle, row.ProperNameAbout, row.WordTitle
  ].filter(Boolean).join(' '))}));
  return query => {
    const needle = normalize(query);
    return indexed.filter(entry => !needle || entry.text.includes(needle)).map(entry => entry.row);
  };
}

export async function renderNoorCorpus({ayah, data, plain, notebook, onOpenNote}) {
  const root = document.createElement('section');
  root.className = 'noor-corpus';
  const make = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const a = await data('noor-corpus/' + ayah.surah_id + '/' + ayah.number + '.json', true);
  if (!a || !hasNoorContent(a)) {
    root.append(make('p', 'برای این آیه هنوز متن تکمیلی در این بسته موجود نیست.', 'footnote'));

    return root;
  }
  const verse = validateNoorVerse(a, ayah.surah_id, ayah.number);
  root.dataset.verse = ayah.surah_id + ':' + ayah.number;
  const summary = CORPUS_KINDS.filter(([key]) => verse.categories[key]).map(([key, label]) => {
    const part = verse.categories[key];
    if(key==='commentaries'){
      const count=part.items.filter(row=>row.detail).length;
      return count.toLocaleString('fa-IR')+' قطعهٔ تفسیر و '+(part.received-count).toLocaleString('fa-IR')+' گزیده';
    }
    return label + ': ' + part.received.toLocaleString('fa-IR') +
      (part.complete ? '' : ' (ناقص)');
  }).join(' · ');
  root.append(make('h3', 'متن آیه برای همین آیه'), make('p', summary, 'footnote'));
  root.append(make('p', 'جست‌وجو در منابع آفلاین همین آیه انجام می‌شود.', 'footnote'));
  const controls = make('div', undefined, 'nb-tool-fields');
  const select = make('select');
  select.setAttribute('aria-label', 'نوع متن آیه');
  for (const [key, label] of CORPUS_KINDS) {
    if (!verse.categories[key]) continue;
    const option = make('option', label + ' (' + verse.categories[key].received.toLocaleString('fa-IR') + ')');
    option.value = key;
    select.append(option);
  }
  if (verse.categories.commentaries) select.value = 'commentaries';
  const search = make('input');
  search.type = 'search';
  search.placeholder = 'جست‌وجو در متن‌های همین آیه';
  search.setAttribute('aria-label', search.placeholder);
  controls.append(select, search);
  root.append(controls);
  const status = make('p');
  status.setAttribute('role', 'status');
  root.append(status);
  const list = make('div', undefined, 'noor-corpus-list');
  root.append(list);
  const more = make('button', 'نمایش موارد بیشتر');
  more.type = 'button';
  root.append(more);
  let limit = 20;
  const searches = new Map();

  function draw() {
    const section = verse.categories[select.value];
    if (!searches.has(select.value)) searches.set(select.value, createNoorSearch(section.items));
    const items = searches.get(select.value)(search.value);
    status.textContent = items.length.toLocaleString('fa-IR') + ' مورد در این بسته';
    list.replaceChildren();
    for (const row of items.slice(0, limit)) {
      const title = row.WordTitle ? row.WordTitle + ' · ' + (row.BookTitle || row.Title || 'واژه') :
        row.BookTitle || row.bookTitle || row.ProperNameTitle || row.Title ||
        row.SurahTitle || row.RelatedTypeTitle || 'متن پژوهشی';
      const card = make('article', undefined, 'source-card');
      card.append(make('h4', plain(title)));
      const locator = [row.AuthorFullName, row.VolumeNumber ?? row.VolumNumber,
        row.BookFromPage, row.BookToPage, row.SubjectPath,
        Array.isArray(row.WordRoots) ? row.WordRoots.join('، ') : '']
        .filter(x => x !== null && x !== undefined && x !== '');
      if (locator.length) card.append(make('p', locator.join(' · '), 'footnote'));
      if (select.value === 'commentaries') card.append(make('p',row.detail ? 'قطعهٔ تفسیر' : 'گزیدهٔ تفسیر','footnote'));
      const sourceText = row.Text || row.Brief || row.ProperNameAbout ||
        row.SubjectPath || row.Title || row.ProperNameTitle || '';
      const body = make('div', sourceText, 'najm-archive-text');
      body.dir = 'auto';
      card.append(body);
      const capture = make('button', 'بردن متن به دفتر پژوهش');
      capture.type = 'button';
      capture.onclick = () => {
        const text = sourceText;
        const note = [text, '', 'منبع: ' + plain(title), locator.join(' · '),
          'آیه: ' + ayah.surah_id + ':' + ayah.number].filter(Boolean).join('\n');
        const id = notebook?.capture({title: plain(title).slice(0, 200), body: note, ref: null});
        if (id) onOpenNote(id);
      };
      card.append(capture);
      list.append(card);
    }
    more.hidden = items.length <= limit;
  }
  select.onchange = () => { limit = 20; draw(); };
  search.oninput = () => { limit = 20; draw(); };
  more.onclick = () => { limit += 20; draw(); };
  draw();
  return root;
}
