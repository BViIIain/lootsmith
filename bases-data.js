// The White bases guide: which white bases crafters want, from which item level, and why.
// Bases: [name, how wanted (3 most wanted, 2 wanted, 1 for certain builds), lowest item level still wanted, what it's good for].
// why: [item level, what it unlocks, words of that modifier in mod-pools.json]: a test checks every one. sockets: what a copy with one extra has.
// Not here: Grasping Mail, Absent Amulet and the Breach and Biostatic Rings. Nobody sells a white one (checked on the trade site, 27 Dec 2026).
// shortcut: a fixed list from crafting filters and build guides, checked December 2026 (game version 1.0); look again when a patch changes bases or modifiers
(typeof module !== 'undefined' ? module.exports : window).WHITE_BASES = [
  { name: 'Helmets', kind: 'armour', sockets: 2, why: [[82, 'Fire, cold and lightning resistance up to 45%', '+(41-45)% to'], [81, 'Chaos resistance up to 27%', '+(24-27)% to Chaos'], [78, 'The best life and defence modifier', '(39-42)% increased']], bases: [
    ['Ancestral Tiara', 3, 79, 'The most energy shield of any helmet. Casters and minion builds want it.'],
    ['Imperial Greathelm', 2, 81, 'The most armour of any helmet.'],
    ['Kamasan Tiara', 2, 82, 'Almost as much energy shield as the Ancestral Tiara, and you can wear it at level 75.']] },
  { name: 'Body armours', kind: 'armour', sockets: 3, why: [[82, 'Fire, cold and lightning resistance up to 45%', '+(41-45)% to'], [81, 'Chaos resistance up to 27%', '+(24-27)% to Chaos'], [80, 'Life up to 250', '+(225-250) to maximum Life']], bases: [
    ['Vile Robe', 3, 79, 'More energy shield than any other robe, and you can wear it at level 65.'],
    ['Slipstrike Vest', 3, 81, 'The most evasion of any body armour.'],
    ['Warlord Cuirass', 3, 82, 'A lot of armour, and part of it also works against fire, cold and lightning.'],
    ["Falconer's Jacket", 3, 82, 'Evasion and energy shield, with extra movement speed.'],
    ['Sleek Jacket', 2, 81, 'Evasion and energy shield, and you can wear it at level 65.']] },
  { name: 'Boots', kind: 'armour', sockets: 2, why: [[82, '35% movement speed, the most boots can have', '35% increased Movement Speed'], [82, 'Fire, cold and lightning resistance up to 45%', '+(41-45)% to'], [81, 'Chaos resistance up to 27%', '+(24-27)% to Chaos']], bases: [
    ['Daggerfoot Shoes', 3, 82, 'The most evasion and energy shield on boots that have both.'],
    ['Vaal Greaves', 3, 82, 'Almost the most armour, and you can wear them at level 75.'],
    ['Blacksteel Sabatons', 2, 82, 'The most armour and evasion on boots that have both.'],
    ['Drakeskin Boots', 2, 82, 'The most evasion of any boots.'],
    ['Sekhema Sandals', 1, 82, 'The most energy shield of any boots.'],
    ['Tasalian Greaves', 1, 82, 'The most armour of any boots.']] },
  { name: 'Gloves', kind: 'armour', sockets: 2, why: [[82, 'Fire, cold and lightning resistance up to 45%', '+(41-45)% to'], [81, 'Chaos resistance up to 27%', '+(24-27)% to Chaos'], [78, 'The best life and defence modifier', '(39-42)% increased']], bases: [
    ['Massive Mitts', 2, 79, 'The most armour of any gloves.'],
    ['Sirenscale Gloves', 2, 82, 'The most energy shield of any gloves.'],
    ['Vaal Mitts', 2, 82, 'Almost the most armour, and you can wear them at level 75.'],
    ['Blacksteel Gauntlets', 1, 82, 'The most armour and evasion on gloves that have both.'],
    ['Polished Bracers', 1, 82, 'The most evasion of any gloves. Bow and spear builds use them.']] },
  { name: 'Shields and foci', kind: 'armour', sockets: 2, why: [[82, 'Fire, cold and lightning resistance up to 45%', '+(41-45)% to'], [81, 'Chaos resistance up to 27%', '+(24-27)% to Chaos']], bases: [
    ['Tawhoan Tower Shield', 3, 82, 'The most armour of any tower shield. At item level 81 it can also raise your maximum resistances the most.'],
    ['Tasalian Focus', 2, 82, 'The most energy shield of any focus. Casters want it.']] },
  { name: 'Quivers', kind: 'armour', why: [[82, 'Projectile speed up to 40%', '(36-40)% increased Projectile Speed'], [81, 'Bow damage up to 45%', '(41-45)% increased Damage with Bow'], [80, 'The best chance to fire an extra projectile', 'fire an additional Projectile']], bases: [
    ['Primed Quiver', 1, 82, 'Attack speed. Most bow builds use it.'],
    ['Visceral Quiver', 1, 82, 'Critical hit chance. For bow builds that rely on critical hits.']] },
  { name: 'Bows and crossbows', kind: 'weapon', sockets: 3, why: [[82, 'Physical damage up to 179%', '(170-179)% increased Physical'], [81, 'The most added fire, cold and lightning damage', 'Lightning Damage'], [81, 'The most levels of Projectile Skills', 'to Level of all Projectile Skills']], bases: [
    ['Obliterator Bow', 3, 82, 'Its Rain skills fire far more projectiles. Rain of Arrows builds want it.'],
    ['Extravagant Crossbow', 3, 81, 'For builds that use Merging skills.'],
    ['Warmonger Bow', 2, 81, 'The most damage of any bow. Good for every bow build.'],
    ['Gemini Bow', 2, 82, 'It can fire an extra arrow without any modifier for it.'],
    ['Siege Crossbow', 2, 82, 'One more grenade with every shot. The one for grenade builds.'],
    ['Gemini Crossbow', 2, 82, 'High damage, and one more projectile for Rain skills.'],
    ['Desolate Crossbow', 2, 82, 'High damage, and your skills are ready again sooner.']] },
  { name: 'Two-handed weapons', kind: 'weapon', sockets: 3, why: [[82, 'Physical damage up to 179%', '(170-179)% increased Physical'], [81, 'The most added fire, cold and lightning damage', 'Lightning Damage'], [81, 'The most levels of Melee Skills', 'to Level of all Melee Skills'], [77, 'Attack speed up to 28%', '(26-28)% increased Attack Speed']], bases: [
    ['Ancestral Sword', 3, 82, 'For builds that use Buried Blades.'],
    ['Holy Longsword', 3, 81, 'Almost the most damage of any two-handed sword, and it attacks faster.'],
    ['Khanda', 3, 81, 'High damage, and it breaks armour with every hit.'],
    ['Tyrant Blade', 3, 82, 'High damage, and it intimidates enemies when you kill one.'],
    ['Maji Talisman', 3, 82, 'More maximum Rage. For druids who fight as an animal.'],
    ['Greatsword', 2, 79, 'The most damage of any two-handed sword and a high critical hit chance, but slow.'],
    ['Balanced Longsword', 2, 81, 'High damage with nothing special on it.'],
    ['Sinister Quarterstaff', 1, 82, 'The highest critical hit chance of any quarterstaff.']] },
  { name: 'Daggers and spears', kind: 'weapon', sockets: 2, why: [[82, 'Physical damage up to 179%', '(170-179)% increased Physical'], [81, 'The most added fire, cold and lightning damage', 'Lightning Damage'], [81, 'The most levels of Melee or Projectile Skills', 'to Level of all']], bases: [
    ['Storm Dagger', 3, 82, 'The most damage of any dagger.'],
    ['Ritual Dagger', 3, 82, 'High critical hit chance. For builds that ambush enemies.'],
    ['Ornate Knife', 3, 82, 'Your ambushing hits do more damage on average.'],
    ['Crescent Dagger', 3, 82, 'A fast dagger for builds that ambush enemies.'],
    ['Spectral Kris', 3, 82, 'More maximum Darkness.'],
    ['Cinquedea', 2, 81, 'Pulls one more Impale out of the enemy with every hit.'],
    ['Akoyan Spear', 1, 82, 'The highest critical hit chance of any spear.']] },
  { name: 'Traps', kind: 'weapon', sockets: 3, why: [[82, 'Physical damage up to 179%', '(170-179)% increased Physical'], [81, 'The most added fire, cold and lightning damage', 'Lightning Damage'], [81, 'The most levels of Trap Skills', 'to Level of all']], bases: [
    ['Mechanised Trap', 2, 82, 'You can throw one more trap before you have to wait.'],
    ['Masterwork Trap', 2, 82, 'You can have one more trap on the ground.'],
    ['Heavy Trap', 2, 82, 'High damage, and its traps go off a second time.']] },
  { name: 'Wands', kind: 'weapon', sockets: 2, why: [[80, 'The best spell damage', '% more Spell Damage'], [80, 'The most cast speed', 'increased Cast Speed'], [80, 'The most damage gained as extra fire, cold or lightning', 'of Damage as Extra Fire Damage']], bases: [
    ['Dueling Wand', 2, 80, 'For casters. It comes with the skill Spellslinger.'],
    ['Galvanic Wand', 2, 80, 'For lightning casters. It comes with the skill Galvanic Field.'],
    ['Withered Wand', 2, 80, 'For chaos casters. It comes with the skill Chaos Bolt.']] },
  { name: 'Staves', kind: 'weapon', sockets: 3, why: [[80, 'The best spell damage', '% more Spell Damage'], [80, 'The most cast speed', 'increased Cast Speed'], [80, 'The most damage gained as extra fire, cold or lightning', 'of Damage as Extra Fire Damage']], bases: [
    ['Sanctified Staff', 2, 80, 'For casters. It comes with the skill Consecrate.']] },
  { name: 'Sceptres', kind: 'weapon', sockets: 2, why: [[82, 'Spirit up to 65%', '(61-65)% increased Spirit'], [82, 'The most damage for your allies', 'Allies in your Presence deal (105-119)%'], [78, '+4 to the level of Minion Skills', '+4 to Level of all Minion Skills']], bases: [
    ['Rattling Sceptre', 1, 82, 'For minion builds. It comes with the skill Skeletal Warrior.']] },
  { name: 'Amulets', kind: 'jewellery', why: [[82, 'Fire, cold and lightning resistance up to 45%', '+(41-45)% to'], [80, 'The most energy shield', '+(80-89) to maximum Energy Shield'], [75, '+3 to the level of all your skills of one kind', '+3 to Level of all Spell Skills']], bases: [
    ['Solar Amulet', 3, 79, 'More Spirit, for minions and lasting buffs.'],
    ['Gold Amulet', 2, 79, 'You find rarer items. Most people want it for that.']] },
  { name: 'Rings', kind: 'jewellery', why: [[82, 'Fire, cold and lightning resistance up to 45%', '+(41-45)% to'], [81, 'Chaos resistance up to 27%', '+(24-27)% to Chaos'], [79, 'The best mana regeneration', '(60-69)% increased Mana Regeneration']], bases: [
    ['Prismatic Ring', 2, 79, 'Fire, cold and lightning resistance in one line.'],
    ['Amethyst Ring', 2, 81, 'Chaos resistance, the hardest one to get.'],
    ['Ruby Ring', 2, 79, 'Fire resistance.'],
    ['Sapphire Ring', 2, 81, 'Cold resistance.'],
    ['Topaz Ring', 2, 81, 'Lightning resistance.'],
    ['Gold Ring', 2, 81, 'You find rarer items.']] },
  { name: 'Belts', kind: 'jewellery', why: [[82, 'Fire, cold and lightning resistance up to 45%', '+(41-45)% to'], [81, 'The most flask and charm charges', '(35-40)% increased Flask Charges gained'], [80, 'The most armour', '+(312-351) to Armour']], bases: [
    ['Plate Belt', 3, 81, 'A lot of armour on a belt.']] },
];
