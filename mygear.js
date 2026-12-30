// My gear: the items you say you are wearing, kept per character on this PC, and what a new item would change.
// Every item is kept as the text the game copied, so all of it (quality, runes, fractured, rolls) is still there later.
const fs = require('fs');
const path = require('path');
const { writeSafe } = require('./exchange.js');
const pc = require('./pricecheck.js'), { gearFits } = require('./craft.js');

const FILE = path.join(process.env.LOOTSMITH_DATA || __dirname, 'my-gear.json');
const SETS = [1, 2, 3]; // weapon sets; the third is the Master at Arms'
const OFFHAND = /^(Shields|Bucklers|Targes|Tower Shields|Crest Shields|Foci|Quivers)$/;
const TWO = /^(Two Hand|Quarterstaves|Staves|Bows|Crossbows|Talismans|Traps)/, WEAPON = /^(Two Hand|One Hand|Quarterstaves|Staves|Bows|Crossbows|Talismans|Spears|Claws|Daggers|Flails|Wands|Sceptres|Traps)/;
const FIXED = { Helmets: ['helmet'], 'Body Armours': ['body'], Gloves: ['gloves'], Boots: ['boots'], Belts: ['belt'], Amulets: ['amulet'], Rings: ['ring1', 'ring2'], 'Life Flasks': ['life'], 'Mana Flasks': ['mana'], Charms: ['charm1', 'charm2', 'charm3', 'charm4', 'charm5', 'charm6'] };
const SLOTS = [...new Set(Object.values(FIXED).flat()), ...SETS.flatMap(n => ['w' + n, 'o' + n])];
const SLOT_NAMES = { helmet: 'Helmet', body: 'Body armour', gloves: 'Gloves', boots: 'Boots', belt: 'Belt', amulet: 'Amulet', ring1: 'Ring 1', ring2: 'Ring 2', life: 'Life flask', mana: 'Mana flask', charm1: 'Charm 1', charm2: 'Charm 2', charm3: 'Charm 3', charm4: 'Charm 4', charm5: 'Charm 5', charm6: 'Charm 6',
  w1: 'Set I', w2: 'Set II', w3: 'Set III', o1: 'Set I offhand', o2: 'Set II offhand', o3: 'Set III offhand' };
// The boxes an item can go in. Two-handed swords, axes and maces can go in the offhand too (some characters hold two).
function slotsFor(cls) {
  if (FIXED[cls]) return FIXED[cls];
  if (OFFHAND.test(cls)) return SETS.map(n => 'o' + n);
  if (WEAPON.test(cls)) return SETS.flatMap(n => TWO.test(cls) && !/^Two Hand/.test(cls) ? ['w' + n] : ['w' + n, 'o' + n]);
  return [];
}
function read(text) {
  const item = pc.parseItem(text);
  if (!slotsFor(item.cls).length) throw new Error('My gear is for what you wear: weapons, armour, jewellery, flasks and charms.');
  if (item.unid) throw new Error('Identify this item first. Its modifiers aren’t known yet.');
  return item;
}

// ---------- the numbers on an item ----------
const RES = ['Fire', 'Cold', 'Lightning'], ATT = ['Strength', 'Dexterity', 'Intelligence'];
// One line of text as [[key, label, numbers]]: "+12 to all Attributes" counts for each attribute, so totals add up.
function statsOf(text) {
  const nums = (text.match(/[+-]?\d+(?:\.\d+)?/g) || []).map(Number), v = nums.slice(0, 1); let m;
  if ((m = text.match(/^[+-][\d.]+% to (all Elemental|[\w ]+?) Resistances?$/))) {
    const kinds = m[1] === 'all Elemental' ? RES : m[1].split(' and '); if (kinds.every(k => [...RES, 'Chaos'].includes(k))) return kinds.map(k => [k + ' Resistance', k + ' Resistance', v, '%']); }
  if ((m = text.match(/^[+-][\d.]+ to (all Attributes|[\w, ]+)$/))) {
    const kinds = m[1] === 'all Attributes' ? ATT : m[1].split(/ and |, /); if (kinds.every(k => ATT.includes(k))) return kinds.map(k => [k, k, v, '']); }
  if ((m = text.match(/^[+-][\d.]+ to (maximum Life|maximum Mana|Spirit|maximum Energy Shield|maximum Runic Ward|Armour|Evasion Rating)$/))) { const n = m[1].replace(/^maximum /, '').replace(' Rating', ''); return [[n, n === 'Life' || n === 'Mana' ? 'Maximum ' + n : n, v, '']]; }
  const label = text.replace(/[+-]?\d+(?:\.\d+)?/g, '#').replace(/^#%? (?:to )?/, '').replace(/^Adds # to # /, 'Added ');
  // "reduced", "less" and "taken" can be good or bad, so those changes get no colour
  return [[text.replace(/[+-]?\d+(?:\.\d+)?/g, '#').toLowerCase(), label.charAt(0).toUpperCase() + label.slice(1), nums, /^[+-]?[\d.]+%/.test(text) ? '%' : '', /\b(reduced|less|taken|fewer)\b/i.test(text)]];
}
// Lines already counted in the item's own numbers (its DPS or its armour, evasion, energy shield and block)
const isLocal = (item, t) => item.props.aps ? /^(\d+% increased (Physical Damage|Attack Speed|Critical Hit Chance)|Adds \d+ to \d+ \w+ Damage|\+[\d.]+% to Critical Hit Chance)$/i.test(t)
  : (item.props.ar || item.props.ev || item.props.es || item.props.ward) && /^(\+\d+ to maximum|\d+% increased) Runic Ward$|^(\+\d+ to|\d+% increased) (maximum )?(Armour|Evasion( Rating)?|Energy Shield)((,| and|, and) (maximum )?(Armour|Evasion( Rating)?|Energy Shield))*$/i.test(t) && !/^\d+% increased maximum/i.test(t) // "increased maximum Energy Shield" is yours, not the item's
    || item.props.block > 0 && /^\d+% increased Block chance$/i.test(t);
// Catalyst quality: the game copies the bare roll and "40% Increased" beside it, decimals cut off. shortcut: raises every number in the line, look closer if one with "per 10 …" turns up
const boosted = m => !m.incr ? m.text : m.text.replace(/\d+(?:\.(\d+))?/g, (x, d) => { const by = 10 ** (d || '').length; return String(Math.floor(Math.round(x * by) * (100 + m.incr) / 100) / by); });
const r1 = n => Math.round(n * 100) / 100;
function numbers(item) { // Map: key -> { label, nums, unit, plain }
  const p = item.props, out = new Map(), add = ([k, label, nums, unit, plain]) => { const o = out.get(k); if (o) o.nums = o.nums.map((x, i) => r1(x + (nums[i] || 0))); else out.set(k, { label, nums: [...nums], unit, plain: !!plain }); };
  const dps = (p.pdmg + p.edmg + p.cdmg) * (p.aps || 0);
  for (const [k, label, n, unit = ''] of [['dps', 'Damage per second', dps], ['pdps', 'Physical damage per second', p.pdmg * (p.aps || 0)], ['crit', 'Critical hit chance', p.crit, '%'], ['aps', 'Attacks per second', p.aps], ['Armour', 'Armour', p.ar], ['Evasion', 'Evasion', p.ev], ['Energy Shield', 'Energy Shield', p.es], ['Runic Ward', 'Runic Ward', p.ward], ['block', 'Block chance', p.block, '%'], ['Spirit', 'Spirit', p.spirit]])
    if (n > 0) add([k, label, [k === 'dps' || k === 'pdps' ? Math.round(n * 10) / 10 : n], unit]);
  for (const m of item.mods) if (!isLocal(item, m.text) && !(p.spirit && /^(\d+% increased|\+\d+ to) Spirit$/.test(m.text))) statsOf(boosted(m)).forEach(add);
  return out;
}
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const shown = s => !s ? 'none' : !s.nums.length ? 'yes' : s.nums.map(n => n + s.unit).join(' to ');
// What changes if you wear b instead of a: [{ label, a, b, d (text), good: true | false | null }]
function changes(a, b) {
  const A = numbers(a), B = numbers(b), rows = [], ELE = RES.map(r => r + ' Resistance');
  const ele = M => ELE.reduce((n, k) => n + (M.get(k)?.nums[0] || 0), 0), any = ELE.filter(k => A.has(k) || B.has(k));
  if (any.length > 1) for (const M of [A, B]) if (ele(M)) M.set('ele', { label: 'All elemental resistances', nums: [ele(M)], unit: '%', total: true });
  if ([A, B].every(M => !M.has('dps') || M.get('pdps')?.nums[0] === M.get('dps').nums[0])) for (const M of [A, B]) M.delete('pdps'); // physical only: the same number twice
  const order = ['dps', 'pdps', 'aps', 'crit', 'Armour', 'Evasion', 'Energy Shield', 'Runic Ward', 'block', 'Life', 'Mana', 'Spirit', ...ELE, 'ele', 'Chaos Resistance', ...ATT], rank = k => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
  for (const k of [...new Set([...A.keys(), ...B.keys()])].sort((x, y) => rank(x) - rank(y))) {
    const x = A.get(k), y = B.get(k), s = x || y, d = s.nums.length ? r1((y ? mean(y.nums) : 0) - (x ? mean(x.nums) : 0)) : y ? x ? 0 : 1 : -1;
    rows.push({ label: s.label, a: shown(x), b: shown(y), d: !d ? 'same' : !s.nums.length ? (d > 0 ? 'gained' : 'lost') : (d > 0 ? '+' : '−') + Math.abs(d) + s.unit, good: !d || s.plain ? null : d > 0, ...(s.total ? { total: true } : {}) });
  }
  return rows;
}
// Quality and runes can still be added to the new item, so it may end up better than it looks now
function unfinished(a, b) {
  const runes = i => i.mods.some(m => m.type === 'rune'), miss = [b.quality < a.quality && !pc.lockedBy(b) && 'quality', runes(a) && !runes(b) && 'runes'].filter(Boolean);
  return miss.length ? `Yours has ${miss.map(x => x === 'quality' ? a.quality + '% quality' : x).join(' and ')} that this one doesn’t have yet.` : '';
}

// ---------- what sits in the sockets ----------
// The game only writes what the runes add up to, so this finds which ones give exactly that. augs: name -> [[kind of gear, lines]].
// The game's class names as craft.js writes them. "Shields" are the big ones, whichever kind; a Buckler is a class of its own.
const KIND = { Foci: 'Focus', Staves: 'Staff', Quarterstaves: 'Warstaff', Traps: 'TrapTool', Shields: 'TowerShield', 'Tower Shields': 'TowerShield', 'Crest Shields': 'CrestShield', Gloves: 'Gloves', Boots: 'Boots' };
const fits = (kind, cls) => gearFits(kind, KIND[cls] || cls.replace(/s$/, ''));
const add = (sum, lines) => { for (const t of lines) { const k = t.toLowerCase().replace(/[+-]?\d+(?:\.\d+)?/g, '#'), n = (t.match(/[+-]?\d+(?:\.\d+)?/g) || []).map(Number); sum[k] = sum[k] ? sum[k].map((x, i) => r1(x + n[i])) : n; } return sum; };
// shortcut: bonded lines aren't tried, so an item using one shows plain rune sockets
function runesIn(item, augs) { // { names, sure } or null
  const want = add({}, item.mods.filter(m => m.type === 'rune' && !/^Bonded:/.test(m.text)).map(m => m.text)), keys = Object.keys(want); if (!keys.length || !item.sockets) return null;
  const pool = Object.entries(augs).map(([name, a]) => ({ name, lines: a.filter(([k]) => fits(k, item.cls)).flatMap(([, l]) => l) })).filter(p => p.lines.length && Object.keys(add({}, p.lines)).every(k => want[k]));
  const found = [], over = s => keys.some(k => s[k] && s[k].some((x, i) => want[k][i] > 0 && x > want[k][i])); let tries = 0;
  const go = (from, names, sum) => { if (names.length && keys.every(k => String(sum[k]) === String(want[k]))) found.push(names);
    if (names.length < item.sockets) for (let i = from; i < pool.length && ++tries < 50000; i++) { const s = add({ ...sum }, pool[i].lines); if (!over(s)) go(i, [...names, pool[i].name], s); } };
  go(0, [], {});
  const kinds = n => new Set(n).size; found.sort((a, b) => kinds(a) - kinds(b) || b.length - a.length); // several of the same rune is the usual choice
  return found.length ? { names: found[0], sure: found.length === 1 } : null;
}
// One entry for each socket: { name, icon } when the rune is known, else { rune: true } (what's in it isn't known), or { jewel: true }
function socketsOf(item, icon, augs) {
  const r = item.sockets ? runesIn(item, augs) : null, n = item.sockets || 0, ANY = { rune: true };
  return { in: [...Array.from({ length: n }, (_, i) => r && r.names[i] ? { name: r.names[i], icon: icon({ base: r.names[i] }) } : ANY), ...Array.from({ length: item.jewels || 0 }, () => ({ jewel: true }))], sure: !r || r.sure };
}

// ---------- saved items ----------
let data = null, picked = null; // picked: { name, over }: the character you chose by hand, until the game log names another one
function load() {
  if (data) return data;
  let text = null; try { text = fs.readFileSync(FILE, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw new Error('Your saved gear could not be read just now. Try again.'); } // in use by another program: never treat it as empty
  try { const d = JSON.parse(text); if (d && typeof d.chars === 'object' && d.chars && !Array.isArray(d.chars)) data = d; } catch {}
  if (!data) { if (text) try { fs.writeFileSync(FILE + '.bad', text); } catch {} data = { v: 1, chars: {} }; } // unreadable: start again, but keep the old file beside it
  return data;
}
const gearOf = name => { const c = load().chars; return Object.prototype.hasOwnProperty.call(c, name) ? c[name] : {}; };
// What is really worn: a two-handed weapon and an older offhand can't both be (only a bow goes with a quiver, and some characters
// hold a two-hander with something else, so an offhand saved after one stays). Nothing is deleted, so Undo brings both back.
function wornBy(name) {
  const gear = { ...gearOf(name) };
  for (const n of SETS) { const w = gear['w' + n], o = gear['o' + n]; if (!w || !o) continue;
    const a = safe(w.text, i => i.cls), b = safe(o.text, i => i.cls); if (!a || !b || (b === 'Quivers' ? a === 'Bows' : !TWO.test(a))) continue;
    if (o.at <= w.at) { if (!(/^Two Hand/.test(a) && /^Two Hand/.test(b))) delete gear['o' + n]; } else if (b === 'Quivers' || !/^Two Hand/.test(a)) delete gear['w' + n]; }
  return gear;
}
// The character on screen: the one asked for, else the one you picked, else the one the game log names ('' before it names any)
function current(player, ask) {
  const live = player?.name || '';
  if (picked && picked.over !== live) picked = null;
  if (live && load().chars[''] && !Object.prototype.hasOwnProperty.call(load().chars, live)) { data.chars[live] = data.chars['']; delete data.chars['']; writeSafe(FILE, JSON.stringify(data)); } // saved before the log named you
  return ask ?? (picked ? picked.name : live);
}
const pick = (name, player) => { picked = { name, over: player?.name || '' }; };
function save(name, slot, text) {
  if (!SLOTS.includes(slot)) throw new Error('No such box.');
  const chars = load().chars, had = gearOf(name)[slot];
  if (text != null && !slotsFor(read(text).cls).includes(slot)) throw new Error('That item doesn’t go in that box.');
  const gear = { ...gearOf(name) }; if (text == null) delete gear[slot]; else gear[slot] = { text, at: Date.now() };
  const next = { ...data, chars: { ...chars, [name]: gear } }; if (!Object.keys(gear).length) delete next.chars[name];
  writeSafe(FILE, JSON.stringify(next)); data = next; // written first: a full disk leaves what you had
  return had ? had.text : null;
}
// Everything a window needs to draw an item
function view(item, icon, augs = {}) {
  const p = numbers(item), roll = pc.canRoll(item);
  return { name: item.name || item.base, base: item.name && item.name !== item.base ? item.base : '', cls: item.cls, rarity: item.rarity, ilvl: item.ilvl || null, req: item.req || null, quality: item.quality, sockets: socketsOf(item, icon, augs), corrupted: !!item.corrupted, locked: item.twice ? 'Twice Corrupted' : pc.lockedBy(item), fractured: !!item.fractured, two: TWO.test(item.cls),
    props: ['dps', 'pdps', 'aps', 'crit', 'Armour', 'Evasion', 'Energy Shield', 'Runic Ward', 'block', 'Spirit'].filter(k => p.has(k) && (/^[a-z]/.test(k) || item.props[{ Armour: 'ar', Evasion: 'ev', 'Energy Shield': 'es', 'Runic Ward': 'ward', Spirit: 'spirit' }[k]])).map(k => [p.get(k).label, shown(p.get(k))]),
    mods: item.mods.map(m => ({ text: m.text, type: m.type, affix: m.affix, tier: m.tier, range: m.range, incr: m.incr })), icon: icon(item), roll: roll && { own: roll.own, P: { max: roll.P.max }, S: { max: roll.S.max } } };
}
const safe = (text, f) => { try { return f(read(text)); } catch { return null; } };
function state(name, icon, augs) {
  const slots = {}, gear = wornBy(name);
  for (const [k, g] of Object.entries(gear)) { const v = SLOTS.includes(k) && safe(g.text, i => view(i, icon, augs)); if (v) slots[k] = { ...v, at: g.at, text: g.text }; } // text: for the gear check
  // what is written on your gear, added up, once for each weapon set
  const WANT = ['Life', 'Mana', 'Energy Shield', 'Runic Ward', 'Armour', 'Evasion', 'Spirit', ...RES.map(r => r + ' Resistance'), 'Chaos Resistance', ...ATT, '#% increased movement speed'];
  const totals = SETS.map(n => { const sum = {};
    for (const k of Object.keys(slots)) { if (/^(life|mana|charm)/.test(k) || (/^[wo]\d$/.test(k) && k[1] !== String(n))) continue;
      for (const [key, s] of numbers(read(gear[k].text))) if (WANT.includes(key)) (sum[key] = sum[key] || { label: s.label, unit: s.unit, n: 0 }).n += s.nums[0]; }
    return WANT.filter(k => sum[k]).map(k => [sum[k].label, r1(sum[k].n) + sum[k].unit]); });
  return { slots, totals };
}
// A new item against each one of its kind you have saved
function compare(name, text) {
  const item = read(text), off = OFFHAND.test(item.cls), gear = wornBy(name);
  return slotsFor(item.cls).filter(s => gear[s]).map(s => safe(gear[s].text, old => {
    if (/^[wo]\d$/.test(s) && OFFHAND.test(old.cls) !== off) return null; // a sword isn't compared with a shield
    const roll = pc.canRoll(old);
    return { id: s, slot: SLOT_NAMES[s], name: old.name || old.base, same: gear[s].text.trim() === text.trim(), rows: changes(old, item), note: unfinished(old, item), roll: roll && { own: roll.own, P: { max: roll.P.max }, S: { max: roll.S.max } } };
  })).filter(Boolean);
}
module.exports = { slotsFor, read, numbers, view, state, compare, save, current, pick, names: () => Object.keys(load().chars), reset: () => { data = picked = null; } };
