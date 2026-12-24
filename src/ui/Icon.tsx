// 24x24 outline icons, drawn with currentColor.
export const ICONS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  movies: 'M3 5h18v14H3zM7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4',
  shows: 'M3 7h18v13H3zM8 2l4 5 4-5',
  iptv: 'M3 8h18v12H3zM8 3l4 5 4-5M10 11.500l5 2.500-5 2.500z',
  library: 'M4 4v16M9 4v16M14 5l5 15',
  torrents: 'M12 3v12M7 10l5 5 5-5M4 20h16',
  tracker_movies: 'M5 3h14v18l-7-5-7 5zM9 9l5 0',
  tracker_shows: 'M5 3h14v18l-7-5-7 5zM8 8h8',
  search: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM15 15l6 6',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6',
  popular: 'M12 21C5 15 3 12 3 8.5a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1C21 12 19 15 12 21z',
  trending: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  star: 'M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z',
  ticket: 'M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM14 6v12',
  calendar: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4',
  broadcast: 'M12 11v10M12 9a1 1 0 1 0 0 2 1 1 0 0 0 0-2M8 14a5.5 5.5 0 0 1 0-8M16 6a5.5 5.5 0 0 1 0 8M5 17a10 10 0 0 1 0-14M19 3a10 10 0 0 1 0 14',
  tag: 'M3 3h9l9 9-9 9-9-9zM7.5 7.5h.01',
  flag: 'M5 21V4h13l-3 4.5 3 4.5H5',
  bookmark: 'M6 3h12v18l-6-5-6 5z',
  collection: 'M3 9h18v12H3zM5 6h14M7 3h10',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l4 2',
  eye: 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  eye_off: 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7zM4 20L20 4',
  play: 'M7 4v16l13-8z',
  pause: 'M8 5v14M16 5v14',
  stop: 'M6 6h12v12H6z',
  remove: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
  close: 'M5 5l14 14M19 5L5 19',
  check: 'M4 12l5 6L20 6',
  add: 'M12 4v16M4 12h16',
  select: 'M4 4h16v16H4zM8 12l3 3 5-6',
  sort: 'M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  retry: 'M20 4v6h-6M20 10a8 8 0 1 0 0 5',
  back: 'M20 12H4M11 5l-7 7 7 7',
  forward: 'M4 12h16M13 5l7 7-7 7',
  fullscreen: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  link: 'M10 14a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l1-1',
  files: 'M3 5h6l2 3h10v12H3z',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7h.01',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  language: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18',
};
export type IconName = keyof typeof ICONS;

export const Icon = ({ name }: { name: IconName }) => (
  <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={name === 'more' ? 3 : 1.8} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
);
