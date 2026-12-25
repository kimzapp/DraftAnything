const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nhoTuDesktop', {
  getSettings: () => ipcRenderer.invoke('nho-tu:get-settings'),
  updateSettings: changes => ipcRenderer.invoke('nho-tu:update-settings', changes),
  publishSchedule: schedule => ipcRenderer.send('nho-tu:publish-schedule', schedule),
  onRefreshSchedule: callback => {
    const listener = () => callback();
    ipcRenderer.on('nho-tu:refresh-schedule', listener);
    return () => ipcRenderer.removeListener('nho-tu:refresh-schedule', listener);
  },
  onOpenStudy: callback => {
    const listener = () => callback();
    ipcRenderer.on('nho-tu:open-study', listener);
    return () => ipcRenderer.removeListener('nho-tu:open-study', listener);
  },
  onSettingsChanged: callback => {
    const listener = (_event, settings) => callback(settings);
    ipcRenderer.on('nho-tu:settings-changed', listener);
    return () => ipcRenderer.removeListener('nho-tu:settings-changed', listener);
  }
});
