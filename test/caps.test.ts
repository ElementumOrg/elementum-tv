import { expect, test } from 'vitest';
import { browser, lg, samsung } from '../src/player/caps';

const never = () => false;
const always = () => true;
const webos = (chrome: number) => `Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chrome}.0.0.0 Safari/537.36`;

test('Samsung: no DTS, no TrueHD, AV1 from 2020 on', () => {
  const s = samsung('Mozilla/5.0 (SMART-TV; LINUX; Tizen 9.0) AppleWebKit/537.36');
  expect(s.video).toContain('av1');
  for (const x of ['dts', 'truehd', 'flac']) expect(s.audio).not.toContain(x);
  for (const x of ['h264_10', 'dv5', 'vc1']) expect(s.video).not.toContain(x);
  expect(s.audio[0]).toBe('ac3');
  expect(samsung('Mozilla/5.0 (SMART-TV; LINUX; Tizen 4.0) AppleWebKit/538.1').video).not.toContain('av1');
});

test('LG: DTS by the year, Dolby Vision by the TV and the container', () => {
  const dts = (chrome: number) => lg(webos(chrome), never, 'mkv').audio.indexOf('dts') >= 0;
  expect([53, 68, 79, 87, 94, 120].map(dts)).toEqual([true, false, false, false, true, true]);
  const dv = (chrome: number, container: string, can = always) => lg(webos(chrome), can, container).video.indexOf('dv5') >= 0;
  expect([dv(79, 'mp4'), dv(79, 'mkv'), dv(120, 'mkv'), dv(120, 'mp4', never)]).toEqual([true, false, true, false]);
});

test('a browser: what both the element and its MediaSource play', () => {
  const chrome = (mime: string) => !/ac-3|hvc1/.test(mime);
  expect(browser(chrome, chrome)).toEqual({ containers: ['mp4', 'mkv'], video: ['h264', 'h264_10', 'av1', 'vp9'], audio: ['aac', 'mp3', 'flac', 'opus'], channels: 2, hls_mp4: true });
  expect(browser(always, (m) => !/avc1.6E|av01/.test(m)).video).toEqual(['h264', 'hevc', 'hevc_10', 'vp9']);
  expect(browser((m) => !/matroska/.test(m), always).containers).toEqual(['mp4']);
});
