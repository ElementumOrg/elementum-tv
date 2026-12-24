// Movies, TV Shows, Library and the tracker's Movies/Shows: a row of tabs over a PagedGrid.
import { useState } from 'preact/hooks';
import { get } from '../api/client';
import type { components } from '../api/schema';
import { apiLang, t } from '../i18n';
import { Button } from '../ui/Button';
import { trackerName } from '../tracker';
import { Dialog } from '../ui/Dialog';
import type { IconName } from '../ui/Icon';
import { LIMIT, PagedGrid, Picker, useViewButton } from '../ui/Paged';
import type { FetchPage } from '../ui/pager';
import type { MediaItem } from '../ui/Paged';

type MovieList = components['schemas']['MovieListName'];
type ShowList = components['schemas']['ShowListName'];
type Media = 'movies' | 'shows';
type Fetch = FetchPage<MediaItem>;
const q = (page: number) => ({ page, limit: LIMIT, lang: apiLang() });
const mediaLabel = (m: Media) => t(`nav.${m}`);
const MEDIA: Media[] = ['movies', 'shows'];

interface Choice {
  label: string;
  action: () => void;
}

/** A button that opens a dialog of choices. */
export function Chooser({ label, icon, choices }: { label: string; icon: IconName; choices: Choice[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button scroll icon={icon} label={label} onPress={() => setOpen(true)} />
      {open && (
        <Dialog title={label} onClose={() => setOpen(false)}
          actions={choices.map((c) => ({ label: c.label, onPress: () => (setOpen(false), c.action()) }))} />
      )}
    </>
  );
}

// ---- Movies / TV Shows ----

interface ListChoice {
  list: string;
  genre?: { id: number; name: string };
}
// Remembered per tab for the session (main.tsx keys MediaTab by media, so each tab remounts and reads its own).
const chosen: Record<Media, ListChoice> = { movies: { list: 'popular' }, shows: { list: 'popular' } };
const LISTS: Record<Media, [string, IconName][]> = {
  movies: [['popular', 'popular'], ['trending', 'trending'], ['top_rated', 'star'], ['now_playing', 'ticket'], ['upcoming', 'calendar']],
  shows: [['popular', 'popular'], ['trending', 'trending'], ['top_rated', 'star'], ['on_the_air', 'broadcast']],
};

export function MediaTab({ media }: { media: Media }) {
  const [cur, setCur] = useState(chosen[media]);
  const [genres, setGenres] = useState(false);
  const pick = (c: ListChoice) => setCur((chosen[media] = c));
  const viewButton = useViewButton();
  const fetchPage: Fetch = (page) => {
    const query = { ...q(page), genre: cur.genre && cur.genre.id };
    return media === 'movies'
      ? get('/movies/lists/{list}', { path: { list: cur.list as MovieList }, query })
      : get('/shows/lists/{list}', { path: { list: cur.list as ShowList }, query });
  };
  return (
    <div class="screen">
      <h1>{mediaLabel(media)}</h1>
      <div class="toolbar">
        {LISTS[media].map(([l, icon]) => <Button key={l} icon={icon} label={t(`list.${l}`)} active={cur.list === l} onPress={() => pick({ list: l })} />)}
        <Button icon="tag" label={cur.genre ? cur.genre.name : t('list.genres')} active={!!cur.genre} onPress={() => setGenres(true)} />
        {viewButton}
      </div>
      <PagedGrid key={cur.list + (cur.genre ? cur.genre.id : '')} fetchPage={fetchPage} />
      {genres && (
        <Picker title={t('list.genres')} onClose={() => setGenres(false)}
          load={() => get(media === 'movies' ? '/movies/genres' : '/shows/genres', { query: { lang: apiLang() } })}
          onPick={(g) => pick({ list: 'by_genre', genre: g })} />
      )}
    </div>
  );
}

// ---- Library ----

let libraryMedia: Media = 'movies';

export function Library() {
  const [media, setMedia] = useState(libraryMedia);
  const viewButton = useViewButton();
  const fetchPage: Fetch = (page) => get(media === 'movies' ? '/library/movies' : '/library/shows', { query: q(page) });
  return (
    <div class="screen">
      <h1>{t('nav.library')}</h1>
      <div class="toolbar">
        {MEDIA.map((m) => <Button key={m} icon={m} label={mediaLabel(m)} active={m === media} onPress={() => setMedia((libraryMedia = m))} />)}
        {viewButton}
      </div>
      <PagedGrid key={media} fetchPage={fetchPage} empty={t('library.empty')} />
    </div>
  );
}

// ---- Tracker ----

const CHARTS = [['trending', 'trending'], ['popular', 'popular'], ['anticipated', 'clock'], ['watched', 'eye'], ['played', 'play']] as const;
type Source = { kind: 'watchlist' | 'collection' } | { kind: 'chart'; chart: (typeof CHARTS)[number][0] } | { kind: 'list'; id: string; name: string };
const sourceKey = (s: Source) => (s.kind === 'chart' ? s.chart : s.kind === 'list' ? s.id : s.kind);
const gridKey = (s: Source) => s.kind + ':' + sourceKey(s);
let trackerSource: Source = { kind: 'watchlist' };

export function Tracker({ media }: { media: Media }) {
  const [src, setSrc] = useState(trackerSource);
  const [lists, setLists] = useState(false);
  const viewButton = useViewButton();
  const pick = (s: Source) => setSrc((trackerSource = s));
  const fetchPage: Fetch = (page) => {
    const query = q(page);
    if (src.kind === 'list') return get('/tracker/lists/{list_id}/items', { path: { list_id: src.id }, query: { ...query, media } });
    if (src.kind === 'chart') return get('/trakt/{media}/lists/{list}', { path: { media, list: src.chart }, query });
    return get(src.kind === 'watchlist' ? '/tracker/{media}/watchlist' : '/tracker/{media}/collection', { path: { media }, query });
  };
  return (
    <div class="screen">
      <h1>{t(`tracker.${media}`, { name: trackerName() })}</h1>
      <div class="toolbar">
        {(['watchlist', 'collection'] as const).map((kind) => (
          <Button key={kind} icon={kind === 'watchlist' ? 'bookmark' : kind} label={t(`tracker.${kind}`)} active={src.kind === kind} onPress={() => pick({ kind })} />
        ))}
        <Button icon="list" label={src.kind === 'list' ? src.name : t('tracker.my_lists')} active={src.kind === 'list'} onPress={() => setLists(true)} />
        {CHARTS.map(([chart, icon]) => (
          <Button key={chart} icon={icon} label={trackerName() === 'Trakt' ? t(`chart.${chart}`) : t('tracker.chart', { name: t(`chart.${chart}`) })}
            active={src.kind === 'chart' && src.chart === chart} onPress={() => pick({ kind: 'chart', chart })} />
        ))}
        {viewButton}
      </div>
      <PagedGrid key={gridKey(src) + media} fetchPage={fetchPage} />
      {lists && (
        <Picker title={t('tracker.my_lists')} onClose={() => setLists(false)} load={() => get('/tracker/lists')}
          onPick={(l: { id: string; name: string }) => pick({ kind: 'list', id: l.id, name: l.name })} />
      )}
    </div>
  );
}
