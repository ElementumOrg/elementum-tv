import { useEffect, useState } from 'preact/hooks';
import { get } from '../api/client';
import type { components } from '../api/schema';
import { language } from '../i18n';
import { load, save } from '../settings';

export type Channel = components['schemas']['IptvChannel'];
export type Programme = components['schemas']['IptvProgramme'];
type ChannelPage = components['schemas']['IptvChannelPage'];
/** Which channels, and in what order. */
export interface Lineup {
  playlist?: string;
  group?: string;
  sort: 'number' | 'name';
}

const PAGE = 100;
/** With the programmes of some hours, so that "now" and "next" stay right for a while. */
export const channelPage = (l: Lineup, page: number, from?: number, hours = 3) =>
  get('/iptv/channels', { query: { ...l, page, limit: PAGE, from, hours }, timeout: 30000, quiet: true });
/** A channel's place in the whole list. */
export const placeOf = (page: number, i: number) => (page - 1) * PAGE + i;
export const pageOf = (index: number) => Math.floor(index / PAGE) + 1;

/** What was chosen last in TV channels. shortcut: the channel is kept by its place, so a playlist that changed may show its neighbour; keep an id when the API has one. */
export interface Place {
  lineup: Lineup;
  index: number;
}
export function loadPlace(): Place {
  try {
    const p = JSON.parse(load('iptv'));
    if ((p.lineup.sort === 'number' || p.lineup.sort === 'name') && p.index >= 0) return p;
  } catch (_) {
    // Nothing kept yet, or unreadable.
  }
  return { lineup: { sort: 'number' }, index: 0 };
}
export const savePlace = (p: Place) => save('iptv', JSON.stringify(p));

/** The channel `by` steps on in a list of `total`, which goes round. */
export const step = (index: number, by: number, total: number) => (total ? (((index + by) % total) + total) % total : 0);

/** The places of up to `rows` channels with `cur` in the middle; a list that fits is shown from its start. */
export const around = (cur: number, total: number, rows: number) =>
  Array.from({ length: Math.min(rows, total) }, (_, i) => (total <= rows ? i : step(cur, i - Math.floor(rows / 2), total)));

const KEEP_MS = 3600000;

/** Channels by their place in the list; what was read is kept for an hour, so that names show at once when switching. */
export function createChannels(load: (page: number) => Promise<ChannelPage>) {
  let pages: { [page: number]: { got: Promise<ChannelPage>; at: number } } = {};
  return {
    at(index: number): Promise<Channel | undefined> {
      const n = pageOf(index);
      if (!pages[n] || Date.now() - pages[n].at > KEEP_MS) pages[n] = { got: load(n), at: Date.now() };
      return pages[n].got.then((p) => p.items[index % PAGE], (e) => {
        delete pages[n];
        throw e;
      });
    },
    /** New links: those of a restarted Elementum no longer work. */
    forget: () => void (pages = {}),
  };
}

const seconds = () => Math.floor(Date.now() / 1000);
/** The time in unix seconds; redraws the component every half a minute. */
export function useNow(): number {
  const [now, setNow] = useState(seconds);
  useEffect(() => {
    const id = setInterval(() => setNow(seconds()), 30000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export const showsAt = (list: Programme[], at: number): Programme | undefined => list.filter((p) => p.start <= at && at < p.stop)[0];
export const showsAfter = (list: Programme[], at: number): Programme | undefined => list.filter((p) => p.start > at)[0];

export const locale = () => language().replace('_', '-');
export const clock = (at: number) => new Date(at * 1000).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
export const day = (at: number) => new Date(at * 1000).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });
export const hours = (p: Programme) => `${clock(p.start)} – ${clock(p.stop)}`;

/** The guide's time grid: half hours. */
export const SLOT = 1800;
export const slot = (at: number) => at - (at % SLOT);

/** Where the guide's cursor goes from `at` with left or right: into the programme before or after, not before `now`. */
export function moveCursor(list: Programme[], at: number, by: -1 | 1, now: number): number {
  const cur = showsAt(list, at);
  if (by > 0) return cur ? cur.stop : slot(at) + SLOT;
  return Math.max(now, (cur ? cur.start : slot(at)) - 60);
}

/** The guide's window of `length` seconds that shows `at`; it stays when it does already. */
export function windowFor(from: number, length: number, at: number, now: number): number {
  if (at >= from && at < from + length) return from;
  return Math.max(slot(now), slot(slot(at) - (at < from ? length / 2 : 0)));
}
