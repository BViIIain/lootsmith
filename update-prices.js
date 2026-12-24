// Downloads live PoE2 data into data.js:
//  - poe.ninja: item names, icons and prices (the same source FilterBlade uses)
//  - NeverSink's PoE2 filter, all 7 strictness files (the base of FilterBlade): gear tier lists, and at which
//    strictness every block gets hidden.
// Usage: node update-prices.js ["League Name"]. server.js calls refresh() every 15 minutes. On failure the old data.js is kept.
const fs = require('fs');
const path = require('path');

const API = 'https://poe.ninja/poe2/api';
const TYPES = [ // [poe.ninja type, category shown in the app]
  ['Currency', 'Currency'], ['Ritual', 'Omens'], ['Runes', 'Runes'], ['SoulCores', 'Soul Cores'], ['Idols', 'Idols'],
  ['Essences', 'Essences'], ['Delirium', 'Liquid Emotions'], ['Breach', 'Breach'], ['Abyss', 'Abyss Bones'],
  ['Expedition', 'Expedition'], ['Verisium', 'Verisium & Alloys'], ['Fragments', 'Fragments'],
  ['UncutGems', 'Uncut Gems'], ['LineageSupportGems', 'Lineage Gems'], ['Forgemarks', 'Forgemarks'],
];
const NS_BASE = "https://raw.githubusercontent.com/NeverSinkDev/NeverSink-Filter-for-PoE2/main/NeverSink's%20filter%202%20-%20";
const NS_FILES = ['0-SOFT', '1-REGULAR', '2-SEMI-STRICT', '3-STRICT', '4-VERY-STRICT', '5-UBER-STRICT', '6-UBER-PLUS-STRICT'];
const GEAR_TYPES = ['uniques', 'rr', 'exoticbases', 'chancing'];
// Fresh downloads go to LOOTSMITH_DATA (the desktop app sets it to the user's app-data folder, since an installed
// app can't write into its own files). The data.js shipped with the app is the starting snapshot.
const BUNDLED = path.join(__dirname, 'data.js');
const exchange = require('./exchange.js');
const IDS_FILE = path.join(process.env.LOOTSMITH_DATA || __dirname, 'cache', 'item-ids.json'); // game ID -> item name
const ANOINTS_FILE = path.join(process.env.LOOTSMITH_DATA || __dirname, 'cache', 'anoints.js'); // the Anoint guide's recipes, fetched
const ESSENCES_FILE = path.join(process.env.LOOTSMITH_DATA || __dirname, 'cache', 'essences.js'); // what each essence adds, fetched
const NAMES_FILE = path.join(process.env.LOOTSMITH_DATA || __dirname, 'cache', 'trade-names.json'); // the trade site's item names, and names it dropped
const INFO_FILE = path.join(process.env.LOOTSMITH_DATA || __dirname, 'cache', 'item-info.json'); // item name -> what its in-game tooltip says
// Raise INFO_VERSION whenever item-info.json gains new fields: every copy then rebuilds it at its next refresh after updating,
// instead of keeping an older file for up to a day. A file whose wiki part failed is rebuilt again after an hour.
const INFO_VERSION = 8;
function infoStale() {
  try { const i = JSON.parse(fs.readFileSync(INFO_FILE, 'utf8')); return i.__v !== INFO_VERSION || (!i.__wiki && Date.now() - fs.statSync(INFO_FILE).mtimeMs > 3600 * 1000); }
  catch { return true; } // missing or unreadable
}
const DATA_FILE = process.env.LOOTSMITH_DATA ? path.join(process.env.LOOTSMITH_DATA, 'data.js') : BUNDLED;

// Conditional requests: each answer's ETag is kept, so a refresh that finds nothing new costs a tiny
// "304 Not Modified" instead of the whole download (as poe.ninja's API guidelines ask).
const HTTP_CACHE = path.join(process.env.LOOTSMITH_DATA || __dirname, 'cache', 'http-cache.json');
let httpCache = null;
const loadCache = () => httpCache || (httpCache = (() => { try { return JSON.parse(fs.readFileSync(HTTP_CACHE, 'utf8')); } catch { return {}; } })());
const saveCache = () => { try { exchange.writeSafe(HTTP_CACHE, JSON.stringify(httpCache)); } catch {} };
async function get(url, json = true) {
  const c = loadCache(), hit = c[url];
  const res = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'Lootsmith/1.0 (loot filter and price check tool)', ...(hit ? { 'if-none-match': hit.etag } : {}) } });
  let text;
  if (res.status === 304 && hit) text = hit.body;
  else if (res.ok) { text = await res.text(); const etag = res.headers.get('etag'); if (etag) c[url] = { etag, body: text }; else delete c[url]; }
  else throw new Error(`${res.status} for ${url}`);
  return json ? JSON.parse(text) : text;
}

// poe.ninja quotes prices in a "primary" currency (it has used both Exalted and Divine Orbs); core.rates says how
// many of each other currency one primary is worth. Lootsmith converts everything to exalted orbs.
function toExalted(core = {}) {
  const r = core.rates || {}, exPer = core.primary === 'exalted' ? 1 : r.exalted || null; // exalted orbs per 1 primary
  if (!exPer) return { exPer: null, divine: null, rates: {} };
  const rates = { [core.primary]: exPer };
  for (const [id, n] of Object.entries(r)) if (n > 0) rates[id] = +(exPer / n).toPrecision(4);
  return { exPer, divine: rates.divine || null, rates };
}

async function ninja(league, log) {
  // documented: the first entry is the current challenge league. A league picked in Settings that has since ended
  // (no longer listed) falls back to it too, so its prices don't freeze when a new league starts.
  const ids = (await get(`${API}/economy/leagues`)).map(l => l.id);
  if (!league || !ids.includes(league)) { if (league) log(`${league} has ended: using ${ids[0]}.`); league = ids[0]; }
  const categories = [], failed = []; // failed: what could not be downloaded this time
  let divine = null, ninjaUnit = null;
  const rates = {}; // trade-site currency id -> exalted orbs, to price live listings
  for (const [type, name] of TYPES) {
    try {
      const j = await get(`${API}/economy/exchange/current/overview?league=${encodeURIComponent(league)}&type=${type}`);
      const conv = toExalted(j.core), toEx = conv.exPer;
      ninjaUnit = ninjaUnit || j.core.primary;
      if (conv.divine) divine = divine || conv.divine;
      for (const [id, ex] of Object.entries(conv.rates)) rates[id] = rates[id] ?? ex;
      const line = Object.fromEntries(j.lines.map(l => [l.id, l]));
      const items = j.items.map(it => {
        const l = line[it.id], ex = l && toEx ? +(l.primaryValue * toEx).toPrecision(3) : (it.id === j.core.primary ? toEx : null);
        if (ex != null) rates[it.id] = ex;
        // chg: 7-day price change in %, vol: amount traded (in exalted) — for the Market tab; useExchange puts both on GGG's figures
        return { name: it.name, icon: it.image, ex, id: it.id, chg: l?.sparkline?.totalChange ?? null, spark: l?.sparkline?.data || null, vol: l?.volumePrimaryValue != null && toEx ? Math.round(l.volumePrimaryValue * toEx) : null };
      });
      if (items.length) categories.push({ name, items });
      log(`  ${name}: ${items.length} items`);
    } catch (e) { failed.push(name); log(`  ${name}: skipped (${e.message})`); }
  }
  const total = categories.reduce((n, c) => n + c.items.length, 0);
  if (total < 20) throw new Error(`only ${total} items for ${league}`);
  return { league, divine: divine && +divine.toFixed(1), categories, rates, uniques: await uniques(league, rates, log, failed), ninjaUnit: ninjaUnit || 'exalted', failed };
}

// Unique items with prices, art and 7-day trends, grouped like PoE Overlay II: Armour, Weapons, Accessories, Flasks, Other.
const UNIQUE_TYPES = [['UniqueArmours', 'Armour'], ['UniqueWeapons', 'Weapons'], ['UniqueAccessories', 'Accessories'], ['UniqueFlasks', 'Flasks'], ['UniqueCharms', 'Flasks'],
  ['UniqueJewels', 'Other'], ['UniqueSanctumRelics', 'Other'], ['UniqueTablets', 'Other']];
const plainText = t => t ? t.replace(/\[(?:[^\]|]*\|)?([^\]]*)\]/g, '$1').trim() : ''; // "[Tag|Text]" and "[Text]" game markup -> Text
const modText = list => { const t = (list || []).map(m => plainText(m.text)).filter(Boolean); return t.length ? t : null; };
async function uniques(league, rates, log, failed) {
  const out = [];
  for (const [type, group] of UNIQUE_TYPES) {
    try {
      const j = await get(`${API}/economy/stash/current/item/overview?league=${encodeURIComponent(league)}&type=${type}`);
      const toEx = toExalted(j.core).exPer ?? rates[j.core?.primary] ?? null;
      for (const l of j.lines || []) out.push({ type, name: l.name, base: l.baseType, icon: l.icon, group, cat: String(l.category || '').replace(/^\[|\]$/g, '').split('|').pop(),
        ex: l.primaryValue != null && toEx ? +(l.primaryValue * toEx).toPrecision(3) : null, chg: l.sparkLine?.totalChange ?? null, spark: l.sparkLine?.data || null, listings: l.listingCount ?? null, corrupted: !!l.corrupted,
        // What the item says in game, for the loot board's hover card.
        lvl: l.levelRequired || null, req: modText(l.requirementModifiers), imp: modText(l.implicitModifiers), mods: modText(l.explicitModifiers), flavour: l.flavourText ? l.flavourText.replace(/\r/g, '') : null });
    } catch (e) { failed.push(type); log(`  ${type}: skipped (${e.message})`); }
  }
  log(`  Uniques: ${out.length}`);
  return out;
}

// Every unique in the game, grouped like PoE Overlay II (Armour, Weapons, Accessories, Flasks, Other):
// names and base types from GGG's official trade data, the unique's own art from the RePoE export.
// A unique can come on more than one base (e.g. "Runemastered" versions), so each keeps a list of bases.
const UNIQUE_GROUP = { armour: 'Armour', weapon: 'Weapons', accessory: 'Accessories', flask: 'Flasks' };
async function uniqueList() {
  const [items, rp] = await Promise.all([require('./pricecheck.js').tradeData('items', 3600 * 1000), get('https://repoe-fork.github.io/poe2/uniques.json')]);
  const art = {};
  for (const u of Object.values(rp)) if (u.name && !u.is_alternate_art && u.visual_identity?.dds_file) art[u.name] = { art: u.visual_identity.dds_file.replace(/\.dds$/, '.png'), cls: u.item_class };
  const byName = {};
  for (const g of items) for (const e of g.entries) {
    if (!e.flags?.unique || !e.name || !e.type) continue;
    const u = byName[e.name] || (byName[e.name] = { name: e.name, group: UNIQUE_GROUP[g.id] || 'Other', bases: [], cls: art[e.name]?.cls || null, art: art[e.name]?.art || null });
    if (!u.bases.includes(e.type)) u.bases.push(e.type);
  }
  return Object.values(byName);
}

// Base item art (swords, armour, belts...): game art exported by the RePoE community project. Name -> image path.
// The source list is large, so it's fetched at most once a day and only the name -> path map is kept.
const REPOE_URL = 'https://repoe-fork.github.io/poe2/';
async function baseArt() {
  const res = await fetch('https://repoe-fork.github.io/poe2/base_items.json', { signal: AbortSignal.timeout(60000), headers: { 'user-agent': 'Lootsmith/1.0 (loot filter and price check tool)' } });
  if (!res.ok) throw new Error(res.status + ' for base art');
  const art = {}, ids = {};
  for (const [id, b] of Object.entries(await res.json())) {
    if (b.name) ids[id] = b.name;
    if (b.name && b.visual_identity?.dds_file && b.release_state !== 'unreleased' && !art[b.name]) art[b.name] = b.visual_identity.dds_file.replace(/\.dds$/, '.png');
  }
  fs.mkdirSync(path.dirname(IDS_FILE), { recursive: true }); fs.writeFileSync(IDS_FILE, JSON.stringify(ids));
  return art;
}
// What each base's in-game tooltip says: its class, stack size, description, how to use it, flask values and fixed (implicit) lines.
// "[Tag|Text]" and "[Text]" markup in the game's text becomes plain Text.
// The wiki's item text: what an item does, how to use it, and its flavour text. Names and text come HTML-encoded ("Olroth&#039;s").
const unHtml = t => t.replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const wikiPlain = t => t ? unHtml(unHtml(t)).replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/<br\s*\/?>/g, '\n').replace(/<\/?(span|em|i|b|small|sup|sub|abbr|div|p)\b[^>]*>/g, '').replace(/[ \t]+\n/g, '\n').trim() : '';
// Whole item classes at a time (500 a request, a short pause between), so a day's check is a handful of requests.
const WIKI_CLASSES = ['Currency Item', 'Omen', 'Map Fragment', 'Vault Key', 'Breachstone', 'Pinnacle Key', 'Trial Coin', 'Expedition Logbook', 'Wombgift', 'Inscribed Ultimatum',
  'Uncut Skill Gem', 'Uncut Spirit Gem', 'Uncut Support Gem', 'Tablet', 'Relic', 'Soul Core', 'Rune', 'Idol', 'Abyssal Bone', 'Socketable'];
async function wikiRows(fields, where, each) {
  for (let offset = 0; offset < 5000; offset += 500) {
    const url = 'https://www.poe2wiki.net/w/api.php?action=cargoquery&format=json&limit=500&offset=' + offset + '&tables=items&fields=' + fields + '&where=' + encodeURIComponent(where);
    let r;
    for (let tries = 0; ; tries++) { // the wiki asks callers to go slowly: a pause between requests, a longer one if it says "too many"
      await new Promise(ok => setTimeout(ok, tries ? 10000 : 1000));
      r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'Lootsmith/1.0 (loot filter and price check tool)' } });
      if (r.status !== 429 || tries >= 2) break;
    }
    if (!r.ok) throw new Error(r.status + ' from the wiki');
    const rows = (await r.json()).cargoquery || [];
    for (const { title: t } of rows) each(t);
    if (rows.length < 500) return;
  }
}
async function wikiText(info) {
  await wikiRows('items.name,items.description,items.help_text,items.flavour_text', 'items.class IN (' + WIKI_CLASSES.map(c => '"' + c + '"').join(',') + ')', t => {
    const o = info[wikiPlain(t.name)], d = wikiPlain(t.description), h = wikiPlain(t['help text']), f = wikiPlain(t['flavour text']); if (!o) return;
    if (d && (!o.desc || d.includes('#'))) o.desc = d; // uncut gems: keep the "level #" wording, the card fills in the level
    if (h && !o.use) o.use = h;
    if (f && !o.fl) o.fl = f;
  });
  // Every unique's text too, for the uniques the market has no listing of. Hidden lines (e.g. "Has 6 Jewel Sockets (Hidden)") aren't on the in-game card.
  const lines = t => { const l = wikiPlain(t).split('\n').map(x => x.trim()).filter(x => x && !/\(Hidden\)$/.test(x)); return l.length ? l : null; };
  const u = info.__uniques = {}, baseId = {};
  await wikiRows('items.name,items.implicit_stat_text,items.explicit_stat_text,items.flavour_text,items.required_level,items.required_strength,items.required_dexterity,items.required_intelligence,items.is_drop_restricted,items.drop_enabled,items.is_in_game,items.removal_version,items.base_item,items.base_item_id,items.drop_level', 'items.rarity="Unique"', t => {
    const name = wikiPlain(t.name); if (!name || u[name]) return;
    const req = [['Level', t['required level']], ['Str', t['required strength']], ['Dex', t['required dexterity']], ['Int', t['required intelligence']]].filter(([, v]) => +v > (v === t['required level'] ? 1 : 0)).map(([k, v]) => k + ': ' + v);
    u[name] = { imp: lines(t['implicit stat text']), mods: lines(t['explicit stat text']), flavour: wikiPlain(t['flavour text']) || null, req: req.length ? req : null };
    if (t['is drop restricted'] === '1') u[name].nr = 1; // only from a set boss, vendor or recipe: an Orb of Chance can't make it
    // The Orb of Chance guide: a unique an Orb of Chance can make from a white copy of its base (drops normally, still in the game),
    // and the item level that base needs: the unique's drop level. Most uniques have none on the wiki; where they do it's (almost always)
    // the unique's level requirement, and players found the same for one without (Cadiro's Gambit, level 66: "requires an ilvl 66+ quiver").
    u[name].b = wikiPlain(t['base item']) || null; baseId[name] = t['base item id'];
    if (!u[name].nr && !NOT_CHANCEABLE.has(name) && t['drop enabled'] === '1' && t['is in game'] !== '0' && !t['removal version']) { u[name].ch = 1; u[name].dl = +t['drop level'] || +t['required level'] || 1; }
  });
  // ...and only if a white copy of the base can drop at all (e.g. the plain "Ring" base of Kalandra's Touch can't).
  // Matched by the base's game ID where the wiki has it: some names are shared by several bases, e.g. three of the four
  // "Shrine Sceptre" bases drop (one for each Guiding Palm of the Eye, Heart and Mind) and the fourth doesn't.
  // The item level is only shown when it's above what the base itself drops at (any white base that drops is at least that).
  const byId = {}, byName = {}; // base -> the lowest item level a white one drops at, or null if it can't drop
  await wikiRows('items.name,items.metadata_id,items.drop_enabled,items.drop_level', 'items.rarity="Normal"', t => {
    const dl = t['drop enabled'] === '1' ? +t['drop level'] || 1 : null, n = wikiPlain(t.name);
    if (t['metadata id']) byId[t['metadata id']] = dl;
    if (dl != null && (byName[n] == null || dl < byName[n])) byName[n] = dl; else if (!(n in byName)) byName[n] = null;
  });
  for (const [n, x] of Object.entries(u)) {
    if (!x.ch) continue;
    const base = baseId[n] in byId ? byId[baseId[n]] : byName[x.b];
    if (base == null) { delete x.ch; delete x.dl; } else if (x.dl <= base) delete x.dl;
  }
}
// Uniques the wiki still lists as chanceable that the 1.0 patch notes changed in a way that leaves it in doubt (checked December 2026):
// Ligurium Talisman "is now a Vaal Unique item", Beetlebite moved from a boss to "dropping in Act 2". Take one out once the wiki confirms it.
const NOT_CHANCEABLE = new Set(['Ligurium Talisman', 'Beetlebite']);
// Text neither the game data nor the wiki has (checked December 2026).
const WOMBGIFTS = { Banded: 'a Belt', Lavish: 'a Currency item', Ornate: 'an Amulet', Revelatory: 'a Breachstone', Signet: 'a Ring' };
// Keywords the game explains when you hover them (Ignite, Presence, Thorns...). Game text marks them "[Ignite|Ignited]": every
// such mark in modifier, augment and keyword text gives a word form -> keyword, so the app finds them in plain item text.
function keywords(kws, mods, augs) {
  const def = {}; for (const k of Object.values(kws || {})) if (k.term && k.definition) def[k.term] = k.definition;
  const alias = {}, forms = s => { for (const m of String(s || '').matchAll(/\[([^\]|]+)(?:\|([^\]]+))?\]/g)) {
    const shown = (m[2] || m[1]).trim(), term = def[m[1]] ? m[1] : def[shown] ? shown : null;
    if (term && /^[A-Z][A-Za-z -]+$/.test(shown)) alias[shown] = term; } }; // capitalised words only, as the game highlights them
  for (const m of Object.values(mods || {})) forms(m.text);
  for (const a of Object.values(augs || {})) for (const c of Object.values(a.categories || {})) [...(c.stat_text || []), ...(c.bonded_stat_text || [])].forEach(forms);
  for (const d of Object.values(def)) forms(d);
  return { alias, def: Object.fromEntries([...new Set(Object.values(alias))].map(t => [t, plainText(def[t]).replace(/\r/g, '')])) };
}
// Several bases can share one name (Two-Stone Ring: three pairs of resistances): imps lists every version ([] = none), imp stays the first.
function addVersion(o, imp) { const all = o.imps || [o.imp || []]; if (!all.some(l => l.join('\n') === imp.join('\n'))) o.imps = [...all, imp]; }
async function itemInfo(log = () => {}) {
  const get = async u => { const r = await fetch(REPOE_URL + u, { signal: AbortSignal.timeout(90000), headers: { 'user-agent': 'Lootsmith/1.0 (loot filter and price check tool)' } }); if (!r.ok) throw new Error(r.status + ' for ' + u); return r.json(); };
  const [bases, classes, mods, augs, gems, kws] = await Promise.all(['base_items', 'item_classes', 'mods', 'augments', 'skill_gems', 'keywords'].map(f => get(f + '.json')));
  const gemOf = {}; for (const g of Object.values(gems)) if (g.base_item?.id) gemOf[g.base_item.id] = g;
  const plain = plainText;
  const info = {}, impOf = b => (b.implicits || []).map(id => plain(mods[id]?.text)).filter(Boolean);
  for (const [id, b] of Object.entries(bases)) {
    if (!b.name || b.release_state === 'unreleased') continue;
    const imp = impOf(b), had = info[b.name];
    if (had) { addVersion(had, imp); continue; }
    const p = b.properties || {}, k = classes[b.item_class] || {}, c = [plain(k.category), plain(k.name)].find(x => x && !/_|[a-z][A-Z]/.test(x));
    const o = { w: b.inventory_width, h: b.inventory_height }; if (c) o.c = c;
    if (p.stack_size > 1) o.stack = p.stack_size;
    if (p.life_per_use) o.life = p.life_per_use; if (p.mana_per_use) o.mana = p.mana_per_use;
    if (p.duration) o.dur = p.duration; if (p.charges_max) o.charges = [p.charges_per_use, p.charges_max];
    for (const [k, v] of [['ar', p.armour], ['ev', p.evasion], ['es', p.energy_shield]]) if (v?.max) o[k] = v.max;
    if (p.block) o.block = p.block;
    if (p.physical_damage_max) o.phys = [p.physical_damage_min, p.physical_damage_max];
    if (p.critical_strike_chance) o.crit = p.critical_strike_chance / 100;
    if (p.attack_time) o.aps = +(1000 / p.attack_time).toFixed(2);
    const q = b.requirements; if (q && (q.level || q.strength || q.dexterity || q.intelligence)) o.req = [q.level, q.strength, q.dexterity, q.intelligence];
    if (imp.length) o.imp = imp;
    if (plain(p.description)) o.desc = plain(p.description); if (plain(p.directions)) o.use = plain(p.directions);
    // Runes, soul cores, idols, Abyss Bones: what they do in each kind of equipment ("Martial Weapon: ...").
    const aug = augs[id]; if (aug) o.aug = Object.values(aug.categories || {}).map(c => [plain([].concat(c.target).join(', ')), (c.stat_text || []).map(plain), (c.bonded_stat_text || []).map(plain)]);
    if (aug?.limit) o.limit = plain(aug.limit); if (aug?.type_name) o.augType = plain(aug.type_name);
    // Gems: their tags and what they do. Weapons that grant a skill (wands, staves): which one.
    const gem = gemOf[id]; if (gem) { o.tags = (gem.tags || []).map(t => t[0].toUpperCase() + t.slice(1)).join(', '); if (plain(gem.support_text)) o.desc = plain(gem.support_text); }
    const skill = (b.skills_granted || []).map(g => gemOf[g]?.base_item?.display_name).filter(Boolean); if (skill.length) o.skill = skill;
    info[b.name] = o;
  }
  // What the game data leaves blank (e.g. Orb of Extraction, uncut gems) comes from the PoE2 wiki, for stackable items only.
  for (const [w, what] of Object.entries(WOMBGIFTS)) if (info[w + ' Wombgift']) Object.assign(info[w + ' Wombgift'], { desc: 'Can grow into ' + what + ' on the Genesis Tree',
    use: 'Place this item into the ' + what.replace(/^an? /, '').replace(/ item$/, '').toLowerCase() + ' womb on the Genesis Tree. Right click to retrieve from the Genesis Tree.' });
  try { await wikiText(info); if (Object.values(info.__uniques || {}).some(u => u.ch)) info.__wiki = 1; }
  catch (e) { log('Item details from the wiki: skipped (' + e.message + ')');
    try { const was = JSON.parse(fs.readFileSync(INFO_FILE, 'utf8')); // keep what the wiki said last time
      if (Object.values(was.__uniques || {}).some(u => u.ch)) info.__uniques = was.__uniques;
      for (const [n, o] of Object.entries(info)) if (!n.startsWith('__')) for (const k of ['desc', 'use', 'fl']) if (was[n]?.[k] && !o[k]) o[k] = was[n][k];
    } catch {} }
  info.__v = INFO_VERSION;
  info.__kw = keywords(kws, mods, augs);
  exchange.writeSafe(INFO_FILE, JSON.stringify(info));
  return Object.keys(info).length;
}

// Blocks are tagged "$type->X $tier->Y". A block disabled with "#" counts as hidden: NeverSink hides everything unmatched.
const HEAD = /^(#?\s*)(Show|Hide)\b.*\$type->(\S+) \$tier->(\S+)/;
function blocks(text) {
  const lines = text.split(/\r?\n/), out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(HEAD); if (!m) continue;
    const b = { key: m[3] + ' ' + m[4], type: m[3], tier: m[4], shown: !m[1].trim() && m[2] === 'Show', bases: null, conds: [] };
    for (let j = i + 1; j < lines.length && lines[j].trim() && !/^#?\s*(Show|Hide)\b/.test(lines[j]); j++) {
      const t = lines[j].replace(/^#\s*/, '').trim();
      if (/^BaseType ==/.test(t)) b.bases = [...t.matchAll(/"([^"]+)"/g)].map(x => x[1]);
      else if (!/^(Set|Play|Minimap|Disable|Enable|Custom|Continue)/.test(t)) b.conds.push(t);
    }
    out.push(b);
  }
  return out;
}
function parseNeverSink(text) { // gear tier lists from one file
  const lists = Object.fromEntries(GEAR_TYPES.map(t => [t, {}]));
  for (const b of blocks(text)) if (lists[b.type] && b.bases && !lists[b.type][b.tier] && b.shown) lists[b.type][b.tier] = b.bases;
  return lists;
}
// texts[0..6] = Soft..Uber-Plus. Returns hideAt per block key (7 = never hidden) and per item name {end, camp}.
// NeverSink's curated value tier for every named item (currency, omens, runes, essences...), from the plain
// name lists in his Soft file (every block enabled there). Blocks with extra conditions (stack size, area level...) are skipped.
const CURATED = { s: 'S', a: 'A', b: 'B', c: 'C', d: 'D', e: 'D', vaultkeysrare: 'A', vaultkeys: 'B', trialspecial: 'B', trialkeysanctum1: 'B', trialkeyultimatumlow: 'C' };
function curatedTiers(text) {
  const out = {};
  for (const b of blocks(text)) {
    if (!b.bases || GEAR_TYPES.includes(b.type) || b.conds.some(c => /^(StackSize|Quality|AreaLevel|ItemLevel|Corrupted|Rarity|Sockets|WaystoneTier)\b/.test(c))) continue;
    const tier = CURATED[b.tier] || CURATED[b.tier.split('_')[0]];
    if (tier) for (const k of b.bases) if (!out[k]) out[k] = tier;
  }
  return out;
}

function strictnessData(texts) {
  const parsed = texts.map(blocks), vis = {};
  parsed.forEach((bs, s) => { for (const b of bs) { const v = vis[b.key] || (vis[b.key] = Array(7).fill(null)); if (v[s] === null) v[s] = b.shown; } });
  const hideAt = {};
  for (const [k, v] of Object.entries(vis)) { if (!v.some(Boolean)) continue; const i = v.findIndex(x => !x); hideAt[k] = i < 0 ? 7 : i; }
  const names = {};
  // "Main" tier = first block listing the name that isn't a leveling, stack-size or special-property variant.
  const special = /^(StackSize|Quality|Sockets|Rarity|Corrupted|Mirrored|ItemLevel|GemLevel|AreaLevel|TwiceCorrupted|AnyEnchantment|HasExplicitMod)/;
  for (const b of parsed[1]) {
    if (!b.bases || hideAt[b.key] == null || /exhide|restex/.test(b.tier) || GEAR_TYPES.includes(b.type)) continue;
    const leveling = /leveling/.test(b.type + ' ' + b.tier);
    if (!leveling && b.conds.some(c => special.test(c))) continue;
    for (const n of b.bases) {
      const e = names[n] || (names[n] = {});
      if (leveling) e.camp = e.camp ?? hideAt[b.key]; else e.end = e.end ?? hideAt[b.key];
    }
  }
  for (const e of Object.values(names)) { e.end = e.end ?? 7; e.camp = Math.max(e.camp ?? e.end, e.end); }
  return { hideAt, names };
}

// NeverSink's gear blocks (levelling gear, map gear, rares by unidentified tier and base, salvage, outdated flasks...), in his
// order, with their state in each of the 7 files: S show, H hide, . switched off. The 7 files are one filter with blocks
// switched on and off, so Lootsmith can write exactly the blocks his file of each strictness has. Styling-only blocks
// (Continue) are left out.
const GEAR_SECTIONS = /^(leveling|endgame|ut|rr|rare|hidelayer|lowstrictnessshowlayer|conditionalhide|exotic|exoticmods|jewels|special|artifact|gold)(->|$)/; // gold: pile sizes scale with area level
function gearBlocks(texts) {
  const files = texts.map(text => {
    const lines = text.split(/\r?\n/), out = [];
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^(#?)(Show|Hide)\b.*\$type->(\S+) \$tier->(\S+)/); if (!m) continue;
      const c = []; let cont = false;
      for (let j = i + 1; j < lines.length && lines[j].trim() && !/^#?(Show|Hide)\b/.test(lines[j]); j++) {
        const t = lines[j].replace(/^#/, '').trim();
        if (t === 'Continue') cont = true; else if (!/^(Set|Play|Minimap|Disable|Enable|Custom)/.test(t)) c.push(t);
      }
      out.push({ k: m[3] + ' ' + m[4], type: m[3], st: m[1] ? '.' : m[2][0], c, cont });
    }
    return out;
  });
  const base = files[0];
  if (!files.every(f => f.length === base.length && f.every((b, i) => b.k === base[i].k && b.c.join('|') === base[i].c.join('|')))) throw new Error('NeverSink strictness files differ in layout');
  return base.map((b, i) => ({ k: b.k, c: b.c, st: files.map(f => f[i].st).join(''), cont: b.cont, type: b.type }))
    // + special bases' item-level variants (e.g. Breach Ring 82+, shown longer than the plain list Lootsmith tiers)
    .filter(b => !b.cont && (GEAR_SECTIONS.test(b.type) || b.type === 'exoticbases' && b.c.some(c => /^ItemLevel/.test(c)) || /^uniques (twicecorrupted|overquality|oversocket|corrupted|vaaltype)/.test(b.k)) && b.st !== '.......').map(({ k, c, st }) => ({ k, c, st }));
}

async function neverSink() {
  const texts = await Promise.all(NS_FILES.map(f => get(NS_BASE + f + '.filter', false)));
  const lists = parseNeverSink(texts[1]);
  if (!(lists.uniques.t1 || []).length || !(lists.rr.t1_top || []).length) throw new Error('NeverSink filter layout changed');
  return { version: (texts[1].match(/VERSION:\s*(\S+)/) || [])[1] || '?', bases: [...new Set(blocks(texts[0]).flatMap(b => b.bases || []))], lists, tiers: curatedTiers(texts[0]), ...strictnessData(texts), blocks: gearBlocks(texts) };
}

const dataFile = () => fs.existsSync(DATA_FILE) ? DATA_FILE : BUNDLED;
// Price history kept on this PC: a point at every refresh for the last day, then one per hour, for 7 days.
// Draws the Market's trend lines.
const HISTORY = path.join(process.env.LOOTSMITH_DATA || __dirname, 'cache', 'price-history.json');
// The file remembers its league: prices from another league are never mixed in, a switch starts afresh.
function readHistory(league) {
  try { const { __league, ...h } = JSON.parse(fs.readFileSync(HISTORY, 'utf8')); return league && __league && __league !== league ? {} : h; } catch { return {}; }
}
function recordHistory(db) {
  const h = readHistory(db.league), now = Math.round(Date.now() / 1000), week = now - 7 * 86400;
  for (const it of [...(db.categories || []).flatMap(c => c.items), ...(db.uniques || [])]) {
    if (it.ex == null) continue;
    let pts = (h[it.name] || []).filter(p => p[0] >= week);
    if (!pts.length || now - pts[pts.length - 1][0] >= 600) pts.push([now, it.ex]);
    // older than a day: keep one point per hour
    pts = pts.filter((p, i) => p[0] >= now - 86400 || i === pts.length - 1 || Math.floor(p[0] / 3600) !== Math.floor(pts[i + 1][0] / 3600));
    h[it.name] = pts;
  }
  for (const k of Object.keys(h)) if (!h[k].length || h[k][h[k].length - 1][0] < week) delete h[k];
  exchange.writeSafe(HISTORY, JSON.stringify({ __league: db.league, ...h }));
}
// Prices from GGG's own Currency Exchange (exchange.js) wherever an item trades enough; poe.ninja's price for the rest.
// poe.ninja quotes in Divine Orbs, so its prices are rescaled to GGG's live Divine rate to keep one consistent scale.
// fresh: market prices were just downloaded (old ones were already rescaled, so they mustn't be again)
// Sets on each item: ex, src, few (true: too few trades back the price), vol (exalted worth traded in 24 hours), chg (trend in %, in exalted).
function useExchange(db, fresh = true) {
  const p = exchange.prices(), items = (db.categories || []).flatMap(c => c.items);
  const capShards = () => { for (const s of items) {
    const orb = items.find(o => o.name === exchange.SHARDS[s.name]), cap = orb && orb.ex != null ? +(orb.ex / 10).toPrecision(3) : null;
    if (cap != null && s.ex >= cap) { s.ex = cap; s.few = orb.few; if (s.id) db.rates[s.id] = s.ex; }
  } };
  if (!p || !p['Divine Orb']) { capShards(); return 'Exchange prices: none yet, using market prices'; }
  const scale = fresh && db.ninjaUnit === 'divine' && db.divine ? p['Divine Orb'].ex / db.divine : 1;
  let fromGGG = 0, rescaled = 0;
  for (const it of items) {
    const g = p[it.name];
    if (g) { it.ex = +g.ex.toPrecision(3); it.src = 'exchange'; fromGGG++; }
    else if (it.ex != null && scale !== 1 && !it.kept) { it.ex = +(it.ex * scale).toPrecision(3); rescaled++; }
    it.few = (g ? g.few : it.ex != null) || undefined; // undefined isn't saved
    it.vol = g && g.vol != null ? Math.round(g.vol) : null;
    if (it.id && it.ex != null) db.rates[it.id] = it.ex;
  }
  capShards();
  for (const u of db.uniques || []) if (u.ex != null && scale !== 1 && !u.kept) u.ex = +(u.ex * scale).toPrecision(3);
  const hist = exchange.history();
  if (fresh && db.ninjaUnit === 'divine' && hist['Divine Orb']) for (const x of [...items, ...(db.uniques || [])]) if (!x.kept) trendInEx(x, hist['Divine Orb']);
  for (const it of items) { const h = it.name === 'Exalted Orb' ? [[0, 1], [0, 1]] : hist[it.name]; if (h) it.chg = (h[h.length - 1][1] / h[0][1] - 1) * 100; } // the same as the line drawn from it
  db.divine = +p['Divine Orb'].ex.toFixed(1); db.rates.divine = db.divine; db.rates.exalted = 1;
  return `Exchange prices: ${fromGGG} items from Grinding Gear Games' Currency Exchange, ${rescaled} from the market at GGG's Divine rate`;
}
// The market's trend (one point a day, % change over the week) is measured in Divine Orbs; prices are shown in Exalted Orbs.
// divine: the Divine Orb's own price points [[ts, ex], ...]; each day uses the point nearest to it.
function trendInEx(it, divine, now = Date.now() / 1000) {
  const at = daysAgo => divine.reduce((a, b) => Math.abs(b[0] - (now - daysAgo * 86400)) < Math.abs(a[0] - (now - daysAgo * 86400)) ? b : a)[1];
  const conv = (v, daysAgo) => v == null ? null : +(((1 + v / 100) * at(daysAgo) / at(7) - 1) * 100).toFixed(2);
  if (it.spark) it.spark = it.spark.map((v, i, a) => conv(v, a.length - 1 - i));
  it.chg = conv(it.chg, 0);
}

function parseData() { try { const w = {}; new Function('window', fs.readFileSync(dataFile(), 'utf8'))(w); return w.LOOT_DB || null; } catch { return null; } }
// The same data, kept in memory until the file changes (the app asks every 10 seconds). Shared: read it, never change it.
let kept = {};
function readOld() {
  let key; try { const f = dataFile(), s = fs.statSync(f); key = f + '|' + s.mtimeMs + '|' + s.size; } catch { return null; }
  if (kept.key !== key) { const data = parseData(); kept = data ? { key, data } : {}; }
  return kept.data || null;
}

// Fetches everything; keeps old parts that fail. Returns the new data object (also written to data.js).
// The community game data can be hours or days behind a patch, so a renamed item's old name stays in it, and one name the
// game no longer has makes it refuse the whole filter. GGG's trade site lists every tradeable item by its current name the
// moment a patch is live: a name that drops off it was renamed or removed and is never written again; a new one is valid at once.
// The trade site has two lists: gear and gems ('items'), and currency-like items ('static'). Some items are on neither at first
// (1.0.1's Enriched amulets): those are taken from the gear lists' names (ns), but only once the trade site has a good share of
// the names the community data doesn't know yet, so a filter made ahead of a patch can't bring in names too early.
// What changed is kept with the names, so the app can tell you.
async function liveNames(gameNames, maxAge, log, ns) {
  const known = new Set(gameNames); let prev = {}; try { prev = JSON.parse(fs.readFileSync(NAMES_FILE, 'utf8')); } catch {}
  let seen = prev.names || [], stat = prev.stat || 0, extra = prev.extra || [], change = prev.change; const gone = new Set(prev.gone || []);
  let items, now;
  try {
    const { tradeData } = require('./pricecheck.js'), all = async (kind, name) => (await tradeData(kind, maxAge)).flatMap(c => (c.entries || []).map(name)).filter(Boolean);
    items = new Set(await all('items', e => e.type)); const other = await all('static', e => e.image && e.text); // without a picture it's a heading
    if (other.length < stat * 0.9) throw new Error('currency list too short'); // a much shorter list is a hiccup on the site, not a patch
    stat = other.length; now = new Set([...items, ...other]);
  } catch (e) { log('  Trade item list: kept old (' + e.message + ')'); }
  const added = [], removed = [];
  if (now && now.size >= seen.length * 0.9) {
    const before = new Set(seen);
    for (const n of seen) if (!now.has(n) && !gone.has(n)) { gone.add(n); removed.push(n); }
    // names from before the currency list was read too: only what is certainly new
    if (seen.length) for (const n of now) if (!before.has(n) && (prev.stat || items.has(n) || !known.has(n))) added.push(n);
    for (const n of now) gone.delete(n);
    seen = [...now];
  }
  if (ns && ns.length) {
    const fresh = [...new Set(ns)].filter(n => !known.has(n)), live = new Set(seen), onTrade = fresh.filter(n => live.has(n)).length;
    const was = new Set(extra); extra = onTrade && onTrade * 3 >= fresh.length ? fresh.filter(n => !live.has(n)) : [];
    if (prev.names) for (const n of extra) if (!was.has(n) && !(prev.told || []).includes(n) && !before101.has(n)) added.push(n);
  }
  if (added.length || removed.length) { change = { at: new Date().toISOString(), ...pairRenames(added, removed) }; log('  Item changes in the game: ' + changeText(change)); }
  exchange.writeSafe(NAMES_FILE, JSON.stringify({ names: seen, gone: [...gone], stat, extra, told: [...new Set([...(prev.told || []), ...extra])], change }));
  return [...new Set([...gameNames, ...seen, ...extra])].filter(n => !gone.has(n));
}
const before101 = new Set(['Fist of Kalguur', 'Fragments of the Past']); // on the gear lists for longer than the community data knows them, so not news
// A new and a removed name of three words or more that differ in one are most likely a rename ("Runemastered Torment Jacket" -> "Runemastered Reckoner Jacket").
function pairRenames(added, removed) {
  const like = (a, b) => { const x = a.split(' '), y = b.split(' '); return x.length > 2 && x.length === y.length && x.filter((w, i) => w !== y[i]).length === 1; };
  const renamed = [];
  for (const o of removed) { const m = added.filter(n => like(o, n)); if (m.length === 1 && removed.filter(r => like(r, m[0])).length === 1) renamed.push([o, m[0]]); }
  const used = new Set(renamed.flat());
  return { added: added.filter(n => !used.has(n)), removed: removed.filter(n => !used.has(n)), renamed };
}
const changeText = c => [c.added.length && 'new: ' + c.added.join(', '), c.renamed.length && 'renamed: ' + c.renamed.map(r => r.join(' is now ')).join(', '), c.removed.length && 'removed: ' + c.removed.join(', ')].filter(Boolean).join('; ');
const lastChange = () => { try { return JSON.parse(fs.readFileSync(NAMES_FILE, 'utf8')).change || null; } catch { return null; } };

// Guide pages from poe2db (anoint recipes, essences): once a day, and straight after a game patch. A copy that fails its checks
// never replaces the last good one; after a failure it waits 3 hours before trying again (the pages are up to 2 MB).
const pageTry = {};
async function refreshPage(label, file, mod, check, gameTime, log) {
  let at = 0; try { at = fs.statSync(file).mtimeMs; } catch {}
  if ((Date.now() - at < 24 * 3600 * 1000 && at > gameTime) || Date.now() - (pageTry[file] || 0) < 3 * 3600 * 1000) return;
  pageTry[file] = Date.now();
  try {
    const M = require(mod), res = await fetch(M.PAGE, { signal: AbortSignal.timeout(90000), headers: { 'user-agent': 'Lootsmith/1.0 (loot filter and price check tool)' } });
    if (!res.ok) throw new Error(res.status + ' from poe2db');
    const [js, n] = await check(M, await res.text(), gameTime > at ? Math.max(0, Date.now() - gameTime) : 24 * 3600 * 1000);
    exchange.writeSafe(file, js); pageTry[file] = 0; log(`  ${label}: ${n}`);
  } catch (e) { log(`  ${label}: kept old (${e.message})`); }
}
const refreshAnoints = (gameTime, log) => refreshPage('Anoint recipes', ANOINTS_FILE, './anoint-data.js',
  async (A, page, maxAge) => { const a = A.build(page, await require('./pricecheck.js').tradeData('stats', maxAge)); return [A.toJs(a, 'fetched by Lootsmith'), a.rows.length]; }, gameTime, log);
const refreshEssences = (gameTime, names, log) => refreshPage('Essences', ESSENCES_FILE, './essence-data.js',
  async (E, page) => { const r = E.build(page, names); return [E.toJs(r, 'fetched by Lootsmith'), r.length]; }, gameTime, log);

// The price check's modifier list, made by the website's job (tools/build-mod-pools.js) daily and after a game patch.
async function refreshMods(log) {
  const { MODS_FILE, goodPools } = require('./pricecheck.js');
  try { if (Date.now() - fs.statSync(MODS_FILE).mtimeMs < 3 * 3600 * 1000) return; } catch {}
  try {
    const res = await fetch('https://lootsmith.app/app/data/mods.json', { signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'Lootsmith/1.0 (loot filter and price check tool)' } });
    if (!res.ok) throw new Error(res.status + ' from lootsmith.app');
    const text = await res.text(), p = JSON.parse(text); if (!goodPools(p)) throw new Error('looks wrong');
    exchange.writeSafe(MODS_FILE, text); log(`  Modifiers: ${p.mods.length}, made ${p.built.slice(0, 10)}`);
  } catch (e) { log(`  Modifiers: kept old (${e.message})`); }
}

// Uniques an Orb of Chance can't make, by the same rule as its guide (a Runemastered copy isn't on the base you chance). Ones the wiki doesn't know yet stay as they are.
function markNoChance(uniques, info) {
  const wiki = info.__wiki || Object.values(info.__uniques || {}).some(u => u.ch); // also when this is the wiki's last known answer
  for (const u of uniques || []) { const x = (info.__uniques || {})[u.name]; if (x && (x.nr || (wiki && (!x.ch || (x.b && x.b !== u.base))))) u.nr = 1; }
}

// A category that could not be downloaded keeps its last prices, instead of vanishing from the filter and the Market. kept: already in GGG's prices, so not rescaled again.
function keepFailed(prices, old) {
  const { failed = [], ...p } = prices; if (!failed.length || old.league !== p.league) return p;
  const kept = x => ({ ...x, kept: true }), of = l => (l || []).filter(x => failed.includes(x.type || x.name));
  return { ...p, rates: { ...old.rates, ...p.rates }, categories: [...p.categories, ...of(old.categories).map(c => ({ ...c, items: c.items.map(kept) }))], uniques: [...p.uniques, ...of(old.uniques).map(kept)] };
}
// gameTime: when the game's files last changed on this PC (a patch); the trade item list must be newer than that.
async function refresh(league, log = console.log, gameTime = 0) {
  const old = parseData() || {}; // its own copy: it is changed below
  let prices = null, gear = null;
  try { prices = keepFailed(await ninja(league, log), old); } catch (e) { log('Prices: kept old (' + e.message + ')'); }
  try { gear = await neverSink(); log(`  NeverSink ${gear.version}: ${Object.keys(gear.hideAt).length} blocks, ${Object.keys(gear.names).length} items with strictness data`); }
  catch (e) { log('Gear tiers: kept old (' + e.message + ')'); }
  if (!prices && !gear) throw new Error('nothing could be downloaded');
  let art = old.art, artAt = old.artAt || 0, artMod = old.artMod || null;
  let uniquesAll = old.uniqueList;
  // A game patch can rename items, and one name the game no longer has makes it refuse the whole filter. So every refresh
  // asks (cheaply) whether the game's item list changed, instead of waiting for the daily download.
  let mod = null; try { mod = (await fetch(REPOE_URL + 'base_items.json', { method: 'HEAD', signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Lootsmith/1.0 (loot filter and price check tool)' } })).headers.get('last-modified'); } catch {}
  if (mod && artMod && mod !== artMod) log('  The game\'s item list changed (a patch?): downloading it again.');
  if (!art || !uniquesAll || Date.now() - artAt > 24 * 3600 * 1000 || !fs.existsSync(IDS_FILE) || infoStale() || (mod && mod !== artMod)) {
    try { art = await baseArt(); artAt = Date.now(); artMod = mod; log(`  Item art: ${Object.keys(art).length} bases`); } catch (e) { log('Item art: kept old (' + e.message + ')'); }
    try { log(`  Item details: ${await itemInfo(log)} bases`); } catch (e) { log('Item details: kept old (' + e.message + ')'); }
    try { uniquesAll = await uniqueList(); log(`  Unique list: ${uniquesAll.length} uniques`); } catch (e) { log('Unique list: kept old (' + e.message + ')'); }
  }
  const db = { ...old, ...(prices || {}), gear: gear || old.gear, art, artAt, artMod, uniqueList: uniquesAll, checked: new Date().toISOString() };
  let fresh = !!prices;
  try { const ids = JSON.parse(fs.readFileSync(IDS_FILE, 'utf8')); await exchange.update(db.league, ids, log); fresh = true; log('  ' + useExchange(db, !!prices)); }
  catch (e) { log('Exchange prices: kept market prices (' + e.message + ')'); }
  if (fresh) db.updated = db.checked; // else the prices are still the old ones, and say so
  let names = []; try { names = Object.values(JSON.parse(fs.readFileSync(IDS_FILE, 'utf8'))); } catch {} // every item name the game knows
  db.gameNames = !names.length ? old.gameNames : await liveNames(names, Math.max(0, Math.min(15 * 60 * 1000, gameTime ? Date.now() - gameTime : Infinity)), log, gear && gear.bases);
  if (gear) delete gear.bases;
  db.itemChange = lastChange();
  await refreshAnoints(gameTime, log); await refreshEssences(gameTime, db.gameNames || [], log); await refreshMods(log);
  try { markNoChance(db.uniques, JSON.parse(fs.readFileSync(INFO_FILE, 'utf8'))); } catch {}
  // Item pictures: the game's own art (RePoE export) wherever it exists, rather than the market site's copies.
  if (art) for (const c of db.categories || []) for (const it of c.items) if (art[it.name]) it.icon = 'https://repoe-fork.github.io/poe2/' + art[it.name];
  exchange.writeSafe(DATA_FILE, '// Generated by update-prices.js from poe.ninja and NeverSink — do not edit by hand.\nwindow.LOOT_DB = ' + JSON.stringify(db) + ';\n');
  saveCache();
  try { recordHistory(db); } catch (e) { log('Price history: ' + e.message); }
  log(`Updated: ${db.league}, 1 divine = ${db.divine} exalted.`);
  return db;
}

// Leagues with market data, current one first (documented endpoint).
async function leagueList() { return (await get(`${API}/economy/leagues`)).map(l => l.id); }

module.exports = { ninja, keepFailed, markNoChance, addVersion, keywords, liveNames, lastChange, NAMES_FILE, ANOINTS_FILE, ESSENCES_FILE, gearBlocks, INFO_FILE, infoStale, leagueList, useExchange, toExalted, refresh, parseNeverSink, readOld, dataFile, readHistory, recordHistory };
if (require.main === module) refresh(process.argv[2]).catch(e => console.log('Could not update, keeping the old data: ' + e.message));
