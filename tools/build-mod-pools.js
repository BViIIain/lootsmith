// Builds mod-pools.json: which implicits, prefixes and suffixes can roll on each base item, from the game data
// export (repoe-fork poe2 mods.json + base_items.json). Run after a game patch:
//   node tools/build-mod-pools.js <mods.json> <base_items.json>
// The price check's Swap menu uses it to list only modifiers that fit the item (texts are matched to trade stats at runtime).
const fs = require('fs'), path = require('path');
const [modsFile, basesFile] = process.argv.slice(2);
if (!modsFile || !basesFile) { console.error('usage: node tools/build-mod-pools.js <mods.json> <base_items.json>'); process.exit(1); }
const mods = JSON.parse(fs.readFileSync(modsFile, 'utf8')), bases = JSON.parse(fs.readFileSync(basesFile, 'utf8'));
// "+(5-8) to [Strength|Strength]" -> "+# to Strength", one entry per line
const lines = t => String(t || '').replace(/\[([^\]|]*)\|([^\]]*)\]/g, '$2').replace(/\[([^\]]*)\]/g, '$1')
  .replace(/\(-?[\d.]+--?[\d.]+\)/g, '#').split('\n').map(s => s.trim()).filter(Boolean);
// gear rolls 'item' mods, jewels 'misc', flasks and charms 'flask'
const DOMAINS = ['item', 'misc', 'flask'], affixes = Object.values(mods).filter(m => DOMAINS.includes(m.domain) && ['prefix', 'suffix'].includes(m.generation_type) && !m.is_essence_only);
// the game's rule: the first spawn weight whose tag the base has decides whether the mod can roll
const rolls = (m, tags) => { const w = m.spawn_weights.find(s => tags.includes(s.tag)); return !!(w && w.weight > 0); };
// implicits: every base of the same item class (a ring's line can swap to any ring's implicit)
const pools = [], seen = new Map(), out = { pools, bases: {}, implicits: {} };
for (const b of Object.values(bases)) {
  if (!DOMAINS.includes(b.domain) || b.release_state !== 'released' || !b.name || /^(HiddenItem|FishingRod)$/.test(b.item_class)) continue;
  const imp = (b.implicits || []).flatMap(id => lines(mods[id]?.text)), pool = { p: new Set(), s: new Set() };
  if (imp.length) out.implicits[b.item_class] = [...new Set([...(out.implicits[b.item_class] || []), ...imp])].sort();
  for (const m of affixes) if (m.domain === b.domain && rolls(m, b.tags || [])) for (const l of lines(m.text)) pool[m.generation_type[0]].add(l);
  if (!imp.length && !pool.p.size && !pool.s.size) continue;
  const row = { p: [...pool.p].sort(), s: [...pool.s].sort() }, key = JSON.stringify(row);
  if (!seen.has(key)) { seen.set(key, pools.length); pools.push(row); }
  out.bases[b.name] = [seen.get(key), b.item_class];
}
fs.writeFileSync(path.join(__dirname, '..', 'mod-pools.json'), JSON.stringify(out));
console.log(`${Object.keys(out.bases).length} bases, ${pools.length} pools`);
