// Row and Grid in a browser: every item is in the page and the browser scrolls, so nothing is windowed by focus.
import { useCallback, useRef } from 'preact/hooks';
import { ListEnd } from './ListEnd';
import { Poster, type PosterItem } from '../ui/Poster';

interface Props<T> {
  cls: string;
  items: T[];
  onSelect: (item: T, index: number) => void;
  onEndReached?: () => void;
}

const noop = () => {};

export function WebList<T extends PosterItem>({ cls, items, onSelect, onEndReached }: Props<T>) {
  const latest = useRef({ items, onSelect });
  latest.current = { items, onSelect };
  const select = useCallback((i: number) => latest.current.onSelect(latest.current.items[i], i), []);
  return (
    <div class={cls}>
      {items.map((item, i) => <Poster key={i} item={item} focusKey="" index={i} left={0} top={0} onFocus={noop} onSelect={select} />)}
      <ListEnd count={items.length} onReached={onEndReached} />
    </div>
  );
}
