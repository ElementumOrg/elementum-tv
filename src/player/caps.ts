// What this device plays, for Elementum's choice between the file and a conversion. The names are those of `media`.
import type { components } from '../api/schema';
import { codecs } from './android';

export type Media = components['schemas']['PlaybackMedia'];
export type Caps = Pick<components['schemas']['PlaybackDevice'], 'containers' | 'video' | 'audio' | 'channels' | 'hls_mp4'>;

// The TVs play a film whose sound they do not know without sound and without an error, so they have fixed lists, after Jellyfin's
// device profile. Their first sound is AC3: 5.1 for a receiver, and far cheaper to make than AAC.
// They do not ask for MP4 segments: they play AV1 and VP9 with the sound such films have, and nobody tried these on a TV.
const TV_AUDIO = ['ac3', 'aac', 'eac3', 'mp3', 'mp2', 'pcm'];
const TV_VIDEO = ['h264', 'hevc', 'hevc_10', 'vp9', 'mpeg2', 'mpeg4'];

export function samsung(ua: string): Caps {
  const tizen = Number((/Tizen (\d+\.\d+)/.exec(ua) || [])[1] || 0);
  // FLAC is left out: it plays with a delay
  return { containers: ['mkv', 'mp4', 'ts', 'avi'], video: TV_VIDEO.concat(tizen >= 5.5 ? 'av1' : []), audio: TV_AUDIO.concat('opus'), channels: 6 };
}

type Can = (mime: string) => boolean;

export function lg(ua: string, can: Can, container: string): Caps {
  // webOS 4 has Chrome 53, 5: 68, 6: 79, 22: 87, 23: 94, 24: 108, 25: 120
  const chrome = Number((/Chrome\/(\d+)/.exec(ua) || [])[1] || 0);
  const video = TV_VIDEO.concat(chrome >= 68 ? 'av1' : []);
  // Without Dolby Vision its own colours are green and purple. Older models know it in MP4 and TS only
  if (can('video/mp4; codecs="dvh1.05.06"') && (container !== 'mkv' || chrome >= 120)) video.push('dv5');
  return { containers: ['mkv', 'mp4', 'ts'], video, audio: TV_AUDIO.concat(chrome < 68 || chrome >= 94 ? 'dts' : []), channels: 6 };
}

const has = (list: { [name: string]: string }, can: Can) => Object.keys(list).filter((k) => can(list[k]));

export function browser(file: Can, stream: Can): Caps {
  const both: Can = (mime) => file(mime) && stream(mime);
  return {
    containers: ['mp4'].concat(file('video/x-matroska; codecs="avc1.640029"') || file('video/x-matroska') ? 'mkv' : []),
    video: has({
      h264: 'video/mp4; codecs="avc1.640029"', h264_10: 'video/mp4; codecs="avc1.6E0029"',
      hevc: 'video/mp4; codecs="hvc1.1.6.L153.B0"', hevc_10: 'video/mp4; codecs="hvc1.2.4.L153.B0"',
      av1: 'video/mp4; codecs="av01.0.08M.08"', vp9: 'video/mp4; codecs="vp09.00.40.08"',
    }, both),
    // No E-AC3: hls.js cannot take it out of MPEG-TS, and to convert the sound is cheap
    audio: ['aac', 'mp3'].concat(has({ flac: 'audio/mp4; codecs="flac"', opus: 'audio/mp4; codecs="opus"', ac3: 'audio/mp4; codecs="ac-3"' }, both)),
    channels: 2,
    hls_mp4: true,
  };
}

/** The lists of the player that shows `media`. The Android app is asked: phones differ. */
export function capsFor(media: Media): Promise<Caps> {
  const v = document.createElement('video');
  const file: Can = (mime) => !!v.canPlayType(mime);
  if (window.webapis && window.webapis.avplay) return Promise.resolve(samsung(navigator.userAgent));
  if (!__WEB__) return Promise.resolve(lg(navigator.userAgent, file, media.container));
  if (window.ElementumAndroid) return codecs();
  // Safari on iPhone has only the other name
  const source = window.MediaSource || (window as unknown as { ManagedMediaSource?: typeof MediaSource }).ManagedMediaSource;
  return Promise.resolve(browser(file, (mime) => !source || source.isTypeSupported(mime)));
}
