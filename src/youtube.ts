import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { open, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { LANGS, PHRASES, type Translations } from './domain/languages.ts';
import { accepted, AI, buildDescription } from './domain/timeline.ts';
import { videoTags, videoTitles } from './domain/title.ts';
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
        ? '유튜브 연결이 만료됐어요. 다시 연결해 주세요.'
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
    cached = null;
  } finally {
    server.close();
  }
}

let connecting: Promise<string> | null = null;
/** 로그인할 주소를 돌려주고, 결과는 뒤에서 기다린다. 여러 번 눌러도 기다리는 로그인은 하나다. */
export const connect = () =>
  (connecting ??= new Promise<string>((ok, fail) => {
    login(ok)
      .catch((e) => {
        console.error(e.message);
        fail(e);
      })
      .finally(() => {
        connecting = null;
      });
  }));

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
      throw new Error('유튜브를 먼저 연결해 주세요.');
    }),
  );
  const t = await token({ ...(await client()), refresh_token, grant_type: 'refresh_token' });
  cached = { value: t.access_token, until: Date.now() + (Number(t.expires_in) - 120) * 1000 };
  return cached.value;
}

const LIMITS: Record<string, string> = {
  uploadLimitExceeded: '유튜브의 하루 업로드 한도를 채웠어요. 내일 다시 올려 주세요.',
  quotaExceeded: '오늘 유튜브에 물어볼 수 있는 횟수를 다 썼어요. 내일 다시 해 주세요.',
};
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
    const reason = e?.errors?.[0]?.reason ?? '';
    throw Object.assign(new Error(LIMITS[reason] ?? `유튜브 오류 ${r.status}: ${reason} ${e?.message ?? ''}`), {
      status: r.status,
    });
  }
  return r;
}
export const get = async (path: string, q: Record<string, string>) =>
  (await call(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams(q)}`)).json() as Promise<any>;

/** 예약 시각을 확인한다. 올리는 데 걸리는 시간이 있어서 30분은 남아 있어야 한다. */
export function publishTime(text: string, now = Date.now()): string {
  const at = /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(text) ? Date.parse(text) : NaN;
  if (Number.isNaN(at)) throw new Error('예약 시간이 맞지 않아요.');
  if (at < now + 30 * 60_000) throw new Error('예약 시간은 지금부터 30분 뒤보다 늦어야 해요.');
  return new Date(at).toISOString();
}

interface Texts {
  title: string;
  description: string;
}
/** 언제나 비공개로 올린다. 사람이 시간을 정했을 때만 그때 공개되게 예약한다. */
const body = (en: Texts, more: Record<string, Texts>, tags: string[], publishAt?: string) => ({
  // 연주곡이어도 동영상 언어를 비워 두면 유튜브 스튜디오가 번역을 0개로 센다.
  snippet: { ...en, categoryId: '10', defaultLanguage: 'en', defaultAudioLanguage: 'en', tags },
  // 보는 사람이 유튜브에서 쓰는 언어의 제목과 설명이 보인다.
  localizations: { ...more, en } as Record<string, Texts>,
  status: {
    privacyStatus: 'private',
    selfDeclaredMadeForKids: false,
    containsSyntheticMedia: true,
    ...(publishAt && { publishAt }),
  },
});
export type VideoBody = ReturnType<typeof body>;

/** 번역한 언어마다 제목과 설명을 만든다. 한국어는 올리지 않는다. */
const inLanguages = (words: Translations, description: (lang: (typeof LANGS)[number], line: string) => string) =>
  Object.fromEntries(
    LANGS.flatMap((lang) => {
      const w = words[lang];
      return w ? [[lang, { title: w.title, description: description(lang, w.line) }]] : [];
    }),
  );

export function videoBody(p: Project, publishAt?: string, words: Translations = {}): VideoBody {
  return body(
    { title: videoTitles(p).en, description: buildDescription(p) },
    inLanguages(words, (lang, line) => buildDescription(p, lang, line || p.line)),
    videoTags(p),
    publishAt,
  );
}
/** 쇼츠 n번은 고른 곡 가운데 n번째 곡이다. 긴 영상이 올라가 있으면 주소를 함께 적는다. */
export function shortBody(
  p: Project,
  n: number,
  title: string,
  publishAt?: string,
  words: Translations = {},
): VideoBody {
  const song = accepted(p)[n - 1]?.name ?? p.title,
    ai = accepted(p).some((t) => AI.has(t.source)),
    link = p.uploads?.long && `https://youtu.be/${p.uploads.long}`;
  const lines = (...all: (string | false | undefined)[]) => all.filter((x) => typeof x === 'string').join('\n');
  const about = (lang: keyof typeof PHRASES, first: string) => {
    const { full, drop, made } = PHRASES[lang];
    return lines(first, link && `${full}: ${link}`, '', drop, ai && made);
  };
  return body(
    { title, description: about('en', `"${song}" from ${p.title}`) },
    inLanguages(words, (lang) => about(lang, `"${song}" · ${p.title}`)),
    ['lofi shorts', ...videoTags(p)],
    publishAt,
  );
}

/** 끊기면 유튜브가 받은 곳부터 이어서 올린다. */
export async function upload(
  file: string,
  body: VideoBody,
  progress: (pct: number) => void = () => {},
): Promise<string> {
  const f = await open(file);
  try {
    const { size } = await f.stat();
    const start = await call(
      `https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status,localizations&notifySubscribers=${!!body.status.publishAt}`,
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
