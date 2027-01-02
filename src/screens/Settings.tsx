import { useEffect, useState } from 'preact/hooks';
import { errorText, tooOldText, get, put } from '../api/client';
import { tooOld } from '../api/version';
import { openSetup } from '../connection';
import { setTheme, theme, themeChoice, THEMES, type Theme } from '../theme';
import { setTracker } from '../tracker';
import { isAndroid } from '../player';
import { send } from '../player/android';
import { loadServer } from '../settings';
import { apiLang, LANGUAGES, language, languageChoice, serverLanguage, setLanguage, t } from '../i18n';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { showToast } from '../ui/ItemMenu';
import { LinkTracker } from '../ui/LinkTracker';
import { tick } from '../ui/Paged';
import { KodiRow } from '../web/KodiRow';
import { openStorage } from '../web/Storage';
import { Support } from '../web/Support';
import { openElementumSettings } from './ElementumSettings';
import type { Setting } from './elementum-settings-util';
import { openKeyTest } from './KeyTest';
import { LogUpload } from './LogUpload';
import { openSearchSettings } from './SearchSettings';
import { openWhatsNew } from './WhatsNew';

export function Settings() {
  // The error itself, not its text, so a language switch re-translates it.
  const [version, setVersion] = useState<{ v?: string; error?: unknown; tracker?: { name: string; authorized: boolean } | null }>({ v: '…' });
  const [linkOpen, setLinkOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [reload, setReload] = useState(0);
  const [trackers, setTrackers] = useState<Setting | null>(null); // the choice, when open

  useEffect(() => {
    const req = get('/system/info');
    req.then((info) => (setTracker(info.tracker), setVersion({ v: info.version, tracker: info.tracker })), (e) => e.code !== 'aborted' && setVersion({ error: e }));
    return req.abort;
  }, [reload]);

  const s = loadServer();
  const choice = languageChoice();
  const pick = (id: string) => {
    setLangOpen(false);
    put('/system/language', { body: { language: serverLanguage(id) } }).then(() => setLanguage(id), (e) => showToast(errorText(e)));
  };
  const pickTheme = (id: Theme) => {
    setThemeOpen(false);
    put('/system/theme', { body: { theme: id } }).then(() => setTheme(id), (e) => showToast(errorText(e)));
  };
  const chooseTracker = () => void get('/settings', { query: { lang: apiLang() } }).then(({ categories }) => {
    for (const c of categories) for (const x of c.settings) if (x.id === 'tracker_provider') setTrackers(x);
  }).catch((e) => showToast(errorText(e)));
  const pickTracker = (i: number) => {
    setTrackers(null);
    put('/settings', { query: { lang: apiLang() }, body: { values: { tracker_provider: String(i) } }, timeout: 60000 })
      .then(() => setReload((n) => n + 1), (e) => showToast(errorText(e)));
  };
  const mark = (id: string) => (id === choice ? '✓ ' : '');

  return (
    <div class="screen settings">
      <h1>{t('nav.settings')}</h1>
      {(!__WEB__ || isAndroid()) && <div class="settings-row">
        <span>{t('settings.server')}</span>
        <b>{__WEB__ ? location.host : `${s.ip}:${s.port}`}</b>
        <Button icon="link" label={t('settings.change_server')} onPress={() => (__WEB__ ? send({ cmd: 'server' }) : void openSetup().then(() => setReload((n) => n + 1)))} />
      </div>}
      {__WEB__ && <KodiRow />}
      <div class="settings-row">
        <span>{t('settings.language')}</span>
        <b>{LANGUAGES[language()] + (choice ? '' : ` (${t('settings.language_auto')})`)}</b>
        <Button icon="language" label={t('settings.change_language')} onPress={() => setLangOpen(true)} />
      </div>
      <div class="settings-row">
        <span>{t('settings.theme')}</span>
        <b>{t('theme.' + theme()) + (themeChoice() === 'auto' ? ` (${t('settings.language_auto')})` : '')}</b>
        <Button icon="settings" label={t('settings.change_theme')} onPress={() => setThemeOpen(true)} />
      </div>
      {!version.error && version.v !== '…' && (
        <div class="settings-row">
          <span>{t('tracker.generic')}</span>
          <b>{version.tracker ? `${version.tracker.name}: ${t(version.tracker.authorized ? 'tracker.linked' : 'tracker.unlinked')}` : t('tracker.none')}</b>
          {version.tracker && <Button icon="link" label={t(version.tracker.authorized ? 'tracker.link_again' : 'tracker.link_account')} onPress={() => setLinkOpen(true)} />}
          <Button icon="settings" label={t('tracker.change')} onPress={chooseTracker} />
        </div>
      )}
      <div class="settings-row">
        <span>Elementum</span>
        <b />
        <Button icon="settings" label={t('settings.elementum')} onPress={openElementumSettings} />
      </div>
      <div class="settings-row">
        <span>{t('providers.builtin')}</span>
        <b />
        <Button icon="search" label={t('providers.settings')} onPress={openSearchSettings} />
      </div>
      {__WEB__ && <div class="settings-row">
        <span>{t('storage.title')}</span>
        <b />
        <Button icon="files" label={t('storage.open')} onPress={openStorage} />
      </div>}
      {!__WEB__ && <div class="settings-row">
        <span>{t('settings.key_test')}</span>
        <Button icon="info" label={t('settings.key_test')} onPress={openKeyTest} />
      </div>}
      {__WEB__ ? <Support /> : <LogUpload />}
      <h2>{t('settings.about')}</h2>
      <div class="settings-row">
        <span>{t('whatsnew.title')}</span>
        <b />
        <Button icon="info" label={t('whatsnew.title')} onPress={openWhatsNew} />
      </div>
      <p>{t('settings.app_version', { version: __APP_VERSION__ })}</p>
      <p>{t('settings.elementum_version', { version: version.error ? errorText(version.error) : version.v! })}</p>
      {version.v && tooOld(version.v) && <p>{tooOldText(version.v)}</p>}
      {linkOpen && <LinkTracker onClose={() => (setLinkOpen(false), setReload((n) => n + 1))} />}
      {trackers && (
        <Dialog title={t('tracker.generic')} cls="menu" onClose={() => setTrackers(null)}
          actions={(trackers.options || []).map((o, i) => ({ label: tick(o, String(i) === trackers.value), onPress: () => pickTracker(i) }))} />
      )}
      {themeOpen && (
        <Dialog title={t('settings.theme')} onClose={() => setThemeOpen(false)}
          actions={THEMES.map((id) => ({ label: tick(t(id === 'auto' ? 'settings.language_auto' : 'theme.' + id), id === themeChoice()), onPress: () => pickTheme(id) }))} />
      )}
      {langOpen && (
        <Dialog
          title={t('settings.language')}
          onClose={() => setLangOpen(false)}
          actions={[{ label: mark('') + t('settings.language_auto'), onPress: () => pick('') }].concat(
            Object.keys(LANGUAGES).map((id) => ({ label: mark(id) + LANGUAGES[id], onPress: () => pick(id) })),
          )}
        />
      )}
    </div>
  );
}
