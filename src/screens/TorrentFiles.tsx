import { useEffect, useState } from 'preact/hooks';
import { FocusContext, useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { errorText, get, put } from '../api/client';
import type { components } from '../api/schema';
import { t } from '../i18n';
import { useClaimFocus } from '../nav/focus';
import { stack } from '../nav/stack';
import { ErrorView } from '../ui/ErrorView';
import { showToast } from '../ui/ItemMenu';
import { ListItem } from '../ui/ListItem';
import { Spinner } from '../ui/Spinner';
import { PieceMap } from '../web/PieceMap';
import { formatBytes } from './torrents-util';

type Files = components['schemas']['TorrentFiles'];

export const openFiles = (hash: string, name: string) => stack.push(() => <TorrentFiles hash={hash} name={name} />);

/** The files of a torrent; a press starts or stops the download of one. */
function TorrentFiles({ hash, name }: { hash: string; name: string }) {
  const [data, setData] = useState<Files | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    setError(null);
    const req = get('/torrents/{info_hash}/files', { path: { info_hash: hash } });
    req.then(setData, (e) => e.code !== 'aborted' && setError(e));
    return req.abort;
  }, [reload]);
  if (error) return <ErrorView message={errorText(error)} onRetry={() => setReload((n) => n + 1)} />;
  if (!data) return <Spinner />;
  return <List hash={hash} name={name} data={data} />;
}

// Separate so the focus claim runs once the list (not the spinner) is mounted.
function List({ hash, name, data }: { hash: string; name: string; data: Files }) {
  const box = useFocusable();
  useClaimFocus(box.focusKey, box.focusSelf);
  // Kept here, not reloaded: Elementum's list lags behind a switch for a moment.
  const [on, setOn] = useState<{ [index: number]: boolean }>({});
  const set = (index: number, download: boolean) => setOn((o) => ({ ...o, [index]: download }));
  const toggle = (index: number, download: boolean) => {
    set(index, download);
    put('/torrents/{info_hash}/files/{index}', { path: { info_hash: hash, index }, body: { download } }).catch((e) => (set(index, !download), showToast(errorText(e))));
  };
  return (
    <FocusContext.Provider value={box.focusKey}>
      <div ref={box.ref} class="screen torrents">
        <h1>{name || t('streams.select_files')}</h1>
        {!data.switchable && <p class="note">{t('torrents.memory')}</p>}
        {!data.files.length && <p class="empty">{t('browse.empty')}</p>}
        {data.files.map((f) => {
          const download = f.index in on ? on[f.index] : f.download;
          return (
            <ListItem key={f.index} cls="setting" onPress={data.switchable ? () => toggle(f.index, !download) : undefined}>
              <span class="setting-label file">{(download ? '☑ ' : '☐ ') + f.path}</span>
              <span class="setting-value">{formatBytes(f.size_bytes)}</span>
            </ListItem>
          );
        })}
        {__WEB__ && <PieceMap hash={hash} />}
        <div class="screen-end" />
      </div>
    </FocusContext.Provider>
  );
}
