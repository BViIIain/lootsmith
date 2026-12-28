// The crafting simulator's rules: what each crafting currency and omen does to an item, with the game's own modifier list and chances
// (mod-pools.json). Used by the page (window.Craft), by tools/build-mod-pools.js and by test.js. Nothing here touches the game.
// An item: { base, cls, ilvl, rarity, implicits, mods, extra: { P, S }, enchants, sockets, quality, locked, seed }. A modifier: { n, text,
// slot?, fixed (fractured), crafted, des (desecrated), hidden (not revealed yet), mark: { min } (a Forgemark, until it is reforged) }. n is its place in the list, null when it isn't there.
(function (root) {
  const RANGE = /\((-?[\d.]+)-(-?[\d.]+)\)/g;
  // ---- which gear a text like "Two Handed Melee Weapon, Trap or Crossbow" means
  const ONE = ['One Hand Axe', 'One Hand Mace', 'One Hand Sword', 'Spear', 'Flail', 'Dagger', 'Claw'], TWO = ['Two Hand Axe', 'Two Hand Mace', 'Two Hand Sword', 'Warstaff', 'Talisman'];
  const SHIELDS = ['TowerShield', 'CrestShield', 'Targe'], ARMOUR = ['Body Armour', 'Helmet', 'Gloves', 'Boots', 'Focus', 'Buckler', ...SHIELDS], MARTIAL = [...ONE, ...TWO, 'Bow', 'Crossbow', 'TrapTool'], CASTER = ['Wand', 'Staff', 'Sceptre'], JEWELLERY = ['Ring', 'Amulet', 'Belt'];
  const GEAR = { armour: ARMOUR, shield: [...SHIELDS, 'Buckler'], 'other shield': SHIELDS, 'parrying shield': ['Buckler'], 'tower shield': ['TowerShield'], 'crest shield': ['CrestShield'], 'one handed melee weapon': ONE, 'two handed melee weapon': TWO,
    'melee weapon': [...ONE, ...TWO], 'ranged weapon': ['Bow', 'Crossbow', 'TrapTool'], 'martial weapon': MARTIAL, weapon: [...MARTIAL, ...CASTER], 'caster weapon': CASTER, jewellery: JEWELLERY, sword: ['One Hand Sword', 'Two Hand Sword'], mace: ['One Hand Mace', 'Two Hand Mace'], trap: ['TrapTool'],
    foci: ['Focus'], stave: ['Staff'], quarterstaff: ['Warstaff'], quarterstave: ['Warstaff'], glove: ['Gloves'], boot: ['Boots'], equipment: [...ARMOUR, ...MARTIAL, ...CASTER, ...JEWELLERY, 'Quiver'] };
  GEAR['all equipment'] = GEAR.equipment;
  const gearFits = (gear, cls) => gear.toLowerCase().split(/, | or /).some(t => { const one = t.trim().replace(/s$/, ''); return (GEAR[one] || []).includes(cls) || one === cls.toLowerCase().replace(/s$/, ''); });

  // ---- the currencies
  // min: Greater and Perfect orbs skip modifiers below this level
  const ORBS = [['Orb of Transmutation', 'trans', [0, 44, 70]], ['Orb of Augmentation', 'aug', [0, 44, 70]], ['Regal Orb', 'regal', [0, 35, 50]], ['Orb of Alchemy', 'alch'], ['Exalted Orb', 'exalt', [0, 35, 50]], ['Chaos Orb', 'chaos', [0, 35, 50]],
    ['Orb of Annulment', 'annul'], ['Divine Orb', 'divine'], ['Fracturing Orb', 'fracture'], ['Vaal Orb', 'vaal'], ["Hinekora's Lock", 'lock'], ["Artificer's Orb", 'socket'], ["Architect's Orb", 'architect']];
  const TOOLS = {};
  for (const [name, op, min] of ORBS) (min || [0]).forEach((m, i) => { TOOLS[['', 'Greater ', 'Perfect '][i] + name] = { op, min: m }; });
  for (const [name, gear, word] of [["Kopec's", 'Armour', 'armour'], ["Kamasa's", 'Jewellery', 'jewellery'], ["Yaomac's", 'Weapon or Quiver', 'weapons and quivers'], ["Yugul's", 'Jewel', 'jewels']]) TOOLS[name + ' Orb of Sacrifice'] = { op: 'sacrifice', gear, word };
  for (const [part, gear, word] of [['Rib', 'Armour', 'armour'], ['Jawbone', 'Weapon or Quiver', 'weapons and quivers'], ['Collarbone', 'Jewellery', 'jewellery'], ['Cranium', 'Jewel', 'jewels']])
    for (const [age, x] of [['Gnawed', { most: 64 }], ['Preserved', {}], ['Ancient', { min: 40 }], ['Altered', { other: true }]]) if (part === 'Cranium' ? age === 'Preserved' : part === 'Collarbone' || age !== 'Altered') TOOLS[age + ' ' + part] = { op: 'bone', min: 0, gear, word, ...x };
  for (const [who, tag] of [['Adaptive', 'attribute'], ['Carapace', 'defences'], ["Esh's", 'lightning'], ['Flesh', 'life'], ['Necrotic', 'minion'], ['Reaver', 'attack'], ["Chayula's", 'chaos'], ['Neural', 'mana'], ['Skittering', 'speed'], ['Sibilant', 'caster'], ["Uul-Netol's", 'physical'], ["Xoph's", 'fire'], ["Tul's", 'cold']]) {
    TOOLS[who + ' Catalyst'] = { op: 'quality', tag, gear: 'Ring or Amulet', word: 'rings and amulets' }; TOOLS['Refined ' + who + ' Catalyst'] = { op: 'quality', tag, gear: 'Jewel', word: 'jewels' }; }
  TOOLS["Armourer's Scrap"] = { op: 'quality', gear: 'Armour', word: 'armour' }; TOOLS["Blacksmith's Whetstone"] = { op: 'quality', gear: 'Martial Weapon', word: 'martial weapons' }; TOOLS["Arcanist's Etcher"] = { op: 'quality', gear: 'Caster Weapon', word: 'wands, staves and sceptres' };
  TOOLS["Glassblower's Bauble"] = { op: 'quality', gear: 'LifeFlask or ManaFlask', word: 'life and mana flasks' };
  for (const [who, gear, word] of [["Armourer's", 'Armour', 'armour'], ["Blacksmith's", 'Martial Weapon', 'martial weapons'], ["Arcanist's", 'Caster Weapon', 'wands, staves and sceptres'], ['Catalysing', 'Ring or Amulet', 'rings and amulets']]) TOOLS[`Vaal ${who} Infuser`] = { op: 'infuse', gear, word };
  for (const [name, to] of [['Blazing', 'Fire'], ['Chilling', 'Cold'], ['Crackling', 'Lightning'], ['Void', 'Chaos']]) TOOLS[name + ' Flux'] = { op: 'flux', to };
  // Forgemarks: the normal, Greater and Perfect material for each kind of gear
  for (const [names, gear, word] of [[['Crimson Iron', 'Sanguine Iron', 'Sovereign Iron'], 'Weapon or Quiver', 'weapons and quivers'], [['Scarlet Hide', 'Incurable Hide', 'Undying Hide'], 'Armour or Belt', 'armour and belts'], [['Vermilion Gold', 'Auric Gold', 'Eternal Gold'], 'Amulet or Ring', 'amulets and rings'], [['Raw Bloodstone'], 'Jewel', 'jewels']])
    names.forEach((name, i) => { TOOLS[name] = { op: 'mark', min: [0, 35, 50][i], gear, word, mark: ['', 'Greater ', 'Perfect '][i] + 'Forgemark', ...(names.length > 1 && !i ? { most: 64 } : {}) }; });
  // what the game doesn't tell, said next to the chances
  const NOTES = { mark: 'The chances at the Reforging Bench aren’t published, so the simulator uses the normal ones for this item. That a prefix stays a prefix, and a suffix a suffix, comes from a player guide, not from the game.', infuse: 'How often it corrupts isn’t published. The simulator flips a coin.' };
  // omens: which currency each one changes, and how
  const OMENS = {}; for (const [end, on] of [['Exaltation', 'exalt'], ['Erasure', 'chaos'], ['Annulment', 'annul'], ['Crystallisation', 'swap'], ['Necromancy', 'bone']]) { OMENS['Omen of Sinistral ' + end] = { on, side: 'P' }; OMENS['Omen of Dextral ' + end] = { on, side: 'S' }; }
  Object.assign(OMENS, { 'Omen of Greater Exaltation': { on: 'exalt', two: true }, 'Omen of Catalysing Exaltation': { on: 'exalt', boost: true }, 'Omen of Whittling': { on: 'chaos', low: true }, 'Omen of Light': { on: 'annul', des: true },
    'Omen of the Sovereign': { on: 'bone', lich: 'Ulaman' }, 'Omen of the Liege': { on: 'bone', lich: 'Amanamu' }, 'Omen of the Blackblooded': { on: 'bone', lich: 'Kurgal' }, 'Omen of Putrefaction': { on: 'bone', all: true }, 'Omen of Abyssal Echoes': { on: 'reveal' },
    'Omen of the Blessed': { on: 'divine', implicit: true }, 'Omen of Sanctification': { on: 'divine', holy: true } });
  // what a name does: { op, … }, or null when it isn't a crafting currency we know
  function tool(p, name) {
    if (TOOLS[name]) return TOOLS[name];
    const made = p.craft?.made[name]; if (made) return { op: /Liquid /.test(name) ? 'emotion' : made.how, at: made.at }; // Liquid Emotions work like the others, but no omen changes them
    const aug = p.info?.[name]?.aug; return aug ? { op: 'augment', aug } : null;
  }
  // the omens that are on and change this currency, together: { side, two, … , names }
  const effect = (op, omens) => { const names = [...omens || []].filter(o => OMENS[o]?.on === op); return Object.assign({}, ...names.map(o => OMENS[o]), { names }); };

  // ---- the item
  const small = item => /Flask/.test(item.cls); // flasks and charms can't be Rare
  const jewel = item => /Jewel/.test(item.cls);
  const most = (item, s) => item.rarity === 'Normal' ? 0 : item.rarity === 'Magic' ? 1 : (jewel(item) ? 2 : 3) + (item.extra?.[s] || 0);
  const slotOf = (p, m) => m.slot || p.mods[m.n][0];
  const free = (p, item, s) => Math.max(0, most(item, s) - item.mods.filter(m => slotOf(p, m) === s).length);
  const socketsMost = item => gearFits('Armour', item.cls) || gearFits('Weapon', item.cls) ? (['Body Armour', 'Staff', ...TWO, ...GEAR['ranged weapon']].includes(item.cls) ? 2 : 1) : 0;
  const qualityMost = (p, item) => Math.min(50, Math.max({ 'Breach Ring': 40, 'Refined Breach Ring': 45 }[item.base] || 20, ...(item.sockets || []).map(s => +/Maximum Quality is (\d+)%/i.exec(s?.text)?.[1] || 0)) + (item.mods.some(m => /to Maximum Quality$/i.test(m.text)) ? 20 : 0));
  // "+1 Suffix Modifier allowed" and the like, from a base's own line, a jewel's modifier or a rune. by: -1 when it goes again
  function allow(item, text, by = 1) { const extra = { P: item.extra?.P || 0, S: item.extra?.S || 0 }, l = [...text.matchAll(/([+-]\d) (Prefix|Suffix) Modifiers? allowed/g)]; for (const m of l) extra[m[2][0]] += by * m[1]; return l.length ? { ...item, extra } : item; }

  // One roll inside every range of a text: "+(5-8) to Strength" -> "+7 to Strength"
  const roll = (text, rnd) => text.replace(RANGE, (all, a, b) => { const d = Math.max(...[a, b].map(x => (x.split('.')[1] || '').length)), k = 10 ** d, lo = Math.round(a * k), hi = Math.round(b * k);
    return String((Math.min(lo, hi) + Math.floor(rnd() * (Math.abs(hi - lo) + 1))) / k); });
  const ranges = text => [...text.matchAll(RANGE)].map(m => m[1] + '-' + m[2]).join(', ');
  const tagged = (p, m, tag) => !!tag && m.n != null && (p.craft?.modTags[m.n] || []).includes(p.craft.tags.indexOf(tag));
  const scale = x => 10 ** (x.split('.')[1] || '').length; // 10 for "0.6": its decimals are kept, and whole numbers don't drift
  // A modifier as the item shows it: catalyst quality raises the ones of its kind. shortcut: implicits aren't raised, the list has no kinds for them.
  const shown = (p, item, m) => tagged(p, m, item.quality?.tag) ? m.text.replace(/\d+(\.\d+)?/g, x => { const k = scale(x); return String(Math.floor(Math.round(x * k) * (100 + item.quality.pct) / 100) / k); }) : m.text;
  const seeded = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const pick = (l, rnd) => l[Math.floor(rnd() * l.length)];
  const here = (p, item) => p.bases[item.base]?.[0];

  // What the next modifier can be: { list: [[n, weight]], guess, rough }. A modifier whose weight isn't known counts as average. Where more than
  // 15% of all this item level allows aren't known, every one counts the same and the chances are a guess, unless only one side is open and that
  // side is known. It isn't decided by what is left in the list: known weights must not be dropped halfway through a craft. rough: known weights, but over 15% of this list is an average.
  function options(p, item, min = 0, o = {}) {
    const i = here(p, item), pool = p.pools[i] || [], w = p.weights[i] || [];
    const taken = new Set(item.mods.flatMap(m => m.n == null ? [] : p.mods[m.n][1])), room = { P: o.side !== 'S' && free(p, item, 'P'), S: o.side !== 'P' && free(p, item, 'S') };
    const top = new Map(); // the best tier the item level allows is never skipped, however low its level is
    for (const n of pool) { const m = p.mods[n]; if (m[3] <= item.ilvl && !(top.get(m[2]) >= m[3])) top.set(m[2], m[3]); }
    const all = { P: 0, S: 0 }, sure = { P: 0, S: 0 }, list = []; pool.forEach((n, i) => { const m = p.mods[n]; if (m[3] <= item.ilvl) { all[m[0]]++; if (w[i]) sure[m[0]]++; }
      if (room[m[0]] && m[3] <= item.ilvl && (m[3] >= min || m[3] === top.get(m[2])) && !m[1].some(g => taken.has(g))) list.push([n, w[i] || 0]); });
    const known = list.filter(x => x[1]), dark = (a, k) => a - k > a * 0.15, guess = dark(all.P + all.S, sure.P + sure.S) && !['P', 'S'].some(s => all[s] && !room[s === 'P' ? 'S' : 'P'] && !dark(all[s], sure[s])), rough = !guess && list.length - known.length > list.length * 0.15, mean = known.length ? known.reduce((a, x) => a + x[1], 0) / known.length : 1;
    const q = o.boost && item.quality, more = !q ? 1 : q.pct < 20 ? 1 + q.pct / 5 : 2.5 + q.pct / 8; // tested by players: 5 times as likely at 20% quality, 7.5 times at 40%
    return { list: list.map(([n, x]) => [n, (guess ? 1 : x || mean) * (q && tagged(p, { n }, q.tag) ? more : 1)]), guess, rough };
  }
  function draw(list, rnd) { let r = rnd() * list.reduce((a, x) => a + x[1], 0); for (const [n, w] of list) if ((r -= w) < 0) return n; return list.length ? list[list.length - 1][0] : null; }
  const marked = (p, m) => /Mark of the Abyssal Lord/.test(m.text);
  // the modifiers a currency could take off, with its omens
  function loose(p, item, o = {}) {
    let l = item.mods.filter(m => !m.fixed && (!o.side || slotOf(p, m) === o.side) && (!o.des || m.des));
    if (o.low) { const lv = m => m.hidden ? 1 : m.n == null ? Infinity : p.mods[m.n][3], low = Math.min(...l.map(lv)); l = l.filter(m => lv(m) === low); }
    return l;
  }
  const as = (item, rarity, mods = item.mods) => ({ ...item, rarity, mods });
  const without = (item, m) => allow({ ...item, mods: item.mods.filter(x => x !== m) }, m.text, -1);
  // For a Perfect Essence, Corrupted Essence or Alloy: [the modifier that goes, what can then come], one entry for each that leaves room
  const swaps = (p, item, t, o) => loose(p, item, o).map(m => { const left = without(item, m), taken = new Set(left.mods.flatMap(x => x.n == null ? [] : p.mods[x.n][1])); return [m, (t.at[here(p, item)] || []).filter(n => free(p, left, p.mods[n][0]) && !p.mods[n][1].some(g => taken.has(g)))]; }).filter(x => x[1].length);
  // For any other Essence: what it can add to this item once it is Rare
  const ups = (p, item, t) => { const taken = new Set(item.mods.flatMap(m => m.n == null ? [] : p.mods[m.n][1])); return (t.at[here(p, item)] || []).filter(n => free(p, as(item, 'Rare'), p.mods[n][0]) && !p.mods[n][1].some(g => taken.has(g))); };
  const exclusive = (p, item, slot, x = {}) => [...(p.craft.des[here(p, item)] || []), ...(x.other ? p.craft.other[here(p, item)] || [] : [])].filter(n => p.mods[n][0] === slot && p.mods[n][3] <= item.ilvl && (!x.lich || p.mods[n][4].includes(x.lich)));
  // Where a bone can put its modifier: [[the modifier that goes or null, the slot], …]
  function boneWays(p, item, o) {
    const has = new Set(item.mods.flatMap(m => m.n == null ? [] : p.mods[m.n][1])), fits = s => (!o.side || o.side === s) && (!o.lich || exclusive(p, item, s, o).some(n => !p.mods[n][1].some(g => has.has(g)))), // a lich omen must have something left to offer
      mark = item.mods.find(m => marked(p, m));
    if (mark) return fits(slotOf(p, mark)) ? [[mark, slotOf(p, mark)]] : [];
    const open = ['P', 'S'].filter(s => fits(s) && free(p, item, s)); if (open.length) return open.map(s => [null, s]);
    return loose(p, item).filter(m => fits(slotOf(p, m))).map(m => [m, slotOf(p, m)]);
  }

  // Fluxes: what a resistance modifier's text turns into, or null. Chaos has fewer tiers, so several of the others share one.
  const CHAOS = { 6: '4-7', 11: '8-11', 16: '12-15', 21: '16-19', 26: '16-19', 31: '20-23', 36: '20-23', 41: '24-27' };
  function turned(text, to) {
    const m = /^((?:Notable|Small) Passive Skills in Radius also grant )?\+(?:\((\d+)-\d+\)|\d+)% to (Maximum )?(Fire|Cold|Lightning) (Resistance|and Chaos Resistances)$/.exec(text); if (!m || m[4] === to) return null;
    if (to !== 'Chaos' || m[3]) return text.replace(m[4], to);
    const r = m[5] !== 'Resistance' ? '24-27' : m[1] ? '4-5' : CHAOS[m[2]]; return r ? `${m[1] || ''}+(${r})% to Chaos Resistance` : null;
  }
  // [[the modifier it could change, what it becomes], …]. any: also the ones that would give the item two of a kind
  const fluxes = (p, item, to, any) => item.mods.filter(m => !m.fixed && m.n != null).map(m => { const text = turned(p.mods[m.n][5], to), i = here(p, item), taken = new Set(item.mods.flatMap(x => x === m || x.n == null ? [] : p.mods[x.n][1]));
    return [m, text && [...p.pools[i], ...p.craft.des[i], ...p.mods.keys()].find(n => p.mods[n][0] === p.mods[m.n][0] && p.mods[n][5] === text && (any || !p.mods[n][1].some(g => taken.has(g))))]; }).filter(x => x[1] != null);
  // Forgemarks: which modifiers can be marked, by their place in item.mods
  const markable = item => item.mods.map((m, i) => i).filter(i => !item.mods[i].fixed && !item.mods[i].mark && !item.mods[i].hidden);
  // Runes and other augments: the socket this one goes in (a number), or why it can't. Some are there for good, and some are limited.
  const bound = (p, s) => { const i = p.info?.[s.name]; return /cannot be retrieved or replaced/.test(i?.desc) || /Aldur.s Legacy/.test(i?.limit) || s.name === 'Legacy of Kingsguard'; };
  function socketFor(p, item, name) {
    const l = item.sockets || [], empty = l.indexOf(null), limit = p.info[name].limit, same = s => s && (s.name === name || /\D/.test(limit) && p.info[s.name]?.limit === limit);
    const room = empty >= 0 ? [empty] : l.map((s, i) => i).filter(i => !bound(p, l[i])).reverse(); if (!room.length) return 'What’s in its sockets can’t be replaced';
    return room.find(i => !limit || l.filter((s, k) => k !== i && same(s)).length < parseInt(limit)) ?? `Limited to ${limit}, and it already has one`;
  }

  // Why a currency can't be used on this item now, or ''
  function blocked(p, item, name, omens) {
    const t = tool(p, name), r = item.rarity; if (!t) return 'The simulator doesn’t know this one yet';
    const o = effect(t.op, omens), full = () => options(p, item, t.min, o).list.length ? '' : o.side ? `No free ${o.side === 'P' ? 'prefix' : 'suffix'}` : 'No free slot left';
    if (item.gone) return 'The item was destroyed';
    if (item.locked && !(item.locked === 'Corrupted' && ['architect', 'sacrifice', 'augment'].includes(t.op))) return item.locked + ' items can’t be changed';
    if (item.mods.some(m => m.mark) && t.op !== 'mark') return 'Reforge its Forgemarks first'; // shortcut: whether the game allows it isn't known, change this when it is
    if (t.gear && !gearFits(t.gear, item.cls) && !(t.op === 'quality' && t.tag && t.gear === 'Ring or Amulet' && /Grasping Mail$/.test(item.base))) return 'Only for ' + t.word;
    if (t.min && t.op !== 'bone' && item.ilvl < t.min) return `Needs item level ${t.min} or higher`;
    switch (t.op) {
      case 'trans': return r === 'Normal' ? '' : 'Only on a Normal item';
      case 'aug': return r === 'Magic' ? full() : 'Only on a Magic item';
      case 'regal': return small(item) ? 'This can’t be Rare' : r === 'Magic' ? '' : 'Only on a Magic item';
      case 'alch': return small(item) ? 'This can’t be Rare' : r === 'Rare' ? 'Only on Normal or Magic' : '';
      case 'exalt': return r !== 'Rare' ? 'Only on a Rare item' : o.boost && !item.quality?.tag ? 'The omen needs catalyst quality' : full();
      case 'chaos': return r !== 'Rare' ? 'Only on a Rare item' : loose(p, item, o).length ? '' : 'Nothing to swap';
      case 'annul': return loose(p, item, o).length ? '' : o.des ? 'No desecrated modifier' : 'Nothing to remove';
      case 'divine': return o.holy ? (r === 'Rare' ? '' : 'The omen needs a Rare item') : (!o.implicit && item.mods.some(m => !m.fixed && m.n != null && ranges(p.mods[m.n][5]))) || (item.implicits || []).some(i => i.from) ? '' : 'No numbers to reroll';
      case 'up': { const l = t.at[here(p, item)] || []; if (!l.length) return 'Not for this kind of item'; if (r !== 'Magic') return 'Only on a Magic item'; const taken = new Set(item.mods.flatMap(m => m.n == null ? [] : p.mods[m.n][1])); return ups(p, item, t).length ? '' : l.some(n => !p.mods[n][1].some(g => taken.has(g))) ? 'No room for its modifier' : 'It already has this kind'; }
      case 'swap': case 'emotion': return !(t.at[here(p, item)] || []).length ? 'Not for this kind of item' : r !== 'Rare' ? 'Only on a Rare item' : item.mods.filter(m => m.crafted).length > (item.sockets || []).some(s => /additional Crafted Modifier/.test(s?.text)) ? 'It already has a crafted modifier' : name === 'Essence of the Abyss' && item.mods.some(m => m.des) ? 'It has a desecrated modifier' : swaps(p, item, t, o).length ? '' : 'No room for its modifier';
      case 'bone': return r !== 'Rare' ? 'Only on a Rare item' : t.most && item.ilvl > t.most ? `Only up to item level ${t.most}` : item.mods.some(m => m.des) ? 'It already has a desecrated modifier' : o.lich && (t.other || t.gear === 'Armour' || t.gear === 'Jewel') ? 'Not with this omen' : o.lich && item.ilvl < 65 ? 'Needs item level 65 or higher' : o.all || boneWays(p, item, o).length ? '' : 'No room for it';
      case 'fracture': return r !== 'Rare' ? 'Only on a Rare item' : item.mods.some(m => m.fixed) ? 'It already has a fractured modifier' : item.mods.filter(m => !m.des).length >= 4 ? '' : 'Needs 4 modifiers that aren’t desecrated';
      case 'mark': return r !== 'Rare' ? 'Only on a Rare item' : t.most && item.ilvl > t.most ? `Only up to item level ${t.most}` : item.mods.some(m => m.fixed) ? 'It already has a fractured modifier' : item.mods.some(m => m.hidden) ? 'Reveal its hidden modifier first' : markable(item).length ? '' : 'Nothing left to mark';
      case 'flux': return r !== 'Magic' && r !== 'Rare' ? 'Only on a Magic or Rare item' : fluxes(p, item, t.to).length ? '' : fluxes(p, item, t.to, true).length ? `It already has ${t.to} Resistance` : 'It has no resistance this can change';
      case 'infuse': { const cap = qualityMost(p, item), pct = item.quality?.pct || 0; return pct < cap ? `Needs ${cap}% quality first` : pct >= Math.min(50, cap + 10) ? 'The quality can’t go any higher' : ''; }
      case 'lock': return item.seed != null ? 'It already foresees' : '';
      case 'socket': return !socketsMost(item) ? 'This can’t have sockets' : (item.sockets || []).length < socketsMost(item) ? '' : 'It has all its sockets';
      case 'quality': return item.quality?.pct >= qualityMost(p, item) && item.quality.tag === t.tag ? 'Already at full quality' : '';
      case 'augment': { const l = t.aug.filter(a => gearFits(a[0], item.cls)).flatMap(a => a[1]), at = (item.sockets || []).length && socketFor(p, item, name);
        return !(item.sockets || []).length ? 'Needs a socket' : !l.length ? 'Not for this kind of item' : l.some(x => /^When socketed into a Unique/.test(x)) ? 'Only for Kalguuran or Ezomyte Uniques' : l.some(x => /^(Transforms all|When socketed, transforms|Can roll|Destroys all|Upgrades a socketed)/.test(x)) ? 'The simulator can’t show what this one does yet' : typeof at === 'string' ? at : ''; }
      case 'architect': return item.locked !== 'Corrupted' ? 'Only on a Corrupted item' : item.twice ? 'Already corrupted twice' : !(p.craft.cor[here(p, item)] || []).length ? 'Not for this kind of item' : '';
      case 'sacrifice': return item.locked !== 'Corrupted' || r !== 'Rare' ? 'Only on a Corrupted Rare item' : !(item.enchants || []).some(e => e.up) ? 'Needs a corruption enchantment' : loose(p, item).length ? '' : 'Nothing to remove';
      default: return '';
    }
  }

  // Uses a currency: { item, added: [mods], removed: [mods], note, omens: [the ones used up] }. The item given is left as it was.
  // at: for a Forgemark, the place in item.mods of the modifier the player picked (one of markable).
  function use(p, item, name, omens, random = Math.random, at = -1) {
    const why = blocked(p, item, name, omens); if (why) throw new Error(why);
    const t = tool(p, name), o = effect(t.op, omens), added = [], removed = []; let note = '', out;
    // Hinekora's Lock: the result is already decided, a different one for each currency
    const rnd = item.seed == null ? random : seeded([...name, ...o.names.join()].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), item.seed));
    const put = (it, n, x = {}) => { const m = { n, text: roll(p.mods[n][5], rnd), ...x }; added.push(m); return { ...it, mods: [...it.mods, m] }; };
    const add = (it, oo = o) => { const n = draw(options(p, it, t.min, oo).list, rnd); return n == null ? it : put(it, n); };
    const drop = (it, m) => { removed.push(m); return without(it, m); };
    const enchant = it => { const have = new Set((it.enchants || []).map(e => e.from)), l = (p.craft.cor[here(p, it)] || []).filter(c => !have.has(c[0])); if (!l.length) return it; const [from, up] = pick(l, rnd), e = { text: roll(from, rnd), from, ...(up ? { up } : {}) }; added.push(e); return { ...it, enchants: [...it.enchants || [], e] }; };
    switch (t.op) {
      case 'trans': out = add(as(item, 'Magic')); break;
      case 'regal': out = add(as(item, 'Rare')); break;
      case 'aug': out = add(item); break;
      case 'exalt': out = add(item); if (o.two) out = add(out); if (o.boost) out = { ...out, quality: null }; break;
      case 'alch': out = as(item, 'Rare', item.mods.filter(m => m.fixed)); removed.push(...loose(p, item)); while (out.mods.length < 4) { const next = add(out); if (next === out) break; out = next; } break;
      case 'chaos': out = add(drop(item, pick(loose(p, item, o), rnd)), {}); break;
      case 'annul': out = drop(item, pick(loose(p, item, o), rnd)); break;
      case 'divine':
        if (o.holy) { const x = s => s.replace(/\d+(\.\d+)?/g, v => { const k = scale(v); return String(Math.ceil(Math.round(v * k) * (78 + Math.floor(rnd() * 45)) / 100) / k); }); out = { ...item, locked: 'Sanctified', mods: item.mods.map(m => m.hidden ? m : { ...m, text: x(m.text) }) }; note = 'Sanctified: every number changed by up to 22%'; break; }
        out = { ...item, implicits: (item.implicits || []).map(i => i.from ? { ...i, text: roll(i.from, rnd) } : i), mods: o.implicit ? item.mods : item.mods.map(m => m.fixed || m.n == null ? m : { ...m, text: roll(p.mods[m.n][5], rnd) }) }; note = 'New numbers'; break;
      case 'up': out = put(as(item, 'Rare'), pick(ups(p, item, t), rnd), { crafted: true }); break;
      case 'swap': case 'emotion': { const [m, l] = pick(swaps(p, item, t, o), rnd); out = put(drop(item, m), pick(l, rnd), { crafted: true, ...(/^Essence of the Breach$|Potent Liquid Contempt$/.test(name) ? { fixed: true } : {}) }); out = allow(out, added[0].text); break; }
      case 'bone': {
        const hide = (it, slot, x) => { const m = { n: null, slot, text: 'Unrevealed desecrated modifier', des: true, hidden: x }; added.push(m); return { ...it, mods: [...it.mods, m] }; };
        if (o.all) { out = as(item, 'Rare', item.mods.filter(m => m.fixed)); removed.push(...loose(p, item)); for (const s of ['P', 'S']) for (let k = free(p, out, s); k > 0; k--) out = hide(out, s, { min: 0, plain: true }); out = { ...out, locked: 'Corrupted' }; break; }
        const [m, slot] = pick(boneWays(p, item, o), rnd), mark = m && marked(p, m); out = hide(m ? drop(item, m) : item, slot, { min: Math.max(t.min, mark ? Math.floor(item.ilvl * 0.4) : 0), ...(o.lich ? { lich: o.lich } : {}), ...(t.other ? { other: true } : {}) }); break; }
      case 'fracture': { const m = pick(item.mods.filter(x => !x.des), rnd); out = { ...item, mods: item.mods.map(x => x === m ? { ...x, fixed: true } : x) }; note = 'Fractured: ' + m.text; break; }
      case 'mark': { const m = item.mods[at]; if (!markable(item).includes(at)) throw new Error('Pick a modifier first'); const mark = { n: null, slot: slotOf(p, m), text: t.mark, mark: { min: t.min } }; removed.push(m); added.push(mark); out = { ...item, mods: item.mods.map(x => x === m ? mark : x) }; break; }
      // shortcut: the new modifier rolls its numbers again; whether the game keeps the old roll isn't published
      case 'flux': { const [m, n] = pick(fluxes(p, item, t.to), rnd), x = { ...m, n, text: roll(p.mods[n][5], rnd) }; removed.push(m); added.push(x); out = { ...item, mods: item.mods.map(q => q === m ? x : q) }; break; }
      // shortcut: a coin decides whether it corrupts, the real chance isn't published
      case 'infuse': if (rnd() < 0.5) { out = { ...item, locked: 'Corrupted' }; note = 'It is Corrupted now'; } else { out = { ...item, quality: { ...item.quality, pct: Math.min(50, qualityMost(p, item) + 10, item.quality.pct + 1 + Math.floor(rnd() * 2)) } }; note = `Quality: ${out.quality.pct}%`; } break;
      case 'lock': out = { ...item, seed: Math.floor(rnd() * 2 ** 31) }; note = 'Shows the result of the next currency'; break;
      case 'socket': out = { ...item, sockets: [...item.sockets || [], null] }; note = '1 socket added'; break;
      // shortcut: one use fills the quality; the game needs several, fewer at a low item level, but how many isn't published. One kind of quality at a time: Grasping Mail
      // can have armour and catalyst quality together, add a second one when someone needs it
      case 'quality': out = { ...item, quality: { name, pct: qualityMost(p, item), ...(t.tag ? { tag: t.tag } : {}) } }; note = `Quality: ${out.quality.pct}%`; break;
      case 'augment': { const s = [...item.sockets], text = t.aug.filter(a => gearFits(a[0], item.cls)).flatMap(a => a[1]).join('\n'), i = socketFor(p, item, name); const was = s[i]; if (was) note = 'Replaces ' + was.name; s[i] = { name, text }; added.push({ text }); out = allow(allow({ ...item, sockets: s }, was?.text || '', -1), text); break; }
      case 'architect': out = rnd() < 0.5 ? { ...enchant(item), twice: true } : { ...item, gone: true, locked: 'Destroyed' }; note = out.gone ? 'The item was destroyed' : ''; break;
      case 'sacrifice': { const e = item.enchants.find(x => x.up), better = { text: roll(e.up, rnd), from: e.up }; out = { ...drop(item, pick(loose(p, item), rnd)), enchants: item.enchants.map(x => x === e ? better : x) }; removed.push(e); added.push(better); break; }
      case 'vaal': {
        out = { ...item, locked: 'Corrupted' }; const nothing = () => { note = 'Nothing happened, but it is Corrupted now'; };
        if (small(item)) { const d = Math.floor(rnd() * 21) - 10, was = item.quality?.pct || 0, pct = Math.max(0, Math.min(23, was + d)); out.quality = { name: 'Quality', pct }; note = `Quality: ${pct}%`; break; }
        const what = Math.floor(rnd() * 4);
        if (what === 1 && loose(p, item).length) { const l = loose(p, item), k = 1 + Math.floor(rnd() * Math.min(3, l.length)); for (let i = 0; i < k; i++) out = drop(out, pick(loose(p, out).filter(m => !added.includes(m)), rnd)); for (let i = 0; i < k; i++) out = add(out, {}); }
        else if (what === 2) { const two = item.mods.some(m => /gains two Enchantments/i.test(m.text)); out = enchant(out); if (two) out = enchant(out); if (!added.length) nothing(); }
        // shortcut: how much a wand or staff gains isn't published, so any amount up to 23% is as likely
        else if (what === 3 && /^(Wand|Staff)$/.test(item.cls)) { const was = item.quality?.pct || 0; if (was < 23) { out.quality = { ...(item.quality || { name: 'Quality' }), pct: was + 1 + Math.floor(rnd() * (23 - was)) }; note = `Quality: ${out.quality.pct}%`; } else nothing(); }
        else if (what === 3 && socketsMost(item)) { out = { ...out, sockets: [...item.sockets || [], null] }; note = '1 extra socket'; }
        else if (what === 3 && jewel(item)) { if (rnd() < 0.5 && loose(p, item).length) out = drop(out, pick(loose(p, item), rnd)); else { const before = out; out = add({ ...as(out, 'Rare'), extra: { P: (item.extra?.P || 0) + 1, S: (item.extra?.S || 0) + 1 } }, {}); if (out.mods.length === before.mods.length) { out = before; nothing(); } } }
        else nothing(); }
    }
    if (item.seed != null) { out = { ...out }; delete out.seed; }
    return { item: out, added, removed, note, omens: o.names };
  }

  // The Reforging Bench: every Forgemark at once becomes a random fractured modifier of its own side, of its material's level or higher
  function reforge(p, item, rnd = Math.random) {
    let out = { ...item }; const added = [], removed = []; delete out.seed;
    for (const m of item.mods.filter(x => x.mark)) {
      const n = draw(options(p, { ...without(out, m), extra: { P: 9, S: 9 } }, m.mark.min, { side: m.slot }).list, rnd); removed.push(m); if (n == null) { out = without(out, m); continue; }
      const x = { n, text: roll(p.mods[n][5], rnd), fixed: true }; added.push(x); out = { ...out, mods: out.mods.map(q => q === m ? x : q) }; }
    return { item: out, added, removed, note: 'Its new modifiers are Fractured', omens: [] };
  }

  // The Well of Souls: three modifiers to choose from for an unrevealed one (its place in item.mods). At least one is a desecrated-only
  // modifier when there is one for this item. shortcut: how often those come up isn't known, so each counts as an average modifier.
  function reveal(p, item, i, rnd = Math.random) {
    const h = item.mods[i], x = h.hidden, rest = { ...item, mods: item.mods.filter((m, k) => k !== i) }, taken = new Set(rest.mods.flatMap(m => m.n == null ? [] : p.mods[m.n][1])), out = [];
    const normal = options(p, { ...rest, extra: { P: 9, S: 9 } }, x.min, { side: h.slot }).list, mean = normal.reduce((a, n) => a + n[1], 0) / (normal.length || 1) || 1;
    const special = x.plain ? [] : exclusive(p, item, h.slot, x.lich ? { other: x.other } : x).filter(n => !p.mods[n][1].some(g => taken.has(g))).map(n => [n, mean]);
    const from = l => { const left = l.filter(([n]) => !out.some(k => p.mods[k][2] === p.mods[n][2] || p.mods[k][1].some(g => p.mods[n][1].includes(g)))), n = draw(left, rnd); if (n != null) out.push(n); };
    const sure = x.lich ? special.filter(([n]) => p.mods[n][4].includes(x.lich)) : special; if (sure.length) from(sure);
    while (out.length < 3) { const k = out.length; from([...normal, ...special]); if (out.length === k) break; }
    return out.map(n => [rnd(), n]).sort((a, b) => a[0] - b[0]).map(q => q[1]);
  }
  function choose(p, item, i, n, rnd = Math.random) { const m = { n, text: roll(p.mods[n][5], rnd), des: true }, out = { ...item, mods: item.mods.map((x, k) => k === i ? m : x) }; delete out.seed; return { item: out, added: [m], removed: [] }; }

  const bare = t => t.replace(RANGE, '#').replace(/\d+(\.\d+)?/g, '#');
  // What a currency could do, in percent: { list: [{ slot, text, p }] most likely first, guess }. For the ones that add a random modifier,
  // the chance of each at any tier; for the others, each thing that can happen. note: what the game doesn't tell about them. A p of null
  // isn't known at all. at: for a Forgemark, the modifier picked; without one there is nothing to list yet.
  function chances(p, item, name, omens, at) {
    if (blocked(p, item, name, omens)) return { list: [], guess: false };
    const t = tool(p, name), o = effect(t.op, omens), even = l => ({ list: l.map(([slot, text, part]) => ({ slot, text, p: part ?? 100 / l.length })), guess: false }), full = n => [p.mods[n][0], p.mods[n][5]];
    const total = rows => { const s = new Map(); for (const [slot, text, part] of rows) { const k = slot + text; s.set(k, { slot, text, p: (s.get(k)?.p || 0) + part }); } return { list: [...s.values()].sort((a, b) => b.p - a.p), guess: false }; };
    if (t.op === 'annul') return even(loose(p, item, o).map(m => [slotOf(p, m), m.text]));
    if (t.op === 'fracture') return even(item.mods.filter(m => !m.des).map(m => [slotOf(p, m), m.text]));
    if (t.op === 'up') return even(ups(p, item, t).map(full));
    if (t.op === 'flux') return even(fluxes(p, item, t.to).map(([, n]) => full(n)));
    if (t.op === 'infuse') return { list: ['Quality goes up by 1 or 2%', 'The item is Corrupted'].map(text => ({ slot: '', text, p: null })), guess: false, note: NOTES.infuse };
    if (t.op === 'swap' || t.op === 'emotion') { const l = swaps(p, item, t, o); return total(l.flatMap(([, ns]) => ns.map(n => [...full(n), 100 / l.length / ns.length]))); }
    if (t.op === 'bone' && !o.all) { const l = boneWays(p, item, o); return total(l.map(([, s]) => [s, `Unrevealed ${s === 'P' ? 'prefix' : 'suffix'}`, 100 / l.length])); }
    if (t.op === 'augment') return even([['', t.aug.filter(a => gearFits(a[0], item.cls)).flatMap(a => a[1]).join('\n')]]);
    if (t.op === 'architect') return even([['', 'A second corruption enchantment'], ['', 'The item is destroyed']]);
    if (t.op === 'vaal') return small(item) ? even([['', 'Quality goes up or down by up to 10%']]) : even([['', 'Nothing changes'], ['', loose(p, item).length ? 'Up to 3 modifiers are replaced' : 'Nothing changes (no modifiers to replace)'], ['', 'A corruption enchantment is added'], ['', jewel(item) ? 'A modifier is added or removed' : /^(Wand|Staff)$/.test(item.cls) ? 'Quality goes up (to 23% at most)' : socketsMost(item) ? 'An extra socket' : 'Nothing changes (no sockets on jewellery)']]);
    const picked = t.op === 'mark' && markable(item).includes(at) && item.mods[at]; if (t.op === 'mark' && !picked) return { list: [], guess: false, note: NOTES.mark };
    if (!['trans', 'aug', 'regal', 'alch', 'exalt', 'chaos', 'mark'].includes(t.op)) return { list: [], guess: false };
    const sum = new Map(); let guess = false, rough = false;
    const count = (it, part, oo = {}) => { const l = options(p, it, t.min, oo), all = l.list.reduce((a, x) => a + x[1], 0); guess = guess || l.guess; rough = rough || l.rough;
      for (const [n, w] of l.list) { const f = p.mods[n][2]; sum.set(f, (sum.get(f) || 0) + w / all * part); } };
    if (t.op === 'alch') { const RUNS = 1500; ({ guess, rough } = options(p, as(item, 'Rare', []), t.min)); for (let i = 0; i < RUNS; i++) for (const m of use(p, { ...item, seed: undefined }, name).added) { const f = p.mods[m.n][2]; sum.set(f, (sum.get(f) || 0) + 100 / RUNS); } } // tried out, so about right
    else if (t.op === 'chaos') { const l = loose(p, item, o); for (const m of l) count(without(item, m), 100 / l.length); }
    else if (picked) count(without(item, picked), 100, { side: slotOf(p, picked) });
    else count(t.op === 'trans' ? as(item, 'Magic') : t.op === 'regal' ? as(item, 'Rare') : item, 100, o);
    const texts = new Map(); for (const n of p.pools[here(p, item)]) { const m = p.mods[n]; if (!texts.has(m[2])) texts.set(m[2], m); }
    return { list: [...sum].map(([f, x]) => ({ slot: texts.get(f)[0], text: bare(texts.get(f)[5]), p: x })).sort((a, b) => b.p - a.p), guess, rough, ...(picked ? { note: NOTES.mark } : {}) };
  }
  // A modifier's tier on this base: [tier, how many there are], or null
  function tier(p, item, m) {
    if (m.n == null) return null;
    const all = [...new Set(p.pools[here(p, item)].filter(n => p.mods[n][2] === p.mods[m.n][2]))].sort((a, b) => p.mods[b][3] - p.mods[a][3]), i = all.indexOf(m.n);
    return i < 0 ? null : [i + 1, all.length];
  }
  // ---- Guide me: the next step for the item as it is now, so it also works after a step of the player's own
  // The modifiers most builds want on each kind of gear; the player can change any of them (mine: { 'Ring|+# to Strength': true })
  const WANTED = [
    [c => MARTIAL.includes(c), /increased Physical Damage|^Adds |Attack Speed|Critical|Level of all|Elemental Damage with Attacks|additional (Projectile|bolt)|Rage on Melee Hit|Break Armour equal|Attacks Chain/i],
    [c => c === 'Sceptre', /Spirit|Allies|Minion|Presence|Level of all/i],
    [c => CASTER.includes(c), /Spell Damage|Level of all|Cast Speed|Critical|as Extra|to maximum Mana|^[^\n]*Mana Regeneration Rate/i],
    [c => c === 'Focus', /Spell Damage|Level of all|Cast Speed|Critical|Energy Shield|maximum Life|Resist|to maximum Mana|^[^\n]*Mana Regeneration Rate/i],
    [c => c === 'Quiver', /Damage|Attack Speed|Critical|Level of all|additional/i],
    [c => /Jewel/.test(c), /Damage(?! Reduction)|Speed|Critical|Energy Shield|maximum Life|maximum Mana on Kill|Magnitude of Ailments/i],
    [c => /Flask/.test(c), /./],
    [c => ['Ring', 'Amulet', 'Gloves', 'Helmet'].includes(c), /maximum (Life|Energy Shield)|^\+[\d(). -]+to maximum Mana|Resist|to Spirit|increased (Armour|Evasion|Energy Shield)|to (Armour|Evasion Rating)|all Attributes|Rarity|Level of all|^Adds |Attack Speed|Cast Speed|Critical|Spell Damage|increased (Fire|Cold|Lightning|Chaos) Damage|Deflection Rating|Armour also applies/i],
    [() => true, /maximum (Life|Energy Shield)|^\+[\d(). -]+to maximum Mana|Resist|Movement Speed|to Spirit|increased (Armour|Evasion|Energy Shield)|to (Armour|Evasion Rating)|all Attributes|Rarity|Level of all|Deflection Rating|Armour also applies/i]];
  const kind = (item, text) => item.cls + '|' + bare(text);
  // In the lower part of the tiers this item level allows
  const lowTier = (p, item, m) => { const t = tier(p, item, m); if (!t) return false; const high = new Set(p.pools[here(p, item)].filter(n => p.mods[n][2] === p.mods[m.n][2] && p.mods[n][3] > item.ilvl)).size, i = t[0] - high, all = t[1] - high; return all > 2 && i > Math.ceil(all * 0.6); };
  // Worth keeping? strict: a low tier doesn't count (for the best item)
  function good(p, item, m, { mine = {}, strict } = {}) {
    if (m.hidden || m.mark) return true; const k = kind(item, m.n == null ? m.text : p.mods[m.n][5]); if (k in mine) return mine[k];
    if (m.des && m.n != null && !p.pools[here(p, item)].includes(m.n)) return true; // only desecration gives it, so someone went for it
    return WANTED.find(w => w[0](item.cls))[1].test(m.text) && !(strict && lowTier(p, item, m));
  }
  const PATHS = {
    cheap: [['Start with a white base', 'Item level 82 or more, so the best tiers can come'], ['Transmutation, then Augmentation', 'Nothing good? Start again'], ['Regal Orb, or an Essence', 'Keeps both and adds a third'], ['Look at what you have', 'Less than half good? Start again'], ['Fill the free slots', 'Exalted Orbs, one at a time'], ['Stop, or take a risk', 'What can still go wrong']],
    best: [['Start with a white base', 'Item level 82 or more, so the best tiers can come'], ['Greater Transmutation, then Augmentation', 'Nothing good? Start again'], ['Greater Essence', 'Adds a modifier you choose'], ['A bone and the Well of Souls', 'Choose one of three'], ['Fill the free slots', 'Greater Exalted Orbs with an omen'], ['Swap the bad ones', 'Only when your good ones are safe'], ['Stop, or take a risk', 'What can still go wrong']],
    fix: [['Make it Rare, if it isn’t yet', 'Only Rare items hold 6 modifiers'], ['A bone and the Well of Souls', 'Choose one of three'], ['Fill the free slots', 'Exalted Orbs, one at a time'], ['Swap the bad ones', 'Only when your good ones are safe'], ['Stop, or take a risk', 'What can still go wrong']] };
  // { at: its row in PATHS, title, name and omens (what to use), or action: fresh | pick | reveal | reforge | choose, say, why }. x: { goal, mine, opts (the Well of Souls choice), swaps (chaos steps so far) }
  function advise(p, item, x = {}) {
    const goal = x.goal || 'cheap', rare = item.rarity === 'Rare', fix = goal === 'fix', best = goal === 'best', o = { mine: x.mine, strict: best }, row = { cheap: [1, 2, 3, 4, 4, 4, 5], best: [1, 2, 3, 3, 4, 5, 6], fix: [0, 0, 1, 1, 2, 3, 4] }[goal];
    const [MAKE, TORARE, LOOK, BONE, FILL, SWAP, END] = row, ok = m => good(p, item, m, o), n = item.mods.length, yes = item.mods.filter(ok).length, bad = item.mods.filter(m => !ok(m)), room = free(p, item, 'P') + free(p, item, 'S');
    const plural = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`, can = (name, omens = []) => tool(p, name) && !blocked(p, item, name, omens), great = orb => best && TOOLS['Greater ' + orb].min <= item.ilvl ? 'Greater ' : '', skips = orb => great(orb) ? ' The Greater version skips the weakest tiers.' : '';
    const step = (at, title, name, say, why, omens = []) => ({ at, title, name, omens, say, why }), act = (at, title, action, say, why) => ({ at, title, action, omens: [], say, why });
    const again = why => fix ? act(END, 'pick another item', 'pick', why + ' It’s better to begin with another item than to fix this one.', 'Fixing works best when at least half the modifiers are good. Every fix can also bring a new bad one.')
      : act(at0(), 'start again', 'fresh', why + ' Take a new white base and try again.', 'White bases drop all the time. ' + (n > 3 ? '' : 'The orbs so far were the small ones, and the next ones matter more, so save those for an item that starts well. ') + 'No orb turns an item back to white.');
    const at0 = () => !rare ? MAKE : !best ? LOOK : n > 3 || item.mods.some(m => m.des) ? FILL : TORARE;
    const l = item.sockets || [], more = l.length < socketsMost(item), safe = item.gone || item.locked || small(item) ? [] : [(item.quality?.pct || 0) < qualityMost(p, item) && Object.values(TOOLS).some(t => t.op === 'quality' && gearFits(t.gear, item.cls)) && 'raise its quality', more && 'add a socket', (more || l.includes(null)) && `put a rune in ${more ? 'it' : 'its empty socket'}`].filter(Boolean);
    const extras = safe.length ? `Safe extras first: ${safe.join(', ').replace(/, (?=[^,]*$)/, ' and ')}. ` : '';
    const end = say => act(END, 'stop here', null, say, extras + 'Chaos Orbs and Orbs of Annulment take off a random modifier, good ones too. A Vaal Orb can make the item better or ruin it, and normal crafting is over afterwards. A Divine Orb is safe for your modifiers: it only rolls their numbers again, up or down.');
    if (item.gone) return end('This item is destroyed, so it can’t be crafted any further.');
    if (x.opts && !x.opts.length) return again('Nothing can be revealed on an item of this level.'); // seen on level 1 wands and staves
    if (x.opts) { const rate = k => { const m = { n: k, text: p.mods[k][5] }, t = tier(p, item, m); return (good(p, item, m, o) ? 10 : 0) + (t ? 1 - t[0] / (t[1] + 1) : 0.5); }, pick = x.opts.map((k, i) => [rate(k), i]).sort((a, b) => b[0] - a[0])[0];
      return { ...act(BONE, 'choose one', 'choose', pick[0] >= 10 ? 'The glowing one is the best of the three for most builds. You can take another one if it suits you better.' : 'None of these is one most builds want, so take the one that suits you best.', 'This is the only craft where you choose from three. The two you leave are gone.'), pick: pick[1] }; }
    if (item.mods.some(m => m.hidden)) return act(BONE, 'reveal it', 'reveal', 'The bone added a hidden modifier. Take the item to the Well of Souls to see three choices.', 'In game the Well of Souls is in Act 2. Until you reveal it, a hidden modifier does nothing. With Omen of Abyssal Echoes in a box before you reveal, you can swap the three choices for three new ones, once.');
    if (item.mods.some(m => m.mark)) return act(SWAP, 'reforge it', 'reforge', 'It has Forgemarks on it. Take it to the Reforging Bench to turn them into new modifiers.', 'Mark every modifier you want gone first: this works once for each item. The new modifiers are random and locked for good.');
    if (item.locked) return end(`This item is ${item.locked}, so it can’t be crafted any further.`); // after the reveal: a Corrupted item can still be revealed
    if (item.rarity === 'Normal') return step(MAKE, 'make it Magic', great('Orb of Transmutation') + 'Orb of Transmutation', 'A white item has no modifiers. This turns it blue (Magic) and adds the first one.', 'You could jump to Rare with an Orb of Alchemy, but that gives you 4 random modifiers at once. Going slowly lets you stop early when it goes badly.' + skips('Orb of Transmutation'));
    if (item.rarity === 'Magic') {
      if (room) return step(MAKE, 'add a second modifier', great('Orb of Augmentation') + 'Orb of Augmentation', 'A Magic item can hold two modifiers: one prefix and one suffix. This fills the empty one.', 'It never touches the modifier you already have, so there is no risk.');
      if (small(item)) return yes ? end('Flasks and charms can’t be Rare, so two modifiers is all they hold. This one is finished.') : again('Neither modifier is good.');
      if (!yes) return again('Neither modifier is good.');
      const lead = yes === 2 ? 'Both modifiers are good, so this one is worth going on with.' : 'One modifier is good, and that’s enough to go on.';
      if (best) { const sides = s => item.mods.filter(m => slotOf(p, m) === s && ok(m)).length, at = here(p, item), l = Object.keys(p.craft.made).filter(e => /^(Greater )?Essence of/.test(e) && p.craft.made[e].how === 'up' && can(e) && p.craft.made[e].at[at].every(k => good(p, item, { n: k, text: p.mods[k][5] }, { mine: x.mine })))
          .sort((a, b) => /^Greater/.test(b) - /^Greater/.test(a) || sides(p.mods[p.craft.made[a].at[at][0]][0]) - sides(p.mods[p.craft.made[b].at[at][0]][0]) || a.localeCompare(b));
        if (l.length) return step(TORARE, 'make it Rare', l[0], `${lead} This essence makes it Rare and adds a modifier you know beforehand: ${p.craft.made[l[0]].at[at].map(k => p.mods[k][5].replace(/\n/g, ', ')).join(', or ')}.`, 'A Regal Orb also makes it Rare, but what it adds is random. An essence takes the luck out of one modifier. Other essences work too: pick the one with what you need.'); }
      return step(TORARE, 'make it Rare', great('Regal Orb') + 'Regal Orb', lead + ' A Regal Orb keeps them and adds a third.', 'A Magic item can only hold 2 modifiers. A Rare one can hold ' + ['P', 'S'].reduce((k, s) => k + Math.max(0, most(as(item, 'Rare'), s)), 0) + '.' + (best ? '' : ' Have a Lesser or normal Essence that fits this item? Use it instead: it also makes the item Rare, and you know what it adds.'));
    }
    if (n && yes * (goal === 'cheap' && n > 3 ? 3 : 2) < n) return again( // strict while little is spent, milder once Exalted Orbs are in it
      `Only ${yes} of its ${plural(n, 'modifier')} ${yes === 1 ? 'is' : 'are'} good.`);
    if (room && goal !== 'cheap' && !item.mods.some(m => m.des)) { const b = Object.keys(TOOLS).filter(k => TOOLS[k].op === 'bone' && !TOOLS[k].other && can(k)).sort((a, b) => (/^Ancient/.test(b) - /^Ancient/.test(a)) * (best ? 1 : -1) || /^Preserved/.test(b) - /^Preserved/.test(a))[0];
      if (b) return step(BONE, 'use a bone', b, 'This adds a hidden modifier. Next you reveal it and choose one of three.', 'Do this while there is a free slot. On a full item, a random modifier is thrown out to make room. Choosing from three beats a random one from an Exalted Orb, but an item can only have one of these.\n\nWant more say in what you get? Put one of the omens for bones in a box first:\n• Sinistral Necromancy: always a prefix.\n• Dextral Necromancy: always a suffix.' + (!exclusive(p, item, 'P', {}).length && exclusive(p, item, 'S', {}).length ? ' On this item, the modifiers only a bone can give are all suffixes.' : '') + (['Armour', 'Jewel'].includes(TOOLS[b].gear) ? '' : '\n• The Sovereign, the Liege or the Blackblooded: one of the three is sure to be a modifier of that Abyss lich.') + '\n• Abyssal Echoes: swap the three for new ones, once.'); }
    if (room) { const two = best && room > 1 && can('Greater Exalted Orb', ['Omen of Greater Exaltation']) ? ['Omen of Greater Exaltation'] : [];
      if (can(great('Exalted Orb') + 'Exalted Orb', two)) return step(n === 3 && goal === 'cheap' ? LOOK : FILL, 'fill a free slot', great('Exalted Orb') + 'Exalted Orb', `${yes} of ${n} are good, and there ${room === 1 ? 'is 1 free slot' : `are ${room} free slots`}. ${two.length ? 'With this omen, one orb adds two modifiers. Put the omen in a box first, then use the orb.' : 'An Exalted Orb adds one random modifier.'}`, 'It only adds. Your good modifiers can’t be lost, so this is the safest step on a Rare item.' + (best ? skips('Exalted Orb') : ' Look at the item after each one.'), two); }
    if (!bad.length) return end(`All ${n} modifiers are good. That’s a great item: use it or sell it.`);
    if (goal === 'cheap') return end(`${yes} of ${n} modifiers are good. ${yes * 2 >= n ? 'That’s a solid item for little effort: use it, or sell it.' : 'Wear it until you find something better, and try again with another white base.'}`);
    if ((x.swaps || 0) >= 5) return end(`You’ve used omens to take off a modifier 5 times, and ${yes} of ${n} modifiers are good. This is a good place to stop: every try uses up another rare omen.`);
    const all = f => { const l = loose(p, item, f); return l.length > 0 && l.every(m => !ok(m)); }, chaos = great('Chaos Orb') + 'Chaos Orb', word = { P: 'prefix', S: 'suffix' };
    if (all({ des: true })) return step(SWAP, 'take off the desecrated one', 'Orb of Annulment', 'The modifier from the Well of Souls isn’t a good one. With this omen, the orb takes off that one and nothing else.', 'After this you have a free slot and can use a bone again, for three new choices.', ['Omen of Light']);
    for (const [s, omen] of [['P', 'Omen of Sinistral Erasure'], ['S', 'Omen of Dextral Erasure']]) if (all({ side: s })) return step(SWAP, `swap a bad ${word[s]}`, chaos, `Every ${word[s]} it can take is a bad one. With this omen, the Chaos Orb only takes a ${word[s]}, so your good modifiers are safe.`, `A Chaos Orb takes off a random modifier and adds a random one. The omen decides which side it takes from. The new modifier is still luck.`, [omen]);
    const sure = s => !loose(p, item, s ? { side: s } : {}).some(m => m.n == null && !m.hidden && ok(m)); // a good modifier we can't place could be the lowest one
    if (sure() && all({ low: true })) return step(SWAP, 'swap the weakest one', chaos, 'The modifier with the lowest level is a bad one. With this omen, the Chaos Orb takes exactly that one.', 'Without the omen, the Chaos Orb could take any of them. The new modifier is still luck. This omen is hard to find, so save it for an item you want to keep.', ['Omen of Whittling']);
    for (const [s, omen] of [['P', 'Omen of Sinistral Erasure'], ['S', 'Omen of Dextral Erasure']]) if (sure(s) && all({ side: s, low: true })) return step(SWAP, `swap the weakest ${word[s]}`, chaos, `The ${word[s]} with the lowest level is a bad one. With both omens, the Chaos Orb takes exactly that one.`, `One omen makes it take a ${word[s]}, the other makes it take the one with the lowest level. The new modifier is still luck. These omens are hard to find, so save them for an item you want to keep.`, [omen, 'Omen of Whittling']);
    return end(`${yes} of ${n} modifiers are good. ${item.mods.some(m => m.fixed) ? `There’s no safe way to take off only the bad ${bad.length === 1 ? 'one' : 'ones'}, so stop while it’s good.`
      : 'No orb can take off only the bad ones. In the current league a Forgemark can: put one on every bad modifier, then use the Reforging Bench. It works once for each item, and the new modifiers are random and locked for good.'}`);
  }
  // what each kind of step does, doesn’t do, and when to use it
  const INFO = {
    trans: ['Turns a white item blue (Magic) and adds one modifier.', 'It does nothing for an item that is already Magic or Rare.', 'The first step on a white base.'],
    aug: ['Adds a second modifier to a Magic item.', 'It never changes the one you have. A Magic item holds one prefix and one suffix, no more.', 'Right after an Orb of Transmutation.'],
    regal: ['Turns a Magic item Rare. It keeps its modifiers and adds one.', 'You can’t choose what it adds.', 'When your Magic item has at least one good modifier.'],
    alch: ['Turns a white or Magic item Rare, with 4 new modifiers.', 'It doesn’t keep the modifiers of a Magic item.', 'When you want a Rare item fast, for example while levelling.'],
    exalt: ['Adds one random modifier to a Rare item.', 'It never removes anything, and it needs a free slot.', 'To fill the free slots of a Rare item that is already good.'],
    chaos: ['Takes off one random modifier, then adds a random one.', 'It doesn’t look for the bad one. It can take your best modifier.', 'With an omen that keeps your good modifiers safe.'],
    annul: ['Takes off one random modifier.', 'It adds nothing back, and it doesn’t look for the bad one.', 'To get rid of a bad modifier, best with an omen that keeps the good ones safe.'],
    divine: ['Rolls the numbers of every modifier again, each inside its own range.', 'It doesn’t change which modifiers you have, or their tiers. Numbers can go down too.', 'At the end, on an item you want to keep.'],
    fracture: ['Locks one random modifier. Nothing can take it off after that.', 'You can’t choose which one it locks. The item needs 4 modifiers that aren’t desecrated, and it works once. If you want to use it, do it before a bone.', 'For long projects, when losing any of the locked ones would be fine. Not needed for your first items.'],
    vaal: ['Corrupts the item. It can add something special, replace up to 3 modifiers, or do nothing.', 'You can’t undo it, and normal crafting is over afterwards.', 'Only as the very last step, on an item you can afford to lose.'],
    up: ['Turns a Magic item Rare and adds the modifier it is made for.', 'It doesn’t work on white or Rare items. Its modifier is a crafted one, and an item can normally have only one, so no Perfect or Corrupted Essence or Alloy fits afterwards.', 'When your Magic item is good and you know what it still needs.'],
    bone: ['Adds a hidden modifier to a Rare item. At the Well of Souls you choose one of three.', 'An item can have only one. On a full item, a random modifier is thrown out first.', 'While your Rare item still has a free slot.'] };
  // ---- The craft guide in the gear check: what you can do with the item now, and how likely each is to add a modifier you want
  // ok(n): is this modifier one you want; wanted(m): the same for one on the item. { op, name, omens, hit: % for at least one of them, lose: % that one you want goes, list: [{ slot, text, p, want }], about }
  function look(p, item, name, omens, ok, wanted) {
    const t = tool(p, name); if (!t || (t.min || 0) > item.ilvl || blocked(p, item, name, omens)) return null;
    const o = effect(t.op, omens), rows = new Map(), dark = new Set((p.pools[here(p, item)] || []).filter((n, i) => !p.weights[here(p, item)]?.[i])); let hit = 0, lose = 0, about = false;
    const add = (n, x) => { const m = p.mods[n], k = m[0] + bare(m[5]), r = rows.get(k) || { slot: m[0], text: bare(m[5]), p: 0, good: 0 }; r.p += x; if (ok(n)) r.good += x; rows.set(k, r); };
    const one = (it, part, oo) => { const l = options(p, it, t.min, oo), all = l.list.reduce((s, x) => s + x[1], 0); about = about || l.guess || l.rough || l.list.some(([n]) => dark.has(n)); for (const [n, w] of l.list) { add(n, w / all * part); if (ok(n)) hit += w / all * part; } };
    const each = (ns, part) => { for (const n of ns) { add(n, part / ns.length); if (ok(n)) hit += part / ns.length; } };
    if (t.op === 'trans' || t.op === 'aug' || t.op === 'regal' || (t.op === 'exalt' && !o.two)) one(t.op === 'trans' ? as(item, 'Magic') : t.op === 'regal' ? as(item, 'Rare') : item, 100, o);
    else if (t.op === 'chaos') { const l = loose(p, item, o); for (const m of l) { one(without(item, m), 100 / l.length); if (wanted(m)) lose += 100 / l.length; } }
    else if (t.op === 'up') each(ups(p, item, t), 100);
    else if (t.op === 'swap' || t.op === 'emotion') { const l = swaps(p, item, t, o); for (const [m, ns] of l) { each(ns, 100 / l.length); if (wanted(m)) lose += 100 / l.length; } }
    else { const RUNS = 400, rnd = seeded(7); about = true; // several at once, or three to choose from: tried out
      for (let i = 0; i < RUNS; i++) { const r = use(p, { ...item, seed: undefined }, name, omens, rnd), h = r.item.mods.findIndex(m => m.hidden), ns = h >= 0 ? reveal(p, r.item, h, rnd) : r.added.filter(m => m.n != null).map(m => m.n);
        for (const n of ns) add(n, 100 / RUNS); if (ns.some(ok)) hit += 100 / RUNS; if (r.removed.some(wanted)) lose += 100 / RUNS; } }
    return { op: t.op, name, omens, hit, lose, about, list: [...rows.values()].map(r => ({ slot: r.slot, text: r.text, p: r.good || r.p, want: r.good > 0 })).sort((x, y) => y.want - x.want || y.p - x.p) };
  }
  // For each kind of step the version with the best chance (plain: the simple one, when that isn't it), best first
  function moves(p, item, ok, wanted) {
    const grades = n => ['', 'Greater ', 'Perfect '].map(g => g + n), both = free(p, item, 'P') && free(p, item, 'S'), sides = end => [['Omen of Sinistral ' + end], ['Omen of Dextral ' + end]], at = here(p, item);
    const level = n => Math.max(0, ...(p.craft.made[n].at[at] || []).map(k => p.mods[k][3])), made = Object.keys(p.craft.made).filter(n => p.craft.made[n].at[at]?.some(ok)).sort((a, b) => level(b) - level(a));
    const bones = Object.keys(TOOLS).filter(n => TOOLS[n].op === 'bone').sort((a, b) => /^Preserved/.test(b) - /^Preserved/.test(a)), lords = Object.keys(OMENS).filter(n => OMENS[n].lich).map(n => [n]);
    const all = [[grades('Orb of Transmutation'), [[]]], [grades('Orb of Augmentation'), [[]]], [grades('Regal Orb'), [[]]], [['Orb of Alchemy'], [[]]],
      [grades('Exalted Orb'), [[], ...(both ? sides('Exaltation') : []), ['Omen of Greater Exaltation']]], [bones, [[], ...sides('Necromancy'), ...lords]], [grades('Chaos Orb'), [[], ['Omen of Whittling'], ...sides('Erasure')]],
      [made.filter(n => tool(p, n).op === 'up'), [[]]], [made.filter(n => tool(p, n).op !== 'up'), [[], ...sides('Crystallisation')]]];
    return all.flatMap(([names, omens]) => { let best = null, plain = null;
      for (const o of omens) for (const n of names) { const r = look(p, item, n, o, ok, wanted); if (!r) continue; plain = plain || r; if (!best || r.hit - r.lose > best.hit - best.lose + 1) best = r; } // 1: a costlier one has to be worth it
      return best && best.hit > best.lose ? [{ ...best, ...(plain !== best && !p.craft.made[best.name] ? { plain: { name: plain.name, hit: plain.hit } } : {}) }] : []; }).sort((a, b) => b.hit - b.lose - (a.hit - a.lose));
  }
  // The guide: the step Guide me would take first, in its best version, then the others. stop: when it wouldn't go on with this item
  function guide(p, item, ok, mine) {
    const wanted = m => m.n != null ? ok(m.n) : good(p, item, m, { mine }), l = moves(p, item, ok, wanted), a = advise(p, item, { goal: item.rarity === 'Rare' ? 'fix' : 'best', mine }); if (!a.name) return { stop: a.say, steps: l };
    const op = tool(p, a.name).op, first = (a.omens.length ? look(p, item, a.name, a.omens, ok, wanted) : l.find(x => x.op === op) || look(p, item, a.name, [], ok, wanted)) || { op, name: a.name, omens: a.omens, hit: null, lose: 0, list: [] };
    return { steps: [{ ...first, best: true }, ...l.filter(x => x.op !== first.op)] };
  }
  // ---- What are my chances?: a list of steps, tried many times
  // The kinds of modifier a base can have: [{ f: its family, slot, text, tiers: [n, …] best first, best: the first tier the item level allows }]
  function kinds(p, item) {
    const by = new Map(); for (const n of new Set(p.pools[here(p, item)] || [])) { const f = p.mods[n][2]; by.set(f, [...(by.get(f) || []), n]); }
    return [...by].map(([f, l]) => { l.sort((a, b) => p.mods[b][3] - p.mods[a][3]); return { f, slot: p.mods[l[0]][0], text: bare(p.mods[l[0]][5]), tiers: l, best: l.findIndex(n => p.mods[n][3] <= item.ilvl) }; }).filter(k => k.best >= 0);
  }
  // The lowest roll of each number in a text
  const lows = t => [...t.matchAll(/\((-?[\d.]+)-(-?[\d.]+)\)|\d+(?:\.\d+)?/g)].map(m => m[1] == null ? +m[0] : Math.min(Math.abs(m[1]), Math.abs(m[2])));
  // wants: [{ f, n }], n is the lowest tier that will do. The numbers of the modifiers that count, for each. In the base's own list a higher level
  // is a better tier; what only an essence, an alloy or a bone gives has levels of its own, so there the rolls decide.
  function counts(p, item, wants) {
    const own = new Set(p.pools[here(p, item)]);
    return wants.map(w => { const a = p.mods[w.n], text = bare(a[5]), low = lows(a[5]), any = ![...own].some(n => p.mods[n][2] === w.f && p.mods[n][3] < a[3]); return new Set(p.mods.flatMap((m, n) => {
      if (own.has(n)) return m[2] === w.f && m[3] >= a[3] ? [n] : [];
      return m[0] === a[0] && bare(m[5]) === text && (any || lows(m[5]).every((x, i) => x >= low[i])) ? [n] : []; })); });
  }
  // A step: { name, omens, times (0: as often as it fits), need: go on only with this many wanted ones, or: used when the first can't be }
  const ADDS = ['trans', 'aug', 'regal', 'up', 'exalt'], MOST = 20;
  // Common ways to make this item from a white one: [{ id, title, steps }]. price: what a currency costs, null when it isn't known
  function ways(p, item, wants, price = () => null) {
    const st = (name, need = 0, x = {}) => ({ name, omens: [], times: 1, need, ...x }), two = wants.length > 2 ? 2 : 0, fill = n => st(n, 0, { times: 0 }), can = l => l.every(s => (tool(p, s.name).min || 0) <= item.ilvl);
    const orbs = g => [st(g + 'Orb of Transmutation'), st(g + 'Orb of Augmentation', 1), ...(small(item) ? [] : [st(g + 'Regal Orb', two), fill(g + 'Exalted Orb')])], out = [{ id: 'orbs', title: 'Normal orbs', steps: orbs('') }];
    if (!small(item)) out.push({ id: 'alch', title: 'Alchemy first', steps: [st('Orb of Alchemy', two || 1), fill('Exalted Orb')] });
    // an essence for each of the two modifiers that are hardest to get; of those that give it, the cheapest that will do
    const l = options(p, as(item, 'Rare', [])).list, ok = counts(p, item, wants), odds = i => l.reduce((a, [n, w]) => a + (ok[i].has(n) ? w : 0), 0), made = Object.entries(p.craft.made).filter(([, m]) => m.how === 'up' && m.at[here(p, item)]?.length).map(([name, m]) => [name, m.at[here(p, item)]]);
    for (const i of small(item) ? [] : wants.map((w, i) => i).sort((a, b) => odds(a) - odds(b))) {
      const hit = made.filter(([, ns]) => ns.every(n => ok[i].has(n))).sort((a, b) => (price(a[0]) ?? 1e9) - (price(b[0]) ?? 1e9) || p.mods[a[1][0]][3] - p.mods[b[1][0]][3])[0]; if (!hit) continue;
      out.push({ id: 'essence' + wants[i].f, essence: i, title: 'With an essence', steps: [st('Orb of Transmutation'), ...(wants.length > 1 ? [st('Orb of Augmentation', 1)] : []), st(hit[0], two, { or: 'Regal Orb' }), fill('Exalted Orb')] }); if (out.filter(w => w.essence != null).length === 2) break;
    }
    for (const g of ['Greater ', 'Perfect ']) out.push({ id: g.trim().toLowerCase(), title: g + 'orbs', steps: orbs(g) });
    return out.filter(w => can(w.steps));
  }
  // Tries the steps count times from item and adds to the tally: { tries, hits, uses: { name: how many }, why: { reason: how many } }. A try ends
  // as soon as every wanted modifier is there, or when the steps left can't bring the missing ones. Reasons: need:<step>, low:<want> (it came,
  // but its tier is too low), room:<want> (another modifier keeps it out), side:<P or S> (no place left on that side), end (all steps done).
  function tryOut(p, item, steps, wants, count, tally = { tries: 0, hits: 0, uses: {}, why: {} }, rnd = Math.random) {
    const ok = counts(p, item, wants), ops = steps.map(s => tool(p, s.name)?.op), groups = ok.map(s => new Set([...s].flatMap(n => p.mods[n][1]))), miss = it => ok.map((s, i) => i).filter(i => !it.mods.some(m => ok[i].has(m.n)));
    const stuck = (it, gone, left) => {
      if (left.some(o => !ADDS.includes(o))) return '';
      const full = left.some(o => o === 'regal' || o === 'up') ? as(it, 'Rare') : it, room = { P: free(p, full, 'P'), S: free(p, full, 'S') };
      for (const i of gone) { const by = it.mods.find(m => m.n != null && p.mods[m.n][1].some(g => groups[i].has(g))); if (by) return (p.mods[by.n][2] === wants[i].f || bare(p.mods[by.n][5]) === bare(p.mods[wants[i].n][5]) ? 'low:' : 'room:') + i; }
      for (const i of gone) { const s = p.mods[wants[i].n][0]; if (--room[s] < 0) return it.mods.some(m => m.n != null && p.mods[m.n][0] === s && !ok.some(o => o.has(m.n))) ? 'side:' + s : 'end'; } // no stranger there: it never got Rare
      return ''; };
    const once = () => {
      let it = item; for (let j = 0; j < steps.length; j++) { const s = steps[j], times = s.times || MOST;
        for (let k = 0; k < times; k++) {
          let name = s.name, omens = s.omens || []; if (blocked(p, it, name, omens)) { if (k || !s.or || blocked(p, it, s.or, [])) break; name = s.or; omens = []; }
          const r = use(p, it, name, omens, rnd); it = r.item; for (const n of [name, ...r.omens]) tally.uses[n] = (tally.uses[n] || 0) + 1;
          for (let h; (h = it.mods.findIndex(m => m.hidden)) >= 0;) { const l = reveal(p, it, h, rnd), gone = miss(it), n = l.find(n => gone.some(i => ok[i].has(n))) ?? l[0]; if (n == null) break; it = choose(p, it, h, n, rnd).item; }
          const gone = miss(it); if (!gone.length) return ''; const no = stuck(it, gone, ops.slice(k + 1 < times ? j : j + 1)); if (no) return no;
        }
        if (s.need && ok.length - miss(it).length < s.need) return 'need:' + j;
      }
      return 'end'; };
    for (let t = 0; t < count; t++) { const why = wants.length ? once() : 'end'; tally.tries++; if (why) tally.why[why] = (tally.why[why] || 0) + 1; else tally.hits++; }
    return tally;
  }
  const start = (p, base, ilvl, implicits = [], rnd = Math.random) => allow({ base, cls: p.bases[base][1], ilvl, rarity: 'Normal', mods: [], implicits: implicits.map(t => ranges(t) ? { from: t, text: roll(t, rnd) } : { text: t }) }, implicits.join('\n'));
  const Craft = { TOOLS, OMENS, tool, markable, reforge, gearFits, start, options, blocked, use, reveal, choose, chances, tier, free, slotOf, ranges, roll, shown, socketsMost, loose, exclusive, INFO, guide, PATHS, good, kind, advise, kinds, ways, tryOut };
  if (typeof module === 'object') module.exports = Craft; else root.Craft = Craft;
})(typeof window === 'object' ? window : globalThis);
