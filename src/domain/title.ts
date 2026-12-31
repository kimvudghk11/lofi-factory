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

/** 유튜브 검색창이 추천하는 말 가운데 채널에 맞는 것. 많이 나온 순서이고, 어느 플리에나 맞는 말만 둔다(2027년 1월). */
const SEARCHED =
  'lofi hip hop,lofi music,lofi beats,jazz hop,study music,music for studying,work music,focus music,Woof Groove,relaxing music,chillhop,jazz hip hop,cafe music,coffee shop music,chill music,background music,jazz music,chill beats,lofi for studying,instrumental beats,jazz for studying,music for work,beats to study to,lofi for work,lofi study music,jazz lofi,instrumental music'.split(
    ',',
  );
/** 태그는 모두 합쳐 500자까지다. 쇼츠에 하나 더 붙으므로 조금 남긴다. */
const TAG_ROOM = 480;

/** 영상 태그. 화면에서 복사할 때와 앱이 올릴 때 똑같이 쓴다. 그 플리에 맞는 말만 붙인다. */
export function videoTags(p: Named): string[] {
  const own = ['lofi', 'jazzhop', 'lofi jazz', (p.direction?.base ?? 'jazzhop').split(',')[0].trim(), ...topicTags(p)];
  let room = TAG_ROOM;
  return [...new Set([...own, ...SEARCHED])].filter((t) => {
    const size = t.length + (t.includes(' ') ? 3 : 1); // 띄어쓰기가 있으면 따옴표 두 개까지 센다
    if (size > room) return false;
    room -= size;
    return true;
  });
}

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
