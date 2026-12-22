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
assert.strictEqual(find(window.LOOT_DB.gear.lists.rr.t1_top[0], 'rare').auto, 'A');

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
  const allowed = /^    (Class|BaseType|Rarity|AreaLevel|ItemLevel|Quality|Sockets|Width|Height|StackSize|WaystoneTier|UnidentifiedItemTier|DropLevel|Identified|TwiceCorrupted|AnyEnchantment|AlwaysShow|HasExplicitMod|HasImplicitMod|BaseArmour|BaseEvasion|BaseEnergyShield|GemLevel|Corrupted|Mirrored|SetFontSize|SetTextColor|SetBorderColor|SetBackgroundColor|DisableDropSound|PlayAlertSound|CustomAlertSound|CustomAlertSoundOptional|MinimapIcon|PlayEffect) /;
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
assert(/BaseType == "Uncut Skill Gem"\n    GemLevel == \d+/.test(out), 'uncut gems by level');
assert(/# Unique Items — Chase\nShow\n    Rarity Unique\n    BaseType == [^\n]+\n/.test(out), 'unique tiers');
// Without the community gear blocks (old data): Lootsmith's own rare-base rules.
const dbOld = C.buildDb({ ...window.LOOT_DB, gear: { ...window.LOOT_DB.gear, blocks: undefined } });
assert(!dbOld.nsBlocks && /# Rare Gear Bases, item level 65–81 — Good\nShow\n    Rarity Rare\n    ItemLevel >= 65\n/.test(C.generate(fresh, dbOld)), 'T1 rare 65–81 drops one tier');
assert(db.nsBlocks && /\(rr t1_top\) — Great\nShow\n/.test(C.generate(fresh, db)), 'with the community blocks: his top rare bases, at their tier');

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
for (let s = 0; s < 7; s++) { const o = C.generate({ ...fresh, strictness: s }, db); for (const line of o.split('\n')) if (line.startsWith('    ')) assert(/^    (Class|BaseType|Rarity|AreaLevel|ItemLevel|Quality|Sockets|Width|Height|StackSize|WaystoneTier|UnidentifiedItemTier|DropLevel|Identified|TwiceCorrupted|AnyEnchantment|AlwaysShow|HasExplicitMod|HasImplicitMod|BaseArmour|BaseEvasion|BaseEnergyShield|GemLevel|Corrupted|Mirrored|SetFontSize|SetTextColor|SetBorderColor|SetBackgroundColor|DisableDropSound|PlayAlertSound|CustomAlertSound|MinimapIcon|PlayEffect) /.test(line), `s${s}: ${line}`); }
console.log('visible items at area 80, Soft→Uber+:', [0, 1, 2, 3, 4, 5, 6].map(s => visible(s, 80)).join(' '));

// Item names: "(Level N)" is split into GemLevel only for uncut gems, and names the game doesn't know are left out
// (PoE2 refuses the whole filter over one unknown BaseType name).
{
  const raw = { categories: [{ name: 'Expedition', items: [{ name: 'Thaumaturgic Flux (Level 20)', ex: 5 }, { name: 'Made Up Thing', ex: 5 }] }, { name: 'Uncut Gems', items: [{ name: 'Uncut Skill Gem (Level 20)', ex: 5 }] }], gameNames: ['Thaumaturgic Flux (Level 20)', 'Uncut Skill Gem'] };
  const d = C.buildDb(raw), o = C.generate(C.normalizeProfile(null, d), d);
  assert(o.includes('BaseType == "Thaumaturgic Flux (Level 20)"') && !/"Thaumaturgic Flux"/.test(o), 'flux keeps its level in the name');
  assert(/BaseType == "Uncut Skill Gem"\n    GemLevel == 20/.test(o), 'uncut gems still by level');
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
  assert.deepStrictEqual(['Revelatory Wombgift', 'Eternal Gold', "Xoph's Pyre", "Guatelitzi's Thesis"].map(n => find(n)?.auto), ['A', 'A', 'S', 'S'], 'NeverSink items added with its tiers');
  assert(['r:gems', 'r:womb', 'r:relic', 'r:coin'].every(k => db.all.some(i => i.key === k)), 'catch-alls for gems, Wombgifts, relics and coins');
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
    for (const b of db.nsBlocks) {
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
  assert.deepStrictEqual(C.normalizeProfile({}).salvage, { sockets: false, quality: 0 }, 'off by default');
  assert.deepStrictEqual(C.normalizeProfile({ salvage: { sockets: 'yes', quality: 99.4 } }).salvage, { sockets: false, quality: 30 }, 'only real values');
  assert(!/Gear with sockets/.test(C.generate(C.normalizeProfile({ strictness: 6 }, db), db)), 'nothing written when off');
  const p = C.normalizeProfile({ strictness: 6, own: { 'Iron Ring': 'P' }, salvage: { sockets: true, quality: 10 }, styles: { X: { text: [1, 2, 3, 255], font: 41, sound: { type: 'game', id: 4, volume: 200 } } } }, db);
  const f = C.generate(p, db).split('\n\n'), own = f.findIndex(b => b.startsWith('# Your items')), so = f.findIndex(b => b.startsWith('# Gear with sockets')), qu = f.findIndex(b => b.startsWith('# Gear with 10%+ quality'));
  assert(own > 0 && qu === so + 1 && f.slice(own + 1, so).every(b => /^# (Top .* to salvage|Other rare gear.*rr t1)/.test(b) && /^Show$/m.test(b) && /(Sockets > 0|Quality >= 10)/.test(b)), 'right after your own items and your top bases that have them, before everything else');
  assert(/# Top special bases to salvage — Chase/.test(f.slice(own + 1, so).join('\n')), 'a Chase base with sockets keeps its own look');
  // the community's top rare bases too, only where their own block shows them
  const t1 = C.generate(C.normalizeProfile({ strictness: 2, salvage: { sockets: true } }, db), db).split('\n\n'), top = t1.findIndex(b => /rr t1_top/.test(b));
  assert(/Sockets > 0/.test(t1[top]) && top < t1.findIndex(b => b.startsWith('# Gear with sockets')) && !t1.slice(0, top).some(b => /^Hide/m.test(b) && /Sockets > 0/.test(b)), 'top rare bases with sockets come before the farming look');
  for (const b of [f[so], f[qu]]) assert(/^Show$/m.test(b) && /SetTextColor 1 2 3 255/.test(b) && /SetFontSize 41/.test(b) && /PlayAlertSound 4 200/.test(b) && !/AreaLevel/.test(b), 'shown everywhere in your look');
  assert(/Sockets > 0/.test(f[so]) && /Quality >= 10/.test(f[qu]) && /"Life Flasks"/.test(f[qu]) && !/"Life Flasks"/.test(f[so]), 'sockets on gear; quality on gear, flasks and charms');
}
// A filter per character: each keeps its own strictness and tier moves; looks stay shared; it survives saving and loading.
{
  let p = C.normalizeProfile({ perChar: true, char: 'Alpha', strictness: 2, own: { 'Iron Ring': 'P' }, styles: { S: { font: 44 } } }, db);
  p = C.switchChar(p, 'Beta'); assert(p.char === 'Beta' && p.strictness === 2, 'a new character starts from the current settings');
  p.strictness = 5; p.own = {}; p.styles.S.font = 40;
  p = C.switchChar(p, 'Alpha'); assert(p.strictness === 2 && p.own['Iron Ring'] === 'P' && p.styles.S.font === 40, 'back to Alpha: its tiers, the shared look');
  const q = C.normalizeProfile(JSON.parse(JSON.stringify(C.switchChar(p, 'Beta'))), db);
  assert(q.perChar && q.char === 'Beta' && q.strictness === 5 && q.chars.Alpha.strictness === 2 && !q.chars.Alpha.chars, 'kept through a save and load');
  assert.strictEqual(C.switchChar(p, 'Alpha'), p, 'same character: nothing changes');
  assert(!C.normalizeProfile({}).perChar, 'off by default');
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
assert.throws(() => PCK.parseItem('hello'), /not item text/);
assert.deepStrictEqual([PCK.modLine('+10% to [Fire|Fire] Resistance'), PCK.modLine({ description: '64% increased [Physical] Damage', mods: [{ tier: 'P7' }] })], ['+10% to Fire Resistance', 'P7 · 64% increased Physical Damage'], 'listing mods: text or objects');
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
  assert.deepStrictEqual([bq[1].type, bq[1].value.min, bq[1].filters.length], ['count', 2, 3], 'broad: one of your modifiers may be missing');
  const e = PCK.estimate([1, 1.2, 1.3, 1.4, 2, 3, 3, 3, 4, 5].map(ex => ({ ex })), 50);
  assert.deepStrictEqual([e.typical, e.low, e.high, e.reliability], [1.3, 1, 2, 'high']);
  assert.strictEqual(PCK.estimate([1, 9].map(ex => ({ ex })), 2).reliability, 'low');
}
// Weapon and armour numbers: DPS split into physical/elemental, crit, speed; required level searched as "at most".
{
  const w = PCK.parseItem('Item Class: One Hand Swords\nRarity: Rare\nGrim Edge\nBroadsword\n--------\nPhysical Damage: 10-20 (augmented)\nFire Damage: 5-7 (augmented)\nCritical Hit Chance: 5.00%\nAttacks per Second: 1.50\n--------\nRequires: Level 10, 20 Str\n--------\nItem Level: 49\n--------\nAdds 3 to 5 Physical Damage\n10% increased Critical Hit Chance');
  assert.deepStrictEqual([w.props.pdmg, w.props.edmg, w.props.crit, w.props.aps, w.req, w.props.aug.pdmg], [15, 6, 5, 1.5, 10, true]);
  w.mods.forEach((m, i) => { m.id = 'explicit.w' + i; m.label = ['Adds # to # Physical Damage', '#% increased Critical Hit Chance (Local)'][i]; m.value = [4, 10][i]; });
  PCK._addProps(w); // the last step of matchMods, offline
  const tiles = [];
  for (const m of w.mods) if (m.tile) tiles.push(m.id + '=' + m.shown + (m.optional ? '' : '*'));
  assert.deepStrictEqual(tiles, ['equipment.dps=31.5*', 'equipment.pdps=22.5', 'equipment.edps=9.0', 'equipment.crit=5.00%*', 'equipment.aps=1.50', 'type.ilvl=49*', 'req.lvl=10*'], 'weapon tiles; DPS ticked, crit ticked because a modifier raised it');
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
// Rate limits: each rule counts on its own, so "600 per 6 hours" never slows the 10-second rule.
const now = Date.now(), lots = Array(40).fill(now - 1000);
assert.strictEqual(PCK.waitTime({ until: 0, rules: [{ max: 5, per: 10, hits: [now - 1000] }, { max: 600, per: 21600, hits: lots }] }, now), 0);
assert(PCK.waitTime({ until: 0, rules: [{ max: 5, per: 10, hits: Array(4).fill(now - 1000) }] }, now) > 8000, 'waits before the limit, not after');
{ const w = PCK.parseItem('Item Class: Waystones\nRarity: Rare\nDoom Haven\nWaystone (Tier 15)\n--------\nWaystone Tier: 15\nMonster Pack Size: +24% (augmented)\nItem Rarity: +32% (augmented)\nWaystone Drop Chance: +60% (augmented)\n--------\nItem Level: 79\n--------\nMonsters deal 22% of Damage as Extra Cold\n-10% maximum Player Resistances\nMonsters fire 2 additional Projectiles');
  assert.deepStrictEqual([w.tier, w.area, w.mods.map(m => m.text)], [15, [['Monster Pack Size', '+24%'], ['Item Rarity', '+32%'], ['Waystone Drop Chance', '+60%']], ['Monsters deal 22% of Damage as Extra Cold', '-10% maximum Player Resistances', 'Monsters fire 2 additional Projectiles']], 'waystone: bonuses and modifiers');
  w.mods.forEach((m, i) => { m.id = 'explicit.way' + i; m.value = 1; }); PCK._addProps(w);
  assert(PCK.autoPick(w).every(i => w.mods[i].type === 'item'), 'waystone: searched by tier, not by its modifiers');
  { const iir = w.mods.findIndex(m => m.id === 'map.map_iir');
    assert(iir >= 0 && w.mods.some(m => m.id === 'map.map_packsize') && w.mods.some(m => m.id === 'map.map_bonus') && !PCK.autoPick(w).includes(iir), 'waystone bonuses are lines, off at first');
    assert.deepStrictEqual(PCK.buildQuery(w, [iir]).query.filters.map_filters.filters.map_iir, { min: 32 }, 'waystone: at least its item rarity'); }
  assert(!PCK.parseItem('Item Class: Rings\nRarity: Rare\nA\nRuby Ring\n--------\nItem Level: 80\n--------\n+20 to maximum Life').area, 'only waystones get bonuses'); }
{ const e = PCK.estimate([1, 10, 11, 12, 13, 40].map(ex => ({ ex }))); assert.deepStrictEqual([e.low, e.typical, e.count], [10, 12, 5], 'lone bait listing ignored'); }
{ const e = PCK.estimate([[2, 'fixer'], [2, 'fixer'], [2, 'fixer'], [2, 'fixer'], [9, 'a'], [10, 'b'], [11, 'c']].map(([ex, seller]) => ({ ex, seller })));
  assert.deepStrictEqual([e.low, e.typical, e.count], [9, 10, 3], 'one price per seller: four cheap copies count once, then as a lone bait listing'); }

// Campaign progress: Acts 1-6 since Path of Exile 2 1.0; old Interludes only for a character that played them.
{
  const { createJournal } = require('./journal.js');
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
  // a character that dies before the log ever shows it levelling: its session is its own once it does
  const n = mk(); n.feed([...two, '2026/12/13 10:04:00 1 a [INFO Client 1] : New_Alt has been slain.', '2026/12/13 10:05:00 1 a [INFO Client 1] Closing game gracefully',
    '2026/12/14 10:00:00 ***** LOG FILE OPENING *****', '2026/12/14 10:01:00 1 a [INFO Client 1] : New_Alt (Ranger) is now level 9', ''].join('\n'));
  r = n.summary('New_Alt', at('22:00:00') + 86400); assert.deepStrictEqual([r.played, r.deaths, r.maps.recent[0].deaths, n.summary('Hero_One').played], [300, 1, 1, 600], 'time and death go to the right character');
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

// Prices convert to exalted whether the market quotes them in Exalted or Divine Orbs.
const { toExalted } = require('./update-prices.js');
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
  assert.strictEqual(C.normalizeProfile({ chars: { X: { strictness: 'custom', custom: 0, customs: [{ base: 4 }] } } }, db).chars.X.strictness, 4, 'per character too');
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
  p = C.switchChar(p, 'B'); p.mode = 'hc'; p = C.switchChar(p, 'A');
  assert.deepStrictEqual([p.mode, p.gear.cls], ['ssf', 'Ranger'], 'switching back restores A');
}
// Saving: only plain .filter names, only into the game folder (here a temporary one).
{
  const dir = fs.mkdtempSync(require('path').join(require('os').tmpdir(), 'lootsmith-save-'));
  process.env.LOOTSMITH_DIR = dir;
  const { save, expandEnv } = require('./server.js');
  process.env.LOOTSMITH_T = 'D:\\Me'; assert.strictEqual(expandEnv('%LOOTSMITH_T%\\Documents\\%NOPE_X%'), 'D:\\Me\\Documents\\%NOPE_X%', 'a moved Documents folder from the registry');
  { const { checkHotkey } = require('./server.js'), hk = (key, mods = {}) => () => checkHotkey({ key, ...mods });
    assert.throws(hk('F'), /Add Ctrl or Alt/, 'the letter F alone would fire while typing'); assert.throws(hk('C', { ctrl: true, alt: true }), /Ctrl\+Alt\+C/, "the copy keys can't be the price check key");
    hk('F5')(); hk('F', { ctrl: true })(); hk('D', { ctrl: true, alt: true })();
    // the gear check key sits next to the price check key until you pick one, and is always one the game can live with
    const { gearKey, mineKey } = require('./server.js'), next = (key, mods = { alt: true }) => gearKey({ hotkey: checkHotkey({ key, ...mods }) }).key;
    assert.deepStrictEqual(['1', '9', '0', 'D', 'G', 'F5', 'F12'].map(k => next(k)), ['2', '0', '1', 'G', 'H', 'F6', 'F11']);
    for (const key of [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', ...Array.from({ length: 12 }, (_, i) => 'F' + (i + 1))]) for (const mods of [{ alt: true }, { ctrl: true }, { ctrl: true, alt: true }]) {
      let h; try { h = checkHotkey({ key, ...mods }); } catch { continue; } const k = checkHotkey(gearKey({ hotkey: h })); const m = checkHotkey(mineKey({ hotkey: h })); assert(new Set([h.key, k.key, m.key]).size === 3, 'three different keys'); }
    { const alt = key => ({ key, ctrl: false, alt: true, shift: false }); assert.strictEqual(mineKey({ hotkey: alt('1') }).key, '3'); assert.strictEqual(gearKey({ hotkey: alt('1'), mineHotkey: alt('2') }).key, '3', 'steps aside for a key you picked'); } }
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
  const real = global.fetch, cached = k => ({ stats: [{"id":"explicit","label":"Explicit","entries":[{"id":"explicit.stat_3299347043","text":"# to maximum Life","type":"explicit"},{"id":"explicit.stat_4220027924","text":"#% to Cold Resistance","type":"explicit"},{"id":"explicit.stat_3917489142","text":"#% increased Rarity of Items found","type":"explicit"},{"id":"explicit.stat_3261801346","text":"# to Dexterity","type":"explicit"}]},{"id":"implicit","label":"Implicit","entries":[{"id":"implicit.stat_3917489142","text":"#% increased Rarity of Items found","type":"implicit"},{"id":"implicit.stat_4220027924","text":"#% to Cold Resistance","type":"implicit"},{"id":"implicit.stat_3299347043","text":"# to maximum Life","type":"implicit"},{"id":"implicit.stat_3261801346","text":"# to Dexterity","type":"implicit"}]},{"id":"fractured","label":"Fractured","entries":[{"id":"fractured.stat_3917489142","text":"#% increased Rarity of Items found","type":"fractured"},{"id":"fractured.stat_3261801346","text":"# to Dexterity","type":"fractured"},{"id":"fractured.stat_3299347043","text":"# to maximum Life","type":"fractured"},{"id":"fractured.stat_4220027924","text":"#% to Cold Resistance","type":"fractured"}]},{"id":"crafted","label":"Crafted","entries":[{"id":"crafted.stat_3917489142","text":"#% increased Rarity of Items found","type":"crafted"},{"id":"crafted.stat_4220027924","text":"#% to Cold Resistance","type":"crafted"},{"id":"crafted.stat_3299347043","text":"# to maximum Life","type":"crafted"},{"id":"crafted.stat_3261801346","text":"# to Dexterity","type":"crafted"}]},{"id":"enchant","label":"Enchant","entries":[{"id":"enchant.stat_3261801346","text":"# to Dexterity","type":"enchant"},{"id":"enchant.stat_4220027924","text":"#% to Cold Resistance","type":"enchant"},{"id":"enchant.stat_3299347043","text":"# to maximum Life","type":"enchant"},{"id":"enchant.stat_3917489142","text":"#% increased Rarity of Items found","type":"enchant"}]},{"id":"rune","label":"Augment","entries":[{"id":"rune.stat_4220027924","text":"#% to Cold Resistance","type":"augment"},{"id":"rune.stat_3299347043","text":"# to maximum Life","type":"augment"},{"id":"rune.stat_3261801346","text":"# to Dexterity","type":"augment"},{"id":"rune.stat_3917489142","text":"#% increased Rarity of Items found","type":"augment"}]},{"id":"desecrated","label":"Desecrated","entries":[{"id":"desecrated.stat_3299347043","text":"# to maximum Life","type":"desecrated"},{"id":"desecrated.stat_4220027924","text":"#% to Cold Resistance","type":"desecrated"},{"id":"desecrated.stat_3917489142","text":"#% increased Rarity of Items found","type":"desecrated"},{"id":"desecrated.stat_3261801346","text":"# to Dexterity","type":"desecrated"}]}], items: [{"id":"accessory","label":"Accessories","entries":[{"type":"Ruby Ring"}]}] })[k] || []; // just what the test ring needs, so the test runs without a cache
  let searches = 0;
  global.fetch = async url => {
    const u = String(url), data = u.match(/\/data\/(\w+)/);
    if (data) return new Response(JSON.stringify({ result: data[1] === 'leagues' ? [{ id: 'Test League', realm: 'poe2' }] : cached(data[1]) }));
    if (u.includes('/search/')) { if (++searches === 2) throw new Error('refused'); return new Response(JSON.stringify({ id: 'q', total: 0, result: [] })); }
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
    assert.deepStrictEqual(PCK.buildQuery(sw, [0], false, 0.9, { 0: 20 }, 0, { 0: 40 }).query.stats[0].filters[0].value, { min: 20, max: 40 }, 'numbers typed for a swapped line are searched');
    // totals leave out a swapped line, and every other line keeps its position
    const ring = async swaps => { const r = PCK.parseItem('Item Class: Rings\nRarity: Rare\nDoom Loop\nSapphire Ring\n--------\nItem Level: 70\n--------\n{ Prefix Modifier "Hale" (Tier: 3) — Life }\n+52 to maximum Life\n{ Suffix Modifier "of Ice" (Tier: 2) — Cold }\n+30% to Cold Resistance'); await PCK.matchMods(r); const n = r.mods.length; await PCK.swapMods(r, swaps); assert.strictEqual(r.mods.length, n, 'swapping moves no line'); return r; };
    const dex = (await PCK.statList('explicit')).find(e => e.text === '# to Dexterity').id, plain = await ring({}), swapped = await ring({ 1: dex });
    const total = (r, id) => r.mods.find(m => m.label === id), all = r => r.mods.map((m, i) => i);
    assert(total(plain, '+#% total Elemental Resistance').value === 30 && total(plain, '+# total maximum Life').value === 52, 'totals before a swap');
    assert(total(swapped, '+#% total Elemental Resistance').gone && total(swapped, '+# total maximum Life').value === 52, 'the resistance total goes with its only line, life stays');
    assert(!JSON.stringify(PCK.buildQuery(swapped, all(swapped))).includes('total_elemental'), 'an emptied total is never searched');
    assert(swapped.mods[1].affix === 'S' && swapped.mods[1].own === '+30% to Cold Resistance', 'a swapped line keeps its slot and remembers its own text'); }
  // My gear: the right boxes, nothing lost, and what a new item changes
  { const G = require('./mygear.js'), F = require('path').join(process.env.LOOTSMITH_DATA || __dirname, 'my-gear.json'), who = { name: 'Tester' }; assert(F.startsWith(TEST_DATA), 'never the real file');
    const ring = (n, life, end = '') => `Item Class: Rings\nRarity: Rare\n${n}\nRuby Ring\n--------\nItem Level: 80\n--------\n{ Prefix Modifier "Rotund" (Tier: 3) }\n+${life}(70-84) to maximum Life\n{ Suffix Modifier "of X" (Tier: 5) }\n+10(8-12)% to all Elemental Resistances${end}`, icon = () => '';
    assert.deepStrictEqual(['Rings', 'Bows', 'Quivers', 'Two Hand Swords', 'Life Flasks', 'Jewels'].map(c => G.slotsFor(c).join()), ['ring1,ring2', 'w1,w2,w3', 'o1,o2,o3', 'w1,o1,w2,o2,w3,o3', 'life', '']);
    assert.throws(() => G.save('Tester', 'helmet', ring('A', 80)), /doesn’t go/); assert.throws(() => G.save('Tester', '__proto__', ring('A', 80)), /No such box/); assert.throws(() => G.save('Tester', 'ring1', ring('A', 80, '\n--------\nUnidentified')), /Identify/);
    assert.strictEqual(G.current(null), ''); G.save('', 'ring1', ring('A', 80)); assert.strictEqual(G.current(who), 'Tester', 'gear saved before the log names you'); assert.strictEqual(G.state('Tester', icon).slots.ring1.name, 'A', 'moves to your character');
    assert.strictEqual(G.save('Tester', 'ring1', ring('B', 70)), ring('A', 80), 'the replaced item is handed back for Undo'); G.save('Tester', 'ring2', ring('A', 80)); G.save('__proto__', 'ring1', ring('C', 70));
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
    fs.writeFileSync(F, '{broken'); G.reset(); assert.deepStrictEqual(G.names(), []); assert.strictEqual(fs.readFileSync(F + '.bad', 'utf8'), '{broken', 'a damaged file is kept aside'); fs.rmSync(F); G.reset(); }
  // the gear check window: no trade site, marks named the same everywhere, and every modifier of that kind of item can be added
  { const head = (rarity, end = '') => `Item Class: Rings\nRarity: ${rarity}\nTest Band\nRuby Ring\n--------\nItem Level: 1\n--------\n{ Prefix Modifier "Rotund" (Tier: 3) }\n+80(70-84) to maximum Life${end}`;
    const g = PCK.gearInfo(head('Rare', '\n--------\nCorrupted')), keys = new Set(g.all.map(m => m.key));
    assert(g.item.corrupted && g.roll.locked === 'Corrupted' && keys.size === g.all.length && keys.has(g.roll.own[0].key) && g.all.length > 25, 'a corrupted, low level ring still offers the whole list');
    assert.throws(() => PCK.gearInfo(head('Unique')), /Normal, Magic and Rare/); assert.throws(() => PCK.gearInfo(head('Rare', '\n--------\nUnidentified')), /Identify/);
    assert.throws(() => PCK.gearInfo('Item Class: Rings\nRarity: Rare\nTest Band\nRuby Ring\n--------\nItem Level: 80\n--------\n+80 to maximum Life'), /press the key again/); }
  // the two keys in app.js, with a stand-in for Electron: each opens its own check, only with the game in front, also when Windows drops a press
  await (async () => { const got = {}, shown = [], sleep = ms => new Promise(r => setTimeout(r, ms)); let clip = '';
    const s = { hotkey: { key: '1', ctrl: false, alt: true, shift: false }, gearHotkey: { key: '2', ctrl: false, alt: true, shift: false }, mineHotkey: { key: '3', ctrl: false, alt: true, shift: false }, zoom: 1 }, codes = { 1: 1, 2: 2, 3: 4, C: 3, Ctrl: 'Ctrl ', Alt: 'Alt ' }, toggles = []; let empty = false;
    const win = { isDestroyed: () => false, isVisible: () => false, getBounds: () => ({ x: 0, y: 0, width: 460, height: 340 }), setBounds() {}, showInactive() {}, setAlwaysOnTop() {}, moveTop() {}, webContents: { executeJavaScript: async t => { shown.push(/lsGear|lsCheck|lsMine\(""|lsMine/.exec(t)[0]); } } };
    const electron = { app: { requestSingleInstanceLock: () => true, setAppUserModelId() {}, on() {}, whenReady: () => new Promise(() => {}), getPath: () => TEST_DATA }, ipcMain: { on() {}, handle() {} }, clipboard: { readText: () => clip, writeText: t => { clip = t; } },
      screen: { getCursorScreenPoint: () => ({ x: 0, y: 0 }), getDisplayNearestPoint: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }) },
      globalShortcut: { register: (k, f) => { if (got[k]) return false; got[k] = f; return true; }, unregister: k => { delete got[k]; }, isRegistered: k => !!got[k], unregisterAll() {} } };
    const a = new Function('require', 'process', '__dirname', fs.readFileSync('app.js', 'utf8') + ';return { go: (s, w, h, c) => { server = { settings: () => s }; overlay = w; hook = h; hookKeys = c; }, front: on => { gameInFront = on; syncHotkey(); }, onHookKey };')
      (n => n === 'electron' ? electron : require(n), process, __dirname);
    a.go(s, win, { keyToggle: (k, d) => toggles.push(k + d), keyTap: () => { if (!empty) clip = 'Item Class: Rings\nRarity: Rare\nTest Band'; } }, codes);
    const keys = () => Object.keys(got).sort().join(); a.front(true); assert.strictEqual(keys(), 'Alt+1,Alt+2,Alt+3', 'all keys taken in game');
    got['Alt+2'](); await sleep(150); got['Alt+1'](); await sleep(150); assert.deepStrictEqual(shown, ['lsGear', 'lsCheck'], 'each key opens its own check');
    a.onHookKey({ keycode: 2, altKey: true }); await sleep(350); assert.deepStrictEqual(shown.slice(2), ['lsGear'], 'a dropped gear key press still works');
    [s.hotkey, s.gearHotkey] = [s.gearHotkey, s.hotkey]; a.front(true); assert.strictEqual(keys(), 'Alt+1,Alt+2,Alt+3', 'keys can be swapped'); got['Alt+1'](); await sleep(150); assert.strictEqual(shown[3], 'lsGear', 'and then open the other check');
    got['Alt+3'](); await sleep(150); empty = true; clip = ''; got['Alt+3'](); await sleep(700); assert.deepStrictEqual(shown.slice(4), ['lsMine', 'lsMine(""'], 'My gear opens with the item, and without one when nothing is under the mouse');
    got['Alt+1'](); await sleep(2200); assert.strictEqual(shown[6], 'lsGear', 'the gear check says when nothing was copied');
    a.front(false); assert.strictEqual(keys(), '', 'neither key is taken outside the game'); })();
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
    assert.deepStrictEqual([searches, r.total, r.autoBroad], [2, 0, false], 'refused Broad search keeps the first answer');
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
  // Fetched anoint recipes: a changed or broken poe2db page is refused, so it can never replace the last good copy.
  { const A = require('./anoint-data.js');
    for (const bad of ['<html></html>', '<div id="LiquidEmotionsOnlyPassives"></div>']) assert.throws(() => A.build(bad, []), 'bad anoint page refused'); }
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
      // settings: a change is stored and sent back, a bad one is refused and changes nothing
      const post = body => new Promise((ok, no) => http.request({ host: '127.0.0.1', port: server.address().port, path: '/api/settings', method: 'POST', headers: { host, 'x-lootsmith-token': token } }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => ok([r.statusCode, JSON.parse(b)])); }).on('error', no).end(JSON.stringify(body)));
      const on = await post({ zoom: 1.25, hotkey: { key: 'F6' }, afkScreen: false }); assert.deepStrictEqual([on[0], on[1].zoom, on[1].hotkey.key, on[1].afkScreen], [200, 1.25, 'F6', false], 'settings saved');
      for (const bad of [{ zoom: 9 }, { hotkey: { key: 'F' } }, { league: 5 }]) assert.strictEqual((await post(bad))[0], 400, 'refused: ' + JSON.stringify(bad));
      assert.strictEqual(on[1].gearHotkey.key, 'F7', 'the gear check key follows the price check key'); assert.strictEqual((await post({ gearHotkey: { key: 'F6' } }))[0], 400, 'both checks can\'t share a key');
      assert.strictEqual((await post({ gearHotkey: { key: 'F9' } }))[1].gearHotkey.key, 'F9'); assert.strictEqual((await post({ hotkey: { key: 'F9' } }))[0], 400); assert.strictEqual((await post({ gearHotkey: null }))[1].gearHotkey.key, 'F7');
      const kept = JSON.parse(fs.readFileSync(require('path').join(TEST_DATA, 'cache', 'settings.json'), 'utf8')); assert.deepStrictEqual([kept.zoom, kept.hotkey.key, kept.league], [1.25, 'F6', null], 'a refused change leaves the file alone');
      // the saved profile is put into the page as it is: "$&" and "$'" mean something to String.replace
      fs.writeFileSync(require('path').join(TEST_DATA, 'profile.json'), JSON.stringify({ name: "a$&b$'c$`d</script>" }));
      const mine = (await get('/'))[1]; assert(mine.includes("window.SAVED_PROFILE = {\"name\":\"a$&b$'c$`d\\u003c/script>\"}") && mine.split('<!DOCTYPE html>').length === 2 && !mine.includes('<!--TOKEN-->'), 'a $ in your filter name survives');
    } finally { server.close(); } }
  // the website (tools/build-web.js): every file the page loads is shipped, and its data files are the ones the hourly job writes
  { const page = fs.readFileSync('index.html', 'utf8'), { APP_FILES } = require('./tools/build-web.js'), { FILES } = require('./tools/web-data.js');
    assert.strictEqual(fs.readFileSync('web/index.html', 'utf8').split(require('./tools/build-web.js').EXE_MARK).length - 1, 2, 'both website download buttons get the direct installer link');
    assert(page.includes('<!--TOKEN-->'), 'index.html keeps the marker the app and the website both fill in');
    for (const src of [...page.matchAll(/<script src="([^"]+)"/g)].map(m => m[1])) assert(APP_FILES.includes(src) || FILES[src], 'website ships ' + src);
    // every picture the guide shows is served by the app and shipped to the website
    for (const [, n] of fs.readFileSync('help.js', 'utf8').matchAll(/fig\('(\w+)'\)/g)) { const f = `help/${n}.jpg`; assert(fs.existsSync(f) && APP_FILES.includes(f) && fs.readFileSync('server.js', 'utf8').includes(`'/${f}': '${f}'`), 'guide picture ' + f); }
    const web = JSON.parse(/const WEB_FILES = (\{[^}]+\})/.exec(page)[1].replace(/(\w+):/g, '"$1":').replace(/'/g, '"'));
    for (const f of Object.values(web)) assert(FILES[f], 'the hourly job writes ' + f);
    assert(!/['"]\/sounds\//.test(page), 'sound paths are relative, so they work in a sub-folder on the website'); }
  // price panel (pc-ui.js): a different item never keeps the last item's panel, and a slow answer for an old item is dropped
  { let answer; const el = { innerHTML: '', querySelector: () => el.innerHTML.includes('pc-val') ? { classList: { add() {}, remove() {} } } : null };
    const ctx = { document: { querySelector: () => ({ content: 't' }), head: { insertAdjacentHTML() {} }, createElement: () => ({ remove() {} }), addEventListener() {} }, addEventListener() {}, localStorage: { getItem: () => null, setItem() {} },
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
  console.log(`all checks passed (${db.all.length} items, ${C.generate(fresh, db).split('\n\n').length - 1} blocks)`);
})().catch(e => { console.error(e); process.exit(1); });
