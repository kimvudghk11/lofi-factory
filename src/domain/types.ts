export const SOURCES = ['suno-paid', 'suno-free', 'stable-audio', 'ace-step', 'own', 'licensed', 'unknown'] as const;
export type Source = (typeof SOURCES)[number];
export type TrackStatus = 'candidate' | 'accepted' | 'rejected';

export interface Reference { id: string; url: string; videoId: string; title: string; author: string; tags: string[] }

export interface Track {
  id: string; file: string; name: string; status: TrackStatus; source: Source;
  /** 받은 날. Suno는 유료 플랜의 허용된 다운로드만 상업 사용이 되므로 날짜가 증빙의 축이다. */
  acquiredAt: string;
  /** 라이선스 번호·링크, 또는 내가 직접 손댄 내용. */
  note: string;
  prompt: string; sha256: string; duration: number; lufs: number;
  bpm?: number; key?: string;
  /** 초마다의 크기(0~100). 파형을 그리고 음질을 검사하는 데 쓴다. */
  levels?: number[];
  /** 자동 검사가 찾은 문제. 비어 있으면 통과다. */
  issues?: string[];
  /** 뺀 이유. 다음에 소리 방향을 바꿀 때 함께 보낸다. */
  why?: string[];
}

/** 한국어 느낌에서 뽑은, 플리 하나만의 소리 방향. 모두 영어다. */
export interface Direction { bpm: [number, number]; base: string; leads: string[]; feels: string[]; names: string[] }
/** 새 플리를 기획할 때 함께 보는 것. popular는 요즘 인기 영상 제목, recent는 최근에 만든 플리의 소리다. */
export interface Context { popular: string[]; recent: { title: string; sound: string; leads: string[]; bpm?: [number, number] }[] }
/** 유튜브 제목에 넣을 문구. ko와 en은 듣는 순간의 기분, koFor와 enFor는 장르와 듣는 때다. */
export interface Pitch { ko: string; koFor: string; en: string; enFor: string }
export interface Idea { understood: string; titles: string[]; line: string; direction: Direction; pitch?: Pitch }
/** 만들기 화면의 대화 한 번. */
export interface Turn { said: string; understood: string }

export interface TrackPrompt { name: string; prompt: string; bpm: number; key: string }
export interface Rendered { playlist: string; shorts: string[]; at: string; seconds: number }

export interface Project {
  id: string; createdAt: string; title: string; line: string; theme: string; targetMinutes: number;
  tags: string[]; sounds?: string[]; prompts: TrackPrompt[]; nextPrompt: number; cover: string | null;
  tracks: Track[]; humanNote: string; rendered: Rendered | null;
  direction?: Direction; chat?: Turn[];
  /** 유튜브에 올릴 제목. 보는 사람의 언어에 맞춰 하나가 보인다. */
  titles?: { ko: string; en: string };
  /** 켜 두면 목표 길이의 2배가 모일 때까지 무료 엔진으로 곡을 채운다. */
  auto?: boolean; autoError?: string;
  /** 보관함에 둔 플리. 곡은 그대로 있고 언제든 꺼내 쓴다. */
  keep?: boolean;
}
