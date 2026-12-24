import { useEffect, useState } from 'preact/hooks';
import type { Tab } from '../ui/Sidebar';

let tab: Tab = 'home';
const subs: Array<() => void> = [];

/** The sidebar entry whose screen the root layer shows. */
export const currentTab = () => tab;
export function setTab(next: Tab) {
  tab = next;
  subs.slice().forEach((f) => f());
}
export function onTab(fn: () => void): () => void {
  subs.push(fn);
  return () => void subs.splice(subs.indexOf(fn), 1);
}
export function useTab(): Tab {
  const [, rerender] = useState(0);
  useEffect(() => onTab(() => rerender((n) => n + 1)), []);
  return tab;
}
