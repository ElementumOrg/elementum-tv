// Subtitles that the player does not have: separate files, and those of a film that is converted. Elementum gives the lines, they are drawn here.
import { get } from '../api/client';
import type { components } from '../api/schema';

type Line = components['schemas']['SubtitleLine'];

// While a film is converted, its lines come with it: after a start or a seek the ones for this place come a moment later
const pause = (lines: Line[], at: number) => (lines.some((l) => l.start_s > at && l.start_s < at + 30) ? 5000 : 1000);

export interface Subs {
  /** The id of a track in `media`, null for none. */
  select(track: string | null): void;
  close(): void;
}

/** The text of the lines at a time. */
export const textAt = (lines: Line[], t: number) => lines.filter((l) => l.start_s <= t && t < l.end_s).map((l) => l.text).join('\n');

export function createSubs(host: HTMLElement, session: string, position: () => number, playing: () => boolean, failed: () => void): Subs {
  const box = document.createElement('div');
  box.className = 'player-subs';
  host.appendChild(box);
  let track: string | null = null;
  let lines: Line[] = [];
  let asked = 0; // when, and for which position
  let askedAt = 0;
  let busy = false;
  let last = 0;
  let lastAt = 0;

  // The Android app tells its position twice a second only, so the time since then is added
  const now = () => {
    const p = position();
    if (p !== last) (last = p), (lastAt = Date.now());
    return playing() ? last + Math.min((Date.now() - lastAt) / 1000, 0.6) : last;
  };
  const ask = (at: number) => {
    const wanted = track!;
    busy = true;
    asked = Date.now();
    askedAt = at;
    get('/playback/{id}/subtitles/{track}', { path: { id: session, track: wanted }, query: { from: Math.max(0, at - 10) }, timeout: 75000, quiet: true }).then(
      (x) => ((busy = false), wanted === track && (lines = x)),
      () => ((busy = false), wanted === track && !lines.length && failed()),
    );
  };
  const timer = setInterval(() => {
    if (track === null) return;
    const at = now();
    if (!busy && (Date.now() - asked >= pause(lines, at) || Math.abs(at - askedAt) > 10)) ask(at);
    const text = textAt(lines, at);
    if (box.textContent !== text) box.textContent = text;
  }, 200);
  return {
    select(id) {
      track = id;
      lines = [];
      asked = 0;
      box.textContent = '';
    },
    close() {
      clearInterval(timer);
      box.remove();
    },
  };
}
