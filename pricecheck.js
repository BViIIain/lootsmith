// Price checking through the official Path of Exile 2 trade API (the same one pathofexile.com/trade2,
// Exiled Exchange 2 and PoE Overlay II use). No login needed. Respects GGG's rate-limit headers.
//  - parseItem(text): the text PoE2 copies when you hover an item and press Ctrl+C (or Ctrl+Alt+C).
//  - check({ text } | { name, type }): finds the cheapest live listings and an estimate in exalted orbs.
const fs = require('fs');
const path = require('path');

const SITE = 'https://www.pathofexile.com';
const UA = 'Lootsmith/1.0 (local loot filter and price check tool)';
const CACHE_DIR = path.join(process.env.LOOTSMITH_DATA || __dirname, 'cache');
const DAY = 24 * 3600 * 1000;

// ---------- rate limits ----------
// Like Exiled Exchange 2: count our own requests against GGG's limits and wait *before* a limit would be hit, so the
// trade site never puts us on a timeout. Rules come from "X-Rate-Limit-Ip: 5:10:60,15:60:300" (max hits : per seconds :
// timeout) and "X-Rate-Limit-Ip-State" (hits so far); until the first answer we assume the published defaults.
const DEFAULT_RULES = { search: [[5, 10], [15, 60], [30, 300]], fetch: [[12, 4], [16, 12]], data: [[5, 10]] };
const MAX_WAIT = 8000; // longer than this: say when to try again instead of leaving the panel spinning
const WAIT_FILE = path.join(CACHE_DIR, 'trade-wait.json'); // timeouts and recent hits outlive an app restart
const lim = {};
function limiter(policy) {
  if (!lim[policy]) {
    let saved = {}; try { saved = JSON.parse(fs.readFileSync(WAIT_FILE, 'utf8'))[policy] || {}; } catch {}
    if (typeof saved === 'number') saved = { until: saved }; // older file: the timeout only
    const now = Date.now(), recent = (Array.isArray(saved.hits) ? saved.hits : []).filter(t => Number.isFinite(t) && t <= now);
    lim[policy] = { rules: (DEFAULT_RULES[policy] || [[5, 10]]).map(([max, per]) => ({ max, per, hits: recent.filter(t => t > now - per * 1000) })), until: +saved.until || 0, chain: Promise.resolve() };
  }
  return lim[policy];
}
function waitTime(l, now = Date.now()) {
  let w = Math.max(0, l.until - now);
  for (const { max, per, hits } of l.rules) { // each rule keeps its own count: "600 per 6 hours" must not slow the 10-second rule
    const room = Math.max(1, max - 1); // keep one spare hit for safety
    const recent = hits.filter(t => t > now - per * 1000).sort((a, b) => a - b);
    if (recent.length >= room) w = Math.max(w, recent[recent.length - room] + per * 1000 - now + 250);
  }
  return w;
}
function noteLimits(l, h) {
  const rules = (h.get('x-rate-limit-ip') || '').split(',').filter(Boolean).map(r => r.split(':').map(Number));
  const state = (h.get('x-rate-limit-ip-state') || '').split(',').filter(Boolean).map(r => r.split(':').map(Number));
  const now = Date.now();
  if (rules.length) l.rules = rules.map(([max, per], i) => {
    const old = l.rules.find(r => r.per === per), hits = (old ? old.hits : []).filter(t => t > now - per * 1000);
    const [count = 0, , timeout = 0] = state[i] || [];
    for (let k = hits.length; k < count; k++) hits.push(now); // hits from before a restart or from the browser
    if (timeout > 0) setTimeout_(l, timeout);
    return { max, per, hits };
  });
}
function setTimeout_(l, seconds) {
  l.until = Math.max(l.until, Date.now() + seconds * 1000);
  saveLimits();
}
// Without the recent hits a restart (e.g. after an update) started counting from zero and could run into a timeout.
function saveLimits() {
  try {
    const all = {}, now = Date.now();
    for (const [k, v] of Object.entries(lim)) { const keep = Math.max(...v.rules.map(r => r.per)) * 1000; all[k] = { until: v.until, hits: [...new Set(v.rules.flatMap(r => r.hits))].filter(t => t > now - keep).sort((a, b) => a - b).slice(-100) }; }
    fs.mkdirSync(CACHE_DIR, { recursive: true }); fs.writeFileSync(WAIT_FILE, JSON.stringify(all));
  } catch {}
}
const busyError = ms => new Error(`The trade site only allows a few searches a minute. Ready again in ${Math.ceil(ms / 1000)} seconds.`);
async function request(policy, url, body) {
  const l = limiter(policy);
  const run = async () => {
    const w = waitTime(l);
    if (w > MAX_WAIT) throw busyError(w);
    if (w > 0) await new Promise(r => setTimeout(r, w));
    { const t = Date.now(); for (const r of l.rules) r.hits.push(t); saveLimits(); }
    const res = await fetch(url, { method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(15000),
      headers: { 'user-agent': UA, accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
    noteLimits(l, res.headers);
    if (res.status === 429) { const s = +res.headers.get('retry-after') || 60; setTimeout_(l, s); throw busyError(s * 1000); }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error?.message || `trade site answered ${res.status}`);
    return j;
  };
  const p = l.chain.then(run, run); // one request at a time per policy
  l.chain = p.catch(() => {});
  return p;
}

// ---------- trade reference data (stats, base types, leagues), cached for a day ----------
const ref = {};
// maxAge: how old a copy may be (update-prices asks for a fresh item list right after a game patch)
async function tradeData(kind, maxAge = DAY) {
  if (ref[kind] && Date.now() - ref[kind].at < maxAge) return ref[kind].data;
  const file = path.join(CACHE_DIR, `trade-${kind}.json`);
  let data, at = Date.now();
  try { const c = JSON.parse(fs.readFileSync(file, 'utf8')); if (Date.now() - c.at < maxAge) { data = c.data; at = c.at; } } catch {} // keeps its real age: a saved copy isn't new because it was just read
  if (!data) {
    try {
      data = (await request('data', `${SITE}/api/trade2/data/${kind}`)).result;
      fs.mkdirSync(CACHE_DIR, { recursive: true }); fs.writeFileSync(file, JSON.stringify({ at: Date.now(), data }));
    } catch (e) { // offline: fall back to an old copy
      try { data = JSON.parse(fs.readFileSync(file, 'utf8')).data; } catch { throw e; }
    }
  }
  ref[kind] = { at, data };
  if (kind === 'stats') ref.statIndex = null;
  return data;
}
const norm = s => s.replace(/[+-]?\d+(?:\.\d+)?/g, '#').replace(/\+#/g, '#').replace(/\s+/g, ' ').trim();
async function statIndex() {
  const stats = await tradeData('stats');
  if (ref.statIndex) return ref.statIndex;
  const idx = {}; // "explicit|# to maximum life" -> [entries]
  for (const g of stats) for (const e of g.entries) {
    const k = `${g.id}|${norm(e.text.replace(/ \(Local\)$/, '')).toLowerCase()}`;
    (idx[k] = idx[k] || []).push(e);
  }
  return (ref.statIndex = idx);
}
async function leagueFor(preferred) {
  const leagues = (await tradeData('leagues')).filter(l => l.realm === 'poe2');
  if (preferred && leagues.some(l => l.id === preferred)) return preferred;
  if (preferred) throw new Error(`Live price checks aren't available for ${preferred}: the trade site doesn't list that league.`);
  return (leagues.find(l => !/standard|hardcore|^hc /i.test(l.id)) || leagues[0]).id;
}

// ---------- item text ----------
const LOCAL_CLASSES = /bows?|crossbows?|claws?|daggers?|wands?|maces?|sceptres?|staves|staff|quarterstaves|spears?|flails?|axes?|swords?|body armours?|helmets?|gloves|boots|shields?|targes?|bucklers?|foci|talismans?|traps?/i;
const TAGS = ['implicit', 'rune', 'enchant', 'desecrated', 'fractured', 'crafted', 'sanctum', 'skill'];
function parseItem(text) {
  const t = String(text || '').replace(/\r/g, '').trim();
  if (!/^Item Class: /m.test(t) || !/^Rarity: /m.test(t)) throw new Error('That is not item text. In game, hover an item and press Ctrl+C.');
  const sections = t.split(/\n-{8}\n?/).map(s => s.split('\n').map(l => l.trim()).filter(Boolean));
  const head = sections[0];
  const item = { cls: head[0].replace('Item Class: ', ''), rarity: head[1].replace('Rarity: ', ''), mods: [], quality: 0, props: { pdmg: 0, edmg: 0, cdmg: 0, aug: {} } };
  const waystone = /Waystone/i.test(item.cls); if (waystone) item.area = []; // its bonuses: "Item Rarity: +30% (augmented)"
  const names = head.slice(2);
  item.name = names[0]; item.base = item.line = names[names.length - 1].replace(item.rarity === 'Currency' ? /^Superior / : /^(Superior|Exceptional) /, ''); // line: as written, base: may be shortened by resolveBase
  if (names.length < 2) item.name = null;
  let modType = 'explicit', incr = 0, affix = null; // affix: { slot: 'P' | 'S', tier } from the advanced copy's headers, incr: "40% Increased" there (catalyst quality)
  item.prefixes = 0; item.suffixes = 0; item.affixes = []; // affixes: { slot, tier, name, text }, one per prefix or suffix (its lines together)
  for (const sec of sections.slice(1)) for (const raw of sec) {
    let m;
    if ((m = raw.match(/^Item Level: (\d+)/))) item.ilvl = +m[1];
    else if ((m = raw.match(/^Sockets: (.+)$/))) item.sockets = (m[1].match(/\bS\b/g) || []).length, item.jewels = (m[1].match(/\bJ\b/g) || []).length, item.gemSockets = (m[1].match(/\bG\b/g) || []).length; // "Sockets: S S": one S per socket, G on a gem
    else if ((m = raw.match(/^Requires:? .*?Level (\d+)/)) || (/^Requirements/.test(sec[0]) && (m = raw.match(/^Level: (\d+)/)))) item.req = +m[1];
    else if ((m = raw.match(/^Stack Size: ([\d,.]+)/))) item.stack = +m[1].replace(/[,.]/g, '');
    else if ((m = raw.match(/^Quality(?: \((.+?) Modifiers\))?: \+?(\d+)%/))) { item.quality = +m[2]; if (m[1]) item.qualityKind = m[1]; } // "Quality (Fire Modifiers): +40%": from a catalyst
    else if ((m = raw.match(/^Waystone Tier: (\d+)/))) item.tier = +m[1];
    else if ((m = raw.match(/^Area Level: (\d+)/)) && (TRIALS[item.cls] || /^Expedition Logbook/.test(item.cls))) { item.areaLevel = +m[1]; if (TRIALS[item.cls]) item.trialGuide = TRIALS[item.cls]; }
    else if ((m = raw.match(/^Number of Trials: (\d+)/))) item.trials = +m[1];
    else if (item.cls === 'Inscribed Ultimatum' && /^(Victorious|Cowardly|Deadly)$/.test(raw)) item.fate = raw;
    else if (/^Tablet/.test(item.cls) && (m = raw.match(/^(\d+) uses? remaining(?: \(implicit\))?$/))) item.uses = +m[1];
    // the item's own numbers, as the game shows them (quality and local modifiers included); "(augmented)" = raised by a modifier
    else if ((m = raw.match(/^(Armour|Evasion Rating|Energy Shield|Runic Ward|Spirit|Block chance|Critical Hit Chance|Attacks per Second): ([\d.,]+)/i))) {
      const k = { armour: 'ar', 'evasion rating': 'ev', 'energy shield': 'es', 'runic ward': 'ward', spirit: 'spirit', 'block chance': 'block', 'critical hit chance': 'crit', 'attacks per second': 'aps' }[m[1].toLowerCase()];
      item.props[k] = +m[2].replace(/,/g, ''); if (/augmented/.test(raw)) item.props.aug[k] = true;
    }
    else if ((m = raw.match(/^(Physical|Elemental|Fire|Cold|Lightning|Chaos) Damage: (.+)/))) {
      const k = m[1] === 'Physical' ? 'pdmg' : m[1] === 'Chaos' ? 'cdmg' : 'edmg';
      item.props[k] += avgRanges(m[2]); if (/augmented/.test(raw)) item.props.aug[k] = true;
    }
    else if ((m = raw.match(/^Level: (\d+)/)) && /gem/i.test(item.rarity + item.cls)) item.gemLevel = item.gemLevel || +m[1];
    else if ((m = raw.match(/^Level: (\d+)$/)) && item.rarity === 'Currency') item.level = item.level || +m[1]; // e.g. Thaumaturgic Flux, priced per level
    else if (waystone && (m = raw.match(/^([A-Z][A-Za-z ]+): ([+-]?\d+(?:\.\d+)?%?)/)) && !/^(Item Level|Quality|Requires|Level|Stack Size)$/.test(m[1])) item.area.push([m[1], m[2]]);
    else if (/^(Twice )?Corrupted$/.test(raw)) { item.corrupted = true; if (raw !== 'Corrupted') item.twice = true; }
    else if (/^(Mirrored|Sanctified|Unmodifiable)$/.test(raw)) item[raw.toLowerCase()] = true;
    else if (raw === 'Fractured Item') item.fractured = true;
    else if ((m = raw.match(/^Unidentified(?: \(Tier (\d+)\))?$/))) { item.unid = true; if (m[1]) item.unidTier = +m[1]; }
    else if ((m = raw.match(/^\{ (.+?) \}$/))) { // advanced copy (Ctrl+Alt+C): "{ Prefix Modifier "Hale" (Tier: 3) — Life }"
      const h = m[1].toLowerCase();
      modType = TAGS.find(x => h.startsWith(x)) || (/unique|prefix|suffix/.test(h) ? 'explicit' : modType);
      if (h.startsWith('implicit')) modType = 'implicit';
      incr = +(h.match(/(\d+)% increased$/)?.[1] || 0);
      const a = h.match(/(prefix|suffix) modifier/), tier = h.match(/\(tier: (\d+)\)/);
      affix = a ? { slot: a[1] === 'prefix' ? 'P' : 'S', tier: tier ? +tier[1] : null } : null;
      if (a) { item.affixes.push({ slot: affix.slot, tier: affix.tier, name: (m[1].match(/"([^"]+)"/) || [])[1], text: '' }); item.advanced = true; item[a[1] === 'prefix' ? 'prefixes' : 'suffixes']++; }
    }
    else if (looksLikeMod(raw, sec, item)) {
      const tag = raw.match(/ \((implicit|rune|enchant|desecrated|fractured|crafted)\)$/);
      const line = raw.replace(/ \((implicit|rune|enchant|desecrated|fractured|crafted)\)$/, '').replace(/(\d+(?:\.\d+)?)\([\d.]+-[\d.]+\)/g, '$1').replace(/ — Unscalable Value$/, '');
      // "+82(70-84) to maximum Life": how good the roll is within its tier, 0..1
      const r = raw.match(/(\d+(?:\.\d+)?)\(([\d.]+)-([\d.]+)\)/), roll = r && +r[3] > +r[2] ? Math.max(0, Math.min(1, (+r[1] - +r[2]) / (+r[3] - +r[2]))) : null;
      if (affix && !/^(implicit|rune|enchant)$/.test(tag?.[1])) { const a = item.affixes[item.affixes.length - 1]; a.text += (a.text && '\n') + line; }
      item.mods.push({ text: line, type: tag ? tag[1] : modType, ...(affix && !tag ? { affix: affix.slot, tier: affix.tier } : {}), ...(roll != null ? { roll } : {}), ...(r ? { range: r[2] + '-' + r[3] } : {}), ...(incr && !/^(rune|enchant)$/.test(tag?.[1]) && !/ — Unscalable Value$/.test(raw) ? { incr } : {}) });
    }
  }
  return item;
}
const avgRanges = s => (s.replace(/(\d),(?=\d{3})/g, '$1').match(/\d+-\d+/g) || []).reduce((a, r) => { const [lo, hi] = r.split('-').map(Number); return a + (lo + hi) / 2; }, 0);
// Property lines ("Armour: 450", "Requirements:", "Sockets: S S") are not modifiers.
function looksLikeMod(line, sec, item) {
  if (/^[A-Z][\w' ]+: /.test(line) && !/^(Adds|Grants|Allocates)/.test(line)) return false;
  if (/^(Requirements|Note|Requires|Place into|Right click|Can be|This is a|Travel to|Reflecting|Socketed in|Used automatically|Can only hold charges)/.test(line)) return false;
  if (sec.length && /^(Requirements|Sockets)/.test(sec[0])) return false;
  // Flask and charm properties ("Lasts 4 Seconds", "Consumes 20 of 40 Charges", and the buff they give while active,
  // e.g. "+25% to Cold Resistance") describe what the item does when used; they are not modifiers.
  if (sec.some(l => /^(Lasts [\d.]+ Seconds?|Consumes \d+ of \d+ Charges|Currently has \d+ Charges?|Recovers )/.test(l))) return false;
  if (line === item.name || line === item.base) return false;
  return /[a-z]/.test(line) && !line.startsWith('"');
}
// Like the trade site's "pseudo" stats and EE2: resistances and life are compared as totals, so a belt with
// 31% fire + 25% cold matches any belt with 56% total elemental resistance.
const PSEUDO = [
  ['pseudo.pseudo_total_elemental_resistance', '+#% total Elemental Resistance', t => { const m = t.match(/^#% to (fire|cold|lightning)(?: and (fire|cold|lightning|chaos))? resistances?$/); return m ? (m[2] && m[2] !== 'chaos' ? 2 : 1) : t === '#% to all elemental resistances' ? 3 : 0; }],
  ['pseudo.pseudo_total_chaos_resistance', '+#% total to Chaos Resistance', t => /^#% to (\w+ and )?chaos resistances?$/.test(t) ? 1 : 0],
  ['pseudo.pseudo_total_life', '+# total maximum Life', t => t === '# to maximum life' ? 1 : 0],
];
function pseudoTotal(item, weight) {
  let total = 0, parts = 0;
  for (const m of item.mods) { const w = !m.pseudo && m.value != null && weight(norm(m.text).toLowerCase()); if (w) { total += w * m.value; parts++; m.inPseudo = true; } }
  return { total, parts };
}
function addPseudo(item) {
  if (item.rarity === 'Unique') return;
  for (const [id, label, weight] of PSEUDO) {
    const { total, parts } = pseudoTotal(item, weight);
    if (parts) item.mods.push({ text: label.replace('#', Math.round(total)), type: 'pseudo', id, label, value: Math.round(total), pseudo: true });
  }
}
const LOCAL_WARD = /stat_774059442$/; // "# to maximum Runic Ward" is listed twice: this one is an armour's own, the other is for jewellery and weapons
// Crit chance and attack speed are listed twice as well: a weapon's own, and the one everything else gives you.
const WEAPON_OWN = /stat_(2375316951|210067635)$/, NOT_WEAPON = /stat_(587431675|681332047)$/;
const sided = (hits, weapon) => { const fit = hits.filter(e => !(weapon ? NOT_WEAPON : WEAPON_OWN).test(e.id)); return fit.length ? fit : hits; };
// Lines the trade site doesn't mark "(Local)" though the item's own DPS or defences already include them. Exact names: "#% increased maximum Energy Shield" is another line.
const IN_TOTAL = /^#% increased (Physical Damage|Energy Shield|Armour and Evasion|(Armour|Evasion) and Energy Shield|Armour, Evasion and Energy Shield)$/;
async function matchMods(item) {
  item.mods = item.mods.filter(m => !m.pseudo && m.type !== 'item');
  const idx = await statIndex(), local = LOCAL_CLASSES.test(item.cls);
  for (const mod of item.mods) {
    const nums = (mod.text.match(/[+-]?\d+(?:\.\d+)?/g) || []).map(Number);
    let key = norm(mod.text).toLowerCase(), sign = 1;
    const group = mod.type === 'explicit' && /Relics$/.test(item.cls) ? 'sanctum' : mod.type; // relics have stats of their own, some with the same text as a normal one
    let hits = idx[`${group}|${key}`];
    if (!hits && /reduced|less/.test(key)) { hits = idx[`${group}|${key.replace('reduced', 'increased').replace('less', 'more')}`]; sign = -1; }
    if (!hits && group !== 'explicit') hits = idx[`explicit|${key}`];
    if (hits?.length > 1 && !(item.props?.ward > 0)) hits = hits.filter(e => !LOCAL_WARD.test(e.id));
    if (!hits) continue;
    hits = sided(hits, item.props?.aps > 0);
    const pick = hits.find(e => / \(Local\)$/.test(e.text) === local) || hits[0];
    mod.id = pick.id; mod.label = pick.text;
    mod.value = nums.length ? sign * nums.reduce((a, b) => a + b, 0) / nums.length : null; // "Adds 5 to 10" -> 7.5, like the trade site
  }
  addPseudo(item);
  addProps(item);
  return item;
}
// The item's own defence and damage numbers already include its local modifiers ("84% increased Armour", "Adds 10 to
// 20 Physical Damage"), so the search uses those totals instead, like EE2. The local lines stay listed, unticked.
// Number of Trials by area level: [lowest area level, trials] (Ultimatum checked against live trade listings, Dec 2026). The trade site can't search by it.
const TRIALS = { 'Inscribed Ultimatum': [[1, 4], [60, 7], [75, 10]], 'Trial Coins': [[24, 1], [45, 2], [60, 3], [75, 4]] };

function addProps(item) {
  // Corruption: on by default for rares, uniques and gems (a corrupted item can't be changed, so it's worth less). Not asked where it can't be corrupted anyway.
  if (['Rare', 'Unique', 'Gem'].includes(item.rarity) && !item.unid && (item.corrupted || !(item.unmodifiable || item.sanctified)))
    item.mods.push({ text: item.corrupted ? 'Corrupted' : 'Not corrupted', type: 'item', id: 'misc.corrupted', filter: ['misc_filters', 'corrupted'], option: item.corrupted ? 'true' : 'false', prop: true, flag: true });
  for (const [k, text] of [['twice', 'Twice Corrupted'], ['mirrored', 'Mirrored'], ['sanctified', 'Sanctified']]) { const key = k === 'twice' ? 'twice_corrupted' : k;
    if (item[k]) item.mods.push({ text, type: 'item', id: 'misc.' + key, filter: ['misc_filters', key], option: 'true', prop: true, flag: true }); }
  if (item.fate) item.mods.push({ text: item.fate + ' Fate', type: 'item', id: 'map.ultimatum_hint', filter: ['map_filters', 'ultimatum_hint'], option: item.fate, prop: true, flag: true });
  // Unidentified tier: on at first for tier 5 only
  if (item.unidTier) item.mods.push({ text: `Unidentified (Tier ${item.unidTier})`, short: 'Unidentified tier', shown: String(item.unidTier), type: 'item', id: 'misc.unidentified_tier', filter: ['misc_filters', 'unidentified_tier'], value: item.unidTier, exact: true, level: true, tile: true, ...(item.unidTier < 5 ? { optional: true } : {}) });
  // Fractured (a locked modifier): on by default, so it is compared with other fractured items (crafting bases are priced apart).
  if (item.fractured) item.mods.push({ text: 'Fractured', type: 'item', id: 'misc.fractured_item', filter: ['misc_filters', 'fractured_item'], option: 'true', prop: true, flag: true });
  // A unique looked up by name (Market) has no item text, so no stats of its own.
  const p = item.props || (item.props = { pdmg: 0, edmg: 0, cdmg: 0, aug: {} }), unique = item.rarity === 'Unique', aug = k => k.split(',').some(x => p.aug?.[x]);
  // The trade site lists some local lines without "(Local)": added damage and base crit ("+1.5% to Critical Hit Chance") on weapons, Runic Ward on armour.
  const isLocal = m => / \(Local\)$/.test(m.label || '') || (p.aps > 0 && /^(Adds # to # \w+ Damage|#% to Critical Hit Chance)$/.test(m.label || '')) || (p.ward > 0 && /^(# to maximum|#% increased) Runic Ward$/.test(m.label || ''));
  for (const [key, short, value, shown, augBy, covers, main] of PROPS) {
    const v = value(p); if (!(v > 0)) continue;
    // Mostly physical: Physical DPS is asked for too, or a physical bow would be compared with elemental ones of the same DPS.
    const phys = key === 'pdps' && !unique && item.rarity !== 'Normal' && v >= PROPS[0][2](p) * 0.67;
    if (key === 'pdps' && !phys && Math.abs(v - PROPS[0][2](p)) < 0.05) continue; // physical only: the same as DPS
    // Local lines already counted in this number ("Adds 5 to 10 Physical Damage" in the DPS) start folded away, and
    // the number is searched instead, like EE2. DPS and defences start ticked; crit and block when a modifier raised them.
    const local = covers ? item.mods.filter(m => !m.prop && isLocal(m) && covers.test(m.label)) : [];
    local.forEach(m => { m.inProp = true; });
    // A fractured one stays on (the locked modifier can be what a buyer pays for), and a unique's rolls stay in sight.
    if (covers && !unique) item.mods.filter(m => !m.prop && m.type !== 'fractured' && OWN_TYPE.includes(m.type) && IN_TOTAL.test(m.label || '') && covers.test(m.label)).forEach(m => { m.inProp = m.inTotal = true; });
    const val = Math.round(v * 100) / 100;
    item.mods.push({ text: `${short}: ${shown(val)}`, short, shown: shown(val), aug: aug(augBy), type: 'item', id: 'equipment.' + key, filter: ['equipment_filters', key],
      value: val, prop: true, tile: true, ...(unique || !(main || phys || local.length) ? { optional: true } : {}) });
  }
  if (item.ilvl && !unique && !item.areaLevel) item.mods.push({ text: `Item level ${item.ilvl}`, short: 'Item level', shown: String(item.ilvl), type: 'item', id: 'type.ilvl', filter: ['type_filters', 'ilvl'], value: item.ilvl, exact: true, level: true, tile: true });
  // Required level: what you can wear, so it searches "at most" this level by default.
  if (item.req && item.rarity !== 'Gem') item.mods.push({ text: `Requires level ${item.req}`, short: 'Req. level', shown: String(item.req), type: 'item', id: 'req.lvl', filter: ['req_filters', 'lvl'], value: item.req, atMost: true, level: true, tile: true });
  // Sockets: off at first (an Artificer's Orb adds one cheaply); switch on and set the minimum, e.g. 1 -> 2
  if (item.sockets) item.mods.push({ text: `Sockets: ${item.sockets}`, short: 'Sockets', shown: String(item.sockets), type: 'item', id: 'equipment.rune_sockets', filter: ['equipment_filters', 'rune_sockets'], value: item.sockets, exact: true, tile: true, optional: true });
  // Quality: on for gems, flasks and charms, where it sets the price; off for gear (its DPS and defences include it).
  if (item.quality) { const on = item.rarity === 'Gem' || /Flasks|Charms/.test(item.cls);
    item.mods.push({ text: `Quality ${item.quality}%`, short: 'Quality', shown: item.quality + '%', type: 'item', id: 'type.quality', filter: ['type_filters', 'quality'], value: item.quality, exact: true, prop: true, tile: true, ...(on ? {} : { optional: true }) }); }
  // Gem sockets: on at first from 3 up
  if (item.rarity === 'Gem' && item.gemSockets) item.mods.push({ text: `Gem sockets: ${item.gemSockets}`, short: 'Gem sockets', shown: String(item.gemSockets), type: 'item', id: 'misc.gem_sockets', filter: ['misc_filters', 'gem_sockets'], value: item.gemSockets, exact: true, prop: true, tile: true, ...(item.gemSockets < 3 ? { optional: true } : {}) });
  // Tablets: at least as many uses left as yours
  if (item.uses) item.mods.push({ text: `${item.uses} use${item.uses > 1 ? 's' : ''} remaining`, short: 'Uses left', shown: String(item.uses), type: 'item', id: 'pseudo.pseudo_number_of_uses_remaining', value: item.uses, exact: true, prop: true, tile: true });
  // Trials: the area level sets the reward, so compare with nearby levels (5 either side) at first
  if (item.areaLevel) item.mods.push({ text: `Area level ${item.areaLevel}`, short: 'Area level', shown: String(item.areaLevel), type: 'item', id: 'misc.area_level', filter: ['misc_filters', 'area_level'], value: item.areaLevel, span: 5, level: true, tile: true });
  // Gem level: exactly yours at first (a level 20 gem is not priced against level 21 corrupted ones); min and max can change.
  if (item.rarity === 'Gem' && item.gemLevel && !/^Uncut /.test(item.base))
    item.mods.push({ text: `Gem level ${item.gemLevel}`, short: 'Gem level', shown: String(item.gemLevel), type: 'item', id: 'misc.gem_level', filter: ['misc_filters', 'gem_level'], value: item.gemLevel, exact: true, pin: true, level: true, tile: true });
  // Waystone bonuses the trade site can search: off at first (waystones sell by tier), at least yours when switched on.
  for (const [k, v] of item.area || []) { const key = WAY_FILTERS.find(([re]) => re.test(k))?.[1]; if (!key || !(parseFloat(v) > 0)) continue;
    item.mods.push({ text: `${k}: ${v}`, short: k, shown: v, type: 'item', id: 'map.' + key, filter: ['map_filters', key], value: parseFloat(v), exact: true, tile: true, optional: true }); }
  if (unique) return;
  // Open affix slots (known from the advanced copy): crafting room buyers pay for. Rares 3+3 (jewels and tablets 2+2), magic 1+1.
  if (item.advanced && (item.rarity === 'Rare' || item.rarity === 'Magic')) {
    const max = s => item.rarity === 'Magic' ? 1 : (/Jewel|Tablet/.test(item.cls) ? 2 : 3) + allowed(item, s);
    for (const [slot, n] of [['prefix', max('Prefix') - item.prefixes], ['suffix', max('Suffix') - item.suffixes]]) if (n > 0)
      item.mods.push({ text: `${n} empty ${slot}${n > 1 ? 'es' : ''}`.replace('prefixes', 'prefix slots').replace('suffixes', 'suffix slots').replace(/empty (prefix|suffix)$/, 'empty $1 slot'), type: 'item', id: `pseudo.pseudo_number_of_empty_${slot}_mods`, value: n, exact: true, optional: true });
  }
}

const WAY_FILTERS = [[/pack size/i, 'map_packsize'], [/item rarity/i, 'map_iir'], [/waystone drop/i, 'map_bonus'], [/magic monsters/i, 'map_magic_monsters'], [/rare monsters/i, 'map_rare_monsters']];
// [trade filter, tile label, value, shown as, "augmented" if any of these were, local lines it includes, ticked by default]
const PROPS = [
  ['dps', 'DPS', p => p.aps && (p.pdmg + p.edmg + p.cdmg) * p.aps, v => v.toFixed(1), 'pdmg,edmg,cdmg,aps', /damage|attack speed/i, true],
  ['pdps', 'Physical DPS', p => p.aps && p.pdmg * p.aps, v => v.toFixed(1), 'pdmg,aps'],
  ['edps', 'Elemental DPS', p => p.aps && p.edmg * p.aps, v => v.toFixed(1), 'edmg,aps'],
  ['crit', 'Crit chance', p => p.crit, v => v.toFixed(2) + '%', 'crit', /critical hit chance/i],
  ['aps', 'Attacks / sec', p => p.aps, v => v.toFixed(2), 'aps'],
  ['ar', 'Armour', p => p.ar, String, 'ar', /armour/i, true],
  ['ev', 'Evasion', p => p.ev, String, 'ev', /evasion/i, true],
  ['es', 'Energy Shield', p => p.es, String, 'es', /energy shield/i, true],
  ['ward', 'Runic Ward', p => p.ward, String, 'ward', /runic ward/i, true],
  ['block', 'Block chance', p => p.block, v => v + '%', 'block', /block/i],
  ['spirit', 'Spirit', p => p.spirit, String, 'spirit'],
];

// ---------- queries ----------
// Rares and magic items are compared with any item of the same kind (like Exiled Exchange 2), not only the same base.
const CATEGORY = [[/^Claws/, "weapon.claw"], [/^Daggers/, "weapon.dagger"], [/^One Hand Swords/, "weapon.onesword"], [/^One Hand Axes/, "weapon.oneaxe"],
  [/^One Hand Maces/, "weapon.onemace"], [/^Spears/, "weapon.spear"], [/^Flails/, "weapon.flail"], [/^Two Hand Swords/, "weapon.twosword"],
  [/^Two Hand Axes/, "weapon.twoaxe"], [/^Two Hand Maces/, "weapon.twomace"], [/^Quarterstaves/, "weapon.warstaff"], [/^Talismans/, "weapon.talisman"],
  [/^Bows/, "weapon.bow"], [/^Crossbows/, "weapon.crossbow"], [/^Wands/, "weapon.wand"], [/^Sceptres/, "weapon.sceptre"], [/^Staves/, "weapon.staff"],
  [/^Helmets/, "armour.helmet"], [/^Body Armours/, "armour.chest"], [/^Gloves/, "armour.gloves"], [/^Boots/, "armour.boots"], [/^Quivers/, "armour.quiver"],
  [/^Shields/, "armour.shield"], [/^Tower Shields/, "armour.towershield"], [/^Targes/, "armour.targe"], [/^Crest Shields/, "armour.crestshield"], [/^Traps/, "weapon.trap"], [/^Foci/, "armour.focus"], [/^Bucklers/, "armour.buckler"], [/^Amulets/, "accessory.amulet"], [/^Belts/, "accessory.belt"],
  [/^Rings/, "accessory.ring"], [/Jewels?$/, "jewel"], [/^Life Flasks/, "flask.life"], [/^Mana Flasks/, "flask.mana"], [/^Charms/, "flask.charm"], [/Relics$/, "sanctum.relic"]];
const categoryOf = cls => (CATEGORY.find(([re]) => re.test(cls)) || [])[1];
const STATUS = ['available', 'securable', 'online'], LISTED = ['1day', '3days', '1week', '2weeks'];
function buildQuery(item, picked, sameBase = false, factor = 0.9, mins = {}, spare = 0, maxes = {}, trade = {}) {
  const q = { query: { status: { option: STATUS.includes(trade.status) ? trade.status : 'available' }, stats: [{ type: 'and', filters: [] }], filters: {} }, sort: { price: 'asc' } };
  const f = q.query.filters, set = (group, k, v) => { f[group] = f[group] || { filters: {} }; f[group].filters[k] = v; };
  // Only listings priced in exalted or divine orbs: the trade site sorts other currencies by its own fixed values
  // (it puts every "1 Chaos" listing before "1 Exalted", though chaos is worth more), so the cheapest were missed.
  set('trade_filters', 'price', { option: 'exalted_divine' });
  if (LISTED.includes(trade.listed)) set('trade_filters', 'indexed', { option: trade.listed });
  if (item.rarity === 'Unique' && item.name && !item.unid) { q.query.name = item.name; q.query.type = item.base; }
  else if (item.rarity === 'Unique') { q.query.type = item.base; set('type_filters', 'rarity', { option: 'unique' }); } // unidentified: any unique on this base
  else if (/Waystone/.test(item.base) && item.tier) q.query.type = `Waystone (Tier ${item.tier})`;
  else if (/^Uncut /.test(item.base) && item.gemLevel) q.query.type = `${item.base.replace(/ \(Level \d+\)$/, '')} (Level ${item.gemLevel})`;
  else if (!(["Rare", "Magic"].includes(item.rarity) && categoryOf(item.cls) && !sameBase)) q.query.type = item.base;
  else set("type_filters", "category", { option: categoryOf(item.cls) });
  if (['Rare', 'Magic', 'Normal'].includes(item.rarity) && !/Waystone/.test(item.base)) set('type_filters', 'rarity', { option: 'nonunique' });
  const on = picked || autoPick(item), mods = item.mods.filter((m, i) => m.id && on.includes(i)), own = [];
  for (const m of mods) {
    const min = minFor(item, m, factor, mins), max = maxFor(item, m, maxes), range = { ...(min != null ? { min } : {}), ...(max != null ? { max } : {}) };
    if (m.option) set(...m.filter, { option: m.option });
    else if (m.filter) set(...m.filter, range);
    else (spare && (OWN(m) || m.inTotal) ? own : q.query.stats[0].filters).push({ id: m.id, ...(Object.keys(range).length ? { value: range } : {}) });
  }
  // Broad: items may miss `spare` of your own modifiers (a trade "count" group); totals and item filters still apply.
  if (own.length) q.query.stats.push({ type: 'count', value: { min: Math.max(1, own.length - spare) }, filters: own });
  const searched = mods.filter(m => !m.flag && !m.level); // levels alone don't make it a search by modifiers: then it's the base type
  if (!searched.length && !q.query.type) q.query.type = item.base, delete f.type_filters.filters.category;
  if (!searched.length && !on.some(i => item.mods[i]?.id === 'type.ilvl') && item.ilvl && item.rarity !== 'Unique' && !item.area && !item.areaLevel && /Rare|Magic|Normal/.test(item.rarity)) set('type_filters', 'ilvl', { min: item.ilvl });
  return q;
}
// The minimum searched for a line: yours if you set one, the exact value for counts (item level, empty slots),
// otherwise rolls at least ~90% as good as yours (Close) or ~80% (Broad), like EE2's stat range.
const minFor = (item, m, factor, mins = {}) => { const i = item.mods.indexOf(m), dps = m.id === 'equipment.pdps' ? mins[item.mods.findIndex(x => x.id === 'equipment.dps')] : null; // a lower DPS set by hand lowers Physical DPS too
  return Number.isFinite(mins[i]) ? mins[i] : Number.isFinite(dps) ? Math.min(dps, rollMin(m.value, factor)) : m.atMost ? null : m.span ? m.value - m.span : m.exact ? m.value : m.value == null ? null : rollMin(m.value, factor); };
const maxFor = (item, m, maxes = {}) => { const i = item.mods.indexOf(m); return Number.isFinite(maxes[i]) ? maxes[i] : m.span ? m.value + m.span : m.atMost || m.pin ? m.value : null; };
// Same idea as Exiled Exchange 2: search for rolls at least ~90% as good as yours.
const rollMin = (v, f = 0.9) => v < 0 ? Math.round(v * (2 - f)) : v >= 10 ? Math.floor(v * f) : Math.round(v * f * 10) / 10;
// What a search ticks by default (PoE Overlay II's model): every searchable modifier of the item's own, with
// resistances and life as totals and local defence/damage lines as the item's armour, energy shield or DPS. Item level
// and empty slots start off. Too few matches? Switch lines off or use Broad.
const OWN_TYPE = ['explicit', 'fractured', 'desecrated', 'crafted'];
const OWN = m => OWN_TYPE.includes(m.type) && !m.inPseudo && !m.inProp;
function autoPick(item) {
  const idx = f => item.mods.map((m, i) => i).filter(i => item.mods[i].id && f(item.mods[i]));
  // Required level starts ticked, and item level too except on rares: a finished rare is bought for its modifiers, and
  // asking for item level 82+ compared it only with pricier crafting-grade items (a rare bow came out ~5x too high).
  const flags = idx(m => m.flag), levels = idx(m => m.level && !m.optional && !(m.id === 'type.ilvl' && item.rarity === 'Rare'));
  if (item.rarity === 'Unique' || item.area) return [...levels, ...flags]; // waystones sell by tier, not by their modifiers
  return [...idx(m => !m.flag && !m.level && !m.optional && (m.pseudo || m.prop || OWN(m))), ...levels, ...flags];
}

const cache = new Map(); // query -> { at, value }, 5 minutes, like EE2
// Magic items carry affix words in the name ("Hale Plate Belt of the Whelpling"): find the real base inside it.
async function resolveBase(item) {
  if (item.rarity !== 'Magic' && item.rarity !== 'Normal') return;
  const types = new Set((await tradeData('items')).flatMap(g => g.entries.map(e => e.type)));
  if (types.has(item.base)) return;
  const found = [...types].filter(t => (' ' + item.base + ' ').includes(' ' + t + ' ')).sort((x, y) => y.length - x.length)[0];
  if (found) item.base = found;
}

async function search(league, query, rates) {
  const key = league + JSON.stringify(query), hit = cache.get(key);
  if (hit && Date.now() - hit.at < 5 * 60 * 1000) return { ...hit.value, cached: true };
  const lg = encodeURIComponent(league);
  const s = await request('search', `${SITE}/api/trade2/search/poe2/${lg}`, query);
  const ids = (s.result || []).slice(0, 10);
  const listings = [];
  if (ids.length) {
    const f = await request('fetch', `${SITE}/api/trade2/fetch/${ids.join(',')}?query=${s.id}&realm=poe2`);
    for (const r of f.result || []) {
      if (!r || !r.listing.price) continue;
      const p = r.listing.price, ex = rates[p.currency] != null ? p.amount * rates[p.currency] : null;
      listings.push({ amount: p.amount, currency: p.currency, ex: ex && +ex.toPrecision(3), indexed: r.listing.indexed,
        online: r.listing.account?.online ? (r.listing.account.online.status || 'online') : 'offline', seller: r.listing.account?.lastCharacterName || r.listing.account?.name || '',
        ilvl: r.item.ilvl, corrupted: !!r.item.corrupted, stats: listingStats(r.item),
        // Instant buyout listings carry a gold fee; in-person ones a whisper to copy. Name, picture and modifiers let
        // the panel show what is actually for sale.
        instant: r.listing.fee != null, whisper: r.listing.fee == null ? String(r.listing.whisper || '').slice(0, 400) : '',
        name: [r.item.name, r.item.typeLine].filter(Boolean).join(' ').slice(0, 120), icon: /^https:\/\/web\.poecdn\.com\//.test(r.item.icon || '') ? r.item.icon : '',
        mods: [...(r.item.implicitMods || []), ...(r.item.explicitMods || [])].slice(0, 12).map(modLine) });
    }
  }
  const value = { league, total: s.total || 0, listings, estimate: estimate(listings, s.total || 0), url: `${SITE}/trade2/search/poe2/${lg}/${s.id}` };
  for (const [k, v] of cache) if (Date.now() - v.at >= 5 * 60 * 1000) cache.delete(k); // forget expired results
  cache.set(key, { at: Date.now(), value });
  return value;
}

// One search and one fetch per check, like EE2: with GGG's limits of a few searches a minute, loosening a search
// automatically used them up and got us timed out. "Search again" with fewer ticks loosens it on request.
async function check({ text, item, picked, sameBase, broad, mins = {}, maxes = {}, trade = {}, league: wanted, rates = {}, swaps = {} }) {
  item = item || parseItem(text);
  await matchMods(item); await resolveBase(item);
  await swapMods(item, swaps);
  const league = await leagueFor(wanted);
  const used = picked || autoPick(item), own = item.mods.filter((m, i) => m.id && OWN_TYPE.includes(m.type) && (m.inTotal || (used.includes(i) && OWN(m)))).length; // lines inside a total still count as yours
  const mode = b => [b ? 0.8 : 0.9, b && own >= 3 ? 1 : 0];
  let value = await search(league, buildQuery(item, used, sameBase, ...mode(broad).slice(0, 1), mins, mode(broad)[1], maxes, trade), rates), autoBroad = false;
  // Nothing at all with your rolls: one Broad search straight away (only on the first look, never in a loop).
  if (!value.total && !broad && !picked && own) {
    // refused (trade limit) or failed: keep the first answer ("no matches") rather than turning it into an error
    // One of your own lines may be missing. With just one left outside the totals, that means not asking for it.
    const spare = mode(true)[1], lone = spare && used.filter(i => OWN(item.mods[i])).length <= spare;
    try { value = await search(league, buildQuery(item, lone ? used.filter(i => !OWN(item.mods[i])) : used, sameBase, 0.8, mins, spare, maxes, trade), rates); broad = autoBroad = true; } catch {}
  }
  const factor = mode(broad)[0];
  // For the panel: the minimum each line would search for, and which lines start folded away (no trade search, or
  // already counted in a total like "+55% total Elemental Resistance" or the item's armour).
  for (const [i, m] of item.mods.entries()) { m.min = m.id && !m.option ? minFor(item, m, factor, mins) : null; m.max = maxFor(item, m, maxes); m.hidden = !used.includes(i) && (!m.id || !!m.inProp || (!!m.inPseudo && m.type !== 'implicit')); } // implicits stay visible (off unless picked) even when a total covers them
  return { ...value, item, picked: used, broad: !!broad, autoBroad };
}
// What a listed item has of the numbers the panel can compare: DPS and defences (the trade site adds them as
// "extended"), its required level.
function listingStats(it) {
  const x = it.extended || {}, out = {};
  for (const k of ['dps', 'pdps', 'edps', 'ar', 'ev', 'es', 'ward']) if (x[k] > 0) out[k] = Math.round(x[k] * 10) / 10;
  const lvl = (it.requirements || []).find(r => /level/i.test(r.name));
  if (lvl) out.req = parseInt(lvl.values?.[0]?.[0], 10) || undefined;
  return out;
}
// A listed item's modifier as text. The trade site sends plain strings for some items and, for others (weapons),
// objects: { description: "64% increased [Physical] Damage", mods: [{ tier: "P7" }] }. "[a|b]" is its link markup.
function modLine(m) {
  const text = typeof m === 'string' ? m : String(m?.description ?? '');
  const tier = typeof m === 'object' && m?.mods?.[0]?.tier;
  return (tier ? tier + ' · ' : '') + text.replace(/\[([^|\]]+\|)?([^\]]+)\]/g, '$2').slice(0, 160);
}
// Ignore a lone bait listing far below the rest, then take the median of the cheapest few.
// Range: cheapest to the fifth-cheapest real listing. Reliability: how much there is to go on and how close the
// cheapest prices sit together (a wide spread means sellers disagree and the estimate is a guess).
function estimate(listings, total = listings.length) {
  // one price per seller (their cheapest): a seller listing many copies can't set the price alone
  const best = new Map();
  for (const l of listings) if (l.ex != null) { const k = l.seller || Symbol(); if (!best.has(k) || l.ex < best.get(k)) best.set(k, l.ex); }
  const v = [...best.values()].sort((a, b) => a - b);
  if (!v.length) return null;
  if (v.length >= 4 && v[0] < v[1] * 0.5) v.shift();
  const few = v.slice(0, 5), typical = few[Math.floor((few.length - 1) / 2)], high = few[few.length - 1];
  const spread = high / Math.max(v[0], 1e-9);
  const reliability = total >= 20 && v.length >= 8 && spread <= 3 ? 'high' : total >= 5 && v.length >= 4 && spread <= 6 ? 'medium' : 'low';
  return { low: v[0], typical, high, count: v.length, reliability };
}

// Swap modifiers: the user replaced line i with another trade stat (picked from statList). Only ids the trade site lists are used.
const swapGroup = m => ['implicit', 'rune', 'enchant'].includes(m.type) ? m.type : 'explicit';
// base (+ slot P/S) narrows the list to what can roll on that base, from mod-pools.json (tools/build-mod-pools.js); unknown bases get the full list
// The website rebuilds that list daily and after a patch; update-prices.js downloads it to MODS_FILE. The newer of that and the shipped copy is used.
const MODS_FILE = path.join(process.env.LOOTSMITH_DATA || __dirname, 'cache', 'mod-pools.json');
const goodPools = p => !!(p && p.format === 1 && !isNaN(Date.parse(p.built)) && Array.isArray(p.mods) && p.mods.length > 1000 && p.mods.every(m => Array.isArray(m) && /^[PS]$/.test(m[0]) && Array.isArray(m[1]) && Number.isInteger(m[3]) && typeof m[4] === 'string' && typeof m[5] === 'string')
  && Array.isArray(p.pools) && Array.isArray(p.weights) && p.weights.length === p.pools.length && p.pools.every((l, i) => Array.isArray(l) && Array.isArray(p.weights[i]) && p.weights[i].length === l.length && l.every(n => p.mods[n]) && p.weights[i].every(w => w >= 0))
  && p.bases && Object.keys(p.bases).length > 1000 && Object.values(p.bases).every(b => Array.isArray(b) && p.pools[b[0]] && typeof b[1] === 'string') && p.implicits && Object.values(p.implicits).every(Array.isArray)
  // what the crafting simulator needs: a list made before it had this is passed over for the shipped one
  && p.craft && ['des', 'other', 'cor'].every(k => p.craft[k]?.length === p.pools.length) && ['des', 'other'].every(k => p.craft[k].every(l => l.every(n => p.mods[n]))) && Object.keys(p.craft.made || {}).length > 60
  && Object.values(p.craft.made).every(m => /^(up|swap)$/.test(m.how) && Object.values(m.at).every(l => l.every(n => p.mods[n]))) && p.craft.modTags?.length === p.mods.length && Array.isArray(p.craft.tags));
let pools, poolsAt; const modPools = () => {
  let at = 0; try { at = fs.statSync(MODS_FILE).mtimeMs; } catch {}
  if (!pools || at !== poolsAt) {
    poolsAt = at; pools = { mods: [], pools: [], weights: [], bases: {}, implicits: {} }; try { pools = require('./mod-pools.json'); } catch {}
    if (at) try { const p = JSON.parse(fs.readFileSync(MODS_FILE, 'utf8')); if (goodPools(p) && !(p.built < pools.built)) pools = p; } catch {}
  }
  return pools; };
const NONLOCAL = ['Ring', 'Amulet', 'Belt', 'Quiver', 'Jewel'], WEAPONS = /^(One|Two) Hand|^(Spear|Claw|Dagger|Warstaff|Flail|Bow|Crossbow|TrapTool|Talisman)$/;
async function statList(group, base, slot) {
  const all = ((await tradeData('stats')).find(g => g.id === group)?.entries || []).map(e => ({ id: e.id, text: e.text }));
  const b = base && modPools().bases[base]; if (!b || !['explicit', 'implicit'].includes(group)) return all;
  const [i, cls] = b, lines = group === 'implicit' ? pools.implicits[cls] || [] : pools.pools[i].map(n => pools.mods[n]).filter(m => !slot || m[0] === slot).flatMap(m => m[5].replace(/\(-?[\d.]+--?[\d.]+\)/g, '#').split('\n'));
  const key = t => norm(t.replace(/ \(Local\)$/, '')).toLowerCase(), want = new Set(lines.flatMap(l => [key(l), key(l.replace(/\breduced\b/, 'increased'))])); // the trade site lists "15% reduced X" as "#% increased X"
  const hit = sided(all.filter(e => want.has(key(e.text))), WEAPONS.test(cls)), local = new Set(hit.filter(e => / \(Local\)$/.test(e.text)).map(e => key(e.text)));
  // the same text as a local and a global stat: armour and weapons roll the local one, jewellery the global one
  const seen = new Set(); // the trade site lists a few texts twice: show each once
  return hit.filter(e => (/ \(Local\)$/.test(e.text) ? !NONLOCAL.includes(cls) : NONLOCAL.includes(cls) || !local.has(key(e.text))) && !LOCAL_WARD.test(e.id) && !seen.has(e.text) && seen.add(e.text));
}
// One name per modifier, whatever its roll or tier: the slot and the text without its numbers.
const RANGE = /\(-?[\d.]+--?[\d.]+\)/g, wantKey = (s, t) => s + '|' + norm(t.replace(RANGE, '#')).toLowerCase().replace(/\d+(\.\d+)?/g, '#');
const lockedBy = item => item.corrupted ? 'Corrupted' : ['Mirrored', 'Sanctified', 'Unmodifiable'].find(k => item[k.toLowerCase()]) || null;
const allowed = (item, s) => item.mods.reduce((n, m) => n + +(m.text.match(new RegExp(`^([+-]\\d) ${s} Modifiers? allowed$`))?.[1] || 0), 0); // "+1 Prefix Modifier allowed"
const most = item => /flask|charm/i.test(item.cls) ? 1 : /jewel/i.test(item.cls) ? 2 : 3; // prefixes (and suffixes) at its best rarity
// What can still roll on the item: each modifier its base and item level allow, best tier first, without the kinds it already
// has (one modifier per group). null: not an item to craft on, or a plain copy that doesn't say what is a prefix or suffix.
function canRoll(item) {
  if (!['Normal', 'Magic', 'Rare'].includes(item.rarity) || item.unid || !item.ilvl || (item.rarity !== 'Normal' && !item.advanced)) return null;
  const { mods, pools: lists, bases, weights } = modPools();
  // the base as the game data names it: a Magic item's name has it between its modifiers' names, and the trade site doesn't list every base ("Runeforged …")
  const line = item.line || item.base, name = bases[line] ? line : Object.keys(bases).filter(b => ` ${line} `.includes(` ${b} `)).sort((a, b) => b.length - a.length)[0];
  const pool = name && lists[bases[name][0]].map(i => mods[i]); if (!pool?.length) return null;
  const weight = new Map(pool.map((m, i) => [m, weights[bases[name][0]][i]]));
  const key = t => norm(t.replace(RANGE, '#')).toLowerCase(), taken = new Set();
  // for the gear check: the item's own prefixes and suffixes, named by the same key as the list's (the slot and the text without its numbers)
  const own = [], tiersOf = f => pool.filter(m => m[2] === f).sort((a, b) => b[3] - a[3]);
  for (const a of item.affixes) {
    const side = pool.filter(m => m[0] === a.slot), same = side.filter(m => key(m[5]) === key(a.text)), exact = same.filter(m => m[4] === a.name);
    const found = exact.length ? exact : same.length ? same : side.filter(m => m[4] === a.name), tiers = found.length ? tiersOf(found[0][2]) : [];
    for (const m of found) m[1].forEach(g => taken.add(g));
    if (a.text) own.push({ slot: a.slot, text: a.text, tier: a.tier || (exact.length ? tiers.indexOf(exact[0]) + 1 : null), of: tiers.length, key: wantKey(a.slot, tiers[0]?.[5] || a.text) });
  }
  // a Normal or Magic item counts as the Rare it can become; flasks and charms can't be Rare
  const small = /flask|charm/i.test(item.cls), max = most(item);
  const out = { base: name, own, asRare: !small && item.rarity !== 'Rare', locked: lockedBy(item) };
  const SLOTS = [['P', 'Prefix'], ['S', 'Suffix']];
  for (const [s, word] of SLOTS) out[s] = { used: item.affixes.filter(a => a.slot === s).length, max: max + (small ? 0 : allowed(item, word)) };
  // The chance that the next random modifier is this one: its weight against everything that could still be added. Where a few weights
  // aren't known, those count as average and the chances are only about right; where more aren't, there are no chances to show.
  const next = pool.filter(m => out[m[0]].used < out[m[0]].max && m[3] <= item.ilvl && !m[1].some(g => taken.has(g))), known = next.filter(m => weight.get(m)), all = known.reduce((n, m) => n + weight.get(m), 0);
  const total = known.length && next.length - known.length <= next.length * 0.15 ? all * next.length / known.length : 0;
  out.odds = !next.length ? 'full' : !total ? 'unknown' : known.length < next.length ? 'about' : 'exact';
  const chance = l => { const can = l.filter(m => next.includes(m)); return total && can.length && can.every(m => weight.get(m)) ? can.reduce((n, m) => n + weight.get(m), 0) / total * 100 : null; };
  for (const [s] of SLOTS) {
    const families = new Map(); for (const m of pool) if (m[0] === s && !m[1].some(g => taken.has(g))) families.set(m[2], [...(families.get(m[2]) || []), m]);
    out[s].list = [...families.values()].flatMap(f => {
      const tiers = f.sort((a, b) => b[3] - a[3]), best = tiers.findIndex(m => m[3] <= item.ilvl);
      return best < 0 ? [] : [{ key: wantKey(s, tiers[0][5]), text: tiers[best][5], tier: best + 1, chance: chance(tiers), tiers: tiers.map(m => [m[3], m[5], chance([m])]) }]; });
  }
  return out;
}
// Every modifier the item's kind (all rings, all body armours...) can have, for marking what you want: { key, slot, text, of (tiers) }
function kindMods(base) {
  const { mods, pools: lists, bases } = modPools(), kind = bases[base][1], all = new Map();
  for (const i of new Set(Object.values(bases).filter(b => b[1] === kind).map(b => b[0]))) {
    const families = new Map(); for (const n of lists[i]) { const f = mods[n][2]; families.set(f, [...(families.get(f) || []), mods[n]]); }
    for (const f of families.values()) { const top = f.reduce((a, b) => b[3] > a[3] ? b : a), key = wantKey(top[0], top[5]), had = all.get(key);
      if (!had || had.of < f.length) all.set(key, { key, slot: top[0], text: top[5].replace(RANGE, '#').replace(/\d+(\.\d+)?/g, '#'), of: f.length }); }
  }
  return [...all.values()];
}
// The gear check window: the item, what is on it, what it can still get and what its kind can have. Never asks the trade site.
function gearInfo(text) {
  const item = parseItem(text), roll = canRoll(item);
  if (!roll) throw new Error(item.unid ? 'Identify this item first. Its modifiers aren’t known yet.'
    : !['Normal', 'Magic', 'Rare'].includes(item.rarity) || !item.ilvl ? 'The gear check is for Normal, Magic and Rare gear. This item can’t be crafted on.'
    : item.rarity !== 'Normal' && !item.advanced ? 'The game didn’t say which of its modifiers are prefixes and suffixes. Hover the item and press the key again.'
    : 'Lootsmith doesn’t know what can roll on this item.');
  return { item: { name: item.name || item.base, base: roll.base, cls: item.cls, rarity: item.rarity, ilvl: item.ilvl, corrupted: !!item.corrupted }, roll, all: kindMods(roll.base) };
}
// A copied item as the crafting simulator starts from it (craft.js): its prefixes and suffixes by their place in the modifier list
function craftItem(text) {
  gearInfo(text); // says why when it can't be crafted on
  const item = parseItem(text), { base, locked, P, S } = canRoll(item), { mods, pools: lists, bases, craft } = modPools(), at = bases[base][0], key = t => norm(t.replace(RANGE, '#')).toLowerCase();
  const pool = [...lists[at], ...craft.des[at], ...craft.other[at], ...Object.values(craft.made).flatMap(m => m.at[at] || [])], lines = k => item.mods.filter(m => m.type === k).map(m => m.text);
  const kind = item.qualityKind?.toLowerCase().replace(/s$/, ''), tag = kind && craft.tags.find(t => t.replace(/s$/, '') === kind);
  return { base, cls: bases[base][1], ilvl: item.ilvl, rarity: item.rarity, ...(locked ? { locked } : {}), ...(item.twice ? { twice: true } : {}), extra: { P: P.max - most(item), S: S.max - most(item) }, // beyond a Rare's own
    implicits: lines('implicit').map(text => ({ text })), enchants: lines('enchant').map(text => ({ text })), ...(item.quality ? { quality: { name: 'Quality', pct: item.quality, ...(tag ? { tag } : {}) } } : {}),
    sockets: Array.from({ length: item.sockets || 0 }, (x, i) => lines('rune')[i] ? { name: 'Socketed', text: lines('rune')[i] } : null),
    mods: item.affixes.filter(a => a.text).map(a => { const same = pool.filter(n => mods[n][0] === a.slot && key(mods[n][5]) === key(a.text)), n = same.find(n => mods[n][4] === a.name) ?? null;
      return { n, slot: a.slot, text: a.text, ...Object.fromEntries([['fractured', 'fixed'], ['desecrated', 'des'], ['crafted', 'crafted']].filter(([k]) => lines(k).some(l => a.text.split('\n').includes(l))).map(([, f]) => [f, true])),
        ...(/^(Unrevealed )?Desecrated (Prefix|Suffix)( Modifier)?$/i.test(a.text.trim()) ? { n: null, des: true, hidden: { min: 0 } } : {}) }; }) }; // still to be revealed at the Well of Souls
}
async function swapMods(item, swaps) {
  for (const [k, id] of Object.entries(swaps || {})) {
    const m = item.mods[+k]; if (!m || m.type === 'item' || m.pseudo || m.prop) continue;
    const e = (await statList(swapGroup(m))).find(e => e.id === id);
    if (e) item.mods[+k] = { text: e.text, type: swapGroup(m), id: e.id, swapped: true, own: m.text, ...(m.affix ? { affix: m.affix } : {}) };
  }
  if (!item.mods.some(m => m.swapped)) return;
  // Totals no longer count a line that was swapped away. A total with nothing left keeps its place in the list, without
  // an id (never searched) and not shown: the panel's choices go by position.
  for (const p of item.mods) if (p.pseudo) {
    const t = pseudoTotal(item, PSEUDO.find(([id]) => id === p.id)[2]);
    if (t.parts) { p.value = Math.round(t.total); p.text = p.label.replace('#', p.value); } else { p.id = null; p.gone = true; }
  }
}

module.exports = { lockedBy, LOCAL_CLASSES, MODS_FILE, goodPools, canRoll, gearInfo, craftItem, modPools, statList, swapMods, _addProps: addProps, modLine, autoPick, waitTime, resolveBase, parseItem, matchMods, buildQuery, check, estimate, tradeData, leagueFor, rollMin };
