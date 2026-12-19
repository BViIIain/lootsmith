// Synthetic drops: every released base the game can drop at an area level, in the rarities and states that matter.
const S = __dirname + '/';
const b = require(S + 'repoe/base_items.min.json'), ic = require(S + 'repoe/item_classes.min.json');
const GEAR = ['Amulets', 'Belts', 'Body Armours', 'Boots', 'Bows', 'Bucklers', 'Crest Shields', 'Crossbows', 'Daggers', 'Foci', 'Gloves', 'Helmets', 'One Hand Maces', 'One Hand Swords', 'Quarterstaves', 'Quivers', 'Rings', 'Sceptres', 'Spears', 'Staves', 'Talismans', 'Targes', 'Tower Shields', 'Traps', 'Two Hand Maces', 'Two Hand Swords', 'Wands', 'Claws', 'Flails', 'One Hand Axes', 'Two Hand Axes'];
const OTHER = ['Stackable Currency', 'Omen', 'Augment', 'Uncut Skill Gems', 'Uncut Spirit Gems', 'Uncut Support Gems', 'Waystones', 'Tablet', 'Map Fragments', 'Jewels', 'Relics', 'Charms', 'Life Flasks', 'Mana Flasks', 'Breachstones', 'Vault Keys', 'Pinnacle Keys', 'Wombgifts', 'Expedition Logbook', 'Coin', 'Inscribed Ultimatum', 'Trial Coins'];
const bases = Object.values(b).filter(x => x.release_state === 'released' && x.domain !== 'undefined').map(x => {
  const p = x.properties || {}; return { name: x.name, cls: (ic[x.item_class] || {}).name || x.item_class, drop: x.drop_level || 1, w: x.inventory_width, h: x.inventory_height,
    BaseArmour: p.armour ? p.armour.max : 0, BaseEvasion: p.evasion ? p.evasion.max : 0, BaseEnergyShield: p.energy_shield ? p.energy_shield.max : 0 };
});
const seen = new Set(), uniq = bases.filter(x => !seen.has(x.cls + x.name) && seen.add(x.cls + x.name));
function dropsAt(AL) {
  const out = [], base = x => ({ cls: x.cls, base: x.name, Width: x.w, Height: x.h, BaseArmour: x.BaseArmour, BaseEvasion: x.BaseEvasion, BaseEnergyShield: x.BaseEnergyShield, AreaLevel: AL, ItemLevel: AL, DropLevel: x.drop });
  for (const cls of GEAR) {
    const list = uniq.filter(x => x.cls === cls && x.drop <= AL).sort((a, c) => c.drop - a.drop);
    for (const x of list.slice(0, 8)) {
      for (const rarity of ['Normal', 'Magic', 'Rare']) {
        const tiers = rarity === 'Normal' ? [0] : [1, 2, 3, 5];
        for (const t of tiers) out.push({ ...base(x), rarity, UnidentifiedItemTier: t, _k: `${cls} ${rarity}${t ? ' t' + t : ''}` });
      }
      out.push({ ...base(x), rarity: 'Normal', Quality: 10, _k: `${cls} Normal quality` });
      out.push({ ...base(x), rarity: 'Magic', Sockets: 1, UnidentifiedItemTier: 1, _k: `${cls} Magic socketed` });
    }
  }
  for (const cls of OTHER) for (const x of uniq.filter(y => y.cls === cls && y.drop <= AL)) {
    const d = { ...base(x), rarity: /Jewels|Relics/.test(cls) ? 'Magic' : 'Normal', StackSize: 1, _k: `${cls}: ${x.name}` };
    if (cls === 'Waystones') { const t = +(x.name.match(/Tier (\d+)/) || [])[1]; if (!t) continue; d.WaystoneTier = t; }
    if (/Uncut/.test(cls)) { d.ItemLevel = Math.min(20, Math.max(1, Math.floor(AL / 4))); d.GemLevel = d.ItemLevel; }
    out.push(d);
    if (/Flasks|Charms/.test(cls)) out.push({ ...d, Quality: 20, _k: d._k + ' 20% quality' });
  }
  for (const n of [50, 150, 300, 450, 600, 800, 1500, 3000, 6000]) out.push({ cls: 'Stackable Currency', base: 'Gold', rarity: 'Normal', StackSize: n, AreaLevel: AL, ItemLevel: AL, _k: `Gold ${n}` });
  return out;
}
module.exports = { dropsAt };
