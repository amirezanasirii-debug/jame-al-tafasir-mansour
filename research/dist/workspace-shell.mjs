/* Unified 3-Zone Workspace Architecture (V5.1) */
export const SHELL_DESTINATIONS = [
  {id: 'reader-mushaf', label: 'تلاوت مصحف'},
  {id: 'reader-qa', label: 'پرسش و پاسخ تفسیر'},
  {id: 'library-search', label: 'جست‌وجوی کتاب‌ها'},
  {id: 'notebook', label: 'دفتر فیش'}
];

export function setupWorkspaceShell({view, onOpenMushaf, onOpenQA, onOpenSearch, onToggleZen}) {
  if (typeof document === 'undefined') return null;

  if (!document.querySelector('link[href$="workspace-shell.css"]')) {
    document.head.append(
      Object.assign(document.createElement('link'), {
        rel: 'stylesheet',
        href: 'workspace-shell.css'
      })
    );
  }

  const main = document.querySelector('main');
  const topbar = main?.querySelector('.topbar');
  if (!main || !topbar || document.getElementById('mns-arch-ribbon')) return null;

  const ribbon = document.createElement('nav');
  ribbon.id = 'mns-arch-ribbon';
  ribbon.className = 'mns-arch-ribbon';
  ribbon.setAttribute('aria-label', 'نوار فرمان معماری یکپارچه');

  const actions = {
    'reader-mushaf': () => { view('reader'); onOpenMushaf?.(); },
    'reader-qa': () => { view('reader'); onOpenQA?.(); },
    'library-search': () => { view('library'); onOpenSearch?.(); },
    'notebook': () => { view('notebook'); }
  };

  for (const dest of SHELL_DESTINATIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.shellDest = dest.id;
    btn.textContent = dest.label;
    btn.onclick = actions[dest.id];
    ribbon.append(btn);
  }

  const spacer = document.createElement('span');
  spacer.className = 'mns-arch-spacer';
  const zenBtn = document.createElement('button');
  zenBtn.type = 'button';
  zenBtn.id = 'mns-zen-toggle';
  zenBtn.textContent = 'تمرکز مصحف';
  zenBtn.setAttribute('aria-pressed', 'false');

  const zenExit = document.createElement('button');
  zenExit.type = 'button';
  zenExit.className = 'mns-zen-exit';
  zenExit.textContent = 'خروج از حالت تمرکز';

  function setZen(next) {
    document.body.classList.toggle('mns-zen', next);
    zenBtn.setAttribute('aria-pressed', String(next));
    onToggleZen?.(next);
  }
  zenBtn.onclick = () => setZen(!document.body.classList.contains('mns-zen'));
  zenExit.onclick = () => setZen(false);

  ribbon.append(spacer, zenBtn);
  topbar.after(ribbon);
  document.body.append(zenExit);

  // Floating Mini-Audio & Active Ayah Dock
  const audio = document.getElementById('audio');
  const loc = document.getElementById('location');
  if (audio) {
    const dock = document.createElement('div');
    dock.id = 'mns-mini-dock';
    dock.className = 'mns-mini-dock';
    dock.setAttribute('role', 'region');
    dock.setAttribute('aria-label', 'پخش سریع تلاوت');

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.textContent = '▶ تلاوت';
    playBtn.onclick = () => {
      if (audio.paused) audio.play().catch(() => {});
      else audio.pause();
    };
    audio.addEventListener('play', () => { playBtn.textContent = '❚❚ توقف'; });
    audio.addEventListener('pause', () => { playBtn.textContent = '▶ تلاوت'; });

    const locText = document.createElement('span');
    locText.className = 'mns-mini-loc';
    locText.textContent = loc?.textContent || 'قرآن کریم';

    const jumpBtn = document.createElement('button');
    jumpBtn.type = 'button';
    jumpBtn.textContent = 'آیهٔ جاری';
    jumpBtn.onclick = () => view('reader');

    document.addEventListener('mansour-verse', () => {
      if (loc?.textContent) locText.textContent = loc.textContent;
    });

    dock.append(playBtn, locText, jumpBtn);
    document.body.append(dock);
  }

  return {ribbon, setZen};
}
