import type { Pitch, Project } from './types.ts';

/** 유튜브 제목은 100자까지다. 길면 덜 중요한 뒤쪽부터 덜어 낸다. */
const MAX = 100;
const join = (...parts: string[]) => {
  const all = parts.filter(Boolean);
  while (all.length > 1 && all.join(' | ').length > MAX) all.pop();
  return all.join(' | ').slice(0, MAX).trim();
};

/** 기분이나 순간을 먼저 말하고, 플리 이름과 듣는 때는 뒤에 둔다. */
export const pitchTitles = (name: string, p: Pitch) => ({
  ko: join(`Playlist 🎧 ${p.ko}`, name, p.koFor),
  en: join(`Playlist 🎧 ${p.en}`, name, p.enFor),
});

/** 영상 태그. 화면에서 복사할 때와 앱이 올릴 때 똑같이 쓴다. */
export const videoTags = (p: Pick<Project, 'direction'>) => [
  ...new Set([
    'lofi',
    'jazzhop',
    'lofi jazz',
    (p.direction?.base ?? 'jazzhop').split(',')[0].trim(),
    'study music',
    'work music',
    'chill beats',
    'instrumental',
    'playlist',
    '로파이',
    '재즈힙합',
    '공부할 때 듣는 음악',
  ]),
];

/** 문구가 없는 예전 플리는 이름과 장르로 만든다. */
export function videoTitles(p: Pick<Project, 'title' | 'titles' | 'direction'>): { ko: string; en: string } {
  if (p.titles) return p.titles;
  const en = join(
    `Playlist 🎧 ${p.title}`,
    `${(p.direction?.base ?? 'jazzhop').split(',')[0].trim()} for work, study & relax`,
  );
  return { ko: en, en };
}
