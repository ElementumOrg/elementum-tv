import { createAndroid, send } from './android';
import { createAvplay } from './avplay';
import { createHtml5 } from './html5';

export type TrackKind = 'audio' | 'text';
export interface Track {
  index: number;
  label: string;
  current: boolean;
}

/** What the player screen needs; AVPlay (Tizen), HTML5 `<video>` (browser) and the Android app implement it. */
export interface Player {
  open(url: string, startS: number): void;
  play(): void;
  pause(): void;
  /** `done` is called when the seek finished (or failed). */
  seek(s: number, done?: () => void): void;
  /** Seconds; 0 until known. */
  position(): number;
  duration(): number;
  tracks(kind: TrackKind): Track[];
  /** Text index -1 turns subtitles off. */
  setTrack(kind: TrackKind, index: number): void;
  close(): void;
  onState: (playing: boolean) => void;
  onBuffering: (percent: number) => void; // 100 = done
  onError: (message: string) => void;
  onEnded: () => void;
}

/** `host` receives the video surface (and the subtitle overlay on AVPlay). */
export function create(host: HTMLElement, live?: boolean): Player {
  if (__WEB__ && isAndroid()) return createAndroid(host, live); // __WEB__ again: the minifier does not see into isAndroid()
  return window.webapis && window.webapis.avplay ? createAvplay(host) : createHtml5(host, live);
}

export const isAvplay = () => !!(window.webapis && window.webapis.avplay);

export const isAndroid = () => __WEB__ && !!window.ElementumAndroid;

/** The video plane of AVPlay and of the Android app is behind the page, so the page must be see-through. Returns what undoes it. */
export function showVideoPlane(host: HTMLElement): () => void {
  const android = __WEB__ && isAndroid();
  if (!isAvplay() && !android) return () => {};
  const was = [document.documentElement, document.body, host.parentElement!].map((el) => [el, el.style.background] as const);
  was.forEach(([el]) => (el.style.background = 'transparent'));
  if (android) send({ cmd: 'screen', on: true });
  return () => {
    was.forEach(([el, b]) => (el.style.background = b));
    if (android) send({ cmd: 'screen', on: false });
  };
}
