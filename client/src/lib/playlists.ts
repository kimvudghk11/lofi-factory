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

/** 그림을 고를 때 보는 말. 영어 제목과 한 줄 소개다. */
export const moodOf = (p: Pick<ProjectView, 'titles' | 'line' | 'art'>) => `${p.titles.en} ${p.line} ${p.art ?? ''}`;
/** 다른 플리의 표지에 이미 쓴 장면. */
export const usedScenes = (all: ProjectSummary[], id: string) =>
  all.flatMap((o) => (o.id !== id && o.scene ? [o.scene] : []));
export const isLive = (job: Job) => job.state === 'queued' || job.state === 'running';
export const jobsOf = (jobs: Job[], id: string) => jobs.filter((j) => j.projectId === id && isLive(j));
export const rendering = (jobs: Job[], id: string) => jobsOf(jobs, id).find((j) => j.kind === 'render');
export const uploading = (jobs: Job[], id: string) =>
  jobsOf(jobs, id)
    .filter((j) => j.kind === 'upload')
    .sort((a, b) => Number(b.state === 'running') - Number(a.state === 'running'));
export const withStatus = (p: ProjectView, status: TrackStatus) => p.tracks.filter((t) => t.status === status);

/** 제목에 플리 이름이 들어간 긴 영상을 그 플리의 영상으로 본다. */
export const videoOf = (channel: Channel | null, p: Named): Video | undefined =>
  channel?.videos.find((v) => !v.short && v.title.toLowerCase().includes(p.title.toLowerCase()));

/** 플리의 상태. 왼쪽 목록, 피드, 표시가 모두 이 이름과 차례를 쓴다. */
export const GROUPS = { work: '작업 중', booked: '예약 중', up: '게시 중', empty: '준비 중', keep: '보관 중' };
export type Group = keyof typeof GROUPS;
export const GROUP_KEYS = Object.keys(GROUPS) as Group[];
/** 곡이 아직 없어도 만들 차례를 기다리거나 만드는 중이면 작업 중이다. */
export function groupOf(p: ProjectSummary, jobs: Job[], channel: Channel | null): Group {
  if (p.keep) return 'keep';
  const video = videoOf(channel, p);
  if (video) return video.publishAt && video.privacy !== 'public' ? 'booked' : 'up';
  return p.count || jobsOf(jobs, p.id).length ? 'work' : 'empty';
}

/** 다음에 손댈 플리. 곡이 많이 모인 것부터 끝낸다. */
export const focusOf = (projects: ProjectSummary[], jobs: Job[], channel: Channel | null) =>
  projects.filter((p) => ['work', 'empty'].includes(groupOf(p, jobs, channel))).sort((a, b) => b.count - a.count)[0] as
    ProjectSummary | undefined;

/** 작업의 곡 수. 만드는 중이면 몇 번째인지도 알려 준다. */
export function progressOf(j: Job) {
  if (j.kind !== 'generate') return j.state === 'running' ? `${Math.floor(j.pct)}%` : '';
  const turn = /\((\d+)\/(\d+)\)$/.exec(j.step);
  return turn ? `${turn[2]}곡 중 ${turn[1]}번째` : (/^\d+곡/.exec(j.step)?.[0] ?? '');
}

export interface WorkLine {
  text: string;
  pct?: number;
}
/** 플리마다 지금 하는 일과 기다리는 일. 영상과 곡은 함께 돌아가서 두 줄이 될 수도 있다. */
export function workLines(jobs: Job[], id: string, engineOn: boolean | null): WorkLine[] {
  const sending = uploading(jobs, id)
    .slice(0, 1)
    .map((j): WorkLine =>
      j.state === 'running'
        ? { text: `${j.step} 올리는 중 ${Math.floor(j.pct)}%`, pct: j.pct }
        : { text: '올릴 차례 기다리는 중' },
    );
  const making = jobsOf(jobs, id)
    .filter((j) => j.kind !== 'upload')
    .sort(
      (a, b) =>
        Number(b.kind === 'render') - Number(a.kind === 'render') ||
        Number(b.state === 'running') - Number(a.state === 'running'),
    )
    // 나눠서 주문한 곡은 한 줄로 보인다. 만드는 중인 것이 먼저다.
    .filter((j, i, all) => all.findIndex((x) => x.kind === j.kind) === i);
  const lines = making.map((j): WorkLine => {
    const what = j.kind === 'render' ? '영상' : '곡';
    if (j.state === 'running') {
      const turn = /\((\d+\/\d+)\)$/.exec(j.step)?.[1] ?? `${Math.floor(j.pct)}%`;
      return { text: `${what} 만드는 중 ${turn}`, pct: j.pct };
    }
    return { text: j.local && engineOn === false ? '엔진을 켜면 곡을 만들어요' : `${what} 만들 차례 기다리는 중` };
  });
  return [...sending, ...lines];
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

/** 새 플리는 느낌을 확인할 만큼만 먼저 만든다. */
export const FIRST_SONGS = 6;
type Songs = Pick<ProjectView, 'tracks' | 'needed'>;
/** 플리 길이를 채우려면 더 만들어야 하는 곡 수. 골라낼 여유로 세 곡을 더한다. */
export const songsLeft = (p: Songs) =>
  Math.max(0, p.needed + 3 - p.tracks.filter((t) => t.status !== 'rejected').length);
/** 맛보기만 나온 플리면 이어서 만들 곡 수, 아니면 0. */
export const restOfSample = (p: Songs) => (p.tracks.length && p.tracks.length <= FIRST_SONGS ? songsLeft(p) : 0);
