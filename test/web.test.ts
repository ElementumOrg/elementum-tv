// The browser build (`npm test` builds it first) and its helpers.
import { expect, test } from 'vitest';
import html from '../dist-web/index.html?raw';
import { kodiQuery } from '../src/screens/Streams';
import { arrive } from '../src/web/history';
import { plainLabel, torrentLink } from '../src/web/kodi-label';

const scripts = import.meta.glob<string>('../dist-web/static/*.js', { query: '?raw', import: 'default', eager: true });
const tv = import.meta.glob<string>('../dist/assets/*.js', { query: '?raw', import: 'default', eager: true });

test('dist-web is what Elementum serves at /web/, without the TV parts', () => {
  expect(html).toMatch(/<script type="module" crossorigin src="\/web\/static\/[^"]+\.js"><\/script>/);
  expect(html).toContain('width=device-width');
  expect(html).not.toMatch(/WEBAPIS/);
  const js = Object.keys(scripts).map((k) => scripts[k]).join('');
  expect(js).toContain('/webui');
  expect(js).not.toContain('registerKey');
  expect(js).toContain('ElementumAndroid');
});

test('the TV build has none of the browser parts', () => {
  const js = Object.keys(tv).map((k) => tv[k]).join('');
  expect(js).not.toMatch(/\/webui|\/kodis|\/cmd\/paste|\/leftovers\/|\/history\/|showModal|IntersectionObserver|mpegts|MediaSource|ElementumAndroid/);
});

test('browser Back: closes a screen, changes the tab, or passes a screen that is gone', () => {
  const at = (tab: 'home' | 'movies', depth: number) => ({ tab, depth });
  expect(arrive(at('movies', 3), at('movies', 2))).toBe('back');
  expect(arrive(at('movies', 1), at('home', 1))).toBe('tab');
  expect(arrive(at('movies', 1), at('movies', 2))).toBe('skip');
  expect(arrive(at('home', 1), at('home', 1))).toBe('none');
});

test('Kodi labels and links', () => {
  expect(plainLabel('[COLOR FFFFDE00]RuTor[/COLOR] [B]x[/B]')).toBe('RuTor x');
  expect(torrentLink('plugin://plugin.video.elementum/play?uri=magnet%3A%3Fxt%3D1&type=search')).toEqual({ uri: 'magnet:?xt=1', query: 'uri=magnet%3A%3Fxt%3D1&type=search' });
  expect(torrentLink('plugin://plugin.video.elementum/movies/')).toBeNull();
  expect(kodiQuery({ type: 'episode', tmdb_id: 5, episode_id: 9, season: 1, episode: 2, title: '' }, 'magnet:?a&b')).toBe('uri=magnet%3A%3Fa%26b&type=episode&tmdb=9&show=5&season=1&episode=2');
});
