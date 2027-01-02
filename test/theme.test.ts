import { afterEach, expect, test, vi } from 'vitest';
import tvHtml from '../dist/index.html?raw';
import webHtml from '../dist-web/index.html?raw';
import { applyServerTheme, onThemeChange, setTheme, theme, themeChoice } from '../src/theme';

afterEach(() => vi.unstubAllGlobals());

const page = () => {
  const attrs: Record<string, string> = {};
  return { attrs, documentElement: { setAttribute: (k: string, v: string) => void (attrs[k] = v) } };
};

test("dark without a choice; Elementum's theme is taken over and kept, none or the same one changes nothing", () => {
  const saved: Record<string, string> = {};
  const doc = page();
  vi.stubGlobal('document', doc);
  vi.stubGlobal('localStorage', { setItem: (k: string, v: string) => void (saved[k] = v) });
  let renders = 0;
  onThemeChange(() => renders++);
  expect(theme()).toBe('dark');
  applyServerTheme('dark');
  applyServerTheme('');
  applyServerTheme(undefined);
  expect(renders).toBe(0);
  applyServerTheme('light');
  applyServerTheme('light');
  expect([theme(), doc.attrs['data-theme'], saved['elementum.theme'], renders]).toEqual(['light', 'light', 'light', 1]);
  setTheme('auto'); // a TV has no theme to follow
  expect([themeChoice(), theme(), doc.attrs['data-theme']]).toEqual(['auto', 'dark', 'dark']);
});

test('the page sets the saved theme before it is painted; only a browser follows the system', () => {
  const shown = (html: string, saved: string | null, light: boolean) => {
    const doc = page();
    const script = /<script>([\s\S]*?elementum\.theme[\s\S]*?)<\/script>/.exec(html.slice(0, html.search(/<script [^>]*src=/)))![1];
    new Function('document', 'localStorage', 'matchMedia', script)(doc, { getItem: () => saved }, () => ({ matches: light }));
    return doc.attrs['data-theme'] || 'dark';
  };
  for (const html of [tvHtml, webHtml]) {
    expect([shown(html, null, true), shown(html, 'dark', true), shown(html, 'light', false), shown(html, 'auto', false)]).toEqual(['dark', 'dark', 'light', 'dark']);
  }
  expect([shown(tvHtml, 'auto', true), shown(webHtml, 'auto', true)]).toEqual(['dark', 'light']);
});
