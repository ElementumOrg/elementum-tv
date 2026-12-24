import { useEffect } from 'preact/hooks';
import { hover } from '../nav/focus';
import { onClickNotEnter, onFreshEnter } from '../nav/keys';
import { Icon, type IconName } from './Icon';
import { reveal } from './reveal';
import { useFocusable } from '@noriginmedia/norigin-spatial-navigation';

interface ButtonProps {
  label: string;
  icon?: IconName;
  onPress: () => void;
  focusKey?: string;
  /** Keep the button visible inside its scrolling parent (dialog action lists). */
  scroll?: boolean;
  /** One of a row of tabs: whether it is the chosen one. */
  active?: boolean;
}

export function Button({ label, icon, onPress, focusKey, scroll, active }: ButtonProps) {
  const { ref, focused, focusSelf } = useFocusable({ focusKey, onEnterPress: onFreshEnter(onPress) });
  useEffect(() => {
    if (focused && scroll) reveal(ref.current as HTMLElement);
  }, [focused]);
  const cls = active ? 'btn active' : 'btn';
  const body = <>{icon && <Icon name={icon} />}{label}</>;
  if (__WEB__) return <button type="button" class={cls} aria-pressed={active} onClick={onPress}>{body}</button>;
  return (
    <div ref={ref} class={focused ? cls + ' focused' : cls} onClick={onClickNotEnter(onPress)} onMouseMove={hover(focused, focusSelf)}>
      {body}
    </div>
  );
}
