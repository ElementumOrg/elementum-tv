import { expect, test } from 'vitest';
import { MIN_ELEMENTUM } from '../src/api/min-version';
import { tooOld } from '../src/api/version';

test('an older Elementum is told from a newer one, also between releases', () => {
  const old = (v: string) => tooOld(v, '0.1.122-8');
  expect(['0.1.99', '0.1.122', '0.1.122-7-gdf8a96ac', '0.0.9'].map(old)).toEqual([true, true, true, true]);
  expect(['0.1.122-8-ge3d5a1ba', '0.1.122-10-gc2a3ac9e', '0.1.123', '0.2.0', '1.0.0'].map(old)).toEqual([false, false, false, false, false]);
  expect([old('0.0.1'), old('custom')]).toEqual([false, false]); // unknown: no warning
  expect(MIN_ELEMENTUM).toMatch(/^\d+\.\d+\.\d+(-\d+)?$/);
});
