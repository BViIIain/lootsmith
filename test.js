// Self-check: node test.js
const assert = require('assert');
const fs = require('fs');
// Everything the app would store goes to a folder of its own, set before any module looks: never this project's real cache.
const TEST_DATA = fs.mkdtempSync(require('path').join(require('os').tmpdir(), 'lootsmith-test-'));
process.env.LOOTSMITH_DATA = TEST_DATA;
process.on('exit', () => { try { fs.rmSync(TEST_DATA, { recursive: true, force: true }); } catch {} });
global.window = global;
require('./data.js');
const C = require('./core.js');
const { parseNeverSink } = require('./update-prices.js');

const db = C.buildDb(window.LOOT_DB);
const find = (n, kind) => db.all.find(i => i.name === n && (kind === undefined || i.kind === kind));
assert(db.all.length > 1000, 'item database loaded: ' + db.all.length);
assert(find('Divine Orb').icon, 'divine has icon');
assert.strictEqual(find('Divine Orb').auto, 'S');
assert.strictEqual(find('Mirror of Kalandra').auto, 'S', 'unpriced extra keeps its default tier');
assert.strictEqual(new Set(db.all.map(i => i.key)).size, db.all.length, 'keys unique');
assert.strictEqual(db.categories[0].name, 'Currency');
const shown = db.categories.filter(c => !c.hidden).map(c => c.name);
assert.deepStrictEqual(shown.filter(n => /^Unique |Other uniques/.test(n)), ['Unique armour', 'Unique weapons', 'Unique accessories', 'Unique flasks & charms', 'Other uniques'], 'unique sections like PoE Overlay II');
assert(shown.indexOf('Rare Gear Bases') > shown.indexOf('Other uniques') && !shown.includes('Unique Items'), 'base-type list is hidden; gear after uniques');
// A unique base shows at its best unique's tier; moving that unique moves the base.
const ubase = db.all.find(i => i.kind === 'unique' && i.members && i.members.length > 1);
const best = m => m.map(x => x.auto).sort((x, y) => C.TIERS.indexOf(x) - C.TIERS.indexOf(y))[0];
const p0 = C.normalizeProfile(null, db);
assert.strictEqual(C.tierOf(p0, ubase), best(ubase.members), 'base takes its best unique tier');
assert.deepStrictEqual(C.chanceList({ A: { b: 'Belt', ch: 1 }, B: { b: 'Belt', ch: 1, dl: 65 }, Boss: { b: 'Belt' } }, [{ name: 'A', base: 'Belt', ex: 2 }, { name: 'B', base: 'Belt', ex: 9 }, { name: 'B', base: 'Runeforged Belt', ex: 99 }, { name: 'A', base: 'Belt', ex: 50, corrupted: true }]),
  { Belt: [{ n: 'B', dl: 65, ex: 9 }, { n: 'A', dl: undefined, ex: 2 }] }, 'chance results: dearest first, no boss uniques, only the plain base\'s uncorrupted price');
const p1 = { ...p0, assign: Object.fromEntries(ubase.members.map(m => [m.key, 'H'])) };
assert.strictEqual(C.tierOf(p1, ubase), 'H', 'hiding every unique on a base hides the base');
assert(db.all.filter(i => i.kind === 'uname').every(i => i.icon), 'every unique has a picture');
// Chancing bases follow their best unique's live price: 20+ divine lifts the base to B (never lower than its curated tier); cheaper ones aren't added.
{
  const raw = JSON.parse(JSON.stringify(window.LOOT_DB)), d = raw.divine, names = new Set(raw.gameNames);
  const pick = n => names.has(n) && !raw.uniques.some(u => u.base === n); // a real base no listed unique uses yet
  const [rich, cheap] = db.all.filter(i => i.kind === 'rare').map(i => i.base).filter(n => pick(n) && !db.all.some(x => x.key === 'chance:' + n));
  const [, , boss, thin] = db.all.filter(i => i.kind === 'rare').map(i => i.base).filter(n => pick(n) && !db.all.some(x => x.key === 'chance:' + n));
  raw.uniques.push({ name: 'Test Rich', base: rich, group: 'Accessories', ex: 25 * d, listings: 9, corrupted: false }, { name: 'Test Cheap', base: cheap, group: 'Accessories', ex: 2 * d, listings: 9, corrupted: false },
    { name: 'Test Corrupt', base: cheap, group: 'Accessories', ex: 90 * d, listings: 9, corrupted: true }, { name: 'Test Boss Only', base: boss, group: 'Armour', ex: 300 * d, listings: 9, corrupted: false, nr: 1 },
    { name: 'Test Thin', base: thin, group: 'Armour', ex: 300 * d, listings: 3, corrupted: false });
  const cdb = C.buildDb(raw), ch = cdb.all.find(i => i.key === 'chance:' + rich);
  assert(ch && ch.auto === 'B' && /Test Rich/.test(ch.source), 'a base whose unique sells for 20+ div becomes a B-tier chancing base');
  for (const b of [cheap, boss, thin]) assert(!cdb.all.some(i => i.key === 'chance:' + b), 'cheap, corrupted, boss-only or thinly listed uniques add no chancing base: ' + b);
  assert(C.generate(C.normalizeProfile({}), cdb).includes('BaseType == "' + rich + '"'), 'the new chancing base is written to the filter');
}
// Maps: rare and magic gear shows by its unidentified tier on Regular to Strict (it was item level 82+ only, so nearly
// every rare in normal maps was hidden from Regular up).
{
  const blk = (f, title) => f.split('\n\n').filter(b => b.includes('# ' + title));
  for (const s of [1, 2, 3]) {
    const f = C.generate(C.normalizeProfile({ strictness: s }), C.buildDb({ categories: [] }));
    const tier2 = blk(f, 'Rare & magic gear in maps, unidentified tier 2');
    assert(tier2.length === 1 && /^Show/m.test(tier2[0]) && /UnidentifiedItemTier >= 2/.test(tier2[0]) && /AreaLevel >= 65/.test(tier2[0]), 'tier 2 map rares show at ' + C.STRICTNESS[s]);
  }
  const vs = C.generate(C.normalizeProfile({ strictness: 4 }), C.buildDb({ categories: [] }));
  assert(blk(vs, 'Rare & magic gear in maps, unidentified tier 2').every(b => /^Hide/m.test(b)), 'tier 2 map rares hide at Very Strict');
}
// Renaming the Personal tier only changes labels: every rule line of the filter stays the same.
{
  const base = C.normalizeProfile({ own: { 'Stellar Amulet': 'P' } }), named = C.normalizeProfile({ own: { 'Stellar Amulet': 'P' }, pName: 'My "Hunt"\nlist' });
  assert.strictEqual(named.pName, 'My Huntlist', 'the name loses quotes and line breaks');
  assert.strictEqual(C.tierName(named, 'P'), 'My Huntlist');
  assert.strictEqual(C.tierLetter(named, 'P'), 'M'); assert.strictEqual(C.tierLetter(C.normalizeProfile({ pName: '  chance' }), 'P'), 'C'); assert.strictEqual(C.tierLetter(base, 'P'), 'P'); assert.strictEqual(C.tierLetter(named, 'S'), 'S');
  assert.strictEqual(C.normalizeProfile({ pName: '<b>x</b>' }).pName, 'bx/b', 'no HTML in the name'); assert.strictEqual(C.tierName(named, 'S'), 'Chase'); assert.strictEqual(C.tierName(base, 'P'), 'Personal');
  const rules = f => f.split('\n').filter(l => !l.startsWith('#'));
  const f0 = C.generate(base, db), f1 = C.generate(named, db);
  assert.deepStrictEqual(rules(f1), rules(f0), 'renaming changes no filter rule');
  assert(f1.includes('— My Huntlist') && !f1.split('\n').some(l => l.includes('My Huntlist') && !l.startsWith('#')), 'the name only appears in comment lines');
}
// Sounds and plain gear looks.
{
  const base = C.normalizeProfile(null, db), plainOld = C.generate(base, db);
  assert(!/CustomAlertSound/.test(plainOld) && !/Rarity Normal\n(    .*\n)*    SetTextColor 200 200 200/.test(plainOld), 'untouched profile: no custom sounds, plain gear keeps the game colours');
  const ps = C.normalizeProfile({ styles: { S: { ...base.styles.S, sound: { type: 'custom', file: 'war_drum', volume: 250 } }, A: { ...base.styles.A, sound: { type: 'custom', file: '../evil', volume: 250 } } } }, db);
  assert.strictEqual(ps.styles.A.sound.type, 'game', 'an unknown sound file falls back to the theme sound');
  const fs1 = C.generate(ps, db);
  assert(fs1.includes('    CustomAlertSoundOptional "lootsmith_war_drum.mp3" 250') && !/CustomAlertSound "/.test(fs1) && !fs1.includes('evil'), 'custom sound by its file name, and Optional: a filter downloaded without the file still loads');
  const us = C.normalizeProfile({ styles: { S: { ...base.styles.S, sound: { type: 'user', file: 'my_church_bell.wav', volume: 180 } }, A: { ...base.styles.A, sound: { type: 'user', file: '../../evil.exe', volume: 1 } }, B: { ...base.styles.B, sound: { type: 'user', file: 'my_x.ogg' } } } }, db);
  assert.deepStrictEqual([us.styles.A.sound.type, us.styles.B.sound.type], ['game', 'game'], 'an unsafe or unplayable uploaded file falls back to the theme sound');
  const fu = C.generate(us, db);
  assert(fu.includes('    CustomAlertSoundOptional "lootsmith_my_church_bell.wav" 180') && !/CustomAlertSound "lootsmith_my_/.test(fu) && !fu.includes('evil'), 'your sound: the Optional line, so a filter without the file still loads');
  for (const [id] of C.CUSTOM_SOUNDS) assert(fs.existsSync(require('path').join(__dirname, 'sounds', C.soundFile(id))), 'sound file shipped: ' + id);
  assert(!/fmod|\.bank|gamesound/i.test(['server.js', 'app.js', 'index.html'].map(f => fs.readFileSync(f, 'utf8')).join()), 'GGG’s rules: the game’s sound file is never opened');
  const pp = C.normalizeProfile({ strictness: 0, plain: { Magic: { text: [10, 20, 250], border: [1, 2, 3] }, Rare: { font: 40 } } }, db), fp = C.generate(pp, db);
  // a row's block for one plain colour; with the community gear blocks its title also names his block: "# Row (his block), blue — Low"
  const block = (f, row, colour) => f.split('\n\n').find(b => b.startsWith('# ' + row) && b.split('\n')[0].includes(', ' + colour + ' —'));
  const nmMap = block(fp, 'Normal & magic gear in maps', 'blue');
  assert(nmMap && /Rarity Magic\n/.test(nmMap) && nmMap.includes('SetTextColor 10 20 250 255') && nmMap.includes('SetBorderColor 1 2 3 255'), 'blue gear gets its own block with your colours');
  const nmWhite = block(fp, 'Normal & magic gear in maps', 'white');
  assert(nmWhite && !nmWhite.includes('SetTextColor'), 'white gear left alone keeps the game colour');
  assert(/SetFontSize 40/.test(block(fp, 'Other rare gear in maps', 'yellow')), 'yellow gear size');
  const qual = block(fp, 'Normal & magic gear with quality, campaign', 'blue');
  assert(qual && qual.includes('SetBorderColor 180 180 180 255'), "a rule's own look (salvage border) still wins");
  assert.strictEqual(C.generate(C.normalizeProfile({ plain: { Magic: {} } }, db), db), plainOld, 'an empty plain look changes nothing');
}
// Personal items always show: at the strictest setting, in the campaign and in late maps, never in a Hide block.
{
  const pv = C.normalizeProfile({ strictness: 6, own: { 'Transmutation Shard': 'P' } }, db), fv = C.generate(pv, db);
  const blocks = fv.split('\n\n').filter(b => b.includes('"Transmutation Shard"'));
  assert(blocks[0].startsWith('# Your items') && /\nShow\n/.test(blocks[0]) && !/AreaLevel/.test(blocks[0]), 'Personal item: first block, shown everywhere');
  assert(!fv.split('\n\n').some(b => /^Hide/m.test(b) && b.includes('"Transmutation Shard"') && b.startsWith('# Your items')), 'Personal item never hidden');
  assert(!C.isHidden(pv, { key: 'x', auto: 'P', hide: { camp: 7, end: 7 } }, 80), 'Personal tier never hides');
}
const t1 = window.LOOT_DB.gear.lists.uniques.t1[0];
assert.strictEqual(find(t1, 'unique').auto, 'S', 'NeverSink T1 unique base is S');
assert.strictEqual(find(window.LOOT_DB.gear.lists.rr.t1_top[0], 'rare').auto, 'D', 'a good base alone is nothing to shout about');

// NeverSink parser.
const ns = parseNeverSink('Show # %D5 $type->rr $tier->t1_top !x\n\tItemLevel >= 82\n\tBaseType == "Expert Plate" "Gold Ring"\n\tSetFontSize 40\n\n#Show # $type->uniques $tier->t1\n#\tBaseType == "Nope"\nShow # $type->uniques $tier->t1 !a\n\tRarity Unique\n\tBaseType == "Ring"\n');
assert.deepStrictEqual(ns.rr.t1_top, ['Expert Plate', 'Gold Ring']);
assert.deepStrictEqual(ns.uniques.t1, ['Ring']);

// Price thresholds.
assert.strictEqual(C.autoTier({ ex: 30 }, 50), 'S');
assert.strictEqual(C.autoTier({ ex: 6 }, 50), 'A');
assert.strictEqual(C.autoTier({ ex: 1 }, 50), 'B');
assert.strictEqual(C.autoTier({ ex: 0.3 }, 50), 'C');
assert.strictEqual(C.autoTier({ ex: 0.01 }, 50), 'D');
assert.strictEqual(C.autoTier({ ex: 0.01, fixed: 'A' }, 50), 'A');
assert.deepStrictEqual([{ ex: 240 }, { ex: 240, curated: 'S' }, { ex: 240, curated: 'D' }, { ex: 0.3 }, { ex: 250 }].map(i => C.autoTier({ ...i, few: true }, 50)), ['B', 'S', 'B', 'C', 'S'], 'few trades: the price alone lifts to B at most, unless ten times over the S line');
assert.strictEqual(C.buildDb({ divine: 50, categories: [{ name: 'Currency', items: [{ name: 'Test Dust', ex: 200, few: true }] }] }).all.find(i => i.name === 'Test Dust').auto, 'B');
{ const cheap = { camp: 5, end: 4 }, b = C.buildDb({ divine: 50, gear: { names: { Dear: cheap, Quiet: cheap, Cheap: cheap } }, categories: [{ name: 'Runes', items: [{ name: 'Dear', ex: 22 }, { name: 'Quiet', ex: 9, few: true }, { name: 'Cheap', ex: 0.1 }] }] }), at = n => C.isHidden(C.normalizeProfile({ strictness: 6 }, b), b.all.find(i => i.name === n), 80);
  assert.deepStrictEqual(['Dear', 'Quiet', 'Cheap'].map(at), [false, false, true], 'worth 5+ exalted: never hidden, whatever the curated list says'); }

// Profile normalisation guards imported junk.
const p = C.normalizeProfile({ name: 'My "filter"\n', catSound: { 'Unique Items': 'voice_unique', Omens: '../evil', Nope: 'chime_sparkle' }, assign: { 'Divine Orb': 'H', 'Not an item': 'S', 'Chaos Orb': 'Z' }, styles: { S: { font: 99, text: [999, 0, 0], sound: { type: 'custom', file: '..\\x".mp3', volume: 900 } } } }, db);
assert.strictEqual(p.name, 'My filter');
assert.deepStrictEqual(p.assign, { 'Divine Orb': 'H', 'Not an item': 'S' }, 'bad tiers dropped; moves of items missing from today\'s lists kept (they come back)');
assert(!C.generate(p, db).includes('Not an item'), 'kept moves of missing items are not written');
assert(!('catSound' in p), 'per-list sound files are gone');
assert.strictEqual(p.styles.S.font, 45);
assert.deepStrictEqual(p.styles.S.text, [255, 0, 0, 255]);
assert.deepStrictEqual(p.styles.S.sound, { type: 'game', id: 6, volume: 300 }, 'old custom sound file falls back to the built-in game sound');
const fresh = C.normalizeProfile(null, db);
assert.deepStrictEqual([fresh.styles.S.sound.id, fresh.styles.A.sound.id, fresh.styles.B.sound.id], [6, 1, 2], 'defaults use built-in game sounds');
assert(fresh.styles.S.beam && fresh.styles.S.icon, 'defaults keep beam and icon');
p.styles.A.text[0] = 1;
assert.notStrictEqual(C.THEMES.Classic.A.text[0], 1, 'themes are not mutated');


// Generator.
for (const [prof, label] of [[p, 'edited'], [fresh, 'fresh']]) {
  const out = C.generate(prof, db);
  const allowed = /^    (Class|BaseType|Rarity|AreaLevel|ItemLevel|Quality|Sockets|Width|Height|StackSize|WaystoneTier|UnidentifiedItemTier|DropLevel|Identified|TwiceCorrupted|AnyEnchantment|AlwaysShow|HasExplicitMod|HasImplicitMod|HasVaalUniqueMod|IsVaalUnique|BaseArmour|BaseEvasion|BaseEnergyShield|GemLevel|Corrupted|Mirrored|SetFontSize|SetTextColor|SetBorderColor|SetBackgroundColor|DisableDropSound|PlayAlertSound|CustomAlertSound|CustomAlertSoundOptional|MinimapIcon|PlayEffect) /;
  for (const line of out.split('\n')) if (line.startsWith('    ')) assert(allowed.test(line), `${label}: bad line: ${line}`);
  for (const b of out.split('\n\n').slice(1)) assert(/^# .+\n(Show|Hide)\n/.test(b), `${label}: bad block: ${b.slice(0, 80)}`);
  assert(!/Hide\n(    .*\n)*    (PlayAlertSound|CustomAlertSound|PlayEffect|MinimapIcon)/.test(out), 'hidden blocks stay silent');
  assert(!out.includes('""'), 'no empty names');
  assert(out.indexOf('Rarity Unique\n    BaseType ==') < out.indexOf('# Other unique items'), 'unique tiers before catch-all');
  assert(out.indexOf('# Rare Gear Bases, item level 82+') < out.indexOf('# Other rare gear in maps'), 'rare bases before hide');
  if (label === 'fresh') fs.writeFileSync(require('os').tmpdir() + '/lootsmith-sample.filter', out);
}
const out = C.generate(p, db);
assert(/Hide\n    BaseType == [^\n]*"Divine Orb"/.test(out), 'divine moved to hidden');
assert(!/CustomAlertSound/.test(out) && !/CustomAlertSound/.test(C.generate(fresh, db)), 'no sound files: PoE2 refused the filter with them');
assert(C.generate(fresh, db).includes('PlayAlertSound 6 300'), 'top tier plays built-in sound 6');
assert(/BaseType "Uncut Skill Gem"\n    GemLevel == \d+/.test(out), 'uncut gems by level');
assert(/# Unique Items — Chase\nShow\n    Rarity Unique\n    BaseType == [^\n]+\n/.test(out), 'unique tiers');
// Without the community gear blocks (old data): Lootsmith's own rare-base rules.
const dbOld = C.buildDb({ ...window.LOOT_DB, gear: { ...window.LOOT_DB.gear, blocks: undefined } });
assert(!dbOld.nsBlocks && /# Rare Gear Bases, item level 65–81(, yellow)? — Low\nShow\n    Rarity Rare\n    ItemLevel >= 65\n/.test(C.generate(fresh, dbOld)), 'rare bases stay quiet without the community blocks too');
assert(db.nsBlocks && /\(rr t1_top\)(, yellow)? — Low\nShow\n/.test(C.generate(fresh, db)), 'with the community blocks: his top rare bases, quiet');
// Unidentified yellow items in maps: at every strictness and on every base, a higher tier never looks quieter than a lower one, and tier 1–2 never has a sound or beam.
for (const strictness of [0, 1, 2, 3, 4, 5, 6, 'auto']) {
  const cond = (l, it) => { const [, k, op, v] = l.match(/^(\w+)\s*(>=|<=|==|>|<|=)?\s*(.*)$/), names = [...v.matchAll(/"([^"]+)"/g)].map(x => x[1]);
    if (k === 'BaseType') return op === '==' ? names.includes(it.base) : names.some(n => it.base.includes(n)); if (k === 'Class') return names.includes(it.cls); if (k === 'Rarity') return v.split(' ').includes('Rare');
    const x = { AreaLevel: 80, ItemLevel: 80, UnidentifiedItemTier: it.t }[k] ?? 0; if (!/^\d+$/.test(v)) return false; return op === '>=' ? x >= +v : op === '<=' ? x <= +v : op === '>' ? x > +v : op === '<' ? x < +v : x === +v; };
  const blocks = C.generate(C.normalizeProfile({ strictness }), db).split('\n\n').slice(1).map(b => { const l = b.split('\n').map(s => s.trim()), at = l.findIndex(s => s === 'Show' || s === 'Hide'); return { t: l[0], hide: l[at] === 'Hide', c: l.slice(at + 1).filter(s => s && !/^(Set|Play|Custom|Minimap|Disable)/.test(s)), loud: /Play|CustomAlert/.test(b) ? +b.match(/SetFontSize (\d+)/)[1] : 0 }; });
  for (const [cls, base] of [['Body Armours', window.LOOT_DB.gear.lists.rr.t1_top.find(b => /Cuirass|Garb/.test(b))], ['Gloves', window.LOOT_DB.gear.lists.rr.t2_top.find(b => /Cuffs/.test(b))], ['Gloves', window.LOOT_DB.gear.lists.rr.t3_top.find(b => /Gloves/.test(b))], ['Gloves', 'Unlisted Gloves'], ['Rings', 'Amethyst Ring'], ['Rings', 'Gold Ring'], ['Rings', 'Iron Ring']]) {
    assert(base); let last = -1; for (const t of [0, 1, 2, 3, 4, 5]) { const b = blocks.find(b => b.c.every(l => cond(l, { cls, base, t }))), v = b.hide ? -1 : b.loud;
      assert(v >= last, `${base} tier ${t} is quieter than a lower tier at strictness ${strictness}: ${b.t}`); if (t < 3) assert(v <= 0, `${base} tier ${t} makes noise: ${b.t}`); last = v; } } }

// Strictness.
assert.strictEqual(fresh.strictness, 'auto', 'auto is the default');
assert.deepStrictEqual(C.hiddenRanges({ camp: 4, end: 2 }, C.autoBands(0)), [{ lo: 65, hi: null }]);
assert.deepStrictEqual(C.hiddenRanges({ camp: 7, end: 7 }, C.autoBands(0)), []);
assert.deepStrictEqual(C.hiddenRanges({ camp: 0, end: 0 }, C.autoBands(0)), [{ lo: 1, hi: null }]);
assert.deepStrictEqual(C.hiddenRanges({ camp: 7, end: 4 }, C.autoBands(0)), [{ lo: 73, hi: null }]);
assert.deepStrictEqual([30, 64, 65, 72, 73, 83].map(C.recommend), [2, 2, 3, 3, 4, 4]);
assert(C.autoBands(1)[0].s <= 3, 'campaign never above Strict');
const wisdom = find('Scroll of Wisdom');
assert.deepStrictEqual(wisdom.hide, window.LOOT_DB.gear.names['Scroll of Wisdom'], 'strictness data from NeverSink');
const autoOut = C.generate(fresh, db);
assert(/# Currency — hidden at area level 65\+\nHide\n    BaseType == [^\n]*"Scroll of Wisdom"[^\n]*\n    AreaLevel >= 65\n/.test(autoOut), 'auto hides wisdom in maps only');
// Higher strictness never shows more.
const visible = (s, area) => { const pr = { ...fresh, strictness: s }; return db.all.filter(i => !C.isHidden(pr, i, area)).length; };
for (const area of [30, 70, 80]) for (let s = 1; s < 7; s++) assert(visible(s, area) <= visible(s - 1, area), `strictness ${s} shows more at area ${area}`);
assert(visible(0, 80) > visible(4, 80) && visible(4, 80) > visible(6, 80), 'strictness changes something');
for (let s = 0; s < 7; s++) { const o = C.generate({ ...fresh, strictness: s }, db); for (const line of o.split('\n')) if (line.startsWith('    ')) assert(/^    (Class|BaseType|Rarity|AreaLevel|ItemLevel|Quality|Sockets|Width|Height|StackSize|WaystoneTier|UnidentifiedItemTier|DropLevel|Identified|TwiceCorrupted|AnyEnchantment|AlwaysShow|HasExplicitMod|HasImplicitMod|HasVaalUniqueMod|IsVaalUnique|BaseArmour|BaseEvasion|BaseEnergyShield|GemLevel|Corrupted|Mirrored|SetFontSize|SetTextColor|SetBorderColor|SetBackgroundColor|DisableDropSound|PlayAlertSound|CustomAlertSound|MinimapIcon|PlayEffect) /.test(line), `s${s}: ${line}`); }
console.log('visible items at area 80, Soft→Uber+:', [0, 1, 2, 3, 4, 5, 6].map(s => visible(s, 80)).join(' '));

// Item names: "(Level N)" is split into GemLevel only for uncut gems, and names the game doesn't know are left out
// (PoE2 refuses the whole filter over one unknown BaseType name).
{
  const raw = { categories: [{ name: 'Expedition', items: [{ name: 'Thaumaturgic Flux (Level 20)', ex: 5 }, { name: 'Made Up Thing', ex: 5 }] }, { name: 'Uncut Gems', items: [{ name: 'Uncut Skill Gem (Level 20)', ex: 5 }] }], gameNames: ['Thaumaturgic Flux (Level 20)', 'Uncut Skill Gem'] };
  const d = C.buildDb(raw), o = C.generate(C.normalizeProfile(null, d), d);
  assert(o.includes('BaseType == "Thaumaturgic Flux (Level 20)"') && !/"Thaumaturgic Flux"/.test(o), 'flux keeps its level in the name');
  assert(/BaseType "Uncut Skill Gem"\n    GemLevel == 20/.test(o), 'uncut gems still by level');
  assert(!o.includes('Made Up Thing'), 'unknown names left out');
}

{ // low-tier rares keep the game's yellow name instead of a grey override
  const o = C.generate(C.normalizeProfile({ strictness: 2 }, db), db), i = o.indexOf('# Rare gear in the campaign');
  assert(i > 0 && !/SetTextColor/.test(o.slice(i, o.indexOf('\n\n', i))), 'plain rares not greyed out');
}

{ // campaign quality gear stands out (bigger, light border); plain white gear keeps the game's white text
  const o = C.generate(C.normalizeProfile({ strictness: 2 }, dbOld), dbOld), blk = t => { const i = o.indexOf(t); return o.slice(i, o.indexOf('\n\n', i)); };
  assert(/Quality >= 1\n    AreaLevel <= 64\n    SetFontSize 40\n    SetBorderColor 180 180 180/.test(blk('# Normal & magic gear with quality')), 'quality gear highlighted');
  assert(o.indexOf('# Normal & magic gear with quality') < o.indexOf('# Normal & magic gear in the campaign'), 'quality rule first');
  assert(!/SetTextColor/.test(blk('# Normal & magic gear in the campaign')), 'white gear not greyed out');
}

// Every name the filter writes is one the game knows (one unknown name makes PoE2 refuse the whole filter), and the
// items NeverSink tiers that the price lists miss are on the board (Wombgifts, new league materials, new lineage gems).
{
  const known = new Set(window.LOOT_DB.gameNames), out = C.generate(C.normalizeProfile(null, db), db);
  const unknown = [...out.matchAll(/^\s+BaseType == (.+)$/gm)].flatMap(m => m[1].match(/"[^"]+"/g).map(x => x.slice(1, -1))).filter(n => !known.has(n));
  assert.deepStrictEqual([...new Set(unknown)], [], 'only game names in BaseType lines');
  for (const [n, t] of [['Revelatory Wombgift', 'SA'], ['Eternal Gold', 'SA'], ["Xoph's Pyre", 'S'], ["Guatelitzi's Thesis", 'S']]) assert(t.includes(find(n)?.auto || '?'), n + ' is added with NeverSink\'s tier, or a higher one when its price says so');
  assert(['r:gems', 'r:womb', 'r:relic', 'r:coin'].every(k => db.all.some(i => i.key === k)), 'catch-alls for gems, Wombgifts, relics and coins');
}
// 1.0 rules: Trial of the Sekhemas keys, Legacy runes, uniques with a Vaal modifier, Traps for the Shadow, Forgemarks, items that no longer drop.
{
  const top = C.generate(C.normalizeProfile({ strictness: 6 }, db), db), blk = (o, t) => o.split('\n\n').find(b => b.startsWith('# ' + t)) || '';
  assert(/\nShow\n    BaseType == "Bronze Key" "Silver Key" "Gold Key"\n/.test(blk(top, 'Trial of the Sekhemas keys')) && top.indexOf('# Trial of the Sekhemas keys') < top.indexOf('# Other / new currency'), 'trial keys show at Uber Plus Strict');
  assert(/\nShow\n    Class == "Augment"\n    BaseType "Legacy of"\n/.test(blk(top, 'Legacy runes')) && top.indexOf('# Legacy runes') < top.indexOf('# Other runes, soul cores'), 'Legacy runes show at Uber Plus Strict');
  assert(/\nShow\n    Rarity Unique\n    HasVaalUniqueMod True\n/.test(blk(top, 'Uniques with a Vaal modifier')), 'Vaal modifier uniques show at Uber Plus Strict');
  const order = (o, ...t) => t.map(x => o.indexOf('# ' + x)).every((x, i, l) => x > 0 && (!i || x > l[i - 1]));
  assert(order(top, 'Unique Items — Chase', 'Uniques with a Vaal modifier', 'Unique Items — Great'), 'a Chase unique keeps its look');
  assert.strictEqual(top.split('HasVaalUniqueMod').length, 2, 'written once');
  const own = C.generate(C.normalizeProfile({ own: { 'Uncut Skill Gem': 'P', 'Uncut Skill Gem (Level 3)': 'H' } }, db), db);
  assert(own.includes('    BaseType "Uncut Skill Gem"\n    SetFontSize') && own.includes('    BaseType == "Uncut Skill Gem (Level 3)"\n'), 'an uncut gem added by name: every level, or the one you picked');
  assert(own.indexOf('BaseType == "Uncut Skill Gem (Level 3)"') < own.indexOf('BaseType "Uncut Skill Gem"\n    SetFontSize'), 'a level you picked beats every level');
  const gear = g => C.normalizeProfile({ gear: g }, db).gear, sh = { cls: 'Shadow', weapons: ['Daggers'], armour: ['ev'] };
  assert.deepStrictEqual(gear(sh).weapons, ['Daggers', 'Traps'], 'older Shadow saves get Traps');
  assert.deepStrictEqual(gear({ ...gear(sh), weapons: ['Daggers'] }).weapons, ['Daggers'], 'only once'); assert.deepStrictEqual(gear({ ...sh, follow: false }).weapons, ['Daggers'], 'not when you pick your own');
  const bare = C.buildDb({ categories: [] }), fm = bare.categories.find(c => c.name === 'Forgemarks');
  assert.strictEqual(fm.items.length, 17, 'Forgemarks listed without prices'); assert.strictEqual(fm.items.find(i => i.name === 'Eternal Gold').auto, 'A');
  assert.strictEqual(C.tierOf(C.normalizeProfile({ assign: { 'Crimson Iron': 'S' } }, bare), fm.items.find(i => i.name === 'Crimson Iron')), 'S', 'a tier you set survives the new category');
  const priced = C.buildDb({ divine: 50, categories: [{ name: 'Forgemarks', items: [{ name: 'Crimson Iron', ex: 30 }] }, { name: 'Omens', items: [{ name: 'Omen of Chaotic Rarity', ex: 99 }] }, { name: 'Runes', items: [{ name: 'Perfect Vision Rune', ex: 99 }, { name: 'Vision Rune', ex: 9 }] }] });
  assert.strictEqual(priced.all.filter(i => i.name === 'Crimson Iron').length, 1); assert.strictEqual(priced.all.find(i => i.name === 'Crimson Iron').auto, 'S', 'priced Forgemarks follow the price');
  assert(!priced.all.some(i => /Chaotic|Vision/.test(i.name)), 'items that no longer drop are off the board');
  const us = ['Kalandra', 'Hunter', 'Boss', 'New'].map(name => ({ name, base: 'Heavy Belt' })).concat({ name: 'Hunter', base: 'Runemastered Heavy Belt' }), info = { __wiki: 1, __uniques: { Kalandra: {}, Hunter: { ch: 1, b: 'Heavy Belt' }, Boss: { nr: 1 } } };
  require('./update-prices.js').markNoChance(us, info); assert.deepStrictEqual(us.map(u => u.nr || 0), [1, 0, 1, 0, 1], 'chancing bases follow the Orb of Chance guide');
  const ring = { imp: ['Fire'] }; for (const l of [['Fire'], ['Cold'], ['Cold'], []]) require('./update-prices.js').addVersion(ring, l);
  assert.deepStrictEqual(ring, { imp: ['Fire'], imps: [['Fire'], ['Cold'], []] }, 'every version of a base that shares its name, once');
}
// Socketed normal & magic gear in the campaign is framed (salvages into Artificer's shards), like NeverSink; no Hide
// block a zone can never match.
{
  const out = C.generate(C.normalizeProfile(null, dbOld), dbOld), outNs = C.generate(C.normalizeProfile(null, db), db);
  assert(/# Small socketed normal & magic gear, campaign \(leveling salvagable socketssmall1\) — Low\nShow\n[^]*?SetBorderColor 180 180 180 255/.test(outNs), 'community blocks keep the salvage frame');
  assert(/# Small socketed normal & magic gear, campaign — Low\nShow\n[^]*?Sockets > 0\n    Width <= 2\n    Height <= 2\n    AreaLevel <= 64\n    SetFontSize 40\n    SetBorderColor 180 180 180 255/.test(out), 'small socketed gear framed');
  for (const f of [out, outNs]) assert(!f.split('\n\n').some(b => { const t = b.match(/AreaLevel <= (\d+)/), g = b.match(/AreaLevel >= (\d+)/); return t && g && +g[1] > +t[1]; }), 'no impossible blocks');
}
// Gear follows the community filter exactly: at each fixed strictness every one of his gear blocks that is on in that file
// is written once, as Show or Hide like his, in his order; on Auto each band gets the blocks of its own strictness.
{
  const tag = b => '(' + b.k.replace(/->/g, ' ') + ')';
  for (let s = 0; s < 7; s++) {
    const f = C.generate(C.normalizeProfile({ strictness: s }, db), db).split('\n\n');
    let at = -1;
    // his rules for special uniques are written between the unique bases, before all other gear, so a cheap base can't hide one
    const early = b => /^uniques /.test(b.k); for (const b of [...db.nsBlocks.filter(early), ...db.nsBlocks.filter(b => !early(b))]) {
      const mine = f.map((x, i) => [x, i]).filter(([x]) => x.split('\n')[0].includes(tag(b)));
      if (b.st[s] === '.') { assert.strictEqual(mine.length, 0, `${b.k} is off at ${C.STRICTNESS[s]}`); continue; }
      assert(mine.length >= 1 && mine.every(([x]) => new RegExp('^' + (b.st[s] === 'S' ? 'Show' : 'Hide') + '$', 'm').test(x)), `${b.k} written as ${b.st[s]} at ${C.STRICTNESS[s]}`);
      assert(mine[0][1] > at, `${b.k} in the community order`); at = mine[0][1];
    }
  }
  // Auto: a block that is on in the campaign's strictness but off in early maps' is written for the campaign only
  const bands = C.autoBands(0), b = db.nsBlocks.find(x => x.st[bands[0].s] === 'S' && x.st[bands[1].s] === '.' && x.st[bands[2].s] === '.' && !x.c.some(c => /^AreaLevel/.test(c)));
  const auto = C.generate(C.normalizeProfile({ strictness: 'auto' }, db), db).split('\n\n').filter(x => x.split('\n')[0].includes(tag(b)));
  assert(auto.length === 1 && /\n    AreaLevel <= 64\n/.test(auto[0]) && /^Show$/m.test(auto[0]), 'Auto: campaign-only block gets the campaign area levels: ' + b.k);
  // A gear row you move covers all its gear: Personal "Normal & magic gear in the campaign" shows every one, before his blocks
  const pm = C.generate(C.normalizeProfile({ strictness: 6, assign: { 'r:nmcamp': 'P' } }, db), db).split('\n\n');
  const row = pm.findIndex(x => x.startsWith('# Normal & magic gear in the campaign — '));
  assert(row > 0 && /^Show$/m.test(pm[row]) && !pm.some(x => x.startsWith('# Normal & magic gear in the campaign') && /^Hide$/m.test(x)), 'moved row to Personal: shown, never hidden');
  assert(!pm.some(x => x.split('\n')[0].includes('(leveling normalmagic')), 'its community blocks are left out (the rule covers them)');
}
// A rare base you move to Personal is never hidden, also at item level 65–81 on Uber Plus (it was hidden there)
for (const d of [db, dbOld]) {
  const base = window.LOOT_DB.gear.lists.rr.t5_other ? window.LOOT_DB.gear.lists.rr.t5_other[0] : window.LOOT_DB.gear.lists.rr.t1_top[0];
  const f = C.generate(C.normalizeProfile({ strictness: 6, assign: { ['rare:' + base]: 'P' } }, d), d).split('\n\n').filter(x => x.startsWith('# Rare Gear Bases') && x.includes('"' + base + '"'));
  assert(f.length >= 2 && f.every(x => /^Show$/m.test(x)), 'Personal rare base shown at every item level: ' + base);
}
// Gear with sockets / quality (Style your loot): off by default; turned on, right after your own items, always shown, in its own look
{
  { const u = C.generate(C.normalizeProfile({ strictness: 6 }), db), at = n => u.split('\n\n').find(b => b.startsWith('# ' + n)); // worth by the stack, and cheap uncut gems, at the hardest level
    assert(/^Show$/m.test(at('Verisium, stacks of 1,000+')) && u.indexOf('Verisium, stacks of 30+') < u.indexOf('# Verisium & Alloys'), 'big Verisium stacks always show');
    for (const i of db.all.filter(i => i.gemLevel && /Skill|Support/.test(i.base))) assert.strictEqual(C.isHidden(C.normalizeProfile({ strictness: 6 }), i, 80), !(i.ex >= 5 || 'SA'.includes(i.auto)), i.name); }
  // A low tier row you hide leaves the good ones alone, and the filter and the app agree about a base put on Low, where it is anyway
  { const at = (key, t, s = 4) => C.generate(C.normalizeProfile({ strictness: s, assign: { [key]: t } }, db), db), of = (f, n) => f.split('\n\n').find(b => b.startsWith('# ' + n + ' —'));
    for (const n of ['r:rarejew', 'r:rare82']) { const r = db.all.find(i => i.key === n); assert(/UnidentifiedItemTier <= 2/.test(of(at(n, 'H'), r.name)), n + ' hidden: only the low tiers'); assert(!/UnidentifiedItemTier/.test(at(n, 'P').split('\n\n').find(b => b.startsWith('# ' + r.name))), n + ' Personal: all of them'); }
    const base = db.all.find(i => i.kind === 'rare' && i.auto === 'D'), was = C.normalizeProfile({ strictness: 4 }, db), low = C.normalizeProfile({ strictness: 4, assign: { [base.key]: 'D' } }, db); assert.strictEqual(C.generate(low, db).split('\n\n').slice(1).join(), C.generate(was, db).split('\n\n').slice(1).join()); assert.strictEqual(C.isHidden(low, base, 80), C.isHidden(was, base, 80));
    const old = C.generate(C.normalizeProfile({ strictness: 6, assign: { [base.key]: 'P' } }, dbOld), dbOld); assert(old.indexOf('# Rare Gear Bases, item level 82+') < old.indexOf('unidentified tier 5'), 'your own base first, without the community blocks too'); }
  assert.deepStrictEqual(C.normalizeProfile({}).salvage, { sockets: false, quality: 0 }, 'off by default');
  assert.deepStrictEqual(C.normalizeProfile({ salvage: { sockets: 'yes', quality: 99.4 } }).salvage, { sockets: false, quality: 30 }, 'only real values');
  assert(!/Gear with sockets/.test(C.generate(C.normalizeProfile({ strictness: 6 }, db), db)), 'nothing written when off');
  const p = C.normalizeProfile({ strictness: 6, own: { 'Iron Ring': 'P' }, salvage: { sockets: true, quality: 10 }, styles: { X: { text: [1, 2, 3, 255], font: 41, sound: { type: 'game', id: 4, volume: 200 } } } }, db);
  const f = C.generate(p, db).split('\n\n'), own = f.findIndex(b => b.startsWith('# Your items')), so = f.findIndex(b => b.startsWith('# Gear with sockets')), qu = f.findIndex(b => b.startsWith('# Gear with 10%+ quality'));
  assert(own > 0 && qu === so + 1 && f.slice(own + 1, so).every(b => /^# Top .* to salvage/.test(b) && /^Show$/m.test(b) && /(Sockets > 0|Quality >= 10)/.test(b)), 'right after your own items and your top bases that have them, before everything else');
  assert(/# Top special bases to salvage — Chase/.test(f.slice(own + 1, so).join('\n')), 'a Chase base with sockets keeps its own look');
  const t1 = C.generate(C.normalizeProfile({ strictness: 2, salvage: { sockets: true } }, db), db).split('\n\n'), top = t1.findIndex(b => /rr t1_top/.test(b));
  assert(top > t1.findIndex(b => b.startsWith('# Gear with sockets')), 'rare bases are quiet now: the ones with sockets wear the farming look');
  for (const b of [f[so], f[qu]]) assert(/^Show$/m.test(b) && /SetTextColor 1 2 3 255/.test(b) && /SetFontSize 41/.test(b) && /PlayAlertSound 4 200/.test(b) && !/AreaLevel/.test(b), 'shown everywhere in your look');
  assert(/Sockets > 0/.test(f[so]) && /Quality >= 10/.test(f[qu]) && /"Life Flasks"/.test(f[qu]) && !/"Life Flasks"/.test(f[so]), 'sockets on gear; quality on gear, flasks and charms');
}
// A filter per character: each keeps its own strictness and tier moves; looks stay shared; it survives saving and loading.
{
  let p = C.normalizeProfile({ perChar: true, char: 'Alpha', strictness: 2, own: { 'Iron Ring': 'P' }, styles: { S: { font: 44 } } }, db);
  p = C.playChar(p, 'Alpha0'); assert.deepStrictEqual([p.name, p.links], ['Lootsmith', { Alpha0: 'Lootsmith' }], 'the first character takes the filter you have');
  p = C.playChar(p, 'Beta'); assert(p.char === 'Beta' && p.name === 'Beta' && p.strictness === 2, 'a new character gets a filter of its own, starting from the current settings');
  p.strictness = 5; p.own = {}; p.styles.S.font = 40;
  p = C.playChar(p, 'Alpha0'); assert(p.name === 'Lootsmith' && p.strictness === 2 && p.own['Iron Ring'] === 'P' && p.styles.S.font === 40, 'back to Alpha: its tiers, the shared look');
  const q = C.normalizeProfile(JSON.parse(JSON.stringify(C.playChar(p, 'Beta'))), db);
  assert(q.perChar && q.char === 'Beta' && q.strictness === 5 && q.filters.Lootsmith.strictness === 2 && !q.filters.Lootsmith.filters && q.links.Beta === 'Beta', 'kept through a save and load');
  assert.strictEqual(C.playChar(p, 'Alpha0'), p, 'same character: nothing changes');
  // filters picked by name; saves from before 1.9.128 kept one setup per character
  let f = C.pickFilter(C.normalizeProfile({ name: 'Titan', strictness: 1 }, db), 'Ranger'); f.strictness = 4; f.assign.x = 'S'; f = C.pickFilter(f, 'Titan');
  assert.deepStrictEqual([f.strictness, f.assign, f.filters.Ranger.strictness, Object.keys(f.filters)], [1, {}, 4, ['Ranger']], 'each filter keeps its own settings');
  f.links = { A: 'Titan', B: 'Ranger' }; f = C.renameFilter(f, 'Smith'); assert.deepStrictEqual(f.links, { A: 'Smith', B: 'Ranger' });
  f = C.removeFilter(f, 'Ranger'); assert.deepStrictEqual([f.name, f.strictness, f.filters, f.links], ['Ranger', 4, {}, { B: 'Ranger' }], 'deleting opens another and forgets who used it');
  const m = C.normalizeProfile({ name: 'Mine', perChar: true, char: 'Alpha', strictness: 3, chars: { Alpha: { strictness: 0 }, Beta: { strictness: 5 }, 'MINE': { strictness: 6 }, 'Имя': { strictness: 1 }, constructor: { strictness: 2 } } }, db);
  assert.deepStrictEqual([m.name, m.strictness, m.filters.Beta.strictness, m.filters['MINE 2'].strictness, m.filters.Alpha], ['Mine', 3, 5, 6, undefined], 'old characters become filters; the one in use keeps its newest settings and file name');
  assert.deepStrictEqual(m.links, { Alpha: 'Mine', Beta: 'Beta', MINE: 'MINE 2', 'Имя': 'Имя', constructor: 'constructor' });
  const all = [m.name, ...Object.keys(m.filters)]; assert.strictEqual(new Set(all.map(n => C.fileName(n).toLowerCase())).size, all.length, 'no two filters share a file');
  assert.deepStrictEqual(C.normalizeProfile(JSON.parse(JSON.stringify(m)), db).filters, m.filters, 'and only once');
  assert.strictEqual(C.pickFilter(C.normalizeProfile({}, db), 'constructor').strictness, 'auto', 'a name JavaScript knows is just a name');
  assert(!C.normalizeProfile({}).perChar, 'off by default');
  // one of your characters dying later in the same session: you switched to it. A party member's death changes nothing.
  const j = require('./journal.js').createJournal(), L = (t, s) => `2026/12/12 10:0${t}:00 1 a [INFO Client 1] : ${s}\n`;
  j.feed(L(0, 'Beta (Monk) is now level 90') + L(1, 'Alpha (Witch) is now level 5')); assert.strictEqual(j.characters()[0].name, 'Alpha');
  j.feed(L(2, 'Friend has been slain.')); assert.strictEqual(j.characters()[0].name, 'Alpha'); j.feed(L(3, 'Beta has been slain.')); assert.deepStrictEqual([j.characters()[0].name, j.summary('Beta').deaths], ['Beta', 1]);
  // Steam and standalone both installed: the log written to last is yours
  const path = require('path'), dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'lootsmith-log-')), [a, b] = ['a', 'b'].map(n => path.join(dir, n)); fs.writeFileSync(a, ''); fs.writeFileSync(b, ''); fs.utimesSync(a, 1e9, 1e9);
  assert.strictEqual(require('./server.js').newestLog([a, b, path.join(dir, 'none')]), b);
  // Picking the game's folder, its logs folder or the log finds the log; any other file or folder is refused
  const { gameLogIn } = require('./server.js'), logs = path.join(dir, 'game', 'logs'), log = path.join(logs, 'Client.txt'); fs.mkdirSync(logs, { recursive: true }); fs.writeFileSync(log, ''); fs.writeFileSync(path.join(dir, 'Client.txt'), '');
  for (const p of [path.join(dir, 'game'), logs, log]) assert.strictEqual(gameLogIn(p), log);
  for (const p of [dir, a, path.join(dir, 'Client.txt'), 'logs', 5]) assert.throws(() => gameLogIn(p));
  fs.rmSync(dir, { recursive: true });
}
// In English the page has no Lang: every use of it checks first (without, the Character page stayed on "Reading your game log…")
for (const f of ['index.html', 'pc-ui.js', 'help.js', 'mygear.js']) for (const [, before] of fs.readFileSync(f, 'utf8').matchAll(/(.{0,40})\bLang\.\w+/g)) assert(/window\.Lang (\?|&&)[^;]*$/.test(before), f + ': Lang without a check: ' + before);
// Hiding: what you hide is hidden everywhere, or the app says why it still shows. Checked against the filter itself.
{
  const prof = (assign, more) => C.normalizeProfile({ strictness: 0, assign, ...more }, db), blocks = p => C.generate(p, db).split('\n\n');
  const shown = (p, base) => /^Show$/m.test(blocks(p).find(b => b.includes('Rarity Unique') && b.includes(`"${base}"`)) || 'Show');
  const un = db.all.filter(i => i.kind === 'uname'), pick = [...un.filter(i => i.baseItems.some(b => b.members.length > 1)).slice(0, 25), ...un.filter(i => i.baseItems.every(b => b.members.length === 1)).slice(0, 10)]; let warned = 0;
  for (const i of pick) { const p = prof({ [i.key]: 'H' }), s = C.stillShows(p, i); assert.strictEqual(i.bases.some(b => shown(p, b)), !!s, i.name); if (s) { warned++; assert(s.name && s.name !== i.name && s.tier !== 'H', i.name); } }
  assert(warned && warned < pick.length, 'some share a base with a better unique, some do not');
  const r = db.all.find(i => i.kind === 'rare'), p = prof({ [r.key]: 'H' }, { salvage: { sockets: true, quality: 10 } }), first = blocks(p).find(b => /^(Show|Hide)$/m.test(b) && b.includes('Rarity Rare') || /Gear with sockets/.test(b));
  assert(/^Hide$/m.test(first) && first.includes(`"${r.base}"`) && !/Level|Sockets|Quality/.test(first), 'a rare base you hide is hidden in the campaign too, and with sockets or quality'); assert.strictEqual(C.stillShows(p, r), null);
  const row = db.all.find(i => i.key === 'r:nmmap'); assert.strictEqual(C.stillShows(prof({ [row.key]: 'H' }, { salvage: { sockets: true } }), row).why, 'salvage'); assert.strictEqual(C.stillShows(prof({ [row.key]: 'H' }), row), null);
  assert.deepStrictEqual(C.stillShows(prof({ [r.key]: 'H' }, { own: { [r.base]: 'P' } }), r), { why: 'own', name: r.base, tier: 'P' });
}
// What the filter does with a real drop: the first block whose every line fits. A row you turn down or hide never takes a better find with it.
{
  const names = v => [...v.matchAll(/"([^"]*)"/g)].map(x => x[1]), num = { '>=': (a, b) => a >= b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '<': (a, b) => a < b, '==': (a, b) => a === b };
  const fits = (l, it) => { const [, k, op, v] = l.match(/^(\w+)\s*(>=|<=|==|>|<|=)?\s*(.*)$/); if (k === 'BaseType') return op === '==' ? names(v).includes(it.BaseType) : names(v).some(n => it.BaseType.includes(n));
    return k === 'Class' ? names(v).includes(it.Class) : k === 'Rarity' ? v.split(' ').includes(it.Rarity) : /^(True|False)$/.test(v) ? !!it[k] === (v === 'True') : /^Has/.test(k) ? !!it[k] : num[op || '=='](it[k] ?? 0, +v); };
  const read = (p, d = db) => { const f = C.generate(C.normalizeProfile(p, d), d).split('\n\n').slice(1).map(b => { const l = b.trim().split('\n').map(s => s.trim()), at = l.findIndex(s => s === 'Show' || s === 'Hide'); return { t: l[0], show: l[at] === 'Show', c: l.slice(at + 1).filter(s => s && !/^(Set|Play|Custom|Minimap|Disable)/.test(s)) }; });
    return it => f.find(b => b.c.every(c => fits(c, { ItemLevel: 80, AreaLevel: 80, ...it }))); };
  const top = window.LOOT_DB.gear.lists.rr.t1_top.find(b => /Cuirass/.test(b)), rare = x => ({ Class: 'Body Armours', BaseType: top, Rarity: 'Rare', ...x }), white = x => rare({ Rarity: 'Normal', ...x }), camp = x => white({ AreaLevel: 30, ItemLevel: 30, ...x }), gold = StackSize => ({ Class: 'Stackable Currency', BaseType: 'Gold', Rarity: 'Normal', StackSize });
  const shows = (p, d, ...l) => { const f = read(p, d); return l.map(i => f(i)?.show ? 1 : 0).join(''); }, hid = (key, ...l) => shows({ strictness: 2, assign: { [key]: 'H' } }, db, ...l), tiers = [1, 2, 3, 4, 5].map(UnidentifiedItemTier => rare({ UnidentifiedItemTier }));
  assert.strictEqual(hid('r:gold', gold(100), gold(700), gold(3000)), '011'); assert.strictEqual(hid('r:goldbig', gold(100), gold(700), gold(3000)), '101'); assert.strictEqual(shows({ strictness: 6, assign: { 'r:gold': 'C' } }, db, gold(3000)), '1');
  { const early = n => ({ ...gold(n), AreaLevel: 30, ItemLevel: 30 }); assert.strictEqual(hid('r:gold', early(100), early(300), early(700)), '011', 'campaign: 250+ is a big pile there'); assert.strictEqual(hid('r:goldbig', early(100), early(700), early(1500)), '101'); }
  { const sword = UnidentifiedItemTier => ({ Class: 'Two Hand Swords', BaseType: 'Gothic Sword', Rarity: 'Rare', AreaLevel: 68, ItemLevel: 68, UnidentifiedItemTier }), swords = [1, 2, 3, 4, 5].map(sword), ssf = assign => ({ strictness: 'auto', mode: 'ssf', gear: C.gearFor('Warrior'), assign }), wands = swords.map(x => ({ ...x, Class: 'Wands', BaseType: 'Attuned Wand' }));
    assert.deepStrictEqual([{}, { 'r:ut2': 'C' }, { 'r:raremap': 'C' }].map(a => shows(ssf(a), db, ...wands)), ['00000', '01111', '11111'], 'a low row turned up to Decent shows, also with gear you can’t use hidden');
    assert.strictEqual(shows({ strictness: 3, assign: { 'r:ut2': 'C', 'r:rare82': 'H' } }, db, ...swords), '01111', 'tier 2 turned up stays when the low tiers are hidden'); assert.strictEqual(shows({ strictness: 3, assign: { 'r:rare82': 'C' } }, db, ...swords), '11111', 'the low tier row leaves tier 3 alone');
    assert.strictEqual(shows({ strictness: 4, assign: { 'r:goldbig': 'P' } }, db, ...[300, 500, 700].map(n => ({ ...gold(n), AreaLevel: 30, ItemLevel: 30 }))), '111', 'big gold turned up keeps the campaign’s piles');
    assert.strictEqual(shows({ strictness: 'auto', assign: { 'r:rarecamp': 'P' } }, db, ...[['Rings', 'Gold Ring'], ['Amulets', 'Gold Amulet'], ['Belts', 'Long Belt']].map(([Class, BaseType]) => ({ Class, BaseType, Rarity: 'Rare', AreaLevel: 40, ItemLevel: 40 }))), '111', 'the campaign row has its jewellery'); }
  assert.strictEqual(hid('r:ut2', ...tiers), '10111', 'tier 2 hidden: only tier 2'); assert.strictEqual(hid('r:ut3', ...tiers), '11001'); assert.strictEqual(hid('r:ut5', ...tiers), '11110');
  const finds = [rare({ Quality: 27 }), rare({ Sockets: 3 }), rare({ TwiceCorrupted: 1, Corrupted: 1 })]; assert.strictEqual(hid('r:raremap', ...finds, tiers[4], rare({ BaseType: 'Rusted Cuirass' })), '11110');
  assert.strictEqual(hid('r:nmmap', white({ Quality: 27 }), { Class: 'Charms', BaseType: 'Thawing Charm', Rarity: 'Magic', Quality: 18, ItemLevel: 82 }, white({ Rarity: 'Magic', UnidentifiedItemTier: 5 }), white()), '1110');
  assert.strictEqual(hid('r:nmcamp', camp({ Quality: 10 }), camp({ Sockets: 1 }), camp()), '110'); assert.strictEqual(hid('r:sock', camp({ Sockets: 1, Width: 2, Height: 2 }), camp({ Sockets: 1, Width: 2, Height: 3 })), '10');
  // the same for every row, on many drops: what another row (or his special finds) showed still shows. A map row about tiers takes every ordinary piece of its own tiers (low: under 3).
  const drops = []; for (const [Class, BaseType] of [['Body Armours', top], ['Gloves', 'Unlisted Gloves'], ['Rings', 'Gold Ring'], ['Charms', 'Thawing Charm'], ['Life Flasks', 'Ultimate Life Flask'], ['Jewels', 'Ruby']]) for (const Rarity of /Charm|Flask/.test(Class) ? ['Normal', 'Magic'] : ['Normal', 'Magic', 'Rare']) for (const AreaLevel of [30, 80]) for (const x of [{}, { Quality: 12 }, { Quality: 16 }, { Quality: 28 }, { Sockets: 1 }, { Sockets: 1, Height: 4 }, { Sockets: 3 }, { UnidentifiedItemTier: 2 }, { UnidentifiedItemTier: 3 }, { UnidentifiedItemTier: 5 }, { AlwaysShow: 1 }]) drops.push({ Class, BaseType, Rarity, AreaLevel, ItemLevel: AreaLevel, BaseArmour: 9, Width: 2, Height: 2, ...x });
  const tierRows = { 'r:rare82': [0, 2], 'r:rarejew': [0, 2], 'r:ut2': [2], 'r:ut3': [3], 'r:ut5': [5] };
  for (const strictness of [0, 3]) { const was = read({ strictness }), before = drops.map(was);
    for (const r of db.all.filter(i => i.rule && /^r:(ut|rare|nm|sock|flaskq|jewel)/.test(i.key))) for (const t of 'CH') if (t !== r.tier) { const now = read({ strictness, assign: { [r.key]: t } }); drops.forEach((d, i) => { if (before[i].show && !before[i].t.includes(r.name) && !(d.AreaLevel === 80 && !before[i].t.startsWith('# Gear (') && tierRows[r.key]?.includes(d.UnidentifiedItemTier || 0))) assert(now(d).show, `${r.name} on ${t} hides ${JSON.stringify(d)}: ${now(d).t}`); }); } }
  // Personal still beats everything; a part you hid stays hidden under a row you raised; a raised tier row counts for rings too
  const mine = { on: true, weapons: ['Bows'], armour: ['es'], maps: true }; assert.strictEqual(shows({ strictness: 3, gear: mine }, db, ...finds, rare({ BaseArmour: 9 })), '1110', 'rares your build can\'t use hide, special finds don\'t'); assert.strictEqual(shows({ strictness: 3, gear: mine, assign: { 'r:raremap': 'P' } }, db, rare({ BaseArmour: 9 })), '1');
  assert.strictEqual(shows({ strictness: 0, assign: { 'r:nmcamp': 'P', 'r:sock': 'H' } }, db, camp(), camp({ Sockets: 1, Width: 2, Height: 3 })), '10'); assert(/unidentified tier 5 — Chase/.test(read({ strictness: 2, assign: { 'r:ut5': 'S' } })({ Class: 'Rings', BaseType: 'Gold Ring', Rarity: 'Rare', UnidentifiedItemTier: 5 }).t));
  // without the community blocks: your class's gear keeps the salvage frame, and still shows where that frame stops
  const bow = x => ({ Class: 'Bows', BaseType: 'Crude Bow', Rarity: 'Normal', AreaLevel: 20, ItemLevel: 20, ...x }), own = s => read({ strictness: s, gear: { on: true, weapons: ['Bows'], armour: [] } }, dbOld); assert(/with quality/.test(own(1)(bow({ Quality: 5 })).t) && /socketed/.test(own(1)(bow({ Sockets: 1 })).t) && own(5)(bow({ Sockets: 1 })).show && /Your gear/.test(own(1)(bow()).t));
  assert.strictEqual(shows({ strictness: 6, salvage: { sockets: true } }, db, { Class: 'Rings', BaseType: 'Iron Ring', Rarity: 'Normal', Sockets: 1 }), '1', 'farming sockets: rings too');
  const veris = StackSize => ({ ...gold(StackSize), BaseType: 'Verisium' }); assert.strictEqual(shows({ strictness: 6, assign: { Verisium: 'H', 'r:veris1000': 'S' } }, db, veris(1500), veris(5)), '10'); assert.strictEqual(shows({ strictness: 0, assign: { Verisium: 'H' } }, db, veris(1500)), '0');
  // no line twice in a block, no Show that can never match, nothing hidden twice, no "undefined"
  const exotic = db.all.find(i => i.kind === 'exotic'), rb = db.all.find(i => i.kind === 'rare'), hiddenBases = { [exotic.key]: 'H', [rb.key]: 'H' };
  for (const d of [db, dbOld]) for (const strictness of ['auto', 0, 3, 6]) { const f = C.generate(C.normalizeProfile({ strictness, assign: hiddenBases, own: { 'Stellar Amulet': 'D' }, rar: { 'Stellar Amulet': ['Normal', 'Unique'] }, plain: { Normal: { font: 40 } } }, d), d).split('\n\n').slice(1); assert(!f.join().includes('undefined'));
    const cond = b => b.split('\n').slice(2).filter(l => !/^    (Set|Play|Custom|Minimap|Disable)/.test(l)); f.forEach((b, i) => { const c = cond(b); assert.strictEqual(new Set(c).size, c.length, b); if (i && /^Hide$/m.test(f[i - 1])) assert.notDeepStrictEqual(c, cond(f[i - 1]), b); });
    for (const n of [exotic, rb]) assert.strictEqual(f.filter(b => /^Hide$/m.test(b) && b.includes(`== "${n.base}"\n`)).length, 1, n.name); }
  const u = db.all.find(i => i.kind === 'uname' && i.bases.join() === 'Stellar Amulet'), why = rar => C.stillShows(C.normalizeProfile({ own: { 'Stellar Amulet': 'P' }, rar: { 'Stellar Amulet': rar }, assign: { [u.key]: 'H' } }, db), u)?.why; assert.notStrictEqual(why(['Normal']), 'own', 'a white one says nothing about the unique'); assert.strictEqual(why(['Unique']), 'own'); assert.strictEqual(why(), 'own');
}
// Personal tier: items you're hunting come first, in any rarity, and never hide; unknown names are dropped.
{
  const p = C.normalizeProfile({ strictness: 6, personal: ['Broadsword', 'Not A Real Item'], own: { 'Gold Ring': 'H', 'Iron Ring': 'Z' } }, db);
  assert.deepStrictEqual(p.own, { Broadsword: 'P', 'Not A Real Item': 'P', 'Gold Ring': 'H' }, 'own items: real tiers only, names kept; old Personal lists kept');
  assert(!C.generate(p, db).includes('Not A Real Item'), 'names the game does not know are never written');
  const blocks = C.generate(p, db).split('\n\n'), first = blocks[1];
  assert(/^# Your items — Personal\nShow\n    BaseType == "Broadsword"\n/.test(first), 'own items are the first blocks, with no rarity condition');
  assert(/^# Your items — hidden\nHide\n    BaseType == "Gold Ring"\n/.test(blocks[2]), 'an own item can be hidden too');
  const w = C.normalizeProfile({ own: { 'Stellar Amulet': 'P', 'Gold Ring': 'S' }, rar: { 'Stellar Amulet': ['Normal', 'Bogus'], 'Gold Ring': C.RARITIES, 'Iron Ring': ['Rare'] } }, db);
  assert.deepStrictEqual(w.rar, { 'Stellar Amulet': ['Normal'] }, 'rarity choice: real rarities of added items; all four = any');
  assert(C.generate(w, db).includes('# Your items, normal only — Personal\nShow\n    BaseType == "Stellar Amulet"\n    Rarity Normal\n'), 'white Stellar Amulets only');
  // White bases: only with enough sockets and a high enough item level; the rest of the white ones hide, other rarities keep their own rules
  const nb = (needs, rar = ['Normal'], t = 'P') => C.generate(C.normalizeProfile({ strictness: 0, own: { 'Ancestral Tiara': t }, rar: { 'Ancestral Tiara': rar }, needs: { 'Ancestral Tiara': needs, 'Iron Ring': { sockets: 1 } } }, db), db).split('\n\n').slice(1, 3).map(b => b.split('\n').slice(1, 6).map(l => l.trim()).filter(l => /^(Show|Hide|BaseType|Rarity|Sockets|ItemLevel)/.test(l)).join('; ')), T = 'BaseType == "Ancestral Tiara"; Rarity Normal';
  assert.deepStrictEqual(nb({ sockets: 2, ilvl: 82 }), [`Show; ${T}; Sockets >= 2; ItemLevel >= 82`, `Hide; ${T}`]);
  assert.deepStrictEqual(nb({ sockets: 0, ilvl: 'x' })[0], 'Show; ' + T, 'nothing asked for: every white one shows'); assert(!nb({})[1].includes(T));
  assert(!/Sockets|ItemLevel/.test(nb({ sockets: 2 }, ['Normal', 'Rare'])[0]) && !nb({ sockets: 2 }, ['Normal', 'Rare'])[1].includes('Tiara'), 'never hides a blue or yellow one');
  assert.deepStrictEqual(nb({ sockets: 2 }, ['Normal'], 'H')[0], 'Hide; ' + T, 'hidden stays hidden');
  assert.deepStrictEqual(C.normalizeProfile({ own: { 'Gold Ring': 'S' }, needs: { 'Gold Ring': { ilvl: 82 }, 'Iron Ring': { ilvl: 82 } } }, db).needs, { 'Gold Ring': { sockets: 0, ilvl: 82 } }, 'only for added items');
  assert(first.includes('SetBackgroundColor 122 31 255 255'), 'personal look');
  const ex = find('Exalted Orb'); p.assign[ex.key] = 'P';
  assert(!C.isHidden(p, ex, 80) && C.tierOf(p, ex) === 'P', 'moved to Personal: never hidden, even at Uber+');
}

// Auto: the switch to map strictness at area level 65 is exactly where the campaign ends (Act 6 tops out at 64).
assert.deepStrictEqual([C.CAMPAIGN_MAX, C.strictnessAt({ strictness: 'auto', autoOffset: 0 }, 64), C.strictnessAt({ strictness: 'auto', autoOffset: 0 }, 65), C.strictnessAt({ strictness: 'auto', autoOffset: 0 }, 73)], [64, 2, 3, 4]);
// Price check: item text parsing and trade queries (offline parts of pricecheck.js).
const PCK = require('./pricecheck.js');
const belt = PCK.parseItem(`Item Class: Belts\r\nRarity: Rare\r\nGloom Clasp\r\nPlate Belt\r\n--------\r\nRequirements:\r\nLevel: 40\r\n--------\r\nItem Level: 75\r\n--------\r\n{ Implicit Modifier }\r\n+124(100-140) to Armour (implicit)\r\n--------\r\n{ Prefix Modifier "Hale" (Tier: 4) — Life }\r\n+82(70-84) to maximum Life\r\n{ Suffix Modifier "of Haast" (Tier: 4) — Cold }\r\n-25(21-25)% to Cold Resistance\r\n--------\r\nCorrupted`);
assert.deepStrictEqual([belt.cls, belt.rarity, belt.name, belt.base, belt.ilvl, belt.corrupted], ['Belts', 'Rare', 'Gloom Clasp', 'Plate Belt', 75, true]);
assert.deepStrictEqual(belt.mods.map(m => [m.type, m.text]), [['implicit', '+124 to Armour'], ['explicit', '+82 to maximum Life'], ['explicit', '-25% to Cold Resistance']], 'advanced copy: ranges and headers stripped');
const orb = PCK.parseItem('Item Class: Stackable Currency\nRarity: Currency\nDivine Orb\n--------\nStack Size: 3/20\n--------\nRandomises the numeric values of the random modifiers on an item\n--------\nRight click this item then left click a magic, rare or unique item to apply it.');
assert.deepStrictEqual([orb.base, orb.stack, orb.name], ['Divine Orb', 3, null]);
assert.throws(() => PCK.parseItem('hello'), /not item text/); assert.throws(() => PCK.parseItem('Item Class: Rings\nRarity: Rare'), /not item text/);
{ // rolls that can be negative, and a unique's story text, which is not a modifier
  const ring = PCK.parseItem('Item Class: Rings\nRarity: Unique\nTest Ring\nGold Ring\n--------\nItem Level: 80\n--------\n{ Unique Modifier }\n-17(-20--10)% to Chaos Resistance\n{ Unique Modifier }\n+5(-10-20) to Strength\n--------\nThe colour of gold is in his eyes\n--------\nCorrupted');
  assert.deepStrictEqual(ring.mods.map(m => [m.text, +m.roll.toFixed(2), m.range]), [['-17% to Chaos Resistance', 0.3, '-20--10'], ['+5 to Strength', 0.5, '-10-20']]); assert(ring.corrupted);
  assert.deepStrictEqual(PCK.parseItem('Item Class: Rings\nRarity: Unique\nTest Ring\nGold Ring\n--------\n+20 to Strength\nYou have no Mana Regeneration\n--------\nNothing else remains').mods.map(m => m.text), ['+20 to Strength', 'You have no Mana Regeneration'], 'the same without headers'); }
{ // only the game's own log lines count, not what players type; friends who join you aren't your characters
  const L = (s, n = 1) => `2026/12/12 10:0${n}:00 1 a [INFO Client 1] ${s}`, feed = (...l) => { const j = require('./journal.js').createJournal(); j.feed(l.join('\n') + '\n'); return j; };
  const me = L(': Hero_One (Witch) is now level 80'), names = j => j.summary().characters.map(c => c.name);
  const j = feed(me, L('@From Bad: ] : Fake (Witch) is now level 99', 2), L('#Bad: x [INFO Client 1] : __proto__ (evil) is now level 7', 3), L('Bad: AFK mode is now ON', 4), L(': __proto__ (evil) is now level 7', 5));
  assert.strictEqual({}.cls, undefined); assert(names(j).includes('Hero_One') && !names(j).includes('Fake')); assert.strictEqual(j.summary().afkSince, null, 'chat about AFK is not AFK');
  assert.deepStrictEqual(names(feed(me, L(': Pal has joined the area.', 2), L(': Pal (Monk) is now level 90', 3))), ['Hero_One']);
  assert.deepStrictEqual(names(feed(me, L(': Pal (Monk) is now level 90', 2), L(': Pal has joined the area.', 3))), ['Hero_One'], 'also when they join after'); }
{ const f = fs.readFileSync('server.js', 'utf8').match(/const snd = url\.pathname\.match\((.+?)\);/)[1], re = eval(f); assert(re.test('/sounds/lootsmith_chime.wav') && !re.test('/sounds/lootsmith_my_church_bell.wav'), 'your own sounds are looked up in your folder'); }
assert.strictEqual(C.normalizeProfile({ pName: '"onx=1' }).pName, 'onx=1');
{ const c = PCK.card({ name: 'Doom Call', typeLine: 'Sturdy Bow', rarity: 'Rare', ilvl: 81, corrupted: true, sockets: [{}, {}], socketedItems: [{ typeLine: 'Iron Rune' }], properties: [{ name: '[Quality]', values: [['+9%', 1]], displayMode: 0 }, { name: 'Recovers {0} Life over {1} Seconds', values: [['60', 0], ['4', 0]], displayMode: 3 }],
    requirements: [{ name: 'Level', values: [['77', 0]], displayMode: 0 }, { name: '[Dexterity|Dex]', values: [['163', 0]], displayMode: 1 }], explicitMods: [{ description: '64% increased [Physical] Damage', domain: 'explicit', mods: [{ tier: 'P7' }] }, { description: '+50 to maximum Life', domain: 'fractured', mods: [{ tier: 'P10' }] }], implicitMods: ['+10% to [Fire|Fire] Resistance'], runeMods: ['Adds 1 to 2 Damage'], newKindMods: ['something new'] });
  assert.deepStrictEqual([c.props, c.req, c.sockets, c.inside, c.flags], [[['Quality', '+9%', true], ['Recovers 60 Life over 4 Seconds', '', false]], 'Level 77, 163 Dex', 2, ['Iron Rune'], ['Corrupted']], 'a listed item: numbers, requirements, sockets, state');
  assert.deepStrictEqual(c.groups.map(g => g.map(m => [m.kind, m.tier || '', m.text].join('|'))), [['rune||Adds 1 to 2 Damage'], ['implicit||+10% to Fire Resistance'], ['explicit|P7|64% increased Physical Damage', 'fractured|P10|+50 to maximum Life'], ['newKind||something new']], 'and every kind of modifier, also one we don\'t know yet'); }
{ // a listed item's card: prefixes, then suffixes, each with its free slots, whatever order the site sends them in
  const m = (tier, domain = 'explicit') => ({ description: tier + ' x', domain, mods: [{ tier }] }), look = x => { const g = PCK.card({ typeLine: 'Lapis Amulet', rarity: 'Rare', ilvl: 80, ...x }).groups.find(g => g.some(q => /^[PS]/.test(q.tier || ''))); return g ? g.map(q => q.kind === 'free' ? q.text : q.tier).join(' | ') : ''; };
  const mix = { fracturedMods: [m('S8', 'fractured')], explicitMods: [m('P10'), m('S3'), m('P9')], desecratedMods: [m('P2', 'desecrated')] };
  assert.strictEqual(look(mix), 'P10 | P9 | P2 | S8 | S3 | 1 empty suffix slot'); assert.strictEqual(look({ ...mix, corrupted: true }), 'P10 | P9 | P2 | S8 | S3', 'nothing can be added to a corrupted one');
  assert.strictEqual(look({ explicitMods: [m('S1')], implicitMods: ['[AllowedModCountChange|-1 Prefix Modifier allowed]'] }), '2 empty prefix slots | S1 | 2 empty suffix slots'); assert.strictEqual(look({ typeLine: 'Time-Lost Ruby', explicitMods: [m('P1')] }), 'P1 | 1 empty prefix slot | 2 empty suffix slots', 'jewels: 2 and 2');
  assert.strictEqual(look({ rarity: 'Magic', typeLine: 'Hale Lapis Amulet of X', baseType: 'Lapis Amulet', explicitMods: [m('P1')] }), 'P1 | 1 empty prefix slot'.replace('prefix', 'suffix')); assert.strictEqual(look({ explicitMods: [m('S1'), m('P1'), 'no side known'] }), 'P1 | S1 | ', 'a modifier without its side: no guess about free slots');
  { // slots are counted by modifier: one with two lines takes one, a line can be the sum of two, and an unrevealed one takes its slot
    const e = (text, ...mods) => ({ description: text, domain: 'explicit', mods: mods.map(([tier, name]) => ({ tier, name })) }), ibex = ['P2', "Ibex's"], own = x => PCK.card({ typeLine: 'Lapis Amulet', rarity: 'Rare', ilvl: 80, ...x }).groups[0].map(q => [q.tier, q.text, q.kind].join('|'));
    assert.deepStrictEqual(own({ explicitMods: [e('38% increased Evasion', ibex), e('+41 to maximum Life', ibex)], veiledMods: [{ description: 'Suffix Modifier "of the Veil"', flags: { veiled: true } }] }), ['P2|38% increased Evasion\n+41 to maximum Life|explicit', 'P|2 empty prefix slots|free', 'S|Unrevealed suffix|desecrated', 'S|2 empty suffix slots|free']);
    assert.deepStrictEqual(own({ explicitMods: [e('105% increased Evasion', ibex, ['P5', "Wraith's"]), e('+41 to maximum Life', ibex)] }), ['P2 + P5|105% increased Evasion|explicit', 'P2|+41 to maximum Life|explicit', 'P|1 empty prefix slot|free', 'S|3 empty suffix slots|free']); }
  // the comparison: the same words are one row, added up, and the highest is marked
  const src = fs.readFileSync('pc-ui.js', 'utf8'), compareRows = new Function(src.slice(src.indexOf('  const NUMS = '), src.indexOf('  let swapMode = false; const statLists')) + 'return compareRows;')();
  { // a seller's card against your item, line by line: a rune only stands beside a rune, each of yours beside one of theirs (a sword of 28 Dec 2026: "yours 161%" stood beside a rune)
    const { versus, against } = new Function(src.slice(src.indexOf('  const NUMS = '), src.indexOf('  let swapMode = false; const statLists')) + 'return { versus, against };')(), m = (type, text, x) => ({ type, text, ...x }), l = (kind, text) => ({ kind, text });
    const it = { mods: [m('rune', '20% increased Physical Damage'), m('rune', '+5 to Strength'), m('implicit', 'Leeches 12.21% of Physical Damage as Life'), m('explicit', '141% increased Physical Damage'), m('explicit', 'Adds 20 to 43 Physical Damage'), m('fractured', 'Loads 2 additional bolts'), m('explicit', '+9 to Dexterity', { swapped: true }), m('pseudo', '+9 total', { pseudo: true })] };
    const theirs = [l('rune', '40% increased Physical Damage'), l('desecrated', '67% increased Physical Damage\n+154 to Accuracy Rating'), l('fractured', '157% increased Physical Damage'), l('explicit', 'Adds 33 to 54 Physical Damage'), l('crafted', 'Loads an additional bolt'), l('explicit', '+9 to Dexterity'), l('free', '141% increased Physical Damage')], v = versus(it, { groups: [theirs] });
    assert.deepStrictEqual(theirs.map(x => v.get(x)), [[[20]], undefined, [[141]], [[20, 43]], [[2]], undefined, undefined]);
    assert.deepStrictEqual([against([52], '+120 to maximum Life'), against([30], '+28% to Fire Resistance'), against([3], '+3 to Level of all Skills'), against([20, 43], 'Adds 10 to 20 Damage'), against([], 'Cannot be Frozen'), against([10], '5% reduced Attack Speed'), against([10], '5% reduced Attribute Requirements')], ['down', 'up', '', 'up', '', 'down', 'up'], 'green or red'); }
  { // white items: worth crafting on from the guide's lowest level, worth chancing from one divine
    // the card of a unique on that list: the market's copy only when it is on this very base (Runemastered ones have other lines)
    { const { cardOf } = require('./server.js'), info = { A: { mods: ['+(1-2) to Strength'], imp: null, req: ['Level: 50', 'Int: 58'], flavour: 'x' }, R: { mods: ['<table><tr><th><Random skill></th></tr><tr><td>' + Array.from({ length: 10 }, (x, i) => 'S' + i).join('<hr>') + '</td></tr></table>'] } }, market = [{ name: 'A', base: 'Runemastered Belt', mods: ['rune'] }, { name: 'A', base: 'Belt', mods: ['bad'], corrupted: true }];
      const a = cardOf('A', 'Belt', info, market); assert.deepStrictEqual([a.req, a.groups, cardOf('A', 'Belt', info, [...market, { name: 'A', base: 'Belt', mods: ['good'] }]).groups[0][0].text, cardOf('B', 'Belt', info, market)], ['Level 50, 58 Int', [[{ text: '+(1-2) to Strength', kind: 'explicit' }]], 'good', undefined]);
      const r = cardOf('R', 'Belt', info, market).groups; assert.deepStrictEqual([r[0][0].text, r[1].length, r[1][0].text, r[1][9].text], ['(Random skill)', 10, 'Possible modifiers', 'and 2 more']); }
    assert.deepStrictEqual(require('./server.js').buyOf(['Test Stone', 'No Such Thing', undefined], { 'Test Stone': { stack: 20, use: 'x' } }), { 'Test Stone': { icon: '', ex: null, stack: 20, desc: undefined, use: 'x' } }, 'one the market doesn’t list still has its card and Copy');
    const { whiteUse } = require('./server.js'), w = (x, c = []) => whiteUse({ rarity: 'Normal', base: 'Ancestral Tiara', ilvl: 79, ...x }, c, 400), u = [{ name: 'A', ex: 400 }, { name: 'B', ex: null }];
    assert.deepStrictEqual([w({}), w({ ilvl: 78 }).craft.ok, w({ ilvl: undefined }).craft.ok, w({}, u).chance], [{ craft: { low: 79, ok: true } }, false, true, u]);
    assert.deepStrictEqual([w({ rarity: 'Magic' }, u), w({ corrupted: true }, u), w({ mirrored: true }, u), w({ base: 'Rusted Greathelm' }, [{ name: 'A', ex: 399 }]), w({ base: 'Rusted Greathelm' }, [])], Array(5).fill(undefined)); assert.strictEqual(whiteUse({ rarity: 'Normal', base: 'Rusted Greathelm', ilvl: 1 }, u, NaN), undefined, 'no prices yet'); }
  const rows = compareRows({ mods: [{ id: 'equipment.es', type: 'item', value: 100 }, { type: 'explicit', text: '+40 to maximum Life', affix: 'P' }, { type: 'rune', text: '+10 to maximum Life' }, { type: 'pseudo', pseudo: true, text: '50 total' }] },
    [{ stats: { es: 120.4 }, card: { groups: [[{ text: '+45 to maximum Life', tier: 'P3' }, { text: '2 empty prefix slots', kind: 'free', tier: 'P' }, { text: 'Adds 3 to 7 Cold damage', tier: 'P1' }], [{ text: 'Cannot be Frozen' }]] } }]);
  assert.deepStrictEqual(rows.map(r => [r.label, ...r.text, r.best.indexOf(true)]), [['Energy Shield', '100', '120.4', 1], ['Maximum Life', '50', '45', 0], ['Adds Cold damage', '—', '3 – 7', 1], ['Cannot be Frozen', '—', '✓', -1]]); }
const charm = PCK.parseItem('Item Class: Charms\nRarity: Normal\nSapphire Charm\n--------\nLasts 4 Seconds\nConsumes 20 of 40 Charges on use\nCurrently has 40 Charges\n+25% to Cold Resistance\n--------\nRequires: Level 5\n--------\nItem Level: 11\n--------\nUsed when you take Cold damage from a Hit (implicit)\n--------\nUsed automatically when condition is met. Can only hold charges while in belt. Refill at Wells or by killing monsters.');
assert.deepStrictEqual(charm.mods.map(m => m.text), ['Used when you take Cold damage from a Hit'], 'charm effect and usage text are not modifiers');
belt.mods.forEach((m, i) => { m.id = 'explicit.s' + i; m.value = [124, 82, -25][i]; });
// Sockets: read from "Sockets: S S", offered as a line that starts off; switched on it searches at least that many, or your own minimum
{
  const sw = PCK.parseItem('Item Class: Two Hand Swords\nRarity: Rare\nDoom Edge\nBroadsword\n--------\nPhysical Damage: 30-60\nAttacks per Second: 1.20\n--------\nRequirements:\nLevel: 20\n--------\nSockets: S S \n--------\nItem Level: 40\n--------\n+10 to Strength');
  assert.strictEqual(sw.sockets, 2, 'two sockets read');
  PCK._addProps(sw);
  const i = sw.mods.findIndex(m => m.id === 'equipment.rune_sockets');
  assert(i >= 0 && sw.mods[i].shown === '2' && sw.mods[i].tile, 'Sockets line in the Item section');
  assert(!PCK.autoPick(sw).includes(i), 'starts off');
  assert.deepStrictEqual(PCK.buildQuery(sw, [i]).query.filters.equipment_filters.filters.rune_sockets, { min: 2 }, 'on: at least your sockets');
  assert.deepStrictEqual(PCK.buildQuery(sw, [i], false, 0.9, { [i]: 3 }).query.filters.equipment_filters.filters.rune_sockets, { min: 3 }, 'your own minimum');
  assert(!PCK.parseItem('Item Class: Belts\nRarity: Rare\nA\nPlate Belt\n--------\nItem Level: 75').sockets, 'no sockets line, no sockets');
}
const q = PCK.buildQuery(belt);
assert.strictEqual(q.query.filters.type_filters.filters.category.option, 'accessory.belt', 'rares compared by item kind');
assert.deepStrictEqual(q.query.stats[0].filters, [{ id: 'explicit.s1', value: { min: 73 } }, { id: 'explicit.s2', value: { min: -28 } }], 'explicit mods at ~90% of the roll');
assert.strictEqual(PCK.buildQuery(belt, [], true).query.type, 'Plate Belt', 'no mods: search the base');
assert.strictEqual(PCK.buildQuery({ cls: 'Rings', rarity: 'Unique', name: 'Andvarius', base: 'Gold Ring', mods: [] }).query.name, 'Andvarius');
assert.strictEqual(PCK.buildQuery({ cls: 'Waystones', rarity: 'Rare', base: 'Waystone (Tier 15)', tier: 15, mods: [] }).query.type, 'Waystone (Tier 15)');
assert.deepStrictEqual([undefined, 'nonunique', 'normal', 'magic', 'rare'].map(rarity => PCK.buildQuery({ cls: 'Waystones', rarity: 'Rare', base: 'Waystone (Tier 15)', tier: 15, mods: [] }, [], false, 0.9, {}, 0, {}, { rarity }).query.filters.type_filters?.filters.rarity?.option), [undefined, undefined, 'normal', 'magic', 'rare'], 'a waystone: any rarity until you choose one');
assert.deepStrictEqual([undefined, true, false].map(same => { const q = PCK.buildQuery({ cls: 'Tablet', rarity: 'Rare', base: 'Breach Tablet', mods: [] }, [], same).query; return [q.type, q.filters.type_filters.filters.category?.option]; }), [['Breach Tablet', undefined], ['Breach Tablet', undefined], [undefined, 'map.tablet']], 'a tablet: its own kind until you choose all');
{ const w = PCK.parseItem('Item Class: Waystones\nRarity: Rare\nDoom Haven\nWaystone (Tier 16)\n--------\nItem Level: 80\n--------\nTwice Corrupted'); PCK._addProps(w);
  const q = (corrupted, picked) => Object.fromEntries(Object.entries(PCK.buildQuery(w, picked, false, 0.9, {}, 0, {}, { corrupted }).query.filters.misc_filters?.filters || {}).filter(([k]) => /corrupted/.test(k)).map(([k, v]) => [k, v.option])), both = { corrupted: 'true', twice_corrupted: 'true' };
  assert.deepStrictEqual([q('any'), q('no'), q('yes'), q('twice'), q(), q('evil'), q('no', [])], [{}, { corrupted: 'false' }, { corrupted: 'true' }, both, both, both, { corrupted: 'false' }], 'Corrupted: any, no, yes or twice; not chosen: as the item is'); }
// EE2-style defaults: totals and the item's own defence/DPS numbers, not every modifier.
const chest = PCK.parseItem('Item Class: Body Armours\nRarity: Rare\nDoom Shell\nExpert Plate Cuirass\n--------\nArmour: 812 (augmented)\n--------\nItem Level: 81\n--------\n84% increased Armour\n+80 to maximum Life\n+12 to Strength');
assert.strictEqual(chest.props.ar, 812, 'armour read from the item');
chest.mods.forEach((m, i) => { m.id = 'explicit.c' + i; m.label = ['#% increased Armour (Local)', '# to maximum Life', '# to Strength'][i]; m.value = [84, 80, 12][i]; });
chest.mods.push({ text: '+80 total maximum Life', type: 'pseudo', id: 'pseudo.pseudo_total_life', value: 80, pseudo: true }); chest.mods[1].inPseudo = true;
chest.mods.push({ text: 'Armour: 812', type: 'item', id: 'equipment.ar', filter: ['equipment_filters', 'ar'], value: 812, prop: true }); chest.mods[0].inProp = true;
assert.deepStrictEqual(PCK.autoPick(chest), [2, 3, 4], 'own mods, life total and armour ticked; lines inside a total or the armour are not');
const cq = PCK.buildQuery(chest).query;
assert.deepStrictEqual([cq.status.option, cq.filters.equipment_filters.filters.ar.min, cq.stats[0].filters.map(f => f.id)], ['available', 730, ['explicit.c2', 'pseudo.pseudo_total_life']], 'instant buyout included; armour as an item filter');
assert.strictEqual(cq.filters.trade_filters.filters.price.option, 'exalted_divine', 'priced in exalted or divine, so the sort is right');
// Advanced copy: tiers, roll quality, open affix slots; your own minimums; Broad searches 80% rolls.
{
  const g = PCK.parseItem('Item Class: Gloves\nRarity: Rare\nGrim Grip\nStitched Gloves\n--------\nItem Level: 25\n--------\n{ Prefix Modifier "of Steel" (Tier: 8) — Attack }\n+60(50-70) to Accuracy Rating\n{ Suffix Modifier "of Ruin" (Tier: 5) — Critical }\n10(8-12)% increased Critical Hit Chance');
  assert.deepStrictEqual([g.mods[0].affix, g.mods[0].tier, g.mods[0].roll, g.prefixes, g.suffixes], ['P', 8, 0.5, 1, 1]);
  g.mods.forEach((m, i) => { m.id = 'explicit.g' + i; m.value = [60, 10][i]; });
  g.mods.push({ text: '2 empty prefix slots', id: 'pseudo.pseudo_number_of_empty_prefix_mods', value: 2, exact: true, optional: true });
  const gq = PCK.buildQuery(g, [0, 2], false, 0.8, { 0: 55 }).query.stats[0].filters;
  assert.deepStrictEqual(gq, [{ id: 'explicit.g0', value: { min: 55 } }, { id: 'pseudo.pseudo_number_of_empty_prefix_mods', value: { min: 2 } }], 'own minimum and exact slot count');
  assert.strictEqual(PCK.buildQuery(g, [1], false, 0.8).query.stats[0].filters[0].value.min, 8, 'broad: 80% of the roll');
  assert.deepStrictEqual(PCK.buildQuery(g, [0], false, 0.9, { 0: 55 }, 0, { 0: 65 }).query.stats[0].filters[0].value, { min: 55, max: 65 }, 'min and max');
  const bq = PCK.buildQuery({ ...g, mods: g.mods.concat({ text: 'x', type: 'explicit', id: 'explicit.g9', value: 5 }) }, [0, 1, 3], false, 0.8, {}, 1).query.stats;
  assert.deepStrictEqual([bq[0].type, bq[0].value.min, bq[0].filters.length, bq.length], ['count', 2, 3, 1], 'broad: one of your modifiers may be missing, and no empty group beside it');
  const e = PCK.estimate([1, 1.2, 1.3, 1.4, 2, 3, 3, 3, 4, 5].map(ex => ({ ex })), 50);
  assert.deepStrictEqual([e.typical, e.low, e.high, e.reliability], [1.3, 1, 2, 'high']);
  assert.strictEqual(PCK.estimate([1, 9].map(ex => ({ ex })), 2).reliability, 'low');
}
// The trade site's limit for one search, against real answers of 30 Dec 2026: [lines, count group, item filters, accepted]
{
  const lines = n => Array.from({ length: n }, (x, i) => ({ id: 'explicit.s' + i })), q = (and, count, f) => ({ query: { stats: [...(and == null ? [] : [{ type: 'and', filters: lines(and) }]), ...(count ? [{ type: 'count', value: { min: 1 }, filters: lines(count) }] : [])], filters: { misc_filters: { filters: Object.fromEntries(lines(f).map(x => [x.id, {}])) } } } });
  for (const [and, count, f, ok] of [[6, 0, 6, false], [6, 0, 3, true], [5, 0, 6, true], [4, 0, 9, false], [8, 0, 3, true], [0, 6, 6, false], [2, 3, 6, false], [0, 4, 6, false], [null, 4, 6, true], [0, 3, 6, true]])
    assert.strictEqual(PCK.weight(q(and, count, f)) <= PCK.LIMIT, ok, [and, count, f].join());
  const item = { cls: 'Rings', rarity: 'Rare', base: 'Ruby Ring', mods: [...[2, 7, 4, 1, 7, 3].map((tier, i) => ({ id: 'explicit.m' + i, type: 'explicit', text: 'm' + i, value: 50, tier, roll: i === 1 ? 0.9 : 0.1 })),
    { id: 'misc.corrupted', type: 'item', filter: ['misc_filters', 'corrupted'], option: 'false', prop: true, flag: true }, { id: 'type.ilvl', type: 'item', filter: ['type_filters', 'ilvl'], value: 80, level: true }, { id: 'req.lvl', type: 'item', filter: ['req_filters', 'lvl'], value: 60, atMost: true, level: true }] };
  const all = item.mods.map((m, i) => i), close = u => PCK.buildQuery(item, u), broad = u => PCK.buildQuery(item, u, false, 0.8, {}, 1);
  assert.deepStrictEqual([PCK.weight(close(all)), PCK.fit(item, all, close)], [13, [0, 1, 2, 3, 4, 5, 6, 7]], 'one too many: only the required level goes');
  assert.deepStrictEqual(PCK.fit(item, all, broad), [0, 1, 2, 3, 4, 5, 6], 'broad counts double: the item level too');
  const more = { ...item, mods: [...item.mods, { id: 'explicit.x', type: 'explicit', text: 'x', value: 5, tier: 9 }, { id: 'explicit.y', type: 'fractured', text: 'y', value: 5, tier: 9 }] }, ten = more.mods.map((m, i) => i);
  assert.deepStrictEqual(PCK.fit(more, ten, u => PCK.buildQuery(more, u, false, 0.8, { 9: 5 }, 1, {}), { 9: 5 }), [0, 3, 5, 6, 9, 10], 'then the weakest tiers, the worst roll first, never a number set by hand or a fractured one');
}
// Weapon and armour numbers: DPS split into physical/elemental, crit, speed; required level searched as "at most".
{
  const w = PCK.parseItem('Item Class: One Hand Swords\nRarity: Rare\nGrim Edge\nBroadsword\n--------\nPhysical Damage: 10-20 (augmented)\nFire Damage: 5-7 (augmented)\nCritical Hit Chance: 5.00%\nAttacks per Second: 1.50\n--------\nRequires: Level 10, 20 Str\n--------\nItem Level: 49\n--------\nAdds 3 to 5 Physical Damage\n10% increased Critical Hit Chance');
  assert.deepStrictEqual([w.props.pdmg, w.props.edmg, w.props.crit, w.props.aps, w.req, w.props.aug.pdmg], [15, 6, 5, 1.5, 10, true]);
  w.mods.forEach((m, i) => { m.id = 'explicit.w' + i; m.label = ['Adds # to # Physical Damage', '#% increased Critical Hit Chance (Local)'][i]; m.value = [4, 10][i]; });
  PCK._addProps(w); // the last step of matchMods, offline
  const tiles = [];
  for (const m of w.mods) if (m.tile) tiles.push(m.id + '=' + m.shown + (m.optional ? '' : '*'));
  assert.deepStrictEqual(tiles, ['equipment.dps=31.5*', 'equipment.pdps=22.5*', 'equipment.edps=9.0', 'equipment.crit=5.00%*', 'equipment.aps=1.50', 'type.ilvl=49*', 'req.lvl=10*'], 'weapon tiles; DPS ticked, Physical DPS too on a mostly physical weapon, crit ticked because a modifier raised it');
  assert(w.mods[0].inProp && w.mods[1].inProp, 'local damage and crit lines folded into the numbers');
  const lv = id => PCK.autoPick(w).includes(w.mods.findIndex(m => m.id === id));
  assert(lv('req.lvl') && !lv('type.ilvl'), 'rare: required level ticked, item level not (it overpriced finished rares)');
  const withProps = it => (PCK._addProps(it), it), gq = PCK.buildQuery(withProps(PCK.parseItem('Item Class: Skill Gems\nRarity: Gem\nLightning Arrow\n--------\nLevel: 20\n--------\nCorrupted'))).query;
  assert.deepStrictEqual(gq.filters.misc_filters.filters.gem_level, { min: 20, max: 20 }, 'a gem is priced at its own level only');
  for (const [cls, name, lvl] of [['Inscribed Ultimatum', 'Inscribed Ultimatum', 43], ['Trial Coins', 'Djinn Barya', 28]]) {
    const t = PCK.parseItem(`Item Class: ${cls}\nRarity: Currency\n${name}\n--------\nArea Level: ${lvl}\nNumber of Trials: 1\n--------\nItem Level: ${lvl}\n--------\nTake this item to the trial.`); PCK._addProps(t);
    assert.deepStrictEqual(PCK.buildQuery(t).query.filters.misc_filters?.filters.area_level, { min: lvl - 5, max: lvl + 5 }, cls + ': searched within 5 area levels of its own');
    assert(t.trialGuide?.length && t.trials === 1 && !t.mods.some(m => m.id === 'type.ilvl'), cls + ': trials guide read, no item level line');
  }
  // a fractured item (real advanced copy): the "Fractured Item" line is a flag, not a modifier, and the search asks for fractured items
  { const f = withProps(PCK.parseItem('Item Class: Two Hand Swords\nRarity: Rare\nVortex Scalpel\nArming Longsword\n--------\nRequires: Level 45, 156 (augmented) Str\n--------\nItem Level: 46\n--------\n{ Fractured Prefix Modifier "Reaver\'s" (Tier: 6) — Damage, Physical, Attack }\n28(25-34)% increased Physical Damage\n+64(47-72) to Accuracy Rating\n{ Suffix Modifier "of the Lion" (Tier: 5) — Attribute }\n+19(17-20) to Strength\n--------\nFractured Item'));
    assert.ok(f.fractured && !f.mods.some(m => m.text === 'Fractured Item'), 'Fractured Item is read as a flag');
    assert.deepStrictEqual(f.mods.filter(m => m.type === 'fractured').map(m => [m.affix, m.tier]), [['P', 6], ['P', 6]], 'both lines of the locked modifier are fractured prefix tier 6');
    assert.strictEqual(PCK.buildQuery(f).query.filters.misc_filters.filters.fractured_item?.option, 'true', 'the search asks for fractured items'); }
  { const g = withProps(PCK.parseItem('Item Class: Skill Gems\nRarity: Gem\nLightning Arrow\n--------\nLevel: 19\nQuality: +20%\n--------\nCorrupted')), at = id => g.mods.findIndex(m => m.id === id);
    const q = PCK.buildQuery(g).query.filters;
    assert.deepStrictEqual([q.type_filters.filters.quality, q.misc_filters.filters.gem_level], [{ min: 20 }, { min: 19, max: 19 }], 'gem: quality and its level searched');
    const mins = { [at('misc.gem_level')]: 18 }, maxes = { [at('misc.gem_level')]: 20 };
    assert.deepStrictEqual(PCK.buildQuery(g, [at('misc.gem_level')], false, 0.9, mins, 0, maxes).query.filters.misc_filters.filters.gem_level, { min: 18, max: 20 }, 'gem level can be changed');
    const r = withProps(PCK.parseItem('Item Class: Rings\nRarity: Normal\nGold Ring\n--------\nQuality: +12%\n--------\nItem Level: 60'));
    assert(r.mods.some(m => m.id === 'type.quality') && !PCK.buildQuery(r).query.filters.type_filters.filters.quality, 'gear: quality is a line, off at first'); }
  const req = w.mods.findIndex(m => m.id === 'req.lvl'), wq = PCK.buildQuery(w, [req], false, 0.9, {}, 0, {}, { status: 'securable', listed: '3days', bad: 1 }).query;
  assert.deepStrictEqual([wq.filters.req_filters.filters.lvl, wq.status.option, wq.filters.trade_filters.filters.indexed.option], [{ max: 10 }, 'securable', '3days'], 'required level at most; instant only; listed within 3 days');
  assert.strictEqual(PCK.buildQuery(w, [], false, 0.9, {}, 0, {}, { status: 'evil' }).query.status.option, 'available', 'unknown status ignored');
  const ring = PCK.parseItem('Item Class: Rings\nRarity: Normal\nGold Ring\n--------\nRequires: Level 20\n--------\nItem Level: 60');
  PCK._addProps(ring);
  const rq = PCK.buildQuery(ring).query;
  assert.deepStrictEqual([rq.type, rq.filters.type_filters.filters.ilvl, rq.filters.req_filters.filters.lvl], ['Gold Ring', { min: 60 }, { max: 20 }], 'only levels ticked: still the same base');
  const phys = PCK.parseItem('Item Class: Bows\nRarity: Normal\nCrude Bow\n--------\nPhysical Damage: 5-9\nAttacks per Second: 1.20\n--------\nItem Level: 2');
  PCK._addProps(phys);
  assert(!phys.mods.some(m => m.id === 'equipment.pdps'), 'physical-only weapon: no separate physical DPS tile');
}
// The most a line can be, from the game's data: the price check's numbers stop there
{ const most = (cls, base, text, type = 'explicit', extra = {}) => PCK.limits({ cls, base, rarity: /Flask/.test(cls) ? 'Magic' : 'Rare', mods: [], quality: 0, ...extra }, { type, id: 'x.stat_0', text });
  assert.deepStrictEqual([most('Life Flasks', 'Ultimate Life Flask', '#% of Recovery applied Instantly'), most('Life Flasks', 'Ultimate Life Flask', '#% increased Charges per use'), most('Life Flasks', 'Ultimate Life Flask', 'Instant Recovery')], [[0, 30], [-32, 0], null], 'flasks: 30% instant at most, less charges is a minus, and no number for a line without one');
  assert.deepStrictEqual([most('Relics', 'Urn Relic', '#% to Honour Resistance', 'sanctum'), most('Tablets', 'Breach Tablet', '#% increased Pack Size in Map')], [[0, 40], [0, 7]], 'relics and tablets');
  assert(most('Bows', 'Crude Bow', '#% increased Physical Damage')[1] > 180, 'two modifiers of one stat add up (170-179% and the one with accuracy)');
  assert(most('Rings', 'Ruby Ring', '#% to Fire Resistance')[1] >= 54 && most('Belts', 'Rawhide Belt', '#% to Fire Resistance')[1] < 54, 'catalysts raise rings, not belts'); assert.strictEqual(most('Rings', 'Ruby Ring', '#% of Recovery applied Instantly'), null, 'nothing known: no limit');
  assert(most('Bows', 'Crude Bow', 'Bow Attacks have #% Surpassing chance to fire an additional Projectile')[1] >= 200, 'the chance, not the one Projectile');
  assert(most('Body Armours', 'Garment', '#% to Fire Resistance')[1] >= 54, 'Grasping Mail takes catalysts, and the search is for any body armour'); assert.deepStrictEqual([most('Tablets', 'Ritual Tablet', 'Ritual Altars in Map allow rerolling Favours an additional time'), most('Belts', 'Rawhide Belt', 'Has # Charm Slot', 'implicit')], [[0, 3], [1, 3]], 'an additional …: up to 3');
  assert.strictEqual(most('Gloves', 'Stocky Mitts', '#% to Fire Resistance', 'unique', { rarity: 'Unique', name: 'Gatecrasher' }), null, 'a unique nobody could check has no limit');
  assert.deepStrictEqual(PCK.limits({ cls: 'Quarterstaves', base: 'Dreaming Quarterstaff', rarity: 'Rare', mods: [], quality: 0 }, { type: 'explicit', id: 'explicit.stat_3146310524', text: 'Dazes on Hit' }), [0, 20], 'listed without a number, but it has one');
  // jewellery, quivers and jewels have no sockets of their own, so no room for runes; a relic holds one prefix and one suffix
  const infoAt = require('path').join(TEST_DATA, 'cache', 'item-info.json'); fs.mkdirSync(require('path').dirname(infoAt), { recursive: true }); fs.writeFileSync(infoAt, JSON.stringify({ 'A Rune': { aug: [['All Equipment', ['+15 to Strength'], []]] } }));
  const rune = (cls, base, extra) => most(cls, base, '# to Strength', 'rune', extra)?.[1]; assert(!rune('Rings', 'Ruby Ring') && !rune('Belts', 'Rawhide Belt') && rune('Rings', 'Ruby Ring', { sockets: 1 }) > 0 && rune('Helmets', 'Rusted Greathelm') > 0, 'runes only where there are sockets'); fs.writeFileSync(infoAt, '{} '); rune('Rings', 'Ruby Ring'); fs.rmSync(infoAt); // the rest of the tests know no items, as before
  // a card's own window: shows its card once; opened again, or without its panel, it closes instead of breaking
  { const code = fs.readFileSync('card.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1]; for (const [opener, want] of [[{ PC: { cardHtml: id => 'card ' + id } }, 'card a,b|open'], [{ PC: { cardHtml: () => '' } }, '|closed'], [null, '|closed']]) { let html = '', shut = 'open'; const x = {};
    new Function('opener', 'document', 'location', 'close', code)(opener, { body: { append: b => { x.moved = b === x; }, insertAdjacentHTML: (w, h) => { html = h; } }, querySelector: () => html ? x : null }, { hash: '#1,2,3,4,' + encodeURIComponent('a,b') }, () => { shut = 'closed'; }); assert.strictEqual(html + '|' + shut, want); if (html) { x.onclick(); assert.deepStrictEqual([shut, x.moved], ['closed', true], 'the cross stands outside the card, or Windows takes it for the handle'); } } }
  // the stash search: what it makes finds that line and no other (a longer line that holds all of it aside), and a minimum is a real minimum
  // Temple planner: the tiles the console lit up in a real temple, what raises what, and a damaged plan
  { const Te = require('./temple.js'), n = c => 'ABCDEFGHI'.indexOf(c[0]) + 9 * (c[1] - 1), go = (b, l) => l.split(' ').reduce((b, x) => { const [c, id] = x.split(':'); assert(Te.fits(b, n(c), id), 'the console lights up ' + x); return Te.put(b, n(c), id); }, b);
    const tier = (b, c, four) => Te.tiers(b, four).t[n(c)], gives = b => Te.totals(b, Te.tiers(b).t, Te.reach(b)).sums, lit = (b, id) => b.map((_, i) => Te.fits(b, i, id) ? Te.at(i) : '').filter(Boolean).sort().join(' ');
    let b = go(Te.start(), 'E8:path E7:path F8:path F7:path F6:path D7:garrison D8:garrison G8:garrison'); assert.deepStrictEqual([gives(b), Te.reach(b).has(n('E3'))], [['24% increased number of Monster Packs'], false]);
    b = go(b, 'D6:commander'); assert.deepStrictEqual([tier(b, 'D7'), tier(b, 'D8'), tier(b, 'D6')], [2, 1, 1]); assert.strictEqual(tier(Te.put(b, n('C7'), 'garrison'), 'D6'), 1);
    b = Te.start(); for (const [c, id] of 'D2:alchemy E2:armoury H2:architect E3:garrison F3:commander E4:path E5:path E6:path E7:path C8:smithy D8:golem E8:path F8:vault'.split(' ').map(x => x.split(':'))) b = Te.put(b, n(c), id);
    assert.deepStrictEqual([lit(b, 'golem'), tier(b, 'E3'), b.filter(c => c?.id === 'architect').length], ['D4 D5 D6 D7 D9 F4 F5 F6 F7 F9', 3, 1]);
    b = go(Te.start(), 'E8:path D8:garrison D7:commander'); assert(!Te.fits(b, n('C8'), 'synth') && !Te.fits(b, n('C8'), 'spymaster')); b = go(Te.start(), 'E8:path D8:garrison C8:spymaster'); assert.strictEqual(b[n('D8')].id, 'legion');
    b = go(Te.start(), 'E8:path E7:path D9:generator D8:smithy D7:golem F8:sacrifice'); assert.deepStrictEqual([tier(b, 'D8'), tier(b, 'D7'), Te.fits(b, n('F7'), 'sacrifice')], [3, 1, false], 'power through Paths, not through rooms: D7 is 4 tiles away');
    b = Te.put(Te.start(), n('D9'), 'garrison'); b[n('D9')].m = 1; assert.strictEqual(tier(b, 'D9'), 2); b = go(Te.start(), 'E8:path E7:path E6:path D9:garrison F9:garrison D8:garrison F8:garrison D7:garrison'); assert.deepStrictEqual(gives(b), ['30% increased number of Monster Packs'], '3 in full, then a half and a quarter');
    b = go(Te.start(), 'E8:path D8:garrison C8:spymaster'); b[n('C8')] = null; assert(Te.fits(b, n('C8'), 'synth')); assert.strictEqual(Te.put(b, n('C8'), 'synth')[n('D8')].id, 'transcendent', 'a Synthflesh Lab turns Legion Barracks');
    b = go(Te.start(), 'E8:path D8:synth D7:surgeon'); b[n('D8')].m = 1; assert.deepStrictEqual([tier(b, 'D8'), tier(b, 'D7')], [3, 2], 'a Medallion raises one room'); b = go(Te.start(), 'E8:path D9:generator D8:synth D7:surgeon'); assert.deepStrictEqual([tier(b, 'D8'), tier(b, 'D7')], [3, 3]);
    b = Te.put(Te.put(Te.start(), 0, 'access'), 8, 'access'); assert.strictEqual(b.filter(c => c?.id === 'access').length, 1); assert.strictEqual(Te.read('{"b":{"1":{"id":"sacrifice"},"2":{"id":"sacrifice"}}}').b.filter(c => c?.id === 'sacrifice').length, 1);
    b = go(Te.start(), 'E8:path E7:path E6:path D9:garrison F9:garrison D8:garrison F8:garrison D7:garrison');    { const q = go(Te.start(), 'E8:path D8:garrison'), can = (c, id, m) => Te.nextTo(q, n(c), id, m).map(Te.at).join(' '); // what lights up beside a room you point at
      assert.deepStrictEqual([can('D8', 'commander'), can('D8', 'smithy'), can('D8', 'vault'), can('E8', 'vault')], ['D7 D9 C8', '', '', 'E7 F8'], 'a Smithy never joins a Garrison'); assert.deepStrictEqual([can('E8', 'path', 5), can('E8', 'path', 10)], ['E7', 'F8'], 'a straight Path fits where an open side faces a Path');
      for (const id of [...Te.CARDS, ...Te.FIXED]) { let b = Array(81).fill(null); for (const i of [20, 24, 56, 60]) b = Te.put(b, i, id); assert.strictEqual(b.filter(c => c?.id === id).length, ['sacrifice', 'access', 'architect'].includes(id) ? 1 : 4, id + ': only these three are one per temple'); }
      for (const id of Te.CARDS) { for (const x of Te.attached(id)) assert(Te.attached(x).includes(id), id + ' and ' + x + ' both say so');
        for (const [x, how] of Te.raisedBy(id)) { // what the information says really happens on the board
          const far = /along Paths/.test(how), b = Array(81).fill(null), was = (b[40] = { id }, Te.tiers(b).t[40]); if (far) { b[41] = { id: 'path', mask: 15 }; b[42] = { id: x }; } else for (const j of id === 'commander' ? [39, 41] : [41]) b[j] = { id: x, t: 2 };
          assert(Te.tiers(b).t[40] > was, x + ' increases ' + id); assert(Te.raises(x).some(y => y[0] === id && y[1] === how)); assert(far || Te.attached(id).includes(x), id + ' beside ' + x); } } }
    for (const l of [['spymaster', 'synth', 'garrison'], ['synth', 'spymaster', 'garrison'], ['garrison', 'spymaster', 'synth'], ['garrison', 'synth', 'spymaster']]) { let b = Array(81).fill(null); for (const id of l) b = Te.put(b, { garrison: 40, spymaster: 39, synth: 41 }[id], id); assert.strictEqual(b[40].id, 'transcendent', l + ': the same in any order'); }
    const p = { b, four: true }; assert.deepStrictEqual(Te.read(Te.write(p)), { b: b.map((c, i) => c?.id === 'architect' ? { id: 'architect' } : c), four: true }); for (const bad of ['', '{', '{"b":5}', '{"b":{"99":{"id":"vault"},"3":{"id":"constructor"},"4":null}}']) assert(Te.read(bad).b.every(c => !c || ['path', 'architect'].includes(c.id)), bad);
    for (const f of ['es', 'ru']) { const w = {}; new Function('window', fs.readFileSync(`lang/${f}.js`, 'utf8'))(w); for (const r of Object.values(Te.ROOMS)) for (const x of [r.name, ...r.tiers, r.how, ...r.stats.map(s => s[0])]) if (x) assert(Object.values(w)[0][x], f + ': ' + x); } }
  { const St = require('./stash.js'), mods = JSON.parse(fs.readFileSync('mod-pools.json', 'utf8')), re = (kind, s) => new RegExp(St.search(kind, s, mods).slice(1, -1), 'i');
    for (const n of [1, 5, 9, 10, 19, 80, 82, 99, 100, 250, 999]) for (const r of [new RegExp(St.atLeast(n)), new RegExp(`^${St.atLeast(n)}$`)]) for (let v = 0; v <= 1200; v++) assert.strictEqual(r.test(String(v)), v >= n, n + ' or more: ' + v);
    { const quoted = new Function('return ' + /const quoted = (.*?); \/\//.exec(fs.readFileSync('ingame.js', 'utf8'))[1])(), may = new RegExp(/text\.length <= 500 && \/(.*)\/u\.test/.exec(fs.readFileSync('app.js', 'utf8'))[1], 'u'); // your own search, as the app copies it
      for (const [t, want] of [['!"temp|ele"', '"!temp|ele"'], ['"!temp|ele"', '"!temp|ele"'], ['!"reflect" "life"', '"!reflect" "life"'], ['tier 15', '"tier" "15"'], ['!temp', '"!temp"'], ['"a\nb"\r\nlife', '"a b" "life"']]) { assert.strictEqual(quoted(t), want); assert(may.test(want), want + ' may be copied'); } for (const t of ['', '""', '!""', null]) assert.strictEqual(quoted(t), ''); }
    for (const [kind, least] of Object.entries({ way: 55, tablet: 80, relic: 30, gear: 450, jewel: 300, flask: 20 })) { const all = St.lines(kind, mods), at = (l, n) => l.text.replace(/#/g, n), alt = (l, n) => l.text.replace(/#/g, (m, i) => l.text[i - 1] === '-' ? n : `${n}(${n - 9}-${n + 9})`); assert(all.length >= least, kind + ' has its lines');
      for (const l of all.filter((x, i) => all.length < 100 || i % 9 === 0)) for (const min of l.num ? [0, 50] : [0]) { const r = re(kind, { wt: [l.key], n: { [l.key]: min } }); assert([at, alt].every(as => r.test(as(l, 57)) && (!min || r.test(as(l, 50)) && !r.test(as(l, 49)))), l.text + ' -> ' + r); // as the game shows it, with and without the ranges
        const wrong = all.find(o => o !== l && r.test(at(o, 57)) && !o.text.toLowerCase().includes(l.text.toLowerCase())); assert(!wrong, l.text + ' also finds ' + wrong?.text); } }
    const own = St.search('way', { av: St.AVOID_START, wt: ['#% more pack size', 'monsters are armoured'], f: { tier: 15, drop: 80 }, corrupted: 'no' });
    assert.strictEqual(own, '"!ximum p|less re|ional p|with te|amage p" "are arm" "tier ([2-9]\\d|1[5-9]|\\d\\d\\d+)" "hance: .([89]\\d|\\d\\d\\d+)%" "!corrupted$"', 'a bonus is no line of its own, so it is left out');
    assert(new RegExp('tier ' + St.atLeast(15)).test('waystone (tier 15)') && !new RegExp('tier ' + St.atLeast(15)).test('waystone (tier 14)')); assert.strictEqual(St.search('way', {}), ''); assert(St.search('way', { wt: ['monsters explode on death'] }), 'a modifier from a later patch works too');
    for (const [kind, s, text, want] of [['tablet', { wt: ['map contains # additional shrines'], n: { 'map contains # additional shrines': 1 } }, 'Map contains an additional Shrine', true], ['way', { wt: ['monsters inflict # grasping vine on hit'] }, 'Monsters inflict 1 Grasping Vine on Hit', true], ['gear', { corrupted: 'yes' }, 'Corrupted Blood cannot be inflicted on you', false], ['gear', { f: { quality: 20 } }, 'Quality (Fire Modifiers): +40%', true],
      ['way', { f: { drop: 5 } }, 'Waystone Drop Chance: +165%', true], ['gear', { wt: ['# charm slot'] }, 'Has 1 Charm Slot', false], ['gear', { wt: ['#% increased lightning damage'] }, '+12% to Fire and Lightning Resistances', false]]) assert.strictEqual(re(kind, s).test(text), want, text);
    assert.strictEqual(St.search('gear', { wt: ['# to maximum life', '#% to fire resistance'], all: '1' }, mods).split('" "').length, 2, 'all of them: a part each');
    const ok = new RegExp(fs.readFileSync('app.js', 'utf8').match(/text\.length <= 500 && \/(.*)\/u\.test\(text\)/)[1], 'u'); assert.deepStrictEqual([own, 'Xoph\'s Catalyst', 'Сфера ваал', 'http://a.b', 'del C:\\x', '"more pa"', '@Someone hi', 'rm -rf x', '"a" & b', '"a"\n"b"'].map(t => ok.test(t)), [true, true, true, false, false, true, true, false, false, false], 'what Copy may put on the clipboard'); }
  // which lines get a minimum and a maximum
  const none = new Function('m', 'return ' + fs.readFileSync('pc-ui.js', 'utf8').match(/const boxes = x => \{ const m = x\.m; if \((.*)\) return ''; \/\//)[1]), L = '#% increased Charges per use';
  assert.deepStrictEqual([{ low: true, value: -22, min: null, label: L }, { value: 2, min: 1.8, label: 'Loads an additional bolt', cap: 2 }, { swapped: true, text: 'Dazes on Hit', cap: 20 }, { swapped: true, text: 'Instant Recovery' }, { value: null, min: null, label: 'Defend with 200% of Armour' }, { seed: true, value: 15979, min: null, label: 'Glorifying the defilement of # souls' }].map(m => !none({ id: 'x', ...m })), [true, true, true, false, false, true], '"22% reduced" has boxes too');
  const own = { cls: 'Life Flasks', base: 'Ultimate Life Flask', rarity: 'Magic', mods: [{ type: 'explicit', id: 'x.stat_0', text: '#% of Recovery applied Instantly', label: '#% of Recovery applied Instantly', value: 34 }] }; PCK.addLimits(own); assert.strictEqual(own.mods[0].cap, 34, 'never below your own item'); }
// Rate limits: each rule counts on its own, so "600 per 6 hours" never slows the 10-second rule.
const now = Date.now(), lots = Array(40).fill(now - 1000);
assert.strictEqual(PCK.waitTime({ until: 0, rules: [{ max: 5, per: 10, hits: [now - 1000] }, { max: 600, per: 21600, hits: lots }] }, now), 0);
assert(PCK.waitTime({ until: 0, rules: [{ max: 5, per: 10, hits: Array(4).fill(now - 1000) }] }, now) > 8000, 'waits before the limit, not after');
{ const w = PCK.parseItem('Item Class: Waystones\nRarity: Rare\nDoom Haven\nWaystone (Tier 15)\n--------\nRevives Available: 0 (augmented)\nItem Rarity: +32% (augmented)\nPack Size: +24% (augmented)\nMonster Rarity: +23% (augmented)\nMonster Effectiveness: +29% (augmented)\nWaystone Drop Chance: +60% (augmented)\n--------\nItem Level: 79\n--------\nMonsters deal 22% of Damage as Extra Cold\n-10% maximum Player Resistances\nMonsters fire 2 additional Projectiles');
  assert.deepStrictEqual([w.tier, w.area, w.mods.map(m => m.text)], [15, [['Revives Available', '0'], ['Item Rarity', '+32%'], ['Pack Size', '+24%'], ['Monster Rarity', '+23%'], ['Monster Effectiveness', '+29%'], ['Waystone Drop Chance', '+60%']], ['Monsters deal 22% of Damage as Extra Cold', '-10% maximum Player Resistances', 'Monsters fire 2 additional Projectiles']], 'waystone: bonuses and modifiers');
  w.mods.forEach((m, i) => { m.id = 'explicit.way' + i; m.value = 1; }); PCK._addProps(w);
  assert(PCK.autoPick(w).every(i => w.mods[i].type === 'item'), 'waystone: searched by tier, not by its modifiers');
  assert.deepStrictEqual(w.mods.filter(m => /^map\.map_(?!tier)/.test(m.id)).map(m => [m.short, m.id.slice(8), m.value]), [['Item Rarity', 'iir', 32], ['Pack Size', 'packsize', 24], ['Waystone Drop Chance', 'bonus', 60], ['Revives Available', 'revives', 0], ['Monster Rarity', 'rare_monsters', 23], ['Monster Effectiveness', 'magic_monsters', 29]], 'every bonus the game lists can be searched, the names as on real waystones (checked Dec 2026)');
  assert.deepStrictEqual(w.mods.filter(m => /^map\./.test(m.id)).map(m => m.cap), [100, 65, 165, 5, 103, 86, 16], 'and each knows the most it can be');
  { const x = PCK.parseItem('Item Class: Waystones\nRarity: Rare\nDoom Haven\nWaystone (Tier 15)\n--------\nPack Size: +70% (augmented)'); PCK._addProps(x); assert.strictEqual(x.mods.find(m => m.id === 'map.map_packsize').cap, 70, 'never below your own waystone’s number'); }
  for (const head of ['Rarity: Rare\nDoom Haven\nWaystone (Tier 10)', 'Rarity: Magic\nTough Waystone (Tier 10) of Exposure', 'Rarity: Normal\nWaystone (Tier 10)']) { const x = PCK.parseItem(`Item Class: Waystones\n${head}\n--------\nRevives Available: 1 (augmented)\n--------\nItem Level: 74`); PCK._addProps(x); assert.deepStrictEqual(x.mods.filter(m => m.wayTier).map(m => m.value), [10], 'the tier line shows, with the tier read from the name'); }
  assert.deepStrictEqual(['Clase de objeto: Piedras guía\nRareza: Raro\nDoom Haven\nPiedra guía (grado 10)\n--------\nNivel de objeto: 74', 'Класс предмета: Путевые камни\nРедкость: Редкий\nDoom Haven\nПутевой камень (Ур. 10)\n--------\nУровень предмета: 74'].map(x => PCK.parseItem(x).tier), [10, 10], 'also from the Spanish and Russian game');
  { const a = { cls: 'Waystones', rarity: 'Rare', base: 'Waystone (Tier 15)', tier: 15, area: [], advanced: true, prefixes: 2, suffixes: 1, mods: [] }; PCK._addProps(a); assert(!a.mods.some(m => /empty/.test(m.id)), 'a waystone has no lines for empty slots'); }
  { const iir = w.mods.findIndex(m => m.id === 'map.map_iir');
    assert(iir >= 0 && w.mods.some(m => m.id === 'map.map_packsize') && w.mods.some(m => m.id === 'map.map_bonus') && !PCK.autoPick(w).includes(iir), 'waystone bonuses are lines, off at first');
    assert.deepStrictEqual(PCK.buildQuery(w, [iir]).query.filters.map_filters.filters.map_iir, { min: 32 }, 'waystone: at least its item rarity'); }
  { const t = w.mods.findIndex(m => m.id === 'map.map_tier'), q = (mins, maxes) => { const x = PCK.buildQuery(w, PCK.autoPick(w), false, 0.9, mins, 0, maxes).query; return [x.type, x.filters.type_filters?.filters.category?.option, x.filters.map_filters?.filters.map_tier]; };
    assert.deepStrictEqual(q({}, { [t]: 7 })[2], { min: 7, max: 7 }, 'a lower maximum on its own searches that tier, not “at least 10, at most 7”');
    assert.strictEqual(t, w.mods.length - 1, 'last: checks saved before it was there keep their choices');
    assert.deepStrictEqual(q({}, {}), ['Waystone (Tier 15)', undefined, undefined], 'waystone: its own tier at first');
    assert.deepStrictEqual(PCK.buildQuery(w, []).query.type, 'Waystone (Tier 15)', 'also when an older saved check doesn’t name the tier');
    assert.deepStrictEqual(q({ [t]: 16 }, {}), [undefined, 'map.waystone', { min: 16 }], 'a higher minimum: that tier or better');
    assert.deepStrictEqual(q({ [t]: 13 }, {}), [undefined, 'map.waystone', { min: 13, max: 15 }], 'a lower one: up to yours');
    assert.deepStrictEqual(q({ [t]: 16 }, { [t]: 16 }), [undefined, 'map.waystone', { min: 16, max: 16 }], 'one other tier'); }
  assert(!PCK.parseItem('Item Class: Rings\nRarity: Rare\nA\nRuby Ring\n--------\nItem Level: 80\n--------\n+20 to maximum Life').area, 'only waystones get bonuses'); }
// Lines the game writes in other ways: commas in big numbers, catalyst quality, tiers of unidentified items, twice corrupted and the rest
{ const it = (cls, rarity, names, ...secs) => { const x = PCK.parseItem([`Item Class: ${cls}\nRarity: ${rarity}\n${names}`, ...secs].join('\n--------\n')); PCK._addProps(x); return x; }, q = x => PCK.buildQuery(x).query, id = (x, k) => x.mods.find(m => m.id === k), misc = x => q(x).filters.misc_filters?.filters || {};
  const big = it('Crossbows', 'Rare', 'Doom Core\nGemini Crossbow', 'Physical Damage: 414-1,043 (augmented)\nLightning Damage: 10-273, 1-1,001\nAttacks per Second: 2.07', 'Item Level: 80'); assert.deepStrictEqual([big.props.pdmg, big.props.edmg], [728.5, 642.5], 'damage of 1,000 and more');
  const shell = it('Body Armours', 'Rare', 'Doom Shell\nPlate', 'Armour: 1,054 (augmented)\nRunic Ward: 54 (augmented)', 'Item Level: 80'), f = q(shell).filters.equipment_filters.filters; assert.deepStrictEqual([shell.props.ar, f.ar, f.ward], [1054, { min: 948 }, { min: 48 }], 'armour with a comma, Runic Ward searched');
  const unid = it('Rings', 'Rare', 'Exceptional Ruby Ring', 'Item Level: 80', 'Unidentified (Tier 5)'); assert(unid.unid && unid.base === 'Ruby Ring' && q(unid).type === 'Ruby Ring' && !id(unid, 'misc.corrupted') && !unid.mods.some(m => m.type === 'explicit'), 'an unidentified item with a tier'); assert.deepStrictEqual(misc(unid), { unidentified_tier: { min: 5 } });
  assert(!('unidentified_tier' in misc(it('Rings', 'Magic', 'Ruby Ring', 'Item Level: 80', 'Unidentified (Tier 2)'))) && it('Stackable Currency', 'Currency', 'Exceptional Verisium').base === 'Exceptional Verisium', 'a currency keeps its whole name');
  const end = w => it('Rings', 'Rare', 'Dread Band\nRuby Ring', 'Item Level: 80', '{ Prefix Modifier "Rotund" (Tier: 3) }\n+80(70-84) to maximum Life', w), on = { option: 'true' }, no = { option: 'false' };
  assert.deepStrictEqual(['Corrupted', 'Twice Corrupted', 'Mirrored', 'Sanctified', 'Unmodifiable'].map(w => { const x = end(w); return [misc(x), PCK.canRoll(x).locked, x.mods.filter(m => m.type === 'explicit').length]; }),
    [[{ corrupted: on }, 'Corrupted', 1], [{ corrupted: on, twice_corrupted: on }, 'Corrupted', 1], [{ corrupted: no, mirrored: on }, 'Mirrored', 1], [{ sanctified: on }, 'Sanctified', 1], [{}, 'Unmodifiable', 1]], 'words at the end of an item are not modifiers'); assert(PCK.craftItem('Item Class: Rings\nRarity: Normal\nRuby Ring\n--------\nItem Level: 80\n--------\nTwice Corrupted').twice);
  const cat = PCK.parseItem('Item Class: Rings\nRarity: Rare\nA B\nRuby Ring\n--------\nQuality (Fire Modifiers): +40% (augmented)\n--------\nItem Level: 80\n--------\n{ Suffix Modifier "of Magma" (Tier: 2) — Elemental, Fire, Resistance  — 40% Increased }\n+37(36-40)% to Fire Resistance\n{ Prefix Modifier "Gentian" (Tier: 5) — Mana }\n+103(90-104) to maximum Mana'); assert.deepStrictEqual([cat.quality, cat.qualityKind, cat.mods.map(m => m.incr)], [40, 'Fire', [40, undefined]], 'catalyst quality');
  const craft = PCK.craftItem('Item Class: Rings\nRarity: Normal\nRuby Ring\n--------\nQuality (Fire Modifiers): +20% (augmented)\n--------\nItem Level: 80'); assert.strictEqual(craft.quality.tag, 'fire');
  const bow = it('Bows', 'Rare', 'A B\nCrude Bow', 'Item Level: 80', '{ Crafted Suffix Modifier "of Calamity" (Tier: 3) }\n+3.45(3.11-3.8)% to Critical Hit Chance (crafted)'); bow.mods[0].id = 'crafted.x'; assert(PCK.autoPick(bow).includes(0), 'a crafted modifier is searched like the others');
  const tab = it('Tablet', 'Rare', 'A B\nBreach Tablet', 'Item Level: 80', '{ Implicit Modifier }\n10 uses remaining', '{ Prefix Modifier "a" }\nx y\n{ Prefix Modifier "b" }\nx z\n{ Suffix Modifier "c" }\nx w'); assert.deepStrictEqual(q(tab).stats[0].filters, [{ id: 'pseudo.pseudo_number_of_uses_remaining', value: { min: 10 } }]); assert(!tab.mods.some(m => /uses/.test(m.text) && m.type !== 'item') && !id(tab, 'pseudo.pseudo_number_of_empty_prefix_mods') && id(tab, 'pseudo.pseudo_number_of_empty_suffix_mods').value === 1, 'a tablet holds two of each');
  const log = it('Expedition Logbooks', 'Normal', 'Expedition Logbook', 'Area Level: 81', 'Item Level: 80'); assert(misc(log).area_level.min === 76 && !log.trialGuide && !q(log).filters.type_filters.filters.ilvl, 'a logbook’s area level, not its item level');
  assert.strictEqual(misc(it('Rings', 'Rare', 'A\nRuby Ring', 'Item Level: 80', 'Unmodifiable', 'Corrupted')).corrupted?.option, 'true', 'corrupted counts on an unmodifiable item too');
  assert.deepStrictEqual(it('Rings', 'Rare', 'A\nPenumbra Ring', 'Item Level: 80', '{ Implicit Modifier }\n+2 Prefix Modifiers allowed (implicit)\n-2 Suffix Modifiers allowed (implicit)', '{ Prefix Modifier "Hale" (Tier: 9) }\n+15 to maximum Life').mods.filter(m => /_empty_/.test(m.id)).map(m => m.text), ['4 empty prefix slots', '1 empty suffix slot', '5 empty slots, any kind'], 'empty slots count the slots the base adds or takes'); const ult = it('Inscribed Ultimatum', 'Currency', 'Inscribed Ultimatum', 'Area Level: 75\nNumber of Trials: 10\nDeadly', 'Item Level: 75'); assert(q(ult).filters.map_filters.filters.ultimatum_hint.option === 'Deadly' && !ult.mods.some(m => m.type === 'explicit'), 'an Ultimatum’s fate');
  const gem = n => misc(it('Skill Gems', 'Gem', 'Lightning Arrow', 'Level: 20', 'Sockets:' + ' G'.repeat(n))).gem_sockets; assert.deepStrictEqual([gem(5), gem(2)], [{ min: 5 }, undefined], 'gem sockets'); }
{ const e = PCK.estimate([1, 10, 11, 12, 13, 40].map(ex => ({ ex }))); assert.deepStrictEqual([e.low, e.typical, e.count], [10, 12, 5], 'lone bait listing ignored'); }
{ const e = PCK.estimate([[2, 'fixer'], [2, 'fixer'], [2, 'fixer'], [2, 'fixer'], [9, 'a'], [10, 'b'], [11, 'c']].map(([ex, seller]) => ({ ex, seller })));
  assert.deepStrictEqual([e.low, e.typical, e.count], [9, 10, 3], 'one price per seller: four cheap copies count once, then as a lone bait listing'); }

// Campaign progress: Acts 1-6 since Path of Exile 2 1.0; old Interludes only for a character that played them.
{
  const { createJournal } = require('./journal.js');
  { // campaign rewards: read from the log in the old and the 1.0 wording, and only yours
    const { REWARDS, found } = require('./rewards.js'), L = (n, s) => `2026/12/12 10:${String(n).padStart(2, '0')}:00 1 a [INFO Client 1] ${s}`, go = (n, a) => L(n, `Generating level 5 area "${a}" with seed ${n}`), P = ': You have received 2 Passive Skill Points.', ids = v => Object.keys(found(v)).sort().join();
    const j = createJournal(); j.feed([go(1, 'G1_2'), L(2, ': Hero (Witch) is now level 3'), L(2, ': Hero has received +10% to [Resistances|Cold Resistance].'), L(2, ': Friend has received +20 to maximum Life.'), L(2, '@From X: : You have received 2 Passive Skill Points.'), go(3, 'G1_11'), go(4, 'G1_12'), L(5, 'Achivement stored: FRGemSkull1'), L(5, 'Achivement stored: FRGemSkull1'), go(6, 'G1_13_1'), L(7, P), L(7, ': You have received 2 Weapon Set Passive Skill Points.'), ''].join('\n'));
    const r = j.summary('Hero').rewards; assert.deepStrictEqual([Object.keys(r.have).sort().join(), r.old, r.been.join()], ['beira,king,lute', false, 'G1_2,G1_11,G1_12,G1_13_1'], 'rewards: yours, once each, not a friend’s and not from chat');
    assert.deepStrictEqual([ids([{ id: 'G1_11' }, { id: 'G1_town', got: ['points', 'points'] }]), ids([{ id: 'G4_2_2' }, { id: 'G4_town', got: ['points'] }]), ids([{ id: 'P3_7' }, { id: 'G4_town', got: ['points', 'points'] }]), ids([{ id: 'G2_town', got: ['+30 to Spirit'] }]), found([{ id: 'G2_6', got: ['30% increased Charm Effect Duration', '+1 Charm Slot'] }]).relics], ['crowbell,lute', 'tome', 'p-end,tome', 'king', '30% increased Charm Effect Duration\n+1 Charm Slot'], 'a book used later still counts for the place it came from');
    assert(REWARDS.filter(x => x.act && x.pts).length === 12 && new Set(REWARDS.map(x => x.id)).size === REWARDS.length && REWARDS.every(x => x.area && x.get && (!x.act || x.boss || x.how)), 'the reward list adds up to 24 points');
    for (const l of ['es', 'ru']) { const T = require('./lang.js').make(require(`./lang/${l}-game.js`).LANG_GAME, Object.values(require(`./lang/${l}.js`))[0], l).T; for (const x of REWARDS.filter(x => x.act)) for (const t of [x.get, x.item, x.boss, x.how, ...(x.pick || []), ...(x.plus || [])]) if (t) assert(T(t) !== t, `${l}: ${t}`); }
  }
  const j = createJournal();
  j.feed(['2026/12/12 10:00:00 1 a [INFO Client 1] : Hero_Five (Warrior) is now level 60',
    '2026/12/12 10:00:10 1 a [DEBUG Client 1] Generating level 55 area "G4_1" with seed 1',
    '2026/12/12 10:05:10 1 a [DEBUG Client 1] Generating level 60 area "G5_1" with seed 2', ''].join('\n'));
  const acts = j.summary('Hero_Five', Date.parse('2026-12-12T10:10:00') / 1000).campaign.acts;
  assert.deepStrictEqual(acts.map(a => a.act + (a.reached ? '+' : '')), ['Act 1', 'Act 2', 'Act 3', 'Act 4+', 'Act 5+', 'Act 6'], 'acts 1-6, no interludes');
  const old = createJournal();
  old.feed('2025/09/01 10:00:00 1 a [INFO Client 1] : Old_Hero (Ranger) is now level 58\n2025/09/01 10:00:10 1 a [DEBUG Client 1] Generating level 58 area "P1_1" with seed 3\n');
  assert(old.summary('Old_Hero', Date.parse('2025-09-01T11:00:00') / 1000).campaign.acts.some(a => a.act === 'Interlude 1' && a.reached), 'played interludes still listed');
}

// Character summary from game log lines.
const J = require('./journal.js').createJournal();
J.feed(['2026/12/12 10:00:00 ***** LOG FILE OPENING *****',
  '2026/12/12 10:00:10 1 a [DEBUG Client 1] Generating level 75 area "MapCaldera" with seed 111',
  '2026/12/12 10:00:11 1 a [INFO Client 1] [SCENE] Set Source [Caldera]',
  '2026/12/12 10:05:10 1 a [DEBUG Client 1] Generating level 1 area "HideoutTwisted" with seed 1',
  '2026/12/12 10:06:10 1 a [DEBUG Client 1] Generating level 75 area "MapCaldera" with seed 111', // back through the portal
  '2026/12/12 10:07:00 1 a [INFO Client 1] : Hero_One has been slain.',
  '2026/12/12 10:07:30 1 a [INFO Client 1] : Someone_Else has been slain.', // a party member: not ours
  '2026/12/12 10:09:10 1 a [DEBUG Client 1] Generating level 75 area "MapCaldera" with seed 222', // a new map of the same kind
  '2026/12/12 10:10:00 1 a [INFO Client 1] : AFK mode is now ON. Autoreply "x"',
  '2026/12/12 10:20:00 1 a [INFO Client 1] : AFK mode is now OFF.',
  '2026/12/12 10:21:00 1 a [INFO Client 1] : Hero_One (Witch) is now level 80',
  '2026/12/12 10:21:10 1 a [DEBUG Client 1] Generating level 1 area "HideoutTwisted" with seed 1', ''].join('\n'));
const js = J.summary();
assert.deepStrictEqual([js.character.name, js.character.level, js.deaths], ['Hero_One', 80, 1], 'own deaths only, name found later in the session');
assert.strictEqual(js.maps.count, 2, 'portal trips are one run; a new seed is a new map');
assert.strictEqual(js.maps.recent[1].time, 300 + 180, 'run time adds up both visits');
assert.strictEqual(js.maps.recent[0].time, 720 - 600, 'AFK time not counted');
assert.strictEqual(js.places.find(p => p.place === 'Maps').time, 300 + 180 + 120);
assert.deepStrictEqual(js.areas.map(a => [a.name, a.kind, a.high, a.visits, a.time, a.best, a.levels, a.deaths.length]), [['Caldera', 'map', 75, 2, 600, 120, 1, 1]], 'per area: runs, time, fastest run, levels and deaths; hideouts left out');
assert.strictEqual(js.afk, 600, 'AFK time shown on its own');
assert.strictEqual(js.sessions[0].afk, 600, 'and per session');
assert.strictEqual(js.afkSince, null, 'not AFK now');
assert.deepStrictEqual(js.session.places.map(p => p.place), ['Maps', 'Hideout & towns'], 'this session: time by kind of place');
assert.deepStrictEqual(js.session.levelLine.map(p => p[1]), [79, 80, 80], 'this session: level line from the level before to now');
const XPT = require('./journal.js').XP;
assert.deepStrictEqual([XPT.length, XPT[1], XPT[2], XPT[100]], [101, 0, 525, 4250334444], 'experience table, levels 1 to 100');
assert.strictEqual(js.session.xp, XPT[80] - XPT[79], 'XP this session: what the level gained is worth');
{ const a = require('./journal.js').createJournal(); a.feed('2026/12/12 10:00:00 ***** LOG FILE OPENING *****\n2026/12/12 10:00:10 1 a [DEBUG Client 1] Generating level 1 area "HideoutTwisted" with seed 1\n2026/12/12 10:01:00 1 a [INFO Client 1] : Hero_One (Witch) is now level 2\n2026/12/12 10:02:00 1 a [INFO Client 1] : AFK mode is now ON. Autoreply "x"\n');
  const s = a.summary(null, a.summary().now.since + 230); assert.deepStrictEqual([s.afk, s.played, !!s.afkSince], [120, 110, true], 'AFK right now: counts up, play time stops'); }

// GGG Currency Exchange: one hour's markets -> rates and per-item totals (value paid in exalted, quantity).
// A session with no level-up or death counts for the character played last; the game's closing line stops the clock.
{ const mk = require('./journal.js').createJournal, at = t => Date.parse('2026-12-13T' + t) / 1000;
  const two = ['2026/12/12 10:00:00 ***** LOG FILE OPENING *****', '2026/12/12 10:00:10 1 a [DEBUG Client 1] Generating level 80 area "MapCaldera" with seed 1',
    '2026/12/12 10:05:00 1 a [INFO Client 1] : Hero_One (Witch) is now level 95', '2026/12/12 10:10:10 1 a [INFO Client 1] Closing game gracefully',
    '2026/12/13 10:00:00 ***** LOG FILE OPENING *****', '2026/12/13 10:00:00 1 a [DEBUG Client 1] Generating level 80 area "MapCaldera" with seed 2'];
  const j = mk(); j.feed([...two, '2026/12/13 10:04:00 1 a [INFO Client 1] : Party_Member has been slain.', '2026/12/13 10:05:00 1 a [INFO Client 1] : AFK mode is now ON.', ''].join('\n'));
  let r = j.summary(null, at('10:08:00'));
  assert.deepStrictEqual([r.character.name, r.sessions.length, r.session.time, r.session.afk, r.maps.count, r.deaths], ['Hero_One', 2, 300, 180, 2, 0], 'a quiet session still counts, a party death does not take it over');
  assert.strictEqual(r.afkSince, at('10:05:00'), 'and the AFK screen knows when you left');
  j.feed('2026/12/13 10:08:00 1 a [INFO Client 1] : AFK mode is now OFF.\n2026/12/13 10:10:00 1 a [INFO Client 1] #Someone: [INFO Client 1] Closing game gracefully\n');
  assert.strictEqual(j.summary(null, at('10:12:00')).session.time, 540, 'someone typing the closing line in chat changes nothing');
  j.feed('2026/12/13 10:15:00 1 a [INFO Client 1] Closing game gracefully\n');
  r = j.summary(null, at('22:00:00')); assert.deepStrictEqual([r.session.time, r.played, r.afkSince], [720, 600 + 720, null], 'hours after closing the game: nothing added, the last session still shown');
  // before the log names you: someone who turns out to have joined you never counts
  { const p = mk(); p.feed(['2026/12/13 10:00:00 1 a [DEBUG Client 1] Generating level 80 area "MapCaldera" with seed 2', '2026/12/13 10:01:00 1 a [INFO Client 1] : Friend (Witch) is now level 9', '2026/12/13 10:02:00 1 a [INFO Client 1] : Friend has been slain.', '2026/12/13 10:03:00 1 a [INFO Client 1] : Friend has joined the area.', '2026/12/13 10:04:00 1 a [INFO Client 1] : Friend has been slain.', '2026/12/13 10:05:00 1 a [INFO Client 1] : Maybe_Me has been slain.', ''].join('\n')); const q = p.summary(null, at('10:08:00')); assert.deepStrictEqual([q.character, q.deaths, q.sessions[0].deaths, q.sessions[0].levels, q.areas[0].levels], [null, 1, 1, 0, 0]); }
  // a character that dies before the log ever shows it levelling: its session is its own once it does
  const n = mk(); n.feed([...two, '2026/12/13 10:04:00 1 a [INFO Client 1] : New_Alt has been slain.', '2026/12/13 10:05:00 1 a [INFO Client 1] Closing game gracefully',
    '2026/12/14 10:00:00 ***** LOG FILE OPENING *****', '2026/12/14 10:01:00 1 a [INFO Client 1] : New_Alt (Ranger) is now level 9', ''].join('\n'));
  r = n.summary('New_Alt', at('22:00:00') + 86400); assert.deepStrictEqual([r.played, r.deaths, r.maps.recent[0].deaths, n.summary('Hero_One').played], [300, 1, 1, 600], 'time and death go to the right character');
  // two game windows open: closing one doesn't stop the other
  const w2 = mk(); w2.feed([...two, '2026/12/13 10:01:00 1 a [INFO Client 2] Closing game gracefully', '2026/12/13 10:01:01 1 a [INFO Client 2] : Hero_One (Witch) is now level 97', '2026/12/13 10:02:00 1 a [INFO Client 1] : Hero_One (Witch) is now level 96', ''].join('\n'));
  assert.deepStrictEqual([w2.characters()[0].level, w2.summary().character.up], [96, at('10:02:00')]);
  const c = mk(); c.feed([...two, '2026/12/13 10:10:00 1 a [INFO Client 1] : Trade accepted.', ''].join('\n'));
  assert.strictEqual(c.summary(null, at('22:00:00')).session.time, 600 + 1800, 'a crash writes no closing line: play time stops half an hour after the last one');
  assert.strictEqual(c.summary(null, at('10:20:00')).session.time, 1200, 'a quiet spell while playing still counts'); }
// Price data is read once until the file changes; trend history never mixes leagues.
{ const U = require('./update-prices.js'), f = require('path').join(TEST_DATA, 'data.js'), put = n => fs.writeFileSync(f, 'window.LOOT_DB = {"league":"' + n + '"};');
  put('One'); const a = U.readOld(); assert(a.league === 'One' && U.readOld() === a, 'same file: the copy in memory');
  put('Second'); assert.strictEqual(U.readOld().league, 'Second', 'a new file is read again'); fs.rmSync(f);
  assert(U.readOld().categories.length, 'no file of its own: the data shipped with the app');
  const db1 = (league, ex) => ({ league, categories: [{ items: [{ name: 'Orb', ex }] }] });
  U.recordHistory(db1('A', 5)); assert.strictEqual(U.readHistory('A').Orb[0][1], 5); assert.deepStrictEqual(U.readHistory('B'), {}, 'another league starts empty');
  U.recordHistory(db1('B', 900)); assert.deepStrictEqual(U.readHistory('B').Orb.map(p => p[1]), [900], 'no old league prices in the new trend'); }
const XC = require('./exchange.js'), mk = (a, b, va, vb, league = 'L') => ({ league, market_pair: [a, b], volume_traded: { [a]: va, [b]: vb } });
const ORB = 'Metadata/Items/Currency/Orb', names = { [XC.DIV]: 'Divine Orb', [XC.CHAOS]: 'Chaos Orb', [XC.EX]: 'Exalted Orb', [ORB]: 'Test Orb' };
const hr = XC.digest({ markets: [mk(XC.EX, XC.DIV, 600, 10), mk(XC.CHAOS, XC.EX, 100, 300), mk(ORB, XC.EX, 5, 20), mk(ORB, XC.DIV, 10, 1), mk(ORB, XC.EX, 99, 1, 'Other league')] }, 'L', names);
assert.deepStrictEqual([hr.rates.divine, hr.rates.chaos], [60, 3], 'divine and chaos rates from their exalted markets');
assert.deepStrictEqual(hr.items['Test Orb'], [20 + 60, 15], 'paid 20 ex + 1 divine (60 ex) for 15 orbs; other leagues ignored');
assert.deepStrictEqual(hr.items['Divine Orb'], [600, 10]);
assert(!hr.items['Exalted Orb'], 'exalted is the unit itself');

// Prices from GGG's hourly trades: odd hours reined in, few trades flagged, shards at most a tenth of their orb.
{ const U = require('./update-prices.js'), f = require('path').join(TEST_DATA, 'cache', 'exchange.json'), last = Math.floor(Date.now() / 3600000) * 3600 - 3600, had = fs.existsSync(f) ? fs.readFileSync(f) : null;
  // 24 hours; the Divine Orb went from 100 to 200 ex over the week
  const hours = { [last - 6 * 86400]: { rates: { divine: 100 }, items: { 'Divine Orb': [1e6, 1e4], Busy: [1e5, 1e4] } } };
  for (let i = 0; i < 24; i++) hours[last - i * 3600] = { rates: { divine: 200, chaos: 10 }, items: { 'Divine Orb': [2e6, 1e4], Busy: [2e5, 1e4], Quiet: i % 5 ? [0, 0] : i ? [30, 10] : [30000, 3], 'Regal Orb': [9000, 10000], 'Regal Shard': [30, 10], Dust: i ? [0, 0] : [3, 3], Spike: i < 3 ? [500000, 1000] : [5000, 1000] } };
  XC.writeSafe(f, JSON.stringify({ league: 'L', hours }));
  { const was = fs.renameSync; let busy = 2; fs.renameSync = (...a) => { if (busy-- > 0) throw Object.assign(new Error('held'), { code: 'EPERM' }); return was(...a); }; const t = f + '.held'; try { XC.writeSafe(t, 'new'); assert.strictEqual(fs.readFileSync(t, 'utf8'), 'new', 'a file held for a moment is written after all'); busy = 99; assert.throws(() => XC.writeSafe(t, 'later'), /held/); } finally { fs.renameSync = was; } assert.strictEqual(fs.readFileSync(t, 'utf8'), 'new', 'what you had stays'); assert(!fs.readdirSync(require('path').dirname(f)).some(x => x.endsWith('.tmp')), 'nothing left behind'); fs.rmSync(t); }
  const p = XC.prices(), h = XC.history();
  assert.deepStrictEqual([p.Busy.ex, p.Busy.few, p.Busy.vol], [20, false, 24 * 2e5], 'busy: the plain average, 24 hours traded');
  assert(p.Quiet.ex > 2.9 && p.Quiet.ex < 3.5 && p.Quiet.few, 'one absurd trade does not set the price; flagged');
  assert.deepStrictEqual([p.Spike.ex, p.Spike.few], [5, true], 'a few absurd hours in a row do not set the price either; flagged');
  assert(!p.Dust && p['Exalted Orb'].ex === 1); assert(Math.max(...h.Quiet.map(x => x[1])) <= 6, 'nor the trend line');
  assert(h['Regal Shard'].every(x => Math.abs(x[1] - 0.09) < 1e-9), 'the shard\'s line follows its orb');
  const it = (name, ex, more) => ({ name, id: name, ex, chg: 0, spark: [0, 0, 0, 0, 0, 0, 0], ...more });
  const mkDb = () => ({ league: 'L', divine: 190, ninjaUnit: 'divine', rates: { divine: 190 }, categories: [{ items: [it('Regal Shard', 5), it('Regal Orb', 1), it('Busy', 1), it('Quiet', 583), it('Gone', 19), it('Exalted Orb', 1, { chg: -50 })] }], uniques: [it('U', 190)] });
  const d = mkDb(), get = n => d.categories[0].items.find(i => i.name === n); U.useExchange(d);
  assert.deepStrictEqual([get('Regal Shard').ex, d.rates['Regal Shard'], get('Regal Shard').few], [0.09, 0.09, undefined], 'shard capped, listings use the same rate');
  assert.deepStrictEqual([get('Gone').ex, get('Gone').few, get('Gone').vol, get('Quiet').few, get('Busy').few], [20, true, null, true, undefined]);
  assert.deepStrictEqual([get('Busy').chg, get('Exalted Orb').chg, d.uniques[0].chg, d.uniques[0].spark[0]], [100, 0, 100, 0], 'trends in exalted: steady in divine is +100% when the divine doubled');
  const once = JSON.stringify(d); U.useExchange(d, false); assert.strictEqual(JSON.stringify(d), once, 'kept prices are not converted twice');
  { const noShard = JSON.parse(fs.readFileSync(f, 'utf8')); for (const x of Object.values(noShard.hours)) delete x.items['Regal Shard']; XC.writeSafe(f, JSON.stringify(noShard));
    const e = mkDb(), s = e.categories[0].items[0]; U.useExchange(e); const was = JSON.stringify(e); U.useExchange(e, false); assert.deepStrictEqual([s.ex, s.few, JSON.stringify(e) === was], [0.09, undefined, true], 'a shard nobody traded: its orb\'s price and flag, also on a second run'); }
  fs.rmSync(f); const o = mkDb(); U.useExchange(o); assert.strictEqual(o.categories[0].items[0].ex, 0.1, 'shards capped on market prices too');
  if (had) fs.writeFileSync(f, had); }

// Prices convert to exalted whether the market quotes them in Exalted or Divine Orbs.
const { toExalted } = require('./tools/market-prices.js');
const byDiv = toExalted({ primary: 'divine', rates: { exalted: 56.58, chaos: 19.24 } }), byEx = toExalted({ primary: 'exalted', rates: { divine: 1 / 56.58, chaos: 1 / 2.941 } });
assert.strictEqual(byDiv.exPer, 56.58); assert.strictEqual(byDiv.divine, 56.58); assert(Math.abs(byDiv.rates.chaos - 2.941) < 0.01);
assert(Math.abs(byEx.divine - 56.58) < 0.1 && Math.abs(byEx.rates.chaos - 2.941) < 0.01, 'both price units agree');
assert.strictEqual(toExalted({ primary: 'divine', rates: {} }).exPer, null, 'unknown rate: no prices rather than wrong ones');

// Older saves with a "Custom" preset in use: that preset becomes the normal setup, nothing of it lost.
{
  const wis = find('Scroll of Wisdom');
  const p = C.normalizeProfile({ strictness: 'custom', custom: 1, assign: {}, customs: [{ name: 'A', base: 0 }, { name: 'Maps', base: 5, assign: { [wis.key]: 'S' }, own: { 'Gold Ring': 'P' } }] }, db);
  assert.deepStrictEqual([p.strictness, C.tierOf(p, wis), p.own['Gold Ring'], 'customs' in p], [5, 'S', 'P', false], 'Custom preset kept as the setup');
  assert.strictEqual(C.normalizeProfile({ strictness: 'custom', customs: [] }, db).strictness, 'auto', 'no presets: Auto');
  assert.strictEqual(C.normalizeProfile({ chars: { X: { strictness: 'custom', custom: 0, customs: [{ base: 4 }] } } }, db).filters.X.strictness, 4, 'per character too');
}
// Game mode and Your gear: old saves are unchanged; a Witch's campaign shows wands bigger and hides spears from Semi-Strict up.
{
  assert.strictEqual(fresh.mode, 'trade'); assert.deepStrictEqual([fresh.gear.weapons, fresh.gear.armour], [[], []]);
  assert(!/Your gear|weapon types|can’t use/.test(C.generate(fresh, db)), 'no picks: filter exactly as before');
  assert.strictEqual(C.gearFor('Not A Class'), null, 'unknown class: no picks');
  assert.strictEqual(C.gearFor('Infernalist').cls, 'Witch', 'ascendancy maps to its class');
  for (const a of ['Master at Arms', 'Infernalist', 'Spirit Walker', 'Chronomancer', 'Pathfinder', 'Stormweaver']) assert(C.gearFor(a), 'known: ' + a); // seen in a real game log, December 2026
  const witch = s => C.normalizeProfile({ strictness: s, gear: C.gearFor('Witch') }, db), block = (txt, title) => (txt.split('\n\n').find(b => b.includes('# ' + title)) || '');
  const semi = C.generate(witch(2), db), mine = block(semi, 'Your gear: weapons, campaign'), other = block(semi, 'Other weapon types, campaign');
  assert(/Show/.test(mine) && /"Wands"/.test(mine) && !/"Spears"/.test(mine), 'your weapons shown');
  assert(/Hide/.test(other) && /"Spears"/.test(other) && !/"Wands"/.test(other) && /Sockets == 0/.test(other), 'other weapons hidden, never socketed ones');
  assert(semi.indexOf('# Your gear: weapons, campaign') < semi.indexOf('# Normal & magic gear in the campaign') || !semi.includes('# Normal & magic gear in the campaign'), 'before the campaign catch-all');
  assert(/BaseEnergyShield > 0/.test(block(semi, 'Your gear: energy shield pieces, campaign')), 'your armour by its defences');
  assert(semi.indexOf('(leveling salvagable socketsothers)') > 0 && semi.indexOf('(leveling salvagable socketsothers)') < semi.indexOf('# Your gear: weapons, campaign'), 'your socketed and quality pieces keep the salvage frame');
  assert(!block(C.generate(witch(1), db), 'Other weapon types, campaign'), 'Regular: nothing hidden');
  assert(!/Your gear|weapon types|can’t use/.test(C.generate(C.normalizeProfile({ strictness: 3, mode: 'ssf', gear: { ...C.gearFor('Witch'), on: false } }, db), db)), 'switched off: no gear blocks, not even in SSF');
  assert(!block(C.generate(witch(3), db), 'Rare weapons your build'), 'Trade: maps untouched unless asked');
  const ssf = p => C.normalizeProfile({ ...p, mode: 'ssf' }, db);
  assert(/"Spears"/.test(block(C.generate(ssf({ strictness: 3, gear: C.gearFor('Witch') }), db), 'Rare weapons your build')), 'SSF: rare weapons you can’t use hide in maps');
  // SSF keeps crafting currency that Trade hides (a cheap currency item at Very Strict… stays until Uber)
  const cheap = db.all.find(i => i.cat === 'Currency' && !i.rule && C.isHidden(C.normalizeProfile({ strictness: 3 }, db), i, 70));
  if (cheap) assert(!C.isHidden(ssf({ strictness: 3 }), cheap, 70), 'SSF shows ' + cheap.name + ' at Strict');
  assert.strictEqual(C.normalizeProfile({ mode: 'nope' }, db).mode, 'trade');
  // each character keeps its own mode and gear
  let p = C.normalizeProfile({ perChar: true, char: 'A', mode: 'ssf', gear: C.gearFor('Ranger') }, db);
  p = C.playChar(C.playChar({ ...p, char: '' }, 'A'), 'B'); p.mode = 'hc'; p = C.playChar(p, 'A');
  assert.deepStrictEqual([p.mode, p.gear.cls], ['ssf', 'Ranger'], 'switching back restores A');
}
// Saving: only plain .filter names, only into the game folder (here a temporary one).
{
  const dir = fs.mkdtempSync(require('path').join(require('os').tmpdir(), 'lootsmith-save-'));
  process.env.LOOTSMITH_DIR = dir;
  const { save, expandEnv } = require('./server.js');
  process.env.LOOTSMITH_T = 'D:\\Me'; assert.strictEqual(expandEnv('%LOOTSMITH_T%\\Documents\\%NOPE_X%'), 'D:\\Me\\Documents\\%NOPE_X%', 'a moved Documents folder from the registry');
  { // your level and zone from the game log: only what was added since the last look is read
    const f = require('path').join(dir, 'Client.txt'), L = s => `2026/12/12 10:00:00 1 a [INFO Client 1] ${s}\n`, zone = (n, a) => L(`Generating level ${n} area "${a}" with seed 1`), up = (who, n) => L(`: ${who} (Monk) is now level ${n}`), at = r => { const p = r(f); return [p.name, p.level, p.areaId].join(); };
    const read = require('./server.js').playerReader(), real = fs.readSync; let bytes = 0;
    fs.writeFileSync(f, 'x'.repeat(4e6) + '\n' + up('Hero', 5) + zone(3, 'G1_2') + zone(1, 'G1_town')); assert.strictEqual(at(read), 'Hero,5,G1_2', 'the first look finds both');
    try { fs.readSync = (...a) => { const n = real(...a); bytes += n; return n; };
      at(read); assert.strictEqual(bytes, 0, 'nothing new: nothing is read');
      const add = up('Hero', 6); fs.appendFileSync(f, add); assert.strictEqual(at(read), 'Hero,6,G1_2'); assert.strictEqual(bytes, add.length, 'only the new line is read');
    } finally { fs.readSync = real; }
    const half = zone(9, 'G1_8'); fs.appendFileSync(f, half.slice(0, 60)); assert.strictEqual(at(read), 'Hero,6,G1_2', 'half a line waits'); fs.appendFileSync(f, half.slice(60)); assert.strictEqual(at(read), 'Hero,6,G1_8', 'and counts once it is whole');
    fs.appendFileSync(f, up('Pal', 90)); at(read); fs.appendFileSync(f, L(': Pal has joined the area.')); assert.strictEqual(at(read), 'Hero,6,G1_8', 'a friend’s level isn’t yours, also when they join after');
    fs.appendFileSync(f, up('Pal', 91)); assert.strictEqual(at(read), 'Hero,6,G1_8', 'nor later');
    fs.writeFileSync(f, up('New_One', 2)); assert.strictEqual(at(read), 'New_One,2,', 'a cleared log starts again'); fs.unlinkSync(f); }
  { const { checkHotkey } = require('./server.js'), hk = (key, mods = {}) => () => checkHotkey({ key, ...mods });
    assert.throws(hk('F'), /Add Ctrl or Alt/, 'the letter F alone would fire while typing'); assert.throws(hk('C', { ctrl: true, alt: true }), /Ctrl\+Alt\+C/, "the copy keys can't be the price check key");
    hk('F5')(); hk('F', { ctrl: true })(); hk('D', { ctrl: true, alt: true })();
    // the gear check key sits next to the price check key until you pick one, and is always one the game can live with
    const { gearKey, mineKey, stashKey } = require('./server.js'), next = (key, mods = { alt: true }) => gearKey({ hotkey: checkHotkey({ key, ...mods }) }).key;
    assert.deepStrictEqual(['1', '9', '0', 'D', 'G', 'F5', 'F12'].map(k => next(k)), ['2', '0', '1', 'G', 'H', 'F6', 'F11']);
    for (const key of [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', ...Array.from({ length: 12 }, (_, i) => 'F' + (i + 1))]) for (const mods of [{ alt: true }, { ctrl: true }, { ctrl: true, alt: true }]) {
      let h; try { h = checkHotkey({ key, ...mods }); } catch { continue; } const k = checkHotkey(gearKey({ hotkey: h })); const m = checkHotkey(mineKey({ hotkey: h })); assert(new Set([h.key, k.key, m.key, checkHotkey(stashKey({ hotkey: h })).key]).size === 4, 'four different keys'); }
    { const alt = key => ({ key, ctrl: false, alt: true, shift: false }); assert.strictEqual(mineKey({ hotkey: alt('1') }).key, '3'); assert.strictEqual(gearKey({ hotkey: alt('1'), mineHotkey: alt('2') }).key, '3', 'steps aside for a key you picked'); assert.strictEqual(stashKey({ hotkey: alt('1') }).key, '4'); assert.strictEqual(gearKey({ hotkey: alt('1'), stashHotkey: alt('2') }).key, '3'); assert.strictEqual(stashKey({ hotkey: { key: 'D', ctrl: true, alt: false, shift: false } }).key, 'B'); } }
  for (const bad of ['..\\x.filter', '../x.filter', 'a/b.filter', 'x.exe', 'x.filter.exe', 'x.wav', '']) assert.throws(() => save([{ name: bad, text: 'Show' }]), /bad file/, 'refused: ' + bad);
  assert.throws(() => save([{ name: 'x.filter', base64: 'AAAA' }]), /bad file/, 'text only');
  assert.deepStrictEqual(save([{ name: 'Lootsmith.filter', text: 'Show' }]).written, ['Lootsmith.filter']);
  assert.deepStrictEqual(fs.readdirSync(dir), ['Lootsmith.filter'], 'nothing else written');
  // Your own sounds: only real MP3 or WAV bytes, stored under a safe name, copied next to the filter that uses them
  const { addSound } = require('./server.js'), wav = Buffer.concat([Buffer.from('RIFF\0\0\0\0WAVEfmt '), Buffer.alloc(40)]), mp3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(40)]);
  assert.throws(() => addSound('x.mp3', Buffer.from('OggS' + 'x'.repeat(40))), /MP3 or WAV/, 'an OGG renamed to .mp3 is refused');
  assert.throws(() => addSound('x.wav', Buffer.from('<html>' + 'x'.repeat(40))), /MP3 or WAV/);
  assert.deepStrictEqual(addSound('..\\..\\Church Bell!.WAV', wav), { file: 'my_church_bell.wav' }, 'safe name from any file name');
  assert.deepStrictEqual(addSound('church bell.mp3', mp3), { file: 'my_church_bell.mp3' }, 'same name again replaces it, kind from the bytes');
  assert.deepStrictEqual(save([{ name: 'Mine.filter', text: 'Show\n    CustomAlertSoundOptional "lootsmith_my_church_bell.mp3" 200\n    CustomAlertSoundOptional "lootsmith_my_gone.wav" 200' }]).written, ['Mine.filter', 'lootsmith_my_church_bell.mp3'], 'your sound copied, a missing one skipped');
  assert(fs.readFileSync(require('path').join(dir, 'lootsmith_my_church_bell.mp3')).equals(mp3), 'the bytes you uploaded');
  { const { removeSound } = require('./server.js');
    for (const bad of ['..\\x.mp3', 'my_../x.wav', 'Lootsmith.filter', 'my_x.exe', '']) assert.throws(() => removeSound(bad), /bad sound/, 'delete refused: ' + bad);
    assert.deepStrictEqual(removeSound('my_church_bell.mp3').files, [], 'a deleted sound leaves your list');
    assert(!fs.existsSync(require('path').join(dir, 'lootsmith_my_church_bell.mp3')), 'and its copy next to the filter');
    assert(fs.existsSync(require('path').join(dir, 'Mine.filter')), 'the filter itself stays'); }
  fs.rmSync(require('path').join(process.env.LOOTSMITH_DATA, 'my-sounds'), { recursive: true });
  // Every Currency Exchange item in the price data prices from the text the game copies (Thaumaturgic Flux by level)
  const { marketPrice } = require('./server.js'), raw = (() => { const w = {}; new Function('window', fs.readFileSync('data.js', 'utf8'))(w); return w.LOOT_DB; })();
  for (const c of raw.categories) for (const i of c.items) {
    const lv = (i.name.match(/ \(Level (\d+)\)$/) || [])[1], base = i.name.replace(/ \(Level \d+\)$/, '');
    const text = c.name === 'Lineage Gems' ? ['Item Class: Support Gems', 'Rarity: Gem', base, '--------', 'Level: 1'] : ['Item Class: Stackable Currency', 'Rarity: Currency', base, '--------', 'Stack Size: 3/20', ...(lv ? ['--------', 'Level: ' + lv] : [])];
    const r = marketPrice(PCK.parseItem(text.join('\r\n')), raw);
    assert(r && r.estimate.typical === i.ex, 'exchange price found for ' + i.name);
  }
  fs.rmSync(dir, { recursive: true }); delete process.env.LOOTSMITH_DIR;
}
// Auto Broad: if the second (Broad) search is refused, the first answer is kept instead of an error.
// Fake trade site, no network: reference data built in below, search 1 finds nothing, search 2 fails.
(async () => {
  const real = global.fetch, cached = k => ({ stats: [{"id":"explicit","label":"Explicit","entries":[{"id":"explicit.stat_test1","text":"#% increased Attribute Requirements","type":"explicit"},{"id":"explicit.stat_test2","text":"#% chance for Spell Skills to fire 2 additional Projectiles","type":"explicit"},{"id":"explicit.stat_3299347043","text":"# to maximum Life","type":"explicit"},{"id":"explicit.stat_691932474","text":"# to Accuracy Rating (Local)","type":"explicit"},{"id":"explicit.stat_803737631","text":"# to Accuracy Rating","type":"explicit"},{"id":"explicit.stat_889691035","text":"#% increased Attack Speed per 10 Dexterity","type":"explicit"},{"id":"explicit.stat_1602191394","text":"#% increased Rarity of Items found\nYour other Modifiers to Rarity of Items found do not apply","type":"explicit"},{"id":"explicit.stat_bolt","text":"Loads an additional bolt","type":"explicit"},{"id":"explicit.stat_flaskdur","text":"#% increased Duration (Flask)","type":"explicit"},{"id":"explicit.stat_charmdur","text":"#% increased Duration (Charm)","type":"explicit"},{"id":"explicit.stat_slot","text":"Has # Charm Slot","type":"explicit"},{"id":"explicit.stat_4220027924","text":"#% to Cold Resistance","type":"explicit"},{"id":"explicit.stat_3917489142","text":"#% increased Rarity of Items found","type":"explicit"},{"id":"explicit.stat_3261801346","text":"# to Dexterity","type":"explicit"},{"id":"explicit.stat_378817135","text":"#% to Fire and Chaos Resistances","type":"explicit"},{"id":"explicit.stat_2250533757","text":"#% increased Movement Speed","type":"explicit"},{"id":"explicit.stat_774059442","text":"# to maximum Runic Ward","type":"explicit"},{"id":"explicit.stat_3336230913","text":"# to maximum Runic Ward","type":"explicit"},{"id":"explicit.stat_587431675","text":"#% increased Critical Hit Chance","type":"explicit"},{"id":"explicit.stat_2375316951","text":"#% increased Critical Hit Chance","type":"explicit"},{"id":"explicit.stat_210067635","text":"#% increased Attack Speed (Local)","type":"explicit"},{"id":"explicit.stat_681332047","text":"#% increased Attack Speed","type":"explicit"},{"id":"explicit.stat_1509134228","text":"#% increased Physical Damage","type":"explicit"},{"id":"explicit.stat_4015621042","text":"#% increased Energy Shield","type":"explicit"},{"id":"explicit.stat_2482852589","text":"#% increased maximum Energy Shield","type":"explicit"},{"id":"explicit.stat_2451402625","text":"#% increased Armour and Evasion","type":"explicit"},{"id":"explicit.stat_3321629045","text":"#% increased Armour and Energy Shield","type":"explicit"},{"id":"explicit.stat_1999113824","text":"#% increased Evasion and Energy Shield","type":"explicit"},{"id":"explicit.stat_3523867985","text":"#% increased Armour, Evasion and Energy Shield","type":"explicit"}]},{"id":"fractured","label":"fractured","entries":[{"id":"fractured.stat_1509134228","text":"#% increased Physical Damage","type":"fractured"}]},{"id":"rune","label":"rune","entries":[{"id":"rune.stat_1509134228","text":"#% increased Physical Damage","type":"rune"}]},{"id":"skill","label":"Skill","entries":[{"id":"skill.summon_skeleton_warrior","text":"Grants Skill: Level # Skeletal Warrior Minion","type":"skill"}]},{"id":"sanctum","label":"Sanctum","entries":[{"id":"sanctum.stat_767926824","text":"Zarokh, the Temporal drops Blessed Bonds","type":"sanctum"},{"id":"sanctum.stat_3840591093","text":"Zarokh, the Temporal drops Against the Darkness","type":"sanctum"},{"id":"sanctum.stat_2878762585","text":"#% chance to Avoid Resolve loss from Enemy Hits","type":"sanctum"},{"id":"sanctum.stat_4057192895","text":"Gain # Sacred Water when you complete a Room","type":"sanctum"},{"id":"sanctum.stat_3376488707","text":"#% to all Maximum Resistances","type":"sanctum"},{"id":"sanctum.stat_1307773596","text":"Aureus Coins are converted to Experience upon defeating the Herald of the Scourge","type":"sanctum"},{"id":"sanctum.stat_315260783","text":"Aureus Coins are converted to Relics upon defeating the Herald of the Scourge","type":"sanctum"},{"id":"sanctum.stat_1019656601","text":"Aureus Coins are converted to Tainted Currency upon defeating the Herald of the Scourge","type":"sanctum"},{"id":"sanctum.stat_2149490821","text":"Zarokh, the Temporal deals #% more Damage","type":"sanctum"},{"id":"sanctum.stat_2226900052","text":"Zarokh, the Temporal takes #% more Damage","type":"sanctum"},{"id":"sanctum.stat_1175354969","text":"The Herald of the Scourge drops an additional Invocation","type":"sanctum"},{"id":"sanctum.stat_3878191575","text":"Zarokh, the Temporal drops an additional Barya","type":"sanctum"},{"id":"sanctum.stat_502549687","text":"Duplicates up to # random Offer Reward upon defeating the Herald of the Scourge","type":"sanctum"},{"id":"sanctum.stat_3909654181","text":"Monsters have #% increased Attack, Cast and Movement Speed","type":"sanctum"},{"id":"sanctum.stat_3114474137","text":"Monsters take #% increased Damage","type":"sanctum"},{"id":"sanctum.stat_1890519597","text":"Monsters deal #% increased Damage","type":"sanctum"},{"id":"sanctum.stat_1737465970","text":"#% increased Armour","type":"sanctum"},{"id":"sanctum.stat_3470883829","text":"#% additional Physical Damage Reduction","type":"sanctum"},{"id":"sanctum.stat_2948404493","text":"Hits against you have #% reduced Critical Damage Bonus","type":"sanctum"},{"id":"sanctum.stat_978111083","text":"#% increased Slowing Potency of Debuffs on You","type":"sanctum"},{"id":"sanctum.stat_1016362888","text":"#% increased Armour, Evasion and Energy Shield","type":"sanctum"},{"id":"sanctum.stat_698936647","text":"Your Armour, Evasion and Energy Shield are zero","type":"sanctum"},{"id":"sanctum.stat_1040593638","text":"# metre to Dodge Roll distance","type":"sanctum"},{"id":"sanctum.stat_1707887759","text":"#% increased maximum Energy Shield","type":"sanctum"},{"id":"sanctum.stat_3882471944","text":"#% increased Evasion Rating","type":"sanctum"},{"id":"sanctum.stat_1200789871","text":"#% increased maximum Life","type":"sanctum"},{"id":"sanctum.stat_1416455556","text":"#% increased Movement Speed","type":"sanctum"},{"id":"sanctum.stat_3128852541","text":"#% to All Resistances","type":"sanctum"},{"id":"sanctum.stat_3134588943","text":"#% increased chance to avoid Honour loss from Enemy Melee Hits","type":"sanctum"},{"id":"sanctum.stat_1798691236","text":"#% increased chance to Avoid Resolve Loss from Enemy Projectile Hits","type":"sanctum"},{"id":"sanctum.stat_2284543592","text":"#% chance to Avoid Honour loss from Enemy Hits if you've been Hit Recently","type":"sanctum"},{"id":"sanctum.stat_3226329527","text":"Bosses take #% increased Damage","type":"sanctum"},{"id":"sanctum.stat_2469854926","text":"Zarokh, the Temporal drops Temporalis","type":"sanctum"},{"id":"sanctum.stat_2821715641","text":"Zarokh, the Temporal drops Sekhema's Resolve","type":"sanctum"},{"id":"sanctum.stat_3059754769","text":"Zarokh, the Temporal drops Sandstorm Visage","type":"sanctum"},{"id":"sanctum.stat_2207905451","text":"Bosses deal #% increased Damage","type":"sanctum"},{"id":"sanctum.stat_408585189","text":"Rare Monsters take #% increased Damage","type":"sanctum"},{"id":"sanctum.stat_199414195","text":"Rare Monsters deal #% increased Damage","type":"sanctum"},{"id":"sanctum.stat_729354668","text":"#% increased quantity of Keys dropped by Monsters","type":"sanctum"},{"id":"sanctum.stat_1680962389","text":"#% increased quantity of Relics dropped by Monsters","type":"sanctum"},{"id":"sanctum.stat_1388771661","text":"#% increased Resolve Aegis","type":"sanctum"},{"id":"sanctum.stat_3889616543","text":"Resolve Aegis Recovers #% faster while not losing Resolve","type":"sanctum"},{"id":"sanctum.stat_3621177126","text":"Resolve Mitigation from Enemy Hits is based on #% of Armour","type":"sanctum"},{"id":"sanctum.stat_774484840","text":"#% chance for Resolve Mitigation to be doubled when Hit by an Enemy","type":"sanctum"},{"id":"sanctum.stat_3554921410","text":"Traps deal #% increased Damage","type":"sanctum"},{"id":"sanctum.stat_3170238729","text":"When you gain a Key #% chance to gain another","type":"sanctum"},{"id":"sanctum.stat_3096543632","text":"#% to Maximum Honour Resistance","type":"sanctum"},{"id":"sanctum.stat_1960517795","text":"#% chance to Avoid gaining an Affliction","type":"sanctum"},{"id":"sanctum.stat_2545161750","text":"Cannot restore Honour","type":"sanctum"},{"id":"sanctum.stat_3870327403","text":"#% chance if you were to lose all your Honour to have 1 Honour instead","type":"sanctum"},{"id":"sanctum.stat_2155917449","text":"#% chance for each of your Keys to upgrade on completing a Floor","type":"sanctum"},{"id":"sanctum.stat_2410906123","text":"# Resolve Aegis","type":"sanctum"},{"id":"sanctum.stat_142859883","text":"#% Resolve Mitigation from Enemy Hits","type":"sanctum"},{"id":"sanctum.stat_2363402715","text":"Fountains have #% chance to grant double Sacred Water","type":"sanctum"},{"id":"sanctum.stat_3237367570","text":"Rooms are unknown on the Trial Map","type":"sanctum"},{"id":"sanctum.stat_2287831219","text":"#% to Honour Resistance","type":"sanctum"},{"id":"sanctum.stat_1583320325","text":"#% increased Honour restored","type":"sanctum"},{"id":"sanctum.stat_2150725270","text":"Damage taken cannot be Absorbed","type":"sanctum"},{"id":"sanctum.stat_386901949","text":"An additional Room is revealed on the Trial Map","type":"sanctum"},{"id":"sanctum.stat_3970123360","text":"#% increased maximum Honour","type":"sanctum"},{"id":"sanctum.stat_4191312223","text":"Maximum Honour is 1","type":"sanctum"},{"id":"sanctum.stat_290775436","text":"The Merchant has an additional Choice","type":"sanctum"},{"id":"sanctum.stat_3096446459","text":"#% increased Merchant Prices","type":"sanctum"},{"id":"sanctum.stat_231205265","text":"Monsters have #% chance to drop double Sacred Water","type":"sanctum"},{"id":"sanctum.stat_2283325632","text":"Cannot have Boons","type":"sanctum"},{"id":"sanctum.stat_3865020351","text":"Restore # Honour on killing a Boss","type":"sanctum"},{"id":"sanctum.stat_2492340460","text":"Restore # Honour on venerating a Maraketh Shrine","type":"sanctum"},{"id":"sanctum.stat_521869848","text":"Restore # Honour on picking up a Key","type":"sanctum"},{"id":"sanctum.stat_2114314842","text":"Restore # Honour on room completion","type":"sanctum"},{"id":"sanctum.stat_2393318075","text":"Gain # Sacred Water at the start of the Trial","type":"sanctum"},{"id":"sanctum.stat_1512067281","text":"Cannot be used with Trials below level #","type":"sanctum"},{"id":"sanctum.stat_3182333322","text":"This item is destroyed when applied to a Trial","type":"sanctum"},{"id":"sanctum.sanctum_effect_1","text":"Has Assassin's Blade","type":"sanctum"}]},{"id":"implicit","label":"Implicit","entries":[{"id":"implicit.stat_3917489142","text":"#% increased Rarity of Items found","type":"implicit"},{"id":"implicit.stat_4220027924","text":"#% to Cold Resistance","type":"implicit"},{"id":"implicit.stat_3299347043","text":"# to maximum Life","type":"implicit"},{"id":"implicit.stat_3261801346","text":"# to Dexterity","type":"implicit"}]},{"id":"fractured","label":"Fractured","entries":[{"id":"fractured.stat_3917489142","text":"#% increased Rarity of Items found","type":"fractured"},{"id":"fractured.stat_3261801346","text":"# to Dexterity","type":"fractured"},{"id":"fractured.stat_3299347043","text":"# to maximum Life","type":"fractured"},{"id":"fractured.stat_4220027924","text":"#% to Cold Resistance","type":"fractured"}]},{"id":"crafted","label":"Crafted","entries":[{"id":"crafted.stat_3917489142","text":"#% increased Rarity of Items found","type":"crafted"},{"id":"crafted.stat_4220027924","text":"#% to Cold Resistance","type":"crafted"},{"id":"crafted.stat_3299347043","text":"# to maximum Life","type":"crafted"},{"id":"crafted.stat_3261801346","text":"# to Dexterity","type":"crafted"}]},{"id":"enchant","label":"Enchant","entries":[{"id":"enchant.stat_3261801346","text":"# to Dexterity","type":"enchant"},{"id":"enchant.stat_4220027924","text":"#% to Cold Resistance","type":"enchant"},{"id":"enchant.stat_3299347043","text":"# to maximum Life","type":"enchant"},{"id":"enchant.stat_3917489142","text":"#% increased Rarity of Items found","type":"enchant"}]},{"id":"rune","label":"Augment","entries":[{"id":"rune.stat_4220027924","text":"#% to Cold Resistance","type":"augment"},{"id":"rune.stat_3299347043","text":"# to maximum Life","type":"augment"},{"id":"rune.stat_3261801346","text":"# to Dexterity","type":"augment"},{"id":"rune.stat_3917489142","text":"#% increased Rarity of Items found","type":"augment"}]},{"id":"desecrated","label":"Desecrated","entries":[{"id":"desecrated.stat_3299347043","text":"# to maximum Life","type":"desecrated"},{"id":"desecrated.stat_4220027924","text":"#% to Cold Resistance","type":"desecrated"},{"id":"desecrated.stat_3917489142","text":"#% increased Rarity of Items found","type":"desecrated"},{"id":"desecrated.stat_3261801346","text":"# to Dexterity","type":"desecrated"}]}], items: [{ entries: [{ type: 'Crude Bow' }, { type: 'Ruby Charm' }] }, { id: 'gem', entries: [{ type: 'Convalescence' }] }, { id: 'sanctum', entries: [{ type: 'Vase Relic' }] }, {"id":"accessory","label":"Accessories","entries":[{"type":"Ruby Ring"}]}] })[k] || []; // just what the test ring needs, so the test runs without a cache
  const GEAR = {"explicit.stat_986397080":"#% reduced Ignite Duration on you","explicit.stat_1874553720":"#% reduced Chill Duration on you","explicit.stat_388617051":"#% increased Charges per use","explicit.stat_3695891184":"Gain # Life per enemy killed","explicit.stat_53045048":"# to Evasion Rating (Local)","explicit.stat_2144192055":"# to Evasion Rating","explicit.stat_1589917703":"Minions deal #% increased Damage","explicit.stat_983749596":"#% increased maximum Life","explicit.stat_2886964002":"#% more Spell Damage","explicit.stat_586295982":"#% more Spell Damage","explicit.stat_3217704906":"#% more Spell Damage","explicit.stat_885925163":"Copy a random Modifier from each enemy in your Presence when\nyou Shapeshift to an Animal form\nModifiers gained this way are lost after # seconds or when you next Shapeshift","explicit.stat_264262054|8":"Legacy of Quicksilver","explicit.stat_264262054|4":"Legacy of Diamond","explicit.stat_4101445926":"#% increased Mana Cost Efficiency","explicit.stat_2480151124":"Equipment has no Attribute Requirements","explicit.stat_4245256219":"Skill Gems have no Attribute Requirements","rune.stat_2246411426":"Bonded: #% increased maximum Life","rune.stat_983749596":"#% increased maximum Life","rune.stat_53045048":"# to Evasion Rating (Local)","enchant.stat_3695891184":"Gain # Life per enemy killed","desecrated.stat_1104825894":"#% faster Curse Activation","explicit.stat_3885634897":"#% chance to Poison on Hit with this weapon","explicit.stat_1633735772":"#% less maximum Life","explicit.forgemarked|2":"Greater Forgemark (Weapons)","explicit.forgemarked|5":"Greater Forgemark (Armour)"};
  const JEWEL = {"explicit.stat_1604736568":"Recover #% of maximum Mana on Kill (Jewel)","explicit.stat_1030153674":"Recover #% of maximum Mana on Kill","explicit.stat_2801937280":"Blood Magic","explicit.stat_3642528642|7":"Only affects Passives in Very Large Ring","explicit.stat_3642528642|4":"Only affects Passives in Medium Ring","explicit.stat_3642528642|3":"Only affects Passives in Medium-Small Ring","explicit.stat_3642528642|2":"Only affects Passives in Small Ring","explicit.stat_3642528642|1":"Only affects Passives in Very Small Ring","explicit.stat_3642528642|6":"Only affects Passives in Large Ring","explicit.stat_3642528642|5":"Only affects Passives in Medium-Large Ring","explicit.stat_3642528642|8":"Only affects Passives in Massive Ring","explicit.stat_3418580811|23":"Remembrancing # songworthy deeds by the line of Olroth\nPassives in radius are Conquered by the Kalguur","explicit.stat_3418580811|22":"Remembrancing # songworthy deeds by the line of Medved\nPassives in radius are Conquered by the Kalguur","explicit.stat_3418580811|21":"Remembrancing # songworthy deeds by the line of Vorana\nPassives in radius are Conquered by the Kalguur","explicit.stat_3182714256":"# Prefix Modifier allowed","explicit.stat_2422708892|18684":"Passives in Radius of Avatar of Fire can be Allocated\nwithout being connected to your tree","explicit.stat_718638445":"# Suffix Modifier allowed","explicit.stat_2422708892|33979":"Passives in Radius of Conduit can be Allocated\nwithout being connected to your tree","explicit.stat_3418580811|27":"Glorifying the defilement of # souls in tribute to Tecrod\nPassives in radius are Conquered by the Abyssals\nDesecration makes this item unstable","explicit.stat_3418580811|28":"Glorifying the defilement of # souls in tribute to Ulaman\nPassives in radius are Conquered by the Abyssals\nDesecration makes this item unstable","explicit.stat_3418580811|25":"Glorifying the defilement of # souls in tribute to Kulemak\nPassives in radius are Conquered by the Abyssals\nDesecration makes this item unstable","explicit.stat_3418580811|26":"Glorifying the defilement of # souls in tribute to Kurgal\nPassives in radius are Conquered by the Abyssals\nDesecration makes this item unstable","explicit.stat_3418580811|24":"Glorifying the defilement of # souls in tribute to Amanamu\nPassives in radius are Conquered by the Abyssals\nDesecration makes this item unstable","explicit.stat_1633735772":"#% less maximum Life","explicit.stat_3045154261":"#% less maximum Mana","explicit.stat_1867001943|2":"Grants Lesser Glacial Affinity","explicit.stat_1867001943|1":"Grants Lesser Molten Affinity","explicit.stat_2541588780|2":"Grants Greater Glacial Affinity","explicit.stat_2541588780|1":"Grants Greater Molten Affinity","explicit.stat_3850797892|2":"Grants Moderate Scorching Affinity","explicit.stat_3850797892|1":"Grants Moderate Molten Affinity","explicit.stat_1034611536":"Notable Passive Skills in Radius also grant Charms gain # charge per Second","explicit.stat_3831171903|12":"Necromantic Talisman","explicit.stat_3831171903|37":"Trarthan Rebellion Technique","explicit.stat_3831171903|5":"Blood Magic","explicit.stat_2954116742|50562":"Allocates Barbaric Strength","explicit.stat_2954116742|7809":"Allocates Wild Storm","explicit.stat_2954116742|45177":"Allocates Strike True","explicit.stat_2954116742|19183":"Allocates Strike True","enchant.stat_4080418644":"# to Strength","enchant.stat_328541901":"# to Intelligence","enchant.stat_3372524247":"#% to Fire Resistance","enchant.stat_1671376347":"#% to Lightning Resistance","enchant.stat_2923486259":"#% to Chaos Resistance","enchant.stat_3429557654":"Immune to Maim","enchant.stat_721014846":"You cannot be Hindered","enchant.stat_1436284579":"Cannot be Blinded","enchant.stat_1658498488":"Corrupted Blood cannot be inflicted on you","enchant.stat_2954116742|50562":"Allocates Barbaric Strength","enchant.stat_2954116742|7809":"Allocates Wild Storm","enchant.stat_2954116742|45177":"Allocates Strike True","enchant.stat_2954116742|19183":"Allocates Strike True","enchant.stat_2954116742|1155":"Allocates Devastation","desecrated.stat_924253255":"#% increased Slowing Potency of Debuffs on You","desecrated.stat_3015669065":"Gain #% of Damage as Extra Fire Damage","desecrated.stat_789117908":"#% increased Mana Regeneration Rate","desecrated.stat_1004011302":"#% increased Cooldown Recovery Rate"}; // what the unique jewels below need of the trade site's list
  const jewels = l => { for (const [id, text] of Object.entries({ ...JEWEL, ...GEAR })) { const type = id.split('.')[0]; l.find(g => g.id === type)?.entries.push({ id, text, type }); } return l; };
  let searches = 0; const asked = [];
  global.fetch = async (url, o) => {
    const u = String(url), data = u.match(/\/data\/(\w+)/);
    if (data) return new Response(JSON.stringify({ result: data[1] === 'leagues' ? [{ id: 'Test League', realm: 'poe2' }] : jewels(cached(data[1])) }));
    if (u.includes('/search/')) { asked.push(JSON.parse(o.body).query); if (++searches === 2) throw new Error('refused'); return new Response(JSON.stringify({ id: 'q', total: 0, result: [] })); }
    throw new Error('unexpected ' + u);
  };
  try {
    // Swap modifiers: a listed trade stat replaces the line (no value, so no minimum); unknown ids are ignored
    { const sw = { mods: [{ text: '+30% to Fire Resistance', type: 'explicit', id: 'x', value: 30 }, { text: '+5 to Strength', type: 'explicit', id: 'y', value: 5 }] };
      const ids = (await PCK.statList('explicit')).map(e => e.id); assert(ids.length, 'explicit stat list loads');
    const txt = async (...a) => (await PCK.statList(...a)).map(e => e.text);
    assert((await txt('explicit', 'Sapphire Ring', 'P')).includes('# to maximum Life') && !(await txt('explicit', 'Sapphire Ring', 'P')).includes('#% to Cold Resistance'), 'ring prefixes: life, not cold resistance');
    assert((await txt('explicit', 'Sapphire Ring', 'S')).includes('#% to Cold Resistance') && !(await txt('explicit', 'Sapphire Ring', 'S')).includes('# to maximum Life'), 'ring suffixes: cold resistance, not life');
    assert((await txt('explicit', 'No Such Base', 'P')).length === ids.length, 'unknown base: the full list');
      await PCK.swapMods(sw, { 0: ids[0], 1: 'explicit.stat_nope' });
      assert(sw.mods[0].id === ids[0] && sw.mods[0].swapped && sw.mods[0].value == null && sw.mods[1].id === 'y', 'swap uses listed ids only');
      assert(!('value' in (PCK.buildQuery(sw, [0]).query.stats[0].filters[0] || {})), 'swapped line searched without a minimum');
    { const five = { mods: 'abcde'.split('').map((x, i) => ({ text: x, type: 'explicit', id: x, value: 50, ...(i ? {} : { swapped: true, value: null }) })) }, s = PCK.buildQuery(five, [0, 1, 2, 3, 4], false, 0.8, { 0: 26, 1: 45 }, 1).query.stats; // Broad: only lines you didn't ask for by hand may be missing
      assert.deepStrictEqual([s[0].filters.map(f => [f.id, f.value.min]), s[1].value.min, s[1].filters.map(f => f.id)], [[['a', 26], ['b', 45]], 2, ['c', 'd', 'e']], 'Broad never drops a swapped line or a number set by hand'); }
    assert.deepStrictEqual(PCK.buildQuery(sw, [0], false, 0.9, { 0: 20 }, 0, { 0: 40 }).query.stats[0].filters[0].value, { min: 20, max: 40 }, 'numbers typed for a swapped line are searched');
    // totals leave out a swapped line, and every other line keeps its position
    const ring = async swaps => { const r = PCK.parseItem('Item Class: Rings\nRarity: Rare\nDoom Loop\nSapphire Ring\n--------\nItem Level: 70\n--------\n{ Prefix Modifier "Hale" (Tier: 3) — Life }\n+52 to maximum Life\n{ Suffix Modifier "of Ice" (Tier: 2) — Cold }\n+30% to Cold Resistance'); await PCK.matchMods(r); const n = r.mods.length; await PCK.swapMods(r, swaps); assert.strictEqual(r.mods.length, n, 'swapping moves no line'); return r; };
    const dex = (await PCK.statList('explicit')).find(e => e.text === '# to Dexterity').id, plain = await ring({}), swapped = await ring({ 1: dex });
    { const r = PCK.parseItem('Item Class: Rings\nRarity: Rare\nA\nRuby Ring\n--------\nItem Level: 70\n--------\n+17% to Fire and Chaos Resistances\n+10% to Cold Resistance'); await PCK.matchMods(r); assert.deepStrictEqual(r.mods.filter(m => m.pseudo).map(m => m.value), [27, 17], 'one line that gives two resistances counts in both totals'); }
    { const r = PCK.parseItem('Item Class: Relics\nRarity: Magic\nUrn Relic\n--------\nItem Level: 70\n--------\n4% increased Movement Speed\n+5% to Honour Resistance'); await PCK.matchMods(r); const q = PCK.buildQuery(r).query; assert(r.mods.slice(0, 2).every(m => /^sanctum\./.test(m.id)) && q.filters.type_filters.filters.category.option === 'sanctum.relic' && q.stats[0].filters.length === 2, 'relics are searched by their own stats'); }
    // Relics: the Swap list holds what that relic can roll and nothing else; "reduced" lines are searched as the trade site has them; every line is known, in each language
    { const of = async (base, l) => { const r = PCK.parseItem(`Item Class: Relics\nRarity: Magic\n${base}\n--------\nItem Level: 80\n--------\n${l}\n--------\nPlace this item on the Relic Altar at the start of the Trial of the Sekhemas`); await PCK.resolveBase(r); await PCK.matchMods(r); return r; };
      for (const [base, p, s] of [['Urn Relic', 7, 8], ['Seal Relic', 7, 8], ['Amphora Relic', 7, 5], ['Tapestry Relic', 7, 5], ['Vase Relic', 6, 6], ['Coffer Relic', 6, 6], ['Incense Relic', 6, 6]]) { const l = [await PCK.statList('sanctum', base, 'P'), await PCK.statList('sanctum', base, 'S')];
        assert.deepStrictEqual(l.map(x => x.length), [p, s], base + ': every modifier is on the trade site'); assert(l.flat().every(e => /^sanctum\.stat_/.test(e.id)), 'no boons or afflictions'); }
      const v = await of('Chronomancy Vase Relic of Convalescence', 'Monsters take 12% increased Damage\n3 additional Rooms are revealed on the Trial Map'); assert.deepStrictEqual([v.base, v.mods.filter(m => m.type !== 'item').map(m => [!!m.id, m.value])], ['Vase Relic', [[true, 12], [true, 3]]], 'a gem\'s name in a relic\'s name, several rooms, and no line for the help text');
      assert((await of('Seal Relic', '+0.6 metres to Dodge Roll distance')).mods[0].id, 'metres');
      await PCK.swapMods(v, { 0: (await PCK.statList('sanctum', 'Vase Relic', 'P')).find(e => /deal/.test(e.text)).id }); assert.deepStrictEqual([v.mods[0].text, PCK.buildQuery(v, [0], false, 0.9, { 0: 8 }, 0, { 0: 10 }).query.stats[0].filters[0].value, PCK.buildQuery(v, [0]).query.stats[0].filters[0].value], ['Monsters deal #% reduced Damage', { min: -10, max: -8 }, undefined], '8 to 10% reduced'); assert.deepStrictEqual(PCK.buildQuery(v, [0], false, 0.9, {}, 0, { 0: -8 }).query.stats[0].filters[0].value, { max: -8 }, 'typed with its minus');
      for (const t of ['Класс предмета: Реликвии\nРедкость: Волшебный\nВаза\n--------\nУровень предмета: 80\n--------\nМонстры наносят уменьшенный на 8% урон\n--------\nРазместите этот предмет на алтаре реликвий перед началом Испытания Сехем', 'Clase de objeto: Reliquias\nRareza: Mágico\nReliquia de vasija\n--------\nNivel de objeto: 80\n--------\nLos monstruos infligen el daño reducido un 8%\n--------\nColoca este objeto en el Altar de reliquias que se encuentra en la entrada de la Prueba de las sekhemas']) {
        const r = PCK.parseItem(t); await PCK.resolveBase(r); await PCK.matchMods(r); assert.deepStrictEqual([r.base, r.mods.filter(m => m.type !== 'item').map(m => [m.id, m.value])], ['Vase Relic', [['sanctum.stat_1890519597', -8]]], 'a relic from the Russian and Spanish game'); } }
    // The game's other wordings of a stat, from the shipped list; and how that list is made
    { const of = async (cls, l) => { const r = PCK.parseItem(`Item Class: ${cls}\nRarity: Rare\nA\nB\n--------\nItem Level: 80\n--------\n${l}`); await PCK.matchMods(r); return r.mods.filter(m => /^explicit/.test(m.id)).map(m => [m.id, m.value]); };
      assert.deepStrictEqual(await of('Bows', 'Always Poison on Hit with this weapon\n12% more maximum Life\nGreater Forgemark'), [['explicit.stat_3885634897', 100], ['explicit.stat_1633735772', -12], ['explicit.forgemarked|2', null]]);
      { const l = PCK.parseItem('Item Class: Gloves\nRarity: Unique\nA\nB\n--------\nItem Level: 81\n--------\n{ Unique Modifier — Damage }\nHas +10(8) to +14(12) Physical damage, +4(3) to +5(4) per Boss\'s Face Broken\n42(30-50)% increased Stun Buildup').mods.map(m => m.text); assert.deepStrictEqual(l, ["Has +10 to +14 Physical damage, +4 to +5 per Boss's Face Broken", '42% increased Stun Buildup'], 'a unique whose numbers were changed shows the old ones too'); }
      assert.deepStrictEqual(await of('Boots', 'Greater Forgemark'), [['explicit.forgemarked|5', null]]);
      const v = (string, min, max, h = []) => ({ string, condition: [{ min, max }], index_handlers: [h] }), t = text => [{ id: 'explicit.stat_1', text }];
      assert.deepStrictEqual(require('./tools/build-mod-pools.js').wordings([{ trade_stats: t('#% chance to [Daze]'.replace(/[[\]]/g, '')), English: [v('{0}% chance to [Daze]', 1, 99), v('Always [Daze|Dazes]', 100)] }, { trade_stats: t('#% less Luck'), English: [v('{0}% more Luck', 1), v('{0}% less Luck', null, -1, ['negate'])] }, { trade_stats: t('Is Lucky'), English: [v('Is Lucky', 1, 1), v('Is Lucky {0} times', 2)] }, { English: [v('Not listed', 1)] }]),
        { 'alway daze': [['stat_1'], 0, 100], '#% more luck': [['stat_1'], -1], 'is lucky # time': [['stat_1'], 0, null] }); }
    // more lines than one search takes: the key press leaves some out and says which, your own ticks give a message and no search
    { const text = 'Item Class: Rings\nRarity: Rare\nFull Loop\nRuby Ring\n--------\nRequires: Level 60\n--------\nItem Level: 80\n--------\n15% reduced Ignite Duration on you\n15% reduced Chill Duration on you\n+12 to Dexterity\n14% increased Rarity of Items found\nGain 20 Life per enemy killed\nMinions deal 20% increased Damage\n20% increased Critical Hit Chance\n+40 to Accuracy Rating', a = await PCK.check({ text, quick: true }), real = global.fetch; let sent = 0; global.fetch = async () => { sent++; throw new Error('nothing may be sent'); };
      assert.deepStrictEqual([a.left.includes('Requires level 60'), a.left.length > 0, PCK.weight(PCK.buildQuery(a.item, a.picked)) <= PCK.LIMIT, a.picked.some(i => a.left.includes(a.item.mods[i].text))], [true, true, true, false]);
      const every = a.item.mods.map((m, i) => i).filter(i => a.item.mods[i].id);
      await assert.rejects(PCK.check({ text, picked: every }), /^Error: Too many lines for one search\. Untick \d+, then press Search\.$/); await assert.rejects(PCK.check({ text, picked: every, broad: true }), /or choose Close/); global.fetch = real; assert.strictEqual(sent, 0, 'nothing sent');
      // the optional login: bigger searches go out, the trade site's refusal sets the size, and a login it no longer takes is dropped
      const got = [], ended = []; let answer = () => Response.json({ id: 'q', result: [], total: 0 }, { headers: { 'x-rate-limit-account': '9:10:60', 'x-rate-limit-account-state': '1:10:0' } });
      const login = { fetch: async (u, o) => { got.push(PCK.weight(JSON.parse(o.body))); return answer(); }, ended: () => { ended.push(1); PCK.useLogin(null); } }; global.fetch = async () => { throw new Error('went without the login'); };
      PCK.useLogin(login); await PCK.check({ text, picked: every }); assert(got[0] > PCK.LIMIT && PCK.sent().login && PCK.sent().size === got[0], 'a big search is sent with the login');
      PCK.useLogin(login); answer = () => Response.json({ error: { message: 'Query is too complex' } }, { status: 400 }); await assert.rejects(PCK.check({ text, picked: every, trade: { listed: '3days' } }), /too many lines/); await assert.rejects(PCK.check({ text, picked: every, trade: { listed: '3days' } }), /^Error: Too many lines for one search/); assert.strictEqual(got.length, 2, 'refused once: not sent again');
      PCK.useLogin(login); answer = () => Response.json({ error: { message: 'Unauthorized' } }, { status: 401 }); await assert.rejects(PCK.check({ text, picked: every, trade: { listed: '3days' } }), /no longer accepts your login/); assert.strictEqual(ended.length, 1);
      await assert.rejects(PCK.check({ text, picked: every, trade: { listed: '3days' } }), /^Error: Too many lines for one search/, 'without it the old limit is back'); global.fetch = real; }
    // a line inside a total or the DPS knows which one, so the panel can show it as counted
    { const r = PCK.parseItem('Item Class: Rings\nRarity: Rare\nA\nRuby Ring\n--------\nItem Level: 80\n--------\n+30 to maximum Life\n+20% to Fire and Chaos Resistances\n+9 to Strength'); await PCK.matchMods(r);
      assert.deepStrictEqual(r.mods.slice(0, 3).map(m => m.via), [['pseudo.pseudo_total_life'], ['pseudo.pseudo_total_elemental_resistance', 'pseudo.pseudo_total_chaos_resistance'], undefined]);
      assert(r.mods.every(m => (m.via || []).every(id => r.mods.some(t => t.id === id))), 'every total it names is a line of its own'); }
    // Unique jewels: their random lines are known, searched from the start and swapped only for what that jewel can have
    { const of = async (name, base, l, rarity = 'Unique') => { const r = PCK.parseItem(`Item Class: Jewels\nRarity: ${rarity}\n${name}\n${base}\n--------\nItem Level: 80\n--------\n${l}\n--------\nA story in words\nwithout a number.\n--------\nPlace into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.\n--------\nCorrupted`); await PCK.matchMods(r); return r; };
      const mods = r => r.mods.filter(m => m.type !== 'item'), ids = r => mods(r).map(m => m.id), start = (r, ...a) => PCK.buildQuery(r, PCK.autoPick(r), false, ...a).query.stats, swap = async (r, n = 0) => (await PCK.statList(r.mods[n].type === 'desecrated' || r.mods[n].type === 'enchant' ? r.mods[n].type : 'explicit', r.base, r.mods[n].affix, r.name, r.mods[n].id)).map(e => e.id);
      const undying = '{ Unique Modifier }\nHistoric — Unscalable Value\nGlorifying the defilement of 15979(79-30977) souls in tribute to Kurgal(Amanamu-Ulaman)\nPassives in radius are Conquered by the Abyssals';
      for (const t of [undying, undying + '\nDesecration makes this item unstable']) { const r = await of('Undying Hate', 'Timeless Jewel', t); assert.deepStrictEqual(start(r)[0].filters, [{ id: 'explicit.stat_3418580811|26', value: { min: 15979, max: 15979 } }], 'exactly that number');
        { const k = r.mods.findIndex(m => m.seed), v = (f, mins, maxes) => PCK.buildQuery(r, [k], false, f, mins, 0, maxes).query.stats[0].filters[0].value; assert.deepStrictEqual([v(0.9, {}, { [k]: 9000 }), v(0.9, { [k]: 100 }, { [k]: 9000 }), v(0.8, {}, {})], [{ max: 9000 }, { min: 100, max: 9000 }, undefined], 'only a highest number typed: any up to it'); }
        assert.deepStrictEqual(start(r, 0.8)[0].filters, [{ id: 'explicit.stat_3418580811|26' }], 'Broad: any number');
        const k = r.mods.findIndex(m => m.seed); assert.deepStrictEqual((await swap(r, k)).map(x => x.split('|')[1]).sort(), ['24', '25', '26', '27', '28']); }
      const mega = await of('Megalomaniac', 'Diamond', 'Allocates Barbaric Strength\nAllocates Strike True\nAllocates Wild Storm'), al = 'enchant.stat_2954116742|'; assert.deepStrictEqual(start(mega), [{ type: 'and', filters: [{ id: al + 50562 }, { id: al + 7809 }] }, { type: 'count', value: { min: 1 }, filters: [{ id: al + 45177 }, { id: al + 19183 }] }], 'notables are enchants there, and two are called Strike True'); assert.deepStrictEqual([start(mega, 0.8, {}, 2)[0].value.min, (await swap(mega)).length], [1, 3], 'Broad: one of the notables; no notable that only anointing gives');
      { const r = PCK.parseItem('Item Class: Jewels\nRarity: Unique\nDiamond\n--------\nItem Level: 80\n--------\nAllocates Barbaric Strength (enchant)\nAllocates Wild Storm (enchant)\n--------\nUnidentified'); await PCK.matchMods(r); const q = PCK.buildQuery(r, PCK.autoPick(r)).query; assert.deepStrictEqual([q.name, q.stats[0].filters.length], ['Megalomaniac', 2], 'unidentified, it shows its notables but no name'); }
      const flesh = await of('Flesh Crucible', 'Diamond', '15% less maximum Mana\nBlood Magic'); assert.deepStrictEqual(start(flesh)[0].filters, [{ id: 'explicit.stat_3831171903|5' }], 'the jewel’s own Blood Magic'); assert.deepStrictEqual(PCK.buildQuery(flesh, [0]).query.stats[0].filters[0].value, { max: 17 }, 'a drawback this good or better'); assert.deepStrictEqual([(await swap(flesh)).length, (await swap(flesh, 1)).length], [2, 3]);
      const heart = await of('Heart of the Well', 'Diamond', '{ Suffix Modifier "x" (Tier: 1) }\n7% reduced Slowing Potency of Debuffs on You (desecrated)\n{ Prefix Modifier "y" (Tier: 1) }\nGain 12% of Damage as Extra Fire Damage (desecrated)'); assert.deepStrictEqual([ids(heart), start(heart)[0].filters.length], [[heart.mods[0].id, 'desecrated.stat_3015669065'], 2]); assert((await swap(heart, 1)).includes('desecrated.stat_3015669065') && !(await swap(heart)).includes('desecrated.stat_3015669065'), 'prefixes for a prefix');
      assert.strictEqual(ids(await of('Heart of the Well', 'Diamond', 'Gain 12% of Damage as Extra Fire Damage (desecrated)')).length, 1, 'its story is no modifier');
      const ring = await of('Controlled Metamorphosis', 'Diamond', '{ Unique Modifier }\nOnly affects Passives in Medium Ring(Very Small-Massive)'); assert.deepStrictEqual([ids(ring), (await swap(ring)).length], [['explicit.stat_3642528642|4'], 8]);
      const pale = await of("Pale Sovereign's Demand", 'Diamond', 'Grants Lesser Molten Affinity\nGrants Moderate Molten Affinity'); assert.strictEqual(ids(pale).length, 2);
      const l = { card: { groups: [[{ text: 'Glorifying the defilement of 5 souls in tribute to Kurgal\nPassives in radius are Conquered by the Abyssals\nDesecration makes this item unstable', kind: 'explicit' }]] } }, hate = await of('Undying Hate', 'Timeless Jewel', undying); assert.deepStrictEqual(PCK.parts(l, PCK.scored(hate, PCK.autoPick(hate))), [0.5], 'the same name with another number');
      const cult = await PCK.statList('explicit', 'Condemned Talisman', undefined, "Zalatl's Ire", 'explicit.stat_1629698196'); assert.deepStrictEqual(cult.map(e => e.id), cult.map(e => e.id).filter(i => /_(1629698196|3278136794|1011772129|1373370443|3602667353)$/.test(i)), 'a cultivated line is swapped only for what cultivating gives');
      // ordinary jewels: corruption, desecrated and Liquid Emotion lines in the Swap list, and nothing for other items
      const e = await PCK.statList('enchant', 'Ruby'); assert(e.length === 11 && !e.some(x => x.id === 'enchant.stat_3299347043'), 'what corrupting a jewel can add');
      assert.deepStrictEqual((await PCK.statList('explicit', 'Ruby')).filter(x => /Modifier allowed/.test(x.text)).length, 2, 'Liquid Emotions'); assert.deepStrictEqual((await PCK.statList('explicit', 'Sapphire', 'S')).filter(x => /Mana on Kill/.test(x.text)).map(x => x.id), ['explicit.stat_1604736568'], 'the jewel’s own'); assert.strictEqual((await of('A', 'Time-Lost Ruby', 'Notable Passive Skills in Radius also grant Charms gain 0.1 charges per Second', 'Rare')).mods[0].value, 0.1);
      const es = PCK.parseItem('Clase de objeto: Joyas\nRareza: Raro\nA\nRubí\n--------\nNivel de objeto: 80\n--------\nColócala en un engarce de joya del Árbol de habilidades pasivas. Haz clic derecho para retirarla del engarce.'); assert.strictEqual(es.mods.length, 0, 'the Spanish help line'); }
    // an item you can't use yet has its name in the next part: its base's modifiers are looked up all the same
    { const T = require('./lang/item.js'), asked = []; for (const cannot of ['', 'No puedes usar este objeto. Sus estadísticas se ignorarán\n--------\n']) T.toEnglish(`Clase de objeto: Frascos de vida\nRareza: Normal\n${cannot}Frasco de vida menor\n--------\nNivel de objeto: 80`, () => true, b => { asked.push(b); return []; }); assert(asked.length === 2 && asked[0] === asked[1] && /Life Flask/.test(asked[0]), asked.join()); }
    { const T = require('./lang/item.js'), es = T.toEnglish('Clase de objeto: Frascos de vida\nRareza: Mágico\nFrasco de vida menor\n--------\nNivel de objeto: 80\n--------\nCargas ganadas aumentadas un 30%', () => true); assert(/30% increased Charges gained/.test(es), 'a flask’s modifier about charges is kept: ' + es); }
    { // gear: every line finds its own stat, and Swap offers what that base can have
      const read = async (cls, rarity, name, base, body) => { const r = PCK.parseItem(`Item Class: ${cls}\nRarity: ${rarity}\n${name}\n${base}\n--------\nItem Level: 80\n--------\n${body}`); await PCK.matchMods(r); return r; }, mods = r => r.mods.filter(m => m.type !== 'item' && m.id && !/^(pseudo|equipment)/.test(m.id));
      const wand = await read('Wands', 'Rare', 'A', 'Withered Wand', '30% more Spell Damage'), at = wand.mods.findIndex(m => /Spell Damage/.test(m.text)), q = PCK.buildQuery(wand, [at]).query.stats;
      assert.deepStrictEqual(q.at(-1).filters.map(f => [f.id, f.value]).sort(), ['2886964002', '3217704906', '586295982'].map(n => ['explicit.stat_' + n, { min: 27 }]), 'one stat for wands, one for staves, one for foci: any of them, each with the number');
      assert.deepStrictEqual([mods(await read('Spears', 'Rare', 'A', 'Hardwood Spear', '+100 to Evasion Rating'))[0].id, mods(await read('Gloves', 'Rare', 'A', 'Suede Bracers', '+100 to Evasion Rating'))[0].id], ['explicit.stat_2144192055', 'explicit.stat_53045048'], 'a weapon has no evasion of its own');
      const lose = mods(await read('Rings', 'Rare', 'A', 'Gold Ring', 'Lose 10 Life per enemy killed'))[0]; assert.deepStrictEqual([lose.id, lose.value], ['explicit.stat_3695891184', -10], 'lose is a negative gain');
      assert.deepStrictEqual(mods(await read('Talismans', 'Unique', 'The Flesh Poppet', 'Rending Talisman', 'Copy a random Modifier from each enemy in your Presence when\nyou Shapeshift to an Animal form\nModifiers gained this way are lost after 30 seconds or when you next Shapeshift')).map(m => [m.id, m.value]), [['explicit.stat_885925163', 30]], 'three lines, one modifier');
      assert.deepStrictEqual(mods(await read('Body Armours', 'Rare', 'A', 'Rusted Cuirass', 'Bonded: 5% increased maximum Life (rune)')).map(m => m.id), ['rune.stat_2246411426'], 'what a Shaman gets from a rune');
      const list = async (...a) => (await PCK.statList(...a)).map(e => e.id), augs = { X: [['Body Armours', ['5% increased maximum Life'], ['5% increased maximum Life']], ['Boots', ['+20 to Evasion Rating']]] };
      const ring = await list('explicit', 'Gold Ring', 'P'); assert(ring.includes('explicit.stat_1589917703') && !(await list('explicit', 'Gold Ring', 'S')).includes('explicit.stat_1589917703'), 'what unlocking adds, on its own side');
      assert.strictEqual((await PCK.statList('explicit', 'Withered Wand', 'P')).find(e => e.text === '#% more Spell Damage').alt.length, 2, 'one entry for the three');
      // "reduced" in the trade site's own wording keeps its number: only a line listed the other way round ("increased") turns it into a minus
      for (const [type, line, want] of [['rune', '30% reduced Ignite Duration on you', ['#% reduced Ignite Duration on you', 30, false]], ['implicit', '30% reduced Chill Duration on you', ['#% reduced Chill Duration on you', 30, false]], ['explicit', '15% reduced Charges per use', ['#% increased Charges per use', -15, true]]]) {
        const r = PCK.parseItem(`Item Class: Boots\nRarity: Rare\nX Y\nCharmed Shoes\n--------\nItem Level: 80\n--------\n${line}${type === 'explicit' ? '' : ` (${type})`}`); await PCK.matchMods(r); assert.deepStrictEqual([r.mods[0].label, r.mods[0].value, !!r.mods[0].low], want, type + ': ' + line); }
      // a header counts for its own part only; a note is not one of a waystone's numbers; bases only uniques have get their class
      { const r = PCK.parseItem('Item Class: Rings\nRarity: Rare\nX Y\nRuby Ring\n--------\nItem Level: 80\n--------\n{ Suffix Modifier "of X" (Tier: 2) — 40% Increased }\n+20% to Cold Resistance\n--------\n+10% to Chaos Resistance'); assert.deepStrictEqual(r.mods.map(m => [m.affix, m.incr]), [['S', 40], [undefined, undefined]]); assert.strictEqual(r.affixes[0].text, '+20% to Cold Resistance');
        assert.deepStrictEqual(PCK.parseItem('Item Class: Waystones\nRarity: Rare\nX Y\nWaystone (Tier 15)\n--------\nItem Rarity: +30% (augmented)\n--------\nItem Level: 80\n--------\nNote: 10 exalted').area, [['Item Rarity', '+30%']]);
        assert.deepStrictEqual([['Undying Hate', 'Timeless Jewel'], ["Zerphi's Serape", 'Runemastered Torment Jacket']].map(([n, b]) => { const i = PCK.parseItem(`Rarity: Unique\n${n}\n${b}\n--------\nItem Level: 80`); return [i.cls, i.name, i.base]; }), [['Jewels', 'Undying Hate', 'Timeless Jewel'], ['Body Armours', "Zerphi's Serape", 'Runemastered Torment Jacket']]); }
      // a saved check that knows more lines than there are now still opens
      { const saved = PCK.parseItem('Item Class: Rings\nRarity: Rare\nX Y\nRuby Ring\n--------\nItem Level: 80\n--------\n{ Prefix Modifier "a" (Tier: 1) }\n+90 to maximum Life\n{ Prefix Modifier "b" (Tier: 1) }\n+90 to maximum Mana\n{ Suffix Modifier "c" (Tier: 1) }\n+30 to Strength\n{ Suffix Modifier "d" (Tier: 1) }\n+30 to Dexterity');
        const r = await PCK.check({ item: saved, picked: [0, 1, 2, 3, 38], quick: true, league: (await PCK.leagueFor()) }); assert.deepStrictEqual(r.picked, [0, 1, 2, 3]); }
      // a line swapped in is searched as this kind of item lists it: its wording and every id that means the same, on a Rare with a name of its own too
      for (const [cls, base, slot, line, some] of [['Wands', 'Withered Wand', 'P', '+52 to maximum Mana', /more Spell Damage/], ['Tablet', 'Ritual Tablet', 'P', '10% increased Rarity of Items found in Map', /./], ['Tablet', 'Ritual Tablet', 'S', '10% increased Rarity of Items found in Map', /./]])
        for (const e of (await PCK.statList('explicit', base, slot)).filter(e => some.test(e.text))) { const r = PCK.parseItem(`Item Class: ${cls}\nRarity: Rare\nDoom Loop\n${base}\n--------\nItem Level: 80\n--------\n{ ${slot === 'P' ? 'Prefix' : 'Suffix'} Modifier "A" (Tier: 1) }\n${line}`);
          await PCK.matchMods(r); if (r.mods[0].id === e.id) continue; await PCK.swapMods(r, { 0: e.id }); assert.deepStrictEqual([r.mods[0].text, r.mods[0].alt], [e.text, e.alt], base + ': ' + e.text); }
      assert.deepStrictEqual([await list('rune', 'Rusted Cuirass', undefined, undefined, undefined, augs), await list('rune', 'Rawhide Boots', undefined, undefined, undefined, augs), await list('skill', 'Withered Wand')], [['rune.stat_2246411426', 'rune.stat_983749596'], ['rune.stat_53045048'], []], 'runes that fit the item; a base’s skill can’t be swapped');
      const mage = await read('Belts', 'Unique', 'Mageblood', 'Heavy Belt', 'Legacy of Quicksilver\nLegacy of Diamond'); assert.strictEqual(PCK.autoPick(mage).filter(i => mage.mods[i].key).length, 2, 'random lines start switched on'); assert.strictEqual((await list('explicit', 'Heavy Belt', undefined, 'Mageblood', mods(mage)[0].id)).length, 2);
      assert.deepStrictEqual([await list('explicit', 'Heavy Belt', undefined, 'Headhunter', 'explicit.stat_3299347043'), (await list('explicit', 'Tribal Mask', undefined, 'The Vertex', 'explicit.stat_4245256219')).length], [[], 2], 'another unique always has the same lines'); }
    { const of = async (rarity, wanted) => { const r = PCK.parseItem(`Item Class: Rings\nRarity: ${rarity}\nA\nRuby Ring\n--------\nItem Level: 70\n--------\n+52 to maximum Life`); await PCK.matchMods(r); return PCK.buildQuery(r, [0], false, 0.9, {}, 0, {}, { rarity: wanted }).query.filters.type_filters.filters.rarity.option; };
      assert.deepStrictEqual([await of('Magic'), await of('Rare'), await of('Normal'), await of('Rare', 'magic'), await of('Magic', 'nonunique'), await of('Magic', 'bad')], ['magic', 'rare', 'normal', 'magic', 'nonunique', 'magic'], 'compared with its own rarity, or the one you choose'); }
    { const r = PCK.parseItem('Item Class: Bows\nRarity: Rare\nA\nObliterator Bow\n--------\nItem Level: 82\n--------\n{ Prefix Modifier "a" (Tier: 5) }\n+224 to Accuracy Rating\n{ Suffix Modifier "b" (Tier: 5) }\n15% reduced Attribute Requirements\n{ Suffix Modifier "c" (Tier: 3) }\n+27 to all Attributes'); await PCK.matchMods(r);
      const at = r.mods.map((m, i) => i).filter(i => /_empty_/.test(r.mods[i].id)), f = PCK.buildQuery(r, at).query.stats[0].filters; assert(!PCK.autoPick(r).some(i => at.includes(i)), 'off at first');
      assert.deepStrictEqual(f.map(x => [x.id.match(/empty_(\w+)_mods/)[1], x.value]), [['prefix', { min: 2, max: 2 }], ['suffix', { min: 1, max: 1 }], ['affix', { min: 3, max: 3 }]], 'as many free slots as yours: the same ones, or of any kind');
      assert.deepStrictEqual(PCK.buildQuery(r, [at[1]], false, 0.9, { [at[1]]: 2 }).query.stats[0].filters[0].value, { min: 2, max: 2 }, 'a higher minimum lifts the maximum'); }
    // two-line modifiers, numbers that belong to the text, "reduced" lines, gems, granted skills, accuracy, and the "You cannot use this item" line
    { const it = async (cls, base, l, rarity = 'Rare', top = '') => { const r = PCK.parseItem(`Item Class: ${cls}\nRarity: ${rarity}\n${top}A\n${base}\n--------\nItem Level: 70\n--------\n${l}`); await PCK.matchMods(r); return r; };
      const two = await it('Rings', 'Ruby Ring', '20% increased Rarity of Items found\nYour other Modifiers to Rarity of Items found do not apply'); assert(two.mods[0].id === 'explicit.stat_1602191394' && /\n/.test(two.mods[0].label) && two.mods[0].value === 20 && !/do not apply/.test(two.mods[1]?.text), 'a two-line modifier is one search line');
      assert.strictEqual((await it('Rings', 'Ruby Ring', '5% increased Attack Speed per 10 Dexterity')).mods[0].value, 5, 'the 10 is not a roll');
      const low = await it('Body Armours', 'Colosseum Plate', '35% reduced Attribute Requirements'); assert.deepStrictEqual(PCK.buildQuery(low, [0]).query.stats[0].filters[0].value, { max: -31 }, 'reduced requirements: at least about as much reduced');
      const acc = async cls => (await it(cls, 'X', (cls === 'Bows' ? 'Attacks per Second: 1.20\n--------\n' : '') + '+120 to Accuracy Rating')).mods.find(m => /Accuracy/.test(m.text)).id; assert.deepStrictEqual([await acc('Gloves'), await acc('Bows')], ['explicit.stat_803737631', 'explicit.stat_691932474'], 'accuracy: only a weapon has its own');
      assert(!(await it('Skill Gems', 'Fireball', '+25% to Fire Resistance', 'Gem')).mods.some(m => /Resistance/.test(m.text)), 'what a gem does is not a modifier');
      assert(/^skill\./.test((await it('Sceptres', 'Rattling Sceptre', 'Grants Skill: Level 11 Skeletal Warrior Minion')).mods[0].id), 'a granted skill can be searched');
      const lasts = async cls => (await it(cls, 'X', '23% increased Duration', 'Magic')).mods[0].id; assert.deepStrictEqual([await lasts('Charms'), await lasts('Life Flasks'), await lasts('Rings')], ['explicit.stat_charmdur', 'explicit.stat_flaskdur', undefined], 'charms and flasks each have their own Duration');
      const many = async l => (await it('Crossbows', 'X', l)).mods[0]; assert.deepStrictEqual([(await many('Loads 2 additional bolts')).id, (await many('Loads 2 additional bolts')).value, (await many('Loads an additional bolt')).id, (await many('Has 2 Charm Slots')).value], ['explicit.stat_bolt', 2, 'explicit.stat_bolt', 2], 'one or several of something');
      const no = await it('Rings', 'Ruby Ring', '+30 to maximum Life', 'Rare', 'You cannot use this item. Its stats will be ignored\n--------\n'); assert.deepStrictEqual([no.name, no.base], ['A', 'Ruby Ring'], 'an item you cannot use yet'); }
    // the trade site lists "# to maximum Runic Ward" twice: an armour's own (…9442) and everything else's (…0913)
    { const id = async (cls, base, ...l) => { const r = PCK.parseItem(`Item Class: ${cls}\nRarity: Rare\nA\n${base}\n--------\n${l.join('\n--------\n')}`); await PCK.matchMods(r); return r.mods.find(m => /to maximum Runic Ward/.test(m.text)).id; };
      assert.deepStrictEqual([await id('Rings', 'Ruby Ring', 'Item Level: 70', '+40 to maximum Runic Ward'), await id('Helmets', 'Divine Crown', 'Runic Ward: 54', 'Item Level: 70', '+40 to maximum Runic Ward')], ['explicit.stat_3336230913', 'explicit.stat_774059442'], 'the right Runic Ward for the item'); }
    // Lines already inside DPS or a defence are not asked for twice; a fractured one, a rune's and a unique's stay as they were.
    { const it = async (rarity, cls, props, ...l) => { const r = PCK.parseItem(`Item Class: ${cls}\nRarity: ${rarity}\nA\nBase\n--------\n${props}\n--------\nItem Level: 70\n--------\n${l.join('\n')}`); await PCK.matchMods(r); return r; };
      const asked = r => PCK.buildQuery(r).query.stats[0].filters.map(f => f.id.replace(/stat_/, '')), W = (phys, fire = 0) => `Physical Damage: ${phys}-${phys} (augmented)\n${fire ? `Fire Damage: ${fire}-${fire}\n` : ''}Attacks per Second: 1.00`, P = '100% increased Physical Damage';
      const eq = async (rarity, ...a) => Object.keys(PCK.buildQuery(await it(rarity, ...a)).query.filters.equipment_filters?.filters || {});
      assert.deepStrictEqual(asked(await it('Rare', 'Bows', W(100), P, '20% increased Critical Hit Chance')), ['explicit.2375316951'], 'bow: DPS instead of its physical line, and the weapon\'s own crit line');
      assert.deepStrictEqual(asked(await it('Rare', 'Bows', W(100), P + ' (fractured)')), ['fractured.1509134228'], 'a fractured line is still asked for');
      assert(!(await it('Rare', 'Bows', W(100), '20% increased Physical Damage (rune)')).mods[0].inProp && !(await it('Unique', 'Bows', W(100), P)).mods[0].inProp, 'rune lines and a unique\'s rolls stay in sight');
      assert.deepStrictEqual([await eq('Rare', 'Bows', W(100), P), await eq('Rare', 'Bows', W(67, 33), P), await eq('Rare', 'Bows', W(60, 40), P)], [['dps', 'pdps'], ['dps', 'pdps'], ['dps']], 'Physical DPS from two thirds physical');
      { const r = await it('Rare', 'Bows', W(100), P), d = r.mods.findIndex(m => m.id === 'equipment.dps'); assert.deepStrictEqual(PCK.buildQuery(r, undefined, false, 0.9, { [d]: 50 }).query.filters.equipment_filters.filters, { dps: { min: 50 }, pdps: { min: 50 } }, 'a lower DPS set by hand lowers Physical DPS too'); }
      for (const x of ['Energy Shield', 'Armour and Evasion', 'Armour and Energy Shield', 'Evasion and Energy Shield', 'Armour, Evasion and Energy Shield'])
        assert.deepStrictEqual(asked(await it('Rare', 'Body Armours', 'Armour: 9\nEvasion Rating: 9\nEnergy Shield: 9', `50% increased ${x}`)), [], x + ' is inside the total');
      assert.deepStrictEqual([asked(await it('Rare', 'Amulets', 'Requires: Level 5', '50% increased maximum Energy Shield')), asked(await it('Rare', 'Gloves', 'Armour: 9', '9% increased Attack Speed'))], [['explicit.2482852589'], ['explicit.681332047']], 'lines that add to you, not to the item, are still asked for'); }
    const total = (r, id) => r.mods.find(m => m.label === id), all = r => r.mods.map((m, i) => i);
    assert(total(plain, '+#% total Elemental Resistance').value === 30 && total(plain, '+# total maximum Life').value === 52, 'totals before a swap');
    assert(total(swapped, '+#% total Elemental Resistance').gone && total(swapped, '+# total maximum Life').value === 52, 'the resistance total goes with its only line, life stays');
    assert(!JSON.stringify(PCK.buildQuery(swapped, all(swapped))).includes('total_elemental'), 'an emptied total is never searched');
    assert(swapped.mods[1].affix === 'S' && swapped.mods[1].own === '+30% to Cold Resistance', 'a swapped line keeps its slot and remembers its own text'); }
  // the price download itself: one category that fails is named, the rest comes through
  { const real = global.fetch, U = require('./update-prices.js'), M = require('./tools/market-prices.js');
    try { global.fetch = async u => { u = String(u); if (/economy\/leagues/.test(u)) return Response.json([{ id: 'L' }]); if (/type=(Runes|UniqueWeapons)$/.test(u)) return new Response('', { status: 500 });
        return Response.json({ core: { primary: 'divine', rates: { exalted: 200 } }, items: /exchange/.test(u) ? [...Array(20)].map((_, i) => ({ id: u.slice(-6) + i, name: 'Item ' + i })) : [], lines: /exchange/.test(u) ? [{ id: u.slice(-6) + 0, primaryValue: 2 }] : [{ name: 'Axe', baseType: 'B', primaryValue: 1 }] }); };
      const p = await M.ninja('L', () => {}); assert.deepStrictEqual([p.failed, p.categories[0].items[0].ex, p.uniques[0].ex, !!p.uniques[0].type, p.divine], [['Runes', 'UniqueWeapons'], 400, 200, true, 200], 'prices download, failures are named');
      // poe.ninja's rules: only the website's job may ask it. What it publishes is what the app reads, from lootsmith.app alone
      const path = require('path'), dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'lootsmith-prices-')), asked = [], site = f => { const file = path.join(dir, path.basename(f)); return fs.existsSync(file) ? new Response(fs.readFileSync(file)) : new Response('', { status: 404 }); };
      fs.writeFileSync(path.join(dir, 'gone.json'), '{}'); await M.collect(dir, () => {}); assert.deepStrictEqual(fs.readdirSync(dir), ['l.json', 'leagues.json'], 'an ended league goes');
      global.fetch = async u => { asked.push(String(u)); return site(String(u)); };
      { const f = globalThis.fetch, tags = [], url = 'https://example.test/a.json'; try { for (const [body, want] of [['<html>sign in</html>', null], ['{"a":1}', 1]]) { globalThis.fetch = async (u, o) => { tags.push(o.headers['if-none-match']); return new Response(body, { headers: { etag: 'x' } }); }; if (want) assert.strictEqual((await U.get(url)).a, want); else await assert.rejects(U.get(url)); } globalThis.fetch = async (u, o) => { tags.push(o.headers['if-none-match']); return new Response(null, { status: 304 }); }; assert.strictEqual((await U.get(url)).a, 1); assert.deepStrictEqual(tags, [undefined, undefined, 'x'], 'a broken answer is not kept, a good one is'); } finally { globalThis.fetch = f; } }
      const q = await U.marketPrices('Ended League', () => {}); assert.deepStrictEqual([q.league, q.failed, q.uniques, asked.every(u => u.startsWith('https://lootsmith.app/'))], ['L', p.failed, JSON.parse(JSON.stringify(p.uniques)), true]);
      fs.writeFileSync(path.join(dir, 'l.json'), '{"league":"Other"}'); await assert.rejects(U.marketPrices('L', () => {}), /looks wrong/); fs.rmSync(path.join(dir, 'l.json')); await assert.rejects(U.marketPrices('L', () => {}), /404/);
      for (const bad of ['{}', '{"leagues":[]}']) { fs.writeFileSync(path.join(dir, 'leagues.json'), bad); await assert.rejects(U.marketPrices('L', () => {}), /no leagues/); }
      // the website's job when poe.ninja has trouble. bad: what fails; live: what the website has now
      const read = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), empty = () => { fs.rmSync(dir, { recursive: true, force: true }); }, shop = (bad, live = {}) => async u => { u = String(u);
        if (u.startsWith('https://lootsmith.app/')) return live[path.basename(u)] ? Response.json(live[path.basename(u)]) : new Response('', { status: 404 });
        if (/economy\/leagues/.test(u)) return Response.json([{ id: 'L' }, { id: 'Two' }]); if (bad.test(u)) return new Response('', { status: 500 });
        return Response.json({ core: { primary: 'divine', rates: { exalted: 200 } }, items: /exchange/.test(u) ? [...Array(20)].map((_, i) => ({ id: u.slice(-6) + i, name: 'Item ' + i })) : [], lines: /exchange/.test(u) ? [] : [{ name: 'Axe', baseType: 'B', primaryValue: 1 }] }); };
      empty(); assert.throws(() => M.checkReady(dir), /no market prices/); global.fetch = shop(/overview/); await assert.rejects(M.collect(dir, () => {}), /no league/); assert.throws(() => M.checkReady(dir), /no market prices/, 'nothing to publish: the website is left alone');
      global.fetch = shop(/^$/); await M.collect(dir, () => {}); M.checkReady(dir); const good = { 'l.json': read('l.json'), 'two.json': read('two.json') };
      fs.writeFileSync(path.join(dir, 'leagues.json'), '{"at":"before","leagues":["L","Two"]}'); global.fetch = shop(/overview/); await assert.rejects(M.collect(dir, () => {})); assert.deepStrictEqual([read('leagues.json').at, read('l.json')], ['before', good['l.json']], 'nothing came in: still due, old prices stay');
      const some = /type=(Runes|UniqueWeapons)$/, holds = p => [p.categories.some(c => c.name === 'Runes'), p.uniques.some(u => u.type === 'UniqueWeapons'), JSON.stringify(p).includes('"kept"'), p.failed];
      const said = []; global.fetch = shop(some); await M.collect(dir, x => said.push(x)); assert.deepStrictEqual(holds(read('l.json')), [true, true, false, []], 'a failed category keeps its last prices, still to be converted');
      empty(); await M.collect(dir, x => said.push(x)); assert.deepStrictEqual([said[0], said[2]], ['  Market prices: L, last prices kept for Runes, UniqueWeapons', '  Market prices: L, without Runes, UniqueWeapons'], 'the log tells kept from missing'); assert.deepStrictEqual(holds(read('l.json')), [false, false, false, ['Runes', 'UniqueWeapons']], 'no last prices: named, so the app keeps its own');
      empty(); global.fetch = shop(/league=Two|type=Runes$/, good); await M.collect(dir, () => {}); assert.deepStrictEqual([read('two.json'), holds(read('l.json'))[0]], [good['two.json'], true], 'job cache lost: the last prices come from the website'); empty();
      for (const f of require('./package.json').build.files.filter(f => /\.js$/.test(f))) assert(!/poe\.ninja\/(poe2\/)?api/.test(fs.readFileSync(path.join(__dirname, f), 'utf8')), f + ' must not ask poe.ninja');
    } finally { global.fetch = real; } }
  // a failed download keeps that category's last prices; a successful one replaces them; another league keeps nothing
  { const { keepFailed } = require('./update-prices.js'), old = { league: 'L', rates: { rune: 3 }, categories: [{ name: 'Runes', items: [{ name: 'Iron Rune', ex: 3 }] }, { name: 'Currency', items: [{ name: 'Old', ex: 1 }] }], uniques: [{ type: 'UniqueWeapons', name: 'Axe', ex: 9 }] };
    const now = l => keepFailed({ league: l, rates: { divine: 300 }, categories: [{ name: 'Currency', items: [{ name: 'New', ex: 2 }] }], uniques: [], failed: ['Runes', 'UniqueWeapons'] }, old), r = now('L');
    assert.deepStrictEqual([r.categories.map(c => c.items.map(i => i.name + (i.kept ? '*' : ''))), r.uniques.map(u => u.name), r.rates, 'failed' in r, now('M').categories.length], [[['New'], ['Iron Rune*']], ['Axe'], { rune: 3, divine: 300 }, false, 1], 'failed categories keep their prices'); }
  // strictness and uniques: worth 5+ ex always shows, cheap ones follow the curated list, a Runemastered copy's price says nothing about the drop
  { const uq = (name, ...bases) => ({ name, group: 'Armour', bases }), pr = (name, base, ex) => ({ name, base, ex, group: 'Armour', listings: 50 });
    const D = Core.buildDb({ divine: 300, categories: [], uniqueList: [uq('Rich', 'Silk Robe'), uq('Junk', 'Twig Focus', 'Runemastered Twig Focus'), uq('Hoop', 'Iron Ring'), uq('Mystery', 'Raider Plate')],
      uniques: [pr('Rich', 'Silk Robe', 9000), pr('Junk', 'Twig Focus', 0.9), pr('Junk', 'Runemastered Twig Focus', 170), pr('Hoop', 'Iron Ring', 2)],
      gear: { lists: { uniques: { t3boss: ['Silk Robe'], hideable: ['Twig Focus', 'Iron Ring'] } }, hideAt: { 'uniques t3boss': 6, 'uniques hideable': 5, 'uniques loreweaverecipe': 6 },
        blocks: [{ k: 'uniques twicecorrupteduniques', st: 'SSSSSSS', c: ['TwiceCorrupted True', 'Rarity Unique'] }, { k: 'uniques vaaltypeuniques', st: 'SSSSSS.', c: ['IsVaalUnique True', 'Rarity Unique'] }] } });
    const it = k => D.all.find(i => i.key === k), at = s => Core.normalizeProfile({ strictness: s }, D), vis = (k, s) => !Core.isHidden(at(s), it(k), 80);
    assert.deepStrictEqual(['uq:Rich', 'uq:Junk', 'uq:Hoop', 'uq:Mystery'].map(k => [4, 5, 6].map(s => +vis(k, s)).join('')), ['111', '100', '110', '111'], 'board: valuable always, junk to Very Strict, rings to Uber, unknown always');
    assert.deepStrictEqual([it('uq:Junk').ex, it('uq:Junk').auto, it('unique:Twig Focus').auto, it('unique:Runemastered Twig Focus').auto], [0.9, 'C', 'C', 'S'], 'price and tier of the version that drops');
    const f = Core.generate(at(5), D), pos = x => { const i = f.indexOf(x); assert(i > 0, x); return i; };
    assert(pos('TwiceCorrupted True') < pos('Hide\n    Rarity Unique\n    BaseType == "Twig Focus"') && pos('IsVaalUnique True') < pos('"Twig Focus"') && !/Hide\n[^#]*"(Silk Robe|Raider Plate)"/.test(f), 'special copies of a junk unique still show');
    const mine = Core.normalizeProfile({ strictness: 5, assign: { 'uq:Junk': 'S' } }, D); assert(!Core.isHidden(mine, it('uq:Junk'), 80) && !Core.generate(mine, D).includes('Hide\n    Rarity Unique\n    BaseType == "Twig Focus"'), 'your own move wins');
    for (const c of ['Stackable Currency', 'Omen', 'Augment']) assert(!new RegExp('Hide\n    Class == "' + c + '"\n').test(Core.generate(at(6), D)), 'something new always shows: ' + c); }
  // uniques wear their own colour in A, B and C, or the ones you pick on the Uniques line; Chase and other items keep the tier's look
  { const c = [188, 96, 37, 255], u = (p, t) => Core.uniqueStyle(p, t), p = Core.normalizeProfile({}, db), j = o => JSON.stringify(o);
    assert.deepStrictEqual([u(p, 'A').bg, u(p, 'B').bg, u(p, 'C').border, u(p, 'A').icon.shape, u(p, 'C').beam.color, u(p, 'S').bg], [c, c, c, 'Star', 'Brown', p.styles.S.bg]);
    assert(j(u(p, 'A').sound) === j(p.styles.A.sound) && u(p, 'A').font === p.styles.A.font, 'sound and size stay the tier\'s');
    const mine = Core.normalizeProfile({ styles: { ...p.styles, A: { ...p.styles.A, bg: [1, 2, 3, 255] }, B: { ...p.styles.B, font: 30 } } }, db); assert.deepStrictEqual([u(mine, 'A').bg, u(mine, 'A').icon.shape, u(mine, 'B').bg], [c, 'Star', c], 'a recoloured tier leaves its uniques alone');
    const { uq, ...oldA } = mine.styles.A, old = Core.normalizeProfile({ styles: { A: oldA } }, db); assert.deepStrictEqual([uq, u(old, 'A').bg], [null, [1, 2, 3, 255]], 'recoloured before uniques had their own: your colour stays');
    const own = Core.normalizeProfile(JSON.parse(j({ styles: { ...p.styles, S: { ...p.styles.S, uq: { text: [9, 8, 7], bg: null, border: null } } } })), db), chase = Core.generate(own, db).split('\n\n');
    assert(chase.some(b => /Unique Items — Chase/.test(b) && b.includes('SetTextColor 9 8 7 255')) && !chase.some(b => /^# Currency /.test(b) && b.includes(' 9 8 7 ')), 'your unique colours reach the filter, only on uniques');
    for (const n in Core.THEMES) for (const t of 'ABC') assert(j(u({ styles: Core.THEMES[n] }, t).text) !== j(Core.THEMES[n][t].text) || u({ styles: Core.THEMES[n] }, t).bg[0] === 188, n + t);
    const f = Core.generate(p, db), blk = f.split('\n\n'); assert(blk.some(b => /Unique Items — Great/.test(b) && b.includes('SetBackgroundColor 188 96 37 255')) && !blk.some(b => /^# (Currency|Runes) /.test(b) && b.includes('188 96 37')), 'only uniques'); }
  // Tough waits for tier 15 maps with Uber Strict, which hides waystones below tier 14
  assert.deepStrictEqual([64, 65, 78, 79].map(a => Core.strictnessAt(Core.normalizeProfile({ strictness: 'auto', autoOffset: 1 }, db), a)), [3, 4, 4, 5]);
  assert.deepStrictEqual([-1, 0].map(o => [64, 65, 72, 73].map(a => Core.strictnessAt(Core.normalizeProfile({ strictness: 'auto', autoOffset: o }, db), a))), [[1, 2, 2, 3], [2, 3, 3, 4]]);
  // the filter: a priceless new unique shows, Djinn Baryas show, your own moves win, the placeholder and retired omen are out
  { const D = Core.buildDb({ divine: 300, gameNames: ['Scimitar', 'Broadsword', 'Djinn Barya', 'Inscribed Ultimatum', 'Glacial Rune', 'Omen of Corruption', 'Shattered Triskelion'], uniqueList: [{ name: 'Brand New', group: 'Weapons', bases: ['Scimitar'] }, { name: 'INCOMPLETE', group: 'Weapons', bases: ['Broadsword'] }], uniques: [{ name: 'INCOMPLETE', base: 'Broadsword', ex: 900 }],
      categories: [{ name: 'Currency', items: [{ name: 'Djinn Barya', ex: 1 }, { name: 'Inscribed Ultimatum', ex: 1 }] }, { name: 'Runes', items: [{ name: 'Glacial Rune', ex: 2 }, { name: 'Omen of Corruption', ex: 1 }, { name: 'Shattered Triskelion', ex: 7 }] }], gear: { names: { 'Glacial Rune': { camp: 2, end: 2 } } } });
    const P = Core.normalizeProfile({ strictness: 3 }, D), of = n => D.all.find(i => i.name === n); assert.deepStrictEqual([of('Brand New').auto, !!of('Omen of Corruption'), D.all.some(i => /INCOMPLETE/.test(i.name)), of('Shattered Triskelion').ex], ['B', false, false, 7], 'items listed right');
    assert(Core.isHidden(P, of('Glacial Rune'), 80), 'hidden by the default'); P.assign['Glacial Rune'] = of('Glacial Rune').auto; assert(!Core.isHidden(P, of('Glacial Rune'), 80), 'your own move counts, also when it equals the price tier');
    const early = p => Core.generate(p, D).split('\n').filter(l => /Inscribed Ultimatums, item level/.test(l)).length; assert(early(P) > 0); P.assign['Inscribed Ultimatum'] = 'H'; assert.strictEqual(early(P), 0, 'moving the item beats its item level rows');
    assert(/Djinn Baryas, item level 80\+/.test(Core.generate(P, D)), 'Djinn Baryas have their own rows'); }
  // My gear: the right boxes, nothing lost, and what a new item changes
  { const G = require('./mygear.js'), F = require('path').join(process.env.LOOTSMITH_DATA || __dirname, 'my-gear.json'), who = { name: 'Tester' }; assert(F.startsWith(TEST_DATA), 'never the real file');
    const ring = (n, life, end = '') => `Item Class: Rings\nRarity: Rare\n${n}\nRuby Ring\n--------\nItem Level: 80\n--------\n{ Prefix Modifier "Rotund" (Tier: 3) }\n+${life}(70-84) to maximum Life\n{ Suffix Modifier "of X" (Tier: 5) }\n+10(8-12)% to all Elemental Resistances${end}`, icon = () => '';
    assert.deepStrictEqual(['Rings', 'Bows', 'Quivers', 'Two Hand Swords', 'Life Flasks', 'Jewels'].map(c => G.slotsFor(c).join()), ['ring1,ring2', 'w1,w2,w3', 'o1,o2,o3', 'w1,o1,w2,o2,w3,o3', 'life', '']); assert.deepStrictEqual([G.slotsFor('Charms').length, G.slotsFor('Traps')], [6, ['w1', 'w2', 'w3']], 'six charms; a trap takes both hands');
    { const n = G.numbers(G.read('Item Class: Rings\nRarity: Rare\nA\nRuby Ring\n--------\nItem Level: 80\n--------\n{ Suffix Modifier "of Magma" (Tier: 2) — Fire  — 40% Increased }\n+37(36-40)% to Fire Resistance\n{ Suffix Modifier "x" (Tier: 2) — 15% Increased }\n+100 to maximum Life\nLeeches 6.81(6-6.9)% of Damage as Mana')), nums = [...n.values()].map(s => s.nums[0]); assert.deepStrictEqual(nums, [51, 115, 7.83], 'catalyst quality raises what counts, decimals cut off');
      const w = G.numbers(G.read('Item Class: Boots\nRarity: Rare\nA\nB\n--------\nRunic Ward: 54 (augmented)\n--------\nItem Level: 80\n--------\n+20 to maximum Runic Ward\n25% increased Runic Ward')); assert.deepStrictEqual([...w.values()].map(s => [s.label, s.nums[0]]), [['Runic Ward', 54]], 'Runic Ward, once'); }
    assert.throws(() => G.save('Tester', 'helmet', ring('A', 80)), /doesn’t go/); assert.throws(() => G.save('Tester', '__proto__', ring('A', 80)), /No such box/); assert.throws(() => G.save('Tester', 'ring1', ring('A', 80, '\n--------\nUnidentified')), /Identify/);
    assert.strictEqual(G.current(null), ''); G.save('', 'ring1', ring('A', 80)); assert.strictEqual(G.current(who), 'Tester', 'gear saved before the log names you'); assert.strictEqual(G.state('Tester', icon).slots.ring1.name, 'A', 'moves to your character');
    assert.strictEqual(G.save('Tester', 'ring1', ring('B', 70)), ring('A', 80), 'the replaced item is handed back for Undo'); G.save('Tester', 'ring2', ring('A', 80)); G.save('__proto__', 'ring1', ring('C', 70));
    { // what to upgrade first: weakest first, the other weapon set and kinds without a list left out
      const src = require('fs').readFileSync('pc-ui.js', 'utf8'), at = src.indexOf('  const weakest = '), rank = new Function('scoreOf', src.slice(at, src.indexOf('\n', at)) + ' return weakest;')(v => v.s && { hits: v.s[0], most: v.s[1] }), order = (l, set) => rank(Object.fromEntries(Object.entries(l).map(([k, s]) => [k, { s }])), set).map(x => x.id).join();
      assert.deepStrictEqual([order({ helmet: [3, 4], ring1: [1, 4], belt: null, w1: [2, 4], w2: [0, 4] }, 1), order({ boots: [1, 2], body: [3, 6] }, 1), order({}, 1)], ['ring1,w1,helmet', 'body,boots', ''], 'the weakest piece comes first'); }
    { const src = require('fs').readFileSync('pc-ui.js', 'utf8'), at = src.indexOf('  const autoSlot = '), auto = new Function(src.slice(at, src.indexOf('  let saving = ', at)) + 'return autoSlot;')(), i = (name, rarity = 'Rare') => ({ name, base: 'X', rarity }), R = ['ring1', 'ring2'], C3 = ['charm1', 'charm2', 'charm3', 'charm4'];
      assert.deepStrictEqual([auto(i('A'), ['helmet'], { helmet: i('B') }), auto(i('A'), R, {}), auto(i('A'), R, { ring1: i('B') }), auto(i('A'), R, { ring1: i('B'), ring2: i('C') }), auto(i('B'), R, { ring1: i('B') }), auto(i('U', 'Unique'), R, { ring1: i('U', 'Unique') }), auto(i('A'), ['w1', 'o1'], {}), auto(i('A'), ['w1'], {}), auto(i('A'), C3, { charm1: i('B') }), auto(i('A'), C3, { charm1: i('B'), charm2: i('C'), charm3: i('D') })],
        ['helmet', 'ring1', 'ring2', null, 'ring1', null, null, 'w1', 'charm2', null], 'My gear: into its own box by itself, and it asks when only you can tell'); }
    G.reset(); const st = G.state('Tester', icon); assert(st.slots.ring1.name === 'B' && st.slots.ring1.mods[0].range === '70-84' && st.totals[0].some(([k, v]) => k === 'Fire Resistance' && v === '20%') && st.totals[0][0][1] === '150', 'kept on disk with its rolls, and added up');
    const c = G.compare('Tester', ring('New', 84)); assert.deepStrictEqual([c.length, c[0].rows[0].d, c[1].rows[0].d, c[0].rows.find(r => r.label === 'Fire Resistance').d], [2, '+14', '+4', 'same'], 'compared with both rings'); assert(G.compare('Tester', ring('B', 70))[0].same);
    G.pick('Alt', who); assert.strictEqual(G.current(who), 'Alt'); assert.strictEqual(G.current({ name: 'Other' }), 'Other', 'a character the log names wins over an older pick');
    { const A = { 'Iron Rune': [['Martial Weapon', ['16% increased Physical Damage']], ['Armour', ['1% increased Armour']]], 'Greater Iron Rune': [['Martial Weapon', ['18% increased Physical Damage']]], 'Perfect Iron Rune': [['Martial Weapon', ['20% increased Physical Damage']]], 'Odd Rune': [['Wand or Staff', ['36% increased Physical Damage']]] };
      const sw = (so, runes, cls = 'Two Hand Swords') => G.read(`Item Class: ${cls}\nRarity: Rare\nX\nBase\n--------\nSockets: ${so} \n--------\nItem Level: 46\n--------\n${runes}`), so = (...a) => G.view(sw(...a), i => i.base + '.png', A).sockets;
      assert.deepStrictEqual(so('S S', '36% increased Physical Damage (rune)'), { in: [{ name: 'Greater Iron Rune', icon: 'Greater Iron Rune.png' }, { name: 'Greater Iron Rune', icon: 'Greater Iron Rune.png' }], sure: false }, 'two runes found from their sum');
      assert.deepStrictEqual([so('S S', '16% increased Physical Damage (rune)').in, so('S', '5% increased Physical Damage (rune)').in, so('J', '').in], [[{ name: 'Iron Rune', icon: 'Iron Rune.png' }, { rune: true }], [{ rune: true }], [{ jewel: true }]], 'a free socket, an unknown rune and a jewel socket'); }
    { const wp = (cls, n) => `Item Class: ${cls}\nRarity: Rare\n${n}\nBase\n--------\nItem Level: 80`, on = () => ['w1', 'o1'].filter(s => G.state('W', icon).slots[s]).join(), put = (s, t) => { const t0 = Date.now(); while (Date.now() === t0); return G.save('W', s, t); };
      put('w1', wp('One Hand Swords', 'Sword')); put('o1', wp('Bucklers', 'Shield')); assert.strictEqual(on(), 'w1,o1'); const was = put('w1', wp('Quarterstaves', 'Staff')); assert.strictEqual(on(), 'w1', 'a quarterstaff puts the shield away');
      put('w1', was); assert.strictEqual(on(), 'w1,o1', 'Undo brings the shield back'); put('w1', wp('Bows', 'Bow')); put('o1', wp('Quivers', 'Q')); put('w1', wp('Bows', 'Bow 2')); assert.strictEqual(on(), 'w1,o1', 'a bow keeps its quiver');
      put('w1', wp('Two Hand Maces', 'Mace')); put('o1', wp('Bucklers', 'Shield')); assert.strictEqual(on(), 'w1,o1', 'an offhand saved after a two-hander stays'); put('w1', wp('Staves', 'S')); put('o1', wp('Foci', 'F')); assert.strictEqual(on(), 'o1'); }
    { const cls = 'Item Class: Bucklers\nRarity: Rare\nX\nBase\n--------\nBlock chance: 32% (augmented)\nEnergy Shield: 50 (augmented)\n--------\nItem Level: 80\n--------\n25% increased Block chance\n20% increased Energy Shield\n10% increased maximum Energy Shield', keys = t => [...G.numbers(G.read(t)).values()].map(s => s.label + ' ' + s.nums[0]);
      assert.deepStrictEqual(keys(cls), ['Energy Shield 50', 'Block chance 32', 'Increased maximum Energy Shield 10'], 'block counted once, and what works on all of your Energy Shield is listed'); assert(keys('Item Class: Rings\nRarity: Rare\nX\nRuby Ring\n--------\nItem Level: 80\n--------\n25% increased Block chance').join() === 'Increased Block chance 25');
      const rune = (kind, c) => G.view(G.read(`Item Class: ${c}\nRarity: Rare\nX\nBase\n--------\nSockets: S \n--------\nItem Level: 46\n--------\n5% increased Damage (rune)`), () => '', { R: [[kind, ['5% increased Damage']]] }).sockets.in[0].name === 'R', on = (kind, ...l) => l.map(c => rune(kind, c) ? 1 : 0).join('');
      assert.deepStrictEqual([on('Focus', 'Foci', 'Shields'), on('Foci', 'Foci'), on('Parrying Shields', 'Bucklers', 'Shields'), on('Other Shields', 'Shields', 'Bucklers'), on('Shield', 'Shields', 'Bucklers'), on('One Handed Melee Weapon', 'One Hand Maces', 'Two Hand Maces', 'Wands'), on('Ranged Weapon', 'Bows', 'Traps', 'Spears'), on('Mace', 'One Hand Maces'), on('Martial Weapon', 'Quarterstaves', 'Staves'), on('Staves', 'Staves', 'Quarterstaves'), on('Equipment', 'Boots', 'Quivers')], ['10', '1', '10', '10', '11', '100', '110', '1', '10', '10', '11'], 'which gear a rune is for');
      const wp = (c, n) => `Item Class: ${c}\nRarity: Rare\n${n}\nBase\n--------\nItem Level: 80`, put = (s, t) => { const t0 = Date.now(); while (Date.now() === t0); G.save('Q', s, t); }, on2 = () => ['w1', 'o1'].filter(s => G.state('Q', icon).slots[s]).join(); put('o1', wp('Quivers', 'Q')); put('w1', wp('Spears', 'S')); assert.strictEqual(on2(), 'w1', 'a quiver only goes with a bow'); put('o1', wp('Quivers', 'Q')); assert.strictEqual(on2(), 'o1'); put('w1', wp('Bows', 'B')); assert.strictEqual(on2(), 'w1,o1');
      G.save('', 'ring1', ring('A', 80)); assert.strictEqual(G.current({ name: 'constructor' }), 'constructor'); assert.strictEqual(G.state('constructor', icon).slots.ring1.name, 'A', 'any name can be a character'); }
    fs.writeFileSync(F, '{broken'); G.reset(); assert.deepStrictEqual(G.names(), []); assert.strictEqual(fs.readFileSync(F + '.bad', 'utf8'), '{broken', 'a damaged file is kept aside'); fs.rmSync(F); G.reset(); }
  // the gear check window: no trade site, marks named the same everywhere, and every modifier of that kind of item can be added
  { const head = (rarity, end = '') => `Item Class: Rings\nRarity: ${rarity}\nTest Band\nRuby Ring\n--------\nItem Level: 1\n--------\n{ Prefix Modifier "Rotund" (Tier: 3) }\n+80(70-84) to maximum Life${end}`;
    const g = PCK.gearInfo(head('Rare', '\n--------\nCorrupted')), keys = new Set(g.all.map(m => m.key));
    assert(g.item.corrupted && g.roll.locked === 'Corrupted' && keys.size === g.all.length && keys.has(g.roll.own[0].key) && g.all.length > 25, 'a corrupted, low level ring still offers the whole list');
    assert.throws(() => PCK.gearInfo(head('Unique')), /Nothing can be crafted/); assert.throws(() => PCK.gearInfo(head('Rare', '\n--------\nUnidentified')), /Identify/);
    assert.throws(() => PCK.gearInfo('Item Class: Rings\nRarity: Rare\nTest Band\nRuby Ring\n--------\nItem Level: 80\n--------\n+80 to maximum Life'), /press the key again/); }
  // copied on the build website: no "Item Class" line, so it comes from the base (real texts, Dec 2026)
  for (const [head, cls, base] of [['Rare\nBrood Twirl\nGold Ring', 'Rings', 'Gold Ring'], ['Unique\nChernobog\'s Pillar\nBlacksteel Tower Shield', 'Shields', 'Blacksteel Tower Shield'], ['Magic\nBubbling Ultimate Life Flask of the Bottomless', 'Life Flasks'], ['Unique\nRite of Passage\nGolden Charm', 'Charms', 'Golden Charm'], ['Rare\nEmpyrean Ram\nChronal Sceptre', 'Sceptres', 'Chronal Sceptre']]) {
    const i = PCK.parseItem('Rarity: ' + head + '\n--------\nItem Level: 80\n--------\n+22% to Chaos Resistance\n'); assert.deepStrictEqual([i.cls, i.ilvl, i.mods.length], [cls, 80, 1], head); if (base) assert.strictEqual(i.base, base); }
  // the two keys in app.js, with a stand-in for Electron: each opens its own check, only with the game in front, also when Windows drops a press
  await (async () => { let last = ''; const got = {}, shown = [], sleep = ms => new Promise(r => setTimeout(r, ms)); let clip = '';
    const s = { hotkey: { key: '1', ctrl: false, alt: true, shift: false }, gearHotkey: { key: '2', ctrl: false, alt: true, shift: false }, mineHotkey: { key: '3', ctrl: false, alt: true, shift: false }, stashHotkey: { key: '4', ctrl: false, alt: true, shift: false }, zoom: 1 }, codes = { 1: 1, 2: 2, 3: 4, 4: 5, C: 3, Ctrl: 'Ctrl ', Alt: 'Alt ' }, toggles = []; let empty = false, knocks = 0, reads = 0, copies = 0;
    let cur = { x: 0, y: 0 }; const asked = {}, win = { isDestroyed: () => false, isVisible: () => false, getBounds: () => ({ x: 0, y: 0, width: 460, height: 340 }), setBounds() {}, showInactive() {}, setAlwaysOnTop() {}, moveTop() {}, webContents: { executeJavaScript: async t => { if (/lsKey/.test(t)) return knocks++; shown.push(/lsGear|lsCheck\(""|lsCheck|lsMine\(""|lsMine|lsSite\(""|lsSite|lsOpen\("\w+"|lsItem/.exec(t)[0]); last = t; } } };
    const electron = { app: { requestSingleInstanceLock: () => true, setAppUserModelId() {}, on() {}, whenReady: () => new Promise(() => {}), getPath: () => TEST_DATA }, ipcMain: { on: (n, f) => { asked[n] = f; }, handle: (n, f) => { asked[n] = f; } }, clipboard: { readText: () => { reads++; return clip; }, writeText: t => { clip = t; }, clear: () => { clip = ''; }, has: async m => m === 'text/plain' && !!clip },
      screen: { getCursorScreenPoint: () => cur, getDisplayNearestPoint: () => ({ bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1080 } }), getDisplayMatching: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }) },
      globalShortcut: { register: (k, f) => { if (got[k]) return false; got[k] = f; return true; }, unregister: k => { delete got[k]; }, isRegistered: k => !!got[k], unregisterAll() {} } };
    const a = new Function('require', 'process', '__dirname', fs.readFileSync('app.js', 'utf8') + ';return { mark: at => { markAt = at; }, isMain: w => { main = w; }, noPanel: () => { overlay = null; syncMark(); }, syncMark, go: (s, w, h, c, set) => { server = { settings: () => s, setSettings: set, APP_URL: "http://app/" }; overlay = w; hook = h; hookKeys = c; }, front: on => { gameInFront = on; siteInFront = false; syncHotkey(); }, title: t => { fg = { title: async () => t }; }, watchGame, where: () => gameInFront ? "game" : siteInFront ? "site" : "", onHookKey, cardWindow, watchCards, closeCards, held, hideOverlay };')
      (n => n === 'electron' ? electron : require(n), process, __dirname);
    a.go(s, win, { keyToggle: (k, d) => toggles.push(k + d), keyTap: () => { copies++; if (!empty) clip = 'Item Class: Rings\nRarity: Rare\nTest Band'; } }, codes);
    const keys = () => Object.keys(got).sort().join(); a.front(true); assert.strictEqual(keys(), 'Alt+1,Alt+2,Alt+3,Alt+4', 'all keys taken in game');
    const until = async n => { for (let i = 0; i < 500 && shown.length < n; i++) await sleep(20); await sleep(100); }; // waits for the answer itself: a fixed time was too short on a busy machine
    got['Alt+2'](); await until(1); got['Alt+1'](); await until(2); assert.deepStrictEqual(shown, ['lsGear', 'lsCheck'], 'each key opens its own check');
    a.onHookKey({ keycode: 2, altKey: true }); await until(3); assert.deepStrictEqual(shown.slice(2), ['lsGear'], 'a dropped gear key press still works');
    { const n = copies; await sleep(650); a.onHookKey({ keycode: 2, altKey: true }); a.front(false); await sleep(300); assert.deepStrictEqual([copies, keys()], [n, ''], 'switched away right after the press: nothing is copied and no key is taken'); }
    { const was = clip; for (const t of ['@Someone Hi, I would like to buy your ring', '@Кто-то Здравствуйте, хочу купить у вас кольцо', '@누군가 안녕하세요, 반지를 구매하고 싶습니다']) assert(await asked.copy({ sender: win.webContents }, t) === true && clip === t, 'a trade message in any language is copied'); for (const t of ['not a message', '@Someone two\nlines', '@Someone', '@A ' + 'x'.repeat(500), null]) assert.strictEqual(await asked.copy({ sender: win.webContents }, t), false, 'refused, and it says so'); clip = was;
      // every message only from its own window: not from a strange page, nor from the wrong one of the two
      const page = {}, app = { isDestroyed: () => false, webContents: {} }; let hid = 0, open = 0; const pop = { ...win, hide() { hid++; }, setBounds() { hid++; } }, away = { sender: page }; app.isMinimized = () => false; app.show = () => { open++; }; app.focus = () => {}; a.go(s, pop, null, codes); a.isMain(app);
      for (const e of [away, { sender: app.webContents }]) { asked['overlay:hide'](e); asked['main:show'](e); asked['overlay:size'](e, 700); } assert.deepStrictEqual([hid, open], [0, 0]); asked['main:show']({ sender: win.webContents }); assert.strictEqual(open, 1);
      for (const e of [away, { sender: win.webContents }]) { assert.deepStrictEqual([await asked.pickGame(e), await asked['update:check'](e), asked['update:state'](e), asked['update:install'](e)], [null, null, null, undefined]); }
      assert.strictEqual(await asked.copy(away, '"life"'), false); assert.strictEqual(clip, was); asked.open(away, 'https://lootsmith.app/'); a.noPanel(); a.isMain(undefined); a.go(s, win, { keyToggle: (k, d) => toggles.push(k + d), keyTap: () => { copies++; if (!empty) clip = 'Item Class: Rings\nRarity: Rare\nTest Band'; } }, codes); }
    [s.hotkey, s.gearHotkey] = [s.gearHotkey, s.hotkey]; a.front(true); assert.strictEqual(keys(), 'Alt+1,Alt+2,Alt+3,Alt+4', 'keys can be swapped'); got['Alt+1'](); await until(4); assert.strictEqual(shown[3], 'lsGear', 'and then open the other check');
    got['Alt+3'](); await until(5); empty = true; clip = ''; got['Alt+3'](); await until(6); assert.deepStrictEqual(shown.slice(4), ['lsMine', 'lsMine(""'], 'My gear opens with the item, and without one when nothing is under the mouse');
    got['Alt+1'](); await until(7); assert.strictEqual(shown[6], 'lsGear', 'the gear check says when nothing was copied');
    assert.deepStrictEqual([copies, reads], [7, 5], 'GGG’s rules: one copy for each key press, and the clipboard read at most once');
    if (fs.existsSync('node_modules/electron/electron.d.ts')) { const d = fs.readFileSync('node_modules/electron/electron.d.ts', 'utf8'), has = d.slice(d.indexOf('interface Clipboard {')).split('\n  }')[0]; for (const [, f] of fs.readFileSync('app.js', 'utf8').matchAll(/\bclipboard\.(\w+)\(/g)) assert(has.includes('  ' + f + '('), 'Electron’s clipboard has no ' + f); } assert.deepStrictEqual(toggles.filter(t => t === 'Alt down').length, 6, 'pressed again after nothing: the plain copy');
    assert.strictEqual(knocks, 0, 'no key sound when it is off'); s.keySound = true; got['Alt+2'](); await sleep(2200); assert.deepStrictEqual([knocks, shown[7]], [1, 'lsCheck(""'], 'a key press is heard, and with no item the price check says so');
    // the build website: only the price check key, no keys pressed, and never an old item, on either side
    { const web = 'Builds - Someone - Path of Exile 2 - poe.ninja - Google Chrome', copied = n => 'Rarity: Rare\n' + n + '\nGold Ring\n--------\nItem Level: 80', at = async t => { a.title(t); await a.watchGame(); }, press = async () => { const n = shown.length; got['Alt+2'](); await until(n + 1); return shown[n]; };
      s.keySound = false; s.afkScreen = false; empty = false; await at(web); assert.deepStrictEqual([a.where(), keys()], ['site', 'Alt+2'], 'only the price check key is taken there'); const before = copies, held = toggles.length;
      clip = 'Item Class: Rings\nRarity: Rare\nGame Band'; assert.strictEqual(await press(), 'lsSite(""', 'an item copied in game is never shown as the website’s'); assert(clip.includes('Game Band'), 'and stays on the clipboard');
      clip = copied('Web One'); assert(await press() === 'lsSite' && last.includes('Web One')); { const n = shown.length; got['Alt+2'](); await sleep(150); assert.strictEqual(shown.length, n, 'the key held a little long: the price stays'); await sleep(1150); } assert.strictEqual(await press(), 'lsSite(""', 'pressed again without a new Copy: not the old item');
      clip = copied('Web Two'); assert(await press() === 'lsSite' && last.includes('Web Two')); assert.deepStrictEqual([copies, toggles.length], [before, held], 'no key is pressed for the website');
      clip = copied('Web Old'); a.title('Path of Exile 2'); assert(await press() === 'lsCheck' && last.includes('Test Band') && !last.includes('Web Old'), 'switched to the game a moment ago: the game’s item, not the website’s'); assert.strictEqual(a.where(), 'game');
      clip = copied('Web Old'); empty = true; const none = await press(); assert.strictEqual(none, 'lsCheck(""', 'in game with no item under the mouse: never the website’s item'); empty = false;
      await at('Path of Exile 2'); { const c = copies, t = toggles.length; clip = copied('Web Quick'); a.title(web); assert(await press() === 'lsSite' && last.includes('Web Quick'), 'switched to the website a moment ago: its item'); assert.deepStrictEqual([copies, toggles.length], [c, t], 'and no keys are pressed there'); }
      await at(web); clip = 'my password'; a.title('Bank - Google Chrome'); { const n = shown.length; got['Alt+2'](); await sleep(150); assert.deepStrictEqual([shown.length, clip], [n, 'my password'], 'another window by now: nothing happens'); }
      for (const [t, w] of [['Bank - Google Chrome', ''], ['Path of Exile 2 - poe.ninja - Google Chrome', ''], ['Path of Exile 2', 'game']]) { await at(t); assert.strictEqual(a.where(), w, t); } }
    { s.mineHotkey = { key: '3', ctrl: false, alt: false, shift: false }; a.front(true); const n = copies; await sleep(600); for (let i = 0; i < 12; i++) { got['3'](); await sleep(100); } assert.strictEqual(copies, n + 1, 'holding a key down is one press'); a.front(false); }
    a.front(false); assert.strictEqual(keys(), '', 'neither key is taken outside the game');
    // the Stash search key; the symbol stays on the screen, and its menu goes to the side with room
    { const n = copies, k = shown.length; a.front(true); empty = false; got['Alt+4'](); await until(k + 1); empty = true; await sleep(650); got['Alt+4'](); await until(k + 2); empty = false; assert.deepStrictEqual([shown.slice(k), copies], [['lsItem', 'lsOpen("stash"'], n + 2], 'on an item: its marks; on nothing: the search; one copy for each press'); a.front(false);
      let at, gone = false; const wc = { executeJavaScript: async () => {}, setWindowOpenHandler() {}, on() {} }, m = { webContents: wc, isDestroyed: () => gone, isVisible: () => true, hide() {}, on() {}, destroy() { gone = true; }, setBounds: b => { at = [b.x, b.y, b.width, b.height]; }, setAlwaysOnTop() {}, moveTop() {} }, say = {}, set = { zoom: 1.5, mark: true };
      { // My gear beside the gear check: the window grows towards the middle of the screen and the gear check stays where it is
        let b = { x: 1200, y: 100, width: 424, height: 340 }; const w = { ...win, isVisible: () => true, getBounds: () => b, setBounds: x => { b = x; } }; const one = { zoom: 1 }; a.go(one, w, null, codes, p => Object.assign(one, p)); const beside = (on, from = w.webContents) => asked['overlay:side']({ sender: from }, on);
        assert.deepStrictEqual([await beside(true, {}), await beside(true), b.x, b.width, await beside(true), b.x], [0, -1, 844, 780, -1, 844]); assert.deepStrictEqual([await beside(false), b.x, b.width], [0, 1200, 424]);
        b = { ...b, x: 24 }; assert.deepStrictEqual([await beside(true), b.x, b.width, await beside(false), b.x], [1, 24, 780, 0, 24]);
        // the Temple planner: wide and in the middle, never wider than the screen, and the pop-up goes back to its place after it
        const wide = on => asked['overlay:wide']({ sender: w.webContents }, on); asked['overlay:wide']({ sender: {} }, true); assert.strictEqual(b.width, 424); wide(true); assert.deepStrictEqual([b.width, b.x], [1280, 320]); assert(b.y >= 0 && b.y + b.height <= 1080);
        { const was = b, corner = (what, c, x, y, from = w.webContents) => { cur = { x, y }; asked['overlay:corner']({ sender: from }, what, c); }; corner('grab', 'se', 0, 0); corner('drag', 'se', -384, -Math.round(was.height * 0.3)); assert.deepStrictEqual([b.x, b.y, b.width], [was.x, was.y, 896], 'smaller, its top left corner stays'); assert(Math.abs(b.height / was.height - 0.7) < 0.01, 'and keeps its shape');
          corner('drag', 'se', -5000, -5000); assert.strictEqual(b.width, 640, 'never smaller than half'); corner('drag', 'se', 5000, 5000); assert(b.x + b.width <= 1920 && b.y + b.height <= 1080, 'nor past the screen'); corner('drag', 'se', -384, -Math.round(was.height * 0.3)); corner('drop', 'se', 0, 0); assert(Math.abs(one.templeSize - 0.7) < 0.001, 'remembered');
          const small = b; corner('drag', 'se', 300, 300); assert.strictEqual(b, small, 'let go: it no longer follows'); corner('grab', 'nw', 0, 0); corner('drag', 'nw', -100, -60); assert(b.width > 896 && b.x + b.width === small.x + small.width && b.y + b.height === small.y + small.height, 'from the other corner the bottom right one stays'); corner('drop', 'nw', 0, 0); }
        wide(false); assert.deepStrictEqual([b.x, b.width], [24, 424]); wide(true); assert(b.width > 896 && b.width < 1280, 'opens at the size you gave it'); wide(false); }
      let made; const panel = { ...win, webContents: { ...win.webContents, on: (n, f) => { made = f; } } }; a.go(set, panel, null, codes, p => { Object.assign(set, p); Object.assign(say, p); }); a.watchCards(panel); made(m, { url: 'http://app/mark.html' }); const ask = (what, w, h, from = wc) => asked.mark({ sender: from }, what, w, h);
      assert.strictEqual(await ask('hide', 0, 0, {}), undefined, 'no other page may move it'); assert(!('mark' in say)); assert.deepStrictEqual([await ask('size', 52, 52), at], [{ left: false, up: false, pin: false }, [0, 0, 78, 78]]);
      a.mark({ x: 5000, y: 5000 }); assert.deepStrictEqual([await ask('size', 200, 160), at], [{ left: true, up: true, pin: false }, [1620, 840, 300, 240]], 'brought back onto the screen, and opened to the left and up');
      await ask('size', NaN, 1e9); assert.deepStrictEqual(at.slice(2), [300, 240], 'only a real size'); await ask('pin'); assert.strictEqual(say.markPin, true); await ask('drop'); assert.deepStrictEqual(say.markAt, { x: 1842, y: 1002 }); await ask('nothing'); { const k = shown.length; await ask('gear'); assert.deepStrictEqual(shown.slice(k), ['lsOpen("gear"'], 'the symbol opens the gear check'); } await ask('hide'); assert.strictEqual(say.mark, false);
      assert(a.cardWindow(panel, 'http://app/mark.html').action === 'allow' && a.cardWindow({}, 'http://app/mark.html') === null, 'only the pop-up opens it'); a.syncMark(); assert(gone, 'hidden: its window is closed'); }
    // item cards on their own: a window only for our card page, kept on the screen; the panel stays open until the last one is closed
    { let made; const sent = [], wins = [], top = [], panel = { ...win, moveTop: () => { top.push('panel'); }, isVisible: () => !panel.gone, hide() { panel.gone = true; }, getContentBounds: () => ({ x: 100, y: 900, width: 424, height: 700 }), webContents: { on: (n, f) => { made = f; }, send: (n, ids) => sent.push(ids.join()) } };
      a.go({ zoom: 1.5 }, panel, null, codes); a.watchCards(panel); const at = u => a.cardWindow(panel, 'http://app/' + u);
      assert(at('index.html#1,2,3,4,x') === null && at('card.html#a,2,3,4,x').action === 'deny', 'nothing else opens a window'); const o = at('card.html#12,40,400,300,ab').overrideBrowserWindowOptions;
      assert.deepStrictEqual([o.x, o.y, o.width, o.height, o.focusable, o.alwaysOnTop], [109, 612, 618, 468, false, true], 'where the card was, moved up to fit the screen, never taking the keyboard');
      const open = id => { const ev = {}, w = { webContents: { setWindowOpenHandler() {}, on() {} }, once: (n, f) => { ev[n] = f; }, on: (n, f) => { ev[n] = f; }, showInactive() {}, setAlwaysOnTop() {}, moveTop: () => { top.push(id); }, close: () => ev.closed() }; made(w, { url: 'http://app/card.html#1,2,3,4,' + id }); ev['ready-to-show'](); wins.push(w); };
      open('a'); open('b'); assert.deepStrictEqual([o.parent, top.slice(-3)], [undefined, ['panel', 'a', 'b']], 'the panel is lifted over the game first, then its cards'); assert(a.held() && sent.at(-1) === 'a,b'); wins[0].close(); assert(a.held(), 'one is still open'); wins[1].close(); assert(!a.held() && sent.at(-1) === '', 'the last one lets go of the panel');
      open('100%'); assert.strictEqual(sent.at(-1), '100%', 'a stray % is no crash'); a.closeCards(panel); open('c'); a.hideOverlay(); assert(!a.held() && panel.gone, 'closing the panel closes its cards'); } })();
  // Updates: by itself, or only when you say so. A copy run from its source says it doesn't update, instead of checking for ever
  { const h = {}, page = { send() {} }, el = { app: { isPackaged: false, getVersion: () => '1', requestSingleInstanceLock: () => true, setAppUserModelId() {}, on() {}, whenReady: () => new Promise(() => {}), getPath: () => TEST_DATA }, ipcMain: { on() {}, handle: (n, f) => { h[n] = f; } } };
    new Function('require', 'process', '__dirname', 'page', fs.readFileSync('app.js', 'utf8') + ';main = { isDestroyed: () => false, webContents: page, once() {} }; startUpdates();')(n => n === 'electron' ? el : require(n), process, __dirname, page); assert.strictEqual(h['update:state']({ sender: page }).status, 'dev'); }
  for (const auto of [true, false]) { const ev = {}, calls = [], sent = [], s = { autoUpdate: auto };
    const up = { on: (n, f) => { ev[n] = f; }, checkForUpdates: async () => {}, downloadUpdate: async () => { calls.push('download'); }, quitAndInstall: () => calls.push('install') };
    const el = { app: { isPackaged: true, getVersion: () => '1', requestSingleInstanceLock: () => true, setAppUserModelId() {}, on() {}, whenReady: () => new Promise(() => {}), getPath: () => TEST_DATA }, ipcMain: { on() {}, handle() {} } };
    const u = new Function('require', 'process', '__dirname', 'setTimeout', 'setInterval', fs.readFileSync('app.js', 'utf8') + ';return { go: s => { server = { settings: () => s }; main = { isDestroyed: () => false, webContents: { send: (n, x) => sentTo(x) } }; startUpdates(); }, installUpdate, updateMode }; function sentTo(x) { process.sent.push(x); }')
      (n => n === 'electron' ? el : n === 'electron-updater' ? { autoUpdater: up } : require(n), Object.assign(Object.create(process), { sent }), __dirname, f => f(), () => {});
    u.go(s); assert.deepStrictEqual([up.autoDownload, up.autoInstallOnAppQuit], [auto, auto]); ev['update-available']({ version: '2' });
    if (!auto) { const later = () => up.autoInstallOnAppQuit; assert.deepStrictEqual([sent.at(-1).status, sent.at(-1).startup, calls.length], ['available', false, 0], 'off: only told'); u.installUpdate(); assert.deepStrictEqual([...calls, later()], ['download', true], 'Update now downloads it, and Later then installs it on closing'); }
    ev['update-downloaded']({ version: '2' }); assert.strictEqual(calls.at(-1), 'install', 'and installs it');
    s.autoUpdate = !auto; u.updateMode(); assert.strictEqual(up.autoDownload, !auto, 'a change in Settings counts at once'); }
  // Craft guide: the best next step first, and every chance counts only what you marked
  { const ring = (rarity, ...m) => `Item Class: Rings\nRarity: ${rarity}\n${rarity === 'Rare' ? 'Doom Loop\n' : ''}Sapphire Ring\n--------\nItem Level: 81${m.length ? '\n--------\n' + m.join('\n') : ''}`, fire = { 'S|#% to fire resistance': [0] };
    const life = '{ Prefix Modifier "a" (Tier: 3) — Life }\n+92(85-99) to maximum Life', hot = '{ Suffix Modifier "b" (Tier: 2) — Fire }\n+38(36-40)% to Fire Resistance';
    const w = PCK.craftGuide(ring('Normal'), fire); assert(w.any && w.steps[0].best && /Transmutation/.test(w.steps[0].name)); assert(Math.abs(w.steps[0].hit - w.steps[0].list.filter(m => m.want).reduce((a, m) => a + m.p, 0)) < 0.01, 'the chance is that of the marked modifier'); assert.deepStrictEqual(w.steps[0].list.filter(m => m.want).map(m => m.text), ['+#% to Fire Resistance']);
    const r = PCK.craftGuide(ring('Rare', life), fire).steps, bone = r.find(s => s.op === 'bone'); assert.deepStrictEqual(bone.omens, ['Omen of Dextral Necromancy'], 'a suffix is wanted, so the omen for suffixes'); assert(bone.hit > bone.plain.hit && bone.list.every(m => m.slot === 'S') && bone.lose === 0);
    const c = PCK.craftGuide(ring('Rare', life, hot), { ...fire, 'S|#% to cold resistance': [0] }).steps.find(s => s.op === 'chaos'); assert(!c || c.hit > c.lose, 'nothing that is more likely to lose a wanted one than to add one');
    const best = PCK.craftGuide(ring('Normal'), { 'S|#% to fire resistance': [1] }).steps[0].hit; assert(best < w.steps[0].hit, 'only the best tier: less likely');
    { const t = PCK.craftGuide(ring('Normal').replace('81', '82'), { 'S|#% to fire resistance': [1] }).steps[0], none = PCK.craftGuide(ring('Normal'), { 'P|nothing': [0] }).steps[0];
      assert(Math.abs(t.list.find(m => m.want).p - t.hit) < 0.01, 'a modifier you want at one tier shows the chance of that tier'); assert(none.hit === 0 && none.list.length > 5, 'nothing you want can come: it says 0%, not nothing'); }
    assert.deepStrictEqual(PCK.craftGuide(ring('Rare', life) + '\n--------\nCorrupted').steps, [], 'a corrupted item can’t be crafted on'); }
  // Can still roll: free slots, what the item has is left out, tiers as the game numbers them, best tier for its item level
  { const at = (ilvl, extra = '') => PCK.canRoll(PCK.parseItem(`Item Class: Boots\nRarity: Rare\nTest March\nCharmed Shoes\n--------\nItem Level: ${ilvl}\n--------\n+18% to Fire Resistance (rune)\n--------\n{ Prefix Modifier "Rotund" (Tier: 3) — Life }\n+108(100-119) to maximum Life\n{ Prefix Modifier "Cherub's" (Tier: 1) — Evasion, Energy Shield }\n+76(65-78) to Evasion Rating\n+24(22-25) to maximum Energy Shield\n{ Suffix Modifier "of Exile" (Tier: 2) — Chaos, Resistance }\n+23(20-23)% to Chaos Resistance${extra}`));
    const r = at(71), f = (s, re) => r[s].list.find(m => re.test(m.text));
    assert.deepStrictEqual([r.P.used, r.P.max, r.S.used, r.S.max, r.locked], [2, 3, 1, 3, null], 'slots used, runes not counted');
    assert(!f('P', /maximum Life/) && !f('S', /Chaos Resistance/) && !f('P', /^\S+ to Evasion Rating\n/), 'kinds it has are left out, a two-line one too');
    assert(f('S', /Fire Resistance/), 'a rune does not take the place of a suffix');
    const ms = f('P', /Movement Speed/); assert.deepStrictEqual([ms.tier, ms.tiers.length, ms.text], [2, 6, '30% increased Movement Speed'], 'item level 71 stops at the second tier');
    assert(at(82).P.list.find(m => /Movement Speed/.test(m.text)).tier === 1, 'a higher item level reaches the first');
    assert(at(71, '\n--------\nCorrupted').locked === 'Corrupted' && at(71, '\n--------\nMirrored').locked === 'Mirrored', 'corrupted and mirrored items are locked');
    assert(at(71, '\n+1 Prefix Modifier allowed (enchant)').P.max === 4, 'an extra slot written on the item counts');
    { const penumbra = r => `Item Class: Rings\nRarity: ${r}\nPenumbra Ring\n--------\nItem Level: 80\n--------\n{ Implicit Modifier }\n+2 Prefix Modifiers allowed\n-2 Suffix Modifiers allowed` + (r === 'Normal' ? '' : '\n--------\n{ Prefix Modifier "Rotund" (Tier: 3) }\n+80(70-84) to maximum Life');
      for (const r of ['Normal', 'Magic', 'Rare']) { const x = PCK.canRoll(PCK.parseItem(penumbra(r))); assert.deepStrictEqual([x.P.max, x.S.max, PCK.craftItem(penumbra(r)).extra], [5, 1, { P: 2, S: -2 }], r + ' Penumbra Ring: the slots of its Rare'); } }
    const kind = (cls, rarity, base, mods) => { const r = PCK.canRoll({ ...PCK.parseItem(`Item Class: ${cls}\nRarity: ${rarity}\n${base}\n--------\nItem Level: 80\n--------\n${mods}`), base }); return [r.P.used, r.P.max, r.S.used, r.S.max, r.asRare]; };
    const two = '{ Prefix Modifier "Aqua" (Tier: 4) — Mana }\n+77(65-79) to maximum Mana\n{ Suffix Modifier "of Convalescence" (Tier: 2) — Life }\n17.8(13.1-18) Life Regeneration per second';
    assert.deepStrictEqual(kind('Boots', 'Magic', 'Charmed Shoes', two), [1, 3, 1, 3, true], 'a full Magic item still has the slots of a Rare');
    assert.deepStrictEqual(kind('Boots', 'Normal', 'Charmed Shoes', ''), [0, 3, 0, 3, true], 'a Normal item too');
    assert.deepStrictEqual(kind('Jewels', 'Magic', 'Ruby', two), [1, 2, 1, 2, true], 'jewels hold two of each');
    assert.deepStrictEqual(kind('Charms', 'Magic', 'Ruby Charm', two), [1, 1, 1, 1, false], 'charms never become Rare');
    // the base is found in a Magic item's name, and "Runeforged …" isn't cut down to the plain base the trade site lists
    const list = (line, base) => PCK.canRoll({ ...PCK.parseItem(`Item Class: Crossbows\nRarity: Magic\n${line}\n--------\nItem Level: 80\n--------\n{ Prefix Modifier "Glinting" (Tier: 9) }\n(dummy)`), base });
    for (const [line, base] of [['Glinting Sturdy Crossbow of Skill', 'Sturdy Crossbow'], ['Glinting Runeforged Sturdy Crossbow', 'Sturdy Crossbow'], ['Glinting Icicle Staff', 'Icicle']]) assert(list(line, base)?.P.list.length, 'a list for ' + line);
    const plain = PCK.parseItem('Item Class: Boots\nRarity: Rare\nTest March\nCharmed Shoes\n--------\nItem Level: 71\n--------\n+108 to maximum Life');
    assert(PCK.canRoll(plain) === null && PCK.canRoll({ ...plain, rarity: 'Unique', advanced: true }) === null, 'a plain copy or a unique has no list'); }
  // chances: everything that can still be added comes to 100%, a full side has none, and items poe2db has no chances for say so
  { const roll = (cls, base, mods) => PCK.canRoll({ ...PCK.parseItem(`Item Class: ${cls}\nRarity: Rare\nTest Name\n${base}\n--------\nItem Level: 80\n--------\n${mods}`), base });
    const sum = r => [...r.P.list, ...r.S.list].reduce((n, m) => n + (m.chance || 0), 0), life = '{ Prefix Modifier "Rotund" (Tier: 3) — Life }\n+80(70-84) to maximum Life';
    const helm = roll('Helmets', 'Rusted Greathelm', life);
    assert(helm.odds === 'exact' && Math.abs(sum(helm) - 100) < 1e-6 && helm.S.list.every(m => m.chance > 0 && Math.abs(m.tiers.reduce((n, t) => n + (t[2] || 0), 0) - m.chance) < 1e-6), 'chances add up to 100%: ' + helm.odds + ' ' + sum(helm));
    const full = roll('Helmets', 'Rusted Greathelm', [1, 2, 3].map(n => `{ Prefix Modifier "None ${n}" (Tier: 3) }\n(dummy ${n})`).join('\n'));
    assert(full.P.list.every(m => m.chance == null) && Math.abs(sum(full) - 100) < 1e-6, 'a full side has no chances');
    const ring = roll('Rings', 'Ruby Ring', life), sword = roll('Jewels', 'Ruby', '{ Prefix Modifier "None" (Tier: 1) }\n(dummy)');
    assert(ring.odds === 'about' && sum(ring) > 80 && sum(ring) < 100 && sword.odds === 'unknown' && sum(sword) === 0, 'unknown chances: ' + [ring.odds, sum(ring), sword.odds]); }
  // the gear check names a modifier the same way on the item (any roll, also fractured) as in the list of what can roll
  { const head = 'Item Class: Rings\nRarity: Rare\nTest Band\nRuby Ring\n--------\nItem Level: 80\n--------\n', roll = t => PCK.canRoll({ ...PCK.parseItem(head + t), base: 'Ruby Ring' });
    const [own] = roll('{ Fractured Prefix Modifier "Rotund" (Tier: 3) — Life }\n+80(70-84) to maximum Life (fractured)').own, listed = roll('{ Suffix Modifier "None" (Tier: 1) }\n(dummy)').P.list.find(m => /^\+\S+ to maximum Life$/.test(m.text));
    assert(own.key === listed.key && own.tier === 3 && own.of === listed.tiers.length, 'gear check key: ' + JSON.stringify([own, listed.key])); }
  // a downloaded modifier list is only used when it is whole
  { const good = () => JSON.parse(fs.readFileSync(__dirname + '/mod-pools.json', 'utf8')), bad = f => { const p = good(); f(p); return PCK.goodPools(p); };
    assert(PCK.goodPools(good()) && !PCK.goodPools(null) && !bad(p => { p.format = 2; }) && !bad(p => { p.weights.pop(); }) && !bad(p => { p.pools[0].push(99999); p.weights[0].push(1); }) && !bad(p => { p.bases = {}; }) && !bad(p => { p.mods[5] = null; }), 'a broken modifier list is refused'); }
  { const M = require('./tools/build-mod-pools.js'), w = M.pageWeights('x "normal":[{"Name":"of [the] \\"Fox\\"","Level":"5","ModGenerationTypeID":"2","ModFamilyList":["Dexterity"],"DropChance":"250"},{"Name":"A","Level":"1","ModGenerationTypeID":"1","ModFamilyList":["B"],"DropChance":1}],"z":[]');
    assert(w[M.modKey('S', 'of [the] "Fox"', 5, ['Dexterity'])] === 250 && w[M.modKey('P', 'A', 1, ['B'])] === 0, 'poe2db page weights: ' + JSON.stringify(w)); }
  // every shield type, talismans and traps: their own trade category, and local stats matched as local
  for (const [cls, cat] of [['Tower Shields', 'armour.towershield'], ['Targes', 'armour.targe'], ['Crest Shields', 'armour.crestshield'], ['Bucklers', 'armour.buckler'], ['Shields', 'armour.shield'], ['Talismans', 'weapon.talisman'], ['Traps', 'weapon.trap']]) {
    const q = PCK.buildQuery({ cls, rarity: 'Rare', base: 'X', mods: [{ id: 'explicit.a', type: 'explicit', value: 5 }] }, [0]).query;
    assert(q.filters.type_filters.filters.category.option === cat && !q.type, cls + ' searched as ' + cat);
    assert(PCK.LOCAL_CLASSES.test(cls), cls + ' have local stats');
  }
    const league = await PCK.leagueFor();
    const r = await PCK.check({ text: 'Item Class: Rings\nRarity: Rare\nTest Loop\nRuby Ring\n--------\nItem Level: 80\n--------\n+25 to maximum Life\n+30% to Cold Resistance\n+12 to Dexterity\n14% increased Rarity of Items found', league });
    assert.deepStrictEqual([searches, r.total, r.autoBroad, r.near], [1, 0, false, true], 'nothing found: one search, and a button for more');
    searches = 2; const bowText = 'Item Class: Bows\nRarity: Rare\nTest Bow\nCrude Bow\n--------\nPhysical Damage: 100-100 (augmented)\nAttacks per Second: 1.00\n--------\nItem Level: 80\n--------\n100% increased Physical Damage\n30% increased Physical Damage\n20% increased Critical Hit Chance', bow1 = await PCK.check({ text: bowText, league }); assert.deepStrictEqual([searches, bow1.near], [3, true]);
    const bow = await PCK.check({ text: bowText, league, near: true });
    assert.deepStrictEqual([searches, bow.autoBroad, bow.item.mods[0].hidden, bow.item.mods[0].inProp], [4, true, false, 'DPS'], 'the button is one search more; lines inside the DPS still earn it, and stay in sight');
    // the same stat from two modifiers, one of them fractured: both in sight, and searched as the trade site counts them
    const sword = await PCK.check({ quick: true, league, text: 'Item Class: Two Hand Swords\nRarity: Rare\nVortex Scalpel\nArming Longsword\n--------\nPhysical Damage: 200-300 (augmented)\nAttacks per Second: 1.20\n--------\nItem Level: 46\n--------\n{ Prefix Modifier "Bloody" (Tier: 3) }\n124(110-134)% increased Physical Damage\n{ Prefix Modifier "Squire\'s" (Tier: 6) }\n28(25-34)% increased Physical Damage (fractured)\n+64(47-72) to Accuracy Rating (fractured)\n{ Prefix Modifier "Burnished" (Tier: 6) }\nAdds 10(8-12) to 20(16-22) Physical Damage\n--------\nFractured Item' });
    { const m = sword.item.mods.find(m => /^124/.test(m.text)); assert.deepStrictEqual([m.mine, m.value, m.min], [true, 124, 111], 'its box shows your roll, the search accepts a bit less'); }
    const lines = sword.item.mods.filter(m => m.type !== 'item' && !m.pseudo); assert.deepStrictEqual(lines.map(m => [m.text, m.hidden]), [['124% increased Physical Damage', false], ['28% increased Physical Damage', false], ['+64 to Accuracy Rating', false], ['Adds 10 to 20 Physical Damage', false]]);
    { const h = PCK.parseItem('Item Class: Two Hand Swords\nRarity: Rare\nA B\nArming Longsword\n--------\nItem Level: 46\n--------\n36% increased Physical Damage (rune)\n--------\n{ Prefix Modifier "Bloody" (Tier: 3) }\n124% increased Physical Damage\n{ Fractured Prefix Modifier "Squire\'s" (Tier: 6) }\n28% increased Physical Damage (fractured)\n+64 to Accuracy Rating (fractured)\n{ Prefix Modifier "Burnished" (Tier: 6) }\nAdds 10 to 20 Physical Damage');
      assert.deepStrictEqual(h.mods.map(m => m.part), [undefined, 0, 1, 1, 2], 'the two lines of one modifier belong together'); }
    const ask = (pick, ...rest) => Object.fromEntries(PCK.buildQuery(sword.item, pick, false, 1, ...rest).query.stats.flatMap(s => s.filters).map(f => [f.id.split('.')[0], f.value]));
    assert.deepStrictEqual([ask([0, 1]), ask([0]), ask([1]), ask([0, 1], { 0: 130 }, 0, { 0: 140 })], [{ explicit: { min: 152 }, fractured: { min: 28 } }, { explicit: { min: 124 } }, { fractured: { min: 28 } }, { explicit: { min: 158, max: 168 }, fractured: { min: 28 } }]);
    const twice = PCK.buildQuery({ cls: 'Bows', rarity: 'Rare', base: 'X', mods: [{ id: 'explicit.a', type: 'explicit', value: 50 }, { id: 'explicit.b', type: 'explicit', value: 5 }, { id: 'explicit.a', type: 'explicit', value: 20 }, { id: 'rune.a', type: 'rune', value: 9 }] }, [0, 1, 2, 3], false, 1).query.stats[0].filters;
    assert.deepStrictEqual(twice.map(f => [f.id, f.value.min]), [['explicit.a', 70], ['explicit.b', 5], ['rune.a', 9]]);
    assert.deepStrictEqual(asked.slice(1, 3).map(q => q.stats.flatMap(s => s.filters).length), [1, 0], 'the second search may miss one line: here the only one outside the DPS');
    const now = Date.now; Date.now = () => now() + 60000; // past the search limit
    try { await PCK.check({ text: 'Item Class: Bows\nRarity: Rare\nTest Bow\nCrude Bow\n--------\nAttacks per Second: 1\n--------\nItem Level: 80\n--------\n20% increased Critical Hit Chance', league, exact: true }); } finally { Date.now = now; } const q = asked.at(-1), f = q.stats.flatMap(s => s.filters);
    assert(f.length === 1 && f[0].value.min === 20 && q.filters.misc_filters.filters.corrupted.option === 'false' && searches === 5, 'buying one instead: exactly the rolls asked for, not corrupted, and no wider search');
    assert.equal(q.type, 'Crude Bow', 'on the same base');
    Date.now = () => now() + 240000; try { await PCK.check({ text: 'Item Class: Body Armours\nRarity: Rare\nTest\nRuneforged Test Cuirass\n--------\nItem Level: 80\n--------\n+25 to maximum Life', league, exact: true }); } finally { Date.now = now; } assert(!asked.at(-1).type && asked.at(-1).filters.type_filters.filters.category.option === 'armour.chest', 'a base the trade site doesn’t list: any of its kind');
    // rolls that are easy to read wrong, and a Magic item: they have no corruption line of their own
    Date.now = () => now() + 120000; try { await PCK.check({ text: 'Item Class: Charms\nRarity: Magic\nRuby Charm\n--------\nItem Level: 80\n--------\n35% reduced Attribute Requirements\n16% chance for Spell Skills to fire 2 additional Projectiles', league, exact: true }); } finally { Date.now = now; } const c = asked.at(-1);
    assert.deepStrictEqual([c.type, c.filters.misc_filters.filters.corrupted.option, c.stats.flatMap(s => s.filters).map(f => f.value)], ['Ruby Charm', 'false', [{ min: -9999, max: -35 }, { min: 16 }]], 'buying one instead: ' + JSON.stringify(c));
  } finally { global.fetch = real; }
  // A game patch renames items: an old name never reaches the filter, from the price lists, rules or ready-made gear blocks.
  { const raw = JSON.parse(JSON.stringify(window.LOOT_DB)), inBlock = raw.gear.blocks.flatMap(b => b.c).map(c => (c.match(/^BaseType == "([^"]+)"/) || [])[1]).find(Boolean);
    const dropped = [inBlock, 'Gold', 'Exalted Orb']; raw.gameNames = raw.gameNames.filter(n => !dropped.includes(n));
    const txt = C.generate(C.normalizeProfile(null, C.buildDb(raw)), C.buildDb(raw));
    for (const n of dropped) assert(!txt.includes(`"${n}"`), 'renamed item left out: ' + n);
    assert(!/BaseType ==\s*$/m.test(txt) && !/# Gold — small piles/.test(txt), 'no empty name lists, a rule with no names left goes'); }
  // The trade site's list decides: a name that drops off it is gone (even if the community data still has it), a new one counts at once.
  { const { liveNames, NAMES_FILE } = require('./update-prices.js'), real = PCK.tradeData;
    const list = names => async () => [{ entries: names.map(type => ({ type })) }];
    try {
      fs.rmSync(NAMES_FILE, { force: true });
      PCK.tradeData = list(['Old Orb', 'Other Orb', 'Third Orb']); await liveNames(['Old Orb', 'Other Orb'], 0, () => {});
      PCK.tradeData = list(['New Orb', 'Other Orb', 'Third Orb']); const now = await liveNames(['Old Orb', 'Other Orb'], 0, () => {});
      assert.deepStrictEqual(now.sort(), ['New Orb', 'Other Orb', 'Third Orb'], 'renamed: old name out, new name in');
      PCK.tradeData = list(['Other Orb']); assert(!(await liveNames(['Old Orb', 'Other Orb'], 0, () => {})).includes('Old Orb'), 'a short list (site hiccup) changes nothing');
      PCK.tradeData = async () => { throw new Error('offline'); }; assert.deepStrictEqual((await liveNames(['Other Orb'], 0, () => {})).sort(), ['New Orb', 'Other Orb', 'Third Orb'], 'offline: last known list');
    } finally { PCK.tradeData = real; fs.rmSync(NAMES_FILE, { force: true }); } }
  // A saved trade list keeps its real age when it is read back, so a patch in between is still noticed (1.0.1's Reckoner Jacket).
  { const kind = 'agetest', file = require('path').join(require('path').dirname(require('./update-prices.js').NAMES_FILE), `trade-${kind}.json`), f = globalThis.fetch; let asked = 0;
    try { fs.writeFileSync(file, JSON.stringify({ at: Date.now() - 2 * 3600 * 1000, data: ['old'] })); globalThis.fetch = async () => { asked++; return new Response('{"result":["new"]}', { status: 200 }); };
      assert.deepStrictEqual(await PCK.tradeData(kind), ['old']); assert.deepStrictEqual(await PCK.tradeData(kind, 3600 * 1000), ['new'], 'two hours old is too old for a one-hour limit'); assert.strictEqual(asked, 1);
      // over a day old: a price check gets it at once, and the new one next time
      fs.writeFileSync(file.replace(kind, kind + '2'), JSON.stringify({ at: Date.now() - 30 * 3600 * 1000, data: ['old'] })); assert.deepStrictEqual(await PCK.tradeData(kind + '2'), ['old'], 'nobody waits for the trade site'); assert.deepStrictEqual([await PCK.tradeData(kind + '2', 3600 * 1000), asked], [['new'], 2], 'and it was already being fetched, once');
    } finally { globalThis.fetch = f; fs.rmSync(file, { force: true }); fs.rmSync(file.replace(kind, kind + '2'), { force: true }); } }
  // the item without its price: at once, and the trade site isn't asked
  { const f = globalThis.fetch, urls = []; globalThis.fetch = async u => { urls.push(String(u)); return new Response('{"result":[{"id":"PoE2 X","realm":"poe2","entries":[]}]}', { status: 200 }); };
    try { const r = await PCK.check({ text: 'Item Class: Rings\nRarity: Rare\nDoom Loop\nSapphire Ring\n--------\nItem Level: 80\n--------\n+40 to maximum Life\n', quick: true }); assert(r.pending && r.item.base === 'Sapphire Ring' && r.item.mods.length && !r.listings.length && Array.isArray(r.picked)); assert(!urls.some(u => /trade2\/(search|fetch)/.test(u)), 'no search'); } finally { globalThis.fetch = f; } }
  // the trade site counts every item as if it had 20% quality: only the ones that really have the numbers are shown, and none is missed
  { const f = globalThis.fetch, now = Date.now; let run = 0;
    const trade = async (items, eq, extra = {}) => { const log = []; let fetches = 0; globalThis.fetch = async (u, o) => { u = String(u); const J = x => new Response(JSON.stringify(x), { status: 200 });
        if (u.includes('/search/')) { const q = JSON.parse(o.body).query, F = q.filters; log.push(q); // the site's own rules, as measured
          const T = F.trade_filters?.filters || {}; const hit = items.map((it, i) => ({ ...it, i })).filter(it => { if (T.account && (T.account.input !== 'i' + it.i || T.price.option !== 'exalted' || T.price.min !== it.price || T.price.max !== it.price)) return false; const site = k => it.bad || it.q >= 20 ? it[k] : it[k] / (1 + it.q / 100) * 1.2, Q = F.type_filters?.filters.quality, c = F.misc_filters?.filters.corrupted?.option;
            return ['ar', 'ev'].every(k => { const r = F.equipment_filters.filters[k]; return !r || (site(k) >= (r.min ?? 0) && site(k) <= (r.max ?? 1e9)); }) && (!Q || (it.q > 0 && it.q >= (Q.min ?? 0) && it.q <= (Q.max ?? 99))) && (!c || String(!!it.bad) === c); }).sort((a, b) => a.price - b.price);
          return J({ id: 'x', total: hit.length, result: hit.slice(0, 100).map(it => 'i' + it.i) }); }
        if (u.includes('/fetch/')) fetches++; if (u.includes('/fetch/')) return J({ result: u.match(/fetch\/([^?]+)/)[1].split(',').map(id => { const it = items[+id.slice(1)]; return { id, listing: { price: { amount: it.price, currency: 'exalted' }, account: { name: id } }, item: { typeLine: 'X', rarity: 'Rare', corrupted: it.bad, properties: [{ name: '[Armour]', values: [[String(it.ar), 0]] }, { name: '[Evasion|Evasion Rating]', values: [[String(it.ev), 0]] }] } }; }) });
        return f(u, o); };
      const wait = globalThis.setTimeout; globalThis.setTimeout = (g, ms, ...a) => wait(g, ms === 500 ? 0 : ms, ...a); if (!extra.again) run++; Date.now = () => now() + run * 3600 * 1000 * 7; // no search limits and no pauses here
      try { const text = 'Item Class: Body Armours\nRarity: Rare\nTest Shell\nAncestral Mail\n--------\nArmour: 1000\nEvasion Rating: 900\n--------\nItem Level: 56', it = (await PCK.check({ text, quick: true })).item, at = k => it.mods.findIndex(m => m.id === k), ids = Object.keys(eq).map(k => at('equipment.' + k)).concat(extra.any ? [] : [at('misc.corrupted')]);
        const r = await PCK.check({ text, picked: ids, mins: Object.fromEntries(Object.entries(eq).map(([k, [v]]) => [at('equipment.' + k), v])), maxes: Object.fromEntries(Object.entries(eq).filter(([, v]) => v[1]).map(([k, [, v]]) => [at('equipment.' + k), v])), rates: { exalted: 1 } });
        // Travel asks for one seller at one price, once; an item that was sold since says so
        if (r.listings.length > 1 && items.length === 8) { const [a, b] = r.listings, n = log.length, x = await PCK.travel(a.id), y = await PCK.travel(a.id); assert(/\/trade2\/search\/poe2\/.+\/x$/.test(x.url) && x.url === y.url && log.length === n + 1, 'only that item, asked for once'); assert(log.at(-1).filters.trade_filters.filters.account && log.at(-1).filters.type_filters, 'on top of the same search'); const it = items[+b.id.slice(1)], was = it.price; it.price = -1; assert.deepStrictEqual(await PCK.travel(b.id), { gone: true }); it.price = was; log.length = n; }
        // one search and ten sellers, only those that fit; each next page is one request, without searching again: nothing twice, nothing missed, cheapest first
        assert.deepStrictEqual([log.length, fetches], [1, 1], 'one search and its sellers, nothing more');
        const right = items.filter(it => (extra.any || !it.bad) && Object.entries(eq).every(([k, [lo, hi]]) => it[k] >= lo && it[k] <= (hi || 1e9))).map(it => it.price); let all = r.listings, end = !r.more, x;
        if (r.more) { const [, b] = await Promise.all([PCK.nextPage(r.more, 1e3), PCK.nextPage(r.more, 1e3)]); assert.strictEqual(fetches, extra.few ? 2 : 3); x = b; while (!x.end) x = await PCK.nextPage(r.more, 1e3); all = x.listings; assert.deepStrictEqual([log.length, x.looked], [1, Math.min(items.length > 100 ? 100 : 12, 100)]); }
        assert.deepStrictEqual(all.map(l => l.amount), right.slice(0, all.length), 'the cheapest that really have it: ' + JSON.stringify([eq, items.length])); assert(extra.few || (r.more ? all.length > 10 : all.length === right.length));
        assert.strictEqual(r.total === r.listings.length || !!r.more, true); return { r, log }; }
      finally { globalThis.fetch = f; Date.now = now; globalThis.setTimeout = wait; } };
    let seed = 7; const rnd = n => (seed = seed * 48271 % 2147483647) % n;
    for (const [eq, extra] of [[{ ar: [905], ev: [800] }], [{ ar: [905] }], [{ ar: [905, 1000] }], [{ ar: [905], ev: [800] }, { any: true }]]) for (const many of [8, 400]) {
      const items = Array.from({ length: many }, (_, i) => ({ ar: 700 + rnd(500), ev: 650 + rnd(400), q: [0, 0, 0, 20, 20, 23, 5, 12][rnd(8)], bad: rnd(6) === 0, price: i + 1 })), right = items.filter(it => (extra?.any || !it.bad) && Object.entries(eq).every(([k, [lo, hi]]) => it[k] >= lo && it[k] <= (hi || 1e9))).slice(0, 10);
      const { r } = await trade(items, eq, extra); assert(r.listings.every(l => l.stats.ar >= 905)); }
      // none of the ten cheapest really has it: says so, and goes on when asked
      const { r } = await trade([...Array(12)].map((_, i) => ({ ar: i < 11 ? 800 : 950, ev: 900, q: 0, price: i + 1 })), { ar: [905] }, { few: true }); assert.deepStrictEqual([r.total, r.listings.length, r.looked, !!r.more, r.estimate], [0, 0, 10, true, null]); }
  // one seller proves little: a button looks up similar items beside it, and names the line the cheap ones lack
  { const f = globalThis.fetch, now = Date.now, wait = globalThis.setTimeout, log = [], lines = ['+60 to Accuracy Rating', '+30 to Dexterity', '18% increased Rarity of Items found', '30% chance for Spell Skills to fire 2 additional Projectiles'];
    const J = x => new Response(JSON.stringify(x), { status: 200 }), mods = { x: lines, a: lines.slice(0, 3), b: lines.slice(1) }; globalThis.fetch = async (u, o) => { u = String(u);
      if (u.includes('/search/')) { const q = JSON.parse(o.body).query, some = q.stats.find(s => s.type === 'count'); log.push(q); const ids = !some ? ['x0'] : [...(some.filters.length === 4 ? [1, 2, 3, 4, 5, 6, 7, 8].map(n => 'a' + n) : []), 'b11', 'b12', 'b13', 'b14', 'b15', 'x90'];
        return J({ id: 'x', total: ids.length, result: ids }); }
      if (u.includes('/fetch/')) return J({ result: u.match(/fetch\/([^?]+)/)[1].split(',').map(id => ({ id, listing: { price: { amount: +id.slice(1) || 90, currency: 'exalted' }, account: { name: id } }, item: { typeLine: 'X', rarity: 'Rare', explicitMods: mods[id[0]].map(t => ({ description: t })) } })) });
      return f(u, o); };
    const text = 'Item Class: Amulets\nRarity: Rare\nTest Beads\nStellar Amulet\n--------\nItem Level: 80\n--------\n' + lines.join('\n'), rates = { exalted: 1 }; let ahead = 3600 * 1000 * 24 * 365; Date.now = () => now() + ahead; globalThis.setTimeout = (g, ms, ...a) => wait(g, ms === 500 ? 0 : ms, ...a);
    try { const r = await PCK.check({ text, rates }); assert.deepStrictEqual([r.total, r.estimate.typical, r.broad, r.near, r.similar, log.length], [1, 90, false, true, undefined, 1], 'one search, and a button');
      const hand = await PCK.check({ text, rates, picked: r.picked, near: true }), s = hand.similar; assert.deepStrictEqual([hand.total, hand.estimate.typical, hand.near, log.length], [1, 90, undefined, 2], 'the button is one search, beside the price it had');
      assert.deepStrictEqual([s.total, s.lacks, s.listings[0].like], [14, lines[3], 75], 'similar ones: ' + JSON.stringify([s.total, s.lacks, s.listings.map(l => l.like)]));
      ahead += 3600 * 1000 * 7; const late = await PCK.check({ text, rates, picked: r.picked, near: true }); assert.deepStrictEqual([late.autoBroad, late.total, log.length], [true, 14, 3], 'the exact answer is too old by now: still one search');
      // refused: everything stops, not only the kind of request that was refused, also after a restart
      { ahead += 3600 * 1000 * 7; const ok = globalThis.fetch; let sent = 0; globalThis.fetch = async () => { sent++; return new Response('{}', { status: 429, headers: { 'retry-after': '600', 'x-rate-limit-ip': '5:10:60' } }); };
        try { await assert.rejects(PCK.check({ text, rates }), /paused searches.*Ready again in 600 seconds/); assert.strictEqual(sent, 1);
          await assert.rejects(PCK.check({ text, rates, sameBase: true }), /paused searches/); await PCK.tradeData('items', 1); assert.strictEqual(sent, 1, 'nothing is sent while the trade site has us paused');
          const file = require('path').join(process.env.LOOTSMITH_DATA, 'cache', 'trade-wait.json'), b = JSON.parse(fs.readFileSync(file, 'utf8')).block; assert.deepStrictEqual([b.policy, b.said['retry-after'], b.until - b.at], ['search', '600', 600000]);
          ahead += 601 * 1000; globalThis.fetch = ok; await PCK.check({ text, rates }); assert.strictEqual(log.length, 4, 'and goes on afterwards'); } finally { globalThis.fetch = ok; } }
      // half your number is half a match, and so is twice your number: a much better item isn't one like yours
      { const own = { mods: [{ id: 'equipment.dps', type: 'item', text: 'DPS: 500', label: 'DPS', value: 500 }, { id: 'b', type: 'explicit', text: '100% increased Physical Damage', value: 100 }] }, as = (dps, pct) => PCK.like({ stats: { dps }, card: { groups: [[{ text: '900% increased Physical Damage', kind: 'rune' }, { text: pct + '% increased Physical Damage', kind: 'explicit' }]] } }, PCK.scored(own, [0, 1]));
        assert.deepStrictEqual([as(500, 100), as(1000, 200), as(250, 50), as(1000, 100)], [100, 50, 50, 75]); }
      assert.strictEqual(PCK.like({ card: { groups: [[{ text: '+120 to Accuracy Rating', kind: 'explicit' }, { text: '+15 to Dexterity', kind: 'fractured' }, { text: '18% increased Rarity of Items found', kind: 'implicit' }]] } }, PCK.scored(r.item, r.picked)), 25, 'twice the accuracy counts as half, and a built-in line is another line');
      { const own = { mods: [{ id: 'a', type: 'skill', text: 'Grants Skill: Level 14 Chaos Bolt', label: 'Grants Skill: Level # Chaos Bolt', value: 14 }, { id: 'b', type: 'explicit', text: 'Loads 2 additional bolts', label: 'Loads an additional bolt', value: 2 }] };
        assert.strictEqual(PCK.like({ card: { props: [['Grants Skill', 'Level 14 Chaos Bolt']], groups: [[{ text: 'Loads an additional bolt', kind: 'explicit' }]] } }, PCK.scored(own, [0, 1])), 75, 'a granted skill counts, and one bolt is half of two'); }
      // limits another run left behind survive a save
      { const file = require('path').join(process.env.LOOTSMITH_DATA, 'cache', 'trade-wait.json'), was = JSON.parse(fs.readFileSync(file, 'utf8')); fs.writeFileSync(file, JSON.stringify({ ...was, other: { until: 9e15, hits: [] } })); ahead += 3600 * 1000 * 7; await PCK.check({ text, rates }); assert.strictEqual(JSON.parse(fs.readFileSync(file, 'utf8')).other?.until, 9e15, 'a saved timeout is kept'); fs.writeFileSync(file, JSON.stringify(was)); }
    } finally { globalThis.fetch = f; Date.now = now; globalThis.setTimeout = wait; } }
  // the newest hour isn't out yet: the older ones are fetched all the same
  { const f = globalThis.fetch, last = Math.floor(Date.now() / 3600000) * 3600 - 3600; globalThis.fetch = async u => { const ts = +String(u).match(/(\d+)$/)[1]; return new Response(JSON.stringify({ next_change_id: ts === last ? ts : ts + 3600, markets: [] })); };
    try { assert((await XC.update('Hourly Test', {})).added > 0, 'older hours are not held up'); } finally { globalThis.fetch = f; fs.rmSync(require('path').join(process.env.LOOTSMITH_DATA, 'cache', 'exchange.json'), { force: true }); } }
  // item changes are noticed: new, renamed and removed, on both trade lists, and the gear lists' new names once the patch is live
  { const { liveNames, lastChange, NAMES_FILE } = require('./update-prices.js'), real = PCK.tradeData, quiet = () => {};
    const lists = (items, other) => { PCK.tradeData = async kind => [{ entries: kind === 'items' ? items.map(type => ({ type })) : [{ id: 'sep', text: 'Heading' }, ...other.map(text => ({ text, image: 'x' }))] }]; };
    const plain = [...Array(20)].map((_, i) => 'Base ' + 'abcdefghijklmnopqrst'[i] + 'x'), game = [...plain, 'Torn Old Jacket', 'Gone Idol', 'Kept Idol'];
    try {
      fs.rmSync(NAMES_FILE, { force: true });
      lists([...plain, 'Torn Old Jacket'], ['Gone Idol', 'Kept Idol']); await liveNames(game, 0, quiet, game); assert.strictEqual(lastChange(), null, 'first run: nothing to tell');
      assert(!(await liveNames(game, 0, quiet, [...game, 'Early Amulet'])).includes('Early Amulet'), 'a gear list ahead of the patch brings no names in'); assert.strictEqual(lastChange(), null);
      lists([...plain, 'Torn New Jacket'], ['Kept Idol', 'Bat Idol']); const now = await liveNames(game, 0, quiet, [...game, 'Early Amulet', 'Bat Idol']);
      for (const n of ['Torn New Jacket', 'Bat Idol', 'Early Amulet', 'Kept Idol']) assert(now.includes(n), 'in: ' + n);
      for (const n of ['Torn Old Jacket', 'Gone Idol', 'Heading']) assert(!now.includes(n), 'out: ' + n);
      const c = lastChange(); assert.deepStrictEqual([c.added, c.removed, c.renamed], [['Bat Idol', 'Early Amulet'], ['Gone Idol'], [['Torn Old Jacket', 'Torn New Jacket']]]);
      await liveNames(game, 0, quiet, [...game, 'Early Amulet', 'Bat Idol']); assert.strictEqual(lastChange().at, c.at, 'told once');
      lists([...plain, 'Torn New Jacket'], []); assert((await liveNames(game, 0, quiet)).includes('Bat Idol'), 'an empty currency list is a hiccup, not a patch');
    } finally { PCK.tradeData = real; fs.rmSync(NAMES_FILE, { force: true }); } }
  // Socket finder: every kind of gear the game names for an augment falls under at least one gear button, or it would vanish there.
  { const src = fs.readFileSync(require('path').join(__dirname, 'index.html'), 'utf8').match(/const SOCKET_GEAR = (\{[\s\S]*?\});/);
    assert(src, 'socket finder gear groups found'); const groups = Object.values(new Function('return ' + src[1].replace(/\/\/.*$/gm, ''))());
    let inf = {}; try { inf = JSON.parse(fs.readFileSync(require('path').join(__dirname, 'cache', 'item-info.json'), 'utf8')); } catch {}
    const slots = new Set(Object.values(inf).flatMap(v => (v.aug || []).map(a => a[0])));
    for (const s of slots) assert(groups.some(g => g.test(s)), 'socket finder covers gear: ' + s); }
  // Keywords: the game's "[Ignite|Ignited]" marks give word forms -> keyword; only capitalised words, and only keywords the game explains.
  { const { keywords } = require('./update-prices.js');
    const k = keywords({ a: { term: 'Ignite', definition: 'Burns [Fire|fire] things.' }, b: { term: 'Presence', definition: 'An area.' }, c: { term: 'Fire', definition: 'Hot.' } },
      { m1: { text: '[Ignite|Ignited] enemies in your [Presence]' }, m2: { text: '[Unknown|Thing] and [Fire|fire]' } }, {});
    assert.deepStrictEqual(k.alias, { Ignited: 'Ignite', Presence: 'Presence' }, 'keyword word forms from game marks');
    assert.strictEqual(k.def.Ignite, 'Burns fire things.', 'keyword explanation as plain text'); }
  // Essences: the shipped list has every essence with what it adds per kind of gear; a broken page is refused.
  { const E = require('./essence-data.js'); global.window = global.window || {}; new Function('window', fs.readFileSync(require('path').join(__dirname, 'essences.js'), 'utf8'))(window);
    assert(window.ESSENCES.length >= 40 && window.ESSENCES.every(r => r[0] && Array.isArray(r[2])), 'essence list shipped');
    assert(window.ESSENCES.some(r => r[0] === 'Essence of the Body' && r[2].some(g => /maximum Life/.test(g[1]))), 'essence effects per gear');
    assert.throws(() => E.build('<html></html>', []), 'bad essence page refused'); }
  // Crafting guide: every omen lands somewhere (its orb, or one of the omen groups, the last of which takes anything).
  { const src = fs.readFileSync(require('path').join(__dirname, 'index.html'), 'utf8').match(/const OMEN_GROUPS = (\[[\s\S]*?\]\]);/);
    assert(src, 'omen groups found'); const groups = new Function('return ' + src[1])();
    assert(groups[groups.length - 1][1].test('anything at all'), 'last omen group catches the rest'); }
  // Crafting guide cards: the omens that no longer drop, all eight desecration omens with the bones, and the league's materials without any price
  assert(/simStart\(r\.item\); simSave\(p\);/.test(fs.readFileSync(require('path').join(__dirname, 'index.html'), 'utf8')), 'an item copied into the simulator is saved at once (this once sat behind a comment)');
  { const page = fs.readFileSync(require('path').join(__dirname, 'index.html'), 'utf8'), src = page.slice(page.indexOf('const OMENS_GONE'), page.indexOf('async function renderCrafting'));
    const { craftCards, OMENS_GONE } = new Function('Craft', 'window', src + ';return { craftCards, OMENS_GONE }')(require('./craft.js'), { ESSENCES: [['Essence of the Abyss', 'x', [['Equipment', 'Mark of the Abyssal Lord']]]] });
    const omen = d => ({ c: 'Omen', desc: 'While this item is active in your inventory your next\n' + d }), inf = { 'Orb of Annulment': { desc: 'Removes', use: 'left click an item' }, 'Chaos Orb': { desc: 'Swaps', use: 'left click an item' }, "Vaal Armourer's Infuser": { desc: 'Improves', use: 'left click an item' },
      'Omen of Light': omen('Orb of Annulment will remove only Desecrated modifiers'), 'Omen of Dextral Annulment': omen('Orb of Annulment will remove only suffix modifiers'), 'Omen of Greater Annulment': omen('Orb of Annulment will remove two modifiers'), 'Omen of Chaotic Rarity': omen('Chaos Orb will replace all Modifiers'), 'Omen of Putrefaction': omen('Desecration attempt will replace all modifiers'),
      'Preserved Rib': { desc: 'Desecrates a Rare Armour' }, 'Preserved Vertebrae': { desc: 'Desecrates a Rare Waystone' }, 'Mystic Alloy': { desc: 'Removes' }, 'Signet Wombgift': { desc: 'Can grow into a Ring on the Genesis Tree' }, 'Crimson Iron': { desc: 'Applies a Forgemark in place of a modifier of your choice\non a Weapon or Quiver' }, 'Bloodvial of Komaki': { desc: 'Applies a Bloodmark in place of a suffix modifier of your choice\non a Weapon' } };
    const cards = craftCards(inf, n => ({ n, ex: n === 'Omen of Chaotic Rarity' ? 5 : null }), ['Orb of Annulment', 'Chaos Orb', "Vaal Armourer's Infuser"], { 'Mystic Alloy': [['Rings', 'x']] }), of = n => cards.find(c => c.n === n), om = n => of(n).om.map(o => o.n);
    assert.deepStrictEqual(om('Orb of Annulment'), ['Omen of Dextral Annulment'], 'no Omen of Light, and none that is gone and unpriced'); assert.deepStrictEqual(om('Omens for desecration').sort(), ['Omen of Light', 'Omen of Putrefaction']); assert(of('Chaos Orb').om[0].gone, 'gone but still traded: marked');
    assert(of('Preserved Rib').v === 'bones' && !of('Preserved Vertebrae') && of('Mystic Alloy').gear.length && of('Essence of the Abyss').note); assert(!of("Vaal Armourer's Infuser") && om('Infusers and Vaal Siphoner').length === 1, 'an infuser shows once');
    assert.strictEqual(of('Forgemarks').om[0].d, 'Forgemark on a Weapon or Quiver'); assert(/^Applies a Forgemark in place/.test(craftCards(inf, n => ({ n }), [], {}, true).find(c => c.n === 'Forgemarks').om[0].d), 'the full sentence for a translation'); assert(om('Bloodvials').length === 1 && om('The Genesis Tree').length === 1);
    assert(['Omen of Corruption', 'Omen of Sinistral Alchemy', 'Omen of Homogenising Coronation'].every(n => OMENS_GONE.test(n)) && !OMENS_GONE.test('Omen of Sinistral Annulment'));
    const draw = new Function('BEAM', page.slice(page.indexOf('function shapeSvg'), page.indexOf('const opt = (v, cur')) + ';return shapeSvg')({}); assert(C.SHAPES.every(s => s === 'Circle' || !draw(s, 'Red', 10).includes('<circle')), 'every map icon shape is drawn'); }
  // Fetched anoint recipes: a changed or broken poe2db page is refused, so it can never replace the last good copy.
  { const A = require('./anoint-data.js');
    for (const bad of ['<html></html>', '<div id="LiquidEmotionsOnlyPassives"></div>']) assert.throws(() => A.build(bad, []), 'bad anoint page refused'); }
  // Bosses guide: every drop and key is an item the game has, no list promises more than 100%, and every line can be shown
  { const { BOSSES, MORE_BOSSES } = require('./boss-data.js'), W = { LOOT_DB: null }; new Function('window', fs.readFileSync('data.js', 'utf8'))(W); const D = W.LOOT_DB, game = new Set([...D.gameNames || [], ...D.uniqueList.map(u => u.name), ...D.uniques.map(u => u.name), ...D.categories.flatMap(c => c.items.map(i => i.name))]);
    const page = fs.readFileSync('index.html', 'utf8'), say = new Function(/const dropRarity = .*/.exec(fs.readFileSync('pc-ui.js', 'utf8'))[0] + ';return dropRarity')();
    assert.deepStrictEqual([null, 100, 41, 17, 3.5, 0.7, -1].map(c => say(c)[1]), ['Not known yet', 'Always', 'Common · 41%', 'Uncommon · 17%', 'Rare · 3.5%', 'Very rare · 0.7%', 'Very rare · under 1%'], 'how rare a drop is, in words');
    for (const b of BOSSES) assert.strictEqual(/^https:\/\/\S+$/.test(b.pic || ''), b.group === 'Pinnacle bosses', 'a picture for each pinnacle boss, and only those: ' + b.name);
    // an item with random lines shows the wiki's short text and its choices; any other keeps the market's lines
    const card = Core.uniqueCard, wiki = { mods: ['+1 to Spirit', '<table class="x"><tr><th class="y"><Random skill></th></tr><tr><td>A<hr style="z">B', 'C</td></tr></table>'] };
    assert.deepStrictEqual(card({ mods: ['1', '2', '3', '4', '5'], lvl: 9 }, wiki), { lvl: 9, mods: ['+1 to Spirit', '(Random skill)'], pick: ['A', 'B\nC'] });
    assert.deepStrictEqual([card({ mods: ['1', '2'] }, wiki).mods, card(null, null), card({ mods: ['1'] }).mods], [['1', '2'], null, ['1']]);
    assert.strictEqual(new Set(BOSSES.map(b => b.name)).size, BOSSES.length, 'each boss once');
    for (const b of BOSSES) { assert(b.where && b.group && (b.one || b.also).length, 'boss card is whole: ' + b.name);
      for (const [n] of [...b.keys, ...b.one || [], ...b.also || [], ...b.run || []]) assert(game.has(n), b.name + ' drops something the game does not know: ' + n);
      if (b.one) { const t = b.one.reduce((s, d) => s + Math.max(0, d[1] || 0), 0); assert(t > 95 && t < 103, b.name + ': one sure drop, but the chances add up to ' + t); } }
    // every sentence, place and name on it is translated (one unique has no Spanish name in the game's data)
    for (const code of ['ru', 'es']) { const w = {}; for (const f of [`lang/${code}-game.js`, `lang/${code}.js`]) new Function('window', 'module', fs.readFileSync(f, 'utf8'))(w); const [game, ui] = Object.values(w), L = require('./lang.js').make(game, ui, code);
      const said = [...BOSSES.flatMap(b => [b.group, b.name, b.where, b.how, ...[...b.keys, ...b.one || [], ...b.also || [], ...b.run || []].flatMap(d => [d[0], d[2]])]), ...Object.values(MORE_BOSSES).flat(2)].filter(x => typeof x === 'string' && x);
      assert.deepStrictEqual([...new Set(said)].filter(x => !L.known(x) && x !== "The Master's Reach"), [], code + ': boss guide translated'); assert.strictEqual(L.T('Rare · 3.5%'), { ru: 'Редко · 3.5%', es: 'Raro · 3.5%' }[code]); } }
  // Map content guide: every item is one the game has, the button finds a boss, and every line is translated
  { const { MAP_CONTENT } = require('./map-data.js'), { BOSSES } = require('./boss-data.js'), W = {}; new Function('window', fs.readFileSync('data.js', 'utf8'))(W); const D = W.LOOT_DB, game = new Set([...D.gameNames || [], ...D.uniqueList.map(u => u.name), ...D.uniques.map(u => u.name), ...D.categories.flatMap(c => c.items.map(i => i.name))]);
    assert.strictEqual(new Set(MAP_CONTENT.map(m => m.id)).size, MAP_CONTENT.length, 'each kind of map content once');
    for (const m of MAP_CONTENT) { assert(m.what && m.facts.length && (m.steps || m.parts), 'map content page is whole: ' + m.name);
      for (const n of [m.icon, ...[...m.keys || [], ...m.get || []].map(d => d[0])]) assert(game.has(n), m.name + ' names something the game does not know: ' + n);
      if (m.boss) assert(BOSSES.some(b => [b.name, b.where].join(' ').toLowerCase().includes(m.boss.toLowerCase())), m.name + ': its button finds no boss'); }
    const lines = []; JSON.stringify(MAP_CONTENT.map(({ id, icon, boss, ...m }) => m), (k, v) => { if (typeof v === 'string') lines.push(v); return v; });
    for (const code of ['ru', 'es']) { const w = {}; for (const f of [`lang/${code}-game.js`, `lang/${code}.js`]) new Function('window', 'module', fs.readFileSync(f, 'utf8'))(w); const [game, ui] = Object.values(w), L = require('./lang.js').make(game, ui, code);
      assert.deepStrictEqual([...new Set(lines)].filter(x => !L.known(x) || (!(x in ui) && / [a-z]{2,}/.test(x.replace(/ (of|the|with) /g, '')))), [], code + ': map content guide translated, sentences word for word'); } }
  // White bases guide: every base exists, each item level it names is where that modifier really starts, and every line is translated
  { const { WHITE_BASES } = require('./bases-data.js'), P = require('./mod-pools.json'), Cr = require('./craft.js'), page = fs.readFileSync('index.html', 'utf8');
    const text = new Function(page.slice(page.indexOf('const baseClass = '), page.indexOf('async function renderBases')) + ';return baseText')(), names = WHITE_BASES.flatMap(g => g.bases.map(b => b[0]));
    assert.strictEqual(new Set(names).size, names.length, 'each white base once');
    for (const g of WHITE_BASES) for (const [n, want, low, say] of g.bases) { const [pool, cls] = P.bases[n] || assert.fail('the game does not know ' + n), mods = P.pools[pool].map(i => P.mods[i]), s = Cr.socketsMost({ cls });
      assert(want >= 1 && want <= 3 && say && low > 0 && low <= g.why[0][0] && ['armour', 'weapon', 'jewellery'].includes(g.kind), 'white base is whole: ' + n);
      assert.strictEqual(Math.max(...mods.map(m => m[3])), g.why[0][0], n + ': the best item level, above which nothing new can roll');
      for (const [l, , words] of g.why) assert.strictEqual(Math.max(...mods.filter(m => m[5].includes(words)).map(m => m[3])), l, `${n}: "${words}" does not start at item level ${l}`);
      assert.strictEqual(g.sockets, s ? s + 1 : undefined, n + ': sockets with one extra');
      const it = PCK.parseItem(text(n, cls, g)); assert.deepStrictEqual([it.base, it.rarity, it.ilvl || 0, it.sockets || 0], [n, 'Normal', g.why[0][0], g.sockets || 0], n + ': the price check reads it');
      PCK._addProps(it); assert(it.mods.some(m => m.id === 'misc.corrupted' && m.option === 'false' && PCK.autoPick(it).includes(it.mods.indexOf(m))), n + ': corrupted copies are left out');
      if (g.sockets) { const at = it.mods.findIndex(m => m.id === 'equipment.rune_sockets'); assert(at >= 0 && !PCK.autoPick(it).includes(at), n + ': elsewhere the sockets line starts off'); assert(PCK.startPick(it, true).includes(at), n + ': the guide asks for the extra socket'); } }
    { const it = PCK.parseItem('Item Class: Body Armours\nRarity: Normal\nSuperior Vile Robe\n--------\nQuality: +20%\nEnergy Shield: 200 (augmented)\n--------\nRequires: Level 65, 121 Int\n--------\nSockets: S S \n--------\nItem Level: 82'); PCK._addProps(it);
      assert.deepStrictEqual(it.mods.map(m => m.id), ['equipment.es', 'type.ilvl', 'req.lvl', 'equipment.rune_sockets', 'type.quality', 'misc.corrupted'], 'a white item’s lines keep their places: saved checks remember them by number'); }
    assert(/baseText\(n, .*\), best: true \}/.test(page) && /best: b\.best === true/.test(fs.readFileSync('server.js', 'utf8')), 'the guide asks for the extra socket from the start');
    { const it = PCK.parseItem(text('Solar Amulet', 'Amulet', WHITE_BASES.find(g => g.name === 'Amulets'), ['+(10-15) to Spirit', 'Never varies'])), at = it.mods.findIndex(m => m.type === 'implicit'); assert.strictEqual(it.mods.filter(m => m.type === 'implicit').length, 1, 'only a stat that rolls'); assert.strictEqual(it.mods[at].text, '+15 to Spirit');
      it.mods[at].id = 'implicit.x'; it.mods[at].value = 15; PCK._addProps(it); assert(PCK.startPick(it, true).includes(at) && !PCK.startPick(it).includes(at), 'the base\'s own stat is asked for in the guide only');
      const lv = it.mods.findIndex(m => m.id === 'type.ilvl'), q = (mins, maxes) => PCK.buildQuery(it, [lv], false, 0.9, mins, 0, maxes).query.filters.type_filters.filters.ilvl; assert.deepStrictEqual([q({}, {}), q({}, { [lv]: 81 }), q({ [lv]: 79 }, { [lv]: 81 }), q({}, { [lv]: 84 })], [{ min: 82 }, { max: 81 }, { min: 79, max: 81 }, { min: 82, max: 84 }], 'item level: a maximum, alone or with a minimum'); }
    // the price panel looks these up around a click, so a box around it must not carry them (data-b there made every line dead)
    assert(!/class="(?:lstbox|ar wb)[^>]*data-(?:b|i)=/.test(page), 'the box around a price check leaves its clicks alone');
    const lines = WHITE_BASES.flatMap(g => [g.name, ...g.why.map(w => w[1]), ...g.bases.map(b => b[3])]);
    for (const code of ['ru', 'es']) { const w = {}; new Function('window', 'module', fs.readFileSync(`lang/${code}.js`, 'utf8'))(w); const ui = Object.values(w)[0], [game] = (x => { new Function('window', 'module', fs.readFileSync(`lang/${code}-game.js`, 'utf8'))(x); return Object.values(x); })({});
      assert.deepStrictEqual(lines.filter(x => !(x in ui) && !(x in game.names)), [], code + ': white bases guide translated'); } }
  // Anoint guide data: every recipe has a name, three known emotions, stat lines, and no two share a combination.
  { global.window = global.window || {}; require('./anoints.js'); const A = window.ANOINTS;
    assert(A.rows.length > 800 && A.emotions.length >= 10, 'anoint recipes load');
    for (const r of A.rows) assert(r[0] && r[1].length === 3 && r[1].every(i => A.emotions[i]) && r[2].length && r[4], 'anoint row is whole: ' + r[0]);
    assert.strictEqual(new Set(A.rows.map(r => r[1].join())).size, A.rows.length, 'each emotion combination gives one notable'); }
  // The lock that keeps websites out: a wrong Host header (DNS rebinding) or a missing token is refused; the app's
  // own page carries the token and works. On a spare port, without start() (no downloads, no key file).
  { const { server, APP_URL } = require('./server.js'), http = require('http'), host = new URL(APP_URL).host;
    await new Promise(ok => server.listen(0, '127.0.0.1', ok));
    const get = (p, h = {}) => new Promise((ok, no) => http.get({ host: '127.0.0.1', port: server.address().port, path: p, headers: { host, ...h } }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => ok([r.statusCode, b])); }).on('error', no));
    try {
      const page = (await get('/'))[1], token = (page.match(/name="lootsmith-token" content="(\w+)"/) || [])[1];
      assert(token, 'the app page carries the token');
      assert.strictEqual((await get('/api/settings', { host: 'evil.example:' + new URL(APP_URL).port, 'x-lootsmith-token': token }))[0], 403, 'wrong host refused');
      assert.strictEqual((await get('/api/settings'))[0], 403, 'no token refused');
      assert.strictEqual((await get('/api/settings', { 'x-lootsmith-token': 'x' + token.slice(1) }))[0], 403, 'wrong token refused');
      assert.strictEqual((await get('/api/settings', { 'x-lootsmith-token': token }))[0], 200, 'the app itself gets in');
      { const was = PCK.check, got = []; PCK.check = async o => { got.push(o.exact); return { item: { mods: [] }, listings: [] }; }; // the page's "exact" reaches the search, and only a real true counts
        try { for (const exact of [true, 'yes']) await new Promise((ok, no) => http.request({ host: '127.0.0.1', port: server.address().port, path: '/api/price', method: 'POST', headers: { host, 'x-lootsmith-token': token } }, r => r.resume().on('end', ok)).on('error', no).end(JSON.stringify({ text: 'Item Class: Rings\nRarity: Rare\nTest Loop\nRuby Ring\n--------\nItem Level: 80', exact }))); } finally { PCK.check = was; }
        assert.deepStrictEqual(got, [true, false], 'exact is passed on'); }
      // settings: a change is stored and sent back, a bad one is refused and changes nothing
      const post = body => new Promise((ok, no) => http.request({ host: '127.0.0.1', port: server.address().port, path: '/api/settings', method: 'POST', headers: { host, 'x-lootsmith-token': token } }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => ok([r.statusCode, JSON.parse(b)])); }).on('error', no).end(JSON.stringify(body)));
      const on = await post({ zoom: 1.25, hotkey: { key: 'F6' }, afkScreen: false }); assert.deepStrictEqual([on[0], on[1].zoom, on[1].hotkey.key, on[1].afkScreen], [200, 1.25, 'F6', false], 'settings saved');
      for (const bad of [{ zoom: 9 }, { hotkey: { key: 'F' } }, { league: 5 }]) assert.strictEqual((await post(bad))[0], 400, 'refused: ' + JSON.stringify(bad));
      assert.strictEqual(on[1].gearHotkey.key, 'F7', 'the gear check key follows the price check key'); assert.strictEqual((await post({ gearHotkey: { key: 'F6' } }))[0], 400, 'both checks can\'t share a key');
      assert.strictEqual((await post({ gearHotkey: { key: 'F9' } }))[1].gearHotkey.key, 'F9'); assert.strictEqual((await post({ hotkey: { key: 'F9' } }))[0], 400); assert.strictEqual((await post({ gearHotkey: null }))[1].gearHotkey.key, 'F7'); { const h = (await post({}))[1].stashHotkey, m = await post({ mark: false, markPin: 1, markAt: { x: 4.6, y: 9 } }); assert.strictEqual((await post({ hotkey: h }))[0], 200, 'a key it only borrowed is free to take'); await post({ hotkey: { key: 'F6' } }); await post({ stashHotkey: { key: 'F9' } }); assert.strictEqual((await post({ gearHotkey: { key: 'F9' } }))[0], 400); await post({ stashHotkey: null }); assert.deepStrictEqual([m[1].mark, m[1].markPin, m[1].markAt], [false, true, { x: 5, y: 9 }]); assert.strictEqual((await post({ markAt: { x: 'a' } }))[0], 400); await post({ mark: true, markPin: false, markAt: null }); }
      // saved price checks: the same item replaces its older copy, the list stops at 50, a broken file is kept aside
      { const F = require('path').join(TEST_DATA, 'saved-checks.json'), at = (body, method = 'POST') => new Promise((ok, no) => http.request({ host: '127.0.0.1', port: server.address().port, path: '/api/saved', method, headers: { host, 'x-lootsmith-token': token } }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => ok([r.statusCode, JSON.parse(b)])); }).on('error', no).end(body && JSON.stringify(body)));
        const ring = n => ({ text: `Item Class: Rings\nRarity: Rare\nBand ${n}\nRuby Ring\n--------\nItem Level: 80` }); await at({ body: { ...ring(0), mins: { 3: 26 } }, ex: 5 });
        const [code, two] = await at({ body: { ...ring(0), mins: { 3: 30 }, evil: 1 }, ex: 7 }); assert(code === 200 && two.length === 1 && two[0].ex === 7 && two[0].name === 'Band 0' && two[0].body.mins[3] === 30 && !two[0].body.evil, 'saved again: the new choices');
        for (let n = 1; n < 50; n++) await at({ body: ring(n) }); assert.strictEqual((await at({ body: ring(50) }))[0], 400, 'the list is full at 50'); assert.strictEqual((await at({ body: { ...ring(0) } }))[1].length, 50, 'but one already in it can be saved again');
        const l = (await at(null, 'GET'))[1]; assert(new Set(l.map(x => x.id)).size === 50 && (await at({ remove: l[0].id }))[1].length === 49, 'one is removed'); assert.strictEqual((await at({ body: {} }))[0], 400, 'nothing to save');
        fs.writeFileSync(F, '{broken'); assert.deepStrictEqual((await at(null, 'GET'))[1], []); assert.strictEqual(fs.readFileSync(F + '.bad', 'utf8'), '{broken', 'an unreadable list is kept aside'); }
      const kept = JSON.parse(fs.readFileSync(require('path').join(TEST_DATA, 'cache', 'settings.json'), 'utf8')); assert.deepStrictEqual([kept.zoom, kept.hotkey.key, kept.league], [1.25, 'F6', null], 'a refused change leaves the file alone');
      // the saved profile is put into the page as it is: "$&" and "$'" mean something to String.replace
      fs.writeFileSync(require('path').join(TEST_DATA, 'profile.json'), JSON.stringify({ name: "a$&b$'c$`d</script>" }));
      const mine = (await get('/'))[1]; assert(mine.includes("window.SAVED_PROFILE = {\"name\":\"a$&b$'c$`d\\u003c/script>\"}") && mine.split('<!DOCTYPE html>').length === 2 && !mine.includes('<!--TOKEN-->'), 'a $ in your filter name survives');
      { const F = require('path').join(TEST_DATA, 'profile.json'); for (const bad of ['{"name":"cut o', 'alert(1)', '']) { fs.writeFileSync(F, bad); assert((await get('/'))[1].includes('window.SAVED_PROFILE = null;'), 'a damaged filter file never runs as script'); } fs.rmSync(F); }
      // the reason reaches the page: a sound that is too big, and a refresh with nothing to download
      const send = (path, body) => new Promise((ok, no) => http.request({ host: '127.0.0.1', port: server.address().port, path, method: 'POST', headers: { host, 'x-lootsmith-token': token } }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => ok([r.statusCode, JSON.parse(b).error])); }).on('error', no).end(body));
      assert.deepStrictEqual(await send('/api/sounds?name=x', Buffer.alloc(12 * 1024 * 1024)), [400, 'That file is over 5 MB. Use a short sound.']); assert.deepStrictEqual(await send('/api/settings', 'x'.repeat(50000)), [400, 'too large']);
      { const f = globalThis.fetch; globalThis.fetch = async () => { throw new Error('offline'); }; try { assert.deepStrictEqual(await send('/api/refresh', '{}'), [400, 'nothing could be downloaded']); } finally { globalThis.fetch = f; } }
    } finally { server.close(); } }
  // the website (tools/build-web.js): every file the page loads is shipped, and its data files are the ones the hourly job writes
  // the installer holds every file the app loads, and only the listed sites open from it
  { const files = require('./package.json').build.files, inside = f => files.some(x => new RegExp('^' + x.replace(/[.]/g, '\\.').replace('*', '[^/]*') + '$').test(f)), read = f => fs.readFileSync(f, 'utf8');
    for (const f of files.filter(f => f.endsWith('.js') && f !== 'data.js')) for (const [, r] of read(f).matchAll(/require\('\.\/([^']+)'\)/g)) assert(inside(r), f + ' needs ' + r + ' in the installer');
    for (const [, f] of read('server.js').split('const STATIC = {')[1].split('};')[0].matchAll(/: '([^']+)'/g)) assert(inside(f), 'the installer ships ' + f);
    const safe = eval(read('app.js').match(/const SAFE_LINK = (\/.+\/);/)[1]); assert(safe.test('https://poe2db.tw/us/Ignite') && safe.test('https://www.pathofexile.com/trade2') && safe.test(read('index.html').match(/https:\/\/discord\.gg\/\w+/)[0]) && !['https://poe2db.tw.evil.com/', 'https://discord.gg/other', 'http://poe2db.tw/', 'https://evil.com/https://poe2db.tw/', 'file:///C:/x'].some(u => safe.test(u)), 'only the listed sites open'); }
  // Russian and Spanish: a copied item reads the same as its English twin, the game's log counts, and texts keep their numbers and plurals
  { const ITEMS = {
      ru: a => 'Класс предмета: Кольца\nРедкость: Редкий\nDoom Loop\nЗолотое кольцо\n--------\nТребуется: Уровень 40\n--------\nУровень предмета: 75\n--------\n{ Свойство-префикс "' + a + '" (Уровень: 13) — Здоровье }\n+15(10-19) к максимуму здоровья\n--------\nОсквернено',
      es: a => 'Clase de objeto: Anillos\nRareza: Raro\nDoom Loop\nAnillo de oro\n--------\nRequiere: Nivel 40\n--------\nNivel de objeto: 75\n--------\n{ Mod. de prefijo "' + a + '" (Grado: 13) — Vida }\n+15(10-19) a la vida máxima\n--------\nCorrupto' };
    const en = PCK.parseItem('Item Class: Rings\nRarity: Rare\nDoom Loop\nGold Ring\n--------\nRequires: Level 40\n--------\nItem Level: 75\n--------\n{ Prefix Modifier "Hale" (Tier: 13) — Life }\n+15(10-19) to maximum Life\n--------\nCorrupted');
    const parts = s => [...new Set(s.replace(/\{(\d+)\|[^}]*\}/g, '{$1}').match(/\{\d+\}|<\/?\d+\/?>/g) || [])], keys = {};
    for (const l of Object.keys(ITEMS)) {
      const { LANG_GAME } = require('./lang/' + l + '-game.js'), { LANG_UI } = require('./lang/' + l + '.js'), it = PCK.parseItem(ITEMS[l](LANG_GAME.affixes.Hale[0]));
      for (const k of ['cls', 'rarity', 'base', 'ilvl', 'req', 'corrupted']) assert.deepStrictEqual(it[k], en[k], l + ' item: ' + k); assert.strictEqual(it.mods[0].text, en.mods[0].text); assert.strictEqual(it.mods[0].tier, en.mods[0].tier);
      keys[l] = Object.keys(LANG_UI).sort();
      for (const [k, v] of Object.entries(LANG_UI)) for (const p of parts(v)) assert(k.includes(p), l + ' text asks for ' + p + ', which the English lacks: ' + k);
      for (const [k, v] of Object.entries(LANG_UI)) for (const [, w] of v.matchAll(/\{\d+\|([^}]*)\}/g)) assert.strictEqual(w.split('|').length, l === 'es' ? 2 : 3, l + ' plural forms: ' + k);
    }
    assert.deepStrictEqual(keys.es, keys.ru, 'Spanish and Russian translate the same texts');
    // one Spanish wording for two English modifiers: the one this base can roll
    const stun = c => PCK.parseItem('Clase de objeto: ' + c[0] + '\nRareza: Raro\nX\n' + c[1] + '\n--------\nNivel de objeto: 75\n--------\nAcumulación de aturdimiento aumentada un 25%').mods[0].text, name = require('./lang/es-game.js').LANG_GAME.names;
    assert.strictEqual(stun(['Mazas a una mano', name['Wooden Club']]), 'Causes 25% increased Stun Buildup'); assert.strictEqual(stun(['Joyas', name.Ruby]), '25% increased Stun Buildup');
    // one name for two bases: the requirements tell which, also when a modifier raised the level or lowered the rest
    { const of = (l, name, req, more = '') => PCK.parseItem((l === 'es' ? `Clase de objeto: Arcos\nRareza: Raro\nX\n${name}\n--------\nRequiere: Nivel ${req}` : `Класс предмета: Самострелы\nРедкость: Редкий\nX\n${name}\n--------\nТребуется: Уровень ${req}`) + '\n--------\n' + (l === 'es' ? 'Nivel de objeto' : 'Уровень предмета') + ': 81' + more).base, bow = name['Zealot Bow'], arb = require('./lang/ru-game.js').LANG_GAME.names['Infernal Crossbow'];
      assert.strictEqual(name['Fanatic Bow'], bow); assert.deepStrictEqual([of('es', bow, '39, 70 Des'), of('es', bow, '65, 70 Des'), of('es', bow, '79, 163 Des'), of('es', bow, '79, 106 Des', '\n--------\nRequisitos de atributos reducidos un 35%'), of('ru', arb, '77, 89 Сила, 89 Ловк')], ['Zealot Bow', 'Zealot Bow', 'Fanatic Bow', 'Fanatic Bow', 'Infernal Crossbow']);
      const r = PCK.parseItem('Clase de objeto: Cascos\nRareza: Raro\nX\n' + bow + '\n--------\nNivel de objeto: 81\n--------\nRequiere 2 enemigos menos para estar rodeado'); assert(/Surrounded/.test(r.mods[0]?.text), 'a modifier that starts like the requirements line'); }
    const J = require('./journal.js'), up = l => { const m = J.LEVEL_UP.exec(l); return [m[1], J.heroClass(m), m[3]]; };
    for (const l of [': Hero_One (Witch) is now level 80', ': Hero_One (Ведьма) достигает 80 уровня', ': Hero_One (Bruja) es ahora nivel 80']) assert.deepStrictEqual(up(l), ['Hero_One', 'Witch', '80']);
    assert(J.JOINED.test(': Pal присоединился.') && J.JOINED.test(': Pal se unió al área.'));
    { const L = require('./lang.js'), a = ['a', 'b', 'c']; assert.deepStrictEqual(['1', '3', '1,005', '21', 'Free: 2 prefixes, 3', 'Free: 5', '2.5'].map(n => L.plural(n, a)), ['a', 'b', 'c', 'a', 'b', 'c', 'b']); }
    const L = require('./lang.js').make({ names: { 'Divine Orb': 'Божественная сфера' }, texts: {}, affixes: {}, shown: [], stats: [] }, { '{0} item{1}': '{0} {0|предмет|предмета|предметов}', 'Copy {0}': 'Копировать: {0}' });
    assert.deepStrictEqual(['1 item', '3 items', '11 items', '21 items', 'Copy Divine Orb', 'Great item', 'Hero_One'].map(x => L.T(x)), ['1 предмет', '3 предмета', '11 предметов', '21 предмет', 'Копировать: Божественная сфера', 'Great item', 'Hero_One']);
    const E = require('./lang.js').make({ names: {}, texts: {}, affixes: {}, shown: [], stats: [] }, { '{0} item{1}': '{0} {0|objeto|objetos}', Low: 'Total', Total: 'Suma' }, 'es');
    assert.deepStrictEqual(['1 item', '21 items', 'Low', 'Total'].map(x => E.T(x)), ['1 objeto', '21 objetos', 'Total', 'Total'], 'a Spanish text is not translated again');
    { const M = require('./lang.js').make({ names: {}, texts: {}, shown: [], stats: [] }, { Low: 'Total', Total: 'Suma' }, 'es'); assert.strictEqual(M.T('Low\nLow'), 'Total\nTotal'); assert.strictEqual(M.T('Total\nTotal'), 'Total\nTotal', 'nor is a list of lines'); }
    // texts put together while the app runs: every part is translated, in both languages
    const PAIRS = { es: [['90 found, showing 60: type more of the name. Drag one into any tier, or click it.', '90 encontrados, se muestran 60: escribe más del nombre. Arrastra uno a cualquier nivel o haz clic en él.'], ['12 fit this item. They need a socket: add one with an Artificer’s Orb.', 'Compatibles con este objeto: 12. Necesitan un engarce: agrega uno con un orbe del artesano.'], ['2 free prefixes', 'Libres: 2 (prefijos)'], ['1 free suffix', 'Libre: 1 (sufijo)'], ['1–10 of about 25', '1–10 de unos 25'], ['1–10 of the 20 cheapest', '1–10 de los 20 más baratos'], ['T2, too low', 'T2, demasiado bajo'], ['below 60: 4 trials', 'por debajo de 60: 4 pruebas'], ['Search prefixes for Ruby Ring…', 'Buscar prefijos para Anillo de rubí…'], ['Sockets: 2+, Item level: 82+, Base stat: 15+', 'Engarces: 2+, nivel de objeto: 82+, atributo de la base: 15+'], ['Iron Ring, white or blue only — Item level: 82+ — in Personal (added by you)', 'Anillo de hierro, solo blanco o azul — Nivel de objeto: 82+ — en Personal (agregado por ti)']],
      ru: [['90 found, showing 60: type more of the name. Drag one into any tier, or click it.', 'Найдено: 90, показано 60: введите название точнее. Перетащите любой предмет в нужный тир или нажмите на него.'], ['12 fit this item. They need a socket: add one with an Artificer’s Orb.', 'Подходящих для этого предмета: 12. Им нужно гнездо: добавьте его сферой астромантии.'], ['2 free prefixes', 'Свободно: 2 (префиксы)'], ['1 free suffix', 'Свободно: 1 (суффикс)'], ['1–10 of about 25', '1–10 из примерно 25'], ['1–10 of the 20 cheapest', '1–10 из 20 самых дешёвых'], ['T2, too low', 'T2, ниже нужного'], ['below 60: 4 trials', 'ниже 60: 4 испытания'], ['Search suffixes for Ruby Ring…', 'Поиск суффиксов: Кольцо с рубином…'], ['Sockets: 2+, Item level: 82+, Base stat: 15+', 'Гнёзда: 2+, уровень предмета: 82+, свойство базы: 15+'], ['Iron Ring, white or blue only — Item level: 82+ — in Personal (added by you)', 'Железное кольцо, только белый или синий — Уровень предмета: 82+ — тир «Личный» (добавлено вами)']] };
    const read = f => fs.readFileSync(f, 'utf8'), tips = [...read('tips.js').matchAll(/^  \['[^']+', (['"])(.*)\1\],/gm)].map(m => m[2].replace(/\\'/g, "'").replace('{key}', 'Ctrl + D')), foots = [...new Set(read('overlay.html').match(/(Click|Paste|Hover a) [^'<]*?Esc closes/g))].flatMap(f => [f, f.replace('Esc closes', '✕ closes')]);
    assert(tips.length > 20 && tips.some(t => t.includes('Ctrl + D')) && foots.length === 12);
    const policy = [...read('web/policy.html').split('<body>')[1].matchAll(/<(p|li|h[1-3])\b[^>]*>([\s\S]*?)<\/\1>/g)].map(m => { const open = []; let n = 0; return m[2].replace(/<(\/?)\w+[^>]*>/g, (x, end) => end ? `</${open.pop()}>` : (open.push(++n), `<${n}>`)).replace(/\s+/g, ' ').trim(); });
    for (const [l, pairs] of Object.entries(PAIRS)) {
      const full = require('./lang.js').make(require('./lang/' + l + '-game.js').LANG_GAME, require('./lang/' + l + '.js').LANG_UI, l);
      for (const [en, want] of pairs) assert.strictEqual(full.T(en), want);
      for (const t of [...tips, ...foots, ...policy, ...[...read('web/index.html').matchAll(/<h2>([^<]+)<\/h2>/g)].map(m => m[1])]) assert.notStrictEqual(full.T(t), t, l + ' has no words for: ' + t);
    } }
  { const s = fs.readFileSync('index.html', 'utf8').match(/<dialog id="dlgSettings"[\s\S]*?<\/dialog>/)[0], sw = s.split('<section id="set-onoff"')[1].split('</section>')[0], n = (x, r) => (x.match(r) || []).length;
    assert(n(s, /class="sw"/g) === n(sw, /class="sw"/g) && n(sw, /<i>On<\/i>/g) === n(sw, /class="sw"/g) && n(sw, /<i>Off<\/i>/g) === n(sw, /class="sw"/g), 'Settings: every switch is on the On and off page and says what both do'); }
  { const page = fs.readFileSync('index.html', 'utf8'), { APP_FILES } = require('./tools/build-web.js'), { FILES } = require('./tools/web-data.js');
    const { EXE_MARK, direct, langTag } = require('./tools/build-web.js'), front = fs.readFileSync('web/index.html', 'utf8');
    assert.strictEqual(front.split(EXE_MARK).length - 1, 4, 'every website download button gets the direct installer link');
    assert.strictEqual(direct(front, 'https://x/a.exe').split('href="https://x/a.exe" data-exe').length - 1, 4, 'and stays marked, so a click still shows the install steps');
    // which language the website opens in: the link's choice, then yours, also where the browser blocks storage
    { const opens = (search, saved, blocked) => { let out = ''; const no = () => { throw new Error('blocked'); }; require('vm').runInNewContext(langTag(['LL.js']).replace(/^<script>|<\/script>$/g, ''), { location: { search }, localStorage: { getItem: () => blocked ? no() : saved, setItem: (k, v) => { if (blocked) no(); saved = v; } }, document: { write: x => { out += x; } } }); return [/start\("(\w+)"\)/.exec(out)?.[1] || 'en', saved]; };
      assert.deepStrictEqual([opens('', 'es'), opens('?lang=ru', 'es'), opens('?lang=en', 'ru'), opens('?lang=ru', null, true), opens('', null, true)], [['es', 'es'], ['ru', 'ru'], ['en', 'en'], ['ru', null], ['en', null]]); }
    assert.equal(Core.forConsole('    CustomAlertSoundOptional "lootsmith_doom_gong.mp3" 300\n    CustomAlertSoundOptional "lootsmith_my_a.wav" 80\n    CustomAlertSoundOptional "lootsmith_doom_gong.mp3" 90\n    PlayAlertSound 6 300'), '    PlayAlertSound 1 300\n    PlayAlertSound 2 80\n    PlayAlertSound 1 90\n    PlayAlertSound 6 300', 'consoles have no sound files');
    assert(page.includes('<!--TOKEN-->'), 'index.html keeps the marker the app and the website both fill in');
    for (const src of [...page.matchAll(/<script src="([^"]+)"/g)].map(m => m[1])) assert(APP_FILES.includes(src) || FILES[src], 'website ships ' + src);
    { const h = fs.readFileSync('help.js', 'utf8'), ids = new Set([...h.matchAll(/^    \['(\w+)', '/gm)].map(m => m[1])), to = [...h.matchAll(/\bgo\('(\w+)'/g)].map(m => m[1]);
      assert(ids.size === 14 && to.length && to.every(x => ids.has(x)), 'guide: every link leads to a chapter'); }
    // every picture the guide shows is served by the app and shipped to the website
    for (const [, n] of fs.readFileSync('help.js', 'utf8').matchAll(/fig\('(\w+)'\)/g)) { const f = `help/${n}.jpg`; assert(fs.existsSync(f) && APP_FILES.includes(f) && fs.readFileSync('server.js', 'utf8').includes(`'/${f}': '${f}'`), 'guide picture ' + f); }
    const web = JSON.parse(/const WEB_FILES = (\{[^}]+\})/.exec(page)[1].replace(/(\w+):/g, '"$1":').replace(/'/g, '"'));
    for (const f of Object.values(web)) assert(FILES[f] || (f === 'data/mods.json' && fs.readFileSync('tools/web-data.js', 'utf8').includes(`'${f}'`)), 'the hourly job writes ' + f);
    assert(!/refresh failed/.test(fs.readFileSync('tools/web-data.js', 'utf8')), 'old prices in one new league don’t stop the whole website');
    assert(!/['"]\/sounds\//.test(page), 'sound paths are relative, so they work in a sub-folder on the website'); }
  // price panel (pc-ui.js): a different item never keeps the last item's panel, and a slow answer for an old item is dropped
  { let answer; const el = { innerHTML: '', querySelector: () => el.innerHTML.includes('pc-val') ? { classList: { add() {}, remove() {} } } : null };
    const ctx = { document: { querySelector: () => ({ content: 't' }), head: { insertAdjacentHTML() {} }, createElement: () => ({ remove() {} }), addEventListener() {} }, addEventListener() {}, clearTimeout, setInterval, clearInterval, localStorage: { getItem: () => null, setItem() {} },
      fetch: () => new Promise(r => { answer = r; }), window: {} };
    require('vm').runInNewContext(fs.readFileSync('pc-ui.js', 'utf8'), ctx);
    // gear check: a tier that is too low doesn't count, and it is scored against what one item can hold
    { const c = { P: { max: 3 }, S: { max: 3 }, own: [{ key: 'P|life', tier: 3 }, { key: 'S|fire', tier: 5 }] }, g = w => { const r = ctx.window.PC.gearScore(c, w); return [r.word, r.hits, r.most].join(); };
      assert(g({ 'P|life': [3, 8], 'S|fire': [0, 8] }) === 'Perfect,2,2' && g({ 'P|life': [2, 8], 'S|fire': [0, 8] }) === 'Good,1,2' && g({ 'P|mana': [0, 8] }) === 'Not for you,0,1', 'gear check verdicts');
      assert(g(Object.fromEntries(['P|life', 'P|a', 'P|b', 'P|c', 'P|d'].map(k => [k, [0, 8]]))) === 'Weak,1,3', 'gear check counts what an item can hold'); }
    // the chance of a wanted modifier follows the tier you accept, and only counts tiers the item can roll
    { const m = { tier: 2, chance: 9, tiers: [[80, '', null], [60, '', 2], [40, '', 3], [1, '', 4]] }, at = t => ctx.window.PC.chanceAt(m, t);
      assert.deepStrictEqual([0, 2, 3, 4, 1].map(at), [9, 2, 5, 9, null], 'a better tier has a lower chance'); }
    const PC = ctx.window.PC || ctx.PC, fail = msg => answer({ ok: false, json: async () => ({ error: msg }) });
    el.innerHTML = '<div class="pc-val">item A</div>'; el._pcItem = 'A';
    const b = PC.check(el, { text: 'B' }); assert(!el.innerHTML.includes('item A'), 'a new item clears the last one at once');
    const slowB = answer; const c = PC.check(el, { text: 'C' }); slowB({ ok: false, json: async () => ({ error: 'old B error' }) }); await b;
    assert(!el.innerHTML.includes('old B error'), "an old item's late answer is dropped");
    fail('busy'); await c; assert(el.innerHTML.includes('busy') && !el.innerHTML.includes('item A'), 'a refused search shows why, not the last item');
    // "sell fast at" always undercuts, also when the price is a small part of the chosen currency
    PC.setCurrencies({ divine: { ex: 400 } });
    for (const id of ['auto', 'exalted', 'divine']) { PC.setPriceIn(id); for (const ex of [0.04, 0.1, 0.5, 1, 9.99, 20, 39, 390, 405, 5000]) { const at = PC.listAt(ex); assert(at > 0 && at < ex, `${id}: ${ex} ex lists under it, not at ${at}`); } }
    PC.setPriceIn('divine'); assert(Math.abs(PC.listAt(20) - 19.2) < 1e-9, '0.05 divine lists at 0.048, not 0.1'); }
  // crafting simulator (craft.js)
  { const C = require('./craft.js'), pc = require('./pricecheck.js'), p = JSON.parse(JSON.stringify(pc.modPools())), start = (b, l = 80) => C.start(p, b, l), go = (it, n, ...om) => C.use(p, it, n, om), why = (it, n, ...om) => C.blocked(p, it, n, om);
    const sides = i => ['P', 'S'].map(s => i.mods.filter(m => C.slotOf(p, m) === s).length), rare = (b, l) => { const it = go(start(b, l), 'Orb of Alchemy').item; return why(it, 'Exalted Orb') ? it : go(it, 'Exalted Orb').item; }, full = b => { let it = rare(b); while (!why(it, 'Exalted Orb')) it = go(it, 'Exalted Orb').item; return it; };
    const ring = start('Ruby Ring'); assert(why(ring, 'Exalted Orb') && why(ring, 'Orb of Augmentation') && !why(ring, 'Orb of Transmutation') && !why(ring, 'Orb of Alchemy') && why(ring, 'Nothing Orb'), 'what works on a white item');
    const legal = (it, base) => { const g = it.mods.flatMap(m => m.n == null ? [] : p.mods[m.n][1]); assert(new Set(g).size === g.length, 'never two of one kind on ' + base); const most = it.rarity === 'Magic' ? 1 : base === 'Ruby' ? 2 : 3; assert(sides(it).every(n => n <= most), 'no more than the item can hold'); assert(it.mods.every(m => !/\(/.test(m.text)), 'every range is rolled'); };
    for (const base of ['Ruby Ring', 'Ruby', 'Rusted Greathelm', 'Twilight Longsword']) for (let i = 0; i < 40; i++) { // the usual path, many times
      let it = go(start(base), 'Orb of Transmutation').item; assert(it.rarity === 'Magic' && it.mods.length === 1); it = go(it, 'Orb of Augmentation').item; assert.deepStrictEqual(sides(it), [1, 1], 'a Magic item holds one of each'); assert(why(it, 'Orb of Augmentation') === 'No free slot left');
      it = go(it, 'Regal Orb').item; assert(it.rarity === 'Rare' && it.mods.length === 3); const most = base === 'Ruby' ? 4 : 6; while (!why(it, 'Exalted Orb')) it = go(it, 'Exalted Orb').item; assert.deepStrictEqual(sides(it), [most / 2, most / 2], base + ' fills up'); legal(it, base); assert(it.mods.every(m => p.mods[m.n][3] <= 80), 'allowed at this item level');
      const c = go(it, 'Chaos Orb'); assert(c.item.mods.length === most && c.added.length === 1 && c.removed.length === 1); assert(go(it, 'Orb of Annulment').item.mods.length === most - 1); assert(it.mods.length === most, 'the item given is left alone'); assert(go(start(base), 'Orb of Alchemy').item.mods.length === 4); }
    // Greater and Perfect orbs skip low tiers, but never a modifier's best one
    { const r = { ...ring, rarity: 'Rare' }, perfect = C.options(p, r, 50).list.map(x => p.mods[x[0]]), all = C.options(p, r).list.map(x => p.mods[x[0]]), best = m => all.every(o => o[2] !== m[2] || o[3] <= m[3]);
      assert(C.TOOLS['Perfect Exalted Orb'].min === 50 && perfect.length < all.length && perfect.every(m => m[3] >= 50 || best(m)) && new Set(perfect.map(m => m[2])).size === new Set(all.map(m => m[2])).size, 'Perfect orbs'); }
    // everything with a name works or says why, on every kind of item, with and without its omens
    { const names = [...Object.keys(C.TOOLS), ...Object.keys(p.craft.made)], bases = [...new Map(Object.entries(p.bases).map(([n, b]) => [b[1], n])).values()]; assert(names.length > 140 && bases.length > 30);
      for (const b of bases) for (const it of [start(b), ...(C.blocked(p, start(b), 'Orb of Alchemy') ? [] : [rare(b), full(b)])]) for (const n of names) for (const om of [[], ...Object.keys(C.OMENS).filter(o => C.OMENS[o].on === C.tool(p, n).op).map(o => [o])]) {
        if (C.blocked(p, it, n, om)) continue; const r = C.use(p, it, n, om, Math.random, C.markable(it)[0]); if (!['alch'].includes(C.tool(p, n).op)) C.chances(p, it, n, om); if (r.item.locked !== 'Corrupted') legal(r.item, p.bases[b][1] === 'Jewel' ? 'Ruby' : b); assert(!r.item.mods.includes(undefined) && !r.added.includes(undefined) && !r.removed.includes(undefined), n + ' on ' + b); } }
    for (let i = 0; i < 40; i++) {
      const it = full('Ruby Ring'), open = go(go(it, 'Orb of Annulment').item, 'Orb of Annulment').item;
      // omens
      for (const [o, s] of [['Sinistral', 'P'], ['Dextral', 'S']]) { assert(go(it, 'Orb of Annulment', `Omen of ${o} Annulment`).removed.every(m => C.slotOf(p, m) === s)); assert(go(it, 'Chaos Orb', `Omen of ${o} Erasure`).removed.every(m => C.slotOf(p, m) === s)); const om = `Omen of ${o} Exaltation`; if (!why(open, 'Exalted Orb', om)) { const r = go(open, 'Exalted Orb', om, 'Omen of Light'); assert(C.slotOf(p, r.added[0]) === s); assert.deepStrictEqual(r.omens, [om], 'only the omens it uses are used up'); } }
      assert(go(open, 'Exalted Orb', 'Omen of Greater Exaltation').added.length === 2); { const r = go(it, 'Chaos Orb', 'Omen of Whittling').removed[0]; assert(it.mods.every(m => p.mods[m.n][3] >= p.mods[r.n][3]), 'Whittling takes the lowest'); }
      { const r = go({ ...it, implicits: [{ from: '+(20-30)% to Fire Resistance', text: '+5% to Fire Resistance' }] }, 'Divine Orb', 'Omen of the Blessed').item; assert.deepStrictEqual(r.mods, it.mods); assert(/^\+[23]\d% to Fire/.test(r.implicits[0].text), 'only the implicit'); const h = go(it, 'Divine Orb', 'Omen of Sanctification').item; assert(h.locked === 'Sanctified' && why(h, 'Chaos Orb')); }
      // essences and alloys: the promised modifier, and only one crafted modifier on an item
      const magic = go(start('Ruby Ring'), 'Orb of Transmutation').item; if (!why(magic, 'Essence of the Body')) { const r = go(magic, 'Essence of the Body'); assert(r.item.rarity === 'Rare' && /maximum Life/.test(r.added[0].text) && r.added[0].crafted); assert(/crafted/.test(why(r.item, 'Swift Alloy'))); }
      assert(why(it, 'Essence of the Body') === 'Only on a Magic item' && why(ring, 'Perfect Essence of the Body') === 'Not for this kind of item'); if (!why(it, 'Swift Alloy')) { const r = go(it, 'Swift Alloy'); assert(/^\d% increased Attack Speed$/.test(r.added[0].text) && sides(r.item).join() === '3,3', 'an alloy makes room on its own side'); }
      // desecration: hidden, then one of three, at least one of them only from desecration
      { const b = go(it, 'Ancient Collarbone'); assert(b.removed.length === 1 && b.item.mods.some(m => m.hidden) && /already/.test(why(b.item, 'Preserved Collarbone')) && why(it, 'Preserved Rib') && /item level 64/.test(why(it, 'Gnawed Collarbone'))); const at = b.item.mods.findIndex(m => m.hidden), o = C.reveal(p, b.item, at); assert(o.length === 3 && new Set(o.map(n => p.mods[n][2])).size === 3 && o.every(n => p.mods[n][0] === b.item.mods[at].slot));
        const own = new Set(p.craft.des[p.bases['Ruby Ring'][0]]); assert(o.some(n => own.has(n)), 'one is only from desecration'); const c = C.choose(p, b.item, at, o[0]).item; legal(c, 'Ruby Ring'); assert(c.mods[at].des && !c.mods[at].hidden); const l = go(c, 'Orb of Annulment', 'Omen of Light'); assert(l.removed[0].des, 'Omen of Light');
        const lich = go(it, 'Preserved Collarbone', 'Omen of the Liege').item, k = lich.mods.findIndex(m => m.hidden); assert(C.reveal(p, lich, k).some(n => /Amanamu/.test(p.mods[n][4])), 'the lich you asked for'); assert(go(b.item, 'Chaos Orb', 'Omen of Whittling').removed.every(m => m.hidden || p.mods[m.n][3] === 1), 'an unrevealed modifier counts as the lowest level'); const rot = go(it, 'Preserved Collarbone', 'Omen of Putrefaction').item; assert(rot.mods.length === 6 && rot.mods.every(m => m.hidden) && rot.locked === 'Corrupted'); }
      // fracture, corruption
      { const f = go(it, 'Fracturing Orb').item, m = f.mods.find(x => x.fixed); assert(why(f, 'Fracturing Orb') && ['Chaos Orb', 'Orb of Annulment', 'Orb of Alchemy'].every(n => why(f, n) || go(f, n).item.mods.includes(m)) && go(f, 'Divine Orb').item.mods.includes(m), 'a fractured modifier stays'); const v = go(it, 'Vaal Orb').item; assert(v.locked === 'Corrupted' && why(v, 'Chaos Orb') && why(v, 'Vaal Orb')); const a = go(v, "Architect's Orb").item; assert(a.gone ? why(a, "Architect's Orb") : a.twice && a.enchants.length); }
      // Hinekora's Lock: what it shows is what you get, once
      { const l = go(it, "Hinekora's Lock").item, a = go(l, 'Chaos Orb'), b = go(l, 'Chaos Orb'); assert.deepStrictEqual(a, b); assert(a.item.seed === undefined && l.seed !== undefined); } }
    // quality, sockets
    { const it = { ...ring, rarity: 'Rare', mods: [{ n: p.mods.findIndex(m => m[4] === 'Robust' && /maximum Life/.test(m[5])), text: '+90 to maximum Life' }] }, q = go(it, 'Flesh Catalyst').item; assert(C.shown(p, q, q.mods[0]) === '+108 to maximum Life' && C.shown(p, go(it, "Tul's Catalyst").item, q.mods[0]) === '+90 to maximum Life', 'a catalyst raises its own kind'); assert(!go(q, 'Exalted Orb', 'Omen of Catalysing Exaltation').item.quality && why(it, 'Exalted Orb', 'Omen of Catalysing Exaltation'));
      const helm = start('Rusted Greathelm'), s = go(helm, "Artificer's Orb").item; p.info = { 'Iron Rune': { aug: [['Armour', ['16% increased Armour']], ['Martial Weapon', ['16% increased Physical Damage']]] } }; assert(why(helm, 'Iron Rune') === 'Needs a socket' && why(s, "Artificer's Orb") && go(s, 'Iron Rune').item.sockets[0].text === '16% increased Armour' && why(ring, "Artificer's Orb")); }
    assert(C.gearFits('Two Handed Melee Weapon, Trap or Crossbow', 'Warstaff') && !C.gearFits('One Handed Melee Weapon or Bow', 'Warstaff') && C.gearFits('Body Armours', 'Body Armour') && C.gearFits('Staves', 'Staff') && C.gearFits('Boots, Gloves, Helmet or Jewellery', 'Ring') && !C.gearFits('Staff', 'Warstaff') && C.gearFits('Quarterstaves', 'Warstaff'));
    // the same chances as the gear check, for a copied item with a fractured modifier
    const copy = `Item Class: Rings\nRarity: Rare\nDread Band\nRuby Ring\n--------\nItem Level: 80\n--------\n{ Implicit Modifier — Fire }\n+28(20-30)% to Fire Resistance\n--------\n{ Fractured Prefix Modifier "Robust" (Tier: 6) — Life }\n+94(80-99) to maximum Life (fractured)\n{ Suffix Modifier "of the Fox" (Tier: 5) — Attribute }\n+18(17-20) to Dexterity`;
    const it = pc.craftItem(copy), odds = C.chances(p, it, 'Exalted Orb'), gear = pc.canRoll(pc.parseItem(copy)); assert(it.mods.length === 2 && it.mods[0].fixed && it.mods[0].n != null && !it.mods[1].fixed && it.mods.every(m => m.slot) && it.implicits.length === 1, 'a copied item is understood');
    const want = [...gear.P.list, ...gear.S.list].map(m => m.chance).filter(x => x != null).sort((a, b) => b - a); assert(want.length && Math.abs(want[0] - odds.list[0].p) < 0.01 && Math.abs(odds.list.reduce((a, x) => a + x.p, 0) - 100) < 0.01, 'the gear check’s chances');
    const hit = odds.list[0], runs = 6000; let n = 0; for (let i = 0; i < runs; i++) if (p.mods[go(it, 'Exalted Orb').added[0].n][5].replace(/\(-?[\d.]+--?[\d.]+\)/g, '#').replace(/\d+(\.\d+)?/g, '#') === hit.text) n++; assert(Math.abs(n / runs * 100 - hit.p) < 2.5, 'what it rolls matches the chance it shows');
    assert(C.chances(p, { ...start('Twilight Longsword'), rarity: 'Rare' }, 'Exalted Orb').guess, 'a sword’s chances are marked as a guess'); const r = new Set(Array.from({ length: 300 }, () => C.roll('+(5-7) x', Math.random))); assert.deepStrictEqual([...r].sort(), ['+5 x', '+6 x', '+7 x'], 'every number in a range can come up');
    assert(!pc.goodPools({ ...p, craft: undefined }), 'a list without the crafting data is passed over'); }
  // Guide me: every step it gives can really be done, and it always comes to an end
  { const p = require('./mod-pools.json'), C = require('./craft.js'); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, kinds = new Set();
    for (const b of Object.keys(p.bases)) { const k = p.bases[b].join(); if (kinds.has(k)) continue; kinds.add(k);
      for (const goal of ['cheap', 'best', 'fix']) for (const lvl of [1, 20, 82]) { let it = C.start(p, b, lvl, [], rnd), opts = null, swaps = 0, i = 0;
        for (; i < 3000; i++) { const a = C.advise(p, it, { goal, opts, swaps }); assert(C.PATHS[goal][a.at] && a.say && a.why);
          if (a.name) { assert.equal(C.blocked(p, it, a.name, a.omens), '', goal + ' ' + b + ' ' + a.name); it = C.use(p, it, a.name, a.omens, rnd).item; swaps += /Chaos|Annulment/.test(a.name); }
          else if (a.action === 'reveal') opts = C.reveal(p, it, it.mods.findIndex(m => m.hidden), rnd); else if (a.action === 'choose') { it = C.choose(p, it, it.mods.findIndex(m => m.hidden), opts[a.pick], rnd).item; opts = null; }
          else if (a.action === 'pick' && lvl === 1) break; // the player picks another item: the end for this one
          else if (a.action) { it = C.start(p, b, lvl, [], rnd); swaps = 0; opts = null; } else break; }
        assert(i < 3000, 'Guide me never ends: ' + goal + ' ' + b + ' ' + lvl); } } }
  { const p = require('./mod-pools.json'), C = require('./craft.js'), mod = (slot, re, lvl) => { const at = p.pools[p.bases['Ruby Ring'][0]], n = at.filter(n => p.mods[n][0] === slot && re.test(p.mods[n][5])).sort((a, b) => Math.abs(p.mods[a][3] - lvl) - Math.abs(p.mods[b][3] - lvl))[0]; return { n, slot, text: p.mods[n][5] }; };
    const ring = mods => ({ ...C.start(p, 'Ruby Ring', 82, []), rarity: 'Rare', mods }), adv = (it, x) => C.advise(p, it, { goal: 'fix', ...x }), full = [mod('P', /maximum Life/, 6), mod('P', /maximum Mana/, 70), mod('P', /Accuracy/, 67), mod('S', /Fire Resistance/, 82), mod('S', /Cold Resistance/, 82), mod('S', /Dexterity/, 33)];
    assert.deepEqual(adv(ring(full)).omens, ['Omen of Dextral Erasure', 'Omen of Whittling'], 'both omens together can take exactly the bad suffix');
    const odd = full.map((m, i) => i === 4 ? { slot: 'S', text: '+20% to Cold Resistance', n: null } : m); assert.equal(adv(ring(odd)).name, undefined, 'a good modifier of unknown level could be the lowest: no promise');
    const hid = { ...ring([...full.slice(0, 5), { slot: 'S', text: 'Desecrated Suffix', n: null, des: true, hidden: { min: 0 } }]), locked: 'Corrupted' }; assert.equal(adv(hid).action, 'reveal'); assert(C.reveal(p, hid, 5).length); assert.equal(adv(hid, { opts: [] }).action, 'pick'); }
  // the simulator's rules one by one, each from the 1.0 game data or notes
  { const p = { ...require('./mod-pools.json') }, C = require('./craft.js'), why = (it, n, ...om) => C.blocked(p, it, n, om), go = (it, n, ...om) => C.use(p, it, n, om), rare = (b, l, mods = [], imp = []) => ({ ...C.start(p, b, l, imp), rarity: 'Rare', mods });
    const find = (b, re, from = p.pools) => { const n = from[p.bases[b][0]].find(n => re.test(p.mods[n][5])); assert(n != null, b + ' ' + re); return { n, slot: p.mods[n][0], text: C.roll(p.mods[n][5], () => 0) }; }, fill = (b, l = 82) => { let it = go(C.start(p, b, l), 'Orb of Alchemy').item; while (!why(it, 'Exalted Orb')) it = go(it, 'Exalted Orb').item; return it; };
    // a currency's minimum modifier level is also the item level it needs, and the guide knows
    assert.equal(why(C.start(p, 'Ruby Ring', 20), 'Greater Orb of Transmutation'), 'Needs item level 44 or higher'); assert(/50/.test(why(rare('Ruby Ring', 49), 'Perfect Exalted Orb')) && !why(rare('Ruby Ring', 39), 'Ancient Collarbone') && C.use(p, rare('Ruby Ring', 39), 'Ancient Collarbone').item.mods.some(m => m.hidden) && !why(rare('Ruby Ring', 50), 'Perfect Exalted Orb'));
    assert.equal(C.advise(p, C.start(p, 'Ruby Ring', 20), { goal: 'best' }).name, 'Orb of Transmutation'); assert.equal(C.advise(p, C.start(p, 'Ruby Ring', 44), { goal: 'best' }).name, 'Greater Orb of Transmutation');
    assert(/item level 65/.test(why(rare('Ruby Ring', 60), 'Gnawed Collarbone', 'Omen of the Liege')));
    // a base's own line changes how many modifiers it holds, only while it's Rare
    { const pen = C.start(p, 'Penumbra Ring', 82, ['+2 Prefix Modifiers allowed\n-2 Suffix Modifiers allowed']), n = it => ['P', 'S'].map(s => C.free(p, { ...it, rarity: 'Rare' }, s)); assert.deepEqual(n(pen), [5, 1]); assert.equal(C.free(p, { ...pen, rarity: 'Magic' }, 'P'), 1); assert.deepEqual(n(C.start(p, 'Absent Amulet', 82, ['-1 Prefix Modifier allowed\n-1 Suffix Modifier allowed'])), [2, 2]); assert(!('extra' in C.start(p, 'Ruby Ring', 82, ['+(20-30)% to Fire Resistance']))); }
    // quality: the hard cap, Grasping Mail's catalysts, flasks, and going past the maximum
    assert.equal(go(rare('Breach Ring', 82, [{ n: null, slot: 'P', text: '+20% to Maximum Quality' }]), 'Flesh Catalyst').item.quality.pct, 50); assert(!why(rare('Grasping Mail', 82), 'Flesh Catalyst') && why(rare('Garment', 82), 'Flesh Catalyst') && why(rare('Grasping Mail', 82), 'Vaal Catalysing Infuser'));
    { const flask = Object.keys(p.bases).find(b => p.bases[b][1] === 'LifeFlask'), charm = Object.keys(p.bases).find(b => p.bases[b][1] === 'UtilityFlask'); assert(!why(C.start(p, flask, 80), "Glassblower's Bauble") && why(C.start(p, charm, 80), "Glassblower's Bauble")); }
    { const helm = rare('Rusted Greathelm', 82), inf = "Vaal Armourer's Infuser"; assert.equal(why(helm, inf), 'Needs 20% quality first'); let it = go(helm, "Armourer's Scrap").item, top = 0, bad = 0; for (let i = 0; i < 400; i++) { const r = C.use(p, top >= 30 ? it : { ...it, quality: { ...it.quality, pct: Math.max(20, top) } }, inf).item; if (r.locked) bad++; else { assert(r.quality.pct <= 30 && r.quality.pct > top); top = r.quality.pct; if (top === 30) { assert(/any higher/.test(why(r, inf))); top = 0; } } } assert(bad > 100); assert(C.chances(p, it, inf).list.every(x => x.p === null) && C.chances(p, it, inf).note, 'an unknown chance isn’t shown as a number'); }
    // a Vaal Orb can give wands, staves and sceptres a socket too (official 0.2.0g notes), never quality
    for (const b of ['Withered Wand', 'Ashen Staff', 'Rattling Sceptre', 'Rusted Greathelm']) { const it = rare(b, 82); let s = 0, q = 0; for (let i = 0; i < 200; i++) { const r = go(it, 'Vaal Orb').item; s += !!r.sockets; q += !!r.quality; } assert(s && !q, b); assert(C.chances(p, it, 'Vaal Orb').list.some(x => /extra socket/.test(x.text))); }
    // fluxes: one resistance becomes the same tier of another; chaos has its own table
    { const f = find('Ruby Ring', /^\+\(41-45\)% to Fire Resistance/), c = find('Ruby Ring', /to Cold Resistance/), it = rare('Ruby Ring', 82, [f, find('Ruby Ring', /maximum Life/)]); assert.equal(p.mods[go(it, 'Chilling Flux').added[0].n][5], '+(41-45)% to Cold Resistance'); assert.equal(p.mods[go(it, 'Void Flux').added[0].n][5], '+(24-27)% to Chaos Resistance'); assert.equal(go(it, 'Void Flux').item.mods.length, 2);
      assert(/no resistance/.test(why(it, 'Blazing Flux')) && /already has Cold/.test(why(rare('Ruby Ring', 82, [f, c]), 'Chilling Flux')) && !why(rare('Ruby Ring', 82, [f, c]), 'Crackling Flux') && why(rare('Ruby Ring', 82, [{ ...f, fixed: true }]), 'Chilling Flux') && why(C.start(p, 'Ruby Ring', 82), 'Chilling Flux')); assert.equal(C.chances(p, rare('Ruby Ring', 82, [f, c]), 'Crackling Flux').list.length, 2);
      const x = find('Ruby Ring', /to Fire and Chaos Resistances/, p.craft.des); assert(/Lightning and Chaos/.test(go(rare('Ruby Ring', 82, [x]), 'Crackling Flux').added[0].text)); }
    // Forgemarks: the player picks, any number, then all of them at once become fractured modifiers of the same side
    for (const [b, stuff, low] of [['Ruby Ring', 'Eternal Gold', 50], ['Rusted Greathelm', 'Incurable Hide', 35], ['Twilight Longsword', 'Crimson Iron', 0], ['Ruby', 'Raw Bloodstone', 0], ['Rawhide Belt', 'Scarlet Hide', 0]]) for (let i = 0; i < 20; i++) {
      const basic = /^(Crimson Iron|Scarlet Hide)$/.test(stuff); let it = fill(b, basic ? 64 : 82); const was = it.mods, mark = (it, at) => C.use(p, it, stuff, [], Math.random, at).item; assert.throws(() => go(it, stuff), /Pick a modifier/); it = mark(mark(it, 0), was.length - 1); assert(it.mods.length === was.length && it.mods[0].slot === C.slotOf(p, was[0]) && !C.markable(it).includes(0) && /Forgemarks first/.test(why(it, 'Chaos Orb')) && /Forgemarks first/.test(why(it, 'Vaal Orb')) && !why(it, stuff)); assert.equal(C.advise(p, it, { goal: 'fix' }).action, 'reforge');
      const r = C.reforge(p, it), done = r.item.mods, best = m => !p.pools[p.bases[b][0]].some(n => p.mods[n][2] === p.mods[m.n][2] && p.mods[n][3] > p.mods[m.n][3] && p.mods[n][3] <= it.ilvl); assert(r.added.length === 2 && r.removed.length === 2 && done.every((m, k) => !m.mark && C.slotOf(p, m) === C.slotOf(p, was[k])) && done.filter(m => m.fixed).length === 2 && done.slice(1, -1).every((m, k) => m === was[k + 1])); const g = done.flatMap(m => p.mods[m.n][1]); assert.equal(new Set(g).size, g.length);
      assert(r.added.every(m => p.mods[m.n][3] >= low || best(m)) && /fractured/.test(why(r.item, stuff)) && why(r.item, 'Chaos Orb') === ''); }
    assert(why(fill('Ruby Ring'), 'Crimson Iron') && why(go(C.start(p, 'Ruby Ring', 82), 'Orb of Transmutation').item, 'Vermilion Gold') === 'Only on a Rare item' && /level 50/.test(why(rare('Ruby Ring', 49), 'Eternal Gold')) && /Reveal/.test(why(go(fill('Ruby Ring'), 'Preserved Collarbone').item, 'Eternal Gold')));
    assert(['Crimson Iron', 'Scarlet Hide', 'Vermilion Gold'].every((n, i) => { const b = ['Twilight Longsword', 'Rawhide Belt', 'Ruby Ring'][i]; return why(rare(b, 65), n) === 'Only up to item level 64' && !/64/.test(why(rare(b, 64), n)); }) && !C.TOOLS['Raw Bloodstone'].most && !C.TOOLS['Eternal Gold'].most, 'the game’s own limit, as the Map content guide says');
    { const it = fill('Ruby Ring', 64), c = C.chances(p, it, 'Vermilion Gold', [], 0); assert(c.note && c.list.every(x => x.slot === C.slotOf(p, it.mods[0])) && Math.abs(c.list.reduce((a, x) => a + x.p, 0) - 100) < 0.01 && !C.chances(p, it, 'Vermilion Gold').list.length); }
    // quality, sanctifying and slots: exact numbers, decimals kept, and a slot goes when what gave it goes
    { const q = { ...p, mods: [['P', [1], 1, 1, '', '']], craft: { ...p.craft, tags: ['life'], modTags: [[0]] } }, at = (text, pct) => C.shown(q, { quality: { tag: 'life', pct } }, { n: 0, text });
      assert.deepEqual(['45', '85', '90', '180', '1.25', '0.6'].map(x => at(x, 40)), ['63', '119', '126', '252', '1.75', '0.8']); for (let pct = 1; pct <= 50; pct++) for (let x = 1; x < 300; x++) assert.equal(+at('' + x, pct), Math.floor(x * (100 + pct) / 100));
      const holy = r => +/[\d.]+/.exec(C.use(p, rare('Ruby Ring', 82, [{ n: null, slot: 'S', text: 'Regenerate 0.6% of maximum Life per second' }]), 'Divine Orb', ['Omen of Sanctification'], () => r).item.mods[0].text)[0]; assert.deepEqual([holy(0), holy(0.999)], [0.5, 0.8]);
      const slot = { n: null, slot: 'P', text: '+1 Suffix Modifier allowed' }, gone = go({ ...rare('Ruby Ring', 82, [slot]), extra: { P: 0, S: 1 } }, 'Orb of Annulment').item; assert.equal(C.free(p, gone, 'S'), 3, 'its extra slot goes with it');
      p.info = { A: { aug: [['All Equipment', ['+1 Suffix Modifier allowed']]] }, B: { aug: [['All Equipment', ['+1 Prefix Modifier allowed']]] } }; let it = { ...rare('Rusted Greathelm', 82), sockets: [null] }; for (const n of ['A', 'A', 'B', 'A', 'B']) it = go(it, n).item; assert.deepEqual(it.extra, { P: 1, S: 0 }, 'only the rune that is in there counts'); delete p.info;
      assert.deepEqual(['Clay Trap', 'Crude Bow', 'Withered Wand', 'Ruby Ring'].map(b => C.socketsMost({ cls: p.bases[b][1] })), [2, 2, 1, 0]); }
    // every essence does something, also the ones whose text the game breaks over two lines
    { const w = {}; new Function('window', fs.readFileSync(__dirname + '/essences.js', 'utf8'))(w); assert.deepEqual(w.ESSENCES.filter(e => !Object.keys(p.craft.made[e[0]]?.at || {}).length || /[a-z][A-Z]/.test(e[2].flat().join())).map(e => e[0]), []); assert(/Corrupted Blood on\nHit/.test(go(fill('Clay Trap'), 'Bloodbound Essence').added[0].text) && /Corrupted Blood on\nHit/.test(go(fill('Ashen Staff'), 'Essence of the Sanguar').added[0].text));
      const card = '<div class="col"><a class="item_currency" href="x">Bloodbound Essence</a><div class="explicitMod">Martial Weapon: Corrupted Blood on<br/>Hit</div>'; assert.deepEqual(require('./essence-data.js').parse(card)[0][2], [['Martial Weapon', 'Corrupted Blood on Hit']]);
      const em = '<a class="BlightCraftingItems" href="A"></a>'.repeat(3), note = sep => `<div id="LiquidEmotionsOnlyPassives"></div><div class="col"><a class="PassiveSkills" href="X">X</a><span class='text-type'>${em}</span></div>${sep}<div class="implicitMod">10% increased Damage</div>`; for (const sep of ['<div class="separator"></div>', '']) assert.deepEqual(require('./anoint-data.js').parse(note(sep))[0].stats, ['10% increased Damage']); }
    // Liquid Emotions: the same modifier every time for each colour of jewel; Contempt is fractured and makes room for one more
    { const it = fill('Ruby'), r = go(it, 'Diluted Liquid Ire', 'Omen of Sinistral Crystallisation'); assert(p.mods[r.added[0].n][5] === '(12-18)% increased Armour' && r.added[0].crafted && !r.added[0].fixed && !r.omens.length); assert(why(it, 'Ancient Diluted Liquid Ire') === 'Not for this kind of item' && why(fill('Ruby Ring'), 'Liquid Envy') === 'Not for this kind of item' && /crafted/.test(why(r.item, 'Liquid Envy')));
      const c = go(it, 'Potent Liquid Contempt'), s = C.slotOf(p, c.added[0]) === 'P' ? 'S' : 'P'; assert(c.added[0].fixed && c.item.extra[s] === 1 && C.free(p, c.item, s) === 1 && !why(c.item, 'Exalted Orb')); assert.equal(go(c.item, 'Exalted Orb').item.mods.length, 5);
      assert(/^Notable Passive Skills in Radius also grant \+/.test(go(fill('Time-Lost Ruby'), 'Ancient Potent Liquid Ferocity').added[0].text)); }
    // runes: some are for good, some are limited, some change the item, and what the simulator can't show is refused
    { const all = 'All Equipment', bound = 'Once socketed it cannot be retrieved or replaced.'; p.info = { 'Iron Rune': { aug: [['Armour', ['16% increased Armour']]] }, "Serle's Triumph": { desc: bound, limit: '1', aug: [[all, ['+1 Suffix Modifier allowed']]] }, "Astrid's Creativity": { desc: 'can be replaced by other Augment items', limit: '1', aug: [[all, ['Can have 1 additional Crafted Modifier']]] },
        'Eye A': { limit: '1 Ancient Augment', aug: [[all, ['a']]] }, 'Eye B': { limit: '1 Ancient Augment', aug: [[all, ['b']]] }, 'Masterwork Rune': { aug: [[all, ['Upgrades a socketed Rune']]] }, "Aldur's Legacy": { aug: [[all, ['When socketed into a Unique Kalguuran or Ezomyte item, destroys the item to create a Rune imbued with that item\'s power']]] }, "Thrud's Might": { desc: bound, aug: [['Weapon', ['Can roll Destruction modifiers']]] } };
      const box = n => ({ ...rare('Rusted Cuirass', 82), sockets: Array(n).fill(null) }), one = go(box(1), "Serle's Triumph").item, two = go(box(2), "Serle's Triumph").item; assert.equal(C.free(p, one, 'S'), 4); assert(/can’t be replaced/.test(why(one, 'Iron Rune')) && /Limited to 1/.test(why(two, "Serle's Triumph"))); const mix = go(two, 'Iron Rune').item; assert.equal(go({ ...mix, sockets: mix.sockets.slice().reverse() }, "Astrid's Creativity").item.sockets[1].name, "Serle's Triumph", 'the one that can go is replaced');
      const eye = go(box(2), 'Eye A').item; assert(/1 Ancient Augment/.test(why(eye, 'Eye B')) && !why(go(box(1), 'Eye A').item, 'Eye B')); assert(/can’t show/.test(why(box(1), 'Masterwork Rune')) && /Uniques/.test(why(box(1), "Aldur's Legacy")) && /can’t show/.test(why({ ...rare('Withered Wand', 82), sockets: [null] }, "Thrud's Might")));
      const a = { ...fill('Rusted Cuirass'), sockets: [null, null] }, made = Object.keys(p.craft.made).filter(n => C.tool(p, n).op === 'swap'), first = made.find(n => !why(a, n)), it = go(a, first).item; assert(made.every(n => why(it, n))); assert(made.some(n => !why(go(it, "Astrid's Creativity").item, n)), 'room for a second crafted modifier'); assert(made.some(n => !why({ ...it, sockets: [{ name: 'Socketed', text: 'Can have 1 additional Crafted Modifier' }] }, n)), 'also on a copied item, whose runes have no names'); delete p.info; }
    // the modifier list: what each base can get
    assert.deepEqual(['Crimson Amulet', 'Ruby Ring', 'Rawhide Belt'].map(b => p.craft.other[p.bases[b][0]].length), [4, 16, 16], 'otherworldly modifiers'); const at = (n, b) => (p.craft.made[n].at[p.bases[b][0]] || []).map(n => p.mods[n]);
    assert(!at('Greater Essence of Opulence', 'Rawhide Belt').length && !at('Essence of the Breach', 'Rawhide Belt').length && at('Greater Essence of the Mind', 'Rawhide Belt').length === 1, 'belts aren’t jewellery for essences'); assert.equal(at('Greater Essence of Enhancement', 'Rusted Cuirass')[0][5], '(68-79)% increased Armour'); assert(at('Greater Essence of Haste', 'Basket Trap').length); assert.deepEqual(at('Perfect Essence of Sorcery', 'Ashen Staff')[0].slice(3, 4).concat(at('Perfect Essence of Sorcery', 'Ashen Staff')[0][0]), [72, 'P']);
    assert(!Object.keys(p.bases).some(b => /DNT/.test(b)) && p.pools[p.bases['Grasping Mail'][0]].length === 407 && p.craft.des[p.bases['Grasping Mail'][0]].length === 29); assert(p.pools[p.bases['Time-Lost Ruby'][0]].filter(n => /^(Notable|Small) Passive Skills in Radius also grant /.test(p.mods[n][5])).length === 52);
    // the finishing touches: what a full or Corrupted item can still get, in an order that never rules out the next step
    { const top = (b, re) => { const n = p.pools[p.bases[b][0]].filter(n => re.test(p.mods[n][5])).sort((a, b) => p.mods[b][3] - p.mods[a][3])[0]; return { n, text: p.mods[n][5] }; }, no = m => !/Strength/.test(m.text);
      const ring = rare('Ruby Ring', 82, [/to maximum Life$/, /to maximum Mana$/, /^Adds .* Fire/, /to Fire Resistance/, /to Cold Resistance/, /to Strength$/].map(r => top('Ruby Ring', r))), f = (x = {}, w = no) => C.finish(p, { ...ring, ...x }, w), ids = l => l.map(s => s.id).join(' '), one = (l, id) => l.find(s => s.id === id);
      assert.equal(ids(f()), 'vial mark flux catalyst divine mirror infuse vaal holy'); assert.deepEqual([one(f(), 'mark').names, one(f(), 'mark').list.length, one(f(), 'vial').names, one(f(), 'catalyst').names], [['Auric Gold', 'Eternal Gold'], 1, ['Bloodvial of Rithva'], ["Xoph's Catalyst"]]);
      assert(one(f({}, () => true), 'mark').no === 'good' && !one(f({}, () => true), 'vial') && one(f({ fractured: true }), 'mark').no === 'fixed' && !one(f({ fractured: true }), 'vial'), 'only bad modifiers, and never on a Fractured item');
      assert.deepEqual([40, 60].map(ilvl => one(f({ ilvl }), 'mark').names), [['Vermilion Gold', 'Auric Gold'], ['Vermilion Gold', 'Auric Gold', 'Eternal Gold']], 'each has its item levels'); assert(!one(f({ ilvl: 64 }), 'vial'));
      const q = (pct, tag) => { const s = one(f({ quality: { pct, tag } }), 'catalyst'); return s.no ? null : s; }; assert(!q(20, 'fire') && q(10, 'fire') && q(20, 'attribute').swap && !q(30, 'attribute'), 'quality over the limit is not thrown away'); assert.equal(ids(f({ mods: ring.mods.slice(0, 5) }, () => true)), 'mark flux catalyst divine mirror infuse vaal holy', 'a free slot hides nothing'); assert.equal(ids(f({ locked: 'Mirrored' })), ''); assert(one(f({ quality: { pct: 20, tag: 'fire' } }), 'catalyst').no === 'full');
      const cor = (text, x) => f({ locked: 'Corrupted', enchants: text ? [{ text }] : [], ...x }); assert.equal(ids(cor('+15% to Chaos Resistance')), 'architect sacrifice siphon'); assert.equal(ids(cor('+40% to Chaos Resistance')), 'architect siphon', 'raised already'); assert.equal(ids(cor('', { twice: true })), 'siphon');
      assert.equal(ids(cor('', { twice: true, sockets: [{ text: '+1 to Strength' }] })), 'siphon extract', 'its runes can still be taken out');
      { const wand = (l, r = 'Rare') => one(PCK.craftGuide(`Item Class: Wands\nRarity: ${r}\nDoom Song\nWithered Wand\n--------\nItem Level: 80\n--------\nGrants Skill: Level ${l} Chaos Bolt\n--------\n{ ${r === 'Rare' ? 'Suffix Modifier "of the Pupil" (Tier: 1)' : 'Unique Modifier'} — Attribute }\n+20(17-20) to Intelligence`).finish, 'skill').no; assert.deepEqual([wand(19), wand(20), wand(19, 'Unique'), wand(21, 'Unique')], [undefined, 'full', undefined, 'full'], 'a Perfect Flux only helps below level 20'); }
      for (const [b, kind] of [['Withered Wand', 'socket'], ['Rattling Sceptre', 'socket'], ['Broadhead Quiver', 'other'], ['Ruby', 'jewel'], ['Rawhide Belt', 'jewellery']]) assert.equal(one(C.finish(p, fill(b)), 'vaal').kind, kind, b); assert(!one(C.finish(p, fill('Twilight Longsword')), 'socket') && one(C.finish(p, fill('Crude Bow')), 'socket'), 'four swords can’t have sockets');
      const copy = l => PCK.craftItem('Item Class: Amulets\nRarity: Rare\nDoom Locket\nGold Amulet\n--------\nItem Level: 80\n--------\n' + l + '\n--------\n{ Prefix Modifier "Virile" (Tier: 1) — Life }\n+125(120-139) to maximum Life'); assert.deepEqual(copy('{ Enhancement }\nAllocates Efficient Inscriptions').enchants.map(e => e.text), ['Allocates Efficient Inscriptions'], 'the game’s own heading for an anointment');
      for (const b of Object.keys(p.bases).filter((b, i, l) => l.findIndex(x => p.bases[x][1] === p.bases[b][1]) === i)) for (const rarity of ['Normal', 'Magic', 'Rare', 'Unique']) { const l = C.finish(p, { ...C.start(p, b, 80), rarity }); assert(one(l, 'vaal'), b + ' ' + rarity); if (/^(Ring|Amulet)$/.test(p.bases[b][1])) assert(one(l, 'catalyst'), b + ' ' + rarity); if (p.bases[b][1] === 'Amulet') assert(one(l, 'anoint')); }
      const uni = PCK.craftGuide('Item Class: Rings\nRarity: Unique\nBlackheart\nIron Ring\n--------\nItem Level: 80\n--------\n{ Unique Modifier — Damage, Chaos }\n20(10-20)% increased Chaos Damage').finish; assert.deepEqual(one(uni, 'catalyst').names, ["Chayula's Catalyst"], 'the kind comes from the game’s heading'); assert.equal(ids(uni), 'catalyst forge divine infuse vaal cultivate');
      const it2 = (cls, r, name, rest = '') => PCK.craftGuide(`Item Class: ${cls}\nRarity: ${r}\n${name}\n--------\nItem Level: 80\n--------\n${rest}`), wr = it2('Rings', 'Normal', 'Ruby Ring', '{ Implicit Modifier — Elemental, Fire, Resistance }\n+25(20-30)% to Fire Resistance');
      const mg = it2('Rings', 'Magic', 'Virile Ruby Ring', '{ Prefix Modifier "Virile" (Tier: 1) — Life }\n+120(120-134) to maximum Life').steps.find(s => s.op === 'up'); assert(mg.choices.length >= 6 && mg.choices.filter(c => /Grounding/.test(c.name)).length === 1 && !mg.choices.some(c => /the Body/.test(c.name)), 'every essence that fits, each kind once, none for a modifier it has');
      assert(one(wr.finish, 'divine') && wr.open, 'a white ring’s own bonus has a range'); assert(it2('Life Flasks', 'Normal', 'Ultimate Life Flask').open, 'a white flask has room');
      assert(!one(it2('Rings', 'Unique', 'Blackheart\nIron Ring', '{ Unique Modifier }\nCannot be Frozen').finish, 'divine'), 'no numbers, nothing to reroll');
      assert.equal(it2('Rings', 'Unique', 'Blackheart\nIron Ring', 'Cannot be Frozen\n--------\nCorrupted\n--------\nMirrored').finish.length, 0); }
    // the craft guide shows every way to use a currency, and only pairs of omens the game lets work together
    { const L = ['{ Prefix Modifier "Virile" (Tier: 1) — Life }', '+120(120-139) to maximum Life', '{ Prefix Modifier "Zaffre" (Tier: 1) — Mana }', '+165(165-179) to maximum Mana', '{ Prefix Modifier "Cremating" (Tier: 1) — Damage, Elemental, Fire, Attack }', 'Adds 25(25-29) to 37(37-45) Fire damage to Attacks', '{ Suffix Modifier "of Tzteosh" (Tier: 1) — Elemental, Fire, Resistance }', '+41(41-45)% to Fire Resistance', '{ Suffix Modifier "of Haast" (Tier: 1) — Elemental, Cold, Resistance }', '+41(41-45)% to Cold Resistance', '{ Suffix Modifier "of the Titan" (Tier: 1) — Attribute }', '+31(31-33) to Strength'];
      const g = (l, r = 'Rare', b = 'Ruby Ring', c = 'Rings', x = '') => PCK.craftGuide('Item Class: ' + c + '\nRarity: ' + r + '\n' + (r === 'Rare' ? 'Doom Loop\n' : '') + b + '\n--------\n' + x + 'Item Level: 82\n--------\n' + l.join('\n')), step = (x, op) => x.steps.find(s => s.op === op), ways = s => s.ways.map(w => w.omens.map(o => o.replace('Omen of ', '')).join('+'));
      const full = g(L), ch = step(full, 'chaos'); for (const w of ['', 'Whittling', 'Sinistral Erasure', 'Dextral Erasure', 'Whittling+Sinistral Erasure', 'Whittling+Dextral Erasure']) assert(ways(ch).includes(w), 'chaos: ' + w);
      const low = ch.ways.find(w => w.omens.length === 2 && /Dextral/.test(w.omens[1])); assert(low.takes.length === 1 && low.takes[0].slot === 'S' && ch.ways.find(w => w.omens.length === 1 && /Dextral/.test(w.omens[0])).takes.length === 3, 'Whittling with a side: the lowest one of that side');
      assert.deepEqual(ways(step(full, 'annul')), ['', 'Sinistral Annulment', 'Dextral Annulment']); assert(['fracture', 'lock', 'swap', 'bone'].every(o => step(full, o)) && full.later.some(x => x.name === 'Exalted Orb'), 'what can’t be used now is named too'); assert(step(full, 'swap').ways.every(w => !w.name && w.takes.length));
      const one = g(L.slice(0, 10)), two = g(L.slice(2, 8), 'Rare'), greater = x => ways(step(x, 'exalt')).filter(w => /Greater/.test(w)); assert(!greater(one).length, 'Greater Exaltation needs two free slots'); assert(greater(two).length && !greater(two).some(w => /Sinistral/.test(w)) && greater(two).some(w => /Dextral/.test(w)), 'and two on the side it is for');
      const cat = g(L.slice(2, 8), 'Rare', 'Ruby Ring', 'Rings', 'Quality (Fire Modifiers): +20% (augmented)\n--------\n'); assert(ways(step(cat, 'exalt')).includes('Dextral Exaltation+Greater Exaltation+Catalysing Exaltation'), 'all three together');
      const armour = g(L.slice(0, 2), 'Rare', 'Rusted Greathelm', 'Helmets'); assert(!ways(step(armour, 'bone')).some(w => /Sovereign|Liege|Blackblooded/.test(w)), 'no lich omen on armour'); assert(armour.finish.find(s => s.id === 'special').names.includes("Vorana's Carnage") && !armour.finish.find(s => s.id === 'special').names.includes("Thrud's Might"));
      assert(['Sovereign', 'Liege', 'Blackblooded'].every(o => armour.later.some(x => x.name.endsWith(o))) && one.later.some(x => x.name === 'Omen of Greater Exaltation') && one.later.some(x => x.name === 'Omen of Dextral Exaltation' && x.why), 'an omen that doesn’t work now says why');
      const mail = g(L.slice(0, 2), 'Rare', 'Grasping Mail', 'Body Armours').finish.find(s => s.id === 'catalyst'); assert(mail && [...mail.names, ...mail.other].includes("Armourer's Scrap"), 'Grasping Mail takes catalysts and scrap');
      const it = { ...C.start(p, 'Bearded Axe', 64, []), rarity: 'Rare', mods: [['Humming', 'P'], ['Smouldering', 'P'], ['Serrated', 'P'], ['of the Combatant', 'S'], ['of Disaster', 'S']].map(([n, s]) => { const i = p.pools[p.bases['Bearded Axe'][0]].find(k => p.mods[k][4] === n && p.mods[k][0] === s); return { n: i, text: p.mods[i][5] }; }) };
      const sw = C.guide(p, it, n => C.good(p, it, { n, text: p.mods[n][5] }), {}).steps.find(s => s.op === 'swap').choices.map(c => c.name); assert(Object.keys(p.craft.made).filter(n => /^Perfect|Alloy$/.test(n) && C.tool(p, n).op === 'swap' && !C.blocked(p, it, n, []) && p.craft.made[n].at[p.bases['Bearded Axe'][0]].every(k => p.mods[k][3] <= 64)).every(n => sw.includes(n)), 'every essence that works, with or without an omen');
      const white = g([], 'Normal'); assert(['Regal Orb', 'Exalted Orb', 'Chaos Orb', 'Fracturing Orb'].every(n => white.later.some(x => x.name === n))); }
    // what counts as good
    for (const [b, t, ok, des] of [['Ruby Ring', '(35-40)% increased Fire Damage', true], ['Crude Bow', 'Bow Attacks have +(175-200)% Surpassing chance to fire an additional Projectile', true], ['Rusted Cuirass', '+(20-30)% of Armour also applies to Elemental Damage', true], ['Withered Wand', '(20-29)% increased Mana Regeneration Rate', true], ['Ruby', 'Minions have (6-10)% additional Physical Damage Reduction', false], ['Sapphire', 'Recover (1-2)% of maximum Mana on Kill', true]]) assert.equal(C.good(p, { ...C.start(p, b, 82), rarity: 'Rare' }, { n: null, slot: 'P', text: t }), ok, b + ': ' + t);
    { const x = Object.keys(p.bases).filter(b => p.bases[b][1] === 'Crossbow')[0], n = p.craft.des[p.bases[x][0]].find(n => !p.pools[p.bases[x][0]].includes(n)), m = { n, des: true, text: p.mods[n][5] }, it = rare(x, 82, [m]); assert(C.good(p, it, m) && C.good(p, it, m, { mine: { [C.kind(it, p.mods[n][5])]: false } }) === false, 'a modifier only desecration gives is kept, unless the player says no'); }
    { const bad = i => ({ n: null, slot: i < 2 ? 'P' : 'S', text: 'Bad ' + i }), ok = i => ({ n: null, slot: i ? 'S' : 'P', text: '+50 to maximum Life' }), it = rare('Ruby Ring', 82, [ok(0), bad(0), bad(1), ok(1), ok(2), bad(3)]), say = x => C.advise(p, x, { goal: 'fix' }); assert(/Forgemark/.test(say(it).say) && !/Forgemark/.test(say({ ...it, mods: it.mods.map((m, i) => i ? m : { ...m, fixed: true }) }).say)); assert(/^Safe extras/.test(say(it).why) && !/socket/.test(say(it).why) && !/Safe extras/.test(say({ ...it, locked: 'Corrupted' }).why)); assert(!/Safe extras/.test(say({ ...it, quality: { pct: 20 } }).why), 'nothing left to raise'); } }
  // a lich omen always gives one of that lich's modifiers, or can't be used
  { const p = require('./mod-pools.json'), C = require('./craft.js'); let used = 0; for (const [b, omen] of [['Withered Wand', 'Omen of the Blackblooded'], ['Broadhead Quiver', 'Omen of the Liege']]) for (let i = 0; i < 400; i++) { let it = C.start(p, b, 82, []);
      for (const n of ['Greater Orb of Transmutation', 'Greater Orb of Augmentation', 'Greater Regal Orb']) it = C.use(p, it, n, []).item; const bone = Object.keys(C.TOOLS).find(n => /^Ancient/.test(n) && !C.blocked(p, it, n, [])); if (C.blocked(p, it, bone, [omen])) continue;
      it = C.use(p, it, bone, [omen]).item; used++; assert(C.reveal(p, it, it.mods.findIndex(m => m.hidden)).some(n => p.mods[n][4].includes(C.OMENS[omen].lich)), omen + ' was used up for nothing'); } assert(used > 500); }
  { const page = fs.readFileSync(__dirname + '/index.html', 'utf8'); assert(/if \(e\.repeat\) return; const p = await modList\(\); if \(p\) simDo/.test(page) && !/e\.detail === 0\) return simDo/.test(page), 'a held key, or a stray Space after a drag, must not craft'); }
  { // the simulator page: a craft saved with an older modifier list still opens, and a base with three versions offers all three
    const page = fs.readFileSync(__dirname + '/index.html', 'utf8'), Craft = require('./craft.js'), p = require('./mod-pools.json'), cut = (a, b) => page.slice(page.indexOf(a), page.indexOf(b)), { simFit, simImps } = new Function('Craft', cut('function simFit', 'const simArt =') + 'return { simFit, simImps };')(Craft);
    let rare = Craft.use(p, Craft.start(p, 'Ruby Ring', 82), 'Orb of Alchemy', []).item; const old = { first: rare, item: rare, log: [{ name: 'x', before: rare }], omens: [] }, moved = JSON.parse(JSON.stringify(old, (k, v) => k === 'n' && v != null ? v + 7 : v)), back = simFit(p, moved);
    for (const it of [back.item, back.first, back.log[0].before]) assert.deepStrictEqual(it.mods.map(m => Craft.kind({}, p.mods[m.n][5])), rare.mods.map(m => Craft.kind({}, p.mods[m.n][5])), 'each modifier is found again by its text');
    const marked = Craft.use(p, { ...rare, ilvl: 64 }, 'Vermilion Gold', [], Math.random, 0).item; assert.deepStrictEqual(simFit(p, { ...old, item: marked }).item, marked, 'Forgemarks stay as they are');
    { const at = p.bases['Crimson Amulet'][0], one = (base, m) => { const it = { ...Craft.start(p, base, 82), rarity: 'Rare', mods: [m] }; return simFit(p, { first: it, item: it, log: [], omens: [] }).item.mods[0].n; }; // its numbers have changed since, or its spelling
      assert(p.pools[at].includes(one('Crimson Amulet', { n: 313, text: '9% increased Spell Damage' })), 'the base’s own modifier, not another item’s with the same words');
      const trap = p.craft.des[p.bases['Basket Trap'][0]].find(n => /Cooldown Use$/i.test(p.mods[n][5])); assert.strictEqual(one('Basket Trap', { n: 1, des: true, text: p.mods[trap][5].replace(/use$/i, 'USE') }), trap, 'capitals don’t matter'); }
    { const pen = Craft.start(p, 'Penumbra Amulet', 82, ['+2 Prefix Modifiers allowed\n-2 Suffix Modifiers allowed']), str = p.pools[p.bases['Penumbra Amulet'][0]].find(n => /^\+\(.*to Strength$/.test(p.mods[n][5])), it = { ...pen, rarity: 'Magic', mods: [{ n: str, text: '+5 to Strength' }] };
      assert.strictEqual(Craft.blocked(p, it, 'Essence of Opulence', []), 'No room for its modifier', 'an essence can’t go over the limit'); }
    { const n = p.craft.made['Perfect Essence of Ice'].at[p.bases['Great Flail'][0]][0], it = { ...Craft.start(p, 'Great Flail', 82), rarity: 'Rare', mods: [{ n: n - 7, text: 'Gain 18% of Damage as Extra Cold Damage', crafted: true }] }; assert.strictEqual(simFit(p, { first: it, item: it, log: [], omens: [] }).item.mods[0].n, n, 'an essence’s modifier stays that essence’s, not one with the same words'); }
    assert.throws(() => simFit(p, { ...old, item: { ...rare, mods: [{ n: 1, text: 'No such modifier' }] } }), 'a modifier that is gone: the craft can’t be opened');
    { let kept = {}; const store = { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }, S = new Function('Craft', 'localStorage', 'toast', cut('const simOpen =', '// A craft saved with an older') + cut('function simFit', '// The versions of a base') + 'return { simOpen, simSaved, simKeep, simAdd };')(Craft, store, () => {}); // saved crafts
      const c = { ...old, choice: null }; assert(/Saved as “Ruby Ring”/.test(S.simAdd(p, c)) && /Already saved/.test(S.simAdd(p, c)) && /“Ruby Ring 2”/.test(S.simAdd(p, { ...c, item: marked })) && S.simSaved().length === 2, 'its own copy each, never twice');
      assert.deepStrictEqual(S.simOpen(p, S.simSaved()[1]), JSON.parse(JSON.stringify(c)), 'opens as it was'); assert.deepStrictEqual(S.simOpen(p, { ...S.simSaved()[1], built: 'older' }).item, rare, 'also after a game update');
      assert(!S.simKeep(Array(51).fill({})) && !S.simKeep([{ x: 'a'.repeat(1.6e6) }]) && S.simSaved().length === 2, 'full: the ones you have stay'); }
    const ring = ['Fire and Cold', 'Fire and Lightning', 'Cold and Lightning'].map(x => [`+(12-16)% to ${x} Resistances`]); assert.strictEqual(simImps({ imp: ring[0], imps: ring }).length, 3); assert.deepStrictEqual(simImps({ imp: ['a'], imps: [['a'], ['Bejewelled']] }), [['a']], 'lines of Uniques are no version of a base'); assert.deepStrictEqual(simImps(undefined), [[]]);
    const lists = cut("const T = Object.keys(Craft.TOOLS), feel", 'const cls = sim?.item.cls'), shown = n => page.includes(`'${n}'`) || page.includes(`"${n}"`); for (const n in Craft.TOOLS) if (['mark', 'infuse', 'flux'].includes(Craft.TOOLS[n].op) || n === "Glassblower's Bauble") assert(shown(n) || / Flux$| Infuser$/.test(n) && lists.includes('Flux$') && lists.includes('Infuser$'), n + ' is in one of the tabs'); }
  { // What are my chances?: the tries agree with the exact chances, whatever the way
    const p = require('./mod-pools.json'), C = require('./craft.js'), seed = () => { let a = 7; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
    const ring = C.start(p, 'Sapphire Ring', 82, []), want = (it, re, tier) => { const k = C.kinds(p, it).find(k => re.test(k.text)); return { f: k.f, n: k.tiers.at(tier ? tier - 1 : -1) }; }, st = (name, x = {}) => ({ name, omens: [], times: 1, need: 0, ...x });
    const life = want(ring, /^\+# to maximum Life/), fire = want(ring, /to Fire Resistance/), good = want(ring, /to Fire Resistance/, 3), rate = (it, steps, w, n = 20000) => C.tryOut(p, it, steps, w, n, undefined, seed()), near = (t, x, say) => assert(Math.abs(t.hits / t.tries - x) < 4 * Math.sqrt(x * (1 - x) / t.tries) + 1e-9, say + ': ' + t.hits / t.tries + ' and not ' + x);
    const share = (it, w, side) => { const l = C.options(p, it, 0, side ? { side } : {}).list, all = l.reduce((a, x) => a + x[1], 0); return l.reduce((a, [n, x]) => a + (p.mods[n][2] === w.f && p.mods[n][3] >= p.mods[w.n][3] ? x : 0), 0) / all; }, magic = { ...ring, rarity: 'Magic' };
    near(rate(ring, [st('Orb of Transmutation')], [life]), share(magic, life), 'one orb'); near(rate(ring, [st('Orb of Transmutation')], [good]), share(magic, good), 'only the better tiers');
    const l = C.options(p, magic).list, all = l.reduce((a, x) => a + x[1], 0), then = l.reduce((a, [n, x]) => a + x / all * (p.mods[n][2] === life.f ? 1 : share({ ...magic, mods: [{ n, text: '' }] }, life)), 0), two = rate(ring, [st('Orb of Transmutation'), st('Orb of Augmentation')], [life]); near(two, then, 'two orbs');
    assert(two.uses['Orb of Transmutation'] === 20000 && two.uses['Orb of Augmentation'] < 20000, 'it stops, and stops paying, once everything is there'); assert.equal(two.hits + Object.values(two.why).reduce((a, x) => a + x, 0), two.tries, 'every miss has one reason');
    const rare = { ...ring, rarity: 'Rare' }, suffix = rate(rare, [st('Exalted Orb', { omens: ['Omen of Dextral Exaltation'] })], [fire]); near(suffix, share(rare, fire, 'S'), 'with an omen'); assert.equal(suffix.uses['Omen of Dextral Exaltation'], 20000, 'the omen is paid for');
    for (const w of [[life], [life, fire]]) for (const way of C.ways(p, ring, w)) assert(rate(ring, way.steps, w, 2000).hits > 0 && way.steps.every(s => C.tool(p, s.name)), way.id);
    const ess = C.ways(p, ring, [life]).find(w => w.essence === 0); assert.equal(rate(ring, ess.steps, [life], 500).hits, 500, 'an essence always gives its modifier'); assert.equal(ess.steps.at(-2).name, 'Lesser Essence of the Body', 'the weakest one that will do'); assert.equal(C.ways(p, ring, [life], n => n === 'Greater Essence of Insulation' || n === 'Essence of the Body' ? 1 : 9).find(w => w.essence === 0).steps.at(-2).name, 'Essence of the Body', 'or a better one that is cheaper');
    assert(!C.ways(p, C.start(p, 'Sapphire Ring', 60, []), [life]).some(w => w.id === 'perfect'), 'Perfect Orbs of Transmutation need item level 70'); const charm = Object.keys(p.bases).find(b => p.bases[b][1] === 'LifeFlask'), f = C.start(p, charm, 82, []); assert(C.ways(p, f, [{ f: C.kinds(p, f)[0].f, n: C.kinds(p, f)[0].tiers.at(-1) }]).every(w => w.steps.every(s => !/Regal|Exalted|Alchemy/.test(s.name))), 'a flask can’t be Rare');
    const bone = rate(rare, [st('Preserved Collarbone')], [life], 3000); assert(bone.hits > 3000 * share(rare, life) && bone.hits < 3000, 'a bone picks a wanted one from the three'); const chaos = rate({ ...rare, mods: [{ n: C.kinds(p, ring).find(k => /Cold Res/.test(k.text)).tiers[0], text: '' }] }, [st('Chaos Orb', { times: 5 })], [life], 2000); assert(chaos.uses['Chaos Orb'] <= 10000 && chaos.uses['Chaos Orb'] > 6000 && !Object.keys(chaos.why).some(k => /room|low/.test(k)), 'Chaos Orbs go on: they can make room');
  }
  { // Whether the chances are a guess is decided for the whole item: known weights still count when only suffixes or high tiers are left
    const p = require('./mod-pools.json'), C = require('./craft.js'), club = { ...C.start(p, 'Wooden Club', 82, []), rarity: 'Rare' }, spread = (min, o) => { const l = C.options(p, club, min, o); return [l.guess, new Set(l.list.map(x => x[1])).size > 1]; };
    for (const a of [[0, {}], [0, { side: 'S' }], [50, {}], [70, {}]]) assert.deepStrictEqual(spread(...a), [false, true], 'one answer for the whole item: ' + JSON.stringify(a)); assert(C.options(p, club, 70).rough, 'and it says so when many are averages');
    assert(C.options(p, { ...C.start(p, 'Ruby', 82, []), rarity: 'Rare' }).guess, 'jewels are a guess');
    const wand = { ...C.start(p, 'Withered Wand', 82, []), rarity: 'Rare' }; assert(C.options(p, wand).guess && !C.options(p, wand, 0, { side: 'S' }).guess, 'a wand’s suffixes are known, its prefixes aren’t'); }
  { // What an essence or an alloy gives counts too, by its rolls: its number and level aren't those of the base's own list. And the right side is blamed, whatever the order.
    const p = require('./mod-pools.json'), C = require('./craft.js'), it = C.start(p, 'Attuned Wand', 82, []), w = re => { const k = C.kinds(p, it).find(k => re.test(k.text)); return [{ f: k.f, n: k.tiers.at(-1) }]; }, st = name => ({ name, omens: [], times: 1, need: 0 });
    assert.equal(C.tryOut(p, it, [st('Orb of Alchemy'), st('Perfect Essence of Sorcery')], w(/Level of all Spell Skills/), 300).hits, 300, 'an essence with the same words in another family'); assert.equal(C.tryOut(p, it, [st('Orb of Alchemy'), st('Mystic Alloy')], w(/number of Elemental Infusions/), 300).hits, 300, 'an alloy gives a low-level version of the lowest tier');
    const ring = C.start(p, 'Sapphire Ring', 82, []), pre = C.kinds(p, ring).filter(k => k.slot === 'P').slice(0, 2).map(k => ({ f: k.f, n: k.tiers.at(-1) })), full = C.tryOut(p, { ...ring, rarity: 'Magic', mods: [{ n: pre[0].n, text: '' }] }, [st('Orb of Augmentation')], pre, 50); assert.deepEqual([full.hits, full.why], [0, { end: 50 }], 'a Magic item has one prefix: nothing else is to blame');
    const page = fs.readFileSync('index.html', 'utf8'); assert(/odSave\(p\)/.test(page) && !/odSave\(\)/.test(page), 'without the list nothing would be saved');
    const buy = new Function('Craft', 'p', 'od', 'wants', page.match(/const OD_GAME = .*\n?/)[0] + 'const odSmall = () => false;' + page.slice(page.indexOf('function odText('), page.indexOf('\n}', page.indexOf('function odText(')) + 2) + ';return odText(p, wants)'), spear = Object.keys(p.bases).find(b => p.bases[b][1] === 'Spear'), kinds = C.kinds(p, C.start(p, spear, 82, []));
    const text = buy(C, p, { base: spear, ilvl: 82 }, [/^#% increased Physical Damage$/, /^#% increased Physical Damage[\s\S]*Accuracy/].map(re => ({ n: kinds.find(k => re.test(k.text)).tiers[0] }))); assert(/^245% increased Physical Damage\n\+175 to Accuracy Rating$/m.test(text) && /Attacks per Second/.test(text), 'the lines the trade site adds up are added up: ' + text);
  }
  assert(!/lootsmith\.(sim|craft)\b/.test(fs.readFileSync('index.html', 'utf8') + fs.readFileSync('overlay.html', 'utf8')) && /'craftsim'/.test(fs.readFileSync('index.html', 'utf8')), 'a long craft must not go in the settings file (64 KB limit on a page’s last send)');
  // price alerts (index.html): one alert per version of a unique, and a divine alert moves with the divine's rate
  { const page = fs.readFileSync('index.html', 'utf8'), from = page.indexOf('let watches = []'), to = page.indexOf('function renderWatchList'), a = page.indexOf('function checkWatches'), b = page.indexOf("$('#mcatlist').onclick");
    assert(from > 0 && to > from && a > to && b > a, 'the alert code is where this test expects it');
    const run = (saved, items, divine) => { const store = { 'lootsmith.watch': JSON.stringify(saved) }, toasts = [];
      const ctx = { localStorage: { getItem: k => store[k], setItem: (k, v) => { store[k] = v; } }, marketCats: () => [{ items }], db: { divine }, toast: m => toasts.push(m), Notification: function () {} };
      require('vm').runInNewContext(page.slice(from, to) + page.slice(a, b) + ';checkWatches();', ctx); return { toasts, saved: JSON.parse(store['lootsmith.watch']) }; };
    const items = [{ name: 'U', base: 'Runemastered X', ex: 9000 }, { name: 'U', base: 'X', ex: 2 }, { name: 'Orb', ex: 850 }], alert = (o = {}) => ({ name: 'U', base: 'X', dir: 'below', unit: 'ex', n: 3, ex: 3, fired: false, ...o });
    assert.deepStrictEqual(run([alert()], items, 400).toasts, ['Price alert: U (X) is 2 exalted now (your alert: below 3 exalted).'], 'the plain version is watched, not the dear one');
    assert.strictEqual(run([alert({ base: 'Runemastered X' })], items, 400).toasts.length, 0, 'the other version keeps its own price');
    const div = { name: 'Orb', base: '', dir: 'above', unit: 'div', n: 2, ex: 800, fired: false };
    assert.strictEqual(run([div], items, 400).toasts.length, 1, 'above 2 divine at 400'); assert.strictEqual(run([div], items, 500).toasts.length, 0, 'not above 2 divine once a divine is 500');
    const old = run([{ name: 'U', dir: 'above', ex: 8000, fired: false }], items, 400); assert(old.toasts.length === 1 && old.saved[0].base === 'Runemastered X', 'an old alert still works and stays on the version it watched');
    assert.strictEqual(run([{ name: 'U', dir: '<img>', ex: 1 }], items, 400).toasts.length, 0, 'a bad saved alert is dropped'); }
{ // Alt + 4 on an item: its lines, without the game's headings, ranges and small print
  const S = require('./stash.js'), M = require('./mod-pools.json'), it = S.item('Item Class: Tablet\r\nRarity: Rare\r\nGrim Edict\r\nBreach Tablet\r\n--------\r\nItem Level: 80\r\n--------\r\n{ Prefix Modifier "A" (Tier: 1) }\r\n33(20-40)% increased Gold found in Map\r\n(Small print\r\nover two lines)\r\n{ Suffix Modifier "B" }\r\nA line nobody knows\r\n', M);
  assert.deepStrictEqual([it.kind, it.name, it.lines.map(l => [l.text, !!l.key, l.v])], ['tablet', 'Grim Edict, Breach Tablet', [['33% increased Gold found in Map', true, 33], ['A line nobody knows', false, 1]]]);
  assert.ok(S.lines('tablet', M).some(l => l.key === it.lines[0].key), 'the same key as the list, so marks fit');
  assert.strictEqual(S.item('Item Class: Stackable Currency\nRarity: Currency\nChaos Orb\n--------', M).kind, ''); assert.strictEqual(S.item('Класс предмета: Кольца', M).english, false);
}
  console.log(`all checks passed (${db.all.length} items, ${C.generate(fresh, db).split('\n\n').length - 1} blocks)`);
})().catch(e => { console.error(e); process.exit(1); });
