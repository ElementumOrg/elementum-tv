// Settings > What's new: the changes of this app, and of the Elementum it is connected to.
import { useEffect, useState } from 'preact/hooks';
import { FocusContext, useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import changelog from '../../CHANGELOG.md?raw';
import { errorText, get } from '../api/client';
import { t } from '../i18n';
import { stack } from '../nav/stack';
import { Button } from '../ui/Button';
import { ErrorView } from '../ui/ErrorView';
import { ListItem } from '../ui/ListItem';
import { Spinner } from '../ui/Spinner';
import { parseChangelog, type Release } from './changelog-util';

export const openWhatsNew = () => stack.push(() => <WhatsNew />);

function WhatsNew() {
  const { ref, focusKey, focusSelf } = useFocusable();
  const [elementum, setElementum] = useState(false);
  const [releases, setReleases] = useState<Release[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [retry, setRetry] = useState(0);
  useEffect(focusSelf, []);
  useEffect(() => {
    setError(null);
    if (!elementum) return setReleases(parseChangelog(changelog));
    setReleases(null);
    const req = get('/system/changelog');
    req.then(setReleases, (e) => e.code !== 'aborted' && setError(e));
    return req.abort;
  }, [elementum, retry]);
  return (
    <FocusContext.Provider value={focusKey}>
      <div ref={ref} class="screen whatsnew">
        <h1>{t('whatsnew.title')}</h1>
        <div class="toolbar">
          <Button scroll icon="grid" label={t('whatsnew.app')} active={!elementum} onPress={() => setElementum(false)} />
          <Button scroll icon="torrents" label="Elementum" active={elementum} onPress={() => setElementum(true)} />
        </div>
        {error ? <ErrorView message={errorText(error)} onRetry={() => setRetry(retry + 1)} /> : !releases ? <Spinner /> : releases.map((r) => (
          <section key={r.version}>
            <h2>{r.version}{r.date && <small>{r.date}</small>}</h2>
            {r.changes.map((c, i) => <ListItem key={i}>{c}</ListItem>)}
          </section>
        ))}
      </div>
    </FocusContext.Provider>
  );
}
