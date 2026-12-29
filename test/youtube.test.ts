import test from 'node:test';
import assert from 'node:assert/strict';
import { videoBody } from '../src/youtube.ts';
import type { Project } from '../src/domain/types.ts';

test('유튜브에는 언제나 비공개와 AI 표시로 올린다', () => {
  const p = { title: 'a.', line: 'slow down.', tracks: [], direction: { base: 'guitar groove pop, warm' } } as unknown as Project;
  const { snippet, status } = videoBody(p);
  assert.deepEqual(status, { privacyStatus: 'private', selfDeclaredMadeForKids: false, containsSyntheticMedia: true });
  assert.equal(snippet.title, 'a. | guitar groove pop to work, study & relax');
  assert.ok(snippet.tags.includes('guitar groove pop'));
});
