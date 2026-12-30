// The campaign's permanent rewards (Path of Exile 2 1.0): what each one is, where it is, and which ones the game log shows you have.
// Checked 29 Dec 2026 against the game data, five guides and three characters' logs. Recheck after a patch that touches the campaign.
// at: the area it comes from. use: the town where you're handed it. pts: 2 Weapon Set Passive Skill Points. log: how older logs wrote it.
// The 1.0 game only writes the skill points and the Spirit skulls to its log. The rest you tick yourself.
(root => {
  const Q = 'QuestItems/', BOOK = [Q + 'Skillbooks/BileSoakedTome', 'Book of Specialisation'], PTS = '2 Weapon Set Passive Skill Points';
  const REWARDS = [
    { id: 'beira', act: 1, at: 'G1_2', area: 'Clearfell', get: '+10% to Cold Resistance', art: Q + 'CroneWolfHead', item: 'Head of the Winter Wolf', boss: 'Beira of the Rotten Pack', log: /^\+10% to Cold Res/ },
    { id: 'crowbell', act: 1, at: 'G1_11', area: 'Hunting Grounds', pts: 1, boss: 'The Crowbell' },
    { id: 'king', act: 1, at: 'G1_12', area: 'Freythorn', get: '+30 to Spirit', art: Q + 'CrystalSkull_Spirit_01a', item: 'Gembloom Skull', boss: 'The King in the Mists', skull: '1', log: /^\+30 to Spirit/ },
    { id: 'lute', act: 1, at: 'G1_13_1', use: 'G1_town', area: 'Ogham Farmlands', pts: 1, how: 'Find Una’s Lute in a hut, then take it back to Una in Clearfell Encampment.' },
    { id: 'candle', act: 1, at: 'G1_15', area: 'Ogham Manor', get: '+20 to maximum Life', art: Q + 'MudBurrowerGift', item: 'Candlemass\' Essence', boss: 'Candlemass, the Living Rite', log: /^\+20 to maximum Life/ },
    { id: 'kabala', act: 2, at: 'G2_4_1', area: 'Keth', pts: 1, boss: 'Kabala, Constrictor Queen' },
    { id: 'relics', act: 2, at: 'G2_6', area: 'Valley of the Titans', get: '+1 Charm Slot', art: Q + 'MedallionSerpentHalf', how: 'Find the Kabala Clan Relic in Keth and the Sun Clan Relic in The Bone Pits. Put both on the altar here.', plus: ['30% increased Charm Charges gained', '30% increased Charm Effect Duration'], log: /^\+1 Charm Slot|Charm (Charges|Effect)/ },
    { id: 'letter', act: 2, at: 'G2_8', use: 'G2_town', area: 'Deshar', pts: 1, how: 'Find the Final Letter, then take it to Shambrin in The Ardura Caravan.' },
    { id: 'garukhan', act: 2, at: 'G2_9_2', area: 'The Spires of Deshar', get: '+10% to Lightning Resistance', how: 'Click the shrine of the Sisters of Garukhan.', log: /^\+10% to Lightning Res/ },
    { id: 'silverfist', act: 3, at: 'G3_3', area: 'Jungle Ruins', pts: 1, boss: 'Mighty Silverfist' },
    { id: 'venom', act: 3, at: 'G3_4', area: 'The Venom Crypts', get: 'Venom Draught', art: Q + 'SnakeLadyPotionRed', how: 'Find the Corpse-snake Venom, then take it to Servi in Ziggurat Encampment.', pick: ['25% increased Stun Threshold', '30% increased Elemental Ailment Threshold', '25% increased Mana Regeneration Rate'], log: /Stun Threshold|Ailment Threshold|Mana Regeneration/ },
    { id: 'blackjaw', act: 3, at: 'G3_6_1', area: 'Jiquani\'s Machinarium', get: '+10% to Fire Resistance', art: Q + 'SoulCore', item: 'The Flame Core', boss: 'Blackjaw, the Remnant', log: /^\+10% to Fire Res/ },
    { id: 'ignagduk', act: 3, at: 'G3_7', area: 'The Azak Bog', get: '+30 to Spirit', art: Q + 'CrystalSkull_Spirit_02a', item: 'Gemrot Skull', boss: 'Ignagduk, the Bog Witch', skull: '2', log: /^\+30 to Spirit/ },
    { id: 'heart', act: 3, at: 'G3_16', area: 'Aggorat', pts: 1, how: 'Monsters here drop a Sacrificial Heart. Use it on the altar in the same area.' },
    { id: 'sulphite', act: 4, at: 'G4_1_1', area: 'Isle of Kin', get: '+10% to Lightning Resistance', art: Q + 'VoltaxicPotion', item: 'Sulphite Potion', boss: 'The Blind Beast' },
    { id: 'mana', act: 4, at: 'G4_4_1', area: 'Eye of Hinekora', get: '5% increased maximum Mana', how: 'Pay your respects at Navali’s Rest.', log: /^5% increased maximum Mana/ },
    { id: 'tawhoa', act: 4, at: 'G4_4_2', area: 'Halls of the Dead', get: 'Tattoo of Tawhoa', art: 'Currency/Tattoos/TattooDex01', how: 'Finish Tawhoa’s test.', pick: ['+5 to Dexterity', '+5% to Lightning Resistance'], log: /^\+5 to Dex|^\+5% to Lightning/ },
    { id: 'tasalio', act: 4, at: 'G4_4_2', area: 'Halls of the Dead', get: 'Tattoo of Tasalio', art: 'Currency/Tattoos/TattooInt01', how: 'Finish Tasalio’s test.', pick: ['+5 to Intelligence', '+5% to Cold Resistance'], log: /^\+5 to Int|^\+5% to Cold/ },
    { id: 'ngamahu', act: 4, at: 'G4_4_2', area: 'Halls of the Dead', get: 'Tattoo of Ngamahu', art: 'Currency/Tattoos/TattooStr01', how: 'Finish Ngamahu’s test.', pick: ['+5 to Strength', '+5% to Fire Resistance'], log: /^\+5 to Str|^\+5% to Fire/ },
    { id: 'yama', act: 4, at: 'G4_4_3', area: 'Trial of the Ancestors', pts: 1, art: 'Currency/Tattoos/TattooNoteable01', how: 'Defeat Yama the White, then talk to Navali.' },
    { id: 'shark', act: 4, at: 'G4_3_1', area: 'Whakapanu Island', get: 'Kaom’s or Rakiata’s Lesson', art: Q + 'SharkFinQuestItem', how: 'Defeat the Great White One, then take the Shark Fin to Kaimana in Ngakanu.', pick: ['30% increased Global Armour, Evasion and Energy Shield', '15% of Armour also applies to Elemental Damage, Deflection Rating equal to 12% of Evasion Rating and 12% faster start of Energy Shield Recharge'], log: /Global Armour|^\+15% of Armour|Deflection Rating|faster start of Energy/ },
    { id: 'tome', act: 4, at: 'G4_2_2', use: 'G4_town', area: 'Journey\'s End', pts: 1, how: 'Defeat Omniphobia, Fear Manifest, then talk to Tujen.' },
    { id: 'prison', act: 4, at: 'G4_5_1', area: 'Abandoned Prison', get: 'Better flask recovery', how: 'Find the Chapel Key, open the chapel and use the statue inside.', pick: ['30% increased Life Recovery from Flasks', '30% increased Mana Recovery from Flasks'], log: /Recovery from Flasks/ },
    { id: 'vial', act: 5, at: 'G5_3_1', area: 'The Cisterns', get: '5% increased maximum Life', art: Q + 'DjinnFlaskFull', item: 'Mysterious Vial', how: 'Destroy the roach nests on the water wheel, then talk to Elwynian.' },
    { id: 'thrax', act: 5, at: 'G5_6', use: 'G5_town', area: 'The Grand Arena', pts: 1, how: 'Defeat Thrax, Cyclops of Trarthus and find Veronica. Then talk to Cedrus or Elwynian.' },
    { id: 'blight', act: 5, at: 'G5_8_2', area: 'Blighted Crypt', get: '+40 to Spirit', art: Q + 'CrystalSkull_Spirit_02b', item: 'Gemcrust Skull', boss: 'Blighted Revulsion', skull: '3' },
    { id: 'armando', act: 5, at: 'G5_4', area: 'Den of Pleasure', pts: 1, boss: 'Armando, the Showman' },
    { id: 'oriana', act: 6, at: 'G6_5', area: 'Oriana\'s Dream', pts: 1, boss: 'Oriana, the Fractured' },
    { id: 'beast', act: 6, at: 'G6_6_2', use: 'G_Endgame_Town', area: 'Nexus of Nightmare', pts: 1, how: 'Defeat the Beast, then talk to Doryani in The Ziggurat Refuge.' },
    // Before 1.0 the three Interludes stood where Acts 5 and 6 are. They are gone, so these only show for a character that has them.
    { id: 'p-oswin', act: 0, at: 'P1_5', area: 'Interlude 1', pts: 1 }, { id: 'p-life', act: 0, at: 'P2_1', area: 'Interlude 2', get: '5% increased maximum Life', art: Q + 'DjinnFlaskFull', log: /^5% increased maximum Life/ },
    { id: 'p-book2', act: 0, at: 'P2_Town', area: 'Interlude 2', pts: 1 }, { id: 'p-qimah', act: 0, at: 'P2_6', area: 'Interlude 2', get: 'The Seven Pillars', log: /^\+5% to all Elemental|^\+5 to all Attributes|Cooldown Recovery/, texts: true },
    { id: 'p-spirit', act: 0, at: 'P3_2', area: 'Interlude 3', get: '+40 to Spirit', art: Q + 'CrystalSkull_Spirit_02b', log: /^\+40 to Spirit/ }, { id: 'p-book3', act: 0, at: 'P3_Town', area: 'Interlude 3', pts: 1 }, { id: 'p-end', act: 0, at: 'P3_7', use: 'G4_town', area: 'Kingsmarch', pts: 1 },
  ];
  for (const r of REWARDS) if (r.pts) { r.get = PTS; r.art = r.art || BOOK[0]; r.item = r.boss ? BOOK[1] : ''; }

  // visits: [{ id, got: ['points' | 'skull1' | the game's own words, …] }] of one character, oldest first. Returns { id: true or the words }.
  function found(visits) {
    const have = {}, been = new Set(), late = [], free = f => REWARDS.find(r => !have[r.id] && f(r));
    for (const v of visits) for (const g of v.got || []) {
      if (g === 'points') { const r = free(r => r.pts && r.at === v.id) || free(r => r.pts && r.use === v.id); if (r) have[r.id] = true; else late.push(v); continue; }
      const k = /^skull(\d)$/.exec(g), fits = r => k ? r.skull === k[1] : r.log?.test(g), r = REWARDS.find(r => fits(r) && r.at === v.id) || free(fits) || REWARDS.find(r => fits(r) && typeof have[r.id] === 'string'); // used in its own area, carried away and used later, or one more line of the same reward
      if (r) have[r.id] = r.pick || r.plus || r.texts ? [...new Set([...(have[r.id] || '').split('\n').filter(Boolean), g])].join('\n') : true;
    }
    // A book used somewhere else: the earliest one you had been near by then
    for (const v of late) { been.clear(); for (const x of visits) { been.add(x.id); if (x === v) break; } const r = free(r => r.pts && been.has(r.at)); if (r) have[r.id] = true; }
    return have;
  }
  const api = { REWARDS, found };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Rewards = api;
})(typeof window !== 'undefined' ? window : globalThis);
