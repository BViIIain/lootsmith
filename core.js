// Pure filter logic: tiers, strictness, styles, item database, .filter generator. Shared by index.html, server.js and test.js.
(function (root) {
  // P = Personal: items you're hunting, in your own look, never hidden. Items you add from the search ("own" items,
  // by base type name, any rarity) can go in any tier and are checked before everything else.
  const TIERS = ['P', 'S', 'A', 'B', 'C', 'D', 'H'];
  const TIER_NAMES = { P: 'Personal', S: 'Chase', A: 'Great', B: 'Good', C: 'Decent', D: 'Low', H: 'Hidden', X: 'Sockets & quality' };
  // The Personal tier can have the player's own name (Settings). Only a label: the filter's rules use the letter.
  const tierName = (profile, t) => (t === 'P' && profile && profile.pName) || TIER_NAMES[t];
  // ...and its badge shows that name's first letter or digit ("Chance" -> C). Only on screen: the filter still uses P.
  const tierLetter = (profile, t) => t === 'X' ? '◇' : (t === 'P' && profile && profile.pName && (profile.pName.match(/[\p{L}\p{N}]/u) || [])[0]?.toUpperCase()) || t;
  const LOWER = { P: 'P', S: 'A', A: 'B', B: 'C', C: 'D', D: 'D', H: 'H' };
  const STYLED = [...TIERS.filter(t => t !== 'H'), 'X']; // X: socketed / quality gear (Style your loot only, not a board tier)
  const MAX_OWN = 200; // the White bases guide can add over 60 at once
  const RARITIES = ['Normal', 'Magic', 'Rare', 'Unique'];
  const COLORS = ['Red', 'Yellow', 'Blue', 'Green', 'White', 'Pink', 'Orange', 'Purple', 'Brown', 'Cyan', 'Grey'];
  const BEAM_COLORS = COLORS.filter(c => c !== 'Grey');
  const SHAPES = ['Circle', 'Diamond', 'Star', 'Square', 'Pentagon', 'Hexagon', 'Triangle', 'Kite', 'Cross', 'Moon', 'Raindrop', 'UpsideDownHouse'];
  const GEAR = ['Body Armours', 'Boots', 'Gloves', 'Helmets', 'Bows', 'Crossbows', 'Daggers', 'One Hand Maces', 'One Hand Swords', 'Quarterstaves', 'Sceptres', 'Spears', 'Staves', 'Two Hand Maces', 'Two Hand Swords', 'Wands', 'Foci', 'Bucklers', 'Targes', 'Tower Shields', 'Crest Shields', 'Quivers', 'Talismans', 'Traps'];
  const JEWELLERY = ['Rings', 'Amulets', 'Belts'];
  const FLASKS = ['Life Flasks', 'Mana Flasks', 'Charms'];
  // ---------- game mode & your gear ----------
  // Softcore (the trade league's prices), Hardcore (the Hardcore league's prices, set in settings) or Solo Self-Found (either).
  // The saved ids stay 'trade' / 'hc' / 'ssf' so older saves keep working.
  const MODES = { trade: 'Softcore', hc: 'Hardcore', ssf: 'Solo Self-Found' };
  // SSF: you craft with these instead of buying, so they never hide below Very Strict.
  const SSF_KEEP = new Set(['Currency', 'Omens', 'Essences', 'Runes', 'Soul Cores', 'Breach', 'r:currency', 'r:omen', 'r:augment']);
  const ARMOUR_CLASSES = ['Body Armours', 'Boots', 'Gloves', 'Helmets'];
  const WEAPONS = GEAR.filter(c => !ARMOUR_CLASSES.includes(c)); // weapons, shields, foci and quivers
  // Armour by its base defences: [label, armour, evasion, energy shield] (1 = has it, 0 = none)
  const ARMOUR_KINDS = { ar: ['Armour', 1, 0, 0], ev: ['Evasion', 0, 1, 0], es: ['Energy shield', 0, 0, 1], arev: ['Armour + evasion', 1, 1, 0], ares: ['Armour + energy shield', 1, 0, 1], eves: ['Evasion + energy shield', 0, 1, 1] };
  const armourConds = k => { const [, a, e, s] = ARMOUR_KINDS[k]; return [`BaseArmour ${a ? '> 0' : '0'}`, `BaseEvasion ${e ? '> 0' : '0'}`, `BaseEnergyShield ${s ? '> 0' : '0'}`]; };
  // Starting picks per class (the game log names the class, or the ascendancy once you have one). You can change them.
  const CLASS_GEAR = {
    Warrior: [['One Hand Maces', 'Two Hand Maces', 'Tower Shields'], ['ar']], Mercenary: [['Crossbows'], ['ar', 'ev', 'arev']],
    Ranger: [['Bows', 'Quivers'], ['ev']], Huntress: [['Spears', 'Bucklers'], ['ev', 'arev']], Monk: [['Quarterstaves'], ['ev', 'es', 'eves']],
    Witch: [['Wands', 'Staves', 'Sceptres', 'Foci'], ['es']], Sorceress: [['Wands', 'Staves', 'Foci'], ['es']], Druid: [['Talismans', 'Staves'], ['ar', 'es', 'ares']],
    Duelist: [['One Hand Swords', 'Two Hand Swords'], ['ar', 'ev', 'arev']], Shadow: [['Daggers', 'Traps'], ['ev', 'es', 'eves']],
  };
  const ASCENDANCY = { Titan: 'Warrior', Warbringer: 'Warrior', 'Smith of Kitava': 'Warrior', Witchhunter: 'Mercenary', 'Gemling Legionnaire': 'Mercenary', Tactician: 'Mercenary',
    Deadeye: 'Ranger', Pathfinder: 'Ranger', Amazon: 'Huntress', Ritualist: 'Huntress', 'Spirit Walker': 'Huntress', Invoker: 'Monk', 'Acolyte of Chayula': 'Monk', 'Martial Artist': 'Monk',
    Infernalist: 'Witch', 'Blood Mage': 'Witch', Lich: 'Witch', 'Abyssal Lich': 'Witch', Stormweaver: 'Sorceress', Chronomancer: 'Sorceress', 'Disciple of Varashta': 'Sorceress',
    Oracle: 'Druid', Shaman: 'Druid', Knight: 'Duelist', 'Master at Arms': 'Duelist', Assassin: 'Shadow', Infiltrator: 'Shadow' };
  // shortcut: an unknown class or a new ascendancy gives no picks (the filter stays as without "Your gear"); add it above.
  const gearFor = cls => { const c = CLASS_GEAR[cls] ? cls : ASCENDANCY[cls]; return c ? { cls: c, weapons: [...CLASS_GEAR[c][0]], armour: [...CLASS_GEAR[c][1]] } : null; };
  const normGear = g => { g = g && typeof g === 'object' ? g : {}; const has = (l, x) => Array.isArray(l) && l.includes(x);
    // v: 2 = the Shadow's picks include Traps. Older saves get them once; after that your own picks stay as they are.
    if (!g.v && g.follow !== false && g.cls === 'Shadow' && String(g.weapons) === 'Daggers') g = { ...g, weapons: CLASS_GEAR.Shadow[0] };
    return { v: 2, on: g.on !== false, follow: g.follow !== false, cls: clean(g.cls).slice(0, 30), weapons: WEAPONS.filter(w => has(g.weapons, w)), armour: Object.keys(ARMOUR_KINDS).filter(k => has(g.armour, k)),
      camp: g.camp !== false, maps: typeof g.maps === 'boolean' ? g.maps : null }; };
  // "Hide rare bases I can't use" in maps: your choice, or on by itself in Solo Self-Found
  const gearMaps = p => !!p.gear && p.gear.on && (p.gear.maps ?? p.mode === 'ssf');

  const clean = s => String(s ?? '').replace(/["\r\n]/g, '').trim();
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(n) || 0)));
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).concat(255);
  const color = v => Array.isArray(v) && v.length >= 3 ? [0, 1, 2].map(i => clamp(v[i], 0, 255)).concat(clamp(v[3] ?? 255, 0, 255)) : null;
  // Lootsmith's own alert sounds (sounds/lootsmith_<id>.mp3 or .wav). Saving a filter copies the ones it uses next to it,
  // where the game looks for a CustomAlertSound file.
  const CUSTOM_SOUNDS = [['heavenly_bell', 'Heavenly bell'], ['war_drum', 'War drum'], ['gold_cascade', 'Gold cascade'], ['ancient_horn', 'Ancient horn'],
    ['arcane_shimmer', 'Arcane shimmer'], ['thunder_strike', 'Thunder strike'], ['crystal_shatter', 'Crystal shatter'], ['doom_gong', 'Doom gong'],
    // short ones, for drops you see often
    ...['Bright chime', 'Soft ping', 'Double ping', 'Small bell', 'Glass tap', 'Grand chime', 'Rising chime', 'Falling chime', 'Triple bell', 'Harp pluck', 'Deep bong', 'Wood knock', 'Metal clink', 'Water drop', 'Low pulse', 'Magic sparkle'].map(n => [n.toLowerCase().replace(' ', '_'), n, 'wav'])];
  const soundFile = id => `lootsmith_${id}.${(CUSTOM_SOUNDS.find(([k]) => k === id) || [])[2] || 'mp3'}`;
  // Sounds you upload (Style your loot): kept by the app, saved next to the filter as lootsmith_my_<name>.mp3 or .wav.
  const MY_SOUND = /^my_[a-z0-9_]{1,40}\.(mp3|wav)$/;
  // Plain white, blue and yellow gear: the game's own name colours. Your edits (Looks & sounds) replace them in the filter.
  const PLAIN = { Normal: [200, 200, 200, 255], Magic: [136, 136, 255, 255], Rare: [255, 255, 119, 255] };
  const normPlain = p => Object.fromEntries(Object.keys(PLAIN).map(r => { const x = (p && p[r]) || {}; return [r, { text: color(x.text), bg: color(x.bg), border: color(x.border), font: x.font == null ? null : clamp(x.font, 18, 45) }]; }));
  const plainEdited = x => !!(x && (x.text || x.bg || x.border || x.font));

  // ---------- strictness ----------
  // Same 7 levels as NeverSink/FilterBlade. Which items each level hides comes from NeverSink's own 7 files.
  const STRICTNESS = ['Soft', 'Regular', 'Semi-Strict', 'Strict', 'Very Strict', 'Uber Strict', 'Uber Plus Strict'];
  const STRICT_INFO = [
    'Shows almost everything. For your very first character.',
    'Shows most things, hides the worst junk. Good for new players.',
    'Recommended for beginners, the campaign and early maps.',
    'Hides cheap gear and low currency. For early mapping.',
    'For established mapping. Not for the campaign.',
    'Only valuable drops. For rich characters.',
    'Only the best drops. For very rich characters farming hard.',
  ];
  const CAMPAIGN_MAX = 64; // NeverSink: "The shift between leveling and endgame happens at arealevel 65."
  const AUTO_MODES = { '-1': 'Relaxed', 0: 'Balanced', 1: 'Tough' };
  // Auto strictness follows the zone's area level, inside the filter itself, so it changes as you play without reloading.
  // Campaign never goes above Strict: NeverSink says Very Strict+ "should not be used while leveling".
  // Tough reaches Uber Strict, which hides waystones below tier 14: only from tier 15 maps, so you never miss the tier you're running.
  function autoBands(offset = 0) {
    const early = offset > 0 ? 14 : 8; // a tier's area level is 64 + the tier
    return [
      { lo: 1, hi: CAMPAIGN_MAX, s: clamp(2 + offset, 0, 3), label: 'Campaign' },
      { lo: 65, hi: 64 + early, s: clamp(3 + offset, 0, 6), label: `Early maps (tier 1–${early})` },
      { lo: 65 + early, hi: null, s: clamp(4 + offset, 0, 6), label: `Late maps (tier ${early + 1}+)` },
    ];
  }
  function segments(profile) {
    return profile.strictness === 'auto' ? autoBands(profile.autoOffset)
      : [{ lo: 1, hi: CAMPAIGN_MAX, s: profile.strictness }, { lo: 65, hi: null, s: profile.strictness }];
  }
  const strictnessAt = (profile, areaLevel) => { const segs = segments(profile); return (segs.find(g => areaLevel >= g.lo && (g.hi == null || areaLevel <= g.hi)) || segs[0]).s; };
  const recommend = areaLevel => areaLevel == null ? null : areaLevel <= CAMPAIGN_MAX ? 2 : areaLevel <= 72 ? 3 : 4;

  // When an item hides: camp = strictness that hides it in the campaign, end = in maps. 7 = never.
  const NEVER = { camp: 7, end: 7 };
  const TIER_HIDE = { P: NEVER, S: NEVER, A: NEVER, B: NEVER, C: { camp: 7, end: 6 }, D: { camp: 5, end: 4 }, H: { camp: 0, end: 0 } };

  // ---------- styles ----------
  function S(text, bg, border, font, sound, beam, icon) {
    const snd = { type: 'none', id: 1, volume: 300 };
    if (typeof sound === 'number' && sound) Object.assign(snd, { type: 'game', id: sound });
    return { text: text && hex(text), bg: bg && hex(bg), border: border && hex(border), font, sound: snd,
      beam: beam ? { color: beam[0], temp: !!beam[1] } : null, icon: icon ? { size: icon[0], color: icon[1], shape: icon[2] } : null };
  }
  const THEMES = {
    Classic: {
      S: S('#ff0000', '#ffffff', '#ff0000', 45, 6, ['Red'], [0, 'Red', 'Star']),
      A: S('#ffffff', '#d20000', '#ffffff', 45, 1, ['Red'], [0, 'Red', 'Diamond']),
      B: S('#000000', '#ffd23c', '#000000', 42, 2, ['Yellow'], [1, 'Yellow', 'Circle']),
      C: S('#ffd23c', '#2a2000', '#ffd23c', 38, 2, ['Yellow', true], [2, 'Yellow', 'Circle']),
      D: S('#d2c8b4', null, null, 32, 0, null, null),
    },
    Vivid: {
      S: S('#ffffff', '#ff00aa', '#ffffff', 45, 6, ['Pink'], [0, 'Pink', 'Star']),
      A: S('#000000', '#00e0ff', '#ffffff', 45, 1, ['Cyan'], [0, 'Cyan', 'Diamond']),
      B: S('#000000', '#7cff4a', '#000000', 42, 2, ['Green'], [1, 'Green', 'Circle']),
      C: S('#b48cff', '#140028', '#b48cff', 38, 2, ['Purple', true], [2, 'Purple', 'Circle']),
      D: S('#bebebe', null, null, 32, 0, null, null),
    },
    Subtle: {
      S: S('#ffd700', '#000000', '#ffd700', 42, 6, ['Orange'], [0, 'Orange', 'Star']),
      A: S('#ffe08a', '#000000', '#c8a050', 40, 1, ['Yellow', true], [1, 'Yellow', 'Diamond']),
      B: S('#e6d2aa', '#000000', '#8c7850', 38, 0, null, [2, 'Yellow', 'Circle']),
      C: S('#c8b48c', null, null, 34, 0, null, null),
      D: S('#a0a0a0', null, null, 30, 0, null, null),
    },
  };

  const PERSONAL = S('#ffffff', '#7a1fff', '#ffffff', 45, 1, ['Purple'], [0, 'Purple', 'Cross']);
  const SALVAGE = S('#ffffff', '#123c46', '#78dcf0', 38, 0, null, [2, 'Cyan', 'Hexagon']);
  for (const t of Object.values(THEMES)) { t.P = PERSONAL; t.X = SALVAGE; }

  // Uniques in Great, Good and Decent wear the game's unique colour and a star, so they stand apart from currency of the same tier.
  // A tier's `uq` is the unique colours you picked yourself (null = these). A beam or icon you changed counts for uniques too.
  const UNIQUE_LOOK = {
    A: { text: hex('#ffffff'), bg: hex('#bc6025'), border: hex('#ffffff'), star: 'Yellow' },
    B: { text: hex('#000000'), bg: hex('#bc6025'), border: hex('#000000'), star: 'Brown', beam: 'Brown' },
    C: { text: hex('#e0803f') /* the unique colour, lighter to read on dark */, bg: hex('#350d0d'), border: hex('#bc6025'), star: 'Brown', beam: 'Brown' },
  };
  const stock = (tier, s, f) => Object.values(THEMES).some(t => JSON.stringify(f(t[tier])) === JSON.stringify(f(s))); // still as in a theme?
  function uniqueStyle(profile, tier) {
    const s = profile.styles[tier], u = UNIQUE_LOOK[tier]; if (!u) return { ...s, ...s.uq };
    const out = { ...s };
    if (s.uq) Object.assign(out, s.uq);
    else if (s.bg && s.bg.slice(0, 3).some(c => c > 0)) Object.assign(out, { text: u.text, bg: u.bg, border: u.border });
    else Object.assign(out, { text: UNIQUE_LOOK.C.text, border: s.border && UNIQUE_LOOK.C.border }); // Subtle: no coloured boxes
    if (s.beam && u.beam && stock(tier, s, x => x.beam?.color)) out.beam = { ...s.beam, color: u.beam };
    if (s.icon && stock(tier, s, x => [x.icon?.color, x.icon?.shape])) out.icon = { ...s.icon, color: u.star, shape: 'Star' };
    return out;
  }

  function normStyle(s, fallback) {
    const f = JSON.parse(JSON.stringify(fallback)); // copy so edits never touch the theme
    s = s || f;
    const snd = s.sound || {};
    return {
      text: color(s.text) || f.text, bg: s.bg === null ? null : color(s.bg) || f.bg, border: s.border === null ? null : color(s.border) || f.border,
      uq: s.uq ? { text: color(s.uq.text) || f.text, bg: color(s.uq.bg), border: color(s.uq.border) } : null,
      font: clamp(s.font ?? f.font, 18, 45),
      // The game's 16 alert sounds, or one of Lootsmith's own; an unknown sound file falls back to the theme's sound.
      sound: snd.type === 'game' ? { type: 'game', id: clamp(snd.id || 1, 1, 16), volume: clamp(snd.volume ?? 300, 0, 300) }
        : snd.type === 'custom' && CUSTOM_SOUNDS.some(([k]) => k === snd.file) ? { type: 'custom', id: 1, file: snd.file, volume: clamp(snd.volume ?? 300, 0, 300) }
        : snd.type === 'user' && MY_SOUND.test(snd.file) ? { type: 'user', id: 1, file: snd.file, volume: clamp(snd.volume ?? 300, 0, 300) }
        : snd.type === 'none' ? { type: 'none', id: 1, volume: 300 } : f.sound,
      beam: s.beam && BEAM_COLORS.includes(s.beam.color) ? { color: s.beam.color, temp: !!s.beam.temp } : null,
      icon: s.icon && COLORS.includes(s.icon.color) && SHAPES.includes(s.icon.shape) ? { size: clamp(s.icon.size, 0, 2), color: s.icon.color, shape: s.icon.shape } : null,
    };
  }

  // ---------- item database ----------
  // Items poe.ninja doesn't price but the big filters still highlight (from NeverSink's PoE2 filter). [name, tier]
  const EXTRAS = {
    'Currency': [['Mirror of Kalandra', 'S'], ['Albino Rhoa Feather', 'S'], ["Architect's Orb", 'A'], ['Orb of Extraction', 'A'], ['Cryptic Key', 'A'], ["Kamasa's Orb of Sacrifice", 'A'], ["Kopec's Orb of Sacrifice", 'A'], ['Shattered Triskelion', 'A'], ['Ancient Infuser', 'A'], ["Vaal Armourer's Infuser", 'A'], ['Vaal Catalysing Infuser', 'A'], ["Vaal Arcanist's Infuser", 'B'], ['Vaal Siphoner', 'B'], ['Core Destabiliser', 'B'], ["Yaomac's Orb of Sacrifice", 'B'], ["Yugul's Orb of Sacrifice", 'B'], ['Alchemy Shard', 'D'], ["Artificer's Shard", 'D'], ['Transmutation Shard', 'D'], ['Regal Shard', 'D'], ['Chance Shard', 'D'], ['Scroll of Wisdom', 'D']],
    'Omens': [["Aldur's Saga", 'S'], ['Head of the King', 'S'], ['Omen of Chance', 'S'], ['Omen of Sanctification', 'A'], ['Omen of Dextral Annulment', 'B'], ['Omen of Sinistral Annulment', 'B'], ['Omen of Dextral Erasure', 'B'], ['Omen of Sinistral Erasure', 'B'], ['Omen of the Hunt', 'B'], ['Omen of Answered Prayers', 'D']],
    'Essences': [['Essence of Horror', 'A'], ['Essence of Insanity', 'A'], ['Essence of the Breach', 'A'], ['Essence of Delirium', 'B']],
    'Liquid Emotions': [['Potent Liquid Ferocity', 'A'], ['Potent Liquid Contempt', 'A']],
    'Breach': [['Refined Reaver Catalyst', 'S'], ['Refined Sibilant Catalyst', 'S'], ['Refined Necrotic Catalyst', 'A'], ['Sibilant Catalyst', 'A'], ['Breachstone', 'A'], ['Reaver Catalyst', 'B'], ["Tul's Catalyst", 'B'], ["Refined Tul's Catalyst", 'B'], ["Refined Xoph's Catalyst", 'B'], ["Refined Esh's Catalyst", 'B'], ['Refined Flesh Catalyst', 'B'], ['Necrotic Catalyst', 'C'], ['Adaptive Catalyst', 'C'], ['Carapace Catalyst', 'C'], ["Chayula's Catalyst", 'C'], ['Neural Catalyst', 'C'], ["Uul-Netol's Catalyst", 'C'], ['Skittering Catalyst', 'C']],
    'Abyss Bones': [['Altered Collarbone', 'A']],
    'Verisium & Alloys': [["The Runefather's Alloy", 'S'], ['Protective Alloy', 'B'], ['Starlit Ore', 'B'], ['Revered Starlit Ore', 'C'], ['Venerable Starlit Ore', 'C']],
    'Fragments': [['Simulacrum', 'A'], ['Simulacrum Splinter', 'C'], ["Xesht's Reliquary Key", 'A'], ["Olroth's Reliquary Key", 'A'], ["Zarokh's Reliquary Key", 'A'], ["Tangmazu's Reliquary Key", 'A'], ["The Arbiter's Reliquary Key", 'A'], ["The Trialmaster's Reliquary Key", 'A'], ['Ritualistic Reliquary Key', 'A'], ['Inscribed Ultimatum', 'B'], ['Djinn Barya', 'B'], ['Test of Cunning Barya', 'B'], ['Test of Strength Barya', 'B'], ['Test of Time Barya', 'B'], ['Test of Will Barya', 'B']],
  };

  // Items in NeverSink's PoE2 filter (December 2026, after 1.0) that the price lists don't carry, with NeverSink's tier:
  // new runes, soul cores, idols, lineage gems, catalysts, Wombgifts and the new league's materials.
  for (const [cat, list] of Object.entries({"Runes":[["Carved Cunning","S"], ["Perfect Adept Rune","S"], ["Perfect Mind Rune","S"], ["Perfect Rebirth Rune","S"], ["Perfect Stone Rune","S"], ["Raven-Touched Shard","S"], ["Carved Mischief","A"], ["Carved Tenacity","A"], ["Emergent Vigour","A"], ["Perfect Body Rune","A"], ["Perfect Charging Rune","A"], ["Perfect Desert Rune","A"], ["Perfect Glacial Rune","A"], ["Perfect Inspiration Rune","A"], ["Perfect Iron Rune","A"], ["Perfect Resolve Rune","A"], ["Perfect Robust Rune","A"], ["Perfect Storm Rune","A"], ["Perfect Ward Rune","A"], ["Warding Rune of Glancing","C"], ["Warding Rune of Stability","C"], ["Ancient Rune of Animosity","D"], ["Ancient Rune of Control","D"], ["Rune of Confrontation","D"], ["Warding Rune of Courage","D"], ["Warding Rune of Desperation","D"], ["Lesser Charging Rune","D"], ["Lesser Stone Rune","D"]],"Soul Cores":[["Atziri's Soul Core of Devotion","S"], ["Guatelitzi's Thesis","S"], ["Jiquani's Thesis","S"], ["Quipolatl's Thesis","S"], ["Citaqualotl's Thesis","A"], ["Jiquani's Soul Core of Automation","A"], ["Jiquani's Soul Core of Munitions","A"], ["Soul Core of Vizoma","A"]],"Idols":[["Fox Idol","A"], ["Idol of Eramir","A"]],"Abyss Bones":[["Kurgal's Gaze","S"], ["Tecrod's Gaze","S"]],"Liquid Emotions":[["Ancient Potent Liquid Contempt","A"], ["Ancient Concentrated Liquid Isolation","B"], ["Ancient Concentrated Liquid Suffering","C"], ["Ancient Potent Liquid Ferocity","C"], ["Ancient Liquid Despair","D"], ["Ancient Liquid Paranoia","D"]],"Breach":[["Refined Adaptive Catalyst","B"], ["Refined Carapace Catalyst","B"], ["Refined Chayula's Catalyst","B"], ["Refined Neural Catalyst","B"], ["Refined Skittering Catalyst","B"], ["Refined Uul-Netol's Catalyst","B"]],"Omens":[["Omen of Reinforcements","B"], ["Omen of Secret Compartments","B"]],"Fragments":[["Breachlord Sac","A"], ["Idol of Estazunti","A"], ["Raven's Reflection","A"], ["Sacred Bloom","B"]],"Essences":[["Lesser Essence of Battle","C"]],"Expedition":[["Thaumaturgic Flux (Level 8)","B"], ["Thaumaturgic Flux (Level 9)","B"], ["Thaumaturgic Flux (Level 10)","B"], ["Thaumaturgic Flux (Level 11)","B"], ["Thaumaturgic Flux (Level 14)","B"], ["Thaumaturgic Flux (Level 1)","C"], ["Thaumaturgic Flux (Level 2)","C"], ["Thaumaturgic Flux (Level 3)","C"], ["Thaumaturgic Flux (Level 4)","C"], ["Thaumaturgic Flux (Level 5)","C"], ["Thaumaturgic Flux (Level 6)","C"], ["Thaumaturgic Flux (Level 7)","C"], ["Thaumaturgic Flux (Level 12)","D"]],"Lineage Gems":[["Atziri's Communion","S"], ["Breachlord's Amalgam","S"], ["Breachlord's Rift","S"], ["Esh's Radiance","S"], ["Garukhan's Resolve","S"], ["Tul's Stillness","S"], ["Uul-Netol's Embrace","S"], ["Xoph's Pyre","S"], ["Atziri's Call","A"], ["Dreamer's Knell","A"], ["Esh's Prowess","A"], ["Greatwolf's Bane","A"], ["Innocence's Ambition","A"], ["Sevira's Devotion","A"], ["Sevira's Malice","A"], ["Silas' Hunger","A"], ["Sin's Lament","A"], ["Viridi's Lead","A"], ["Tangmazu's Thurible","B"], ["Tul's Avalanche","B"]],"Wombgifts":[["Revelatory Wombgift","A"], ["Banded Wombgift","C"], ["Lavish Wombgift","C"], ["Ornate Wombgift","C"], ["Signet Wombgift","C"]],"New league items":[["Mark of Silas","A"]],"Forgemarks":[["Bloodvial of Eldra","A"], ["Bloodvial of Komaki","A"], ["Bloodvial of Rithva","A"], ["Bloodvial of Sevira","A"], ["Eternal Gold","A"], ["Sovereign Iron","A"], ["Undying Hide","A"], ["Auric Gold","B"], ["Incurable Hide","B"], ["Raw Bloodstone","B"], ["Sanguine Iron","B"], ["Vermilion Gold","B"], ["Crimson Iron","C"], ["Sanguar Oil","C"], ["Sanguar Resin","C"], ["Sanguar Thread","C"], ["Scarlet Hide","C"]]})) EXTRAS[cat] = (EXTRAS[cat] || []).concat(list);

  // Gear tiers come from NeverSink's live filter lists. [category, kind, glyph, source type, [[NeverSink tier, our tier], ...] in priority order]
  const GEAR_CATS = [
    ['Unique Items', 'unique', '★', 'uniques', [['sekhemaring', 'S'], ['t1', 'S'], ['t2', 'A'], ['multispecialhigh', 'A'], ['multispecial', 'B'], ['earlyleague', 'B'], ['t3boss', 'B'], ['t3', 'C'], ['hideable', 'D']]],
    ['Rare Gear Bases', 'rare', '⚔', 'rr', [['t1_top', 'D'], ['t2_top', 'D'], ['t3_top', 'D'], ['t4_a1', 'D']]],
    ['Special Bases', 'exotic', '◈', 'exoticbases', [['superexoticbases', 'S'], ['kalandrabases', 'A'], ['pseudocrafts1', 'A'], ['pseudocrafts2', 'B'], ['commonexoticbases', 'C']]],
    ['Special Bases', 'chance', '✧', 'chancing', [['chancea', 'B'], ['chanceany', 'D']]],
  ];
  const CHANCE_GROUPS = ['Armour', 'Weapons', 'Accessories', 'Flasks'], CHANCE_MIN_DIV = 20, CHANCE_MIN_LISTED = 5; // a unique worth 20+ divine (5+ listed) makes its base worth chancing
  const CAT_HINTS = {
    'Unique Items': 'Unidentified uniques only show their base type, so uniques are ranked by base. These tiers update live during the league.',
    'Rare Gear Bases': 'The best rare bases, updated live during the league. A filter can’t see an unidentified item’s modifiers, so on their own these show small and quiet. What stands out in maps is a high unidentified tier: 4 or 5 on any base, and 3 on the best ones. Move a base up to make its rare ones stand out too.',
    'Special Bases': 'Base types worth picking up in any rarity, plus normal bases worth using an Orb of Chance on (✧).',
  };
  const UNIQUE_HINT = 'Every unique in the game with its own art and current price. A loot filter can only pick out a unique by its base type, so uniques that share a base move together: the filter shows that base at the best tier among them. Hover a unique to see its base.';
  for (const n of ['Unique armour', 'Unique weapons', 'Unique accessories', 'Unique flasks & charms', 'Other uniques']) CAT_HINTS[n] = UNIQUE_HINT;

  // A representative picture for each rule row on the board.
  const RULE_ART = { 'r:barya80': 'Djinn Barya', 'r:barya60': 'Djinn Barya', 'r:barya45': 'Djinn Barya', 'r:way15': 'Waystone (Tier 15)', 'r:way11': 'Waystone (Tier 11)', 'r:way14': 'Waystone (Tier 14)', 'r:goldhuge': 'Gold', 'r:way': 'Waystone (Tier 1)', 'r:tablet': 'Breach Tablet', 'r:keys': 'Simulacrum',
    'r:trial': 'Breachstone', 'r:ult80': 'Inscribed Ultimatum', 'r:ult75': 'Inscribed Ultimatum', 'r:goldbig': 'Gold', 'r:gold': 'Gold', 'r:omen': 'Omen of Light', 'r:augment': 'Iron Rune', 'r:uncut': 'Uncut Skill Gem', 'r:currency': 'Exalted Orb',
    'r:jewel': 'Sapphire', 'r:rarejew': 'Gold Ring', 'r:rare82': 'Full Plate', 'r:ut5': 'Full Plate', 'r:ut3': 'Full Plate', 'r:ut2': 'Full Plate', 'r:rarecamp': 'Full Plate', 'r:raremap': 'Full Plate', 'r:unique': 'Stellar Amulet',
    'r:nmcamp': 'Gold Amulet', 'r:nmmap': 'Gold Amulet', 'r:quest': "Kulemak's Invitation", 'r:flaskq': 'Thawing Charm', 'r:nmqual': 'Broadsword', 'r:gems': 'Uncut Skill Gem', 'r:womb': 'Revelatory Wombgift', 'r:relic': 'Urn Relic', 'r:coin': "Prospero's Coin", 'r:veris1000': 'Verisium', 'r:veris150': 'Verisium', 'r:veris30': 'Verisium', 'r:sockS': 'Iron Ring', 'r:sock': 'Full Plate', 'r:vaalmod': 'Vaal Orb', 'r:legacy': 'Legacy of Lifesprig', 'r:trialkeys': 'Gold Key' };
  // Things matched by rules rather than exact names. Order matters: the generator emits them top to bottom.
  // hide: NEVER on the catch-alls: what no list knows (new in the game) shows at every strictness.
  // ns = NeverSink block whose strictness behaviour the rule copies.
  const end = { AreaLevel: ['>=', 65] }, campaign = { AreaLevel: ['<=', CAMPAIGN_MAX] };
  const RULES = [
    { key: 'r:quest', name: 'Quest items', glyph: '❗', tier: 'B', classes: ['Quest Items', 'Instance Local Items'] },
    // early 'uniques': written between the unique bases (see generate)
    { key: 'r:vaalmod', name: 'Uniques with a Vaal modifier', glyph: '★', tier: 'A', rarity: ['Unique'], flags: ['HasVaalUniqueMod True'], early: 'uniques' },
    { key: 'r:unique', name: 'Other unique items', glyph: '★', tier: 'C', rarity: ['Unique'], hide: NEVER },
    { key: 'r:way15', name: 'Waystones tier 15–16', glyph: '◆', tier: 'A', classes: ['Waystones'], ranges: { WaystoneTier: ['>=', 15] }, ns: 'waystones waystone_t15' },
    { key: 'r:way14', name: 'Waystones tier 14', glyph: '◆', tier: 'A', classes: ['Waystones'], ranges: { WaystoneTier: ['>=', 14] }, ns: 'waystones waystone_t14' },
    { key: 'r:way11', name: 'Waystones tier 11–13', glyph: '◆', tier: 'B', classes: ['Waystones'], ranges: { WaystoneTier: ['>=', 11] }, ns: 'waystones waystone_t11' },
    { key: 'r:way', name: 'Waystones tier 1–10', glyph: '◆', tier: 'C', classes: ['Waystones'], ns: 'waystones waystone_t1' },
    { key: 'r:tablet', name: 'Precursor tablets', glyph: '▤', tier: 'B', classes: ['Tablet'], ns: 'fragments->generic a' },
    { key: 'r:keys', name: 'Other fragments & keys', glyph: '⚿', tier: 'A', classes: ['Map Fragments', 'Pinnacle Keys', 'Vault Keys', 'Expedition Logbook'] },
    // early: checked before the price lists, like NeverSink (high-level Ultimatums stay shown longer than the cheap ones)
    { key: 'r:ult80', name: 'Inscribed Ultimatums, item level 80+', glyph: '⚿', tier: 'B', bases: ['Inscribed Ultimatum'], ranges: { ItemLevel: ['>=', 80] }, ns: 'miscmapitemsextra trialkeyultimatumtop', early: true },
    { key: 'r:ult75', name: 'Inscribed Ultimatums, item level 75–79', glyph: '⚿', tier: 'B', bases: ['Inscribed Ultimatum'], ranges: { ItemLevel: ['>=', 75] }, ns: 'miscmapitemsextra trialkeyultimatumhigh', early: true },
    ...[[80, 'top', '+'], [60, '3', '–79'], [45, '2', '–59']].map(([lv, ns, to]) => ({ key: 'r:barya' + lv, name: `Djinn Baryas, item level ${lv}${to}`, glyph: '⚿', tier: 'B', bases: ['Djinn Barya'], ranges: { ItemLevel: ['>=', lv] }, ns: 'miscmapitemsextra trialkeysanctum' + ns, early: true })),
    // Verisium is worth little each, so it goes by the size of the stack
    ...[[1000, '1,000', 'A'], [150, '150', 'B'], [30, '30', 'C']].map(([n, t, tier]) => ({ key: 'r:veris' + n, name: `Verisium, stacks of ${t}+`, glyph: '✦', tier, bases: ['Verisium'], ranges: { StackSize: ['>=', n] }, hide: NEVER, early: true })),
    { key: 'r:trial', name: 'Other trials & breachstones', glyph: '⚿', tier: 'B', bases: ['Barya', 'Ultimatum', 'Breachstone'], contains: true, ns: 'miscmapitemsextra trialkeyultimatumlow' },
    { key: 'r:goldhuge', name: 'Gold — piles of 2,000+', glyph: '●', tier: 'C', bases: ['Gold'], ranges: { StackSize: ['>=', 2000] }, ns: 'gold stack2' },
    { key: 'r:goldbig', name: 'Gold — piles of 650+', glyph: '●', tier: 'C', bases: ['Gold'], ranges: { StackSize: ['>=', 650] }, ns: 'gold stack1' },
    { key: 'r:gold', name: 'Gold — small piles', glyph: '●', tier: 'D', bases: ['Gold'], ns: 'gold any' },
    { key: 'r:omen', name: 'Other omens', glyph: '✦', tier: 'B', classes: ['Omen'], hide: NEVER },
    { key: 'r:legacy', name: 'Legacy runes', glyph: '✦', tier: 'A', classes: ['Augment'], bases: ['Legacy of'], contains: true },
    { key: 'r:augment', name: 'Other runes, soul cores & idols', glyph: '✦', tier: 'C', classes: ['Augment'], hide: NEVER },
    { key: 'r:uncut', name: 'Other uncut gems', glyph: '✦', tier: 'C', bases: ['Uncut '], contains: true, ns: 'gems->uncut otherskilleg' },
    // Like NeverSink: catch-alls so nothing that drops is left unstyled (gems, Wombgifts, relics, coins).
    { key: 'r:gems', name: 'Other skill & support gems', glyph: '✦', tier: 'C', classes: ['Skill Gems', 'Support Gems'], hide: NEVER },
    { key: 'r:womb', name: 'Other Wombgifts', glyph: '✦', tier: 'C', classes: ['Wombgifts'], ns: 'specialcurrency->wombgifts c' },
    { key: 'r:relic', name: 'Relics, normal & magic', glyph: '▣', tier: 'D', bases: ['Amphora Relic', 'Coffer Relic', 'Incense Relic', 'Seal Relic', 'Tapestry Relic', 'Urn Relic', 'Vase Relic'], rarity: ['Normal', 'Magic'], ns: 'relics->generic any' }, // by name, like NeverSink
    { key: 'r:coin', name: 'Coins', glyph: '◈', tier: 'B', classes: ['Coin'], rarity: ['Normal', 'Magic', 'Rare'], ns: 'exoticbases assassincoins' },
    { key: 'r:trialkeys', name: 'Trial of the Sekhemas keys', glyph: '⚿', tier: 'B', bases: ['Bronze Key', 'Silver Key', 'Gold Key'] },
    { key: 'r:currency', name: 'Other / new currency', glyph: '✦', tier: 'C', classes: ['Stackable Currency'], hide: NEVER },
    { key: 'r:jewel', name: 'Magic & rare jewels', glyph: '◈', tier: 'C', classes: ['Jewels'], rarity: ['Magic', 'Rare'], ns: 'jewels->generic anymagic' },
    // A low (or no) unidentified tier says nothing good about an item, however good its base: small and quiet, never a sound or beam.
    { key: 'r:rarejew', name: 'Rare rings, amulets & belts, low tier', glyph: '○', tier: 'D', classes: JEWELLERY, rarity: ['Rare'], ns: 'rr->jewellery t4' },
    // Like NeverSink in maps: unidentified rare and magic gear by the tier the game shows on it (1–5), not item level.
    // He shows tier 2+ on good bases to Semi-Strict/Strict and tier 4+ on anything to Strict; one tier rule each, any base.
    { key: 'r:ut5', name: 'Rare & magic gear in maps, unidentified tier 5', glyph: '⚔', tier: 'B', classes: GEAR, rarity: ['Rare', 'Magic'], ranges: { UnidentifiedItemTier: ['>=', 5], ...end }, hide: { camp: 6, end: 6 } },
    { key: 'r:ut3', name: 'Rare & magic gear in maps, unidentified tier 3–4', glyph: '⚔', tier: 'C', classes: GEAR, rarity: ['Rare', 'Magic'], ranges: { UnidentifiedItemTier: ['>=', 3], ...end }, hide: { camp: 5, end: 5 } },
    { key: 'r:ut2', name: 'Rare & magic gear in maps, unidentified tier 2', glyph: '⚔', tier: 'D', classes: GEAR, rarity: ['Rare', 'Magic'], ranges: { UnidentifiedItemTier: ['>=', 2], ...end }, hide: { camp: 4, end: 4 } },
    { key: 'r:rare82', name: 'Rare gear in maps, low tier', glyph: '⚔', tier: 'D', classes: GEAR, rarity: ['Rare'], ranges: { ItemLevel: ['>=', 82] }, ns: 'ut->rare anyremaining4gear' },
    { key: 'r:rarecamp', name: 'Rare gear in the campaign', glyph: '⚔', tier: 'D', classes: GEAR, rarity: ['Rare'], ranges: campaign, ns: 'leveling->rare->universal highertier3' },
    { key: 'r:raremap', name: 'Other rare gear in maps', glyph: '⚔', tier: 'D', classes: GEAR, rarity: ['Rare'], ranges: end, ns: 'lowstrictnessshowlayer raresendgameany' },
    { key: 'r:flaskq', name: 'Flasks & charms with 15%+ quality', glyph: '⚗', tier: 'D', classes: FLASKS, ranges: { Quality: ['>=', 15] }, ns: 'endgame->salvagable quality2flask' },
    // Quality gear in the campaign salvages into quality currency: shown bigger with a light border, like NeverSink.
    { key: 'r:nmqual', name: 'Normal & magic gear with quality, campaign', glyph: '✧', tier: 'D', classes: GEAR.concat(FLASKS), rarity: ['Normal', 'Magic'], ranges: { Quality: ['>=', 1], ...campaign }, ns: 'leveling->salvagable qualitymartialany', look: { font: 40, border: [180, 180, 180, 255] } },
    // Socketed gear in the campaign salvages into Artificer's Orb shards (sockets for your own gear): framed like NeverSink,
    // small pieces (2×2 or less, cheap on bag space) bigger. Plain normal and magic gear stays plain so these stand out.
    { key: 'r:sockS', name: 'Small socketed normal & magic gear, campaign', glyph: '◇', tier: 'D', classes: GEAR.concat(JEWELLERY), rarity: ['Normal', 'Magic'], ranges: { Sockets: ['>', 0], Width: ['<=', 2], Height: ['<=', 2], ...campaign }, ns: 'leveling->salvagable socketssmall1', look: { font: 40, border: [180, 180, 180, 255] } },
    { key: 'r:sock', name: 'Other socketed normal & magic gear, campaign', glyph: '◇', tier: 'D', classes: GEAR.concat(JEWELLERY), rarity: ['Normal', 'Magic'], ranges: { Sockets: ['>', 0], ...campaign }, ns: 'leveling->salvagable socketsothers', look: { font: 35, border: [127, 127, 127, 255] } },
    { key: 'r:nmcamp', name: 'Normal & magic gear in the campaign', glyph: '⚔', tier: 'D', classes: GEAR.concat(JEWELLERY, FLASKS), rarity: ['Normal', 'Magic'], ranges: campaign, hide: { camp: 3, end: 7 } },
    { key: 'r:nmmap', name: 'Normal & magic gear in maps', glyph: '⚔', tier: 'D', classes: GEAR.concat(JEWELLERY, FLASKS), rarity: ['Normal', 'Magic'], ranges: end, ns: 'lowstrictnessshowlayer normalmagicendgameany' },
  ];
  // NeverSink's gear blocks (see update-prices.js gearBlocks): which row on the board controls each, so a move still works.
  // Only conditions a filter can hold, one line each.
  const NS_COND = /^(Class|BaseType|Rarity|AreaLevel|ItemLevel|DropLevel|Quality|Sockets|Width|Height|StackSize|WaystoneTier|GemLevel|UnidentifiedItemTier|Corrupted|Mirrored|Identified|TwiceCorrupted|AnyEnchantment|IsVaalUnique|AlwaysShow|HasExplicitMod|HasImplicitMod|BaseArmour|BaseEvasion|BaseEnergyShield)\b[ -~]{0,4000}$/;
  const NS_ROWS = [
    [/^(leveling|endgame)->salvagable quality2?flask|^endgame->charms (topquality|quality)charms/, 'r:flaskq'],
    [/^leveling->salvagable quality/, 'r:nmqual'], [/^leveling->salvagable socketssmall/, 'r:sockS'], [/^leveling->salvagable/, 'r:sock'],
    [/^leveling->rare/, 'r:rarecamp'], [/^leveling|^hidelayer outdatedlevelflask/, 'r:nmcamp'],
    [/^endgame|normalmagicendgame/, 'r:nmmap'],
    [/^ut->\w+ (gear|j|anyremaining)5/, 'r:ut5'], [/^ut->\w+ (gear|j|anyremaining)[34]/, 'r:ut3'], [/^ut->/, 'r:ut2'],
    [/^gold (stack[23]$|stackxl)/, 'r:goldhuge'], [/^gold stack/, 'r:goldbig'], [/^gold any/, 'r:gold'],
    [/^rr->jewellery/, 'r:rarejew'], [/^rr /, 'r:rare82'], [/^rare->|raresendgame/, 'r:raremap'], [/^jewels/, 'r:jewel'],
  ];
  // The row whose finds are worth more than this one's: a moved row is written under that row's last block (see nsGear).
  const NS_UNDER = { 'r:goldbig': 'r:goldhuge', 'r:gold': 'r:goldbig', 'r:raremap': 'r:rare82', 'r:nmqual': 'r:flaskq', 'r:sockS': 'r:nmqual', 'r:sock': 'r:sockS', 'r:nmcamp': 'r:sock', 'r:nmmap': 'r:flaskq' };
  // His special finds: on no row, so nothing you move may cover them. (Not his last blocks, which show or hide all that is left.)
  const nsFind = b => !nsRow(b.k) && !/^(hidelayer|lowstrictness)/.test(b.k);
  const nsRow = k => (NS_ROWS.find(([re]) => re.test(k)) || [])[1] || null;
  // Style tier of an unmoved block: the row's tier; special finds are B. Unidentified gear gets louder with its tier: 5 B, 4 C,
  // 3 C on the best bases and jewellery, the rest D. Magic ones stand out from tier 5 only.
  const nsTier = (k, row) => { const u = k.match(/^ut->(\w+) (gear|j|anyremaining)(\d)(\w*)/); return u ? (u[1] === 'magic' ? (u[3] === '5' ? 'C' : 'D') : u[3] === '5' ? 'B' : u[3] === '4' || u[3] === '3' && (u[2] === 'j' || u[4] === 'a') ? 'C' : 'D') : /^uniques (twice|over)/.test(k) ? 'A' : row ? row.tier : /^(exotic|special|artifact|uniques)/.test(k) ? 'B' : 'D'; };
  const RULE_CATEGORY = 'Gear, Maps & Other';
  CAT_HINTS[RULE_CATEGORY] = 'Catch-all rules for everything else. They’re checked after the lists in the other categories.';

  // Turns raw data (window.LOOT_DB from update-prices.js) into the app's categories.
  const REPOE = 'https://repoe-fork.github.io/poe2/';
  const UNIQUE_CATS = { Armour: 'Unique armour', Weapons: 'Unique weapons', Accessories: 'Unique accessories', Flasks: 'Unique flasks & charms', Other: 'Other uniques' };
  // No longer obtainable since 1.0. A traded copy still shows by the catch-all rules.
  const RETIRED = /(^| )Vision Rune$|^Omen of Chaotic (Rarity|Quantity|Monsters|Effectiveness)$|^Omen of Corruption$/;
  function buildDb(raw) {
    // Base item pictures (game art via the RePoE community export); null where none is known.
    const art = n => raw.art && raw.art[n] ? 'https://repoe-fork.github.io/poe2/' + raw.art[n] : null;
    raw = raw || { categories: [] };
    const divine = raw.divine || 50, seen = new Set(), cats = [];
    const g = raw.gear || {}, nsHide = g.hideAt || {}, nsNames = g.names || {};
    const uniqueTop = {}, uniqueBy = {};
    for (const u of raw.uniques || []) if (u.ex != null && !u.corrupted && !(uniqueTop[u.base] >= u.ex)) { uniqueTop[u.base] = u.ex; uniqueBy[u.base] = u.name; }
    const fromKey = k => nsHide[k] != null ? { camp: nsHide[k], end: nsHide[k] } : null;
    // Only names the game knows: one unknown name in a BaseType line makes PoE2 refuse the whole filter.
    const known = raw.gameNames && new Set(raw.gameNames);
    const add = (cat, it) => { if (seen.has(it.key) || (known && !known.has(it.base))) return; seen.add(it.key); cat.items.push(it); };
    const getCat = name => cats.find(c => c.name === name) || (cats.push({ name, items: [] }), cats[cats.length - 1]);
    const ninja = raw.categories || [];
    const order = [ninja.find(c => c.name === 'Currency') ? 'Currency' : null, ...new Set(GEAR_CATS.map(x => x[0])), ...ninja.map(c => c.name), ...Object.keys(EXTRAS)].filter(Boolean);
    const byName = new Map(Object.values(EXTRAS).flat()), priced = new Set(ninja.flatMap(c => c.items.map(i => clean(i.name)))); // an item the market lists elsewhere is added there, with its price
    for (const name of new Set(order)) {
      const cat = getCat(name);
      for (const it of (ninja.find(c => c.name === name) || { items: [] }).items) {
        // Only uncut gems are filtered by GemLevel; other names like "Thaumaturgic Flux (Level 20)" are whole base types.
        const n = clean(it.name), m = /^Uncut /.test(n) && n.match(/^(.*) \(Level (\d+)\)$/);
        if (RETIRED.test(n)) continue;
        add(cat, { key: n, name: n, icon: it.icon, ex: it.ex, few: it.few, base: m ? m[1] : n, gemLevel: m ? +m[2] : null, fixed: byName.get(n), cat: name, hide: nsNames[n] || null });
      }
      for (const [n, t] of EXTRAS[name] || []) if (!priced.has(n)) add(cat, { key: n, name: n, icon: null, ex: null, base: n, gemLevel: null, fixed: t, cat: name, hide: nsNames[n] || null });
    }
    for (const [name, kind, glyph, src, map] of GEAR_CATS) {
      const cat = getCat(name);
      for (const [nsTier, tier] of map) for (const b of ((g.lists || {})[src] || {})[nsTier] || []) {
        const n = clean(b); if (!n) continue;
        add(cat, { key: kind + ':' + n, name: n, icon: art(n), glyph, ex: null, base: n, kind, fixed: tier, source: 'league tier ' + nsTier.replace(/_.*/, '').toUpperCase(), cat: name, hide: fromKey(src + ' ' + nsTier) });
      }
    }
    // Chancing: a white base is worth chancing when the best unique it can become sells well (live market prices, every refresh).
    // Such bases go up to B, never below their curated tier, and valuable ones missing from the curated list are added.
    // Capped at B: common bases (e.g. Heavy Belt) drop all the time, and a top-tier beam on each would be noise.
    const chanceCat = getCat('Special Bases');
    for (const u of raw.uniques || []) {
      // Not: corrupted copies, uniques only a boss/vendor/recipe gives (nr), or prices from too few listings to trust.
      if (u.ex == null || u.corrupted || u.nr || (u.listings ?? 0) < CHANCE_MIN_LISTED || !CHANCE_GROUPS.includes(u.group) || u.ex < CHANCE_MIN_DIV * divine) continue;
      const n = clean(u.base), key = 'chance:' + n;
      if (!chanceCat.items.some(i => i.key === key)) add(chanceCat, { key, name: n, icon: art(n), glyph: '✧', ex: null, base: n, kind: 'chance', fixed: null, cat: 'Special Bases', hide: fromKey('chancing chancea') });
      const it = chanceCat.items.find(i => i.key === key); if (!it || (it.top && it.top.ex >= u.ex)) continue;
      it.top = { name: clean(u.name), ex: u.ex };
      if (!it.fixed || TIERS.indexOf(it.fixed) > TIERS.indexOf('B')) it.fixed = 'B';
      it.source = 'chance into ' + it.top.name + ' (' + +(u.ex / divine).toPrecision(3) + ' div)';
    }
    // Real uniques by name, grouped like PoE Overlay II. A loot filter can only pick out a unique by its base type,
    // so the base types live in a hidden 'Unique Items' list that the filter is written from, and each base shows
    // at the tier of its best unique (uniques sharing a base move together).
    // Runemastered and Runeforged copies are made, not dropped, and sell for far more: they say nothing about the drop.
    const made = b => /^Rune(mastered|forged) /.test(b), priceOf = {}, priceOn = {}, iconOf = {};
    for (const u of raw.uniques || []) { if (u.icon && !iconOf[u.name]) iconOf[u.name] = u.icon; if (u.ex == null || u.corrupted) continue;
      const on = clean(u.name) + '|' + clean(u.base); if (!(priceOn[on] >= u.ex)) priceOn[on] = u.ex; if (!made(u.base) && !(priceOf[u.name] >= u.ex)) priceOf[u.name] = u.ex; }
    const baseCat = getCat('Unique Items'); baseCat.hidden = true;
    for (const n of Object.values(UNIQUE_CATS)) getCat(n); // Armour, Weapons, Accessories, Flasks, Other
    const baseItem = b => baseCat.items.find(i => i.base === b) || (add(baseCat, { key: 'unique:' + b, name: b, icon: art(b), glyph: '★', ex: null, base: b, kind: 'unique', cat: 'Unique Items', hide: null }), baseCat.items.find(i => i.base === b));
    for (const u of raw.uniqueList || []) {
      if (u.name === 'INCOMPLETE') continue; // a placeholder in the game's files, listed with every base
      const cat = getCat(UNIQUE_CATS[u.group] || UNIQUE_CATS.Other);
      const bases = u.bases.map(b => baseItem(clean(b))).filter(Boolean);
      if (!bases.length) continue;
      const it = { key: 'uq:' + clean(u.name), name: clean(u.name), icon: iconOf[u.name] || (u.art ? REPOE + u.art : art(u.bases[0])), ex: priceOf[u.name] ?? null, base: bases[0].base, bases: bases.map(b => b.base), kind: 'uname', glyph: '★', cat: cat.name, baseItems: bases, drops: bases.some(b => !made(b.base)) ? bases.filter(b => !made(b.base)) : bases };
      add(cat, it);
      for (const b of bases) (b.members = b.members || []).push(it);
    }
    const bestOf = l => l.filter(Boolean).sort((x, y) => TIERS.indexOf(x) - TIERS.indexOf(y))[0];
    for (const cat of cats) {
      if (Object.values(UNIQUE_CATS).includes(cat.name)) cat.group = 'Uniques';
      else if (cat.name === 'Rare Gear Bases' || cat.name === 'Special Bases') cat.group = 'Gear & other';
      for (const it of cat.items) {
        if (!it.kind) it.curated = (g.tiers || {})[it.name];
        // Unique bases: worth what their most valuable unique sells for (normal, not corrupted), and never below NeverSink's tier.
        else if (it.kind === 'unique') { it.curated = it.fixed; if (uniqueTop[it.name] != null) { it.ex = uniqueTop[it.name]; it.source = 'up to ' + uniqueBy[it.name]; } }
        if (it.members) { // each unique's tier on this base; the base takes the best (tierOf). No price yet, e.g. new in the game: B until we know better.
          it.at = Object.fromEntries(it.members.map(m => { const ex = priceOn[m.name + '|' + it.base] ?? null, t = autoTier({ ex, curated: it.fixed }, divine); return [m.key, ex == null ? bestOf([t, 'B']) : t]; }));
          it.auto = bestOf(Object.values(it.at));
        } else it.auto = it.kind === 'uname' ? bestOf(it.drops.map(b => b.at[it.key])) : autoTier(it, divine);
        // Skill and support gems under that go at Uber Plus Strict.
        // Worth 5+ exalted (tier A by price): no strictness hides it, even when the curated list, which is slower than the market, would.
        // Any unique ring goes into the Loreweave recipe, so rings show as long as the community filter keeps them for it.
        const recipe = it.kind === 'unique' && / Ring$/.test(it.base) && fromKey('uniques loreweaverecipe'); if (recipe && it.hide && it.hide.end < recipe.end) it.hide = recipe;
        it.hide = (!it.kind || it.kind === 'unique') && it.ex >= 5 ? NEVER : it.hide || TIER_HIDE[it.auto === 'B' && /^Uncut (Skill|Support)/.test(it.base) ? 'C' : it.auto]; if (!it.icon) it.icon = art(it.base || it.name); }
      cat.items.sort((a, b) => (b.ex ?? -1) - (a.ex ?? -1) || a.name.localeCompare(b.name));
    }
    const GROUP_ORDER = [undefined, 'Uniques', 'Gear & other'];
    const live = cats.filter(c => c.items.length).sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group));
    // exact names in rules and ready-made gear blocks pass the same check: one the game dropped is left out (a block left with none goes)
    const knownOnly = list => known ? list.filter(n => known.has(n)) : list;
    live.push({ name: RULE_CATEGORY, group: 'Gear & other', items: RULES.map(r => Object.assign({ ex: null, icon: art(RULE_ART[r.key]), rule: true, auto: r.tier, cat: RULE_CATEGORY }, r, { hide: r.hide || (r.ns && fromKey(r.ns)) || TIER_HIDE[r.tier] }, r.bases && !r.contains ? { bases: knownOnly(r.bases) } : {})) });
    for (const r of live[live.length - 1].items) if (r.early === true) for (const n of r.bases) { const i = live.flatMap(c => c.items).find(x => x.key === n); if (i) (i.forms = i.forms || []).push(r); }
    const knownBlock = b => { const c = [];
      for (const x of b.c) { const m = x.match(/^BaseType\s*==\s*(.*)$/); if (!m) { c.push(x); continue; }
        const names = knownOnly([...m[1].matchAll(/"([^"]+)"/g)].map(y => y[1])); if (!names.length) return null; c.push(`BaseType == ${q(names)}`); }
      return { ...b, c }; };
    const nsBlocks = Array.isArray(g.blocks) ? g.blocks.filter(b => b && /^[a-z0-9_>\- ]{1,80}$/i.test(b.k) && /^[SH.]{7}$/.test(b.st) && Array.isArray(b.c) && b.c.length < 40 && b.c.every(c => NS_COND.test(c))).map(knownBlock).filter(Boolean) : [];
    return { nsBlocks: nsBlocks.length ? nsBlocks : null, artOf: art, gameNames: raw.gameNames || null, itemChange: raw.itemChange || null, league: raw.league || 'offline', updated: raw.updated || null, divine, categories: live, all: live.flatMap(c => c.items) };
  }

  // Price thresholds in exalted orbs. Unpriced items use the filter-author default.
  // An item's recommended tier is the HIGHER of: its live price tier, and NeverSink's curated tier (the filter
  // FilterBlade is built on). So nothing either source rates as valuable can sink to D; D means both agree it's cheap.
  // A price that rests on few trades (it.few) lifts an item to B at most, unless it is ten times what S needs: then it is
  // valuable even if the price is far off (rare keys on a new league's first day).
  function autoTier(it, divine) {
    const byPrice = it.ex == null ? null : it.ex >= (divine || 50) / 2 * (it.few ? 10 : 1) ? 'S' : !it.few && it.ex >= 5 ? 'A' : it.ex >= 1 ? 'B' : it.ex >= 0.2 ? 'C' : 'D';
    const fixed = it.ex == null || it.fixed === 'S' || it.fixed === 'A' ? it.fixed : null;
    return [byPrice, it.curated, fixed].filter(Boolean).sort((a, b) => TIERS.indexOf(a) - TIERS.indexOf(b))[0] || 'D';
  }

  function normalizeProfile(p, db) {
    p = p || {};
    // Older saves had up to 3 "Custom" presets. The one in use becomes the normal setup (its strictness, tier moves and items).
    const old = p.strictness === 'custom' && Array.isArray(p.customs) && p.customs[clamp(p.custom, 0, p.customs.length - 1)];
    if (p.strictness === 'custom') p = { ...p, strictness: old ? clamp(old.base, 0, 6) : 'auto', ...(old ? { assign: old.assign, own: old.own, personal: old.personal, rar: old.rar, needs: old.needs } : {}) };
    const styles = {};
    for (const t of STYLED) {
      const was = (p.styles || {})[t], s = styles[t] = normStyle(was, THEMES.Classic[t]);
      // saved before uniques had colours of their own: a tier you had recoloured keeps your colours for its uniques
      if (was && was.uq === undefined && UNIQUE_LOOK[t] && !stock(t, s, x => [x.text, x.bg, x.border])) s.uq = { text: s.text, bg: s.bg, border: s.border };
    }
    // Moves of items missing from today's lists are kept (a list can miss an item for a while); only real tiers count.
    const assignOf = a => { const out = {}; for (const [k, v] of Object.entries(a && typeof a === 'object' ? a : {}).slice(0, 20000)) if (TIERS.includes(v) && k.length <= 200) out[k] = v; return out; };
    // own items: { name: tier }. Only names the game knows are written to the filter (see generate).
    // Older saves kept a plain list of Personal items.
    const ownOf = (o, legacy) => {
      const out = {}, list = [...(Array.isArray(legacy) ? legacy.map(n => [n, 'P']) : []), ...Object.entries(o && typeof o === 'object' ? o : {})];
      for (const [n, t] of list) { const c = clean(n); if (c && c.length <= 80 && TIERS.includes(t) && (c in out || Object.keys(out).length < MAX_OWN)) out[c] = t; }
      return out;
    };
    // Which rarities an own item shows in: { name: ['Normal'] }. Missing, none or all four = any rarity.
    const rarOf = (r, own) => {
      const out = {};
      for (const [n, l] of Object.entries(r && typeof r === 'object' ? r : {})) {
        const v = RARITIES.filter(x => Array.isArray(l) && l.includes(x));
        if (n in own && v.length && v.length < RARITIES.length) out[n] = v;
      }
      return out;
    };
    // How many sockets and which item level a white own item needs to show: { name: { sockets: 3, ilvl: 82 } }. 0 or missing = any.
    const needsOf = (o, own) => {
      const out = {};
      for (const [n, v] of Object.entries(o && typeof o === 'object' ? o : {})) {
        const w = { sockets: clamp(Math.round(v?.sockets) || 0, 0, 6), ilvl: clamp(Math.round(v?.ilvl) || 0, 0, 100) };
        if (n in own && (w.sockets || w.ilvl)) out[n] = w;
      }
      return out;
    };
    const mainOwn = ownOf(p.own, p.personal);
    const strictness = p.strictness === 'auto' || p.strictness == null ? 'auto' : clamp(p.strictness, 0, 6);
    // Gear with sockets / quality shown over everything but your own items (off unless you turn it on); quality = minimum %
    const sv = p.salvage && typeof p.salvage === 'object' ? p.salvage : {}, salvage = { sockets: sv.sockets === true, quality: sv.quality ? clamp(Math.round(sv.quality), 1, 30) : 0 };
    // Your other filters by name: each its own strictness, tier moves, mode and gear (looks stay shared). Kept tidy: 50.
    // links: the filter each character uses. Older saves kept one setup per character: each becomes a filter with that name.
    const name = filterName(p.name), filters = {}, links = {}, char = clean(p.char).slice(0, 40), obj = o => Object.entries(o && typeof o === 'object' ? o : {}), older = !p.filters && p.chars;
    if (!p.inFilter) for (const [n, c] of obj(older || p.filters).slice(0, 50)) {
      if (!clean(n) || !c || typeof c !== 'object' || (older && clean(n).slice(0, 40) === char)) continue;
      const k = freeName(filterName(n), [name, ...Object.keys(filters)]); if (older) links[clean(n).slice(0, 40)] = k;
      filters[k] = filterPart(normalizeProfile({ ...filterPart(c), customs: c.customs, custom: c.custom, inFilter: true /* older saves */ }, db));
    }
    if (older && char) links[char] = name;
    for (const [n, f] of obj(p.links).slice(0, 200)) if (clean(n) && (f === name || Object.hasOwn(filters, f))) links[clean(n).slice(0, 40)] = f;
    return { savedAt: Number(p.savedAt) || 0, name, styles, salvage, perChar: p.perChar === true, char, charSeen: Number(p.charSeen) || 0, filters, links, pickedAs: clean(p.pickedAs).slice(0, 40), plain: normPlain(p.plain), assign: assignOf(p.assign), own: mainOwn, rar: rarOf(p.rar, mainOwn), needs: needsOf(p.needs, mainOwn), strictness, autoOffset: clamp(p.autoOffset ?? 0, -1, 1), autoSave: !!p.autoSave, mode: MODES[p.mode] ? p.mode : 'trade', gear: normGear(p.gear), pName: clean(p.pName).replace(/[<>&"]/g, '').slice(0, 24) || null };
  }
  const FILTER_KEYS = ['strictness', 'autoOffset', 'assign', 'own', 'rar', 'needs', 'salvage', 'mode', 'gear'];
  const filterPart = p => JSON.parse(JSON.stringify(Object.fromEntries(FILTER_KEYS.map(k => [k, p[k]]))));
  const filterName = s => clean(s).slice(0, 80).replace(/^__proto__$/, '') || 'Lootsmith';
  // Only what server.js accepts in a file name: accents become plain letters (é -> e), other symbols go.
  const fileName = name => (name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/[^\w\- .'()]/g, '').replace(/\s+/g, ' ').replace(/\.{2,}/g, '.')
    .slice(0, 80).replace(/^[\s.]+|[\s.]+$/g, '') || 'Lootsmith') + '.filter';
  // The filter that would be saved to the same file as this name (Windows doesn't tell capitals apart), if any
  const sameFile = (name, names) => names.find(n => fileName(n).toLowerCase() === fileName(name).toLowerCase());
  function freeName(name, names) { let n = name; for (let i = 2; sameFile(n, names); i++) n = `${name.slice(0, 70)} ${i}`; return n; }
  // Another filter: keep this one's settings, take the other's (a new name starts from the current settings).
  function pickFilter(profile, to) {
    const name = filterName(to); if (name === profile.name) return profile;
    const filters = { ...profile.filters, [profile.name]: filterPart(profile) }, next = Object.hasOwn(filters, name) ? filters[name] : {}; delete filters[name];
    return { ...profile, ...next, filters, name };
  }
  // Another character: its own filter. One seen for the first time takes the open filter if nobody uses that yet, else a new one with its name.
  function playChar(profile, who) {
    const char = clean(who).slice(0, 40); if (!char || char === profile.char) return profile;
    const names = [profile.name, ...Object.keys(profile.filters)], taken = Object.values(profile.links).includes(profile.name) && names.length < 50;
    const to = Object.hasOwn(profile.links, char) ? profile.links[char] : taken ? freeName(filterName(char), names) : profile.name;
    return { ...pickFilter(profile, to), char, links: { ...profile.links, [char]: to } };
  }
  function renameFilter(profile, to) { // the open one
    const name = filterName(to); return { ...profile, name, links: Object.fromEntries(Object.entries(profile.links).map(([c, f]) => [c, f === profile.name ? name : f])) };
  }
  function removeFilter(profile, next) { // the open one: another opens
    const p = pickFilter(profile, next); delete p.filters[profile.name];
    return { ...p, char: '', links: Object.fromEntries(Object.entries(p.links).filter(([, f]) => f !== profile.name)) };
  }
  // A unique base type takes the tier of its best unique (the filter can't tell uniques on one base apart).
  const tierOf = (profile, item) => item.members && item.members.length ? item.members.map(m => profile.assign[m.key] || item.at[m.key]).sort((a, b) => TIERS.indexOf(a) - TIERS.indexOf(b))[0] : profile.assign[item.key] || item.auto;
  // Moved items follow their new tier's strictness behaviour.
  // A rare base or rule put on the tier it has anyway isn't moved: the filter leaves those to their own blocks (their tiers don't follow prices).
  const isMoved = (profile, item) => item.members ? item.members.some(m => profile.assign[m.key]) : !!profile.assign[item.key] && !((item.kind === 'rare' || item.rule) && profile.assign[item.key] === item.auto);
  const hideOf = (profile, item) => {
    const t = tierOf(profile, item), h = t === 'H' ? TIER_HIDE.H : t === item.auto && !isMoved(profile, item) ? item.hide : TIER_HIDE[t]; // your own move always counts, also when the price later agrees with it
    return profile.mode === 'ssf' && t !== 'H' && SSF_KEEP.has(item.rule ? item.key : item.cat) ? { camp: Math.max(h.camp, 4), end: Math.max(h.end, 4) } : h;
  };
  const isHidden = (profile, item, areaLevel) => {
    const s = strictnessAt(profile, areaLevel), h = hideOf(profile, item);
    if (tierOf(profile, item) === 'H') return true;
    // the filter hides a unique by its base, and a trial key by its item level first: hidden here only when every form of it is
    const forms = item.drops || !isMoved(profile, item) && item.forms || [];
    if (forms.length && !forms.every(i => isHidden(profile, i, areaLevel))) return false;
    return !!item.drops || s >= (areaLevel <= CAMPAIGN_MAX ? h.camp : h.end);
  };
  // What an Orb of Chance can turn each white base into, dearest first: { base: [{ n, dl, ex }] }. info: the wiki's uniques (ch: can be chanced); market: the priced ones.
  // Only the plain base's own price: Runeforged and Runemastered copies sell for far more, and a white base can't become one.
  // The market's copy, else the wiki's. An item with random lines comes from the market with every line it could have; the wiki says it in one, "<Random skill>", its choices in a table.
  function uniqueCard(m, w) {
    const pick = [], mods = w?.mods && w.mods.join('\n').replace(/<table[\s\S]*?<th[^>]*>([\s\S]*?)<\/th>[\s\S]*?<td>([\s\S]*?)<\/td>[\s\S]*?<\/table>/g, (x, head, all) => { pick.push(...all.split(/<hr[^>]*>/)); return head; }).replace(/ \(Hidden\)/g, '').replace(/<([^<>]*)>/g, (x, t) => /^\(/.test(t) ? t : `(${t})`).split('\n');
    return !m ? w ? { ...w, mods, pick } : null : mods && m.mods.length > mods.length + 2 ? { ...m, mods, pick } : m;
  }
  function chanceList(info, market) {
    const best = {}, out = {};
    for (const x of market || []) if (!x.corrupted && x.ex != null && x.base === info[x.name]?.b && !(best[x.name] >= x.ex)) best[x.name] = x.ex;
    for (const [n, x] of Object.entries(info)) if (x.ch && x.b) (out[x.b] = out[x.b] || []).push({ n, dl: x.dl, ex: best[n] ?? null });
    for (const l of Object.values(out)) l.sort((p, q) => (q.ex ?? -1) - (p.ex ?? -1) || p.n.localeCompare(q.n));
    return out;
  }
  // Why something you moved down or hid still shows, and in which tier; null when it does as you said (test.js checks this against the filter itself).
  function stillShows(profile, item) {
    // your own item counts only in a rarity you added it in: a white Stellar Amulet says nothing about the unique on it
    const kinds = { unique: ['Unique'], uname: ['Unique'], rare: ['Rare'], chance: ['Normal'], exotic: ['Normal', 'Magic', 'Rare'] }[item.kind] || RARITIES, ownsIt = n => profile.own[n] && kinds.some(r => (profile.rar?.[n] || RARITIES).includes(r));
    const t = tierOf(profile, item), names = [item.name, ...(item.bases && !item.rule ? item.bases : [item.base])], own = names.find(n => ownsIt(n) && profile.own[n] !== 'H');
    if (t === 'H' && own) return { why: 'own', name: own, tier: profile.own[own] };
    if (item.kind === 'uname') { // a filter sees only the base, so the best unique on it decides
      const b = item.baseItems.filter(b => !ownsIt(b.base)).sort((a, b) => TIERS.indexOf(tierOf(profile, a)) - TIERS.indexOf(tierOf(profile, b)))[0], best = b && tierOf(profile, b);
      if (!b || TIERS.indexOf(best) >= TIERS.indexOf(t)) return null;
      return { why: 'base', base: b.base, tier: best, name: b.members.find(m => m !== item && (profile.assign[m.key] || b.at[m.key]) === best)?.name || null };
    }
    const sv = profile.salvage || {}, has = l => item.classes.some(c => l.includes(c));
    if (t === 'H' && item.rule && item.classes && (item.rarity || []).join() !== 'Unique' && (sv.sockets && has(GEAR.concat(JEWELLERY)) || sv.quality && has(GEAR.concat(FLASKS)))) return { why: 'salvage' };
    return null;
  }
  // Area-level ranges where something with this hide profile is hidden. [] = never, [{lo:1,hi:null}] = always.
  function hiddenRanges(hide, segs) {
    const out = [];
    for (const g of segs) {
      if (g.s < (g.hi != null && g.hi <= CAMPAIGN_MAX ? hide.camp : hide.end)) continue;
      const last = out[out.length - 1];
      if (last && last.hi != null && last.hi + 1 === g.lo) last.hi = g.hi; else out.push({ lo: g.lo, hi: g.hi });
    }
    return out;
  }

  // ---------- generator ----------
  const q = list => list.map(s => `"${clean(s)}"`).join(' ');
  function styleLines(st, hide, ownColour) {
    if (hide) return ['    SetFontSize 18', '    DisableDropSound True'];
    const out = [`    SetFontSize ${st.font}`, ...(ownColour ? [] : [`    SetTextColor ${st.text.join(' ')}`])];
    if (st.border) out.push(`    SetBorderColor ${st.border.join(' ')}`);
    if (st.bg) out.push(`    SetBackgroundColor ${st.bg.join(' ')}`);
    const s = st.sound;
    if (s.type === 'game') out.push(`    PlayAlertSound ${s.id} ${s.volume}`);
    // Optional: the game refuses a whole filter over one missing sound file, e.g. one downloaded or shared without them
    if (s.type === 'custom') out.push(`    CustomAlertSoundOptional "${soundFile(s.file)}" ${s.volume}`);
    if (s.type === 'user') out.push(`    CustomAlertSoundOptional "lootsmith_${s.file}" ${s.volume}`);
    if (st.icon) out.push(`    MinimapIcon ${st.icon.size} ${st.icon.color} ${st.icon.shape}`);
    if (st.beam) out.push(`    PlayEffect ${st.beam.color}${st.beam.temp ? ' Temp' : ''}`);
    return out;
  }
  // For PlayStation and Xbox: a console has no sound files to play, so every sound of its own becomes one of the game's 16 (the same one each time)
  function forConsole(text) { const ids = new Map(); return text.replace(/CustomAlertSound(?:Optional)? "([^"]*)" (\d+)/g, (x, f, v) => { if (!ids.has(f)) ids.set(f, ids.size % 16 + 1); return `PlayAlertSound ${ids.get(f)} ${v}`; }); }
  const areaConds = r => [r.lo > 1 ? `AreaLevel >= ${r.lo}` : null, r.hi != null ? `AreaLevel <= ${r.hi}` : null].filter(Boolean);
  // One group of items/rule: Hide blocks for the area levels where strictness hides it, then the Show block.
  function emit(out, title, tier, conds, hide, profile, look, fallThrough) {
    if (!conds) return; // a rule whose every name the game dropped
    // only area levels the block itself can match (a campaign-only rule never needs a maps Hide block)
    const al = op => { const c = conds.find(x => x.startsWith('AreaLevel ' + op)); return c ? +c.split(' ').pop() : null; }, top = al('<='), bottom = al('>=');
    const ranges = tier === 'H' ? [{ lo: 1, hi: null }] : hiddenRanges(hide, segments(profile)).filter(r => (top == null || r.lo <= top) && (bottom == null || r.hi == null || r.hi >= bottom));
    const hideBlock = r => [`# ${title} — hidden${r.lo > 1 || r.hi != null ? ` at area level ${r.lo}${r.hi != null ? '–' + r.hi : '+'}` : ''}`, 'Hide', ...[...new Set([...conds, ...areaConds(r)])].map(c => '    ' + c), ...styleLines(null, true)].join('\n');
    if (fallThrough && tier !== 'H' && ranges.length) { // Show only where it's visible, no Hide blocks
      let lo = 1; const vis = [];
      for (const r of ranges) { if (r.lo > lo) vis.push({ lo, hi: r.lo - 1 }); lo = r.hi == null ? Infinity : r.hi + 1; }
      if (lo !== Infinity) vis.push({ lo, hi: null });
      for (const v of vis) showBlock(out, title, tier, [...conds, ...areaConds(v)], profile, look);
      return;
    }
    for (const r of ranges) out.push(hideBlock(r));
    if (ranges.some(r => r.lo <= (bottom ?? 1) && (r.hi == null || top != null && r.hi >= top))) return; // hidden wherever it can match
    showBlock(out, title, tier, conds, profile, look);
  }
  function showBlock(out, title, tier, conds, profile, look) {
    const wear = conds.includes('Rarity Unique') ? uniqueStyle(profile, tier) : profile.styles[tier], st = look ? { ...wear, ...look } : wear, rl = conds.find(c => /^Rarity /.test(c)), rars = rl ? rl.split(' ').slice(1) : [];
    const show = (t, cs, style, own) => out.push([`# ${t} — ${tierName(profile, tier)}`, 'Show', ...cs.map(c => '    ' + c), ...styleLines(style, false, own)].join('\n'));
    if (!ownColour(tier, conds) || !rars.some(r => plainEdited((profile.plain || {})[r]))) return show(title, conds, st, ownColour(tier, conds));
    // Plain gear with an edited look: one block per rarity. A rule's own look (e.g. the salvage border) still wins.
    for (const r of rars) {
      const p = (profile.plain || {})[r] || {}, mine = k => look && look[k] !== undefined;
      show(`${title}, ${PLAIN_NAMES[r] || r.toLowerCase()}`, conds.map(c => c === rl ? `Rarity ${r}` : c),
        { ...st, text: p.text || st.text, font: mine('font') ? st.font : p.font ?? st.font, bg: mine('bg') ? st.bg : p.bg || st.bg, border: mine('border') ? st.border : p.border || st.border }, !p.text);
    }
  }
  // Plain low-tier rares and magic items keep the game's own yellow/blue name, like the community filters, instead of
  // being greyed out; only a tier with its own background or border restyles them.
  const PLAIN_NAMES = { Normal: 'white', Magic: 'blue', Rare: 'yellow' };
  const ownColour = (tier, conds) => tier === 'D' && conds.some(c => /^Rarity /.test(c));
  function ruleConds(r) {
    const c = [];
    if (r.classes) c.push(`Class == ${q(r.classes)}`);
    if (r.bases) { if (!r.bases.length) return null; c.push(`BaseType ${r.contains ? '' : '== '}${q(r.bases)}`); }
    if (r.rarity) c.push(`Rarity ${r.rarity.join(' ')}`);
    if (r.flags) c.push(...r.flags);
    for (const [k, [op, v]] of Object.entries(r.ranges || {})) c.push(`${k} ${op} ${v}`);
    return c;
  }
  const GEAR_CONDS = { unique: ['Rarity Unique'], exotic: ['Rarity Normal Magic Rare'], chance: ['Rarity Normal', 'Corrupted False', 'Mirrored False'] };
  // Groups items by tier and hide profile, preserving tier order.
  function groups(profile, items, tierFn = i => tierOf(profile, i), hideFn = i => hideOf(profile, i)) {
    const m = new Map();
    for (const t of TIERS) for (const i of items) if (tierFn(i) === t) {
      const h = hideFn(i), k = `${t}|${h.camp}|${h.end}`;
      if (!m.has(k)) m.set(k, { tier: t, hide: h, items: [] });
      m.get(k).items.push(i);
    }
    return [...m.values()];
  }

  function generate(profile, db) {
    const strict = profile.strictness === 'auto' ? `Auto (${AUTO_MODES[profile.autoOffset]}): ` + autoBands(profile.autoOffset).map(b => `${b.label} ${STRICTNESS[b.s]}`).join(', ') : STRICTNESS[profile.strictness];
    const out = [`# ${clean(profile.name)} — Path of Exile 2 loot filter\n# Made with Lootsmith ${new Date().toISOString().slice(0, 10)} · prices: ${db.league}\n# Strictness: ${strict}\n# First matching block wins.`];
    // Your own items first, so they beat every other rule, in any rarity; they follow their tier's strictness (Personal never hides).
    // One block per tier and rarity choice, e.g. Stellar Amulet only when it drops white.
    // only names the game knows go in the file (a saved name the game dropped is kept, just not written)
    // any: "Uncut Skill Gem" means every level; the names in the game carry the level, so == would match none
    const own = new Map(), known = db.gameNames && new Set(db.gameNames);
    for (const [n, t] of Object.entries(profile.own || {})) { if (known && !known.has(n)) continue; const r = (profile.rar || {})[n], any = /^Uncut \w+ Gem$/.test(n), need = t !== 'H' && r?.join() === 'Normal' && (profile.needs || {})[n] || null, k = [t, r ? r.join(' ') : '', any, need?.sockets, need?.ilvl].join('|'); if (!own.has(k)) own.set(k, { t, r, any, need, names: [] }); own.get(k).names.push(n); }
    for (const any of [false, true]) for (const t of TIERS) for (const g of own.values()) if (g.t === t && g.any === any) { // a level you picked beats "every level"
      const title = 'Your items' + (g.r ? ', ' + g.r.join(' and ').toLowerCase() + ' only' : ''), conds = [`BaseType ${g.any ? '' : '== '}${q(g.names)}`, ...(g.r ? [`Rarity ${g.r.join(' ')}`] : [])];
      emit(out, title, t, [...conds, g.need?.sockets && `Sockets >= ${g.need.sockets}`, g.need?.ilvl && `ItemLevel >= ${g.need.ilvl}`].filter(Boolean), TIER_HIDE[t], profile);
      if (g.need) emit(out, title + ', too few sockets or too low a level', 'H', conds, TIER_HIDE.H, profile);
    }
    // Socketed / quality gear you farm (Style your loot): straight after your own items and your top bases, so it shows over everything else, everywhere
    const sv = profile.salvage || {};
    // a base you hid yourself stays hidden everywhere: also in the campaign, and with sockets or quality
    for (const [kind, conds] of [['exotic', GEAR_CONDS.exotic], ['chance', GEAR_CONDS.chance], ['rare', ['Rarity Rare']]]) {
      const names = db.all.filter(i => i.kind === kind && profile.assign[i.key] === 'H').map(i => i.base);
      if (names.length) emit(out, 'Bases you hid', 'H', [...conds, `BaseType == ${q(names)}`], TIER_HIDE.H, profile);
    }
    topBases(out, profile, db, [sv.sockets && 'Sockets > 0', sv.quality && `Quality >= ${sv.quality}`].filter(Boolean));
    if (sv.sockets) showBlock(out, 'Gear with sockets', 'X', ['Rarity Normal Magic Rare', `Class == ${q(GEAR.concat(JEWELLERY))}`, 'Sockets > 0'], profile, null);
    if (sv.quality) showBlock(out, `Gear with ${sv.quality}%+ quality`, 'X', ['Rarity Normal Magic Rare', `Class == ${q(GEAR.concat(FLASKS))}`, `Quality >= ${sv.quality}`], profile, null);
    const rule = r => { const t = tierOf(profile, r); emit(out, r.name, t, ruleConds(r), hideOf(profile, r), profile, t === r.tier ? r.look : null, /^r:(nmqual|sockS?)$/.test(r.key)); }; // salvage frames: where strictness ends them, your own class's gear still shows
    for (const r of db.all.filter(i => i.rule && i.early === true && (isMoved(profile, i) || !(i.bases || []).some(n => profile.assign[n])))) rule(r); // unless you moved that item yourself, and not this row
    for (const cat of db.categories) {
      if (cat.name === RULE_CATEGORY) continue;
      for (const g of groups(profile, cat.items.filter(i => !i.kind))) {
        const named = [...new Set(g.items.filter(i => !i.gemLevel).map(i => i.base))];
        if (named.length) emit(out, cat.name, g.tier, [`BaseType == ${q(named)}`], g.hide, profile);
        // no ==: the game's name goes on with " (Level 19)"
        for (const gem of g.items.filter(i => i.gemLevel)) emit(out, gem.name, g.tier, [`BaseType "${clean(gem.base)}"`, `GemLevel == ${gem.gemLevel}`], g.hide, profile);
      }
    }
    // Gear lists: uniques, special and chancing bases, then rare bases (82+ at tier, 65–81 one tier lower and one strictness level earlier).
    const gear = db.all.filter(i => i.kind && (i.kind === 'unique' || tierOf(profile, i) !== 'H')); // the ones you hid are written above
    const bases = (kind, keep = () => true) => { for (const g of groups(profile, gear.filter(i => i.kind === kind && keep(i))))
      emit(out, `${g.items[0].cat}${kind === 'chance' ? ' (chancing)' : ''}`, g.tier, [...GEAR_CONDS[kind], `BaseType == ${q(g.items.map(i => i.base))}`], g.hide, profile, null, !!db.nsBlocks && kind !== 'unique'); };
    // uniques with a Vaal modifier: after the unique bases of a higher tier, so a Chase unique keeps its look, and after the ones you moved.
    // Twice corrupted, over-quality, extra-socket and enchanted ones likewise, before the cheap bases that strictness hides.
    const vaal = db.all.find(i => i.early === 'uniques'), rank = i => TIERS.indexOf(tierOf(profile, i)), first = i => isMoved(profile, i) || rank(i) < rank(vaal), good = i => rank(i) <= TIERS.indexOf('A');
    const special = re => nsWrite(out, profile, db, (db.nsBlocks || []).filter(b => re.test(b.k)));
    bases('unique', first); rule(vaal); special(/^uniques (twice|over)/);
    bases('unique', i => !first(i) && good(i)); special(/^uniques (corrupted|vaaltype)/); bases('unique', i => !first(i) && !good(i)); bases('exotic'); bases('chance');
    const rares = gear.filter(i => i.kind === 'rare');
    if (db.nsBlocks) return nsGear(out, profile, db, rares);
    const rareBases = list => {
    for (const g of groups(profile, list)) emit(out, 'Rare Gear Bases, item level 82+', g.tier, ['Rarity Rare', 'ItemLevel >= 82', `BaseType == ${q(g.items.map(i => i.base))}`], g.hide, profile);
    const lowerHide = i => { const h = hideOf(profile, i); return tierOf(profile, i) === 'P' ? h : { camp: h.camp, end: Math.max(0, h.end - 1) }; }; // Personal never hides
    for (const g of groups(profile, list, i => LOWER[tierOf(profile, i)], lowerHide)) emit(out, 'Rare Gear Bases, item level 65–81', g.tier, ['Rarity Rare', 'ItemLevel >= 65', `BaseType == ${q(g.items.map(i => i.base))}`], g.hide, profile);
    };
    const tiered = i => i.key === 'r:ut5' || i.key === 'r:ut3'; // a high tier stands out on the best bases too, except on the ones you moved yourself
    rareBases(rares.filter(i => isMoved(profile, i))); yourGear(out, profile, 'maps'); for (const r of db.all.filter(i => i.rule && tiered(i))) rule(r); rareBases(rares.filter(i => !isMoved(profile, i)));
    for (const r of db.all.filter(i => i.rule && !i.early && !tiered(i))) { rule(r); if (r.key === 'r:sock') yourGear(out, profile, 'camp'); } // after the salvage frames
    return out.join('\n\n') + '\n';
  }

  // Special, chancing and rare bases in the top tiers that also have the sockets or quality you farm: written again above
  // that farming look, so a Chase base keeps its own look and sound. Gear without them is not touched.
  function topBases(out, profile, db, extras) {
    const top = new Set(['P', 'S', 'A']), gear = db.all.filter(i => i.kind);
    for (const x of extras) {
      const put = (title, conds, gs) => { for (const g of gs) if (top.has(g.tier)) emit(out, title, g.tier, [...conds, `BaseType == ${q(g.items.map(i => i.base))}`, x], g.hide, profile, null, true); };
      put('Top special bases to salvage', GEAR_CONDS.exotic, groups(profile, gear.filter(i => i.kind === 'exotic')));
      put('Top chancing bases to salvage', GEAR_CONDS.chance, groups(profile, gear.filter(i => i.kind === 'chance')));
      const rares = gear.filter(i => i.kind === 'rare' && (!db.nsBlocks || profile.assign[i.key] && profile.assign[i.key] !== i.auto));
      put('Top rare bases to salvage, item level 82+', ['Rarity Rare', 'ItemLevel >= 82'], groups(profile, rares));
      put('Top rare bases to salvage, item level 65–81', ['Rarity Rare', 'ItemLevel >= 65'], groups(profile, rares, i => LOWER[tierOf(profile, i)]));
    }
  }

  // NeverSink mode: rare bases you moved, then the other rules, then his gear blocks for each strictness band.
  function nsGear(out, profile, db, rares) {
    const moved = rares.filter(i => profile.assign[i.key] && profile.assign[i.key] !== i.auto);
    for (const g of groups(profile, moved)) emit(out, 'Rare Gear Bases, item level 82+', g.tier, ['Rarity Rare', 'ItemLevel >= 82', `BaseType == ${q(g.items.map(i => i.base))}`], g.hide, profile);
    const lowerHide = i => { const h = hideOf(profile, i); return tierOf(profile, i) === 'P' ? h : { camp: h.camp, end: Math.max(0, h.end - 1) }; };
    for (const g of groups(profile, moved, i => LOWER[tierOf(profile, i)], lowerHide)) emit(out, 'Rare Gear Bases, item level 65–81', g.tier, ['Rarity Rare', 'ItemLevel >= 65', `BaseType == ${q(g.items.map(i => i.base))}`], g.hide, profile);
    const ruled = new Set(NS_ROWS.map(x => x[1]));
    // The two low tier rows, moved: from item level 65 like their blocks, and Hidden or Decent leaves tiers 3 to 5 as they were.
    // A tier row turned down leaves the tiers above it alone too; turned up it covers rings, amulets and belts too, like his blocks. So does the campaign row, always.
    const raisedTier2 = tierOf(profile, db.all.find(i => i.key === 'r:ut2')) === 'C'; // tier 2 turned up to Decent: hiding the low tiers leaves it alone
    const cap = (key, t) => key === 'r:rare82' && t === 'H' && raisedTier2 ? 1 : /^r:rare(82|jew)$/.test(key) && 'CH'.includes(t) || key === 'r:ut2' && t === 'H' ? 2 : key === 'r:ut3' && 'DH'.includes(t) ? 4 : 0;
    const movedConds = (r, t) => { const c = ruleConds(/^r:ut/.test(r.key) && 'PSAB'.includes(t) || r.key === 'r:rarecamp' ? { ...r, classes: r.classes.concat(JEWELLERY) } : r).map(x => r.key === 'r:rare82' ? x.replace('ItemLevel >= 82', 'ItemLevel >= 65') : x); if (r.key === 'r:rarejew' && t === 'H') c.push('ItemLevel >= 65'); /* the campaign's are on the campaign row */ return cap(r.key, t) ? [...c, `UnidentifiedItemTier <= ${cap(r.key, t)}`] : c; };
    // His blocks with the rows you moved in between, each as its own rule. Good or better goes on top: nothing of his is louder.
    // Lower or hidden goes under his special finds and the rows worth more, so hiding the leftovers never hides those.
    const loud = r => 'PSAB'.includes(tierOf(profile, r)), one = (a, b, k) => !a[k] || !b[k] || a[k].some(x => b[k].includes(x));
    const meet = (a, b) => one(a, b, 'classes') && one(a, b, 'rarity') && !(a.ranges?.AreaLevel && b.ranges?.AreaLevel && a.ranges.AreaLevel[0] !== b.ranges.AreaLevel[0]);
    const write = (list, rows, between = () => {}, stops = []) => {
      const after = f => list.findLastIndex(f) + 1, head = after(nsFind), at = new Map();
      for (const r of rows) { const t = tierOf(profile, r), under = NS_UNDER[r.key];
        at.set(r, loud(r) ? Math.max(0, ...rows.filter(x => at.has(x) && !loud(x) && meet(x, r)).map(x => at.get(x))) // a part of it you turned down keeps that
          : /^r:(ut[53]|rare82|rarejew)$/.test(r.key) ? head : Math.max(head, after(b => /^ut->/.test(b.k)), under && (t !== 'C' || /gold/.test(under)) ? after(b => nsRow(b.k) === under) : 0)); }
      let from = 0;
      for (const i of [...new Set([...at.values(), ...stops, list.length])].sort((a, b) => a - b)) {
        nsWrite(out, profile, db, list.slice(from, i)); from = i;
        for (const r of rows) if (at.get(r) === i) { const t = tierOf(profile, r); emit(out, r.name, t, movedConds(r, t), hideOf(profile, r), profile); }
        between(i);
      }
    };
    const movedRows = db.all.filter(i => i.rule && ruled.has(i.key) && tierOf(profile, i) !== i.tier);
    const isGold = b => /^gold /.test(b.k);
    write(db.nsBlocks.filter(isGold), movedRows.filter(r => /^r:gold/.test(r.key))); // before "Other / new currency", which would catch gold
    for (const r of db.all.filter(i => i.rule && !i.early && !ruled.has(i.key))) { const t = tierOf(profile, r); emit(out, r.name, t, ruleConds(r), hideOf(profile, r), profile, t === r.tier ? r.look : null); }
    // a row you moved covers all its gear with its own rule (Personal shows it all, Hidden hides it all); the rest is his blocks
    const rows = movedRows.filter(r => !/^r:gold/.test(r.key));
    // the campaign part of Your gear goes after his special finds and salvage frames, so socketed or quality pieces keep them
    // and the maps part under his special finds (they have no row): a rare you can't use still sells when it is one of those
    const his = db.nsBlocks.filter(b => !isGold(b) && !/^uniques /.test(b.k));
    if (gearMaps(profile) || rows.some(r => !loud(r))) his.sort((a, b) => nsFind(b) - nsFind(a)); // all of those first, only when something can hide them
    // and under a low row you turned up to Decent, or that would do nothing
    const last = f => his.findLastIndex(f) + 1, up = k => rows.some(r => r.key === k && tierOf(profile, r) === 'C');
    const maps = Math.max(his.findIndex(b => !nsFind(b)), up('r:ut2') || up('r:raremap') ? last(b => /^ut->/.test(b.k)) : 0, up('r:raremap') ? last(b => nsRow(b.k) === 'r:rare82') : 0), camp = his.findLastIndex(b => /^leveling->salvagable/.test(b.k)) + 1;
    write(his, rows, i => { if (i === maps) yourGear(out, profile, 'maps'); if (i === camp) yourGear(out, profile, 'camp'); }, [maps, camp]);
    return out.join('\n\n') + '\n';
  }
  // His blocks as they are, per strictness band.
  function nsWrite(out, profile, db, list) {
    const rows = Object.fromEntries(db.all.filter(i => i.rule).map(r => [r.key, r])), segs = segments(profile);
    for (const b of list) {
      const row = rows[nsRow(b.k)];
      const t = row && tierOf(profile, row), part = row && (/^r:rare(82|jew)$/.test(row.key) && 'CH'.includes(t) || /^gold stack\dlvl/.test(b.k) && 'PSAB'.includes(t)); // its own rule stops at tier 2, or starts at 650 gold: his blocks keep the rest
      if (row && t !== row.tier && !part) continue; // moved: its own rule above covers it
      const at = g => b.st[g.s] === '.' ? null : b.st[g.s];
      const runs = [];
      for (const g of segs) { const v = at(g), last = runs[runs.length - 1]; if (last && last.v === v && last.hi != null && last.hi + 1 === g.lo) last.hi = g.hi; else runs.push({ v, lo: g.lo, hi: g.hi }); }
      const tier = nsTier(b.k, row), title = (row ? row.name : 'Gear') + ' (' + b.k.replace(/->/g, ' ') + ')';
      for (const r of runs) {
        if (!r.v || !canMatch(b.c, r)) continue;
        const conds = [...new Set([...b.c, ...(runs.length > 1 ? areaConds(r) : [])])];
        if (r.v === 'H') out.push([`# ${title} — hidden`, 'Hide', ...conds.map(c => '    ' + c), ...styleLines(null, true)].join('\n'));
        else showBlock(out, title, tier, conds, profile, row && row.look || null); // e.g. the salvage border
      }
    }
  }
  // Your gear: in the campaign your weapon types and armour show bigger and other weapon types hide from Semi-Strict up
  // (normal and magic only, never with sockets or quality: those salvage). In maps, optionally, rares you can't use hide from Strict up.
  function yourGear(out, profile, part) { // part: only the 'camp' or 'maps' half
    const g = profile.gear; if (!g || !g.on || (!g.weapons.length && !g.armour.length)) return;
    // the area levels come from the strictness bands where it hides (campaign or maps only)
    const segs = segments(profile), hides = (hide, conds, title) => { for (const r of hiddenRanges(hide, segs)) if (canMatch(conds, r)) out.push([`# ${title} — hidden`, 'Hide', ...[...conds, ...areaConds(r)].map(c => '    ' + c), ...styleLines(null, true)].join('\n')); };
    const other = WEAPONS.filter(w => !g.weapons.includes(w)), look = { font: 40, border: [200, 170, 110, 255] };
    if (g.camp && part !== 'maps') {
      if (g.weapons.length) showBlock(out, 'Your gear: weapons, campaign', 'D', ['Rarity Normal Magic', `Class == ${q(g.weapons)}`, `AreaLevel <= ${CAMPAIGN_MAX}`], profile, look);
      for (const k of g.armour) showBlock(out, `Your gear: ${ARMOUR_KINDS[k][0].toLowerCase()} pieces, campaign`, 'D', ['Rarity Normal Magic', `Class == ${q(ARMOUR_CLASSES)}`, ...armourConds(k), `AreaLevel <= ${CAMPAIGN_MAX}`], profile, look);
      if (g.weapons.length && other.length) hides({ camp: 2, end: 7 }, ['Rarity Normal Magic', `Class == ${q(other)}`, 'Sockets == 0', 'Quality == 0'], 'Other weapon types, campaign');
    }
    if (gearMaps(profile) && part !== 'camp') {
      if (g.weapons.length && other.length) hides({ camp: 7, end: 3 }, ['Rarity Rare', `Class == ${q(other)}`], 'Rare weapons your build can\u2019t use, maps');
      if (g.armour.length) for (const k of Object.keys(ARMOUR_KINDS).filter(k => !g.armour.includes(k))) hides({ camp: 7, end: 3 }, ['Rarity Rare', `Class == ${q(ARMOUR_CLASSES)}`, ...armourConds(k)], `Rare ${ARMOUR_KINDS[k][0].toLowerCase()} pieces, maps`);
    }
  }
  // false when the block's own AreaLevel can't fall in the band (no point writing it)
  function canMatch(conds, r) {
    let lo = r.lo, hi = r.hi == null ? 1000 : r.hi;
    for (const c of conds) { const m = c.match(/^AreaLevel\s*(>=|<=|>|<|==|=)?\s*(\d+)$/); if (!m) continue; const v = +m[2], op = m[1] || '==';
      if (op === '>=') lo = Math.max(lo, v); else if (op === '>') lo = Math.max(lo, v + 1); else if (op === '<=') hi = Math.min(hi, v); else if (op === '<') hi = Math.min(hi, v - 1); else { lo = Math.max(lo, v); hi = Math.min(hi, v); } }
    return lo <= hi;
  }

  const Core = { MODES, WEAPONS, ARMOUR_KINDS, gearFor, gearMaps, filterName, fileName, sameFile, pickFilter, playChar, renameFilter, removeFilter, stillShows, chanceList, uniqueCard, CUSTOM_SOUNDS, soundFile, PLAIN, plainEdited, tierName, tierLetter, RARITIES, MAX_OWN, STYLED, TIERS, STRICTNESS, STRICT_INFO, AUTO_MODES, CAMPAIGN_MAX, COLORS, BEAM_COLORS, SHAPES, THEMES, CAT_HINTS,
    autoBands, strictnessAt, recommend, hiddenRanges, buildDb, autoTier, normStyle, uniqueStyle, normalizeProfile, tierOf, isHidden, generate, forConsole, clean };
  root.Core = Core;
  if (typeof module !== 'undefined') module.exports = Core;
})(typeof window !== 'undefined' ? window : globalThis);
