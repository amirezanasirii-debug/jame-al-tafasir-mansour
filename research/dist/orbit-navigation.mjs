/* Orbit Adaptive Navigation (6.1.0) */
import {msg,uiText,uiAttr} from './i18n.mjs';
import {icon} from './adaptive-icons.mjs';

export const ORBIT_BREAKPOINTS = {
  desktop: 1100,
  tablet: 760
};

export const ORBIT_PALETTE = {
  canvas: '#faf7f2',
  primary: '#0b3b34',
  gold: '#b69a61'
};

export const ORBIT_DESTINATIONS = [
  { id: 'home', label: 'خانه' },
  { id: 'study', label: 'مطالعه' },
  { id: 'mushaf', label: 'مصحف' },
  { id: 'search', label: 'جست‌وجو' },
  { id: 'notebook', label: 'دفتر فیش' }
];

/**
 * Resolves the Orbit layout mode from viewport width and platform flags.
 * @param {number} width
 * @param {{ androidAdaptive?: boolean }} [options]
 * @returns {'desktop-3pane' | 'tablet-2pane' | 'mobile-1pane'}
 */
export function resolveOrbitMode(width, options = {}) {
  if (options?.androidAdaptive) return 'mobile-1pane';
  if (!Number.isFinite(width) || width <= 0) return 'desktop-3pane';
  if (width >= ORBIT_BREAKPOINTS.desktop) return 'desktop-3pane';
  if (width >= ORBIT_BREAKPOINTS.tablet) return 'tablet-2pane';
  return 'mobile-1pane';
}

/**
 * Computes safe bottom padding (px) so bottom bar & floating dock never cover Quran text.
 * @param {'desktop-3pane' | 'tablet-2pane' | 'mobile-1pane'} mode
 * @param {number} [dockHeight=84]
 * @param {number} [safeAreaBottom=0]
 * @param {number} [navHeight=78]
 * @returns {number}
 */
export function getSafeBottomPadding(mode, dockHeight = 84, safeAreaBottom = 0, navHeight = 78) {
  if (mode !== 'mobile-1pane') return 24;
  const dock = Number.isFinite(dockHeight) && dockHeight > 0 ? dockHeight : 84;
  const nav = Number.isFinite(navHeight) && navHeight > 0 ? navHeight : 78;
  const inset = Number.isFinite(safeAreaBottom) && safeAreaBottom > 0 ? safeAreaBottom : 0;
  return nav + dock + inset + 20;
}

/**
 * Normalizes a stable verse anchor object from a DOM element or plain object.
 * @param {any} source
 * @returns {{ surah_id: number, verse_number: number, ayahId: number | null } | null}
 */
export function createVerseAnchor(source) {
  if (!source) return null;
  const ds = source.dataset || source;
  const surah_id = Number(ds.surah_id ?? ds.surahId ?? ds.surah ?? ds.chapter);
  const verse_number = Number(ds.verse_number ?? ds.verseNumber ?? ds.verse ?? ds.number);
  const rawAyah = ds.ayahId ?? ds.ayah_id ?? ds.ayah ?? ds.id;
  const ayahId = Number.isFinite(Number(rawAyah)) && Number(rawAyah) > 0 ? Number(rawAyah) : null;

  if (!Number.isFinite(surah_id) || surah_id <= 0 || !Number.isFinite(verse_number) || verse_number <= 0) {
    if (ayahId !== null) {
      return { surah_id: 0, verse_number: 0, ayahId };
    }
    return null;
  }
  return { surah_id, verse_number, ayahId };
}

/**
 * Finds and restores scroll visibility for a verse anchor after resize/theme/density changes.
 * @param {Element | null} container
 * @param {{ surah_id?: number, verse_number?: number, ayahId?: number | null } | null} anchor
 * @param {{ findElement?: (anchor: any) => any, scrollToElement?: (el: any) => void }} [options]
 * @returns {{ restored: boolean, anchor: { surah_id: number, verse_number: number, ayahId: number | null } | null }}
 */
export function preserveVerseAnchor(container, anchor, options = {}) {
  const normalized = createVerseAnchor(anchor);
  if (!normalized) return { restored: false, anchor: null };

  let target = null;
  if (typeof options.findElement === 'function') {
    target = options.findElement(normalized);
  } else if (container && typeof container.querySelector === 'function') {
    const selectors = [];
    if (normalized.ayahId !== null) {
      selectors.push(`[data-ayah="${normalized.ayahId}"]`);
      selectors.push(`[data-ayah-id="${normalized.ayahId}"]`);
      selectors.push(`[data-verse-id="${normalized.ayahId}"]`);
    }
    if (normalized.surah_id > 0 && normalized.verse_number > 0) {
      selectors.push(`[data-surah="${normalized.surah_id}"][data-verse="${normalized.verse_number}"]`);
      selectors.push(`[data-chapter="${normalized.surah_id}"][data-ayah="${normalized.verse_number}"]`);
    }
    for (const sel of selectors) {
      target = container.querySelector(sel);
      if (target) break;
    }
  }

  if (!target) return { restored: false, anchor: normalized };

  if (typeof options.scrollToElement === 'function') {
    options.scrollToElement(target);
  } else if (typeof target.scrollIntoView === 'function') {
    target.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
  return { restored: true, anchor: normalized };
}

/**
 * Attaches Orbit adaptive navigation (5-item bottom bar, floating quick-actions, resize/theme/density anchor).
 * @param {{ getAnchor?: () => any, onNavigate?: (id: string) => void, onModeChange?: (mode: string) => void, onAnchorRestore?: (result: any) => void, dockHeight?: number, navHeight?: number }} [options]
 */
export function setupOrbitNavigation(options = {}) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null;

  if (!document.querySelector('link[href$="orbit-navigation.css"]')) {
    document.head.append(
      Object.assign(document.createElement('link'), {
        rel: 'stylesheet',
        href: 'orbit-navigation.css'
      })
    );
  }

  const dockHeight = Number.isFinite(options.dockHeight) ? options.dockHeight : 84;
  const navHeight = Number.isFinite(options.navHeight) ? options.navHeight : 78;
  document.documentElement.style.setProperty('--orbit-dock-height', `${dockHeight}px`);
  document.documentElement.style.setProperty('--orbit-float-space', `${dockHeight}px`);
  document.documentElement.style.setProperty('--orbit-nav-height', `${navHeight}px`);

  let bottomBar = document.getElementById('orbit-bottom-nav');
  if (!bottomBar && options.renderBottomNav !== false) {
    const existing=document.querySelector('.android-adaptive .adaptive-nav');
    bottomBar = existing || document.createElement('nav');
    bottomBar.replaceChildren();
    bottomBar.id = 'orbit-bottom-nav';
    bottomBar.classList.add('orbit-bottom');
    uiAttr(bottomBar,'aria-label',msg('orbit.navigation'));

    for (const dest of ORBIT_DESTINATIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'orbit-bottom-item';
      btn.dataset.orbitDest = dest.id;
      const label = document.createElement('span');
      uiText(label,msg('orbit.'+dest.id));
      btn.innerHTML=icon({home:'home',study:'layers',mushaf:'book',search:'search',notebook:'pen'}[dest.id]);
      btn.append(label);
      btn.onclick = () => {
        for (const item of bottomBar.querySelectorAll('.orbit-bottom-item')) {
          item.removeAttribute('aria-current');
          item.classList.remove('is-selected');
        }
        btn.setAttribute('aria-current', 'page');
        btn.classList.add('is-selected');
        options.onNavigate?.(dest.id);
      };
      bottomBar.append(btn);
    }
    if(!existing)document.body.append(bottomBar);
  }

  const syncDestination=()=>{
    const current=options.getDestination?.();
    for(const item of bottomBar?.querySelectorAll('[data-orbit-dest]')||[]){
      const active=item.dataset.orbitDest===current;
      if(active)item.setAttribute('aria-current','page');else item.removeAttribute('aria-current');
      item.classList.toggle('is-selected',active);
    }
  };
  document.addEventListener('mansour-view',syncDestination);
  document.addEventListener('mansour-route',syncDestination);
  syncDestination();

  let currentMode = null;
  let lastTheme = document.documentElement.dataset.theme || document.body.dataset.theme || '';
  let lastDensity = document.documentElement.dataset.density || document.body.dataset.density || '';
  let rafId = 0;

  const readCurrentAnchor = () => {
    if (typeof options.getAnchor === 'function') {
      const fromGetter = createVerseAnchor(options.getAnchor());
      if (fromGetter) return fromGetter;
    }
    const selected = document.querySelector('#verse-stream .verse-row.selected, .mushaf-leaf [aria-current="true"], [data-ayah].selected');
    return createVerseAnchor(selected);
  };

  const applyAndPreserve = (forceAnchor = false) => {
    const isAndroid = document.body.classList.contains('android-adaptive');
    const nextMode = resolveOrbitMode(window.innerWidth, { androidAdaptive: isAndroid });
    const nextTheme = document.documentElement.dataset.theme || document.body.dataset.theme || '';
    const nextDensity = document.documentElement.dataset.density || document.body.dataset.density || '';
    const modeChanged = nextMode !== currentMode;
    const appearanceChanged = nextTheme !== lastTheme || nextDensity !== lastDensity;

    if (bottomBar) {
      bottomBar.hidden = nextMode !== 'mobile-1pane';
    }

    if (modeChanged) {
      currentMode = nextMode;
      document.body.dataset.orbitMode = nextMode;
      options.onModeChange?.(nextMode);
    }
    lastTheme = nextTheme;
    lastDensity = nextDensity;

    if ((forceAnchor || modeChanged || appearanceChanged) && !document.getElementById('reader')?.hidden) {
      const anchor=readCurrentAnchor();
      if(!anchor)return;
      const container = document.getElementById('reader') || document.body;
      const result = preserveVerseAnchor(container, anchor);
      options.onAnchorRestore?.(result);
    }
  };

  const scheduleSync = () => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      applyAndPreserve(false);
    });
  };

  applyAndPreserve(false);
  const onResize=()=>applyAndPreserve(true);
  window.addEventListener('resize', onResize, { passive: true });

  const observer = typeof MutationObserver !== 'undefined'
    ? new MutationObserver(scheduleSync)
    : null;

  if (observer) {
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-density']
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-density', 'lang', 'dir']
    });
  }

  return {
    getMode: () => currentMode,
    refresh: applyAndPreserve,
    destroy: () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
      document.removeEventListener('mansour-view',syncDestination);
      document.removeEventListener('mansour-route',syncDestination);
      bottomBar?.remove();
    }
  };
}
