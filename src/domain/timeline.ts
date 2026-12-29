import type { Project, Track } from './types.ts';

export const CROSSFADE = 4;
export const accepted = (p: Project): Track[] => p.tracks.filter((t) => t.status === 'accepted');

export function computeTimeline(durations: number[], crossfade = CROSSFADE): { starts: number[]; total: number } {
  const starts: number[] = [];
  let at = 0;
  durations.forEach((d, i) => {
    starts.push(at);
    at += d - (i < durations.length - 1 ? crossfade : 0);
  });
  return { starts, total: at };
}

export function formatTimestamp(sec: number): string {
  const s = Math.floor(sec),
    h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    r = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

export const AI = new Set(['suno-paid', 'suno-free', 'stable-audio', 'ace-step']);

const REQUEST =
  'Got a genre or mood in mind? Leave it in the comments and it could be the next playlist.\nInstagram: https://www.instagram.com/woofgroove.official';

/** 0:00부터 시작하는 목록은 유튜브 챕터가 된다. AI 곡이 하나라도 있으면 고지가 반드시 들어간다. */
export function buildDescription(p: Project): string {
  const tracks = accepted(p);
  const { starts } = computeTimeline(tracks.map((t) => t.duration));
  const out = [p.line, '', ...tracks.map((t, i) => `${formatTimestamp(starts[i])} ${t.name}`), ''];
  out.push(REQUEST, '');
  if (tracks.some((t) => AI.has(t.source)))
    out.push('This playlist includes music made with generative AI, selected and arranged by the channel.', '');
  out.push('#lofi #lofijazz #jazz #studymusic');
  return out.join('\n').slice(0, 5000);
}

/** 엑셀이 수식으로 읽지 않게 =,+,-,@로 시작하는 칸 앞에 작은따옴표를 둔다. */
const cell = (v: string | number) =>
  `"${String(v)
    .replace(/^([=+\-@])/, "'$1")
    .replaceAll('"', '""')}"`;

export function buildRightsCsv(p: Project): string {
  const rows = accepted(p).map((t, i) => [i + 1, t.name, t.source, t.acquiredAt, t.note, t.prompt, t.sha256]);
  return (
    '\uFEFF' +
    [['순서', '곡', '출처', '받은 날', '증빙·내가 한 작업', '프롬프트', 'SHA-256'], ...rows]
      .map((r) => r.map(cell).join(','))
      .join('\r\n')
  );
}
