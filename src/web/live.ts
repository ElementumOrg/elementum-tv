// Live channels in a browser, which can't play HLS or MPEG-TS itself. Loaded with the first channel.
import Hls from 'hls.js';
import mpegts from 'mpegts.js';
import type { Track } from '../player';

export interface Live {
  close(): void;
  audio(): Track[];
  setAudio(index: number): void;
}

const only = (close: () => void): Live => ({ close, audio: () => [], setAudio() {} });

/** Plays `url` in `v`; `fail` is called when it can't go on. */
export async function attach(v: HTMLVideoElement, url: string, gone: () => boolean, fail: (message: string) => void): Promise<Live> {
  let kind = /\.(m3u8|ts)$/.test(url) ? url.slice(url.lastIndexOf('.')) : '';
  if (!kind) {
    // The address doesn't tell; Elementum looks at the content.
    const stop = new AbortController();
    const r = await fetch(url, { signal: stop.signal });
    const type = r.headers.get('Content-Type') || '';
    stop.abort();
    if (!r.ok) throw new Error(String(r.status));
    kind = /mpegurl/i.test(type) ? '.m3u8' : /mp2t/i.test(type) ? '.ts' : '';
  }
  if (gone()) return only(() => {});
  if (kind === '.m3u8' && Hls.isSupported()) {
    // Low latency asks the server with parameters that the relay's links don't carry.
    const hls = new Hls({ lowLatencyMode: false });
    hls.on(Hls.Events.ERROR, (_, e) => e.fatal && fail(e.details));
    hls.loadSource(url);
    hls.attachMedia(v);
    return {
      close: () => hls.destroy(),
      audio: () => hls.audioTracks.map((x, index) => ({ index, label: x.name || x.lang || String(index + 1), current: index === hls.audioTrack })),
      setAudio: (index) => void (hls.audioTrack = index),
    };
  }
  if (kind === '.ts' && mpegts.isSupported()) {
    mpegts.LoggingControl.enableAll = false;
    const p = mpegts.createPlayer({ type: 'mpegts', isLive: true, url });
    p.on(mpegts.Events.ERROR, (type: string) => fail(type));
    p.attachMediaElement(v);
    p.load();
    return only(() => p.destroy());
  }
  v.src = url; // MP4, radio, or HLS in Safari
  return only(() => {});
}
