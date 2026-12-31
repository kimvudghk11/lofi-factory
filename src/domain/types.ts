import type { TopicGroup } from './topics.ts';

export const SOURCES = ['suno-paid', 'suno-free', 'stable-audio', 'ace-step', 'own', 'licensed', 'unknown'] as const;
export type Source = (typeof SOURCES)[number];
export type TrackStatus = 'candidate' | 'accepted' | 'rejected';

export interface Reference {
  id: string;
  url: string;
  videoId: string;
  title: string;
  author: string;
  tags: string[];
}

export interface Track {
  id: string;
  file: string;
  name: string;
  status: TrackStatus;
  source: Source;
  /** 받은 날. Suno는 유료 플랜의 허용된 다운로드만 상업 사용이 되므로 날짜가 증빙의 축이다. */
  acquiredAt: string;
  /** 라이선스 번호·링크, 또는 내가 직접 손댄 내용. */
  note: string;
  prompt: string;
  sha256: string;
  duration: number;
  lufs: number;
  bpm?: number;
  key?: string;
  /** 초마다의 크기(0~100). 파형을 그리고 음질을 검사하는 데 쓴다. */
  levels?: number[];
  /** 자동 검사가 찾은 문제. 비어 있으면 통과다. */
  issues?: string[];
  /** 뺀 이유. 다음에 소리 방향을 바꿀 때 함께 보낸다. */
  why?: string[];
}

/** 한국어 느낌에서 뽑은, 플리 하나만의 소리 방향. 모두 영어다. */
export interface Direction {
  bpm: [number, number];
  base: string;
  leads: string[];
  feels: string[];
  names: string[];
}
/** 새 플리를 기획할 때 함께 보는 것. popular는 요즘 인기 영상 제목, recent는 최근에 만든 플리의 소리다. */
export interface Context {
  /** 참고 영상에서 자주 고른 특징. 만드는 사람의 취향이다. */
  likes?: string[];
  popular: string[];
  /** 만드는 사람이 바라는 썸네일 분위기와, 이미 쓴 그림들. */
  look?: string;
  covers?: string[];
  recent: { title: string; sound: string; leads: string[]; bpm?: [number, number] }[];
}
/** 유튜브 제목에 넣을 문구. ko와 en은 듣는 순간의 기분, koFor와 enFor는 장르와 듣는 때다. */
export interface Pitch {
  ko: string;
  koFor: string;
  en: string;
  enFor: string;
}
export interface Idea {
  understood: string;
  titles: string[];
  line: string;
  direction: Direction;
  pitch?: Pitch;
  hooks?: string[];
  art?: string;
}
/** 만들기 화면의 대화 한 번. */
export interface Turn {
  said: string;
  understood: string;
}

export interface TrackPrompt {
  name: string;
  prompt: string;
  bpm: number;
  key: string;
}
export interface Rendered {
  playlist: string;
  shorts: string[];
  /** 인스타 피드용 4:5 영상. 이 기능이 생기기 전 플리에는 없다. */
  feeds?: string[];
  at: string;
  seconds: number;
}

export const UPLOADS = ['long', 'short-1', 'short-2', 'short-3'] as const;
export type UploadKey = (typeof UPLOADS)[number];
/** 유튜브에 올릴 것 하나. 시간(at)이 없으면 비공개로만 올린다. 제목은 쇼츠만 따로 적는다. */
export interface UploadItem {
  what: UploadKey;
  at?: string;
  en?: string;
}

export interface TrendVideo {
  id: string;
  title: string;
  name: string;
  subscribers: number;
  perDay: number;
}
/** 유튜브에서 많이 본 연주곡 플리를 모아 센 것. topics의 videos는 가장 잘 퍼진 best개 가운데 그 주제가 제목에 든 수다. */
export interface TrendReport {
  at: number;
  count: number;
  best: number;
  minutes: number;
  topics: { key: string; label: string; group: TopicGroup; videos: number }[];
  tags: { tag: string; videos: number }[];
  rising: TrendVideo[];
}

export interface Project {
  id: string;
  createdAt: string;
  title: string;
  line: string;
  theme: string;
  targetMinutes: number;
  tags: string[];
  sounds?: string[];
  prompts: TrackPrompt[];
  nextPrompt: number;
  cover: string | null;
  tracks: Track[];
  humanNote: string;
  rendered: Rendered | null;
  direction?: Direction;
  chat?: Turn[];
  /** 유튜브에 올릴 제목. 보는 사람의 언어에 맞춰 하나가 보인다. */
  titles?: { ko: string; en: string };
  /** 바라는 썸네일 분위기(한국어)와 그것으로 지은 그림 장면(영어). */
  look?: string;
  art?: string;
  /** 표지에 쓴 강아지 장면. 다른 플리는 이 장면을 피한다. */
  scene?: string;
  /** 쇼츠 세 개의 그림에 크게 쓰고 제목으로도 쓰는 짧은 문구. */
  hooks?: string[];
  /** 유튜브에 올린 영상의 번호. 여기에 있으면 다시 올리지 않는다. */
  uploads?: Partial<Record<UploadKey, string>>;
  /** 켜 두면 목표 길이의 2배가 모일 때까지 무료 엔진으로 곡을 채운다. */
  auto?: boolean;
  autoError?: string;
  /** 보관함에 둔 플리. 곡은 그대로 있고 언제든 꺼내 쓴다. */
  keep?: boolean;
}

/** 올리기 전 확인 하나. blocking이면 고칠 때까지 준비되지 않은 것이다. */
export interface Check {
  id: string;
  ok: boolean;
  blocking: boolean;
  label: string;
  fix: string;
}
export interface Job {
  id: string;
  projectId: string;
  title: string;
  kind: 'render' | 'generate' | 'upload';
  pct: number;
  step: string;
  state: 'queued' | 'running' | 'done' | 'failed' | 'canceled';
  auto?: boolean;
  local?: boolean;
  error?: string;
  at: string;
}

export interface Video {
  id: string;
  title: string;
  thumb: string;
  publishedAt: string;
  /** 예약해 둔 영상이 공개될 시각. */
  publishAt?: string;
  privacy: string;
  short: boolean;
  views: number;
  likes: number;
  comments: number;
}
export interface Comment {
  id: string;
  videoId: string;
  author: string;
  mine: boolean;
  text: string;
  at: string;
  likes: number;
  replies: number;
}
export interface Channel {
  title: string;
  subscribers: number;
  videos: Video[];
  comments: Comment[];
  at: number;
}

// ---- 서버가 화면에 보내는 모양. 양쪽이 같은 타입을 쓴다.
export interface ProjectView extends Project {
  titles: { ko: string; en: string };
  seconds: number;
  needed: number;
  checks: Check[];
  description: string;
}
export interface ProjectSummary {
  id: string;
  title: string;
  theme: string;
  cover: string | null;
  scene?: string;
  targetMinutes: number;
  seconds: number;
  count: number;
  picked: number;
  waiting: number;
  needed: number;
  auto: boolean;
  keep: boolean;
  rendered: boolean;
  ready: boolean;
}
export interface StudioState {
  why: string[];
  sources: readonly Source[];
  references: Reference[];
  projects: ProjectSummary[];
  sunoThisMonth: number;
  tags: { key: string; label: string; group: string }[];
  engines: { key: string; label: string; costPerTrack: number }[];
}
export interface JobsReply {
  jobs: Job[];
  engineOn: boolean | null;
}
export interface ChannelReply {
  channel?: Channel;
  error?: string;
}
