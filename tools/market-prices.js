// Collects poe.ninja's prices for every league, for the website to hand out. Only the website's job runs this (tools/web-data.js):
// poe.ninja asks apps not to call it from every player's PC, so it isn't shipped with the app (test.js checks).
const fs = require('fs'), path = require('path');
const { get, saveCache, plainText, leagueFile, published, keepFailed } = require('../update-prices.js'), { writeSafe } = require('../exchange.js');
const API = 'https://poe.ninja/poe2/api';
const TYPES = [ // [poe.ninja type, category shown in the app]
  ['Currency', 'Currency'], ['Ritual', 'Omens'], ['Runes', 'Runes'], ['SoulCores', 'Soul Cores'], ['Idols', 'Idols'],
  ['Essences', 'Essences'], ['Delirium', 'Liquid Emotions'], ['Breach', 'Breach'], ['Abyss', 'Abyss Bones'],
  ['Expedition', 'Expedition'], ['Verisium', 'Verisium & Alloys'], ['Fragments', 'Fragments'],
  ['UncutGems', 'Uncut Gems'], ['LineageSupportGems', 'Lineage Gems'], ['Forgemarks', 'Forgemarks'],
];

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

// The last good file of a league: this job's own, or (its cache was lost) the one on the website. null: there is none.
async function last(dir, id) {
  let p = null; try { p = JSON.parse(fs.readFileSync(path.join(dir, leagueFile(id)), 'utf8')); } catch { try { p = await published(leagueFile(id)); } catch {} }
  return p && p.league === id && Array.isArray(p.categories) && Array.isArray(p.uniques) ? p : null;
}
// What failed this time keeps its last prices. Without keepFailed's "kept" mark: that means "already at GGG's rate", and these aren't.
// What has no last prices either stays named in failed, so an app that still has some keeps them.
// shortcut: kept prices stay at the Divine rate of their day, rescale them if a category ever fails for days.
function withLast(p, old) {
  if (!p.failed.length || !old) return p;
  const all = JSON.parse(JSON.stringify(keepFailed(p, old), (k, v) => k === 'kept' ? undefined : v));
  return { ...all, failed: p.failed.filter(f => !all.categories.some(c => c.name === f) && !all.uniques.some(u => u.type === f)) };
}
// One file per league in dir, and leagues.json. Its time is when prices last came in: the workflow retries sooner when that is old.
async function collect(dir, log = console.log) {
  const ids = (await get(`${API}/economy/leagues`)).map(l => l.id), at = new Date().toISOString(); // documented: the current challenge league is first
  if (!ids.length) throw new Error('no leagues');
  let fresh = 0;
  for (const id of ids) {
    const file = path.join(dir, leagueFile(id));
    try { const p = await ninja(id, () => {}), out = withLast(p, p.failed.length ? await last(dir, id) : null), kept = p.failed.filter(f => !out.failed.includes(f));
      writeSafe(file, JSON.stringify({ ...out, marketAt: at })); fresh++; log(`  Market prices: ${id}${kept.length ? ', last prices kept for ' + kept.join(', ') : ''}${out.failed.length ? ', without ' + out.failed.join(', ') : ''}`); }
    catch (e) { const old = await last(dir, id); if (old) writeSafe(file, JSON.stringify(old)); log(`  Market prices, ${id}: ${old ? 'kept old' : 'none'} (${e.message})`); }
  }
  if (!fresh) throw new Error('no league could be downloaded');
  for (const f of fs.readdirSync(dir)) if (f !== 'leagues.json' && !ids.some(id => leagueFile(id) === f)) fs.rmSync(path.join(dir, f)); // ended leagues
  writeSafe(path.join(dir, 'leagues.json'), JSON.stringify({ at, leagues: ids })); saveCache();
}
// Publishing replaces the whole folder on the website, so it must never go out empty: every Lootsmith reads it.
function checkReady(dir) {
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /\.json$/.test(f)) : [];
  if (!files.includes('leagues.json') || files.length < 2) throw new Error('no market prices to publish: the website keeps its own');
}
module.exports = { ninja, toExalted, collect, checkReady };
