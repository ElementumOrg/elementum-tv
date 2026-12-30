import type { components } from '../api/schema';

export type Setting = components['schemas']['Setting'];
export type Category = components['schemas']['SettingsCategory'];
export type Values = { [id: string]: string };

/**
 * Kodi's settings conditions with setting ids: terms joined by "+" (and) or "|" (or), each "true", "false" or
 * [!]eq|gt|lt(id,value). Kodi does not mix "+" and "|" in one condition.
 */
export function evaluate(condition: string | undefined, values: Values): boolean {
  if (!condition) return true;
  const term = (s: string) => {
    if (s === 'true' || s === 'false') return s === 'true';
    const m = /^(!?)(eq|gt|lt)\(([^,]+),(.*)\)$/.exec(s.trim());
    if (!m) return true;
    const value = values[m[3]] || '';
    const want = m[4];
    const yes = m[2] === 'eq' ? value.toLowerCase() === want.toLowerCase() : m[2] === 'gt' ? Number(value) > Number(want) : Number(value) < Number(want);
    return m[1] ? !yes : yes;
  };
  return condition.indexOf('+') >= 0 ? condition.split('+').every(term) : condition.split('|').some(term);
}

/** What the server has, with the unsaved changes on top. */
export function valuesOf(categories: Category[], changes: Values): Values {
  const out: Values = {};
  for (const c of categories) for (const s of c.settings) if (s.id) out[s.id] = s.value;
  return { ...out, ...changes };
}

export interface Section {
  label: string;
  /** `i` is the setting's place in its category; `gap`: apart from the one before. */
  rows: { s: Setting; i: number; gap: boolean }[];
}

/** A category's visible settings under their headings; a heading with nothing under it is left out. */
export function sections(settings: Setting[], values: Values): Section[] {
  const out: Section[] = [{ label: '', rows: [] }];
  let gap = false;
  settings.forEach((s, i) => {
    if (!evaluate(s.visible, values)) return;
    if (s.type === 'lsep') out.push({ label: s.label, rows: [] });
    else if (s.type !== 'sep') out[out.length - 1].rows.push({ s, i, gap: gap && out[out.length - 1].rows.length > 0 });
    gap = s.type === 'sep';
  });
  return out.filter((x) => x.rows.length);
}

/** `changes` with `id` set, or without it when that is what the server has (a secret's value is never known). */
export function change(changes: Values, s: Setting, value: string): Values {
  const out = { ...changes, [s.id!]: value };
  if (!s.secret && s.value === value) delete out[s.id!];
  return out;
}

/** The value of a setting as shown: ✓ or – for a switch, the name of an option, – for nothing. */
export function shownValue(s: Setting, value: string, changed: boolean, isSet: string): string {
  if (s.type === 'bool') return value === 'true' ? '✓' : '–';
  if (s.secret) return (changed ? value !== '' : s.has_value) ? isSet : '–';
  if (s.type === 'enum') return (s.options || [])[Number(value)] || '–';
  return value === '' ? '–' : value + (s.option === 'percent' ? '%' : '');
}

/** The value to keep for an edited text, null when the setting can't have it. A slider's range is "min,step,max". */
export function parse(s: Setting, text: string): string | null {
  if (s.type !== 'number' && s.type !== 'slider') return text;
  const v = text.trim();
  if (!/^-?\d+$/.test(v)) return null;
  const r = (s.range || '').split(',').map(Number);
  return s.type === 'slider' && r.length === 3 && (+v < r[0] || +v > r[2]) ? null : String(+v);
}

const LOGS: { [id: string]: string } = { action_cmd_paste_elementum: 'Elementum', action_cmd_paste_bundle: 'Kodi' };

/** The logs that can be uploaded: Elementum has a settings button for each, for Kodi's only when there is a Kodi. */
export const logButtons = (settings: Setting[]) => settings
  .filter((s) => s.id && LOGS[s.id] && s.action)
  .map((s) => ({ name: LOGS[s.id!], action: s.action! }))
  .sort((a, b) => (a.name < b.name ? -1 : 1));
