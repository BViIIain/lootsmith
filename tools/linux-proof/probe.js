// The smallest program that does what a Lootsmith price check does, to prove it on Linux before the real app is changed.
// One press of Ctrl+D in the game = one copy + one clipboard read. It saves nothing but its log and contacts nothing.
const { app, BrowserWindow, ClipboardItem, clipboard, globalShortcut, screen } = require('electron');
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const LOG = process.env.PROOF_LOG || path.join(os.homedir(), 'lootsmith-linux-test.log');
const log = (ev, more = {}) => fs.appendFileSync(LOG, JSON.stringify({ t: Date.now(), ev, ...more }) + '\n');
const X11 = '--ozone-platform=x11';
let distro = ''; try { distro = /^PRETTY_NAME="?([^"\n]*)/m.exec(fs.readFileSync('/etc/os-release', 'utf8'))[1]; } catch {}
log('start', { distro, x11: process.argv.includes(X11), appimage: !!process.env.APPIMAGE, session: process.env.XDG_SESSION_TYPE, desktop: process.env.XDG_CURRENT_DESKTOP });
if (!process.argv.includes(X11)) { // overlays and keys need X11, and Electron only takes this from the command line
  spawn(process.env.APPIMAGE || process.execPath, [...process.argv.slice(1), X11], { detached: true, stdio: 'ignore' }).unref();
  app.exit(0); return;
}
const plain = e => String(e && e.stack || e).replaceAll(os.homedir(), '~'); // the home folder holds the player's name
process.on('uncaughtException', e => log('crash', { error: plain(e) }));
if (!app.requestSingleInstanceLock()) { app.exit(0); return; } // two of them would copy twice per key press

const { uIOhook, UiohookKey: K } = require('uiohook-napi');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let X, root, atoms = {}, front = { id: 0, title: '' }, panel, panelId = 0, gameId = 0, typing = false, has = false, down = false, busy = false, n = 0;

// ---------- which window is in front ----------
function connect() {
  const client = require('x11').createClient({ shm: false }, async (e, display) => {
    if (e) return log('x11 failed', { error: String(e) });
    X = display.client; root = display.screen[0].root;
    for (const a of ['_NET_ACTIVE_WINDOW', '_NET_WM_NAME']) atoms[a] = await new Promise(r => X.InternAtom(false, a, (e, id) => r(id)));
    setInterval(watch, 250);
  });
  client.on('error', e => log('x11 error', { error: String(e && e.message || e) }));
}
// an error answer must return true, else the client also throws it
const prop = (id, a) => new Promise(r => X.GetProperty(0, id, a, 0, 0, 1024, (e, p) => { r(e ? null : p.data); return true; }));
async function watch() {
  const d = await prop(root, atoms._NET_ACTIVE_WINDOW), id = d && d.length >= 4 ? d.readUInt32LE(0) : 0;
  const name = id ? await prop(id, atoms._NET_WM_NAME) : null, title = name ? name.toString('utf8') : '';
  const real = title.startsWith('Path of Exile') && !/ [-—–] /.test(title), shown = real ? title : id === panelId ? 'the panel' : id ? 'another window' : ''; // never another program's title
  if (id !== front.id || shown !== front.title) log('front', { id, title: shown });
  front = { id, title: shown };
  const game = real || (has && (!id || id === panelId)); if (real && id !== gameId) { if (!gameId) panel.hide(); gameId = id; } // the start message goes away; the panel with the keyboard counts as in the game
  if (game !== globalShortcut.isRegistered('Ctrl+D')) game ? log('key on', { ok: globalShortcut.register('Ctrl+D', check) }) : (globalShortcut.unregister('Ctrl+D'), log('key off'));
}

// ---------- the price check ----------
async function check() {
  log('shortcut', { held: down });
  if (down || busy) return; // the key repeats while it is held: that is still one press
  down = busy = true; n++;
  try {
    if (has) { typing = false; keyboard(false); for (let i = 0; i < 20 && front.id !== gameId; i++) { await sleep(25); await watch(); } await sleep(60); } // the copy keys must reach the game
    for (const k of [K.D, K.Ctrl, K.CtrlRight]) uIOhook.keyToggle(k, 'up');
    // Not emptied: KDE puts the old text back into an empty clipboard. A format that isn't text leaves no text to find.
    const mark = process.env.PROOF_MARK || 'custom';
    if (mark === 'custom') await clipboard.write([new ClipboardItem({ 'web application/x-lootsmith': 'waiting' })]); else clipboard.clear();
    // the game still hears that it lost the clipboard: copying before it has, it drops its own copy again (every second press failed)
    await sleep(+(process.env.PROOF_GAP ?? 100));
    const at = Date.now();
    uIOhook.keyToggle(K.Ctrl, 'down'); uIOhook.keyToggle(K.Alt, 'down'); uIOhook.keyTap(K.C);
    setTimeout(() => { uIOhook.keyToggle(K.Alt, 'up'); uIOhook.keyToggle(K.Ctrl, 'up'); }, 10);
    log('copy', { n });
    let text = '';
    while (Date.now() - at < 1500) { await sleep(48); if (await clipboard.has('text/plain')) { text = await clipboard.readText(); break; } }
    const item = /^(Item Class|Rarity|Класс предмета|Редкость): /.test(text);
    // the start of an item only, never other text
    log('result', { n, item, ms: Date.now() - at, text: item ? text.split(/\r?\n/).slice(0, 3).join(' | ') : `(${text.length} letters, not an item)` });
    show(item ? `Check ${n}: ` + text.split(/\r?\n/).slice(0, 3).join(' | ') : `Check ${n}: no item came back`);
  } catch (e) { log('check failed', { error: plain(e) }); } finally { busy = false; }
}

// ---------- the panel ----------
// Wine holds the mouse while a game fills the only screen: clicks on the panel would land in the game. It lets go when the
// game loses the keyboard, so the panel has the keyboard while the mouse is over it, and hands it back when the mouse leaves.
function keyboard(on) {
  if (on === has) return; has = on;
  if (on) { activate(panelId); panel.webContents.focus(); } else if (!front.id || front.id === panelId) activate(gameId); // else the player already went to another window
  log('keyboard', { to: on ? 'panel' : 'game' });
}
// Wine only gives and takes the keyboard (and the mouse) through the window manager, so the manager is asked, the way a taskbar does it.
function activate(id) {
  const b = Buffer.alloc(32); b[0] = 33; b[1] = 32; b.writeUInt32LE(id, 4); b.writeUInt32LE(atoms._NET_ACTIVE_WINDOW, 8); b.writeUInt32LE(2, 12);
  X.SendEvent(root, 0, 0x180000, b);
}
// The panel follows the mouse until the button is let go: the same on every desktop.
let drag = null;
function startDrag() { const p = screen.getCursorScreenPoint(), b = panel.getBounds(); drag = { x: p.x - b.x, y: p.y - b.y, width: b.width, height: b.height }; follow(); }
function follow() { if (!drag) return; const p = screen.getCursorScreenPoint(); panel.setBounds({ x: p.x - drag.x, y: p.y - drag.y, width: drag.width, height: drag.height }); setTimeout(follow, 16); }
function hover() {
  if (!X || !gameId || busy || drag) return; if (!panel.isVisible()) return keyboard(false);
  const p = screen.getCursorScreenPoint(), b = panel.getBounds(), over = p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height;
  if (over && !has && front.id === gameId) keyboard(true); if (!over && has && !typing) keyboard(false);
}
const PAGE = `<title>Lootsmith test panel</title><body style="margin:0;background:#1c4f8a;color:#fff;font:16px sans-serif;border-radius:12px;height:100vh;box-sizing:border-box;padding:20px">
<div id=drag onmousedown="document.title='drag'" style="height:40px;background:#123">Drag me</div><p id=out>Now start Path of Exile 2 (Windowed Fullscreen), hover an item and press Ctrl+D. This message closes when the game is in front.</p>
<button id=b style="width:200px;height:40px" onclick="this.textContent='clicked '+(window.c=(window.c||0)+1)">Click me</button><br><br>
<input id=i style="width:300px;height:40px;font-size:20px" placeholder="Type a number, then Enter"
 onmousedown="document.title='type'" onkeydown="if(event.key==='Enter')document.title='done'"><button style="position:absolute;left:20px;bottom:20px;width:200px;height:40px" onclick="document.title='quit'">Close the test</button><script>for(const e of ['mousedown','click'])addEventListener(e,v=>console.log(e+' '+v.target.id),true)</script>`;
function show(text) {
  // The panel belongs to the game's window: the desktop then keeps it above the game, even full screen (68 = WM_TRANSIENT_FOR, 33 = a window)
  const g = Buffer.alloc(4); g.writeUInt32LE(gameId); X.ChangeProperty(0, panelId, 68, 33, 32, g);
  panel.webContents.executeJavaScript(`document.getElementById('out').textContent=${JSON.stringify(text)}`);
  if (!panel.isVisible()) { const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea; panel.setBounds({ x: a.x + a.width - 464, y: a.y + 200, width: 440, height: 400 }); panel.showInactive(); }
  panel.setAlwaysOnTop(true, 'screen-saver'); panel.moveTop();
  log('panel', { ...panel.getBounds(), visible: panel.isVisible() });
}
// Clicking a box gives the panel the keyboard; Enter hands it back to the game.
function type(on) {
  typing = on; if (!on) keyboard(false); // it comes back while the mouse stays here
  log('typing', { on, panelId, gameId });
}

app.whenReady().then(async () => {
  panel = new BrowserWindow({ title: 'Lootsmith test panel', width: 440, height: 400, frame: false, transparent: true, resizable: false, skipTaskbar: true, alwaysOnTop: true, show: false, fullscreenable: false, backgroundColor: '#00000000' });
  panel.on('page-title-updated', (e, t) => { if (t === 'quit') return app.quit(); if (t === 'type') type(true); if (t === 'drag') { startDrag(); panel.webContents.executeJavaScript(`document.title='x'`); } if (t === 'done') { type(false); panel.webContents.executeJavaScript(`document.title='x';i.value`).then(v => log('typed', { value: v })); } });
  panel.webContents.on('console-message', e => log('page', { said: e.message }));
  await panel.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(PAGE));
  panelId = panel.getNativeWindowHandle().readUInt32LE(0);
  uIOhook.on('keyup', e => { if (e.keycode === K.D && down) { down = false; log('key let go'); } });
  uIOhook.on('keydown', e => { if (e.keycode === K.Escape && panel.isVisible()) { panel.hide(); log('hidden'); } });
  uIOhook.on('mouseup', () => { drag = null; });
  uIOhook.on('mousedown', e => has && log('mouse', { x: e.x, y: e.y }));
  const a = screen.getPrimaryDisplay().workArea; panel.setBounds({ x: a.x + a.width - 464, y: a.y + 200, width: 440, height: 400 }); panel.showInactive();
  setInterval(hover, 50); uIOhook.start(); connect(); log('ready', { panelId, platform: process.platform, screens: screen.getAllDisplays().map(d => `${d.bounds.width}x${d.bounds.height} at ${d.scaleFactor}`) });
});
app.on('window-all-closed', () => {});
app.on('will-quit', () => { globalShortcut.unregisterAll(); uIOhook.stop(); log('quit'); });
