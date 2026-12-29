import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { constants, setPriority } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import {
  analyzeArgs,
  bassArgs,
  mixArgs,
  parseAnalysis,
  playlistArgs,
  rmsArgs,
  shortArgs,
  shortFrameArgs,
  shortMotion,
} from './domain/ffmpeg-args.ts';
import { findBeat, parseRmsLog, pickHighlight } from './domain/highlight.ts';
import { audibleSeconds } from './domain/quality.ts';
import { computeTimeline, CROSSFADE } from './domain/timeline.ts';
import type { Track } from './domain/types.ts';

const ffmpeg = process.env.FFMPEG_PATH || (createRequire(import.meta.url)('ffmpeg-static') as string);

function run(cwd: string, args: string[], onTime?: (sec: number) => void): Promise<{ stdout: string; stderr: string }> {
  return new Promise((ok, fail) => {
    const p = spawn(ffmpeg, args, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    // 게임이나 다른 일을 하는 동안 덜 버벅이게 남는 CPU만 쓴다.
    try {
      if (p.pid) setPriority(p.pid, constants.priority.PRIORITY_BELOW_NORMAL);
    } catch {
      /* 못 낮춰도 만드는 데는 문제없다 */
    }
    let stdout = '',
      stderr = '';
    p.stdout.on('data', (d) => {
      stdout += d;
    });
    p.stderr.on('data', (d) => {
      const s = String(d);
      stderr = (stderr + s).slice(-200_000);
      const t = [...s.matchAll(/time=(\d+):(\d+):([\d.]+)/g)].at(-1);
      if (t && onTime) onTime(+t[1] * 3600 + +t[2] * 60 + +t[3]);
    });
    p.on('error', fail);
    p.on('close', (code) =>
      code === 0
        ? ok({ stdout, stderr })
        : fail(new Error(`ffmpeg 실패(${code}): ${stderr.trim().split('\n').slice(-3).join(' ').slice(0, 300)}`)),
    );
  });
}

export async function analyze(dir: string, file: string) {
  const [log, rms] = await Promise.all([run(dir, analyzeArgs(file)), run(dir, rmsArgs(file))]);
  const { duration, lufs } = parseAnalysis(log.stderr),
    levels = parseRmsLog(rms.stdout);
  return { duration: audibleSeconds(levels, duration), lufs, rms: levels };
}

export async function render(
  dir: string,
  cover: string,
  tracks: Track[],
  progress: (pct: number, step: string) => void,
) {
  const { total } = computeTimeline(tracks.map((t) => t.duration));
  progress(0, '곡 이어 붙이는 중');
  await run(dir, mixArgs(tracks, CROSSFADE, 'mix.m4a'), (s) =>
    progress(Math.min(50, (s / total) * 50), '곡 이어 붙이는 중'),
  );
  await run(dir, playlistArgs(cover, 'mix.m4a', total, 'playlist.mp4'), (s) =>
    progress(Math.min(90, 50 + (s / total) * 40), '긴 영상 만드는 중'),
  );
  return { playlist: 'playlist.mp4', shorts: await renderShorts(dir, cover, tracks, progress), seconds: total };
}

/** 쇼츠마다 따로 그린 세로 그림(short-art-1.jpg)을 쓴다. 없으면 표지를 세로 화면에 맞춘다. */
export async function renderShorts(
  dir: string,
  cover: string,
  tracks: Track[],
  progress: (pct: number, step: string) => void,
) {
  const shorts: string[] = [];
  let plain = false;
  for (const [i, t] of tracks.slice(0, 3).entries()) {
    progress(90 + i * 3, '쇼츠 만드는 중');
    const clip = Math.min(30, Math.floor(t.duration));
    const start = pickHighlight(parseRmsLog((await run(dir, rmsArgs(t.file))).stdout), clip, 10);
    const art = `short-art-${i + 1}.jpg`,
      own = existsSync(join(dir, art));
    if (!own && !plain) {
      await run(dir, shortFrameArgs(cover, 'short-frame.png'));
      plain = true;
    }
    const beat = findBeat(parseRmsLog((await run(dir, bassArgs(t.file, start, clip))).stdout), t.bpm);
    await run(
      dir,
      shortArgs(own ? art : 'short-frame.png', t.file, start, clip, `short-${i + 1}.mp4`, shortMotion(beat, clip)),
    );
    shorts.push(`short-${i + 1}.mp4`);
  }
  return shorts;
}
