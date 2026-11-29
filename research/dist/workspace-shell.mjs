/* Unified 3-Zone Workspace Architecture (V5.1) */
export const SHELL_DESTINATIONS = [
  {id: 'reader-mushaf', label: 'مطالعهٔ مصحف'},
  {id: 'reader-qa', label: 'پرسش و پاسخ هوشمند'},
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

  const isAndroidAdaptive = document.body.classList.contains('android-adaptive');
  const main = document.querySelector('main');
  const topbar = main?.querySelector('.topbar');
  if (!main || !topbar || isAndroidAdaptive || document.getElementById('mns-arch-ribbon')) return null;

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

  return {ribbon, setZen};
}
