// Temple planner: the board of Atziri's Temple, the same one under Guides and in the symbol's pop-up over the game (ingame.js).
// Room names, tiers and numbers: the game's own data (poe2db, Dec 2026). Rules: the wiki, GGG's patch notes and what players tested.
(root => {
  // stats: [text, tier 1, 2, 3, 4]. has: [from tier, to tier, text]. up: rooms that raise it from beside it. from: its lowest tier.
  const ROOMS = {
    path: { name: 'Path', tiers: [], stats: [], has: [], how: 'It joins every Path and room beside it by itself. A Generator is the exception: a Path has to have an open side facing it.' },
    garrison: { name: 'Garrison', icon: 'Garrison', up: ['commander', 'armoury'], tiers: ['Guardhouse', 'Barracks', 'Hall of War', 'Warrior Assembly'],
      stats: [['{0}% increased number of Monster Packs', 8, 12, 16, 20], ['Normal Monsters have {0}% increased Effectiveness', 0, 10, 15, 18]] },
    commander: { name: 'Commander', icon: 'Commander', up: ['garrison', 'transcendent'], tiers: ["Commander's Chamber", "Commander's Hall", "Commander's Headquarters", "Commander's Station"],
      stats: [['Rare Monsters have {0}% increased Effectiveness', 10, 25, 35, 40]] },
    armoury: { name: 'Armoury', icon: 'Armoury', up: ['smithy', 'alchemy'], tiers: ['Depot', 'Arsenal', 'Gallery', 'Royal Reserves'],
      stats: [['Humanoid Monsters have {0}% increased Effectiveness', 10, 25, 35, 40]],
      has: [[1, 2, 'Contains Equipment'], [3, 4, 'Contains Rare Equipment']] },
    smithy: { name: 'Smithy', icon: 'Smithy', up: ['golem'], tiers: ['Bronzeworks', 'Chamber of Iron', 'Golden Forge', 'Immaculate Forge'],
      stats: [['Chests have {0}% more Item Rarity', 15, 30, 45, 50]],
      has: [[1, 1, 'Contains the Forging Workbench which can be used to improve Quality of Equipment'], [2, 2, 'Contains the Forging Mechanism which can be used to add an Augment socket to Equipment'], [3, 4, 'Contains the Masterwork Forge which can be used to increase the Quality of an Equipment item that already has 20% Quality'], [4, 4, 'Unique Boss drops additional Infusers']] },
    generator: { name: 'Generator', icon: 'Generator', up: ['thaumaturge', 'sacrifice'], tiers: ['Dynamo', 'Shrine of Empowerment', 'Solar Nexus', 'Infinite Horizon'],
      stats: [['Construct Monsters have {0}% increased Effectiveness', 10, 25, 35, 40]],
      has: [[1, 4, 'Provides Power to nearby rooms, increasing in distance with Room tier'], [3, 4, 'Area contains 1 additional Royal Colossus']] },
    golem: { name: 'Golem Works', icon: 'GolemWorks', tiers: ['Workshop', 'Automaton Lab', 'Stone Legion', 'Precision of Science'],
      stats: [['{0}% increased effect of Temple Mods from Garrisons, Commanders, Armouries, Smithies, and Legion Barracks', 8, 15, 22, 25]],
      has: [[3, 4, 'Area contains 1 additional Royal Sentinel']] },
    spymaster: { name: 'Spymaster', icon: 'ViperSpymaster', tiers: ["Spymaster's Study", 'Hall of Shadows', 'Omnipresent Panopticon', 'Espionage Core'],
      stats: [['{0}% increased effect of Temple Mods from Generators, Synthflesh Labs, Flesh Surgeons, Transcendent Barracks, and Alchemy Labs', 8, 15, 22, 25]],
      has: [[1, 3, 'Room Tier can be increased by defeating other Spymasters'], [3, 4, 'Area contains 1 additional Unchained Beast']],
      how: 'It goes up when you defeat another Spymaster, so set its tier yourself.' },
    legion: { name: 'Legion Barracks', icon: 'ViperLegionBarracks', from: 2, up: ['armoury'], tiers: ["Viper's Loyals", 'Elite Legion', 'Unmatched Legionnaires'],
      stats: [['{0}% increased number of Rare Monsters', 0, 25, 35, 40]] },
    synth: { name: 'Synthflesh Lab', icon: 'Synthflesh', up: ['surgeon'], tiers: ['Prosthetic Research', 'Synthflesh Sanctum', 'Crucible of Transcendence', 'Supremacy of Function'],
      stats: [['Monsters grant {0}% increased Experience', 10, 20, 30, 35]] },
    surgeon: { name: 'Flesh Surgeon', icon: 'FleshSurgeon', up: ['synth'], tiers: ["Surgeon's Ward", "Surgeon's Theatre", "Surgeon's Symphony", 'Surgical Glory'],
      stats: [['Unique Monsters have {0}% increased Effectiveness', 10, 20, 30, 35]],
      has: [[3, 3, 'Contains the Transcension Device, allowing for Limb Modification'], [4, 4, 'Contains the Transcension Device, allowing for Limb Modification, which can be used twice']] },
    transcendent: { name: 'Transcendent Barracks', icon: 'TranscendentBarracks', from: 2, tiers: ['Steelflesh Quarters', 'Collective Legion', 'Chamber of the Perfected'],
      stats: [['{0}% increased number of Magic Monsters', 0, 25, 35, 40]] },
    alchemy: { name: 'Alchemy Lab', icon: 'AlchemyLab', up: ['thaumaturge'], tiers: ['Chamber of Souls', 'Core Machinarium', 'Grand Phylactory', 'Decorous Phylactory'],
      stats: [['{0}% increased Rarity of Items Dropped by Monsters', 10, 25, 35, 40], ['{0}% increased Gold found in this Area', 0, 0, 50, 60]],
      has: [[3, 4, 'Contains the Soul Core Infuser which can be used to modify Soul Cores'], [3, 4, 'Room Destabilises once device is used'], [4, 4, 'Unique Boss drops additional Soul Cores']] },
    thaumaturge: { name: 'Thaumaturge', icon: 'Thaumaturge', up: ['sacrifice'], tiers: ["Thaumaturge's Laboratory", "Thaumaturge's Cuttery", "Thaumaturge's Cathedral", "Thaumaturge's Culmination"],
      stats: [['{0}% increased effect of Temple Mods from Corruption Chambers, Treasure Vaults, and Sacrificial Chambers', 8, 15, 22, 25]],
      has: [[2, 2, 'Contains the Gemcutting Mechanism which can be used to increase the Quality of a Skill Gem'], [3, 4, 'Area contains 1 additional Quadrilla Sergeant'], [3, 4, 'Contains the Gem Corrupter which can be used to modify a Corrupted Skill Gem unpredictably'], [3, 4, 'Room Destabilises once device is used']] },
    corruption: { name: 'Corruption Chamber', icon: 'Corruption', up: ['thaumaturge', 'sacrifice'], tiers: ['Crimson Hall', 'Catalyst of Corruption', 'Locus of Corruption', 'Rapture of Corruption'],
      stats: [['Rare Monsters have {0}% increased chance of Monster Modifiers', 10, 25, 35, 40]],
      has: [[1, 2, 'Contains a Corruption Altar which can be used to Corrupt items'], [3, 4, 'Area contains 1 additional Corrupted Abomination'], [3, 4, 'Contains a Corruption Altar which can be used to modify Corrupted Equipment or Jewels unpredictably'], [3, 4, 'Room Destabilises once device is used']] },
    sacrifice: { name: 'Sacrificial Chamber', icon: 'SacrificialChamber', tiers: ['Altar of Sacrifice', 'Hall of Offerings', 'Apex of Oblation', 'Empyrean of Blood'],
      stats: [['{0}% increased amount of Rare Chests', 15, 30, 45, 50]],
      has: [[1, 4, 'Contains a Unique Item'], [3, 4, 'Area contains 1 additional High Priest'], [3, 4, 'Contains the Morphology Mechanism which can be used to modify Corrupted Unique Items'], [3, 4, 'Room Destabilises once device is used']],
      how: 'It goes up with Sacrifice Room cards, which remove another room, so set its tier yourself.' },
    vault: { name: 'Treasure Vault', icon: 'Vault', tiers: ['Sealed Vault'],
      stats: [['{0}% increased Rarity of Items Dropped by Monsters', 25]],
      has: [[1, 1, 'Contains a variety of valuable Chests based on surrounding Rooms'], [1, 1, 'Room Destabilises once the central Vault is opened']],
      how: 'It has one tier. What its chests hold depends on the rooms around it.' },
    // placed at the Architect's console, or there from the start
    architect: { name: "Architect's Chamber", icon: 'Architect', fixed: true, tiers: [], stats: [], has: [[1, 1, "Defeating the Architect allows use of Xipocado's Console which can be used to place various Restricted Rooms"], [1, 1, 'Defeating the Architect also unlocks Medallions']] },
    access: { name: 'Royal Access Chamber', icon: 'AccessChamber', fixed: true, tiers: [], stats: [], has: [[1, 1, "Completion unlocks access to Atziri's Chamber"], [1, 1, 'Room Destabilises once accessible']] },
    currency: { name: "Kishara's Vault", icon: 'RewardCurrency', fixed: true, tiers: [], stats: [], has: [[1, 1, 'Contains Rare Treasury Chests containing Currency'], [1, 1, 'Room Destabilises once accessible']] },
    gems: { name: 'Vault of Reverence', icon: 'RewardGem', fixed: true, tiers: [], stats: [], has: [[1, 1, 'Contains a Historic Chest containing a random Lineage Support Gem'], [1, 1, 'Room Destabilises once accessible']] },
    augments: { name: "Jiquani's Vault", icon: 'RewardSocketable', fixed: true, tiers: [], stats: [], has: [[1, 1, 'Contains a Rune Cache containing Runes'], [1, 1, 'Room Destabilises once accessible']] },
    tablets: { name: 'Tablet Research Vault', icon: 'RewardTablet', fixed: true, tiers: [], stats: [], has: [[1, 1, 'Contains the Corrupted Precursor Machine which allows the Corruption of a Tablet'], [1, 1, 'Room Destabilises once accessible']] },
    uniques: { name: 'Ancient Reliquary Vault', icon: 'RewardUnique', fixed: true, tiers: [], stats: [], has: [[1, 1, 'Contains a Reliquary Display which holds a Unique item'], [1, 1, 'Room Destabilises once accessible']] },
    extraction: { name: 'Extraction Chamber', icon: 'RewardExtract', fixed: true, tiers: [], stats: [], has: [[1, 1, 'Contains the Extraction Workbench which can be used to destroy an Equipment item, returning any Augments socketed in it'], [1, 1, 'Room Destabilises once accessible']] },
    terraform: { name: 'Terraforming Research', icon: 'BiomeForest', fixed: true, tiers: [], stats: [], has: [[1, 1, 'Area also counts as a Water, Mountain, Grass, Forest, Swamp or Desert Area'], [1, 1, 'Room Destabilises once accessible']] },
  };
  const FIXED = Object.keys(ROOMS).filter(id => ROOMS[id].fixed), CARDS = Object.keys(ROOMS).filter(id => !ROOMS[id].fixed);
  // What joins what besides Paths, the Architect and the rooms from his console, which join everything
  const JOINS = { garrison: ['commander', 'armoury', 'spymaster', 'synth'], commander: ['garrison', 'transcendent'], armoury: ['garrison', 'smithy', 'alchemy', 'legion'], smithy: ['armoury', 'golem'], generator: ['thaumaturge', 'sacrifice'],
    golem: ['smithy'], spymaster: ['garrison', 'legion'], legion: ['armoury', 'spymaster'], synth: ['garrison', 'surgeon', 'transcendent'], surgeon: ['synth'], transcendent: ['commander', 'synth'], alchemy: ['armoury', 'thaumaturge'],
    thaumaturge: ['alchemy', 'corruption', 'sacrifice', 'generator'], corruption: ['thaumaturge', 'sacrifice'], sacrifice: ['thaumaturge', 'corruption', 'generator'], vault: [] };
  const POWERED = ['smithy', 'golem', 'synth', 'transcendent'], ONE = ['architect', 'sacrifice', 'access']; // ONE: a temple has one of these at most
  const BOOST = { golem: ['garrison', 'commander', 'armoury', 'smithy', 'legion'], spymaster: ['generator', 'synth', 'surgeon', 'transcendent', 'alchemy'], thaumaturge: ['corruption', 'vault', 'sacrifice'] };

  // The board: 81 tiles, A1 to I1 first. A tile is empty or { id, mask (a Path's open sides), t (a tier you set), m (raised with a Medallion) }
  const DOOR = 76, TOP = 4, SIDES = [[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0]], SHAPES = [15, 7, 14, 13, 11, 5, 10, 3, 6, 12, 9]; // DOOR: E9, always a Path. TOP: E1, below Atziri
  const at = i => 'ABCDEFGHI'[i % 9] + (1 + Math.floor(i / 9));
  const NEAR = Array.from({ length: 81 }, (_, i) => SIDES.map(([side, x, y]) => [side, i % 9 + x, Math.floor(i / 9) + y]).filter(([, x, y]) => x >= 0 && x < 9 && y >= 0 && y < 9).map(([side, x, y]) => [y * 9 + x, side]));
  const back = side => side > 2 ? side / 4 : side * 4, start = () => { const b = Array(81).fill(null); b[DOOR] = { id: 'path', mask: 15 }; b[22] = { id: 'architect' }; return b; };
  const beside = (b, i, id) => NEAR[i].filter(([j]) => b[j]?.id === id).length;
  function joined(b, i, j, side) {
    const x = b[i], y = b[j]; if (!x || !y) return false;
    for (const [g, p, s] of [[x, y, back(side)], [y, x, side]]) if (g.id === 'generator' && p.id === 'path') return !!(p.mask & s);
    return [x, y].some(c => c.id === 'path' || ROOMS[c.id].fixed) || JOINS[x.id].includes(y.id);
  }
  const links = (b, i) => NEAR[i].filter(([j, side]) => joined(b, i, j, side)).map(([j]) => j);
  const reach = (b, from = DOOR) => { const seen = new Set([from]); for (const i of seen) for (const j of links(b, i)) seen.add(j); return seen; };

  function tiers(b, four) {
    const top = four ? 4 : 3, t = Array(81).fill(0), count = Array(81).fill(0), wires = new Set();
    const set = (i, n) => { const c = b[i], r = ROOMS[c.id]; t[i] = Math.min(r.tiers.length === 1 ? 1 : top, Math.max(r.from || 1, n) + (c.m ? 1 : 0)); };
    const kinds = i => ROOMS[b[i].id].up.filter(id => beside(b, i, id)).length, highest = (i, id) => Math.max(1, ...NEAR[i].filter(([j]) => b[j]?.id === id).map(([j]) => t[j]));
    const all = (ids, f) => b.forEach((c, i) => { if (c && ids.includes(c.id)) set(i, f(i)); });
    all(['sacrifice', 'spymaster'], i => b[i].t || 1); all(['vault'], () => 1);
    all(['generator', 'garrison', 'corruption', 'armoury'], i => 1 + kinds(i)); all(['legion'], i => 2 + kinds(i)); all(['alchemy'], i => 1 + Math.min(2, beside(b, i, 'thaumaturge')));
    all(['commander'], i => Math.min(3, beside(b, i, 'garrison') + beside(b, i, 'transcendent')));
    b.forEach((c, i) => { if (c?.id !== 'generator') return; const far = new Map([[i, 0]]), range = Math.min(5, t[i] + 2); // 3, 4 or 5 tiles, along Paths only
      for (const [p, d] of far) { if (p !== i && b[p].id !== 'path') continue; if (p !== i) wires.add(p); if (d < range) for (const j of links(b, p)) if (!far.has(j) && (b[j].id === 'path' || p !== i && POWERED.includes(b[j].id))) { far.set(j, d + 1); if (b[j].id !== 'path') count[j]++; } } });
    all(['smithy', 'synth'], i => 1 + kinds(i) + (count[i] ? 1 : 0)); all(['golem'], i => 1 + Math.min(2, count[i])); all(['transcendent'], i => 2 + (count[i] ? 1 : 0));
    all(['surgeon'], i => 1 + kinds(i) + (NEAR[i].some(([j]) => b[j]?.id === 'synth' && count[j]) ? 1 : 0)); all(['thaumaturge'], i => highest(i, 'sacrifice'));
    return { t, count, wires };
  }

  // What the whole temple gives. The first three rooms of a kind count in full, highest tier first; the fourth for half, the fifth for a quarter and so on.
  // shortcut: that share and the Generator's reach come from players' tests (0.9 per room until 1.0.1, half since), and Atlas passives are left out; use official numbers if GGG publishes them
  function totals(b, t, on) {
    const of = {}, share = {}, sums = new Map(), boost = {};
    for (const i of [...on].filter(i => ROOMS[b[i].id].stats.length).sort((x, y) => t[y] - t[x])) { const l = of[b[i].id] ||= []; l.push(i); share[i] = 0.5 ** Math.max(0, l.length - 3); }
    const sum = (id, s) => of[id].reduce((n, i) => n + (s[t[i]] || 0) * share[i], 0);
    for (const [id, list] of Object.entries(BOOST)) if (of[id]) for (const x of list) boost[x] = sum(id, ROOMS[id].stats[0]) / 100;
    for (const id of CARDS) if (of[id]) for (const s of ROOMS[id].stats) { const n = sum(id, s) * (1 + (boost[id] || 0)); if (n) sums.set(s[0], (sums.get(s[0]) || 0) + n); }
    return { share, sums: [...sums].map(([text, n]) => text.replace('{0}', Math.round(n))) };
  }

  // Which tiles the console lights up for a card
  const SLOTS = { alchemy: 2 }, PAIR = { alchemy: 'armoury', armoury: 'alchemy', thaumaturge: 'corruption', corruption: 'thaumaturge' }, TURNS = { garrison: ['spymaster', 'synth'], spymaster: ['garrison'], synth: ['garrison', 'legion'] };
  function fits(b, i, id, mask = 15, on = reach(b), t = tiers(b).t) {
    if (b[i] || ROOMS[id].fixed || id === 'legion' || id === 'transcendent' || id === 'sacrifice' && b.some(c => c?.id === 'sacrifice')) return false;
    const by = NEAR[i].filter(([j]) => on.has(j)), all = NEAR[i].filter(([j]) => b[j]);
    if (id === 'path') return by.some(([j, side]) => b[j].id === 'path' && mask & side);
    if (id === 'generator') return by.some(([j, side]) => b[j].id === 'path' && b[j].mask & back(side));
    const chain = j => { const seen = new Set([j]); for (const p of seen) { if (b[p].id === 'commander') return true; if (b[p].id !== 'path') for (const q of links(b, p)) seen.add(q); } return false; };
    if (id === 'spymaster' && all.some(([j]) => b[j].id === 'garrison' && chain(j))) return false;
    if (id === 'garrison' && beside(b, i, 'spymaster') && (beside(b, i, 'synth') || beside(b, i, 'commander'))) return false;
    if (id === 'synth' && all.some(([j]) => b[j].id === 'garrison' && t[j] > 1 || b[j].id === 'legion' && beside(b, j, 'spymaster') && !by.some(([p]) => b[p].id === 'path'))) return false;
    if (PAIR[id]) { const l = all.filter(([j]) => b[j].id === PAIR[id]); if (l.length > 1 || l.some(([j]) => beside(b, j, id))) return false; }
    const up = (a, z) => (ROOMS[a].up || []).includes(z);
    return by.some(([j]) => { const n = b[j].id; if (n === 'path') return true; if ((TURNS[id] || []).includes(n)) return true; if (ROOMS[n].fixed || !JOINS[id].includes(n)) return false;
      return up(id, n) || up(n, id) && beside(b, j, id) < (SLOTS[n] || 1); });
  }
  // Placing a card, and what it turns the rooms beside it into. A planner lets you put it anywhere.
  function put(b, i, id, mask = 15) {
    const t = tiers(b).t, n = b.map(c => c && ONE.includes(id) && c.id === id ? null : c), turn = (j, to) => { const { m } = n[j]; n[j] = m ? { id: to, m } : { id: to }; };
    n[i] = id === 'path' ? { id, mask } : { id };
    if (id === 'garrison') { if (beside(n, i, 'synth')) turn(i, 'transcendent'); else if (beside(n, i, 'spymaster')) turn(i, 'legion'); }
    if (id === 'spymaster') for (const [j] of NEAR[i]) if (n[j]?.id === 'garrison' && !beside(n, j, 'commander')) turn(j, 'legion');
    if (id === 'synth') for (const [j] of NEAR[i]) if (n[j]?.id === 'garrison' && t[j] === 1 || n[j]?.id === 'legion') turn(j, 'transcendent');
    return n;
  }

  // The tiles beside a room where this card can go next and joins it
  function nextTo(b, i, id, mask = 15, t = tiers(b).t) {
    const on = reach(b, i); return NEAR[i].map(([j]) => j).filter(j => !b[j] && fits(b, j, id, mask, on, t) && links(put(b, j, id, mask), i).includes(j));
  }
  // How rooms change each other, for the information box: what increases this room's tier, which rooms it increases, and what turns into something else
  const HOW = { 'commander garrison': 'Two Garrisons or Transcendent Barracks make the Commander tier 2, three make it tier 3', 'commander transcendent': 'Two Garrisons or Transcendent Barracks make the Commander tier 2, three make it tier 3', 'golem generator': '+1 tier, or +2 with two Generators. The power comes along Paths',
    'surgeon synth': '+1 tier, or +2 when that Lab has power from a Generator', 'alchemy thaumaturge': '+1 tier each, up to two', 'thaumaturge sacrifice': 'Same tier as the Sacrificial Chamber' };
  const raisedBy = id => [...ROOMS[id].up || [], ...POWERED.includes(id) ? ['generator'] : []].map(x => [x, HOW[id + ' ' + x] || (x === 'generator' ? '+1 tier. The power comes along Paths' : '+1 tier')]);
  const raises = id => CARDS.flatMap(k => raisedBy(k).filter(([x]) => x === id).map(([, how]) => [k, how]));
  const CHANGES = [['garrison', 'spymaster', 'The Garrison becomes Legion Barracks'], ['garrison', 'synth', 'A tier 1 Garrison becomes Transcendent Barracks'], ['legion', 'synth', 'The Legion Barracks become Transcendent Barracks']];
  const changes = id => CHANGES.filter(c => c[0] === id || c[1] === id).map(([a, z, what]) => [a === id ? z : a, what]);
  const attached = id => [...new Set([...JOINS[id] || [], ...changes(id).map(([x]) => x)])]; // besides Paths

  // ---- saved, and shared by the app and the pop-up ----
  const KEY = 'lootsmith.temple';
  function read(text) { // anything that isn't a plan of ours is left out
    let p; try { p = JSON.parse(text); } catch {} const b = start(); if (!p || typeof p.b !== 'object' || !p.b) return { b, four: false }; b[22] = null;
    for (const [k, c] of Object.entries(p.b)) { const i = +k; if (!(i in b) || i === DOOR || !c || !Object.hasOwn(ROOMS, c.id) || ONE.includes(c.id) && b.some(x => x?.id === c.id)) continue;
      b[i] = c.id === 'path' ? { id: 'path', mask: SHAPES.includes(c.mask) ? c.mask : 15 } : { id: c.id, ...(c.m && ROOMS[c.id].tiers.length > 1 ? { m: 1 } : {}), ...([2, 3, 4].includes(c.t) ? { t: c.t } : {}) }; }
    return { b, four: !!p.four };
  }
  const write = p => JSON.stringify({ b: Object.fromEntries(p.b.map((c, i) => [i, c]).filter(([i, c]) => c && i !== DOOR)), four: p.four });
  const Temple = root.Temple = { ROOMS, CARDS, FIXED, NEAR, at, start, joined, reach, tiers, totals, fits, put, nextTo, attached, raisedBy, raises, changes, read, write };
  if (typeof module !== 'undefined') module.exports = Temple;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const T = s => window.Lang ? Lang.T(s) : s, esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pic = id => `https://cdn.poe2db.tw/image/Art/2DArt/UIImages/InGame/Incursion2/RoomIcons/Icon${ROOMS[id]?.icon || id}.webp`;
  const X = 83, Y = 70, W = 0.62, pt = (u, v) => [(u - v) * X, (u + v) * Y], box = (x, y, w, h, more = '') => `<rect x="${+x.toFixed(3)}" y="${+y.toFixed(3)}" width="${+w.toFixed(3)}" height="${+h.toFixed(3)}"${more}/>`;
  const css = document.createElement('style'); css.textContent = `
    .tp { display:grid; grid-template-columns:minmax(0, 1fr) 360px; gap:16px 20px; align-items:start; color:#e6e1dc; } .tp > div { min-width:0; } .tp p { margin:0; } .tp-side { grid-column:1 / -1; display:grid; grid-template-columns:minmax(0, 1fr) 360px; gap:16px 20px; align-items:start; }
    @media (min-width:1500px) { .tp:not(.small) { grid-template-columns:330px minmax(0, 1fr) 360px; } .tp:not(.small) .tp-pick { order:-1; } .tp:not(.small) .tp-side { grid-column:auto; grid-template-columns:minmax(0, 1fr); } #guide-temple { max-width:1600px; } }
    .tp-board { position:relative; border-radius:14px; background:radial-gradient(70% 70% at 50% 45%, #26231f, #100e0d 78%); } .tp-board svg { display:block; width:100%; height:auto; touch-action:manipulation; -webkit-user-select:none; user-select:none; }
    .tp-hit { fill:transparent; cursor:pointer; outline:none; } .tp-hit.lit { fill:#6fc7b61f; stroke:#6fc7b6b0; stroke-width:.03; } .tp-hit.sel { stroke:#fff3dc; stroke-width:.045; } .tp-hit:hover, .tp-hit:focus-visible { fill:#7fe0f424; stroke:#7fe0f4; stroke-width:.045; }
    .tp-bar { display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; margin:0 0 10px; } .tp .tp-bar input { flex:none; width:auto; padding:0; } .tp-bar label { display:flex; align-items:center; gap:6px; font-size:14px; cursor:pointer; } .tp-bar small { margin-left:auto; color:#b9b2ab; font-size:13px; }
    .tp-box { padding:14px 16px; background:#1c1714; border-radius:12px; } .tp h3 { margin:0 0 8px; font:700 18px/1.2 var(--display); color:#fff3dc; } .tp h4 { margin:12px 0 6px; font:600 13.5px var(--text); color:#b9b2ab; }
    .tp-cards { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:4px; } .tp-cards button { display:flex; align-items:center; gap:7px; min-width:0; min-height:36px; padding:3px 8px 3px 5px; border-color:transparent; background:#ffffff0a; color:#e6e1dc; font:500 13.5px/1.15 var(--text); text-align:left; } .tp-cards button:hover { background:#ffffff1a; color:#fff; } .tp-cards button[aria-pressed=true] { background:#dcb774; color:#17110b; font-weight:700; }
    .tp-cards img, .tp-cards svg { flex:none; width:28px; height:28px; object-fit:contain; } .tp-cards span { min-width:0; overflow-wrap:break-word; hyphens:auto; } .tp:not(.small) .tp-board svg { max-height:max(480px, calc(100vh - 290px)); }
    .tp-info { min-height:150px; } .tp-info h3 small { font:500 14px var(--text); color:#d9b36b; } .tp-rows { margin:0; padding:0; list-style:none; } .tp-rows li { padding:5px 0; font-size:14.5px; line-height:1.4; } .tp-rows li + li { border-top:1px solid #ffffff14; } .tp-rows b { font-weight:600; color:#e6cf9a; }
    .tp-info p { margin-top:8px; font-size:14px; line-height:1.45; color:#c9c2bb; } .tp-info p.bad { color:#ff9f87; } .tp-info p.pow { color:#7fe0f4; } .tp-do { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:12px; } .tp-do button[aria-pressed=true] { background:#dcb774; color:#17110b; } .tp-do > span { font-size:14px; color:#c9c2bb; }
    .tp-do .shape { padding:2px; line-height:0; } .tp-do .shape svg { width:26px; height:24px; } .tp-note { margin-top:10px !important; font-size:12.5px; line-height:1.4; color:#b9b2ab; }
    .tp-pick h3, .tp-pick h4 { display:flex; justify-content:space-between; align-items:baseline; gap:8px; } .tp-why { font:500 12.5px/1.2 var(--text); color:#8fd6c8; text-align:right; }
    .tp-paths { display:grid; grid-template-columns:repeat(6, 1fr); gap:4px; margin-bottom:14px; } .tp-paths button { display:grid; place-items:center; min-width:0; min-height:0; padding:3px 0; border-color:transparent; background:#ffffff0a; } .tp-paths button:hover { background:#ffffff1a; } .tp-paths button[aria-pressed=true] { background:#dcb774; } .tp-paths svg { width:38px; height:32px; }
    .tp-pick [data-card] { transition:opacity .12s; } .tp-pick.choosing [data-card]:not(.next) { opacity:.35; } .tp-pick.choosing [data-card].next { box-shadow:inset 0 0 0 1.5px #6fc7b6; background:#6fc7b62e; color:#fff; } .tp-pick.choosing [data-card].next[aria-pressed=true] { background:#dcb774; color:#17110b; }
    .tp-info h4 { margin-top:12px; color:#fff3dc; } .tp-join { display:grid; grid-template-columns:26px 1fr; gap:4px 9px; align-items:center; font-size:14px; line-height:1.25; } .tp-join img, .tp-join svg { width:26px; height:26px; object-fit:contain; } .tp-join b { display:block; font-weight:600; color:#f3e3c4; } .tp-join small { display:block; color:#b9b2ab; font-size:12.5px; }
    body.wide { .tp.small { display:grid; grid-template-columns:304px minmax(0, 1fr) 300px; gap:10px; align-items:stretch; } .tp.small .tp-pick { order:-1; } .tp.small .tp-box, .tp.small .tp-pick .tp-box { margin-top:0; }
      .tp.small .tp-side { position:relative; display:block; grid-column:auto; } .tp.small .tp-fill { position:absolute; inset:0; display:flex; flex-direction:column; gap:8px; } .tp.small .tp-info { flex:1; min-height:0; overflow-y:auto; } .tp.small .tp-sum { flex:none; max-height:34%; overflow-y:auto; }
      .tp.small .tp-cards button { min-height:31px; padding:1px 6px 1px 4px; } .tp.small .tp-cards img { width:26px; height:26px; } .tp.small .tp-paths { margin-bottom:8px; } .tp.small .tp-paths svg { width:36px; height:28px; } .tp.small h4 { margin:8px 0 5px; } } .tp.small .tp-board { border-radius:10px; } .tp.small .tp-box { padding:9px 11px; background:#ffffff0d; border-radius:10px; } .tp.small .tp-box { margin-top:7px; } .tp.small h3 { margin-bottom:5px; font-size:15px; color:var(--gold-hi); } .tp.small .tp-bar { margin:0 0 6px; gap:4px 8px; } .tp.small .tp-bar button { padding:3px 10px; font-size:13px; } .tp.small .tp-bar label { font-size:13px; }
    .tp.small .tp-cards { gap:3px; }
    .tp.small .tp-info { min-height:0; } .tp.small .tp-rows li { padding:3px 0; font-size:13.5px; line-height:1.3; } .tp.small .tp-info p { margin-top:5px; font-size:13px; line-height:1.35; } .tp.small .tp-do { margin-top:7px; } .tp.small .tp-do button:not(.shape) { padding:3px 10px; font-size:13px; }
    @media (max-width:1100px) { .tp, .tp-side { grid-template-columns:minmax(0, 1fr) 320px; gap:14px; } } @media (max-width:860px) { .tp, .tp-side { grid-template-columns:minmax(0, 1fr); } .tp-cards button { min-height:42px; } }`;
  document.head.append(css);

  // A room's lines at one tier
  const lines = (id, t) => { const r = ROOMS[id]; return [...r.stats.filter(s => s[t]).map(s => s[0].replace('{0}', s[t])), ...(r.has || []).filter(h => h[0] <= t && t <= h[1]).map(h => h[2])]; };
  // "Tier" of a room is another word in Spanish than the tier of a modifier
  const tier = n => window.Lang ? Lang.T('Temple tier ' + n) : 'Tier ' + n, tierTag = (n, tag = 'span', more = '') => `<${tag}${more} data-say="Temple tier ${n}">Tier ${n}</${tag}>`;
  const tierName = (id, t) => ROOMS[id].tiers[t - (ROOMS[id].from || 1)] || '';
  const ways = m => `${SIDES.filter(([side]) => m & side).length}-way Path`;
  const rows = l => l.length ? `<ul class="tp-rows">${l.map(x => `<li>${x}</li>`).join('')}</ul>` : '';
  const little = mask => { // a Path as a small picture
    const s = SIDES.filter(x => mask & x[0]); return `<svg viewBox="-86 -4 172 148" aria-hidden="true"><g transform="matrix(${X},${Y},${-X},${Y},0,0)"><rect width="1" height="1" fill="#0b0807"/><g fill="#d9b36b"><rect x=".34" y=".34" width=".32" height=".32"/>${s.map(([, x, y]) => box(x > 0 ? 0.5 : x ? 0 : 0.34, y > 0 ? 0.5 : y ? 0 : 0.34, x ? 0.5 : 0.32, y ? 0.5 : 0.32)).join('')}</g></g></svg>`; };

  // The stone border: our own drawing in the manner of the console, each block with one to five dots
  const stones = (() => {
    const l = [[-W, -W, W, W], [9, -W, W, W], [-W, 9, W, W], [9, 9, W, W]]; for (let i = 0; i < 9; i++) { l.push([-W, i, W, 1], [9, i, W, 1]); if (i !== 4) l.push([i, -W, 1, W], [i, 9, 1, W]); }
    for (const v of [-1 - W, 10]) l.push([4 - W, v, W, W], [4, v, 1, W], [5, v, W, W]); for (const v of [-1, 9 + W]) l.push([4 - W, v, W, 1 - W], [5, v, W, 1 - W]);
    const g = 0.025, block = ([x, y, w, h], n) => { const long = Math.max(w, h) === 1, dots = long ? 1 + (n * 7 + 3) % 5 : 0, d = [...Array(dots)].map((_, k) => { const a = 0.5 + (k - (dots - 1) / 2) * 0.15; return `<circle cx="${(x + (w === 1 ? a : w / 2)).toFixed(3)}" cy="${(y + (h === 1 ? a : h / 2)).toFixed(3)}" r=".045"/>`; }).join('');
      return box(x + g, y + g, w - 2 * g, h - 2 * g, ` fill="${['#3b3934', '#36342f', '#403d37'][n % 3]}" stroke="#4f4b42" stroke-width=".018"`) + (d && `<g fill="#6d685d">${d}</g>`); };
    const flat = `matrix(${X},${Y},${-X},${Y},0,0)`, shade = (dy, c) => `<g transform="translate(0 ${dy})"><g transform="${flat}" fill="${c}">${l.map(b => box(...b)).join('')}</g></g>`;
    return shade(26, '#5c4a2b') + shade(21, '#191714') + `<g transform="${flat}">${l.map(b => box(...b, ' fill="#141210"')).join('')}${l.map(block).join('')}${box(0, 0, 9, 9, ' fill="#131211"')}${box(4, -1, 1, 1, ' fill="#131211"')}${box(4, 9, 1, 1, ' fill="#131211"')}
      ${Array.from({ length: 81 }, (_, i) => box(i % 9 + 0.04, Math.floor(i / 9) + 0.04, 0.92, 0.92, ' fill="#1b1a18" stroke="#2b2a27" stroke-width=".018"') + box(i % 9 + 0.3, Math.floor(i / 9) + 0.3, 0.4, 0.4, ' rx=".08" fill="none" stroke="#24231f" stroke-width=".03"')).join('')}</g>`;
  })();
  function board(p, view, on, small) {
    const { b } = p, { t, count, wires } = view, gold = [], fill = [], over = [], E = 0.05; // gold goes under the fill, so what joins has one outline
    const shape = (u, v, id, arms, off) => { const a = id === 'path' ? 0.29 : 0.13, k = id === 'path' ? 0.21 : 0.16, col = off ? '#a2503c' : '#b39650', floor = off ? '#2a1d18' : '#332b1b';
      gold.push(`<g fill="${col}">${box(u + a - E, v + a - E, 1 - 2 * a + 2 * E, 1 - 2 * a + 2 * E)}`, ...arms.map(([x, y]) => arm(u, v, x, y, k + E)), '</g>'); fill.push(`<g fill="${floor}">${box(u + a, v + a, 1 - 2 * a, 1 - 2 * a)}`, ...arms.map(([x, y]) => arm(u, v, x, y, k)), '</g>'); };
    const arm = (u, v, x, y, k) => x ? box(u + (x > 0 ? 0.5 : 0), v + 0.5 - k, 0.5, 2 * k) : box(u + 0.5 - k, v + (y > 0 ? 0.5 : 0), 2 * k, 0.5);
    const icon = (u, v, id, more = '') => { const [x, y] = pt(u + 0.5, v + 0.5), s = small ? 88 : 78; return `<image href="${pic(id)}" x="${x - s / 2}" y="${y - s / 2 - (small ? 8 : 5)}" width="${s}" height="${s}"${more}/>`; };
    b.forEach((c, i) => { if (!c) return; const u = i % 9, v = Math.floor(i / 9), off = !on.has(i) && !ROOMS[c.id].fixed;
      const open = new Set(links(b, i)), arms = SIDES.filter(([side, x, y]) => { const n = NEAR[i].find(q => q[1] === side); return i === DOOR && side === 4 || i === TOP && side === 1 || (n && open.has(n[0])) || c.id === 'path' && c.mask & side && !(n && b[n[0]]); }).map(([, x, y]) => [x, y]);
      shape(u, v, c.id, arms, off); if (c.id === 'path') { if (wires.has(i)) { const [x, y] = pt(u + 0.5, v + 0.5); over.push(`<path d="M${x} ${y - 13}l15 13-15 13-15-13z" fill="#7fe0f4"/>`); } return; }
      over.push(icon(u, v, c.id, off ? ' opacity=".5"' : '')); if (!t[i]) return;
      const [x, y] = pt(u + 0.5, v + 0.5), s = small ? 42 : 30; over.push(`<g transform="translate(${x} ${y + 45})"><circle r="${s * 0.55}" fill="#120e0b" stroke="${count[i] ? '#7fe0f4' : c.m ? '#fff3dc' : '#b39650'}" stroke-width="3"/><text y="${s * 0.34}" text-anchor="middle" font-size="${s}" font-weight="700" fill="${count[i] ? '#bdf1fb' : '#ffe6b3'}">${t[i]}</text></g>`); });
    shape(4, -1, 'atziri', b[TOP] ? [[0, 1]] : [], false); over.push(icon(4, -1, 'Atziri', b[TOP] && on.has(TOP) ? '' : ' opacity=".55"'));
    return `<svg viewBox="-866 -104 1732 1512" role="group" aria-label="The temple’s tiles">${stones}<g transform="matrix(${X},${Y},${-X},${Y},0,0)">
      <circle cx="4.5" cy="9.5" r=".38" fill="#332b1b" stroke="#b39650" stroke-width=".05"/>${gold.join('')}<g fill="#b39650">${box(4.24, 9, 0.52, 0.45)}</g>${fill.join('')}<g fill="#332b1b">${box(4.29, 9, 0.42, 0.5)}</g></g>${over.join('')}<g transform="matrix(${X},${Y},${-X},${Y},0,0)" class="tp-tiles"></g></svg>`;
  }

  function mount(el, small) {
    let p = read(localStorage.getItem(KEY)), hand = '', mask = 15, sel = -1, hover = null, past = [], view, on, sum; if (el._tp) return el._tp(); // already there: only up to date
    const $ = q => el.querySelector(q), name = id => T(ROOMS[id].name);
    el.innerHTML = `<div class="tp${small ? ' small' : ''}"><div><div class="tp-bar"><button data-tp="undo">Undo</button><button data-tp="clear">Clear all</button><label title="For the Atlas passive Transcendent Progress"><input type="checkbox" data-tp="four"> Rooms can reach tier 4</label><small></small></div><div class="tp-board"></div></div>
      <div class="tp-pick"><div class="tp-box"><h3><span>Paths</span><small class="tp-why" role="status"></small></h3><div class="tp-paths">${SHAPES.map(m => `<button data-card="path" data-mask="${m}" aria-pressed="false" title="${ways(m)}" aria-label="${ways(m)}">${little(m)}</button>`).join('')}</div><h3>Rooms</h3><div class="tp-cards"></div><h4>From the Architect</h4><div class="tp-cards"></div></div></div>
      <div class="tp-side">${small ? '<div class="tp-fill">' : ''}<div class="tp-box tp-info"></div><div class="tp-box tp-sum"></div>${small ? '</div>' : ''}</div></div>`;
    el.querySelectorAll('.tp-cards').forEach((g, k) => { g.innerHTML = (k ? FIXED : CARDS.filter(id => id !== 'path')).map(id => `<button data-card="${id}" aria-pressed="false"><img src="${pic(id)}" alt="" loading="lazy"><span>${esc(ROOMS[id].name)}</span></button>`).join(''); });

    function info() {
      const box = $('.tp-info'), i = typeof hover === 'number' ? hover : hover ? -1 : sel, id = typeof hover === 'string' ? hover : i >= 0 && p.b[i] ? p.b[i].id : i < 0 ? hand : '';
      if (!id) { box.innerHTML = hand && i >= 0 ? `<h3><span>${esc(ROOMS[hand].name)}</span> <small translate="no">${at(i)}</small></h3><p>${lit(i) || ROOMS[hand].fixed || ['legion', 'transcendent'].includes(hand) ? ONE.includes(hand) && p.b.some(c => c?.id === hand) ? 'Click to move it here. A temple can only have one.' : 'Click to place it here.' : 'The console doesn’t light up this tile for it yet, but you can still plan it here.'}</p>`
        : '<h3>Plan your temple</h3><p>Pick a room, then click a tile. The tiles your console would light up have a green edge.</p><p>Point at a room on the map: everything that can go next to it lights up in the list. Click the room to keep it lit, or to change it. Right-click a tile to clear it.</p>'; return; }
      const r = ROOMS[id], c = i >= 0 && p.b[i], t = c ? view.t[i] : 0; let h, gives = '';
      if (c) { h = `<h3><span>${esc(r.name)}</span> <small>${t ? `${tierTag(t)}${tierName(id, t) ? ` · <span>${esc(tierName(id, t))}</span>` : ''} · ` : ''}<span translate="no">${at(i)}</span></small></h3>${rows(lines(id, t || 1).map(esc))}`;
        if (!on.has(i)) h += r.fixed ? '<p>Not joined to the entrance yet.</p>' : '<p class="bad">Not joined to the entrance, so what it gives doesn’t count.</p>'; else if (sum.share[i] < 1) h += `<p class="bad">You have more than three of these, so this one counts for ${+(sum.share[i] * 100).toFixed(1)}%.</p>`;
        if (view.count[i]) h += '<p class="pow">It has power from a Generator.</p>'; }
      else { const from = r.from || 1, n = r.tiers.length; h = `<h3>${esc(r.name)}</h3>`; if (r.tiers.length) gives = '<h4>What it gives</h4>' + (n > 1 ? rows([...Array(n)].map((_, k) => `${tierTag(from + k, 'b')}<br>${lines(id, from + k).map(x => `<span>${esc(x)}</span>`).join('<br>')}`)) : rows(lines(id, 1).map(esc))); else h += rows(lines(id, 1).map(esc)); }
      if (ONE.includes(id)) h += '<p class="pow">A temple can only have one. Placing it again moves it.</p>';
      const group = (title, list) => list.length ? `<h4>${title}</h4><div class="tp-join">${list.map(([x, what]) => `<img src="${pic(x)}" alt=""><div><b>${esc(ROOMS[x].name)}</b><small>${what}</small></div>`).join('')}</div>` : '';
      h += group(`These increase the tier of the ${esc(r.name)}`, raisedBy(id)) + group(`The ${esc(r.name)} ${id === 'transcendent' ? 'increase' : 'increases'} the tier of these`, raises(id)) + group('These change when they are next to each other', changes(id));
      if (r.how) h += `<h4>${id === 'path' ? 'Good to know' : 'How its tier works'}</h4><p>${esc(r.how)}</p>`;
      h += '<h4>Can go right next to it</h4>' + (id === 'path' || r.fixed ? '<p>Every Path and every room.</p>' : `<p>${['path', ...attached(id)].map(x => `<span>${esc(ROOMS[x].name)}</span>`).join(', ')}</p><p>Any other room needs a Path in between.</p><p>${id === 'generator' ? 'A Path’s open side has to face the Generator.' : 'A new Path also has to touch another Path.'}</p>`) + gives;
      if (c && i === sel && i !== DOOR) { h += '<div class="tp-do">' + (id === 'path' ? SHAPES.map(m => `<button class="shape" data-mask="${m}" aria-pressed="${c.mask === m}" title="Open sides of this Path" aria-label="Open sides of this Path">${little(m)}</button>`).join('') : '')
        + (id === 'spymaster' || id === 'sacrifice' ? (p.four ? [1, 2, 3, 4] : [1, 2, 3]).map(n => `${tierTag(n, 'button', ` data-tier="${n}" aria-pressed="${Math.min(p.four ? 4 : 3, c.t || 1) === n}"`)}`).join('') : '') + (r.tiers.length > 1 ? `<button data-tp="medal" aria-pressed="${!!c.m}"${!c.m && t >= (p.four ? 4 : 3) ? ' disabled title="This room is already at its highest tier"' : ' title="Each room can be raised once with it"'}>Quipolatl’s Medallion: +1 tier</button>` : '') + '<button data-tp="rm">Remove</button></div>'; }
      box.innerHTML = h;
    }
    // The cards that can go next to the room you point at, or the one you clicked, light up in the list
    function choose() {
      const i = typeof hover === 'number' && p.b[hover] ? hover : sel, pick = $('.tp-pick'), c = i >= 0 && p.b[i]; let any = 0;
      pick.classList.toggle('choosing', !!c); el.querySelectorAll('.tp-pick [data-card]').forEach(x => { const yes = !!c && nextTo(p.b, i, x.dataset.card, +x.dataset.mask || 15, view.t).length > 0; any += yes; x.classList.toggle('next', yes); });
      $('.tp-why').textContent = !c ? '' : any ? 'Lit up: fits next to it' : 'Nothing fits next to it';
    }
    const lit = i => !!hand && fits(p.b, i, hand, mask, on, view.t);
    function draw() {
      view = tiers(p.b, p.four); on = reach(p.b); sum = totals(p.b, view.t, on); const was = document.activeElement, now = el.contains(was) && was.dataset, key = now && ['i', 'card', 'mask', 'tier', 'tp'].find(k => now[k]), had = key && `[data-${key}="${now[key]}"]`, tab = sel >= 0 ? sel : DOOR;
      $('.tp-board').innerHTML = board(p, view, on, small || innerWidth < 860);
      $('.tp-tiles').innerHTML = p.b.map((c, i) => `<rect class="tp-hit${i === sel ? ' sel' : ''}${lit(i) ? ' lit' : ''}" x="${i % 9 + 0.02}" y="${Math.floor(i / 9) + 0.02}" width=".96" height=".96" data-i="${i}" role="button" tabindex="${i === tab ? 0 : -1}" translate="no" aria-label="${at(i)}: ${esc(c ? name(c.id) + (view.t[i] ? ', ' + tier(view.t[i]) : '') : T('Empty tile'))}"/>`).join('');
      const n = [0, 0]; for (const c of p.b) if (c && !ROOMS[c.id].fixed) n[+(c.id === 'path')]++;
      $('.tp-bar small').textContent = `Rooms: ${n[0]} · Paths: ${n[1]}`; $('[data-tp=four]').checked = p.four; $('[data-tp=undo]').disabled = !past.length; const k = $('[data-tp=clear]'); k.textContent = 'Clear all'; delete k.dataset.sure;
      el.querySelectorAll('[data-card]').forEach(x => x.setAttribute('aria-pressed', x.dataset.card === hand && (!x.dataset.mask || +x.dataset.mask === mask)));
      $('.tp-sum').innerHTML = '<h3>What your temple gives</h3>' + (rows(sum.sums.map(esc)) || '<p>Nothing yet. Join a room to the entrance.</p>') + (sum.sums.length ? '<p class="tp-note">An estimate from players’ tests: from the fourth of the same room on, each counts for half of the one before. Atlas passives aren’t included.</p>' : '');
      info(); choose(); if (had && !was.isConnected) { const x = $(had); (x && !x.disabled ? x : $(`[data-i="${tab}"]`)).focus({ preventScroll: true }); }
    }
    const save = () => { try { localStorage.setItem(KEY, write(p)); } catch {} }; // a private browser window may not keep anything
    const keep = () => { if (past.push(p) > 100) past.shift(); }, change = next => { keep(); p = { ...p, ...next }; save(); draw(); };
    const edit = (i, c) => change({ b: p.b.map((x, n) => n === i ? c : x) }), drop = i => { if (i === DOOR || !p.b[i]) return; if (sel === i) sel = -1; edit(i, null); };
    function press(i) { if (p.b[i] || !hand) { sel = p.b[i] && sel !== i ? i : -1; return draw(); } sel = -1; change({ b: put(p.b, i, hand, mask) }); if (hand === 'architect') { hand = ''; draw(); } }
    el.addEventListener('click', e => { const x = e.target.closest('[data-i], button'); if (!x || !el.contains(x)) return; const d = x.dataset;
      if (d.i) return press(+d.i); if (d.card) { const m = +d.mask || mask; hand = hand === d.card && m === mask ? '' : d.card; mask = m; sel = -1; hover = null; return draw(); }
      if (d.mask) { if (p.b[sel]?.id === 'path') edit(sel, { id: 'path', mask: +d.mask }); } else if (d.tier) edit(sel, { ...p.b[sel], t: +d.tier });
      else if (d.tp === 'medal') { const { m, ...c } = p.b[sel]; edit(sel, m ? c : { ...c, m: 1 }); } else if (d.tp === 'rm') drop(sel);
      else if (d.tp === 'undo') { p = past.pop() || p; sel = -1; save(); draw(); }
      else if (d.tp === 'clear') { if (!d.sure) { d.sure = 1; x.textContent = 'Click again to clear'; return; } sel = -1; change({ b: start() }); } });
    el.addEventListener('change', e => { if (e.target.dataset.tp === 'four') change({ four: e.target.checked }); });
    el.addEventListener('contextmenu', e => { const x = e.target.closest('[data-i]'); if (!x) return; e.preventDefault(); drop(+x.dataset.i); });
    el.addEventListener('mouseover', e => { const x = e.target.closest('[data-i], [data-card]'), h = !x ? null : x.dataset.card || +x.dataset.i; if (h === hover || !x && e.target.closest('.tp-info')) return; hover = h; info(); choose(); });
    el.addEventListener('mouseleave', () => { if (hover != null) { hover = null; info(); choose(); } });
    el.addEventListener('keydown', e => { const i = +(e.target.dataset?.i ?? -1); if (i < 0) return; const step = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (step) { e.preventDefault(); const j = i + step; if (j in p.b && (Math.abs(step) > 1 || Math.floor(j / 9) === Math.floor(i / 9))) { $(`[data-i="${j}"]`).focus(); hover = j; info(); choose(); } }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(i); } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); drop(i); } });
    addEventListener('storage', function other(e) { if (!el.isConnected) return removeEventListener('storage', other); if (e.key !== KEY) return; keep(); p = read(e.newValue); if (!p.b[sel]) sel = -1; draw(); }); // changed in the other window
    el._tp = () => { p = read(localStorage.getItem(KEY)); draw(); }; draw();
  }
  Temple.mount = mount;
})(typeof window !== 'undefined' ? window : globalThis);
