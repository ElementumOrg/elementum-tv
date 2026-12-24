// Row and Grid in a browser: every item is in the page and the browser scrolls, so nothing is windowed by focus.
import { useCallback, useEffect, useRef } from 'preact/hooks';
import { Poster, type PosterItem } from '../ui/Poster';

interface Props<T> {
  cls: string;
  items: T[];
  onSelect: (item: T, index: number) => void;
  onEndReached?: () => void;
}

const noop = () => {};

export function WebList<T extends PosterItem>({ cls, items, onSelect, onEndReached }: Props<T>) {
  const latest = useRef({ items, onSelect, onEndReached });
  latest.current = { items, onSelect, onEndReached };
  const select = useCallback((i: number) => latest.current.onSelect(latest.current.items[i], i), []);
  const end = useRef<HTMLDivElement>(null);
  // A new observer reports at once whether the end is in view, so short pages keep loading until it isn't.
  useEffect(() => {
    if (!onEndReached) return;
    const o = new IntersectionObserver((e) => e[0].isIntersecting && latest.current.onEndReached!(), { rootMargin: '600px' });
    o.observe(end.current!);
    return () => o.disconnect();
  }, [items.length]);
  return (
    <div class={cls}>
      {items.map((item, i) => <Poster key={i} item={item} focusKey="" index={i} left={0} top={0} onFocus={noop} onSelect={select} />)}
      <div ref={end} class="list-end" />
    </div>
  );
}
