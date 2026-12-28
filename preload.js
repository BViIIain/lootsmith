// The only things the Lootsmith pages may ask of the desktop app.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('lootsmith', {
  hideOverlay: () => ipcRenderer.send('overlay:hide'),
  pinOverlay: on => ipcRenderer.send('overlay:pin', !!on),
  onCards: cb => ipcRenderer.on('cards', (e, ids) => cb(ids)), // which item cards are open on their own
  fitOverlay: height => ipcRenderer.send('overlay:size', Number(height)),
  typing: on => ipcRenderer.invoke('overlay:typing', !!on),
  showMain: () => ipcRenderer.send('main:show'),
  open: url => ipcRenderer.send('open', String(url)),
  checkUpdates: () => ipcRenderer.invoke('update:check'),
  updateState: () => ipcRenderer.invoke('update:state'),
  installUpdate: () => ipcRenderer.send('update:install'),
  onUpdate: cb => ipcRenderer.on('update:changed', (e, s) => cb(s)),
  pickGame: () => ipcRenderer.invoke('pickGame'),
  copy: text => ipcRenderer.invoke('copy', String(text)) /* true once it is copied */,
});
