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
}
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
  if (down) c.drawImage(img, 0, 0, img.width, 40, 0, 0, W, down + 2); // 얼굴이 글씨와 겹치는 그림은 내리고 위를 같은 색으로 잇는다
  c.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2 + down, img.width * k, img.height * k);
  const tall = H > W,
    left = d.center ? W / 2 : tall ? 80 : 90,
    top = tall ? 130 : 56,
    { px, lines } = fit(c, title, d.center ? 640 : tall ? 900 : 1060, d.center ? 390 : tall ? 340 : 320, 240);
  c.textAlign = d.center ? 'center' : 'left';
  c.font = font(px);
  c.fillStyle = d.ink;
  lines.forEach((l, i) => c.fillText(l, left, top + px * 0.8 + i * px * 0.98));
  c.font = font(tall ? 46 : 50);
  if (tall) song = song.replace(', from ', d.center ? '\n' : ', from ');
  song
    .split('\n')
    .forEach((s, i) =>
      c.fillText(s, left + (d.center ? 0 : 4), top + lines.length * px * 0.98 + (tall ? 62 : 50) + i * 52),
    );
}
const any = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const recent = () => load<string[]>('scenes', []);
export const markUsed = ({ scene }: Design) =>
  save('scenes', [...recent().filter((x) => x !== scene), scene].slice(-6));

/** 서로 다른 장면과 색으로 n개를 뽑는다. */
export function drawDesigns(n: number, title = ''): Design[] {
  const shuffle = <T>(a: T[]) =>
      a
        .map((x) => ({ x, at: Math.random() }))
        .sort((p, q) => p.at - q.at)
        .map(({ x }) => x),
    old = recent();
  const scenes = shuffle(Object.keys(SCENES)).sort((a, b) => Number(old.includes(a)) - Number(old.includes(b))),
    colors = shuffle(COLORS);
  const mine = own(title, true);
  return [
    ...mine,
    ...scenes.slice(0, Math.max(0, n - mine.length)).map((scene, i) => {
      let [bg, ink] = colors[i % colors.length];
      if (DARK.has(bg) && ['terrier', 'trio', 'tide', 'scooter', 'bench'].includes(scene))
        [bg, ink] = any(COLORS.filter((c) => !DARK.has(c[0])));
      return { scene, bg, ink, flip: Math.random() < 0.5 };
    }),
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

/** 쇼츠용 세로 그림. 화면 아래와 오른쪽은 유튜브 버튼이 가리니 글자는 위에 둔다. */
async function paintShort(canvas: HTMLCanvasElement, d: Design, title: string, song: string) {
  if (d.full) return paintFull(canvas, d, d.hook ?? title, `${song}, from ${title}`, 1080, 1920);
  const { scene, bg, ink, flip } = d;
  const [img] = await Promise.all([
    loadImage(`art/scene-${scene}.webp`),
    document.fonts.load(font(100), `${title}${song}woof grv`).catch(() => {}),
  ]);
  canvas.width = 1080;
  canvas.height = 1920;
  const c = context(canvas),
    solo = SCENES[scene] === 'solo';
  c.fillStyle = bg;
  c.fillRect(0, 0, 1080, 1920);
  const words = title.trim().split(/\s+/);
  let px = 260;
  c.textAlign = 'center';
  c.fillStyle = ink;
  for (; px > 60; px -= 4) {
    c.font = font(px);
    if (Math.max(...words.map((l) => c.measureText(l).width)) <= 920 && words.length * px <= 520) break;
  }
  words.forEach((l, i) => c.fillText(l, 540, 190 + px * 0.8 + i * px * 0.98));
  const under = 190 + words.length * px * 0.98;
  c.font = font(58);
  c.fillText(song, 540, under + 90);
  // 홀로 선 강아지는 화면 아래까지 크게, 나머지는 바닥에 앉힌다.
  const top = under + 150,
    w = solo
      ? Math.min(760, ((1920 - top) * 1.25 * img.width) / img.height)
      : Math.min(1000, ((1660 - top) * img.width) / img.height),
    h = (w * img.height) / img.width;
  c.save();
  if (flip) {
    c.translate(1080, 0);
    c.scale(-1, 1);
  }
  c.imageSmoothingQuality = 'high';
  c.drawImage(img, (1080 - w) / 2, solo ? top : Math.max(top, 1640 - h), w, h);
  c.restore();
  if (!solo) {
    c.font = font(54);
    c.fillText('woof groove', 540, 1760);
  }
}
/** 쇼츠 세 개에 서로 다른 장면을 준다. 그 플리에 맞춰 그린 그림이 있으면 먼저 쓴다. */
export async function shortFiles(title: string, songs: string[]) {
  return Promise.all(
    [...own(title, false), ...drawDesigns(songs.length)].slice(0, songs.length).map(async (d, i) => {
      const k = document.createElement('canvas');
      await paintShort(k, d, title, songs[i]);
      return toJpeg(k);
    }),
  );
}
