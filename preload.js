// The only things the Lootsmith pages may ask of the desktop app.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('lootsmith', {
  hideOverlay: () => ipcRenderer.send('overlay:hide'),
  pinOverlay: on => ipcRenderer.send('overlay:pin', !!on),
  onCards: cb => ipcRenderer.on('cards', (e, ids) => cb(ids)), // which item cards are open on their own
  fitOverlay: height => ipcRenderer.send('overlay:size', Number(height)),
  wideOverlay: on => ipcRenderer.send('overlay:wide', !!on), // the Temple planner
  cornerOverlay: (what, corner) => ipcRenderer.send('overlay:corner', what, corner), // 'grab', 'drag' or 'drop' a corner of the Temple planner
  sideOverlay: on => ipcRenderer.invoke('overlay:side', !!on), // room for My gear beside the gear check; answers -1 (left) or 1 (right)
  typing: on => ipcRenderer.invoke('overlay:typing', !!on),
  mark: (what, w, h) => ipcRenderer.invoke('mark', String(what), Number(w), Number(h)), // the symbol over the game
  showMain: () => ipcRenderer.send('main:show'),
  open: url => ipcRenderer.send('open', String(url)),
  checkUpdates: () => ipcRenderer.invoke('update:check'),
  updateState: () => ipcRenderer.invoke('update:state'),
  installUpdate: () => ipcRenderer.send('update:install'),
  onUpdate: cb => ipcRenderer.on('update:changed', (e, s) => cb(s)),
  login: what => ipcRenderer.invoke('login', String(what)), // 'state', 'open' or 'out': the optional trade site login
  onLogin: cb => ipcRenderer.on('login:changed', (e, s) => cb(s)),
  pickGame: () => ipcRenderer.invoke('pickGame'),
  copy: text => ipcRenderer.invoke('copy', String(text)) /* true once it is copied */,
});
