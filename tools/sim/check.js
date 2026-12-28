// Drop simulator: checks Lootsmith's filter against the community filter's 7 strictness files, drop by drop, at 17 area
// levels, for the 3 Auto modes and every fixed strictness. Prints each difference; exits 1 if there are any.
// Run after a league update (refresh ns/*.filter from the community filter first): npm run sim
const { execFileSync } = require('child_process');
if (!require('fs').existsSync(__dirname + '/ns')) { console.error('Put the community filter\'s 7 strictness files (0-SOFT.filter to 6-UBER-PLUS-STRICT.filter) in tools/sim/ns first.'); process.exit(1); }
const runs = [['-1'], ['0'], ['1'], ...[0, 1, 2, 3, 4, 5, 6].map(s => ['0', String(s)])];
let bad = 0;
for (const a of runs) {
  const out = execFileSync(process.execPath, [__dirname + '/run-compare.js', ...a], { encoding: 'utf8', maxBuffer: 1 << 26 }).trim().split('\n');
  console.log(out[0] + (out.length > 1 ? `: ${out.length - 1} kinds of difference` : ': same as the community filter'));
  if (out.length > 1) { bad++; console.log(out.slice(1).join('\n')); }
}
process.exit(bad ? 1 : 0);
