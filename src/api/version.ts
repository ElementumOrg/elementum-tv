import { MIN_ELEMENTUM } from './min-version';

/** Whether this Elementum is older than the API this app was made for. Versions are `git describe`'s: 0.1.122-8-ge3d5a1ba is 8 commits after 0.1.122. */
export function tooOld(version: string, min = MIN_ELEMENTUM): boolean {
  if (version === '0.0.1') return false; // built without a version
  const parts = (v: string) => (/^(\d+)\.(\d+)\.(\d+)(?:-(\d+))?/.exec(v) || []).slice(1).map((n) => Number(n || 0));
  const a = parts(version);
  const b = parts(min);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}
