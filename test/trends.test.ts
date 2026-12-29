import test from 'node:test';
import assert from 'node:assert/strict';
import { pickTrends } from '../src/trends.ts';

const v = (title: string, over = {}) => ({ title, channel: title, perDay: 100, subscribers: 1000, ...over });
test('연주곡 플리만 남기고 채널 덩치로 나온 조회 수는 낮춰 본다', () => {
  const list = pickTrends([
    v('Hindi lofi mashup'),
    v('news today'),
    v('big lofi', { perDay: 200, subscribers: 1_000_000 }),
    v('small jazzhop'),
  ]);
  assert.deepEqual(
    list.map((x) => x.split(' (')[0]),
    ['small jazzhop', 'big lofi'],
  );
});
test('지난 성탄 음악은 빼고 한 채널은 두 개까지만 본다', () => {
  const rows = [v('Christmas jazz'), ...[1, 2, 3].map((n) => v(`cafe jazz ${n}`, { channel: 'one' }))];
  assert.equal(pickTrends(rows, 25, new Date(2026, 11, 29)).length, 2);
  assert.equal(pickTrends(rows, 25, new Date(2026, 10, 10)).length, 3);
});
