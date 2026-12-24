// Which kind of window takes clicks, typing and dragging on Linux, without taking the keyboard from the game?
// Run: electron --ozone-platform=x11 clicks.js   (needs xdotool, xterm and a window manager)
const { app, BrowserWindow } = require('electron'), { execFileSync, spawn } = require('child_process'), fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms)), x = (...a) => { try { return execFileSync('xdotool', a.map(String), { encoding: 'utf8', timeout: 9000 }).trim(); } catch (e) { return ''; } };
const PAGE = `<body style="margin:0;background:#1c4f8a"><div style="-webkit-app-region:drag;height:40px">drag</div><button id=b style="width:200px;height:40px">b</button><br><input id=i style="width:200px;height:40px"><script>window.s=[];for(const e of ['mousemove','mousedown','click','keydown'])addEventListener(e,v=>s.includes(e)||s.push(e),true)</script>`;
const base = { width: 440, height: 300, x: 900, y: 300, frame: false, resizable: false, skipTaskbar: true, alwaysOnTop: true, show: false, fullscreenable: false };
const KINDS = {
  'as on Windows (focusable:false, transparent)': { focusable: false, transparent: true, backgroundColor: '#00000000' },
  'focusable:false, solid': { focusable: false },
  'focusable:true, transparent': { transparent: true, backgroundColor: '#00000000' },
  'focusable:true, solid': {},
  'focusable:false, no drag strip': { focusable: false, plain: true },
  'focusable:true, notification type': { type: 'notification' },
  'focusable:true, toolbar type': { type: 'toolbar' },
};
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const X = await new Promise(r => require('x11').createClient({ shm: false }, (e, d) => r(d.client)).on('error', () => {}));
  const name = id => id && x('getwindowname', id);
  const exe = process.env.GAME; let game; exe ? spawn('wine', [exe]) : spawn('xterm', ['-T', 'game', '-geometry', '200x80+0+0', '-e', 'sleep', '600']);
  for (let i = 0; i < 60 && !(game = x('search', '--name', exe ? '^Path of Exile 2$' : '^game$').split('\n')[0]); i++) await sleep(500); await sleep(1500);
  const rows = [];
  for (const [kind, { plain, ...opt }] of Object.entries(KINDS)) {
    x('windowactivate', '--sync', game); await sleep(300);
    const w = new BrowserWindow({ ...base, ...opt, title: 'panel' }), r = { kind }; await w.loadURL('data:text/html,' + encodeURIComponent(plain ? PAGE.replace('-webkit-app-region:drag;', '') : PAGE));
    const js = c => w.webContents.executeJavaScript(c), focused = () => name(x('getwindowfocus')) || 'panel';
    w.showInactive(); w.setAlwaysOnTop(true, 'screen-saver'); await sleep(700); r.afterShow = focused();
    const b = w.getBounds(), click = async (dx, dy) => { x('mousemove', b.x + dx - 5, b.y + dy); await sleep(80); x('mousemove', b.x + dx, b.y + dy); await sleep(150); x('mousedown', 1); await sleep(80); x('mouseup', 1); await sleep(400); };
    await click(100, 60); r.click = (await js('s')).join(' '); r.afterClick = focused();
    const id = w.getNativeWindowHandle().readUInt32LE(0); await click(100, 100); X.SetInputFocus(id, 1); w.webContents.focus(); await sleep(300); x('type', '--delay', '60', '905'); await sleep(300);
    r.typed = await js('i.value'); X.SetInputFocus(+game, 1); await sleep(300); r.givenBack = focused();
    x('mousemove', b.x + 100, b.y + 20); await sleep(100); x('mousedown', 1); for (let i = 1; i < 6; i++) { x('mousemove', b.x + 100 - i * 20, b.y + 20 + i * 10); await sleep(60); } x('mouseup', 1); await sleep(400); const e = w.getBounds(); r.dragged = `${e.x - b.x},${e.y - b.y}`;
    rows.push(r); console.log(JSON.stringify(r)); w.destroy(); await sleep(300);
  }
  const k = Object.keys(rows[0]), md = [`### Windows on ${process.env.PROOF_NAME || 'Linux'}`, '', '| ' + k.join(' | ') + ' |', '|' + k.map(() => '---').join('|') + '|', ...rows.map(r => '| ' + k.map(c => r[c]).join(' | ') + ' |'), ''].join('\n');
  fs.mkdirSync('out', { recursive: true }); fs.writeFileSync('out/results.md', md); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md); app.exit(0);
});
