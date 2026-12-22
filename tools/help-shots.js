// Retakes the help guide pictures: writes <outDir>/*.jpg (copy them to help/) and the marker spots in shots.json.
// Pass 'waystone' or 'pricecheck' as a second argument to retake only that picture, or 'market' for the Market and Guides pictures.
// Needs a test server on port 47811 with prices loaded. Run: electron tools/help-shots.js <outDir>
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
const OUT = process.argv[2], ONLY = process.argv[3], URL = 'http://127.0.0.1:47811/';
const wait = ms => new Promise(r => setTimeout(r, ms));
process.on('uncaughtException', e => { console.error('ERR', e); app.exit(1); });

// in-page: replace any character/account name with a placeholder, wherever it shows
const SCRUB = `(() => {
  const names = new Set([typeof player !== 'undefined' && player && player.name].filter(Boolean));
  document.querySelectorAll('.who').forEach(e => { if (/, level/.test(e.textContent)) e.textContent = 'Your_Character, level 47'; });
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) for (const nm of names) if (n.nodeValue.includes(nm)) n.nodeValue = n.nodeValue.split(nm).join('Your_Character');
  return true; })()`;
const SELLERS = `document.querySelectorAll('.pc-list .who').forEach((e, i) => { const t = e.querySelector('i'); e.textContent = ' Seller_' + (i + 1); if (t) e.prepend(t); }); true`;
const rectsOf = (sel) => `(() => { const o = {}; for (const [k, s] of Object.entries(${JSON.stringify(sel)})) { const e = typeof s === 'string' ? document.querySelector(s) : null; if (!e) continue; const r = e.getBoundingClientRect(); o[k] = [r.left, r.top, r.width, r.height].map(Math.round); } return o; })()`;

async function shot(w, name, clip, sel) {
  await w.webContents.executeJavaScript(SCRUB + ';' + SELLERS); await new Promise(r => setTimeout(r, 120));
  const rects = await w.webContents.executeJavaScript(rectsOf(sel));
  w.webContents.invalidate(); await new Promise(r => setTimeout(r, 400));
  const k = w.webContents.isOffscreen() ? 1.5 : 1, img = await w.webContents.capturePage({ x: clip.x * k, y: clip.y * k, width: clip.width * k, height: clip.height * k });
  fs.writeFileSync(path.join(OUT, name + '.jpg'), img.toJPEG(84));
  // make rects relative to the clip
  for (const k in rects) { rects[k][0] -= clip.x; rects[k][1] -= clip.y; }
  return { name, w: clip.width, h: clip.height, rects };
}

app.whenReady().then(async () => {
  const meta = [];
  if (ONLY === 'waystone') return waystone(meta);
  if (ONLY === 'pricecheck') return pricecheck(meta);
  const w = new BrowserWindow({ width: 2100, height: 1350, show: false, webPreferences: { zoomFactor: 1.5, offscreen: true } }); w.webContents.setFrameRate(30);
  // one price alert set, so the Market shows a gold bell (this window's own storage, then reload to pick it up)
  await w.loadURL(URL); await w.webContents.executeJavaScript(`localStorage.setItem('lootsmith.watch', JSON.stringify([{ name: 'Divine Orb', dir: 'above', ex: 99999, fired: false }])); localStorage.setItem('lootsmith.reloadNote', 'off'); true`);
  await w.loadURL(URL); w.webContents.setZoomFactor(1.5); await wait(3000);
  const js = s => w.webContents.executeJavaScript(s);
  await js(`document.getElementById('dlgWelcome')?.close(); true`); // first-run setup: a new window counts as a new user
  // pictures show a new user's look, whatever the test profile was left with (in memory only, never saved)
  await js(`for (const t of Core.STYLED) profile.styles[t] = Core.normStyle(null, Core.THEMES.Classic[t]); true`);
  await js(`localStorage.setItem('lootsmith.sceneMin','0'); document.querySelector('nav.sub [data-view=board]').click(); $('#previewAt').value='early'; document.querySelector('#seg button').click(); ${SCRUB}`); await wait(1200);
  await js(SCRUB);
  meta.push(await shot(w, 'filter', { x: 0, y: 0, width: 1400, height: 640 }, {
    fname: '#fname', save: '#apply', keep: '#autoSave', more: '#menu', strict: '#seg', auto: '#seg button', autoMode: '#autoMode',
    looksTab: 'nav.sub [data-view=looks]', cats: '#catlist', preview: '#sceneGround', zone: '#previewAt', mini: '#sceneToggle', reset: '#autoCat', search: '#search', tiers: '#tiers .tier', game: '#game' }));
  // looks & sounds: the first tier card
  await js(`document.querySelector('nav.sub [data-view=looks]').click(); ${SCRUB}`);
  for (let i = 0; i < 20 && !(await js(`(() => { const c = document.querySelector('.card[data-t=S]'); return !!(c && c.offsetParent && c.getBoundingClientRect().height > 100); })()`)); i++) await wait(300);
  await js(`document.querySelector('.card[data-t=S]').scrollIntoView({ block: 'center' })`); await wait(800);
  const card = await js(`(() => { const r = document.querySelector('.card[data-t=S]').getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); })()`);
  meta.push(await shot(w, 'looks', { x: card[0], y: card[1], width: card[2], height: card[3] }, {
    stage: '.card[data-t=S] .stage', colours: '.card[data-t=S] input[data-k=text]', size: '.card[data-t=S] input[data-k=font]', sound: '.card[data-t=S] select[data-k=sound]', play: '.card[data-t=S] [data-play]',
    beam: '.card[data-t=S] select[data-k=beam]', icon: '.card[data-t=S] select[data-k=iconColor]', themes: '#themes' }));
  // market
  await js(`document.querySelector('[data-area=market]').click(); ${SCRUB}`); await wait(2500);
  await js(SCRUB);
  const my = await js(`Math.round(document.querySelector('#area-market').getBoundingClientRect().top)`);
  meta.push(await shot(w, 'market', { x: 0, y: my, width: 1400, height: 560 }, {
    priceIn: '#priceIn', refresh: '#mRefresh', msearch: '#msearch', mcats: '#mcatlist', table: '#mhead', bellOn: '.bell.on', bell: '.bell:not(.on)' }));
  // guides: the top of the anoint guide
  await js(`document.querySelector('[data-area=guides]').click(); document.querySelector('[data-guide=anoint]').click(); ${SCRUB}`); await wait(1500); await js(`document.querySelector('.gview').scrollTop = 150`); await wait(500);
  const gy = await js(`Math.round(document.querySelector('#area-guides').getBoundingClientRect().top)`);
  meta.push(await shot(w, 'guides', { x: 0, y: gy, width: 1400, height: 800 }, {
    tabs: '#area-guides .gtabs', chance: '[data-guide=chance]', steps: '.asteps', emo: '#aEmo button', search: '#aSearch', sort: '#aSort', only: '[data-aonly]', card: '#aBody .ar', name: '#aBody .ar .ah a', price: '#aBody .ar .af .px', order: '#aBody .ar .ae' }));
  if (ONLY === 'market') { fs.writeFileSync(path.join(OUT, 'shots.json'), JSON.stringify(meta, null, 1)); console.log(JSON.stringify(meta.map(m => [m.name, m.w, m.h, JSON.stringify(m.rects)]))); return app.exit(0); }
  await pricecheck(meta);
});

// the price check panel, with a rare body armour that has sockets and its "Can still roll" list open
async function pricecheck(meta) {
  const o = new BrowserWindow({ width: 470, height: 900, show: false, transparent: true, frame: false });
  await o.loadURL(URL + 'overlay.html'); o.webContents.setZoomFactor(1); await wait(1500);
  // advanced copy (tiers), a socketed rune and a fractured modifier, so the picture shows the tags, the rune divider and the Fractured switch
  await o.webContents.executeJavaScript(`lsCheck(${JSON.stringify(['Item Class: Body Armours', 'Rarity: Rare', 'Grim Shell', 'Exquisite Vest', '--------', 'Evasion Rating: 892 (augmented)', '--------', 'Requires: Level 61, 106 (augmented) Dex', '--------', 'Sockets: S S ', '--------', 'Item Level: 79', '--------', '+12% to Fire Resistance (rune)', '--------',
    '{ Fractured Prefix Modifier "Fecund" (Tier: 3) — Life }', '+86(85-99) to maximum Life', '{ Prefix Modifier "Agile" (Tier: 4) — Defences }', '110(101-115)% increased Evasion Rating',
    '{ Suffix Modifier "of the Ice" (Tier: 3) — Elemental, Cold, Resistance }', '+36(36-40)% to Cold Resistance', '{ Suffix Modifier "of the Storm" (Tier: 4) — Elemental, Lightning, Resistance }', '+29(26-30)% to Lightning Resistance',
    '{ Suffix Modifier "of the Fox" (Tier: 5) — Attribute }', '+21(21-24) to Dexterity', '--------', 'Fractured Item'].join('\n'))})`);
  for (let i = 0; i < 40 && !(await o.webContents.executeJavaScript(`!!document.querySelector('.pc-val, .pc-note')`)); i++) await wait(500);
  await wait(1000);
  await o.webContents.executeJavaScript(`document.querySelector('[data-go]').click()`);
  for (let i = 0; i < 40 && !(await o.webContents.executeJavaScript(`!!document.querySelector('.pc-list .who')`)); i++) await wait(500);
  await wait(1200);
  // keep the first few listings, then fit the window to the panel
  await o.webContents.executeJavaScript(`[...document.querySelectorAll('.pc-list > *')].slice(4).forEach(e => e.remove()); [...document.querySelectorAll('.pc-r')].find(r => /Sockets/.test(r.textContent))?.setAttribute('data-shot', 'sockets'); [...document.querySelectorAll('.pc-flags .pc-r')].find(r => /Fractured/.test(r.textContent))?.setAttribute('data-shot', 'fractured'); document.querySelector('[data-more]')?.click(); true`);
  await o.webContents.executeJavaScript(`document.querySelector('[data-can]').click()`);
  const ph = await o.webContents.executeJavaScript(`(() => { const p = document.querySelector('.panel'), out = document.getElementById('out'); return Math.min(1400, Math.ceil(p.offsetHeight - out.clientHeight + out.firstElementChild.offsetHeight + 40)); })()`);
  o.setSize(470, ph); await wait(600);
  meta.push(await shot(o, 'pricecheck', { x: 0, y: 0, width: 470, height: ph }, {
    swap: '[data-swap]', can: '[data-can]', canList: '.pc-can',
    close: '#close', name: '.pc-name', value: '.vt', reliability: '.pc-tagx', unit: '.unit', base: '[data-base]', mode: '[data-mode=close]', row: '.pc-r', box: '.pc-bx', roll: '.roll', tag: '.tg',
    go: '[data-go]', sellers: '.pc-lf', sockets: '[data-shot=sockets]', sell: '.sell', ilvl: '.pc-r .pc-bx', listings: '.pc-list', whisper: '[data-whisper]', spark: '.pc-spark', strip: '.pc-strip', more: '[data-more]', split: '.pc-split', fractured: '[data-shot=fractured]', flags: '.pc-flags', rowOn: '.pc-rows:not(.pc-base) .pc-r.on' }));
  await waystone(meta);
}

// a waystone check: the top of the panel, with a new player's avoid list
async function waystone(meta) {
  const o = new BrowserWindow({ width: 470, height: 900, show: false, transparent: true, frame: false });
  await o.loadURL(URL + 'overlay.html'); o.webContents.setZoomFactor(1); await wait(1500);
  const js = s => o.webContents.executeJavaScript(s);
  await js(`localStorage.removeItem('lootsmith.avoid'); lsCheck('Item Class: Waystones\\nRarity: Rare\\nDoom Haven\\nWaystone (Tier 15)\\n--------\\nWaystone Tier: 15\\nMonster Pack Size: +24% (augmented)\\nItem Rarity: +32% (augmented)\\nWaystone Drop Chance: +60% (augmented)\\n--------\\nItem Level: 79\\n--------\\nMonsters deal 22% of Damage as Extra Cold\\n-10% maximum Player Resistances\\nMonsters fire 2 additional Projectiles\\nMonsters are Armoured\\n23% more Pack size')`);
  for (let i = 0; i < 40 && !(await js(`!!document.querySelector('[data-way]')`)); i++) await wait(500);
  for (let i = 0; i < 20 && !(await js(`[...document.images].every(i => i.complete && i.naturalWidth)`)); i++) await wait(500); // icons
  await wait(1000);
  const h = await js(`Math.ceil(document.querySelector('[data-way]').getBoundingClientRect().bottom + 12)`);
  meta.push(await shot(o, 'waystone', { x: 0, y: 0, width: 470, height: h }, {
    head: '.pc-way .wh', bonus: '.pc-way .wb', avoided: '.pc-wm.bad button', other: '.pc-wm:not(.bad) button', bonusMod: '.pc-wm:not(:has(button))', value: '.vt' }));
  fs.writeFileSync(path.join(OUT, 'shots.json'), JSON.stringify(meta, null, 1));
  console.log(JSON.stringify(meta.map(m => [m.name, m.w, m.h, JSON.stringify(m.rects)])));
  app.exit(0);
}
