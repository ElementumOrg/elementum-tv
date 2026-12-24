import { useEffect, useState } from 'preact/hooks';
import { t } from '../i18n';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { chooseKodi, chosenKodi, kodiName, kodis, type Kodi } from './daemon';

/** Settings > Kodi: which of the connected ones gets what is started here. Elementum's own one until another is chosen. */
export function KodiRow() {
  const [list, setList] = useState<Kodi[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => void kodis().then(setList, () => {}), []);
  const current = list.filter((k) => k.host === chosenKodi())[0] || list.filter((k) => k.local)[0];
  const pick = (k: Kodi) => (chooseKodi(k.host), setOpen(false));
  return (
    <div class="settings-row">
      <span>Kodi</span>
      <b>{current ? kodiName(current) : t('kodi.none')}</b>
      {list.length > 1 && <Button icon="shows" label={t('kodi.choose')} onPress={() => setOpen(true)} />}
      {open && <Dialog title="Kodi" cls="menu" onClose={() => setOpen(false)}
        actions={list.map((k) => ({ label: (k === current ? '✓ ' : '') + kodiName(k), onPress: () => pick(k) }))} />}
    </div>
  );
}
