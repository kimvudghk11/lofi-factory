import test from 'node:test';
import assert from 'node:assert/strict';
import { likesOf, buildProfile, buildPrompts, guessTags, SOUNDS, tracksNeeded } from '../src/domain/style.ts';
import { buildDescription, buildRightsCsv, computeTimeline } from '../src/domain/timeline.ts';
import { publishChecks } from '../src/domain/checks.ts';
import { audibleSeconds } from '../src/domain/quality.ts';
import { gainFor, mixArgs, parseAnalysis } from '../src/domain/ffmpeg-args.ts';
import { findIssues } from '../src/domain/quality.ts';
import type { Project, Source, Track } from '../src/domain/types.ts';

const track = (id: string, source: Source = 'own', over: Partial<Track> = {}): Track => ({
  id,
  file: `${id}.mp3`,
  name: id,
  status: 'accepted',
  source,
  acquiredAt: '2026-12-26',
  note: '',
  prompt: '',
  sha256: id,
  duration: 1804,
  lufs: -16,
  ...over,
});
const project = (tracks: Track[], over: Partial<Project> = {}): Project => ({
  id: 'p',
  createdAt: '',
  title: 'iced latte.',
  line: 'slow down.',
  theme: 'cafe',
  targetMinutes: 60,
  tags: [],
  prompts: [],
  nextPrompt: 0,
  cover: 'cover.png',
  tracks,
  humanNote: '',
  rendered: { playlist: 'playlist.mp4', shorts: [], at: '', seconds: 3604 },
  ...over,
});
const failing = (p: Project, others: Project[] = []) =>
  publishChecks(p, others)
    .filter((c) => !c.ok)
    .map((c) => c.id);

test('제목에서 특징을 추측하고 많이 나온 순서로 모은다', () => {
  assert.deepEqual(guessTags('Rainy Night Jazz Piano'), ['jazz', 'rain', 'night', 'piano']);
  assert.deepEqual(buildProfile([{ tags: ['jazz'] }, { tags: ['jazz', 'rain'] }]), [
    { tag: 'jazz', count: 2 },
    { tag: 'rain', count: 1 },
  ]);
});
test('3시간 분량을 2배로 뽑아도(124곡) 프롬프트와 이름이 겹치지 않는다', () => {
  for (const sounds of [['cafe'], Object.keys(SOUNDS)]) {
    const list = buildPrompts(sounds, ['cafe'], 'rainy cafe', 124);
    assert.equal(new Set(list.map((p) => p.prompt)).size, 124);
    assert.equal(new Set(list.map((p) => p.name)).size, 124);
    assert.ok(list.every((p) => p.prompt.includes('no vocals') && !/vinyl|crackle|hiss/i.test(p.prompt)));
  }
});
test('필요한 곡 수는 크로스페이드로 줄어드는 만큼을 더한다', () => {
  const n = tracksNeeded(60, 180, 4);
  assert.ok(computeTimeline(Array(n).fill(180), 4).total >= 3600);
  assert.ok(computeTimeline(Array(n - 1).fill(180), 4).total < 3600);
});
test('다 갖추면 막는 항목이 없다', () => assert.deepEqual(failing(project([track('a'), track('b')])), ['human']));
test('무료 Suno와 출처 모름은 막는다', () => {
  for (const s of ['suno-free', 'unknown'] as const)
    assert.ok(failing(project([track('a'), track('b', s)])).includes('rights'));
});
test('곡이 하나도 없으면 권리 확인을 통과하지 못한다', () => assert.ok(failing(project([])).includes('rights')));
test('증빙 없는 라이선스 곡은 막는다', () =>
  assert.ok(failing(project([track('a'), track('b', 'licensed')])).includes('proof')));
test('버린 곡은 길이에 들어가지 않는다', () =>
  assert.ok(failing(project([track('a'), track('b', 'own', { status: 'rejected' })])).includes('length')));
test('다른 플리에 쓴 곡을 알려 준다', () =>
  assert.ok(failing(project([track('a'), track('b')]), [project([track('a')], { id: 'q' })]).includes('reuse')));
test('AI 곡이 있을 때만 AI 고지를 넣는다', () => {
  assert.match(buildDescription(project([track('a', 'suno-paid')])), /0:00 a[\s\S]*generative AI/);
  assert.doesNotMatch(buildDescription(project([track('a')])), /generative AI/);
});
test('설명문에서 듣고 싶은 장르를 댓글로 받는다', () =>
  assert.match(buildDescription(project([track('a')])), /genre or mood[\s\S]*comments/));
test('권리 장부는 따옴표와 수식을 안전하게 쓴다', () => {
  const csv = buildRightsCsv(project([track('a', 'own', { name: '=1+1', note: 'say "hi"' })]));
  assert.ok(csv.includes(`"'=1+1"`) && csv.includes('"say ""hi"""'));
});
test('음량 보정은 12dB를 넘지 않는다', () => {
  assert.equal(gainFor(-20), 4);
  assert.equal(gainFor(-70), 12);
});
test('분석 결과는 마지막 값을 읽고, 소리가 없으면 거절한다', () => {
  assert.deepEqual(parseAnalysis('time=00:00:01.00 I: -30.0 LUFS\ntime=00:02:30.50 \n I:   -14.2 LUFS'), {
    duration: 150.5,
    lufs: -14.2,
  });
  assert.throws(() => parseAnalysis('Invalid data'));
});
test('곡이 하나여도 섞기 인자가 만들어진다', () =>
  assert.doesNotMatch(mixArgs([{ file: 'a', lufs: -16, duration: 180 }], 4, 'o').join(' '), /acrossfade/));
test('꾸민 글꼴로 쓴 제목도 읽고 그루브를 알아본다', () => {
  assert.deepEqual(guessTags('𝐉𝐚𝐳𝐳 𝐆𝐑𝐎𝐎𝐕𝐄 여유롭게 리듬타고 싶을 때'), ['jazz', 'groove']);
  assert.deepEqual(guessTags('𝐏𝐨𝐩 플리'), ['pop']);
  assert.deepEqual(guessTags('90s Boom Bap Hip Hop'), ['hiphop', 'boombap']);
  assert.deepEqual(guessTags('City Pop 드라이브'), ['citypop', 'drive']);
  assert.deepEqual(guessTags('late night R&B wine bar'), ['rnb', 'night', 'bar']);
  assert.deepEqual(guessTags('어쿠스틱 인디 발라드'), ['indie', 'ballad', 'acoustic']);
});
test('음질 검사: 정상 곡은 통과하고, 끊김과 무음은 잡는다', () => {
  const ok = Array.from({ length: 180 }, (_, i) => -18 + (i % 5));
  assert.deepEqual(findIssues(ok, -16, 180), []);
  assert.match(
    findIssues(
      ok.map((v, i) => (i > 80 && i < 86 ? -90 : v)),
      -16,
    )[0],
    /끊긴다/,
  );
  assert.match(
    findIssues(
      ok.map((v, i) => (i < 6 ? -90 : v)),
      -16,
    )[0],
    /시작/,
  );
  assert.match(findIssues(Array(180).fill(-70), -70)[0], /거의 없다/);
  assert.ok(findIssues(ok.slice(0, 60), -16, 180).some((x) => /짧다/.test(x)));
});

test('곡 끝의 빈 소리는 길이에서 빼고, 섞을 때도 그 길이로 자른다', () => {
  assert.equal(audibleSeconds([...Array(174).fill(-18), -60, -80, -120, -120, -120, -120], 179.97), 174);
  assert.equal(audibleSeconds(Array(180).fill(-18), 179.97), 179.97);
  assert.equal(audibleSeconds(Array(180).fill(-120), 179.97), 179.97, '전부 무음이면 품질 검사가 잡게 그대로 둔다');
  assert.match(mixArgs([{ file: 'a', lufs: -16, duration: 174 }], 4, 'o').join(' '), /atrim=end=174\.00/);
});

test('영상 설명에 인스타그램과 X 주소를 함께 적는다', () => {
  const text = buildDescription(project([track('a')]));
  assert.match(text, /instagram\.com\/woofgroove\.official\nX: https:\/\/x\.com\/WoofGroove\n/);
});
test('영어로만 올리는 채널이라 한글이 남아 있으면 올리지 못하게 막는다', () => {
  const ok = (over: Partial<Project>) => publishChecks(project([], over), []).find((c) => c.id === 'english')?.ok;
  assert.equal(ok({}), true);
  assert.equal(ok({ line: '비 오는 밤' }), false);
  assert.equal(ok({ tracks: [track('a', 'own', { name: '비오는밤' })] }), false);
  assert.equal(ok({ tracks: [track('a', 'own', { name: '비오는밤', status: 'rejected' })] }), true);
});
test('좋아하는 특징은 자주 고른 것부터 소리 말로만 알려 주고, 제목은 넣지 않는다', () => {
  const refs = [{ tags: ['rnb', 'bar'] }, { tags: ['rnb'] }, { tags: [] }];
  assert.deepEqual(likesOf(refs), ['contemporary R&B chords and pocket', 'late lounge bar mood, grown-up and smooth']);
  assert.deepEqual(likesOf([]), []);
  assert.equal(
    likesOf([{ tags: ['lofi', 'jazz', 'pop', 'cafe', 'rain', 'night', 'focus', 'piano', 'sax', 'winter'] }]).length,
    8,
  );
});
