import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, expect } from '@playwright/test';
import { validateBackup } from '../src/data/import-export.ts';
import { androidStore } from '../src/data/android-store.ts';

const serial = process.env.NHOTU_TEST_EMULATOR;
if (!/^emulator-\d+$/.test(serial ?? '')) throw new Error('Set NHOTU_TEST_EMULATOR to a fresh Android emulator.');
const executable = process.env.NHOTU_ADB || 'adb';
const packageName = 'vn.nhotu.app';
const app = `${packageName}/.MainActivity`;
const adb = (...args) => execFileSync(executable, ['-s', serial, ...args], { encoding: 'utf8', timeout: 45_000 }).trim();
const checks = [];
const errors = [];
const output = process.env.NHOTU_TEST_OUTPUT ?? 'artifacts/android';

async function connect() {
  let pid = '';
  for (let i = 0; i < 20 && !pid; i++) {
    try { pid = adb('shell', 'pidof', packageName); } catch { await delay(500); }
  }
  assert.match(pid, /^\d+$/);
  const port = adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${pid}`);
  const endpoint = `http://127.0.0.1:${port}`;
  try {
    for (let attempt = 0; attempt < 30; attempt++) {
      const ready = await fetch(`${endpoint}/json/version`, { signal: AbortSignal.timeout(1200) })
        .then(response => response.ok, () => false);
      if (ready) break;
      await delay(500);
    }
    const browser = await chromium.connectOverCDP(endpoint, { timeout: 30_000 });
    const context = browser.contexts()[0];
    let page = context.pages()[0];
    if (!page) page = await context.waitForEvent('page', { timeout: 30_000 });
    page.on('pageerror', e => errors.push(e.message));
    return { browser, page, port };
  } catch (error) {
    adb('forward', '--remove', `tcp:${port}`);
    throw error;
  }
}

async function disconnect(connection) {
  await connection.browser.close();
  adb('forward', '--remove', `tcp:${connection.port}`);
}

function nativeBridge(page) {
  const request = (method, options) => page.evaluate(({method,options})=>window.Capacitor.Plugins.NhoTu[method](options),{method,options});
  return {
    loadState: () => request('loadState'),
    saveState: options => request('saveState',options),
    saveStudyPatch: options => request('saveStudyPatch',options),
  };
}

async function snapshot(page) {
  const stored = await nativeBridge(page).loadState();
  return stored.text === null ? null : androidStore({loadState:async()=>stored}).load();
}

function systemNodes() {
  adb('shell', 'uiautomator', 'dump', '/sdcard/nhotu-test-window.xml');
  return [...adb('shell', 'cat', '/sdcard/nhotu-test-window.xml').matchAll(/<node\b[^>]+>/g)].map(([node]) => node);
}

async function tapSystem(test) {
  for (let attempt = 0; attempt < 8; attempt++) {
    let node;
    try { node = systemNodes().find(test); }
    catch { await delay(500); continue; }
    const bounds = node?.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
    if (bounds) {
      const [,left,top,right,bottom] = bounds.map(Number);
      adb('shell', 'input', 'tap', String(Math.round((left + right) / 2)), String(Math.round((top + bottom) / 2)));
      return;
    }
    await delay(500);
  }
  throw new Error('Expected Android document picker control was not found.');
}

async function openDownloads(name) {
  await tapSystem(node => node.includes('content-desc="Show roots"') || node.includes('content-desc="Open navigation drawer"'));
  await tapSystem(node => node.includes('text="Downloads"') && !node.includes('toolbar'));
  if (name) await tapSystem(node => node.includes(`text="${name}"`));
}

async function testDocuments(page, saved) {
  const dismiss = page.getByRole('button', { name: 'Đóng hộp thoại' });
  if (await dismiss.isVisible()) await dismiss.click();
  const file = 'nhotu-test-import.csv';
  await mkdir(output, { recursive: true });
  await writeFile(`${output}/${file}`, '\uFEFFterm,meaning,pronunciation\r\nachieve,đạt được,/əˈtʃiːv/\r\n');
  adb('push', `${output}/${file}`, `/sdcard/Download/${file}`);
  if (!(await snapshot(page)).vocabulary.some(v => v.term === 'achieve')) {
    await page.locator('.nav-item[data-view=library]').click();
    await page.locator('[data-action=csv-import]').click();
    await page.locator('#choose-csv').click();
    await openDownloads(file);
    await page.locator('#commit-import').click();
  }
  await expect.poll(async () => (await snapshot(page)).vocabulary.find(v => v.term === 'achieve')?.ipa).toBe('/əˈtʃiːv/');
  checks.push('CSV import via Android system picker preserves Unicode, IPA and BOM');

  await page.locator('[data-view=settings]').click();
  await page.locator('[data-action=backup]').click();
  await openDownloads();
  await tapSystem(node => node.includes(':id/action_menu_save"') || /text="save"/i.test(node));
  await expect(page.locator('#toast')).toContainText('Đã lưu file');
  const files = adb('shell', 'ls', '-t', '/sdcard/Download').split(/\r?\n/);
  const name = files.find(file => /^nho-tu-.*\.json$/.test(file));
  assert.ok(name, 'A JSON backup must exist in Downloads');
  adb('pull', `/sdcard/Download/${name}`, `${output}/android-backup.json`);
  const backup = JSON.parse(await readFile(`${output}/android-backup.json`, 'utf8'));
  assert.deepEqual(validateBackup(backup, true), backup);
  assert.deepEqual(backup, await snapshot(page));
  assert.deepEqual(backup.reviews, saved.reviews);
  assert.deepEqual(backup.cards.slice(0, saved.cards.length), saved.cards);
  checks.push('Android JSON export matches SQLite, including the original FSRS schedules and reviews');

  await page.locator('[data-action=restore]').click();
  await restoreFromPicker(page, name, backup);
}

async function restoreFromPicker(page, name, backup) {
  await tapSystem(node => node.includes(`text="${name}"`));
  await page.locator('#confirm-action').click();
  await expect.poll(async () => (await snapshot(page)).revision).toBeGreaterThan(backup.revision);
  const restored = await snapshot(page);
  assert.deepEqual(restored, { ...backup, revision: restored.revision, lastUndo: null });
  checks.push('Android JSON restore preserves identifiers, cards, FSRS history and session');
}

async function measureLargeSave(page) {
    const store = androidStore(nativeBridge(page));
    const current = await store.load();
    const word = current.vocabulary[0], card = current.cards[0], review = current.reviews[0];
    const vocabulary = Array.from({ length: 10_000 }, (_, i) => ({
      ...word, id: `word-${i}`, term: `${word.term} ${i}`, clozeStart: -1, clozeEnd: -1,
    }));
    const cards = vocabulary.map((v, i) => ({ ...card, id: `card-${i}`, vocabularyId: v.id, schedule: { ...card.schedule, cardId: `ref-${i}` } }));
    const reviews = Array.from({ length: 99_999 }, (_, i) => {
      const c = cards[i % cards.length];
      return { ...review, id: `review-${i}`, cardId: c.id, vocabularyId: c.vocabularyId, at: '2026-01-01T00:00:00.000Z',
        before: { ...review.before, cardId: c.schedule.cardId }, after: { ...review.after, cardId: c.schedule.cardId } };
    });
    const session = { ...current.session, cardId: cards[0].id, reviewedIds: [] };
    const large = { ...current, vocabulary, cards, reviews, session, lastUndo: null };
    validateBackup(large,true,true);
    const started = performance.now();
    let previous = await store.save(large, current.revision);
    const snapshotSaveMs = Math.round(performance.now()-started);
    const durations = [];
    try {
      const startedOpening = performance.now();
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 45_000 });
      await expect(page.locator('.nav-item[data-view=home]')).toBeVisible({ timeout: 60_000 }).catch(async error => {
        const status=await page.locator('#app').innerText({timeout:5000}).catch(()=>'');
        throw new Error(status || error.message);
      });
      const androidOpenMs = Math.round(performance.now() - startedOpening);
      for (let sample = 0; sample < 5; sample++) {
        const card=cards[sample];
        const nextReview={...reviews[sample],id:`measured-${sample}`};
        const next={...previous,reviews:[...previous.reviews,nextReview],lastUndo:{eventId:nextReview.id,session:previous.session}};
        const start = performance.now();
        const graded=await store.saveStudy(next,previous);
        durations.push(Math.round(performance.now() - start));
        if (sample === 0) assert.equal((await store.load()).reviews.length, 100_000);
        const undone=await store.saveStudy({...previous,session:{...previous.session,cardId:card.id}},graded);
        previous=undone;
      }
      const start = performance.now();
      const loaded = await store.load();
      assert.equal(loaded.vocabulary.length,10_000);
      assert.equal(loaded.reviews.length,99_999);
      return { snapshotSaveMs, androidOpenMs, reviewCommitSamplesMs: durations, reviewCommitP95Ms: Math.max(...durations), loadAndParseMs: Math.round(performance.now() - start) };
    } finally {
      const stored=await nativeBridge(page).loadState();
      await store.save(current,stored.revision);
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 45_000 });
    }
}

adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable');
assert.equal(adb('shell', 'settings', 'get', 'global', 'airplane_mode_on'), '1');
adb('shell', 'am', 'start', '-W', '-n', app);
let connection = await connect();
try {
  let { page } = connection;
  await expect(page.locator('html')).toHaveClass('android', { timeout: 30_000 });
  await expect(page.locator('[data-view=home]')).toBeVisible({ timeout: 30_000 });
  let saved;
  if (process.env.NHOTU_TEST_RESUME === '1') {
    saved = await snapshot(page);
    assert.equal(saved.reviews.length, 1, 'Resume requires a saved review from the smoke test.');
    checks.push('A previously saved review is available after restarting the app');
  } else {
    assert.equal(await snapshot(page), null, 'Use an emulator with a fresh test sổ.');
    checks.push('Offline launch from packaged assets with an empty SQLite store');

    await page.locator('[data-action=starter][data-id=ielts-education]').click();
    await page.locator('[data-action=add-starter]').click();
    await expect(page.locator('dialog')).not.toBeVisible();
    await page.getByRole('button', { name: 'Bắt đầu buổi học', exact: true }).click();
    await page.locator('[data-action=learn-preview]').click();
    const answer = page.locator('#answer');
    await answer.fill('access to education');
    await expect.poll(async () => (await snapshot(page)).session.answer).toBe('access to education');
    adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
    adb('shell', 'am', 'start', '-W', '-n', app);
    await expect(answer).toHaveValue('access to education');
    await page.locator('#answer-form button[type=submit]').click();
    await page.locator('[data-action=rate][data-rating="3"]').click();
    await expect.poll(async () => (await snapshot(page)).reviews.length).toBe(1);
    saved = await snapshot(page);
    checks.push('Lesson, answer draft, background/resume and a committed FSRS review');

    await disconnect(connection);
    connection = undefined;
    adb('shell', 'am', 'force-stop', packageName);
    adb('shell', 'am', 'start', '-W', '-n', app);
    connection = await connect();
    page = connection.page;
    await expect(page.locator('[data-view=home]')).toBeVisible({ timeout: 30_000 });
    assert.deepEqual(await snapshot(page), saved);
    checks.push('Full SQLite snapshot survives force-stop and relaunch');
  }

  if (process.env.NHOTU_TEST_RESTORE_ONLY) {
    await page.locator('[data-view=settings]').click();
    await page.locator('[data-action=restore]').click();
    const backup = JSON.parse(await readFile(`${output}/android-backup.json`, 'utf8'));
    await restoreFromPicker(page, process.env.NHOTU_TEST_RESTORE_ONLY, backup);
  } else if (process.env.NHOTU_TEST_DOCUMENTS === '1') await testDocuments(page, saved);

  await mkdir(output, { recursive: true });
  assert.deepEqual(errors, []);
  const report = { serial, model: adb('shell', 'getprop', 'ro.product.model'), android: adb('shell', 'getprop', 'ro.build.version.release'), checks };
  if (!report.model.includes('ATD')) {
    const screenshot = execFileSync(executable, ['-s', serial, 'exec-out', 'screencap', '-p'], { timeout: 30_000 });
    await writeFile(`${output}/android-home.png`, screenshot);
  }
  if (process.env.NHOTU_TEST_LARGE === '1') {
    try { report.largeStorage = await measureLargeSave(page); }
    catch (error) { report.largeStorageError = error.message; }
  }
  await writeFile(`${output}/smoke-report.json`, JSON.stringify(report, null, 2) + '\n');
  console.log(report);
} finally {
  if (connection) await disconnect(connection);
}
