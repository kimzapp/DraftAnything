const { app, BrowserWindow, Menu, Notification, Tray, ipcMain, powerMonitor, protocol, session, dialog } = require('electron');
const path = require('node:path');
const { mkdir, readFile, rename, writeFile } = require('node:fs/promises');
const { origin, handleAsset, allowedNavigation } = require('./assets.cjs');
const { DEFAULT_STUDY_TIMES, normalizeTimes, dueSlot, nextSlot, tomorrowResume, reminderText } = require('./reminders.cjs');

protocol.registerSchemesAsPrivileged([{ scheme: 'nho-tu', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);
app.setName('Nhớ Từ');
app.setAppUserModelId('vn.nhotu.app');
const profile = app.commandLine.getSwitchValue('user-data-dir');
app.setPath('userData', profile ? path.resolve(profile) : path.join(app.getPath('appData'), 'NhoTu'));
const testing = app.commandLine.hasSwitch('nho-tu-test');
const backgroundSwitch = '--nho-tu-background';
const startInBackground = app.commandLine.hasSwitch('nho-tu-background');
const preferencesPath = path.join(app.getPath('userData'), 'desktop-preferences.json');
let mainWindow;
let tray;
let preferences = { openAtLogin: true, runInBackground: true, remindersEnabled: true, pausedUntil: null, studyTimes: [...DEFAULT_STUDY_TIMES], lastSlotAt: null, notified: [], lastNotificationAt: 0, trayHintShown: false };
let preferenceWrite = Promise.resolve();
let scheduleTimer;
let latestSchedule;
const shownNotifications = [];

async function loadPreferences() {
  try {
    const saved = JSON.parse(await readFile(preferencesPath, 'utf8'));
    preferences = {
      openAtLogin: saved.openAtLogin !== false,
      runInBackground: saved.runInBackground !== false,
      remindersEnabled: saved.remindersEnabled !== false,
      pausedUntil: typeof saved.pausedUntil === 'string' && Number.isFinite(Date.parse(saved.pausedUntil)) ? saved.pausedUntil : null,
      studyTimes: normalizeTimes(saved.studyTimes) ?? [...DEFAULT_STUDY_TIMES],
      lastSlotAt: Number.isFinite(saved.lastSlotAt) ? saved.lastSlotAt : null,
      notified: Array.isArray(saved.notified) ? saved.notified.filter(value => typeof value === 'string').slice(-20000) : [],
      lastNotificationAt: Number.isFinite(saved.lastNotificationAt) ? saved.lastNotificationAt : 0,
      trayHintShown: saved.trayHintShown === true
    };
  } catch (error) {
    // A damaged preferences file must not stop the study app from opening.
    if (error.code !== 'ENOENT') console.error('Không đọc được cài đặt nhắc học, dùng mặc định.', error);
  }
  // Study times that passed before the first run are not announced.
  if (preferences.lastSlotAt === null) {
    preferences.lastSlotAt = Date.now();
    await persistPreferences().catch(console.error);
  }
}

function persistPreferences() {
  const snapshot = JSON.stringify(preferences);
  preferenceWrite = preferenceWrite.catch(() => {}).then(async () => {
    const temporaryPath = preferencesPath + '.tmp';
    await mkdir(path.dirname(preferencesPath), { recursive: true });
    await writeFile(temporaryPath, snapshot, 'utf8');
    await rename(temporaryPath, preferencesPath);
  });
  return preferenceWrite;
}

// Only the installed app may register itself: portable, dev and custom-profile runs would leave a wrong startup entry.
function startupAllowed() {
  return process.platform === 'win32' && app.isPackaged && !testing && !profile && !process.env.PORTABLE_EXECUTABLE_FILE;
}

function loginItemOptions(openAtLogin) {
  return { openAtLogin, path: process.execPath, args: [backgroundSwitch], enabled: true, name: 'vn.nhotu.app' };
}

function loginItem() {
  return app.getLoginItemSettings({ path: process.execPath, args: [backgroundSwitch] });
}

// False when the entry is missing or switched off in Windows Startup Apps.
function startsAtLogin() {
  if (!startupAllowed()) return false;
  const item = loginItem();
  return item.openAtLogin && item.executableWillLaunchAtLogin;
}

// Registers only a missing entry, so a choice made in Windows Startup Apps is left alone.
function registerStartup() {
  if (startupAllowed() && preferences.openAtLogin && !loginItem().openAtLogin) app.setLoginItemSettings(loginItemOptions(true));
}

function showWindow() {
  if (!mainWindow) createWindow(true);
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function notify(title, body, onClick) {
  if (!Notification.isSupported()) return;
  const notification = new Notification({ title, body, icon: path.join(__dirname, '../build/icon.png') });
  notification.on('click', onClick);
  // Keep a reference, otherwise a click from the notification centre can be lost to garbage collection.
  shownNotifications.push(notification);
  if (shownNotifications.length > 10) shownNotifications.shift();
  notification.show();
}

function openStudy() {
  showWindow();
  mainWindow.webContents.send('nho-tu:open-study');
}

// Runs only when the renderer has just published, so the counts belong to the current day.
async function checkSchedule() {
  if (!preferences.remindersEnabled || !latestSchedule) return;
  const now = Date.now();
  let changed = false;
  if (preferences.pausedUntil) {
    if (Date.parse(preferences.pausedUntil) > now) return;
    preferences.pausedUntil = null;
    changed = true;
    updateTray();
    sendSettings();
  }
  if (preferences.lastSlotAt > now) {
    preferences.lastSlotAt = now;
    changed = true;
  }
  const signatures = latestSchedule.due.map(card => card.id + ':' + card.due);
  const current = new Set(signatures);
  preferences.notified = preferences.notified.filter(signature => current.has(signature));
  if (dueSlot(preferences.studyTimes, preferences.lastSlotAt, now) !== null) {
    preferences.lastSlotAt = now;
    changed = true;
    const body = reminderText(latestSchedule.newCount, signatures.length);
    if (body) {
      preferences.notified = signatures;
      preferences.lastNotificationAt = now;
      notify('Nhớ Từ · Đến giờ học từ', body, openStudy);
    }
  } else {
    const notified = new Set(preferences.notified);
    const unseen = signatures.filter(signature => !notified.has(signature));
    const inUse = mainWindow?.isVisible() && mainWindow.isFocused();
    if (unseen.length && !inUse && now - preferences.lastNotificationAt >= 15 * 60 * 1000) {
      preferences.notified = signatures;
      preferences.lastNotificationAt = now;
      changed = true;
      notify('Nhớ Từ · Đến giờ ôn từ', 'Bạn có ' + signatures.length + ' thẻ cần ôn.', openStudy);
    }
  }
  if (changed) await persistPreferences();
}

function requestScheduleRefresh() {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('nho-tu:refresh-schedule');
}

function scheduleNextCheck() {
  clearTimeout(scheduleTimer);
  if (!preferences.remindersEnabled) return;
  const now = Date.now();
  const pausedUntil = preferences.pausedUntil ? Date.parse(preferences.pausedUntil) : null;
  const moments = [now + 60_000, pausedUntil, nextSlot(preferences.studyTimes, now), latestSchedule?.nextDue]
    .filter(moment => Number.isFinite(moment) && moment > now);
  scheduleTimer = setTimeout(() => {
    requestScheduleRefresh();
    scheduleNextCheck();
  }, Math.max(1000, Math.min(...moments) - now));
}

function settingsForRenderer() {
  return {
    openAtLogin: startsAtLogin(),
    startupAllowed: startupAllowed(),
    runInBackground: preferences.runInBackground,
    remindersEnabled: preferences.remindersEnabled,
    pausedUntil: preferences.pausedUntil,
    studyTimes: preferences.studyTimes
  };
}

function sendSettings() {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('nho-tu:settings-changed', settingsForRenderer());
}

async function updateSettings(changes) {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) throw new Error('Cài đặt không hợp lệ.');
  if (typeof changes.openAtLogin === 'boolean') {
    if (!startupAllowed()) throw new Error('Khởi động cùng Windows chỉ có trong bản cài Windows.');
    app.setLoginItemSettings(loginItemOptions(changes.openAtLogin));
    preferences.openAtLogin = changes.openAtLogin;
    if (startsAtLogin() !== changes.openAtLogin) throw new Error('Windows chưa cập nhật được mục Khởi động cùng Windows.');
  }
  if (typeof changes.runInBackground === 'boolean') preferences.runInBackground = changes.runInBackground;
  if (typeof changes.remindersEnabled === 'boolean') {
    if (changes.remindersEnabled && !preferences.remindersEnabled) {
      preferences.notified = [];
      preferences.lastSlotAt = Date.now();
    }
    preferences.remindersEnabled = changes.remindersEnabled;
    if (!changes.remindersEnabled) preferences.pausedUntil = null;
  }
  if (Object.hasOwn(changes, 'studyTimes')) {
    const times = normalizeTimes(changes.studyTimes);
    if (!times) throw new Error('Giờ nhắc học không hợp lệ.');
    preferences.studyTimes = times;
    preferences.lastSlotAt = Date.now();
  }
  if (changes.pauseUntilTomorrow === true) {
    preferences.notified = [];
    preferences.pausedUntil = new Date(tomorrowResume(preferences.studyTimes, Date.now())).toISOString();
  } else if (Object.hasOwn(changes, 'pausedUntil')) {
    if (changes.pausedUntil !== null && (typeof changes.pausedUntil !== 'string' || !Number.isFinite(Date.parse(changes.pausedUntil)))) throw new Error('Thời gian tạm dừng không hợp lệ.');
    if (changes.pausedUntil === null || changes.pausedUntil !== preferences.pausedUntil) preferences.notified = [];
    preferences.pausedUntil = changes.pausedUntil;
  }
  await persistPreferences();
  updateTray();
  scheduleNextCheck();
  requestScheduleRefresh();
  return settingsForRenderer();
}

function updateTray() {
  const shouldKeepTray = !testing && (preferences.runInBackground || startInBackground);
  if (!shouldKeepTray) {
    tray?.destroy();
    tray = undefined;
    return;
  }
  if (!tray) {
    tray = new Tray(path.join(__dirname, '../build/icon.ico'));
    tray.setToolTip('Nhớ Từ');
    tray.on('click', () => showWindow());
  }
  const change = changes => void updateSettings(changes).then(sendSettings).catch(error => dialog.showErrorBox('Chưa đổi được cài đặt', error.message));
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Mở Nhớ Từ', click: () => showWindow() },
    { type: 'separator' },
    { label: 'Tạm dừng nhắc 1 giờ', enabled: preferences.remindersEnabled, click: () => change({ pausedUntil: new Date(Date.now() + 60 * 60 * 1000).toISOString() }) },
    { label: 'Tạm dừng nhắc đến ngày mai', enabled: preferences.remindersEnabled, click: () => change({ pauseUntilTomorrow: true }) },
    { label: 'Bật lại nhắc ôn', enabled: preferences.remindersEnabled && Boolean(preferences.pausedUntil), click: () => change({ pausedUntil: null }) },
    { type: 'separator' },
    { label: 'Thoát Nhớ Từ', click: () => app.quit() }
  ]));
}

function createWindow(show = true) {
  mainWindow = new BrowserWindow({
    title: 'Nhớ Từ', width: 1320, height: 900, minWidth: 900, minHeight: 650,
    backgroundColor: '#f7f8f4', icon: path.join(__dirname, '../build/icon.ico'),
    autoHideMenuBar: true,
    show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true, spellcheck: false, webviewTag: false, devTools: !app.isPackaged || testing, preload: path.join(__dirname, 'preload.cjs') }
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => { if (!allowedNavigation(url)) event.preventDefault(); });
  mainWindow.webContents.on('will-redirect', (event, url) => { if (!allowedNavigation(url)) event.preventDefault(); });
  mainWindow.webContents.on('will-attach-webview', event => event.preventDefault());
  mainWindow.once('ready-to-show', () => { if (!testing && show) mainWindow.show(); });
  mainWindow.webContents.on('did-fail-load', (_event, code, description) => {
    if (code === -3) return;
    dialog.showErrorBox('Chưa mở được Nhớ Từ', `Không tải được giao diện (${code}).\n${description}\nHãy thử mở lại app. Dữ liệu học vẫn nằm trên máy.`);
  });
  mainWindow.on('close', event => {
    if (!app.isQuitting && !testing && preferences.runInBackground) {
      event.preventDefault();
      mainWindow.hide();
      if (!preferences.trayHintShown) {
        preferences.trayHintShown = true;
        notify('Nhớ Từ vẫn đang chạy', 'Mở lại hoặc thoát từ biểu tượng ở khu vực thông báo.', showWindow);
        void persistPreferences().catch(console.error);
      }
    }
  });
  // Startup Apps may have changed while the window was away.
  mainWindow.on('focus', sendSettings);
  mainWindow.on('closed', () => { mainWindow = null; });
  void mainWindow.loadURL(`${origin}/`);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    if (!argv.includes(backgroundSwitch)) showWindow();
  });
  app.whenReady().then(async () => {
    await loadPreferences();
    registerStartup();
    ipcMain.handle('nho-tu:get-settings', () => settingsForRenderer());
    ipcMain.handle('nho-tu:update-settings', (_event, changes) => updateSettings(changes));
    ipcMain.on('nho-tu:publish-schedule', (_event, schedule) => {
      if (!schedule || !Array.isArray(schedule.due) || schedule.due.length > 20000 || !schedule.due.every(card => card && typeof card.id === 'string' && typeof card.due === 'string')) return;
      latestSchedule = {
        due: schedule.due.map(card => ({ id: card.id, due: card.due })),
        newCount: Number.isInteger(schedule.newCount) && schedule.newCount > 0 ? schedule.newCount : 0,
        nextDue: Number.isFinite(schedule.nextDue) ? schedule.nextDue : null
      };
      void checkSchedule().catch(console.error).finally(scheduleNextCheck);
    });
    protocol.handle('nho-tu', request => handleAsset(path.join(__dirname, '../dist'), request));
    const ses = session.defaultSession;
    ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    ses.setPermissionCheckHandler(() => false);
    ses.on('will-download', (_event, item) => {
      item.setSaveDialogOptions({ title: 'Nhớ Từ — Lưu dữ liệu', defaultPath: path.join(app.getPath('downloads'), path.basename(item.getFilename())), properties: ['createDirectory', 'showOverwriteConfirmation'] });
    });
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: 'Nhớ Từ', submenu: [
        { label: 'Về Nhớ Từ', click: () => dialog.showMessageBox(mainWindow, { type: 'info', title: 'Nhớ Từ', message: `Nhớ Từ ${app.getVersion()}`, detail: 'Sổ từ vựng IELTS / TOEIC cá nhân.\nDữ liệu học lưu trên máy; hãy sao lưu JSON định kỳ.\nChuyển từ bản web: xuất JSON rồi khôi phục trong app.' }) },
        { type: 'separator' }, { role: 'quit', label: 'Thoát' }
      ] },
      { label: 'Chỉnh sửa', submenu: [{ role: 'undo', label: 'Hoàn tác nhập' }, { role: 'redo', label: 'Làm lại' }, { type: 'separator' }, { role: 'cut', label: 'Cắt' }, { role: 'copy', label: 'Sao chép' }, { role: 'paste', label: 'Dán' }, { role: 'selectAll', label: 'Chọn tất cả' }] },
      { label: 'Hiển thị', submenu: [{ role: 'reload', label: 'Tải lại giao diện' }, { role: 'resetZoom', label: 'Cỡ chữ mặc định' }, { role: 'zoomIn', label: 'Phóng to' }, { role: 'zoomOut', label: 'Thu nhỏ' }, { type: 'separator' }, { role: 'togglefullscreen', label: 'Toàn màn hình' }] }
    ]));
    updateTray();
    createWindow(!startInBackground);
    scheduleNextCheck();
    powerMonitor.on('resume', () => { requestScheduleRefresh(); scheduleNextCheck(); });
  }).catch(error => { dialog.showErrorBox('Không khởi động được Nhớ Từ', error.message); app.quit(); });
  app.on('window-all-closed', () => { if (testing || !preferences.runInBackground) app.quit(); });
  app.on('before-quit', () => { app.isQuitting = true; clearTimeout(scheduleTimer); if (app.isReady()) session.defaultSession.flushStorageData(); });
}
