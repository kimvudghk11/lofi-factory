import type { Direction, Reference, TrackPrompt } from './types.ts';

/** 참고 채널에서 뽑는 것은 장르·분위기·악기 같은 일반 특징뿐이다. 제목·아티스트 이름은 프롬프트로 보내지 않는다. */
export const TAGS: Record<string, { label: string; group: '장르' | '분위기' | '악기'; prompt: string; match: RegExp }> =
  {
    lofi: {
      label: '로파이',
      group: '장르',
      prompt: 'lofi jazz, soft hip hop drums',
      match: /lo-?fi|로파이|chill ?hop/i,
    },
    jazz: { label: '재즈', group: '장르', prompt: 'warm small-combo jazz', match: /jazz|재즈/i },
    groove: {
      label: '그루브',
      group: '장르',
      prompt: 'laid-back head-nodding groove, tight pocket, feel-good',
      match: /groove|그루브|리듬 ?타|laid-?back|신나는/i,
    },
    pop: { label: '팝', group: '장르', prompt: 'catchy instrumental pop hooks', match: /\bj?-?pop\b|팝/i },
    bossa: { label: '보사노바', group: '장르', prompt: 'gentle bossa nova rhythm', match: /bossa|보사/i },
    swing: { label: '스윙', group: '장르', prompt: 'light relaxed swing feel', match: /swing|스윙|big ?band/i },
    neosoul: { label: '네오소울', group: '장르', prompt: 'mellow neo-soul groove', match: /neo ?soul|r&b|소울/i },
    cafe: {
      label: '카페',
      group: '분위기',
      prompt: 'unhurried cafe afternoon mood',
      match: /caf[eé]|coffee|카페|커피|latte/i,
    },
    rain: {
      label: '비 오는 날',
      group: '분위기',
      prompt: 'rainy day mood, reflective',
      match: /rain|비 ?오는|빗소리|장마/i,
    },
    night: {
      label: '밤',
      group: '분위기',
      prompt: 'late night, intimate and quiet',
      match: /night|midnight|밤|새벽|sleep/i,
    },
    morning: {
      label: '아침',
      group: '분위기',
      prompt: 'bright gentle morning mood',
      match: /morning|아침|sunday|주말/i,
    },
    focus: {
      label: '집중',
      group: '분위기',
      prompt: 'steady and unobtrusive for focus',
      match: /study|work|focus|공부|작업|집중/i,
    },
    winter: {
      label: '겨울',
      group: '분위기',
      prompt: 'cozy winter warmth',
      match: /winter|snow|christmas|겨울|크리스마스|눈 ?오는/i,
    },
    piano: { label: '피아노', group: '악기', prompt: 'felt piano', match: /piano|피아노/i },
    guitar: { label: '기타', group: '악기', prompt: 'nylon string guitar', match: /guitar|기타/i },
    sax: { label: '색소폰', group: '악기', prompt: 'breathy tenor saxophone', match: /sax|색소폰/i },
    trumpet: { label: '트럼펫', group: '악기', prompt: 'soft muted trumpet', match: /trumpet|트럼펫/i },
    rhodes: { label: '일렉 피아노', group: '악기', prompt: 'Rhodes electric piano', match: /rhodes|electric piano/i },
    vibes: { label: '비브라폰', group: '악기', prompt: 'mellow vibraphone', match: /vibraphone|비브라폰/i },
  };

/** 𝐉𝐚𝐳𝐳처럼 꾸민 글자를 쓰는 제목이 많아 NFKC로 보통 글자로 바꾼 뒤 찾는다. */
export function guessTags(title: string): string[] {
  return Object.keys(TAGS).filter((k) => TAGS[k].match.test(title.normalize('NFKC')));
}

/** 참고 영상들에서 자주 나온 특징 순서. 동점이면 TAGS에 적힌 순서. */
export function buildProfile(refs: Pick<Reference, 'tags'>[]): { tag: string; count: number }[] {
  return Object.keys(TAGS)
    .map((tag) => ({ tag, count: refs.filter((r) => r.tags.includes(tag)).length }))
    .filter((t) => t.count > 0)
    .sort((a, b) => b.count - a.count);
}

export interface Sound {
  label: string;
  about: string;
  bpm: [number, number];
  base: string;
  leads: string[];
  feels: string[];
}

/**
 * 소리 방향. 한 문장 안에 부딪히는 말(부드러운 드럼 + 또렷한 드럼)을 넣지 않는다 — 모델이 뭉개진 소리를 낸다.
 * 가수나 곡 이름은 쓰지 않는다. 지지직(vinyl crackle) 계열 단어도 쓰지 않는다.
 */
export const SOUNDS: Record<string, Sound> = {
  cafe: {
    label: '카페 재즈힙합',
    about: '일렉 피아노와 통통 튀는 베이스',
    bpm: [88, 97],
    base: 'jazzhop, laid-back and feel-good, bouncy round electric bass, punchy hip hop drums, head-nodding pocket',
    leads: [
      'warm Rhodes electric piano melody',
      'mellow vibraphone melody',
      'jazzy clean guitar melody',
      'bright upright piano melody',
      'soft flute melody',
    ],
    feels: [
      'catchy short hook',
      'playful call and response',
      'smooth extended jazz chords',
      'sunny morning coffee mood',
      'relaxed improvised solo',
      'light percussion and shaker',
      'cozy and unhurried',
    ],
  },
  pop: {
    label: '기타 그루브 팝',
    about: '깔끔한 펑크 기타와 밝은 리듬',
    bpm: [98, 108],
    base: 'groove pop, cheerful and light, clean muted funk guitar, syncopated fingerstyle electric bass, tight dry drums',
    leads: [
      'catchy electric guitar hook',
      'bright synth lead hook',
      'soft organ melody',
      'playful electric piano riff',
      'whistle-like synth melody',
    ],
    feels: [
      'handclaps on the backbeat',
      'sunny walking mood',
      'bouncy disco-tinged rhythm',
      'warm brass accents',
      'breezy and carefree',
      'tight stop-and-go rhythm',
      'uplifting chorus section',
    ],
  },
  soul: {
    label: '소울 붐뱁',
    about: '묵직한 드럼과 소울 피아노',
    bpm: [86, 94],
    base: 'soulful boom bap hip hop, warm and confident, deep heavy bass, hard swinging drums, head-nodding energy',
    leads: [
      'chopped soul piano chords',
      'short horn section riff',
      'gritty organ riff',
      'soulful electric guitar licks',
      'jazzy piano loop',
    ],
    feels: [
      'good-time party warmth',
      'late afternoon street mood',
      'big punchy kick and snare',
      'nostalgic and proud',
      'funky drum breaks',
      'warm string swells',
      'swaggering groove',
    ],
  },
  rnb: {
    label: '비 오는 밤 R&B',
    about: '감성적인 코드와 촉촉한 분위기',
    bpm: [78, 88],
    base: 'contemporary R&B groove, bittersweet and intimate, lush jazzy electric piano chords, smooth sub bass, crisp soft snare',
    leads: [
      'mellow muted trumpet melody',
      'emotional piano melody',
      'silky synth melody',
      'soft nylon guitar melody',
      'tender saxophone melody',
    ],
    feels: [
      'rainy late night city mood',
      'longing and tender',
      'gentle finger snaps',
      'wide airy pads',
      'slow dance feeling',
      'quiet drive home mood',
      'warm and hopeful',
    ],
  },
  sax: {
    label: '색소폰 재즈힙합',
    about: '색소폰이 끌고 가는 세련된 그루브',
    bpm: [90, 100],
    base: 'jazz hip hop, smooth and playful, upright bass riff, crisp swinging drums, mellow electric piano comping',
    leads: [
      'breathy tenor saxophone lead melody',
      'smooth alto saxophone lead melody',
      'saxophone and trumpet unison melody',
      'soprano saxophone lead melody',
      'saxophone and guitar trading phrases',
    ],
    feels: [
      'stylish coffee shop',
      'cool evening mood',
      'short brass stabs',
      'relaxed improvised solo',
      'playful swing feel',
      'warm vibraphone accents',
      'confident and light',
    ],
  },
};
const TAIL = 'instrumental, no vocals, warm polished studio mix, starts immediately with the full groove';
const KEYS = [
  'C major',
  'A minor',
  'F major',
  'D minor',
  'G major',
  'E minor',
  'Bb major',
  'G minor',
  'Eb major',
  'C minor',
  'D major',
];
const FIRST = [
  'Quiet',
  'Amber',
  'Slow',
  'Paper',
  'Window',
  'Velvet',
  'Little',
  'Corner',
  'Faded',
  'Early',
  'Second',
  'Hidden',
  'Wooden',
];
const SECOND = [
  'Steps',
  'Lamp',
  'Letter',
  'Harbor',
  'Spoon',
  'Garden',
  'Sweater',
  'Station',
  'Balcony',
  'Pocket',
  'Avenue',
];

/** 소리 방향을 번갈아 쓰고 리드 악기, 느낌, 조, 빠르기를 돌린다. 목록 길이가 서로소라 조합이 겹치지 않는다. */
export function buildPrompts(
  sounds: string[],
  tags: string[],
  theme: string,
  count: number,
  offset = 0,
): TrackPrompt[] {
  const known = sounds.filter((x) => Object.hasOwn(SOUNDS, x)),
    use = known.length ? known : ['cafe'];
  const mood = tags.filter((t) => TAGS[t]?.group === '분위기').map((t) => TAGS[t].prompt);
  return Array.from({ length: count }, (_, n) => {
    const i = n + offset,
      sound = SOUNDS[use[i % use.length]],
      k = Math.floor(i / use.length);
    const [lo, hi] = sound.bpm,
      bpm = lo + ((k * 7 + i) % (hi - lo + 1)),
      key = KEYS[i % KEYS.length];
    return {
      name: `${FIRST[i % FIRST.length]} ${SECOND[i % SECOND.length]}`,
      bpm,
      key,
      prompt: [
        sound.base,
        sound.leads[k % sound.leads.length],
        sound.feels[k % sound.feels.length],
        ...(mood.length ? [mood[k % mood.length]] : []),
        theme,
        TAIL,
        `${bpm} BPM`,
        key,
      ].join(', '),
    };
  });
}

/** 플리 하나만의 소리 방향으로 만든다. 리드와 느낌의 개수가 달라 조합이 늦게 겹친다. */
export function directionPrompts(d: Direction, count: number, offset = 0): TrackPrompt[] {
  const [lo, hi] = d.bpm;
  return Array.from({ length: count }, (_, n) => {
    const i = n + offset,
      bpm = lo + ((i * 5) % (hi - lo + 1)),
      key = KEYS[i % KEYS.length],
      round = Math.floor(i / d.names.length);
    return {
      name: d.names[i % d.names.length] + (round ? ` ${round + 1}` : ''),
      bpm,
      key,
      prompt: [d.base, d.leads[i % d.leads.length], d.feels[i % d.feels.length], TAIL, `${bpm} BPM`, key].join(', '),
    };
  });
}

export function tracksNeeded(targetMinutes: number, trackSeconds: number, crossfade: number): number {
  return Math.ceil((targetMinutes * 60 - crossfade) / (trackSeconds - crossfade));
}
