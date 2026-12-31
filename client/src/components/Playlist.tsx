import type { ReactNode } from 'react';
import type { Video } from '../../../src/domain/types.ts';
import { count } from '../lib/format.ts';
import { GROUPS, workLines, type Group } from '../lib/playlists.ts';
import { load, save } from '../lib/storage.ts';
import { player, playProject } from '../state/player.ts';
import { coverUrl, studio } from '../state/studio.ts';
import { Press } from './Button.tsx';
import { Icon } from './Icon.tsx';

export const Face = () => <img className="face" src="art/basset-face.png" alt="" />;

/** 한 플리의 곡은 모두 그 플리 표지로 보여 준다. */
export function Cover({
  project,
  alt = '',
  className,
}: {
  project: { id: string; cover: string | null };
  alt?: string;
  className?: string;
}) {
  const stamp = studio.use((s) => s.stamp);
  return <img src={coverUrl(project, stamp)} alt={alt} className={className} loading="lazy" />;
}

export const StatusBadge = ({ group }: { group: Group }) => <span className={`status ${group}`}>{GROUPS[group]}</span>;

/** 지금 만드는 곡과 영상의 진행률. */
export function WorkStatus({ id }: { id: string }) {
  const jobs = studio.use((s) => s.jobs),
    engineOn = studio.use((s) => s.engineOn);
  return (
    <span className="work">
      {workLines(jobs, id, engineOn).map(({ text, pct }) => (
        <span key={text} className={pct === undefined ? '' : 'on'}>
          {text}
          {pct !== undefined && <progress max={100} value={pct} aria-label={text} />}
        </span>
      ))}
    </span>
  );
}

/** 이 플리가 나오는 중이면 멈춤, 아니면 재생 모양. */
export function PlayProject({
  project,
  className = '',
}: {
  project: { id: string; title: string };
  className?: string;
}) {
  const playing = player.use((s) => !s.paused && s.deck?.project.id === project.id);
  return (
    <Press
      className={`round ${className}`}
      aria-label={`${project.title} 바로 듣기`}
      title="바로 듣기"
      run={() => playProject(project.id)}
    >
      <Icon name={playing ? 'pause' : 'play'} />
    </Press>
  );
}

const PRIVACY: Record<string, string> = { public: '공개', private: '비공개', unlisted: '일부 공개' };
export const privacyOf = (v: Video) => PRIVACY[v.privacy] ?? v.privacy;
export const videoLine = (v: Video) =>
  `${privacyOf(v)}, 조회 ${count(v.views)}회, 좋아요 ${count(v.likes)}, 댓글 ${count(v.comments)}`;
export const watchUrl = (id: string) => `https://youtu.be/${id}`;
export const VideoBadge = ({ video }: { video: Video }) => (
  <span className={`ytb ${video.privacy}`} title={videoLine(video)}>
    {video.privacy === 'public' ? (
      <>
        <Icon name="check" />
        유튜브
      </>
    ) : (
      `유튜브 ${privacyOf(video)}`
    )}
  </span>
);

const folds: Record<string, boolean> = load('folds', {});
/** 접고 펼치는 묶음. 접은 상태는 이 브라우저가 기억한다. */
export function Fold({
  id,
  title,
  size,
  closed,
  tone,
  children,
}: {
  id: string;
  title: string;
  size: number;
  closed?: boolean;
  tone?: Group;
  children: ReactNode;
}) {
  if (!size) return null;
  return (
    <details
      className="fold"
      open={folds[id] ?? !closed}
      onToggle={(e) => {
        folds[id] = e.currentTarget.open;
        save('folds', folds);
      }}
    >
      <summary>
        <Icon name="caret" />
        {tone && <span className={`dot ${tone}`} />}
        {title}
        <i>{size}</i>
      </summary>
      {children}
    </details>
  );
}
