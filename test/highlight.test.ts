import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findBeat, parseRmsLog, pickHighlight } from '../src/domain/highlight.ts';

test('ffmpeg ametadata 출력에서 초당 RMS를 읽는다(-inf는 무음)', () => {
  const log = [
    'frame:0    pts:0       pts_time:0',
    'lavfi.astats.Overall.RMS_level=-30.5',
    'frame:1    pts:44100   pts_time:1',
    'lavfi.astats.Overall.RMS_level=-inf',
    'frame:2    pts:88200   pts_time:2',
    'lavfi.astats.Overall.RMS_level=-12',
  ].join('\n');
  assert.deepEqual(parseRmsLog(log), [-30.5, -120, -12]);
});

test('가장 힘 있는 구간을 고르되 앞뒤 여백은 피한다', () => {
  const rms: number[] = Array.from({ length: 120 }, (_, i) => (i >= 60 && i < 90 ? -10 : -30));
  rms[0] = 0; // 맨 앞의 큰 소리는 여백 안이라 무시
  assert.equal(pickHighlight(rms, 30, 10), 60);
});

test('곡이 짧아 여백을 못 두면 0초부터', () => {
  assert.equal(pickHighlight(Array(40).fill(-20), 30, 10), 0);
});

test('저음에서 박자 간격과 첫 박을 찾는다', () => {
  const beats = new Set(Array.from({ length: 60 }, (_, k) => Math.round(7 + k * 20.5)));
  const levels = Array.from({ length: 900 }, (_, i) => (beats.has(i) ? -10 : -50));
  const b = findBeat(levels, 90); // 주문은 90BPM(20프레임)이지만 실제 간격은 20.5프레임
  assert.ok(Math.abs(b.period - 20.5) < 0.1);
  assert.equal(b.phase, 7);
});
test('빠른 곡은 두 박에 한 번만 움직인다', () => assert.ok(findBeat(Array(900).fill(-30), 170).period > 20));
