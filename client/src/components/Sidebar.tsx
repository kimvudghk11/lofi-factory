import type { ProjectSummary } from '../../../src/domain/types.ts';
import { api } from '../lib/api.ts';
import { count, when } from '../lib/format.ts';
import { GROUP_KEYS, groupOf, GROUPS, isLive, nextStep, videoOf } from '../lib/playlists.ts';
import { pathTo, type Route } from '../lib/route.ts';
import { poll, studio, wakeEngine } from '../state/studio.ts';
import { closeModal, openModal, toast } from '../state/ui.ts';
import { Press } from './Button.tsx';
import { Icon, type IconName } from './Icon.tsx';
import { ModalActions } from './Modal.tsx';
import { Cover, Fold, PlayProject, privacyOf, WorkStatus } from './Playlist.tsx';

const MENU: [href: string, label: string, icon: IconName, page: string][] = [
  ['#/', '피드', 'home', 'feed'],
  ['#/new', '만들기', 'chat', 'new'],
  ['#/refs', '참고 영상', 'star', 'refs'],
  ['#/channel', '내 채널', 'play', 'channel'],
  ['#/guide', '채널 키우기', 'chart', 'guide'],
];

function Item({ project: p, current }: { project: ProjectSummary; current: boolean }) {
  const video = videoOf(
    studio.use((s) => s.channel),
    p,
  );
  const line = !p.count
    ? '아직 곡이 없어요'
    : video
      ? video.publishAt && video.privacy !== 'public'
        ? `${when(video.publishAt)} 공개`
        : `${privacyOf(video)}, 조회 ${count(video.views)}회`
      : `${p.count}곡`;
  return (
    <div className="mineitem">
      <a href={pathTo(p.id, nextStep(p).tab)} aria-current={current ? 'page' : undefined}>
        <Cover project={p} />
        <span>
          <b>{p.title}</b>
          <small>{line}</small>
          <WorkStatus id={p.id} />
        </span>
      </a>
      {p.count > 0 && <PlayProject project={p} />}
    </div>
  );
}

function EngineButton() {
  const on = studio.use((s) => s.engineOn),
    offline = studio.use((s) => s.offline);
  if (offline)
    return (
      <button className="engine">
        <b>연결이 끊겼어요</b>
        <small>npm start로 다시 켜 주세요</small>
      </button>
    );
  const turnOff = async () => {
    await api('POST', 'engine', { on: false });
    closeModal();
    await poll();
    toast('엔진을 껐어요. 즐겜하세요!');
  };
  const ask = () => {
    const left = studio.get().jobs.filter((j) => isLive(j) && j.kind === 'generate').length;
    openModal(
      '음악 엔진을 끌까요?',
      <>
        <p>
          {left
            ? `남은 작업 ${left}개는 그대로 있다가 다시 켜면 이어서 만들어요. PC나 앱을 끄면 사라져요.`
            : '그래픽카드 메모리를 게임에 돌려줘요.'}
        </p>
        <ModalActions label="끄기" run={turnOff} />
      </>,
    );
  };
  const turnOn = async () => {
    await wakeEngine();
    await poll();
    toast('음악 엔진을 켰어요');
  };
  return (
    <Press className={`engine ${on ? 'on' : ''}`} run={on ? ask : turnOn}>
      <b>{on ? '음악 엔진 켜짐' : '음악 엔진 꺼짐'}</b>
      <small>{on ? '게임할 땐 눌러서 꺼 주세요' : '곡을 만들 때 켜져요'}</small>
    </Press>
  );
}

export function Sidebar({ route }: { route: Route }) {
  const projects = studio.use((s) => s.state?.projects) ?? [],
    jobs = studio.use((s) => s.jobs),
    channel = studio.use((s) => s.channel);
  return (
    <div className="side">
      <a className="logo" href="#/">
        <img className="face" src="art/basset-face.png" alt="" />
        lofi-factory
      </a>
      <nav className="nav" aria-label="메뉴">
        {MENU.map(([href, label, icon, page]) => (
          <a key={href} href={href} aria-current={route.page === page ? 'page' : undefined}>
            <Icon name={icon} />
            {label}
          </a>
        ))}
      </nav>
      <div className="mine">
        <h2>내 플리</h2>
        {GROUP_KEYS.map((g) => {
          const list = projects.filter((p) => groupOf(p, jobs, channel) === g);
          return (
            <Fold key={g} id={`${g}s`} title={GROUPS[g]} size={list.length} closed={g === 'keep'} tone={g}>
              {list.map((p) => (
                <Item key={p.id} project={p} current={p.id === route.id} />
              ))}
            </Fold>
          );
        })}
      </div>
      <EngineButton />
    </div>
  );
}
