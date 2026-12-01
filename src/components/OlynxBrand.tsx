import { useSyncExternalStore } from 'react';

export const themes = {
  'obsidian-emerald': 'ابسیدین و زمردی',
  'arctic-glacier': 'قطبی و آبی یخی',
  'silver-mist': 'مه نقره‌ای و سبز اقیانوسی',
  'mint-alabaster': 'آلاباستر نعنایی و سبز کاج',
};
type Theme = keyof typeof themes;
function normalize(value: string | null): Theme {
  if (value === 'light') return 'silver-mist';
  return value && Object.hasOwn(themes, value) ? value as Theme : 'obsidian-emerald';
}
const key = 'terminal.theme';
let current: Theme = 'obsidian-emerald';
try { current = normalize(localStorage.getItem(key)); } catch { /* Private storage. */ }
const listeners = new Set<() => void>();
function apply(value: Theme) {
  current = value;
  document.documentElement.dataset.theme = value;
  listeners.forEach(notify => notify());
}
apply(current);
window.addEventListener('storage', event => {
  if (event.key === key || event.key === null) apply(normalize(event.newValue));
});
function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => { listeners.delete(notify); };
}
export function useTerminalTheme() {
  const theme = useSyncExternalStore(subscribe, () => current);
  return { theme, darkMode: theme === 'obsidian-emerald' || theme === 'arctic-glacier', setTheme(value: string) {
    const next = normalize(value);
    apply(next);
    try { localStorage.setItem(key, next); } catch { /* Keep session preference. */ }
  }};
}
export function ThemePicker() {
  const {theme,setTheme} = useTerminalTheme();
  return <select className="lens-picker" aria-label="پوستهٔ نمایش" value={theme} onChange={e=>setTheme(e.target.value)}>
    {Object.entries(themes).map(([id,label])=><option key={id} value={id}>{label}</option>)}
  </select>;
}
export function LensMark() {
  return <svg viewBox="0 0 64 52" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" aria-hidden="true"><path d="M7 21 4 4l16 12M44 16 60 4l-3 17M3 30Q32-1 61 30Q32 61 3 30Z"/><circle cx="32" cy="30" r="9"/><path d="M32 24v12"/></svg>;
}
export function BrandSignature() {
  return <span className="lens-signature" dir="ltr"><LensMark/> Olynx</span>;
}
