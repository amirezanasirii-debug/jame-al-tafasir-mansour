/* Motion & keyboard navigation polish for Mansour (Desktop + Android). */
export function setupMotionPolish() {
  if (typeof document === 'undefined') return;
  if (!document.querySelector('link[href$="motion-polish.css"]')) {
    document.head.append(
      Object.assign(document.createElement('link'), {
        rel: 'stylesheet',
        href: 'motion-polish.css'
      })
    );
  }

  // Ctrl+K / Cmd+K opens the searchable tools menu (or focuses reader search).
  document.addEventListener('keydown', (event) => {
    if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return;
    const drawer = document.getElementById('tools-drawer');
    const trigger = document.getElementById('tools-menu');
    if (drawer && trigger && !drawer.open) {
      event.preventDefault();
      trigger.click();
      const menuSearch = drawer.querySelector('.fusion-menu-search');
      if (menuSearch) requestAnimationFrame(() => menuSearch.focus());
      return;
    }
    const searchInput = document.getElementById('search');
    if (searchInput && !document.getElementById('reader')?.hidden) {
      event.preventDefault();
      searchInput.focus();
    }
  });
}
