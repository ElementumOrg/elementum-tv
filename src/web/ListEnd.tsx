import { useEffect, useRef } from 'preact/hooks';

/** The end of a list: asks for more when it comes near the window. */
export function ListEnd({ count, onReached }: { count: number; onReached?: () => void }) {
  const end = useRef<HTMLDivElement>(null);
  const latest = useRef(onReached);
  latest.current = onReached;
  // A new observer reports at once whether the end is in view, so short pages keep loading until it isn't.
  useEffect(() => {
    if (!onReached) return;
    const o = new IntersectionObserver((e) => e[0].isIntersecting && latest.current!(), { rootMargin: '600px' });
    o.observe(end.current!);
    return () => o.disconnect();
  }, [count]);
  return <div ref={end} class="list-end" />;
}
