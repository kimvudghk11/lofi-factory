import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawDesigns, drawShorts } from '../client/src/lib/cover.ts';
import { ago, clock, mins } from '../client/src/lib/format.ts';
import {
  focusOf,
  groupOf,
  nextStep,
  progressOf,
  restOfSample,
  songsLeft,
  sortByFlow,
  videoOf,
  workLines,
} from '../client/src/lib/playlists.ts';
import { longSlot, shortSlots, toInput } from '../client/src/lib/schedule.ts';
import { parseRoute, pathTo } from '../client/src/lib/route.ts';
import type { Channel, Job, ProjectSummary, Track, Video } from '../src/domain/types.ts';

const project = (p: Partial<ProjectSummary> = {}) =>
  ({
    id: 'a',
    title: 'sunday stroll.',
    count: 0,
    seconds: 0,
    targetMinutes: 60,
    rendered: false,
    ...p,
  }) as ProjectSummary;
const job = (j: Partial<Job> = {}) =>
  ({ id: 'j', projectId: 'a', kind: 'generate', state: 'queued', step: '6곡', pct: 0, local: true, ...j }) as Job;
const channel = (...videos: Partial<Video>[]) => ({ videos }) as Channel;

test('주소를 화면으로 바꾼다', () => {
  assert.deepEqual(parseRoute('#/channel'), { page: 'channel' });
  assert.deepEqual(parseRoute(pathTo('ab-12', 'order')), { page: 'order', id: 'ab-12' });
});
test('없어진 탭은 듣고 고르기로, 모르는 주소는 피드로 보낸다', () => {
  assert.deepEqual(parseRoute('#/p/ab-12/cover'), { page: 'pick', id: 'ab-12' });
  assert.deepEqual(parseRoute('#/nowhere'), { page: 'feed' });
  assert.deepEqual(parseRoute(''), { page: 'feed' });
});

test('곡이 없어도 주문이 들어가면 작업 중으로 본다', () => {
  assert.equal(groupOf(project(), [], null), 'empty');
  assert.equal(groupOf(project(), [job()], null), 'work');
  assert.equal(groupOf(project(), [job({ state: 'done' })], null), 'empty');
  assert.equal(groupOf(project(), [job({ projectId: 'b' })], null), 'empty');
  assert.equal(groupOf(project({ keep: true }), [job()], null), 'keep');
});
test('제목에 플리 이름이 들어간 긴 영상만 그 플리의 영상으로 본다', () => {
  const short = { id: 's', short: true, title: 'sunday stroll. #lofi' },
    long = { id: 'l', short: false, title: 'Playlist | Sunday Stroll. | jazzhop' };
  assert.equal(videoOf(channel(short), project()), undefined);
  assert.equal(videoOf(channel(short, long), project())?.id, 'l');
  assert.equal(groupOf(project({ count: 3 }), [], channel(long)), 'up');
});

test('영상과 곡을 함께 만들면 두 줄로 보여 주고 영상이 먼저 온다', () => {
  const jobs = [
    job({ state: 'running', step: 'Snow Line (2/11)', pct: 12 }),
    job({ kind: 'render', state: 'running', step: '섞는 중', pct: 45.7, local: false }),
  ];
  assert.deepEqual(workLines(jobs, 'a', true), [
    { text: '영상 만드는 중 45%', pct: 45.7 },
    { text: '곡 만드는 중 2/11', pct: 12 },
  ]);
});
test('같은 플리를 여러 번 주문해도 곡 줄은 하나만 보인다', () => {
  assert.equal(workLines([job(), job({ id: 'k', step: '28곡' })], 'a', true).length, 1);
  const running = job({ id: 'k', state: 'running', step: 'Slow Pour (4/6)', pct: 50 });
  assert.deepEqual(workLines([job(), running], 'a', true), [{ text: '곡 만드는 중 4/6', pct: 50 }]);
});
test('엔진이 꺼져 있으면 기다리는 이유를 알려 준다', () => {
  assert.equal(workLines([job()], 'a', false)[0].text, '엔진을 켜면 곡을 만들어요');
  assert.equal(workLines([job()], 'a', true)[0].text, '곡 만들 차례 기다리는 중');
});

test('다음 할 일은 만들기, 고르기, 영상, 올리기 차례로 바뀐다', () => {
  assert.equal(nextStep(project()).tab, 'make');
  assert.equal(nextStep(project({ count: 5, seconds: 900 })).tab, 'pick');
  assert.deepEqual(nextStep(project({ count: 25, seconds: 3600 })), { label: '영상 만들기', tab: 'publish' });
  assert.equal(nextStep(project({ count: 25, seconds: 3600, rendered: true })).label, '올리기');
});
test('맛보기만 나온 플리는 이어서 만들 곡 수를 알려 준다', () => {
  const songs = (n: number, status = 'candidate') => Array.from({ length: n }, () => ({ status }) as Track);
  assert.equal(restOfSample({ tracks: songs(6), needed: 41 }), 38);
  assert.equal(restOfSample({ tracks: [...songs(4), ...songs(2, 'rejected')], needed: 41 }), 40);
  assert.equal(restOfSample({ tracks: [], needed: 41 }), 0);
  assert.equal(restOfSample({ tracks: songs(24), needed: 21 }), 0);
});
test('더 만들 곡 수는 플리 길이를 채울 만큼 제안하고, 뺀 곡은 세지 않는다', () => {
  const songs = (n: number, status = 'candidate') => Array.from({ length: n }, () => ({ status }) as Track);
  assert.equal(songsLeft({ tracks: songs(24), needed: 41 }), 20);
  assert.equal(songsLeft({ tracks: [...songs(20), ...songs(4, 'rejected')], needed: 41 }), 24);
  assert.equal(songsLeft({ tracks: [], needed: 41 }), 44);
  assert.equal(songsLeft({ tracks: songs(50), needed: 41 }), 0);
});
test('정렬해도 첫 곡은 그대로 두고 빠르기가 가까운 곡을 잇는다', () => {
  const tracks = [90, 120, 88, 100].map((bpm) => ({ bpm }) as Track);
  assert.deepEqual(
    sortByFlow(tracks).map((t) => t.bpm),
    [90, 88, 100, 120],
  );
  assert.deepEqual(
    tracks.map((t) => t.bpm),
    [90, 120, 88, 100],
  );
  assert.deepEqual(sortByFlow([]), []);
});

test('길이와 지난 시간을 읽기 쉽게 적는다', () => {
  assert.deepEqual([mins(59 * 60), mins(3600), mins(4090)], ['59분', '1시간', '1시간 8분']);
  assert.equal(clock(172.9), '2:52');
  const now = Date.parse('2027-01-01T12:00:00Z');
  assert.deepEqual(
    [now + 5000, now - 5 * 60_000, now - 3 * 3_600_000, now - 50 * 3_600_000].map((at) => ago(at, now)),
    ['방금', '5분 전', '3시간 전', '2일 전'],
  );
});

test('공개 시각을 기다리는 영상은 예약 중, 공개된 영상은 게시 중이다', () => {
  const video = { id: 'l', title: 'sunday stroll.', publishAt: '2027-01-03T13:00:00Z' };
  assert.equal(groupOf(project(), [], channel({ ...video, privacy: 'private' })), 'booked');
  assert.equal(groupOf(project(), [], channel({ ...video, privacy: 'public' })), 'up');
});
test('다음 할 일은 올리지 않은 플리 가운데 곡이 가장 많은 것으로 고른다', () => {
  const list = [
    project({ id: 'a', title: 'one.', count: 2 }),
    project({ id: 'b', title: 'two.', count: 22 }),
    project({ id: 'c', title: 'up.', count: 40 }),
    project({ id: 'd', title: 'kept.', count: 30, keep: true }),
  ];
  assert.equal(focusOf(list, [], channel({ title: 'up.' }))?.id, 'b');
  assert.equal(focusOf([], [], null), undefined);
});
test('작업 목록에 몇 곡 가운데 몇 번째인지 적는다', () => {
  assert.equal(progressOf(job({ state: 'running', step: 'Waiting Room (10/11)' })), '11곡 중 10번째');
  assert.equal(progressOf(job({ step: '22곡' })), '22곡');
  assert.equal(progressOf(job({ kind: 'render', state: 'running', pct: 45.7 })), '45%');
  assert.equal(progressOf(job({ kind: 'render', step: '영상' })), '');
});

test('이미 예약한 영상을 피해 공개 시간을 고른다', () => {
  const now = new Date(2026, 11, 30, 5),
    v = (short: boolean, ...d: [number, number, number, number]) =>
      ({ short, publishAt: new Date(...d).toISOString() }) as Video;
  const videos = [v(false, 2027, 0, 1, 22), v(false, 2027, 0, 3, 22), v(true, 2027, 0, 4, 7)];
  assert.equal(toInput(longSlot([], now)), '2026-12-31T22:00');
  assert.equal(toInput(longSlot(videos, now)), '2027-01-05T22:00');
  // 1월 6일은 수요일이라 건너뛰고 화, 목, 토에만 잡는다.
  assert.equal(toInput(longSlot([], new Date(2027, 0, 5, 23))), '2027-01-07T22:00');
  assert.equal(toInput(longSlot([], new Date(2027, 0, 9, 23))), '2027-01-12T22:00');
  assert.deepEqual(shortSlots(videos, 2, new Date(2027, 0, 3, 22), now).map(toInput), [
    '2027-01-05T07:00',
    '2027-01-06T07:00',
  ]);
});
test('여러 개를 올려도 진행 상황은 한 줄로 보여 준다', () => {
  const jobs = [
    job({ kind: 'upload', step: '쇼츠 1', local: false }),
    job({ kind: 'upload', state: 'running', step: '긴 영상', pct: 31.9, local: false }),
  ];
  assert.deepEqual(workLines(jobs, 'a', true), [{ text: '긴 영상 올리는 중 31%', pct: 31.9 }]);
});

test('표지는 제목과 분위기에 맞는 장면을 쓴다. 우산은 비 오는 플리에만 나온다', () => {
  const first = (title: string, mood: string) =>
    new Set(Array.from({ length: 200 }, () => drawDesigns(1, title, mood)[0].scene));
  const sunny = first('window seat sun.', 'a sunny window seat, studying in a cafe or strolling through the park');
  assert.ok(sunny.has('counter') && sunny.has('stroll'));
  for (const wrong of ['rain', 'run', 'suitcase']) assert.ok(!sunny.has(wrong), wrong);
  assert.ok(first('wet streets.', 'a rainy evening').has('rain'));
  const all = Array.from({ length: 50 }, () => drawDesigns(6, 'window seat sun.', 'sunny')).flat();
  assert.ok(all.every((d) => d.scene !== 'rain'));
});
test('다른 플리 표지에 쓴 장면은 다시 고르지 않는다', () => {
  for (let i = 0; i < 100; i++) {
    const [d] = drawDesigns(1, 'corner seat.', 'a sunny cafe for study', ['counter', 'stroll', 'sit']);
    assert.ok(!['counter', 'stroll', 'sit'].includes(d.scene));
  }
  // 장면을 다 썼어도 표지는 나온다
  const every = drawDesigns(50, 'x.', '').map((d) => d.scene);
  assert.equal(drawDesigns(1, 'x.', '', every).length, 1);
});
test('강아지가 선글라스를 썼다고 여름 플리로 보지 않는다', () => {
  const winter = 'winter morning, airport bound. a dog in sunglasses at sunrise';
  const scenes = new Set(Array.from({ length: 200 }, () => drawDesigns(1, 'first trip.', winter)[0].scene));
  assert.ok(!scenes.has('tide'));
  assert.ok(scenes.has('suitcase'));
});
test('쇼츠 세 개는 장면, 색, 구도, 배경이 서로 다르다', () => {
  for (let i = 0; i < 100; i++) {
    const shorts = drawShorts(3, 'first trip together.', 'packing a bag for a trip');
    for (const key of ['scene', 'bg', 'layout', 'backdrop'] as const)
      assert.equal(new Set(shorts.map((d) => d[key])).size, 3, key);
  }
  assert.ok(drawShorts(3, 'last bus home.', '').every((d) => d.full)); // 그 플리에 맞춰 그린 그림이 먼저다
  assert.ok(drawShorts(3, 'last bus home.', '', true).every((d) => !d.full)); // 새로 넣기를 누르면 다른 그림을 쓴다
});
test('바, 농구장, 눈 온 카페 플리는 표지와 쇼츠 세 장을 모두 전용 그림으로 쓴다', () => {
  for (const title of ['velvet hour.', 'half court.', 'snowed in.']) {
    const [cover] = drawDesigns(1, title, ''),
      shorts = drawShorts(3, title, '');
    assert.ok(cover.full, title);
    assert.ok(
      shorts.every((d) => d.full && d.hook),
      title,
    );
    assert.equal(new Set([cover, ...shorts].map((d) => d.scene)).size, 4, title);
  }
});
