// What a torrent was added for: the movie, or the show of its episode.
import { useEffect, useState } from 'preact/hooks';
import type { components } from '../api/schema';
import { apiLang } from '../i18n';
import { loadDetails } from './Details';
import type { Torrent } from './torrents-util';

type Info = components['schemas']['MovieDetails'] | components['schemas']['ShowDetails'];

// For the session; null while loading. The list is polled, so each item must be asked for only once.
const cache: Record<string, Info | null> = {};

export const itemOf = (x: Torrent) => (x.tmdb_id ? { type: x.media_type === 'episode' ? 'show' as const : 'movie' as const, tmdb_id: x.tmdb_id } : null);

const keyOf = (x: Torrent) => {
  const item = itemOf(x);
  return item && [apiLang(), item.type, item.tmdb_id].join(':');
};

/** Looks up a torrent's item; undefined when it has none or it isn't loaded (yet). */
export function useAssigned(list: Torrent[]) {
  const [, redraw] = useState(0);
  useEffect(() => {
    for (const x of list) {
      const key = keyOf(x);
      if (!key || key in cache) continue;
      cache[key] = null;
      loadDetails(itemOf(x)!, apiLang()).then(
        (d) => ((cache[key] = d), redraw((n) => n + 1)),
        () => delete cache[key], // asked again when the list changes or the screen opens
      );
    }
  }, [list.map(keyOf).join()]);
  return (x: Torrent) => cache[keyOf(x) || ''] || undefined;
}
