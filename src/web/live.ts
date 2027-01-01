// Live channels in a browser, which can't play HLS or MPEG-TS itself. Loaded with the first channel.
// Providers count parallel streams and lock accounts, so a channel is never opened twice at once.
import Hls from 'hls.js';
import mpegts from 'mpegts.js';
import type { Track } from '../player';

export interface Live {
  close(): void;
  /** Ends the stream but leaves the picture; it can't go on from here. */
  pause(): void;
  audio(): Track[];
  setAudio(index: number): void;
}

const noop = () => {};
const native = (v: HTMLVideoElement, url: string): Live => {
  v.src = url; // MP4, radio, or HLS in Safari
  return { close: noop, pause: noop, audio: () => [], setAudio: noop };
};

function playHls(v: HTMLVideoElement, url: string, fail: (message: string) => void): Live {
  // Low latency asks the server with parameters that the relay's links don't carry.
  const hls = new Hls({ lowLatencyMode: false });
  hls.on(Hls.Events.ERROR, (_, e) => e.fatal && fail(e.details));
  hls.loadSource(url);
  hls.attachMedia(v);
  return {
    close: () => hls.destroy(),
    pause: () => hls.stopLoad(),
    audio: () => hls.audioTracks.map((x, index) => ({ index, label: x.name || x.lang || String(index + 1), current: index === hls.audioTrack })),
    setAudio: (index) => void (hls.audioTrack = index),
  };
}

/** A film that Elementum converts. It waits for the torrent, which can take longer than hls.js would. */
export function film(v: HTMLVideoElement, url: string, start: number, fail: (message: string) => void): Live {
  if (!Hls.isSupported()) {
    v.addEventListener('loadedmetadata', () => (v.currentTime = start), { once: true });
    return native(v, url);
  }
  const retry = { maxNumRetry: 4, retryDelayMs: 1000, maxRetryDelayMs: 8000 };
  const hls = new Hls({
    lowLatencyMode: false,
    startPosition: start,
    backBufferLength: 30,
    fragLoadPolicy: { default: { maxTimeToFirstByteMs: 60000, maxLoadTimeMs: 180000, timeoutRetry: retry, errorRetry: retry } },
  });
  hls.on(Hls.Events.ERROR, (_, e) => e.fatal && fail(e.details));
  hls.loadSource(url);
  hls.attachMedia(v);
  return { close: () => hls.destroy(), pause: noop, audio: () => [], setAudio: noop };
}

/** Plays an MPEG-TS stream that is already open. */
function playTs(v: HTMLVideoElement, url: string, body: ReadableStream<Uint8Array>, stop: AbortController, fail: (message: string) => void): Live {
  class Opened extends mpegts.BaseLoader {
    constructor() {
      super('opened');
    }
    async open() {
      const reader = body.getReader();
      this._status = mpegts.LoaderStatus.kBuffering;
      let at = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (stop.signal.aborted) return;
          if (done) break;
          this.onDataArrival!(value.slice().buffer, at, at + value.byteLength);
          at += value.byteLength;
        }
        this._status = mpegts.LoaderStatus.kComplete;
        this.onComplete!(0, at - 1);
      } catch (e) {
        if (stop.signal.aborted) return;
        this._status = mpegts.LoaderStatus.kError;
        this.onError!(mpegts.LoaderErrors.EXCEPTION as any, { code: -1, msg: String(e) });
      }
    }
    abort() {
      stop.abort();
      this._status = mpegts.LoaderStatus.kComplete;
    }
  }
  mpegts.LoggingControl.enableAll = false;
  const p = mpegts.createPlayer({ type: 'mpegts', isLive: true, url }, { customLoader: Opened as any });
  p.on(mpegts.Events.ERROR, (type: string) => fail(type));
  p.attachMediaElement(v);
  p.load();
  return { close: () => p.destroy(), pause: noop, audio: () => [], setAudio: noop };
}

/** Plays `url` in `v`; `fail` is called when it can't go on. */
export function attach(v: HTMLVideoElement, url: string, fail: (message: string) => void): Live {
  const play = (l: Live) => (void v.play().catch(noop), l); // attaching a stream resets the element, so only after it
  if (/\.m3u8$/.test(url) && Hls.isSupported()) return play(playHls(v, url, fail));
  // The address often doesn't tell what it is, but Elementum looks at the content.
  const stop = new AbortController();
  let cur: Live | null = null;
  const open = async () => {
    const r = await fetch(url, { signal: stop.signal });
    if (!r.ok || !r.body) throw new Error(String(r.status));
    const type = r.headers.get('Content-Type') || '';
    if (/mp2t/i.test(type) && mpegts.isSupported()) cur = play(playTs(v, url, r.body, stop, fail));
    else {
      await r.body.cancel();
      if (!stop.signal.aborted) cur = play(/mpegurl/i.test(type) && Hls.isSupported() ? playHls(v, url, fail) : native(v, url));
    }
  };
  open().catch((e) => stop.signal.aborted || fail(String(e)));
  return {
    close: () => (stop.abort(), cur && cur.close()),
    pause: () => (stop.abort(), cur && cur.pause()),
    audio: () => (cur ? cur.audio() : []),
    setAudio: (i) => cur && cur.setAudio(i),
  };
}
