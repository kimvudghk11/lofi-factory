import type { Check, Project } from './types.ts';
import { accepted, computeTimeline } from './timeline.ts';

/** 공개해도 되는지 보는 표. blocking이 하나라도 남으면 준비되지 않은 것이다. */
export function publishChecks(p: Project, others: Project[]): Check[] {
  const tracks = accepted(p);
  const { total } = computeTimeline(tracks.map((t) => t.duration));
  const bad = tracks.filter((t) => t.source === 'suno-free' || t.source === 'unknown');
  const unproven = tracks.filter((t) => t.source === 'licensed' && !t.note.trim());
  const usedElsewhere = new Set(others.filter((o) => o.id !== p.id).flatMap((o) => accepted(o).map((t) => t.sha256)));
  const reused = tracks.filter((t) => usedElsewhere.has(t.sha256));
  const korean = [p.titles?.en ?? '', p.title, p.line, ...tracks.map((t) => t.name)].filter((s) =>
    /[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(s),
  );
  return [
    {
      id: 'english',
      blocking: true,
      ok: !korean.length,
      label: '유튜브에 올라갈 글이 모두 영어예요',
      fix: `영어로 바꿔 주세요: ${korean.join(', ')}`,
    },
    {
      id: 'length',
      blocking: true,
      ok: total >= p.targetMinutes * 60,
      label: '목표 길이를 채웠어요',
      fix: `지금 ${Math.floor(total / 60)}분, 목표 ${p.targetMinutes}분이에요. 좋아요를 더 눌러 주세요.`,
    },
    {
      id: 'rights',
      blocking: true,
      ok: tracks.length > 0 && bad.length === 0,
      label: '모든 곡을 상업용으로 쓸 수 있어요',
      fix: bad.length ? `출처를 확인해 주세요: ${bad.map((t) => t.name).join(', ')}` : '좋아요를 누른 곡이 없어요.',
    },
    {
      id: 'proof',
      blocking: true,
      ok: unproven.length === 0,
      label: '구매한 곡에 증빙이 있어요',
      fix: `곡 정보에 라이선스 번호나 링크를 적어 주세요: ${unproven.map((t) => t.name).join(', ')}`,
    },
    { id: 'cover', blocking: true, ok: p.cover !== null, label: '표지가 있어요', fix: '표지를 골라 주세요.' },
    {
      id: 'title',
      blocking: true,
      ok: p.title.trim() !== '' && p.line.trim() !== '',
      label: '제목과 한 줄 소개가 있어요',
      fix: '이 플리만의 소개를 아래에 적어 주세요.',
    },
    {
      id: 'render',
      blocking: true,
      ok: p.rendered !== null,
      label: '최신 내용으로 영상을 만들었어요',
      fix: '영상을 새로 만들어 주세요.',
    },
    {
      id: 'human',
      blocking: false,
      ok: p.humanNote.trim().length >= 20,
      label: '내가 한 작업을 적어 뒀어요',
      fix: '고른 기준이나 직접 연주한 부분을 20자 넘게 적어 주세요. 수익화 심사 때 쓸 근거예요.',
    },
    {
      id: 'reuse',
      blocking: false,
      ok: reused.length === 0,
      label: '다른 플리와 겹치는 곡이 없어요',
      fix: `다른 플리에서 이미 쓴 곡이에요: ${reused.map((t) => t.name).join(', ')}`,
    },
  ];
}
