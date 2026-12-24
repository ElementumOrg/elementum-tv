// Search > Torrents: the providers' answer to a free text, as Kodi's "Search" has it.
import { useEffect, useState } from 'preact/hooks';
import { t } from '../i18n';
import { Dialog } from '../ui/Dialog';
import { ErrorView } from '../ui/ErrorView';
import { ListItem } from '../ui/ListItem';
import { Spinner } from '../ui/Spinner';
import { addTorrent, PlayInKodi, route } from './daemon';
import { plainLabel, torrentLink } from './kodi-label';

interface Found {
  title: string;
  info: string;
  uri: string;
  query: string;
}

/** Give it a new `key` for each search. */
export function TorrentSearch({ q }: { q: string }) {
  const [list, setList] = useState<Found[] | null>(null);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  const [open, setOpen] = useState<Found | null>(null);
  const [play, setPlay] = useState<Found | null>(null);
  useEffect(() => {
    let gone = false;
    setError(false);
    route('/search?q=' + encodeURIComponent(q))
      .then((r) => r.text())
      .then((text) => {
        // The answer is empty when Elementum did something else than list torrents.
        const items: { label: string; label2?: string; path: string; info?: { tagline?: string } }[] = (text && JSON.parse(text).items) || [];
        const found: Found[] = [];
        for (const i of items) {
          const link = torrentLink(i.path);
          if (link) found.push({ title: plainLabel(i.label), info: [plainLabel(i.label2), plainLabel(i.info && i.info.tagline)].filter(Boolean).join(' · '), ...link });
        }
        if (!gone) setList(found);
      })
      .catch(() => gone || setError(true));
    return () => void (gone = true);
  }, [reload]);

  if (error) return <ErrorView message={t('error.unknown')} onRetry={() => setReload((n) => n + 1)} />;
  if (!list) return <Spinner />;
  if (!list.length) return <p class="empty">{t('search.none', { q })}</p>;
  const close = () => setOpen(null);
  return (
    <>
      {list.map((x, i) => (
        <ListItem key={i} cls="stream" onPress={() => setOpen(x)}>
          <div class="stream-name">{x.title}</div>
          <div class="torrent-stats">{x.info}</div>
        </ListItem>
      ))}
      {open && (
        <Dialog title={open.title} cls="menu" onClose={close} actions={[
          { label: t('streams.download'), icon: 'torrents', onPress: () => (close(), void addTorrent(open.uri)) },
          { label: t('torrents.play_kodi'), icon: 'shows', onPress: () => (close(), setPlay(open)) },
          { label: t('common.cancel'), icon: 'close', onPress: close },
        ]} />
      )}
      {play && <PlayInKodi onClose={() => setPlay(null)} play={(kodi) => route(`/play?${play.query}&external=1&kodi=${kodi}`)} />}
    </>
  );
}
