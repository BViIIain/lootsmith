// Makes the modifier list: which implicits, prefixes and suffixes (with their tiers and chances) can roll on each base item, from
// the game data export (repoe-fork poe2 mods.json + base_items.json) and poe2db's modifier pages (the chances).
//   node tools/build-mod-pools.js        rebuild mod-pools.json, the copy shipped with the app
// The website's hourly job also calls forSite(), so a running Lootsmith gets new modifiers without a new version.
// The price check's Swap menu uses it to list only modifiers that fit the item (texts are matched to trade stats at runtime),
// and its "Can still roll" list to show their tiers. One entry of mods: [slot, groups, family, item level, name, text]. An item
// can't hold two modifiers of one group; a family is one modifier's tiers. weights goes with pools, number for number: how often
// each modifier comes up there next to the others, 0 when poe2db doesn't know.
const fs = require('fs'), path = require('path');
const { goodPools, norm, loose } = require('../pricecheck.js'), { gearFits } = require('../craft.js');
const SRC = 'https://repoe-fork.github.io/poe2/', UA = { 'user-agent': 'Lootsmith/1.0 (loot filter and price check tool)' };
// poe2db's modifier pages for each item class
const each = (p, a) => a.split(' ').map(x => p + '_' + x), ARM = 'dex dex_int int str str_dex str_int';
const PAGES = { Amulet: ['Amulets'], Belt: ['Belts'], 'Body Armour': each('Body_Armours', ARM + ' str_dex_int'), Boots: each('Boots', ARM), Bow: ['Bows'], Buckler: ['Bucklers'], Claw: ['Claws'],
  CrestShield: ['Crest_Shields'], Crossbow: ['Crossbows'], Dagger: ['Daggers'], Flail: ['Flails'], Focus: ['Foci'], Gloves: each('Gloves', ARM), Helmet: each('Helmets', ARM), Jewel: ['Diamond', 'Emerald', 'Ruby',
  'Sapphire', 'Time-Lost_Diamond', 'Time-Lost_Emerald', 'Time-Lost_Ruby', 'Time-Lost_Sapphire'], LifeFlask: ['Life_Flasks'], ManaFlask: ['Mana_Flasks'], UtilityFlask: ['Charms'], 'One Hand Axe': ['One_Hand_Axes'],
  'One Hand Mace': ['One_Hand_Maces'], 'One Hand Sword': ['One_Hand_Swords'], Quiver: ['Quivers'], Ring: ['Rings'], Sceptre: ['Sceptres'], Spear: ['Spears'], Staff: ['Staves'], Talisman: ['Talismans'], Targe: ['Targes'],
  TowerShield: ['Tower_Shields'], TrapTool: ['Traps'], 'Two Hand Axe': ['Two_Hand_Axes'], 'Two Hand Mace': ['Two_Hand_Maces'], 'Two Hand Sword': ['Two_Hand_Swords'], Wand: ['Wands'], Warstaff: ['Quarterstaves'] };
// the league's alloys: poe2db's page of each says what it adds to each kind of gear
const ALLOYS = ['Adaptive Alloy', 'Celestial Alloy', 'Cyclonic Alloy', 'Expansive Alloy', 'Mystic Alloy', 'Prismatic Alloy', 'Protective Alloy', 'Runic Alloy', 'Sovereign Alloy', 'Swift Alloy', "The Runebinder's Alloy", "The Runefather's Alloy", 'Transcendent Alloy'];
const plain = h => h.replace(/<br\s*\/?>/g, '\n').replace(/<[^>]*>/g, '').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/[–—]/g, '-').replace(/[ \t]+/g, ' ').trim();
const alloyRows = html => { const t = html.split('<th>Pre/Suf</th>')[1]?.split('</table>')[0]; if (!t) throw new Error('page layout changed');
  return [...t.matchAll(/<tr><td>(.*?)<\/td><td>(.*?)<\/td><td>(Prefix|Suffix)<\/td>/gs)].map(m => [plain(m[1]), plain(m[2])]); };
// What each Liquid Emotion adds to each colour of jewel, from poe2db's page of them: { name: [[colour, P or S, text], …] }
function emotionRows(html) {
  const out = {};
  for (const [, name, body] of html.matchAll(/height="16" \/>((?:Ancient )?(?:\w+ )?Liquid \w+)<\/a>(.*?)(?=<a class="item_currency|$)/gs)) {
    const l = [...body.matchAll(/<div class="explicitMod">(Ruby|Emerald|Sapphire|Diamond) (Prefix|Suffix):(.*?)<\/div>/gs)].map(m => [m[1], m[2][0], shownText(m[3])]); if (l.length) out[name] ||= l; }
  if (Object.keys(out).length < 20) throw new Error('page layout changed');
  return out;
}
// poe2db adds a hidden stat to a few texts
const shownText = h => plain(h.replace(/<br\s*\/?>\s*<span class="secondary">.*?<\/span>/gs, '')).split('\n').map(l => l.trim()).join('\n');
// Time-Lost jewels: the export leaves out which passives a modifier is for, so that part of the text comes from poe2db
const LEAD = /^(Notable|Small) Passive Skills in Radius also grant /, flat = t => t.toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim(), leadKey = (slot, text) => slot + '|' + flat(text.replace(LEAD, ''));
const modKey = (slot, name, level, groups) => [slot, name, level, [...groups].sort()].join('|');
// one page's modifiers ("normal" or "desecrated"), and their weights, from the list it carries as JSON. A number instead of a text means poe2db doesn't know it.
function pageList(html, name) {
  const from = html.indexOf(`"${name}":[`), at = from + name.length + 3; if (from < 0) return null;
  let end = 0, depth = 0, quoted = false;
  for (let i = at; i < html.length && !end; i++) { const c = html[i];
    if (quoted) { if (c === '\\') i++; else if (c === '"') quoted = false; } else if (c === '"') quoted = true; else if (c === '[') depth++; else if (c === ']' && !--depth) end = i + 1; }
  return JSON.parse(html.slice(at, end));
}
const slotOn = m => m.ModGenerationTypeID == 1 ? 'P' : 'S';
function pageLeads(html) {
  const out = {}; for (const m of [...pageList(html, 'normal') || [], ...pageList(html, 'desecrated') || []]) { const t = shownText(m.str || ''), lead = t.match(LEAD)?.[0]; if (lead) out[leadKey(slotOn(m), t)] = lead; }
  return out;
}
function pageWeights(html) {
  const list = pageList(html, 'normal'); if (!list) throw new Error('page layout changed');
  const out = {};
  for (const m of list) if (/^[12]$/.test(m.ModGenerationTypeID)) out[modKey(slotOn(m), m.Name.replace(/&#0?39;/g, "'"), m.Level, m.ModFamilyList)] = typeof m.DropChance === 'string' ? +m.DropChance || 0 : 0;
  return out;
}
// "+(5-8) to [Strength|Strength]" -> "+# to Strength", one entry per line
const clean = t => String(t || '').replace(/\[([^\]|]*)\|([^\]]*)\]/g, '$2').replace(/\[([^\]]*)\]/g, '$1');
const lines = t => clean(t).replace(/\(-?[\d.]+--?[\d.]+\)/g, '#').split('\n').map(s => s.trim()).filter(Boolean);
// What an ordinary rare can also get: the runes that unlock a kind of modifier on one piece of gear, and the Genesis Tree's caster and minion ones
const UNLOCK = { Helmet: ['berserking'], Gloves: ['marksman', 'decay'], 'Body Armour': ['soul'], Boots: ['chronomancy'], Ring: ['genesis_tree_caster', 'genesis_tree_minion'], Belt: ['genesis_tree_caster', 'genesis_tree_minion'] };
const unlocks = cls => UNLOCK[cls] || (gearFits('Weapon', cls) ? ['destruction'] : []);
// gear rolls 'item' mods, jewels 'misc', flasks and charms 'flask'
const DOMAINS = ['item', 'misc', 'flask'];
// mods, bases: the export's files. weights: { page: pageWeights() }. was: the last list, whose chances are kept for any item class
// with a page missing.
// extra: { essences: [[name, what it does, [[gear, effect], …]], …], alloys: { name: [[gear, effect], …] } }, emotions: emotionRows(), leads: pageLeads() }
function build(mods, bases, weights, was, extra = {}) {
  const affixes = Object.values(mods).filter(m => DOMAINS.includes(m.domain) && ['prefix', 'suffix'].includes(m.generation_type) && !m.is_essence_only);
  // the game's rule: the first spawn weight whose tag the base has decides whether the mod can roll
  const rolls = (m, tags) => { const w = m.spawn_weights.find(s => tags.includes(s.tag)); return !!(w && w.weight > 0); };
  // implicits: every base of the same item class (a ring's line can swap to any ring's implicit)
  const pools = [], seen = new Map(), out = { format: 1, built: new Date().toISOString(), mods: [], pools, weights: [], bases: {}, implicits: {} };
  const ids = new Map(), idOf = k => ids.get(k) ?? (ids.set(k, ids.size), ids.size - 1), index = new Map(); // short numbers for groups and families
  const all = Object.entries(mods), gear = all.filter(([, m]) => ['item', 'misc'].includes(m.domain) && ['prefix', 'suffix'].includes(m.generation_type) && clean(m.text));
  const same = t => clean(t).replace(/[–—]/g, '-').toLowerCase().split('\n').map(l => l.replace(/\s+/g, ' ').trim()).sort().join('\n'), oneLine = t => same(clean(t).replace(/\s*\n\s*/g, ' ')), byText = new Map(); /* an essence's text has no line breaks */ for (const [id, m] of gear) for (const k of new Set([same(m.text), oneLine(m.text)])) byText.set(k, [...(byText.get(k) || []), [id, m]]);
  const desecrated = all.filter(([id, m]) => m.domain === 'desecrated' && ['prefix', 'suffix'].includes(m.generation_type) && clean(m.text) && !/^Unique/.test(id));
  const corrupted = all.filter(([, m]) => m.generation_type === 'corrupted' && ['item', 'misc'].includes(m.domain) && clean(m.text));
  // The modifier an essence or alloy adds: the one with that text. Several have it: the one this base can roll, else one made for crafting. For
  // Perfect and Corrupted Essences and alloys it is the other way round.
  const made = (text, can, how) => { const t = same(text), hit = byText.get(t) || [], side = hit.find(([, m]) => can(m))?.[1].generation_type, own = hit.filter(([id, m]) => /^(Essence|Alloy)/.test(id) && (!side || m.generation_type === side)); let l = how === 'swap' ? own : []; if (!l.length) l = hit.filter(([, m]) => can(m));
    if (!l.length && /increased armour, evasion and energy shield$/.test(t)) l = gear.filter(([, m]) => can(m) && same(m.text).startsWith(t.split(' armour')[0]) && /increased (armour|evasion|energy shield)/.test(same(m.text)) && !m.text.includes('\n'));
    if (!l.length) l = own; if (!l.length) l = hit;
    return l.slice(0, 1).map(x => x[1]); };
  const notable = mods.EssenceGrantedPassive && { ...mods.EssenceGrantedPassive, text: 'Allocates a random Notable Passive Skill' }; // the export has no text for it
  const either = (text, can, how) => { if (/^Allocates a random Notable/.test(text)) return notable ? [notable] : []; const m = /^(.*?)Strength, Dexterity or Intelligence$/.exec(text); // the Infinite: one of the three
    return m ? ['Strength', 'Dexterity', 'Intelligence'].flatMap(a => made(m[1] + a, can, how)) : /Mark of the Abyssal Lord/.test(text) ? gear.filter(([id]) => /^EssenceAbyss(Prefix|Suffix)$/.test(id)).map(x => x[1]) : made(text, can, how); };
  const emotion = ([, slot, text], can) => { const l = (byText.get(same(text.replace(LEAD, ''))) || []).map(x => x[1]).filter(m => m.domain === 'misc' && m.generation_type[0].toUpperCase() === slot); return l.find(can) || l[0]; };
  const late = [], craft = { des: [], other: [], more: [], cor: [], made: {}, tags: [], modTags: [] }; // filled in once the normal modifiers have their numbers
  const leads = { ...Object.fromEntries((was?.mods || []).filter(m => LEAD.test(m[5])).map(m => [leadKey(m[0], m[5]), m[5].match(LEAD)[0]])), ...extra.leads };
  for (const [, slot, text] of Object.values(extra.emotions || {}).flat()) if (LEAD.test(text)) leads[leadKey(slot, text)] = text.match(LEAD)[0];
  // lead: the jewel is a Time-Lost one, whose modifiers work on the passives around it
  const entry = (m, lead) => { if (!index.has(m)) { index.set(m, out.mods.length); const s = m.generation_type[0].toUpperCase(), text = clean(m.text);
    out.mods.push([s, m.groups.map(idOf), idOf([s, m.groups[0], m.type].join()), m.required_level, m.name, (lead && leads[leadKey(s, text)] || '') + text]); } return index.get(m); };
  for (const b of Object.values(bases)) {
    if (!DOMAINS.includes(b.domain) || b.release_state !== 'released' || !b.name || /^\[DNT/.test(b.name) || /^(HiddenItem|FishingRod)$/.test(b.item_class)) continue;
    const lost = /^Time-Lost /.test(b.name), tags = [...b.tags || [], ...((b.implicits || []).includes('ItemCanAlsoRollRingMods') ? ['ring', 'genesis_tree_caster', 'genesis_tree_minion'] : [])]; // Grasping Mail: a ring's, and the Genesis Tree's
    const imp = (b.implicits || []).flatMap(id => { const l = lines(mods[id]?.text); return l.length > 1 ? [...l, l.join('\n')] : l; }), pool = affixes.filter(m => m.domain === b.domain && rolls(m, tags) && clean(m.text));
    if (imp.length) out.implicits[b.item_class] = [...new Set([...(out.implicits[b.item_class] || []), ...imp])].sort();
    if (!imp.length && !pool.length) continue;
    const row = pool.map(m => entry(m, lost)), can = m => m.domain === b.domain && rolls(m, b.tags || []), des = b.domain === 'flask' ? [] : desecrated.filter(([id, m]) => !/^GenesisTree/.test(id) && rolls(m, tags)), cor = corrupted.filter(([, m]) => can(m)), key = JSON.stringify([b.item_class, row, des.map(x => x[0]), cor.map(x => x[0])]);
    if (!seen.has(key)) {
      seen.set(key, pools.length); pools.push(row);
      // the page that knows the most of these modifiers, and lists the fewest others, is this base's
      const keys = pool.map(m => modKey(m.generation_type[0].toUpperCase(), m.name, m.required_level, m.groups));
      const pages = PAGES[b.item_class] || [], old = pages.some(p => !weights[p]) && was?.bases[b.name];
      const [page] = pages.map(p => weights[p]).filter(Boolean).map(w => [w, keys.filter(k => k in w).length * 1000 - Object.keys(w).length]).sort((x, y) => y[1] - x[1])[0] || [{}];
      const alike = m => [m[0], m[3], m[4], m[5]].join('|'), before = new Map(old ? was.pools[old[0]].map((n, i) => [alike(was.mods[n]), was.weights[old[0]][i]]) : []);
      late.push(() => {
        craft.des.push(des.map(x => entry(x[1], lost))); craft.other.push(desecrated.filter(([id, m]) => /^GenesisTree/.test(id) && (/^(Amulet|Ring|Belt)$/.test(b.item_class) || tags.includes('ring')) && rolls(m, [...tags, 'breach_desecration'])).map(x => entry(x[1])));
        // more: for the Swap menu, with the "of Blood" suffixes (domain conquerors)
        craft.more.push(b.domain !== 'item' ? [] : [...new Set(all.filter(([, m]) => ['prefix', 'suffix'].includes(m.generation_type) && clean(m.text) && (m.domain === 'conquerors' ? rolls(m, tags) : m.domain === 'item' && !m.is_essence_only && !pool.includes(m) && unlocks(b.item_class).some(t => m.spawn_weights.some(s => s.tag === t && s.weight > 0) && rolls(m, [...tags, t])))).map(x => entry(x[1])))]);
        craft.cor.push(cor.map(([id, m]) => [clean(m.text), clean(mods[id.replace(/^Corruption/, 'CorruptionUpgrade')]?.text)]));
        const add = (name, how, rows) => { const l = rows.filter(r => gearFits(r[0].replace('Jewellery', 'Ring or Amulet'), b.item_class)).flatMap(r => either(r[1], can, how)); craft.made[name] ||= { how, at: {} }; if (l.length) craft.made[name].at[pools.indexOf(row)] = [...new Set(l)].map(m => entry(m)); };
        for (const [name, what, rows] of extra.essences || []) add(name, /^Upgrades/.test(what) ? 'up' : 'swap', rows);
        for (const [name, rows] of Object.entries(extra.alloys || {})) add(name, 'swap', rows);
        for (const [name, rows] of Object.entries(extra.emotions || {})) { const l = rows.filter(r => b.name === (/^Ancient/.test(name) ? 'Time-Lost ' : '') + r[0]).map(r => emotion(r, can)).filter(Boolean); craft.made[name] ||= { how: 'swap', at: {} }; if (l.length) craft.made[name].at[pools.indexOf(row)] = l.map(m => entry(m, lost)); } });
      out.weights.push(old ? row.map(n => before.get(alike(out.mods[n])) || 0) : keys.map(k => page[k] || 0));
    }
    out.bases[b.name] = [seen.get(key), b.item_class];
  }
  for (const f of late) f();
  for (const n in craft.made) if (!Object.keys(craft.made[n].at).length) delete craft.made[n]; // in the game's data already, but adds nothing yet
  const kinds = [...index.keys()]; craft.tags = [...new Set(kinds.flatMap(m => m.implicit_tags || []))]; craft.modTags = kinds.map(m => (m.implicit_tags || []).map(t => craft.tags.indexOf(t)));
  out.craft = craft; out.small = small(mods, bases);
  return out;
}
// Relics and tablets, for the most a line can be: { base: [[slot, groups, text], …] }
function small(mods, bases) {
  const out = {};
  for (const b of Object.values(bases)) if (['tablet', 'sanctum_relic'].includes(b.domain) && b.release_state === 'released') out[b.name] = Object.values(mods).filter(m => m.domain === b.domain && ['prefix', 'suffix'].includes(m.generation_type) && m.text && m.spawn_weights.find(s => b.tags.includes(s.tag))?.weight > 0)
    .map(m => [m.generation_type[0].toUpperCase(), m.groups, clean(m.text)]);
  return out;
}

// The game's other wordings of each stat the trade site lists ("Always Poison on Hit" for "#% chance to Poison on Hit"), from its stat
// texts: { wording: [[the stat's numbers on the trade site], what the number is multiplied by, 0: the number that always goes with it] }
function wordings(stats) {
  const out = {}, key = t => loose(norm(t.replace(/ \((Local|Global|Charm|Flask|Jewel)\)$/, '').replace(/-#/g, '#')).toLowerCase()), text = v => clean(v.string).replace(/\{\d[^}]*\}/g, '#');
  for (const s of stats) {
    const listed = (s.trade_stats || []).filter(t => !t.id.includes('|')), known = new Set(listed.map(t => key(t.text))), nums = [...new Set(listed.map(t => t.id.split('.')[1]))]; if (!nums.length) continue;
    const minus = v => !!v.index_handlers?.some(h => h.includes('negate')), main = s.English.find(v => known.has(key(text(v)))) || s.English.find(v => !minus(v)), rolled = listed.some(t => t.text.includes('#'));
    for (const v of s.English) {
      const k = key(text(v)); if (!k || known.has(k) || known.has(k.replace('reduced', 'increased').replace('less', 'more'))) continue;
      const c = v.condition?.find(c => c && (c.min ?? c.max) != null) || {}, n = c.min ?? c.max, w = !rolled ? [0, null] : k.includes('#') ? [minus(v) === minus(main) ? 1 : -1] : [0, n == null || c.negated ? null : minus(main) ? -n : n];
      if (!out[k]) out[k] = [nums, ...w]; else if (JSON.stringify(out[k].slice(1)) === JSON.stringify(w)) out[k][0] = [...new Set([...out[k][0], ...nums])]; } }
  return out;
}

const read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const readEssences = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^[\s\S]*?window\.ESSENCES\s*=\s*/, '').replace(/;\s*$/, '')); } catch { return null; } };
const SHIPPED = path.join(__dirname, '..', 'mod-pools.json');
// Downloads everything and builds the list. was: the last one.
async function download(was, log = console.log, essences = readEssences(path.join(__dirname, '..', 'essences.js'))) {
  const get = async (u, ms) => { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(r.status + ' for ' + u); return r; };
  const [mods, bases] = await Promise.all(['mods', 'base_items'].map(async f => (await get(SRC + f + '.json', 90000)).json()));
  let words; try { words = wordings((await Promise.all(['stat', 'tablet_stat', 'map_stat'].map(async f => (await get(`${SRC}stat_translations/${f}_descriptions.json`, 90000)).json()))).flat()); } catch (e) { words = was?.craft?.words; log(`  Wordings: ${e.message}`); }
  const weights = {}, leads = {}, todo = Object.values(PAGES).flat(); let failed = 0;
  // two at a time, to go easy on the site; after five failures it is down, so stop asking
  await Promise.all([1, 2].map(async () => { while (todo.length && failed < 5) { const p = todo.shift(); try { const html = await (await get('https://poe2db.tw/us/' + p, 20000)).text(); weights[p] = pageWeights(html); if (/^Time-Lost/.test(p)) Object.assign(leads, pageLeads(html)); } catch (e) { failed++; log(`  ${p}: ${e.message}`); } } }));
  const alloys = {}, list = [...ALLOYS]; failed = 0; // the last list's alloys are kept when a page is missing
  await Promise.all([1, 2].map(async () => { while (list.length && failed < 3) { const n = list.shift(); try { alloys[n] = alloyRows(await (await get('https://poe2db.tw/us/' + n.replace(/'/g, '').replace(/ /g, '_'), 20000)).text()); } catch (e) { failed++; log(`  ${n}: ${e.message}`); } } }));
  for (const n of ALLOYS) if (!alloys[n]?.length && was?.craft?.alloys?.[n]) alloys[n] = was.craft.alloys[n];
  let emotions; try { emotions = emotionRows(await (await get('https://poe2db.tw/us/Liquid_Emotions', 30000)).text()); } catch (e) { emotions = was?.craft?.emotions; log(`  Liquid Emotions: ${e.message}`); }
  const out = build(mods, bases, weights, was, { essences, alloys, emotions, leads }); Object.assign(out.craft, { alloys, emotions, words }); return out;
}
// The website's copy: rebuilt once a day, and as soon as the game data export changes (a patch). keep: a folder that lasts between
// runs. Whatever goes wrong, the last good copy is published, so this never stops the hourly job.
async function forSite(file, keep, log = console.log) {
  const at = path.join(keep, 'mod-source.json'), last = path.join(keep, 'mod-pools.json'), was = read(at) || {}, shipped = read(SHIPPED);
  let good = read(last); if (!good || !goodPools(good) || good.built < shipped.built) good = shipped;
  try {
    const stamp = (await fetch(SRC + 'mods.json', { method: 'HEAD', headers: UA, signal: AbortSignal.timeout(15000) })).headers.get('last-modified') || was.stamp;
    if (stamp !== was.stamp || !(Date.now() - was.tried < 24 * 3600 * 1000)) {
      const out = await download(good, log, readEssences(path.join(keep, 'cache', 'essences.js')) || undefined);
      fs.writeFileSync(at, JSON.stringify({ stamp, tried: Date.now() }));
      if (!goodPools(out) || out.mods.length < good.mods.length * 0.8) throw new Error(`looks wrong: ${Object.keys(out.bases).length} bases, ${out.mods.length} modifiers`);
      good = out; fs.writeFileSync(last, JSON.stringify(out)); log(`  Modifiers: ${out.mods.length} on ${Object.keys(out.bases).length} bases`);
    }
  } catch (e) { log(`  Modifiers: kept old (${e.message})`); }
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(good));
}
module.exports = { build, small, wordings, alloyRows, emotionRows, pageLeads, readEssences, ALLOYS, pageWeights, modKey, forSite };
if (require.main === module) download(read(SHIPPED)).then(out => {
  if (!goodPools(out)) throw new Error('the result looks wrong, mod-pools.json is unchanged');
  fs.writeFileSync(SHIPPED, JSON.stringify(out)); console.log(`${Object.keys(out.bases).length} bases, ${out.pools.length} pools, ${out.mods.length} modifiers`);
}).catch(e => { console.error(e.message); process.exit(1); });
