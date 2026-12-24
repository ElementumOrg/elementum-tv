import { t } from '../i18n';
import { Icon } from './Icon';

/** The ✕ in the corner of what covers a page in a browser; a TV has Back on the remote. */
export const CloseButton = ({ onPress }: { onPress: () => void }) => (
  <button type="button" class="close" title={t('common.close')} aria-label={t('common.close')} onClick={onPress}><Icon name="close" /></button>
);
