import type { Channel, ChannelReply, Job, JobsReply, ProjectView, StudioState } from '../../../src/domain/types.ts';
import { api } from '../lib/api.ts';
import { parseRoute } from '../lib/route.ts';
import { createStore } from '../lib/store.ts';
import { toast } from './ui.ts';

/** 서버에서 받은 것. 화면은 여기만 보고 그린다. */
export const studio = createStore({
  state: null as StudioState | null,
  project: null as ProjectView | null,
  jobs: [] as Job[],
  engineOn: null as boolean | null,
  offline: false,
  channel: null as Channel | null,
  channelError: '',
  /** 표지 파일 이름은 늘 같아서, 바꿀 때마다 주소 뒤 숫자를 바꿔 새로 받게 한다. */
  stamp: Date.now(),
});

export async function refresh() {
  const { id } = parseRoute(location.hash);
  const [state, project] = await Promise.all([
    api<StudioState>('GET', 'state'),
    id ? api<ProjectView>('GET', `projects/${id}`) : null,
  ]);
  // 받는 사이 다른 화면으로 갔으면 그 화면이 다시 부른다.
  if (parseRoute(location.hash).id === id) studio.set({ state, project });
}

const signature = (jobs: Job[]) => JSON.stringify(jobs.map((j) => [j.id, j.state, j.step]));
/** 진행률은 받을 때마다 바꾸고, 곡이나 영상이 새로 나왔을 때만 나머지를 다시 받는다. */
export async function poll() {
  try {
    const { jobs, engineOn } = await api<JobsReply>('GET', 'jobs');
    const before = studio.get();
    studio.set({ jobs, engineOn, offline: false });
    if (before.offline || signature(before.jobs) !== signature(jobs)) await refresh();
    const sent = (all: Job[]) => all.filter((j) => j.kind === 'upload' && j.state === 'done').length;
    if (sent(jobs) > sent(before.jobs)) void syncChannel();
  } catch {
    studio.set({ offline: true });
  }
}

/** 화면이 보일 때만 맞춘다. */
export async function syncChannel() {
  if (document.hidden) return;
  const reply = await api<ChannelReply>('GET', 'youtube').catch(() => null);
  if (reply) studio.set({ channel: reply.channel ?? studio.get().channel, channelError: reply.error ?? '' });
}

/** 무료 엔진이 꺼져 있으면 켠다. 켜지는 동안 곡이 실패하지 않게 기다린다. */
export async function wakeEngine() {
  const isOn = async () => (await api<JobsReply>('GET', 'jobs')).engineOn;
  if (await isOn()) return;
  await api('POST', 'engine', { on: true });
  for (let i = 0; i < 90; i++) {
    toast('음악 엔진을 켜고 있어요. 1분쯤 걸려요');
    await new Promise((done) => setTimeout(done, 2000));
    if (await isOn()) return;
  }
  throw new Error('음악 엔진이 켜지지 않았어요. engines 폴더의 engine.log를 봐 주세요.');
}
export async function generate(id: string, count: number, engine = 'ace-step') {
  if (engine === 'ace-step') await wakeEngine();
  await api('POST', `projects/${id}/generate`, { engine, count });
  await poll();
  toast(`${count}곡을 만들게요`);
}
export async function setKeep(id: string, keep: boolean) {
  await api('PATCH', `projects/${id}`, { keep });
  await refresh();
  toast(keep ? '보관함에 넣었어요. 곡은 그대로 있어요' : '꺼냈어요. 이어서 작업할 수 있어요');
}
export const coverUrl = (p: { id: string; cover: string | null }, stamp: number) =>
  p.cover ? `/files/${p.id}/${p.cover}?v=${stamp}` : 'art/basset-face.png';
export const renewCovers = () => studio.set({ stamp: Date.now() });
