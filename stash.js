// Search text for the game's stash and shop search box, from what you mark. Used by the Stash search tab, the waystone price check and test.js.
// The box takes regular expressions: "a|b" lights up items with either, "!a|b" those with neither, and every part in quotes has to fit.
(function (root, make) { if (typeof module !== 'undefined') module.exports = make(); else root.Stash = make(); })(this, () => {
  const MAX = 250; // the most the game's search box takes
  // Every line a waystone can have, normal and desecrated (game data, 29 Dec 2026). shortcut: a fixed list, look again after a patch
  const WAY = 'Rare Monsters have # additional Modifier|#% increased Waystones found in Area|#% increased number of Rare Monsters|Monsters deal #% of Damage as Extra Fire|#% more Waystones found in Area|Monsters have #% more Effectiveness|Monsters deal #% of Damage as Extra Cold|#% more Rarity of Items found in this Area|Monsters deal #% of Damage as Extra Lightning|#% more Pack size|#% increased Monster Damage|#% more Magic and Rare Monsters|Rare Monsters have #% more chance of Monster Modifiers|Monsters have #% increased Attack, Cast and Movement Speed|Monsters have #% increased Critical Hit Chance|Monsters have #% Critical Damage Bonus|#% more Monster Life|#% Monster Elemental Resistances|Monsters are Armoured|Monsters are Evasive|Monsters gain #% of maximum Life as Extra maximum Energy Shield|Monsters have #% chance to Poison on Hit|Monsters have #% chance to inflict Bleeding on Hit|Monsters have #% increased Stun Threshold|Monsters have #% increased Ailment Threshold|Monsters Break Armour equal to #% of Physical Damage dealt|Monsters have #% increased Accuracy Rating|Monsters deal #% of Damage as Extra Chaos|Monsters have #% increased Stun Buildup|Monster have #% increased Elemental Ailment Application|Monsters fire # additional Projectiles|Monsters have #% increased Area of Effect|Players are periodically Cursed with Enfeeble|Players are periodically Cursed with Temporal Chains|Players are periodically Cursed with Elemental Weakness|Area has patches of Ignited Ground|Area has patches of Chilled Ground|Area has patches of Shocked Ground|Monster Damage Penetrates #% Elemental Resistances|#% maximum Player Resistances|Players gain #% reduced Flask Charges|Players have #% less Recovery Rate of Life and Energy Shield|Players have #% less Cooldown Recovery Rate|Monsters take #% reduced Extra Damage from Critical Hits|#% less effect of Curses on Monsters|# additional Rare Monsters are spawned from Abysses|Area is overrun by the Abyssal|Area contains # additional Abysses|Abysses spawn #% increased Monsters|Abyssal Monsters grant #% increased Experience|Abysses lead to an Abyssal Depths|Abysses lead to an Abyssal Boss|Abyss Pits have #% chance to spawn all Monsters as at least Magic|Abyss Cracks have #% chance to spawn all Monsters as at least Magic|Abyssal Monsters have increased Difficulty and Reward for each closed Pit|Area contains an additional Incubator Queen|Area has patches of Mana Siphoning Ground|Natural Rare Monsters in Area have # extra Abyssal Modifier|Natural Rare Monsters in Area Eat the Souls of slain Monsters in their Presence|Players steal the Eaten Souls of Slain Rare Monsters in Area|Abyss Pits in Area always have Rewards|Monsters inflict # Grasping Vine on Hit|Players have #% less Movement and Skill Speed for each time they\'ve used a Skill Recently|Players and their Minions deal no damage for # out of every # seconds|Players are Marked for Death for # seconds|after killing a Rare or Unique monster'.split('|');
  // Bonuses are only totals at the top of a waystone's card, never lines of their own
  const BONUS = /more (rarity|waystones|pack size|magic and rare)|increased (waystones|number of rare)|additional modifier|more chance of monster modifiers|more effectiveness/i;
  const AVOID_START = ['#% maximum player resistances', 'players have #% less recovery rate of life and energy shield', 'monsters fire # additional projectiles',
    'players are periodically cursed with temporal chains', 'monster damage penetrates #% elemental resistances'];
  // What else is on the cards: a search must not find these by accident
  const CARD = {
    way: 'item class: waystones|waystone (tier #)|waystone tier: #|revives available: #|item rarity: +#%|pack size: +#%|monster rarity: +#%|monster effectiveness: +#%|waystone drop chance: +#%|can be used in a map device, allowing you to enter a map. waystones can only be used once.',
    tablet: 'item class: tablet|# uses remaining|can be used in a personal map device to add modifiers to a map.',
    relic: 'item class: relics|place this item on the relic altar at the start of the trial of the sekhemas',
    gear: 'item class: body armours|physical damage: #-#|elemental damage: #-#|lightning damage: #-#|cold damage: #-#|fire damage: #-#|chaos damage: #-#|critical hit chance: #%|attacks per second: #|weapon range: #|reload time: #|armour: #|evasion rating: #|energy shield: #|runic ward: #|block chance: #%|spirit: #|requires: level #, # str, # dex, # int|sockets: s s|' + 'fire|cold|lightning|physical|chaos|life|mana|defence|attribute|speed|attack|caster'.split('|').map(q => `quality (${q} modifiers): +#%|`).join('') + 'grants skill: level #',
    jewel: 'item class: jewels|limited to: #|radius: medium|place into an allocated jewel socket on the passive skill tree. right click to remove from the socket.',
    flask: 'item class: life flasks|recovers # life over # seconds|recovers # mana over # seconds|consumes # of # charges on use|currently has # charges|lasts # seconds|right click to drink. can only hold charges while in belt. refill at wells or by killing monsters.' };
  const COMMON = 'rarity: normal|rarity: magic|rarity: rare|rarity: unique|item level: #|quality: +#%|unidentified|corrupted|{ prefix modifier|{ suffix modifier|{ implicit modifier|{ unique modifier|{ desecrated prefix modifier|{ desecrated suffix modifier';
  // The numbers you can ask for: [id, what it is, what stands before the number, what stands after it]
  const LEVEL = ['ilvl', 'Item level', 'm level: ', ''], QUALITY = ['quality', 'Quality', 'ality.*: .', ''];
  const NUMBERS = { way: [['tier', 'Waystone tier', 'tier ', ''], ['drop', 'Waystone Drop Chance', 'hance: .', '%'], ['pack', 'Pack Size', 'k size: .', '%'], ['rarity', 'Item Rarity', 'm rarity: .', '%'], ['mrarity', 'Monster Rarity', 'r rarity: .', '%'], ['effect', 'Monster Effectiveness', 'eness: .', '%']],
    tablet: [['uses', 'Uses remaining', '', ' uses? rem']], relic: [LEVEL], gear: [LEVEL, QUALITY, ['sockets', 'Sockets', 'ets:', '']], jewel: [LEVEL], flask: [LEVEL, QUALITY] };
  const KINDS = Object.keys(NUMBERS), NAMES = { way: 'Waystones', tablet: 'Tablets', relic: 'Relics', gear: 'Gear', jewel: 'Jewels', flask: 'Flasks and charms' };
  const key = t => String(t).replace(/[+-]?\d+(?:\.\d+)?/g, '#').replace(/[+-]#/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();
  const esc = t => t.replace(/[.*+?^$()[\]{}|\\]/g, '\\$&');
  // a roll of 1 can read "an additional Shrine", a higher one "2 additional Shrines": the words both have
  const one = t => t.replace(/\ban additional\b/g, '# additional').replace(/\bare\b/g, 'is').replace(/ies\b/g, 'y').replace(/(x|ch|sh|ss)es\b/g, '$1').replace(/([a-z]{2,}[^s\W])s\b/g, '$1');
  // any whole number of n or more, for example 80: [89]\d|\d\d\d+
  function atLeast(n) {
    const s = String(n), d = s.length, out = [], from = c => c > 8 ? '9' : c > 7 ? '[89]' : c < 1 ? '\\d' : `[${c}-9]`;
    for (let i = 0; i < d; i++) { const c = +s[i], rest = '\\d'.repeat(d - 1 - i), done = /^0*$/.test(s.slice(i + 1)); if (done || c < 9) out.push(s.slice(0, i) + from(done ? c : c + 1) + rest); if (done) break; }
    return `(${[...out, '\\d'.repeat(d + 1) + '+'].join('|')})`;
  }
  // Every line this kind of item can have: { key, text, num: a whole number can be asked for, of: the kinds of gear it is on }. mods is the app's modifier list; waystones need none
  function lines(kind, mods) {
    const out = new Map(), add = (text, of) => { for (const l of text.split('\n')) { if (/[<&]/.test(l)) continue; const k = key(l.replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, '#')); if (!k) continue;
      const shown = l.replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, '#').replace(/\d+(?:\.\d+)?/g, '#'), x = out.get(k) || out.set(k, { key: k, text: shown, num: true, of: new Set }).get(k);
      if (/# additional/.test(shown) || /\(1-\d+\) (?!to )/.test(l)) x.one = true;
      if (of) x.of.add(of); if (!shown.includes('#') || shown.includes('-#') || /\d\.\d/.test(l)) x.num = false; } };
    if (kind === 'way') WAY.filter(l => !BONUS.test(l)).forEach(l => add(l));
    else if (kind === 'tablet' || kind === 'relic') for (const [b, l] of Object.entries(mods?.small || {})) { if (b.endsWith(kind === 'tablet' ? 'Tablet' : 'Relic')) l.forEach(m => add(m[2])); }
    else if (mods) { const c = mods.craft || {}, done = new Set, own = b => (mods.implicits?.[b] || []).forEach(l => /this item gains/i.test(l) || add(l.replace(/^-.*$/gm, ''), b));
      for (const [pool, cls] of Object.values(mods.bases)) { if (kind !== (cls === 'Jewel' ? 'jewel' : /Flask$/.test(cls) ? 'flask' : 'gear') || done.has(pool)) continue; done.add(pool);
        for (const i of [mods.pools[pool], c.des?.[pool], c.other?.[pool], c.more?.[pool], ...Object.values(c.made || {}).map(m => m.at?.[pool])].flat()) if (mods.mods[i]) add(mods.mods[i][5], cls);
        for (const l of (c.cor?.[pool] || []).flat()) if (l) add(l, cls); } // and what corrupting it can add
      if (kind === 'flask') own('UtilityFlask'); if (kind === 'gear') ['Ring', 'Amulet', 'Belt', 'Quiver'].forEach(own); } // on weapons and armour this list is mostly lines of uniques
    const twins = new Map(); for (const x of out.values()) { const k = one(x.text.toLowerCase()), y = twins.get(k); if (!y) { twins.set(k, x); continue; }
      const [stays, goes] = y.text.includes('#') ? [y, x] : [x, y]; stays.one = true; goes.of.forEach(c => stays.of.add(c)); twins.set(k, stays); out.delete(goes.key); } // "an additional Shrine" and "# additional Shrines" are one line
    return [...out.values()];
  }
  // An item as the game copies it: { kind, name, rarity, unid, lines: [{ text, key, v }] }. key: the line of the list it is, if it is one; v: its number.
  // Without kind it isn't something the search has a list for; english: false when the game is in another language.
  const kindOf = c => /^Waystones/.test(c) ? 'way' : /^Tablet/.test(c) ? 'tablet' : /^Relics/.test(c) ? 'relic' : /^Jewels/.test(c) ? 'jewel' : /Flasks$|^Charms/.test(c) ? 'flask' : /(Armours|Helmets|Gloves|Boots|Shields|Bucklers|Foci|Quivers|Rings|Amulets|Belts|Maces|Swords|Axes|Bows|Crossbows|Wands|Sceptres|Staves|Quarterstaves|Spears|Daggers|Claws|Flails|Talismans|Traps|Targes)$/.test(c) ? 'gear' : '';
  function item(text, mods) {
    const rows = String(text).replace(/^\uFEFF?\s*/, '').split(/\r?\n/).map(r => r.trim()), cls = (/^Item Class: (.+)/.exec(rows[0]) || [])[1], rarity = (/^Rarity: (Normal|Magic|Rare|Unique)$/.exec(rows[1]) || [])[1];
    if (!cls) return { english: false, lines: [] };
    const end = rows.indexOf('--------'), it = { english: true, kind: rarity ? kindOf(cls) : '', rarity, name: rows.slice(2, end < 0 ? 3 : end).join(', '), unid: rows.includes('Unidentified'), lines: [] }; if (!it.kind || end < 0) return it;
    const known = new Map(lines(it.kind, mods).map(l => [one(l.key), l])); let mod = false, note = false;
    for (const r of rows.slice(end)) {
      if (r === '--------') { mod = note = false; continue; } if (/^\{.*\}$/.test(r)) { mod = true; continue; } // the game's heading over each modifier
      if (note || r[0] === '(') { note = !r.endsWith(')'); continue; } // its small print, which can run over more lines
      const t = r.replace(/(\d)\(-?[\d.]+-[+-]?[\d.]+\)/g, '$1').replace(/ — Unscalable Value$/, '').replace(/ \((augmented|implicit|rune|enchant|crafted|desecrated|fractured)\)$/, ''), l = known.get(one(key(t)));
      if (t && (l || mod)) it.lines.push({ text: t, key: l?.key, v: +(/\d+(\.\d+)?/.exec(t) || [1])[0] }); }
    return it;
  }
  // The shortest search that finds this line and no other. When a longer line holds all of it ("to Strength" and "to Strength and Dexterity"), it finds both.
  function piece(line, all, card, min) {
    const L = line.text.toLowerCase(), rest = all.filter(l => l.key !== line.key).flatMap(l => { const t = l.text.toLowerCase(); return l.one ? [t, t.replace('# additional', 'an additional')] : [t]; }), neat = p => p === p.trim() && !/(^|o)f \w*$/.test(p), at = L.indexOf('#'), pre = L.slice(0, at), post = L.slice(at + 1).split('#')[0], asks = min > (line.one ? 1 : 0) && line.num, both = line.one ? one(L) : L;
    const runs = L.split(/[^a-z ]+/).map(r => r.trim()).filter(Boolean), num = atLeast(min || 1);
    const past = t => t && '(\\(\\S+\\))?' + esc(t); // the game searches the text with its ranges, "80(70-90) to maximum Life", so step over one
    for (const others of [[...rest, ...card], [...rest, ...card].filter(o => !o.includes(L))]) {
      if (asks) { for (let n = 6; n <= pre.length + post.length; n++) for (let a = 0; a <= Math.min(n, pre.length); a++) { const b = n - a; if (b > post.length) continue;
        const p = pre.slice(pre.length - a) + '#' + post.slice(0, b); if (neat(p) && !others.some(o => o.includes(p))) return esc(pre.slice(pre.length - a)) + num + past(post.slice(0, b)); }
        for (let n = 4; n <= 40 && runs.length > 1; n++) { const end = '.*' + runs.at(-1).slice(0, n).trim(); if (pre.length + n > 6 && !others.some(o => new RegExp(esc(pre) + '#' + end).test(o))) return esc(pre) + num + (pre ? '' : past(post)) + end; } continue; }
      for (let n = 7; n <= L.length; n++) for (const word of [true, false]) for (const r of runs) for (let i = 0; i + n <= r.length; i++) {
        const p = r.slice(i, i + n); if ((!word || !i || r[i - 1] === ' ') && neat(p) && p.includes(' ') && both.includes(p) && !others.some(o => o.includes(p))) return p; }
      for (let n = 4; n <= 40; n++) for (let i = 0; i < runs.length; i++) for (let j = i + 1; j < runs.length; j++) { // two pieces with a number between them: "adds.*fire d"
        const p = runs[i].slice(-n).trim() + '.*' + runs[j].slice(0, n).trim(), re = new RegExp(p); if (!others.some(o => re.test(o))) return p; }
    }
    const full = p => esc(p).replace(/#/g, '\\S+'); return asks ? esc(pre) + num + past(L.slice(at + 1)).replace(/#/g, '\\S+') : full(L).replace(/^\\S\+/, '').trim();
  }
  // s: { av: [keys to avoid], wt: [keys you want], n: { key: at least }, f: { number id: at least }, all: every wanted one, rarity: 'n' | 'm' | 'r', corrupted: 'yes' | 'no' }
  function search(kind, s, mods) {
    const all = lines(kind, mods), listed = new Set(all.map(l => one(l.text.toLowerCase()))), q = p => `"${p}"`, out = [],
      card = [...(CARD[kind] + '|' + COMMON).split('|'), ...(kind === 'gear' ? Object.values(mods?.implicits || {}).flat().flatMap(l => l.toLowerCase().replace(/\d+(\.\d+)?/g, '#').split('\n')).filter(l => !listed.has(one(l))) : [])];
    const find = (k, min) => piece(all.find(l => l.key === k) || all.find(l => l.one && one(l.key) === one(k)) || { key: k, text: k }, all, card, min), some = (l, min) => [...new Set(list(l).filter(k => k && (kind !== 'way' || !BONUS.test(k))).map(k => find(k, Math.min(9999, Math.floor(+min?.[k]) || 0))))];
    const av = some(s.av), wt = some(s.wt, s.n); if (av.length) out.push(q('!' + av.join('|'))); if (wt.length) out.push(...s.all ? wt.map(q) : [q(wt.join('|'))]);
    for (const [id, , pre, post] of NUMBERS[kind]) { const v = Math.floor(+s.f?.[id]); if (!(v > 0 && v < 1000)) continue; out.push(q(id === 'sockets' ? pre + ' s'.repeat(Math.min(v, 6)) : pre + atLeast(v) + post)); }
    if (/^[nmr]$/.test(s.rarity)) out.push(q('y: ' + s.rarity)); if (s.corrupted === 'yes') out.push(q('corrupted$')); else if (s.corrupted === 'no') out.push(q('!corrupted$'));
    return out.join(' ');
  }
  // What you marked, kept with the app's other choices. A waystone's marks are the ones its price check shows
  const load = (k, or) => { try { return JSON.parse(localStorage.getItem(k)) ?? or; } catch { return or; } }, list = l => Array.isArray(l) ? l.filter(k => typeof k === 'string') : [];
  const store = () => { const o = load('lootsmith.stash', {}); return o && typeof o === 'object' && !Array.isArray(o) ? { kind: o.kind, now: o.now || {}, saved: Array.isArray(o.saved) ? o.saved.filter(x => x?.s && typeof x.s === 'object') : [] } : { now: {}, saved: [] }; };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }, keep = o => put('lootsmith.stash', o); // a private browser window may not keep anything
  function read(kind) { const s = { ...store().now[kind] }; s.n ||= {}; s.f ||= {}; return kind === 'way' ? { ...s, av: list(load('lootsmith.avoid', AVOID_START)), wt: list(load('lootsmith.waywant', [])) } : { ...s, av: list(s.av), wt: list(s.wt) }; }
  function write(kind, s) { const o = store(); o.now[kind] = s; keep(o); if (kind === 'way') { put('lootsmith.avoid', s.av); put('lootsmith.waywant', s.wt); } }
  return { MAX, WAY, BONUS, AVOID_START, NUMBERS, KINDS, NAMES, key, atLeast, lines, item, piece, search, store, keep, read, write };
});
