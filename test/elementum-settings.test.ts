import { expect, test } from 'vitest';
import { change, evaluate, parse, shownValue, valuesOf, type Setting } from '../src/screens/elementum-settings-util';

const s = (p: Partial<Setting>): Setting => ({ id: 'x', type: 'text', label: 'X', value: '', ...p });

test('conditions: and, or, not, comparisons', () => {
  const v = { a: '1', b: 'True', n: '10' };
  expect(evaluate(undefined, v)).toBe(true);
  expect(evaluate('false', v)).toBe(false);
  expect(evaluate('eq(a,1)+eq(b,true)', v)).toBe(true);
  expect(evaluate('eq(a,2)|eq(a,1)', v)).toBe(true);
  expect(evaluate('eq(a,1)+!eq(b,true)', v)).toBe(false);
  expect(evaluate('gt(n,9)', v)).toBe(true); // numbers, not text
  expect(evaluate('eq(missing,)', v)).toBe(true);
});

test('unsaved changes sit on top and go away when set back', () => {
  const a = s({ value: '1' });
  const c = change({}, a, '2');
  expect(valuesOf([{ label: '', settings: [a] }], c)).toEqual({ x: '2' });
  expect(change(c, a, '1')).toEqual({});
  expect(change({}, s({ secret: true, has_value: true }), '')).toEqual({ x: '' }); // clearing a secret is a change
});

test('values as shown, and what an edit may be', () => {
  expect(shownValue(s({ type: 'enum', options: ['A', 'B'] }), '1', false, 'set')).toBe('B');
  expect(shownValue(s({ secret: true, has_value: true }), '', false, 'set')).toBe('set');
  expect(shownValue(s({ secret: true, has_value: true }), '', true, 'set')).toBe('–');
  const slider = s({ type: 'slider', range: '1,1,120' });
  expect([parse(slider, '120'), parse(slider, '0'), parse(slider, 'x'), parse(s({ type: 'number' }), ' -5 '), parse(s({}), ' a')]).toEqual(['120', null, null, '-5', ' a']);
});
