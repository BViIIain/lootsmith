// Runs sample drops through a generated filter: first matching block wins (no Continue in Lootsmith filters).
// The filter reader is compare.js's, so both tools understand the same conditions.
const { parse, evaluate, db, C, unknown } = require('./compare.js');
function run(blocks, it) { // blocks: parse(filter text), read once per filter
  const { vis, by } = evaluate(blocks, it), u = Object.values(unknown);
  if (u.length) throw new Error('condition the simulator does not know: ' + u.join(', '));
  return { kind: vis, title: by };
}
module.exports = { db, C, run, parse };
if (require.main === module) {
  const AL = +(process.argv[2] || 75);
  const drops = [
    ['Divine Orb', { cls: 'Stackable Currency', base: 'Divine Orb', rarity: 'Normal' }],
    ['Exalted Orb', { cls: 'Stackable Currency', base: 'Exalted Orb', rarity: 'Normal' }],
    ['Chaos Orb', { cls: 'Stackable Currency', base: 'Chaos Orb', rarity: 'Normal' }],
    ['Regal Orb', { cls: 'Stackable Currency', base: 'Regal Orb', rarity: 'Normal' }],
    ['Orb of Augmentation', { cls: 'Stackable Currency', base: 'Orb of Augmentation', rarity: 'Normal' }],
    ['Orb of Transmutation', { cls: 'Stackable Currency', base: 'Orb of Transmutation', rarity: 'Normal' }],
    ['Gold 500', { cls: 'Stackable Currency', base: 'Gold', rarity: 'Normal', StackSize: 500 }],
    ['Waystone T15', { cls: 'Waystones', base: 'Waystone (Tier 15)', rarity: 'Normal', WaystoneTier: 15 }],
    ['Waystone T10', { cls: 'Waystones', base: 'Waystone (Tier 10)', rarity: 'Normal', WaystoneTier: 10 }],
    ['Rare body armour ilvl 79', { cls: 'Body Armours', base: 'Full Plate', rarity: 'Rare', ItemLevel: 79 }],
    ['Rare ring ilvl 79', { cls: 'Rings', base: 'Gold Ring', rarity: 'Rare', ItemLevel: 79 }],
    ['Rare boots ilvl 82', { cls: 'Boots', base: 'Vaal Greaves', rarity: 'Rare', ItemLevel: 82 }],
    ['Magic jewel', { cls: 'Jewels', base: 'Sapphire', rarity: 'Magic', ItemLevel: 79 }],
    ['Unique (any)', { cls: 'Body Armours', base: 'Full Plate', rarity: 'Unique', ItemLevel: 79 }],
    ['Uncut skill gem', { cls: 'Uncut Skill Gems', base: 'Uncut Skill Gem', rarity: 'Normal', ItemLevel: 19 }],
    ['Precursor tablet', { cls: 'Tablet', base: 'Breach Tablet', rarity: 'Normal' }],
    ['Magic gloves', { cls: 'Gloves', base: 'Vaal Gauntlets', rarity: 'Magic', ItemLevel: 79 }],
  ];
  const rows = [];
  for (let s = 0; s <= 6; s++) {
    const f = parse(C.generate(C.normalizeProfile({ strictness: s }, db), db));
    rows.push([C.STRICTNESS[s], ...drops.map(([, it]) => run(f, { AreaLevel: AL, ...it }).kind === 'Show' ? '✓' : '·')]);
  }
  console.log('area level', AL, ' (✓ shown, · hidden)');
  drops.forEach(([n], i) => console.log(n.padEnd(26), rows.map(r => r[i + 1]).join('  ')));
  console.log(''.padEnd(26), rows.map(r => r[0][0]).join('  '));
}
