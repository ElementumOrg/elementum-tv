// The Android app's player: it plays behind the page, which talks to it with JSON messages (android/.../NativePlayer.kt).
import type { Player, Track, TrackKind } from '.';
import type { Caps } from './caps';

const noop = () => {};

export const send = (message: object) => window.ElementumAndroid!.postMessage(JSON.stringify(message));

type Event = { id: number } & (
  | { ev: 'time'; position: number; duration: number }
  | { ev: 'state'; playing: boolean }
  | { ev: 'buffering'; percent: number }
  | { ev: 'tracks'; audio: Track[]; text: Track[] }
  | { ev: 'seeked' | 'ended' }
  | { ev: 'error'; message: string }
);

/** What this phone plays. An app from before this message does not answer: then what every phone has. */
export function codecs(): Promise<Caps> {
  return new Promise((ok) => {
    const answer = (video: string[], audio: string[]) => ok({ containers: ['mkv', 'mp4', 'ts', 'avi'], video, audio, channels: 2, hls_mp4: true });
    const timer = setTimeout(() => answer(['h264', 'hevc'], ['aac', 'mp3']), 1000);
    window.ElementumAndroid!.onmessage = ({ data }) => {
      const e = JSON.parse(data) as { ev: string; video: string[]; audio: string[] };
      if (e.ev === 'codecs') (clearTimeout(timer), answer(e.video, e.audio));
    };
    send({ cmd: 'codecs' });
  });
}

let last = 0;

export function createAndroid(host: HTMLElement, live?: boolean): Player {
  host.classList.add('avplay'); // the video plane is behind the page here too
  const id = ++last;
  let position = 0;
  let duration = 0;
  const list: { [k in TrackKind]: Track[] } = { audio: [], text: [] };
  let done: (() => void) | undefined; // of the seek in flight
  const sought = () => {
    const f = done;
    done = undefined;
    if (f) f();
  };
  const p: Player = {
    // the native player has no page to resolve a relative address against
    open: (url, startS) => send({ cmd: 'open', id, url: new URL(url, location.href).href, start: startS, live: !!live }),
    play: () => send({ cmd: 'play' }),
    pause: () => send({ cmd: 'pause' }),
    seek(s, fin) {
      sought();
      done = fin;
      position = Math.max(0, duration ? Math.min(s, duration) : s);
      send({ cmd: 'seek', s: position });
    },
    position: () => position,
    duration: () => duration,
    tracks: (kind) => list[kind],
    setTrack(kind, index) {
      list[kind] = list[kind].map((t) => ({ ...t, current: t.index === index }));
      send({ cmd: 'track', kind, index });
    },
    close() {
      p.onState = p.onBuffering = p.onError = p.onEnded = noop;
      done = undefined;
      send({ cmd: 'close' });
    },
    onState: noop,
    onBuffering: noop,
    onError: noop,
    onEnded: noop,
  };
  window.ElementumAndroid!.onmessage = ({ data }) => {
    const e = JSON.parse(data) as Event;
    if (e.id !== id) return;
    if (e.ev === 'time') (position = e.position), (duration = e.duration);
    else if (e.ev === 'state') p.onState(e.playing);
    else if (e.ev === 'buffering') p.onBuffering(e.percent);
    else if (e.ev === 'tracks') (list.audio = e.audio), (list.text = e.text);
    else {
      sought();
      if (e.ev === 'ended') p.onEnded();
      else if (e.ev === 'error') p.onError(e.message);
    }
  };
  return p;
}
