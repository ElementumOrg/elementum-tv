import { expect, test } from 'vitest';
import changelog from '../CHANGELOG.md?raw';
import { parseChangelog } from '../src/screens/changelog-util';

test('releases and their changes are read from the changelog', () => {
  const md = '# Changelog\n\n## Unreleased\n\n- One\n  goes `on`\n  - part\n- Two\n\n## 0.2.2 - 2026-11-09\n\nFirst release.\n\n- Three\n';
  expect(parseChangelog(md)).toEqual([
    { version: 'Unreleased', date: '', changes: ['One goes on', 'part', 'Two'] },
    { version: '0.2.2', date: '2026-11-09', changes: ['First release.', 'Three'] },
  ]);
  const all = parseChangelog(changelog);
  expect(all.length).toBeGreaterThan(2);
  expect(all.every((r) => r.changes.length > 0)).toBe(true);
});
