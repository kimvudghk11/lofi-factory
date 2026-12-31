import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp, videoId } from '../src/server.ts';
import { toIdea } from '../src/ideas.ts';
import { pitchTitles } from '../src/domain/title.ts';
import { aceStep } from '../src/generators.ts';
import { Store } from '../src/store.ts';

const RAW = {
  understood: '기타가 끌고 가요',
  titles: ['slow tide.', 'palm shade.'],
  line: 'Easy bossa for slow mornings.',
  bpm: [90, 100],
  base: 'bossa jazzhop, vinyl crackle, round bass',
  leads: ['nylon guitar', 'soft vocals'],
  feels: ['breezy', 'sunny', 'calm'],
  names: ['Slow Tide', 'Salt Air'],
  hooks: ['nap first.', 'the sea can wait.', 'one more wave.'],
  art: 'three dogs asleep in a rowing boat at noon',
};
let engine = true,
  failAsk = false,
  asked: any;
let server: Server,
  base: string,
  root: string,
  n = 0,
  failGen = false,
  badSound = false;
const gen = {
  label: 'fake',
  costPerTrack: 0,
  seconds: 180,
  generate: async () => {
    if (failGen) throw new Error('크레딧 부족');
    return Buffer.from(`song${n++}`);
  },
};
const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const r = await fetch(base + path, {
    method,
    headers: { origin: base, ...headers },
    body: body === undefined ? undefined : Buffer.isBuffer(body) ? new Uint8Array(body) : JSON.stringify(body),
  });
  return { status: r.status, json: (await r.json()) as any };
};
const settle = async () => {
  for (;;) {
    const job = (await call('GET', '/api/jobs')).json.jobs.at(-1);
    if (!['queued', 'running'].includes(job.state)) return job;
    await new Promise((r) => setTimeout(r, 10));
  }
};
const newProject = async () =>
  (await call('POST', '/api/projects', { title: 'iced latte.', theme: 'cafe', tags: ['jazz'], targetMinutes: 60 }))
    .json;
/** 임시 포트가 fetch가 막는 번호(6000, 6667 등)로 잡히면 다시 잡는다. */
const listen = async (s: Server) => {
  for (;;) {
    await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
    const blocked =
      (await fetch(`http://127.0.0.1:${(s.address() as AddressInfo).port}/`).then(
        (r) => r.text(),
        (e) => String(e.cause?.message),
      )) === 'bad port';
    if (!blocked) return;
    await new Promise((r) => s.close(r));
  }
};
const PNG = Buffer.from('89504e470d0a1a0a00', 'hex');

let holdRender: Promise<void> | undefined,
  holdUpload: Promise<void> | undefined,
  failUpload = false,
  failThumb = false,
  failWords = false;
const sent: { file: string; body: any }[] = [];
const trendsReply = {
  at: 1,
  count: 9,
  best: 9,
  minutes: 60,
  topics: [{ key: 'winter', label: '겨울', group: '계절' as const, videos: 3 }],
  tags: [],
  rising: [{ id: 'x', title: 'groovy cafe jazz', name: 'ch', subscribers: 10, perDay: 900 }],
};
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'lofi-test-'));
  server = createApp(await new Store(root).load(), {
    media: {
      analyze: async () => ({
        duration: 180,
        lufs: -16,
        rms: Array.from({ length: 180 }, (_, i) => (badSound ? -18 : -18 + (i % 5))),
      }),
      renderShorts: async (_dir, _cover, _tracks, _progress, only) => ({
        shorts: only === 'feed' ? [] : ['short-1.mp4'],
        feeds: ['feed-1.mp4'],
      }),
      render: async () => {
        await holdRender;
        return { playlist: 'playlist.mp4', shorts: ['short-1.mp4'], feeds: ['feed-1.mp4'], seconds: 1 };
      },
    },
    generators: { 'ace-step': gen, 'stable-audio': gen },
    title: async () => ({ title: 'Rainy Jazz', author: 'ch' }),
    autoMs: 5,
    engineOn: async () => engine,
    engine: {
      start: () => {
        engine = true;
      },
      stop: async () => {
        engine = false;
      },
    },
    channel: async () => {
      if (failAsk) throw new Error('로그인이 만료됐어요');
      return { title: 'ch', subscribers: 1, videos: [], comments: [], at: 0 };
    },
    youtube: {
      connect: async () => 'https://accounts.google.com/x',
      upload: async (file, body) => {
        await holdUpload;
        if (failUpload) throw new Error('하루 한도');
        sent.push({ file, body });
        return `vid${sent.length}`;
      },
      setThumbnail: async () => {
        if (failThumb) throw new Error('너무 커요');
      },
    },
    translate: async ({ title, line }) => {
      if (failWords) throw new Error('한도 초과');
      return { ja: { title: `ja ${title}`, line: line && `ja ${line}` } };
    },
    trends: async () => {
      if (failAsk) throw new Error('유튜브 한도');
      return trendsReply;
    },
    ask: async (feeling, current, context) => {
      if (failAsk) throw new Error('한도 초과');
      asked = { feeling, current, context };
      return toIdea({ ...RAW, bpm: current ? [70, 80] : [90, 100] });
    },
  });
  await listen(server);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(async () => {
  server.close();
  server.closeAllConnections();
  await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

test('유튜브 영상 주소만 받는다', () => {
  assert.equal(videoId('https://youtu.be/abcdefghijk?t=1'), 'abcdefghijk');
  assert.equal(videoId('https://www.youtube.com/watch?v=abcdefghijk&list=x'), 'abcdefghijk');
  for (const u of [
    'https://evil.com/watch?v=abcdefghijk',
    'https://youtube.com/@ch',
    'x',
    'https://youtube.com.evil.com/watch?v=abcdefghijk',
  ])
    assert.equal(videoId(u), null);
});
test('다른 출처의 변경 요청을 막는다', async () => {
  assert.equal((await call('POST', '/api/projects', {}, { origin: 'https://evil.com' })).status, 403);
  assert.equal((await fetch(base + '/api/projects', { method: 'POST', body: '{}' })).status, 403);
});
test('로컬이 아닌 Host를 막는다', async () => {
  const status = await new Promise((ok) =>
    request(base + '/api/state', { headers: { host: 'evil.com:80' } }, (r) => {
      r.resume();
      ok(r.statusCode);
    }).end(),
  );
  assert.equal(status, 403);
});
test('프로젝트 폴더 밖 파일을 주지 않는다', async () => {
  const p = await newProject();
  for (const f of ['project.json', '..%2f..%2freferences.json', '%2e%2e/x'])
    assert.equal((await call('GET', `/files/${p.id}/${f}`)).status, 404);
});
test('같은 참고 영상은 한 번만 넣는다', async () => {
  const r = await call('POST', '/api/references', { url: 'https://youtu.be/abcdefghijk' });
  assert.deepEqual(r.json.tags, ['jazz', 'rain']);
  assert.equal((await call('POST', '/api/references', { url: 'https://youtube.com/watch?v=abcdefghijk' })).status, 409);
});
test('길이는 1~3시간만 받는다', async () => {
  for (const m of [59, 181, 'x'])
    assert.equal(
      (await call('POST', '/api/projects', { title: 'a', theme: 'cafe', tags: [], targetMinutes: m })).status,
      400,
    );
});
test('곡 만들기 → 채택 → 영상, 채택을 바꾸면 영상이 무효가 된다', async () => {
  const p = await newProject();
  await call('POST', `/api/projects/${p.id}/generate`, { engine: 'ace-step', count: 2 });
  assert.equal((await settle()).state, 'done');
  let v = (await call('GET', `/api/projects/${p.id}`)).json;
  assert.deepEqual(
    v.tracks.map((t: any) => [t.status, t.source]),
    [
      ['candidate', 'ace-step'],
      ['candidate', 'ace-step'],
    ],
  );
  assert.notEqual(v.tracks[0].prompt, v.tracks[1].prompt);
  assert.equal((await call('POST', `/api/projects/${p.id}/render`)).status, 400);
  for (const t of v.tracks) await call('PATCH', `/api/projects/${p.id}/tracks/${t.id}`, { status: 'accepted' });
  assert.equal((await call('POST', `/api/projects/${p.id}/cover`, PNG)).status, 200);
  await call('POST', `/api/projects/${p.id}/render`);
  await settle();
  v = (await call('GET', `/api/projects/${p.id}`)).json;
  assert.ok(v.rendered);
  // 이미 올린 쇼츠는 그대로 두고 피드용만 만들 수 있다.
  assert.equal((await call('POST', `/api/projects/${p.id}/shorts?feed=1`)).status, 200);
  await settle();
  v = (await call('GET', `/api/projects/${p.id}`)).json;
  assert.deepEqual([v.rendered.shorts, v.rendered.feeds], [['short-1.mp4'], ['feed-1.mp4']]);
  v = (await call('PATCH', `/api/projects/${p.id}/tracks/${v.tracks[0].id}`, { status: 'rejected' })).json;
  assert.equal(v.rendered, null);
});
test('생성에 실패하면 이유를 남기고 같은 프롬프트부터 다시 한다', async () => {
  const p = await newProject();
  failGen = true;
  await call('POST', `/api/projects/${p.id}/generate`, { engine: 'stable-audio', count: 3 });
  const j = await settle();
  failGen = false;
  assert.deepEqual([j.state, j.error], ['failed', '크레딧 부족']);
  assert.equal((await call('GET', `/api/projects/${p.id}`)).json.nextPrompt, 0);
});
test('같은 파일과 음악이 아닌 파일을 거절한다', async () => {
  const p = await newProject(),
    up = (name: string) => call('POST', `/api/projects/${p.id}/tracks?source=own&name=${name}`, Buffer.from('x'));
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
  let polls = 0,
    sent: any;
  const s = createServer(async (q, r) => {
    let raw = '';
    for await (const c of q) raw += c;
    if (q.url === '/v1/audio?path=%2Ftmp%2Fa.mp3') return void r.end('mp3!');
    if (q.url === '/release_task') sent = JSON.parse(raw);
    const data =
      q.url === '/release_task'
        ? { task_id: 't', status: 'queued' }
        : [
            {
              task_id: 't',
              status: polls++ ? 1 : 0,
              result: polls > 1 ? JSON.stringify([{ file: '/v1/audio?path=%2Ftmp%2Fa.mp3' }]) : '',
            },
          ];
    r.end(JSON.stringify({ data, code: 200 }));
  });
  t.after(() => {
    s.close();
    s.closeAllConnections();
  });
  await listen(s);
  const got = await aceStep(`http://127.0.0.1:${(s.address() as AddressInfo).port}`, 1).generate(
    { name: 'n', prompt: 'p', bpm: 92, key: 'A minor' },
    180,
  );
  assert.equal(got.toString(), 'mp3!');
  assert.deepEqual([sent.bpm, sent.key_scale, sent.lyrics], [92, 'A minor', '[Instrumental]']);
});
test('직접 쓴 곡 주문은 그대로 만들고 다음 프롬프트 순서를 바꾸지 않는다', async () => {
  const p = await newProject(),
    item = { name: '시험 A', prompt: 'warm jazzhop groove', bpm: 92, key: 'A minor' };
  assert.equal(
    (await call('POST', `/api/projects/${p.id}/generate`, { engine: 'ace-step', items: [{ ...item, bpm: 900 }] }))
      .status,
    400,
  );
  await call('POST', `/api/projects/${p.id}/generate`, { engine: 'ace-step', items: [item] });
  await settle();
  const v = (await call('GET', `/api/projects/${p.id}`)).json;
  assert.deepEqual([v.tracks[0].name, v.tracks[0].prompt, v.nextPrompt], ['시험 A', 'warm jazzhop groove', 0]);
});
test('작업은 차례대로 하고, 기다리는 작업은 뺄 수 있다', async () => {
  const p = await newProject(),
    gen = (count: number) => call('POST', `/api/projects/${p.id}/generate`, { engine: 'ace-step', count });
  await gen(3);
  const last = (await gen(5)).json.job;
  assert.equal((await call('DELETE', `/api/jobs/${last.id}`)).status, 200);
  assert.equal((await settle()).state, 'canceled');
  while ((await call('GET', '/api/jobs')).json.jobs.some((j: any) => j.state === 'running'))
    await new Promise((r) => setTimeout(r, 10));
  assert.equal((await call('GET', `/api/projects/${p.id}`)).json.tracks.length, 3);
});
test('자동 작업은 목표의 2배를 채우면 스스로 꺼지고, 곡을 대신 채택하지 않는다', async () => {
  const p = await newProject();
  await call('PATCH', `/api/projects/${p.id}`, { auto: true });
  let v: any;
  do {
    await new Promise((r) => setTimeout(r, 30));
    v = (await call('GET', `/api/projects/${p.id}`)).json;
  } while (v.auto);
  assert.ok(v.tracks.length >= 41 && v.tracks.length < 45, String(v.tracks.length));
  assert.ok(v.tracks.every((x: any) => x.status === 'candidate'));
  const picked = (await call('POST', `/api/projects/${p.id}/autopick`)).json;
  assert.ok(picked.seconds >= 3600 && picked.seconds < 3800);
});
test('자동 작업은 세 번 이어서 실패하면 이유를 남기고 멈춘다', async () => {
  const p = await newProject();
  failGen = true;
  await call('PATCH', `/api/projects/${p.id}`, { auto: true });
  let v: any;
  do {
    await new Promise((r) => setTimeout(r, 20));
    v = (await call('GET', `/api/projects/${p.id}`)).json;
  } while (v.auto);
  failGen = false;
  assert.match(v.autoError, /크레딧 부족/);
});
test('큰 파일을 거절할 때도 이유가 전달된다', async () => {
  const p = await newProject(),
    r = await call('POST', `/api/projects/${p.id}/tracks?source=own&name=a.exe`, Buffer.alloc(8 << 20));
  assert.equal(r.status, 400);
  assert.match(r.json.error, /mp3/);
});
test('검사에 걸리는 곡만 세 번 나오면 자동 작업을 멈춘다', async () => {
  badSound = true;
  try {
    const p = await newProject();
    await call('PATCH', `/api/projects/${p.id}`, { auto: true });
    let now;
    do {
      await new Promise((r) => setTimeout(r, 10));
      now = (await call('GET', `/api/projects/${p.id}`)).json;
    } while (now.auto);
    assert.match(now.autoError, /세 번 실패/);
    assert.equal(now.tracks.length, 3);
  } finally {
    badSound = false;
  }
});
test('한국어 느낌으로 제목과 소리 방향을 받아 그 플리만의 곡 주문을 만든다', async () => {
  const idea = (await call('POST', '/api/ideas', { feeling: '여름 바닷가에서 낮잠', look: '햇빛 쨍한 만화' })).json;
  assert.equal(asked.context.look, '햇빛 쨍한 만화');
  assert.deepEqual(idea.titles, RAW.titles);
  assert.equal(idea.direction.base, 'bossa jazzhop, round bass'); // 싫어하는 지지직 소리는 뺀다
  assert.deepEqual(idea.direction.leads, ['nylon guitar']);
  const p = (
    await call('POST', '/api/projects', {
      title: idea.titles[0],
      line: idea.line,
      feeling: '여름 바닷가에서 낮잠',
      understood: idea.understood,
      direction: idea.direction,
      hooks: idea.hooks,
      look: '햇빛 쨍한 만화',
      art: idea.art,
      targetMinutes: 60,
    })
  ).json;
  assert.deepEqual(p.hooks, RAW.hooks); // 쇼츠 그림과 제목에 쓰는 문구
  assert.deepEqual([p.look, p.art], ['햇빛 쨍한 만화', RAW.art]);
  // 표지에 쓴 장면을 적어 두고, 다음 플리는 그 그림을 피하게 한다
  const painted = (await call('POST', `/api/projects/${p.id}/cover?scene=tide`, PNG)).json;
  assert.equal(painted.scene, 'tide');
  assert.equal((await call('POST', `/api/projects/${p.id}/cover`, PNG)).json.scene, undefined);
  assert.equal((await call('POST', `/api/projects/${p.id}/cover?scene=../x`, PNG)).status, 400);
  await call('POST', '/api/ideas', { feeling: '겨울 산책' });
  assert.ok(Array.isArray(asked.context.likes));
  assert.ok(!JSON.stringify(asked.context.likes).includes('youtu'));
  assert.ok(asked.context.covers.includes(RAW.art));
  assert.match(p.prompts[0].prompt, /^bossa jazzhop, round bass, nylon guitar, breezy,/);
  assert.deepEqual([p.prompts[0].name, p.prompts[1].name, p.prompts[2].name], ['Slow Tide', 'Salt Air', 'Slow Tide 2']);
  assert.ok(p.prompts.every((x: any) => x.bpm >= 90 && x.bpm <= 100));
  assert.deepEqual(p.chat, [{ said: '여름 바닷가에서 낮잠', understood: '기타가 끌고 가요' }]);
  assert.equal(
    (
      await call('POST', '/api/projects', {
        title: 'a',
        feeling: '바다',
        direction: { bpm: [1, 2] },
        targetMinutes: 60,
      })
    ).status,
    400,
  );
});
test('이어서 말하면 다음 곡부터 바뀌고, 뺀 이유도 함께 보낸다', async () => {
  const p = (await call('POST', '/api/projects', { title: 'a', feeling: '바다', direction: RAW, targetMinutes: 60 }))
      .json,
    at = `/api/projects/${p.id}`;
  await call('POST', `${at}/generate`, { engine: 'ace-step', count: 1 });
  await settle();
  const t = (await call('GET', at)).json.tracks[0];
  assert.equal((await call('PATCH', `${at}/tracks/${t.id}`, { status: 'rejected', why: ['없는 이유'] })).status, 400);
  await call('PATCH', `${at}/tracks/${t.id}`, { status: 'rejected', why: ['지루해'] });
  const v = (await call('POST', `${at}/refine`, { text: '더 느리게' })).json;
  assert.match(asked.feeling, /더 느리게.*지루해/);
  assert.deepEqual(asked.current.bpm, [90, 100]);
  assert.deepEqual(v.prompts[0], p.prompts[0]);
  assert.ok(v.prompts.slice(1).every((x: any) => x.bpm <= 80));
  assert.equal(v.chat.length, 2);
});
test('추천에 실패하면 이유를 알리고 플리는 그대로 둔다', async () => {
  const p = await newProject();
  failAsk = true;
  const r = await call('POST', `/api/projects/${p.id}/refine`, { text: '더 느리게' });
  failAsk = false;
  assert.deepEqual([r.status, r.json.error], [502, '한도 초과']);
  assert.equal((await call('GET', `/api/projects/${p.id}`)).json.direction, undefined);
});
test('쇼츠 그림은 JPG 세 장까지만 받고, 긴 영상이 있어야 쇼츠를 다시 만든다', async () => {
  const p = await newProject(),
    at = `/api/projects/${p.id}`,
    jpg = Buffer.from('ffd8ff00', 'hex');
  assert.equal((await call('POST', `${at}/shortart?n=1`, jpg)).status, 200);
  assert.equal((await call('POST', `${at}/shortart?n=4`, jpg)).status, 400);
  assert.equal((await call('POST', `${at}/shortart?n=2`, PNG)).status, 400);
  assert.equal((await call('POST', `${at}/shorts`)).status, 400);
  // 인스타 피드용 그림은 따로 받아 따로 내준다.
  assert.equal((await call('POST', `${at}/shortart?n=1&feed=1`, jpg)).status, 200);
  assert.equal((await fetch(`${base}/files/${p.id}/feed-art-1.jpg`)).status, 200);
});
test('보관하면 기다리던 곡은 취소하고 만든 곡은 남긴다', async () => {
  const p = (await call('POST', '/api/projects', { title: 'a', feeling: '바다', direction: RAW, targetMinutes: 60 }))
      .json,
    at = `/api/projects/${p.id}`;
  await call('POST', `${at}/generate`, { engine: 'ace-step', count: 1 });
  await settle();
  engine = false;
  await call('POST', `${at}/generate`, { engine: 'ace-step', count: 2 });
  await call('PATCH', at, { keep: true });
  assert.equal((await call('GET', '/api/jobs')).json.jobs.at(-1).state, 'canceled');
  engine = true;
  const kept = (await call('GET', '/api/state')).json.projects.find((x: any) => x.id === p.id);
  assert.deepEqual([kept.keep, kept.count], [true, 1]);
  await call('PATCH', at, { keep: false });
  assert.equal((await call('GET', at)).json.keep, false);
});
test('유튜브에 못 닿아도 오류 대신 이유를 준다', async () => {
  assert.equal((await call('GET', '/api/youtube')).json.channel.title, 'ch');
  failAsk = true;
  const r = await call('GET', '/api/youtube');
  failAsk = false;
  assert.deepEqual([r.status, r.json.error], [200, '로그인이 만료됐어요']);
});
test('새 플리를 기획할 때 인기 영상과 최근에 만든 소리를 함께 보낸다', async () => {
  const p = (await call('POST', '/api/projects', { title: 'sea.', feeling: '바다', direction: RAW, targetMinutes: 60 }))
    .json;
  await call('POST', '/api/ideas', { feeling: '비 오는 밤' });
  assert.deepEqual(asked.context.popular, [
    'groovy cafe jazz (900 views/day)',
    'theme winter: in 3 of the 9 best spreading titles',
  ]);
  assert.equal(asked.context.recent[0].title, 'sea.');
  assert.ok(asked.context.recent[0].sound && asked.context.recent[0].leads.length);
  await call('POST', `/api/projects/${p.id}/refine`, { text: '더 느리게' });
  assert.ok(asked.context.recent.every((r: any) => r.title !== 'sea.')); // 고치는 중인 플리 자신은 피할 대상이 아니다
});
test('엔진을 끄면 자동 작업과 기다리는 곡도 멈춘다', async () => {
  const p = await newProject();
  await call('POST', '/api/engine', { on: true });
  assert.equal((await call('GET', '/api/jobs')).json.engineOn, true);
  await call('PATCH', `/api/projects/${p.id}`, { auto: true });
  await call('POST', '/api/engine', { on: false });
  assert.equal((await call('GET', '/api/jobs')).json.engineOn, false);
  assert.equal((await call('GET', `/api/projects/${p.id}`)).json.auto, false);
  engine = true;
});
test('엔진 버튼으로 꺼도 기다리던 곡은 남아 있다가 다시 켜면 만든다', async () => {
  const p = (await call('POST', '/api/projects', { title: 'a', feeling: '바다', direction: RAW, targetMinutes: 60 }))
    .json;
  engine = false;
  await call('POST', `/api/projects/${p.id}/generate`, { engine: 'ace-step', count: 2 });
  await call('POST', '/api/engine', { on: false });
  assert.equal((await call('GET', '/api/jobs')).json.jobs.at(-1).state, 'queued');
  await call('POST', '/api/engine', { on: true });
  assert.equal((await settle()).state, 'done');
  assert.equal((await call('GET', `/api/projects/${p.id}`)).json.tracks.length, 2);
});
test('엔진이 도중에 꺼지면 실패하지 않고, 다시 켜면 남은 곡만 이어서 만든다', async () => {
  const p = (await call('POST', '/api/projects', { title: 'a', feeling: '바다', direction: RAW, targetMinutes: 60 }))
    .json;
  engine = false;
  await call('POST', `/api/projects/${p.id}/generate`, { engine: 'ace-step', count: 3 });
  await new Promise((r) => setTimeout(r, 60));
  assert.equal((await call('GET', '/api/jobs')).json.jobs.at(-1).state, 'queued');
  engine = true;
  assert.equal((await settle()).state, 'done');
  assert.equal((await call('GET', `/api/projects/${p.id}`)).json.tracks.length, 3);
});

test('영상을 만드는 동안에도 곡은 함께 만들고, 영상끼리는 차례로 만든다', async () => {
  const fresh = async () =>
    (await call('POST', '/api/projects', { title: 'a', feeling: '바다', direction: RAW, targetMinutes: 60 })).json;
  const [a, b, c] = [await fresh(), await fresh(), await fresh()],
    find = async (id: string, kind: string) =>
      (await call('GET', '/api/jobs')).json.jobs.find((j: any) => j.projectId === id && j.kind === kind);
  for (const p of [a, b]) {
    await call('POST', `/api/projects/${p.id}/generate`, { engine: 'ace-step', count: 1 });
    await settle();
    await call('POST', `/api/projects/${p.id}/autopick`);
    await call('POST', `/api/projects/${p.id}/cover`, PNG);
  }
  let release = () => {};
  holdRender = new Promise((ok) => {
    release = ok;
  });
  try {
    assert.equal((await call('POST', `/api/projects/${a.id}/render`)).status, 200);
    assert.equal((await call('POST', `/api/projects/${b.id}/render`)).status, 200);
    assert.equal((await call('POST', `/api/projects/${c.id}/generate`, { engine: 'ace-step', count: 2 })).status, 200);
    assert.equal((await settle()).state, 'done'); // 영상이 멈춰 있어도 곡은 끝난다
    assert.equal((await find(a.id, 'render')).state, 'running');
    assert.equal((await find(b.id, 'render')).state, 'queued');
  } finally {
    release();
    holdRender = undefined;
  }
  for (let i = 0; i < 200 && (await find(b.id, 'render')).state !== 'done'; i++)
    await new Promise((r) => setTimeout(r, 10));
  assert.ok((await call('GET', `/api/projects/${b.id}`)).json.rendered);
  assert.equal((await call('GET', `/api/projects/${c.id}`)).json.tracks.length, 2);
});

test('느낌으로 만든 플리는 한국어와 영어 제목을 갖고, 이름을 바꾸면 제목도 바뀐다', async () => {
  const pitch = {
    ko: '틀자마자 나가고 싶어지는 그루브',
    koFor: '산책 · 카페',
    en: 'a walk with nowhere to be',
    enFor: 'groove pop for work',
  };
  const p = (
      await call('POST', '/api/projects', { title: 'sea.', feeling: '바다', direction: RAW, pitch, targetMinutes: 60 })
    ).json,
    at = `/api/projects/${p.id}`;
  assert.deepEqual(p.titles, {
    ko: 'Playlist 🎧 틀자마자 나가고 싶어지는 그루브 | sea. | 산책 · 카페',
    en: 'Playlist 🎧 a walk with nowhere to be | sea. | groove pop for work',
  });
  assert.match((await call('PATCH', at, { title: 'tide.' })).json.titles.ko, /\| tide\. \|/);
  assert.equal((await call('PATCH', at, { titles: { ko: '내 제목', en: 'mine' } })).json.titles.ko, '내 제목');
  assert.equal((await call('PATCH', at, { titles: { ko: '', en: 'mine' } })).status, 400);
  const old = (await call('POST', '/api/projects', { title: 'b.', feeling: '바다', direction: RAW, targetMinutes: 60 }))
    .json;
  assert.match(old.titles.en, /^Playlist 🎧 b\. \| bossa jazzhop for/);
});
test('제목은 100자를 넘지 않고, 넘치면 뒤쪽부터 뺀다', () => {
  const long = pitchTitles('a very long playlist name here.', {
    ko: '가'.repeat(40),
    koFor: '나'.repeat(30),
    en: 'x'.repeat(50),
    enFor: 'y'.repeat(40),
  });
  assert.ok(long.en.length <= 100 && long.en.includes('playlist name') && !long.en.includes('yy'));
});

/** 영상까지 만들어 올릴 준비가 된 플리. */
const readyProject = async () => {
  const p = await newProject();
  await call('PATCH', `/api/projects/${p.id}`, { line: 'slow down.' });
  await call('POST', `/api/projects/${p.id}/cover`, PNG);
  await call('POST', `/api/projects/${p.id}/generate`, { engine: 'ace-step', count: 30 });
  await settle();
  await call('POST', `/api/projects/${p.id}/autopick`);
  await call('POST', `/api/projects/${p.id}/render`);
  await settle();
  return p.id as string;
};
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const short = { what: 'short-1', en: 'short' };

test('긴 영상을 먼저 올리고 쇼츠에 그 주소를 적으며, 두 번 올리지 않는다', async () => {
  const id = await readyProject(),
    up = (items: unknown) => call('POST', `/api/projects/${id}/upload`, { items });
  for (const items of [
    [],
    [{ what: 'short-9' }],
    [{ what: 'short-2', en: 'a' }],
    [{ what: 'short-1' }],
    [{ what: 'long', at: '내일' }],
    [{ what: 'long' }, { what: 'long' }],
    [
      { ...short, at: day(1) },
      { what: 'long', at: day(2) },
    ],
    [{ ...short, at: day(1) }, { what: 'long' }],
  ])
    assert.equal((await up(items)).status, 400, JSON.stringify(items));
  sent.length = 0;
  let go = () => {};
  holdUpload = new Promise((r) => (go = r));
  const at = day(1);
  assert.equal(
    (
      await up([
        { ...short, at: day(2) },
        { what: 'long', at },
      ])
    ).json.jobs.length,
    2,
  );
  assert.equal((await up([{ what: 'long' }])).status, 409);
  assert.equal((await call('PATCH', `/api/projects/${id}`, { title: 'x' })).status, 409);
  go();
  holdUpload = undefined;
  assert.equal((await settle()).state, 'done');
  assert.match(sent[0].file, /playlist\.mp4$/);
  assert.equal(sent[0].body.status.publishAt, at);
  assert.match(sent[1].file, /short-1\.mp4$/);
  assert.match(sent[1].body.snippet.description, /youtu\.be\/vid1/);
  assert.deepEqual((await call('GET', `/api/projects/${id}`)).json.uploads, { long: 'vid1', 'short-1': 'vid2' });
  assert.equal((await up([{ what: 'long' }])).status, 409);
});
test('긴 영상을 못 올리면 쇼츠도 멈추고, 표지만 실패하면 영상은 다시 올리지 않는다', async () => {
  const id = await readyProject(),
    up = (items: unknown) => call('POST', `/api/projects/${id}/upload`, { items });
  sent.length = 0;
  failUpload = true;
  await up([{ what: 'long' }]);
  assert.match((await settle()).error, /하루 한도/);
  await up([{ what: 'long' }, short]);
  assert.match((await settle()).error, /긴 영상이 올라가지 않아서/);
  assert.equal(sent.length, 0);
  failUpload = false;
  failThumb = true;
  await up([{ what: 'long' }]);
  assert.match((await settle()).error, /표지를 넣지 못했어요/);
  failThumb = false;
  assert.equal((await up([{ what: 'long' }])).status, 409);
  assert.equal(sent.length, 1);
});
test('올릴 때 다른 언어 제목을 함께 넣고, 번역을 못 받아도 업로드는 한다', async () => {
  const id = await readyProject(),
    up = (items: unknown) => call('POST', `/api/projects/${id}/upload`, { items });
  sent.length = 0;
  await up([{ what: 'long' }]);
  assert.equal((await settle()).state, 'done');
  assert.equal(sent[0].body.localizations.ja?.title, `ja ${sent[0].body.snippet.title}`);
  failWords = true;
  await up([short]);
  assert.equal((await settle()).state, 'done');
  failWords = false;
  assert.deepEqual(Object.keys(sent[1].body.localizations), ['en']);
});
test('유튜브 로그인 주소를 준다', async () => {
  assert.equal((await call('POST', '/api/youtube/login')).json.url, 'https://accounts.google.com/x');
});

test('요즘 뜨는 것을 화면에 주고, 유튜브에 못 닿으면 이유를 말한다', async () => {
  assert.deepEqual((await call('GET', '/api/trends')).json, trendsReply);
  failAsk = true;
  const r = await call('GET', '/api/trends');
  failAsk = false;
  assert.equal(r.status, 502);
  assert.match(r.json.error, /한도/);
});
