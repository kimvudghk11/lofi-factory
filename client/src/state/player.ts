import type { ProjectView, Track, TrackStatus } from '../../../src/domain/types.ts';
import { api } from '../lib/api.ts';
import { load, save } from '../lib/storage.ts';
import { createStore } from '../lib/store.ts';
import { coverUrl, refresh, studio } from './studio.ts';
import { attempt, toast } from './ui.ts';

/** 듣던 목록. 열린 화면과 따로 들고 있어서 다른 플리나 화면을 열어도 이어서 나온다. */
interface Deck {
  project: ProjectView;
  ids: string[];
  /** 뺀 곡을 듣는 중 */ rejected: boolean;
}
interface Last {
  pid: string;
  id: string;
  t: number;
}

const SAMPLE_SECONDS = 30;
const audio = new Audio();
const savedVolume = load('volume', 80);
audio.volume = savedVolume / 100;

export const player = createStore({
  track: null as Track | null,
  deck: null as Deck | null,
  paused: true,
  volume: savedVolume,
  muted: false,
  time: 0,
  /** 곡마다 가운데 30초만 듣는다. */
  sample: load('sample', false),
  heard: new Set(load<string[]>('heard', [])) as ReadonlySet<string>,
  /** 방금 뺀 곡. 이유를 묻고 되돌릴 수 있게 한다. */
  lastRejected: null as string | null,
});

let from = 0; // 이번에 듣기 시작한 자리
let resumeAt = 0;

const playable = (p: ProjectView, always?: string) =>
  p.tracks.filter((t) => t.status !== 'rejected' || t.id === always).map((t) => t.id);
const trackIn = (deck: Deck | null, id?: string) => deck?.project.tracks.find((t) => t.id === id);
/** 지금 나오는 곡의 최신 상태(좋아요를 눌렀는지)를 찾는다. */
export const currentTrack = () => trackIn(player.get().deck, player.get().track?.id);

function start() {
  audio.play().catch((e: Error) => {
    if (e.name !== 'AbortError') toast('재생할 수 없는 곡이에요', true);
  });
}
export function play(track: Track, project: ProjectView, ids?: string[], rejected = false) {
  const { deck, track: now } = player.get();
  if (ids || deck?.project.id !== project.id || !deck.ids.includes(track.id))
    player.set({ deck: { project, rejected, ids: ids ?? playable(project, track.id) } });
  if (now?.id !== track.id) {
    from = resumeAt = 0;
    player.set({ track, time: 0 });
    audio.src = `/files/${project.id}/${track.file}`;
    announce();
  }
  start();
}
/** 듣던 목록에서 앞뒤 곡으로 간다. 뺀 곡은 건너뛴다. 갈 곡이 없으면 false. */
export function step(direction: 1 | -1): boolean {
  const { deck, track } = player.get();
  if (!deck || !track) return false;
  for (let i = deck.ids.indexOf(track.id) + direction; i >= 0 && i < deck.ids.length; i += direction) {
    const next = trackIn(deck, deck.ids[i]);
    if (next && (deck.rejected || next.status !== 'rejected')) {
      play(next, deck.project);
      return true;
    }
  }
  return false;
}
/** 플리를 열지 않고 바로 튼다. */
export async function playProject(id: string) {
  const { deck, track } = player.get();
  if (track && deck?.project.id === id) return toggle();
  const project = await api<ProjectView>('GET', `projects/${id}`);
  const first = project.tracks.find((t) => t.status !== 'rejected');
  if (first) play(first, project);
  else toast('아직 들을 곡이 없어요');
}
export async function toggle() {
  if (player.get().track) {
    if (audio.paused) start();
    else audio.pause();
    return;
  }
  const { project, state } = studio.get();
  const id = project?.tracks.length ? project.id : state?.projects.find((p) => p.count)?.id;
  if (id) await playProject(id);
  else toast('아직 들을 곡이 없어요');
}
export function seek(seconds: number) {
  const { track } = player.get();
  if (!track) return;
  audio.currentTime = from = Math.max(0, Math.min(track.duration - 1, seconds));
  tick();
}
export const jump = (seconds: number) => seek(audio.currentTime + seconds);
let lastVolume = savedVolume || 80; // 0까지 내린 뒤 스피커를 누르면 돌아갈 크기
export function setVolume(percent: number) {
  audio.volume = percent / 100;
  audio.muted = false;
  if (percent >= 10) lastVolume = percent; // 0으로 끌어내리며 지나간 작은 값은 기억하지 않는다
  save('volume', percent);
  player.set({ volume: percent, muted: false });
}
export function toggleMute() {
  const { volume, muted } = player.get();
  if (!volume) return setVolume(lastVolume);
  audio.muted = !muted;
  player.set({ muted: !muted });
}
export function setSample(sample: boolean) {
  from = audio.currentTime;
  save('sample', sample);
  player.set({ sample });
  toast(sample ? '곡마다 가운데 30초만 듣고 넘어가요' : '처음부터 끝까지 들어요');
}

/** 같은 것을 다시 누르면 취소한다. 좋아요는 듣던 곡을 끊지 않고, 별로예요만 다음 곡으로 넘긴다. */
export async function vote(track: Track, wanted: TrackStatus, project: ProjectView) {
  const status = track.status === wanted ? 'candidate' : wanted;
  await api('PATCH', `projects/${project.id}/tracks/${track.id}`, {
    status,
    ...(status === 'rejected' ? {} : { why: [] }),
  });
  const { deck, lastRejected, track: now } = player.get();
  if (deck?.project.id === project.id)
    player.set({
      deck: {
        ...deck,
        project: {
          ...deck.project,
          tracks: deck.project.tracks.map((t) => (t.id === track.id ? { ...t, status } : t)),
        },
      },
    });
  player.set({ lastRejected: status === 'rejected' ? track.id : lastRejected === track.id ? null : lastRejected });
  if (status === 'rejected' && now?.id === track.id && !deck?.rejected && !step(1)) audio.pause();
  await refresh();
}

function tick() {
  const { track, deck, heard, sample } = player.get();
  if (!track || !deck) return;
  player.set({ time: audio.currentTime });
  if (audio.paused) return;
  const listened = audio.currentTime - from;
  if (listened > 15 && !heard.has(track.id)) {
    const next = new Set(heard).add(track.id);
    save('heard', [...next].slice(-2000));
    player.set({ heard: next });
  }
  save('last', { pid: deck.project.id, id: track.id, t: audio.currentTime } satisfies Last);
  if (sample && listened >= SAMPLE_SECONDS && !step(1)) audio.pause();
}
function announce() {
  const { track, deck } = player.get();
  if (!track || !deck || !navigator.mediaSession) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.name,
    artist: 'woof groove',
    artwork: [{ src: new URL(coverUrl(deck.project, studio.get().stamp), location.href).href }],
  });
}

/** 새로고침해도 듣던 곡과 자리를 기억한다. 저절로 틀지는 않는다. */
async function resume() {
  const last = load<Last | null>('last', null);
  if (!last) return;
  const project = await api<ProjectView>('GET', `projects/${last.pid}`).catch(() => null);
  const track = project?.tracks.find((t) => t.id === last.id);
  if (!project || !track || player.get().track) return;
  resumeAt = last.t;
  player.set({ track, time: last.t, deck: { project, rejected: false, ids: playable(project, track.id) } });
  audio.preload = 'metadata';
  audio.src = `/files/${project.id}/${track.file}`;
  announce();
}

/** 앱이 켜질 때 한 번만 부른다. */
export function startPlayer() {
  for (const event of ['play', 'pause'])
    audio.addEventListener(event, () => {
      player.set({ paused: audio.paused });
      tick();
    });
  audio.addEventListener('ended', () => step(1));
  audio.addEventListener('loadedmetadata', () => {
    if (resumeAt) audio.currentTime = resumeAt;
    else if (player.get().sample) audio.currentTime = audio.duration * 0.35;
    from = audio.currentTime;
    resumeAt = 0;
    tick();
  });
  setInterval(() => {
    if (!audio.paused) tick();
  }, 500);
  // 듣는 중인 플리를 열어 두면 새로 나온 곡과 바뀐 상태를 목록에도 넣는다.
  studio.subscribe(() => {
    const { project } = studio.get(),
      { deck } = player.get();
    if (!project || !deck || deck.project === project || deck.project.id !== project.id) return;
    const known = new Set(deck.project.tracks.map((t) => t.id)),
      fresh = deck.rejected ? [] : project.tracks.filter((t) => !known.has(t.id)).map((t) => t.id);
    player.set({ deck: { ...deck, project, ids: [...deck.ids, ...fresh] } });
  });
  // 게임하면서 키보드의 재생, 다음 곡 단추로 넘길 수 있다.
  const media = navigator.mediaSession;
  media?.setActionHandler('play', () => void attempt(toggle));
  media?.setActionHandler('pause', () => void attempt(toggle));
  media?.setActionHandler('nexttrack', () => {
    step(1);
  });
  media?.setActionHandler('previoustrack', () => {
    step(-1);
  });
  void resume();
}
