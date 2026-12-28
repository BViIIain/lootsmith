// Compares Lootsmith with NeverSink's own filter, drop by drop, at many area levels.
// A real filter evaluator: Show/Hide, Continue, and the conditions both filters use. Unknown conditions are listed.
const fs = require('fs'), P = __dirname + '/../../', S = __dirname + '/';
const C = require(P + 'core.js'); const w = {}; new Function('window', fs.readFileSync(P + 'data.js', 'utf8'))(w);
const NSF = ['0-SOFT', '1-REGULAR', '2-SEMI-STRICT', '3-STRICT', '4-VERY-STRICT', '5-UBER-STRICT', '6-UBER-PLUS-STRICT'];
// ns/ isn't in the repository: without it sim.js and personal.js use the blocks data.js came with
if (fs.existsSync(S + 'ns')) w.LOOT_DB.gear.blocks = require(P + 'update-prices.js').gearBlocks(NSF.map(f => fs.readFileSync(S + 'ns/' + f + '.filter', 'utf8')));
const db = C.buildDb(w.LOOT_DB);
const unknown = {};
function parse(text) {
  const out = []; let cur = null, note = '';
  for (let raw of text.split(/\r?\n/)) {
    if (/^# \S/.test(raw)) note = raw.slice(2, 90);
    const l = raw.replace(/\s+#.*$/, '').trim(); // drop trailing comments (names never contain " #")
    if (!l || l.startsWith('#')) continue;
    const m = l.match(/^(Show|Hide)\b/);
    if (m) { cur = { kind: m[1], conds: [], cont: false, title: (raw.match(/\$type->(\S+) \$tier->(\S+)/) || [, note]).slice(1).join(' ') }; note = ''; out.push(cur); continue; }
    if (!cur) continue;
    if (l === 'Continue') cur.cont = true;
    else if (!/^(Set|Play|Minimap|Custom|Disable|Enable)/.test(l)) cur.conds.push(compile(l));
  }
  return out;
}
const ORD = ['Normal', 'Magic', 'Rare', 'Unique'];
const cmp = (a, op, b) => op === '>=' ? a >= b : op === '<=' ? a <= b : op === '>' ? a > b : op === '<' ? a < b : op === '!=' || op === '!' ? a != b : a == b;
function compile(l) {
  let m;
  if ((m = l.match(/^(Class|BaseType)\s*(==|=)?\s*(".*)$/))) { const list = [...m[3].matchAll(/"([^"]*)"/g)].map(x => x[1]), exact = !!m[2], key = m[1] === 'Class' ? 'cls' : 'base';
    return it => exact ? list.includes(it[key]) : list.some(x => (it[key] || '').includes(x)); }
  if ((m = l.match(/^Rarity\s*(==|>=|<=|>|<|!=)?\s*(.*)$/))) { const vals = m[2].split(/\s+/); const op = m[1];
    if (op && op !== '==') return it => cmp(ORD.indexOf(it.rarity), op, ORD.indexOf(vals[0])); return it => vals.includes(it.rarity); }
  if ((m = l.match(/^(AreaLevel|ItemLevel|DropLevel|Quality|Sockets|Width|Height|StackSize|WaystoneTier|GemLevel|UnidentifiedItemTier)\s*(==|>=|<=|>|<|!=|=)?\s*(-?\d+)$/))) { const [, k, op, v] = m; return it => cmp(it[k] ?? 0, op || '==', +v); }
  if ((m = l.match(/^(Corrupted|Mirrored|Identified|TwiceCorrupted|AnyEnchantment|AlwaysShow|Fractured|Synthesised|Replica|HasVaalUniqueMod|IsVaalUnique|Scourged|ZanaMemory|SanctumRelic)\s+(True|False)$/))) { const [, k, v] = m; return it => !!it[k] === (v === 'True'); }
  if ((m = l.match(/^(HasExplicitMod|HasImplicitMod|HasEnchantment)\b/))) return () => false; // our drops have no mods
  if ((m = l.match(/^(BaseArmour|BaseEvasion|BaseEnergyShield|BaseWard)\s*(>=|<=|>|<|==)?\s*(\d+)/))) { const [, k, op, v] = m; return it => cmp(it[k] ?? 0, op || '==', +v); }
  unknown[l.split(/\s/)[0]] = l; return () => false;
}
function evaluate(blocks, it) {
  let vis = null, by = null;
  for (const b of blocks) { if (!b.conds.every(c => c(it))) continue; vis = b.kind; by = b.title; if (!b.cont) return { vis, by }; }
  return { vis: vis || 'Show', by: by || '(none)' };
}
module.exports = { parse, evaluate, db, C, NSF, S, unknown };
