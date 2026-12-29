import { useState } from 'react';
import type { Track } from '../../../src/domain/types.ts';
import { Btn, LinkBtn, Press, RoundBtn } from '../components/Button.tsx';
import { TrackIcon } from '../components/Track.tsx';
import { api } from '../lib/api.ts';
import { clock, mins } from '../lib/format.ts';
import { sortByFlow, withStatus } from '../lib/playlists.ts';
import { pathTo } from '../lib/route.ts';
import { openTrackInfo } from '../modals/modals.tsx';
import { play, player, toggle } from '../state/player.ts';
import { refresh } from '../state/studio.ts';
import { attempt } from '../state/ui.ts';
import type { TabProps } from './ProjectPage.tsx';

export function OrderTab({ project: p, locked }: TabProps) {
  const [dragged, setDragged] = useState<Track | null>(null),
    [over, setOver] = useState<string | null>(null),
    nowId = player.use((s) => s.track?.id);
  const list = withStatus(p, 'accepted');
  if (!list.length)
    return (
      <div>
        <p className="lead">아직 고른 곡이 없어요.</p>
        <LinkBtn className="go" href={pathTo(p.id, 'pick')}>
          듣고 고르기
        </LinkBtn>
      </div>
    );
  const save = async (tracks: Track[]) => {
    await api('PATCH', `projects/${p.id}`, {
      order: [...tracks, ...p.tracks.filter((t) => t.status !== 'accepted')].map((t) => t.id),
    });
    await refresh();
  };
  const move = (track: Track, to: number) => {
    const rest = list.filter((t) => t !== track);
    rest.splice(to, 0, track);
    return save(rest);
  };
  const drop = (target: Track, to: number) => {
    const track = list.find((t) => t.id === dragged?.id);
    setOver(null);
    setDragged(null);
    if (track && track !== target) void attempt(() => move(track, to));
  };
  return (
    <>
      <p className="lead">첫 곡이 제일 중요해요. 가장 좋은 곡을 맨 위로 올려 주세요. 지금 {mins(p.seconds)}이에요.</p>
      <ol className="tracks">
        {list.map((t, i) => (
          <li
            key={t.id}
            className={`${t.id === nowId ? 'on' : ''} ${t.id === over ? 'over' : ''}`}
            draggable={!locked}
            onDragStart={() => setDragged(t)}
            onDragEnd={() => {
              setOver(null);
              setDragged(null);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              if (over !== t.id) setOver(t.id);
            }}
            onDrop={(e) => {
              e.preventDefault();
              drop(t, i);
            }}
          >
            <span className="n">{i + 1}</span>
            <Press className="round" aria-label={`${t.name} 재생`} run={() => (nowId === t.id ? toggle() : play(t, p))}>
              <TrackIcon id={t.id} />
            </Press>
            <div>
              <b>{t.name}</b>
              <small>{clock(t.duration)}</small>
            </div>
            <small>{t.bpm && `${t.bpm} BPM`}</small>
            <span className="line updown">
              <RoundBtn icon="up" label={`${t.name} 위로`} disabled={locked || i === 0} run={() => move(t, i - 1)} />
              <RoundBtn
                icon="down"
                label={`${t.name} 아래로`}
                disabled={locked || i === list.length - 1}
                run={() => move(t, i + 1)}
              />
            </span>
            <RoundBtn icon="more" label={`${t.name} 정보`} run={() => openTrackInfo(p, t)} />
          </li>
        ))}
      </ol>
      <div className="line gap">
        <Btn disabled={locked} run={() => save(sortByFlow(list))}>
          빠르기가 이어지게 정렬
        </Btn>
        <LinkBtn className="go" href={pathTo(p.id, 'publish')}>
          표지와 영상 만들기
        </LinkBtn>
      </div>
    </>
  );
}
