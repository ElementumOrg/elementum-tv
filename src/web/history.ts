// The browser's Back button drives the app's Back: each pushed screen and each tab is a history entry.
import { dispatch } from '../nav/keys';
import { stack } from '../nav/stack';
import { currentTab, onTab, setTab } from '../nav/tab';
import { TABS, type Tab } from '../ui/Sidebar';

export interface Place {
  tab: Tab;
  depth: number;
}
/** What to do when the browser arrives at `to` while the app shows `now`. */
export function arrive(now: Place, to: Place): 'back' | 'tab' | 'skip' | 'none' {
  if (to.tab !== now.tab) return 'tab';
  if (to.depth < now.depth) return 'back';
  return to.depth > now.depth ? 'skip' : 'none'; // a closed screen can't come back: go past its entry
}

const hashTab = (): Tab => {
  const h = location.hash.slice(1) as Tab;
  return TABS.indexOf(h) >= 0 ? h : 'home';
};
const place = (): Place => ({ tab: currentTab(), depth: stack.entries.length });

let moving = false; // several changes make one move, or the app is following the browser
let follow = () => {};

/** Call once the root screen is up. */
export function initHistory() {
  setTab(hashTab());
  let now = place();
  let ignore = 0; // popstates of our own history.go
  const url = (p: Place) => '#' + p.tab;
  history.replaceState(now, '', url(now));

  const back = (n: number) => (ignore++, history.go(-n));
  follow = () => {
    if (moving) return;
    const next = place();
    if (next.tab === now.tab && next.depth === now.depth) return;
    if (next.tab === now.tab && next.depth < now.depth) back(now.depth - next.depth);
    else history.pushState(next, '', url(next));
    now = next;
  };
  stack.subscribe(follow);
  onTab(follow);

  window.addEventListener('popstate', (e) => {
    if (ignore) return void ignore--;
    const to: Place = e.state || { tab: hashTab(), depth: 1 };
    const what = arrive(now, to);
    if (what === 'skip') return history.back();
    moving = true;
    if (what === 'back') {
      // A dialog, the player or a page inside a screen may take it; then the entry the browser left is put back.
      const e = new KeyboardEvent('keydown');
      if (!dispatch('back', e, stack.isTop)) while (stack.entries.length > to.depth && stack.pop());
      const at = place();
      if (at.depth > to.depth) history.pushState(at, '', url(at));
      else if (at.depth < to.depth) back(to.depth - at.depth); // the player also closes the list under it
      now = at;
    } else {
      while (stack.pop());
      setTab(to.tab);
      now = place();
      history.replaceState(now, '', url(now));
    }
    moving = false;
  });
}

/** A click in the sidebar: that tab, without the screens opened from the last one. */
export function openTab(tab: Tab) {
  if (tab === currentTab()) return void (stack.entries.length > 1 && history.go(1 - stack.entries.length));
  moving = true;
  while (stack.pop());
  setTab(tab);
  moving = false;
  follow();
}
