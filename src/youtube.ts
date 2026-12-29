import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { open, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { buildDescription } from './domain/timeline.ts';
import { videoTitles } from './domain/title.ts';
import type { Project } from './domain/types.ts';

// 키와 로그인 정보는 저장소 밖에 둔다.
const DIR = join(homedir(), '.zzenddo'),
  CLIENT = join(DIR, 'youtube-client.json'),
  TOKEN = join(DIR, 'youtube-token.json');
const SCOPES = [
  'https://www.googleapis.com/auth/youtube.force-ssl',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
];
const CHUNK = 8 << 20; // 256KB의 배수여야 한다

const client = async (): Promise<{ client_id: string; client_secret: string }> =>
  JSON.parse(await readFile(CLIENT, 'utf8')).installed;

async function token(body: Record<string, string>): Promise<Record<string, string>> {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams(body),
    signal: AbortSignal.timeout(20_000),
  });
  const j = (await r.json()) as Record<string, string>;
  if (!r.ok)
    throw new Error(
      j.error === 'invalid_grant'
        ? '로그인이 만료됐어요. login을 다시 실행해 주세요.'
        : `구글 로그인 오류: ${j.error} ${j.error_description ?? ''}`,
    );
  return j;
}

/** 이 PC에서만 열리는 주소로 로그인 결과를 받는다. */
export async function login(show: (url: string) => void, email?: string, waitMs = 9 * 60_000): Promise<void> {
  const { client_id, client_secret } = await client();
  const verifier = randomBytes(48).toString('base64url'),
    state = randomBytes(24).toString('base64url');
  const server = createServer();
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const redirect_uri = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try {
    const code = await new Promise<string>((ok, fail) => {
      const timer = setTimeout(() => fail(new Error('시간 안에 로그인하지 않았어요.')), waitMs);
      server.on('request', (req, res) => {
        const q = new URL(req.url ?? '/', redirect_uri).searchParams;
        if (q.get('state') !== state) {
          res.writeHead(404).end();
          return;
        }
        const got = q.get('code');
        res
          .writeHead(200, { 'content-type': 'text/html; charset=utf-8', connection: 'close' })
          .end(`<h1>${got ? '연결됐어요! 이 창은 닫아도 돼요.' : '허용하지 않아서 연결하지 못했어요.'}</h1>`);
        clearTimeout(timer);
        if (got) ok(got);
        else fail(new Error(`로그인하지 못했어요: ${q.get('error')}`));
      });
      show(
        `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id, redirect_uri, response_type: 'code', scope: SCOPES.join(' '), state, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent', ...(email ? { login_hint: email } : {}) })}`,
      );
    });
    const t = await token({
      client_id,
      client_secret,
      code,
      code_verifier: verifier,
      grant_type: 'authorization_code',
      redirect_uri,
    });
    const missing = SCOPES.filter((s) => !(t.scope ?? '').split(' ').includes(s));
    if (missing.length) throw new Error('권한 체크가 빠졌어요. 다시 로그인하면서 모두 체크해 주세요.');
    await writeFile(TOKEN, JSON.stringify({ refresh_token: t.refresh_token }), { mode: 0o600 });
  } finally {
    server.close();
  }
}

let cached: { value: string; until: number } | null = null;
let asking: Promise<string> | null = null;
/** 여러 요청이 한꺼번에 와도 로그인 갱신은 한 번만 한다. */
const access = () =>
  cached && Date.now() < cached.until
    ? Promise.resolve(cached.value)
    : (asking ??= renew().finally(() => {
        asking = null;
      }));
async function renew(): Promise<string> {
  const { refresh_token } = JSON.parse(
    await readFile(TOKEN, 'utf8').catch(() => {
      throw new Error('먼저 login을 실행해 주세요.');
    }),
  );
  const t = await token({ ...(await client()), refresh_token, grant_type: 'refresh_token' });
  cached = { value: t.access_token, until: Date.now() + (Number(t.expires_in) - 120) * 1000 };
  return cached.value;
}

export async function call(url: string, init: RequestInit = {}): Promise<Response> {
  const r = await fetch(url, {
    ...init,
    headers: { ...(init.headers as Record<string, string>), authorization: `Bearer ${await access()}` },
    signal: AbortSignal.timeout(120_000),
  });
  if (!r.ok && r.status !== 308) {
    const e = (
      (await r.json().catch(() => null)) as { error?: { message?: string; errors?: { reason?: string }[] } } | null
    )?.error;
    throw Object.assign(new Error(`유튜브 오류 ${r.status}: ${e?.errors?.[0]?.reason ?? ''} ${e?.message ?? ''}`), {
      status: r.status,
    });
  }
  return r;
}
export const get = async (path: string, q: Record<string, string>) =>
  (await call(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams(q)}`)).json() as Promise<any>;

/** '2027-01-03 22:00' 같은 한국 시간을 유튜브 예약 시각으로 바꾼다. */
export function publishTime(text: string, now = Date.now()): string {
  const m = /^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d)$/.exec(text.trim()),
    at = m ? Date.parse(`${m[1]}T${m[2]}:00+09:00`) : NaN;
  if (!m || Number.isNaN(at) || new Date(at + 9 * 3600_000).toISOString().slice(0, 16) !== `${m[1]}T${m[2]}`)
    throw new Error('예약 시간은 "2027-01-03 22:00"처럼 한국 시간으로 적어 주세요.');
  if (at < now + 30 * 60_000) throw new Error('예약 시간은 지금부터 30분 뒤보다 늦어야 해요.');
  return new Date(at).toISOString();
}

/** 언제나 비공개로 올린다. 사람이 시간을 정했을 때만 그때 공개되게 예약한다. */
export function videoBody(p: Project, publishAt?: string) {
  const genre = (p.direction?.base ?? 'jazzhop').split(',')[0].trim(),
    titles = videoTitles(p),
    description = buildDescription(p);
  return {
    snippet: {
      title: titles.en,
      description,
      categoryId: '10',
      defaultLanguage: 'en',
      tags: [
        ...new Set([
          'lofi',
          'jazzhop',
          'lofi jazz',
          genre,
          'study music',
          'work music',
          'chill beats',
          'instrumental',
          'playlist',
        ]),
      ],
    },
    // 유튜브를 한국어로 쓰는 사람에게는 한국어 제목이 보인다.
    localizations: { en: { title: titles.en, description }, ko: { title: titles.ko, description } },
    status: {
      privacyStatus: 'private',
      selfDeclaredMadeForKids: false,
      containsSyntheticMedia: true,
      ...(publishAt && { publishAt }),
    },
  };
}

/** 끊기면 유튜브가 받은 곳부터 이어서 올린다. */
export async function upload(
  file: string,
  body: { status?: { publishAt?: string } },
  progress: (pct: number) => void = () => {},
): Promise<string> {
  const f = await open(file);
  try {
    const { size } = await f.stat();
    const start = await call(
      `https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status,localizations&notifySubscribers=${!!body.status?.publishAt}`,
      {
        method: 'POST',
        body: JSON.stringify(body),
        headers: {
          'content-type': 'application/json; charset=UTF-8',
          'x-upload-content-length': String(size),
          'x-upload-content-type': 'video/mp4',
        },
      },
    );
    const session = start.headers.get('location');
    if (!session) throw new Error('유튜브가 업로드 주소를 주지 않았어요.');
    let at = 0,
      ask = false;
    for (let tries = 0; ;) {
      try {
        const chunk = ask ? Buffer.alloc(0) : Buffer.alloc(Math.min(CHUNK, size - at));
        if (!ask) await f.read(chunk, 0, chunk.length, at);
        const r = await call(session, {
          method: 'PUT',
          body: chunk,
          headers: { 'content-range': ask ? `bytes */${size}` : `bytes ${at}-${at + chunk.length - 1}/${size}` },
        });
        if (r.status !== 308) {
          progress(100);
          return ((await r.json()) as { id: string }).id;
        }
        const range = /-(\d+)$/.exec(r.headers.get('range') ?? '');
        at = range ? +range[1] + 1 : 0;
        ask = false;
        tries = 0;
        progress(Math.floor((at / size) * 100));
      } catch (e) {
        const status = (e as { status?: number }).status;
        if ((status && status < 500) || ++tries > 5) throw e;
        ask = true;
        await new Promise((ok) => setTimeout(ok, 1000 * 2 ** tries));
      }
    }
  } finally {
    await f.close();
  }
}

export async function setThumbnail(id: string, file: string): Promise<void> {
  await call(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${id}`, {
    method: 'POST',
    body: await readFile(file),
    headers: { 'content-type': file.endsWith('.png') ? 'image/png' : 'image/jpeg' },
  });
}
