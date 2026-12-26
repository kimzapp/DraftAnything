// Runs the desktop app from source: rebuilds on save, reloads the window, restarts when desktop/ changes.
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { watch } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const project = fileURLToPath(new URL('../', import.meta.url));
const electronPath = createRequire(import.meta.url)('electron');
// Never the installed app's profile, so testing cannot touch the real vocabulary.
const profile = path.join(project, '.desktop-test', 'dev');
await mkdir(profile, { recursive: true });
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;

let desktop, restarting = false, failed = false, restartTimer;
function launch() {
  desktop = spawn(electronPath, [path.join(project, 'scripts/dev-desktop-main.cjs'), `--user-data-dir=${profile}`, ...process.argv.slice(2)], { cwd: project, env, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
  desktop.on('exit', code => {
    if (!restarting) return void stop(code ?? 0);
    restarting = false;
    launch();
  });
}
const send = message => { if (desktop?.connected) desktop.send(message); };

const watcher = await build({ root: project, logLevel: 'warn', build: { watch: {} } });
async function stop(code) { await watcher.close(); process.exit(code); }
watcher.on('event', event => {
  if (event.code === 'START') failed = false;
  if (event.code === 'ERROR') { failed = true; console.error('Build lỗi (chi tiết ở trên), app vẫn chạy bản trước.'); }
  if (event.code !== 'END' || failed) return;
  console.log(`${new Date().toLocaleTimeString('vi-VN')} Đã build giao diện.`);
  if (desktop) send('reload'); else launch();
});
watch(path.join(project, 'desktop'), () => {
  clearTimeout(restartTimer);
  restartTimer = setTimeout(() => {
    if (!desktop || restarting) return;
    console.log('desktop/ thay đổi, đang khởi động lại app.');
    restarting = true;
    send('quit');
  }, 200);
});
console.log(`Dữ liệu test: ${profile}\nCtrl+C để dừng. F12 trong app mở DevTools.`);
