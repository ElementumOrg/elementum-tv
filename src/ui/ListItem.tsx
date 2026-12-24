import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef } from 'preact/hooks';
import { useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { t } from '../i18n';
import { onClickNotEnter } from '../nav/keys';
import { createLongPress } from '../nav/longpress';
import { scrollToAnimated } from './tween';

/** The item menu in a browser, where the TV has a long press. */
export const MoreButton = ({ onPress }: { onPress: () => void }) => (
  <button type="button" class="more" title={t('menu.title')} aria-label={t('menu.title')} onClick={onPress}>⋮</button>
);

/** A focusable block in a vertical list (trailers, episodes). Keeps itself near the top of its (positioned) screen when focused. */
export function ListItem({ children, onPress, onFocus, onMenu, cls, focusKey }: { focusKey?: string; children: ComponentChildren; onPress?: () => void; onFocus?: () => void; onMenu?: () => void; cls?: string }) {
  // With a menu, OK acts on release so that a long press doesn't also press.
  const live = useRef({ onPress, onMenu });
  live.current = { onPress, onMenu };
  const press = useRef(createLongPress(() => live.current.onPress && live.current.onPress(), () => live.current.onMenu!())).current;
  const seen = useRef(false); // the first focus (landing on the screen) jumps; later moves animate
  useEffect(() => press.cancel, []);
  const { ref, focused } = useFocusable({
    focusKey,
    onEnterPress: onMenu ? press.press : onPress,
    onEnterRelease: onMenu ? press.release : undefined,
    onBlur: press.cancel,
    onFocus: () => {
      const el = ref.current as HTMLElement;
      const p = el.offsetParent as HTMLElement | null;
      if (p) (scrollToAnimated(p, Math.max(0, el.offsetTop - 160), !seen.current), (seen.current = true)); // leaves room for a fixed title
      if (onFocus) onFocus();
    },
  });
  const id = useId();
  if (__WEB__) {
    return (
      <div id={id} class={'list-item ' + (cls || '')} onContextMenu={(e) => onMenu && (e.preventDefault(), onMenu())}>
        {children}
        {onPress && <button type="button" class="hit" aria-labelledby={id} onClick={onPress} />}
        {onMenu && <MoreButton onPress={onMenu} />}
      </div>
    );
  }
  return (
    <div ref={ref} class={'list-item ' + (cls || '') + (focused ? ' focused' : '')} onClick={onClickNotEnter(() => onPress && onPress())}>
      {children}
    </div>
  );
}
