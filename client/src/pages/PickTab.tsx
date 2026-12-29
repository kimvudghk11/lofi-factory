import { useState } from 'react';
import type { ProjectView, Track } from '../../../src/domain/types.ts';
import { Btn, LinkBtn, Press, RoundBtn } from '../components/Button.tsx';
import { Icon } from '../components/Icon.tsx';
import { Cover } from '../components/Playlist.tsx';
import { TrackIcon, UnheardDot, VoteButtons } from '../components/Track.tsx';
import { api } from '../lib/api.ts';
import { about, clock } from '../lib/format.ts';
import { jobsOf, withStatus } from '../lib/playlists.ts';
import { pathTo } from '../lib/route.ts';
import { openTrackInfo } from '../modals/modals.tsx';
import { play, player, setSample, toggle, vote } from '../state/player.ts';
import { refresh, studio } from '../state/studio.ts';
import { toast } from '../state/ui.ts';
import type { TabProps } from './ProjectPage.tsx';

const FILTERS = { all: '전체', new: '안 들은 곡', good: '좋아요', out: '뺀 곡' };
type Filter = keyof typeof FILTERS;
const matches = (filter: Filter, t: Track, heard: ReadonlySet<string>) =>
  ({
    all: true,
    new: t.status !== 'rejected' && !heard.has(t.id),
    good: t.status === 'accepted',
    out: t.status === 'rejected',
  })[filter];

function Empty({ project: p }: { project: ProjectView }) {
  const waiting =
      jobsOf(
        studio.use((s) => s.jobs),
        p.id,
      ).length > 0,
    engineOn = studio.use((s) => s.engineOn);
  return (
    <div className="wait">
      <img src="art/basset-sit.png" alt="" />
      <b>아직 들을 곡이 없어요</b>
      <p>
        {waiting
          ? engineOn
            ? '앞 곡이 끝나면 만들기 시작해요.'
            : '음악 엔진을 켜면 이어서 만들어요.'
          : '먼저 곡을 만들어 주세요.'}
      </p>
      <LinkBtn className="go" href={pathTo(p.id, 'make')}>
        만들기로 가기
      </LinkBtn>
    </div>
  );
}

/** 방금 뺀 곡의 이유를 묻는다. 다음에 소리를 바꿀 때 함께 보낸다. */
function WhyRejected({ project: p }: { project: ProjectView }) {
  const id = player.use((s) => s.lastRejected),
    reasons = studio.use((s) => s.state?.why) ?? [],
    track = p.tracks.find((t) => t.id === id);
  if (track?.status !== 'rejected') return null;
  const picked = track.why ?? [];
  const pick = async (reason: string) => {
    await api('PATCH', `projects/${p.id}/tracks/${track.id}`, {
      why: picked.includes(reason) ? picked.filter((x) => x !== reason) : [...picked, reason],
    });
    await refresh();
  };
  return (
    <div className="why">
      <p>{track.name}, 뭐가 별로였어요?</p>
      {reasons.map((r) => (
        <Press key={r} className="chip" aria-pressed={picked.includes(r)} run={() => pick(r)}>
          {r}
        </Press>
      ))}
      <Press className="undo" run={() => vote(track, 'rejected', p)}>
        되돌리기
      </Press>
    </div>
  );
}

function Song({
  project: p,
  track: t,
  no,
  onPlay,
}: {
  project: ProjectView;
  track: Track;
  no: number;
  onPlay: () => unknown;
}) {
  const current = player.use((s) => s.track?.id === t.id);
  return (
    <li className={`${t.status} ${current ? 'on' : ''}`}>
      <Press className="song" aria-label={`${t.name} 재생`} run={onPlay}>
        <span className="no">{no}</span>
        <span className="pic">
          <Cover project={p} />
          <i>
            <TrackIcon id={t.id} />
          </i>
        </span>
        <span className="tt">
          <b>
            {t.name}
            <UnheardDot id={t.id} />
          </b>
          <small className="mini">{about(t)}</small>
          {!!t.issues?.length && <small className="warn">{t.issues.join(', ')}</small>}
        </span>
        <span className="num">{t.bpm && `${t.bpm} BPM`}</span>
        <span className="num">{clock(t.duration)}</span>
      </Press>
      <VoteButtons track={t} project={p} />
      <RoundBtn icon="more" label={`${t.name} 정보`} run={() => openTrackInfo(p, t)} />
    </li>
  );
}

export function PickTab({ project: p }: TabProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const heard = player.use((s) => s.heard),
    sample = player.use((s) => s.sample),
    nowId = player.use((s) => s.track?.id),
    playing = player.use((s) => !s.paused && s.deck?.project.id === p.id);
  if (!p.tracks.length) return <Empty project={p} />;
  // 듣는 중인 곡은 다 들어도 목록에서 바로 사라지지 않게 둔다.
  const list = p.tracks.filter((t) => matches(filter, t, heard) || (filter === 'new' && t.id === nowId)),
    rejected = filter === 'out';
  const ids = list.filter((t) => rejected || t.status !== 'rejected').map((t) => t.id);
  const start = (t: Track) => (nowId === t.id ? toggle() : play(t, p, ids.includes(t.id) ? ids : undefined, rejected));
  const first = list.find((t) => ids.includes(t.id) && !heard.has(t.id)) ?? list.find((t) => ids.includes(t.id));
  const autopick = async () => {
    await api('POST', `projects/${p.id}/autopick`);
    await refresh();
    toast('검사를 통과한 곡으로 채웠어요. 듣고 바꿔 주세요');
  };
  return (
    <div className="pick">
      <div className="bar">
        {first && (
          <Press
            className="round solid big-play"
            aria-label={`${p.title} 이어 듣기`}
            title="안 들은 곡부터 이어 들어요"
            run={() => (nowId && player.get().deck?.project.id === p.id ? toggle() : play(first, p, ids, rejected))}
          >
            <Icon name={playing ? 'pause' : 'play'} />
          </Press>
        )}
        <button
          type="button"
          className="switch"
          role="switch"
          aria-checked={sample}
          title="곡마다 가운데 30초만 듣고 넘어가요"
          onClick={() => setSample(!sample)}
        >
          맛보기
        </button>
        <select
          className="pickview"
          aria-label="보여 줄 곡"
          value={filter}
          onChange={(e) => setFilter(e.target.value as Filter)}
        >
          {(Object.keys(FILTERS) as Filter[]).map((k) => (
            <option key={k} value={k}>
              {FILTERS[k]} {p.tracks.filter((t) => matches(k, t, heard)).length}
            </option>
          ))}
        </select>
        {p.seconds >= p.targetMinutes * 60 ? (
          <LinkBtn className="go" href={pathTo(p.id, 'order')}>
            순서 정하기
          </LinkBtn>
        ) : (
          withStatus(p, 'candidate').length > 0 && <Btn run={autopick}>나머지 알아서 채우기</Btn>
        )}
      </div>
      <WhyRejected project={p} />
      {list.length ? (
        <>
          <div className="cols" aria-hidden="true">
            <span>#</span>
            <span>제목</span>
            <span>빠르기</span>
            <span>길이</span>
          </div>
          <ul className="songs" key={filter}>
            {list.map((t, i) => (
              <Song key={t.id} project={p} track={t} no={i + 1} onPlay={() => start(t)} />
            ))}
          </ul>
        </>
      ) : (
        <p className="lead">여기에는 곡이 없어요.</p>
      )}
    </div>
  );
}
