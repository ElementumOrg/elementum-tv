import postcss from 'postcss';
import { expect, test } from 'vitest';

/** Returns an error text for the first sign of a dropped brace, or '' when the CSS is well formed. */
export function braceProblem(css: string): string {
  let root;
  try {
    root = postcss.parse(css);
  } catch (e) {
    return (e as Error).message; // unclosed block / stray }
  }
  let problem = '';
  root.walkRules((rule) => {
    if (problem) return;
    const p = rule.parent as postcss.Container | undefined;
    const inKeyframes = p?.type === 'atrule' && /keyframes$/i.test((p as postcss.AtRule).name);
    // A missing } swallows the next rule into the open one (or into @keyframes, whose children must be from/to/N%).
    if (p?.type === 'rule') problem = 'rule nested in rule: ' + rule.selector;
    else if (inKeyframes && !/^(from|to|[\d.]+%)(\s*,\s*(from|to|[\d.]+%))*$/i.test(rule.selector)) problem = 'bad keyframe selector: ' + rule.selector;
    else if (/[{;]/.test(rule.selector)) problem = 'declaration in selector: ' + rule.selector;
  });
  root.walkDecls((d) => {
    if (!problem && /[{}]/.test(d.value)) problem = 'brace in value: ' + d.prop;
  });
  return problem;
}

const files = import.meta.glob<string>('../src/**/*.css', { query: '?raw', import: 'default', eager: true });
const good = '@media (min-width: 1px) {\n  .a {\n    top: 0;\n  }\n  .b {\n    top: 1px;\n  }\n}\n@keyframes k {\n  to {\n    top: 1px;\n  }\n}\n.c {\n  top: 0;\n}\n.d {\n  top: 0;\n}\n';

test('braceProblem accepts well-formed css', () => {
  expect(braceProblem(good)).toBe('');
});

test('braceProblem catches a } dropped inside an @media block', () => {
  expect(braceProblem(good.replace('top: 0;\n  }\n  .b', 'top: 0;\n  .b'))).not.toBe('');
});

test('braceProblem catches a } dropped inside @keyframes', () => {
  expect(braceProblem(good.replace('top: 1px;\n  }\n}\n.c', 'top: 1px;\n}\n.c'))).not.toBe('');
});

test('braceProblem catches a } dropped from a top-level rule', () => {
  expect(braceProblem(good.replace('top: 0;\n}\n.d', 'top: 0;\n.d'))).not.toBe('');
});

test('every src css file is balanced', () => {
  expect(Object.keys(files).length).toBeGreaterThan(1);
  for (const f in files) expect([f, files[f].length > 0, braceProblem(files[f])]).toEqual([f, true, '']);
});

test('every theme sets the colors of the dark one, and no other color is used', () => {
  const themes: Record<string, string[]> = {};
  const used = new Set<string>();
  for (const f in files) {
    postcss.parse(files[f]).walkDecls((d) => {
      if (d.prop.startsWith('--')) (themes[(d.parent as postcss.Rule).selector] ||= []).push(d.prop);
      for (const v of d.value.match(/var\(--[\w-]+/g) || []) used.add(v.slice(4));
    });
  }
  const [dark, ...others] = Object.values(themes).map((x) => x.sort());
  expect(others.length).toBeGreaterThan(0);
  for (const o of others) expect(o).toEqual(dark);
  expect([...used].sort()).toEqual(dark);
});
