// An item copied from the Russian game, written as the English game would have, so everything after it (price check, gear check,
// My gear) works the same. Names and modifiers come from lang/ru-game.js, the labels are the game's own.
const { lines } = require('../lang.js');
const LABEL = { 'Уровень предмета': 'Item Level', 'Размер стопки': 'Stack Size', 'Гнезда': 'Sockets', 'Гнёзда': 'Sockets', 'Качество': 'Quality', 'Физический урон': 'Physical Damage', 'Урон от стихий': 'Elemental Damage',
  'Урон от молнии': 'Lightning Damage', 'Урон от холода': 'Cold Damage', 'Урон от огня': 'Fire Damage', 'Урон хаосом': 'Chaos Damage', 'Шанс крит. попадания': 'Critical Hit Chance', 'Шанс критического удара': 'Critical Hit Chance', 'Атак в секунду': 'Attacks per Second',
  'Время перезарядки': 'Reload Time', 'Броня': 'Armour', 'Уклонение': 'Evasion Rating', 'Энергетический щит': 'Energy Shield', 'Рунический барьер': 'Runic Ward', 'Шанс блока': 'Block chance', 'Дух': 'Spirit', 'Уровень': 'Level', 'Требования': 'Requirements',
  'Требуется': 'Requires', 'Примечание': 'Note', 'Радиус': 'Radius', 'Ячейки оберегов': 'Charm Slots', 'Уровень области': 'Area Level', 'Число испытаний': 'Number of Trials', 'Уровень путевого камня': 'Waystone Tier', 'Уровень монстров': 'Monster Level',
  'Доступно возрождений': 'Revives Available', 'Размер групп монстров': 'Pack Size', 'Волшебные монстры': 'Magic Monsters', 'Редкие монстры': 'Rare Monsters', 'Шанс выпадения путевого камня': 'Waystone Drop Chance', 'Редкость предметов': 'Item Rarity',
  'Редкость монстров': 'Monster Rarity', 'Эффективность монстров': 'Monster Effectiveness', 'Сила': 'Str', 'Ловкость': 'Dex', 'Ловк': 'Dex', 'Интеллект': 'Int', 'Инт': 'Int' };
const CLASS = { 'Обувь': 'Boots' }; // an older name
const RARITY = { 'Обычный': 'Normal', 'Волшебный': 'Magic', 'Редкий': 'Rare', 'Уникальный': 'Unique', 'Камень': 'Gem', 'Валюта': 'Currency', 'Гадальная карта': 'Divination Card', 'Задание': 'Quest' };
const STATE = { 'Осквернено': 'Corrupted', 'Дважды осквернено': 'Twice Corrupted', 'Отражено': 'Mirrored', 'Освящено': 'Sanctified', 'Неизменяемый': 'Unmodifiable', 'Расколотый предмет': 'Fractured Item', 'Победный': 'Victorious', 'Трусливый': 'Cowardly', 'Смертельный': 'Deadly' };
// "(implicit)" and "(augmented)" stay English in every language of the game; the Russian ones are here in case that changes
const MARK = [[/ \(собственн[^)]*\)$/i, ' (implicit)'], [/ \(руна\)$/i, ' (rune)'], [/ \(зачаров[^)]*\)$/i, ' (enchant)'], [/ \(очерн[^)]*\)$/i, ' (desecrated)'], [/ \(раскол[^)]*\)$/i, ' (fractured)'], [/ \(ремесл[^)]*\)$/i, ' (crafted)']];
const TAG = / \((?:implicit|rune|enchant|desecrated|fractured|crafted)\)$/, FIXED = ' — Неизменяемое значение';
const QUALITY = [[/здоров/i, 'Life'], [/ман/i, 'Mana'], [/огн/i, 'Fire'], [/холод/i, 'Cold'], [/молни/i, 'Lightning'], [/хаос/i, 'Chaos'], [/физич/i, 'Physical'], [/характ/i, 'Attribute'], [/защит/i, 'Defence'], [/скорост/i, 'Speed'], [/чарод/i, 'Caster'], [/атак/i, 'Attack']];
const isItem = t => /^\uFEFF?\s*(Класс предмета|Редкость): /.test(t);

let W;
function words() {
  if (W) return W;
  const g = require('./ru-game.js').LANG_GAME, byName = new Map(), byAffix = new Map();
  for (const [e, r] of Object.entries(g.names)) if (!byName.has(r)) byName.set(r, e);
  for (const [e, l] of Object.entries(g.affixes)) for (const r of l) if (!byAffix.has(r)) byAffix.set(r, e);
  return W = { byName, byAffix, classes: g.classes, heroes: g.heroes, line: lines(g.stats, 1, 0) };
}
// A base name, also inside a Magic item's name ("Здравое золотое кольцо силача"): the longest one that fits
function baseOf(name, known) {
  const { byName } = words(), clean = name.replace(/ высокого качества$/, '').replace(/^(Образцов|Исключительн)(ый|ая|ое|ые) /i, ''), hit = byName.get(clean) || byName.get(name); if (hit) return hit;
  const low = clean.toLowerCase(), find = ok => { let best = null; for (const [r, e] of byName) if (r.length > 3 && (!best || r.length > best[0].length) && ok(e) && low.includes(r.toLowerCase())) best = [r, e]; return best && best[1]; };
  return known && find(known) || find(e => / /.test(e)) || name; // waystones and relics are no gear bases: any name then
}
function head(l) {
  const [first, ...rest] = l.replace(/^\{\s*|\s*\}$/g, '').split(' — '), h = first.toLowerCase(), name = first.match(/"([^"]*)"/)?.[1], tier = first.match(/\(Уровень: (\d+)\)/)?.[1], rank = first.match(/\(Ранг: (\d+)\)/)?.[1];
  const kind = [[/раскол/, 'Fractured '], [/очерн/, 'Desecrated '], [/ремесл/, 'Crafted ']].filter(x => x[0].test(h)).map(x => x[1]).join('');
  const what = /префикс/.test(h) ? 'Prefix Modifier' : /суффикс/.test(h) ? 'Suffix Modifier' : /собственн/.test(h) ? 'Implicit Modifier' : /уникальн/.test(h) ? 'Unique Modifier' : /осквернен/.test(h) ? 'Corruption Enhancement' : /улучшен|зачаров/.test(h) ? 'Enhancement' : 'Modifier';
  const more = rest.map(x => x.replace(/^(.*)% увеличение$/, '$1% Increased')).filter(x => /Increased$/.test(x));
  return `{ ${kind}${what}${name ? ` "${words().byAffix.get(name) || name}"` : ''}${tier ? ` (Tier: ${tier})` : ''}${rank ? ` (Rank: ${rank})` : ''}${more.map(x => ' — ' + x).join('')} }`;
}
function modifier(l) {
  let s = l.trim(), end = ''; for (const [re, en] of MARK) s = s.replace(re, en);
  if (s.endsWith(FIXED)) { s = s.slice(0, -FIXED.length); end = ' — Unscalable Value'; }
  const tag = s.match(TAG)?.[0] || ''; s = s.replace(TAG, '').replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2');
  const e = words().line(s); return e == null ? null : e.split('\n').map(x => x + tag + end).join('\n');
}
function other(l) {
  const W = words(), s = l.trim(); let m;
  if (STATE[s]) return STATE[s];
  if ((m = s.match(/^Неопознано(?: \(Ранг (\d+)\))?$/))) return 'Unidentified' + (m[1] ? ` (Tier ${m[1]})` : '');
  if ((m = s.match(/^Качество \((.+?)\): (.*)$/))) return `Quality (${QUALITY.find(q => q[0].test(m[1]))?.[1] || m[1]} Modifiers): ${m[2]}`;
  if ((m = s.match(/^Дарует умение: ([^\d]+)$/)) && W.byName.has(m[1])) return 'Grants Skill: ' + W.byName.get(m[1]);
  if ((m = s.match(/^Требуется:? (.*\d.*)$/))) return 'Requires: ' + m[1].replace(/[А-Яа-яЁё]+/g, w => LABEL[w] || w);
  if ((m = s.match(/^([^:]+):(.*)$/)) && (LABEL[m[1]] || W.byName.has(m[1])) && !/^Дарует умение/.test(s)) return `${LABEL[m[1]] || W.byName.get(m[1])}:${m[2].replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2')}`;
  return null;
}
// known(name): whether an English name is an item base (keeps a Magic item's base from being taken for a skill's name)
function toEnglish(text, known) {
  const W = words(), secs = String(text).replace(/\r/g, '').trim().split(/\n-{8}\n?/).map(s => s.split('\n').map(l => l.trim()).filter(Boolean)), out = [];
  let rarity = '', cls = '';
  secs.forEach((sec, n) => {
    const done = [];
    if (sec[0] && /^Класс предмета: /.test(sec[0]) || n === 0) {
      const names = [];
      for (const l of sec) { let m;
        if ((m = l.match(/^Класс предмета: (.*)$/))) done.push('Item Class: ' + (cls = W.classes[m[1]] || CLASS[m[1]] || W.byName.get(m[1]) || m[1]));
        else if ((m = l.match(/^Редкость: (.*)$/))) done.push('Rarity: ' + (rarity = RARITY[m[1]] || m[1]));
        else if (/^Вы не можете использовать этот предмет/.test(l)) done.push('You cannot use this item. Its stats will be ignored');
        else names.push(l); }
      if (names.length) done.push(...named(names));
      return out.push(done);
    }
    if (n === 1 && /^You cannot use/.test(out[0][out[0].length - 1])) return out.push(named(sec)); // the name then comes in the next part
    // what a flask or charm does when used is not a modifier
    if (/^(Life|Mana) Flasks|^Charms/.test(cls) && !sec.some(l => l.startsWith('{')) && sec.some(l => /заряд/i.test(l))) return out.push(['Currently has 0 Charges']);
    const headed = sec.some(l => l.startsWith('{'));
    for (let i = 0; i < sec.length; i++) {
      if (sec[i].startsWith('{')) { done.push(head(sec[i])); continue; }
      const p = other(sec[i]); if (p != null) { done.push(p); continue; }
      let k = Math.min(5, sec.length - i), e = null; // a modifier can take several lines
      for (; k > 0; k--) { const part = sec.slice(i, i + k); if (part.some((l, j) => j && l.startsWith('{'))) continue; e = modifier(part.map((l, j) => j < k - 1 ? l.replace(TAG, '') : l).join(' ')); if (e != null) break; }
      if (e != null) { done.push(...e.split('\n')); i += k - 1; } else if (!/^Для разделения/.test(sec[i])) done.push(sec[i]); // left in Russian: shown as it is, not searched for
    }
    out.push(done);
  });
  return out.map(s => s.join('\n')).join('\n--------\n');

  function named(names) {
    if (rarity === 'Unique' && names.length > 1) return [W.byName.get(names[0].replace(/^"|"$/g, '')) || names[0], baseOf(names[1], known)];
    if (rarity === 'Rare' && names.length > 1) return [names[0], baseOf(names[1], known)];
    return [baseOf(names[names.length - 1], known)];
  }
}
const hero = c => words().heroes[c] || c; // "Ведьма" -> "Witch"
module.exports = { isItem, toEnglish, hero };
