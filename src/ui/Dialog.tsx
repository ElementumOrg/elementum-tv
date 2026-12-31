import type { ComponentChildren } from 'preact';
import { useContext, useEffect, useRef } from 'preact/hooks';
import { FocusContext, doesFocusableExist, getCurrentFocusKey, setFocus, useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { onKey } from '../nav/keys';
import { exitApp, LayerContext, layerKey, stack } from '../nav/stack';
import { t } from '../i18n';
import { Button } from './Button';
import { CloseButton } from './CloseButton';
import type { IconName } from './Icon';
import { dispatcher } from '../uiClient';

export interface Action {
  label: string;
  icon?: IconName;
  onPress: () => void;
  focusKey?: string;
  /** The current one of a list of choices: the dialog opens on it. */
  active?: boolean;
}

const ACTIVE = 'dialog-active';

interface DialogProps {
  title: string;
  actions: Action[];
  /** Back closes the dialog through this. */
  onClose: () => void;
  /** Shown between the title and the actions. */
  children?: ComponentChildren;
  /** Lighter scrim, for dialogs over a backdrop image. */
  clear?: boolean;
  /** Extra class on the dialog, e.g. `menu` for one action per line. */
  cls?: string;
  /** Elementum's own question (UiHost), or a dialog that its questions may cover: doesn't make other questions wait. */
  ui?: boolean;
}

/**
 * Modal: arrows stay inside, Back closes it, and focus returns to where it was.
 * Opened on a hidden lower layer, it takes no keys or focus; it becomes that layer's restore target on pop instead.
 */
export function Dialog({ title, actions, onClose, children, clear, cls, ui }: DialogProps) {
  const layer = useContext(LayerContext);
  const { ref, focusKey, focusSelf } = useFocusable({ isFocusBoundary: true, preferredChildFocusKey: ACTIVE });
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!ui) dispatcher.modal(1);
    const entry = stack.entries.find((e) => e.id === layer);
    let prev: string | undefined;
    let open = true;
    if (stack.isTop(layer)) {
      prev = getCurrentFocusKey();
      // A re-render can run this before the buttons below have registered, so focus them right after it.
      void Promise.resolve().then(() => open && focusSelf());
    } else if (entry) {
      prev = entry.focus;
      entry.focus = focusKey;
    }
    const off = onKey((action) => action === 'back' && (close.current(), true), layer ? { layer } : { global: true });
    return () => {
      open = false;
      off();
      if (!ui) dispatcher.modal(-1);
      if (stack.isTop(layer)) {
        // A question pushed back by another dialog must not take focus from it.
        if (!(ui && dispatcher.modals() > 0)) {
          // The saved focus may be gone (it was inside a closed dialog): focus the layer instead, as stack.ts does.
          const top = stack.entries[stack.entries.length - 1];
          if (prev && doesFocusableExist(prev)) void setFocus(prev);
          else if (layer || top) void setFocus(layerKey(layer || top.id));
        }
      } else if (entry) {
        entry.focus = prev;
      }
    };
  }, []);

  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!__WEB__) return;
    const el = box.current!;
    el.showModal();
    const active = el.querySelector<HTMLElement>('.btn.active');
    if (active) active.focus();
    return () => el.close(); // gives the focus back
  }, []);
  if (__WEB__) {
    return (
      <dialog ref={box} class={cls ? 'dialog ' + cls : 'dialog'} aria-label={title}
        onCancel={(e) => (e.preventDefault(), onClose())}
        onClick={(e) => e.target === e.currentTarget && onClose()}>
        <div class="dialog-box">
          <h2>{title}</h2>
          {children}
          {actions.length > 0 && <div class="dialog-actions">{actions.map((a, i) => <Button key={i} icon={a.icon} label={a.label} active={a.active} onPress={a.onPress} />)}</div>}
        </div>
        {actions.length > 0 && <CloseButton onPress={onClose} />}
      </dialog>
    );
  }

  return (
    <FocusContext.Provider value={focusKey}>
      <div class={clear ? 'dialog-backdrop clear' : 'dialog-backdrop'}>
        <div ref={ref} class={cls ? 'dialog ' + cls : 'dialog'}>
          <h2>{title}</h2>
          {children}
          {actions.map((a, i) => <Button key={i} icon={a.icon} label={a.label} active={a.active} focusKey={a.active ? ACTIVE : a.focusKey} scroll onPress={a.onPress} />)}
        </div>
      </div>
    </FocusContext.Provider>
  );
}

/** "Exit Elementum?" confirm; No (or Back) calls onClose. */
export function ExitDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog
      title={t('exit.title')}
      onClose={onClose}
      actions={[
        { label: t('common.no'), icon: 'close', onPress: onClose },
        { label: t('common.yes'), icon: 'check', onPress: () => (exitApp(), onClose()) }, // exit does nothing in a browser
      ]}
    />
  );
}
