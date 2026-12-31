import { useEffect } from 'react';
import { clock } from '../lib/format.ts';
import { pathTo } from '../lib/route.ts';
import { currentTrack, jump, player, seek, setVolume, step, toggle, toggleMute, vote } from '../state/player.ts';
import { attempt, closeModal, ui } from '../state/ui.ts';
import { Press, RoundBtn } from './Button.tsx';
import { Icon } from './Icon.tsx';
import { Cover, Face } from './Playlist.tsx';
import { VoteButtons } from './Track.tsx';

function onKey(e: KeyboardEvent) {
  const on = (selector: string) => e.target instanceof Element && e.target.closest(selector);
  if (ui.get().modal) {
    if (e.key === 'Escape') closeModal();
    return;
  }
  if (on('input:not([type=range]),select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
  const { deck } = player.get(),
    track = currentTrack(),
    key = e.key.toLowerCase();
  if (e.code === 'Space' && !on('button,a,summary')) {
    e.preventDefault();
    void attempt(toggle);
  } else if (key === 'a' && track && deck) void attempt(() => vote(track, 'accepted', deck.project));
  else if (key === 'x' && track && deck) void attempt(() => vote(track, 'rejected', deck.project));
  else if (key === 'm') toggleMute();
  else if (key === 'n') step(1);
  else if (key === 'b') step(-1);
  else if (key === 'arrowright' && !on('input')) jump(10);
  else if (key === 'arrowleft' && !on('input')) jump(-10);
}

export function PlayerBar() {
  const { track, deck, paused, time, volume, muted } = player.use((s) => s),
    level = muted ? 0 : volume;
  useEffect(() => {
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  const latest = deck?.project.tracks.find((t) => t.id === track?.id);
  return (
    <footer className="now" aria-label="재생">
      {deck ? <Cover project={deck.project} /> : <Face />}
      <a className="nowtext" title="이 플리 열기" href={deck ? pathTo(deck.project.id, 'pick') : undefined}>
        <b>{track?.name ?? '재생을 누르면 바로 나와요'}</b>
        <small>{track && deck && `${clock(time)} / ${clock(track.duration)}, ${deck.project.title}`}</small>
      </a>
      <div id="nowVotes">{latest && deck && <VoteButtons track={latest} project={deck.project} named={false} />}</div>
      <RoundBtn
        id="prev"
        icon="prev"
        label="이전 곡"
        run={() => {
          step(-1);
        }}
      />
      <Press className="round solid" aria-label={paused ? '재생' : '멈춤'} run={toggle}>
        <Icon name={paused ? 'play' : 'pause'} />
      </Press>
      <RoundBtn
        icon="next"
        label="다음 곡"
        run={() => {
          step(1);
        }}
      />
      <div className="vol">
        <RoundBtn
          icon={level === 0 ? 'mute' : level < 50 ? 'volumeLow' : 'volume'}
          label={level === 0 ? '소리 켜기 (M)' : '음소거 (M)'}
          run={toggleMute}
        />
        <input
          type="range"
          aria-label="음량"
          min={0}
          max={100}
          value={level}
          onChange={(e) => setVolume(+e.target.value)}
        />
      </div>
      <input
        id="seek"
        type="range"
        min={0}
        max={1000}
        aria-label="재생 위치"
        value={track ? (time / track.duration) * 1000 : 0}
        onChange={(e) => {
          if (track) seek((+e.target.value / 1000) * track.duration);
        }}
      />
    </footer>
  );
}
