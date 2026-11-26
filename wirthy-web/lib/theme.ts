// Light / dark theme. The choice is stored per browser; 'system' follows the OS.
// <html data-theme> always carries the RESOLVED theme, so the CSS needs one selector.

export type ThemePref = 'system' | 'light' | 'dark';

export const THEME_KEY = 'wirthy.theme';

// Runs in <head> before first paint, so a dark page never flashes light. It also follows
// an OS switch while the tab is open, and exposes itself for applyThemePref to call.
export const THEME_SCRIPT = `(function(){try{var d=document.documentElement,m=window.matchMedia('(prefers-color-scheme: dark)');var a=function(){var p=null;try{p=localStorage.getItem('${THEME_KEY}')}catch(e){}d.setAttribute('data-theme',p==='dark'||(p!=='light'&&m.matches)?'dark':'light')};a();m.addEventListener('change',a);window.__wirthyApplyTheme=a}catch(e){}})()`;

declare global {
  interface Window { __wirthyApplyTheme?: () => void }
}

export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

export function applyThemePref(pref: ThemePref): void {
  try {
    if (pref === 'system') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, pref);
  } catch { /* storage blocked: the choice lasts for this page only */ }
  if (window.__wirthyApplyTheme) {
    window.__wirthyApplyTheme();
    if (pref !== 'system') document.documentElement.setAttribute('data-theme', pref);
  } else {
    const dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }
}
