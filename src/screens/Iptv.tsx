import { useEffect, useRef, useState } from 'preact/hooks';
import { del, errorText, get, post } from '../api/client';
import type { components } from '../api/schema';
import { t } from '../i18n';
import { stack } from '../nav/stack';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { ErrorView } from '../ui/ErrorView';
import { showToast } from '../ui/ItemMenu';
import { ListItem } from '../ui/ListItem';
import { errorMessage, tick } from '../ui/Paged';
import { usePaged } from '../ui/pager';
import { Spinner } from '../ui/Spinner';
import { TextField } from '../ui/TextField';
import { ListEnd } from '../web/ListEnd';
import { Chooser } from './Browse';
import { openChannel } from './ChannelPlayer';
import { openGuide } from './Guide';
import { channelPage, clock, locale, showsAfter, showsAt, useNow, type Channel, type Lineup } from './iptv-util';

type Source = components['schemas']['IptvSource'];
type Group = components['schemas']['IptvGroup'];

let chosen: Lineup = { sort: 'number' }; // for the session

export function Iptv() {
  const [sources, setSources] = useState<Source[] | null>(null);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [adding, setAdding] = useState(false);
  const [version, reload] = useState(0); // the playlists changed
  const [lineup, setLineup] = useState(chosen);
  const show = (patch: Partial<Lineup>) => setLineup((chosen = { ...lineup, ...patch }));
  const changed = () => reload((n) => n + 1);

  useEffect(() => {
    setError(null);
    const req = get('/iptv/sources');
    req.then((l) => {
      if (chosen.playlist && !l.some((p) => p.id === chosen.playlist)) setLineup((chosen = { sort: chosen.sort }));
      setSources(l);
    }, (e) => e.code !== 'aborted' && setError(e));
    return req.abort;
  }, [version]);
  useEffect(() => {
    setGroups(null);
    const req = get('/iptv/groups', { query: { playlist: lineup.playlist } });
    req.then(setGroups, (e) => e.code !== 'aborted' && setGroups([]));
    return req.abort;
  }, [lineup.playlist, version]);

  if (error) return <ErrorView message={errorText(error)} onRetry={changed} />;
  if (!sources) return <Spinner />;
  const playlists = sources.filter((p) => p.type === 'playlist');
  const guide = sources.length > playlists.length;
  const add = <Button icon="add" label={t('iptv.add')} onPress={() => setAdding(true)} />;
  const dialog = adding && <AddSource type="playlist" onClose={() => setAdding(false)} onAdded={changed} />;
  if (!playlists.length) {
    return (
      <div class="screen">
        <h1>{t('nav.iptv')}</h1>
        <p class="empty">{t('iptv.empty')}</p>
        <div class="toolbar">{add}</div>
        {dialog}
      </div>
    );
  }
  const playlist = playlists.filter((p) => p.id === lineup.playlist)[0];
  const groupName = (g: string) => g || t('iptv.no_group');
  const sorted = groups && (lineup.sort === 'name' ? groups.slice().sort((a, b) => a.name.localeCompare(b.name)) : groups);
  const sortNames = { number: t('iptv.by_number'), name: t('library.title_asc') };
  return (
    <div class="screen">
      <h1>{t('nav.iptv')}</h1>
      <div class="toolbar">
        <Chooser icon="tag" title={t('iptv.group')} label={lineup.group === undefined ? t('iptv.group') : groupName(lineup.group)} active={lineup.group !== undefined}
          choices={sorted && [{ label: tick(t('library.all'), lineup.group === undefined), action: () => show({ group: undefined }) }]
            .concat(sorted.map((g) => ({ label: tick(`${groupName(g.name)} (${g.count})`, g.name === lineup.group), action: () => show({ group: g.name }) })))} />
        <Chooser icon="sort" title={t('torrents.sort')} label={sortNames[lineup.sort]}
          choices={(['number', 'name'] as const).map((s) => ({ label: tick(sortNames[s], s === lineup.sort), action: () => show({ sort: s }) }))} />
        {playlists.length > 1 && (
          <Chooser icon="list" title={t('iptv.playlist')} label={playlist ? playlist.name : t('iptv.playlist')} active={!!playlist}
            choices={[{ label: tick(t('library.all'), !playlist), action: () => show({ playlist: undefined, group: undefined }) }]
              .concat(playlists.map((p) => ({ label: tick(p.name, p === playlist), action: () => show({ playlist: p.id, group: undefined }) })))} />
        )}
        {guide && <Button icon="calendar" label={t('iptv.guide')} onPress={() => openGuide(lineup)} />}
        <Button icon="settings" label={t('iptv.playlists')} onPress={() => stack.push(() => <Sources onChange={changed} />)} />
      </div>
      <Channels key={version + JSON.stringify(lineup)} lineup={lineup} guide={guide} />
      {dialog}
    </div>
  );
}

// shortcut: every loaded channel stays in the page; window the TV's list if someone scrolls through thousands there.
function Channels({ lineup, guide }: { lineup: Lineup; guide: boolean }) {
  const total = useRef(0);
  const now = useNow();
  const p = usePaged((page) => {
    const req = channelPage(lineup, page);
    return Object.assign(req.then((r) => ((total.current = r.total_results), r)), { abort: req.abort });
  });
  return (
    <>
      <div class="channels">
        {p.items.map((c, i) => (
          <ListItem key={i} cls="channel" onPress={() => openChannel(lineup, i, total.current, guide)} onFocus={() => i > p.items.length - 10 && p.more()}>
            <span class="channel-number">{c.number}</span>
            <span class="channel-icon">{c.logo && <img src={c.logo} alt="" loading="lazy" referrerpolicy="no-referrer" onError={(e) => ((e.currentTarget as HTMLElement).style.display = 'none')} />}</span>
            <span class="channel-name">{c.name}<NowNext channel={c} now={now} /></span>
            {lineup.group === undefined && <span class="channel-group">{c.groups.join(' · ')}</span>}
          </ListItem>
        ))}
      </div>
      {__WEB__ && p.items.length > 0 && !p.error && <ListEnd count={p.items.length} onReached={p.more} />}
      {!!p.error && <ErrorView message={errorMessage(p.error)} onRetry={p.more} />}
      {p.loading && <Spinner />}
      {!p.loading && !p.error && !p.items.length && <p class="empty">{t('browse.empty')}</p>}
    </>
  );
}

/** What is on and what is next, in a guide's words. */
function NowNext({ channel, now }: { channel: Channel; now: number }) {
  const cur = showsAt(channel.programmes, now);
  const next = showsAfter(channel.programmes, now);
  return (
    <>
      {cur && <span class="channel-now">{clock(cur.start)} {cur.title}</span>}
      {cur && <span class="channel-bar"><i style={`width:${((now - cur.start) / (cur.stop - cur.start)) * 100}%`} /></span>}
      {next && <span class="channel-next">{clock(next.start)} {next.title}</span>}
    </>
  );
}

/** The playlists and guides themselves: update, remove, add. */
function Sources({ onChange }: { onChange: () => void }) {
  const [list, setList] = useState<Source[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [adding, setAdding] = useState<Source['type'] | null>(null);
  const [busy, setBusy] = useState('');
  const [removing, setRemoving] = useState<Source | null>(null);
  const load = () => (setError(null), void get('/iptv/sources').then(setList, setError));
  useEffect(load, []);
  const run = (id: string, req: Promise<unknown>) => {
    setBusy(id);
    req.catch((e) => showToast(errorText(e))).then(() => (setBusy(''), load(), onChange()));
  };
  if (error) return <ErrorView message={errorText(error)} onRetry={load} />;
  if (!list) return <Spinner />;
  return (
    <div class="screen settings">
      <h1>{t('iptv.playlists')}</h1>
      {(['playlist', 'guide'] as const).map((type) => list.filter((p) => p.type === type)).map((l) => l.map((p, i) => (
        <>{p.type === 'guide' && i === 0 && <h2>{t('iptv.guide')}</h2>}
        <div class="settings-row" key={p.id}>
          <span>{p.name}</span>
          <b>
            {p.host !== p.name && p.host && <>{p.host}<br /></>}
            {t('iptv.info', { n: p.channels, date: new Date(p.updated_at).toLocaleString(locale()) })}
            {p.error && <><br /><span class="player-warn">{t('iptv.update_failed', { error: p.error })}</span></>}
          </b>
          {busy === p.id ? <Spinner /> : p.updates && <Button icon="retry" label={t('iptv.update')} onPress={() => run(p.id, post('/iptv/sources/{id}/refresh', { path: { id: p.id }, timeout: 300000 }))} />}
          <Button icon="remove" label={t('torrents.remove')} onPress={() => setRemoving(p)} />
        </div></>
      )))}
      <div class="toolbar">
        <Button icon="add" label={t('iptv.add')} onPress={() => setAdding('playlist')} />
        <Button icon="add" label={t('iptv.add_guide')} onPress={() => setAdding('guide')} />
      </div>
      {adding && <AddSource type={adding} onClose={() => setAdding(null)} onAdded={() => (load(), onChange())} />}
      {removing && (
        <Dialog title={t('iptv.remove_title', { name: removing.name })} onClose={() => setRemoving(null)} actions={[
          { label: t('common.cancel'), icon: 'close', onPress: () => setRemoving(null) },
          { label: t('torrents.remove'), icon: 'remove', onPress: () => (setRemoving(null), run(removing.id, del('/iptv/sources/{id}', { path: { id: removing.id } }))) },
        ]} />
      )}
    </div>
  );
}

function AddSource({ type, onClose, onAdded }: { type: Source['type']; onClose: () => void; onAdded: () => void }) {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const label = t(type === 'guide' ? 'iptv.add_guide' : 'iptv.add');
  const add = async () => {
    const file = input.current && input.current.files && input.current.files[0];
    if (busy || (!file && !address.trim())) return;
    setBusy(true);
    setError('');
    try {
      const body = file ? { type, name: name || file.name.replace(/\.\w+$/, ''), content: await file.text() } : { type, name, address: address.trim() };
      const p = await post('/iptv/sources', { body, timeout: 300000 });
      showToast(`${p.name}: ${t('iptv.channels', { n: p.channels })}`);
      onClose();
      onAdded();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <Dialog title={label} onClose={onClose} actions={[
      { label, icon: 'add', onPress: () => void add() },
      { label: t('common.cancel'), icon: 'close', onPress: onClose },
    ]}>
      <TextField label={t('iptv.source')} value={address} onInput={setAddress} onSubmit={__WEB__ ? () => void add() : undefined} />
      {__WEB__ && <label class="field"><span>{t('iptv.file')}</span><input ref={input} type="file" accept={type === 'guide' ? '.xml,.xmltv' : '.m3u,.m3u8'} /></label>}
      <TextField label={t('iptv.name')} value={name} onInput={setName} />
      {busy && <Spinner />}
      {error && <p class="player-warn" role="alert">{error}</p>}
    </Dialog>
  );
}
