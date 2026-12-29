// Torrents > Torrents history: what was played before, to add or play it again, as Kodi has it.
import { useEffect, useState } from 'preact/hooks';
import { apiLang, t } from '../i18n';
import { stack } from '../nav/stack';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { ErrorView } from '../ui/ErrorView';
import { showToast } from '../ui/ItemMenu';
import { ListItem } from '../ui/ListItem';
import { Spinner } from '../ui/Spinner';
import { addTorrent, PlayInKodi, route } from './daemon';

interface Entry {
  info_hash: string;
  name: string;
  added_at: number;
}

export const openHistory = () => stack.push(() => <TorrentHistory />);

const failed = () => showToast(t('error.unknown'));
const uriOf = (x: Entry) => route('/history/uri?infohash=' + x.info_hash).then((r) => r.text());

function TorrentHistory() {
  const [data, setData] = useState<{ enabled: boolean; items: Entry[] } | null>(null);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  const [open, setOpen] = useState<Entry | null>(null);
  const [play, setPlay] = useState<Entry | null>(null);
  const [clearing, setClearing] = useState(false);
  const again = () => setReload((n) => n + 1);
  useEffect(() => {
    let gone = false;
    setError(false);
    route('/history/list').then((r) => r.json()).then((d) => gone || setData(d), () => gone || setError(true));
    return () => void (gone = true);
  }, [reload]);

  if (error) return <ErrorView message={t('error.unknown')} onRetry={again} />;
  if (!data) return <Spinner />;
  const close = () => setOpen(null);
  return (
    <div class="screen torrents">
      <h1>{t('history.title')}</h1>
      {!data.enabled && <p class="note">{t('history.off')}</p>}
      {!data.items.length ? <p class="empty">{t('browse.empty')}</p> : (
        <div class="toolbar sticky"><Button icon="remove" label={t('history.clear')} onPress={() => setClearing(true)} /></div>
      )}
      {data.items.map((x) => (
        <ListItem key={x.info_hash} cls="setting" onPress={() => setOpen(x)}>
          <span class="setting-label file">{x.name || x.info_hash}</span>
          <span class="setting-value">{new Date(x.added_at * 1000).toLocaleString(apiLang(), { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
        </ListItem>
      ))}
      <div class="screen-end" />
      {open && (
        <Dialog title={open.name || open.info_hash} cls="menu" onClose={close} actions={[
          { label: t('streams.download'), icon: 'torrents', onPress: () => (close(), void uriOf(open).then((uri) => addTorrent(uri), failed)) },
          { label: t('torrents.play_kodi'), icon: 'shows', onPress: () => (close(), setPlay(open)) },
          { label: t('history.remove'), icon: 'remove', onPress: () => (close(), void route('/history/remove?infohash=' + open.info_hash).then(again, failed)) },
          { label: t('common.cancel'), icon: 'close', onPress: close },
        ]} />
      )}
      {play && <PlayInKodi onClose={() => setPlay(null)} play={(kodi) => uriOf(play).then((uri) => route(`/playuri?uri=${encodeURIComponent(uri)}&kodi=${kodi}`))} />}
      {clearing && (
        <Dialog title={t('history.confirm')} onClose={() => setClearing(false)} actions={[
          { label: t('common.cancel'), icon: 'close', onPress: () => setClearing(false) }, // first: the safe choice gets the focus
          { label: t('history.clear'), icon: 'remove', onPress: () => (setClearing(false), void route('/history/clear').then(again, failed)) },
        ]} />
      )}
    </div>
  );
}
