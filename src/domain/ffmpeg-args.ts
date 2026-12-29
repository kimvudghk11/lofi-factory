/** 모두 인자 배열이고 셸을 거치지 않는다. 파일 이름은 프로젝트 폴더 기준 상대 경로다(윈도 명령줄 길이 한도 때문). */
const TARGET_LUFS = -16;

/** 곡마다 음량이 달라 튀는 것을 막는다. 12dB 넘게는 올리거나 내리지 않는다. */
export const gainFor = (lufs: number) => Math.max(-12, Math.min(12, TARGET_LUFS - lufs));

export const analyzeArgs = (file: string) => [
  '-hide_banner',
  '-i',
  file,
  '-map',
  '0:a:0',
  '-af',
  'ebur128',
  '-f',
  'null',
  '-',
];

/** 헤더의 길이는 VBR mp3에서 틀릴 수 있어 끝까지 디코딩한 time= 값을 쓴다. */
export function parseAnalysis(log: string): { duration: number; lufs: number } {
  const time = [...log.matchAll(/time=(\d+):(\d+):([\d.]+)/g)].at(-1);
  const lufs = [...log.matchAll(/\bI:\s+(-?[\d.]+) LUFS/g)].at(-1);
  if (!time || !lufs) throw new Error('소리를 읽을 수 없는 파일이다');
  return { duration: +time[1] * 3600 + +time[2] * 60 + +time[3], lufs: +lufs[1] };
}

export function mixArgs(
  tracks: { file: string; lufs: number; duration: number }[],
  crossfade: number,
  out: string,
): string[] {
  const parts = tracks.map(
    (t, i) =>
      `[${i}:a:0]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=end=${t.duration.toFixed(2)},volume=${gainFor(t.lufs).toFixed(2)}dB[n${i}]`,
  );
  let prev = 'n0';
  for (let i = 1; i < tracks.length; i++) {
    parts.push(`[${prev}][n${i}]acrossfade=d=${crossfade}:c1=tri:c2=tri[x${i}]`);
    prev = `x${i}`;
  }
  // AAC로 바꾸면 최대 음량이 1dB쯤 되오른다. -2dB에서 막아야 결과가 -1dB 안에 든다.
  parts.push(`[${prev}]alimiter=limit=0.79:level=false[out]`);
  return [
    '-y',
    '-hide_banner',
    ...tracks.flatMap((t) => ['-i', t.file]),
    '-filter_complex',
    parts.join(';'),
    '-map',
    '[out]',
    '-c:a',
    'aac',
    '-aac_coder',
    'fast',
    '-b:a',
    '192k',
    out,
  ];
}

/** 정지 화면이라 2fps면 충분하다. 길이를 직접 줘서 -shortest가 그림을 몇 초 더 붙이는 것을 막는다. */
export const playlistArgs = (cover: string, audio: string, seconds: number, out: string) => [
  '-y',
  '-hide_banner',
  '-loop',
  '1',
  '-framerate',
  '2',
  '-i',
  cover,
  '-i',
  audio,
  '-vf',
  'scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,format=yuv420p',
  '-map',
  '0:v:0',
  '-map',
  '1:a:0',
  '-c:v',
  'libx264',
  '-preset',
  'veryfast',
  '-tune',
  'stillimage',
  '-r',
  '2',
  '-c:a',
  'copy',
  '-t',
  seconds.toFixed(2),
  '-movflags',
  '+faststart',
  out,
];

/** 세로 화면 그림을 한 장만 만든다. 영상 프레임마다 흐림 효과를 다시 계산하면 30초 쇼츠에 40초가 걸렸다. */
export const shortFrameArgs = (cover: string, out: string) => [
  '-y',
  '-hide_banner',
  '-i',
  cover,
  '-filter_complex',
  '[0:v]split[a][b];[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=20:2[bg];' +
    '[b]scale=1080:1920:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2[v]',
  '-map',
  '[v]',
  '-frames:v',
  '1',
  '-update',
  '1',
  out,
];

/** 30fps 프레임마다 저음 크기를 잰다. 킥 드럼에 맞춰 화면을 움직이는 데 쓴다. */
export const bassArgs = (audio: string, start: number, clip: number) => [
  '-hide_banner',
  '-nostats',
  '-ss',
  String(start),
  '-t',
  String(clip),
  '-i',
  audio,
  '-map',
  '0:a:0',
  '-af',
  'aresample=44100,lowpass=f=140,asetnsamples=1470,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-',
  '-f',
  'null',
  '-',
];

/** 멈춘 그림은 피드에서 바로 넘어간다. 첫 순간에 확 다가왔다가, 박자마다 고개를 끄덕이듯 움직이고, 천천히 가까워진다. */
export const shortMotion = (beat: { period: number; phase: number }, clip: number) => {
  const p = beat.period.toFixed(3),
    t = `(on+${(beat.period - beat.phase).toFixed(3)})`;
  return (
    'scale=2160:3840,zoompan=d=1:fps=30:s=1080x1920:' +
    `z='1.04+0.06*exp(-on/5)+0.05*on/${clip * 30}+0.025*exp(-mod(${t},${p})/4)':` +
    `x='iw/2-iw/zoom/2+18*sin(PI*${t}/${p})':y='ih*0.55-ih/zoom*0.55'`
  );
};

export const shortArgs = (frame: string, audio: string, start: number, clip: number, out: string, motion: string) => [
  '-y',
  '-hide_banner',
  '-loop',
  '1',
  '-framerate',
  '30',
  '-i',
  frame,
  '-ss',
  String(start),
  '-t',
  String(clip),
  '-i',
  audio,
  '-vf',
  `${motion},format=yuv420p`,
  '-af',
  `afade=t=in:d=0.05,afade=t=out:st=${clip - 2}:d=2`,
  '-map',
  '0:v:0',
  '-map',
  '1:a:0',
  '-c:v',
  'libx264',
  '-preset',
  'veryfast',
  '-crf',
  '20',
  '-threads',
  '4',
  '-c:a',
  'aac',
  '-b:a',
  '192k',
  '-t',
  String(clip),
  '-movflags',
  '+faststart',
  out,
];

export const rmsArgs = (audio: string) => [
  '-hide_banner',
  '-nostats',
  '-i',
  audio,
  '-map',
  '0:a:0',
  '-af',
  'aresample=44100,asetnsamples=44100,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-',
  '-f',
  'null',
  '-',
];
