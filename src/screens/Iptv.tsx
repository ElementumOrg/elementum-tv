import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { del, errorText, get, post } from '../api/client';
import type { components } from '../api/schema';
import { t } from '../i18n';
import { useClaimFocus, useOnTop } from '../nav/focus';
import { onClickNotEnter, onKey } from '../nav/keys';
import { LayerContext, stack } from '../nav/stack';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { ErrorView } from '../ui/ErrorView';
import { showToast } from '../ui/ItemMenu';
import { ListItem } from '../ui/ListItem';
import { errorMessage, tick } from '../ui/Paged';
import { Spinner } from '../ui/Spinner';
import { TextField } from '../ui/TextField';
import { scrollToAnimated } from '../ui/tween';
import { dispatcher } from '../uiClient';
import { Chooser } from './Browse';
import { openChannel } from './ChannelPlayer';
import { openGuide } from './Guide';
import { channelPage, clock, loadPlace, locale, pageOf, placeOf, savePlace, showsAfter, showsAt, useNow, type Channel, type Lineup } from './iptv-util';

type Source = components['schemas']['IptvSource'];
type Group = components['schemas']['IptvGroup'];

export function Iptv() {
  const [sources, setSources] = useState<Source[] | null>(null);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [adding, setAdding] = useState(false);
  const [version, reload] = useState(0); // the playlists changed
  const [lineup, setLineup] = useState(() => loadPlace().lineup);
  const show = (patch: Partial<Lineup>) => {
    const next = { ...lineup, ...patch };
    savePlace({ lineup: next, index: 0 });
    setLineup(next);
  };
  const changed = () => reload((n) => n + 1);

  useEffect(() => {
    setError(null);
    const req = get('/iptv/sources');
    req.then((l) => {
      if (lineup.playlist && !l.some((p) => p.id === lineup.playlist)) show({ playlist: undefined, group: undefined });
      setSources(l);
    }, (e) => e.code !== 'aborted' && setError(e));
    return req.abort;
  }, [version]);
  useEffect(() => {
    setGroups(null);
    const req = get('/iptv/groups', { query: { playlist: lineup.playlist } });
    req.then((l) => {
      if (lineup.group !== undefined && !l.some((g) => g.name === lineup.group)) show({ group: undefined }); // gone from the playlist
      setGroups(l);
    }, (e) => e.code !== 'aborted' && setGroups([]));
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
    <div class="screen iptv">
      <h1>{t('nav.iptv')}</h1>
      <div class="toolbar">
        <Chooser icon="tag" title={t('iptv.group')} label={lineup.group === undefined ? t('iptv.group') : groupName(lineup.group)} active={lineup.group !== undefined}
          choices={sorted && [{ label: tick(t('library.all'), lineup.group === undefined), active: lineup.group === undefined, action: () => show({ group: undefined }) }]
            .concat(sorted.map((g) => ({ label: tick(`${groupName(g.name)} (${g.count})`, g.name === lineup.group), active: g.name === lineup.group, action: () => show({ group: g.name }) })))} />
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

function Channels(props: { lineup: Lineup; guide: boolean }) {
  const [error, setError] = useState<unknown>(null);
  if (error) return <ErrorView message={errorMessage(error)} onRetry={() => setError(null)} />;
  return <ChannelRows {...props} onError={setError} />;
}

/** The rows around the middle of the view; the others are only a height, so a TV can take thousands and the scrollbar is right from the start. */
function ChannelRows({ lineup, guide, onError }: { lineup: Lineup; guide: boolean; onError: (e: unknown) => void }) {
  const layer = useContext(LayerContext);
  const top = useOnTop();
  const now = useNow();
  const box = useRef<HTMLDivElement>(null);
  const [last, setLast] = useState(() => loadPlace().index); // opened last
  const [at, setAt] = useState(last); // the remote's channel; in a browser the one in the middle of the view
  const [total, setTotal] = useState<number | undefined>(undefined);
  const [pages, setPages] = useState<{ [page: number]: Channel[] }>({});
  const [cols, setCols] = useState(1);
  const [onBar, setOnBar] = useState(false); // the remote is on the scrollbar: up and down turn pages
  const asked = useRef<{ [page: number]: ReturnType<typeof channelPage> }>({}).current;
  const jump = useRef(true); // the first scroll jumps; later moves animate

  const rowHeight = guide ? 128 : 96; // with the gap; keep in sync with ui.css
  const height = box.current ? box.current.clientHeight : 1080;
  const fit = Math.max(1, Math.floor(height / rowHeight));
  const count = total || 0;
  const cur = Math.max(0, Math.min(at, count - 1));
  const row = Math.floor(cur / cols);
  const first = Math.max(0, row - 2 * fit) * cols; // enough for the rows a turned page passes
  const end = Math.min(count, (row + 2 * fit + 1) * cols);
  const from = pageOf(total === undefined ? at : first);
  const to = pageOf(total === undefined ? at : Math.max(first, end - 1));
  const move = (by: number) => setAt(Math.max(0, Math.min(cur + by, count - 1)));
  const open = (i: number) => openChannel(lineup, i, count, guide);

  const { ref, focused, focusKey, focusSelf } = useFocusable({
    focusKey: 'channels',
    focusable: total !== 0,
    onEnterPress: () => (onBar ? setOnBar(false) : count && open(cur)),
    onArrowPress: (dir) => {
      if (dir === 'right') return setOnBar(count > fit), false;
      if (dir === 'left') return onBar ? (setOnBar(false), false) : true;
      if (cur === (dir === 'up' ? 0 : count - 1)) return true; // on to the toolbar
      move((dir === 'up' ? -1 : 1) * (onBar ? fit : 1));
      return false;
    },
    onBlur: () => setOnBar(false),
  });
  useClaimFocus(focusKey, focusSelf);

  const turn = useRef<(by: number, key: string) => boolean>(() => false);
  turn.current = (by, key) => {
    if (__WEB__) {
      if (key.indexOf('Page')) return false; // arrows scroll by themselves
      box.current!.scrollBy({ top: by * height, behavior: 'smooth' });
      return true;
    }
    if (dispatcher.modals()) return false;
    focusSelf();
    move(by * fit);
    return true;
  };
  useEffect(() => onKey((a, e) => (a === 'channel_prev' || a === 'channel_next') && turn.current(a === 'channel_prev' ? -1 : 1, e.key), { layer }), []);

  useEffect(() => () => Object.keys(asked).forEach((n) => asked[+n].abort()), []);
  useEffect(() => {
    const ask = () => {
      for (let n = from; n <= to; n++) {
        if (n in asked) continue;
        asked[n] = channelPage(lineup, n);
        asked[n].then((r) => (setTotal(r.total_results), setPages((p) => ({ ...p, [n]: r.items }))), (e) => {
          delete asked[n];
          if (e.code === 'aborted') return;
          if (total === undefined) onError(e);
          else showToast(errorMessage(e));
        });
      }
    };
    const id = setTimeout(ask, total === undefined ? 0 : 150); // pages passed quickly are not read
    return () => clearTimeout(id);
  }, [from, to]);

  // Back from a channel: the one it ended on.
  useEffect(() => {
    const { index } = loadPlace();
    if (!top || index === last) return;
    setLast(index);
    setAt(index);
  }, [top]);

  const centre = (i: number, instant: boolean) => {
    const el = box.current;
    if (el) scrollToAnimated(el, Math.max(0, (Math.floor(i / cols) + 0.5) * rowHeight - el.clientHeight / 2), instant);
  };
  // A hidden layer of the TV loses its scroll position.
  useLayoutEffect(() => {
    if (!__WEB__ && count && top) centre(cur, jump.current);
    jump.current = !top || !count;
  }, [cur, count, top]);
  useLayoutEffect(() => {
    if (__WEB__ && count) centre(last, true);
  }, [last, count]);
  useLayoutEffect(() => {
    if (__WEB__ && count) centre(cur, true);
  }, [cols]);
  useEffect(() => {
    if (!__WEB__) return;
    const o = new ResizeObserver(() => setCols(Math.max(1, Math.floor(box.current!.clientWidth / 648))));
    o.observe(box.current!);
    return () => o.disconnect();
  }, []);

  const rows = [];
  for (let i = first; i < end; i++) {
    const c = (pages[pageOf(i)] || [])[i - placeOf(pageOf(i), 0)] as Channel | undefined;
    const body = (
      <>
        <span class="channel-number">{c && c.number}</span>
        <span class="channel-icon">{c && c.logo && <img src={c.logo} alt="" loading="lazy" referrerpolicy="no-referrer" onError={(e) => ((e.currentTarget as HTMLElement).style.display = 'none')} />}</span>
        <span class="channel-name">{c ? c.name : '…'}{c && <NowNext channel={c} now={now} />}</span>
        {c && lineup.group === undefined && <span class="channel-group">{c.groups.join(' · ')}</span>}
      </>
    );
    rows.push(__WEB__
      ? <ListItem key={i} cls={i === last ? 'channel last' : 'channel'} onPress={() => open(i)}>{body}</ListItem>
      : <div key={i} class={'list-item channel' + (i !== cur ? '' : focused && !onBar ? ' focused' : ' last')} onClick={onClickNotEnter(() => open(i))}>{body}</div>);
  }
  const thumb = Math.max(5, (fit / count) * 100);
  return (
    <div ref={ref} class={guide ? 'channels-view with-guide' : 'channels-view'}>
      <div ref={box} class="channels" onScroll={__WEB__ ? (e) => setAt(Math.floor((e.currentTarget.scrollTop + height / 2) / rowHeight) * cols) : undefined}>
        <div class="channels-rows" style={`height:${Math.ceil(count / cols) * rowHeight}px;padding-top:${(first / cols) * rowHeight}px` + (__WEB__ ? `;grid-template-columns:repeat(${cols},minmax(0,1fr))` : '')}>{rows}</div>
      </div>
      {!__WEB__ && count > fit && <div class={onBar ? 'channels-bar focused' : 'channels-bar'}><i style={`height:${thumb}%;top:${(cur / (count - 1)) * (100 - thumb)}%`} /></div>}
      {total === undefined && <Spinner />}
      {total === 0 && <p class="empty">{t('browse.empty')}</p>}
    </div>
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
