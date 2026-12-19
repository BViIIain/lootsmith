// Runs sample drops through a generated filter: first matching block wins (no Continue in Lootsmith filters).
const P = __dirname + '/../../';
const fs = require('fs'), C = require(P + 'core.js');
const w = {}; new Function('window', fs.readFileSync(P + 'data.js', 'utf8'))(w);
const NSF0 = ['0-SOFT', '1-REGULAR', '2-SEMI-STRICT', '3-STRICT', '4-VERY-STRICT', '5-UBER-STRICT', '6-UBER-PLUS-STRICT'];
w.LOOT_DB.gear.blocks = require(P + 'update-prices.js').gearBlocks(NSF0.map(f => fs.readFileSync(__dirname + '/ns/' + f + '.filter', 'utf8')));
const db = C.buildDb(w.LOOT_DB);
const parseList = s => [...s.matchAll(/"([^"]*)"/g)].map(m => m[1]);
function blocks(text) {
  return text.split(/\n(?=(?:#[^\n]*\n)?(?:Show|Hide)\s*$)/m).map(b => {
    const lines = b.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
    const kind = lines[0]; if (kind !== 'Show' && kind !== 'Hide') return null;
    const title = (b.match(/^# (.*)/m) || [])[1] || '';
    return { kind, title, conds: lines.slice(1).filter(l => !/^(Set|Play|Minimap|Custom|Disable)/.test(l)) };
  }).filter(Boolean);
}
const cmp = (a, op, b) => op === '>=' ? a >= b : op === '<=' ? a <= b : op === '>' ? a > b : op === '<' ? a < b : op === '!=' ? a != b : a == b;
function matches(c, it) {
  let m;
  if ((m = c.match(/^(Class|BaseType)\s*(==)?\s*(.*)$/))) { const v = m[1] === 'Class' ? it.cls : it.base, l = parseList(m[3]); return m[2] ? l.includes(v) : l.some(x => v.includes(x)); }
  if ((m = c.match(/^Rarity\s+(.*)$/))) { const r = m[1].trim(); const mm = r.match(/^(<=|>=|<|>|==)?\s*(.*)$/); if (mm[1]) { const ord = ['Normal','Magic','Rare','Unique']; return cmp(ord.indexOf(it.rarity), mm[1], ord.indexOf(mm[2])); } return r.split(/\s+/).includes(it.rarity); }
  if ((m = c.match(/^(\w+)\s*(>=|<=|==|>|<|!=)?\s*(-?\d+)$/))) { const v = it[m[1]] ?? 0; return cmp(v, m[2] || '==', +m[3]); }
  if ((m = c.match(/^(Corrupted|Mirrored|Identified)\s+(True|False)$/))) return !!it[m[1]] === (m[2] === 'True');
  return 'UNKNOWN:' + c;
}
function run(text, it) {
  for (const b of blocks(text)) { let ok = true; for (const c of b.conds) { const r = matches(c, it); if (typeof r === 'string') throw new Error(r); if (!r) { ok = false; break; } } if (ok) return b; }
  return { kind: 'Show', title: '(no block: game default shows)' };
}
module.exports = { db, run, blocks };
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
    const f = C.generate(C.normalizeProfile({ strictness: s }, db), db);
    rows.push([C.STRICTNESS[s], ...drops.map(([, it]) => run(f, { AreaLevel: AL, ...it }).kind === 'Show' ? '✓' : '·')]);
  }
  console.log('area level', AL, ' (✓ shown, · hidden)');
  drops.forEach(([n], i) => console.log(n.padEnd(26), rows.map(r => r[i + 1]).join('  ')));
  console.log(''.padEnd(26), rows.map(r => r[0][0]).join('  '));
}
