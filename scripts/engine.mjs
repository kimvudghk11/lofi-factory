// engines/ACE-Step-1.5에 설치한 음악 엔진을 이 PC에서만 열리게 켠다. 모델과 캐시도 engines 안에 둔다.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ffmpeg from 'ffmpeg-static';

const engines = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'engines'),
  cwd = join(engines, 'ACE-Step-1.5');
const python = join(cwd, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
if (!existsSync(python)) {
  console.error('ACE-Step이 설치되어 있지 않다. README를 본다.');
  process.exit(1);
}
const cache = join(engines, 'cache');
// 엔진이 MP3로 저장할 때 ffmpeg를 PATH에서 찾는다. 윈도우는 이름이 Path라서 있는 이름을 그대로 쓴다.
const PATH = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
const p = spawn(python, [join(engines, '..', 'scripts', 'engine.py'), '--host', '127.0.0.1', '--port', '8001'], {
  cwd,
  stdio: 'inherit',
  windowsHide: true, // 창이 뜨면 무심코 닫아 엔진이 꺼진다
  env: {
    ...process.env,
    [PATH]: `${dirname(ffmpeg)}${delimiter}${process.env[PATH] ?? ''}`,
    PYTHONUTF8: '1',
    HF_HOME: join(cache, 'hf'),
    MODELSCOPE_CACHE: join(cache, 'modelscope'),
    ACESTEP_TMPDIR: join(cache, 'tmp'),
    ACESTEP_CONFIG_PATH: 'acestep-v15-turbo',
    ACESTEP_INIT_LLM: 'false',
    ACESTEP_OFFLOAD_TO_CPU: 'false',
    ACESTEP_DOWNLOAD_SOURCE: 'huggingface',
  },
});
p.on('exit', (code) => {
  process.exitCode = code ?? 0;
});
