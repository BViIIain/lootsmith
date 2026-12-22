// Makes the modifier list: which implicits, prefixes and suffixes (with their tiers and chances) can roll on each base item, from
// the game data export (repoe-fork poe2 mods.json + base_items.json) and poe2db's modifier pages (the chances).
//   node tools/build-mod-pools.js        rebuild mod-pools.json, the copy shipped with the app
// The website's hourly job also calls forSite(), so a running Lootsmith gets new modifiers without a new version.
// The price check's Swap menu uses it to list only modifiers that fit the item (texts are matched to trade stats at runtime),
// and its "Can still roll" list to show their tiers. One entry of mods: [slot, groups, family, item level, name, text]. An item
// can't hold two modifiers of one group; a family is one modifier's tiers. weights goes with pools, number for number: how often
// each modifier comes up there next to the others, 0 when poe2db doesn't know.
const fs = require('fs'), path = require('path');
const { goodPools } = require('../pricecheck.js');
const SRC = 'https://repoe-fork.github.io/poe2/', UA = { 'user-agent': 'Lootsmith/1.0 (loot filter and price check tool)' };
// poe2db's modifier pages for each item class
const each = (p, a) => a.split(' ').map(x => p + '_' + x), ARM = 'dex dex_int int str str_dex str_int';
const PAGES = { Amulet: ['Amulets'], Belt: ['Belts'], 'Body Armour': each('Body_Armours', ARM + ' str_dex_int'), Boots: each('Boots', ARM), Bow: ['Bows'], Buckler: ['Bucklers'], Claw: ['Claws'],
  CrestShield: ['Crest_Shields'], Crossbow: ['Crossbows'], Dagger: ['Daggers'], Flail: ['Flails'], Focus: ['Foci'], Gloves: each('Gloves', ARM), Helmet: each('Helmets', ARM), Jewel: ['Diamond', 'Emerald', 'Ruby',
  'Sapphire', 'Time-Lost_Diamond', 'Time-Lost_Emerald', 'Time-Lost_Ruby', 'Time-Lost_Sapphire'], LifeFlask: ['Life_Flasks'], ManaFlask: ['Mana_Flasks'], UtilityFlask: ['Charms'], 'One Hand Axe': ['One_Hand_Axes'],
  'One Hand Mace': ['One_Hand_Maces'], 'One Hand Sword': ['One_Hand_Swords'], Quiver: ['Quivers'], Ring: ['Rings'], Sceptre: ['Sceptres'], Spear: ['Spears'], Staff: ['Staves'], Talisman: ['Talismans'], Targe: ['Targes'],
  TowerShield: ['Tower_Shields'], TrapTool: ['Traps'], 'Two Hand Axe': ['Two_Hand_Axes'], 'Two Hand Mace': ['Two_Hand_Maces'], 'Two Hand Sword': ['Two_Hand_Swords'], Wand: ['Wands'], Warstaff: ['Quarterstaves'] };
const modKey = (slot, name, level, groups) => [slot, name, level, [...groups].sort()].join('|');
// one page's modifiers and their weights, from the list it carries as JSON. A number instead of a text means poe2db doesn't know it.
function pageWeights(html) {
  const at = html.indexOf('"normal":['); if (at < 0) throw new Error('page layout changed');
  let end = 0, depth = 0, quoted = false;
  for (let i = at + 9; i < html.length && !end; i++) { const c = html[i];
    if (quoted) { if (c === '\\') i++; else if (c === '"') quoted = false; } else if (c === '"') quoted = true; else if (c === '[') depth++; else if (c === ']' && !--depth) end = i + 1; }
  const out = {};
  for (const m of JSON.parse(html.slice(at + 9, end))) if (/^[12]$/.test(m.ModGenerationTypeID)) out[modKey(m.ModGenerationTypeID == 1 ? 'P' : 'S', m.Name.replace(/&#0?39;/g, "'"), m.Level, m.ModFamilyList)] = typeof m.DropChance === 'string' ? +m.DropChance || 0 : 0;
  return out;
}
// "+(5-8) to [Strength|Strength]" -> "+# to Strength", one entry per line
const clean = t => String(t || '').replace(/\[([^\]|]*)\|([^\]]*)\]/g, '$2').replace(/\[([^\]]*)\]/g, '$1');
const lines = t => clean(t).replace(/\(-?[\d.]+--?[\d.]+\)/g, '#').split('\n').map(s => s.trim()).filter(Boolean);
// gear rolls 'item' mods, jewels 'misc', flasks and charms 'flask'
const DOMAINS = ['item', 'misc', 'flask'];
// mods, bases: the export's files. weights: { page: pageWeights() }. was: the last list, whose chances are kept for any item class
// with a page missing.
function build(mods, bases, weights, was) {
  const affixes = Object.values(mods).filter(m => DOMAINS.includes(m.domain) && ['prefix', 'suffix'].includes(m.generation_type) && !m.is_essence_only);
  // the game's rule: the first spawn weight whose tag the base has decides whether the mod can roll
  const rolls = (m, tags) => { const w = m.spawn_weights.find(s => tags.includes(s.tag)); return !!(w && w.weight > 0); };
  // implicits: every base of the same item class (a ring's line can swap to any ring's implicit)
  const pools = [], seen = new Map(), out = { format: 1, built: new Date().toISOString(), mods: [], pools, weights: [], bases: {}, implicits: {} };
  const ids = new Map(), idOf = k => ids.get(k) ?? (ids.set(k, ids.size), ids.size - 1), index = new Map(); // short numbers for groups and families
  const entry = m => { if (!index.has(m)) { index.set(m, out.mods.length); const s = m.generation_type[0].toUpperCase();
    out.mods.push([s, m.groups.map(idOf), idOf([s, m.groups[0], m.type].join()), m.required_level, m.name, clean(m.text)]); } return index.get(m); };
  for (const b of Object.values(bases)) {
    if (!DOMAINS.includes(b.domain) || b.release_state !== 'released' || !b.name || /^(HiddenItem|FishingRod)$/.test(b.item_class)) continue;
    const imp = (b.implicits || []).flatMap(id => lines(mods[id]?.text)), pool = affixes.filter(m => m.domain === b.domain && rolls(m, b.tags || []) && clean(m.text));
    if (imp.length) out.implicits[b.item_class] = [...new Set([...(out.implicits[b.item_class] || []), ...imp])].sort();
    if (!imp.length && !pool.length) continue;
    const row = pool.map(entry), key = JSON.stringify([b.item_class, row]);
    if (!seen.has(key)) {
      seen.set(key, pools.length); pools.push(row);
      // the page that knows the most of these modifiers, and lists the fewest others, is this base's
      const keys = pool.map(m => modKey(m.generation_type[0].toUpperCase(), m.name, m.required_level, m.groups));
      const pages = PAGES[b.item_class] || [], old = pages.some(p => !weights[p]) && was?.bases[b.name];
      const [page] = pages.map(p => weights[p]).filter(Boolean).map(w => [w, keys.filter(k => k in w).length * 1000 - Object.keys(w).length]).sort((x, y) => y[1] - x[1])[0] || [{}];
      const same = m => [m[0], m[3], m[4], m[5]].join('|'), before = new Map(old ? was.pools[old[0]].map((n, i) => [same(was.mods[n]), was.weights[old[0]][i]]) : []);
      out.weights.push(old ? row.map(n => before.get(same(out.mods[n])) || 0) : keys.map(k => page[k] || 0));
    }
    out.bases[b.name] = [seen.get(key), b.item_class];
  }
  return out;
}

const read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const SHIPPED = path.join(__dirname, '..', 'mod-pools.json');
// Downloads everything and builds the list. was: the last one.
async function download(was, log = console.log) {
  const get = async (u, ms) => { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(r.status + ' for ' + u); return r; };
  const [mods, bases] = await Promise.all(['mods', 'base_items'].map(async f => (await get(SRC + f + '.json', 90000)).json()));
  const weights = {}, todo = Object.values(PAGES).flat(); let failed = 0;
  // two at a time, to go easy on the site; after five failures it is down, so stop asking
  await Promise.all([1, 2].map(async () => { while (todo.length && failed < 5) { const p = todo.shift(); try { weights[p] = pageWeights(await (await get('https://poe2db.tw/us/' + p, 20000)).text()); } catch (e) { failed++; log(`  ${p}: ${e.message}`); } } }));
  return build(mods, bases, weights, was);
}
// The website's copy: rebuilt once a day, and as soon as the game data export changes (a patch). keep: a folder that lasts between
// runs. Whatever goes wrong, the last good copy is published, so this never stops the hourly job.
async function forSite(file, keep, log = console.log) {
  const at = path.join(keep, 'mod-source.json'), last = path.join(keep, 'mod-pools.json'), was = read(at) || {}, shipped = read(SHIPPED);
  let good = read(last); if (!good || !goodPools(good) || good.built < shipped.built) good = shipped;
  try {
    const stamp = (await fetch(SRC + 'mods.json', { method: 'HEAD', headers: UA, signal: AbortSignal.timeout(15000) })).headers.get('last-modified') || was.stamp;
    if (stamp !== was.stamp || !(Date.now() - was.tried < 24 * 3600 * 1000)) {
      const out = await download(good, log);
      fs.writeFileSync(at, JSON.stringify({ stamp, tried: Date.now() }));
      if (!goodPools(out) || out.mods.length < good.mods.length * 0.8) throw new Error(`looks wrong: ${Object.keys(out.bases).length} bases, ${out.mods.length} modifiers`);
      good = out; fs.writeFileSync(last, JSON.stringify(out)); log(`  Modifiers: ${out.mods.length} on ${Object.keys(out.bases).length} bases`);
    }
  } catch (e) { log(`  Modifiers: kept old (${e.message})`); }
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(good));
}
module.exports = { build, pageWeights, modKey, forSite };
if (require.main === module) download(read(SHIPPED)).then(out => {
  if (!goodPools(out)) throw new Error('the result looks wrong, mod-pools.json is unchanged');
  fs.writeFileSync(SHIPPED, JSON.stringify(out)); console.log(`${Object.keys(out.bases).length} bases, ${out.pools.length} pools, ${out.mods.length} modifiers`);
}).catch(e => { console.error(e.message); process.exit(1); });
