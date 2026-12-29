import test from 'node:test';
import assert from 'node:assert/strict';
import { publishTime, shortBody, videoBody } from '../src/youtube.ts';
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
  assert.equal(both.localizations.ko.title, '한국어 제목');
  assert.equal(both.localizations.ko.description, both.snippet.description);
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
  const titles = { en: 'hi', ko: '안녕' },
    alone = shortBody(p, 1, titles);
  assert.match(alone.snippet.description, /"Slow Tide" from a\./);
  assert.match(alone.snippet.description, /generative AI/);
  assert.doesNotMatch(alone.snippet.description, /youtu\.be|undefined/);
  const both = shortBody({ ...p, uploads: { long: 'abc' } }, 1, titles);
  assert.match(both.localizations.ko.description, /youtu\.be\/abc/);
  assert.equal(both.localizations.ko.title, '안녕');
  assert.deepEqual(both.status, {
    privacyStatus: 'private',
    selfDeclaredMadeForKids: false,
    containsSyntheticMedia: true,
  });
});
