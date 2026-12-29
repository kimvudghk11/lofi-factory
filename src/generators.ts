import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { TrackPrompt } from './domain/types.ts';

export interface Generator {
  label: string;
  costPerTrack: number;
  seconds: number;
  generate(item: TrackPrompt, seconds: number): Promise<Buffer>;
}

async function stabilityKey(): Promise<string> {
  const key =
    process.env.STABILITY_API_KEY?.trim() ||
    (await readFile(join(homedir(), '.zzenddo', 'stability.key'), 'utf8').catch(() => '')).trim();
  if (!/^sk-[A-Za-z0-9]+$/.test(key)) throw new Error('Stability 키가 없다. STABILITY_API_KEY를 설정한다.');
  return key;
}

/** 유료. 재시도하지 않는다: 응답을 못 받아도 크레딧은 빠졌을 수 있다. */
const stableAudio: Generator = {
  label: 'Stable Audio 2.5',
  costPerTrack: 0.08,
  seconds: 180,
  async generate({ prompt }, seconds) {
    const form = new FormData();
    for (const [k, v] of Object.entries({
      prompt,
      duration: String(seconds),
      model: 'stable-audio-2.5',
      output_format: 'mp3',
    }))
      form.append(k, v);
    const r = await fetch('https://api.stability.ai/v2beta/audio/stable-audio-2/text-to-audio', {
      method: 'POST',
      headers: { authorization: `Bearer ${await stabilityKey()}`, accept: 'audio/*' },
      body: form,
      signal: AbortSignal.timeout(180_000),
    });
    const body = Buffer.from(await r.arrayBuffer());
    if (!r.ok) throw new Error(`Stable Audio ${r.status}: ${body.toString('utf8').slice(0, 200)}`);
    return body;
  },
};

/** 이 PC에서 도는 오픈소스 엔진(ACE-Step 1.5 REST API). 주소는 로컬로 고정한다. */
export function aceStep(base = 'http://127.0.0.1:8001', pollMs = 3000, timeoutMs = 30 * 60_000): Generator {
  const post = async (path: string, body: unknown) => {
    const r = await fetch(base + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    }).catch(() => {
      throw new Error('ACE-Step이 켜져 있지 않다. lofi-factory 폴더에서 npm run engine을 실행한다.');
    });
    if (!r.ok) throw new Error(`ACE-Step ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return ((await r.json()) as { data: any }).data;
  };
  return {
    label: 'ACE-Step 1.5',
    costPerTrack: 0,
    seconds: 180,
    async generate({ prompt, bpm, key }, seconds) {
      const { task_id } = await post('/release_task', {
        prompt,
        lyrics: '[Instrumental]',
        audio_duration: seconds,
        audio_format: 'mp3',
        batch_size: 1,
        bpm,
        key_scale: key,
        time_signature: '4',
      });
      const until = Date.now() + timeoutMs;
      while (Date.now() < until) {
        const [job] = await post('/query_result', { task_id_list: [task_id] });
        if (job?.status === 2) throw new Error('ACE-Step이 곡 생성에 실패했다. ACE-Step 창의 로그를 본다.');
        if (job?.status === 1) {
          const path = JSON.parse(job.result)[0]?.file;
          if (typeof path !== 'string' || !path.startsWith('/v1/audio?'))
            throw new Error('ACE-Step 응답에 음악 파일이 없다');
          const r = await fetch(base + path, { signal: AbortSignal.timeout(60_000) });
          if (!r.ok) throw new Error(`ACE-Step 파일 받기 실패 ${r.status}`);
          return Buffer.from(await r.arrayBuffer());
        }
        await new Promise((ok) => setTimeout(ok, pollMs));
      }
      throw new Error('ACE-Step이 30분 안에 곡을 끝내지 못했다');
    },
  };
}

export type Engine = 'ace-step' | 'stable-audio';
export const generators: Record<Engine, Generator> = { 'ace-step': aceStep(), 'stable-audio': stableAudio };
