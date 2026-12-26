// Development entry: the unmodified desktop app plus reload, DevTools and a [DEV] title. Not packaged.
const { app, BrowserWindow } = require('electron');

app.on('browser-window-created', (_event, window) => {
  window.on('page-title-updated', event => { event.preventDefault(); window.setTitle('[DEV] Nhớ Từ'); });
  window.webContents.on('before-input-event', (_input, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') window.webContents.toggleDevTools();
  });
});
process.on('message', message => {
  if (message === 'reload') for (const window of BrowserWindow.getAllWindows()) window.webContents.reload();
  if (message === 'quit') app.quit();
});
// The launcher stopped (Ctrl+C or a closed terminal).
process.on('disconnect', () => app.quit());

require('../desktop/main.cjs');
