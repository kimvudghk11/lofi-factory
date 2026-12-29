import test from 'node:test';
import assert from 'node:assert/strict';
import { publishTime, videoBody } from '../src/youtube.ts';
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

test('예약은 한국 시간으로 적고, 잘못된 시간과 지난 시간은 막는다', () => {
  const now = Date.parse('2026-12-30T00:00:00Z'),
    at = publishTime('2027-01-03 22:00', now);
  assert.equal(at, '2027-01-03T13:00:00.000Z');
  const { status } = videoBody({ title: 'a.', line: '', tracks: [] } as unknown as Project, at);
  assert.equal(status.privacyStatus, 'private');
  assert.equal(status.publishAt, at);
  for (const bad of ['내일', '2027-02-30 22:00', '2027-01-03 25:00', '2026-12-30 09:10'])
    assert.throws(() => publishTime(bad, now), /예약 시간/);
});
