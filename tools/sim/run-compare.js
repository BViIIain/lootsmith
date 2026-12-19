const fs = require('fs'), { parse, evaluate, db, C, NSF, S, unknown } = require('./compare.js'), { dropsAt } = require('./drops.js');
const ALS = [2, 6, 12, 20, 28, 36, 44, 52, 60, 64, 65, 68, 72, 73, 76, 80, 83];
const ns = NSF.map(f => parse(fs.readFileSync(S + 'ns/' + f + '.filter', 'utf8')));
const offset = +(process.argv[2] || 0), fixed = process.argv[3] != null ? +process.argv[3] : null;
const prof = () => C.normalizeProfile(fixed != null ? { strictness: fixed } : { strictness: 'auto', autoOffset: offset }, db);
const ls = parse(C.generate(prof(), db));
const diffs = {};
let total = 0;
for (const AL of ALS) {
  const s = C.strictnessAt(prof(), AL);
  for (const d of dropsAt(AL)) {
    total++;
    const a = evaluate(ns[s], d), b = evaluate(ls, d);
    if (a.vis === b.vis) continue;
    // On purpose: Lootsmith also shows a white base that chances into a unique selling for a lot right now (live prices)
    if (b.vis === 'Show' && /^Special Bases \(chancing\)/.test(b.by) && db.all.some(i => i.key === 'chance:' + d.base && i.top)) continue;
    const k = `${a.vis === "Show" ? "NS shows, LS hides" : "NS hides, LS shows"} | NS: ${a.by} | LS: ${b.by.replace(/ — .*/,"")}`;
    (diffs[k] = diffs[k] || { n: 0, al: new Set(), ex: new Set() }).n++; diffs[k].al.add(AL + '(' + C.STRICTNESS[s].slice(0, 4) + ')'); if (diffs[k].ex.size < 4) diffs[k].ex.add(d.base);
  }
}
console.log(fixed != null ? C.STRICTNESS[fixed] : 'Auto ' + C.AUTO_MODES[offset], 'drops', total, 'unknown conditions', JSON.stringify(unknown));
for (const [k, v] of Object.entries(diffs).sort((x, y) => y[1].n - x[1].n)) console.log(String(v.n).padStart(5), k, '| AL', [...v.al].join(','), '| e.g.', [...v.ex].join(', '));
