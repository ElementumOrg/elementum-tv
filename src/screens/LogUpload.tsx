// Settings: uploads a log to a public paste site and gives the link to add to a bug report.
import { useEffect, useState } from 'preact/hooks';
import { errorText, get, post } from '../api/client';
import { apiLang, t } from '../i18n';
import { Button } from '../ui/Button';
import { showToast } from '../ui/ItemMenu';
import { clientId } from '../uiClient';
import { route } from '../web/daemon';
import { logButtons, type Setting } from './elementum-settings-util';

const TIMEOUT = 600000; // on the TV it ends when the dialog with the link is closed

export function LogUpload() {
  const [buttons, setButtons] = useState<{ name: string; action: string }[]>([]);
  const [log, setLog] = useState<{ busy?: boolean; failed?: boolean; link?: string }>({});
  useEffect(() => {
    const req = get('/settings', { query: { lang: apiLang() }, quiet: true });
    req.then(({ categories }) => setButtons(logButtons(categories.reduce((all, c) => all.concat(c.settings), [] as Setting[]))), () => {});
    return req.abort;
  }, []);
  const upload = (action: string) => {
    if (log.busy) return;
    setLog({ busy: true });
    if (__WEB__) return void route(action, new FormData()).then((r) => r.text()).then((link) => setLog({ link }), () => setLog({ failed: true }));
    // Elementum shows the progress and the link itself
    post('/settings/action', { body: { client_id: clientId(), action }, timeout: TIMEOUT }).then(() => setLog({}), (e) => (setLog({}), showToast(errorText(e))));
  };
  if (!buttons.length) return null;
  return (
    <>
      <div class="settings-row">
        <span>{t('support.upload')}</span>
        <b role="status">
          {log.busy ? t('support.uploading') : log.failed ? t('support.failed') : log.link && <a href={log.link} target="_blank" rel="noopener noreferrer">{log.link}</a>}
        </b>
        {buttons.map((b) => <Button key={b.name} icon="files" label={b.name} onPress={() => upload(b.action)} />)}
      </div>
      <p>{t('support.log_hint')}</p>
    </>
  );
}
