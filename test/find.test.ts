import { expect, test } from 'vitest';
import { calendarCaption } from '../src/screens/Browse';
import { guessItem, yearOk } from '../src/screens/find-util';

test('years: only what Elementum takes', () => {
  expect(['', '2010', '2000-2010', '2000 - 2010', '2010-', '-2010'].filter((y) => !yearOk(y))).toEqual([]);
  expect(['20', '-', '2010 2011', '2010-20', 'abcd'].filter(yearOk)).toEqual([]);
});

test('what a torrent is for, from its name', () => {
  expect(guessItem('The.Matrix.1999.1080p.BluRay.x264-GRP')).toEqual({ type: 'movie', title: 'The Matrix' });
  expect(guessItem('[TGx] Dune Part Two (2024) [2160p]')).toEqual({ type: 'movie', title: 'Dune Part Two' });
  expect(guessItem('2001.A.Space.Odyssey.1968.mkv')).toEqual({ type: 'movie', title: '2001 A Space Odyssey' });
  expect(guessItem('Breaking.Bad.S02E05.720p.mkv')).toEqual({ type: 'show', title: 'Breaking Bad' });
  expect(guessItem('Doctor Who 2005 S01 Complete')).toEqual({ type: 'show', title: 'Doctor Who' });
  expect(guessItem('Friends Season 1-10')).toEqual({ type: 'show', title: 'Friends' });
  expect(guessItem('Sintel.mkv')).toEqual({ type: 'movie', title: 'Sintel' });
  expect(guessItem('1917')).toEqual({ type: 'movie', title: '1917' });
});

test('a calendar entry says the day, and the episode for a show', () => {
  const item = {} as never;
  expect(calendarCaption({ date: '2026-12-29', item })).toMatch(/29/);
  expect(calendarCaption({ date: '2026-12-29', item, season: 2, episode: 5 })).toMatch(/29.* · S2E5$/);
});
