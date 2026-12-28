// What each essence adds, per kind of gear, for the Crafting guide. From poe2db's Essence page, refreshed like the anoint
// recipes (update-prices.js). Every result is checked against the game's own item names, so a changed page never replaces a good copy.
const PAGE = 'https://poe2db.tw/us/Essence';
const strip = h => h.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/—/g, '–').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

// -> [[essence name, what it does, [[gear, effect], ...]], ...]
function parse(s) {
  const out = [], seen = new Set();
  for (const chunk of s.split('<div class="col">')) { // one card per essence
    const nm = chunk.match(/class="item_currency[^"]*"[^>]*href="[^"]+">(?:<img[^>]*>)?([^<]*Essence[^<]*)<\/a>/);
    if (!nm) continue;
    const name = strip(nm[1]); if (seen.has(name)) continue;
    const mods = [...chunk.matchAll(/<div class="explicitMod">([\s\S]*?)<\/div>/g)].map(x => strip(x[1])).filter(Boolean);
    if (!mods.length) continue;
    const by = [], what = [];
    for (const m of mods) { const i = m.indexOf(': '); if (i > 0 && i < 90) by.push([m.slice(0, i), m.slice(i + 2)]); else what.push(m); }
    seen.add(name); out.push([name, what.join(' '), by]);
  }
  return out;
}

// page: the poe2db page's HTML; names: every item name the game has. Returns the rows, or throws if anything looks wrong.
function build(page, names) {
  const rows = parse(page), known = new Set(names);
  const unknown = rows.filter(r => !known.has(r[0])).map(r => r[0]), withGear = rows.filter(r => r[2].length).length;
  if (rows.length < 40 || unknown.length > 5 || withGear < rows.length * 0.6) throw new Error(`looks wrong: ${rows.length} essences, ${withGear} with effects, unknown: ${unknown.slice(0, 6).join(', ')}`);
  return rows.filter(r => known.has(r[0])).sort((a, b) => a[0].localeCompare(b[0]));
}

const toJs = (rows, how) => `// What each essence adds, ${how} on ${new Date().toISOString().slice(0, 10)}. Row: [essence, what it does, [[gear, effect], ...]]\n` +
  `window.ESSENCES = ${JSON.stringify(rows).replace(/\],\["/g, '],\n["')};\n`;

module.exports = { PAGE, parse, build, toJs };
