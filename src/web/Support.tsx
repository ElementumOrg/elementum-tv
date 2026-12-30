import { t } from '../i18n';
import { Icon, type IconName } from '../ui/Icon';
import { LogUpload } from '../screens/LogUpload';

const Link = ({ icon, label, href }: { icon: IconName; label: string; href: string }) => (
  <a class="btn" href={href} target="_blank" rel="noopener noreferrer"><Icon name={icon} />{label}</a>
);

/** Settings > Support: where to read and report, and the log to add to a report. */
export function Support() {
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
      <LogUpload />
    </>
  );
}
