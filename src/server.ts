import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from './store.ts';
import * as realMedia from './media.ts';
import { generators as realGenerators, type Engine, type Generator } from './generators.ts';
import { askClaude, toDirection, toPitch, translate, toHooks } from './ideas.ts';
import { popularLines, trends } from './trends.ts';
import { channelNow, forgetChannel } from './channel.ts';
import * as realYoutube from './youtube.ts';
import { engineOn, startEngine, stopEngine } from './engine.ts';
import { pitchTitles, videoTitles } from './domain/title.ts';
import {
  buildProfile,
  buildPrompts,
  directionPrompts,
  guessTags,
  likesOf,
  SOUNDS,
  TAGS,
  tracksNeeded,
} from './domain/style.ts';
import { accepted, buildDescription, buildRightsCsv, computeTimeline, CROSSFADE } from './domain/timeline.ts';
import { publishChecks } from './domain/checks.ts';
import { findIssues, toLevels } from './domain/quality.ts';
import {
  SOURCES,
  UPLOADS,
  type Channel,
  type ChannelReply,
  type Context,
  type Direction,
  type Idea,
  type Job,
  type JobsReply,
  type Project,
  type ProjectSummary,
  type ProjectView,
  type Source,
  type StudioState,
  type Track,
  type TrackPrompt,
  type TrackStatus,
  type TrendReport,
  type UploadItem,
  type UploadKey,
} from './domain/types.ts';

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
const bad = (m: string) => new HttpError(400, m);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** Vite가 client/를 빌드해 두는 곳. */
const WEB = join(ROOT, 'dist');
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
};
const AUDIO = new Set(['.mp3', '.wav', '.flac', '.m4a']);
const ASSUMED_TRACK_SECONDS = 180;
const WHY = ['저음이 답답해', '지루해', '너무 신나', '너무 처져', '악기가 별로', '비슷한 곡이 있어'];

function text(v: unknown, max: number, name: string, min = 0): string {
  if (typeof v !== 'string') throw bad(`${name}을(를) 적는다`);
  const s = v.replace(/[\u0000-\u001f<>]/g, ' ').trim();
  if (s.length < min || s.length > max) throw bad(`${name}은(는) ${min}~${max}자로 적는다`);
  return s;
}
const tagList = (v: unknown) => {
  if (!Array.isArray(v) || v.some((t) => typeof t !== 'string' || !Object.hasOwn(TAGS, t)))
    throw bad('모르는 특징이 있다');
  return [...new Set(v as string[])];
};

/** 직접 쓴 곡 주문. 미리 만든 프롬프트 목록은 건드리지 않는다. */
function promptList(v: unknown): TrackPrompt[] {
  if (!Array.isArray(v)) throw bad('곡 주문 목록이 맞지 않는다');
  return v.map((x) => {
    const bpm = Number(x?.bpm);
    if (!Number.isInteger(bpm) || bpm < 40 || bpm > 200) throw bad('빠르기는 40~200 BPM으로 적는다');
    return {
      name: text(x.name, 80, '곡 이름', 1),
      prompt: text(x.prompt, 1000, '프롬프트', 10),
      bpm,
      key: text(x.key, 20, '조', 1),
    };
  });
}

const soundList = (v: unknown) => {
  if (!Array.isArray(v) || !v.length || v.some((x) => typeof x !== 'string' || !Object.hasOwn(SOUNDS, x)))
    throw bad('소리 방향을 하나 이상 고른다');
  return [...new Set(v as string[])];
};

/** 올릴 것 목록. 긴 영상이 언제나 먼저 올라가야 쇼츠에 주소를 적을 수 있다. */
function uploadList(v: unknown, p: Project): UploadItem[] {
  if (!Array.isArray(v) || !v.length) throw bad('올릴 영상을 하나 이상 골라 주세요.');
  const items = v.map((x): UploadItem => {
    const what = x?.what as UploadKey;
    if (!UPLOADS.includes(what)) throw bad('모르는 영상이에요.');
    if (p.uploads?.[what]) throw new HttpError(409, '이미 올린 영상이에요.');
    if (what !== 'long' && !p.rendered?.shorts.includes(`${what}.mp4`)) throw bad('그 쇼츠는 아직 없어요.');
    if (/[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(String(x.en ?? ''))) throw bad('쇼츠 제목은 영어로 적어 주세요.');
    let at: string | undefined;
    try {
      at = x.at ? realYoutube.publishTime(String(x.at)) : undefined;
    } catch (e) {
      throw bad((e as Error).message);
    }
    return {
      what,
      at,
      ...(what === 'long' ? {} : { en: text(x.en, 100, '쇼츠 제목', 1) }),
    };
  });
  if (new Set(items.map((x) => x.what)).size !== items.length) throw bad('같은 영상이 두 번 있어요.');
  items.sort((a, b) => UPLOADS.indexOf(a.what) - UPLOADS.indexOf(b.what));
  const long = items.find((x) => x.what === 'long');
  if (long && items.some((x) => x !== long && x.at && (!long.at || x.at < long.at)))
    throw bad('쇼츠는 긴 영상보다 늦게 공개되게 해 주세요.');
  return items;
}

const whyList = (v: unknown) => {
  if (!Array.isArray(v) || v.some((x) => !WHY.includes(x))) throw bad('모르는 이유가 있어요');
  return [...new Set(v as string[])];
};

export function videoId(input: string): string | null {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  const id =
    host === 'youtu.be'
      ? u.pathname.slice(1)
      : host === 'youtube.com'
        ? (u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1])
        : null;
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

async function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  // 한도를 넘어도 끝까지 받아 버린다. 중간에 끊으면 브라우저에는 이유 대신 연결 오류만 보인다.
  for await (const c of req) {
    size += c.length;
    if (size <= limit) chunks.push(c);
    else chunks.length = 0;
  }
  if (size > limit) throw new HttpError(413, `파일이 너무 크다(최대 ${limit >> 20}MB)`);
  return Buffer.concat(chunks);
}
async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  try {
    const v = JSON.parse((await readBody(req, 1 << 20)).toString('utf8') || '{}');
    if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  } catch (e) {
    if (e instanceof HttpError) throw e;
  }
  throw bad('요청을 읽을 수 없다');
}
const imageExt = (b: Buffer) =>
  b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
    ? '.png'
    : b.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))
      ? '.jpg'
      : b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP'
        ? '.webp'
        : null;

async function sendFile(req: IncomingMessage, res: ServerResponse, file: string) {
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) throw new HttpError(404, '파일이 없다');
  const head = {
    'content-type': MIME[extname(file)] ?? 'application/octet-stream',
    'accept-ranges': 'bytes',
    'cache-control': 'no-cache',
  };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  let start = 0,
    end = info.size - 1,
    partial = false;
  if (m && (m[1] || m[2])) {
    start = m[1] ? +m[1] : Math.max(0, info.size - +m[2]);
    end = m[1] && m[2] ? Math.min(+m[2], end) : end;
    if (start > end) {
      res.writeHead(416, { 'content-range': `bytes */${info.size}` }).end();
      return;
    }
    partial = true;
  }
  res.writeHead(partial ? 206 : 200, {
    ...head,
    'content-length': end - start + 1,
    ...(partial ? { 'content-range': `bytes ${start}-${end}/${info.size}` } : {}),
  });
  createReadStream(file, { start, end })
    .on('error', () => res.destroy())
    .pipe(res);
}

export interface Deps {
  media: Pick<typeof realMedia, 'analyze' | 'render' | 'renderShorts'>;
  generators: Record<Engine, Generator>;
  title(id: string): Promise<{ title: string; author: string }>;
  autoMs?: number;
  engineOn?(): Promise<boolean>;
  ask?(feeling: string, current?: Direction, context?: Context): Promise<Idea>;
  translate?: typeof translate;
  trends?(): Promise<TrendReport>;
  channel?(): Promise<Channel>;
  youtube?: Pick<typeof realYoutube, 'upload' | 'setThumbnail' | 'connect'>;
  engine?: { start(): void; stop(): Promise<void> };
}

const realDeps: Deps = {
  media: realMedia,
  generators: realGenerators,
  engineOn,
  ask: askClaude,
  translate,
  trends,
  channel: channelNow,
  youtube: {
    ...realYoutube,
    async upload(...args) {
      const id = await realYoutube.upload(...args);
      forgetChannel();
      return id;
    },
  },
  engine: { start: startEngine, stop: stopEngine },
  async title(id) {
    const r = await fetch(
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`,
      { signal: AbortSignal.timeout(10_000) },
    ).catch(() => null);
    if (!r?.ok) throw bad('영상 정보를 가져올 수 없다. 공개 영상인지 확인한다.');
    const j = (await r.json()) as { title: string; author_name: string };
    return { title: j.title, author: j.author_name };
  },
};

export function createApp(store: Store, deps: Deps = realDeps) {
  // 인기 영상을 못 모아도 기획은 계속한다.
  const popular = async () => {
    try {
      return deps.trends ? popularLines(await deps.trends()) : [];
    } catch (e) {
      console.error(`인기 영상을 모으지 못했다: ${(e as Error).message}`);
      return [];
    }
  };
  const ask = async (feeling: string, current?: Direction, self?: string, look?: string) => {
    if (!deps.ask) throw bad('제목 추천을 쓸 수 없어요');
    const recent = [...store.projects.values()]
      .filter((p) => p.id !== self)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 8)
      .map((p) => ({
        title: p.title,
        sound: p.direction?.base ?? (p.sounds ?? []).map((s) => SOUNDS[s]?.about ?? s).join(', '),
        leads: p.direction?.leads ?? [],
        bpm: p.direction?.bpm,
      }));
    try {
      return await deps.ask(feeling, current, {
        popular: await popular(),
        recent,
        likes: likesOf(store.references),
        covers: [...store.projects.values()].flatMap((p) => (p.id !== self && p.art ? [p.art] : [])).slice(-12),
        ...(look && { look }),
      });
    } catch (e) {
      throw new HttpError(502, (e as Error).message);
    }
  };
  const direction = (v: unknown) => {
    try {
      return toDirection(v);
    } catch (e) {
      throw bad((e as Error).message);
    }
  };
  const plan = (p: Project, count: number, offset: number) =>
    p.direction
      ? directionPrompts(p.direction, count, offset)
      : buildPrompts(p.sounds ?? [], p.tags, p.theme, count, offset);
  const jobs: (Job & { work: (j: Job) => Promise<void> })[] = [];
  const working = new Set<Job['kind']>();
  const active = () => jobs.filter((j) => j.state === 'queued' || j.state === 'running');
  const showJobs = () => jobs.map(({ work, ...j }) => j);
  const others = (p: Project) => [...store.projects.values()].filter((o) => o.id !== p.id);
  const total = (p: Project) => computeTimeline(accepted(p).map((t) => t.duration)).total;
  const view = (p: Project): ProjectView => ({
    ...p,
    titles: videoTitles(p),
    seconds: total(p),
    needed: tracksNeeded(p.targetMinutes, ASSUMED_TRACK_SECONDS, CROSSFADE),
    checks: publishChecks(p, others(p)),
    description: buildDescription(p),
  });
  const summary = (p: Project): ProjectSummary => ({
    waiting: p.tracks.filter((t) => t.status === 'candidate').length,
    count: p.tracks.length,
    picked: accepted(p).length,
    needed: tracksNeeded(p.targetMinutes, ASSUMED_TRACK_SECONDS, CROSSFADE),
    auto: p.auto === true,
    keep: p.keep === true,
    id: p.id,
    title: p.title,
    theme: p.theme,
    targetMinutes: p.targetMinutes,
    cover: p.cover,
    scene: p.scene,
    seconds: total(p),
    rendered: p.rendered !== null,
    ready: publishChecks(p, others(p)).every((c) => c.ok || !c.blocking),
  });

  async function addTrack(
    p: Project,
    body: Buffer,
    ext: string,
    meta: { name: string; source: Source; prompt: string; bpm?: number; key?: string },
    wanted?: number,
  ): Promise<Track> {
    const sha256 = createHash('sha256').update(body).digest('hex');
    if (p.tracks.some((t) => t.sha256 === sha256)) throw new HttpError(409, `이미 넣은 곡이다: ${meta.name}`);
    const id = randomUUID(),
      file = `track-${id}${ext}`,
      path = join(store.dir(p.id), file);
    await writeFile(path, body);
    try {
      const { rms, ...a } = await deps.media.analyze(store.dir(p.id), file);
      if (a.duration < 20) throw bad('20초보다 짧은 곡은 넣을 수 없다');
      const track: Track = {
        id,
        file,
        ...meta,
        status: 'candidate',
        acquiredAt: new Date().toLocaleDateString('sv-SE'),
        note: '',
        sha256,
        ...a,
        levels: toLevels(rms),
        issues: findIssues(rms, a.lufs, wanted),
      };
      p.tracks.push(track);
      await store.saveProject(p);
      return track;
    } catch (e) {
      await unlink(path).catch(() => {});
      throw e instanceof HttpError ? e : bad(`${meta.name}: ${(e as Error).message}`);
    }
  }

  /** 곡은 그래픽카드를, 영상은 CPU를, 올리기는 인터넷을 쓰니 세 줄로 나눠 함께 한다. 같은 종류끼리는 한 번에 하나씩 한다. */
  function start(
    p: Project,
    kind: Job['kind'],
    step: string,
    work: (j: Job) => Promise<void>,
    auto = false,
    local = false,
  ) {
    const j = {
      id: randomUUID(),
      projectId: p.id,
      title: p.title,
      kind,
      pct: 0,
      step,
      state: 'queued' as Job['state'],
      auto,
      local,
      at: new Date().toISOString(),
      work,
    };
    jobs.push(j);
    if (jobs.length > 60) jobs.splice(0, jobs.length - 60);
    void drain(kind);
    const { work: _, ...shown } = j;
    return shown;
  }
  /** 음악 엔진이 꺼져 있으면 그 곡들은 실패시키지 않고 기다리게 둔다. 타이머가 다시 부른다. */
  const ready = async (kind: Job['kind']) => {
    const mine = () => jobs.filter((x) => x.state === 'queued' && x.kind === kind),
      quick = mine().find((x) => !x.local);
    if (quick) return quick;
    return mine().length && ((await deps.engineOn?.()) ?? true) ? mine()[0] : undefined;
  };
  async function drain(kind: Job['kind']) {
    if (working.has(kind)) return;
    working.add(kind);
    try {
      for (let j; (j = await ready(kind));) {
        if (j.state !== 'queued') continue; // 엔진을 확인하는 사이 취소됐다
        j.state = 'running';
        try {
          await j.work(j);
          if (j.state === 'running') {
            j.state = 'done';
            j.pct = 100;
          }
        } catch (e) {
          if (j.state === 'running' && j.local && !((await deps.engineOn?.()) ?? true)) {
            j.state = 'queued';
            j.step = '엔진을 켜면 이어서 만들어요';
            continue;
          }
          j.state = 'failed';
          j.error = (e as Error).message;
        }
      }
    } finally {
      working.delete(kind);
    }
  }

  /** 목록에 넣는 곡 수만큼 만든다. 중간에 취소하면 만들던 곡까지만 남긴다. */
  const makeTracks = (p: Project, engine: Engine, count: number, custom: TrackPrompt[] | null) => {
    let i = 0;
    return async (j: Job) => {
      const g = deps.generators[engine];
      for (; i < count && j.state === 'running'; i++) {
        const item = custom?.[i] ?? p.prompts[p.nextPrompt] ?? plan(p, 1, p.nextPrompt)[0];
        j.step = `${item.name} (${i + 1}/${count})`;
        j.pct = (i / count) * 100;
        await addTrack(
          p,
          await g.generate(item, g.seconds),
          '.mp3',
          { name: item.name, source: engine, prompt: item.prompt, bpm: item.bpm, key: item.key },
          g.seconds,
        );
        if (!custom) {
          p.nextPrompt++;
          await store.saveProject(p);
        }
      }
    };
  };
  const usable = (p: Project) =>
    computeTimeline(p.tracks.filter((t) => t.status !== 'rejected' && !t.issues?.length).map((t) => t.duration)).total;
  /** 자동 작업. 돈이 들지 않는 엔진만 쓰고, 곡을 고르거나 공개하는 일은 하지 않는다. */
  async function autopilot() {
    if (active().length) return;
    const p = [...store.projects.values()].find((x) => x.auto);
    if (!p) return;
    if (usable(p) >= p.targetMinutes * 120) {
      p.auto = false;
      p.autoError = undefined;
      await store.saveProject(p);
      return;
    }
    if (deps.generators['ace-step'].costPerTrack !== 0) return;
    start(
      p,
      'generate',
      '자동 작업',
      async (j) => {
        try {
          const before = p.tracks.length;
          await makeTracks(p, 'ace-step', 1, null)(j);
          const made = p.tracks[before]; // 만들어졌어도 검사에 걸리면 실패로 센다. 안 그러면 못 쓸 곡을 끝없이 만든다.
          if (made?.issues?.length) throw new Error(`${made.name}: ${made.issues.join(', ')}`);
          fails.delete(p.id);
        } catch (e) {
          const n = (fails.get(p.id) ?? 0) + 1;
          fails.set(p.id, n);
          if (n >= 3) {
            p.auto = false;
            p.autoError = `세 번 실패해서 멈췄다: ${(e as Error).message}`;
            fails.delete(p.id);
            await store.saveProject(p);
          }
          throw e;
        }
      },
      true,
      true,
    );
  }
  const fails = new Map<string, number>();
  const timer = setInterval(() => {
    void drain('generate');
    void drain('render');
    void drain('upload');
    void autopilot().catch(console.error);
  }, deps.autoMs ?? 5000);
  timer.unref();

  const youtube = async (): Promise<ChannelReply> => {
    // 연결이 안 돼도 앱은 그대로 쓴다.
    try {
      return deps.channel ? { channel: await deps.channel() } : { error: '유튜브가 연결되지 않았어요.' };
    } catch (e) {
      return { error: (e as Error).message };
    }
  };
  async function api(req: IncomingMessage, url: URL): Promise<unknown> {
    const [, , kind, id, sub, subId] = url.pathname.split('/');
    const route = `${req.method} ${kind}${id ? '/:id' : ''}${sub ? `/${sub}` : ''}${subId ? '/:sub' : ''}`;

    if (route === 'GET state') {
      const month = new Date().toLocaleDateString('sv-SE').slice(0, 7);
      const suno = new Set(
        [...store.projects.values()]
          .flatMap((p) => p.tracks)
          .filter((t) => t.source === 'suno-paid' && t.acquiredAt.startsWith(month))
          .map((t) => t.sha256),
      ).size;
      return {
        why: WHY,
        tags: Object.entries(TAGS).map(([key, t]) => ({ key, label: t.label, group: t.group })),
        sources: SOURCES,
        references: store.references,
        profile: buildProfile(store.references),
        sunoThisMonth: suno,
        jobs: showJobs(),
        sounds: Object.entries(SOUNDS).map(([key, v]) => ({ key, label: v.label, about: v.about, bpm: v.bpm })),
        engines: Object.entries(deps.generators).map(([key, g]) => ({
          key,
          label: g.label,
          costPerTrack: g.costPerTrack,
        })),
        projects: [...store.projects.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(summary),
      } satisfies StudioState & Record<string, unknown>;
    }
    if (route === 'GET jobs')
      return { jobs: showJobs(), engineOn: (await deps.engineOn?.()) ?? null } satisfies JobsReply;
    if (route === 'GET youtube') return youtube();
    if (route === 'GET trends') {
      if (!deps.trends) throw bad('유튜브를 연결할 수 없어요.');
      return deps.trends().catch((e) => {
        throw new HttpError(502, (e as Error).message);
      });
    }
    if (route === 'POST youtube/:id' && id === 'login') {
      if (!deps.youtube) throw bad('유튜브를 연결할 수 없어요.');
      return {
        url: await deps.youtube.connect().catch((e) => {
          throw new HttpError(502, (e as Error).message);
        }),
      };
    }
    if (route === 'POST engine') {
      if (!deps.engine) throw bad('음악 엔진을 다룰 수 없어요');
      if ((await readJson(req)).on === true) {
        if (!(await deps.engineOn?.())) deps.engine.start();
        return { ok: true };
      }
      for (const p of store.projects.values())
        if (p.auto) {
          p.auto = false;
          await store.saveProject(p);
        }
      // 남은 곡은 취소하지 않는다. 다시 켜면 이어서 만든다.
      await deps.engine.stop();
      return { ok: true };
    }
    if (route === 'POST ideas') {
      const b = await readJson(req);
      return ask(text(b.feeling, 300, '느낌', 2), undefined, undefined, text(b.look ?? '', 200, '썸네일 분위기'));
    }
    if (route === 'DELETE jobs/:id') {
      const j = jobs.find((x) => x.id === id);
      if (!j || !['queued', 'running'].includes(j.state)) throw new HttpError(404, '멈출 작업이 없다');
      if (j.kind !== 'generate' && j.state === 'running')
        throw bad('영상을 만들거나 올리는 일은 중간에 멈출 수 없어요.');
      j.state = 'canceled';
      const p = store.projects.get(j.projectId);
      if (j.auto && p) {
        p.auto = false;
        await store.saveProject(p);
      }
      return { ok: true };
    }

    if (route === 'POST references') {
      const body = await readJson(req);
      const vid = typeof body.url === 'string' ? videoId(body.url) : null;
      if (!vid) throw bad('유튜브 영상 주소를 넣는다. 채널·재생목록 주소는 읽지 못한다.');
      if (store.references.some((r) => r.videoId === vid)) throw new HttpError(409, '이미 넣은 영상이다');
      const info = await deps.title(vid);
      const ref = {
        id: randomUUID(),
        url: `https://www.youtube.com/watch?v=${vid}`,
        videoId: vid,
        ...info,
        tags: guessTags(info.title),
      };
      store.references.push(ref);
      await store.saveReferences();
      return ref;
    }
    if (route === 'PATCH references/:id' || route === 'DELETE references/:id') {
      const ref = store.references.find((r) => r.id === id);
      if (!ref) throw new HttpError(404, '참고 영상이 없다');
      if (req.method === 'DELETE') store.references = store.references.filter((r) => r !== ref);
      else ref.tags = tagList((await readJson(req)).tags);
      await store.saveReferences();
      return { ok: true };
    }

    if (route === 'POST projects') {
      const b = await readJson(req);
      const own = b.direction === undefined ? undefined : direction(b.direction),
        said = own ? text(b.feeling, 300, '느낌', 2) : '';
      const theme = own ? '' : text(b.theme, 60, '주제', 2),
        tags = tagList(b.tags ?? []),
        sounds = soundList(b.sounds ?? ['cafe']),
        minutes = Number(b.targetMinutes);
      if (!Number.isInteger(minutes) || minutes < 60 || minutes > 180) throw bad('길이는 60~180분으로 정한다');
      const p: Project = {
        id: randomUUID(),
        createdAt: new Date().toISOString(),
        title: text(b.title, 60, '제목', 1),
        line: text(b.line ?? '', 200, '한 줄 소개'),
        theme,
        targetMinutes: minutes,
        tags,
        sounds,
        prompts: [],
        nextPrompt: 0,
        ...(own ? { direction: own, chat: [{ said, understood: text(b.understood ?? '', 300, '이해한 내용') }] } : {}),
        cover: null,
        tracks: [],
        humanNote: '',
        rendered: null,
      };
      const pitch = own && toPitch(b.pitch);
      if (pitch) p.titles = pitchTitles(p.title, pitch);
      if (own) {
        p.hooks = toHooks(b.hooks);
        p.look = text(b.look ?? '', 200, '썸네일 분위기');
        p.art = text(b.art ?? '', 700, '그림 장면');
      }
      p.prompts = plan(p, 2 * tracksNeeded(minutes, ASSUMED_TRACK_SECONDS, CROSSFADE), 0);
      await store.saveProject(p);
      return view(p);
    }

    if (kind !== 'projects' || !id) throw new HttpError(404, '없는 주소다');
    const p = store.projects.get(id);
    if (!p) throw new HttpError(404, '플리가 없다');
    if (req.method === 'GET' && !sub) return view(p);
    // 영상을 만드는 도중 곡 목록이 바뀌면 설명문의 시간이 어긋난다. 곡을 만드는 동안에는 고를 수 있다.
    const busy = () => {
      if (active().some((j) => j.kind !== 'generate' && j.projectId === p.id))
        throw new HttpError(409, '영상을 만들거나 올리는 중이에요. 끝난 뒤에 바꿔 주세요.');
    };
    busy();

    if (route === 'PATCH projects/:id') {
      const b = await readJson(req);
      const next = {
        ...(b.title === undefined ? {} : { title: text(b.title, 60, '제목', 1) }),
        ...(b.line === undefined ? {} : { line: text(b.line, 200, '한 줄 소개') }),
        ...(b.humanNote === undefined ? {} : { humanNote: text(b.humanNote, 2000, '작업 기록') }),
      };
      if (b.auto !== undefined) {
        p.auto = b.auto === true;
        p.autoError = undefined;
      }
      if (b.keep !== undefined) {
        p.keep = b.keep === true;
        if (p.keep) {
          p.auto = false;
          for (const j of active()) if (j.projectId === p.id && j.kind === 'generate') j.state = 'canceled';
        }
      }
      if (b.sounds !== undefined) {
        p.sounds = soundList(b.sounds);
        p.direction = undefined;
        p.prompts = [
          ...p.prompts.slice(0, p.nextPrompt),
          ...plan(p, 2 * tracksNeeded(p.targetMinutes, ASSUMED_TRACK_SECONDS, CROSSFADE), p.nextPrompt),
        ];
      }
      if (b.order !== undefined) {
        const order = b.order;
        if (
          !Array.isArray(order) ||
          new Set(order).size !== order.length ||
          order.some((t) => !p.tracks.some((x) => x.id === t))
        )
          throw bad('곡 순서가 맞지 않는다');
        // 순서를 보내는 사이 새로 생긴 곡은 맨 뒤에 둔다.
        const at = (t: Track) => {
          const i = order.indexOf(t.id);
          return i < 0 ? order.length : i;
        };
        p.tracks.sort((x, y) => at(x) - at(y));
        p.rendered = null;
      }
      if (b.titles !== undefined) {
        const o = (b.titles ?? {}) as Record<string, unknown>,
          one = (v: unknown, name: string) => text(v, 100, name, 1).replace(/[<>]/g, '');
        p.titles = { ko: one(o.ko, '한국어 제목'), en: one(o.en, '영어 제목') };
      } else if (next.title && p.titles)
        p.titles = {
          ko: p.titles.ko.replace(p.title, () => next.title!),
          en: p.titles.en.replace(p.title, () => next.title!),
        };
      Object.assign(p, next);
      await store.saveProject(p);
      return view(p);
    }
    if (route === 'POST projects/:id/refine') {
      const said = text((await readJson(req)).text, 300, '바꾸고 싶은 점', 2);
      const why = [...new Set(p.tracks.filter((t) => t.status === 'rejected').flatMap((t) => t.why ?? []))];
      const current = p.direction ?? {
        bpm: [86, 100],
        base: SOUNDS[p.sounds?.[0] ?? 'cafe'].base,
        leads: SOUNDS[p.sounds?.[0] ?? 'cafe'].leads,
        feels: SOUNDS[p.sounds?.[0] ?? 'cafe'].feels,
        names: [],
      };
      const idea = await ask(why.length ? `${said} (앞서 뺀 곡의 이유: ${why.join(', ')})` : said, current, p.id);
      p.direction = idea.direction;
      p.chat = [...(p.chat ?? []), { said, understood: idea.understood }].slice(-30);
      p.prompts = [
        ...p.prompts.slice(0, p.nextPrompt),
        ...plan(p, 2 * tracksNeeded(p.targetMinutes, ASSUMED_TRACK_SECONDS, CROSSFADE), p.nextPrompt),
      ];
      await store.saveProject(p);
      return view(p);
    }
    if (route === 'POST projects/:id/titles') {
      // 소리 방향은 그대로 두고 제목 문구만 새로 받는다.
      if (!p.direction) throw bad('느낌을 적어 만든 플리만 추천받을 수 있어요');
      const { pitch, hooks, art } = await ask(
        `소리는 그대로 두고 유튜브 제목 문구(pitch)만 새로 지어 줘. 플리 이름: ${p.title} 지금 문구: ${videoTitles(p).ko}`.slice(
          0,
          300,
        ),
        p.direction,
        p.id,
        p.look,
      );
      if (!pitch) throw new HttpError(502, '제목을 받지 못했어요. 다시 눌러 주세요.');
      p.titles = pitchTitles(p.title, pitch);
      if (hooks?.length) p.hooks = hooks;
      if (art) p.art = art;
      await store.saveProject(p);
      return view(p);
    }
    if (route === 'POST projects/:id/tracks') {
      const name = text(url.searchParams.get('name'), 200, '파일 이름', 1),
        ext = extname(name).toLowerCase(),
        source = url.searchParams.get('source') as Source;
      if (!AUDIO.has(ext)) throw bad('mp3, wav, flac, m4a만 넣을 수 있다');
      if (!SOURCES.includes(source)) throw bad('곡 출처를 고른다');
      await addTrack(p, await readBody(req, 200 << 20), ext, {
        name: name.slice(0, -ext.length).slice(0, 80) || '제목 없음',
        source,
        prompt: '',
      });
      return view(p);
    }
    if (route === 'PATCH projects/:id/tracks/:sub') {
      const t = p.tracks.find((x) => x.id === subId);
      if (!t) throw new HttpError(404, '곡이 없다');
      const b = await readJson(req);
      if (b.status !== undefined && !['candidate', 'accepted', 'rejected'].includes(b.status as string))
        throw bad('곡 상태가 맞지 않는다');
      if (b.source !== undefined && !SOURCES.includes(b.source as Source)) throw bad('곡 출처가 맞지 않는다');
      const next = {
        ...(b.name === undefined ? {} : { name: text(b.name, 80, '곡 이름', 1) }),
        ...(b.note === undefined ? {} : { note: text(b.note, 500, '메모') }),
        ...(b.why === undefined ? {} : { why: whyList(b.why) }),
        ...(b.status === undefined ? {} : { status: b.status as TrackStatus }),
        ...(b.source === undefined ? {} : { source: b.source as Source }),
      };
      if (next.status && next.status !== t.status) p.rendered = null;
      Object.assign(t, next);
      await store.saveProject(p);
      return view(p);
    }
    if (route === 'POST projects/:id/cover') {
      const scene = url.searchParams.get('scene') ?? undefined;
      if (scene && !/^[a-z]{1,20}$/.test(scene)) throw bad('모르는 장면이에요.');
      const body = await readBody(req, 30 << 20),
        ext = imageExt(body);
      if (!ext) throw bad('png, jpg, webp 이미지만 넣을 수 있다');
      const file = `cover${ext}`;
      await writeFile(join(store.dir(p.id), file), body);
      p.cover = file;
      p.scene = scene; // 직접 넣은 그림이면 비운다
      p.rendered = null;
      await store.saveProject(p);
      return view(p);
    }
    if (route === 'POST projects/:id/generate') {
      const b = await readJson(req),
        engine = b.engine as Engine,
        custom = b.items === undefined ? null : promptList(b.items),
        count = custom?.length ?? Number(b.count);
      if (!Object.hasOwn(deps.generators, engine)) throw bad('음악 엔진을 고른다');
      if (!Number.isInteger(count) || count < 1 || count > 60) throw bad('한 번에 1~60곡을 만든다');
      return {
        job: start(p, 'generate', `${count}곡`, makeTracks(p, engine, count, custom), false, engine === 'ace-step'),
      };
    }
    if (route === 'POST projects/:id/autopick') {
      // 검사를 통과한 후보를 목표 길이까지만 채운다. 사람이 이미 고르거나 뺀 곡은 그대로 둔다.
      for (const t of p.tracks)
        if (total(p) < p.targetMinutes * 60 && t.status === 'candidate' && !t.issues?.length) {
          t.status = 'accepted';
          p.rendered = null;
        }
      await store.saveProject(p);
      return view(p);
    }
    if (route === 'POST projects/:id/shortart') {
      const n = Number(url.searchParams.get('n')),
        body = await readBody(req, 20 << 20);
      if (![1, 2, 3].includes(n)) throw bad('쇼츠는 세 개까지다');
      if (imageExt(body) !== '.jpg') throw bad('JPG 그림만 넣을 수 있다');
      const kind = url.searchParams.has('feed') ? 'feed' : 'short';
      await writeFile(join(store.dir(p.id), `${kind}-art-${n}.jpg`), body);
      return { ok: true };
    }
    if (route === 'POST projects/:id/shorts') {
      const cover = p.cover,
        done = p.rendered;
      if (!cover || !done) throw bad('긴 영상을 먼저 만든다');
      const only = url.searchParams.has('feed') ? 'feed' : undefined;
      return {
        job: start(p, 'render', '쇼츠 만들기', async (j) => {
          const made = await deps.media.renderShorts(
            store.dir(p.id),
            cover,
            structuredClone(accepted(p)),
            (pct, step) => {
              j.pct = pct;
              j.step = step;
            },
            only,
          );
          if (!only) done.shorts = made.shorts;
          done.feeds = made.feeds;
          done.at = new Date().toISOString(); // 화면이 예전 영상을 계속 보여 주지 않게 한다
          await store.saveProject(p);
        }),
      };
    }
    if (route === 'POST projects/:id/upload') {
      const yt = deps.youtube,
        done = p.rendered;
      if (!yt) throw bad('유튜브를 연결할 수 없어요.');
      if (!done) throw bad('영상을 먼저 만들어 주세요.');
      const wrong = publishChecks(p, others(p)).find((c) => c.blocking && !c.ok);
      if (wrong) throw bad(wrong.fix);
      const items = uploadList((await readJson(req)).items, p),
        withLong = items[0].what === 'long';
      busy(); // 요청을 읽는 사이 다른 창에서 먼저 눌렀을 수 있다
      const send = ({ what, at, en = '' }: UploadItem) => {
        const n = UPLOADS.indexOf(what);
        return start(p, 'upload', n ? `쇼츠 ${n}` : '긴 영상', async (j) => {
          if (withLong && n && !p.uploads?.long) throw new Error('긴 영상이 올라가지 않아서 쇼츠도 멈췄어요.');
          // 번역을 못 받아도 영어로는 올린다.
          const words = await deps
            .translate?.(n ? { title: en, line: '' } : { title: videoTitles(p).en, line: p.line })
            .catch((e: Error) => console.error(`다른 언어 제목을 받지 못했다: ${e.message}`));
          const id = await yt.upload(
            join(store.dir(p.id), n ? `${what}.mp4` : done.playlist),
            n ? realYoutube.shortBody(p, n, en, at, words || {}) : realYoutube.videoBody(p, at, words || {}),
            (pct) => {
              j.pct = pct;
            },
          );
          // 표지를 넣다가 실패해도 영상이 또 올라가지 않게 먼저 적어 둔다.
          p.uploads = { ...p.uploads, [what]: id };
          await store.saveProject(p);
          if (!n && p.cover)
            await yt.setThumbnail(id, join(store.dir(p.id), p.cover)).catch((e) => {
              throw new Error(`영상은 올렸는데 표지를 넣지 못했어요. ${(e as Error).message}`);
            });
        });
      };
      return { jobs: items.map(send) };
    }
    if (route === 'POST projects/:id/render') {
      const cover = p.cover;
      if (!accepted(p).length) throw bad('채택한 곡이 없다');
      if (!cover) throw bad('표지를 먼저 올린다');
      return {
        job: start(p, 'render', '영상 만들기', async (j) => {
          const tracks = structuredClone(accepted(p));
          const r = await deps.media.render(store.dir(p.id), cover, tracks, (pct, step) => {
            j.pct = pct;
            j.step = step;
          });
          p.rendered = { ...r, at: new Date().toISOString() };
          await store.saveProject(p);
        }),
      };
    }
    throw new HttpError(404, '없는 주소다');
  }

  return createServer(async (req, res) => {
    try {
      // 다른 웹사이트가 이 PC의 스튜디오를 조작하지 못하게 한다(DNS 리바인딩, 교차 출처 요청).
      const host = req.headers.host ?? '';
      if (!/^(127\.0\.0\.1|localhost):\d+$/.test(host)) throw new HttpError(403, '로컬 주소로만 연다');
      if (req.method !== 'GET' && req.headers.origin !== `http://${host}`)
        throw new HttpError(403, '스튜디오 화면에서만 바꿀 수 있다');
      const url = new URL(req.url ?? '/', `http://${host}`);
      const file =
        /^\/files\/([0-9a-f-]{36})\/((?:track-[0-9a-f-]{36}|cover|playlist|(?:short|feed)-(?:art-)?\d)\.[a-z0-9]{3,4})$/.exec(
          url.pathname,
        );
      const exported = /^\/files\/([0-9a-f-]{36})\/(description\.txt|rights\.csv)$/.exec(url.pathname);
      if (url.pathname.startsWith('/api/')) {
        const out = await api(req, url);
        res
          .writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
          .end(JSON.stringify(out));
      } else if (file && store.projects.has(file[1])) await sendFile(req, res, join(store.dir(file[1]), file[2]));
      else if (exported && store.projects.has(exported[1])) {
        const p = store.projects.get(exported[1])!,
          csv = exported[2] === 'rights.csv';
        res
          .writeHead(200, {
            'content-type': `text/${csv ? 'csv' : 'plain'}; charset=utf-8`,
            'content-disposition': `attachment; filename="${exported[2]}"`,
          })
          .end(csv ? buildRightsCsv(p) : `${p.title}\n\n${buildDescription(p)}\n`);
      } else {
        const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
        if (
          name !== 'index.html' &&
          !/^assets\/[\w-]+\.(js|css)$/.test(name) &&
          !/^art\/[a-z-]+\.(png|jpg|webp)$/.test(name)
        )
          throw new HttpError(404, '없는 주소다');
        await sendFile(req, res, join(WEB, name));
      }
    } catch (e) {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      const known = e instanceof HttpError;
      if (!known) console.error(e);
      if (!req.readableEnded) {
        req.resume();
        await new Promise((ok) => {
          req.once('end', ok);
          req.once('close', ok);
          setTimeout(ok, 30_000).unref();
        });
      }
      res
        .writeHead(known ? e.status : 500, { 'content-type': 'application/json; charset=utf-8', connection: 'close' })
        .end(JSON.stringify({ error: known ? e.message : '서버 오류다. 실행 창의 로그를 본다.' }));
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4321);
  const store = await new Store(process.env.LOFI_DATA || join(ROOT, 'data')).load();
  createApp(store).listen(port, '127.0.0.1', () => console.log(`lofi-factory: http://127.0.0.1:${port}`));
}
