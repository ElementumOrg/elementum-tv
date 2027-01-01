import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Player, Track } from '../src/player';
import type { Media } from '../src/player/caps';

type Fake = Player & { url: string; start: number; closed: boolean; paused: boolean; pos: number; list: { audio: Track[]; text: Track[] } };
const h = vi.hoisted(() => ({ players: [] as any[], posts: [] as any[], answers: [] as any[], lines: [] as any[], own: { audio: [], text: [] } as any }));

vi.mock('../src/player', () => ({
  create: () => {
    const p = {
      url: '', start: -1, closed: false, paused: false, pos: 0, list: JSON.parse(JSON.stringify(h.own)),
      open(url: string, start: number) { p.url = url; p.start = start; },
      play: () => (p.paused = false), pause: () => (p.paused = true), seek: (s: number) => (p.pos = s),
      position: () => p.pos, duration: () => 0, tracks: (k: 'audio' | 'text') => p.list[k],
      setTrack: (k: 'audio' | 'text', i: number) => p.list[k].forEach((x: Track) => (x.current = x.index === i)),
      close: () => (p.closed = true),
    };
    h.players.push(p);
    return p;
  },
}));
vi.mock('../src/player/caps', () => ({ capsFor: () => Promise.resolve({ containers: ['mkv'], video: ['h264', 'hevc'], audio: ['ac3'], channels: 6 }) }));
vi.mock('../src/api/client', () => {
  class ApiError extends Error {
    constructor(public code: string) { super(); }
  }
  return {
    ApiError,
    get: (_: string, o: any) => (h.lines.push(o), Promise.resolve([{ start_s: 100, end_s: 200, text: 'Hello' }])),
    post: (_: string, o: any) => {
      h.posts.push(JSON.parse(JSON.stringify(o.body)));
      const a = h.answers.shift();
      return typeof a === 'string' ? Promise.reject(new ApiError(a)) : Promise.resolve(a);
    },
  };
});

const { createMovie } = await import('../src/player/movie');

const file = { type: 'file', url: '/file', video: 'copy', audio: 'copy' };
const hls = (n: number, video = 'copy') => ({ type: 'hls', url: `/${n}.m3u8`, video, audio: 'convert' });
const media = {
  duration_s: 5000, container: 'mkv', video: { codec: 'hevc', width: 1, height: 1, hdr: 'none' },
  audio: [
    { id: '1', label: 'Dub', language: 'rus', codec: 'ac3', channels: 6, default: true, external: false },
    { id: '2', label: '', language: 'eng', codec: 'dts', channels: 6, default: false, external: false },
    { id: 'f7', label: 'AniDUB', default: false, external: true },
  ],
  subtitles: [
    { id: '3', label: 'Full', default: false, external: false },
    { id: 'f9', label: 'Forced', default: false, external: true },
  ],
} as Media;
const host = { appendChild() {} } as unknown as HTMLElement;
const box = { className: '', textContent: '', remove() {} };

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('document', { createElement: () => box });
  Object.assign(h, { players: [], posts: [], answers: [], lines: [], own: { audio: [], text: [] } });
  box.textContent = '';
});
afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals()));

const settle = () => vi.advanceTimersByTimeAsync(0);
async function start(...answers: unknown[]) {
  h.answers.push(...answers);
  const m = createMovie(host, { id: 'S', media });
  const errors: string[] = [];
  const failed: unknown[] = [];
  m.onError = (e) => void errors.push(e);
  m.onTracks = (f) => void (f && failed.push(f));
  m.open('/old', 900);
  await settle();
  return { m, errors, failed, last: () => h.players[h.players.length - 1] as Fake };
}
const current = (l: Track[]) => l.filter((x) => x.current).map((x) => x.label);

test('an older Elementum without media: the link of the session', () => {
  createMovie(host, { id: 'S' }).open('/old', 5);
  expect([h.players[0].url, h.players[0].start, h.posts.length]).toEqual(['/old', 5, 0]);
});

test('a film the device plays, from the last position', async () => {
  const { m, last } = await start(file);
  expect(h.posts).toEqual([{ containers: ['mkv'], video: ['h264', 'hevc'], audio: ['ac3'], channels: 6 }]);
  expect([last().url, last().start, m.position(), m.duration()]).toEqual(['/file', 900, 900, 5000]);
  expect(m.tracks('audio').map((x) => x.label)).toEqual(['Dub · rus · AC3 5.1', 'eng · DTS 5.1', 'AniDUB']);
});

test('an error asks twice for less, goes on from the same place, then gives up', async () => {
  const { m, errors, last } = await start(file, hls(1), hls(2, 'convert'));
  last().pos = 1234;
  m.position();
  last().pos = 0; // a failed player has no position
  last().onError('x');
  await settle();
  expect(h.posts[1]).toMatchObject({ containers: [], video: ['h264', 'hevc'] });
  expect([h.players[0].closed, last().url, last().start]).toEqual([true, '/1.m3u8', 1234]);
  last().onError('x');
  await settle();
  expect(h.posts[2]).toMatchObject({ containers: [], video: ['h264'] });
  expect([last().url, last().start, errors.length]).toEqual(['/2.m3u8', 1234, 0]);
  last().onError('broken');
  await settle();
  expect([errors, h.posts.length]).toEqual([['broken'], 3]);
});

test('a format that nothing can convert', async () => {
  const { errors } = await start('cannot_convert');
  expect(errors).toEqual(['cannot_convert']);
});

test('audio: the player changes its own track, another one needs a new stream', async () => {
  h.own.audio = [{ index: 4, label: 'a', current: true }, { index: 5, label: 'b', current: false }];
  const { m, failed, last } = await start(file, hls(1), 'playback_failed', hls(2));
  expect(current(m.tracks('audio'))).toEqual(['Dub · rus · AC3 5.1']);
  m.setTrack('audio', 0);
  expect(h.posts.length).toBe(1);

  last().pos = 1000;
  m.setTrack('audio', 1); // DTS inside the film, not in the list of the device: a TV would play it without sound
  expect([current(m.tracks('audio')), last().closed]).toEqual([['eng · DTS 5.1'], false]); // the film goes on meanwhile
  await settle();
  expect(h.posts[1]).toMatchObject({ audio_track: '2', containers: ['mkv'] });
  expect([last().url, last().start]).toEqual(['/1.m3u8', 1000]);

  m.setTrack('audio', 2);
  await settle();
  expect([h.posts[2].audio_track, failed.length, last().url, current(m.tracks('audio'))]).toEqual(['f7', 1, '/1.m3u8', ['eng · DTS 5.1']]);
  m.setTrack('audio', 0);
  await settle();
  expect([h.posts[3].audio_track, last().url]).toEqual(['1', '/2.m3u8']);
});

test('audio: a track the player has', async () => {
  h.own.audio = [{ index: 4, label: 'a', current: false }, { index: 5, label: 'b', current: true }];
  const { m, last } = await start(file, hls(1));
  expect(current(m.tracks('audio'))).toEqual(['eng · DTS 5.1']); // the TV has started with another one
  m.setTrack('audio', 0);
  expect([last().list.audio[0].current, h.posts.length]).toEqual([true, 1]);
  m.setTrack('audio', 1);
  await settle();
  expect(h.posts[1].audio_track).toBe('2');
});

test('pause and seek while the stream is asked for', async () => {
  const { m, last } = await start(file, hls(1));
  m.setTrack('audio', 2);
  m.pause();
  m.seek(2000);
  await settle();
  expect([last().url, last().start, last().paused]).toEqual(['/1.m3u8', 2000, true]);
});

test('subtitles: the ones of the player, and drawn ones', async () => {
  h.own.text = [{ index: 6, label: 'own', current: false }];
  const { m, last } = await start(file, hls(1));
  expect(m.tracks('text').map((x) => x.label)).toEqual(['own', 'Forced']);
  m.setTrack('text', m.tracks('text')[1].index);
  expect(current(m.tracks('text'))).toEqual(['Forced']);
  last().pos = 150;
  await vi.advanceTimersByTimeAsync(500);
  expect(h.lines[0]).toMatchObject({ path: { id: 'S', track: 'f9' } });
  expect(box.textContent).toBe('Hello');
  last().pos = 300;
  await vi.advanceTimersByTimeAsync(500);
  expect(box.textContent).toBe('');

  // The own ones are chosen, then the film has to be converted: they are drawn from now on
  m.setTrack('text', 6);
  last().onError('x');
  await settle();
  expect(m.tracks('text').map((x) => x.label)).toEqual(['Full', 'Forced']);
  expect(current(m.tracks('text'))).toEqual(['Full']);
  await vi.advanceTimersByTimeAsync(500);
  expect(h.lines[h.lines.length - 1].path.track).toBe('3');
  m.setTrack('text', -1);
  expect(current(m.tracks('text'))).toEqual([]);
});

test('subtitles: asked for each second until the ones for this place have come', async () => {
  const { m, last } = await start(hls(1));
  last().pos = 105;
  m.setTrack('text', m.tracks('text')[0].index);
  await vi.advanceTimersByTimeAsync(3100);
  expect(h.lines.length).toBe(3);
  last().pos = 95; // before the line of the fake answer
  await vi.advanceTimersByTimeAsync(1000);
  const n = h.lines.length;
  await vi.advanceTimersByTimeAsync(4000);
  expect(h.lines.length).toBe(n);
});

test('closed while the stream is asked for', async () => {
  h.answers.push(file);
  const m = createMovie(host, { id: 'S', media });
  m.open('', 0);
  m.close();
  await settle();
  expect(h.players.length).toBe(0);
});
