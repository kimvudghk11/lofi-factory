import test from 'node:test';
import assert from 'node:assert/strict';
import { publishTime, shortBody, videoBody } from '../src/youtube.ts';
import { toTranslations } from '../src/ideas.ts';
import { videoTags } from '../src/domain/title.ts';
import type { Project } from '../src/domain/types.ts';

test('유튜브에는 언제나 비공개와 AI 표시로 올린다', () => {
  const p = {
    title: 'a.',
    line: 'slow down.',
    tracks: [],
    direction: { base: 'guitar groove pop, warm' },
  } as unknown as Project;
  const { snippet, status } = videoBody(p);
  assert.deepEqual(status, { privacyStatus: 'private', selfDeclaredMadeForKids: false, containsSyntheticMedia: true });
  assert.equal(snippet.title, 'Playlist 🎧 a. | guitar groove pop for work, study & relax');
  const both = videoBody({ ...p, titles: { ko: '한국어 제목', en: 'english title' } } as Project);
  assert.equal(both.snippet.title, 'english title');
  assert.deepEqual(Object.keys(both.localizations), ['en']); // 한국어는 올리지 않는다
  assert.doesNotMatch(JSON.stringify(both), /[가-힣]/);
  assert.ok(snippet.tags.includes('guitar groove pop'));
});

test('잘못된 시간과 지난 시간은 예약하지 않는다', () => {
  const now = Date.parse('2026-12-30T00:00:00Z'),
    at = publishTime('2027-01-03T13:00:00.000Z', now);
  assert.equal(at, '2027-01-03T13:00:00.000Z');
  const { status } = videoBody({ title: 'a.', line: '', tracks: [] } as unknown as Project, at);
  assert.equal(status.privacyStatus, 'private');
  assert.equal(status.publishAt, at);
  for (const bad of ['내일', '2027-01-03 22:00', '2027-01-03T25:00:00Z', '2026-12-30T00:10:00Z'])
    assert.throws(() => publishTime(bad, now), /예약 시간/);
});

test('쇼츠 설명에 곡 이름과 긴 영상 주소를 적고, 긴 영상이 없으면 주소를 뺀다', () => {
  const p = {
    title: 'a.',
    line: '',
    tracks: [{ name: 'Slow Tide', status: 'accepted', source: 'ace-step', duration: 180 }],
  } as unknown as Project;
  const alone = shortBody(p, 1, 'hi');
  assert.match(alone.snippet.description, /"Slow Tide" from a\./);
  assert.match(alone.snippet.description, /generative AI/);
  assert.doesNotMatch(alone.snippet.description, /youtu\.be|undefined/);
  const both = shortBody({ ...p, uploads: { long: 'abc' } }, 1, 'hi');
  assert.match(both.snippet.description, /youtu\.be\/abc/);
  assert.doesNotMatch(JSON.stringify(both), /[가-힣]/);
  assert.deepEqual(both.status, {
    privacyStatus: 'private',
    selfDeclaredMadeForKids: false,
    containsSyntheticMedia: true,
  });
});

test('동영상 언어를 영어로 넣는다. 비어 있으면 유튜브 스튜디오가 번역을 세지 않는다', () => {
  const { snippet } = videoBody({ title: 'a.', line: '', tracks: [] } as unknown as Project);
  assert.equal(snippet.defaultLanguage, 'en');
  assert.equal(snippet.defaultAudioLanguage, 'en');
});

test('번역한 제목과 설명을 언어마다 넣고, 곡 이름과 시간은 그대로 둔다', () => {
  const p = {
    title: 'a.',
    line: 'slow down.',
    tracks: [{ name: 'Slow Tide', status: 'accepted', source: 'ace-step', duration: 180 }],
  } as unknown as Project;
  const words = { ja: { title: '日本語の題', line: 'ゆっくり。' } };
  const { snippet, localizations: long } = videoBody({ ...p, titles: { ko: '내 제목', en: 'mine' } }, undefined, words);
  assert.equal(long.ja.title, '日本語の題');
  assert.match(long.ja.description, /^ゆっくり。\n\n0:00 Slow Tide\n/);
  assert.match(long.ja.description, /生成AI/);
  assert.match(snippet.description, /^slow down\./);
  assert.deepEqual(Object.keys(long).sort(), ['en', 'ja']);

  const short = shortBody({ ...p, uploads: { long: 'abc' } }, 1, 'hi', undefined, words).localizations;
  assert.equal(short.ja.title, '日本語の題');
  assert.match(short.ja.description, /"Slow Tide"[\s\S]*youtu\.be\/abc[\s\S]*生成AI/);
});

test('번역은 아는 언어만 받고, 제목은 유튜브 한도인 100자 안에서 뒤쪽부터 덜어 낸다', () => {
  const long = `Playlist 🎧 ${'あ'.repeat(60)} | a. | ${'い'.repeat(40)}`;
  const got = toTranslations({
    ja: { title: long, line: 'x\n<b>' },
    ko: { title: '한국어', line: '' },
    xx: { title: 'no', line: '' },
    de: { title: '', line: 'leer' },
  });
  assert.deepEqual(Object.keys(got), ['ja']);
  assert.equal(got.ja?.title, `Playlist 🎧 ${'あ'.repeat(60)} | a.`);
  assert.equal(got.ja?.line, 'x b');
});

test('태그와 해시태그는 그 플리의 때, 장소, 쓰임에 맞춰 붙는다', () => {
  const p = {
    title: 'a.',
    line: '',
    tracks: [],
    direction: { base: 'warm jazzhop, round bass' },
    titles: { ko: '', en: 'Playlist 🎧 snowy night at the train station | a. | winter jazzhop for study & work' },
  } as unknown as Project;
  const tags = videoTags(p);
  for (const t of ['winter jazz', 'late night music', 'travel music', 'study music']) assert.ok(tags.includes(t), t);
  assert.ok(!tags.includes('running music'));
  assert.equal(new Set(tags).size, tags.length);
  // 실제 검색어로 500자 가까이 채우되 넘기지 않는다. 띄어쓰기가 있는 태그는 따옴표까지 센다.
  const size = tags.reduce((n, t) => n + t.length + (t.includes(' ') ? 3 : 1), 0);
  assert.ok(size > 440 && size <= 480, String(size));
  for (const t of ['lofi hip hop', 'music for studying', 'Woof Groove']) assert.ok(tags.includes(t), t);
  const last = videoBody(p).snippet.description.split('\n').at(-1)!;
  assert.match(last, /^#lofi #jazzhop /);
  assert.match(last, /#winterjazz/);
  assert.equal(last.split(' ').length, 5);
});
