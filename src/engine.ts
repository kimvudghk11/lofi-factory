import { spawn } from 'node:child_process';
import { openSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const engineOn = () =>
  fetch('http://127.0.0.1:8001/health', { signal: AbortSignal.timeout(1500) }).then(
    (r) => r.ok,
    () => false,
  );
let child: ReturnType<typeof spawn> | null = null;

/** 켜지는 데 1~2분 걸린다. 스튜디오를 다시 켜도 엔진은 계속 돈다. */
export function startEngine() {
  if (child && child.exitCode === null) return;
  const log = openSync(resolve(root, 'engines', 'engine.log'), 'a');
  child = spawn(process.execPath, [resolve(root, 'scripts', 'engine.mjs')], {
    cwd: root,
    detached: true,
    windowsHide: true,
    stdio: ['ignore', log, log],
  });
  child.on('error', console.error);
  child.unref();
}
/** 그래픽카드 메모리를 돌려준다. 이 폴더의 engine.py를 돌리는 파이썬만 끈다. */
export async function stopEngine() {
  const script = resolve(root, 'scripts', 'engine.py').replaceAll("'", "''");
  const [cmd, args] =
    process.platform === 'win32'
      ? ([
          'powershell.exe',
          [
            '-NoProfile',
            '-Command',
            `Get-CimInstance Win32_Process -Filter "Name='python.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('${script}') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`,
          ],
        ] as const)
      : (['pkill', ['-f', script]] as const);
  await new Promise<void>((ok) => {
    const p = spawn(cmd, [...args], { windowsHide: true, stdio: 'ignore' });
    p.on('close', () => ok());
    p.on('error', () => ok());
  });
  child = null;
}
