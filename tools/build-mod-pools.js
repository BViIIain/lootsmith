// Builds mod-pools.json: which implicits, prefixes and suffixes (with their tiers) can roll on each base item, from the game data
// export (repoe-fork poe2 mods.json + base_items.json). Run after a game patch:
//   node tools/build-mod-pools.js <mods.json> <base_items.json>
// The price check's Swap menu uses it to list only modifiers that fit the item (texts are matched to trade stats at runtime),
// and its "Can still roll" list to show their tiers. One entry of mods: [slot, groups, family, item level, name, text]. An item
// can't hold two modifiers of one group; a family is one modifier's tiers.
const fs = require('fs'), path = require('path');
const [modsFile, basesFile] = process.argv.slice(2);
if (!modsFile || !basesFile) { console.error('usage: node tools/build-mod-pools.js <mods.json> <base_items.json>'); process.exit(1); }
const mods = JSON.parse(fs.readFileSync(modsFile, 'utf8')), bases = JSON.parse(fs.readFileSync(basesFile, 'utf8'));
// "+(5-8) to [Strength|Strength]" -> "+# to Strength", one entry per line
const clean = t => String(t || '').replace(/\[([^\]|]*)\|([^\]]*)\]/g, '$2').replace(/\[([^\]]*)\]/g, '$1');
const lines = t => clean(t).replace(/\(-?[\d.]+--?[\d.]+\)/g, '#').split('\n').map(s => s.trim()).filter(Boolean);
// gear rolls 'item' mods, jewels 'misc', flasks and charms 'flask'
const DOMAINS = ['item', 'misc', 'flask'], affixes = Object.values(mods).filter(m => DOMAINS.includes(m.domain) && ['prefix', 'suffix'].includes(m.generation_type) && !m.is_essence_only);
// the game's rule: the first spawn weight whose tag the base has decides whether the mod can roll
const rolls = (m, tags) => { const w = m.spawn_weights.find(s => tags.includes(s.tag)); return !!(w && w.weight > 0); };
// implicits: every base of the same item class (a ring's line can swap to any ring's implicit)
const pools = [], seen = new Map(), out = { mods: [], pools, bases: {}, implicits: {} };
const ids = new Map(), idOf = k => ids.get(k) ?? (ids.set(k, ids.size), ids.size - 1), index = new Map(); // short numbers for groups and families
const entry = m => { if (!index.has(m)) { index.set(m, out.mods.length); const s = m.generation_type[0].toUpperCase();
  out.mods.push([s, m.groups.map(idOf), idOf([s, m.groups[0], m.type].join()), m.required_level, m.name, clean(m.text)]); } return index.get(m); };
for (const b of Object.values(bases)) {
  if (!DOMAINS.includes(b.domain) || b.release_state !== 'released' || !b.name || /^(HiddenItem|FishingRod)$/.test(b.item_class)) continue;
  const imp = (b.implicits || []).flatMap(id => lines(mods[id]?.text)), pool = affixes.filter(m => m.domain === b.domain && rolls(m, b.tags || []) && clean(m.text));
  if (imp.length) out.implicits[b.item_class] = [...new Set([...(out.implicits[b.item_class] || []), ...imp])].sort();
  if (!imp.length && !pool.length) continue;
  const row = pool.map(entry), key = JSON.stringify(row);
  if (!seen.has(key)) { seen.set(key, pools.length); pools.push(row); }
  out.bases[b.name] = [seen.get(key), b.item_class];
}
fs.writeFileSync(path.join(__dirname, '..', 'mod-pools.json'), JSON.stringify(out));
console.log(`${Object.keys(out.bases).length} bases, ${pools.length} pools, ${out.mods.length} modifiers`);
