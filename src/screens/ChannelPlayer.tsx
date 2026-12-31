// Live TV: like Player.tsx, but with channels to switch instead of a position to seek.
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { SpatialNavigation } from '@noriginmedia/norigin-spatial-navigation';
import { LayerContext, stack } from '../nav/stack';
import { enter, onClickNotEnter, onKey } from '../nav/keys';
import { createLongPress } from '../nav/longpress';
import { t } from '../i18n';
import { loadServer } from '../settings';
import { dispatcher } from '../uiClient';
import { create, showVideoPlane, type Player, type Track, type TrackKind } from '../player';
import { nextTrack, trackLabel } from '../player/tracks';
import { ChannelList } from '../player/ChannelList';
import { TrackPanel } from '../player/TrackPanel';
import { createHider } from '../player/util';
import { Icon, type IconName } from '../ui/Icon';
import { openGuide } from './Guide';
import { channelPage, clock, createChannels, hours, savePlace, showsAfter, showsAt, step, useNow, type Channel, type Lineup } from './iptv-util';

export function openChannel(lineup: Lineup, index: number, total: number, guide: boolean) {
  stack.push(() => <ChannelPlayer lineup={lineup} start={index} total={total} guide={guide} />);
}

const SETTLE_MS = 400; // passing over channels doesn't open them
const RETRIES = 3; // after a break in a stream; one that never played gets a single retry, as providers lock accounts for more

function ChannelPlayer({ lineup, start, total, guide }: { lineup: Lineup; start: number; total: number; guide: boolean }) {
  const layer = useContext(LayerContext);
  const host = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(start);
  const [channel, setChannel] = useState<Channel | undefined>(undefined);
  const [opened, reopen] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [state, setState] = useState<'loading' | 'ok' | 'failed'>('loading');
  const [osd, setOsd] = useState(true);
  const [tracks, setTracks] = useState<{ audio: Track[]; text: Track[] } | null>(null); // the panel, when open
  const [list, setList] = useState(false);
  const [toast, setToast] = useState('');
  const [focus, setFocus] = useState('play'); // the remote's button
  const channels = useRef(createChannels((page) => channelPage(lineup, page))).current;
  const player = useRef<Player | null>(null);
  const hider = useRef(createHider(() => setOsd(false))).current;
  const now = useNow();
  const cur = channel && showsAt(channel.programmes, now);
  const next = channel && showsAfter(channel.programmes, now);
  const live = useRef({ osd, tracks, state, playing, total, focus });
  live.current = { osd, tracks, state, playing, total, focus };

  const show = () => {
    if (!live.current.osd) setFocus('play');
    setOsd(true);
    hider.poke();
  };
  const zap = (by: number) => (setTracks(null), setIndex((i) => step(i, by, total)), show());
  const again = () => (channels.forget(), reopen((n) => n + 1), show());
  // A paused live stream has moved on, so it is opened anew.
  const toggle = () => {
    if (live.current.state === 'failed' || !live.current.playing) again();
    else if (player.current) player.current.pause();
    show();
  };
  const openList = () => {
    if (!live.current.total) return;
    if (__WEB__) (document.activeElement as HTMLElement).blur(); // Enter is the list's now, not the pressed button's
    setTracks(null);
    setList(true);
  };
  const buttons = useRef<{ id: string; icon: IconName; label: string; press: () => void; off?: boolean }[]>([]);
  const usable = () => buttons.current.filter((b) => !b.off);
  /** The place among the usable buttons; Play when the last one went away. */
  const onButton = () => {
    const at = (id: string) => usable().findIndex((b) => b.id === id);
    return at(live.current.focus) >= 0 ? at(live.current.focus) : at('play');
  };
  const ok = useRef(createLongPress(() => {
    const seen = live.current.osd || live.current.state === 'failed';
    if (seen && __WEB__) toggle();
    else {
      show();
      if (seen) usable()[onButton()].press();
    }
  }, openList)).current;
  const readTracks = () => player.current ? { audio: player.current.tracks('audio'), text: player.current.tracks('text') } : { audio: [], text: [] };
  const cycle = (kind: TrackKind) => {
    const list = readTracks()[kind];
    const i = nextTrack(kind, list);
    if (i !== undefined) player.current!.setTrack(kind, i);
    setToast(t(kind === 'audio' ? 'player.audio' : 'player.subtitles') + ': ' + (i === undefined ? t('player.no_tracks') : trackLabel(kind, list, i, t('player.off'))));
  };
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(''), 2000);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    dispatcher.setPlayback(true);
    SpatialNavigation.pause();
    const restore = showVideoPlane(host.current!);
    const off = onKey((a) => {
      const now = live.current;
      if (a === 'channel_next' || a === 'channel_prev') return zap(a === 'channel_next' ? 1 : -1), true;
      if (a === 'stop') return stack.pop();
      if (a === 'playpause' || (a === 'play' && !now.playing) || (a === 'pause' && now.playing)) return toggle(), true;
      if (now.tracks) return false; // the panel has its own keys
      if (a === 'back') { // closes the information first, then the channel; that of a failed one stays
        if (!now.osd || now.state === 'failed') return false;
        hider.cancel();
        setOsd(false);
        return true;
      }
      if (a === 'green' || a === 'yellow') return cycle(a === 'green' ? 'audio' : 'text'), true;
      if (a === 'enter') return guides || ok.press(), true; // acts on release, or opens the list when held
      if (__WEB__) return false;
      if (a === 'left' || a === 'right') {
        const next = usable()[onButton() + (a === 'left' ? -1 : 1)];
        show();
        if (now.osd && next) setFocus(next.id);
        return true;
      }
      if (a === 'up' || a === 'down') return zap(a === 'down' ? 1 : -1), true;
      return true;
    }, { layer });
    let guides = false; // the OK that chose a channel in the guide is still down: not for the player
    // The guide opened from here needs the remote's navigation.
    const away = stack.subscribe(() => {
      if (!stack.isTop(layer)) return SpatialNavigation.resume();
      SpatialNavigation.pause();
      guides = enter.held;
    });
    const released = (e: KeyboardEvent) => {
      if (e.keyCode !== 13) return;
      guides = false;
      ok.release();
    };
    window.addEventListener('keyup', released);
    show();
    return () => {
      off();
      away();
      ok.cancel();
      window.removeEventListener('keyup', released);
      hider.cancel();
      restore();
      SpatialNavigation.resume();
      dispatcher.setPlayback(false);
    };
  }, []);

  useEffect(() => savePlace({ lineup, index }), [index]);
  useEffect(() => {
    let gone = false;
    let tries = 0;
    let since = 0; // when it began to play
    let played = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setState('loading');
    setPlaying(true);
    setChannel(undefined);
    const close = () => {
      if (player.current) player.current.close();
      player.current = null;
    };
    const retry = () => {
      close();
      if (since && Date.now() - since > 10000) tries = 0; // it did play: a break in the stream
      since = 0;
      if (++tries > (played ? RETRIES : 1)) return setState('failed'), setOsd(true), hider.cancel();
      setState('loading');
      channels.forget();
      timer = setTimeout(open, tries * 3000); // the provider may still count the last one
    };
    const open = () => channels.at(index).then((c) => {
      if (gone) return;
      if (!c) return setState('failed'); // the playlist got shorter
      setChannel(c);
      const p = (player.current = create(host.current!, true));
      p.onState = (on) => {
        if (on) (since = since || Date.now()), (played = true), setState('ok');
        setPlaying(on);
      };
      p.onBuffering = (n) => setState(n >= 100 ? 'ok' : 'loading');
      p.onError = p.onEnded = retry;
      const s = loadServer();
      p.open((__WEB__ ? location.origin : `http://${s.ip}:${s.port}`) + c.stream_url, 0);
    }).catch(() => gone || retry());
    channels.at(index).then((c) => gone || setChannel(c), () => {}); // the name at once, the stream when the choice settles
    timer = setTimeout(open, SETTLE_MS);
    return () => {
      gone = true;
      clearTimeout(timer);
      close();
    };
  }, [index, opened]);

  const fullscreen = () => void (document.fullscreenElement ? document.exitFullscreen() : host.current!.requestFullscreen()).catch(() => {});
  // The channel plays on under the guide; choosing one there comes back here.
  const browse = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); // it would hide the guide
    setTracks(null);
    openGuide(lineup, (i) => (stack.pop(), setIndex(i), setFocus('play'), show()));
  };
  const has = readTracks();
  const noChoice = nextTrack('audio', has.audio) === undefined && nextTrack('text', has.text) === undefined;
  const canPause = playing && state !== 'failed';
  buttons.current = [
    { id: 'prev', icon: 'back', label: t('iptv.prev'), press: () => zap(-1) },
    { id: 'play', icon: canPause ? 'pause' : 'play', label: t(canPause ? 'player.pause' : 'player.play'), press: toggle },
    { id: 'stop', icon: 'stop', label: t('player.stop'), press: () => stack.pop() },
    { id: 'next', icon: 'forward', label: t('iptv.next'), press: () => zap(1) },
    { id: 'list', icon: 'list', label: t('nav.iptv'), press: openList },
    { id: 'tracks', icon: 'language', label: t('player.tracks'), press: () => (setList(false), setTracks(tracks ? null : readTracks())), off: noChoice },
  ];
  if (guide) buttons.current.push({ id: 'guide', icon: 'calendar', label: t('iptv.guide'), press: browse });
  if (__WEB__ && document.fullscreenEnabled) buttons.current.push({ id: 'fullscreen', icon: 'fullscreen', label: t('player.fullscreen'), press: fullscreen });
  const selected = __WEB__ ? '' : usable()[onButton()].id;
  const Press = __WEB__ ? 'button' : 'div';
  return (
    <div class="player" ref={host} onMouseMove={() => __WEB__ && show()} onDblClick={(e) => __WEB__ && !(e.target as Element).closest('button') && fullscreen()} onClick={onClickNotEnter(() => (setTracks(null), setList(false), show()))}>
      {(osd || state === 'failed') && !list && (
        <div class="player-osd">
          <div class="player-top" />
          <div class="player-bottom">
            <div class="player-info">
              {channel && channel.logo && <img key={channel.logo} class="channel-logo" src={channel.logo} alt="" onError={(e) => ((e.currentTarget as HTMLElement).style.display = 'none')} />}
              <div class="player-info-text">
                <div class="player-title">{channel ? `${channel.number}  ${channel.name}` : '…'}</div>
                {channel && !cur && channel.groups.length > 0 && <div class="player-sub">{channel.groups.join(' · ')}</div>}
                {cur && <div class="player-sub">{hours(cur)}  {cur.title}</div>}
                {cur && cur.text && <div class="player-overview">{cur.text}</div>}
                {next && <div class="player-year">{t('iptv.next_show', { title: `${clock(next.start)} ${next.title}` })}</div>}
              </div>
            </div>
            <div class="player-state" role="status">{state === 'failed' ? t('iptv.failed') : state === 'loading' ? t('iptv.connecting') : ''}</div>
            <div class="player-btns">
              {buttons.current.map((b) => (
                <Press key={b.id} type={__WEB__ ? 'button' : undefined} disabled={__WEB__ && b.off} class={'player-btn' + (b.id === selected ? ' player-btn-on' : '') + (b.off ? ' off' : '')}
                  onClick={(e: Event) => (e.stopPropagation(), onClickNotEnter(() => (show(), b.off || b.press()))())}>
                  <div class="player-btn-ico"><Icon name={b.icon} /></div>
                  <div class="player-btn-label">{b.label}</div>
                </Press>
              ))}
            </div>
            {!__WEB__ && <div class="player-hints">{t('iptv.hints')}  |  {t('player.hints')}</div>}
          </div>
        </div>
      )}
      {toast && <div class="player-toast">{toast}</div>}
      {list && <ChannelList index={index} total={total} channelAt={channels.at} onClose={() => setList(false)} onPick={(i) => {
        setList(false);
        setIndex(i);
        setFocus('play');
        show();
      }} />}
      {tracks && <TrackPanel audio={tracks.audio} text={tracks.text} onClose={() => setTracks(null)} onPick={(k, i) => {
        if (player.current) player.current.setTrack(k, i);
        setTracks(readTracks());
      }} />}
    </div>
  );
}
