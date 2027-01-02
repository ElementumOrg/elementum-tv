// The theme of the app: `data-theme` of <html>, which base.css has the colors for. index.html sets the saved one before the first paint.
import type { components } from './api/schema';
import { isAndroid } from './player';
import { send } from './player/android';
import { load, save } from './settings';

export type Theme = components['schemas']['ThemeName'];
export const THEMES: Theme[] = ['auto', 'dark', 'light'];

let choice = (load('theme') || 'dark') as Theme; // Elementum's choice for all apps, kept here for the next start
// A TV tells its apps no theme, and its browser calls that "light": there `auto` is dark.
const system = __WEB__ ? matchMedia('(prefers-color-scheme: light)') : null;
let changed = () => {};
export const onThemeChange = (fn: () => void) => void (changed = fn);

/** The user's choice; `auto` = follow the system. */
export const themeChoice = () => choice;

/** The one shown. */
export const theme = () => (choice === 'light' || (choice === 'auto' && system && system.matches) ? 'light' : 'dark');

function show() {
  document.documentElement.setAttribute('data-theme', theme());
  if (__WEB__ && isAndroid()) send({ cmd: 'theme', light: theme() === 'light' }); // for the bars around the page
  changed();
}

export function initTheme() {
  if (system) system.onchange = show;
  show();
}

/** Persists in this app only; Settings saves it in Elementum. */
export function setTheme(id: Theme) {
  choice = id;
  save('theme', id);
  show();
}

/** Takes over the theme Elementum keeps for all its apps; missing (none chosen yet, or an old Elementum) changes nothing. */
export function applyServerTheme(id: Theme | '' | undefined) {
  if (id && id !== choice) setTheme(id);
}
