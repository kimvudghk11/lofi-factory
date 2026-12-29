import { readFile, writeFile } from 'node:fs/promises';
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
  /mashup|bollywood|hindi|slowed|reverb|cover|love song|sad song|lyrics|sukoon|tiny desk|spider|trending|viral|ultimate mind|kids|baby|qawwali|lagu|vocal/i;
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

/** 하루 조회 수가 높은 순서. 한 채널은 두 개까지만 넣고, 채널 덩치로 나온 조회 수는 낮춰 본다. */
export function pickTrends(rows: Seen[], n = 25, today = new Date()): string[] {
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
    .slice(0, n)
    .map((r) => `${r.title.slice(0, 110)} (${r.perDay} views/day)`);
}

async function collect(): Promise<string[]> {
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
    await Promise.all(groups(ids).map((g) => get('videos', { part: 'snippet,statistics', id: g.join() })))
  ).flatMap((r) => r.items);
  const channels = [...new Set(videos.map((v) => v.snippet.channelId as string))];
  const subs = new Map(
    (await Promise.all(groups(channels).map((g) => get('channels', { part: 'statistics', id: g.join() }))))
      .flatMap((r) => r.items)
      .map((c: any) => [c.id, Number(c.statistics.subscriberCount) || 0]),
  );
  return pickTrends(
    videos.map((v) => ({
      title: v.snippet.title,
      channel: v.snippet.channelId,
      subscribers: subs.get(v.snippet.channelId) ?? 0,
      perDay: Math.round(
        (Number(v.statistics.viewCount) || 0) / Math.max(1, (Date.now() - Date.parse(v.snippet.publishedAt)) / 864e5),
      ),
    })),
  );
}

/** 사흘에 한 번만 새로 모은다. 유튜브에 못 닿으면 전에 모은 것으로, 그것도 없으면 빈 목록으로 계속한다. */
export async function trends(file = 'data/trends.json'): Promise<string[]> {
  const old = (await readFile(file, 'utf8')
    .then(JSON.parse)
    .catch(() => null)) as { at: number; list: string[] } | null;
  if (old && Date.now() - old.at < KEEP_MS) return old.list;
  try {
    const list = await collect();
    await writeFile(file, JSON.stringify({ at: Date.now(), list }, null, 1));
    return list;
  } catch (e) {
    console.error(
      `인기 영상을 모으지 못했다: ${(e as Error).message} ${(e as { cause?: Error }).cause?.message ?? ''}`,
    );
    return old?.list ?? [];
  }
}
