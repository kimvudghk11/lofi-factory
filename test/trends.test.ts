import test from 'node:test';
import assert from 'node:assert/strict';
import { pickTrends, trendReport } from '../src/trends.ts';

const v = (title: string, over = {}) => ({ title, channel: title, perDay: 100, subscribers: 1000, ...over });
test('연주곡 플리만 남기고 채널 덩치로 나온 조회 수는 낮춰 본다', () => {
  const list = pickTrends([
    v('Hindi lofi mashup'),
    v('news today'),
    v('big lofi', { perDay: 200, subscribers: 1_000_000 }),
    v('small jazzhop'),
  ]);
  assert.deepEqual(
    list.map((x) => x.title),
    ['small jazzhop', 'big lofi'],
  );
});
test('지난 성탄 음악은 빼고 한 채널은 두 개까지만 본다', () => {
  const rows = [v('Christmas jazz'), ...[1, 2, 3].map((n) => v(`cafe jazz ${n}`, { channel: 'one' }))];
  assert.equal(pickTrends(rows, 25, new Date(2026, 11, 29)).length, 2);
  assert.equal(pickTrends(rows, 25, new Date(2026, 10, 10)).length, 3);
});

test('요즘 뜨는 주제를 잘 퍼진 제목에 나온 횟수로 줄 세우고, 자주 쓴 태그와 길이를 센다', () => {
  const row = (title: string, perDay: number, over = {}) => ({
    ...v(title, { perDay }),
    id: title,
    name: 'ch',
    tags: ['Study Music', title],
    minutes: 60,
    ...over,
  });
  const r = trendReport(
    [
      ...[1, 2, 3, 4].map((n) => row(`winter lofi ${n}`, 900)),
      ...[1, 2, 3].map((n) => row(`morning lofi ${n}`, 300, { minutes: 180 })),
      row('bossa nova lofi', 9000), // 영상이 하나뿐인 주제는 우연일 수 있어 넣지 않는다
      row('Hindi lofi mashup', 99_999),
    ],
    new Date(2027, 0, 1),
  );
  assert.equal(r.count, 8);
  assert.equal(r.best, 8);
  const names = r.topics.map((x) => x.key);
  assert.ok(names.indexOf('winter') < names.indexOf('morning'));
  assert.ok(!names.includes('bossa'));
  assert.equal(r.topics.find((x) => x.key === 'winter')?.videos, 4);
  assert.deepEqual(r.tags[0], { tag: 'study music', videos: 8 });
  assert.equal(r.tags.length, 1);
  assert.equal(r.minutes, 60);
  assert.equal(r.rising[0].title, 'bossa nova lofi');
});

test('주제는 잘 퍼진 40개 안에서만 세고, 만화·영화와 노래 모음은 뺀다', () => {
  const row = (title: string, perDay: number) => ({
    ...v(title, { perDay }),
    id: title,
    name: 'c',
    tags: [],
    minutes: 60,
  });
  const r = trendReport([
    ...Array.from({ length: 40 }, (_, n) => row(`winter lofi ${n}`, 900)),
    ...Array.from({ length: 50 }, (_, n) => row(`study lofi ${n}`, 1)),
    row('Snoopy lofi jazz', 9999),
    row('Nhạc Chill lofi', 9999),
  ]);
  assert.equal(r.best, 40);
  assert.deepEqual(
    r.topics.map((t) => [t.key, t.videos]),
    [['winter', 40]],
  );
});
