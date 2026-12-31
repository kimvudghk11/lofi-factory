import { load, save } from './storage.ts';

// 표지를 그린다. 장면, 색, 방향을 섞고 플리 제목을 넣는다. 최근에 쓴 장면은 한 바퀴 돌 때까지 다시 쓰지 않는다.
type Shape = 'wide' | 'tall' | 'solo';
/** 표지 하나의 구성. full이 있으면 배경까지 그린 장면, 없으면 강아지 그림에 색을 입힌다. */
export interface Design {
  scene: string;
  ink: string;
  bg: string;
  flip: boolean;
  full?: boolean;
  title?: string;
  hook?: string;
  down?: number;
  center?: boolean;
  layout?: Layout;
  backdrop?: Backdrop;
}
/** 쇼츠 구도. stand는 가운데 글씨와 서 있는 강아지, close는 얼굴 가까이, strip은 기울인 띠 글씨. */
const LAYOUTS = ['stand', 'close', 'strip'] as const;
type Layout = (typeof LAYOUTS)[number];
const BACKDROPS = ['sun', 'rays', 'dots', 'stripes', 'floor'] as const;
type Backdrop = (typeof BACKDROPS)[number];
interface FullScene {
  mood: string;
  ink: string;
  wide?: boolean;
  title?: string;
  hook?: string;
  down?: number;
  center?: boolean;
}
const SCENES: Record<string, Shape> = {
  counter: 'wide',
  trio: 'wide',
  stroll: 'wide',
  tide: 'wide',
  scooter: 'wide',
  bench: 'wide',
  run: 'wide',
  suitcase: 'wide',
  sit: 'wide',
  rain: 'tall',
  basset: 'solo',
  shiba: 'solo',
  terrier: 'solo',
};
/** 장면마다 어울리는 말. 플리 제목과 소개에 이 말이 있으면 그 장면을 먼저 쓴다. */
const FITS: Record<string, RegExp> = {
  counter: /caf[eé]|coffee|seat|study|work|book|to-do/i,
  trio: /groov|party|funk|boom ?bap|weekend/i,
  stroll: /walk|stroll|park|sunday|morning/i,
  tide: /beach|\bsea\b|tide|summer|\bsunny\b|island|vacation/i,
  scooter: /drive|\brid(?:e|ing)|road|scooter|city/i,
  bench: /night|evening|quiet|bench|late/i,
  run: /\brun|jog|miles|workout/i,
  suitcase: /\btrip|travel|train|airport|platform|winter|snow|packing/i,
  sit: /chill|slow|lazy|rest|home|easy/i,
  rain: /\brain|umbrella|drizzl|puddle/i,
};
const ONLY = new Set(['rain', 'run']); // 분위기가 맞을 때만 쓴다
const WARM = /\bsun(?:ny)?\b|summer|beach/i; // 목도리와 어두운 밤 색은 뺀다
const NIGHTLY = new Set(['#21396f', '#6f63c9']);
/** 한 마리만 있어 얼굴을 크게 잘라도 되는 장면. */
const SINGLE = new Set(['counter', 'suitcase', 'sit', 'rain', 'basset', 'shiba', 'terrier']);
const COLORS: [bg: string, ink: string][] = [
  ['#fcd451', '#d63a22'],
  ['#8ecbf3', '#c8321c'],
  ['#21396f', '#ffd35c'],
  ['#f0899c', '#fff6e0'],
  ['#6f63c9', '#ffd35c'],
  ['#2f7f6c', '#ffcf4a'],
  ['#8fe0bf', '#1f4a8f'],
  ['#e8643c', '#fff1cf'],
  ['#f4e6c8', '#28407f'],
];
const DARK = new Set(['#21396f']); // 후드티와 외곽선이 묻히는 색에는 밝은 장면만 쓴다
/** 배경까지 통째로 그린 장면. 위쪽이 비어 있어 제목을 얹는다. mood는 이 그림을 그려 준 플리다. */
const FULL: Record<string, FullScene> = {
  river: { mood: 'first light miles.', ink: '#1f2f5c', wide: true, title: 'first light\nmiles.' },
  laces: { mood: 'first light miles.', ink: '#ffe3a3', hook: 'lace up. press play.', down: 90 },
  dash: { mood: 'first light miles.', ink: '#fff6e0', hook: 'lofi, but faster.', down: 40 },
  curb: { mood: 'first light miles.', ink: '#26305f', hook: 'you ran.\nyou earned it.', down: 40 },
  picnic: { mood: 'sunday stroll.', ink: '#fff6e0', hook: 'today: do nothing.' },
  avenue: { mood: 'sunday stroll.', ink: '#c8321c', hook: 'take the long way home.', center: true },
  cone: { mood: 'sunday stroll.', ink: '#fff6e0', hook: "it's fine. it's sunday.", down: 230 },
  platform: { mood: 'platform nine.', ink: '#ffe3a3', wide: true, title: 'platform\nnine.' },
  window: { mood: 'platform nine.', ink: '#ffe3a3', hook: 'miss your stop.' },
  noodles: { mood: 'platform nine.', ink: '#fff6e0', hook: 'one more bowl. one more song.' },
  organ: { mood: 'platform nine.', ink: '#fff6e0', hook: 'delayed?\nplay louder.' },
  bayride: { mood: 'friday scooter.', ink: '#ffd9e6', wide: true, title: 'friday\nscooter.', down: 22 },
  clockout: { mood: 'friday scooter.', ink: '#fff6e0', hook: "it's friday.\nrun.", down: 110 },
  neon: { mood: 'friday scooter.', ink: '#ffd9e6', hook: 'the city looks good on you.', down: 120 },
  rooftop: { mood: 'friday scooter.', ink: '#fff6e0', hook: 'pizza first.\nplans later.' },
  jazzbar: { mood: 'last bus home.', ink: '#ffdf9e', wide: true, title: 'last bus\nhome.' },
  cornet: { mood: 'last bus home.', ink: '#ffdf9e', hook: 'one last\nsong.', down: 150 },
  nightbus: { mood: 'last bus home.', ink: '#1b1438', hook: 'wake me\nat my stop.', center: true, down: 110 },
  bass: { mood: 'last bus home.', ink: '#3a2412', hook: 'small dog.\nbig bass.' },
  frontrow: { mood: 'front row.', ink: '#fff1cf', wide: true, title: 'front\nrow.' },
  popcorn: { mood: 'front row.', ink: '#c8321c', hook: 'best seat.\nno ticket.', down: 90 },
  napglass: { mood: 'front row.', ink: '#1f3b2c', hook: 'just one\nmore tab.', down: 60 },
  parade: { mood: 'front row.', ink: '#fff6e0', hook: "turn it up.\nit's sunny." },
  wetpiano: { mood: 'after the rain.', ink: '#ffdf9e', wide: true, title: 'after\nthe rain.' },
  raindrops: { mood: 'after the rain.', ink: '#ffdf9e', hook: 'it stopped.\nstay anyway.' },
  puddle: { mood: 'after the rain.', ink: '#ffe15a', hook: 'puddle.\nworth it.', down: 40 },
  laundry: { mood: 'after the rain.', ink: '#1f3b2c', hook: 'almost dry.' },
  velvet: { mood: 'velvet hour.', ink: '#ffdf9e', wide: true, title: 'velvet\nhour.' },
  coda: { mood: 'velvet hour.', ink: '#ffdf9e', hook: 'midnight.\nshe ordered first.' },
  mirror: { mood: 'velvet hour.', ink: '#3b1220', hook: 'act cool.\nact cool.' },
  taxi: { mood: 'velvet hour.', ink: '#ffdf9e', hook: "2 am.\ndon't text him." },
  halfcourt: { mood: 'half court.', ink: '#ffb347', wide: true, title: 'half\ncourt.' },
  boombox: { mood: 'half court.', ink: '#fff1cf', hook: 'big beat.\nsmall legs.' },
  airball: { mood: 'half court.', ink: '#ffb347', hook: 'midnight.\nstill no dunk.' },
  pizza: { mood: 'half court.', ink: '#fff1cf', hook: '1 am.\ncheese on the beat.' },
  snowdoor: { mood: 'snowed in.', ink: '#23407a', wide: true, title: 'snowed\nin.' },
  snowhat: { mood: 'snowed in.', ink: '#23407a', hook: 'snow day.\nno plans. good.' },
  tencups: { mood: 'snowed in.', ink: '#7a2417', hook: 'one more cup.\nthen i study.' },
  snowdog: { mood: 'snowed in.', ink: '#fff6e0', hook: 'work from\nsnow today.' },
  firstpage: { mood: 'new year, page one.', ink: '#fff1cf', wide: true, title: 'new year,\npage one.' },
  crumple: { mood: 'new year, page one.', ink: '#1f3b2c', hook: 'page one.\nattempt nine.' },
  inkblot: { mood: 'new year, page one.', ink: '#1f3a8f', hook: 'fresh ink.\nfresh start.' },
  burrito: { mood: 'new year, page one.', ink: '#ffdf9e', hook: 'new plans.\nsame me.' },
};
const own = (title: string, wide: boolean): Design[] =>
  Object.entries(FULL)
    .filter(([, x]) => x.mood === title.trim() && !!x.wide === wide)
    .map(([scene, { ink, hook, down, center, title: lines }]) => ({
      scene,
      full: true,
      bg: '',
      flip: false,
      ink,
      hook,
      down,
      center,
      title: lines,
    }));
const font = (px: number) => `${px}px "Bagel Fat One", "Malgun Gothic", sans-serif`;
const context = (canvas: HTMLCanvasElement) => {
  const c = canvas.getContext('2d');
  if (!c) throw new Error('이 브라우저에서는 표지를 그릴 수 없어요');
  return c;
};
/** 제목을 lines줄 이하로 나누는 방법 가운데 글씨가 가장 커지는 것을 고른다. */
function fit(c: CanvasRenderingContext2D, title: string, width: number, height: number, most: number) {
  const words = title
      .trim()
      .split(/ +|(?=\n)/)
      .map((w) => w.trim()),
    fixed = title.includes('\n') ? title.split('\n') : null;
  let best: { px: number; lines: string[] } = { px: 0, lines: [] };
  for (let mask = 0; mask < 1 << Math.max(0, words.length - 1); mask++) {
    const lines = fixed ? [...fixed] : [words[0]];
    if (!fixed)
      words.slice(1).forEach((w, i) => {
        if ((mask >> i) & 1) lines.push(w);
        else lines[lines.length - 1] += ` ${w}`;
      });
    c.font = font(100);
    const px = Math.floor(
      Math.min(
        most,
        (width / Math.max(...lines.map((l) => c.measureText(l).width))) * 100,
        height / lines.length / 0.98,
      ),
    );
    if (px > best.px) best = { px, lines };
  }
  return best;
}
/** 그림을 화면에 꽉 채우고 제목을 위쪽 빈 하늘에 쓴다. */
async function paintFull(
  canvas: HTMLCanvasElement,
  d: Design,
  title: string,
  song: string,
  W: number,
  H: number,
  scale = 1,
) {
  const [img] = await Promise.all([
    loadImage(`art/full-${d.scene}.webp`),
    document.fonts.load(font(100), `${title}${song}woof grv`).catch(() => {}),
  ]);
  // 넘기던 손을 멈추게 하는 첫 문구가 제일 크고, 곡 이름은 그 아래에 작게 온다.
  canvas.width = W * scale;
  canvas.height = H * scale;
  const c = context(canvas);
  c.scale(scale, scale);
  c.imageSmoothingQuality = 'high';
  const k = Math.max(W / img.width, H / img.height);
  const down = d.down ?? 0;
  const tall = H > W,
    feed = H === FEED,
    // 피드용은 세로 그림의 위를 조금, 아래를 더 잘라 글씨 자리와 얼굴을 남긴다.
    y = feed ? (H - img.height * k) * 0.42 + down : (H - img.height * k) / 2 + down;
  if (y > 0) c.drawImage(img, 0, 0, img.width, 40, 0, 0, W, y + 2); // 얼굴이 글씨와 겹치는 그림은 내리고 위를 같은 색으로 잇는다
  c.drawImage(img, (W - img.width * k) / 2, y, img.width * k, img.height * k);
  const left = d.center ? W / 2 : tall ? 80 : 90,
    top = feed ? 64 : tall ? 130 : 56,
    { px, lines } = fit(
      c,
      title,
      d.center ? 640 : tall ? 900 : 1060,
      feed ? 210 : d.center ? 390 : tall ? 340 : 320,
      feed ? 150 : 240,
    );
  c.textAlign = d.center ? 'center' : 'left';
  c.font = font(px);
  c.fillStyle = d.ink;
  lines.forEach((l, i) => c.fillText(l, left, top + px * 0.8 + i * px * 0.98));
  const tail = /[gjpqy]/.test(lines.at(-1) ?? '') ? px * 0.12 : 0; // 꼬리가 내려오는 글자와 아랫줄이 붙지 않게 띄운다
  c.font = font(tall ? 46 : 50);
  if (tall) song = song.replace(', from ', d.center ? '\n' : ', from ');
  song
    .split('\n')
    .forEach((s, i) =>
      c.fillText(s, left + (d.center ? 0 : 4), top + lines.length * px * 0.98 + tail + (tall ? 62 : 50) + i * 52),
    );
}
const any = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const recent = () => load<string[]>('scenes', []);
export const markUsed = ({ scene }: Design) =>
  save('scenes', [...recent().filter((x) => x !== scene), scene].slice(-6));

const shuffle = <T>(a: readonly T[]) =>
  a
    .map((x) => ({ x, at: Math.random() }))
    .sort((p, q) => p.at - q.at)
    .map(({ x }) => x);
/** 분위기에 맞는 장면을 먼저, 그 안에서는 최근에 안 쓴 장면을 먼저 둔다. 다른 플리 표지에 쓴 장면(used)은 맨 뒤로 보낸다. */
function scenesFor(mood: string, used: string[] = []) {
  const old = recent(),
    fits = (s: string) => FITS[s]?.test(mood) ?? false,
    rank = (s: string) => (fits(s) ? 2 : 0) - (old.includes(s) ? 1 : 0) - (used.includes(s) ? 10 : 0);
  return shuffle(Object.keys(SCENES))
    .filter((s) => (fits(s) || !ONLY.has(s)) && !(s === 'suitcase' && WARM.test(mood)))
    .sort((a, b) => rank(b) - rank(a));
}
const colorsFor = (mood: string) => shuffle(COLORS).filter(([bg]) => !WARM.test(mood) || !NIGHTLY.has(bg));
const clashes = (scene: string, bg: string) =>
  DARK.has(bg) && ['terrier', 'trio', 'tide', 'scooter', 'bench'].includes(scene);
/** 장면마다 겹치지 않는 색을 하나씩 준다. */
function paint(scenes: string[], mood: string): Design[] {
  const left = colorsFor(mood);
  return scenes.map((scene) => {
    if (!left.length) left.push(...colorsFor(mood));
    const at = Math.max(
        0,
        left.findIndex(([bg]) => !clashes(scene, bg)),
      ),
      [[bg, ink]] = left.splice(at, 1);
    return { scene, bg, ink, flip: Math.random() < 0.5 };
  });
}

/** 서로 다른 장면과 색으로 n개를 뽑는다. mood는 영어 제목과 소개다. */
export function drawDesigns(n: number, title = '', mood = '', used: string[] = []): Design[] {
  const mine = own(title, true),
    all = `${title} ${mood}`;
  return [...mine, ...paint(scenesFor(all, used).slice(0, Math.max(0, n - mine.length)), all)];
}
/** 쇼츠 n개. 그 플리에 맞춰 그린 그림이 있으면 먼저 쓰고, 나머지는 구도와 배경까지 모두 다르게 한다. fresh면 전용 그림 말고 새로 뽑는다. */
export function drawShorts(n: number, title = '', mood = '', fresh = false): Design[] {
  const mine = fresh ? [] : own(title, false).slice(0, n),
    all = `${title} ${mood}`,
    pool = scenesFor(all),
    layouts = shuffle(LAYOUTS),
    backdrops = shuffle(BACKDROPS);
  const scenes = Array.from({ length: n - mine.length }, (_, i) => {
    const at = layouts[i % layouts.length] === 'close' ? pool.findIndex((s) => SINGLE.has(s)) : 0;
    return pool.splice(at, 1)[0];
  });
  return [
    ...mine,
    ...paint(scenes, all).map((d, i) => ({
      ...d,
      layout: layouts[i % layouts.length],
      backdrop: backdrops[i % backdrops.length],
    })),
  ];
}
const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((ok, fail) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => fail(new Error('표지 그림을 불러오지 못했어요'));
    i.src = src;
  });

export async function paintCover(canvas: HTMLCanvasElement, d: Design, title: string, width = 1920) {
  if (d.full) return paintFull(canvas, d, d.title ?? title, 'woof groove', 1920, 1080, width / 1920);
  const { scene, bg, ink, flip } = d;
  const [img] = await Promise.all([
    loadImage(`art/scene-${scene}.webp`),
    document.fonts.load(font(100), `${title}woof grv`).catch(() => {}),
  ]);
  canvas.width = width;
  canvas.height = (width * 9) / 16;
  const c = context(canvas),
    kind = SCENES[scene];
  c.scale(width / 1920, width / 1920);
  c.fillStyle = bg;
  c.fillRect(0, 0, 1920, 1080);
  const h = kind === 'solo' ? 1520 : Math.min(kind === 'tall' ? 1030 : 900, (1110 * img.height) / img.width),
    w = (h * img.width) / img.height;
  const x = 1920 - w - (kind === 'solo' ? 130 : 50),
    y = kind === 'solo' ? 80 : 1050 - h;
  c.save();
  if (flip) {
    c.translate(1920, 0);
    c.scale(-1, 1);
  }
  c.imageSmoothingQuality = 'high';
  c.drawImage(img, x, y, w, h);
  c.restore();
  // 제목은 그림이 없는 쪽에, 낱말마다 줄을 바꿔 들어가는 가장 큰 글씨로 쓴다.
  const room = x - 110,
    words = title.trim().split(/\s+/),
    lines =
      words.length > 4
        ? words.reduce<string[]>((a, t) => {
            const l = a.at(-1);
            if (l && (l + t).length < 11) a[a.length - 1] = `${l} ${t}`;
            else a.push(t);
            return a;
          }, [])
        : words;
  let px = 280;
  c.fillStyle = ink;
  c.textBaseline = 'alphabetic';
  for (; px > 60; px -= 4) {
    c.font = font(px);
    if (Math.max(...lines.map((l) => c.measureText(l).width)) <= room && lines.length * px * 0.98 <= 800) break;
  }
  c.textAlign = flip ? 'right' : 'left';
  const left = flip ? 1840 : 80,
    top = 90 + px * 0.8;
  lines.forEach((l, i) => c.fillText(l, left, top + i * px * 0.98));
  c.font = font(62);
  c.fillText('woof groove', left, 1000);
}
const toJpeg = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((ok, fail) =>
    canvas.toBlob((b) => (b ? ok(b) : fail(new Error('표지를 만들지 못했어요'))), 'image/jpeg', 0.94),
  );
export async function coverFile(design: Design, title: string) {
  const canvas = document.createElement('canvas');
  await paintCover(canvas, design, title);
  return toJpeg(canvas);
}

/** 단색 배경 위에 같은 색 계열의 무늬를 깐다. 글씨가 있는 위쪽은 옅게 둔다. */
function paintBackdrop(c: CanvasRenderingContext2D, d: Design, H: number) {
  c.fillStyle = d.bg;
  c.fillRect(0, 0, 1080, H);
  c.save();
  c.translate(0, H - 1920); // 무늬는 바닥에 맞춘다
  c.fillStyle = DARK.has(d.bg) ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.3)';
  if (d.backdrop === 'sun') {
    c.beginPath();
    c.arc(540, 1240, 560, 0, Math.PI * 2);
    c.fill();
  } else if (d.backdrop === 'rays') {
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      c.beginPath();
      c.moveTo(540, 1250);
      c.lineTo(540 + 2200 * Math.cos(a), 1250 + 2200 * Math.sin(a));
      c.lineTo(540 + 2200 * Math.cos(a + 0.26), 1250 + 2200 * Math.sin(a + 0.26));
      c.fill();
    }
  } else if (d.backdrop === 'dots') {
    for (let y = 760; y < 1960; y += 60)
      for (let x = (y / 60) % 2 ? 0 : 30; x <= 1080; x += 60) {
        c.beginPath();
        c.arc(x, y, ((y - 700) / 1220) * 26, 0, Math.PI * 2);
        c.fill();
      }
  } else if (d.backdrop === 'stripes') {
    for (let x = -1920; x < 1080; x += 240) {
      c.beginPath();
      c.moveTo(x, 1920);
      c.lineTo(x + 1920, 0);
      c.lineTo(x + 2040, 0);
      c.lineTo(x + 120, 1920);
      c.fill();
    }
  } else if (d.backdrop === 'floor') {
    for (let y = 0; y < 5; y++) for (let x = y % 2; x < 9; x += 2) c.fillRect(x * 120, 1380 + y * 120, 120, 120);
  }
  c.restore();
}
/** 인스타 피드에 맞는 4:5 높이. */
export const FEED = 1350;
/** 쇼츠용 세로 그림. 화면 아래와 오른쪽은 유튜브 버튼이 가리니 글자는 위에 둔다. 높이를 FEED로 주면 인스타 피드용이다. */
export async function paintShort(
  canvas: HTMLCanvasElement,
  d: Design,
  title: string,
  song: string,
  hook?: string,
  H = 1920,
) {
  const small = `${song}, from ${title}`;
  if (d.full) return paintFull(canvas, d, d.hook ?? title, small, 1080, H);
  const words = hook ?? song,
    under = hook ? small : `from ${title}`;
  const [img] = await Promise.all([
    loadImage(`art/scene-${d.scene}.webp`),
    document.fonts.load(font(100), `${words}${small}woof grv`).catch(() => {}),
  ]);
  canvas.width = 1080;
  canvas.height = H;
  const feed = H === FEED,
    head = feed ? 80 : 170,
    floor = feed ? 1290 : 1700;
  const c = context(canvas);
  paintBackdrop(c, d, H);
  const strip = d.layout === 'strip',
    { px, lines } = fit(c, words, strip ? 820 : 920, feed ? 290 : 470, feed ? 170 : 250),
    step = px * (strip ? 1.16 : 0.98);
  let bottom = head + lines.length * step;
  c.save();
  c.fillStyle = d.ink;
  if (strip) {
    // 줄마다 글자색 띠를 깔고 배경색으로 쓴다.
    c.translate(80, head + 30);
    c.rotate(-0.07);
    lines.forEach((l, i) => {
      c.font = font(px);
      c.fillStyle = d.ink;
      c.fillRect(-24, i * step, c.measureText(l).width + 48, px * 1.1);
      c.fillStyle = d.bg;
      c.fillText(l, 0, i * step + px * 0.88);
    });
    c.font = font(46);
    c.fillStyle = d.ink;
    c.fillText(under, 0, lines.length * step + 58);
    bottom += 110;
  } else {
    c.textAlign = 'center';
    c.font = font(px);
    lines.forEach((l, i) => c.fillText(l, 540, head + px * 0.8 + i * step));
    c.font = font(46);
    c.fillText(under, 540, bottom + 70);
    bottom += 90;
  }
  c.restore();
  // close는 얼굴이 크게 보이게 아래를 잘라 내고, 나머지는 바닥에 앉힌다.
  const top = bottom + 50,
    solo = SCENES[d.scene] === 'solo';
  let w = Math.min(solo ? 620 : 1000, ((floor - top) * img.width) / img.height),
    y = floor - (w * img.height) / img.width;
  if (d.layout === 'close') {
    w = solo ? 1000 : 1350;
    y = top;
  }
  const h = (w * img.height) / img.width;
  c.save();
  if (d.flip) {
    c.translate(1080, 0);
    c.scale(-1, 1);
  }
  c.imageSmoothingQuality = 'high';
  const face = d.layout === 'close' && d.scene === 'suitcase' ? 0.36 : 0.5; // 얼굴이 왼쪽에 치우친 그림이다
  c.drawImage(img, 540 - w * face, y, w, h);
  c.restore();
}
/** 그 플리에 맞춰 그린 쇼츠 그림에 적힌 문구. 쇼츠 순서와 같다. */
export const hooksOf = (title: string) =>
  own(title, false).flatMap((d) => (d.hook ? [d.hook.replaceAll('\n', ' ')] : []));
/** 쇼츠 그림 파일과 같은 그림의 인스타 피드용 파일. 쓴 장면은 적어 두어 다음에는 다른 장면이 먼저 나온다. */
export async function shortFiles(title: string, songs: string[], mood = '', hooks: string[] = [], fresh = false) {
  const designs = drawShorts(songs.length, title, mood, fresh);
  designs.filter((d) => !d.full).forEach(markUsed);
  return Promise.all(
    designs.map(async (d, i) => {
      const draw = async (H?: number) => {
        const k = document.createElement('canvas');
        await paintShort(k, d, title, songs[i], hooks[i], H);
        return toJpeg(k);
      };
      return { short: await draw(), feed: await draw(FEED) };
    }),
  );
}

/** 그림 도구에 붙여 넣는 글. 장면 뒤에 늘 같은 강아지와 그림체를 붙여 채널 그림이 한 식구로 보이게 한다. */
export const artPrompt = (scene: string) =>
  `Wide 16:9 full scene illustration. ${scene} The basset hound is tricolor with very long droopy brown ears, white blaze, heavy jowls and a deadpan expression; the shiba inu wears big red headphones; the terrier is scruffy, shaggy and grey with a mustard-yellow ribbed beanie; all wear small black sunglasses. The LEFT half and the upper left are one empty flat colour, left clear for a title. Characters: big oversized head and short small body, about two and a half heads tall. Style: simple, charming hand-drawn newspaper comic strip character, confident brush-and-ink outline with varying line weight and slightly wobbly strokes, few details, flat limited colors, subtle vintage screen-print grain. No text, no letters, no logo, no geometric vector look, no 3D, no gradients. A completely original character, not resembling any existing cartoon character.`;
