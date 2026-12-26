// Builds lang/<code>-game.js: the game's own words in another language, paired with the English ones. Run again after a game patch.
//   node tools/make-lang.js        every language; node tools/make-lang.js es: only that one
// Names, modifiers, descriptions and story text come from the game data (RePoE export), currency names from the official trade site.
const fs = require('fs'), path = require('path');
const { lines } = require('../lang.js');
// folder in the export, trade site, how a jewel-like item's text begins
const LANGS = { ru: ['Russian', 'https://ru.pathofexile.com', 'Пока этот предмет активен в вашем инвентаре, '], es: ['Spanish', 'https://es.pathofexile.com', 'Mientras este objeto esté activo en tu inventario, '] };
const EXPORT = 'https://repoe-fork.github.io/poe2/', UA = { 'user-agent': 'Lootsmith/1.0 (loot filter and price check tool)' };
const get = async u => { const r = await fetch(u, { headers: UA }); if (!r.ok) throw new Error(r.status + ' for ' + u); return r.json(); };
// "[Armour|броне]" -> "броне", "<if:MS>{Здравый}<elif:FS>{Здравая}…" -> every form, the masculine one first
const plain = s => String(s || '').replace(/ ?\(<<[^>]*>>\)/g, '').replace(/\[([^\]|]*)\|([^\]]*)\]/g, '$2').replace(/\[([^\]]*)\]/g, '$1').replace(/\r/g, '').trim();
const forms = s => { const l = [...String(s).matchAll(/<(?:el)?if:\w+>\{([^}]*)\}/g)].map(m => m[1]); return l.length ? [...new Set(l)] : [plain(s).replace(/<[^>]*>/g, '')]; };
const usable = s => s && !/^\[?(DNT|UNUSED)|DO ?NOT ?USE|^\s*$/i.test(s);

// Bases that share one name in that language and what tells them apart: { name: [[English name, level, Str, Dex, Int, has a Runic Ward], …] }
function twins(ei, names) {
  const all = {}; for (const k in ei) { const b = ei[k], q = b.requirements, n = names[b.name]; if (n && q && b.release_state === 'released') ((all[b.item_class + n] ??= [n]).push([plain(b.name), q.level, q.strength, q.dexterity, q.intelligence, b.properties?.ward ? 1 : 0])); }
  return Object.fromEntries(Object.values(all).filter(([, ...l]) => new Set(l.map(b => b[0])).size > 1).map(([n, ...l]) => [n, l]));
}

async function make(code) {
  const [folder, site, active] = LANGS[code], both = f => Promise.all([get(EXPORT + f), get(EXPORT + folder + '/' + f)]);
  const names = {}, classes = {}, heroes = {}, texts = {}, affixes = {}, stats = [], seen = new Set(), marked = {}, votes = new Map(), same = {};
  const name = (e, f) => { e = plain(e); if (!usable(e) || !f) return; const l = forms(f.replace(/ \(Liga [^)]*\)$/, '')); if (l[0] === e) same[e] = e; else if (l[0] && !(e in names)) names[e] = l[0]; };
  const text = (e, f) => { const a = plain(e).split('\n').map(x => x.trim()), b = plain(f).replace(/<[^>]*>/g, '').split('\n').map(x => x.trim()); if (usable(a.join(' ')) && b.join(' ') && a.join() !== b.join()) texts[a.join(' ')] = b.join(' ');
    const s = 'While this item is active in your inventory ', x = active; if (a.join(' ').startsWith(s) && b.join(' ').startsWith(x)) texts[a.join(' ').slice(s.length)] = b.join(' ').slice(x.length); }; // the guides leave that part out
  const pair = (e, f) => { if (!usable(e) || !f || e === f || seen.has(e + '|' + f)) return; seen.add(e + '|' + f); stats.push([e, f]); };

  // The word forms the game marks as keywords: "[Ignite|поджога]" -> поджога: Ignite
  const mark = s => { for (const [, id, w] of String(s || '').matchAll(/\[([^\]|]*)\|([^\]]*)\]/g)) if (w.length > 2) { const m = marked[w] ??= {}; m[id] = (m[id] || 0) + 1; } };

  // What an item with this modifier says in both languages, the numbers taken out: "15% increased Movement Speed" -> "{0}% increased…"
  const vote = (e, f) => { const N = /\([\d.]+-[\d.]+\)|\d+(?:\.\d+)?/g, a = e.match(N) || [], b = String(f).match(N) || []; if (!usable(e) || !f || a.length !== b.length || (a.join() !== b.join() && (new Set(a).size < a.length || !b.every(x => a.includes(x))))) return;
    let i = 0, j = 0; const x = e.replace(N, () => `{${i++}}`), y = f.replace(N, n => a.join() === b.join() ? `{${j++}}` : `{${a.indexOf(n)}}`), v = votes.get(x) || {}; v[y] = (v[y] || 0) + 1; votes.set(x, v); };

  // The names shown on items first: where two things share an English name, the item's wins.
  const [ei, ri] = await both('base_items.min.json');
  const released = Object.keys(ei).sort((a, b) => (ei[b].release_state === 'released') - (ei[a].release_state === 'released'));
  for (const k of released) { name(ei[k].name, ri[k]?.name); const p = ei[k].properties || {}, q = ri[k]?.properties || {}; for (const x of ['description', 'directions']) if (p[x] && q[x]) text(p[x], q[x]); }
  // The trade site's words for item kinds and filters ("Waystone", "Two-Handed Sword") before the game's older ones.
  { const at = async s => (await get(s + '/api/trade2/data/filters')).result, e = await at('https://www.pathofexile.com'), r = await at(site);
    e.forEach((g, i) => g.filters.forEach((f, j) => { const q = r[i].filters[j]; name(f.text, q.text); (f.option?.options || []).forEach((o, n) => name(o.text, q.option.options[n].text)); })); }
  for (const f of ['uniques', 'item_classes', 'ascendancies', 'skill_gems', 'world_areas']) { const [e, r] = await both(f + '.min.json'); for (const k in e) { name(e[k].name, r[k]?.name); name(e[k].display_name, r[k]?.display_name); if (f === 'item_classes') { name(e[k].category, r[k]?.category); if (r[k]?.name) classes[plain(r[k].name)] ??= plain(e[k].name); } if (e[k].base_item) name(e[k].base_item.display_name, r[k]?.base_item?.display_name); } }
  { const [e, r] = await both('characters.min.json'), [a, b] = await both('ascendancies.min.json'), hero = (x, y) => { if (y?.name) heroes[plain(y.name)] ??= plain(x.name); }; e.forEach((c, i) => { name(c.name, r[i]?.name); hero(c, r[i]); }); for (const k in a) hero(a[k], b[k]); }
  { const [e, r] = await both('flavour.min.json'); for (const k in e) if (r[k]) text(e[k], r[k]); }
  { const at = async s => (await get(s + '/api/trade2/data/static')).result, e = await at('https://www.pathofexile.com'), l = await at(site), r = new Map(l.flatMap(g => g.entries).map(x => [x.id, x.text])), h = new Map(l.map(g => [g.id, g.label]));
    for (const g of e) { name(g.label, h.get(g.id)); for (const x of g.entries) if (x.id !== 'sep') name(x.text, r.get(x.id)); } } // 'sep': headings that all share one id
  // Its item lists come in the same order in every language: for unique names the game data doesn't have yet. Gems differ in number, so they are left out.
  { const at = async s => (await get(s + '/api/trade2/data/items')).result, e = await at('https://www.pathofexile.com'), r = await at(site);
    e.forEach((g, i) => { const l = r[i].entries; if (r[i].id === g.id && l.length === g.entries.length) g.entries.forEach((x, j) => { if (!!x.name === !!l[j].name) { name(x.name, l[j].name); name(x.type, l[j].type); } }); }); }
  { const at = async s => (await get(s + '/api/trade2/data/leagues')).result, r = new Map((await at(site)).map(x => [x.id, x.text])); for (const x of await at('https://www.pathofexile.com')) if (x.id !== 'Hardcore') name(x.text, r.get(x.id)); }
  { const [e, r] = await both('keywords.min.json'); for (const k in e) name(e[k].term, r[k]?.term); }

  // The trade site's modifiers first: where one wording here stands for several English ones, the reader then picks the one that can be searched.
  { const at = async s => (await get(s + '/api/trade2/data/stats')).result.flatMap(g => g.entries), e = await at('https://www.pathofexile.com'), r = new Map((await at(site)).map(x => [x.id, x.text]));
    const num = s => { let i = 0; return plain(s).replace(/#/g, () => `{${i++}}`); }, alloc = plain(r.get(e.find(x => /^Allocates #?$/.test(x.text))?.id) || '');
    for (const x of e) { const f = r.get(x.id); if (!f) continue; const a = num(x.text).split('\n'), b = num(f).split('\n'); pair(a.join('\n'), b.join('\n')); if (a.length > 1 && a.length === b.length) a.forEach((l, i) => pair(l, b[i]));
      const n = /^Allocates ([^#]+)$/.exec(x.text), m = n && /^\S+ (.+)$/.exec(plain(f)); if (m) name(n[1], m[1]); } }
  // Modifiers: each wording ("increased", "reduced") is paired by the values it is used for, since the two lists can differ in length.
  const fill = v => plain(v.string).replace(/<[^>]*>/g, '').replace(/\{(\d+)(?::[^}]*)?\}/g, (m, i) => v.format?.[i] === 'ignore' ? '' : `{${i}}`);
  const fits = (v, n) => (v.condition || []).every((c, i) => !c || !Object.keys(c).length || ((c.min == null || n[i] >= c.min) && (c.max == null || n[i] <= c.max)) !== !!c.negated);
  for (const f of ['stat_descriptions', 'advanced_mod_stat_descriptions', 'tablet_stat_descriptions', 'map_stat_descriptions', 'passive_skill_stat_descriptions', 'sanctum_relic_stat_descriptions']) {
    const [e, r] = await both('stat_translations/' + f + '.min.json'), of = new Map(r.map(x => [x.ids.join(), x[folder]]));
    for (const x of e) { const R = of.get(x.ids.join()); if (!R) continue;
      for (const v of x.English) { const n = x.ids.map((_, i) => { const c = v.condition?.[i] || {}; return c.min ?? c.max ?? 7; }), w = R.find(y => fits(y, n)) || R[x.English.indexOf(v)]; if (!w) continue;
        const a = fill(v), b = fill(w); mark(w.string); pair(a, b);
        const p = a.split('\n'), q = b.split('\n'); if (p.length > 1 && p.length === q.length) p.forEach((l, i) => pair(l, q[i])); } } }
  { const [e, r] = await both('augments.min.json'); for (const k in e) for (const c in e[k].categories || {}) (e[k].categories[c].stat_text || []).forEach((l, i) => { const m = r[k]?.categories?.[c]?.stat_text?.[i]; if (m) { mark(m); pair(plain(l), plain(m)); } }); }
  { const [e, r] = await both('mods.min.json'); for (const k in e) { if (!r[k]) continue; const n = plain(e[k].name); if (usable(n) && r[k].name) { const l = affixes[n] = affixes[n] || []; for (const x of forms(r[k].name)) if (x && !l.includes(x)) l.push(x); }
    const p = plain(e[k].text).split('\n'), q = plain(r[k].text).split('\n'); if (p.length === q.length && ['item', 'desecrated', 'misc'].includes(e[k].domain)) p.forEach((l, i) => { if (!/\d/.test(l)) pair(l, q[i]); vote(l, q[i]); }); } }
  // Where the trade site words a modifier differently from the item itself ("увеличение", "повышение"), Lootsmith shows the item's wording.
  const shows = lines(stats, 0, 1), shown = [];
  for (const [a, v] of votes) { const b = Object.keys(v).sort((x, y) => v[y] - v[x])[0], ex = a.replace(/\{(\d+)\}/g, (m, i) => 11 + +i); if (shows(ex) !== b.replace(/\{(\d+)\}/g, (m, i) => 11 + +i)) (/ de$/.test(b) ? stats : shown).push([a, b]); } // a Spanish text cut off at its missing part is only for reading

  { const [e, r] = await both('skills.min.json'), walk = (a, b) => { for (const k in a) if (typeof a[k] === 'string') { if (/desc|text|name/i.test(k) && typeof b?.[k] === 'string') (/name/i.test(k) ? name : text)(a[k], b[k]); } else if (a[k] && typeof a[k] === 'object' && k !== 'per_level') walk(a[k], b?.[k]); }; walk(e, r); const [g, h] = await both('skill_gems.min.json'); walk(g, h); }

  const terms = await get(EXPORT + 'keywords.min.json'), marks = {};
  for (const w in marked) { const id = Object.keys(marked[w]).sort((a, b) => marked[w][b] - marked[w][a])[0], n = Object.values(marked[w]).reduce((a, b) => a + b), t = plain(terms[id]?.term); if (t && marked[w][id] >= n * 0.9) marks[w] = t; } // a form that stands for two keywords marks neither

  const data = { names: { ...same, ...names }, classes, // a name that stays as it is must be known too, or a sentence with it stays English
    heroes, affixes, texts, marks, shown, stats, twins: twins(ei, names) };
  fs.mkdirSync(path.join(__dirname, '../lang'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, `../lang/${code}-game.js`), `// Generated by tools/make-lang.js from the game's own data - do not edit by hand.\n(typeof module !== 'undefined' ? module.exports : window).LANG_GAME = ${JSON.stringify(data)};\n`);
  console.log(code, 'names', Object.keys(names).length, 'affixes', Object.keys(affixes).length, 'texts', Object.keys(texts).length, 'modifiers', stats.length, 'worded differently', shown.length);
}
module.exports = { twins };
if (require.main === module) (async () => { for (const c of process.argv[2] ? [process.argv[2]] : Object.keys(LANGS)) await make(c); })().catch(e => { console.error(e); process.exit(1); });
