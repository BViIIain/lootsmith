// Every item and rule moved to Personal, and every item added as your own Personal item, must show at every area level,
// on every strictness (Auto in all 3 modes, Soft..Uber+, a Custom preset).
const { db, C, run, parse } = require('./sim.js');
const ALS = [1, 10, 30, 50, 64, 65, 70, 72, 73, 79, 83];
const modes = [{ strictness: 'auto', autoOffset: -1 }, { strictness: 'auto', autoOffset: 0 }, { strictness: 'auto', autoOffset: 1 }, ...[0, 1, 2, 3, 4, 5, 6].map(s => ({ strictness: s }))];
const ruleDrop = r => {
  const d = { cls: r.classes ? r.classes[0] : 'Body Armours', base: r.bases ? r.bases[0] + (r.contains ? ' X' : '') : r.key === 'r:unique' ? 'A base on no list' : 'Full Plate', rarity: r.rarity ? r.rarity[0] : 'Normal' };
  for (const [k, [op, v]] of Object.entries(r.ranges || {})) if (k !== 'AreaLevel') d[k] = op === '>' ? v + 1 : op === '<' ? v - 1 : v;
  for (const f of r.flags || []) d[f.split(' ')[0]] = true;
  const al = (r.ranges || {}).AreaLevel; return { d, als: al ? ALS.filter(a => al[0] === '>=' ? a >= al[1] : a <= al[1]) : ALS };
};
const drops = i => i.kind === 'unique' ? [] : i.kind === 'uname' ? i.bases.map(b => ({ d: { base: b, rarity: 'Unique' }, als: ALS })) : i.rule ? [ruleDrop(i)] : i.kind === 'unique' ? [{ d: { base: i.base, rarity: 'Unique' }, als: ALS }]
  : i.kind === 'rare' ? [{ d: { base: i.base, rarity: 'Rare', ItemLevel: 82 }, als: ALS.filter(a => a >= 65) }, { d: { base: i.base, rarity: 'Rare', ItemLevel: 70 }, als: ALS.filter(a => a >= 65) }]
  : i.kind === 'chance' ? [{ d: { base: i.base, rarity: 'Normal' }, als: ALS }]
  : i.kind === 'exotic' ? ['Normal', 'Magic', 'Rare'].map(r => ({ d: { base: i.base, rarity: r, ItemLevel: 82 }, als: ALS }))
  : [{ d: { base: i.base, rarity: 'Normal', ...(i.gemLevel ? { GemLevel: i.gemLevel } : {}) }, als: ALS }];
let checks = 0; const bad = [];
const check = (label, prof, list) => {
  for (const m of prof.strictness === 'custom' ? [{}] : modes) {
    const p = C.normalizeProfile({ ...prof, ...m }, db), f = parse(C.generate(p, db));
    for (const { d, als } of list) for (const al of als) { checks++; const b = run(f, { ...d, AreaLevel: al }); if (b.kind !== 'Show') bad.push(`${label} | ${JSON.stringify(m)} | AL ${al} | ${JSON.stringify(d)} | caught by: ${b.title}`); }
  }
};
// moved to Personal, in batches so a run stays fast (each item still gets its own drops)
const items = db.all;
for (let i = 0; i < items.length; i += 150) {
  const batch = items.slice(i, i + 150), assign = Object.fromEntries(batch.map(x => [x.key, 'P']));
  check('moved', { assign }, batch.flatMap(drops).map(x => x));
}
// added as your own Personal item: any rarity, and white only
const names = ['Stellar Amulet', 'Iron Ring', 'Exalted Orb', 'Full Plate', 'Uncut Skill Gem'];
check('own', { own: Object.fromEntries(names.map(n => [n, 'P'])) }, names.flatMap(n => ['Normal', 'Magic', 'Rare', 'Unique'].map(r => ({ d: { base: n, rarity: r, cls: 'Body Armours', ItemLevel: 70 }, als: ALS }))));
check('own white only', { own: { 'Iron Ring': 'P' }, rar: { 'Iron Ring': ['Normal'] } }, [{ d: { base: 'Iron Ring', rarity: 'Normal', cls: 'Rings', ItemLevel: 70 }, als: ALS }]);
// a Custom preset with Personal items
check('custom', { strictness: 'custom', customs: [{ name: 'Mine', base: 6, own: { 'Iron Ring': 'P' }, assign: {} }], custom: 0 }, [{ d: { base: 'Iron Ring', rarity: 'Rare', cls: 'Rings', ItemLevel: 70 }, als: ALS }]);
console.log('checks', checks, 'hidden', bad.length);
const seen = new Set(); for (const b of bad) { const [label, , , drop, by] = b.split(' | '), k = label + drop.replace(/"base":"[^"]*"/, '') + by; if (!seen.has(k)) { seen.add(k); console.log(b.slice(0, 260)); } if (seen.size > 25) break; }
console.log([...new Set(bad.map(b => b.split(' | ')[4]))].join('\n'));
process.exit(bad.length ? 1 : 0);
