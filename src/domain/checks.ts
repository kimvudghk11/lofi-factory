import type { Project } from './types.ts';
import { accepted, computeTimeline } from './timeline.ts';

export interface Check { id: string; ok: boolean; blocking: boolean; label: string; fix: string }

/** 공개해도 되는지 보는 표. blocking이 하나라도 남으면 준비되지 않은 것이다. */
export function publishChecks(p: Project, others: Project[]): Check[] {
  const tracks = accepted(p);
  const { total } = computeTimeline(tracks.map((t) => t.duration));
  const bad = tracks.filter((t) => t.source === 'suno-free' || t.source === 'unknown');
  const unproven = tracks.filter((t) => t.source === 'licensed' && !t.note.trim());
  const usedElsewhere = new Set(others.filter((o) => o.id !== p.id).flatMap((o) => accepted(o).map((t) => t.sha256)));
  const reused = tracks.filter((t) => usedElsewhere.has(t.sha256));
  return [
    { id: 'length', blocking: true, ok: total >= p.targetMinutes * 60, label: '목표 길이를 채웠다', fix: `지금 ${Math.floor(total / 60)}분, 목표 ${p.targetMinutes}분이다. 곡을 더 채택한다.` },
    { id: 'rights', blocking: true, ok: tracks.length > 0 && bad.length === 0, label: '모든 곡이 상업 사용 가능한 출처다', fix: bad.length ? `출처를 확인한다: ${bad.map((t) => t.name).join(', ')}` : '곡을 채택한다.' },
    { id: 'proof', blocking: true, ok: unproven.length === 0, label: '라이선스 곡에 증빙이 있다', fix: `메모에 라이선스 번호나 링크를 적는다: ${unproven.map((t) => t.name).join(', ')}` },
    { id: 'cover', blocking: true, ok: p.cover !== null, label: '표지가 있다', fix: '표지 이미지를 올린다.' },
    { id: 'title', blocking: true, ok: p.title.trim() !== '' && p.line.trim() !== '', label: '제목과 한 줄 소개가 있다', fix: '이 플리만의 제목과 소개를 적는다.' },
    { id: 'render', blocking: true, ok: p.rendered !== null, label: '최신 내용으로 영상을 만들었다', fix: '영상 만들기를 누른다.' },
    { id: 'human', blocking: false, ok: p.humanNote.trim().length >= 20, label: '내가 한 창작 작업을 기록했다', fix: '선곡 기준, 편곡, 직접 연주한 부분을 적는다. 저작권 등록과 수익화 심사 때 쓸 근거다.' },
    { id: 'reuse', blocking: false, ok: reused.length === 0, label: '다른 플리와 겹치는 곡이 없다', fix: `다른 플리에서 이미 쓴 곡: ${reused.map((t) => t.name).join(', ')}` },
  ];
}
