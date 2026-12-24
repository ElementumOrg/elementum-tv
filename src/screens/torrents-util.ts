import type { Action } from '../ui/Dialog';
import type { components } from '../api/schema';
import { t } from '../i18n';
import { formatTime } from '../player/util';

export type Torrent = components['schemas']['Torrent'];

/** 1536 -> "1.5 KB"; 0 -> "0 B". */
export function formatBytes(n: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) (n /= 1024), i++;
  return (i && n < 100 ? n.toFixed(1) : String(Math.round(n))) + ' ' + units[i];
}

export const stateLabel = (x: Torrent): string => {
  const s = t('torrents.state.' + (x.paused ? 'paused' : x.state));
  return x.state === 'downloading' && !x.paused ? `${s} ${Math.round(x.progress * 100)}%` : s;
};

/** "1.2 GB · ↓ 3.4 MB/s · ↑ 100 KB/s · 12/80" (size is "?" until the metadata is in). */
export const statsLine = (x: Torrent): string =>
  [x.size_bytes ? formatBytes(x.size_bytes) : '?', '↓ ' + formatBytes(x.download_rate) + '/s', '↑ ' + formatBytes(x.upload_rate) + '/s', x.seeds + '/' + x.peers].join(' · ');

/** "Sintel (2010)", or "Ted Lasso · S1E2" for an episode. */
export const assignedTitle = (x: Torrent, d: { title: string; year?: number | null }): string =>
  x.media_type === 'episode' ? `${d.title} · S${x.season}${x.episode ? 'E' + x.episode : ''}` : d.title + (d.year ? ` (${d.year})` : '');

export const SORTS = ['added', 'name', 'size', 'progress', 'state', 'download', 'upload', 'ratio'] as const;
export type Sort = (typeof SORTS)[number];

/** A sorted copy: names and states from A, everything else from the largest (newest) one; ties by name. */
export function sortTorrents(list: Torrent[], by: Sort): Torrent[] {
  const key = (x: Torrent): number | string =>
    by === 'name' ? '' : by === 'state' ? stateLabel(x) : by === 'size' ? -x.size_bytes : by === 'progress' ? -x.progress
      : by === 'download' ? -x.download_rate : by === 'upload' ? -x.upload_rate : by === 'ratio' ? -x.ratio : -x.added_at;
  const cmp = (a: number | string, b: number | string) => (a < b ? -1 : a > b ? 1 : 0);
  return list.slice().sort((a, b) => cmp(key(a), key(b)) || cmp(a.name.toLowerCase(), b.name.toLowerCase()));
}

/** "2 active · 3 finished · 5 total · ↓ 3.4 MB/s · ↑ 100 KB/s" */
export function totalsLine(list: Torrent[]): string {
  const sum = (f: (x: Torrent) => number) => list.reduce((n, x) => n + f(x), 0);
  return [
    `${t('torrents.active')}: ${list.filter((x) => !x.paused && x.progress < 1).length}`,
    `${t('torrents.finished')}: ${list.filter((x) => x.progress >= 1).length}`,
    `${t('torrents.total')}: ${list.length}`,
    '↓ ' + formatBytes(sum((x) => x.download_rate)) + '/s',
    '↑ ' + formatBytes(sum((x) => x.upload_rate)) + '/s',
  ].join(' · ');
}

/** 3725 s -> "1:02:05", over a day "2 d 1:02:05". */
function duration(s: number): string {
  const days = Math.floor(s / 86400);
  return (days ? days + ' d ' : '') + formatTime(s % 86400);
}

/** Label and value lines of a torrent's dialog. */
export function facts(x: Torrent): [string, string][] {
  return [
    [t('torrents.size'), `${formatBytes(x.size_bytes * x.progress)} / ${x.size_bytes ? formatBytes(x.size_bytes) : '?'}`],
    [t('torrents.downloaded'), formatBytes(x.downloaded_bytes)],
    [t('torrents.uploaded'), formatBytes(x.uploaded_bytes)],
    [t('torrents.ratio'), x.ratio.toFixed(2)],
    [t('torrents.time_ratio'), x.time_ratio.toFixed(2)],
    [t('torrents.seed_time'), duration(x.seeding_time_s)],
    [t('torrents.seeds_peers'), `${x.seeds} (${x.seeds_total}) / ${x.peers} (${x.peers_total})`],
  ];
}

/** What the list shows while a pause/resume/remove is in flight (null = hidden), until the server confirms. */
export type Overlay = Record<string, Partial<Torrent> | null>;

export function applyOverlay(list: Torrent[], o: Overlay): Torrent[] {
  const out: Torrent[] = [];
  for (const x of list) {
    const p = o[x.info_hash];
    if (p !== null) out.push(p ? { ...x, ...p } : x);
  }
  return out;
}

/** The two choices of the remove dialog; each reports the `delete_files` value to send. */
export function removeActions(choose: (deleteFiles: boolean) => void, cancel: () => void): Action[] {
  return [
    { label: t('torrents.remove_keep'), icon: 'remove', onPress: () => choose(false) }, // first: the safe choice gets the focus
    { label: t('torrents.remove_files'), icon: 'remove', onPress: () => choose(true) },
    { label: t('common.cancel'), icon: 'close', onPress: cancel },
  ];
}

/** The row to focus when rows vanished: the next surviving one after the first gone row, else the previous, else null. */
export function neighbour(before: string[], after: string[]): string | null {
  const i = before.findIndex((h) => after.indexOf(h) < 0);
  if (i < 0) return null;
  const ok = (h: string) => after.indexOf(h) >= 0;
  return before.slice(i + 1).filter(ok)[0] || before.slice(0, i).filter(ok).pop() || null;
}

/** Drops the overlay entries the server's list now agrees with (hidden = gone, patched = same `paused`). */
export function pruneOverlay(list: Torrent[], o: Overlay): Overlay {
  const out: Overlay = {};
  for (const h in o) {
    const x = list.filter((y) => y.info_hash === h)[0];
    const p = o[h];
    if (p === null ? x : x && x.paused !== p.paused) out[h] = p;
  }
  return out;
}

/**
 * Runs `run` every `ms` after the previous run settled; never two at once. start() runs it at once
 * (unless one is in flight); stop() cancels the timer; a run that settles after stop() schedules nothing.
 */
export function createPoller(run: () => Promise<unknown>, ms = 3000) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inflight = false;
  let on = false;
  const settled = () => {
    inflight = false;
    if (on) timer = setTimeout(tick, ms);
  };
  const tick = () => {
    timer = undefined;
    if (!on || inflight) return;
    inflight = true;
    run().then(settled, settled);
  };
  return {
    start() {
      on = true;
      if (!inflight) (clearTimeout(timer), tick());
    },
    stop() {
      on = false;
      clearTimeout(timer);
      timer = undefined;
    },
  };
}
