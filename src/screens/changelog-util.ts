import type { components } from '../api/schema';

export type Release = components['schemas']['ChangelogRelease'];

/** The releases in CHANGELOG.md: "## version - date", then "- change" lines, which can go on in the next ones. */
export function parseChangelog(md: string): Release[] {
  const out: Release[] = [];
  let more = false; // the last line was a change
  for (const raw of md.split('\n')) {
    const line = raw.trim().replace(/`|\*\*/g, '');
    const last = out[out.length - 1];
    if (/^## /.test(line)) {
      const [version, date = ''] = line.slice(3).split(' - ');
      out.push({ version, date, changes: [] });
      more = false;
    } else if (last && /^- /.test(line)) more = !!last.changes.push(line.slice(2));
    else if (last && line && more) last.changes[last.changes.length - 1] += ' ' + line;
    else if (last && line) last.changes.push(line);
    else more = false;
  }
  return out;
}
