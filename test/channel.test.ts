import test from 'node:test';
import assert from 'node:assert/strict';
import { seconds, toChannel } from '../src/channel.ts';

test('유튜브 길이를 초로 읽는다', () =>
  assert.deepEqual(['PT1H27S', 'PT45S', 'PT2M', ''].map(seconds), [3627, 45, 120, 0]));
test('내가 단 댓글과 받은 댓글, 긴 영상과 쇼츠를 가른다', () => {
  const video = (id: string, duration: string) => ({
    id,
    snippet: { title: id, publishedAt: '' },
    status: { privacyStatus: 'public' },
    contentDetails: { duration },
    statistics: { viewCount: '8' },
  });
  const thread = (who: string) => ({
    id: who,
    snippet: {
      totalReplyCount: 0,
      topLevelComment: {
        snippet: {
          videoId: 'a',
          authorDisplayName: who,
          authorChannelId: { value: who },
          textDisplay: 'hi',
          publishedAt: '',
        },
      },
    },
  });
  const c = toChannel(
    { id: 'me', snippet: { title: 'ch' }, statistics: { subscriberCount: '1' } },
    [video('a', 'PT1H'), video('b', 'PT30S')],
    [thread('me'), thread('you')],
  );
  assert.deepEqual(
    c.videos.map((v) => [v.short, v.views]),
    [
      [false, 8],
      [true, 8],
    ],
  );
  assert.deepEqual(
    c.comments.map((x) => x.mine),
    [true, false],
  );
});
