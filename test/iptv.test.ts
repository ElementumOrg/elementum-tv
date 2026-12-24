import { expect, test } from 'vitest';
import { around, createChannels, moveCursor, slot, step, windowFor, type Channel } from '../src/screens/iptv-util';

test('switching goes round the list', () => {
  expect([step(0, -1, 5), step(4, 1, 5), step(2, 1, 5), step(0, 1, 1), step(0, 1, 0)]).toEqual([4, 0, 3, 0, 0]);
});

test('the list over the player keeps the channel in the middle and goes round', () => {
  expect(around(1, 100, 5)).toEqual([99, 0, 1, 2, 3]);
  expect(around(3, 4, 5)).toEqual([0, 1, 2, 3]);
  expect(around(0, 0, 5)).toEqual([]);
});

test('channels are found by their place, and each page is read once', async () => {
  const asked: number[] = [];
  let down = true;
  const c = createChannels((page) => {
    asked.push(page);
    if (page === 3 && down) return Promise.reject(new Error('down'));
    const items = Array.from({ length: 100 }, (_, i) => ({ number: (page - 1) * 100 + i }) as Channel);
    return Promise.resolve({ items, page, limit: 100, total_pages: 3, total_results: 300 });
  });
  expect((await c.at(99))!.number).toBe(99);
  expect((await c.at(100))!.number).toBe(100);
  expect((await c.at(5))!.number).toBe(5);
  expect(asked).toEqual([1, 2]);
  await expect(c.at(250)).rejects.toThrow('down');
  down = false;
  expect((await c.at(250))!.number).toBe(250); // a failed page is asked for again
});

test("the guide's cursor goes from programme to programme and the window follows, never into the past", () => {
  const h = 3600;
  const now = 100 * h + 600;
  const list = [[100, 101], [101, 104], [105, 106]].map(([a, b]) => ({ start: a * h, stop: b * h, title: '', text: '' }));
  expect(moveCursor(list, now, 1, now)).toBe(101 * h);
  expect(moveCursor(list, 101 * h, 1, now)).toBe(104 * h);
  expect(moveCursor(list, 104 * h, 1, now)).toBe(104.5 * h); // nothing known: by half an hour
  expect(moveCursor(list, 105 * h, -1, now)).toBe(105 * h - 60);
  expect(moveCursor(list, 101 * h, -1, now)).toBe(101 * h - 60);
  expect(moveCursor(list, now, -1, now)).toBe(now);
  expect(windowFor(100 * h, 3 * h, 102 * h, now)).toBe(100 * h);
  expect(windowFor(100 * h, 3 * h, 104 * h, now)).toBe(104 * h);
  expect(windowFor(104 * h, 3 * h, 104 * h - 60, now)).toBe(102 * h);
  expect(windowFor(101 * h, 3 * h, now, now)).toBe(slot(now));
});
