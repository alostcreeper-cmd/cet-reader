const { contextBridge, ipcRenderer } = require('electron');
const invoke = (channel, data) => ipcRenderer.invoke(channel, data);
contextBridge.exposeInMainWorld('reader', {
  platform: 'desktop',
  load: () => invoke('reader:load'),
  save: data => invoke('reader:save', data),
  translate: data => invoke('reader:translate', data),
  cancel: id => invoke('reader:cancel', id),
  credential: data => invoke('reader:credential', data),
  clearCache: () => invoke('reader:clear-cache'),
  exportBackup: () => invoke('reader:export'),
  importBackup: () => invoke('reader:import')
});
