// Anoint recipes for the Guides tab, from poe2db's Liquid Emotions page. update-prices.js refreshes them once a day and
// straight after a game patch; tools/make-anoints.js uses the same code to refresh the copy shipped with the app.
// Every result is checked against the trade site's "Allocates ..." list, so a changed page can never replace a good copy.
const PAGE = 'https://poe2db.tw/us/Liquid_Emotions';
const strip = h => h.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

function parse(s) {
  const onlyAt = s.indexOf('id="LiquidEmotionsOnlyPassives"'), endAt = s.indexOf('id="LiquidEmotions" class="tab-pane');
  if (onlyAt < 0) throw new Error('page layout changed: no instill-only section');
  const out = [], seen = new Map(); let at = 0;
  for (const chunk of s.split('<div class="col">')) { // one card per notable
    const pos = at; at += chunk.length + 17;
    const nm = chunk.match(/<a class="PassiveSkills"[^>]*href="([^"]+)">([^<]+)<\/a>/), tt = chunk.match(/<span class='text-type'>([\s\S]*?)<\/span><\/div>/);
    if (!nm || !tt) continue;
    const em = [...tt[1].matchAll(/class="BlightCraftingItems" href="([^"]+)"/g)].map(x => x[1].replace(/_/g, ' '));
    if (em.length !== 3) continue;
    const sep = chunk.indexOf('<div class="separator"></div>'), after = sep < 0 ? chunk : chunk.slice(sep);
    const stats = [...after.matchAll(/<div class="(?:implicitMod|explicitMod)">([\s\S]*?)<\/div>/g)].map(x => strip(x[1])).filter(Boolean);
    const name = strip(nm[2]), key = name + '|' + em.join(','), only = pos > onlyAt && (endAt < onlyAt || pos < endAt);
    if (seen.has(key)) { if (only) seen.get(key).only = true; continue; } // the instill-only list repeats some cards
    const r = { name, page: nm[1], em, stats, only }; seen.set(key, r); out.push(r);
  }
  return out;
}

// page: the poe2db page's HTML; stats: the trade site's stat groups. Returns { emotions, rows } or throws if anything looks wrong.
function build(page, stats) {
  const list = parse(page);
  const allowed = new Set((stats.find(g => g.id === 'enchant') || { entries: [] }).entries.filter(e => /^Allocates /.test(e.text)).map(e => e.text.slice(10).trim()));
  const missing = list.filter(r => !allowed.has(r.name)).map(r => r.name), bare = list.filter(r => !r.stats.length).length, combos = new Set(list.map(r => r.em.join(',')));
  if (list.length < 800 || combos.size !== list.length || missing.length > 5 || bare > 5) throw new Error(`looks wrong: ${list.length} recipes, ${bare} without stats, ${combos.size} combos, not on trade: ${missing.slice(0, 8).join(', ')}`);
  const E = [...new Set(list.flatMap(r => r.em))];
  const rows = list.sort((a, b) => a.name.localeCompare(b.name)).map(r => [r.name, r.em.map(e => E.indexOf(e)), r.stats, r.only ? 1 : 0, r.page]);
  return { emotions: E, rows, noRecipe: [...allowed].filter(n => !list.some(r => r.name === n)) };
}

const toJs = (a, how) => `// Anoint recipes, ${how} on ${new Date().toISOString().slice(0, 10)}. Row: [notable, [emotion, emotion, emotion] in order, stat lines, instill-only, poe2db page]\n` +
  `window.ANOINTS = ${JSON.stringify({ emotions: a.emotions, rows: a.rows }).replace(/\],\[/g, '],\n[')};\n`;

module.exports = { PAGE, parse, build, toJs };
