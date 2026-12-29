import type { Channel } from './domain/types.ts';
import { get } from './youtube.ts';

const num = (v: unknown) => Number(v) || 0;
/** PT1H2M3S를 초로 바꾼다. */
export const seconds = (iso: string) => {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso ?? '');
  return m ? num(m[1]) * 86400 + num(m[2]) * 3600 + num(m[3]) * 60 + num(m[4]) : 0;
};

export function toChannel(c: any, videos: any[], threads: any[]): Channel {
  return {
    title: c.snippet.title,
    subscribers: num(c.statistics.subscriberCount),
    at: Date.now(),
    videos: videos.map((v) => ({
      id: v.id,
      title: v.snippet.title,
      thumb: v.snippet.thumbnails?.medium?.url ?? '',
      publishedAt: v.snippet.publishedAt,
      publishAt: v.status.publishAt,
      privacy: v.status.privacyStatus,
      short: seconds(v.contentDetails.duration) <= 180,
      views: num(v.statistics?.viewCount),
      likes: num(v.statistics?.likeCount),
      comments: num(v.statistics?.commentCount),
    })),
    comments: threads.map((t) => {
      const s = t.snippet.topLevelComment.snippet;
      return {
        id: t.id,
        videoId: s.videoId,
        author: s.authorDisplayName,
        mine: s.authorChannelId?.value === c.id,
        text: s.textDisplay,
        at: s.publishedAt,
        likes: num(s.likeCount),
        replies: num(t.snippet.totalReplyCount),
      };
    }),
  };
}

let last: Channel | null = null,
  asking: Promise<Channel> | null = null;
/** 방금 올린 영상이 바로 보이게 한다. */
export const forgetChannel = () => {
  last = null;
};
/** 창을 여러 개 열어도 1분에 한 번만 유튜브에 묻는다. 한 번에 하루 한도 10,000 가운데 4쯤 쓴다. */
export function channelNow(): Promise<Channel> {
  if (last && Date.now() - last.at < 50_000) return Promise.resolve(last);
  return (asking ??= (async () => {
    const c = (await get('channels', { part: 'snippet,statistics,contentDetails', mine: 'true' })).items?.[0];
    if (!c) throw new Error('이 계정에는 유튜브 채널이 없어요.');
    const [list, threads] = await Promise.all([
      get('playlistItems', {
        part: 'contentDetails',
        playlistId: c.contentDetails.relatedPlaylists.uploads,
        maxResults: '50',
      }).catch((e) => {
        if (e.status === 404) return { items: [] };
        throw e;
      }),
      get('commentThreads', {
        part: 'snippet',
        allThreadsRelatedToChannelId: c.id,
        order: 'time',
        maxResults: '50',
        textFormat: 'plainText',
      }),
    ]);
    const ids = list.items.map((x: any) => x.contentDetails.videoId).join();
    const videos = ids
      ? (await get('videos', { part: 'snippet,statistics,status,contentDetails', id: ids })).items
      : [];
    return (last = toChannel(c, videos, threads.items));
  })().finally(() => {
    asking = null;
  }));
}
