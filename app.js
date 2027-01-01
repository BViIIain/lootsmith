// Lootsmith desktop app (Electron). Runs the local server, shows the main window, and adds the in-game
// price-check overlay: hover an item in Path of Exile 2 and press Ctrl+D.
// How the overlay works (same approach as Exiled Exchange 2):
//  1. A keyboard hook (uiohook-napi) sees Ctrl+D. It only acts while the Path of Exile 2 window is in front.
//  2. It presses Ctrl+Alt+C for you, once; PoE2 copies the hovered item's text to the clipboard.
//  3. The clipboard is read once, and the overlay asks the official trade site for prices.
const { app, BrowserWindow, clipboard, screen, shell, ipcMain, dialog, Tray, Menu, globalShortcut } = require('electron');
const { spawn } = require('child_process');
const path = require('path');

if (process.env.LOOTSMITH_TEST_PROFILE) app.setPath('userData', process.env.LOOTSMITH_TEST_PROFILE); // developer tests only: a separate copy
if (!app.requestSingleInstanceLock()) { app.quit(); return; }
app.setAppUserModelId('app.lootsmith.desktop'); // Windows: own taskbar icon and grouping

let fgStarted = 0, server, main, overlay, afkWin, hook, fg, tray, quitting = false, toldAboutTray = false;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const POE_TITLE = 'Path of Exile'; // the game window's title starts with this
// Only these sites open in your browser from the app; everything else is blocked.
const SAFE_LINK = /^mailto:hello@lootsmith\.app$|^https:\/\/((www\.pathofexile\.com|www\.poe2wiki\.net|poe2db\.tw)\/|lootsmith\.app\/(policy\.html|LICENSE\.txt|THIRD-PARTY-NOTICES\.txt)$|ko-fi\.com\/bvillain$|discord\.gg\/6wYuYku87c$|github\.com\/BViIIain\/lootsmith-releases\/issues\/new\?)/; // + Ko-fi, our Discord and the feedback forms

function guard(win) {
  win.webContents.setWindowOpenHandler(({ url }) => { const c = cardWindow(win, url); if (c) return c; if (SAFE_LINK.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(server.APP_URL)) { e.preventDefault(); if (SAFE_LINK.test(url)) shell.openExternal(url); } });
}

// ---------- item cards on their own ----------
// Shift on a listed item (pinCard in pc-ui.js) opens its card as a little window over the panel it came from, to drag anywhere.
// Opened by the page itself, so they all share its process: many of them cost little.
const sentBy = (e, ...wins) => wins.some(w => w && !w.isDestroyed() && e.sender === w.webContents); // each message only from the window it belongs to
const cards = new Map(); // window -> { id, from }
const cardsOf = from => [...cards.values()].filter(c => c.from === from).map(c => c.id);
const closeCards = from => { for (const [w, c] of [...cards]) if (c.from === from) w.close(); };
function cardWindow(from, url) {
  if (from === overlay && url === server.APP_URL + 'mark.html') return { action: 'allow', overrideBrowserWindowOptions: { width: MARK, height: MARK, frame: false, transparent: true, backgroundColor: '#00000000', resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, show: false, alwaysOnTop: true, webPreferences: pre } }; // it doesn't get the bridge by itself
  if (!url.startsWith(server.APP_URL + 'card.html#') || cards.has(from)) return null;
  const [x, y, w, h] = url.split('#')[1].split(',').map(Number); if (![x, y, w, h].every(Number.isFinite)) return { action: 'deny' };
  const z = server.settings().zoom || 1, b = from.getContentBounds(), area = screen.getDisplayMatching(b).workArea, height = Math.min(Math.round((h + 12) * z), area.height); // 6px round it for the shadow
  return { action: 'allow', overrideBrowserWindowOptions: { x: Math.round(b.x + (x - 6) * z), y: Math.max(area.y, Math.min(Math.round(b.y + (y - 6) * z), area.y + area.height - height)), width: Math.round((w + 12) * z), height,
    ...(from === overlay ? {} : { parent: from }), frame: false, // not a child of the panel: that takes the panel's own "always on top" away, and the game then covers it
    transparent: true, backgroundColor: '#00000000', resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, show: false, alwaysOnTop: from === overlay } };
}
function watchCards(win) {
  win.webContents.on('did-create-window', (w, { url }) => {
    if (url === server.APP_URL + 'mark.html') { guard(w); mark = w; w.on('closed', () => { if (mark === w) mark = null; }); return; }
    let id = url.split(',')[4] || ''; try { id = decodeURIComponent(id); } catch {} // a stray %
    guard(w); cards.set(w, { id, from: win });
    const tell = () => { if (!quitting && !win.isDestroyed()) win.webContents.send('cards', cardsOf(win)); };
    w.once('ready-to-show', () => { w.showInactive(); if (win === overlay) keepOnTop(); tell(); }); w.on('closed', () => { cards.delete(w); tell(); });
  });
}

// ---------- the Lootsmith symbol over the game ----------
// A small window with only the symbol (mark.html), there while the game is in front. Its menu opens Stash search and the guides in the pop-up.
// The pop-up's page opens it, so they share one process and it costs little memory.
let mark = null, markAsked = 0, markAt = null, markSize = [0, 0], grab = null;
const MARK = 52, markUp = () => !!mark && !mark.isDestroyed(); // the symbol with the room round it
const saveMark = patch => { try { server.setSettings(patch); } catch (e) { plog('symbol not saved: ' + e.message); } };
function placeMark() { // the symbol stays at markAt; what is open goes to its left, or up, when there is no room on the other side
  const z = server.settings().zoom || 1, s = Math.round(MARK * z), [w, h] = markSize.map(v => Math.max(s, Math.round(v * z))), a = screen.getDisplayNearestPoint(markAt).bounds;
  markAt = { x: Math.max(a.x, Math.min(markAt.x, a.x + a.width - s)), y: Math.max(a.y, Math.min(markAt.y, a.y + a.height - s)) };
  const left = markAt.x + w > a.x + a.width, up = markAt.y + h > a.y + a.height;
  mark.setBounds({ x: left ? markAt.x + s - w : markAt.x, y: up ? markAt.y + s - h : markAt.y, width: w, height: h });
  return { left, up, pin: !!server.settings().markPin };
}
const shutMark = () => { if (markUp()) mark.webContents.executeJavaScript('window.lsShut?.()').catch(() => {}); };
function syncMark() {
  const s = server.settings();
  if (!s.mark) { if (markUp()) mark.destroy(); mark = null; return; }
  if (!gameInFront) { if (markUp() && mark.isVisible()) { shutMark(); mark.hide(); } return; }
  if (!markUp()) { if (!overlay || overlay.isDestroyed()) return; if (Date.now() - markAsked > 5000) { markAsked = Date.now(); overlay.webContents.executeJavaScript("void open('mark.html', 'mark')", true).catch(() => {}); } return; }
  if (!mark.isVisible()) {
    const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).bounds; // until you drag it: the left edge of the screen you play on
    markAt = s.markAt || { x: a.x + 8, y: a.y + Math.round(a.height * 0.4) }; grab = null; placeMark(); mark.showInactive();
  }
  mark.setAlwaysOnTop(true, 'screen-saver'); mark.moveTop();
}
ipcMain.handle('mark', (e, what, w, h) => {
  if (!markUp() || e.sender !== mark.webContents) return;
  const c = screen.getCursorScreenPoint(); markAt ||= { x: 0, y: 0 }; // asked before it is first shown
  if (what === 'size') { if ([w, h].every(v => v > 0 && v < 1000)) markSize = [w, h]; }
  else if (what === 'grab') grab = { x: c.x - markAt.x, y: c.y - markAt.y };
  else if (what === 'drag') { if (grab) markAt = { x: c.x - grab.x, y: c.y - grab.y }; }
  else if (what === 'drop') { grab = null; saveMark({ markAt }); }
  else if (what === 'pin') saveMark({ markPin: !server.settings().markPin });
  else if (what === 'hide') return saveMark({ mark: false }); // its window goes with it
  else if (['stash', 'mine', 'gear', 'boss', 'maps', 'temple', 'bases'].includes(what)) showOverlay(what, 'open');
  return placeMark();
});

// ---------- which window is in front (a small PowerShell helper kept running) ----------
// Each question carries a number and the answer echoes it, so a late answer can never be mistaken for another.
function startFg() {
  // UTF-8, or window titles arrive garbled where Windows uses another alphabet
  const ps = `[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public static class Fg { [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n); }
"@
while ($null -ne ($l = [Console]::In.ReadLine())) { $sb = New-Object System.Text.StringBuilder 256; [void][Fg]::GetWindowText([Fg]::GetForegroundWindow(), $sb, 256); [Console]::Out.WriteLine($l + [char]9 + $sb.ToString()); [Console]::Out.Flush() }`;
  const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  const waiting = new Map(); let buf = '', n = 0;
  p.stdout.setEncoding('utf8').on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).replace(/\r$/, ''); buf = buf.slice(i + 1); const tab = line.indexOf('\t'); const w = waiting.get(line.slice(0, tab)); if (w) { waiting.delete(line.slice(0, tab)); w(line.slice(tab + 1)); } } });
  // the helper can die (Windows ends it, e.g. when the game closes): a write to it then fails, which must not crash the app
  p.stdin.on('error', () => {});
  // 'error' instead of 'exit' when it can't be started at all; watchGame then tries again
  const gone = () => { if (fg === api) fg = null; for (const w of waiting.values()) w(null); waiting.clear(); };
  p.on('exit', gone); p.on('error', e => { plog('window helper: ' + e.message); gone(); });
  const api = {
    title: () => new Promise(r => { if (!p.stdin.writable) return r(null); const id = String(++n); waiting.set(id, r); p.stdin.write(id + '\n'); setTimeout(() => { if (waiting.delete(id)) r(null); }, 1000); }),
    kill: () => p.kill(),
  };
  return api;
}

// A short log of recent price checks (cache/pricecheck.log), to see where one stopped if it ever does.
const LOG_FILE = () => path.join(process.env.LOOTSMITH_DATA || app.getPath('userData'), 'cache', 'pricecheck.log');
function plog(msg) {
  try {
    const f = LOG_FILE(), line = new Date().toLocaleTimeString() + ' ' + msg + '\n';
    let old = ''; try { old = require('fs').readFileSync(f, 'utf8').split('\n').slice(-200).join('\n'); } catch {}
    require('fs').mkdirSync(path.dirname(f), { recursive: true }); require('fs').writeFileSync(f, old + line);
  } catch {}
}

// ---------- price check hotkey ----------
// Exactly like Exiled Exchange 2: the price check key is registered only while Path of Exile 2 is the window in front
// (so it goes to Lootsmith, not the game, and works nowhere else). On a press, every key of the shortcut is released,
// then the copy keys are pressed so the game copies the hovered item, and its text is read from the clipboard.
// GGG's rules (pathofexile.com/developer/docs): one action in the game and one read of the clipboard for each key press.
// So: never a second copy, and the clipboard is emptied first instead of read, which also means your old text isn't put back.
// One addition: Windows sometimes stops delivering a registered key after the first use. The keyboard hook sees every
// press anyway, so if the shortcut is pressed in game and the registered key doesn't arrive, Lootsmith registers it
// again and runs the check itself.
// The gear check and My gear keys work the same way and open the same panel, showing their own view instead.
// On the build website the price check key works too, but apart from all this: no keys are pressed, it reads the item you
// copied there with the site's own Copy button. See siteCheck.
let busy = false, gameInFront = false, siteInFront = false, watchTimer = null;
const isGame = t => t.startsWith(POE_TITLE) && !/ [-—–] /.test(t); // not a folder or web page with that name: "… - Google Chrome"
const SITE = /^Builds - .*Path of Exile 2 - poe\.ninja\b/, PANEL = 'Lootsmith price check'; // window titles. shortcut: the site's English pages, add others if it gets them
const KEYS = { price: { of: () => server.settings().hotkey }, gear: { of: () => server.settings().gearHotkey }, mine: { of: () => server.settings().mineHotkey }, stash: { of: () => server.settings().stashHotkey } };
const CALLS = { price: 'lsCheck', gear: 'lsGear', mine: 'lsMine', site: 'lsSite', open: 'lsOpen', item: 'lsItem' }; // what the panel is asked to show // each also has: registered, lastFire, lastHookPress
const accelerator = h => [h.ctrl && 'Ctrl', h.alt && 'Alt', h.shift && 'Shift', h.key].filter(Boolean).join('+');
const keyName = () => accelerator(server.settings().hotkey); // the price check key as you set it, e.g. "Alt+1"
const unregister = k => { if (k.registered) globalShortcut.unregister(k.registered); k.registered = null; };
function register(kind, want) {
  const k = KEYS[kind]; unregister(k);
  if (!want) return;
  // A key on its own (F5) repeats while you hold it: that's one press. With Ctrl, Alt or Shift it can't, since those are let go before the copy.
  try { if (globalShortcut.register(want, () => { const at = Date.now(), held = !want.includes('+') && at - k.lastFire < 600; k.lastFire = at; if (!held) priceCheck('key pressed', kind); })) k.registered = want; else plog('could not register ' + want + ' (another program uses it?)'); }
  catch (e) { plog('register failed: ' + e.message); }
}
function syncHotkey() {
  const want = k => gameInFront || (siteInFront && k === KEYS.price) ? accelerator(k.of()) : null, stale = Object.entries(KEYS).filter(([, k]) => want(k) !== (k.registered || null) || (want(k) && !globalShortcut.isRegistered(want(k))));
  for (const [, k] of stale) unregister(k); // all of them first: the two keys may have been swapped
  for (const [kind, k] of stale) register(kind, want(k));
}
async function watchGame() { // checks twice a second which window is in front
  if (!fg) { if (!quitting && Date.now() - fgStarted > 5000) { fgStarted = Date.now(); fg = startFg(); } return; } // a dead helper is replaced
  const t = await fg.title();
  // The price panel counts as "in the game" too, so you can check the next item without clicking back first.
  const panelUp = overlayUp();
  if (t != null) { const onPanel = panelUp && t === PANEL; siteInFront = SITE.test(t) || (onPanel && siteInFront); const now = isGame(t) || (onPanel && !siteInFront); if (now !== gameInFront) { gameInFront = now; plog(now ? 'game in front: price check key active' : 'game not in front'); } }
  syncHotkey(); syncMark();
  if (panelUp) keepOnTop();
  checkAfk();
}

// ---------- AFK screen ----------
// When the game log says you went AFK (the game does this after a while without input, or with /afk), a panel with
// your session so far and a tip appears over the game. Moving the mouse, clicking or pressing a key hides it, and it
// stays hidden until you next go AFK. Settings can turn it off.
let afkPolled = 0, afkShownFor = null, afkMouse = null, afkInput = 0;
const afkUp = () => afkWin && !afkWin.isDestroyed() && afkWin.isVisible();
const hideAfk = () => { afkInput++; if (afkWin && !afkWin.isDestroyed()) afkWin.destroy(); afkWin = afkMouse = null; };
async function checkAfk() {
  if (afkUp() && !gameInFront) return hideAfk(); // you switched to another program
  if (afkUp()) { afkWin.setAlwaysOnTop(true, 'screen-saver'); afkWin.moveTop(); }
  if (Date.now() - afkPolled < 5000) return; // the log is read every 5 seconds
  afkPolled = Date.now();
  const since = server.settings().afkScreen ? await server.afkSince().catch(() => null) : null;
  if (!since) { afkShownFor = null; return hideAfk(); }
  if (since === afkShownFor || !gameInFront) return; // already shown (or closed) for this AFK spell
  afkShownFor = since;
  hideAfk(); afkMouse = screen.getCursorScreenPoint(); // one from an earlier spell goes first; moving the mouse counts from here on
  const input = afkInput, stop = () => input !== afkInput || (!gameInFront || afkWin.isDestroyed()) && (hideAfk(), true); // you came back, left the game or quit while it was loading
  await openAfk(); if (stop()) return;
  const pt = screen.getCursorScreenPoint(), area = screen.getDisplayNearestPoint(pt).workArea, z = server.settings().zoom || 1;
  const w = Math.min(Math.round(780 * z), area.width - 40), h = Math.min(Math.round(600 * z), area.height - 40);
  afkWin.setBounds({ x: area.x + Math.round((area.width - w) / 2), y: area.y + Math.round((area.height - h) / 2), width: w, height: h });
  await afkWin.webContents.executeJavaScript('window.lsAfk()').catch(() => {});
  if (stop()) return;
  afkWin.showInactive(); afkWin.setAlwaysOnTop(true, 'screen-saver'); afkWin.moveTop();
  plog('AFK screen shown');
}
// The game is "always on top" too, and whichever was activated last wins. The panel never takes focus, so it is put
// back on top (without focus) while it is open; otherwise it falls behind the game when you click elsewhere and back.
function keepOnTop() { if (!overlay || overlay.isDestroyed()) return; for (const w of [overlay, ...[...cards].filter(([, c]) => c.from === overlay).map(([w]) => w)]) { w.setAlwaysOnTop(true, 'screen-saver'); w.moveTop(); } } // its cards above it
// Backup path through the keyboard hook (see above).
function onHookKey(e) {
  if (!gameInFront && !siteInFront) return;
  const [kind, k] = Object.entries(KEYS).find(([, { of }]) => { const hk = of(); return e.keycode === hookKeys[hk.key] && !!e.ctrlKey === hk.ctrl && !!e.altKey === hk.alt && !!e.shiftKey === hk.shift; }) || [];
  if (!k || (siteInFront && kind !== 'price')) return;
  const at = Date.now(), repeat = at - (k.lastHookPress || 0) < 600; // holding the key repeats it: one press only
  k.lastHookPress = at;
  if (repeat) return;
  setTimeout(() => {
    if (!gameInFront && !(siteInFront && kind === 'price')) return; // you switched away meanwhile
    if (k.lastFire >= at - 50) return; // the registered key arrived: nothing to do
    plog('registered key did not arrive: registering it again');
    register(kind, accelerator(k.of())); k.lastFire = Date.now(); // if it still arrives late, it isn't a second press
    priceCheck('key pressed (keyboard hook)', kind);
  }, 120);
}
// Text on the clipboard, or '' (works whether clipboard.readText answers directly or with a promise).
const readClip = async () => { const t = await clipboard.readText(); return typeof t === 'string' ? t : ''; };
const isItem = t => /^\uFEFF?\s*(Item Class|Rarity|Класс предмета|Редкость|Clase de objeto|Rareza): /.test(t); // a stray BOM or blank line first is fine
let missed = null; // where the mouse was and when, if the last press copied nothing
async function priceCheck(how, kind = 'price') {
  if (busy) return; busy = true;
  const release = setTimeout(() => { busy = false; }, 3000); // never stay stuck if something hangs
  // Just switched from the game to the website? Then no keys may be pressed there. It answers in a few ms, and never holds up a check in game for long.
  let t = null;
  if (gameInFront && fg && SITE.test(t = await Promise.race([fg.title().catch(() => null), sleep(80)]) || '')) { gameInFront = false; siteInFront = true; if (kind !== 'price') { clearTimeout(release); busy = false; return; } }
  if (siteInFront) { // which window is in front is only checked twice a second: ask again now, so a quick switch to the game never shows the website's item
    t = t || fg && await fg.title().catch(() => null);
    if (t && isGame(t)) { siteInFront = false; gameInFront = true; }
    else { try { if (t && (SITE.test(t) || (overlayUp() && t === PANEL))) await siteCheck(); } catch (e) { plog('website price check failed: ' + e.message); } finally { clearTimeout(release); busy = false; } return; }
  }
  const hk = KEYS[kind].of();
  plog({ price: '', gear: 'gear check, ', mine: 'my gear, ', stash: 'stash search, ' }[kind] + how + ': ' + accelerator(hk));
  if (server.settings().keySound && overlay && !overlay.isDestroyed()) overlay.webContents.executeJavaScript('window.lsKey()').catch(() => {}); // heard at once: the copy can take a second
  try {
    // EE2: release every key of the shortcut (last first), then press the copy keys and let go 10 ms later (the game
    // was dropping instant releases). Ctrl+Alt+C is the game's advanced copy: it adds each modifier's prefix/suffix
    // tier and roll range, which the panel shows.
    if (typing) { stopTyping(); await sleep(50); } // a box in the panel had the keyboard: the copy keys must reach the game
    for (const k of [hk.key, ...(hk.shift ? ['Shift', 'ShiftRight'] : []), ...(hk.alt ? ['Alt', 'AltRight'] : []), ...(hk.ctrl ? ['Ctrl', 'CtrlRight'] : [])]) hook.keyToggle(hookKeys[k], 'up');
    // Some items (currency was one) gave nothing back to the advanced copy: pressing the key again on the same spot tries a plain Ctrl+C.
    const at = screen.getCursorScreenPoint(), plain = !!missed && Date.now() - missed.t < 20000 && Math.abs(at.x - missed.x) + Math.abs(at.y - missed.y) < 12; missed = null;
    await clipboard.clear(); // so whatever is on it next is this item
    await sleep(80); // other programs (Windows' own clipboard history) look at a clipboard that was just emptied, and the game can't put its item on it meanwhile
    const copy = async alt => {
      hook.keyToggle(hookKeys.Ctrl, 'down'); if (alt) hook.keyToggle(hookKeys.Alt, 'down');
      hook.keyTap(hookKeys.C);
      setTimeout(() => { if (alt) hook.keyToggle(hookKeys.Alt, 'up'); hook.keyToggle(hookKeys.Ctrl, 'up'); }, 10);
      // Only asks whether there is any text yet, which doesn't read it; then it is read, once
      for (let waited = 0; waited < 700; waited += 48) { await sleep(48); if (await clipboard.has('text/plain')) return readClip(); }
      return '';
    };
    let text = await copy(!plain);
    if (!isItem(text) && kind === 'stash') return showOverlay('stash', 'open'); // no item under the mouse: the whole search
    if (!isItem(text) && !plain) missed = { t: Date.now(), ...at };
    if (!isItem(text) && kind === 'mine') return showOverlay('', kind); // no item under the mouse: just show what is saved
    if (!isItem(text)) {
      // only the label of an unexpected first line is logged, never other clipboard text
      const label = (text.match(/^\s*([A-Za-z' ]{2,30}):/) || [])[1];
      plog(!text ? 'the game copied nothing' + (plain ? ' with plain Ctrl+C' : '') + ': is the mouse over the item? If it is, press the key again' : 'copied text was not an item' + (label ? ` (it starts with "${label}:")` : ''));
      showOverlay('', kind); // the gear check says so; the price check shows your last one again
      return;
    }
    text = text.replace(/^\uFEFF?\s*/, '');
    plog('item copied' + (plain ? ' with plain Ctrl+C' : '') + ': ' + (text.split(/\r?\n/)[2] || '').trim());
    showOverlay(text, kind === 'stash' ? 'item' : kind);
  } catch (e) { plog('price check failed: ' + e.message); }
  finally { clearTimeout(release); busy = false; }
}

// The website's copy starts with "Rarity:", the game's with "Item Class:", so an item copied in game is never taken for one from here.
// It is taken off the clipboard once read: every check needs a new Copy, so an old item can't come back.
let siteRead = 0; // when a website item was last read
async function siteCheck() {
  if (typing) stopTyping();
  const text = (await readClip()).trim(), ok = /^Rarity: /.test(text);
  // the key held a little long comes again (after up to a second): with nothing new copied, the price stays
  if (ok || Date.now() - siteRead < 1100) siteRead = Date.now();
  if (!ok && siteRead > Date.now() - 50) return;
  if (ok) await clipboard.clear();
  plog('website: ' + (ok ? 'item copied' : 'no item copied'));
  showOverlay(ok ? text : '', 'site');
}

// My gear beside the gear check: the window grows towards the middle of the screen, so the gear check itself stays where it is.
let side = 0; // -1: My gear is on its left, 1: on its right, 0: not shown
const sideW = z => Math.round(356 * z), panelX = b => b.x + (side < 0 ? sideW(server.settings().zoom || 1) : 0); // where the gear check itself starts
// The Temple planner needs a wide window: rooms, map and information side by side. narrow: where the pop-up goes back to after it.
let wide = false, narrow = null;
function placePanel({ x, y, height }) {
  const z = server.settings().zoom || 1, w = Math.round(424 * z);
  if (wide) { const a = screen.getDisplayMatching({ x, y, width: w, height }).workArea, at = placeIn(a), full = 1280 * z * (server.settings().templeSize || 1), width = Math.min(Math.round(full), a.width - 40), h = Math.min(Math.max(height, Math.round(full * 0.55)), Math.round(a.height * 0.94));
    return overlay.setBounds({ x: Math.max(a.x, Math.min(at ? at.x : a.x + Math.round((a.width - width) / 2), a.x + a.width - width)), y: Math.max(a.y, Math.min(at ? at.y : a.y + Math.round((a.height - h) / 2), a.y + a.height - h)), width, height: h }); } if (!side) return overlay.setBounds({ x, y, width: w, height });
  const a = screen.getDisplayMatching({ x, y, width: w, height }).workArea, all = w + sideW(z); side = x + w / 2 > a.x + a.width / 2 ? -1 : 1;
  overlay.setBounds({ x: Math.max(a.x, Math.min(side < 0 ? x - sideW(z) : x, a.x + a.width - all)), y, width: all, height });
}
ipcMain.handle('overlay:side', (e, on) => {
  if (!overlay || overlay.isDestroyed() || e.sender !== overlay.webContents) return 0;
  if (!!side !== !!on) { const b = overlay.getBounds(), x = panelX(b); side = on ? 1 : 0; placePanel({ x, y: b.y, height: b.height }); }
  return side;
});
ipcMain.on('overlay:wide', (e, on) => {
  if (!overlay || overlay.isDestroyed() || e.sender !== overlay.webContents || wide === !!on) return;
  const b = overlay.getBounds(); if (on) narrow = { x: panelX(b), y: b.y }; wide = !!on; placePanel({ x: b.x, y: b.y, ...(on ? {} : narrow), height: b.height });
});
// A corner of the wide window is dragged: everything in it grows or shrinks together, and the opposite corner stays where it is.
let pull = null;
ipcMain.on('overlay:corner', (e, what, corner) => {
  if (!overlay || overlay.isDestroyed() || e.sender !== overlay.webContents || !wide) return void (pull = null);
  const c = screen.getCursorScreenPoint(), full = 1280 * (server.settings().zoom || 1);
  if (what === 'grab') pull = { b: overlay.getBounds(), c, west: /w/.test(corner), north: /n/.test(corner) };
  else if (what === 'drag' && pull) {
    const { b, west, north } = pull, a = screen.getDisplayMatching(b).workArea, dx = (c.x - pull.c.x) * (west ? -1 : 1), dy = (c.y - pull.c.y) * (north ? -1 : 1);
    const room = Math.min((west ? b.x + b.width - a.x : a.x + a.width - b.x) / b.width, (north ? b.y + b.height - a.y : a.y + a.height - b.y) / b.height, a.height * 0.94 / b.height); // not past the edge of the screen
    const k = Math.max(full * 0.5 / b.width, Math.min(1 + (dx * b.width + dy * b.height) / (b.width ** 2 + b.height ** 2), Math.max(1, room))), width = Math.round(b.width * k), height = Math.round(b.height * k);
    overlay.setBounds({ x: west ? b.x + b.width - width : b.x, y: north ? b.y + b.height - height : b.y, width, height });
  } else if (what === 'drop' && pull) {
    const b = overlay.getBounds(), moved = b.width !== pull.b.width; pull = null;
    if (moved) try { server.setSettings({ templeSize: b.width / full, templeAt: { x: b.x, y: b.y } }); } catch (err) { plog('size not saved: ' + err.message); }
  }
});
function showOverlay(text, kind = 'price') {
  if (!overlay || overlay.isDestroyed()) return;
  const pt = screen.getCursorScreenPoint(), area = screen.getDisplayNearestPoint(pt).workArea, b = overlay.getBounds(), was = wide && narrow ? narrow.x : panelX(b); if (kind !== 'gear') side = 0;
  if (!wide) narrow = { x: was, y: b.y }; wide = kind === 'open' && text === 'temple';
  const z = server.settings().zoom || 1, w = Math.round(424 * z), h = overlay.isVisible() ? overlay.getBounds().height : Math.min(Math.round(340 * z), area.height - 40); // grows to fit (overlay:size)
  // Open on the side away from the item, like EE2, so the item tooltip stays visible.
  const x = pt.x - area.x > area.width / 2 ? area.x + 24 : area.x + area.width - w - 24;
  const at = placeIn(area); // where you dragged it last
  // already open on that side (or the mouse is on it): it stays exactly where it is
  const over = pt.x >= b.x && pt.x <= b.x + b.width && pt.y >= b.y && pt.y <= b.y + b.height;
  if (at) placePanel({ ...at, height: h });
  else if (!overlay.isVisible() || !(over || Math.abs(was - x) <= 2)) placePanel({ x, y: area.y + Math.round((area.height - h) / 2), height: h });
  else placePanel({ x: was, y: b.y, height: h });
  overlay.webContents.executeJavaScript(`window.${CALLS[kind]}(${JSON.stringify(text)})`).catch(() => {});
  overlay.showInactive(); // the game keeps the keyboard
  keepOnTop();
}
// The place you dragged the pop-up to, if that is still on this screen; else null and it picks the side away from the item.
const placeIn = a => { const p = server.settings()[wide ? 'templeAt' : 'panelAt']; return p && p.x > a.x - 200 && p.x < a.x + a.width - 100 && p.y >= a.y - 10 && p.y < a.y + a.height - 100 ? p : null; };
const overlayUp = () => !!overlay && !overlay.isDestroyed() && overlay.isVisible();
let pinned = false; // the pin in the pop-up: it stays until its own ✕
ipcMain.on('overlay:pin', (e, on) => { if (overlay && e.sender === overlay.webContents) pinned = !!on; });
const held = () => pinned || cardsOf(overlay).length > 0; // cards of its own keep it open too
const hideOverlay = () => { if (!overlayUp()) return; closeCards(overlay); overlay.hide(); if (typing) { typing = false; overlay.setFocusable(false); } };
// Typing a number into the panel: only then may it take the keyboard, and it gives it back to the game (the window
// under it) as soon as the box is left. A panel that kept focus stopped the price check key working (see focusable).
let typing = false;
const stopTyping = () => { typing = false; overlay.blur(); overlay.setFocusable(false); keepOnTop(); };
ipcMain.handle('overlay:typing', (e, on) => {
  if (!overlayUp() || e.sender !== overlay.webContents || !!on === typing) return;
  if (!on) return stopTyping();
  typing = true; overlay.setFocusable(true); overlay.focus();
});

let hookKeys;
function startHook() {
  try {
    const { uIOhook, UiohookKey } = require('uiohook-napi');
    hook = uIOhook; hookKeys = UiohookKey;
    // any input means you're back: the AFK screen goes
    uIOhook.on('mousemove', () => { if (!afkMouse) return; const p = screen.getCursorScreenPoint(); if (Math.abs(p.x - afkMouse.x) + Math.abs(p.y - afkMouse.y) > 30) hideAfk(); });
    uIOhook.on('keydown', () => hideAfk()); uIOhook.on('mousedown', () => hideAfk()); uIOhook.on('wheel', () => hideAfk());
    uIOhook.on('keydown', e => { if (e.keycode === UiohookKey.Escape) { shutMark(); if (!typing && !held()) hideOverlay(); } else onHookKey(e); }); // Esc in a box only cancels the edit
    // Shift keeps the listed item's card open in the panel, which can't hear keys itself
    uIOhook.on('keydown', e => { if ((e.keycode === UiohookKey.Shift || e.keycode === UiohookKey.ShiftRight) && overlayUp()) { const p = screen.getCursorScreenPoint(), b = overlay.getBounds(); if (p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height) overlay.webContents.executeJavaScript('window.lsShift()', true).catch(() => {}); } });
    uIOhook.on('mousedown', () => { if (!markUp() || !mark.isVisible()) return; const b = mark.getBounds(), p = screen.getCursorScreenPoint(); if (p.x < b.x || p.x > b.x + b.width || p.y < b.y || p.y > b.y + b.height) shutMark(); });
    uIOhook.on('mousedown', e => { // clicking back into the game closes the overlay; clicks on other screens don't
      if (!overlayUp()) return; if (held()) return void setTimeout(() => { if (overlayUp()) keepOnTop(); }, 80); // the click brought the game forward
      const b = overlay.getBounds(), p = screen.screenToDipPoint({ x: e.x, y: e.y });
      if (screen.getDisplayNearestPoint(p).id !== screen.getDisplayMatching(b).id) return;
      if (p.x < b.x || p.x > b.x + b.width || p.y < b.y || p.y > b.y + b.height) hideOverlay();
    });
    uIOhook.start();
    return true;
  } catch (e) { console.log('Keyboard hook unavailable:', e.message); return false; }
}

// ---------- windows ----------
const pre = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false };
// Made when you go AFK and thrown away when you're back: kept hidden, it only took memory.
async function openAfk() {
  const w = afkWin = new BrowserWindow({ width: 780, height: 600, frame: false, transparent: true, resizable: false, skipTaskbar: true, alwaysOnTop: true, focusable: false,
    show: false, fullscreenable: false, backgroundColor: '#00000000', webPreferences: pre });
  guard(w); w.setIgnoreMouseEvents(true); // it only shows things: clicks go through to the game
  await w.loadURL(server.APP_URL + 'afk.html').catch(() => {});
  if (!w.isDestroyed()) w.webContents.setZoomFactor(server.settings().zoom || 1);
}
function createWindows() {
  const icon = path.join(__dirname, 'build', 'icon.ico');
  main = new BrowserWindow({ width: 1440, height: 900, minWidth: 900, minHeight: 600, backgroundColor: '#141110', title: 'Lootsmith', autoHideMenuBar: true, show: false, icon, webPreferences: pre });
  guard(main); watchCards(main);
  main.once('ready-to-show', () => main.show());
  // Closing the window keeps Lootsmith running in the tray, so price checks still work in game.
  main.on('close', e => {
    if (quitting) return;
    e.preventDefault(); closeCards(main); main.hide();
    if (!toldAboutTray && tray) { toldAboutTray = true; tray.displayBalloon({ iconType: 'info', title: server.say('Lootsmith is still running'), content: server.say(`${keyName()} price checks keep working in game. Right-click the Lootsmith icon here to quit.`) }); }
  });
  tray = new Tray(icon);
  const tip = () => tray.setToolTip(server.say(`Lootsmith: hover an item in game and press ${keyName()}`));
  const menu = () => tray.setContextMenu(Menu.buildFromTemplate([{ label: server.say('Open Lootsmith'), click: showMain }, { type: 'separator' }, { label: server.say('Quit Lootsmith'), click: () => { quitting = true; app.quit(); } }]));
  tip(); menu(); server.onSettings(tip);
  let langWas = server.settings().lang; server.onSettings(() => { const l = server.settings().lang; if (l === langWas) return; langWas = l; menu(); if (!overlay.isDestroyed()) { closeCards(overlay); overlay.reload(); if (markUp()) mark.reload(); } }); // the main window reloads itself
  tray.on('click', showMain);
  main.loadURL(server.APP_URL);

  // focusable: false — clicking the panel must never take the keyboard from the game. Otherwise the hidden panel kept
  // focus after Esc, the game stopped getting keys, and the price check key stopped working.
  overlay = new BrowserWindow({ width: 440, height: 700, frame: false, transparent: true, resizable: false, skipTaskbar: true, alwaysOnTop: true, focusable: false,
    show: false, fullscreenable: false, backgroundColor: '#00000000', webPreferences: pre });
  guard(overlay); watchCards(overlay);
  overlay.on('close', e => { if (!quitting) { e.preventDefault(); hideOverlay(); } }); // Alt+F4 while typing in a box only hides it
  overlay.on('moved', () => { const b = overlay.getBounds(), x = panelX(b), { y } = b; try { server.setSettings(wide ? { templeAt: { x: b.x, y } } : { panelAt: { x, y } }); } catch (e) { plog('place not saved: ' + e.message); } }); // only when you drag it, not when Lootsmith places it
  overlay.loadURL(server.APP_URL + 'overlay.html');
  let zoomWas; const applyZoom = () => { const z = server.settings().zoom || 1; if (z !== zoomWas) { zoomWas = z; closeCards(main); closeCards(overlay); } // their windows were sized for the old one
    for (const w of [main, overlay, afkWin, mark]) if (w && !w.isDestroyed()) w.webContents.setZoomFactor(z); };
  main.webContents.on('did-finish-load', applyZoom); overlay.webContents.on('did-finish-load', applyZoom);
  server.onSettings(applyZoom);
}

ipcMain.on('overlay:hide', e => { if (sentBy(e, overlay)) hideOverlay(); });
ipcMain.on('main:show', e => { if (sentBy(e, overlay)) showMain(); }); // Try crafting this, in the gear check
// The panel reports how tall its contents are (CSS pixels); the window fits them, centred, never taller than the screen.
ipcMain.on('overlay:size', (e, cssHeight) => {
  if (!sentBy(e, overlay) || pull || !Number.isFinite(cssHeight)) return;
  const b = overlay.getBounds(), area = screen.getDisplayMatching(b).workArea, z = server.settings().zoom || 1;
  const h = Math.max(200, Math.min(Math.round(cssHeight * z), Math.round(area.height * (wide ? 0.94 : 0.82)))); // the rest scrolls: it shouldn't fill the screen
  // keep the top edge still (re-centring made the panel jump on every change); move up only to stay on screen
  const at = placeIn(area), y = at ? Math.max(area.y, Math.min(at.y, area.y + area.height - h)) : Math.max(area.y + 20, Math.min(b.y, area.y + area.height - 20 - h));
  if (Math.abs(h - b.height) > 2 || y !== b.y) overlay.setBounds({ ...b, y, height: h });
});
ipcMain.handle('pickGame', async e => { if (!sentBy(e, main)) return null; const r = await dialog.showOpenDialog(main, { title: server.say('Your Path of Exile 2 folder'), properties: ['openDirectory'] }); return r.canceled ? null : r.filePaths[0]; });
// Copy buttons in the price panel: only one line that starts with "@Name " (a whisper), a stash search in quotes or a currency's name (a capital, then only letters) can be put on the clipboard. Trade messages come in several languages.
ipcMain.handle('copy', async (e, text) => { const ok = sentBy(e, main, overlay) && typeof text === 'string' && text.length <= 500 && /^(@\S+ \S.*|"[^"\n]+"( "[^"\n]+")*|\p{Lu}[\p{L}\p{M} '’«»:-]{1,79})$/u.test(text); if (ok) await clipboard.writeText(text); return ok; });
ipcMain.on('open', (e, url) => { if (sentBy(e, main, overlay) && typeof url === 'string' && SAFE_LINK.test(url)) shell.openExternal(url); });

// ---------- updates ----------
// The installed app checks the public releases page (package.json build.publish) at start and every 4 hours. A new
// version downloads in the background, then you're asked "Restart now / Later" (Later installs it when Lootsmith
// closes). The question never pops up while you're in the game: it waits until you've left it.
// With "Install updates by itself" off in Settings, nothing downloads until you press Update now.
let updater = null, updateState = { status: 'idle' }, wanted = false; // wanted: you pressed Update now
const updateMode = () => { if (updater) updater.autoDownload = updater.autoInstallOnAppQuit = server.settings().autoUpdate; if (updater && wanted) updater.autoInstallOnAppQuit = true; }; // you asked for this one: Later installs it on closing
// Every change is sent to the main window: the light under Settings, and the "Updating…" screen at start.
function setUpdate(s) { updateState = s; if (main && !main.isDestroyed()) main.webContents.send('update:changed', { ...s, current: app.getVersion() }); }
function startUpdates() {
  if (!app.isPackaged) { updateState = { status: 'dev' }; return; } // a development copy doesn't update itself
  updater = require('electron-updater').autoUpdater;
  updateMode();
  updater.on('checking-for-update', () => { if (updateState.status !== 'ready' && !updateState.startup) setUpdate({ status: 'checking' }); });
  // The check when Lootsmith starts installs any update straight away (it restarts by itself, in a few seconds), so
  // everyone plays on the current version. Updates found later, mid-session, still ask first.
  let atStart = true;
  updater.on('update-available', info => { const auto = updater.autoDownload; setUpdate({ status: auto ? 'downloading' : 'available', percent: 0, version: info.version, startup: auto && atStart }); if (!auto) atStart = false; });
  updater.on('update-not-available', () => { setUpdate({ status: 'current' }); atStart = false; });
  updater.on('download-progress', p => setUpdate({ ...updateState, status: 'downloading', percent: Math.round(p.percent) }));
  updater.on('error', e => { atStart = wanted = false; if (updateState.status !== 'ready') setUpdate({ status: 'error', message: String(e && e.message || e).split('\n')[0].slice(0, 160) }); });
  updater.on('update-downloaded', info => {
    // The game is already in front: never close mid-game, ask once you've left it (askToRestart waits for that).
    const now = (atStart || wanted) && !gameInFront; atStart = false;
    setUpdate({ status: 'ready', version: info.version, startup: now });
    // At start: install straight away with the installer's own progress window showing (not silent), then reopen,
    // so it doesn't look like Lootsmith crashed. A short pause first lets the "Installing…" screen be read.
    if (now) { quitting = true; setTimeout(() => updater.quitAndInstall(false, true), 1500); } else askToRestart();
  });
  const check = () => updater.checkForUpdates().catch(() => {});
  check(); setInterval(check, 4 * 3600 * 1000);
}
let asking = false;
async function askToRestart() {
  if (asking || quitting || updateState.status !== 'ready') return;
  if (gameInFront) return setTimeout(askToRestart, 30 * 1000); // not mid-game
  asking = true;
  const { response } = await dialog.showMessageBox(main && !main.isDestroyed() && main.isVisible() ? main : null, { type: 'info', title: server.say('Lootsmith update'),
    message: server.say(`Lootsmith ${updateState.version} is ready to install`), detail: server.say('Restart now to update, or choose Later and it installs the next time Lootsmith closes.'),
    buttons: [server.say('Restart now'), server.say('Later')], defaultId: 0, cancelId: 1 });
  asking = false;
  if (response === 0) installUpdate();
}
function installUpdate() {
  if (updater && updateState.status === 'ready') { quitting = true; updater.quitAndInstall(); }
  else if (updater && updateState.status === 'available') { wanted = updater.autoInstallOnAppQuit = true; setUpdate({ ...updateState, status: 'downloading', startup: true }); updater.downloadUpdate().catch(() => {}); }
}
ipcMain.handle('update:check', async e => {
  if (!sentBy(e, main)) return null;
  if (!updater) return { status: 'dev', current: app.getVersion() };
  if (!['ready', 'downloading', 'checking'].includes(updateState.status)) await updater.checkForUpdates().catch(() => {});
  return { ...updateState, current: app.getVersion() };
});
ipcMain.handle('update:state', e => sentBy(e, main) ? { ...updateState, current: app.getVersion() } : null);
// ---------- the optional trade site login ----------
let trade = null;
ipcMain.handle('login', async (e, what) => {
  if (!sentBy(e, main) || !trade) return null;
  if (what === 'open') trade.open(); else if (what === 'out') await trade.out();
  return trade.state();
});
async function startLogin() {
  const pc = require('./pricecheck.js');
  trade = require('./login.js')({ dir: process.env.LOOTSMITH_DATA, parent: () => main, title: server.say('Log in to the trade site'), icon: path.join(__dirname, 'build', 'icon.ico'),
    changed: s => { pc.useLogin(s === 'in' ? trade : null); plog('trade site login: ' + { in: 'on', out: 'off', ended: 'ended' }[s]); if (main && !main.isDestroyed()) main.webContents.send('login:changed', s); } });
  await trade.start();
}
ipcMain.on('update:install', e => { if (sentBy(e, main)) installUpdate(); });

function showMain() { if (!main) return; if (main.isMinimized()) main.restore(); main.show(); main.focus(); }
app.on('second-instance', showMain);
app.on('before-quit', () => { quitting = true; });
app.whenReady().then(async () => {
  try {
    process.env.LOOTSMITH_DATA = process.env.LOOTSMITH_DATA || app.getPath('userData'); // prices and caches stay with each user
    try { process.env.LOOTSMITH_DOCS = app.getPath('documents'); } catch {} // where Windows says Documents is, wherever it was moved
    server = require('./server.js');
    await server.start({ embedded: true });
  } catch (e) {
    dialog.showErrorBox('Lootsmith', e.code === 'EADDRINUSE'
      ? 'Another program is using port 47777, which Lootsmith needs. Restart your PC, or close that program, then start Lootsmith again.'
      : 'Lootsmith could not start: ' + e.message);
    return app.quit();
  }
  // test builds 1.9.77-1.9.79 kept a pathofexile.com sign-in here; that feature is gone, so forget it
  try { require('fs').rmSync(path.join(app.getPath('userData'), 'Partitions', 'poe'), { recursive: true, force: true }); } catch {}
  createWindows();
  startLogin().catch(e => plog('login: ' + e.message));
  startUpdates(); server.onSettings(updateMode);
  if (startHook()) { fg = startFg(); watchTimer = setInterval(watchGame, 500); server.onSettings(() => { syncHotkey(); syncMark(); }); }
  if (process.env.LOOTSMITH_SELFTEST) selfTest(); // shortcut: developer check only, needs LOOTSMITH_TEST_PROFILE too
});
app.on('will-quit', () => { globalShortcut.unregisterAll(); try { hook && hook.stop(); } catch {} fg && fg.kill(); });

// Opens the overlay with a sample item and saves a picture of it, to check the overlay without the game.
async function selfTest() {
  if (!process.env.LOOTSMITH_TEST_PROFILE) { console.log('Self-test needs LOOTSMITH_TEST_PROFILE (it changes settings).'); return app.quit(); }
  const fs = require('fs');
  await sleep(2500);
  showOverlay(fs.readFileSync(process.env.LOOTSMITH_SELFTEST, 'utf8'));
  await sleep(7000);
  fs.writeFileSync(process.env.LOOTSMITH_SELFTEST + '.txt', await overlay.webContents.executeJavaScript('document.body.innerText'));
  const shot = async (w, f) => { try { const img = await Promise.race([w.webContents.capturePage(), sleep(3000).then(() => null)]); if (img) fs.writeFileSync(f, img.toPNG()); } catch {} }; // pictures are optional
  await shot(overlay, process.env.LOOTSMITH_SELFTEST + '.png');
  // the listings view too (Search pressed, page scrolled down)
  await overlay.webContents.executeJavaScript("document.querySelector('[data-go]')?.click(); setTimeout(() => { const o = document.getElementById('out'); o.scrollTop = o.scrollHeight; }, 300)").catch(() => {});
  await sleep(1500); await shot(overlay, process.env.LOOTSMITH_SELFTEST + '-list.png');
  // custom price check key: switch to Ctrl+T and check which key presses count (no real keys are pressed)
  await main.webContents.executeJavaScript("fetch('/api/settings', { method: 'POST', headers: { 'x-lootsmith-token': document.querySelector('meta[name=lootsmith-token]').content, 'content-type': 'application/json' }, body: JSON.stringify({ hotkey: { key: 'T', ctrl: true }, zoom: 1.5 }) }).then(r => r.json())");
  await sleep(300);
  // the key is taken only while the game is in front (no real keys are pressed here)
  clearInterval(watchTimer); // keep the real game watcher out of this check
  gameInFront = true; syncHotkey(); const inGame = KEYS.price.registered + ' and gear ' + KEYS.gear.registered + ' registered=' + globalShortcut.isRegistered('Ctrl+T');
  gameInFront = false; syncHotkey(); const outside = 'registered=' + globalShortcut.isRegistered('Ctrl+T');
  const z = main.webContents.getZoomFactor();
  fs.appendFileSync(process.env.LOOTSMITH_SELFTEST + '.txt', `\nHOTKEY: game in front: ${inGame} | game not in front: ${outside} | zoom=${z}\n`);
  main.close(); await sleep(800); // closing should only hide the window
  fs.appendFileSync(process.env.LOOTSMITH_SELFTEST + '.txt', `\nTRAY: window kept=${!main.isDestroyed()} visible=${main.isVisible()} tray=${!!tray}\n`);
  app.quit();
}
