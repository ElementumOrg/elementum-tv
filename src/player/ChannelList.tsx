// The list of channels over the playing one.
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { t } from '../i18n';
import { enter, onClickNotEnter, onKey } from '../nav/keys';
import { LayerContext } from '../nav/stack';
import { around, showsAt, step, useNow, type Channel } from '../screens/iptv-util';
import { reveal } from '../ui/reveal';

const ROWS = 13; // what fits a TV; fewer with programmes, then it scrolls

interface Props {
  /** The playing channel's place in the list. */
  index: number;
  total: number;
  channelAt(index: number): Promise<Channel | undefined>;
  onPick(index: number): void;
  onClose(): void;
}

/** It handles its own keys; only those of the playback go on to the player. */
export function ChannelList({ index, total, channelAt, onPick, onClose }: Props) {
  const layer = useContext(LayerContext);
  const [cur, setCur] = useState(index);
  const [known, setKnown] = useState<{ [index: number]: Channel | undefined }>({});
  const now = useNow();
  const box = useRef<HTMLDivElement>(null);
  const live = useRef({ cur, onPick, onClose });
  live.current = { cur, onPick, onClose };
  const rows = around(cur, total, ROWS);

  useEffect(() => onKey((a, e) => {
    const s = live.current;
    const by = { up: -1, channel_prev: -1, down: 1, channel_next: 1, left: -10, right: 10 }[a as string];
    if (by) setCur((i) => step(i, by, total));
    else if (a === 'back') s.onClose();
    // The press that opened the list is still down.
    else if (a === 'enter') !e.repeat && (__WEB__ || enter.fresh) && s.onPick(s.cur);
    else if (a === 'stop' || a === 'playpause' || a === 'play' || a === 'pause') return false;
    return true;
  }, { layer }), []);
  useEffect(() => {
    let gone = false;
    rows.forEach((i) => known[i] || channelAt(i).then((c) => gone || setKnown((k) => ({ ...k, [i]: c })), () => {}));
    return () => void (gone = true);
  }, [cur]);
  // Rows grow when their channels arrive.
  useEffect(() => {
    const el = box.current!.querySelector('.tp-sel');
    if (el) reveal(el as HTMLElement);
  }, [cur, known]);

  return (
    <div class="tp tp-channels" ref={box} role="group" aria-label={t('nav.iptv')}>
      <div class="tp-list">
        {rows.map((i) => {
          const c = known[i];
          const show = c && showsAt(c.programmes, now);
          return (
            <div key={i} class={'tp-row' + (i === index ? ' tp-cur' : '') + (i === cur ? ' tp-sel' : '')} onClick={(e) => (e.stopPropagation(), onClickNotEnter(() => onPick(i))())}>
              <span class="channel-number">{c ? c.number : ''}</span>
              <div class="tp-name">
                <span>{c ? c.name : '…'}</span>
                {show && <span class="tp-show">{show.title}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
