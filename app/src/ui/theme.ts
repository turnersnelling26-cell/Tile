// Light or dark. Follows Windows until the user picks one; the choice is kept in this browser.
const KEY = 'tile-theme', dark = matchMedia('(prefers-color-scheme: dark)');
type Theme = 'light' | 'dark';

const kept = (): Theme | null => { try { const t = localStorage.getItem(KEY); return t === 'light' || t === 'dark' ? t : null; } catch { return null; } };
const theme = (): Theme => kept() ?? (dark.matches ? 'dark' : 'light');
const show = () => { document.documentElement.dataset.theme = theme(); };
export function startTheme(): void { show(); dark.addEventListener('change', show); }
export function switchTheme(): void {
  const next = theme() === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(KEY, next); } catch { /* it still changes, until the page is closed */ }
  document.documentElement.dataset.theme = next;
}
