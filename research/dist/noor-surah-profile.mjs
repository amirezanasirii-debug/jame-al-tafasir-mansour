export function validateNoorSurahProfile(value, surah) {
  if (value?.format !== 'mansour-noor-surah-profile-v1' || value.surah !== surah ||
      value.complete !== true || !Array.isArray(value.sections) || !value.sections.length ||
      value.sections.some(row => typeof row?.Text !== 'string')) {
    throw Error('معرفی سوره در بستهٔ قرآنی معتبر نیست.');
  }
  return value;
}

export async function renderNoorSurahProfile({surah, load, plain}) {
  const root = document.createElement('div');
  root.className = 'noor-surah-profile';
  const raw = await load(`noor-corpus/surah-profiles/${surah}.json`, true);
  if (!raw?.complete) {
    root.textContent = 'معرفی این سوره هنوز به بستهٔ آفلاین اضافه نشده است.';
    return root;
  }
  const record = validateNoorSurahProfile(raw, surah);
  const fragment = document.createDocumentFragment();
  for (const section of record.sections) {
    const article = document.createElement('article');
    article.className = 'source-card';
    const title = document.createElement('h3');
    title.textContent = plain(section.Title || section.About || 'معرفی سوره');
    const body = document.createElement('div');
    body.className = 'najm-archive-text';
    body.textContent = plain(section.Text).replace(/\b(?:https?:\/\/|www\.)\S+/gi, '').trim();
    if (!body.textContent) continue;
    article.append(title, body);
    fragment.append(article);
  }
  root.append(fragment);
  return root;
}
