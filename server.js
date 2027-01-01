// Lootsmith local app server (127.0.0.1 only). Serves the app, refreshes live data hourly, reads the game log
// for your level and zone, and saves the filter straight into Documents\My Games\Path of Exile 2.
// Started by Launch.bat: inside the Lootsmith desktop app (app.js), or on its own with the app in a browser window,
// in which case it stops by itself a minute after that window closes.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { exec } = require('child_process');
const { refresh, readOld, dataFile, readHistory, leagueList, INFO_FILE, infoStale, ANOINTS_FILE, ESSENCES_FILE } = require('./update-prices.js');
const Core = require('./core.js');
const pc = require('./pricecheck.js');
const { WHITE_BASES } = require('./bases-data.js');
const exchange = require('./exchange.js');
const { createJournal, said, LEVEL_UP, JOINED, heroClass } = require('./journal.js');
const mygear = require('./mygear.js');

const PORT = +process.env.LOOTSMITH_PORT || 47777, HOST = '127.0.0.1', APP_URL = `http://${HOST}:${PORT}/`;
const TOKEN = crypto.randomBytes(16).toString('hex');
const STATIC = { '/': 'index.html', '/index.html': 'index.html', '/core.js': 'core.js', '/craft.js': 'craft.js', '/data.js': 'data.js', '/anoints.js': 'anoints.js', '/essences.js': 'essences.js', '/boss-data.js': 'boss-data.js', '/rewards.js': 'rewards.js', '/map-data.js': 'map-data.js', '/bases-data.js': 'bases-data.js', '/stash.js': 'stash.js', '/temple.js': 'temple.js', '/overlay.html': 'overlay.html', '/ingame.js': 'ingame.js', '/mark.html': 'mark.html', '/afk.html': 'afk.html', '/card.html': 'card.html', '/tips.js': 'tips.js', '/pc-ui.js': 'pc-ui.js', '/lang.js': 'lang.js', '/lang/ru.js': 'lang/ru.js', '/lang/ru-game.js': 'lang/ru-game.js', '/lang/es.js': 'lang/es.js', '/lang/es-game.js': 'lang/es-game.js', '/help.js': 'help.js', '/help/filter.jpg': 'help/filter.jpg', '/help/looks.jpg': 'help/looks.jpg', '/help/market.jpg': 'help/market.jpg', '/help/guides.jpg': 'help/guides.jpg', '/help/pricecheck.jpg': 'help/pricecheck.jpg', '/help/gearcheck.jpg': 'help/gearcheck.jpg', '/help/mygear.jpg': 'help/mygear.jpg', '/help/waystone.jpg': 'help/waystone.jpg', '/help/sim.jpg': 'help/sim.jpg', '/help/guideme.jpg': 'help/guideme.jpg', '/help/chances.jpg': 'help/chances.jpg', '/icon.svg': 'build/icon.svg' };
const REFRESH_MS = 15 * 60 * 1000; // market refresh; unchanged data costs almost nothing (see update-prices.js)
const log = (...a) => console.log(new Date().toLocaleTimeString(), ...a);

// ---------- settings (display size, price check key, league), saved on this PC ----------
const SETTINGS_FILE = path.join(process.env.LOOTSMITH_DATA || __dirname, 'cache', 'settings.json');
// Your loot filter choices (tiers, looks, presets), kept on disk: the window's own storage is written lazily and was
// lost when the app was closed hard (an update, a crash). Updates never touch this folder.
const PROFILE_FILE = path.join(process.env.LOOTSMITH_DATA || __dirname, 'profile.json');
const readProfile = () => { try { return JSON.stringify(JSON.parse(fs.readFileSync(PROFILE_FILE, 'utf8'))); } catch { return 'null'; } }; // parsed first: it becomes part of the page's script
// Everything else the windows remember (price alerts, waystone avoid list, price unit, price check choices...), for
// the same reason. Each page restores it before its own scripts run, and sends every change back.
const PREFS_FILE = path.join(process.env.LOOTSMITH_DATA || __dirname, 'prefs.json');
const readPrefs = () => { try { const p = JSON.parse(fs.readFileSync(PREFS_FILE, 'utf8')); return p && typeof p === 'object' && !Array.isArray(p) ? p : {}; } catch { return {}; } };
const PREFS_SCRIPT = prefs => `<script>(() => { const P = ${JSON.stringify(prefs).replace(/</g, '\\u003c')}, ls = localStorage, set = Storage.prototype.setItem, del = Storage.prototype.removeItem;
  for (const k in P) if (typeof P[k] === 'string') set.call(ls, k, P[k]);
  const mine = k => /^lootsmith\\./.test(k) && !/^lootsmith\\.v\\d$/.test(k); // the filter profile has its own file
  let t; const send = leaving => { clearTimeout(t); t = 0; const o = {}; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (mine(k)) o[k] = ls.getItem(k); }
    const body = JSON.stringify(o); // keepalive outlives the page, but browsers refuse it over 64 KB
    fetch('/api/prefs', { method: 'POST', keepalive: leaving === true && new Blob([body]).size < 60000, headers: { 'x-lootsmith-token': document.querySelector('meta[name=lootsmith-token]').content, 'content-type': 'application/json' }, body }).catch(() => {}); };
  const later = k => { if (mine(String(k))) { clearTimeout(t); t = setTimeout(send, 300); } };
  Storage.prototype.setItem = function (k, v) { set.call(this, k, v); if (this === ls) later(k); };
  Storage.prototype.removeItem = function (k) { del.call(this, k); if (this === ls) later(k); };
  addEventListener('pagehide', () => { if (t) send(true); });
  if (!Object.keys(P).length) t = setTimeout(send, 2000); // first start with this version: copy what this window already remembers
})();</script>`;
const DEFAULT_SETTINGS = { zoom: 1, lang: 'en', league: null, afkScreen: true, keySound: true, autoUpdate: true, gearHotkey: null, mineHotkey: null, stashHotkey: null, mark: true, markAt: null, markPin: false, panelAt: null, templeAt: null, templeSize: 1, gameLog: null, hotkey: { key: 'D', ctrl: true, alt: false, shift: false } }; // league null = current league; gameLog null = the game played last
const HOTKEY_KEYS = /^([A-Z0-9]|F([1-9]|1[0-2]))$/;
let settings = (() => { try { return { ...DEFAULT_SETTINGS, ...JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')) }; } catch { return { ...DEFAULT_SETTINGS }; } })();
try { settings.hotkey = checkHotkey(settings.hotkey); } catch { settings.hotkey = DEFAULT_SETTINGS.hotkey; } // a saved key that isn't allowed goes back to Ctrl+D
['gearHotkey', 'mineHotkey', 'stashHotkey'].forEach((k, i, all) => { try { if (settings[k]) settings[k] = checkHotkey(settings[k]); if (['hotkey', ...all.slice(0, i)].some(o => sameKey(settings[k], settings[o]))) settings[k] = null; } catch { settings[k] = null; } });
// The gear check, My gear and Stash search keys. Until you pick them they sit next to the price check key: Alt+1 gives Alt+2, Alt+3 and Alt+4, Ctrl+D gives Ctrl+G, Ctrl+M and Ctrl+B.
function sameKey(a, b) { return !!a && !!b && ['key', 'ctrl', 'alt', 'shift'].every(k => a[k] === b[k]); }
function nextKey(s, letters, taken) {
  const k = s.hotkey.key, f = +(/^F(\d+)$/.exec(k) || [])[1], n = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const keys = f ? [...n.map(i => f + i), ...n.map(i => f - i)].filter(x => x >= 1 && x <= 12).map(x => 'F' + x) : /\d/.test(k) ? n.map(i => String((+k + i) % 10)) : [...letters];
  return keys.map(key => ({ ...s.hotkey, key })).find(h => !taken.some(t => sameKey(t, h)));
}
const gearKey = s => s.gearHotkey || nextKey(s, 'GHJK', [s.hotkey, s.mineHotkey, s.stashHotkey]);
const mineKey = s => s.mineHotkey || nextKey(s, 'MNJK', [s.hotkey, gearKey(s), s.stashHotkey]);
const stashKey = s => s.stashHotkey || nextKey(s, 'BYUH', [s.hotkey, gearKey(s), mineKey(s)]); // not F: Ctrl+F is the game's own search box
const shownSettings = () => ({ ...settings, gearHotkey: gearKey(settings), mineHotkey: mineKey(settings), stashHotkey: stashKey(settings) }); // what the windows see: always a real key
const settingsListeners = [];
// Keys that would clash with copying, pasting or normal typing aren't allowed as any of Lootsmith's keys.
function checkHotkey(h) {
  if (!h || !HOTKEY_KEYS.test(h.key)) throw new Error('Pick a letter, number or F1–F12 key.');
  const k = { key: h.key, ctrl: !!h.ctrl, alt: !!h.alt, shift: !!h.shift };
  if (!/^F\d/.test(k.key) && !k.ctrl && !k.alt) throw new Error('Add Ctrl or Alt, so the key doesn\'t fire while you type in chat.');
  if (k.ctrl && k.alt && k.key === 'C') throw new Error('Ctrl+Alt+C is what Lootsmith presses to copy the item. Pick another key.');
  if (k.ctrl && !k.alt && ['C', 'V', 'X', 'A', 'Z'].includes(k.key)) throw new Error('Ctrl+' + k.key + ' is needed for copying and pasting. Pick another key.');
  return k;
}
const LANGS = ['en', 'ru', 'es'], langTags = l => l === 'en' || !LANGS.includes(l) ? '' : `<script src="/lang/${l}-game.js"></script><script src="/lang/${l}.js"></script><script src="/lang.js"></script><script>Lang.start("${l}")</script>`;
// The same for the texts Windows shows (tray, update question)
const langWords = {}, say = s => { const l = settings.lang; return langTags(l) ? (langWords[l] ??= require('./lang.js').make(require(`./lang/${l}-game.js`).LANG_GAME, require(`./lang/${l}.js`).LANG_UI, l)).T(s) : s; };
function setSettings(patch) {
  const next = { ...settings };
  if (patch.zoom !== undefined) { const z = Number(patch.zoom); if (!(z >= 0.6 && z <= 2.5)) throw new Error('bad size'); next.zoom = Math.round(z * 100) / 100; }
  if (patch.lang !== undefined) { if (!LANGS.includes(patch.lang)) throw new Error('bad language'); next.lang = patch.lang; }
  if (patch.hotkey !== undefined) next.hotkey = patch.hotkey === null ? DEFAULT_SETTINGS.hotkey : checkHotkey(patch.hotkey);
  if (patch.gearHotkey !== undefined) next.gearHotkey = patch.gearHotkey === null ? null : checkHotkey(patch.gearHotkey);
  if (patch.mineHotkey !== undefined) next.mineHotkey = patch.mineHotkey === null ? null : checkHotkey(patch.mineHotkey);
  if (patch.stashHotkey !== undefined) next.stashHotkey = patch.stashHotkey === null ? null : checkHotkey(patch.stashHotkey);
  const NAMES = { hotkey: 'price check', gearHotkey: 'gear check', mineHotkey: 'My gear', stashHotkey: 'Stash search' };
  for (const a of Object.keys(NAMES)) if (patch[a] !== undefined) for (const b of Object.keys(NAMES)) if (a !== b && sameKey(next[a], next[b])) throw new Error(`That is your ${NAMES[b]} key. Pick another one.`);
  if (patch.templeSize !== undefined) { const n = Number(patch.templeSize); if (!(n > 0)) throw new Error('bad size'); next.templeSize = Math.max(0.5, Math.min(3, n)); } // how big you made the Temple planner over the game
  for (const k of ['panelAt', 'templeAt', 'markAt']) if (patch[k] !== undefined) { const p = patch[k]; if (p !== null && !(Number.isFinite(p?.x) && Number.isFinite(p?.y))) throw new Error('bad place'); next[k] = p && { x: Math.round(p.x), y: Math.round(p.y) }; } // where you dragged the pop-up and the symbol
  for (const k of ['mark', 'markPin']) if (patch[k] !== undefined) next[k] = !!patch[k];
  if (patch.gameLog !== undefined) next.gameLog = patch.gameLog === null ? null : gameLogIn(patch.gameLog);
  if (patch.afkScreen !== undefined) next.afkScreen = !!patch.afkScreen;
  if (patch.keySound !== undefined) next.keySound = !!patch.keySound;
  if (patch.autoUpdate !== undefined) next.autoUpdate = !!patch.autoUpdate;
  if (patch.league !== undefined) { if (patch.league !== null && (typeof patch.league !== 'string' || patch.league.length > 80)) throw new Error('bad league'); next.league = patch.league || null; }
  const leagueChanged = next.league !== settings.league;
  settings = next;
  exchange.writeSafe(SETTINGS_FILE, JSON.stringify(settings));
  settingsListeners.forEach(f => f(shownSettings()));
  if (leagueChanged) refreshData(true); // fetch the chosen league's data now
  return shownSettings();
}

// ---------- live data ----------
// When the game last patched on this PC: Steam and the standalone client update these files before you can play.
function gameTime() {
  const f = findLog(); if (!f) return 0;
  const dir = path.dirname(path.dirname(f)); let t = 0;
  for (const n of [path.join('Bundles2', '_.index.bin'), 'PathOfExile.exe', 'PathOfExile_x64.exe', 'PathOfExileSteam.exe', 'PathOfExile_x64Steam.exe']) try { t = Math.max(t, fs.statSync(path.join(dir, n)).mtimeMs); } catch {}
  return t;
}
let refreshing = null, again = false;
// force: run again after any refresh already in progress (e.g. the league just changed)
function refreshData(force) {
  if (refreshing) { if (force) again = true; return waitAtMost(refreshing); }
  // "Refreshing" lasts until the download really ends (every request in it has its own timeout), so a slow one is
  // never started again next to itself. Only whoever waits on it (the Refresh button) gives up after 3 minutes.
  refreshing = refresh(settings.league || undefined, m => log(m.trim()), gameTime()).catch(e => { log('Update failed:', e.message); return e; }) // handed back, not thrown: most callers don't wait for it
    .finally(() => { refreshing = null; if (again) { again = false; refreshData(); } });
  return waitAtMost(refreshing);
}
const waitAtMost = p => Promise.race([p, new Promise(ok => setTimeout(ok, 180000).unref())]);
const dataAge = () => { const d = readOld(), at = d && (d.checked || d.updated); return at ? Date.now() - new Date(at) : Infinity; }; // since the last try, even one that found no new prices

// ---------- game log ----------
// Where Windows says the game and Steam are installed (any drive): the game's entry in the installed-programs list
// (Steam and the standalone client both add one) and Steam's own folder. Asked once per run.
const reg = args => { try { return require('child_process').execFileSync('reg', ['query', ...args], { encoding: 'utf8', windowsHide: true, timeout: 5000 }); } catch { return ''; } };
const value = (out, name) => (out.match(new RegExp('^\\s+' + name + '\\s+REG_\\w+\\s+(.+)$', 'm')) || [])[1]?.trim();
let installed = null;
function installedPaths() {
  if (installed) return installed;
  const games = [];
  for (const root of ['HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall', 'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall'])
    for (const key of reg([root, '/s', '/f', 'Path of Exile 2', '/d', '/e']).split(/\r?\n/).filter(l => l.startsWith('HKEY_'))) {
      const dir = value(reg([key, '/v', 'InstallLocation']), 'InstallLocation'); if (dir) games.push(dir);
    }
  return (installed = { games, steam: value(reg(['HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath']), 'SteamPath') });
}
function logCandidates() {
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', pf = process.env.ProgramFiles || 'C:\\Program Files';
  const where = installedPaths(), steam = where.steam ? path.normalize(where.steam) : path.join(pf86, 'Steam');
  const libs = [steam, path.join(pf86, 'Steam')];
  try { // other Steam libraries
    const vdf = fs.readFileSync(path.join(steam, 'steamapps', 'libraryfolders.vdf'), 'utf8');
    for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/g)) libs.push(m[1].replace(/\\\\/g, '\\'));
  } catch {}
  return [...where.games.map(d => path.join(d, 'logs', 'Client.txt')), ...libs.map(l => path.join(l, 'steamapps', 'common', 'Path of Exile 2', 'logs', 'Client.txt')),
    path.join(pf86, 'Grinding Gear Games', 'Path of Exile 2', 'logs', 'Client.txt'), path.join(pf, 'Grinding Gear Games', 'Path of Exile 2', 'logs', 'Client.txt')];
}
let logFile, player = null;
// The log written to last: with both the Steam and the standalone game installed, that's the one you play.
const logTime = f => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
const newestLog = list => list.map(f => [logTime(f), f]).filter(x => x[0]).sort((a, b) => b[0] - a[0])[0]?.[1];
const findLog = () => (logFile = settings.gameLog && logTime(settings.gameLog) ? settings.gameLog : newestLog(logCandidates())); // the one you picked, while it's there
// The log of the game folder (or log) you picked. Only ever a file called logs\Client.txt.
function gameLogIn(p) {
  if (typeof p !== 'string' || p.length > 400 || !path.isAbsolute(p)) throw new Error('bad folder');
  const log = ['', 'Client.txt', 'logs/Client.txt'].map(x => path.join(p, x)).find(f => /[\\/]logs[\\/]Client\.txt$/i.test(f) && logTime(f));
  if (!log) throw new Error('There’s no game log in that folder. Pick the folder Path of Exile 2 is installed in, and start the game once first.');
  return log;
}
// The game logs on this PC, newest first, for the picker on the Character page
const gameLogs = () => [...new Map([...logCandidates(), settings.gameLog].filter(f => f && logTime(f)).map(f => [path.normalize(f).toLowerCase(), path.normalize(f)])).values()]
  .map(f => ({ path: f, from: /[\\/]steamapps[\\/]/i.test(f) ? 'Steam' : /[\\/]Epic/i.test(f) ? 'Epic Games' : 'Standalone', last: logTime(f) / 1000 })).sort((a, b) => b.last - a.last);
const LOG_TAIL = 3 * 1024 * 1024;
// Your level and zone from the game log: the end of it the first time, then only the lines added since
function playerReader() {
  let file, at, ups, friends, area;
  return f => {
    const size = fs.statSync(f).size;
    if (f !== file || size < at) { file = f; at = 0; ups = new Map(); friends = new Set(); area = null; } // first read, or the log was cleared
    if (size > at) {
      const from = Math.max(at, size - LOG_TAIL), b = Buffer.alloc(size - from), fd = fs.openSync(f, 'r');
      let end; try { end = b.lastIndexOf(10, fs.readSync(fd, b, 0, b.length, from) - 1) + 1; } finally { fs.closeSync(fd); } // a line still being written waits for the next read
      for (const l of b.toString('utf8', 0, end).split(/\r?\n/)) {
        const s = said(l); let m;
        // e.g. "[INFO Client 29736] : Exile_Name (Warrior) is now level 29"
        if (m = s.match(LEVEL_UP)) { ups.delete(m[1]); ups.set(m[1], { name: m[1], cls: heroClass(m), level: +m[3] }); }
        else if (m = s.match(JOINED)) friends.add(m[1]); // players who joined your area: their level-ups aren't yours, also the ones just before
        // e.g. 'Generating level 28 area "G2_8" with seed 3801279260' (towns and hideouts don't count)
        else if ((m = s.match(/^Generating level (\d+) area "([^"]+)"/)) && !/town|hideout/i.test(m[2])) area = { areaLevel: +m[1], areaId: m[2], at: l.slice(0, 19) };
      }
      at = from + end;
    }
    return { ...[...ups.values()].filter(u => !friends.has(u.name)).pop(), ...area };
  };
}
const logPlayer = playerReader();
function readPlayer() {
  if (!findLog()) return (player = null);
  try { return (player = logPlayer(logFile)); } catch (e) { log('Log read failed:', e.message); return player; }
}

// ---------- character summary (whole game log, then only the new lines) ----------
// Pictures of areas on the Path of Exile 2 Wiki, by the game's own area id
const { REWARDS } = require('./rewards.js'), AREA_PICS = require('./area-pics.json'), withPics = r => { for (const a of [...r.areas, ...r.maps.recent, ...r.recentDeaths]) if (AREA_PICS[a.id]) a.pic = 'https://www.poe2wiki.net/images/' + AREA_PICS[a.id]; r.rewards.pics = Object.fromEntries(REWARDS.filter(x => AREA_PICS[x.at]).map(x => [x.id, 'https://www.poe2wiki.net/images/' + AREA_PICS[x.at]])); return r; };
let journal = null, jFile = null, jOffset = 0, jBusy = null;
function updateJournal() {
  if (jBusy) return jBusy;
  jBusy = (async () => {
    const f = findLog(); if (!f) return null;
    const size = fs.statSync(f).size;
    if (!journal || f !== jFile || size < jOffset) { journal = createJournal(); jFile = f; jOffset = 0; } // first read, or the log was cleared
    if (size > jOffset) {
      try { for await (const c of fs.createReadStream(f, { start: jOffset, end: size - 1, encoding: 'utf8' })) journal.feed(c); }
      catch (e) { journal = null; log('Log read failed:', e.message); throw e; } // stopped halfway: read it all again next time, so nothing counts twice
      jOffset = size;
    }
    return journal;
  })().finally(() => { jBusy = null; });
  return jBusy;
}

// ---------- saving ----------
// Where Windows keeps Documents, which may be on another drive: told by the desktop app, else read from the registry
// ("%USERPROFILE%\Documents"). shortcut: reg.exe garbles non-English letters, so browser mode misses such a folder.
let docsDir;
function documentsDir() {
  if (docsDir === undefined) docsDir = process.env.LOOTSMITH_DOCS || expandEnv(value(reg(['HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders', '/v', 'Personal']), 'Personal') || '') || null;
  return docsDir;
}
const expandEnv = s => s.replace(/%([^%]+)%/g, (m, n) => process.env[n] ?? m);
function poeDir() {
  if (process.env.LOOTSMITH_DIR) return process.env.LOOTSMITH_DIR; // for testing
  const home = os.homedir(), docs = [documentsDir(), path.join(home, 'Documents'), ...fs.readdirSync(home).filter(d => /^OneDrive/.test(d)).map(d => path.join(home, d, 'Documents'))].filter(Boolean);
  const found = docs.map(d => path.join(d, 'My Games', 'Path of Exile 2')).find(d => fs.existsSync(d));
  if (found) return found;
  const d = docs.find(x => fs.existsSync(x));
  if (!d) throw new Error('Documents folder not found');
  const p = path.join(d, 'My Games', 'Path of Exile 2'); fs.mkdirSync(p, { recursive: true }); return p;
}
// Sounds you upload: kept with your other Lootsmith data, so updates never remove them.
const MY_SOUNDS = path.join(process.env.LOOTSMITH_DATA || __dirname, 'my-sounds');
const MY_MAX = 5 * 1024 * 1024, TOO_BIG = 'That file is over 5 MB. Use a short sound.';
// What the bytes really are: Path of Exile 2 plays MP3 and WAV, so anything else is refused.
function soundKind(b) {
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WAVE') return 'wav';
  if (b.length > 3 && (b.toString('latin1', 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0))) return 'mp3';
  return null;
}
function addSound(name, b) {
  const kind = soundKind(b);
  if (!kind) throw new Error('That isn’t an MP3 or WAV file. Path of Exile 2 only plays those two.');
  if (b.length > MY_MAX) throw new Error(TOO_BIG);
  const slug = String(name || '').replace(/\.[^.]*$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'sound_' + Date.now().toString(36); // a name in another alphabet
  fs.mkdirSync(MY_SOUNDS, { recursive: true });
  for (const k of ['mp3', 'wav']) try { fs.unlinkSync(path.join(MY_SOUNDS, `my_${slug}.${k}`)); } catch {} // same name again replaces it
  const file = `my_${slug}.${kind}`; fs.writeFileSync(path.join(MY_SOUNDS, file), b);
  return { file };
}
// Deleting one of your sounds also removes the copy saved next to your filter.
function removeSound(file) {
  if (!/^my_[a-z0-9_]{1,40}\.(mp3|wav)$/.test(String(file))) throw new Error('bad sound name');
  try { fs.unlinkSync(path.join(MY_SOUNDS, file)); } catch {}
  try { fs.unlinkSync(path.join(poeDir(), 'lootsmith_' + file)); } catch {}
  return { files: mySounds() };
}
const mySounds = () => { try { return fs.readdirSync(MY_SOUNDS).filter(f => /^my_[a-z0-9_]{1,40}\.(mp3|wav)$/.test(f)).sort(); } catch { return []; } };
const SAFE_NAME = /^[\w\- .'()]{1,80}\.filter$/i; // a plain file name, only loot filters
function save(files) {
  if (!Array.isArray(files) || !files.length || files.length > 40) throw new Error('bad file list');
  const dir = poeDir(), written = [];
  for (const f of files) {
    const name = String(f.name || '');
    if (!SAFE_NAME.test(name) || name.includes('..') || path.basename(name) !== name) throw new Error('bad file name: ' + name);
    if (typeof f.text !== 'string') throw new Error('bad file: ' + name);
    fs.writeFileSync(path.join(dir, name), f.text, 'utf8'); written.push(name);
    // Lootsmith's sounds and yours go next to the filter, where the game looks for them (read and written, not
    // copied: the app's files sit inside its archive). One that's already there and the same is left alone.
    for (const m of f.text.matchAll(/^\s*CustomAlertSound(?:Optional)? "lootsmith_((my_)?[a-z0-9_]+\.(?:mp3|wav))"/gm)) {
      const out = 'lootsmith_' + m[1], src = m[2] ? path.join(MY_SOUNDS, m[1]) : path.join(__dirname, 'sounds', out), dst = path.join(dir, out);
      if (!fs.existsSync(src) || written.includes(out)) continue;
      const b = fs.readFileSync(src);
      if (!fs.existsSync(dst) || !fs.readFileSync(dst).equals(b)) fs.writeFileSync(dst, b);
      written.push(out);
    }
  }
  log('Saved', written.join(', '), 'to', dir);
  return { dir, written };
}

// ---------- price check (official trade API, see pricecheck.js) ----------
const str = (v, max) => typeof v === 'string' && v.length <= max ? v : undefined;
// Price check log (shared with the desktop app's key-press log): what was priced and how it went.
function pcLog(msg) {
  try { const f = path.join(process.env.LOOTSMITH_DATA || __dirname, 'cache', 'pricecheck.log'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.appendFileSync(f, new Date().toLocaleTimeString() + ' ' + msg + '\n'); } catch {}
}
// Items traded on the in-game Currency Exchange (currency, omens, runes, essences...) aren't listed as items on
// the trade site, so they get their exchange price instead, with the value of the whole stack.
function marketPrice(item, d) {
  if (['Rare', 'Magic', 'Unique'].includes(item.rarity)) return null;
  // Uncut gems and some currency (Thaumaturgic Flux) have a price per level: "Name (Level 19)"
  const lvl = (/^Uncut /.test(item.base) && item.gemLevel) || item.level, all = (d.categories || []).flatMap(c => c.items).filter(i => i.ex != null);
  const want = lvl ? `${item.base.replace(/ \(Level \d+\)$/, '')} (Level ${lvl})` : item.name || item.base;
  const it = all.find(i => i.name === want) || all.find(i => i.name === (item.name || item.base));
  if (!it) return null;
  const stack = item.stack > 1 ? item.stack : 1;
  return { league: d.league, market: true, stack, total: 0, listings: [], estimate: { low: it.ex, typical: it.ex, count: 0 }, stackValue: stack > 1 ? it.ex * stack : null,
    url: `https://www.pathofexile.com/trade2/exchange/poe2/${encodeURIComponent(d.league)}`, item };
}
// { "3": 54 } -> only small line numbers with finite values (they come from the page)
const numbers = o => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => /^\d{1,2}$/.test(k) && Number.isFinite(v)).slice(0, 40));
async function priceCheck(b) {
  if (str(b.travel, 100)) return pc.travel(b.travel);
  if (Number.isInteger(b.more)) return pc.nextPage(b.more, Math.max(1, Math.min(5, b.page | 0)));
  const d = readOld() || {}, opts = { league: d.league, rates: d.rates || {}, sameBase: b.sameBase == null ? undefined : !!b.sameBase,
    picked: Array.isArray(b.picked) ? b.picked.filter(Number.isInteger).slice(0, 40) : undefined, broad: !!b.broad, near: b.near === true, exact: b.exact === true, best: b.best === true, quick: b.quick === true,
    mins: numbers(b.mins), maxes: numbers(b.maxes), swaps: Object.fromEntries(Object.entries(b.swaps && typeof b.swaps === 'object' ? b.swaps : {}).filter(([k, v]) => /^\d{1,2}$/.test(k) && str(v, 100)).slice(0, 20)), trade: { status: str(b.status, 20) || undefined, listed: str(b.listed, 20) || undefined, rarity: str(b.rarity, 20) || undefined, corrupted: str(b.corrupted, 20) || undefined } };
  if (str(b.name, 100) && str(b.type, 100)) return pc.check({ ...opts, item: { cls: '', rarity: 'Unique', name: b.name, base: b.type, mods: [] } });
  if (!str(b.text, 20000)) throw new Error('No item text. In game, hover an item and press Ctrl+C.');
  let name = ''; const t0 = Date.now(), was = pc.sent(), how = () => { const s = pc.sent(); return s && s !== was ? ` (size ${s.size}${s.login ? ', logged in' : ''})` : ''; }; // how big the search was: shows what the trade site takes
  try {
    const item = pc.parseItem(b.text); name = item.name || item.base;
    const r = marketPrice(item, d) || await pc.check({ ...opts, item });
    r.icon = artOf(item) || r.icon; r.white = whiteUse(item); r.white?.chance?.forEach(u => { u.card = cardOf(u.name, item.base); });
    if (!r.pending) pcLog(`priced ${name}: ${r.market ? 'exchange price' : r.total + ' listed'}${r.estimate ? ', about ' + r.estimate.typical + ' ex' : ', no matches'}, in ${((Date.now() - t0) / 1000).toFixed(1)} s${how()}`);
    return r;
  } catch (e) { pcLog(`pricing ${name || 'item'} failed: ${e.message}${how()}`); throw e; }
}
// Items saved from the price check, newest first, with the choices they were searched with. A file of their own: the
// page's own settings can't hold this much (64 KB limit).
const SAVED_FILE = path.join(process.env.LOOTSMITH_DATA || __dirname, 'saved-checks.json'), SAVED_MAX = 50;
function savedChecks() {
  let text = ''; try { text = fs.readFileSync(SAVED_FILE, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw new Error('it could not be read just now. Try again.'); }
  try { const l = JSON.parse(text); if (Array.isArray(l)) return l; } catch {}
  if (text) try { fs.writeFileSync(SAVED_FILE + '.bad', text); } catch {} // unreadable: start again, but keep the old file beside it
  return [];
}
function changeSaved(b) {
  let list = savedChecks();
  if (b.remove !== undefined) list = list.filter(x => x.id !== b.remove);
  else {
    const text = str(b.body?.text, 20000); if (!text) throw new Error('No item to save.');
    const { picked, mins, maxes, broad, status, listed, rarity, corrupted, sameBase, swaps, wasOff } = b.body, choice = { picked, mins, maxes, broad, status, listed, rarity, corrupted, sameBase, swaps, wasOff };
    if (JSON.stringify(choice).length > 10000) throw new Error('bad choices');
    const item = pc.parseItem(text), rest = list.filter(x => x.body.text !== text); // saved again: your new choices replace the old ones
    if (rest.length >= SAVED_MAX) throw new Error(`Your saved list is full (${SAVED_MAX}). Remove one first.`);
    list = [{ id: Math.max(Date.now(), ...rest.map(x => x.id + 1)), at: Date.now(), name: item.name || item.base, base: item.name ? item.base : '', rarity: item.rarity, icon: artOf(item), ex: Number.isFinite(b.ex) ? b.ex : null, body: { text, ...choice } }, ...rest];
  }
  exchange.writeSafe(SAVED_FILE, JSON.stringify(list)); return list;
}
// Picture, price and the game's own text of each currency, from the data already here: { name: { icon, ex, stack, desc, use } }
const buyOf = (names, info) => { const want = new Set(names); if (!info) try { info = JSON.parse(fs.readFileSync(INFO_FILE, 'utf8')); } catch { info = {}; } const market = Object.values((readOld() || {}).categories || {}).flatMap(c => c.items || c), known = names.filter(n => info[n]).map(name => ({ name })); /* one nobody trades still has its card and Copy */ return Object.fromEntries([...known, ...market].filter(i => want.has(i?.name)).map(i => [i.name, { icon: i.icon || '', ex: i.ex ?? null, ...(({ stack, desc, use } = {}) => ({ stack, desc, use }))(info[i.name]) }])); };
// The uniques an Orb of Chance can turn this white base into, dearest first (the same rule as the Orb of Chance guide)
function chanceOf(base, ilvl) {
  let u = {}; try { u = JSON.parse(fs.readFileSync(INFO_FILE, 'utf8')).__uniques || {}; } catch {}
  const ex = n => Math.max(...((readOld() || {}).uniques || []).filter(x => x.name === n && x.base === base && !x.corrupted && x.ex != null).map(x => x.ex), 0) || null;
  return Object.entries(u).filter(([, x]) => x.ch && x.b === base && !(x.dl > ilvl)).map(([name]) => ({ name, ex: ex(name) })).sort((a, b) => (b.ex ?? -1) - (a.ex ?? -1));
}
// A unique as a card, in the shape of a listed item's (pricecheck.js, card). A Runemastered one of the same name has other lines, so the market's copy must have this very base.
function cardOf(name, base, info, market = (readOld() || {}).uniques || []) {
  if (!info) try { info = JSON.parse(fs.readFileSync(INFO_FILE, 'utf8')).__uniques; } catch {}
  const u = Core.uniqueCard(market.find(x => x.name === name && x.base === base && !x.corrupted && x.mods), info?.[name]); if (!u) return;
  const lines = (a, kind) => (a || []).map(text => ({ text, kind })), pick = u.pick || [];
  return { name, base, rarity: 'Unique', props: [], inside: [], flags: [], flavour: u.flavour || '', req: (u.req || []).map(t => t.split(/:\s*/)).map(([k, v]) => k === 'Level' ? `Level ${v}` : `${v} ${k}`).join(', '),
    groups: [lines(u.imp, 'implicit'), lines(u.mods, 'explicit'), pick.length ? [{ text: 'Possible modifiers', kind: 'free' }, ...lines(pick.slice(0, 8), 'explicit'), ...(pick.length > 8 ? [{ text: `and ${pick.length - 8} more`, kind: 'free' }] : [])] : []].filter(g => g.length) };
}
// What a white item is worth keeping for: crafting (the White bases guide wants it) or chancing (a unique worth a divine or more: the orb itself costs over 10 exalted, so a lower line would mark nearly every base). Nothing for any other item.
function whiteUse(item, chance = chanceOf(item.base, item.ilvl), divine = readOld()?.rates?.divine) {
  if (item.rarity !== 'Normal' || ['corrupted', 'mirrored', 'sanctified', 'unmodifiable'].some(k => item[k])) return;
  const low = WHITE_BASES.flatMap(g => g.bases).find(b => b[0] === item.base)?.[2], dear = chance[0]?.ex >= divine;
  if (low || dear) return { ...(low ? { craft: { low, ok: !(item.ilvl < low) } } : {}), ...(dear ? { chance } : {}) };
}
// The item's picture: its unique art, else its base type's
function artOf(item) {
  const d = readOld() || {}, uq = item.rarity === 'Unique' && (d.uniqueList || []).find(u => u.name === item.name);
  const has = b => (d.art || {})[b], art = uq && uq.art || has(item.base) || has(Object.keys(d.art || {}).filter(b => ` ${item.base} `.includes(` ${b} `)).sort((a, b) => b.length - a.length)[0]); // a Magic item's name has its base inside it
  return art ? 'https://repoe-fork.github.io/poe2/' + art : '';
}
// Runes, soul cores and idols: name -> what each does in each kind of gear
let augRead = { at: 0, list: {} };
function augments() {
  try { const at = fs.statSync(INFO_FILE).mtimeMs; if (at !== augRead.at) augRead = { at, list: Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(INFO_FILE, 'utf8'))).filter(([, v]) => Array.isArray(v?.aug)).map(([n, v]) => [n, v.aug])) }; } catch {}
  return augRead.list;
}
const keyText = h => [h.ctrl && 'Ctrl', h.alt && 'Alt', h.shift && 'Shift', h.key].filter(Boolean).join(' + ');
// The characters in the game log, and the one played last
async function whoAmI() {
  try { const j = await updateJournal(), s = j && j.summary('', Date.now() / 1000); if (s) return { who: s.character, all: s.characters }; } catch {}
  return { who: null, all: [] };
}
async function myGear(ask) {
  const { who, all } = await whoAmI(), name = mygear.current(who, ask), c = all.find(x => x.name === name), st = mygear.state(name, artOf, augments());
  const third = /^Master at Arms$/i.test(c?.cls || '') || !!(st.slots.w3 || st.slots.o3);
  return { char: name, cls: c?.cls || '', level: c?.level || null, chars: [...new Set([name, ...all.map(x => x.name), ...mygear.names()])].sort(), sets: third ? 3 : 2, key: keyText(mineKey(settings)), ...st };
}
async function uniques() {
  const items = await pc.tradeData('items');
  return items.flatMap(g => g.entries.filter(e => e.flags && e.flags.unique).map(e => ({ name: e.name, type: e.type, group: g.label })));
}

// Leagues to choose from: those with market data, the current challenge league first.
async function leagues() { try { return await leagueList(); } catch { return []; } }

// Exchange rates + icons for the currencies prices can be shown in.
function currencies(d) {
  const items = (d.categories || []).flatMap(c => c.items);
  return Object.fromEntries(['exalted', 'divine', 'chaos', 'annul'].filter(id => d.rates && d.rates[id]).map(id => [id, { ex: d.rates[id], icon: (items.find(i => i.id === id) || {}).icon }]));
}

// ---------- http ----------
let lastSeen = 0;
function send(res, code, body, type = 'application/json') { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-frame-options': 'DENY' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); }
// Too much is thrown away as it arrives, and refused at the end: cutting the line off would hide the reason from the page.
function readBody(req, max = 40 * 1024 * 1024, raw = false, tooBig = 'too large') {
  return new Promise((ok, no) => { let n = 0; const parts = []; req.on('data', c => { n += c.length; if (n > max) parts.length = 0; else parts.push(c); }); req.on('end', () => { if (n > max) return no(new Error(tooBig)); const b = Buffer.concat(parts); ok(raw ? b : b.toString('utf8')); }); req.on('error', no); });
}
const server = http.createServer(async (req, res) => {
  try {
    if (req.headers.host !== `${HOST}:${PORT}` && req.headers.host !== `localhost:${PORT}`) return send(res, 403, { error: 'bad host' }); // blocks DNS rebinding
    const url = new URL(req.url, APP_URL);
    if (STATIC[url.pathname]) {
      // anoint recipes and essences: the copy fetched from poe2db when there is one, else the one shipped with the app
      const fetched = { 'anoints.js': ANOINTS_FILE, 'essences.js': ESSENCES_FILE }[STATIC[url.pathname]];
      let body = fs.readFileSync(STATIC[url.pathname] === 'data.js' ? dataFile() : fetched && fs.existsSync(fetched) ? fetched : path.join(__dirname, STATIC[url.pathname]));
      if (STATIC[url.pathname].endsWith('.html')) body = body.toString('utf8').replace('<!--TOKEN-->', () => `<meta name="lootsmith-token" content="${TOKEN}">` +
        PREFS_SCRIPT(readPrefs()) + (STATIC[url.pathname] === 'index.html' ? `<script>window.SAVED_PROFILE = ${readProfile().replace(/</g, '\\u003c')};</script>` : '')).replace('<!--LANG-->', langTags(settings.lang));
      return send(res, 200, body, url.pathname.endsWith('.js') ? 'text/javascript; charset=utf-8' : url.pathname.endsWith('.svg') ? 'image/svg+xml' : url.pathname.endsWith('.jpg') ? 'image/jpeg' : 'text/html; charset=utf-8');
    }
    const snd = url.pathname.match(/^\/sounds\/(lootsmith_(?!my_)[a-z_]+\.(mp3|wav))$/);
    if (snd) { const f = path.join(__dirname, 'sounds', snd[1]); return fs.existsSync(f) ? send(res, 200, fs.readFileSync(f), snd[2] === 'wav' ? 'audio/wav' : 'audio/mpeg') : send(res, 404, { error: 'not found' }); }
    const mine = url.pathname.match(/^\/sounds\/lootsmith_(my_[a-z0-9_]{1,40}\.(mp3|wav))$/);
    if (mine) { const f = path.join(MY_SOUNDS, mine[1]); return fs.existsSync(f) ? send(res, 200, fs.readFileSync(f), mine[2] === 'wav' ? 'audio/wav' : 'audio/mpeg') : send(res, 404, { error: 'not found' }); }
    if (!url.pathname.startsWith('/api/')) return send(res, 404, { error: 'not found' });
    if (req.headers['x-lootsmith-token'] !== TOKEN) return send(res, 403, { error: 'bad token' }); // other websites can't read the token
    lastSeen = Date.now();
    if (url.pathname === '/api/status' && req.method === 'GET') { const d = readOld() || {}, j = url.searchParams.get('chars') && await updateJournal().catch(() => null); return send(res, 200, { chars: j ? j.characters() : [], updated: d.updated || null, checked: d.checked || null, divine: d.divine || null, currencies: currencies(d), refreshing: !!refreshing, player: readPlayer(), logFound: !!logFile }); }
    if (url.pathname === '/api/sounds' && req.method === 'GET') return send(res, 200, { files: mySounds() });
    if (url.pathname === '/api/sounds' && req.method === 'DELETE') return send(res, 200, removeSound(url.searchParams.get('file')));
    if (url.pathname === '/api/sounds' && req.method === 'POST') return send(res, 200, addSound(url.searchParams.get('name'), await readBody(req, MY_MAX, true, TOO_BIG)));
    if (url.pathname === '/api/data' && req.method === 'GET') return send(res, 200, readOld() || {});
    if (url.pathname === '/api/refresh' && req.method === 'POST') {
      const r = await refreshData(); if (r instanceof Error) throw r;
      if (r && r.updated !== r.checked) throw new Error('the newest prices could not be downloaded');
      return send(res, 200, { updated: (readOld() || {}).updated }); }
    if (url.pathname === '/api/price' && req.method === 'POST') return send(res, 200, await priceCheck(JSON.parse(await readBody(req, 200000))));
    if (url.pathname === '/api/saved' && req.method === 'GET') return send(res, 200, savedChecks());
    if (url.pathname === '/api/saved' && req.method === 'POST') return send(res, 200, changeSaved(JSON.parse(await readBody(req, 200000))));
    if (url.pathname === '/api/gear' && req.method === 'POST') { // the gear check: reads the item only, never asks the trade site
      const b = JSON.parse(await readBody(req, 200000)); if (!str(b.text, 20000)) throw new Error('No item text. In game, hover an item and press Ctrl+C.');
      let worn = []; try { worn = mygear.compare(mygear.current((await whoAmI()).who), b.text); } catch {} // not something you wear
      let r; try { r = pc.gearInfo(b.text); } catch (e) { const i = pc.parseItem(b.text), more = i.rarity === 'Unique' && pc.craftGuide(b.text).finish?.length; if (!worn.length && !more) throw e; r = { item: { name: i.name || i.base, base: i.base, cls: i.cls, rarity: i.rarity, ilvl: i.ilvl, corrupted: !!i.corrupted }, note: worn.length ? 'This item gets no verdict, but you can compare it with yours.' : 'A unique’s modifiers can’t be crafted, but these can still improve it.' }; } // a unique can still be compared
      return send(res, 200, { ...r, worn, mineKey: keyText(mineKey(settings)), wearable: mygear.slotsFor(r.item.cls).length > 0, icon: artOf(r.item) }); }
    if (url.pathname === '/api/guide' && req.method === 'POST') { // the gear check's craft guide
      const b = JSON.parse(await readBody(req, 200000)); if (!str(b.text, 20000)) throw new Error('No item text. In game, hover an item and press Ctrl+C.');
      const wants = Object.fromEntries(Object.entries(b.wants && typeof b.wants === 'object' ? b.wants : {}).filter(([k, w]) => k.length <= 300 && Array.isArray(w)).slice(0, 200).map(([k, w]) => [k, [Number.isInteger(w[0]) ? w[0] : 0]]));
      const g = pc.craftGuide(b.text, wants), chance = g.rarity === 'Normal' ? chanceOf(g.base, g.ilvl) : null; return send(res, 200, { ...g, ...(chance ? { chance } : {}), buy: buyOf([...g.steps, ...(g.finish || [])].flatMap(s => [...(s.names || [s.name]), ...[...(s.choices || []), ...(s.ways || [])].flatMap(c => [c.name, ...(c.omens || [])]), ...(s.omens || []), ...(s.bless ? ['Omen of the Blessed'] : []), ...(s.other || [])]).concat((g.later || []).map(x => x.name), g.rarity === 'Normal' ? ['Orb of Chance', 'Omen of Chance', 'Omen of the Ancients'] : [])) }); }
    // the crafting simulator: the modifier list, and a copied item to start from
    if (url.pathname === '/api/mods' && req.method === 'GET') return send(res, 200, pc.modPools());
    if (url.pathname === '/api/craft' && req.method === 'POST') { const b = JSON.parse(await readBody(req, 200000)); if (!str(b.text, 20000)) throw new Error('No item text. In game, hover an item and press Ctrl+C.'); return send(res, 200, { built: pc.modPools().built, item: pc.craftItem(b.text) }); }
    // My gear: what you wear. GET shows it, POST saves an item in a box, removes one, or picks the character
    if (url.pathname === '/api/mygear' && req.method === 'GET') return send(res, 200, await myGear(url.searchParams.has('char') ? str(url.searchParams.get('char'), 64) : undefined));
    if (url.pathname === '/api/mygear' && req.method === 'POST') {
      const b = JSON.parse(await readBody(req, 200000)), { who } = await whoAmI();
      if (typeof b.pick === 'string') { mygear.pick(str(b.pick, 64), who); return send(res, 200, await myGear()); }
      const ask = typeof b.char === 'string' ? str(b.char, 64) : undefined;
      if (b.look) { const i = mygear.read(str(b.look, 20000)); return send(res, 200, { ...await myGear(ask), item: { ...mygear.view(i, artOf, augments()), slots: mygear.slotsFor(i.cls) } }); }
      const text = b.text == null ? null : str(b.text, 20000); if (text === '' || (b.text != null && !text)) throw new Error('No item text. In game, hover an item and press the key.');
      const was = mygear.save(mygear.current(who, ask), str(b.slot, 10), text);
      return send(res, 200, { ...await myGear(ask), was }); }
    if (url.pathname === '/api/gamelogs' && req.method === 'GET') return send(res, 200, { logs: gameLogs(), picked: settings.gameLog, used: findLog() || null });
    if (url.pathname === '/api/journal' && req.method === 'GET') { const j = await updateJournal(); return send(res, 200, j ? withPics(j.summary(str(url.searchParams.get('char'), 64), Date.now() / 1000)) : { none: true }); }
    if (url.pathname === '/api/profile' && req.method === 'POST') {
      const p = JSON.parse(await readBody(req, 5 * 1024 * 1024));
      if (!p || typeof p !== 'object' || Array.isArray(p)) return send(res, 400, { error: 'not a profile' });
      exchange.writeSafe(PROFILE_FILE, JSON.stringify(p)); return send(res, 200, { ok: true });
    }
    if (url.pathname === '/api/prefs' && req.method === 'POST') {
      const p = JSON.parse(await readBody(req, 1024 * 1024));
      if (!p || typeof p !== 'object' || Array.isArray(p) || Object.entries(p).some(([k, v]) => !/^lootsmith\./.test(k) || typeof v !== 'string')) return send(res, 400, { error: 'bad prefs' });
      exchange.writeSafe(PREFS_FILE, JSON.stringify(p)); return send(res, 200, { ok: true });
    }
    if (url.pathname === '/api/settings' && req.method === 'GET') return send(res, 200, shownSettings());
    if (url.pathname === '/api/settings' && req.method === 'POST') return send(res, 200, setSettings(JSON.parse(await readBody(req, 10000))));
    if (url.pathname === '/api/stat-list' && req.method === 'GET') return send(res, 200, await pc.statList(['explicit', 'implicit', 'rune', 'enchant', 'sanctum', 'desecrated', 'skill'].includes(url.searchParams.get('group')) ? url.searchParams.get('group') : 'explicit', str(url.searchParams.get('base'), 100), ['P', 'S'].includes(url.searchParams.get('slot')) ? url.searchParams.get('slot') : undefined, str(url.searchParams.get('name'), 60), str(url.searchParams.get('id'), 60), augments()));
    if (url.pathname === '/api/pclog' && req.method === 'GET') { let t = ''; try { t = fs.readFileSync(path.join(process.env.LOOTSMITH_DATA || __dirname, 'cache', 'pricecheck.log'), 'utf8'); } catch {} return send(res, 200, { lines: t.trim().split('\n').filter(Boolean).slice(-6) }); }
    if (url.pathname === '/api/leagues' && req.method === 'GET') return send(res, 200, await leagues());
    if (url.pathname === '/api/history' && req.method === 'GET') return send(res, 200, { ...readHistory((readOld() || {}).league), ...exchange.history() }); // GGG's own history wins
    if (url.pathname === '/api/iteminfo' && req.method === 'GET') { let t = '{}'; try { t = fs.readFileSync(INFO_FILE, 'utf8'); } catch {} return send(res, 200, t, 'application/json; charset=utf-8'); }
    if (url.pathname === '/api/uniques' && req.method === 'GET') return send(res, 200, await uniques());
    if (url.pathname === '/api/quit' && req.method === 'POST' && !embedded) { log('The Lootsmith desktop app took over; stopping.'); send(res, 200, { ok: true }); return setTimeout(() => process.exit(0), 100); }
    if (url.pathname === '/api/save' && req.method === 'POST') return send(res, 200, save(JSON.parse(await readBody(req)).files));
    send(res, 404, { error: 'not found' });
  } catch (e) { send(res, 400, { error: e.message }); }
});

let embedded = false;
const openApp = () => embedded || process.argv.includes('--no-open') || exec(`start "" msedge --app=${APP_URL} || start "" ${APP_URL}`);
server.on('error', () => {}); // start() handles listen errors
// The running server's key, in the Windows temp folder: lets the desktop app ask a leftover browser-mode server to stop.
// Only programs that can read your files can use it; websites can't.
const KEY_FILE = path.join(os.tmpdir(), 'lootsmith-server-key.json'); // shared by the browser and desktop versions
const listen = () => new Promise((ok, no) => {
  const fail = e => { server.off('listening', done); no(e); };
  const done = () => { server.off('error', fail); ok(); };
  server.once('error', fail); server.once('listening', done); server.listen(PORT, HOST);
});
// true: it agreed; false: something else answered, or nothing; null: no Lootsmith server has run here
async function askOldServerToStop() {
  let key; try { key = JSON.parse(fs.readFileSync(KEY_FILE, 'utf8')); } catch { return null; }
  try { return (await fetch(APP_URL + 'api/quit', { method: 'POST', headers: { 'x-lootsmith-token': key.token }, signal: AbortSignal.timeout(3000) })).ok; } catch { return false; }
}
// embedded: run inside the desktop app, which owns the window and the lifetime.
async function start({ embedded: inApp = false } = {}) {
  embedded = inApp;
  try { await listen(); }
  catch (e) {
    if (e.code !== 'EADDRINUSE' || !embedded) throw e;
    const stopped = await askOldServerToStop(); if (stopped === null) throw e;
    if (stopped) log('Took over from a Lootsmith server that was already running.'); // else keep trying a moment too: Lootsmith itself may still be closing, e.g. for an update
    for (let i = 0; ; i++) { // the old one needs a moment to let go of the port
      await new Promise(r => setTimeout(r, 300));
      try { await listen(); break; } catch (e2) { if (e2.code !== 'EADDRINUSE' || i >= 15) throw e2; }
    }
  }
  try { fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true }); fs.writeFileSync(KEY_FILE, JSON.stringify({ token: TOKEN })); } catch {}
  log('Lootsmith running at', APP_URL, embedded ? '' : '(this window closes itself after you close the app)');
  try { fs.rmSync(path.join(process.env.LOOTSMITH_DATA || __dirname, 'cache', 'game-sounds'), { recursive: true, force: true }); } catch {} // 1.9.102 and older kept copies of the game's own sounds here
  // stale, saved for another league, or item details from an older version (e.g. just updated): refresh now
  // data from before the item-list check (artMod) may name items a patch removed: refresh straight away
  if (dataAge() > REFRESH_MS || gameTime() > Date.now() - dataAge() || (settings.league && (readOld() || {}).league !== settings.league) || infoStale() || !(readOld() || {}).artMod) refreshData();
  // a game patch refreshes straight away, so the filter drops renamed items before you load into the game
  let patchSeen = gameTime(); const patched = () => { const t = gameTime(); if (t > patchSeen) { patchSeen = t; log('Path of Exile 2 was updated: checking item names.'); return true; } return false; };
  setInterval(() => { if (patched()) refreshData(true); else if (dataAge() > REFRESH_MS) refreshData(); }, 60 * 1000);
  if (!embedded) setInterval(() => { if (lastSeen && Date.now() - lastSeen > 90 * 1000) { log('App closed; stopping.'); process.exit(0); } }, 15 * 1000);
  openApp();
}
// When you went AFK (seconds), or null: read from the game log, for the AFK screen.
const afkSince = async () => { const j = await updateJournal(); return j ? j.summary(null, Date.now() / 1000).afkSince : null; };
module.exports = { server, buyOf, whiteUse, cardOf, playerReader, newestLog, gameLogIn, checkHotkey, expandEnv, save, addSound, removeSound, afkSince, marketPrice, start, APP_URL, gearKey, mineKey, stashKey, settings: shownSettings, setSettings, say, onSettings: f => settingsListeners.push(f) };
if (require.main === module) start().catch(e => {
  if (e.code === 'EADDRINUSE') { log('Lootsmith is already running; opening it.'); openApp(); setTimeout(() => process.exit(0), 500); }
  else { log('Could not start:', e.message); process.exit(1); }
});
