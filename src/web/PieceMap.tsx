// The pieces of a torrent, from Elementum's /info page (the JSON API has none).
import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '../i18n';
import { route } from './daemon';

const COLORS: { [piece: string]: string } = { '+': '#2e9d57', '-': '#8a4a4a' };
const QUEUED = '#5a5a66';
const SIZE = 9; // a piece and its gap

export function PieceMap({ hash }: { hash: string }) {
  const [pieces, setPieces] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const load = () =>
      route(`/info?torrentid=${hash}&pieces=true&trackers=false`).then((r) => r.text()).then(
        (s) => setPieces(((/Pieces:\s+([\s\S]+?)\n\n/.exec(s) || [])[1] || '').replace(/\s/g, '')),
        () => {}, // the next one may work
      );
    void load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [hash]);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const line = Math.max(1, Math.floor(el.parentElement!.clientWidth / SIZE));
    el.width = line * SIZE;
    el.height = Math.ceil(pieces.length / line) * SIZE;
    const c = el.getContext('2d')!;
    for (let i = 0; i < pieces.length; i++) {
      c.fillStyle = COLORS[pieces[i]] || QUEUED;
      c.fillRect((i % line) * SIZE, Math.floor(i / line) * SIZE, SIZE - 1, SIZE - 1);
    }
  }, [pieces]);
  if (!pieces) return null;
  const legend = [['+', 'pieces.done'], ['', 'pieces.queued'], ['-', 'pieces.skipped']];
  return (
    <div class="pieces">
      <h2>{t('pieces.title')}</h2>
      <canvas ref={canvas} role="img" aria-label={t('pieces.title')} />
      <p>{legend.map(([k, label]) => <span key={label}><i style={'background:' + (COLORS[k] || QUEUED)} />{t(label)}</span>)}</p>
    </div>
  );
}
