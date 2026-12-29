// Settings > Storage: the disk, and what is left in the download folder by torrents that are gone, as Kodi's "Clean up
// leftover files" has it.
import { useEffect, useState } from 'preact/hooks';
import { t } from '../i18n';
import { useOnTop } from '../nav/focus';
import { stack } from '../nav/stack';
import { formatBytes } from '../screens/torrents-util';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { ErrorView } from '../ui/ErrorView';
import { showToast } from '../ui/ItemMenu';
import { ListItem } from '../ui/ListItem';
import { Spinner } from '../ui/Spinner';
import { route } from './daemon';

interface Leftover {
  name: string;
  path: string;
  dir: boolean;
  size: number;
}
interface Data {
  items: Leftover[];
  disk?: { total: number; used: number; free: number };
  downloads?: number;
  leftovers?: number;
}

export const openStorage = () => open('.');
const open = (path: string) => stack.push(() => <Storage path={path} />);

const errorOf = (e: unknown) => {
  const status = e instanceof Error ? e.message : '';
  return t(status === '503' ? 'storage.loading' : status === '404' ? 'storage.no_folder' : 'error.unknown');
};

const MEDIA = /\.(mkv|mp4|m4v|webm|mov|avi|ts|m2ts|mpe?g|wmv|flv|mp3|flac|m4a|ogg|opus|wav)$/i;

/** The browser's own player: what it can't play is offered as a download. */
function Playing({ file, onClose }: { file: Leftover; onClose: () => void }) {
  const [failed, setFailed] = useState(false);
  const url = '/cmd/leftovers/files/' + file.path.split('/').map(encodeURIComponent).join('/');
  return (
    <Dialog title={file.name} cls="leftover" onClose={onClose} actions={[{ label: t('common.close'), icon: 'close', onPress: onClose }]}>
      {failed ? <p class="ui-msg">{t('storage.cant_play')} <a href={url} download={file.name}>{t('streams.download')}</a></p>
        : <video src={url} controls autoplay onError={() => setFailed(true)} />}
    </Dialog>
  );
}

function Storage({ path }: { path: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [reload, setReload] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [asking, setAsking] = useState(false);
  const [playing, setPlaying] = useState<Leftover | null>(null);
  const [busy, setBusy] = useState(false);
  const top = useOnTop(); // back from a folder: show what was deleted there
  useEffect(() => {
    if (!top) return;
    let gone = false;
    setError(null);
    route('/cmd/leftovers/list?path=' + encodeURIComponent(path)).then((r) => r.json()).then((d) => gone || setData(d), (e) => gone || setError(e));
    return () => void (gone = true);
  }, [reload, top]);

  if (error) return <ErrorView message={errorOf(error)} onRetry={() => setReload((n) => n + 1)} />;
  if (!data) return <Spinner />;
  const { items, disk } = data;
  const chosen = items.filter((x) => picked.indexOf(x.path) >= 0);
  const size = formatBytes(chosen.reduce((n, x) => n + x.size, 0));
  const pick = (p: string) => setPicked((l) => (l.indexOf(p) < 0 ? l.concat(p) : l.filter((x) => x !== p)));
  const remove = async () => {
    setAsking(false);
    setBusy(true);
    for (const x of chosen) {
      const form = new FormData();
      form.append('path', x.path);
      try {
        await route('/cmd/leftovers/delete', form);
      } catch (_) {
        showToast(t('storage.failed', { name: x.name }));
      }
    }
    setPicked([]);
    setBusy(false);
    setReload((n) => n + 1);
  };
  return (
    <div class="screen torrents">
      <h1>{path === '.' ? t('storage.title') : path}</h1>
      {disk && <p class="note">{t('storage.disk', { total: formatBytes(disk.total), used: formatBytes(disk.used), free: formatBytes(disk.free) })}</p>}
      {data.downloads !== undefined && <p class="note">{t('storage.downloads', { size: formatBytes(data.downloads), leftovers: formatBytes(data.leftovers || 0) })}</p>}
      {!items.length ? <p class="empty">{t('storage.empty')}</p> : (
        <>
          <p class="note">{t('storage.hint')}</p>
          <div class="toolbar sticky">
            <Button icon="select" label={t('torrents.selected', { n: chosen.length })} onPress={() => setPicked(chosen.length < items.length ? items.map((x) => x.path) : [])} />
            <Button icon="remove" label={busy ? t('storage.deleting') : `${t('storage.delete')} (${size})`} onPress={() => chosen.length && !busy && setAsking(true)} />
          </div>
        </>
      )}
      {items.map((x) => (
        <ListItem key={x.path} cls="setting" onPress={() => pick(x.path)}>
          <span class="setting-label file">
            {picked.indexOf(x.path) < 0 ? '☐ ' : '☑ '}
            {x.dir ? <button type="button" class="torrent-item" onClick={() => open(x.path)}>{x.name + '/'}</button>
              : MEDIA.test(x.name) ? <button type="button" class="torrent-item" onClick={() => setPlaying(x)}>{'▶ ' + x.name}</button> : x.name}
          </span>
          <span class="setting-value">{formatBytes(x.size)}</span>
        </ListItem>
      ))}
      <div class="screen-end" />
      {playing && <Playing file={playing} onClose={() => setPlaying(null)} />}
      {asking && (
        <Dialog title={t('storage.confirm', { size })} onClose={() => setAsking(false)} actions={[
          { label: t('common.cancel'), icon: 'close', onPress: () => setAsking(false) }, // first: the safe choice gets the focus
          { label: t('storage.delete'), icon: 'remove', onPress: () => void remove() },
        ]}>
          <p class="ui-msg">{chosen.slice(0, 5).map((x) => x.name).join('\n') + (chosen.length > 5 ? '\n…' : '')}</p>
        </Dialog>
      )}
    </div>
  );
}
