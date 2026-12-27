// Retakes the help guide pictures: writes <outDir>/*.jpg (copy them to help/) and the marker spots in shots.json.
// Pass 'waystone', 'pricecheck' or 'gear' (gear check, My gear and waystone) as a second argument to retake only that, 'market' for the Market and
// Guides pictures, 'filter' for the loot filter picture, 'sim' for the crafting simulator, or 'web' for the website's pictures (copy those to web/; 'web quick' retakes only the loot filter and Character page).
// Needs a test server on port 47811 with prices loaded, best with the made-up player of tools/demo-log.js. Run: electron tools/help-shots.js <outDir>
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
const OUT = process.argv[2], ONLY = process.argv[3], URL = 'http://127.0.0.1:47811/';
const wait = ms => new Promise(r => setTimeout(r, ms));
for (const k of ['uncaughtException', 'unhandledRejection']) process.on(k, e => { console.error('ERR', e); app.exit(1); });

// in-page: replace any character/account name with a placeholder, wherever it shows (Exile is the made-up one)
const SCRUB = `(() => { if (typeof player !== 'undefined' && player?.name === 'Exile') return true;
  const names = new Set([typeof player !== 'undefined' && player && player.name].filter(Boolean));
  document.querySelectorAll('.who').forEach(e => { if (/, level/.test(e.textContent)) e.textContent = 'Your_Character, level 47'; });
  document.querySelectorAll('.mg-who').forEach(e => { const s = e.querySelector('span'); s.innerHTML = s.textContent.split(' ').slice(0, 2).join(' ') + ' <b>Your_Character</b>, level 47'; });
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) for (const nm of names) if (n.nodeValue.includes(nm)) n.nodeValue = n.nodeValue.split(nm).join('Your_Character');
  return true; })()`;
const SELLERS = `document.querySelectorAll('.pc-list .who').forEach((e, i) => { const t = e.querySelector('i'), m = e.querySelector('small'); e.textContent = ' Seller_' + (i + 1); if (t) e.prepend(t); if (m) e.append(m); }); true`;
const rectsOf = (sel) => `(() => { const o = {}; for (const [k, s] of Object.entries(${JSON.stringify(sel)})) { const e = typeof s === 'string' ? document.querySelector(s) : null; if (!e) continue; const r = e.getBoundingClientRect(); o[k] = [r.left, r.top, r.width, r.height].map(Math.round); } return o; })()`;

async function shot(w, name, clip, sel) {
  await w.webContents.executeJavaScript("document.querySelectorAll('#toast').forEach(t => t.style.display = 'none');" + SCRUB + ';' + SELLERS); await new Promise(r => setTimeout(r, 120));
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
  if (ONLY === 'gear') return gearcheck(meta);
  if (ONLY === 'pricecheck') return pricecheck(meta);
  if (ONLY === 'web') return web();
  const w = new BrowserWindow({ width: 2100, height: 1350, show: false, webPreferences: { zoomFactor: 1.5, offscreen: true } }); w.webContents.setFrameRate(30);
  // one price alert set, so the Market shows a gold bell (this window's own storage, then reload to pick it up)
  await w.loadURL(URL); await w.webContents.executeJavaScript(`localStorage.setItem('lootsmith.watch', JSON.stringify([{ name: 'Divine Orb', dir: 'above', ex: 99999, fired: false }])); localStorage.setItem('lootsmith.reloadNote', 'off'); true`);
  await w.loadURL(URL); w.webContents.setZoomFactor(1.5); await wait(3000);
  const js = s => w.webContents.executeJavaScript(s);
  await js(`document.getElementById('dlgWelcome')?.close(); true`); // first-run setup: a new window counts as a new user
  if (ONLY === 'sim') { await simPics(js, (n, sel) => shot(w, n, { x: 0, y: 64, width: 1400, height: n === 'guideme' ? 640 : 720 }, sel).then(m => meta.push(m))); return done(meta); }
  // pictures show a new user's look, whatever the test profile was left with (in memory only, never saved)
  await js(`for (const t of Core.STYLED) profile.styles[t] = Core.normStyle(null, Core.THEMES.Classic[t]); true`);
  await js(`localStorage.setItem('lootsmith.sceneMin','0'); document.querySelector('nav.sub [data-view=board]').click(); $('#previewAt').value='early'; $('#autoSave').checked = true; $('#apply').classList.remove('pending'); document.querySelector('#seg button').click(); ${SCRUB}`); await wait(1200);
  await js(SCRUB);
  meta.push(await shot(w, 'filter', { x: 0, y: 0, width: 1400, height: 640 }, {
    fpick: '#fpick', save: '#apply', keep: '#autoSave', more: '#menu', strict: '#seg', auto: '#seg button', autoMode: '#autoMode',
    looksTab: 'nav.sub [data-view=looks]', cats: '#catlist', preview: '#sceneGround', zone: '#previewAt', mini: '#sceneToggle', reset: '#autoCat', search: '#search', tiers: '#tiers .tier', game: '#game' }));
  if (ONLY === 'filter') return done(meta);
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
  await js(`document.querySelector('[data-area=guides]').click(); document.querySelector('[data-guide=anoint]').click(); ${SCRUB}`); await wait(1500); await js(`document.querySelector('.gview').scrollTop = 200`); await wait(500);
  const gy = await js(`Math.round(document.querySelector('#area-guides').getBoundingClientRect().top)`);
  meta.push(await shot(w, 'guides', { x: 0, y: gy, width: 1400, height: 800 }, {
    tabs: '#area-guides .gtabs', chance: '[data-guide=chance]', steps: '.asteps', emo: '#aEmo button', search: '#aSearch', sort: '#aSort', only: '[data-aonly]', card: '#aBody .ar', name: '#aBody .ar .ah a', price: '#aBody .ar .af .px', order: '#aBody .ar .ae' }));
  if (ONLY === 'market') return done(meta);
  await simPics(js, (n, sel) => shot(w, n, { x: 0, y: 64, width: 1400, height: n === 'guideme' ? 640 : 720 }, sel).then(m => meta.push(m)));
  await pricecheck(meta);
});

// the price check panel, with a rare body armour that has sockets 
async function pricecheck(meta) {
  const o = new BrowserWindow({ width: 434, height: 900, show: false, transparent: true, frame: false });
  await o.loadURL(URL + 'overlay.html'); o.webContents.setZoomFactor(1); await wait(1500);
  // advanced copy (tiers), a socketed rune and a fractured modifier, so the picture shows the tags, the rune divider and the Fractured switch
  await o.webContents.executeJavaScript(`lsCheck(${JSON.stringify(['Item Class: Body Armours', 'Rarity: Rare', 'Grim Shell', 'Exquisite Vest', '--------', 'Evasion Rating: 892 (augmented)', '--------', 'Requires: Level 61, 106 (augmented) Dex', '--------', 'Sockets: S S ', '--------', 'Item Level: 79', '--------', '+12% to Fire Resistance (rune)', '--------',
    '{ Fractured Prefix Modifier "Fecund" (Tier: 3) — Life }', '+86(85-99) to maximum Life', '{ Prefix Modifier "Agile" (Tier: 4) — Defences }', '110(101-115)% increased Evasion Rating',
    '{ Suffix Modifier "of the Ice" (Tier: 3) — Elemental, Cold, Resistance }', '+36(36-40)% to Cold Resistance', '{ Suffix Modifier "of the Storm" (Tier: 4) — Elemental, Lightning, Resistance }', '+29(26-30)% to Lightning Resistance',
    '{ Suffix Modifier "of the Fox" (Tier: 5) — Attribute }', '+21(21-24) to Dexterity', '--------', 'Fractured Item'].join('\n'))})`);
  for (let i = 0; i < 40 && !(await o.webContents.executeJavaScript(`!!document.querySelector('.pc-val:not(:has([data-pending])), .pc-note')`)); i++) await wait(500);
  await wait(1000);
  await o.webContents.executeJavaScript(`document.querySelector('[data-go]').click()`);
  for (let i = 0; i < 40 && !(await o.webContents.executeJavaScript(`!!document.querySelector('.pc-list .who')`)); i++) await wait(500);
  await wait(1200);
  // keep the first few listings, then fit the window to the panel
  await o.webContents.executeJavaScript(`[...document.querySelectorAll('.pc-list > *')].slice(4).forEach(e => e.remove()); [...document.querySelectorAll('.pc-r')].find(r => /Sockets/.test(r.textContent))?.setAttribute('data-shot', 'sockets'); [...document.querySelectorAll('.pc-flags .pc-r')].find(r => /Fractured/.test(r.textContent))?.setAttribute('data-shot', 'fractured'); [...document.querySelectorAll('.pc-r')].find(r => /empty/.test(r.textContent))?.setAttribute('data-shot', 'slots'); document.querySelector('[data-more]')?.click(); true`);
  const ph = await o.webContents.executeJavaScript(`(() => { const p = document.querySelector('.panel'), out = document.getElementById('out'); return Math.min(1400, Math.ceil(p.offsetHeight - out.clientHeight + out.firstElementChild.offsetHeight + 40)); })()`);
  o.setSize(434, ph); await wait(600);
  meta.push(await shot(o, 'pricecheck', { x: 0, y: 0, width: 434, height: ph }, {
    gear: '[data-gear]', swap: '[data-swap]',
    close: '#close', name: '.pc-name', value: '.vt', reliability: '.pc-tagx', unit: '.unit', base: '[data-base]', mode: '[data-mode=close]', row: '.pc-r', box: '.pc-bx', roll: '.roll', tag: '.tg',
    go: '[data-go]', sellers: '.pc-lf', sockets: '[data-shot=sockets]', sell: '.sell', ilvl: '.pc-r .pc-bx', listings: '.pc-list', whisper: '[data-whisper]', spark: '.pc-spark', strip: '.pc-strip', more: '[data-more]', split: '.pc-split', fractured: '[data-shot=fractured]', flags: '.pc-flags', rowOn: '.pc-rows:not(.pc-base) .pc-r.on', rarity: '[data-rar]', slots: '[data-shot=slots]' }));
  await gearcheck(meta);
}

// what the player in the pictures wears; saved on the test server only
const WORN = (() => { const it = (cls, base, name, props, ...mods) => [`Item Class: ${cls}`, 'Rarity: Rare', name, base, '--------', ...props, '--------', 'Item Level: 80', '--------', ...mods].join('\n'), P = (t, x) => `{ Prefix Modifier "A" (Tier: ${t}) }\n${x}`, S = (t, x) => `{ Suffix Modifier "B" (Tier: ${t}) }\n${x}`;
  return { w1: it('Bows', 'Warmonger Bow', 'Gale Song', ['Physical Damage: 90-150 (augmented)', 'Critical Hit Chance: 5.00%', 'Attacks per Second: 1.20'], P(4, '80(75-94)% increased Physical Damage'), P(5, 'Adds 12(10-14) to 21(18-22) Physical Damage'), S(3, '16(14-16)% increased Attack Speed'), S(4, '+3 to Level of all Projectile Skills')), o1: it('Quivers', 'Visceral Quiver', 'Storm Rest', [], P(3, '+60(50-64) to maximum Life')),
    helmet: it('Helmets', 'Hooded Mask', 'Doom Veil', ['Evasion Rating: 210'], P(3, '+75(70-84) to maximum Life')), body: it('Body Armours', 'Exquisite Vest', 'Grim Shell', ['Evasion Rating: 892 (augmented)'], P(3, '+86(85-99) to maximum Life')), gloves: it('Gloves', 'Intricate Gloves', 'Oath Grip', ['Evasion Rating: 96'], S(4, '+29(26-30)% to Lightning Resistance')),
    boots: it('Boots', 'Cinched Boots', 'Dusk Trail', ['Evasion Rating: 120'], P(2, '30% increased Movement Speed')), belt: it('Belts', 'Fine Belt', 'Bramble Cord', [], P(3, '+80(70-84) to maximum Life')), amulet: it('Amulets', 'Dusk Amulet', 'Rune Locket', [], S(5, '+21(21-24) to Dexterity')), life: it('Life Flasks', 'Ultimate Life Flask', 'Red Vial', [], S(1, '20% increased Recovery rate')), charm1: it('Charms', 'Golden Charm', 'Gold Token', [], S(1, '20% increased Duration')), charm2: it('Charms', 'Ruby Charm', 'Ember Token', [], S(1, '20% increased Duration')), charm3: it('Charms', 'Sapphire Charm', 'Frost Token', [], S(1, '20% increased Duration')), mana: it('Mana Flasks', 'Ultimate Mana Flask', 'Blue Vial', [], S(1, '20% increased Recovery rate')),
    ring1: it('Rings', 'Ruby Ring', 'Brood Loop', [], P(5, '+58(55-64) to maximum Life'), S(4, '+28(26-30)% to Fire Resistance')), ring2: it('Rings', 'Sapphire Ring', 'Vortex Coil', [], S(3, '+38(36-40)% to Cold Resistance')) }; })();
// a ring to check, and the four modifiers the player marked
const RING = ['Item Class: Rings', 'Rarity: Rare', 'Dread Band', 'Ruby Ring', '--------', 'Item Level: 80', '--------', '{ Prefix Modifier "Rotund" (Tier: 3) — Life }', '+80(70-84) to maximum Life', '{ Suffix Modifier "of the Drake" (Tier: 5) — Fire }', '+22(21-25)% to Fire Resistance', '{ Suffix Modifier "of the Ice" (Tier: 3) — Cold }', '+36(36-40)% to Cold Resistance', '{ Suffix Modifier "of the Fox" (Tier: 5) — Attribute }', '+21(21-24) to Dexterity'].join('\n');
const WANTS = { Rings: { 'P|# to maximum life': [4, 8, '+# to maximum Life'], 'S|#% to fire resistance': [3, 8, '+#% to Fire Resistance'], 'S|#% to cold resistance': [0, 8, '+#% to Cold Resistance'], 'P|# to maximum mana': [0, 12, '+# to maximum Mana'] } };
// My gear with a ring waiting to be saved
async function mygear(meta, ring) {
  const o = new BrowserWindow({ width: 434, height: 900, show: false, transparent: true, frame: false });
  await o.loadURL(URL + 'overlay.html'); o.webContents.setZoomFactor(1); await wait(1000);
  const js = s => o.webContents.executeJavaScript(s);
  await js(`localStorage.removeItem('lootsmith.wants'); lsMine(${JSON.stringify(ring)})`);
  for (let i = 0; i < 40 && !(await js(`!!document.querySelector('.mg') && [...document.images].every(i => i.complete)`)); i++) await wait(300);
  await wait(500);
  const h = await js(`(() => { const p = document.querySelector('.panel'), out = document.getElementById('out'); return Math.ceil(p.offsetHeight - out.clientHeight + out.firstElementChild.offsetHeight + 40); })()`);
  o.setSize(434, h); await wait(600);
  meta.push(await shot(o, 'mygear', { x: 0, y: 0, width: 434, height: h }, { top: '.mg-top', who: '.mg-who', sets: '.mg-sets [data-set="1"]', ring: '[data-slot=ring1]', helmet: '[data-slot=helmet]', offhand: '[data-slot=o1]', low: '.mg-low .mg-box' }));
}

// the gear check of a ring, for a player who has marked four modifiers
async function gearcheck(meta) {
  const o = new BrowserWindow({ width: 434, height: 900, show: false, transparent: true, frame: false });
  await o.loadURL(URL + 'overlay.html'); o.webContents.setZoomFactor(1); await wait(1500);
  const js = s => o.webContents.executeJavaScript(s);
  for (const [slot, text] of Object.entries(WORN)) await js(`fetch('/api/mygear', { method: 'POST', headers: { 'content-type': 'application/json', 'x-lootsmith-token': document.querySelector('meta[name=lootsmith-token]').content }, body: ${JSON.stringify(JSON.stringify({ slot, text }))} }).then(async r => { if (!r.ok) throw new Error(await r.text()); })`);
  await js(`localStorage.setItem('lootsmith.wants', JSON.stringify(${JSON.stringify(WANTS)}));
    lsGear(${JSON.stringify(RING)})`);
  for (let i = 0; i < 40 && !(await js(`!!document.querySelector('[data-verdict]') && !!document.querySelector('.pc-guide')`)); i++) await wait(500);
  for (let i = 0; i < 20 && !(await js(`[...document.images].every(i => i.complete && i.naturalWidth)`)); i++) await wait(500); // icons
  await wait(1000);
  const h = await js(`(() => { const p = document.querySelector('.panel'), out = document.getElementById('out'); return Math.ceil(p.offsetHeight - out.clientHeight + out.firstElementChild.offsetHeight + 40); })()`);
  o.setSize(434, h); await wait(600);
  meta.push(await shot(o, 'gearcheck', { x: 0, y: 0, width: 434, height: h }, {
    price: '[data-price]', verdict: '[data-verdict]', ok: '.pc-gear li.ok', low: '.pc-gear li.low', miss: '.pc-gear li.miss', tier: '.pc-gear .gt', also: '.pc-gear h4', star: '.pc-gear li:not(.ok):not(.low):not(.miss) .pc-star', add: '.pc-add input', room: '.pc-guides ~ .pc-sec .room', guide: '.pc-guide details:first-child summary', hit: '.pc-guide summary em', other: '.pc-guide details:nth-child(2) summary', can: '.pc-can > div', chance: '.pc-can em', pick: '.pc-can .pc-star', worn: '.pc-worn', wornat: '[data-wornat]' }));
  await mygear(meta, WORN.ring1.replace('Brood Loop', 'Dread Band').replace('+58(55-64)', '+80(70-84)'));
  await waystone(meta);
}

// a waystone check: the top of the panel, with a new player's avoid list and one modifier marked as wanted
async function waystone(meta) {
  const o = new BrowserWindow({ width: 434, height: 900, show: false, transparent: true, frame: false });
  await o.loadURL(URL + 'overlay.html'); o.webContents.setZoomFactor(1); await wait(1500);
  const js = s => o.webContents.executeJavaScript(s);
  await js(`localStorage.removeItem('lootsmith.avoid'); localStorage.setItem('lootsmith.waywant', '["#% more pack size"]'); lsCheck(${JSON.stringify(WAYSTONE)})`);
  for (let i = 0; i < 40 && !(await js(`!!document.querySelector('[data-way]')`)); i++) await wait(500);
  for (let i = 0; i < 20 && !(await js(`[...document.images].every(i => i.complete && i.naturalWidth)`)); i++) await wait(500); // icons
  await wait(1000);
  const h = await js(`Math.ceil(document.querySelector('.pc-base').getBoundingClientRect().bottom + 12)`);
  await o.webContents.executeJavaScript('Promise.all([...document.fonts].map(f => f.load())).then(() => true)'); await o.webContents.capturePage(); await wait(800); // the bold font only loads once it is painted
  meta.push(await shot(o, 'waystone', { x: 0, y: 0, width: 434, height: h }, {
    head: '.pc-way .wh', bonus: '.pc-way .wb', avoided: '.pc-wm.bad button', other: '.pc-wm:not(.bad) button', wanted: '.pc-wm.good [data-want]', tier: '.pc-pair .pc-r', value: '.vt' }));
  done(meta);
}
function done(meta) { fs.writeFileSync(path.join(OUT, 'shots.json'), JSON.stringify(meta, null, 1)); console.log(meta.map(m => JSON.stringify([m.name, m.w, m.h, m.rects])).join('\n')); app.exit(0); }

// The crafting simulator, both ways. The dice are fixed, so the pictures come out the same every time.
async function simPics(js, take) {
  await js(`document.querySelector('[data-area=guides]').click(); document.querySelector('[data-guide=sim]').click(); true`); await wait(1200);
  const craft = (base, steps, mode, cur, tab) => js(`(async () => { let s = 5; const was = Math.random; Math.random = () => (s = s * 48271 % 2147483647) / 2147483647;
    const p = await modList(); p.info = await itemInfo(); simStart(Craft.start(p, '${base}', 82, simImps(p.info['${base}'])[0]));
    for (const [name, omens = []] of ${JSON.stringify(steps)}) { sim.omens = omens; const r = Craft.use(p, sim.item, name, omens); simStep(p, name, r); sim.item = r.item; sim.omens = []; }
    Math.random = was; simSetMode('${mode === 'guide' ? 'guide' : 'free'}'); gdSet('best'); simCur = '${cur}'; simTab = '${tab || 'orbs'}'; await renderSim(); return sim.item.mods.map(m => m.text).join(' | '); })()`).then(x => console.log(base, x));
  await craft('Sapphire Ring', [['Orb of Transmutation'], ['Orb of Augmentation'], ['Regal Orb'], ['Exalted Orb']], 'free', 'Exalted Orb');
  await js(`sim.omens = ['Omen of Dextral Exaltation']; renderSim()`); await wait(1500);
  await take('sim', { modes: '#simMode', tabs: '#simBody .cs-tabs', orb: '#simBody .st [data-cur="Exalted Orb"]', omens: '#simBody .cs-obs', art: '#simBody .cs-mid', mods: '#simBody .cs-it ul', undo: '#simBody [data-sim=undo]', change: '#simBody [data-sim=pick]', odds: '#simOdds', use: '#simOdds [data-sim=use]', list: '#simOdds .cs-odds', log: '#simBody .cs-log' });
  await craft('Sapphire Ring', [['Orb of Transmutation'], ['Orb of Augmentation']], 'guide', ''); await wait(1500);
  await take('guideme', { modes: '#simMode', item: '#simBody .cs-it', art: '#simBody .cs-mid', mods: '#simBody .cs-it ul', glow: '#simBody .gd-b .glow', panel: '#simBody .cs-r', goals: '#simBody [data-goal]', ok: '#simBody [data-ok]', undo: '#simBody [data-sim=undo]' });
  await js(`(async () => { const p = await modList(); let s = 5; Math.random = () => (s = s * 48271 % 2147483647) / 2147483647; simSetMode('odds'); od = null; localStorage.removeItem('craftsim.odds'); localStorage.setItem('lootsmith.wants', JSON.stringify({ Rings: { 'P|# to maximum life': [4, 8, ''], 'S|#% to fire resistance': [4, 8, ''] } }));
    odTake(p, 'Sapphire Ring', 82, simImps((await itemInfo())['Sapphire Ring'])[0]); odPick = false; await renderSim(); document.querySelector('[data-od=go]').click(); return true; })()`);
  for (let i = 0; i < 100 && !(i > 2 && await js('!odBusy')); i++) await wait(400); await wait(800);
  await take('chances', { item: '.od-item', tier: '.od-wants select', add: '.od-add', white: '#odWhite', go: '.od-go', best: '.od-way.on .od-h', step: '.od-steps li', edit: '[data-od=edit]', other: '.od-way:not(.on)', big: '.od-big', wrong: '.od .cs-odds', buy: '.od-buy' });
}

// The price check over a photo of the game (tools/scene.jpg), the gear check beside My gear, and the picture shown when the site is shared
async function scenes(board) {
  const uri = i => 'data:image/png;base64,' + i.toPNG().toString('base64'), file = f => 'data:image/' + (/svg/.test(f) ? 'svg+xml' : 'jpeg') + ';base64,' + fs.readFileSync(path.join(__dirname, '..', f)).toString('base64');
  const page = async (name, width, height, html, q = 84) => { const w = new BrowserWindow({ width: width + 20, height: height + 20, show: false, webPreferences: { offscreen: true, zoomFactor: 1 } }); const t = path.join(app.getPath('temp'), 'lootsmith-scene.html');
    fs.writeFileSync(t, `<!DOCTYPE html><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Alegreya+SC:wght@700&family=Alegreya+Sans:wght@400;700&display=swap"><style>*{box-sizing:border-box}body{margin:0;width:${width}px;height:${height}px;overflow:hidden;position:relative;background:#0f0b09;color:#f1e6cf;font-family:"Alegreya Sans"}</style>${html}`);
    await w.loadFile(t); await w.webContents.executeJavaScript('document.fonts.ready.then(() => Promise.all([...document.images].map(i => i.decode()))).then(() => true)'); await wait(700);
    fs.writeFileSync(path.join(OUT, name + '.jpg'), (await w.webContents.capturePage({ x: 0, y: 0, width, height })).toJPEG(q)); fs.unlinkSync(t); };
  const panel = async (open, ready, more) => { const o = new BrowserWindow({ width: 434, height: 900, show: false, transparent: true, frame: false }), js = s => o.webContents.executeJavaScript(s);
    await o.loadURL(URL + 'overlay.html'); o.webContents.setZoomFactor(1); await wait(1000); await js(open + '; true'); for (let i = 0; i < 40 && !(await js(ready)); i++) await wait(400); await wait(1200); if (more) { await js(more); await wait(4500); await js(`[...document.querySelectorAll('.pc-list > *')].slice(4).forEach(e => e.remove()); true`); }
    const h = await js(`(() => { const p = document.querySelector('.panel'), out = document.getElementById('out'); return Math.ceil(p.offsetHeight - out.clientHeight + out.firstElementChild.offsetHeight + 40); })()`); o.setSize(434, h); await wait(600); await js(SELLERS);
    if (!(await js(`!document.querySelector('.mg-who') || !!document.querySelector('.mg-who').textContent.match(/\\bExile\\b/)`))) throw new Error('A real character is showing: start the test server with the made-up player (tools/demo-log.js)');
    return { h, img: await o.webContents.capturePage(), js, o }; };
  const sword = await panel(`lsCheck(${JSON.stringify(SWORD)})`, `!!document.querySelector('.pc-val:not(:has([data-pending])), .pc-note')`, `document.querySelector('[data-go]').click(); true`);
  const gear = await panel(`localStorage.setItem('lootsmith.wants', JSON.stringify(${JSON.stringify(WANTS)})); lsGear(${JSON.stringify(RING)})`, `!!document.querySelector('.pc-guide') && [...document.images].every(i => i.complete)`);
  const mine = await panel(`lsMine(${JSON.stringify(RING)})`, `!!document.querySelector('.mg') && [...document.images].every(i => i.complete)`);
  const way = await panel(`localStorage.removeItem('lootsmith.avoid'); lsCheck(${JSON.stringify(WAYSTONE)})`, `!!document.querySelector('[data-way]') && [...document.images].every(i => i.complete && i.naturalWidth)`);
  const bg = file('tools/scene.jpg');
  await page('shot-price', 1600, 1091, `<img src="${bg}" style="position:absolute;inset:0"><div style="position:absolute;left:627px;top:0;width:563px;height:1091px;overflow:hidden"><img src="${bg}" style="position:absolute;left:-1010px;top:0;height:1300px;width:1600px;transform:scaleX(-1)"></div><img src="${uri(sword.img)}" style="position:absolute;left:619px;top:${Math.max(0, Math.round((1076 - sword.h * 1.238) / 2))}px;width:582px">`);
  await page('shot-gear', 1000, 1080, `<div style="position:absolute;inset:0;background:radial-gradient(ellipse 70% 60% at 90% 0, #2e617088, transparent 75%),radial-gradient(ellipse at 20% 10%, #3d1f10, #0f0b09 75%)"></div><img src="${uri(gear.img)}" style="position:absolute;left:16px;top:16px;width:480px"><img src="${uri(mine.img)}" style="position:absolute;left:504px;top:16px;width:480px"><div style="position:absolute;left:504px;top:660px;width:480px;height:396px;overflow:hidden;-webkit-mask-image:linear-gradient(#000 78%,transparent 96%)"><img src="${uri(way.img)}" style="width:480px"></div>`);
  const li = t => `<li style="display:flex;gap:14px;align-items:center;margin:0 0 11px"><i style="width:10px;height:10px;transform:rotate(45deg);background:#e8894a"></i>${t}</li>`;
  await page('og', 1200, 630, `<div style="position:absolute;inset:0;background:radial-gradient(ellipse 60% 80% at 80% 0%, #2e617099, transparent 72%),radial-gradient(ellipse 80% 90% at 0 100%, #4a2010, transparent 70%),#0f0b09"></div><img src="${uri(board)}" style="position:absolute;left:590px;top:84px;width:860px;border:1px solid #ffffff22;border-radius:14px;box-shadow:0 20px 60px #000">
    <img src="${file('build/icon.svg')}" style="position:absolute;left:48px;top:62px;width:96px"><b style="position:absolute;left:168px;top:66px;font:700 72px 'Alegreya SC';color:#e9c27a">Lootsmith</b>
    <div style="position:absolute;left:48px;top:182px;font-size:29px;width:520px">Your free Path of Exile 2 companion</div><ul style="position:absolute;left:52px;top:244px;list-style:none;margin:0;padding:0;font-size:25px;width:530px">${['A loot filter that follows the market', 'Price check and gear check in game', 'A crafting simulator that guides you', 'Orb of Chance, anoint and socket guides', 'Live prices and seven-day trends'].map(li).join('')}</ul>
    <div style="position:absolute;left:48px;top:540px;font-size:22px;color:#b9ab93"><b style="color:#e9c27a">lootsmith.app</b>&ensp;Free, no account needed</div>`);
}
const WAYSTONE = 'Item Class: Waystones\nRarity: Rare\nDoom Haven\nWaystone (Tier 15)\n--------\nRevives Available: 0 (augmented)\nItem Rarity: +32% (augmented)\nPack Size: +24% (augmented)\nMonster Rarity: +23% (augmented)\nMonster Effectiveness: +29% (augmented)\nWaystone Drop Chance: +60% (augmented)\n--------\nItem Level: 79\n--------\nMonsters deal 22% of Damage as Extra Cold\n-10% maximum Player Resistances\nMonsters fire 2 additional Projectiles\nMonsters are Armoured\n23% more Pack size';
// the sword in tools/scene.jpg
const SWORD = ['Item Class: Two Hand Swords', 'Rarity: Rare', 'Vortex Scalpel', 'Arming Longsword', '--------', 'Quality: +20% (augmented)', 'Physical Damage: 218-363 (augmented)', 'Critical Hit Chance: 6.25% (augmented)', 'Attacks per Second: 1.20', '--------', 'Requires: Level 45, 50 Str, 50 Dex', '--------', 'Sockets: S S ', '--------', 'Item Level: 46', '--------', '36% increased Physical Damage (rune)', '--------',
  '{ Prefix Modifier "Glinting" (Tier: 6) — Physical, Attack }', '28(25-34)% increased Physical Damage', '+64(47-72) to Accuracy Rating', '{ Prefix Modifier "Cruel" (Tier: 4) — Physical, Attack }', '124(110-134)% increased Physical Damage', '{ Suffix Modifier "of Triumph" (Tier: 4) — Life }', 'Gain 39(27-40) Life per enemy killed', '{ Suffix Modifier "of the Lion" (Tier: 5) — Attribute }', '+19(17-20) to Strength', '{ Suffix Modifier "of Puncturing" (Tier: 5) — Attack, Critical }', '25(20-26)% increased Critical Hit Chance'].join('\n');

// The website's pictures, 1600 wide
async function web() {
  if (process.argv[4] === 'scenes') { await scenes(require('electron').nativeImage.createFromPath(path.join(OUT, 'shot-filter-board.jpg'))); return app.exit(0); }
  const w = new BrowserWindow({ width: 2400, height: 1350, show: false, webPreferences: { zoomFactor: 1.5, offscreen: true } }); w.webContents.setFrameRate(30);
  await w.loadURL(URL); await w.webContents.executeJavaScript(`localStorage.setItem('lootsmith.watch', JSON.stringify([{ name: 'Divine Orb', dir: 'above', ex: 99999, fired: false }])); localStorage.setItem('lootsmith.reloadNote', 'off'); true`);
  await w.loadURL(URL); w.webContents.setZoomFactor(1.5); await wait(3000);
  const js = s => w.webContents.executeJavaScript(s);
  await js(`document.getElementById('dlgWelcome')?.close(); for (const t of Core.STYLED) profile.styles[t] = Core.normStyle(null, Core.THEMES.Classic[t]); $('#autoSave').checked = true; $('#apply').classList.remove('pending'); document.hasFocus = () => true; embers.start(); true`); await wait(3500);
  const save = async (name, height = 900) => { await js(`document.querySelectorAll('#toast').forEach(t => t.style.display = 'none'); true`); await wait(400);
    const i = (await w.webContents.capturePage()).resize({ width: 1600, quality: 'best' }).crop({ x: 0, y: 0, width: 1600, height }); fs.writeFileSync(path.join(OUT, name + '.jpg'), i.toJPEG(82)); return i; };
  await js(`document.querySelector('nav.sub [data-view=board]').click(); document.querySelector('#seg button').click(); true`); await wait(1000); await save('shot-filter');
  const quick = process.argv[4] === 'quick'; let board; if (!quick) {
  await js(`document.querySelector('#sceneToggle').click(); true`); await wait(600); board = await save('shot-filter-board'); await js(`document.querySelector('#sceneToggle').click(); true`);
  await simPics(js, name => save(...{ sim: ['shot-simulator', 780], guideme: ['shot-guide-me', 700], chances: ['shot-chances', 780] }[name]));
  }
  const o = new BrowserWindow({ width: 434, height: 970, show: false, transparent: true, frame: false }), oj = s => o.webContents.executeJavaScript(s);
  await o.loadURL(URL + 'overlay.html'); o.webContents.setZoomFactor(1); await wait(1200);
  for (const [slot, text] of Object.entries(WORN)) await oj(`fetch('/api/mygear', { method: 'POST', headers: { 'content-type': 'application/json', 'x-lootsmith-token': document.querySelector('meta[name=lootsmith-token]').content }, body: ${JSON.stringify(JSON.stringify({ slot, text }))} }).then(r => r.ok)`);
  await js(`document.querySelector('[data-area=character]').click(); true`); w.webContents.setZoomFactor(1.5); await wait(3500); await save('shot-character');
  if (!quick) await scenes(board); app.exit(0);
}
