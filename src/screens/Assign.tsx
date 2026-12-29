// Telling Elementum which movie, season or episode a torrent is for.
import { useState } from 'preact/hooks';
import { errorText, get, mapped, put } from '../api/client';
import type { components } from '../api/schema';
import { apiLang, t } from '../i18n';
import { stack } from '../nav/stack';
import { Button } from '../ui/Button';
import { showToast } from '../ui/ItemMenu';
import { LIMIT, PagedGrid, Picker, useViewButton, type MediaItem } from '../ui/Paged';
import { TextField } from '../ui/TextField';
import { guessItem } from './find-util';
import { orderSeasons } from './meta';
import type { Torrent } from './torrents-util';

export const openAssign = (x: Torrent) => stack.push(() => <Assign torrent={x} />);

function Assign({ torrent }: { torrent: Torrent }) {
  const [guess] = useState(() => guessItem(torrent.name));
  const [value, setValue] = useState(guess.title);
  const [q, setQ] = useState(guess.title);
  const [type, setType] = useState(guess.type);
  const [step, setStep] = useState<{ show: MediaItem; season?: number } | null>(null); // a show asks for the season, then the episode
  const viewButton = useViewButton();
  const save = (body: components['schemas']['TorrentItem']) =>
    void put('/torrents/{info_hash}/item', { path: { info_hash: torrent.info_hash }, body }).then(
      () => (showToast(t('assign.done')), stack.pop()),
      (e) => showToast(errorText(e)),
    );
  const search = (v: string) => (setValue(v), setQ(v.trim()));
  return (
    <div class="screen">
      <h1>{t('torrents.assign')}</h1>
      <p class="note">{torrent.name}</p>
      <div class="search-bar">
        <TextField label={t('search.field')} value={value} onInput={setValue} onSubmit={search} />
        <Button icon="search" label={t('nav.search')} onPress={() => search(value)} />
      </div>
      <div class="toolbar">
        <Button icon="movies" label={t('nav.movies')} active={type === 'movie'} onPress={() => setType('movie')} />
        <Button icon="shows" label={t('nav.shows')} active={type === 'show'} onPress={() => setType('show')} />
        {viewButton}
      </div>
      {q && (
        <PagedGrid key={type + q} empty={t('search.none', { q })}
          fetchPage={(page) => get('/search', { query: { query: q, type, page, limit: LIMIT, lang: apiLang() } })}
          onSelect={(item) => (item.type === 'movie' ? save({ media_type: 'movie', tmdb_id: item.tmdb_id }) : setStep({ show: item }))} />
      )}
      {step && step.season === undefined && (
        <Picker key="season" title={step.show.title} onClose={() => setStep(null)} onPick={(x) => setStep({ ...step, season: x.number })}
          load={() => mapped(get('/shows/{tmdb_id}', { path: { tmdb_id: step.show.tmdb_id }, query: { lang: apiLang() } }),
            (d) => orderSeasons(d.seasons).map((x) => ({ name: x.name, number: x.season_number })))} />
      )}
      {step && step.season !== undefined && (
        <Picker key="episode" title={step.show.title} onClose={() => setStep(null)}
          onPick={(x) => save({ media_type: 'episode', tmdb_id: step.show.tmdb_id, season: step.season, episode: x.number })}
          load={() => mapped(get('/shows/{tmdb_id}/seasons/{season}', { path: { tmdb_id: step.show.tmdb_id, season: step.season! }, query: { lang: apiLang() } }),
            (d) => [{ name: t('assign.season'), number: undefined as number | undefined }].concat(d.episodes.map((x) => ({ name: `${x.episode_number}. ${x.name}`, number: x.episode_number }))))} />
      )}
    </div>
  );
}
