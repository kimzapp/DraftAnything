const { app, BrowserWindow, Menu, protocol, session, dialog } = require('electron');
const path = require('node:path');
const { origin, handleAsset, allowedNavigation } = require('./assets.cjs');

protocol.registerSchemesAsPrivileged([{ scheme: 'nho-tu', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);
app.setName('Nhớ Từ');
app.setAppUserModelId('vn.nhotu.app');
const profile = app.commandLine.getSwitchValue('user-data-dir');
app.setPath('userData', profile ? path.resolve(profile) : path.join(app.getPath('appData'), 'NhoTu'));
const testing = app.commandLine.hasSwitch('nho-tu-test');
let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    title: 'Nhớ Từ', width: 1320, height: 900, minWidth: 900, minHeight: 650,
    backgroundColor: '#f7f8f4', show: false, icon: path.join(__dirname, '../build/icon.ico'),
    autoHideMenuBar: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true, spellcheck: false, webviewTag: false, devTools: !app.isPackaged || testing }
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => { if (!allowedNavigation(url)) event.preventDefault(); });
  mainWindow.webContents.on('will-redirect', (event, url) => { if (!allowedNavigation(url)) event.preventDefault(); });
  mainWindow.webContents.on('will-attach-webview', event => event.preventDefault());
  mainWindow.once('ready-to-show', () => { if (!testing) mainWindow.show(); });
  mainWindow.webContents.on('did-fail-load', (_event, code, description) => {
    if (code === -3) return;
    dialog.showErrorBox('Chưa mở được Nhớ Từ', `Không tải được giao diện (${code}).\n${description}\nHãy thử mở lại app. Dữ liệu học vẫn nằm trên máy.`);
  });
  mainWindow.on('closed', () => { mainWindow = null; });
  void mainWindow.loadURL(`${origin}/`);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show(); mainWindow.focus();
  });
  app.whenReady().then(() => {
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
    createWindow();
  }).catch(error => { dialog.showErrorBox('Không khởi động được Nhớ Từ', error.message); app.quit(); });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => { if (app.isReady()) session.defaultSession.flushStorageData(); });
}
