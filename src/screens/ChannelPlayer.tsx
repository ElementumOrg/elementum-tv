// Live TV: like Player.tsx, but with channels to switch instead of a position to seek.
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { SpatialNavigation } from '@noriginmedia/norigin-spatial-navigation';
import { LayerContext, stack } from '../nav/stack';
import { onClickNotEnter, onKey } from '../nav/keys';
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
import { channelPage, clock, createChannels, hours, showsAfter, showsAt, step, useNow, type Channel, type Lineup } from './iptv-util';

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
  const channels = useRef(createChannels((page) => channelPage(lineup, page))).current;
  const player = useRef<Player | null>(null);
  const hider = useRef(createHider(() => setOsd(false))).current;
  const now = useNow();
  const cur = channel && showsAt(channel.programmes, now);
  const next = channel && showsAfter(channel.programmes, now);
  const live = useRef({ osd, tracks, state, playing, total });
  live.current = { osd, tracks, state, playing, total };

  const show = () => (setOsd(true), hider.poke());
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
  const ok = useRef(createLongPress(() => (live.current.osd ? toggle() : show()), openList)).current;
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
      if (a === 'green' || a === 'yellow') return cycle(a === 'green' ? 'audio' : 'text'), true;
      if (a === 'enter') return ok.press(), true; // acts on release, or opens the list when held
      if (__WEB__) return false;
      // The remote's arrows go through the list as it is on the screen; its channel keys go by number.
      if (a === 'up' || a === 'down') return zap(a === 'down' ? 1 : -1), true;
      return a !== 'back'; // Back closes the layer
    }, { layer });
    const released = (e: KeyboardEvent) => e.keyCode === 13 && ok.release();
    window.addEventListener('keyup', released);
    show();
    return () => {
      off();
      ok.cancel();
      window.removeEventListener('keyup', released);
      hider.cancel();
      restore();
      SpatialNavigation.resume();
      dispatcher.setPlayback(false);
    };
  }, []);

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
    openGuide(lineup, (i) => (stack.pop(), setIndex(i), show()));
  };
  const button = (icon: IconName, label: string, press: () => void, disabled = false) => (
    <button type="button" class="player-btn" disabled={disabled} onClick={(e) => (e.stopPropagation(), show(), press())}>
      <div class="player-btn-ico"><Icon name={icon} /></div>
      <div class="player-btn-label">{label}</div>
    </button>
  );
  const has = readTracks();
  const noChoice = nextTrack('audio', has.audio) === undefined && nextTrack('text', has.text) === undefined;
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
            {__WEB__ && (
              <div class="player-btns">
                {button('back', t('iptv.prev'), () => zap(-1))}
                {button(playing && state !== 'failed' ? 'pause' : 'play', t(playing && state !== 'failed' ? 'player.pause' : 'player.play'), toggle)}
                {button('stop', t('player.stop'), () => stack.pop())}
                {button('forward', t('iptv.next'), () => zap(1))}
                {button('list', t('nav.iptv'), openList)}
                {button('language', t('player.tracks'), () => (setList(false), setTracks(tracks ? null : readTracks())), noChoice)}
                {guide && button('calendar', t('iptv.guide'), browse)}
                {button('fullscreen', t('player.fullscreen'), fullscreen)}
              </div>
            )}
            {!__WEB__ && <div class="player-hints">{t('iptv.hints')}  |  {t('player.hints')}</div>}
          </div>
        </div>
      )}
      {toast && <div class="player-toast">{toast}</div>}
      {list && <ChannelList index={index} total={total} channelAt={channels.at} onClose={() => setList(false)} onPick={(i) => {
        setList(false);
        setIndex(i);
        show();
      }} />}
      {tracks && <TrackPanel audio={tracks.audio} text={tracks.text} onClose={() => setTracks(null)} onPick={(k, i) => {
        if (player.current) player.current.setTrack(k, i);
        setTracks(readTracks());
      }} />}
    </div>
  );
}
