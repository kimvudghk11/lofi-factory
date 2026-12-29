import type { Video } from '../../../src/domain/types.ts';

const DAY = 86_400_000;
const at = (day: Date, hour: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour);
const nextDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
const dates = (videos: Video[], short: boolean) =>
  videos.filter((v) => v.short === short).map((v) => new Date(v.publishAt ?? v.publishedAt));

/** 긴 영상은 밤 10시. 다른 긴 영상과 이틀은 떨어뜨려 일주일에 서너 편을 넘지 않게 한다. */
export function longSlot(videos: Video[], now = new Date()): Date {
  const taken = dates(videos, false);
  for (let day = nextDay(now); ; day = nextDay(day)) {
    const slot = at(day, 22);
    if (taken.every((t) => Math.abs(+t - +slot) > 1.5 * DAY)) return slot;
  }
}
/** 쇼츠는 긴 영상이 공개된 다음 날부터 아침 7시에 하루 하나씩. 다른 쇼츠가 있는 날은 건너뛴다. */
export function shortSlots(videos: Video[], count: number, after: Date, now = new Date()): Date[] {
  const taken = new Set(dates(videos, true).map((d) => d.toDateString())),
    out: Date[] = [];
  for (let day = nextDay(after > now ? after : now); out.length < count; day = nextDay(day))
    if (!taken.has(day.toDateString())) out.push(at(day, 7));
  return out;
}

/** 시간 입력 칸이 쓰는 모양. */
export const toInput = (d: Date) =>
  `${d.toLocaleDateString('sv-SE')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
export const fromInput = (text: string) => (text ? new Date(text).toISOString() : undefined);
