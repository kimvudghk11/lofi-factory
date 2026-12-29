import type { Track } from '../../../src/domain/types.ts';

export const mins = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  return m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}` : `${m}분`;
};
export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
export const count = (n: number) => n.toLocaleString();
export const about = (t: Track) => [clock(t.duration), t.bpm && `${t.bpm} BPM`, t.key].filter(Boolean).join(', ');
const WHEN = new Intl.DateTimeFormat('ko-KR', {
  month: 'long',
  day: 'numeric',
  weekday: 'short',
  hour: 'numeric',
  minute: '2-digit',
});
export const when = (at: string) => WHEN.format(new Date(at));
export function ago(at: string | number, now = Date.now()) {
  const m = Math.max(0, Math.floor((now - new Date(at).getTime()) / 60_000));
  if (m < 1) return '방금';
  if (m < 60) return `${m}분 전`;
  return m < 1440 ? `${Math.floor(m / 60)}시간 전` : `${Math.floor(m / 1440)}일 전`;
}
