// What only the browser offers: Kodi, adding torrents by address or file, and the text search. These are Elementum's Kodi
// routes, outside the JSON API.
import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '../i18n';
import { TAB_ID } from '../settings';
import { showToast } from '../ui/ItemMenu';
import { Dialog } from '../ui/Dialog';
import { TextField } from '../ui/TextField';
import { openFiles } from '../screens/TorrentFiles';

export interface Kodi {
  host: string;
  name: string;
  local: boolean;
}

/** Rejects on a network error or a refusal. */
export async function route(path: string, body?: FormData): Promise<Response> {
  const r = await fetch(path, { method: body ? 'POST' : 'GET', body, headers: { 'X-Elementum-UI-Client': TAB_ID } });
  if (!r.ok) throw new Error(String(r.status));
  return r;
}
const failed = () => showToast(t('error.unknown'));

export const kodis = () => route('/kodis').then((r) => r.json() as Promise<Kodi[]>);
export const kodiName = (k: Kodi) => (k.name ? k.name + ' - ' : '') + k.host + (k.local ? ` (${t('kodi.local')})` : '');

/** The Kodi that gets what this browser starts (the settings buttons too); Elementum reads the cookie. */
export const chosenKodi = () => decodeURIComponent((/(?:^|; )kodi=([^;]*)/.exec(document.cookie) || [])[1] || '');
export const chooseKodi = (host: string) => void (document.cookie = `kodi=${encodeURIComponent(host)}; path=/; max-age=31536000; SameSite=Lax`);

/** Runs `play` for the only Kodi, or for the one picked here. */
export function PlayInKodi({ play, onClose }: { play: (kodi: string) => Promise<unknown>; onClose: () => void }) {
  const [list, setList] = useState<Kodi[] | null>(null);
  const start = (k: Kodi) => (onClose(), void play(encodeURIComponent(k.host)).catch(failed));
  useEffect(() => {
    let gone = false;
    kodis().then((l) => {
      if (gone) return;
      if (l.length > 1) return setList(l);
      if (l.length) return start(l[0]);
      onClose();
      showToast(t('kodi.none'));
    }, () => gone || (onClose(), failed()));
    return () => void (gone = true);
  }, []);
  if (!list) return null;
  return (
    <Dialog title={t('torrents.play_kodi')} cls="menu" onClose={onClose}
      actions={list.map((k) => ({ label: (k.host === chosenKodi() ? '✓ ' : '') + kodiName(k), onPress: () => start(k) }))} />
  );
}

/** Adds a torrent; opens its file list when there are several files to choose from. */
export async function addTorrent(uri: string, file?: File, all?: boolean) {
  try {
    const r = await route('/torrents/add', form(uri, file, all ? 'all' : 'external'));
    const hash = (await r.text()).trim();
    if (/^[0-9a-f]{40}$/i.test(hash)) openFiles(hash.toLowerCase(), '');
    else showToast(t('torrents.added'));
  } catch (_) {
    failed();
  }
}

function form(uri: string, file?: File, flag?: string) {
  const f = new FormData();
  f.append('uri', uri);
  if (file) f.append('file', file);
  if (flag) f.append(flag, '1');
  return f;
}

/** Add a torrent by magnet, address or file, or play it in Kodi without adding it here. */
export function AddTorrent({ onClose }: { onClose: () => void }) {
  const [uri, setUri] = useState('');
  const [play, setPlay] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const file = () => (input.current && input.current.files && input.current.files[0]) || undefined;
  const ready = () => uri.trim() !== '' || !!file();
  const add = (all: boolean) => ready() && (onClose(), void addTorrent(uri.trim(), file(), all));
  return (
    <Dialog title={t('torrents.add')} onClose={onClose} actions={[
      { label: t('torrents.add'), icon: 'add', onPress: () => add(false) },
      { label: t('torrents.add_all'), icon: 'add', onPress: () => add(true) },
      { label: t('torrents.play_kodi'), icon: 'shows', onPress: () => ready() && setPlay(true) },
      { label: t('common.cancel'), icon: 'close', onPress: onClose },
    ]}>
      <TextField label={t('torrents.url')} value={uri} onInput={setUri} onSubmit={() => add(false)} />
      <label class="field"><span>.torrent</span><input ref={input} type="file" accept=".torrent" /></label>
      {play && <PlayInKodi onClose={() => setPlay(false)} play={(kodi) => (onClose(), route('/playuri?kodi=' + kodi, form(uri.trim(), file())))} />}
    </Dialog>
  );
}
