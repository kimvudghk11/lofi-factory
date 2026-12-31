import { readFile, writeFile } from 'node:fs/promises';
import { TOPICS } from './domain/topics.ts';
import type { TrendReport } from './domain/types.ts';
import { get } from './youtube.ts';

const QUERIES = [
  'lofi playlist',
  'jazzhop',
  'lofi hip hop mix',
  'cafe jazz playlist',
  'groovy playlist for work',
  'chill beats to study',
  '재즈힙합 플레이리스트',
  '로파이 플리',
];
const DAYS = 60,
  KEEP_MS = 3 * 864e5;
// 연주곡 플리에 참고가 안 되는 것: 노래 모음, 커버, 특정 가수·영화, 같은 제목을 찍어 내는 영상
const OFF =
  /mashup|bollywood|hindi|slowed|reverb|cover|love song|sad song|lyrics|sukoon|tiny desk|spider|trending|viral|ultimate mind|kids|baby|qawwali|lagu|vocal|ボーカル|보컬|nhạc|vùng cao|remix|snoopy|스누피|disney|디즈니|ghibli|지브리|스파이더맨|영화/i;
const HOLIDAY = /christmas|xmas|holiday|santa|thanksgiving|halloween|크리스마스|クリスマス/i;
/** 성탄 음악은 11월부터 12월 20일까지만 참고한다. 그 뒤에 만들면 올릴 때는 이미 지났다. */
const holidaySoon = (d: Date) => d.getMonth() === 10 || (d.getMonth() === 11 && d.getDate() <= 20);
const FIT = /lo-?fi|jazz|beats|groov|chill|bossa|soul|r&b|funk|focus|study|work|cafe|coffee|재즈|로파이|그루브/i;

export interface Seen {
  title: string;
  perDay: number;
  subscribers: number;
  channel: string;
}

export interface Row extends Seen {
  id: string;
  name: string;
  tags: string[];
  minutes: number;
}

/** 하루 조회 수가 높은 순서. 한 채널은 두 개까지만 넣고, 채널 덩치로 나온 조회 수는 낮춰 본다. */
export function pickTrends<T extends Seen>(rows: T[], n = 25, today = new Date()): T[] {
  const count = new Map<string, number>(),
    score = (r: Seen) => r.perDay / Math.sqrt(Math.max(r.subscribers, 1000));
  return rows
    .filter((r) => FIT.test(r.title) && !OFF.test(r.title) && (holidaySoon(today) || !HOLIDAY.test(r.title)))
    .sort((a, b) => score(b) - score(a))
    .filter((r) => {
      const c = (count.get(r.channel) ?? 0) + 1;
      count.set(r.channel, c);
      return c <= 2;
    })
    .slice(0, n);
}

const middle = (all: number[]) => [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)] ?? 0;
const BEST = 40;
const MIN_VIDEOS = 3; // 이보다 적으면 우연일 수 있다
export function trendReport(rows: Row[], today = new Date()): TrendReport {
  const fit = pickTrends(rows, Infinity, today),
    best = fit.slice(0, BEST),
    tags = new Map<string, number>();
  for (const r of fit)
    for (const t of new Set(r.tags.map((x) => x.toLowerCase().trim()))) tags.set(t, (tags.get(t) ?? 0) + 1);
  return {
    at: Date.now(),
    count: fit.length,
    best: best.length,
    minutes: Math.round(middle(fit.map((r) => r.minutes))),
    // 조회 수 평균은 검색어에 따라 흔들려서, 잘 퍼진 제목에 몇 번 나오는지를 센다.
    topics: TOPICS.map(({ key, label, group, find }) => ({
      key,
      label,
      group,
      videos: best.filter((r) => find.test(r.title)).length,
    }))
      .filter((t) => t.videos >= MIN_VIDEOS)
      .sort((a, b) => b.videos - a.videos),
    tags: [...tags]
      .filter(([, n]) => n >= MIN_VIDEOS)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([tag, videos]) => ({ tag, videos })),
    rising: fit
      .slice(0, 25)
      .map(({ id, title, name, subscribers, perDay }) => ({ id, title, name, subscribers, perDay })),
  };
}
/** 새 플리를 기획하는 Claude에게 주는 줄. */
export const popularLines = (r: TrendReport) => [
  ...r.rising.map((v) => `${v.title.slice(0, 110)} (${v.perDay} views/day)`),
  ...r.topics.map((t) => `theme ${t.key}: in ${t.videos} of the ${r.best} best spreading titles`),
];
const minutesOf = (iso: string) => {
  const [, h, m] = /^PT(?:(\d+)H)?(?:(\d+)M)?/.exec(iso) ?? [];
  return Number(h ?? 0) * 60 + Number(m ?? 0);
};

async function collect(): Promise<TrendReport> {
  const publishedAfter = new Date(Date.now() - DAYS * 864e5).toISOString();
  const found = await Promise.all(
    QUERIES.map((q) =>
      get('search', {
        part: 'id',
        q,
        type: 'video',
        order: 'viewCount',
        videoDuration: 'long',
        maxResults: '50',
        publishedAfter,
      }),
    ),
  );
  const ids = [...new Set(found.flatMap((r) => r.items.map((x: any) => x.id.videoId as string)))],
    groups = <T>(a: T[]) => Array.from({ length: Math.ceil(a.length / 50) }, (_, i) => a.slice(i * 50, i * 50 + 50));
  const videos = (
    await Promise.all(
      groups(ids).map((g) => get('videos', { part: 'snippet,statistics,contentDetails', id: g.join() })),
    )
  ).flatMap((r) => r.items);
  const channels = [...new Set(videos.map((v) => v.snippet.channelId as string))];
  const subs = new Map(
    (await Promise.all(groups(channels).map((g) => get('channels', { part: 'statistics', id: g.join() }))))
      .flatMap((r) => r.items)
      .map((c: any) => [c.id, Number(c.statistics.subscriberCount) || 0]),
  );
  return trendReport(
    videos.map((v) => ({
      id: v.id,
      name: v.snippet.channelTitle,
      tags: v.snippet.tags ?? [],
      minutes: minutesOf(v.contentDetails.duration ?? ''),
      title: v.snippet.title,
      channel: v.snippet.channelId,
      subscribers: subs.get(v.snippet.channelId) ?? 0,
      perDay: Math.round(
        (Number(v.statistics.viewCount) || 0) / Math.max(1, (Date.now() - Date.parse(v.snippet.publishedAt)) / 864e5),
      ),
    })),
  );
}

let collecting: Promise<TrendReport> | null = null;
/** 사흘에 한 번만 새로 모은다. 유튜브에 못 닿으면 전에 모은 것을 쓴다. */
export async function trends(file = 'data/trends.json'): Promise<TrendReport> {
  const old = (await readFile(file, 'utf8')
    .then(JSON.parse)
    .catch(() => null)) as TrendReport | null;
  const usable = old?.topics ? old : null; // 제목만 모으던 때의 파일은 다시 모은다
  if (usable && Date.now() - usable.at < KEEP_MS) return usable;
  // 화면과 기획이 함께 불러도 유튜브에는 한 번만 묻는다.
  collecting ??= collect().finally(() => {
    collecting = null;
  });
  try {
    const report = await collecting;
    await writeFile(file, JSON.stringify(report, null, 1));
    return report;
  } catch (e) {
    if (!usable) throw e;
    console.error(`인기 영상을 새로 모으지 못했다: ${(e as Error).message}`);
    return usable;
  }
}
