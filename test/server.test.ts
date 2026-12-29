import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp, videoId } from '../src/server.ts';
import { aceStep } from '../src/generators.ts';
import { Store } from '../src/store.ts';

let server: Server, base: string, root: string, n = 0, failGen = false, badSound = false;
const gen = { label: 'fake', costPerTrack: 0, seconds: 180, generate: async () => { if (failGen) throw new Error('크레딧 부족'); return Buffer.from(`song${n++}`); } };
const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const r = await fetch(base + path, { method, headers: { origin: base, ...headers }, body: body === undefined ? undefined : Buffer.isBuffer(body) ? new Uint8Array(body) : JSON.stringify(body) });
  return { status: r.status, json: await r.json() as any };
};
const settle = async () => { for (;;) { const job = (await call('GET', '/api/jobs')).json.jobs.at(-1); if (!['queued', 'running'].includes(job.state)) return job; await new Promise((r) => setTimeout(r, 10)); } };
const newProject = async () => (await call('POST', '/api/projects', { title: 'iced latte.', theme: 'cafe', tags: ['jazz'], targetMinutes: 60 })).json;
const PNG = Buffer.from('89504e470d0a1a0a00', 'hex');

before(async () => {
  root = await mkdtemp(join(tmpdir(), 'lofi-test-'));
  server = createApp(await new Store(root).load(), {
    media: { analyze: async () => ({ duration: 180, lufs: -16, rms: Array.from({ length: 180 }, (_, i) => (badSound ? -18 : -18 + (i % 5))) }), render: async () => ({ playlist: 'playlist.mp4', shorts: [], seconds: 1 }) },
    generators: { 'ace-step': gen, 'stable-audio': gen }, title: async () => ({ title: 'Rainy Jazz', author: 'ch' }), autoMs: 5,
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(async () => { server.close(); server.closeAllConnections(); await rm(root, { recursive: true, force: true }); });

test('유튜브 영상 주소만 받는다', () => {
  assert.equal(videoId('https://youtu.be/abcdefghijk?t=1'), 'abcdefghijk');
  assert.equal(videoId('https://www.youtube.com/watch?v=abcdefghijk&list=x'), 'abcdefghijk');
  for (const u of ['https://evil.com/watch?v=abcdefghijk', 'https://youtube.com/@ch', 'x', 'https://youtube.com.evil.com/watch?v=abcdefghijk']) assert.equal(videoId(u), null);
});
test('다른 출처의 변경 요청을 막는다', async () => {
  assert.equal((await call('POST', '/api/projects', {}, { origin: 'https://evil.com' })).status, 403);
  assert.equal((await fetch(base + '/api/projects', { method: 'POST', body: '{}' })).status, 403);
});
test('로컬이 아닌 Host를 막는다', async () => {
  const status = await new Promise((ok) => request(base + '/api/state', { headers: { host: 'evil.com:80' } }, (r) => { r.resume(); ok(r.statusCode); }).end());
  assert.equal(status, 403);
});
test('프로젝트 폴더 밖 파일을 주지 않는다', async () => {
  const p = await newProject();
  for (const f of ['project.json', '..%2f..%2freferences.json', '%2e%2e/x']) assert.equal((await call('GET', `/files/${p.id}/${f}`)).status, 404);
});
test('같은 참고 영상은 한 번만 넣는다', async () => {
  const r = await call('POST', '/api/references', { url: 'https://youtu.be/abcdefghijk' });
  assert.deepEqual(r.json.tags, ['jazz', 'rain']);
  assert.equal((await call('POST', '/api/references', { url: 'https://youtube.com/watch?v=abcdefghijk' })).status, 409);
});
test('길이는 1~3시간만 받는다', async () => {
  for (const m of [59, 181, 'x']) assert.equal((await call('POST', '/api/projects', { title: 'a', theme: 'cafe', tags: [], targetMinutes: m })).status, 400);
});
test('곡 만들기 → 채택 → 영상, 채택을 바꾸면 영상이 무효가 된다', async () => {
  const p = await newProject();
  await call('POST', `/api/projects/${p.id}/generate`, { engine: 'ace-step', count: 2 });
  assert.equal((await settle()).state, 'done');
  let v = (await call('GET', `/api/projects/${p.id}`)).json;
  assert.deepEqual(v.tracks.map((t: any) => [t.status, t.source]), [['candidate', 'ace-step'], ['candidate', 'ace-step']]);
  assert.notEqual(v.tracks[0].prompt, v.tracks[1].prompt);
  assert.equal((await call('POST', `/api/projects/${p.id}/render`)).status, 400);
  for (const t of v.tracks) await call('PATCH', `/api/projects/${p.id}/tracks/${t.id}`, { status: 'accepted' });
  assert.equal((await call('POST', `/api/projects/${p.id}/cover`, PNG)).status, 200);
  await call('POST', `/api/projects/${p.id}/render`); await settle();
  v = (await call('GET', `/api/projects/${p.id}`)).json;
  assert.ok(v.rendered);
  v = (await call('PATCH', `/api/projects/${p.id}/tracks/${v.tracks[0].id}`, { status: 'rejected' })).json;
  assert.equal(v.rendered, null);
});
test('생성에 실패하면 이유를 남기고 같은 프롬프트부터 다시 한다', async () => {
  const p = await newProject();
  failGen = true;
  await call('POST', `/api/projects/${p.id}/generate`, { engine: 'stable-audio', count: 3 });
  const j = await settle(); failGen = false;
  assert.deepEqual([j.state, j.error], ['failed', '크레딧 부족']);
  assert.equal((await call('GET', `/api/projects/${p.id}`)).json.nextPrompt, 0);
});
test('같은 파일과 음악이 아닌 파일을 거절한다', async () => {
  const p = await newProject(), up = (name: string) => call('POST', `/api/projects/${p.id}/tracks?source=own&name=${name}`, Buffer.from('x'));
  assert.equal((await up('a.mp3')).status, 200);
  assert.equal((await up('b.mp3')).status, 409);
  assert.equal((await up('c.exe')).status, 400);
  assert.equal((await call('POST', `/api/projects/${p.id}/cover`, Buffer.from('<svg/>'))).status, 400);
});
test('다시 켜도 저장한 플리가 남는다', async () => {
  const p = await newProject();
  assert.equal((await new Store(root).load()).projects.get(p.id)?.title, 'iced latte.');
});
test('ACE-Step 문서의 요청·응답 모양대로 곡을 받는다', async (t) => {
  let polls = 0, sent: any;
  const s = createServer(async (q, r) => {
    let raw = ''; for await (const c of q) raw += c;
    if (q.url === '/v1/audio?path=%2Ftmp%2Fa.mp3') return void r.end('mp3!');
    if (q.url === '/release_task') sent = JSON.parse(raw);
    const data = q.url === '/release_task' ? { task_id: 't', status: 'queued' } : [{ task_id: 't', status: polls++ ? 1 : 0, result: polls > 1 ? JSON.stringify([{ file: '/v1/audio?path=%2Ftmp%2Fa.mp3' }]) : '' }];
    r.end(JSON.stringify({ data, code: 200 }));
  });
  t.after(() => { s.close(); s.closeAllConnections(); });
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  const got = await aceStep(`http://127.0.0.1:${(s.address() as AddressInfo).port}`, 1).generate({ name: 'n', prompt: 'p', bpm: 92, key: 'A minor' }, 180);
  assert.equal(got.toString(), 'mp3!');
  assert.deepEqual([sent.bpm, sent.key_scale, sent.lyrics], [92, 'A minor', '[Instrumental]']);
});
test('직접 쓴 곡 주문은 그대로 만들고 다음 프롬프트 순서를 바꾸지 않는다', async () => {
  const p = await newProject(), item = { name: '시험 A', prompt: 'warm jazzhop groove', bpm: 92, key: 'A minor' };
  assert.equal((await call('POST', `/api/projects/${p.id}/generate`, { engine: 'ace-step', items: [{ ...item, bpm: 900 }] })).status, 400);
  await call('POST', `/api/projects/${p.id}/generate`, { engine: 'ace-step', items: [item] }); await settle();
  const v = (await call('GET', `/api/projects/${p.id}`)).json;
  assert.deepEqual([v.tracks[0].name, v.tracks[0].prompt, v.nextPrompt], ['시험 A', 'warm jazzhop groove', 0]);
});
test('작업은 차례대로 하고, 기다리는 작업은 뺄 수 있다', async () => {
  const p = await newProject(), gen = (count: number) => call('POST', `/api/projects/${p.id}/generate`, { engine: 'ace-step', count });
  await gen(3); const last = (await gen(5)).json.job;
  assert.equal((await call('DELETE', `/api/jobs/${last.id}`)).status, 200);
  assert.equal((await settle()).state, 'canceled');
  while ((await call('GET', '/api/jobs')).json.jobs.some((j: any) => j.state === 'running')) await new Promise((r) => setTimeout(r, 10));
  assert.equal((await call('GET', `/api/projects/${p.id}`)).json.tracks.length, 3);
});
test('자동 작업은 목표의 2배를 채우면 스스로 꺼지고, 곡을 대신 채택하지 않는다', async () => {
  const p = await newProject();
  await call('PATCH', `/api/projects/${p.id}`, { auto: true });
  let v: any; do { await new Promise((r) => setTimeout(r, 30)); v = (await call('GET', `/api/projects/${p.id}`)).json; } while (v.auto);
  assert.ok(v.tracks.length >= 41 && v.tracks.length < 45, String(v.tracks.length));
  assert.ok(v.tracks.every((x: any) => x.status === 'candidate'));
  const picked = (await call('POST', `/api/projects/${p.id}/autopick`)).json;
  assert.ok(picked.seconds >= 3600 && picked.seconds < 3800);
});
test('자동 작업은 세 번 이어서 실패하면 이유를 남기고 멈춘다', async () => {
  const p = await newProject(); failGen = true;
  await call('PATCH', `/api/projects/${p.id}`, { auto: true });
  let v: any; do { await new Promise((r) => setTimeout(r, 20)); v = (await call('GET', `/api/projects/${p.id}`)).json; } while (v.auto);
  failGen = false;
  assert.match(v.autoError, /크레딧 부족/);
});
test('큰 파일을 거절할 때도 이유가 전달된다', async () => {
  const p = await newProject(), r = await call('POST', `/api/projects/${p.id}/tracks?source=own&name=a.exe`, Buffer.alloc(8 << 20));
  assert.equal(r.status, 400); assert.match(r.json.error, /mp3/);
});
test('검사에 걸리는 곡만 세 번 나오면 자동 작업을 멈춘다', async () => {
  badSound = true;
  try {
    const p = await newProject();
    await call('PATCH', `/api/projects/${p.id}`, { auto: true });
    let now; do { await new Promise((r) => setTimeout(r, 10)); now = (await call('GET', `/api/projects/${p.id}`)).json; } while (now.auto);
    assert.match(now.autoError, /세 번 실패/);
    assert.equal(now.tracks.length, 3);
  } finally { badSound = false; }
});
