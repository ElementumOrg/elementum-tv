import { FocusContext, useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { onClickNotEnter } from '../nav/keys';
import { hover } from '../nav/focus';
import { useEffect, useRef } from 'preact/hooks';
import { t } from '../i18n';
import { Icon } from './Icon';
import { debounce } from './debounce';
import { trackerName } from '../tracker';

export const TABS = ['home', 'movies', 'shows', 'library', 'iptv', 'torrents', 'tracker_movies', 'tracker_shows', 'search', 'settings'] as const;
export type Tab = (typeof TABS)[number];

/** Focus must rest this long on an entry before its screen loads. */
export const SWITCH_DELAY = 400;

interface SidebarProps {
  current: Tab;
  onSelect: (tab: Tab) => void;
}

const label = (tab: Tab) =>
  tab === 'tracker_movies' || tab === 'tracker_shows'
    ? t(tab === 'tracker_movies' ? 'tracker.movies' : 'tracker.shows', { name: trackerName() })
    : t(`nav.${tab}`);


export function Sidebar({ current, onSelect }: SidebarProps) {
  // Entering the sidebar lands on the active tab, not on the last item focused.
  const { ref, focusKey } = useFocusable({
    focusKey: 'sidebar',
    saveLastFocusedChild: false,
    preferredChildFocusKey: `sidebar-${current}`,
  });
  const latest = useRef(onSelect);
  latest.current = onSelect;
  const pending = useRef(debounce((tab: Tab) => latest.current(tab), SWITCH_DELAY)).current;
  const cancel = pending.cancel;
  // A tab change by any path (Back, Enter) and unmount drop the pending switch.
  useEffect(() => cancel, [current]);
  const select = (tab: Tab) => (cancel(), onSelect(tab));
  // Focus staying on an entry switches to it; passing over entries doesn't.
  const settle = (tab: Tab) => (tab === current ? cancel() : pending.call(tab));
  return (
    <FocusContext.Provider value={focusKey}>
      <div ref={ref} class="sidebar" role={__WEB__ ? 'navigation' : undefined}>
        {TABS.map((tab) => <SidebarItem key={tab} tab={tab} active={tab === current} onSelect={select} onSettle={settle} onLeave={cancel} />)}
      </div>
    </FocusContext.Provider>
  );
}

interface ItemProps {
  tab: Tab;
  active: boolean;
  onSelect: (tab: Tab) => void;
  onSettle: (tab: Tab) => void;
  onLeave: () => void;
}

function SidebarItem({ tab, active, onSelect, onSettle, onLeave }: ItemProps) {
  const { ref, focused, focusSelf } = useFocusable({
    focusKey: `sidebar-${tab}`,
    onEnterPress: () => onSelect(tab),
    onFocus: () => onSettle(tab),
    onBlur: onLeave,
  });
  if (__WEB__) {
    return (
      <button type="button" class={active ? 'sidebar-item active' : 'sidebar-item'} aria-current={active ? 'page' : undefined} onClick={() => onSelect(tab)}>
        <Icon name={tab} />
        <span>{label(tab)}</span>
      </button>
    );
  }
  return (
    <div ref={ref} class={'sidebar-item' + (focused ? ' focused' : '') + (active ? ' active' : '')} onClick={onClickNotEnter(() => onSelect(tab))} onMouseMove={hover(focused, focusSelf)}>
      <Icon name={tab} />
      <span>{label(tab)}</span>
    </div>
  );
}
