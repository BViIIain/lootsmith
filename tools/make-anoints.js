// Rebuilds the anoints.js and essences.js shipped with the app (Anoint and Crafting guides) from poe2db. The app also refreshes its own copy
// by itself (update-prices.js); this keeps the shipped fallback current. Run: node tools/make-anoints.js
const fs = require('fs'), path = require('path'), A = require('../anoint-data.js');
const UA = { 'user-agent': 'Lootsmith/1.0 (loot filter and price check tool)' };
(async () => {
  const page = await (await fetch(A.PAGE, { headers: UA })).text();
  const trade = await (await fetch('https://www.pathofexile.com/api/trade2/data/stats', { headers: UA })).json();
  const a = A.build(page, trade.result);
  fs.writeFileSync(path.join(__dirname, '..', 'anoints.js'), A.toJs(a, 'made by tools/make-anoints.js'));
  const E = require('../essence-data.js'), ess = E.build(await (await fetch(E.PAGE, { headers: UA })).text(), Object.values(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'cache', 'item-ids.json'), 'utf8'))));
  fs.writeFileSync(path.join(__dirname, '..', 'essences.js'), E.toJs(ess, 'made by tools/make-anoints.js'));
  console.log(`${ess.length} essences`);
  console.log(`${a.rows.length} recipes (${a.rows.filter(r => r[3]).length} instill-only), ${a.emotions.length} emotions. Trade options with no recipe: ${a.noRecipe.join(', ') || 'none'}`);
})().catch(e => { console.error('make-anoints:', e.message); process.exit(1); });
