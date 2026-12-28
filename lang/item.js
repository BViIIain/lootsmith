// An item copied from the game in another language, written as the English game would have, so everything after it (price check, gear
// check, My gear) works the same. Names and modifiers come from lang/<code>-game.js, the labels are the game's own.
const { lines } = require('../lang.js');
const LANGS = {
  ru: {
    first: ['Класс предмета', 'Редкость'], cannot: /^Вы не можете использовать этот предмет/,
    label: { 'Уровень предмета': 'Item Level', 'Размер стопки': 'Stack Size', 'Гнезда': 'Sockets', 'Гнёзда': 'Sockets', 'Качество': 'Quality', 'Физический урон': 'Physical Damage', 'Урон от стихий': 'Elemental Damage',
      'Урон от молнии': 'Lightning Damage', 'Урон от холода': 'Cold Damage', 'Урон от огня': 'Fire Damage', 'Урон хаосом': 'Chaos Damage', 'Шанс крит. попадания': 'Critical Hit Chance', 'Шанс критического удара': 'Critical Hit Chance', 'Атак в секунду': 'Attacks per Second',
      'Время перезарядки': 'Reload Time', 'Броня': 'Armour', 'Уклонение': 'Evasion Rating', 'Энергетический щит': 'Energy Shield', 'Рунический барьер': 'Runic Ward', 'Шанс блока': 'Block chance', 'Дух': 'Spirit', 'Уровень': 'Level', 'Требования': 'Requirements',
      'Требуется': 'Requires', 'Примечание': 'Note', 'Радиус': 'Radius', 'Ячейки оберегов': 'Charm Slots', 'Уровень области': 'Area Level', 'Число испытаний': 'Number of Trials', 'Уровень путевого камня': 'Waystone Tier', 'Уровень монстров': 'Monster Level',
      'Доступно возрождений': 'Revives Available', 'Размер групп монстров': 'Pack Size', 'Волшебные монстры': 'Magic Monsters', 'Редкие монстры': 'Rare Monsters', 'Шанс выпадения путевого камня': 'Waystone Drop Chance', 'Редкость предметов': 'Item Rarity',
      'Редкость монстров': 'Monster Rarity', 'Эффективность монстров': 'Monster Effectiveness', 'Сила': 'Str', 'Ловкость': 'Dex', 'Ловк': 'Dex', 'Интеллект': 'Int', 'Инт': 'Int' },
    cls: { 'Обувь': 'Boots' }, // an older name
    rarity: { 'Обычный': 'Normal', 'Волшебный': 'Magic', 'Редкий': 'Rare', 'Уникальный': 'Unique', 'Камень': 'Gem', 'Валюта': 'Currency', 'Гадальная карта': 'Divination Card', 'Задание': 'Quest' },
    state: { 'Осквернено': 'Corrupted', 'Дважды осквернено': 'Twice Corrupted', 'Отражено': 'Mirrored', 'Освящено': 'Sanctified', 'Неизменяемый': 'Unmodifiable', 'Расколотый предмет': 'Fractured Item', 'Победный': 'Victorious', 'Трусливый': 'Cowardly', 'Смертельный': 'Deadly' },
    // "(implicit)" and "(augmented)" stay English in every language of the game; the Russian ones are here in case that changes
    mark: [[/ \(собственн[^)]*\)$/i, ' (implicit)'], [/ \(руна\)$/i, ' (rune)'], [/ \(зачаров[^)]*\)$/i, ' (enchant)'], [/ \(очерн[^)]*\)$/i, ' (desecrated)'], [/ \(раскол[^)]*\)$/i, ' (fractured)'], [/ \(ремесл[^)]*\)$/i, ' (crafted)']],
    fixed: ' — Неизменяемое значение',
    quality: [[/здоров/i, 'Life'], [/ман/i, 'Mana'], [/огн/i, 'Fire'], [/холод/i, 'Cold'], [/молни/i, 'Lightning'], [/хаос/i, 'Chaos'], [/физич/i, 'Physical'], [/характ/i, 'Attribute'], [/защит/i, 'Defence'], [/скорост/i, 'Speed'], [/чарод/i, 'Caster'], [/атак/i, 'Attack']],
    extra: / высокого качества$|^(Образцов|Исключительн)(ый|ая|ое|ые) /gi, // Superior, Exceptional
    tier: 'Уровень', rank: 'Ранг', kinds: [[/раскол/, 'Fractured '], [/очерн/, 'Desecrated '], [/ремесл/, 'Crafted ']],
    what: [[/префикс/, 'Prefix Modifier'], [/суффикс/, 'Suffix Modifier'], [/собственн/, 'Implicit Modifier'], [/уникальн/, 'Unique Modifier'], [/осквернен/, 'Corruption Enhancement'], [/улучшен|зачаров/, 'Enhancement']],
    more: /^(.*)% увеличение$/, unknown: /^Неопознано(?: \(Ранг (\d+)\))?$/, qualityOf: /^Качество \((.+?)\): (.*)$/, grants: 'Дарует умение', notable: 'Значимые пассивные умения в радиусе также дают: ', requires: /^Требуется:? (.*\d.*)$/, easier: /требовани\S* к (характеристикам|силе)/i, charges: /заряд/i, split: /^Для разделения/, comma: true // 1,5 for 1.5
  },
  es: {
    first: ['Clase de objeto', 'Rareza'], cannot: /^No puedes usar este objeto/,
    label: { 'Nivel de objeto': 'Item Level', 'Tamaño de la pila': 'Stack Size', 'Engarces': 'Sockets', 'Calidad': 'Quality', 'Daño físico': 'Physical Damage', 'Daño elemental': 'Elemental Damage', 'Daño de rayo': 'Lightning Damage', 'Daño de hielo': 'Cold Damage',
      'Daño de fuego': 'Fire Damage', 'Daño de caos': 'Chaos Damage', 'Probabilidad de impacto crítico': 'Critical Hit Chance', 'Ataques por segundo': 'Attacks per Second', 'Tiempo de recarga': 'Reload Time', 'Armadura': 'Armour', 'Evasión': 'Evasion Rating',
      'Escudo de energía': 'Energy Shield', 'Barrera rúnica': 'Runic Ward', 'Probabilidad de bloqueo': 'Block chance', 'Espíritu': 'Spirit', 'Nivel': 'Level', 'Requisitos': 'Requirements', 'Requiere': 'Requires', 'Nota': 'Note', 'Radio': 'Radius',
      'Espacios para vial': 'Charm Slots', 'Nivel del área': 'Area Level', 'Número de pruebas': 'Number of Trials', 'Grado de la piedra guía': 'Waystone Tier', 'Nivel de los monstruos': 'Monster Level', 'Resurrecciones disponibles': 'Revives Available',
      'Tamaño de los grupos de monstruos': 'Pack Size', 'Monstruos mágicos': 'Magic Monsters', 'Monstruos raros': 'Rare Monsters', 'Probabilidad de que caigan piedras guía': 'Waystone Drop Chance', 'Rareza de objetos': 'Item Rarity',
      'Rareza de los monstruos': 'Monster Rarity', 'Efectividad de los monstruos': 'Monster Effectiveness', 'Fuerza': 'Str', 'Fue': 'Str', 'Destreza': 'Dex', 'Des': 'Dex', 'Inteligencia': 'Int', 'Int': 'Int' },
    cls: {},
    rarity: { 'Normal': 'Normal', 'Mágico': 'Magic', 'Raro': 'Rare', 'Único': 'Unique', 'Gema': 'Gem', 'Objetos monetarios': 'Currency', 'Carta de adivinación': 'Divination Card', 'Misión': 'Quest' },
    state: { 'Corrupto': 'Corrupted', 'Doblemente corrupto': 'Twice Corrupted', 'Reflejado': 'Mirrored', 'Santificado': 'Sanctified', 'No se puede modificar': 'Unmodifiable', 'Objeto fracturado': 'Fractured Item', 'Victorioso': 'Victorious', 'Cobarde': 'Cowardly', 'Letal': 'Deadly' },
    mark: [], fixed: ' — Valor fijo',
    quality: [[/vida/i, 'Life'], [/maná/i, 'Mana'], [/fuego/i, 'Fire'], [/hielo/i, 'Cold'], [/rayo/i, 'Lightning'], [/caos/i, 'Chaos'], [/físic/i, 'Physical'], [/atribut/i, 'Attribute'], [/defens/i, 'Defence'], [/velocidad/i, 'Speed'], [/hechizo/i, 'Caster'], [/ataque/i, 'Attack']],
    extra: / (superior|excepcional)(es)?$/gi,
    tier: 'Grado', rank: 'Rango', kinds: [[/fracturado/, 'Fractured '], [/profanado/, 'Desecrated '], [/de fabricación/, 'Crafted ']],
    what: [[/prefijo/, 'Prefix Modifier'], [/sufijo/, 'Suffix Modifier'], [/implícito/, 'Implicit Modifier'], [/único/, 'Unique Modifier'], [/corrupción/, 'Corruption Enhancement'], [/mejor/, 'Enhancement']],
    more: /^Aumentado un (.*)%$/i, unknown: /^Sin identificar(?: \(Grado (\d+)\))?$/, qualityOf: /^Calidad \((.+?)\): (.*)$/, grants: 'Otorga la habilidad', notable: 'Las habilidades pasivas notables dentro del radio también otorgan ', requires: /^Requiere:? (?!\d+ enemigos)(.*\d.*)$/, easier: /requisitos? de (atributos|fuerza)/i, charges: /cargas?/i, split: /^(Mayús|Shift)/
  }
};
const TAG = / \((?:implicit|rune|enchant|desecrated|fractured|crafted)\)$/;
const codeOf = t => Object.keys(LANGS).find(c => LANGS[c].first.some(f => String(t).replace(/^\uFEFF?\s*/, '').startsWith(f + ': '))), isItem = t => !!codeOf(t);

const W = {}; let L; // the words of each language, and the labels of the item being read
function words(code) {
  if (W[code]) return W[code];
  const g = require(`./${code}-game.js`).LANG_GAME, byName = new Map(), byAffix = new Map();
  for (const [e, r] of Object.entries(g.names)) if (!byName.has(r)) byName.set(r, e);
  for (const [e, l] of Object.entries(g.affixes)) for (const r of l) for (const k of [/^of /.test(e) ? 'S' : 'P', '']) if (!byAffix.has(k + r)) byAffix.set(k + r, e); // one word can be a prefix and a suffix
  return W[code] = { names: Object.entries(g.names), byName, byAffix, classes: g.classes, heroes: g.heroes, twins: Object.values(g.twins || {}), line: lines([...g.stats, ...g.shown], 1, 0) };
}
// A base name, also inside a Magic item's name ("Здравое золотое кольцо силача"): the longest one that fits
function baseOf(W, name, known) {
  const { byName } = W, clean = name.replace(L.extra, ''), hit = byName.get(clean) || byName.get(name); if (hit && (!known || known(hit))) return hit;
  const other = W.names.find(([e, r]) => r === clean && known?.(e)); if (other || hit) return other ? other[0] : hit; // one Russian name for a kind of shield and for a shield
  const low = clean.toLowerCase(), find = ok => { let best = null; for (const [r, e] of byName) if (r.length > 3 && (!best || r.length > best[0].length) && ok(e) && low.includes(r.toLowerCase())) best = [r, e]; return best && best[1]; };
  return known && find(known) || find(e => / /.test(e)) || name; // waystones and relics are no gear bases: any name then
}
// Two bases with one name in that language: the requirements tell which it is. A modifier can raise the level, and lower the rest.
function twin(W, base, secs) {
  const l = W.twins.find(t => t.some(b => b[0] === base)); if (!l) return base;
  const said = secs.flat(), asks = said.map(x => other(W, x) || '').filter(x => /^(Requires|Level|Str|Dex|Int|Runic Ward)\b/.test(x)).join('\n'), n = k => +(asks.match(new RegExp(`(\\d+)(?: \\([^)]*\\))? ${k}|${k}: (\\d+)`)) || []).slice(1).find(Boolean) || 0;
  const level = +(asks.match(/Level:? (\d+)/)?.[1] || 0), ward = +/^Runic Ward:/m.test(asks), easier = said.some(x => L.easier.test(x));
  const off = b => (b[1] > level ? 1000 : 0) + (b[5] !== ward ? 500 : 0) + (easier ? 0 : Math.abs(b[2] - n('Str')) + Math.abs(b[3] - n('Dex')) + Math.abs(b[4] - n('Int'))) - b[1] / 100;
  return [...l].sort((a, b) => off(a) - off(b))[0][0];
}
function head(W, l) {
  const [first, ...rest] = l.replace(/^\{\s*|\s*\}$/g, '').split(' — '), h = first.toLowerCase().replace(/"[^"]*"/, ''), name = first.match(/"([^"]*)"/)?.[1].trim(), num = w => first.match(new RegExp('\\(' + w + ': (\\d+)\\)'))?.[1], tier = num(L.tier), rank = num(L.rank);
  const kind = L.kinds.filter(x => x[0].test(h)).map(x => x[1]).join(''), what = L.what.find(x => x[0].test(h))?.[1] || 'Modifier';
  const more = rest.map(x => x.replace(L.more, '$1% Increased')).filter(x => /Increased$/.test(x));
  return `{ ${kind}${what}${name ? ` "${W.byAffix.get(what[0] + name) || W.byAffix.get(name) || name}"` : ''}${tier ? ` (Tier: ${tier})` : ''}${rank ? ` (Rank: ${rank})` : ''}${more.map(x => ' — ' + x).join('')} }`;
}
const dot = s => L.comma ? s.replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2') : s;
function modifier(W, l, own) {
  let s = l.trim(), end = ''; for (const [re, en] of L.mark) s = s.replace(re, en);
  if (s.endsWith(L.fixed)) { s = s.slice(0, -L.fixed.length); end = ' — Unscalable Value'; }
  const tag = s.match(TAG)?.[0] || ''; s = dot(s.replace(TAG, ''));
  let e = W.line(s, x => own.has(shapeOf(x)));
  if (e == null && s.startsWith(L.notable) && (e = W.line(s.slice(L.notable.length), () => false)) != null) e = 'Notable Passive Skills in Radius also grant ' + e; // a Time-Lost jewel's: the word list has only its second half
  return e == null ? null : e.split('\n').map(x => x + tag + end).join('\n');
}
function other(W, l) {
  const s = l.trim(); let m;
  if (L.state[s]) return L.state[s];
  if ((m = s.match(L.unknown))) return 'Unidentified' + (m[1] ? ` (Tier ${m[1]})` : '');
  if ((m = s.match(L.qualityOf))) return `Quality (${L.quality.find(q => q[0].test(m[1]))?.[1] || m[1]} Modifiers): ${m[2]}`;
  if (s.startsWith(L.grants + ': ') && W.byName.has(m = s.slice(L.grants.length + 2))) return 'Grants Skill: ' + W.byName.get(m);
  if ((m = s.match(L.requires))) return 'Requires: ' + m[1].replace(/\p{L}+/gu, w => L.label[w] || w);
  if ((m = s.match(/^([^:]+):(.*)$/)) && (L.label[m[1]] || W.byName.has(m[1])) && !s.startsWith(L.grants)) return `${L.label[m[1]] || W.byName.get(m[1])}:${dot(m[2])}`;
  return null;
}
const shapeOf = s => s.replace(/\([^)]*\d[^)]*\)|[\d.]+/g, '#').replace(/#+/g, '#').replace(/\s+/g, ' ');
// known(name): whether an English name is an item base (keeps a Magic item's base from being taken for a skill's name)
// rolls(base): the modifiers that base can have, to tell apart English ones that are worded the same in the other language
function toEnglish(text, known, rolls) {
  const code = codeOf(text); if (!code) return text;
  L = LANGS[code];
  const W = words(code), [CLS, RAR] = L.first.map(f => f + ': '), secs = String(text).replace(/\r/g, '').trim().split(/\n-{8}\n?/).map(s => s.split('\n').map(l => l.trim()).filter(Boolean)), out = [];
  let rarity = '', cls = '', own = new Set();
  const naming = names => { const l = named(names); own = new Set((rolls?.(l[l.length - 1]) || []).map(shapeOf)); return l; };
  secs.forEach((sec, n) => {
    const done = [];
    if (sec[0]?.startsWith(CLS) || n === 0) {
      const names = [];
      for (const l of sec) {
        if (l.startsWith(CLS)) { const c = l.slice(CLS.length); done.push('Item Class: ' + (cls = W.classes[c] || L.cls[c] || W.byName.get(c) || c)); }
        else if (l.startsWith(RAR)) done.push('Rarity: ' + (rarity = L.rarity[l.slice(RAR.length)] || l.slice(RAR.length)));
        else if (L.cannot.test(l)) done.push('You cannot use this item. Its stats will be ignored');
        else names.push(l); }
      if (names.length) done.push(...naming(names));
      return out.push(done);
    }
    if (n === 1 && /^You cannot use/.test(out[0][out[0].length - 1])) return out.push(naming(sec)); // the name then comes in the next part
    // what a flask or charm does when used is not a modifier; a modifier comes after the item level
    if (/^(Life|Mana) Flasks|^Charms/.test(cls) && !sec.some(l => l.startsWith('{')) && sec.some(l => L.charges.test(l)) && !(out.some(s => /^Item Level/.test(s[0])) && sec.some(l => modifier(W, l, own) != null))) return out.push(['Currently has 0 Charges']);
    for (let i = 0; i < sec.length; i++) {
      if (sec[i].startsWith('{')) { done.push(head(W, sec[i])); continue; }
      const p = other(W, sec[i]); if (p != null) { done.push(p); continue; }
      let k = Math.min(5, sec.length - i), e = null; // a modifier can take several lines
      for (; k > 0; k--) { const part = sec.slice(i, i + k); if (part.some((l, j) => j && l.startsWith('{'))) continue; e = modifier(W, part.map((l, j) => j < k - 1 ? l.replace(TAG, '') : l).join(' '), own); if (e != null) break; }
      if (e != null) { done.push(...e.split('\n')); i += k - 1; } else if (!L.split.test(sec[i])) done.push(sec[i]); // left in that language: shown as it is, not searched for
    }
    out.push(done);
  });
  return out.map(s => s.join('\n')).join('\n--------\n');

  function named(names) {
    if (rarity === 'Unique' && names.length > 1) return [W.byName.get(names[0].replace(/^"|"$/g, '')) || names[0], twin(W, baseOf(W, names[1], known), secs)];
    if (rarity === 'Rare' && names.length > 1) return [names[0], twin(W, baseOf(W, names[1], known), secs)];
    return [twin(W, baseOf(W, names[names.length - 1], known), secs)];
  }
}
const hero = c => { for (const l in LANGS) { const h = words(l).heroes[c]; if (h) return h; } return c; }; // "Ведьма", "Bruja" -> "Witch"
module.exports = { isItem, toEnglish, hero };
