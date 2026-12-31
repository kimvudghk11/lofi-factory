import { topicsOf } from './topics.ts';
import type { Pitch, Project } from './types.ts';

/** 유튜브 제목은 100자까지다. 길면 덜 중요한 뒤쪽부터 덜어 낸다. */
const MAX = 100;
const join = (...parts: string[]) => {
  const all = parts.filter(Boolean);
  while (all.length > 1 && all.join(' | ').length > MAX) all.pop();
  return all.join(' | ').slice(0, MAX).trim();
};

/** 번역한 제목도 100자에 맞춘다. */
export const fitTitle = (title: string) => join(...title.split(' | '));

/** 기분이나 순간을 먼저 말하고, 플리 이름과 듣는 때는 뒤에 둔다. */
export const pitchTitles = (name: string, p: Pitch) => ({
  ko: join(`Playlist 🎧 ${p.ko}`, name, p.koFor),
  en: join(`Playlist 🎧 ${p.en}`, name, p.enFor),
});

type Named = Pick<Project, 'title' | 'titles' | 'direction'>;
const topicTags = (p: Named) => topicsOf(`${videoTitles(p).en} ${p.direction?.base ?? ''}`).map((t) => t.tag);

/** 영상 태그. 화면에서 복사할 때와 앱이 올릴 때 똑같이 쓴다. 그 플리에 맞는 말만 붙인다. */
export const videoTags = (p: Named) => [
  ...new Set([
    'lofi',
    'jazzhop',
    'lofi jazz',
    (p.direction?.base ?? 'jazzhop').split(',')[0].trim(),
    ...topicTags(p),
    'study music',
    'work music',
    'chill beats',
    'instrumental',
    'playlist',
  ]),
];

/** 설명 끝에 붙는 해시태그 다섯 개. 앞의 둘은 늘 같고, 나머지는 그 플리의 때와 장소에서 고른다. */
export const hashtags = (p: Named) =>
  [...new Set(['lofi', 'jazzhop', ...topicTags(p), 'lofijazz', 'studymusic', 'chillbeats'])]
    .map((t) => `#${t.replace(/[^a-z0-9]/gi, '')}`)
    .slice(0, 5)
    .join(' ');

/** 문구가 없는 예전 플리는 이름과 장르로 만든다. */
export function videoTitles(p: Pick<Project, 'title' | 'titles' | 'direction'>): { ko: string; en: string } {
  if (p.titles) return p.titles;
  const en = join(
    `Playlist 🎧 ${p.title}`,
    `${(p.direction?.base ?? 'jazzhop').split(',')[0].trim()} for work, study & relax`,
  );
  return { ko: en, en };
}
