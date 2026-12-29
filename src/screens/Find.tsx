// Advanced search: filters over a PagedGrid, as Kodi's search of the same name.
import { useEffect, useRef, useState } from 'preact/hooks';
import { errorText, get, mapped, type Request } from '../api/client';
import type { components } from '../api/schema';
import { apiLang, t } from '../i18n';
import { stack } from '../nav/stack';
import { Button } from '../ui/Button';
import { debounce } from '../ui/debounce';
import { Dialog, type Action } from '../ui/Dialog';
import { showToast } from '../ui/ItemMenu';
import { LIMIT, PagedGrid, tick, useViewButton } from '../ui/Paged';
import { Spinner } from '../ui/Spinner';
import { TextField } from '../ui/TextField';
import { Chooser } from './Browse';
import { yearOk } from './find-util';
import { DEBOUNCE_MS } from './Search';

interface Option<V> {
  value: V;
  name: string;
}
interface Filters {
  title: string;
  year: string;
  genre: Option<number>[];
  country: Option<string>[];
  language: Option<string>[];
  cast: Option<number>[];
  sort: components['schemas']['SearchSort'];
}
const NONE: Filters = { title: '', year: '', genre: [], country: [], language: [], cast: [], sort: 'popularity' };
const SORTS: [Filters['sort'], string][] = [
  ['popularity', 'list.popular'], ['rating', 'list.top_rated'], ['votes', 'list.most_voted'],
  ['newest', 'library.year_desc'], ['oldest', 'library.year_asc'], ['title', 'library.title_asc'],
];

export const openFind = () => stack.push(() => <Find />);

function Find() {
  const [media, setMedia] = useState<'movies' | 'shows'>('movies');
  const [f, setF] = useState(NONE);
  const viewButton = useViewButton();
  const set = (patch: Partial<Filters>) => setF((old) => ({ ...old, ...patch }));
  // Genres and people are not the same for movies and shows.
  const setTab = (m: typeof media) => m !== media && (setMedia(m), set({ genre: [], cast: [] }));
  const values = <V,>(l: Option<V>[]) => l.map((o) => o.value);
  const query = {
    title: f.title || undefined, year: yearOk(f.year) && f.year ? f.year : undefined, sort: f.sort,
    genre: values(f.genre), country: values(f.country), language: values(f.language), cast: values(f.cast),
  };
  const filters = (key: 'countries' | 'languages') => () => mapped(get('/search/filters', { query: { lang: apiLang() } }), (x) => x[key]);
  return (
    <div class="screen">
      <h1>{t('find.title')}</h1>
      <Typed label={t('find.name')} value={f.title} onChange={(title) => set({ title })} />
      <Typed label={t('find.year')} value={f.year} onChange={(year) => set({ year })} />
      {!yearOk(f.year) && <p class="note">{t('find.bad_year')}</p>}
      <div class="toolbar">
        {(['movies', 'shows'] as const).map((m) => <Button key={m} icon={m} label={t('nav.' + m)} active={m === media} onPress={() => setTab(m)} />)}
        <Several key={'genre-' + media} icon="tag" title={t('list.genres')} chosen={f.genre} onChange={(genre) => set({ genre })}
          load={() => mapped(get(media === 'movies' ? '/movies/genres' : '/shows/genres', { query: { lang: apiLang() } }), (l) => l.map((g) => ({ value: g.id, name: g.name })))} />
        <Several icon="flag" title={t('library.country')} chosen={f.country} onChange={(country) => set({ country })} load={filters('countries')} />
        <Several icon="language" title={t('settings.language')} chosen={f.language} onChange={(language) => set({ language })} load={filters('languages')} />
        {media === 'movies' && (
          <Several icon="search" title={t('details.cast')} chosen={f.cast} onChange={(cast) => set({ cast })}
            search={(q) => mapped(get('/people', { query: { query: q, lang: apiLang() } }), (l) => l.map((p) => ({ value: p.tmdb_id, name: p.name })))} />
        )}
        <Chooser icon="sort" title={t('torrents.sort')} label={t(SORTS.filter(([s]) => s === f.sort)[0][1])}
          choices={SORTS.map(([s, label]) => ({ label: tick(t(label), s === f.sort), action: () => set({ sort: s }) }))} />
        {f !== NONE && <Button icon="close" label={t('library.reset')} onPress={() => setF(NONE)} />}
        {viewButton}
      </div>
      <PagedGrid key={media + JSON.stringify(query)}
        fetchPage={(page) => get('/search/{media}/advanced', { path: { media }, query: { ...query, page, limit: LIMIT, lang: apiLang() } })} />
    </div>
  );
}

/** A text field that reports its value when the typing pauses, or at once on Enter. */
function Typed({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);
  const latest = useRef(onChange);
  latest.current = onChange;
  const typing = useRef(debounce((v: string) => latest.current(v.trim()), DEBOUNCE_MS)).current;
  useEffect(() => typing.cancel, []);
  useEffect(() => (typing.cancel(), setText(value)), [value]); // reset from outside
  return <TextField label={label} value={text} onInput={(v) => (setText(v), typing.call(v))} onSubmit={(v) => (typing.cancel(), onChange(v.trim()))} />;
}

interface SeveralProps<V> {
  icon: 'tag' | 'flag' | 'language' | 'search';
  title: string;
  chosen: Option<V>[];
  /** Called when the dialog closes. */
  onChange: (chosen: Option<V>[]) => void;
  /** All options, or the ones found for a text. */
  load?: () => Request<Option<V>[]>;
  search?: (q: string) => Request<Option<V>[]>;
}

/** A button with a dialog where several options can be ticked. */
function Several<V extends string | number>({ icon, title, chosen, onChange, load, search }: SeveralProps<V>) {
  const [open, setOpen] = useState(false);
  const label = chosen.length ? `${title}: ${chosen.map((o) => o.name).join(', ')}` : title;
  return (
    <>
      <Button scroll icon={icon} label={label} active={!!chosen.length} onPress={() => setOpen(true)} />
      {open && <SeveralDialog title={title} chosen={chosen} load={load} search={search} onDone={(l) => (setOpen(false), l !== chosen && onChange(l))} />}
    </>
  );
}

function SeveralDialog<V extends string | number>({ title, chosen, load, search, onDone }: Pick<SeveralProps<V>, 'title' | 'chosen' | 'load' | 'search'> & { onDone: (chosen: Option<V>[]) => void }) {
  const [picked, setPicked] = useState(chosen);
  const [options, setOptions] = useState<Option<V>[] | null>(search ? [] : null);
  const [q, setQ] = useState('');
  const isPicked = (o: Option<V>) => picked.some((p) => p.value === o.value);
  useEffect(() => {
    if (!load && !q) return;
    setOptions(null);
    const req = load ? load() : search!(q);
    req.then(setOptions, (e) => e.code !== 'aborted' && (setOptions([]), showToast(errorText(e))));
    return req.abort;
  }, [q]);
  // People already chosen stay in the list, whoever is searched for next.
  const shown = search ? picked.concat((options || []).filter((o) => !isPicked(o))) : options || [];
  const toggle = (o: Option<V>) => setPicked(isPicked(o) ? picked.filter((p) => p.value !== o.value) : picked.concat(o));
  const actions: Action[] = shown.map((o) => ({ label: tick(o.name, isPicked(o)), onPress: () => toggle(o) }));
  return (
    <Dialog title={title} onClose={() => onDone(picked)} actions={[{ label: t('common.ok'), icon: 'check', onPress: () => onDone(picked) }, ...actions]}>
      {search && <Typed label={t('nav.search')} value={q} onChange={setQ} />}
      {!options && <Spinner />}
      {search && q && options && !options.length && <p class="ui-msg">{t('search.none', { q })}</p>}
    </Dialog>
  );
}
