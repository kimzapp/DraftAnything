import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const android = path.join(root, 'android');
const mode = process.argv[2];
const windows = process.platform === 'win32';

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (mode === 'sync') {
  run(process.execPath, [path.join(root, 'node_modules', '@capacitor', 'cli', 'bin', 'capacitor'), 'sync', 'android'], {
    cwd: root,
    env: { ...process.env, CAP_TELEMETRY_DISABLED: '1' },
  });
} else if (mode === 'debug' || mode === 'release') {
  const signingKeys = ['NHOTU_KEYSTORE', 'NHOTU_STORE_PASSWORD', 'NHOTU_KEY_ALIAS', 'NHOTU_KEY_PASSWORD'];
  if (mode === 'release' && !signingKeys.every(key => process.env[key])) {
    throw new Error(`Thiếu cấu hình ký APK. Cần đặt ${signingKeys.join(', ')}.`);
  }

  const task = mode === 'debug' ? ':app:assembleDebug' : ':app:assembleRelease';
  if (windows) run(process.env.ComSpec || 'cmd.exe', ['/d', '/c', 'gradlew.bat', '--console=plain', task], { cwd: android });
  else run('sh', ['./gradlew', '--console=plain', task], { cwd: android });

  const source = path.join(android, 'app', 'build', 'outputs', 'apk', mode);
  const { elements: [metadata] } = JSON.parse(await readFile(path.join(source, 'output-metadata.json'), 'utf8'));
  const name = `NhoTu-${metadata.versionName}-${mode}.apk`;
  const out = path.join(root, 'release', 'android');
  const apk = path.join(out, name);
  await mkdir(out, { recursive: true });
  await copyFile(path.join(source, metadata.outputFile), apk);
  const sha256 = createHash('sha256').update(await readFile(apk)).digest('hex');
  await writeFile(`${apk}.sha256`, `${sha256}  ${name}\n`);
  await writeFile(path.join(out, `${mode}-manifest.json`), JSON.stringify({
    applicationId: 'vn.nhotu.app', versionName: metadata.versionName, versionCode: metadata.versionCode,
    buildType: mode, apk: name, sha256,
  }, null, 2) + '\n');
  console.log(apk);
} else {
  throw new Error('Chọn sync, debug hoặc release.');
}
