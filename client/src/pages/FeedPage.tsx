import type { ReactNode } from 'react';
import type { ProjectSummary } from '../../../src/domain/types.ts';
import { Btn, External, LinkBtn } from '../components/Button.tsx';
import { Icon } from '../components/Icon.tsx';
import { Cover, Face, Fold, PlayProject, videoLine, watchUrl, WorkStatus } from '../components/Playlist.tsx';
import { count } from '../lib/format.ts';
import { groupOf, GROUPS, isLive, nextStep, videoOf, type Group } from '../lib/playlists.ts';
import { pathTo, type Tab } from '../lib/route.ts';
import { openJobs } from '../modals/modals.tsx';
import { setKeep, studio } from '../state/studio.ts';

function Post({ project: p }: { project: ProjectSummary }) {
  const { label, tab } = nextStep(p);
  return (
    <article className="post">
      <header>
        <Face />
        <div>
          <b>{p.title}</b>
          <small>
            {p.count ? `${p.count}곡 중 ${p.picked}곡 골랐고, 안 고른 곡이 ${p.waiting}개 있어요` : '아직 곡이 없어요'}
          </small>
          <WorkStatus id={p.id} />
        </div>
        {p.count > 0 && <PlayProject project={p} className="solid" />}
      </header>
      <a className="big" href={pathTo(p.id, tab)} aria-label={p.title}>
        {p.cover ? (
          <Cover project={p} alt={`${p.title} 표지`} />
        ) : (
          <img className="dog" src="art/basset-sit.png" alt="" />
        )}
      </a>
      <footer>
        <LinkBtn className="go" href={pathTo(p.id, tab)}>
          {p.count ? label : '만드는 과정 보기'}
        </LinkBtn>
        {tab !== 'make' && <LinkBtn href={pathTo(p.id, 'make')}>곡 더 만들기</LinkBtn>}
        <Btn run={() => setKeep(p.id, true)}>보관</Btn>
      </footer>
    </article>
  );
}
const Row = ({ project: p, text, children }: { project: ProjectSummary; text: string; children: ReactNode }) => (
  <div className="rowp">
    <a href={pathTo(p.id, p.count ? 'pick' : 'make')}>
      <Cover project={p} />
      <span>
        <b>{p.title}</b>
        <small>{text}</small>
        <WorkStatus id={p.id} />
      </span>
    </a>
    {p.count > 0 && <PlayProject project={p} />}
    {children}
  </div>
);

function NextSteps({ project: p }: { project: ProjectSummary }) {
  const steps: [text: string, tab: Tab, done: boolean][] = [
    [`곡 ${p.count}개 만들기`, 'make', p.count >= p.needed],
    [`듣고 ${p.needed}곡 고르기`, 'pick', p.seconds >= p.targetMinutes * 60],
    ['표지 고르고 영상 만들기', 'publish', p.rendered],
    ['유튜브에 올리기', 'publish', false],
  ];
  return (
    <>
      <h2>다음 할 일: {p.title}</h2>
      <ol className="steps">
        {steps.map(([text, tab, done]) => (
          <li key={text} className={done ? 'done' : ''}>
            <a href={pathTo(p.id, tab)}>{text}</a>
          </li>
        ))}
      </ol>
    </>
  );
}
function ChannelCard() {
  const channel = studio.use((s) => s.channel);
  if (!channel) return null;
  const comments = channel.comments.filter((c) => !c.mine).slice(0, 3);
  return (
    <a className="chan" href="#/channel">
      <h2>내 채널</h2>
      <p>
        조회 {count(channel.videos.reduce((sum, v) => sum + v.views, 0))}회, 구독자 {count(channel.subscribers)}명
      </p>
      {comments.length ? (
        comments.map((c) => (
          <p key={c.id} className="cm">
            <b>{c.author}</b> {c.text.slice(0, 80)}
          </p>
        ))
      ) : (
        <small>아직 받은 댓글이 없어요</small>
      )}
    </a>
  );
}

export function FeedPage() {
  const projects = studio.use((s) => s.state?.projects) ?? [],
    jobs = studio.use((s) => s.jobs),
    channel = studio.use((s) => s.channel);
  const of = (g: Group) => projects.filter((p) => groupOf(p, jobs, channel) === g),
    work = of('work'),
    up = of('up'),
    empty = of('empty'),
    keep = of('keep');
  const live = jobs.filter(isLive),
    running = live.filter((j) => j.state === 'running'),
    focus = work.find((p) => p.count) ?? work[0] ?? empty[0];
  return (
    <div className="feedcols">
      <div>
        <a className="ask" href="#/new">
          <Face />
          <span>오늘은 어떤 플리 만들까요?</span>
          <i className="send">
            <Icon name="up" />
          </i>
        </a>
        <Fold id="workf" title={GROUPS.work} size={work.length}>
          {work.map((p) => (
            <Post key={p.id} project={p} />
          ))}
        </Fold>
        <Fold id="upf" title={GROUPS.up} size={up.length}>
          <div className="soon">
            {up.map((p) => {
              const video = videoOf(channel, p)!;
              return (
                <Row key={p.id} project={p} text={videoLine(video)}>
                  <External className="btn" href={watchUrl(video.id)}>
                    유튜브에서 보기
                  </External>
                </Row>
              );
            })}
          </div>
        </Fold>
        <Fold id="emptyf" title={GROUPS.empty} size={empty.length}>
          <div className="soon">
            {empty.map((p) => (
              <Row key={p.id} project={p} text="아직 곡이 없어요">
                <Btn run={() => setKeep(p.id, true)}>보관</Btn>
              </Row>
            ))}
          </div>
        </Fold>
        <Fold id="keepf" title={GROUPS.keep} size={keep.length} closed>
          <div className="soon">
            {keep.map((p) => (
              <Row key={p.id} project={p} text={`${p.count}곡 보관 중`}>
                <Btn run={() => setKeep(p.id, false)}>꺼내기</Btn>
              </Row>
            ))}
          </div>
        </Fold>
        {!projects.length && <p className="lead">위에 느낌을 적으면 첫 플리가 만들어져요.</p>}
      </div>
      <aside>
        <ChannelCard />
        {focus && <NextSteps project={focus} />}
        {live.length > 0 && (
          <div className="gap">
            <h2>{running.length ? '지금 만드는 중' : '기다리는 작업'}</h2>
            {running.map((j) => (
              <div key={j.id} className="job">
                <b>{j.title}</b>
                <WorkStatus id={j.projectId} />
              </div>
            ))}
            <Btn run={openJobs}>작업 {live.length}개 보기</Btn>
          </div>
        )}
      </aside>
    </div>
  );
}
