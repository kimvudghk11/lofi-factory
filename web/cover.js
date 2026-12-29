// 표지를 그린다. 장면, 색, 방향을 섞고 플리 제목을 넣는다. 최근에 쓴 장면은 한 바퀴 돌 때까지 다시 쓰지 않는다.
const SCENES = { counter: 'wide', trio: 'wide', stroll: 'wide', tide: 'wide', scooter: 'wide', bench: 'wide', sit: 'wide', rain: 'tall', basset: 'solo', shiba: 'solo', terrier: 'solo' };
const COLORS = [['#fcd451', '#d63a22'], ['#8ecbf3', '#c8321c'], ['#21396f', '#ffd35c'], ['#f0899c', '#fff6e0'], ['#6f63c9', '#ffd35c'], ['#2f7f6c', '#ffcf4a'], ['#8fe0bf', '#1f4a8f'], ['#e8643c', '#fff1cf'], ['#f4e6c8', '#28407f']];
const DARK = new Set(['#21396f']); // 후드티와 외곽선이 묻히는 색에는 밝은 장면만 쓴다
const any = (list) => list[Math.floor(Math.random() * list.length)];
const read = () => { try { return JSON.parse(localStorage.getItem('scenes')) ?? []; } catch { return []; } };
export const used = (scene) => { try { localStorage.setItem('scenes', JSON.stringify([...read().filter((x) => x !== scene), scene].slice(-6))); } catch { /* 저장이 막혀도 표지는 만든다 */ } };

/** 서로 다른 장면과 색으로 n개를 뽑는다. */
export function drawDesigns(n) {
  const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((x) => x[1]), old = read();
  const scenes = shuffle(Object.keys(SCENES)).sort((a, b) => old.includes(a) - old.includes(b)), colors = shuffle(COLORS);
  return scenes.slice(0, n).map((scene, i) => {
    let [bg, ink] = colors[i % colors.length];
    if (DARK.has(bg) && ['terrier', 'trio', 'tide', 'scooter', 'bench'].includes(scene)) [bg, ink] = any(COLORS.filter((c) => !DARK.has(c[0])));
    return { scene, bg, ink, flip: Math.random() < .5 };
  });
}
const load = (src) => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error('표지 그림을 불러오지 못했어요')); i.src = src; });

export async function paintCover(canvas, { scene, bg, ink, flip }, title, width = 1920) {
  const font = (px) => `${px}px "Bagel Fat One", "Malgun Gothic", sans-serif`;
  const [img] = await Promise.all([load(`art/scene-${scene}.webp`), document.fonts.load(font(100), `${title}woof grv`).catch(() => {})]);
  canvas.width = width; canvas.height = width * 9 / 16;
  const c = canvas.getContext('2d'), kind = SCENES[scene]; c.scale(width / 1920, width / 1920);
  c.fillStyle = bg; c.fillRect(0, 0, 1920, 1080);
  const h = kind === 'solo' ? 1520 : Math.min(kind === 'tall' ? 1030 : 900, 1110 * img.height / img.width), w = h * img.width / img.height;
  const x = 1920 - w - (kind === 'solo' ? 130 : 50), y = kind === 'solo' ? 80 : 1050 - h;
  c.save(); if (flip) { c.translate(1920, 0); c.scale(-1, 1); } c.imageSmoothingQuality = 'high'; c.drawImage(img, x, y, w, h); c.restore();
  // 제목은 그림이 없는 쪽에, 낱말마다 줄을 바꿔 들어가는 가장 큰 글씨로 쓴다.
  const room = x - 110, words = title.trim().split(/\s+/), lines = words.length > 4 ? words.reduce((a, t) => { const l = a.at(-1); if (l && (l + t).length < 11) a[a.length - 1] = `${l} ${t}`; else a.push(t); return a; }, []) : words;
  let px = 280; c.fillStyle = ink; c.textBaseline = 'alphabetic';
  for (; px > 60; px -= 4) { c.font = font(px); if (Math.max(...lines.map((l) => c.measureText(l).width)) <= room && lines.length * px * .98 <= 800) break; }
  c.textAlign = flip ? 'right' : 'left';
  const left = flip ? 1840 : 80, top = 90 + px * .8;
  lines.forEach((l, i) => c.fillText(l, left, top + i * px * .98));
  c.font = font(62); c.fillText('woof groove', left, 1000);
}
export async function coverFile(design, title) {
  const canvas = document.createElement('canvas');
  await paintCover(canvas, design, title);
  return new Promise((ok, fail) => canvas.toBlob((b) => b ? ok(b) : fail(new Error('표지를 만들지 못했어요')), 'image/jpeg', .94));
}
