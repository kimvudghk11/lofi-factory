// 윈도우 앱(lofi-factory.exe)을 만들고 바탕 화면에 바로 가기를 놓는다. 윈도우에 들어 있는 컴파일러를 써서 따로 받을 것이 없다.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ffmpeg from 'ffmpeg-static';

if (process.platform !== 'win32') throw new Error('윈도우에서만 만들 수 있어요.');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'),
  exe = join(root, 'lofi-factory.exe'),
  temp = mkdtempSync(join(tmpdir(), 'lofi-app-')),
  icon = join(temp, 'app.ico');
try {
  const sizes = [16, 32, 48, 256];
  execFileSync(ffmpeg, [
    ...['-y', '-v', 'error', '-i', join(root, 'client/public/art/basset-face.png'), '-filter_complex'],
    `[0]split=${sizes.length}${sizes.map((s) => `[i${s}]`).join('')};` +
      sizes
        .map(
          (s) =>
            `[i${s}]scale=${s}:${s}:force_original_aspect_ratio=decrease,pad=${s}:${s}:-1:-1:color=0x00000000,format=bgra[o${s}]`,
        )
        .join(';'),
    ...sizes.flatMap((s) => ['-map', `[o${s}]`]),
    ...['-c:v', 'bmp', '-c:v:3', 'png', '-pix_fmt:v:3', 'rgba', icon],
  ]);
  execFileSync(
    join(process.env.WINDIR ?? 'C:\\Windows', 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),
    [
      ...['/nologo', '/target:winexe', '/codepage:65001', `/win32icon:${icon}`, `/out:${exe}`],
      ...['/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', join(root, 'scripts', 'windows', 'App.cs')],
    ],
    { stdio: 'inherit' },
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
if (!process.argv.includes('--no-shortcut'))
  execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      "$s = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'lofi-factory.lnk')); $s.TargetPath = $env:LOFI_EXE; $s.WorkingDirectory = Split-Path $env:LOFI_EXE; $s.Save()",
    ],
    { env: { ...process.env, LOFI_EXE: exe } },
  );
console.log(`만들었어요: ${exe}`);
