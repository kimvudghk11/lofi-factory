import { useState } from 'react';
import type { Job, ProjectSummary } from '../../../src/domain/types.ts';
import { Btn, External, LinkBtn } from '../components/Button.tsx';
import { PromptBox } from '../components/Chat.tsx';
import { Cover, PlayProject, privacyOf, StatusBadge, watchUrl, WorkStatus } from '../components/Playlist.tsx';
import { count, mins, when } from '../lib/format.ts';
import {
  focusOf,
  GROUP_KEYS,
  groupOf,
  GROUPS,
  isLive,
  nextStep,
  progressOf,
  videoOf,
  type Group,
} from '../lib/playlists.ts';
import { pathTo, type Tab } from '../lib/route.ts';
import { openJobs } from '../modals/modals.tsx';
import { draft, think } from '../state/draft.ts';
import { setKeep, studio } from '../state/studio.ts';

function Row({ project: p, group }: { project: ProjectSummary; group: Group }) {
  const video = videoOf(
      studio.use((s) => s.channel),
      p,
    ),
    { label, tab } = nextStep(p);
  const songs = !p.count
    ? '아직 곡이 없어요'
    : p.seconds
      ? `고른 ${p.picked}곡, ${mins(p.seconds)}`
      : `${p.count}곡, 아직 안 골랐어요`;
  const action = {
    work: <LinkBtn href={pathTo(p.id, tab)}>{p.count ? label : '과정 보기'}</LinkBtn>,
    empty: <LinkBtn href={pathTo(p.id, 'make')}>곡 만들기</LinkBtn>,
    keep: <Btn run={() => setKeep(p.id, false)}>꺼내기</Btn>,
    booked: <LinkBtn href={pathTo(p.id, 'publish')}>예약 확인</LinkBtn>,
    up: (
      <External className="btn" href={video ? watchUrl(video.id) : ''}>
        유튜브에서 보기
      </External>
    ),
  }[group];
  return (
    <li>
      <a className="open" href={pathTo(p.id, tab)}>
        <Cover project={p} />
        <span>
          <b>{p.title}</b>
          <small>{songs}</small>
        </span>
      </a>
      <div className="state">
        <StatusBadge group={group} />
        {group === 'booked' && video?.publishAt && <small>{when(video.publishAt)}</small>}
        {group === 'up' && video && video.privacy !== 'public' && <small>{privacyOf(video)}</small>}
        <WorkStatus id={p.id} />
      </div>
      <span className="num views">{group === 'up' && video ? count(video.views) : ''}</span>
      <span>{p.count > 0 && <PlayProject project={p} />}</span>
      {action}
    </li>
  );
}

function Playlists() {
  const projects = studio.use((s) => s.state?.projects) ?? [],
    jobs = studio.use((s) => s.jobs),
    channel = studio.use((s) => s.channel);
  const [picked, setPicked] = useState<Group | 'all'>('all');
  const rows = GROUP_KEYS.flatMap((group) =>
    projects.filter((p) => groupOf(p, jobs, channel) === group).map((project) => ({ project, group })),
  );
  const size = (g: Group) => rows.filter((r) => r.group === g).length;
  // 고른 상태의 플리가 모두 옮겨 가면 전체를 보여 준다.
  const shown = picked !== 'all' && size(picked) ? picked : 'all';
  if (!rows.length) return <p className="lead">아래에 느낌을 적으면 첫 플리가 만들어져요.</p>;
  return (
    <section className="library" aria-label="내 플리">
      <div className="groups">
        <button type="button" aria-pressed={shown === 'all'} onClick={() => setPicked('all')}>
          전체 <i>{rows.length}</i>
        </button>
        {GROUP_KEYS.filter(size).map((g) => (
          <button key={g} type="button" aria-pressed={shown === g} onClick={() => setPicked(g)}>
            <span className={`dot ${g}`} />
            {GROUPS[g]} <i>{size(g)}</i>
          </button>
        ))}
      </div>
      <div className="plays">
        <div className="head" aria-hidden="true">
          <span>플리</span>
          <span>상태</span>
          <span className="num views">조회수</span>
          <span />
          <span />
        </div>
        <ul>
          {rows
            .filter((r) => shown === 'all' || r.group === shown)
            .map((r) => (
              <Row key={r.project.id} {...r} />
            ))}
        </ul>
      </div>
    </section>
  );
}

function NextUp({ project: p }: { project: ProjectSummary }) {
  const steps: [text: string, tab: Tab, done: boolean][] = [
    ['곡 만들기', 'make', p.count >= p.needed],
    [`듣고 ${p.needed}곡 고르기`, 'pick', p.seconds >= p.targetMinutes * 60],
    ['표지 고르고 영상 만들기', 'publish', p.rendered],
    ['유튜브에 올리기', 'publish', false],
  ];
  const now = steps.findIndex(([, , done]) => !done),
    [text, tab] = steps[now];
  return (
    <section className="card nextup">
      <h2>다음 할 일</h2>
      <a className="name" href={pathTo(p.id, tab)}>
        {p.title}
      </a>
      <ol>
        {steps.map(([step, , done], i) => (
          <li key={step} className={done ? 'done' : i === now ? 'here' : ''}>
            {step}
          </li>
        ))}
      </ol>
      <LinkBtn className="go" href={pathTo(p.id, tab)}>
        {text}
      </LinkBtn>
    </section>
  );
}

/** 곡과 영상은 따로 줄을 서므로 줄도 따로 보여 준다. */
function Queue() {
  const live = studio.use((s) => s.jobs).filter(isLive),
    projects = studio.use((s) => s.state?.projects) ?? [],
    engineOn = studio.use((s) => s.engineOn);
  if (!live.length) return null;
  const lane = (title: string, kind: Job['kind']) => {
    const jobs = live
      .filter((j) => j.kind === kind)
      .sort((a, b) => Number(b.state === 'running') - Number(a.state === 'running'));
    if (!jobs.length) return null;
    return (
      <>
        <h3>{title}</h3>
        <ol>
          {jobs.map((j) => {
            const running = j.state === 'running',
              waiting = j.local && engineOn === false ? '엔진을 켜면 시작' : '대기 중';
            return (
              <li key={j.id} className={running ? 'run' : ''}>
                <Cover project={projects.find((p) => p.id === j.projectId) ?? { id: j.projectId, cover: null }} />
                <div>
                  <b>{j.title}</b>
                  <small>
                    {[running ? (kind === 'upload' ? `${j.step} 올리는 중` : '만드는 중') : waiting, progressOf(j)]
                      .filter(Boolean)
                      .join(', ')}
                  </small>
                  {running && <progress max={100} value={j.pct} aria-label={`${j.title} 진행률`} />}
                </div>
              </li>
            );
          })}
        </ol>
      </>
    );
  };
  return (
    <section className="card queue">
      <div className="top">
        <h2>
          작업 대기 <i>{live.length}</i>
        </h2>
        <button type="button" className="undo" onClick={openJobs}>
          관리
        </button>
      </div>
      {lane('곡', 'generate')}
      {lane('영상', 'render')}
      {lane('유튜브', 'upload')}
    </section>
  );
}

function ChannelCard() {
  const channel = studio.use((s) => s.channel);
  if (!channel) return null;
  const comments = channel.comments.filter((c) => !c.mine).slice(0, 3);
  return (
    <a className="card" href="#/channel">
      <h2>내 채널</h2>
      <p>
        조회 {count(channel.videos.reduce((sum, v) => sum + v.views, 0))}회, 구독자 {count(channel.subscribers)}명
      </p>
      {comments.map((c) => (
        <p key={c.id} className="cm">
          <b>{c.author}</b> {c.text.slice(0, 80)}
        </p>
      ))}
    </a>
  );
}

export function FeedPage() {
  const projects = studio.use((s) => s.state?.projects) ?? [],
    jobs = studio.use((s) => s.jobs),
    channel = studio.use((s) => s.channel);
  const [text, setText] = useState(draft.get().feeling),
    focus = focusOf(projects, jobs, channel);
  const send = (feeling: string) => {
    void think(feeling);
    location.hash = '#/new';
  };
  return (
    <>
      <div className="feed">
        <Playlists />
        <aside>
          {focus && <NextUp project={focus} />}
          <Queue />
          <ChannelCard />
        </aside>
      </div>
      <PromptBox slim placeholder="오늘은 어떤 플리 만들까요?" value={text} onChange={setText} onSend={send} />
    </>
  );
}
