import './polyfills';
import { render, type ComponentChild } from 'preact';
import { memo } from 'preact/compat';
import { useEffect, useRef, useState } from 'preact/hooks';
import { FocusContext, GetBoundingClientRectAdapter, init, useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import './base.css';
import './ui/ui.css';
import { initKeys, onKey } from './nav/keys';
import { LayerContext, layerKey, stack, type Entry } from './nav/stack';
import { currentTab, setTab, useTab } from './nav/tab';
import { Sidebar, type Tab } from './ui/Sidebar';
import { ExitDialog } from './ui/Dialog';
import { Button } from './ui/Button';
import { ErrorView } from './ui/ErrorView';
import { Spinner } from './ui/Spinner';
import { applyServerLanguage, initLanguage, language, languageChoice, onLanguageChange, serverLanguage, t } from './i18n';
import { ApiError, errorText, get, put, tooOldText } from './api/client';
import { tooOld } from './api/version';
import { markBooted, openSetup, setupIsOpen, WaitingDialog } from './connection';
import { loadServer } from './settings';
import { Iptv } from './screens/Iptv';
import { Settings } from './screens/Settings';
import { Home } from './screens/Home';
import { Library, MediaTab, Tracker } from './screens/Browse';
import { applyServerTheme, initTheme, onThemeChange, theme, themeChoice } from './theme';
import { onTrackerChange, setTracker, trackerName } from './tracker';
import { ItemMenuHost, showToast } from './ui/ItemMenu';
import { UiHost } from './ui/UiHost';
import { setToastSink, startUi } from './uiClient';
import { Search } from './screens/Search';
import { Torrents } from './screens/Torrents';
import { initHistory, openTab } from './web/history';

// getBoundingClientRect so positions include the Row/Grid track transforms; throttle keeps held keys smooth on old TVs.
init({ layoutAdapter: GetBoundingClientRectAdapter, throttle: 80, throttleKeypresses: true });
initKeys();
if (__WEB__) document.documentElement.className = 'web';
initTheme();
setToastSink(showToast);

/**
 * One stack entry. Lower entries stay mounted but hidden, so their state and focus keys survive a push.
 * (A browser keeps the scroll position only of what is laid out, so there `visibility` hides them.)
 * `lang` is unused here: a new value makes memo re-render the whole layer after a switch of language, tracker or theme.
 */
const Layer = memo(function Layer({ entry, visible, pushed }: { entry: Entry; visible: boolean; pushed: boolean; lang: string }) {
  const { ref, focusKey, focusSelf } = useFocusable({
    focusKey: layerKey(entry.id),
    isFocusBoundary: true,
    preferredChildFocusKey: 'content',
  });
  useEffect(() => focusSelf(), []);
  return (
    <LayerContext.Provider value={entry.id}>
      <FocusContext.Provider value={focusKey}>
        <div ref={ref} class="layer" style={visible ? '' : __WEB__ ? 'visibility:hidden' : 'display:none'}>
          {__WEB__ && pushed && <div class="back-bar"><Button icon="back" label={t('common.back')} onPress={() => history.back()} /></div>}
          {entry.view()}
        </div>
      </FocusContext.Provider>
    </LayerContext.Provider>
  );
});

const screens: Record<Tab, () => ComponentChild> = {
  home: () => <Home />,
  movies: () => <MediaTab key="movies" media="movies" />,
  shows: () => <MediaTab key="shows" media="shows" />,
  library: () => <Library />,
  iptv: () => <Iptv />,
  torrents: () => <Torrents />,
  tracker_movies: () => <Tracker key="movies" media="movies" />,
  tracker_shows: () => <Tracker key="shows" media="shows" />,
  search: () => <Search />,
  settings: () => <Settings />,
};

/** Root screen: sidebar + the current tab. Owns Back for every layer (global): pop, else go to Home, else ask to exit. */
function Root() {
  const tab = useTab();
  const [exitOpen, setExitOpen] = useState(false);
  const content = useFocusable({ focusKey: 'content', preferredChildFocusKey: 'channels' });

  useEffect(
    () =>
      // web/history.ts does this for a browser's Back
      __WEB__ ? undefined : onKey((action) => {
        if (action !== 'back') return false;
        if (stack.pop()) return true;
        // Focus inside the old tab is lost on unmount; norigin then restores it to the new tab's content.
        if (currentTab() !== 'home') setTab('home');
        else setExitOpen(true);
        return true;
      }, { global: true }),
    [],
  );

  return (
    <div class="root">
      {!__WEB__ && <Sidebar current={tab} onSelect={setTab} />}
      <FocusContext.Provider value={content.focusKey}>
        <div ref={content.ref} class="content">
          {screens[tab]()}
        </div>
      </FocusContext.Provider>
      {exitOpen && <ExitDialog onClose={() => setExitOpen(false)} />}
    </div>
  );
}

/**
 * First screen: connects (Setup on first run or 401; network errors wait in the client's waiting dialog),
 * then replaces itself with Root.
 */
function Boot() {
  const [error, setError] = useState<unknown>(null);
  const [old, setOld] = useState(''); // Elementum's version, when it is too old
  const start = () => {
    markBooted();
    startUi();
    stack.replace(() => <Root />);
    if (__WEB__) initHistory();
  };
  const connect = async () => {
    setError(null);
    setOld('');
    for (;;) {
      if (!__WEB__ && !loadServer().ip) {
        await openSetup();
        continue;
      }
      try {
        const info = await get('/system/info');
        setTracker(info.tracker);
        applyServerLanguage(info.app_language);
        applyServerTheme(info.app_theme);
        // A choice made before Elementum kept it becomes the one for all apps.
        if (!info.app_language && languageChoice()) put('/system/language', { body: { language: serverLanguage(languageChoice()) }, quiet: true }).catch(() => {});
        // The server came up while Setup is open: let the user finish there, then connect with what was saved.
        if (!setupIsOpen()) return tooOld(info.version) ? setOld(info.version) : start();
        await openSetup();
      } catch (e) {
        // The client already opened Setup on 401; openSetup returns that one.
        if (!__WEB__ && e instanceof ApiError && e.kind === 'unauthorized') await openSetup();
        else return setError(e);
      }
    }
  };
  useEffect(() => void connect(), []);
  if (!error && !old) return <Spinner />;
  // Before 0.1.120 there was no /api at all.
  const message = old || (error instanceof ApiError && error.status === 404) ? tooOldText(old || '< 0.1.120') : errorText(error);
  return (
    <ErrorView message={message} onRetry={connect}>
      {old && <Button icon="forward" label={t('common.continue')} onPress={start} />}
      {!__WEB__ && <Button icon="link" label={t('waiting.change_server')} onPress={() => void openSetup().then(connect)} />}
    </ErrorView>
  );
}

function App() {
  const [, rerender] = useState(0);
  useEffect(() => {
    const update = () => rerender((n) => n + 1);
    const offs = [stack.subscribe(update), onLanguageChange(update)];
    onTrackerChange(update);
    onThemeChange(update);
    update(); // children's effects (Boot pushing Setup) ran before this subscription
    return () => offs.forEach((off) => off());
  }, []);
  const tab = useTab();
  const entries = stack.entries;
  const layers = entries.map((e, i) => <Layer key={e.id} entry={e} visible={i === entries.length - 1} pushed={i > 0} lang={language() + trackerName() + themeChoice() + theme()} />);
  return (
    <>
      {__WEB__ ? <><Sidebar current={tab} onSelect={openTab} /><main class="layers">{layers}</main></> : layers}
      <ItemMenuHost />
      <UiHost />
      <WaitingDialog />
    </>
  );
}

void initLanguage().then(() => {
  stack.push(() => <Boot />);
  render(<App />, document.getElementById('app')!);
});
