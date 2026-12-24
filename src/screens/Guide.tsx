// The TV guide: channels down, time across.
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { FocusContext, useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { errorText } from '../api/client';
import { t } from '../i18n';
import { useClaimFocus } from '../nav/focus';
import { onKey } from '../nav/keys';
import { LayerContext, stack } from '../nav/stack';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { ErrorView } from '../ui/ErrorView';
import { ListItem } from '../ui/ListItem';
import { tick } from '../ui/Paged';
import { Spinner } from '../ui/Spinner';
import { ListEnd } from '../web/ListEnd';
import { Chooser } from './Browse';
import { openChannel } from './ChannelPlayer';
import { channelPage, clock, day, hours, moveCursor, placeOf, showsAt, SLOT, slot, useNow, windowFor, type Channel, type Lineup, type Programme } from './iptv-util';

/** `onWatch` takes the chosen channel when a player is already open. */
export function openGuide(lineup: Lineup, onWatch?: (index: number) => void) {
  stack.push(() => <Guide lineup={lineup} onWatch={onWatch} />);
}

const DAY = 86400;
const DAYS = 7; // guides seldom know more

interface Pick {
  channel: Channel;
  index: number;
  programme: Programme;
}

function Guide({ lineup, onWatch }: { lineup: Lineup; onWatch?: (index: number) => void }) {
  const layer = useContext(LayerContext);
  const now = useNow();
  const span = (__WEB__ && window.innerWidth < 700 ? 1 : 3) * 3600; // what fits
  const [view, setView] = useState({ from: slot(now), at: now }); // `at`: the remote's cursor
  const [pages, setPages] = useState(1); // shown
  const [size, setSize] = useState({ loaded: 0, pages: 0, total: 0 });
  const [picked, setPicked] = useState<Pick | null>(null);
  const focused = useRef<Channel | null>(null);
  const live = useRef({ now, view, picked });
  live.current = { now, view, picked };
  const go = (at: number, from?: number) => setView((v) => ({ at, from: from === undefined ? windowFor(v.from, span, at, live.current.now) : from }));
  const more = () => size.loaded >= pages && pages < size.pages && setPages(pages + 1);
  const watch = (index: number) => (setPicked(null), onWatch ? onWatch(index) : openChannel(lineup, index, size.total, true));

  useEffect(() => __WEB__ ? undefined : onKey((a) => {
    const s = live.current;
    if (s.picked || (a !== 'left' && a !== 'right' && a !== 'ff' && a !== 'rw')) return false;
    if (a === 'ff' || a === 'rw') go(Math.max(s.now, Math.min(s.now + DAYS * DAY, s.view.at + (a === 'ff' ? DAY : -DAY))));
    else if (a === 'left' || s.view.at < s.now + DAYS * DAY) go(moveCursor(focused.current ? focused.current.programmes : [], s.view.at, a === 'left' ? -1 : 1, s.now));
    return true;
  }, { layer }), []);

  const slots: number[] = [];
  for (let s = view.from; s < view.from + span; s += SLOT) slots.push(s);
  const jump = (from: number) => go(Math.max(now, from), Math.max(slot(now), from));
  return (
    <div class="guide">
      <div class="guide-head">
        <h1>{t('iptv.guide')}{!__WEB__ && ' · ' + day(view.from)}</h1>
        {__WEB__ && (
          <div class="toolbar">
            <Button icon="back" label={t('iptv.earlier')} onPress={() => jump(view.from - span)} />
            <Button icon="clock" label={t('iptv.now')} active={view.from === slot(now)} onPress={() => jump(slot(now))} />
            <Button icon="forward" label={t('iptv.later')} onPress={() => jump(Math.min(view.from + span, slot(now) + DAYS * DAY))} />
            <Chooser icon="calendar" title={t('iptv.guide')} label={day(view.from)} choices={Array.from({ length: DAYS + 1 }, (_, d) => ({
              label: tick(day(now + d * DAY), day(now + d * DAY) === day(view.from)), action: () => jump(slot(now) + d * DAY),
            }))} />
          </div>
        )}
        {!__WEB__ && <div class="player-hints">{t('iptv.guide_hints')}</div>}
        <div class="guide-row guide-times">
          <span class="guide-channel" />
          <div class="guide-line">{slots.map((s, i) => <span key={s} style={`left:${(i / slots.length) * 100}%`}>{clock(s)}</span>)}</div>
        </div>
      </div>
      <div class="screen guide-rows">
        {Array.from({ length: pages }, (_, i) => (
          <GuidePage key={i} page={i + 1} lineup={lineup} from={view.from} span={span} at={view.at} now={now} onWatch={watch} onPick={setPicked}
            onLoaded={(total_pages, total) => setSize((s) => ({ loaded: Math.max(s.loaded, i + 1), pages: total_pages, total }))}
            onFocus={(c, last) => ((focused.current = c), last && more())} />
        ))}
        {__WEB__ && size.loaded >= pages && pages < size.pages && <ListEnd count={pages} onReached={more} />}
        {!__WEB__ && <div class="screen-end" />}
      </div>
      {picked && (
        <Dialog title={picked.programme.title} onClose={() => setPicked(null)} actions={[
          { label: t('iptv.watch'), icon: 'play', onPress: () => watch(picked.index) },
          { label: t('common.close'), icon: 'close', onPress: () => setPicked(null) },
        ]}>
          <p>{picked.channel.name} · {day(picked.programme.start)}, {hours(picked.programme)}</p>
          {picked.programme.text && <p>{picked.programme.text}</p>}
        </Dialog>
      )}
    </div>
  );
}

interface PageProps {
  page: number;
  lineup: Lineup;
  from: number;
  span: number;
  at: number;
  now: number;
  onLoaded: (pages: number, total: number) => void;
  onWatch: (index: number) => void;
  onPick: (p: Pick) => void;
  onFocus: (c: Channel, nearEnd: boolean) => void;
}

/** One page of channels; it keeps its rows while another time is loading, so the list stays where it is. */
function GuidePage(props: PageProps) {
  const { page, lineup, from, span, onLoaded } = props;
  const [items, setItems] = useState<Channel[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    setError(null);
    const req = channelPage(lineup, page, from, span / 3600);
    req.then((r) => (setItems(r.items), onLoaded(r.total_pages, r.total_results)), (e) => e.code !== 'aborted' && setError(e));
    return req.abort;
  }, [from, retry]);
  if (error) return <ErrorView message={errorText(error)} onRetry={() => setRetry(retry + 1)} />;
  return items ? <Rows {...props} items={items} /> : <Spinner />;
}

// Separate so the focus claim runs once the rows are there.
function Rows({ page, items, from, span, at, now, onWatch, onPick, onFocus }: PageProps & { items: Channel[] }) {
  const { ref, focusKey, focusSelf } = useFocusable();
  useClaimFocus(focusKey, () => { if (page === 1) focusSelf(); });
  const row = useRef(-1);
  // A row's programmes changed with the time: the cursor goes on from the new ones.
  useEffect(() => { if (row.current >= 0 && items[row.current]) onFocus(items[row.current], false); }, [items]);
  const pct = (s: number) => Math.max(0, Math.min(100, ((s - from) / span) * 100));
  return (
    <FocusContext.Provider value={focusKey}>
      <div ref={ref}>
        {items.map((c, i) => {
          const index = placeOf(page, i);
          const cur = showsAt(c.programmes, at);
          const cells = c.programmes.filter((p) => p.stop > from && p.start < from + span).map((p) => {
            const cls = 'guide-cell' + (p.start <= now && now < p.stop ? ' on' : '') + (p === cur ? ' cur' : '');
            const style = `left:${pct(p.start)}%;width:${pct(p.stop) - pct(p.start)}%`;
            const body = <span>{p.title}</span>;
            return __WEB__
              ? <button key={p.start} type="button" class={cls} style={style} title={`${hours(p)} ${p.title}`} onClick={() => onPick({ channel: c, index, programme: p })}>{body}</button>
              : <div key={p.start} class={cls} style={style}>{body}</div>;
          });
          const line = <div class="guide-line">{cells.length ? cells : <span class="guide-none">{t('iptv.no_programme')}</span>}</div>;
          const name = <><span class="channel-number">{c.number}</span><span class="channel-name">{c.name}</span></>;
          if (__WEB__) return <div key={i} class="guide-row"><button type="button" class="guide-channel" title={t('iptv.watch')} onClick={() => onWatch(index)}>{name}</button>{line}</div>;
          return (
            <ListItem key={i} cls="guide-row" onPress={() => (cur ? onPick({ channel: c, index, programme: cur }) : onWatch(index))} onFocus={() => ((row.current = i), onFocus(c, i > items.length - 10))}>
              <span class="guide-channel">{name}</span>{line}
            </ListItem>
          );
        })}
      </div>
    </FocusContext.Provider>
  );
}
