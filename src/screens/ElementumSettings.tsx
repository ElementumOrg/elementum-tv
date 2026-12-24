// Settings > Elementum settings: the add-on's settings as Kodi shows them, by category. Changes are kept until Save, so
// Elementum reloads once.
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { FocusContext, setFocus, useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { errorText, get, post, put } from '../api/client';
import { apiLang, t } from '../i18n';
import { useClaimFocus } from '../nav/focus';
import { onKey } from '../nav/keys';
import { LayerContext, stack } from '../nav/stack';
import { Button } from '../ui/Button';
import { Dialog, type Action } from '../ui/Dialog';
import { ErrorView } from '../ui/ErrorView';
import { Icon } from '../ui/Icon';
import { showToast } from '../ui/ItemMenu';
import { ListItem } from '../ui/ListItem';
import { Spinner } from '../ui/Spinner';
import { TextField } from '../ui/TextField';
import { clientId } from '../uiClient';
import { change, evaluate, parse, sections, shownValue, valuesOf, type Category, type Setting, type Values } from './elementum-settings-util';

export const openElementumSettings = () => stack.push(() => <ElementumSettings />);

let unsaved: Values = {}; // kept when the screen is left for another tab

const ACTION_TIMEOUT = 600000; // it ends when its dialogs are answered

function ElementumSettings() {
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [reload, setReload] = useState(0);
  const lang = apiLang();
  useEffect(() => {
    setError(null);
    const req = get('/settings', { query: { lang } });
    req.then((s) => setCategories(s.categories), (e) => e.code !== 'aborted' && setError(e));
    return req.abort;
  }, [lang, reload]);
  if (error && !categories) return <ErrorView message={errorText(error)} onRetry={() => setReload((n) => n + 1)} />;
  if (!categories) return <Spinner />;
  return <Body categories={categories} setCategories={setCategories} reload={() => setReload((n) => n + 1)} />;
}

function Body({ categories, setCategories, reload }: { categories: Category[]; setCategories: (c: Category[]) => void; reload: () => void }) {
  const [cat, setCat] = useState(-1); // -1 = the list of categories
  const [changes, setChanges] = useState(unsaved);
  unsaved = changes;
  const [edit, setEdit] = useState<Setting | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState('');
  const layer = useContext(LayerContext);
  const box = useFocusable({ focusKey: 'elementum-settings' });
  useClaimFocus(box.focusKey, box.focusSelf);
  const dirty = Object.keys(changes).length > 0;
  const values = valuesOf(categories, changes);

  const row = (i: number) => 'elementum-category-' + i;
  const go = (i: number) => {
    const from = cat;
    setCat(i);
    // After the new rows are mounted: a category starts at its top, the list at the category just left.
    setTimeout(() => void setFocus(i < 0 ? row(from) : 'elementum-settings'), 50);
  };
  const live = useRef({ cat, dirty, go });
  live.current = { cat, dirty, go };
  useEffect(
    () =>
      onKey((a) => {
        if (a !== 'back') return false;
        if (live.current.cat >= 0) live.current.go(-1);
        else if (live.current.dirty) setLeaving(true);
        else return false;
        return true;
      }, { layer }),
    [],
  );

  const save = async () => {
    setBusy('save');
    try {
      setCategories((await put('/settings', { query: { lang: apiLang() }, body: { values: changes }, timeout: 60000 })).categories);
      setChanges({});
      showToast(t('settings.saved'));
    } catch (e) {
      showToast(errorText(e));
    }
    setBusy('');
  };
  const run = async (s: Setting) => {
    if (busy) return;
    setBusy(s.id!);
    try {
      await post('/settings/action', { body: { client_id: clientId(), action: s.action! }, timeout: ACTION_TIMEOUT });
      reload(); // it may have changed settings
    } catch (e) {
      if (s.action!.indexOf('/restart') !== 0) showToast(errorText(e)); // a restart answers nothing
    }
    setBusy('');
  };
  const set = (s: Setting, value: string) => setChanges((c) => change(c, s, value));
  const press = (s: Setting) => {
    if (s.type === 'action') void run(s);
    else if (s.type === 'bool') set(s, values[s.id!] === 'true' ? 'false' : 'true');
    else setEdit(s);
  };

  return (
    <FocusContext.Provider value={box.focusKey}>
      <div ref={box.ref} class="screen search-settings">
        <h1>{t('settings.elementum') + (cat < 0 ? '' : ' · ' + categories[cat].label)}</h1>
        {dirty && (
          <div class="toolbar sticky">
            <Button icon="check" label={busy === 'save' ? '…' : t('common.save')} scroll onPress={() => busy || void save()} />
          </div>
        )}
        {cat < 0
          ? categories.map((c, i) => (
              <ListItem key={i} focusKey={row(i)} cls="category" onPress={() => go(i)}>
                <b>{c.label}</b>
                <span>{sections(c.settings, values).map((x) => x.label).filter((l, n, all) => l && l !== c.label && all.indexOf(l) === n).join(' · ')}</span>
              </ListItem>
            ))
          : sections(categories[cat].settings, values).map((x) => (
              <div key={`${cat}-${x.rows[0].i}`} class="setting-section">
                {x.label && <h2>{x.label}</h2>}
                <div class="setting-rows">
                  {x.rows.map(({ s, i, gap }) => {
                    const value = s.id ? values[s.id] : '';
                    const note = s.type !== 'action' && s.enable === 'false';
                    const enabled = !note && evaluate(s.enable, values);
                    const shown = note || s.type === 'action' ? value : shownValue(s, value, s.id! in changes, t('providers.is_set'));
                    return (
                      <ListItem key={i} cls={'setting' + (enabled || note ? '' : ' off') + (s.subsetting ? ' sub' : '') + (gap ? ' gap' : '')} onPress={enabled ? () => press(s) : undefined}>
                        <span class="setting-label">{s.label}</span>
                        {s.type === 'bool' && !note ? <span class={'switch' + (value === 'true' ? ' on' : '')} role="img" aria-label={shown} /> : <span class="setting-value">{busy === s.id ? '…' : shown}</span>}
                        {s.type === 'action' && <Icon name="forward" />}
                      </ListItem>
                    );
                  })}
                </div>
              </div>
            ))}
        <div class="screen-end" />
      </div>
      {edit && edit.options && (
        <Dialog title={edit.label} cls="menu" onClose={() => setEdit(null)} actions={edit.options.map((o, i) => {
          const v = edit.type === 'enum' ? String(i) : o;
          return { label: (v === values[edit.id!] ? '✓ ' : '') + o, onPress: () => (setEdit(null), set(edit, v)) };
        })} />
      )}
      {edit && !edit.options && <EditText s={edit} value={values[edit.id!]} onClose={() => setEdit(null)} onSave={(v) => (setEdit(null), set(edit, v))} />}
      {leaving && (
        <Dialog title={t('settings.discard')} onClose={() => setLeaving(false)} actions={[
          { label: t('common.no'), icon: 'close', onPress: () => setLeaving(false) },
          { label: t('common.yes'), icon: 'check', onPress: () => ((unsaved = {}), void stack.pop()) },
        ]} />
      )}
    </FocusContext.Provider>
  );
}

/** A number or text. A secret starts empty, since its value is never sent here; saving it empty keeps what is stored. */
function EditText({ s, value, onClose, onSave }: { s: Setting; value: string; onClose: () => void; onSave: (v: string) => void }) {
  const [text, setText] = useState(s.secret ? '' : value);
  const submit = (v: string) => {
    if (s.secret && v === '') return onClose();
    const parsed = parse(s, v);
    if (parsed === null) return showToast(t('ui.invalid'));
    onSave(parsed);
  };
  const r = s.type === 'slider' && s.range ? s.range.split(',') : null;
  const actions: Action[] = [{ label: t('common.ok'), icon: 'check', onPress: () => submit(text) }];
  if (s.secret && s.has_value) actions.push({ label: t('search.clear'), icon: 'remove', onPress: () => onSave('') });
  return (
    <Dialog title={s.label} onClose={onClose} actions={actions.concat({ label: t('common.cancel'), icon: 'close', onPress: onClose })}>
      <TextField label={r ? `${r[0]} – ${r[2]}` : ''} value={text} onInput={setText} onSubmit={submit}
        type={s.secret ? 'password' : s.type === 'number' || s.type === 'slider' ? 'number' : 'text'} />
    </Dialog>
  );
}
