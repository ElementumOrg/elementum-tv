// Movies, TV Shows, Library and the tracker's Movies/Shows: a row of tabs over a PagedGrid.
import { useEffect, useState } from 'preact/hooks';
import { get, mapped } from '../api/client';
import type { components } from '../api/schema';
import { apiLang, t } from '../i18n';
import { Button } from '../ui/Button';
import { trackerLinked, trackerName } from '../tracker';
import { Dialog } from '../ui/Dialog';
import type { IconName } from '../ui/Icon';
import { LIMIT, PagedGrid, Picker, tick, useViewButton } from '../ui/Paged';
import { Spinner } from '../ui/Spinner';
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
  /** The dialog opens on this one. */
  active?: boolean;
}

interface ChooserProps {
  label: string;
  /** The dialog's; the label when left out. */
  title?: string;
  icon: IconName;
  /** null: still loading. */
  choices: Choice[] | null;
  active?: boolean;
}

/** A button that opens a dialog of choices. */
export function Chooser({ label, title, icon, choices, active }: ChooserProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button scroll icon={icon} label={label} active={active} onPress={() => setOpen(true)} />
      {open && (
        <Dialog title={title || label} onClose={() => setOpen(false)}
          actions={choices ? choices.map((c) => ({ label: c.label, active: c.active, onPress: () => (setOpen(false), c.action()) })) : [{ label: t('common.cancel'), icon: 'close', onPress: () => setOpen(false) }]}>
          {!choices && <Spinner />}
        </Dialog>
      )}
    </>
  );
}

// ---- Movies / TV Shows ----

interface ListChoice {
  list: string;
  /** Another one for each press of "Random", which then loads again. */
  n?: number;
  genre?: { id: number; name: string };
}
// Remembered per tab for the session (main.tsx keys MediaTab by media, so each tab remounts and reads its own).
const chosen: Record<Media, ListChoice> = { movies: { list: 'popular' }, shows: { list: 'popular' } };
const LISTS: Record<Media, [string, IconName][]> = {
  movies: [['popular', 'popular'], ['trending', 'trending'], ['top_rated', 'star'], ['now_playing', 'ticket'], ['upcoming', 'calendar'],
    ['most_voted', 'check'], ['imdb_top250', 'list'], ['random', 'retry']],
  shows: [['popular', 'popular'], ['trending', 'trending'], ['top_rated', 'star'], ['on_the_air', 'broadcast'], ['most_voted', 'check'], ['random', 'retry']],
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
        {LISTS[media].map(([l, icon]) => <Button key={l} icon={icon} label={t(`list.${l}`)} active={cur.list === l} onPress={() => pick({ list: l, n: l === 'random' ? Date.now() : 0 })} />)}
        <Button icon="tag" label={cur.genre ? cur.genre.name : t('list.genres')} active={!!cur.genre} onPress={() => setGenres(true)} />
        {viewButton}
      </div>
      <PagedGrid key={[cur.list, cur.genre && cur.genre.id, cur.n].join()} fetchPage={fetchPage} />
      {genres && (
        <Picker title={t('list.genres')} onClose={() => setGenres(false)}
          load={() => get(media === 'movies' ? '/movies/genres' : '/shows/genres', { query: { lang: apiLang() } })}
          onPick={(g) => pick({ list: 'by_genre', genre: g })} />
      )}
    </div>
  );
}

// ---- Library ----

type LibraryFilters = components['schemas']['LibraryFilters'];
interface Shown {
  state?: components['schemas']['LibraryState'];
  genre?: string;
  country?: string;
  language?: string;
  sort: string;
}
const SORTS = ['added_desc', 'added_asc', 'watched_desc', 'watched_asc', 'title_asc', 'year_desc', 'year_asc', 'rating_desc'];
const sortName = (s: string) => t(s === 'rating_desc' ? 'list.top_rated' : 'library.' + s);
const LIBRARY_FILTERS = [['genre', 'genres', 'tag', 'list.genres'], ['country', 'countries', 'flag', 'library.country'], ['language', 'languages', 'language', 'settings.language']] as const;
const STATES = ['watched', 'unwatched', 'started'] as const;

let libraryMedia: Media = 'movies';
// For the session. shortcut: a genre is chosen by its name, so after a language switch it finds nothing until it is chosen again.
const libraryShown: Record<Media, Shown> = { movies: { sort: SORTS[0] }, shows: { sort: SORTS[0] } };

export function Library() {
  const [media, setMedia] = useState(libraryMedia);
  const [, redraw] = useState(0);
  const [filters, setFilters] = useState<{ [key: string]: LibraryFilters | 'failed' }>({});
  const viewButton = useViewButton();
  const lang = apiLang();
  const options = filters[media + lang];
  useEffect(() => {
    if (options) return;
    const req = get('/library/{media}/filters', { path: { media }, query: { lang }, quiet: true }); // the first time it can take a minute
    const set = (x: LibraryFilters | 'failed') => setFilters((f) => ({ ...f, [media + lang]: x }));
    req.then(set, (e) => e.code !== 'aborted' && set('failed'));
    return req.abort;
  }, [media, lang]);

  const cur = libraryShown[media];
  const show = (patch: Partial<Shown>) => ((libraryShown[media] = { ...cur, ...patch }), redraw((n) => n + 1));
  const [sort, order] = cur.sort.split('_') as [components['schemas']['LibrarySort'], components['schemas']['LibraryOrder']];
  const fetchPage: Fetch = (page) => {
    const query = { ...q(page), state: cur.state, genre: cur.genre, country: cur.country, language: cur.language, sort, order };
    return get(media === 'movies' ? '/library/movies' : '/library/shows', { query });
  };
  const filtered = !!(cur.state || cur.genre || cur.country || cur.language);
  const all = (key: 'state' | 'genre' | 'country' | 'language') => ({ label: tick(t('library.all'), !cur[key]), action: () => show({ [key]: undefined }) });
  return (
    <div class="screen">
      <h1>{t('nav.library')}</h1>
      <div class="toolbar">
        {MEDIA.map((m) => <Button key={m} icon={m} label={mediaLabel(m)} active={m === media} onPress={() => setMedia((libraryMedia = m))} />)}
        <Chooser icon="sort" label={sortName(cur.sort)} title={t('torrents.sort')}
          choices={SORTS.filter((s) => trackerLinked() || s.indexOf('watched')).map((s) => ({ label: tick(sortName(s), s === cur.sort), action: () => show({ sort: s }) }))} />
        <Chooser icon="eye" label={t('library.' + (cur.state || 'status'))} title={t('library.status')} active={!!cur.state}
          choices={[all('state')].concat(STATES.map((s) => ({ label: tick(t('library.' + s), s === cur.state), action: () => show({ state: s }) })))} />
        {options !== 'failed' && LIBRARY_FILTERS.map(([key, list, icon, title]) => {
          const values = options && options[list];
          const chosen = values && values.filter((o) => o.value === cur[key])[0];
          return (
            <Chooser key={key} icon={icon} title={t(title)} label={chosen ? chosen.name : cur[key] || t(title)} active={!!cur[key]}
              choices={values ? [all(key)].concat(values.map((o) => ({ label: tick(`${o.name} (${o.count})`, o.value === cur[key]), action: () => show({ [key]: o.value }) }))) : null} />
          );
        })}
        {filtered && <Button icon="close" label={t('library.reset')} onPress={() => show({ state: undefined, genre: undefined, country: undefined, language: undefined })} />}
        {viewButton}
      </div>
      <PagedGrid key={media + JSON.stringify(cur)} fetchPage={fetchPage} empty={filtered ? undefined : t('library.empty')} />
    </div>
  );
}

// ---- Tracker ----

const CHARTS = [['trending', 'trending'], ['popular', 'popular'], ['anticipated', 'clock'], ['watched', 'eye'], ['played', 'play']] as const;
type Calendar = components['schemas']['TraktCalendarName'];
const CALENDARS: Record<Media, Calendar[]> = {
  movies: ['my', 'my_releases', 'all', 'all_releases'],
  shows: ['my', 'my_new', 'my_premieres', 'all', 'all_new', 'all_premieres'],
};
const calendarName = (media: Media, c: Calendar) => t('calendar.' + (c === 'my' || c === 'all' ? c + '_' + media : c));

/** "Tue, Dec 29 · S2E5" in the UI language. */
export function calendarCaption(x: components['schemas']['CalendarItem']): string {
  const [y, m, d] = x.date.split('-').map(Number);
  const day = new Date(y, m - 1, d).toLocaleDateString(apiLang(), { weekday: 'short', month: 'short', day: 'numeric' });
  return day + (x.episode === undefined ? '' : ` · S${x.season}E${x.episode}`);
}

type Source = { kind: 'calendar'; calendar: Calendar } | { kind: 'watchlist' | 'collection' } | { kind: 'chart'; chart: (typeof CHARTS)[number][0] } | { kind: 'list'; id: string; name: string };
const sourceKey = (s: Source) => (s.kind === 'chart' ? s.chart : s.kind === 'calendar' ? s.calendar : s.kind === 'list' ? s.id : s.kind);
const gridKey = (s: Source) => s.kind + ':' + sourceKey(s);
let trackerSource: Source = { kind: 'watchlist' };

export function Tracker({ media }: { media: Media }) {
  const [src, setSrc] = useState<Source>(() => // movies and shows share the choice, but not all calendars
    trackerSource.kind === 'calendar' && CALENDARS[media].indexOf(trackerSource.calendar) < 0 ? { kind: 'calendar', calendar: 'all' } : trackerSource);
  const [lists, setLists] = useState(false);
  const viewButton = useViewButton();
  const pick = (s: Source) => setSrc((trackerSource = s));
  const fetchPage: Fetch = (page) => {
    const query = q(page);
    if (src.kind === 'list') return get('/tracker/lists/{list_id}/items', { path: { list_id: src.id }, query: { ...query, media } });
    if (src.kind === 'calendar') {
      return mapped(get('/trakt/{media}/calendars/{calendar}', { path: { media, calendar: src.calendar }, query: { page, lang: apiLang() } }),
        (x) => ({ items: x.items.map((i) => ({ ...i.item, caption: calendarCaption(i) })), total_pages: x.total_pages }));
    }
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
        <Chooser icon="calendar" label={src.kind === 'calendar' ? calendarName(media, src.calendar) : t('calendar.title')} title={t('calendar.title')} active={src.kind === 'calendar'}
          choices={CALENDARS[media].filter((c) => c.indexOf('my') || (trackerLinked() && trackerName() === 'Trakt'))
            .map((c) => ({ label: tick(calendarName(media, c), src.kind === 'calendar' && src.calendar === c), action: () => pick({ kind: 'calendar', calendar: c }) }))} />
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
