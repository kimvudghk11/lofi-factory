import type {
  Channel,
  Job,
  ProjectSummary,
  ProjectView,
  Track,
  TrackStatus,
  Video,
} from '../../../src/domain/types.ts';
import type { Tab } from './route.ts';

type Named = Pick<ProjectSummary, 'title'>;

export const isLive = (job: Job) => job.state === 'queued' || job.state === 'running';
export const jobsOf = (jobs: Job[], id: string) => jobs.filter((j) => j.projectId === id && isLive(j));
export const rendering = (jobs: Job[], id: string) => jobsOf(jobs, id).find((j) => j.kind === 'render');
export const withStatus = (p: ProjectView, status: TrackStatus) => p.tracks.filter((t) => t.status === status);

/** 제목에 플리 이름이 들어간 긴 영상을 그 플리의 영상으로 본다. */
export const videoOf = (channel: Channel | null, p: Named): Video | undefined =>
  channel?.videos.find((v) => !v.short && v.title.toLowerCase().includes(p.title.toLowerCase()));

export const GROUPS = { work: '작업 중', up: '유튜브에 올림', keep: '보관함', empty: '준비 중' };
export type Group = keyof typeof GROUPS;
/** 곡이 아직 없어도 만들 차례를 기다리거나 만드는 중이면 작업 중이다. */
export function groupOf(p: ProjectSummary, jobs: Job[], channel: Channel | null): Group {
  if (p.keep) return 'keep';
  if (videoOf(channel, p)) return 'up';
  return p.count || jobsOf(jobs, p.id).length ? 'work' : 'empty';
}

export interface WorkLine {
  text: string;
  pct?: number;
}
/** 플리마다 지금 하는 일과 기다리는 일. 영상과 곡은 함께 돌아가서 두 줄이 될 수도 있다. */
export function workLines(jobs: Job[], id: string, engineOn: boolean | null): WorkLine[] {
  const renderFirst = jobsOf(jobs, id).sort((a, b) => Number(b.kind === 'render') - Number(a.kind === 'render'));
  return renderFirst.map((j) => {
    const what = j.kind === 'render' ? '영상' : '곡';
    if (j.state === 'running') {
      const turn = /\((\d+\/\d+)\)$/.exec(j.step)?.[1] ?? `${Math.floor(j.pct)}%`;
      return { text: `${what} 만드는 중 ${turn}`, pct: j.pct };
    }
    return { text: j.local && engineOn === false ? '엔진을 켜면 곡을 만들어요' : `${what} 만들 차례 기다리는 중` };
  });
}

export function nextStep(p: ProjectSummary): { label: string; tab: Tab } {
  if (p.rendered) return { label: '올리기', tab: 'publish' };
  if (p.seconds >= p.targetMinutes * 60) return { label: '영상 만들기', tab: 'publish' };
  return p.count ? { label: '듣고 고르기', tab: 'pick' } : { label: '만들기', tab: 'make' };
}

/** 첫 곡은 그대로 두고, 바로 앞 곡과 빠르기가 가장 가까운 곡을 차례로 잇는다. */
export function sortByFlow(tracks: Track[]): Track[] {
  const left = [...tracks],
    out = left.splice(0, 1);
  const bpm = (t: Track) => t.bpm ?? 90;
  while (left.length) {
    const last = bpm(out[out.length - 1]);
    left.sort((a, b) => Math.abs(bpm(a) - last) - Math.abs(bpm(b) - last));
    out.push(...left.splice(0, 1));
  }
  return out;
}
