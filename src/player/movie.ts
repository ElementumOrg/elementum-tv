// A film in one of the players: Elementum decides whether the device gets the file or a conversion, by what the device plays.
import { create, type Player, type Track, type TrackKind } from '.';
import { ApiError, post } from '../api/client';
import type { components } from '../api/schema';
import { capsFor, type Caps, type Media } from './caps';
import { createSubs } from './subs';

type Stream = components['schemas']['PlaybackStream'];
type MediaTrack = components['schemas']['PlaybackTrack'];

export interface Movie extends Player {
  /** The tracks have changed; `failed`: the chosen one could not be played, and the one before it goes on. */
  onTracks: (failed?: boolean) => void;
}

const DRAWN = 1000; // subtitle numbers from here on are places in `media.subtitles`, drawn by subs.ts; the others are the player's own
const noop = () => {};
const CHANNELS: { [n: number]: string } = { 1: '1.0', 2: '2.0', 6: '5.1', 8: '7.1' };

export function mediaLabel(x: MediaTrack, i: number): string {
  const codec = x.codec && x.channels ? x.codec.toUpperCase() + ' ' + (CHANNELS[x.channels] || x.channels + 'ch') : '';
  return [x.label, x.language, codec].filter(Boolean).join(' \u00B7 ') || String(i + 1);
}

export function createMovie(host: HTMLElement, session: { id: string; media?: Media }): Movie {
  const media = session.media;
  // An older Elementum, or a file it could not read
  if (!media) return Object.assign(create(host), { onTracks: noop });

  const inside = (kind: TrackKind) => (kind === 'audio' ? media.audio : media.subtitles).filter((x) => !x.external);
  const first = media.audio.filter((x) => x.default)[0];
  let caps: Caps | null = null;
  let inner: Player | null = null;
  let how: Stream | null = null;
  let at = 0; // the last known position: a player that starts or failed tells 0
  let want = true; // the user's intent, also while there is no player
  let closed = false;
  let turn = 0; // of the last request, older answers are dropped
  let asking = false;
  let audio = first && first.id;
  let chosen = false; // the stream was asked for with a track
  let text = -1; // the drawn subtitles, a place in media.subtitles

  const position = () => {
    const now = inner ? inner.position() : 0;
    return now > 0 ? (at = now) : at;
  };
  /** The player's own tracks when they are the ones of `media`. */
  const own = (kind: TrackKind): Track[] | null => {
    const list = inner && how && how.type === 'file' ? inner.tracks(kind) : [];
    return list.length && list.length === inside(kind).length ? list : null;
  };
  const currentOf = (list: Track[] | null) => (list || []).map((x) => x.current).indexOf(true);
  const code = (e: unknown) => (e instanceof ApiError ? e.code : '');

  const show = (next: Stream) => {
    if (inner) {
      position();
      const sub = next.type === 'hls' ? currentOf(own('text')) : -1;
      inner.close();
      if (sub >= 0) (text = sub), subs.select(media.subtitles[sub].id);
    }
    how = next;
    const q = (inner = create(host));
    q.onState = (on) => p.onState(on);
    q.onBuffering = (n) => p.onBuffering(n);
    q.onEnded = () => p.onEnded();
    q.onError = lighter;
    q.open(next.url, at);
    if (!want) q.pause();
    p.onTracks();
  };

  const ask = (fail: (code: string) => void) => {
    const mine = ++turn;
    asking = true;
    const body = { ...caps!, audio_track: chosen ? audio : undefined };
    post('/playback/{id}/stream', { path: { id: session.id }, body, timeout: 75000, quiet: true }).then(
      (s) => closed || mine !== turn || ((asking = false), show(s)),
      (e) => closed || mine !== turn || ((asking = false), fail(code(e))),
    );
  };

  /** The device failed although its lists said that it can: once more with less in them. */
  const lighter = (message: string) => {
    if (how!.type === 'file') {
      const now = currentOf(own('audio'));
      if (now >= 0 && !asking && media.audio[now].id !== audio) (audio = media.audio[now].id), (chosen = true);
      caps!.containers = [];
    } else if (how!.video === 'copy') caps!.video = caps!.video.filter((x) => x !== media.video.codec);
    else return p.onError(message);
    p.onBuffering(0);
    ask(p.onError);
  };

  const p: Movie = {
    open(_, startS) {
      at = startS;
      p.onBuffering(0);
      capsFor(media).then((c) => closed || ((caps = c), ask(p.onError)));
    },
    play: () => ((want = true), inner ? inner.play() : p.onState(true)),
    pause: () => ((want = false), inner ? inner.pause() : p.onState(false)),
    seek(s, done) {
      at = Math.max(0, Math.min(s, p.duration()));
      if (inner) inner.seek(at, done);
      else if (done) done();
    },
    position,
    duration: () => (inner && inner.duration()) || media.duration_s,
    tracks(kind) {
      if (kind === 'audio') {
        const playing = asking ? -1 : currentOf(own('audio')); // a TV can start with another one than the file says
        return media.audio.map((x, index) => ({ index, label: mediaLabel(x, index), current: playing >= 0 ? index === playing : x.id === audio }));
      }
      const drawn = media.subtitles.map((x, i) => ({ index: DRAWN + i, label: mediaLabel(x, i), current: i === text }));
      // Elementum reads the lines inside of a film only while it converts it
      return how && how.type === 'file' ? inner!.tracks('text').concat(drawn.filter((_, i) => media.subtitles[i].external)) : drawn;
    },
    setTrack(kind, index) {
      if (!how) return;
      if (kind === 'text') {
        text = index >= DRAWN ? index - DRAWN : -1;
        if (how.type === 'file') inner!.setTrack('text', text < 0 ? index : -1);
        return subs.select(text < 0 ? null : media.subtitles[text].id);
      }
      const x = media.audio[index];
      if (!x || p.tracks('audio')[index].current) return;
      const before = { audio, chosen };
      const list = own('audio');
      audio = x.id;
      if (list && !x.external && caps!.audio.indexOf(x.codec || '') >= 0) {
        turn++; // a track that is still asked for is not wanted any more
        asking = false;
        return inner!.setTrack('audio', list[index].index);
      }
      chosen = true;
      ask(() => ((audio = before.audio), (chosen = before.chosen), p.onTracks(true)));
    },
    close() {
      closed = true;
      p.onState = p.onBuffering = p.onError = p.onEnded = p.onTracks = noop;
      subs.close();
      if (inner) inner.close();
    },
    onState: noop,
    onBuffering: noop,
    onError: noop,
    onEnded: noop,
    onTracks: noop,
  };
  const subs = createSubs(host, session.id, position, () => want, () => ((text = -1), subs.select(null), p.onTracks(true)));
  return p;
}
