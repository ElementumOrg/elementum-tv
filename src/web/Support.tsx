import { useState } from 'preact/hooks';
import { t } from '../i18n';
import { Button } from '../ui/Button';
import { Icon, type IconName } from '../ui/Icon';
import { route } from './daemon';

const Link = ({ icon, label, href }: { icon: IconName; label: string; href: string }) => (
  <a class="btn" href={href} target="_blank" rel="noopener noreferrer"><Icon name={icon} />{label}</a>
);

/** Settings > Support: where to read and report, and the log to add to a report. */
export function Support() {
  const [log, setLog] = useState<{ busy?: boolean; failed?: boolean; link?: string }>({});
  const upload = () => {
    if (log.busy) return;
    setLog({ busy: true });
    route('/cmd/paste/bundle', new FormData()).then((r) => r.text()).then((link) => setLog({ link }), () => setLog({ failed: true }));
  };
  return (
    <>
      <h2>{t('support.title')}</h2>
      <div class="settings-row">
        <span>{t('support.docs')}</span>
        <b>elementum.surge.sh</b>
        <Link icon="info" label={t('support.open_docs')} href="https://elementum.surge.sh/" />
      </div>
      <div class="settings-row">
        <span>{t('support.issues')}</span>
        <b>GitHub</b>
        <Link icon="flag" label={t('support.report')} href="https://github.com/elgatito/plugin.video.elementum/issues" />
      </div>
      <div class="settings-row">
        <span>{t('support.log')}</span>
        <b role="status">
          {log.busy ? t('support.uploading') : log.failed ? t('support.failed') : log.link && <a href={log.link} target="_blank" rel="noopener noreferrer">{log.link}</a>}
        </b>
        <Button icon="files" label={t('support.upload')} onPress={upload} />
      </div>
      <p>{t('support.log_hint')}</p>
    </>
  );
}
