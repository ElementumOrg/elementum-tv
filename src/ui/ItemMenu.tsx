// The item context menu (long-press OK, or the Options button) and the toast that reports its result.
import { useEffect, useRef, useState } from 'preact/hooks';
import { SpatialNavigation } from '@noriginmedia/norigin-spatial-navigation';
import { ApiError, errorText, del, post } from '../api/client';
import { t } from '../i18n';
import { enter, onKey } from '../nav/keys';
import { clientId, dispatcher } from '../uiClient';
import { Dialog } from './Dialog';
import { Icon, type IconName } from './Icon';
import { trackerLinked, trackerName } from '../tracker';
import { bumpOps, getOverride, restoreOverride, setOverride, type ItemState, type Ref } from './item-state';

type Op = 'library_add' | 'library_remove' | 'watchlist_add' | 'watchlist_remove' | 'collection_add' | 'collection_remove' | 'watched' | 'unwatched';
const OP_ICONS: Record<Op, IconName> = {
  library_add: 'library',
  library_remove: 'remove',
  watchlist_add: 'bookmark',
  watchlist_remove: 'remove',
  collection_add: 'collection',
  collection_remove: 'remove',
  watched: 'eye',
  unwatched: 'eye_off',
};
type Flag = 'in_library' | 'in_watchlist' | 'in_collection';
interface Req {
  ref: Ref;
  state: ItemState;
}

let show: (r: Req | null) => void = () => {};
let notify: (msg: string) => void = () => {};

/** The shared toast. */
export const showToast = (msg: string) => notify(msg);

export function openItemMenu(ref: Ref, state: ItemState) {
  // Watched state needs a linked tracker; without one a season or episode has nothing to offer.
  if (!menuOps(ref, state, trackerLinked()).length) return notify(t('tracker.link', { name: trackerName() }));
  show({ ref, state });
}

/** Menu entries for an item: library and lists only for movies and shows; lists and watched only when a tracker is linked. */
export function menuOps(ref: Ref, state: ItemState, linked = true): Op[] {
  const ops: Op[] = [];
  if (ref.kind === 'movie' || ref.kind === 'show') {
    ops.push(state.in_library === true ? 'library_remove' : 'library_add');
    if (linked) {
      // Unknown (null: the tracker isn't synced) offers both.
      if (state.in_watchlist !== true) ops.push('watchlist_add');
      if (state.in_watchlist !== false) ops.push('watchlist_remove');
      if (state.in_collection !== true) ops.push('collection_add');
      if (state.in_collection !== false) ops.push('collection_remove');
    }
  }
  if (linked) ops.push(state.watched === true ? 'unwatched' : 'watched');
  return ops;
}

export function opError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === 'tracker_not_authorized') return t('tracker.link', { name: trackerName() });
    if (e.code === 'tracker_unsupported') return t('tracker.unsupported', { name: trackerName() });
    if (e.code === 'already_in_library') return t('menu.already_in_library');
    if (e.kind === 'network' || e.kind === 'unauthorized') return errorText(e);
  }
  return t('menu.failed');
}

/** Applies the change at once, then asks the server; on failure puts back exactly what was shown and says why. */
export async function runOp(ref: Ref, op: Op) {
  const patch: ItemState = {};
  const [list, verb] = op.split('_');
  if (verb) patch[('in_' + list) as Flag] = verb === 'add';
  else {
    patch.watched = op === 'watched';
    if (ref.total != null) patch.watched_episodes = op === 'watched' ? ref.total : 0;
  }
  const before = getOverride(ref) && { ...getOverride(ref) };
  setOverride(ref, patch);
  const media = ref.kind === 'movie' ? 'movies' : 'shows';
  try {
    if (verb) {
      const url = list === 'watchlist' ? '/tracker/{media}/watchlist/{tmdb_id}' : '/tracker/{media}/collection/{tmdb_id}';
      const path = { media, tmdb_id: ref.tmdb_id } as const;
      // Adding may first ask, for a minute, about an item removed earlier.
      if (op === 'library_add') await post('/library/{media}/{tmdb_id}', { path, query: { client_id: clientId() }, timeout: 90000 });
      else if (op === 'library_remove') await del('/library/{media}/{tmdb_id}', { path });
      else await (verb === 'add' ? post(url, { path, timeout: 30000 }) : del(url, { path, timeout: 30000 }));
    }
    else {
      const body = { tmdb_id: ref.tmdb_id, season: ref.season, episode: ref.episode };
      // 30 s: the tracker is slow; a custom timeout is never resent.
      if (op === 'watched') await post('/watched/{kind}', { path: { kind: ref.kind }, body, timeout: 30000 });
      else await del('/watched/{kind}', { path: { kind: ref.kind }, body, timeout: 30000 });
    }
    bumpOps();
    notify(t('menu.done.' + op));
  } catch (e) {
    restoreOverride(ref, Object.keys(patch), before);
    if (!(e instanceof ApiError && e.code === 'declined')) notify(opError(e)); // the user's own No needs no message
  }
}

/** Mount once (App). Owns the menu and the toast. */
export function ItemMenuHost() {
  const [req, setReq] = useState<Req | null>(null);
  const [toast, setToast] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    show = setReq;
    notify = (m) => {
      setToast(m);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setToast(''), 3500);
    };
    return () => ((show = () => {}), (notify = () => {}));
  }, []);
  return (
    <>
      {req && <Menu req={req} onClose={() => setReq(null)} />}
      {toast && <div class="toast" role="status">{toast}</div>}
    </>
  );
}

function Menu(props: { req: Req; onClose: () => void }) {
  if (!__WEB__) return <TvMenu {...props} />;
  const { req, onClose } = props;
  return (
    <Dialog title={t('menu.title')} cls="menu" onClose={onClose}
      actions={menuOps(req.ref, req.state, trackerLinked()).map((op) => ({ label: t('menu.' + op), icon: OP_ICONS[op], onPress: () => (onClose(), void runOp(req.ref, op)) }))} />
  );
}

/**
 * Own cursor and keys, norigin paused, so focus never leaves the poster (nothing to restore). Enter counts only as a fresh
 * press (not a repeat, >300 ms after the previous key-down), so the press that opened the menu, its repeats and its key-up can't pick an entry.
 */
function TvMenu({ req, onClose }: { req: Req; onClose: () => void }) {
  const ops = menuOps(req.ref, req.state, trackerLinked());
  const [cur, setCur] = useState(0);
  const live = useRef({ cur, ops, req, onClose });
  live.current = { cur, ops, req, onClose };
  useEffect(() => {
    SpatialNavigation.pause();
    dispatcher.modal(1);
    const off = onKey((a, e) => {
      const s = live.current;
      if (a === 'back') s.onClose();
      else if (a === 'up' || a === 'down') setCur(Math.max(0, Math.min(s.ops.length - 1, s.cur + (a === 'up' ? -1 : 1))));
      else if (a === 'enter' && enter.fresh && !e.repeat) (s.onClose(), void runOp(s.req.ref, s.ops[s.cur]));
      return true;
    }, { global: true });
    return () => {
      off();
      dispatcher.modal(-1);
      SpatialNavigation.resume();
    };
  }, []);
  return (
    <div class="dialog-backdrop clear">
      <div class="dialog menu">
        <h2>{t('menu.title')}</h2>
        {ops.map((op, i) => (
          <div key={op} class={i === cur ? 'btn focused' : 'btn'}><Icon name={OP_ICONS[op]} />{t('menu.' + op)}</div>
        ))}
      </div>
    </div>
  );
}
