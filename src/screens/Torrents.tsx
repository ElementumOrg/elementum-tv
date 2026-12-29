import { useEffect, useRef, useState } from 'preact/hooks';
import { FocusContext, doesFocusableExist, getCurrentFocusKey, setFocus, useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { ApiError, del, errorText, get, post } from '../api/client';
import { t } from '../i18n';
import { useOnTop } from '../nav/focus';
import { Dialog } from '../ui/Dialog';
import { ErrorView } from '../ui/ErrorView';
import { showToast } from '../ui/ItemMenu';
import { ListItem } from '../ui/ListItem';
import { tick } from '../ui/Paged';
import { Spinner } from '../ui/Spinner';
import { AddTorrent, PlayInKodi, route } from '../web/daemon';
import { openHistory } from '../web/TorrentHistory';
import { Button } from '../ui/Button';
import { Chooser } from './Browse';
import { openDetails } from './Details';
import { openAssign } from './Assign';
import { itemOf, useAssigned } from './assigned';
import { metaLine } from './meta';
import { openFiles } from './TorrentFiles';
import {
  applyOverlay, assignedTitle, createPoller, facts, neighbour, pruneOverlay, removeActions, SORTS, sortTorrents, stateLabel, statsLine, totalsLine,
  type Overlay, type Sort, type Torrent,
} from './torrents-util';

const rowKey = (hash: string) => 'torrent-' + hash;
let chosenSort: Sort = 'added'; // for the session

export function Torrents() {
  const [list, setList] = useState<Torrent[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [overlay, setOverlay] = useState<Overlay>({});
  const [sel, setSel] = useState<string | null>(null); // the torrent whose dialog is open
  const [removing, setRemoving] = useState<string[] | null>(null); // the torrents the remove dialog asks about
  const [picked, setPicked] = useState<string[] | null>(null); // null: a press opens the dialog instead of picking
  const [sort, setSort] = useState(chosenSort);
  const [adding, setAdding] = useState(false);
  const [inKodi, setInKodi] = useState<string | null>(null);
  const top = useOnTop();
  const poller = useRef(createPoller(() =>
    get('/torrents', { quiet: true }).then(
      (l) => (setList(l), setError(null), setOverlay((o) => pruneOverlay(l, o))),
      (e) => setError(e), // quiet: no waiting dialog; the next poll retries
    ),
  )).current;
  const live = useRef(false); // mounted and on top: only then may anything start the poller
  live.current = top;
  useEffect(() => {
    if (top) poller.start();
    return () => ((live.current = false), poller.stop());
  }, [top]);

  const shown = list && sortTorrents(applyOverlay(list, overlay), sort);
  const byHash = (hashes: string[]) => (shown || []).filter((x) => hashes.indexOf(x.info_hash) >= 0);
  const cur = sel && byHash([sel])[0];
  const assigned = useAssigned(shown || []);
  const curInfo = cur ? assigned(cur) : undefined;
  const openAssigned = (x: Torrent) => openDetails({ ...itemOf(x)!, title: (assigned(x) || { title: x.name }).title });
  const close = () => setSel(null);
  // A removed row takes the focus with it: land on its neighbour (next, else previous), or on the sidebar when none is left.
  const hashes = shown ? shown.map((x) => x.info_hash) : null;
  // The list first, not the toolbar above it.
  const box = useFocusable({ focusKey: 'torrents-list', preferredChildFocusKey: hashes && hashes.length ? rowKey(hashes[0]) : undefined });
  const before = useRef<string[] | null>(hashes);
  useEffect(() => {
    const was = before.current;
    before.current = hashes;
    if (!was || !hashes || hashes.length >= was.length) return;
    const next = neighbour(was, hashes);
    setTimeout(() => doesFocusableExist(getCurrentFocusKey()) || void setFocus(next ? rowKey(next) : hashes.length ? box.focusKey : 'sidebar'), 50);
  }, [hashes && hashes.join()]);
  useEffect(() => {
    if (sel && shown && !cur) setSel(null); // the torrent is gone
  }, [!!cur]);

  /** Shows `patch` at once; the overlay goes when the server's list agrees (or after 10 s), or on failure (back to the server's state, and the user told). */
  const act = async (x: Torrent, patch: Partial<Torrent> | null, send: () => Promise<unknown>) => {
    const h = x.info_hash;
    const drop = () => setOverlay((o) => {
      if (o[h] !== patch) return o; // a newer action owns it now
      const n = { ...o };
      delete n[h];
      return n;
    });
    setOverlay((o) => ({ ...o, [h]: patch }));
    try {
      await send();
      setTimeout(drop, 10000);
    } catch (e) {
      drop();
      showToast(e instanceof ApiError && e.kind === 'network' ? errorText(e) : t('torrents.failed'));
    }
    if (live.current) poller.start();
  };
  const path = (x: Torrent) => ({ info_hash: x.info_hash });
  const setPaused = (x: Torrent, paused: boolean) =>
    !paused
      ? act(x, { paused: false, state: x.progress >= 1 ? 'seeding' : 'downloading' }, () => post('/torrents/{info_hash}/resume', { path: path(x) }))
      : act(x, { paused: true, state: 'paused' }, () => post('/torrents/{info_hash}/pause', { path: path(x) }));
  const remove = (x: Torrent, deleteFiles: boolean) =>
    act(x, null, () => del('/torrents/{info_hash}', { path: path(x), query: { delete_files: deleteFiles } }));
  const recheck = (x: Torrent) => act(x, { state: 'checking' }, () => post('/torrents/{info_hash}/recheck', { path: path(x) }));
  const all = (paused: boolean) =>
    void post(paused ? '/torrents/pause' : '/torrents/resume').then(() => live.current && poller.start(), () => showToast(t('torrents.failed')));
  const pick = (h: string) => setPicked((p) => p && (p.indexOf(h) < 0 ? p.concat(h) : p.filter((x) => x !== h)));
  // The torrents still there: one may be gone since it was picked.
  const chosen = picked ? byHash(picked) : [];
  const forChosen = (f: (x: Torrent) => unknown) => (chosen.forEach(f), setPicked(null));

  if (!list) return error ? <ErrorView message={errorText(error)} onRetry={() => poller.start()} /> : <Spinner />;
  return (
    <FocusContext.Provider value={box.focusKey}>
    <div ref={box.ref} class="screen torrents">
      <h1>{t('nav.torrents')}</h1>
      <p class="note">{totalsLine(shown!)}</p>
      {picked ? (
        <div class="toolbar sticky">
          <Button scroll icon="select" label={t('torrents.selected', { n: chosen.length })} onPress={() => setPicked(chosen.length < shown!.length ? hashes! : [])} />
          <Button scroll icon="play" label={t('torrents.resume')} onPress={() => forChosen((x) => setPaused(x, false))} />
          <Button scroll icon="pause" label={t('torrents.pause')} onPress={() => forChosen((x) => setPaused(x, true))} />
          <Button scroll icon="remove" label={t('torrents.remove')} onPress={() => chosen.length && setRemoving(chosen.map((x) => x.info_hash))} />
          <Button scroll icon="close" label={t('common.cancel')} onPress={() => setPicked(null)} />
        </div>
      ) : (
        <div class="toolbar sticky">
          {__WEB__ && <Button icon="add" label={t('torrents.add')} onPress={() => setAdding(true)} />}
          <Button scroll icon="play" label={t('torrents.resume_all')} onPress={() => all(false)} />
          <Button scroll icon="pause" label={t('torrents.pause_all')} onPress={() => all(true)} />
          <Button scroll icon="select" label={t('torrents.select')} onPress={() => setPicked([])} />
          <Chooser label={t('torrents.sort')} icon="sort"
            choices={SORTS.map((s) => ({ label: tick(t('torrents.sort.' + s), s === sort), action: () => setSort((chosenSort = s)) }))} />
          {__WEB__ && <Button icon="clock" label={t('history.title')} onPress={openHistory} />}
        </div>
      )}
      {shown!.length === 0 && <p class="empty">{t('torrents.empty')}</p>}
      {shown!.map((x) => {
        const info = assigned(x);
        return (
          <ListItem key={x.info_hash} focusKey={rowKey(x.info_hash)} cls="torrent" onPress={() => (picked ? pick(x.info_hash) : setSel(x.info_hash))}>
            {info && info.poster && <img class="torrent-poster" src={info.poster} alt="" />}
            <div class="torrent-main">
              {info && (__WEB__ && !picked
                ? <button type="button" class="torrent-item" onClick={() => openAssigned(x)}>{assignedTitle(x, info)}</button>
                : <div class="torrent-item">{assignedTitle(x, info)}</div>)}
              <div class="torrent-name">{(picked ? (picked.indexOf(x.info_hash) < 0 ? '☐ ' : '☑ ') : '') + x.name}</div>
              <div class="torrent-state">
                {x.has_player && <span class="torrent-playing">{t('torrents.playing')}</span>}
                {stateLabel(x)}
              </div>
              <div class="torrent-bar"><div style={`width:${Math.round(Math.min(1, x.progress) * 100)}%`} /></div>
              <div class="torrent-stats">{statsLine(x)}</div>
            </div>
          </ListItem>
        );
      })}
      <div class="screen-end" />
    </div>
      {cur && (
        <Dialog title={cur.name} onClose={close} actions={[
          { label: t(cur.paused ? 'torrents.resume' : 'torrents.pause'), icon: cur.paused ? 'play' : 'pause', onPress: () => (close(), void setPaused(cur, !cur.paused)) },
          ...(__WEB__ ? [{ label: t('torrents.play_kodi'), icon: 'shows' as const, onPress: () => (close(), setInKodi(cur.info_hash)) }] : []),
          { label: t('torrents.files'), icon: 'files', onPress: () => (close(), openFiles(cur.info_hash, cur.name)) },
          { label: t('torrents.recheck'), icon: 'retry', onPress: () => (close(), void recheck(cur)) },
          { label: t('torrents.assign'), icon: 'link', onPress: () => (close(), openAssign(cur)) },
          { label: t('torrents.remove'), icon: 'remove', onPress: () => (close(), setRemoving([cur.info_hash])) },
          ...(cur.tmdb_id ? [{ label: t('torrents.open_details'), icon: 'info' as const, onPress: () => (close(), openAssigned(cur)) }] : []),
          { label: t('common.close'), icon: 'close', onPress: close },
        ]}>
          {curInfo && (
            <div class="torrent-about">
              {curInfo.poster && <img class="torrent-poster" src={curInfo.poster} alt="" />}
              <div>
                <b>{assignedTitle(cur, curInfo)}</b>
                <p>{metaLine(curInfo)}</p>
                <p class="torrent-overview">{curInfo.overview}</p>
              </div>
            </div>
          )}
          <table class="facts"><tbody>{facts(cur).map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody></table>
        </Dialog>
      )}
      {removing && (
        <Dialog title={t(removing.length > 1 ? 'torrents.remove_selected' : 'torrents.remove_title', { n: removing.length })} onClose={() => setRemoving(null)}
          actions={removeActions((files) => (byHash(removing).forEach((x) => void remove(x, files)), setRemoving(null), setPicked(null)), () => setRemoving(null))}>
          <p class="ui-msg">{byHash(removing).slice(0, 5).map((x) => x.name).join('\n') + (removing.length > 5 ? '\n…' : '')}</p>
        </Dialog>
      )}
      {__WEB__ && adding && <AddTorrent onClose={() => setAdding(false)} />}
      {__WEB__ && inKodi && <PlayInKodi onClose={() => setInKodi(null)} play={(kodi) => route(`/playuri?resume=${inKodi}&kodi=${kodi}`)} />}
    </FocusContext.Provider>
  );
}
