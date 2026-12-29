import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { analyzeArgs, mixArgs, parseAnalysis, playlistArgs, rmsArgs, shortArgs, shortFrameArgs } from './domain/ffmpeg-args.ts';
import { parseRmsLog, pickHighlight } from './domain/highlight.ts';
import { audibleSeconds } from './domain/quality.ts';
import { computeTimeline, CROSSFADE } from './domain/timeline.ts';
import type { Track } from './domain/types.ts';

const ffmpeg = process.env.FFMPEG_PATH || (createRequire(import.meta.url)('ffmpeg-static') as string);

function run(cwd: string, args: string[], onTime?: (sec: number) => void): Promise<{ stdout: string; stderr: string }> {
  return new Promise((ok, fail) => {
    const p = spawn(ffmpeg, args, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    p.stdout.on('data', (d) => { stdout += d; });
    p.stderr.on('data', (d) => {
      const s = String(d);
      stderr = (stderr + s).slice(-200_000);
      const t = [...s.matchAll(/time=(\d+):(\d+):([\d.]+)/g)].at(-1);
      if (t && onTime) onTime(+t[1] * 3600 + +t[2] * 60 + +t[3]);
    });
    p.on('error', fail);
    p.on('close', (code) => code === 0 ? ok({ stdout, stderr }) : fail(new Error(`ffmpeg 실패(${code}): ${stderr.trim().split('\n').slice(-3).join(' ').slice(0, 300)}`)));
  });
}

export async function analyze(dir: string, file: string) {
  const [log, rms] = await Promise.all([run(dir, analyzeArgs(file)), run(dir, rmsArgs(file))]);
  const { duration, lufs } = parseAnalysis(log.stderr), levels = parseRmsLog(rms.stdout);
  return { duration: audibleSeconds(levels, duration), lufs, rms: levels };
}

export async function render(dir: string, cover: string, tracks: Track[], progress: (pct: number, step: string) => void) {
  const { total } = computeTimeline(tracks.map((t) => t.duration));
  progress(0, '곡 이어 붙이는 중');
  await run(dir, mixArgs(tracks, CROSSFADE, 'mix.m4a'), (s) => progress(Math.min(50, (s / total) * 50), '곡 이어 붙이는 중'));
  await run(dir, playlistArgs(cover, 'mix.m4a', total, 'playlist.mp4'), (s) => progress(Math.min(90, 50 + (s / total) * 40), '긴 영상 만드는 중'));
  const shorts: string[] = [];
  await run(dir, shortFrameArgs(cover, 'short-frame.png'));
  for (const [i, t] of tracks.slice(0, 3).entries()) {
    progress(90 + i * 3, '쇼츠 만드는 중');
    const clip = Math.min(30, Math.floor(t.duration));
    const start = pickHighlight(parseRmsLog((await run(dir, rmsArgs(t.file))).stdout), clip, 10);
    await run(dir, shortArgs('short-frame.png', t.file, start, clip, `short-${i + 1}.mp4`));
    shorts.push(`short-${i + 1}.mp4`);
  }
  return { playlist: 'playlist.mp4', shorts, seconds: total };
}
