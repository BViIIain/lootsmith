// Price checking through the official Path of Exile 2 trade API (the same one pathofexile.com/trade2,
// Exiled Exchange 2 and PoE Overlay II use). No login needed. Respects GGG's rate-limit headers.
//  - parseItem(text): the text PoE2 copies when you hover an item and press Ctrl+C (or Ctrl+Alt+C).
//  - check({ text } | { name, type }): finds the cheapest live listings and an estimate in exalted orbs.
const fs = require('fs');
const path = require('path');
const foreign = require('./lang/item.js');
const Craft = require('./craft.js');

const SITE = 'https://www.pathofexile.com';
const UA = 'Lootsmith/1.0 (contact: https://github.com/BViIIain/lootsmith-releases/issues)';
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
// Once the trade site refuses anything, it refuses everything from this connection until the time is up (10 minutes, Dec 2026): nothing at all is sent before that.
let block = null; // { until, at, policy, said }: what it answered is kept in the file, to see which limit it was
function blockedFor() {
  if (!block) { try { block = JSON.parse(fs.readFileSync(WAIT_FILE, 'utf8')).block; } catch {} if (!(block?.until > 0)) block = { until: 0 }; }
  return Math.max(0, block.until - Date.now());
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
  // by connection, and with a login by account too: both are followed
  const all = s => ['ip', 'account'].flatMap(by => (h.get(`x-rate-limit-${by}${s}`) || '').split(',').filter(Boolean).map(r => Object.assign(r.split(':').map(Number), { by })));
  const rules = all(''), state = all('-state');
  const now = Date.now();
  if (rules.length) l.rules = rules.map((rule, i) => {
    const [max, per] = rule, { by } = rule, old = l.rules.find(r => r.per === per && (r.by || 'ip') === by), hits = (old ? old.hits : []).filter(t => t > now - per * 1000);
    const [count = 0, , timeout = 0] = state.find(s => s.by === by && s[1] === per) || state[i] || [];
    for (let k = hits.length; k < count; k++) hits.push(now - k); // a time each: saveLimits keeps equal ones once. // hits from before a restart or from the browser
    if (timeout > 0) setTimeout_(l, timeout);
    return { max, per, hits, by };
  });
}
function setTimeout_(l, seconds) {
  l.until = Math.max(l.until, Date.now() + seconds * 1000);
  saveLimits();
}
// Without the recent hits a restart (e.g. after an update) started counting from zero and could run into a timeout.
function saveLimits() {
  try {
    let all = {}; try { all = JSON.parse(fs.readFileSync(WAIT_FILE, 'utf8')) || {}; } catch {} // keep the limits this run hasn't used yet
    const now = Date.now();
    for (const [k, v] of Object.entries(lim)) { const keep = Math.max(...v.rules.map(r => r.per)) * 1000; all[k] = { until: v.until, hits: [...new Set(v.rules.flatMap(r => r.hits))].filter(t => t > now - keep).sort((a, b) => a - b).slice(-100) }; }
    if (block?.until) all.block = block;
    fs.mkdirSync(CACHE_DIR, { recursive: true }); fs.writeFileSync(WAIT_FILE, JSON.stringify(all));
  } catch {}
}
const busyError = ms => new Error(`The trade site only allows a few searches a minute. Ready again in ${Math.ceil(ms / 1000)} seconds.`);
const pausedError = ms => new Error(`The trade site has paused searches from your connection. Ready again in ${Math.ceil(ms / 1000)} seconds.`); // pc-ui.js looks for "paused"
async function request(policy, url, body) {
  const l = limiter(policy);
  const run = async () => {
    for (;;) { // again after a wait: another request may have been refused meanwhile
      const b = blockedFor(), w = waitTime(l); if (b) throw pausedError(b);
      if (w > MAX_WAIT) throw busyError(w);
      if (!w) break; await new Promise(r => setTimeout(r, w));
    }
    { const t = Date.now(); for (const r of l.rules) r.hits.push(t); saveLimits(); }
    const mine = policy !== 'data' && login, size = policy === 'search' && body ? weight(body) : 0; if (size) lastSent = { size, login: !!mine };
    const res = await (mine ? mine.fetch : fetch)(url, { method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(15000),
      headers: { 'user-agent': UA, accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) })
      .catch(e => { throw new Error(e.name === 'TimeoutError' ? 'The trade site took too long to answer. Try again in a moment.' : 'Could not reach the trade site. Check your internet connection.'); });
    noteLimits(l, res.headers);
    if (res.status === 429) {
      const s = +res.headers.get('retry-after') || 60, now = Date.now();
      block = { until: now + s * 1000, at: now, policy, said: Object.fromEntries([...res.headers].filter(([k]) => /^(x-rate-limit|retry-after|server$)/.test(k))) };
      saveLimits(); throw pausedError(s * 1000);
    }
    const j = await res.json().catch(() => null);
    if (mine && j?.error && (res.status === 401 || res.status === 403)) { mine.ended(); throw new Error('The trade site no longer accepts your login, so Lootsmith searches without it again. Press Search again, or log in again in Settings.'); }
    if (size && mine && res.ok) took = Math.max(took, size);
    if (/too complex/i.test(j?.error?.message)) { if (mine) room = took; throw new Error('The trade site says this search has too many lines. Untick one or two, then press Search.'); } // its limit went down: see LIMIT
    if (!res.ok) throw new Error(j?.error?.message || `trade site answered ${res.status}`);
    if (!j) throw new Error('The trade site is not answering properly right now. Try again in a few minutes.'); // e.g. a maintenance page
    return j;
  };
  const p = l.chain.then(run, run); // one request at a time per policy
  l.chain = p.catch(() => {});
  return p;
}

// ---------- trade reference data (stats, base types, leagues), cached for a day ----------
const ref = {};
// maxAge: how old a copy may be (update-prices asks for a fresh item list right after a game patch)
// Without it nobody waits: a price check uses the copy it has, and one over a day old is fetched again in the background.
const fetching = {};
async function tradeData(kind, maxAge) {
  const file = path.join(CACHE_DIR, `trade-${kind}.json`), young = () => ref[kind] && Date.now() - ref[kind].at < (maxAge ?? DAY);
  const keep = (data, at) => { ref[kind] = { at, data }; if (kind === 'stats') ref.statIndex = null; };
  if (!young()) try { const c = JSON.parse(fs.readFileSync(file, 'utf8')); if (c.data && !(c.at <= ref[kind]?.at)) keep(c.data, c.at); } catch {} // keeps its real age: a saved copy isn't new because it was just read
  if (young()) return ref[kind].data;
  const get = fetching[kind] = fetching[kind] || request('data', `${SITE}/api/trade2/data/${kind}`).then(r => {
    keep(r.result, Date.now()); fs.mkdirSync(CACHE_DIR, { recursive: true }); fs.writeFileSync(file, JSON.stringify({ at: Date.now(), data: r.result }));
  }).finally(() => { delete fetching[kind]; });
  if (maxAge == null && ref[kind]) { get.catch(() => {}); return ref[kind].data; }
  try { await get; } catch (e) { if (!ref[kind]) throw e; } // offline: fall back to an old copy
  return ref[kind].data;
}
// (An Undying Hate jewel's modifier ends with a line of its own about desecration, which the copied text can leave out.)
const norm = s => s.replace(/\s*Desecration makes th(?:is|e) item unstable\.?$/, '').replace(/[+-]?\d+(?:\.\d+)?/g, '#').replace(/\+#/g, '#').replace(/\s+/g, ' ').trim();
// The trade site has one wording for one and many ("for # second", "# Stack of"): words without their s
const loose = k => k.replace(/\b(?!this\b)([a-z']+[^s\W\d])s\b/g, '$1').replace(/\bare\b/g, 'is');
// Lines it words another way than the game's own data does: [the item's words, the site's, what the number is multiplied by, or { is: the number }]. The rest is in wording().
const REWORD = [[/$/, ''], [/\breduced\b/, 'increased', -1], [/\bless\b/, 'more', -1], [/^grant skill: /, 'grant skill: level # ', { is: null }],
  [/\bslower\b/, 'faster', -1], [/^(bonded: )#% of /, '$1'], [/^(bonded: .* spirit reservation efficiency) of skill$/, '$1'], // Bonded lines have stats of their own
  [/^(#% increased gold found in map)$/, '$1 (gold piles)'], [/^forged by the passion of aldur$/, 'transforms all cold and lightning modifiers on the item into equivalent fire modifiers']];
// The game's other wordings of a stat (mod-pools.json, craft.words): "Always Poison on Hit" -> [[the stat's numbers on the trade site], what the number is multiplied by, 0: the number that always goes with it]
const wording = k => { const w = modPools().craft?.words; return w && Object.hasOwn(w, k) ? w[k] : null; };
async function statIndex() {
  const stats = await tradeData('stats');
  if (ref.statIndex) return ref.statIndex;
  const idx = {}; // "explicit|# to maximum life" -> [entries], and "~explicit|…" with every word in the singular
  for (const g of stats) for (const e of g.entries) {
    const k = norm(e.text.replace(/ \((Local|Global|Charm|Flask|Jewel)\)$/, '').replace(/-#/g, '#')).toLowerCase();
    idx[e.id] = e; (idx[`${g.id}|${k}`] ||= []).push(e); (idx[`~${g.id}|${loose(k)}`] ||= []).push(e);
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
const ARMOUR_CLASSES = /body armours?|helmets?|gloves|boots|shields?|targes?|bucklers?|foci/i, DEFENCE = /\b(Armour|Evasion|Energy Shield|Runic Ward)\b/; // a weapon has no armour of its own: there it is yours
const TAGS = ['implicit', 'rune', 'enchant', 'desecrated', 'fractured', 'crafted', 'sanctum', 'skill'];
// A build website copies an item without its "Item Class" line: it is worked out from the base.
const KIND_CLASS = { Gloves: 'Gloves', Boots: 'Boots', Focus: 'Foci', Staff: 'Staves', Warstaff: 'Quarterstaves', TowerShield: 'Shields', CrestShield: 'Shields', Targe: 'Shields', TrapTool: 'Traps', LifeFlask: 'Life Flasks', ManaFlask: 'Mana Flasks', UtilityFlask: 'Charms' };
function withClass(text) {
  const t = String(text || '').replace(/\r/g, '').trim(); if (!/^Rarity: /.test(t)) return text;
  if (/^Rarity: Unique\n/.test(t)) for (const [b, cls] of [['Timeless Jewel', 'Jewels'], ['Runemastered Torment Jacket', 'Body Armours']]) if (t.split('\n--------')[0].endsWith('\n' + b)) return `Item Class: ${cls}\n${t}`; // bases only uniques have: not in the modifier list
  const { bases } = modPools(), line = t.split('\n--------')[0].split('\n').pop().trim();
  const base = bases[line] ? line : Object.keys(bases).filter(b => line.includes(b)).sort((a, b) => b.length - a.length)[0], kind = base && bases[base][1]; // a magic item's name is around its base
  return kind ? `Item Class: ${KIND_CLASS[kind] || kind + 's'}\n${t}` : text;
}
// What each kind of relic (Trial of the Sekhemas) can roll, worded as in the game. The rest of the trade site's list for relics is boons, afflictions and old lines.
// shortcut: a fixed list from the game's data (Dec 2026), checked against poe2db; look again when a patch changes relics
const RELIC_MODS = {
  small: { P: ['#% increased Armour, Evasion and Energy Shield', '#% increased maximum Honour', '#% increased maximum Life', '#% increased Movement Speed', '#% increased Honour restored', 'Gain # Sacred Water at the start of the Trial', 'Traps deal #% reduced Damage'],
    S: ['#% to Honour Resistance', '# metre to Dodge Roll distance', 'Fountains have #% chance to grant double Sacred Water', 'Monsters have #% chance to drop double Sacred Water', '#% increased quantity of Keys dropped by Monsters', '#% increased quantity of Relics dropped by Monsters', 'Hits against you have #% reduced Critical Damage Bonus', '#% reduced Slowing Potency of Debuffs on You'] },
  medium: { P: ['#% increased maximum Honour', '#% increased Honour restored', 'Bosses take #% increased Damage', 'Bosses deal #% reduced Damage', 'Rare Monsters take #% increased Damage', 'Rare Monsters deal #% reduced Damage', 'The Merchant has an additional Choice'],
    S: ['#% to Honour Resistance', 'Restore # Honour on killing a Boss', 'Restore # Honour on venerating a Maraketh Shrine', '#% reduced Merchant Prices', 'An additional Room is revealed on the Trial Map'] },
  large: { P: ['Monsters take #% increased Damage', 'Monsters deal #% reduced Damage', 'Monsters have #% reduced Attack, Cast and Movement Speed', 'When you gain a Key #% chance to gain another', '#% chance for each of your Keys to upgrade on completing a Floor', '#% chance if you were to lose all your Honour to have 1 Honour instead'],
    S: ['#% to Maximum Honour Resistance', '#% chance to Avoid gaining an Affliction', 'Gain # Sacred Water when you complete a Room', 'Restore # Honour on room completion', 'Restore # Honour on picking up a Key', 'An additional Room is revealed on the Trial Map'] },
};
const RELICS = { 'Urn Relic': 'small', 'Seal Relic': 'small', 'Amphora Relic': 'medium', 'Tapestry Relic': 'medium', 'Vase Relic': 'large', 'Coffer Relic': 'large', 'Incense Relic': 'large' };
const relicLines = (kind, slot) => (kind ? [RELIC_MODS[kind]] : Object.values(RELIC_MODS)).flatMap(k => slot ? k[slot] : [...k.P, ...k.S]);
// Uniques with random lines, and what those can be: the numbers of the trade site's stats, one list for each kind of line ("123" stands for all of "123|1", "123|2"…).
// These lines set the price, so they start switched on, and Swap offers their list only. as: the group the trade site keeps them in. worse: a drawback, the lower the better. extra: what cultivating can add, off at first. only: random when the line is of this kind, the same text of another kind is fixed.
// shortcut: a fixed list from the game's data and real listings (Dec 2026); look again when a patch adds or changes a unique
const RANDOM_UNIQUES = Object.fromEntries(Object.entries({
  'Heroic Tragedy': { lists: ['3418580811|21 3418580811|22 3418580811|23'], seed: true },
  'Undying Hate': { lists: ['3418580811|24 3418580811|25 3418580811|26 3418580811|27 3418580811|28'], seed: true },
  'Megalomaniac': { lists: ['2954116742'], as: 'enchant' },
  'From Nothing': { lists: ['2422708892'] },
  'Controlled Metamorphosis': { lists: ['3642528642'] },
  'Prism of Belief': { lists: ['448592698'] },
  'The Adorned': { lists: ['461663422 3128077011'], extra: '1310194496 3962278098 3291658075 2231156303 736967255 2866361420 2106365538 3489782002 1589917703' },
  'Voices': { lists: ['3929993388'] },
  'Split Personality': { lists: ['738592688 1359862146 3116298775 2218479786 1688294122 3359496001'] },
  'Grand Spectrum': { lists: ['332217711', '1430165758', '242161915'] },
  "Pale Sovereign's Demand": { lists: ['1867001943', '3850797892', '2541588780'] },
  'Flesh Crucible': { lists: ['3831171903'], worse: '1633735772 3045154261 1803659985 537850431 2146799605 1274947822' },
  'Against the Darkness': { lists: ['2948688907 2884937919 3994876825 2264240911 1316656343 1294464552 3474941090 860443350 1627878766 4151994709 1862508014 2217513089 1731760476 1842384813 2717786748 40618390 3991877392 338620903 833138896 852470634 2603051299'], old: '1809641701 1247628870' },
  'Heart of the Well': { as: 'desecrated', lists: ['3015669065 3398787959 2505884597 3278136794 2639966148 970213192 4101445926 1004011302 2321178454 3377888098 943702197 2479683456 693180608 2705185939 2466011626 1781372024 3509362078 1015576579 1195319608 599320227 1327522346 2830644599 1374654984 1978899297 3274422940 2363593824 3161573445 4121454694 1949851472 3480095574 2715190555 1793740180 314741699 2074866941',
    '4095671657 3676141501 1011760251 3377888098 44972811 239367161 680068163 2709367754 3292710273 2480498143 1772247089 3544800472 681332047 1004011302 1238227257 538241406 2250533757 924253255 1836676211 3741323227 2891184298 3556824919 737908626 458438597 2023107756 1604736568 1444556985 789117908 3119612865 3091578504 491450213 1423639565 3102607795 3248607513'] }, // prefixes, suffixes
  // gear
  'Grip of Kulemak': { lists: ['1153919467 4097102799 4043376133 1679776108 3451259830 1986082444 2934385135 2991563371 3362812763 3015669065 3044685077 3791899485 2866361420 153777645 3650992555 3984865854 734614379 1515657623 3855016469 924253255 3377888098 53386210 806994543 1404134612 2668499289 3134931479 4149923257 3979226081 19819865 2952939159 828179689 587431675 2505884597 458438597 2456226238 1782086450 1282318918 3625518318 2482852589 656461285 1967040409 2748665614 227523295 34174842 2369495153 281990982 2760643568 3963171183 2051332707 3893409915 1726353460 3003542304 3556824919 3278136794 3503117295 3033371881 2694614739 3605616594 1840985759 4139681126 2106365538 3843204146 4078695 983749596 324579579 4081947835 2527686725 3408222535 1104825894 1416406066 2590797182 36954843 624954515 546201303 2614251226 1895238057 4236566306 3067892458 3658708511 3084372306 3429986699'] },
  "Atziri's Splendour": { lists: ['150590298 3915618954 3773763721 231726304'], extra: '3484657501 53045048 4052037485 263495202 4065505214 809229260 2144192055 3489782002' },
  'Morior Invictus': { lists: ['3474271079 2593651571 150391334 1036267537 1123023256 332337290 701923421 4163415912 3679769182 933768533'] },
  'Loreweave': { lists: ['1602191394 2626360934 983582600 279110104 78985352 3972229254 2022332470 1016759424 1221641885 2723294374 3627052716 1195849808 30642521 2996245527 4258251165 1736538865 2777675751 4176970656 2639966148 1375667591 1291285202 2646093132 4081947835 36954843 1404134612 281990982 3408222535 3429986699 3625518318 3503117295 2456226238 53386210 3605616594 3044685077 1282318918 2694614739 4123841473 3398787959 2295988214 3175163625 3119292058 2880019685 1133346493 3753008264 2381897042 4032948616 853326030 1199718219 1517628125 3826125995 2920970371 986616727 2482970488 1367119630 1717295693 2420248029 3868746097 1686824704 2261942307 4224965099 3314057862'] },
  'The Fallen Formation': { lists: ['1004313259 3868419741 839061788'] },
  'The Unborn Lich': { lists: ['3962278098 3791899485 4258524206 3291658075 473429811 2991045011 2231156303 2527686725 4033618138 3981240776 1373860425 2158617060 1702195217 3544050945 4097212302 1850249186 2586152168 1914226331 1381474422 3491815140 1136768410 2910761524 736967255 1303248024 1776945532 1772929282 3141070085 2604619892 2768835289 1519615863 53386210 3007552094 2725205297 3473929743 2704225257 3398787959 1484026495 2473828449'], only: 'desecrated' },
  'The Watcher in the Dark': { lists: ['3850614073 289128254 1250712710 4010677958 153777645 2353576063 4101445926 789117908 770672621 101878827 53386210'], only: 'desecrated' },
  'Cursecarver': { lists: ['2157870819 3709513762 3948285912 1042153418 3507701584'] },
  'Mageblood': { lists: ['264262054'] },
  'Byrnabas': { lists: ['4220027924 1671376347', '283649372 491899612'] }, // a Cold and a Lightning version
  'Darkness Enthroned': { lists: ['1458343515 2733960806 1087787187 1856590738 2044810874'] },
  'Rite of Passage': { lists: ['3403424702 1685559578 2839557359 300107724 3463873033 3763491818 3181677174 3685424517 3504441212'] },
  'The Vertex': { lists: ['2480151124 4245256219'], extra: '4101445926 3143208761 1772247089 805298720 4283407333' },
  'Hateforge': { lists: [], extra: '681332047 2710292678 3302775221' },
  'Soul Mantle': { lists: [], extra: '3910614548 2639983772 2357996603 3981240776 4052037485 2704225257 3489782002' },
  'The Flesh Poppet': { lists: [], extra: '3015669065 518292764 1940865751' },
  "Apep's Supremacy": { lists: [], extra: '836936635 120969026 2923486259' },
  "Atziri's Acuity": { lists: [], extra: '2112395885 4052037485 983749596 3166958180 3561837752 4101445926 2856328513 242637938 3489782002' },
  "Atziri's Contempt": { lists: [], extra: '387439868 518292764 3593401321 2189073790' },
  "Atziri's Disdain": { lists: [], extra: '983749596 458438597 472520716' },
  "Atziri's Rule": { lists: [], extra: '782941180 2910761524 310945763 2458962764' },
  "Atziri's Step": { lists: [], extra: '53045048 1382805233 4266776872 2144192055' },
  'Belly of the Beast': { lists: [], extra: '4009879772 821241191 1753977518 3484657501 809229260' },
  'Bloodbarrier': { lists: [], extra: '983749596 680068163 1444556985' },
  'Constricting Command': { lists: [], extra: '2879725899 3484657501 909236563 2002533190 809229260' },
  'Cornathaum': { lists: [], extra: '3321629045 3175163625 1138742368' },
  'Corona of the Red Sun': { lists: [], extra: '3484657501 101878827 2162097452 809229260' },
  "Coward's Legacy": { lists: [], extra: '3942946753 1836676211 3470876581' },
  'Demon Stitcher': { lists: [], extra: '2458962764 263495202 3544050945 2103650854' },
  "Doryani's Prototype": { lists: [], extra: '3484657501 818778753 2890792988 1671376347 809229260' },
  'Dream Fragments': { lists: [], extra: '458438597 3274422940 1030153674 3190121041 1604736568' },
  'Drillneck': { lists: [], extra: '3423006863 3759663284 1586136369' },
  'Glimpse of Chaos': { lists: [], extra: '4052037485 53045048 3962278098 3291658075 2231156303 736967255 2923486259 3489782002 2144192055' },
  "Greed's Embrace": { lists: [], extra: '101878827 2879725899' },
  'Idle Hands': { lists: [], extra: '707457662 2748665614 4101445926 173471035' },
  "Mahuxotl's Machination": { lists: [], extra: '1782086450 3362812763' },
  'Mask of the Stitched Demon': { lists: [], extra: '4052037485 3299347043 1379411836 3489782002 2897413282' },
  'Plaguefinger': { lists: [], extra: '67169579 2221570601 2487305362 1864159246' },
  'Powertread': { lists: [], extra: '23669307 3872306017 3537994888' },
  "Quatl's Molt": { lists: [], extra: '3471443885 736967255 1755296234' },
  'Quecholli': { lists: [], extra: '1940865751 734614379 2045949233 3481736410' },
  'Rathpith Globe': { lists: [], extra: '4245905059 310945763 1661347488 1855381243 1969228249 4239475342 4055634389 3843734793 1367999357' },
  'Rearguard': { lists: [], extra: '2144192055 681332047 3040571529 909236563' },
  'Redflare Conduit': { lists: [], extra: '1999113824 346374719 1099200124 3801067695' },
  'Rise of the Phoenix': { lists: [], extra: '2968503605 599749213 1617268696 302024054' },
  "Saitha's Spear": { lists: [], extra: '3602667353 2968503605 1509134228 599749213 2558253923 4265906483' },
  'Seed of Cataclysm': { lists: [], extra: '2931872063 4224832423 1174076861' },
  "Serpent's Egg": { lists: [], extra: '2839036860 2942439603 504210122' },
  "Serpent's Lesson": { lists: [], extra: '4052037485 2319832234 3489782002' },
  'Shackles of the Wretched': { lists: [], extra: '2353576063 1073942215 3791899485 2527686725 828179689 1019020209 1370804479' },
  'Snakebite': { lists: [], extra: '3841138199 3301100256 2535713562' },
  'Snakepit': { lists: [], extra: '4101445926 2910761524 3359797958 3024873336 4236566306' },
  'Soul Tether': { lists: [], extra: '988575597 1661347488 1570501432 632761194' },
  "Tetzlapokal's Desire": { lists: [], extra: '3299347043 2408276841 2458962764' },
  'The Covenant': { lists: [], extra: '983749596 836936635 310945763' },
  "Zalatl's Ire": { lists: [], extra: '1629698196 3278136794 1011772129 1373370443 3602667353' },
  "Viper's Pledge": { lists: [], extra: '681332047 836936635 3759663284 983749596 3166958180 3299347043 310945763 1940865751 2103621252' },
  'Collapsing Horizon': { lists: [], extra: '681332047 3166958180' },
  'Spiteful Floret': { lists: [], extra: '836936635 3166958180' },
  "Zerphi's Genesis": { lists: [], extra: '3585532255 821241191 185580205 1394184789' },
  "Zerphi's Serape": { lists: [], extra: '101878827 4052037485 263495202 3489782002 2103621252' },
}).map(([name, j]) => [name, { ...j, lists: j.lists.map(l => l.split(' ')), old: j.old?.split(' ') || [], worse: j.worse?.split(' ') || [], extra: j.extra?.split(' ') || [] }]));
const randomOf = item => item.rarity === 'Unique' && Object.hasOwn(RANDOM_UNIQUES, item.name || '') ? RANDOM_UNIQUES[item.name] : null;
const inList = (list, id) => { const c = String(id).replace(/^\w+\.stat_/, ''); return list.includes(c) || list.includes(c.split('|')[0]); };
function parseItem(text) {
  text = String(withClass(text) ?? '').replace(/(?<=\S)\(\p{Lu}[^()\d\n]*-\p{Lu}[^()\d\n]*\)/gu, ''); // the advanced copy's range of a word: "in tribute to Kurgal(Amanamu-Ulaman)"
  const translated = foreign.isItem(text); if (translated) text = foreign.toEnglish(text, n => !!(modPools().bases[n] || RELICS[n]), n => { const p = modPools(), b = p.bases[n]; if (RELICS[n]) return relicLines(RELICS[n]); return b ? [...p.pools[b[0]].map(i => p.mods[i][5]), ...(p.implicits[b[1]] || [])] : []; }); // copied from the Russian or Spanish game
  const t = String(text || '').replace(/\r/g, '').trim();
  if (!/^Item Class: /m.test(t) || !/^Rarity: /m.test(t)) throw new Error('That is not item text. In game, hover an item and press Ctrl+C.');
  const sections = t.split(/\n-{8}\n?/).map(s => s.split('\n').map(l => l.trim()).filter(Boolean));
  const head = sections[0];
  const item = { cls: head[0].replace('Item Class: ', ''), rarity: head[1].replace('Rarity: ', ''), mods: [], quality: 0, props: { pdmg: 0, edmg: 0, cdmg: 0, aug: {} }, ...(translated ? { translated } : {}) };
  if (/^You cannot use this item/.test(head[2] || '')) head.splice(2, 1, ...(sections.splice(1, 1)[0] || [])); // the name then comes in the next part
  const waystone = /Waystone/i.test(item.cls); if (waystone) item.area = []; // its bonuses: "Item Rarity: +30% (augmented)"
  const names = head.slice(2); if (!names.length) throw new Error('That is not item text. In game, hover an item and press Ctrl+C.');
  item.name = names[0]; item.base = item.line = names[names.length - 1].replace(item.rarity === 'Currency' ? /^Superior / : /^(Superior|Exceptional) /, ''); // line: as written, base: may be shortened by resolveBase
  if (names.length < 2) item.name = null;
  if (waystone) item.tier = +(item.base.match(/\(Tier (\d+)\)/) || [])[1] || undefined; // the game only writes it in the name
  let modType = 'explicit', incr = 0, affix = null; // affix: { slot: 'P' | 'S', tier } from the advanced copy's headers, incr: "40% Increased" there (catalyst quality)
  item.prefixes = 0; item.suffixes = 0; item.affixes = []; // affixes: { slot, tier, name, text }, one per prefix or suffix (its lines together)
  const TAG = / \((implicit|rune|enchant|desecrated|fractured|crafted)\)$/, headed = /^\{ /m.test(t);
  for (const sec of sections.slice(1)) {
    // A unique's story text comes in a part of its own after the modifiers, sometimes without quotes: no header there in the advanced copy, no number in the plain one.
    const story = item.rarity === 'Unique' && !sec.some(l => l.startsWith('{') || TAG.test(l) || /^Grants Skill: /.test(l)) && (headed || ((item.name === 'Heart of the Well' /* maybe nothing revealed yet */ || item.mods.some(m => OWN_TYPE.includes(m.type) || item.name === 'Megalomaniac')) && !sec.some(l => /\d/.test(l))));
    modType = 'explicit'; incr = 0; affix = null; // a header counts for its own part only
    for (const raw of sec) {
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
    else if (waystone && (m = raw.match(/^([A-Z][A-Za-z ]+): ([+-]?\d+(?:\.\d+)?%?)/)) && !/^(Item Level|Quality|Requires|Level|Stack Size|Note)$/.test(m[1])) item.area.push([m[1], m[2]]);
    else if (/^(Twice )?Corrupted$/.test(raw)) { item.corrupted = true; if (raw !== 'Corrupted') item.twice = true; }
    else if (/^(Mirrored|Sanctified|Unmodifiable)$/.test(raw)) item[raw.toLowerCase()] = true;
    else if (raw === 'Fractured Item') item.fractured = true;
    else if ((m = raw.match(/^Unidentified(?: \(Tier (\d+)\))?$/))) { item.unid = true; if (m[1]) item.unidTier = +m[1]; }
    else if ((m = raw.match(/^\{ (.+?) \}$/))) { // advanced copy (Ctrl+Alt+C): "{ Prefix Modifier "Hale" (Tier: 3) — Life }"
      const h = m[1].toLowerCase();
      modType = TAGS.find(x => h.startsWith(x)) || (/enhancement/.test(h.split('"')[0]) ? 'enchant' : /unique|prefix|suffix/.test(h) ? 'explicit' : modType); // the game heads an anointment and a corruption enchantment "Enhancement"
      incr = +(h.match(/(\d+)% increased$/)?.[1] || 0);
      const a = h.match(/(prefix|suffix) modifier/), tier = h.match(/\(tier: (\d+)\)/);
      affix = a ? { slot: a[1] === 'prefix' ? 'P' : 'S', tier: tier ? +tier[1] : null } : null;
      if (a) { item.affixes.push({ slot: affix.slot, tier: affix.tier, name: (m[1].match(/"([^"]+)"/) || [])[1], text: '' }); item.advanced = true; item[a[1] === 'prefix' ? 'prefixes' : 'suffixes']++; }
    }
    else if (!story && looksLikeMod(raw, sec, item)) {
      const tag = raw.match(TAG);
      const line = raw.replace(TAG, '').replace(/(\d+(?:\.\d+)?)\(-?[\d.]+(?:--?[\d.]+)?\)/g, '$1').replace(/ — Unscalable Value$/, '').replace(/\(\.\.\.\)$/, ''); // "Legacy of Gold(...)"; "+1 to Maximum Spirit per 25(50) Maximum Life": 50 before the item was changed
      // "+82(70-84) to maximum Life": how good the roll is within its tier, 0..1
      const r = raw.match(/(-?\d+(?:\.\d+)?)\((-?[\d.]+)-(-?[\d.]+)\)/), roll = r && +r[3] > +r[2] ? Math.max(0, Math.min(1, (+r[1] - +r[2]) / (+r[3] - +r[2]))) : null;
      if (affix && !/^(implicit|rune|enchant)$/.test(tag?.[1])) { const a = item.affixes[item.affixes.length - 1]; a.text += (a.text && '\n') + line; }
      item.mods.push({ text: line, type: tag ? tag[1] : modType, ...(affix && !/^(implicit|rune|enchant)$/.test(tag?.[1]) ? { affix: affix.slot, tier: affix.tier, part: item.affixes.length - 1 } : {}), ...(roll != null ? { roll } : {}), ...(r ? { range: r[2] + '-' + r[3] } : {}), ...(incr && !/^(rune|enchant)$/.test(tag?.[1]) && !/ — Unscalable Value$/.test(raw) ? { incr } : {}) });
    }
    }
  }
  return item;
}
const avgRanges = s => (s.replace(/(\d),(?=\d{3})/g, '$1').match(/\d+-\d+/g) || []).reduce((a, r) => { const [lo, hi] = r.split('-').map(Number); return a + (lo + hi) / 2; }, 0);
// Property lines ("Armour: 450", "Requirements:", "Sockets: S S") are not modifiers.
function looksLikeMod(line, sec, item) {
  if (/^[A-Z][\w' ]+: /.test(line) && !/^(Adds|Grants|Allocates|Bonded:|Left ring slot:|Right ring slot:)/.test(line)) return false;
  if (/^(Requirements|Note|Requires(?! no )|Place into|Right click|Can be (?!modified)|Desecration makes th|Colóca[a-z]+ en un engarce de joya|This is a|Travel to|Reflecting|Socketed in|Used automatically|Can only hold charges)/.test(line)) return false;
  if (sec.length && /^(Requirements|Sockets)/.test(sec[0])) return false;
  if (/Relics$/.test(item.cls) && /Relic Altar|алтаре реликвий|Altar de reliquias/i.test(line)) return false; // "Place this item on the Relic Altar…"
  // Flask and charm properties ("Lasts 4 Seconds", "Consumes 20 of 40 Charges", and the buff they give while active,
  // e.g. "+25% to Cold Resistance") describe what the item does when used; they are not modifiers.
  if (sec.some(l => /^(Lasts [\d.]+ Seconds?|Consumes \d+ of \d+ Charges|Currently has \d+ Charges?|Recovers )/.test(l))) return false;
  if (line === item.name || line === item.base) return false;
  return (/[a-z]/.test(line) || sec[0].startsWith('{') && /[а-яё]/.test(line)) && !/^["«]/.test(line); // Russian: a modifier the word list doesn't know, shown as it is
}
// Like the trade site's "pseudo" stats and EE2: resistances and life are compared as totals, so a belt with
// 31% fire + 25% cold matches any belt with 56% total elemental resistance.
const PSEUDO = [
  ['pseudo.pseudo_total_elemental_resistance', '+#% total Elemental Resistance', t => { const m = t.match(/^#% to (fire|cold|lightning)(?: and (fire|cold|lightning|chaos))? resistances?$/); return m ? (m[2] && m[2] !== 'chaos' ? 2 : 1) : t === '#% to all elemental resistances' ? 3 : 0; }],
  ['pseudo.pseudo_total_chaos_resistance', '+#% total to Chaos Resistance', t => /^#% to (\w+ and )?chaos resistances?$/.test(t) ? 1 : 0],
  ['pseudo.pseudo_total_life', '+# total maximum Life', t => t === '# to maximum life' ? 1 : 0],
];
const via = (m, id) => { m.via = [...(m.via || []), id]; }; // the totals and numbers a line counts in: the panel shows it as counted while one of them is searched
function pseudoTotal(item, weight, id) {
  let total = 0, parts = 0;
  for (const m of item.mods) { const w = !m.pseudo && m.value != null && weight(norm(m.text).toLowerCase()); if (w) { total += w * m.value; parts++; m.inPseudo = true; via(m, id); } }
  return { total, parts };
}
function addPseudo(item) {
  if (item.rarity === 'Unique') return;
  for (const [id, label, weight] of PSEUDO) {
    const { total, parts } = pseudoTotal(item, weight, id);
    if (parts) item.mods.push({ text: label.replace('#', Math.round(total)), type: 'pseudo', id, label, value: Math.round(total), pseudo: true });
  }
}
const LOCAL_WARD = /stat_774059442$/; // "# to maximum Runic Ward" is listed twice: this one is an armour's own, the other is for jewellery and weapons
// Crit chance, attack speed and accuracy are listed twice as well: a weapon's own, and the one everything else gives you.
const WEAPON_OWN = /stat_(2375316951|210067635|691932474)$/, NOT_WEAPON = /stat_(587431675|681332047|803737631)$/;
const sided = (hits, weapon) => { const fit = hits.filter(e => !(weapon ? NOT_WEAPON : WEAPON_OWN).test(e.id)); return fit.length ? fit : hits; };
// Lines the trade site doesn't mark "(Local)" though the item's own DPS or defences already include them. Exact names: "#% increased maximum Energy Shield" is another line.
const IN_TOTAL = /^#% increased (Physical Damage|Energy Shield|Armour and Evasion|(Armour|Evasion) and Energy Shield|Armour, Evasion and Energy Shield)$/;
// The rolled numbers of a line, without the ones that belong to the stat's own text ("per 10 Dexterity"). fits: it has all of those.
function rolls(text, label) {
  const nums = (text.match(/[+-]?\d+(?:\.\d+)?/g) || []).map(Number); let fits = true;
  for (const x of (label || '').match(/\d+(?:\.\d+)?/g) || []) { const i = nums.findLastIndex(n => Math.abs(n) === +x); if (i < 0) fits = false; else nums.splice(i, 1); }
  return { nums, fits };
}
const ONE_WORDING = [['stat_791928121', 'stat_239367161'], ['stat_2174054121', 'stat_1519615863'], ['stat_4290456298', 'stat_2942704390'], ['stat_3843734793', 'stat_1027889455']]; // "Causes #% increased Stun Buildup" and "#% increased Stun Buildup", bleeding with and without "on Hit", the limit of Skills and Storm Skills, Spell Damage per 100 Life and Mana: the Russian and Spanish game write them the same
const TWINS = { stat_3040603554: 'stat_3240183538', stat_3240183538: 'stat_3040603554' }; // additional Strongboxes: which is the map's and which its boss's isn't certain, so both are searched
const sameLine = (a, b) => a.text.replace(/ \(Jewel\)$/, '') === b.text.replace(/ \(Jewel\)$/, '') && a.id.includes('|') === b.id.includes('|');
async function matchMods(item) {
  item.mods = item.mods.filter(m => !m.pseudo && m.type !== 'item');
  const idx = await statIndex(), local = LOCAL_CLASSES.test(item.cls), armour = ARMOUR_CLASSES.test(item.cls);
  if (item.rarity === 'Gem') item.mods = []; // a gem's text says what it does; the trade site has no modifiers on gems
  const groupOf = m => /^Grants Skill: /.test(m.text) && m.type !== 'fractured' ? 'skill' : /Relics$/.test(item.cls) ? 'sanctum' : m.type; // relics have stats of their own, some with the same text as a normal one
  if (item.rarity === 'Unique' && !item.name && item.base === 'Diamond' && item.mods.some(m => /^Allocates /.test(m.text))) item.name = 'Megalomaniac'; // unidentified: no name yet, but its notables show
  const jewel = randomOf(item);
  if (jewel) for (const m of item.mods) if (m.type === 'explicit' && jewel.as) m.type = jewel.as;
  // The Spanish game words three Moderate and Greater affinities like the Lesser one: the item always has them in this order.
  if (/^Pale Sovereign/.test(item.name) && jewel) item.mods.filter(m => /^Grants \w+ .*Affinity$/.test(m.text)).forEach((m, i) => { if (i) m.text = m.text.replace(/^Grants Lesser/, i > 1 ? 'Grants Greater' : 'Grants Moderate'); });
  // one modifier written on two to four lines: joined when the trade site lists them together
  for (let i = 0; i < item.mods.length - 1; i++) for (const n of [4, 3, 2]) { const l = item.mods.slice(i, i + n), text = l.map(m => m.text).join('\n'), k = loose(norm(text).toLowerCase());
    if (l.length === n && l.every(m => m.type === l[0].type) && (idx[`~${groupOf(l[0])}|${k}`] || idx[`~explicit|${k}`] || idx[`~explicit|${k.replace('reduced', 'increased')}`] || wording(k))) { item.mods.splice(i, n, { ...l[0], text }); break; } }
  for (const mod of item.mods) {
    let key = norm(mod.text).toLowerCase(), sign = 1;
    const group = groupOf(mod); if (group === 'skill') mod.type = 'skill';
    if (item.name === 'Prism of Belief') key = key.replace(/^# to level of (?!all )/, '# to level of all '); // Spanish words "of Despair Skills" and "of all Despair Skills" the same
    if (item.name === 'Flesh Crucible') key = key.replace('trarthan ingenuity', 'trarthan rebellion technique'); // the trade site's older name for it
    let hits = idx[`${group}|${key}`];
    if (!hits && /reduced|less/.test(key)) { hits = idx[`${group}|${key.replace('reduced', 'increased').replace('less', 'more')}`]; if (hits) sign = -1; }
    if (!hits && group !== 'explicit') hits = idx[`explicit|${key}`];
    // one or several: "Loads 2 additional bolts" is listed as "Loads an additional bolt", "Has 2 Charm Slots" as "Has # Charm Slot"
    let one = false, is; const said = !hits && wording(loose(key));
    if (said) { const of = g => said[0].map(h => idx[`${g}.${h}`]).filter(Boolean), l = of(group); if (l.length || of('explicit').length) { hits = l.length ? l : of('explicit'); if (said[1]) sign = said[1]; else is = said[2]; } }
    if (!hits) for (const k of [key.replace(/# additional (\w+)s\b( are)?/, (x, w, are) => `an additional ${w}${are ? ' is' : ''}`), key.replace(/\bmetres\b/, 'metre'), key.replace(/\bcharges per\b/, 'charge per'), key.replace(/\ban additional (\w+)/, '# additional $1s'), key.replace(/^(has # \w+ slot|.* cooldown use)s$/, '$1')]) if (k !== key && !hits && (hits = idx[`${group}|${k}`] || idx[`explicit|${k}`])) one = /\ban additional/.test(key);
    if (!hits) for (const [from, to, times] of REWORD) { const from1 = loose(key); if (!from.test(from1)) continue; const k = loose(from1.replace(from, to)); if ((hits = idx[`~${group}|${k}`] || idx[`~explicit|${k}`])) { sign = typeof times === 'number' ? times : 1; is = times?.is !== undefined ? times.is : hits[0].text.includes('#') ? undefined : null; break; } }
    // "(Jewel)" is on rings and amulets too, beside the same line without it
    if (hits) { const kind = e => / \((Charm|Flask|Jewel)\)$/.exec(e.text)?.[1], mine = hits.filter(e => item.cls.includes(kind(e))); hits = mine.length ? mine : hits.filter(e => !/Charm|Flask/.test(kind(e))); }
    if (jewel && hits) { const all = [...jewel.lists.flat(), ...jewel.old, ...jewel.worse, ...jewel.extra], own = hits.filter(e => inList(all, e.id)); if (own.length) hits = own; } // "Blood Magic" is also a stat of other items
    if (hits?.length > 1 && !(item.props?.ward > 0)) hits = hits.filter(e => !LOCAL_WARD.test(e.id));
    if (!hits && /forgemark$|^bloodmarked by/.test(key)) hits = ['fractured', 'explicit'].map(g => idx[`${g}|${key} (${armour ? 'armour' : local ? 'weapons' : /Jewels/.test(item.cls) ? 'jewel' : 'jewellery'})`]).find(Boolean); // the trade site has one for each kind of item
    if (!hits?.length) continue;
    { const fit = hits.filter(e => rolls(mod.text, e.text).fits); if (fit.length) hits = fit; } // "fire 2 additional Projectiles" isn't "fire 3"
    hits = sided(hits, item.props?.aps > 0);
    const pick = hits.find(e => / \(Local\)$/.test(e.text) === (DEFENCE.test(e.text) ? armour : local)) || hits[0];
    mod.id = pick.id; mod.label = pick.text;
    { const alt = hits.filter(e => e !== pick && sameLine(e, pick)).map(e => e.id), one = item.translated && ONE_WORDING.find(l => l.includes(pick.id.split('.')[1])); if (one) alt.push(...one.map(s => pick.id.split('.')[0] + '.' + s).filter(id => id !== pick.id && idx[id])); const twin = pick.id.split('.')[0] + '.' + TWINS[pick.id.split('.')[1]]; if (idx[twin] && !alt.includes(twin)) alt.push(twin); if (alt.length) mod.alt = alt; } // listed twice: "#% more Spell Damage" is one stat on wands, another on staves and foci, and two notables are called Strike True. Either will do
    let { nums } = rolls(mod.text, pick.text); if (pick.text.match(/#/g)?.length === 1) nums = nums.slice(0, 1); // "15% reduced Charges per use. -1% to this value when used"
    mod.value = is !== undefined ? is : /-#/.test(pick.text) && nums.length ? Math.abs(nums[0]) : nums.length ? sign * nums.reduce((a, b) => a + b, 0) / nums.length : one ? 1 : null; // "Adds 5 to 10" -> 7.5, like the trade site
    // listed without a number ("Dazes on Hit", "Loads an additional bolt"), but it has one there all the same (checked Dec 2026): 18% chance to Daze, 2 bolts. Not so for the base's own lines and runes: asked with a number, those find nothing
    if (mod.value == null && !pick.text.includes('#') && OWN_TYPE.includes(mod.type)) { const n = counted(mod.text, 1).match(/\d+(?:\.\d+)?/)?.[0]; if (n && (/\ban additional (?!\d)/i.test(pick.text) || !pick.text.includes(n))) mod.value = +n; else if (n) mod.count = +n; }
    if (jewel) { mod.key = (!jewel.only || mod.type === jewel.only) && inList([...jewel.lists.flat(), ...jewel.old], pick.id); if (jewel.seed && mod.key) mod.exact = mod.pin = mod.seed = true; if (inList(jewel.worse, pick.id)) mod.low = true; } // a timeless jewel's number decides what it does: no other will do
    if (sign < 0 && (item.rarity !== 'Unique' || jewel?.as === 'desecrated') && mod.type !== 'implicit' && !/Effect of (Small|Notable) Passive Skills in Radius/i.test(pick.text)) mod.low = true; // "35% reduced Attribute Requirements": the lower the better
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
  const last = []; // new lines go after the others: a check saved by an older version keeps its choices by their place
  // Corruption: on by default for rares, uniques and gems (a corrupted item can't be changed, so it's worth less). Not asked where it can't be corrupted anyway.
  // White gear too: a white base is bought to craft on, and the corrupted ones listed for next to nothing pulled its price down (Dec 2026).
  if ((['Rare', 'Unique', 'Gem'].includes(item.rarity) || item.rarity === 'Normal' && item.ilvl && !item.area && !item.areaLevel) && !item.unid && (item.corrupted || !(item.unmodifiable || item.sanctified)))
    (item.rarity === 'Normal' ? last : item.mods).push({ text: item.corrupted ? 'Corrupted' : 'Not corrupted', type: 'item', id: 'misc.corrupted', filter: ['misc_filters', 'corrupted'], option: item.corrupted ? 'true' : 'false', prop: true, flag: true });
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
    local.forEach(m => { m.inProp = short; via(m, 'equipment.' + key); });
    // A fractured one stays on (the locked modifier can be what a buyer pays for), and a unique's rolls stay in sight.
    if (covers && !unique) item.mods.filter(m => !m.prop && m.type !== 'fractured' && OWN_TYPE.includes(m.type) && IN_TOTAL.test(m.label || '') && covers.test(m.label)).forEach(m => { m.inProp = short; m.inTotal = true; via(m, 'equipment.' + key); });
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
  if (item.uses) item.mods.push({ text: `${item.uses} use${item.uses > 1 ? 's' : ''} remaining`, short: 'Uses left', shown: String(item.uses), type: 'item', id: 'pseudo.pseudo_number_of_uses_remaining', value: item.uses, cap: Math.max(10, item.uses), exact: true, prop: true, tile: true });
  // Trials: the area level sets the reward, so compare with nearby levels (5 either side) at first
  if (item.areaLevel) item.mods.push({ text: `Area level ${item.areaLevel}`, short: 'Area level', shown: String(item.areaLevel), type: 'item', id: 'misc.area_level', filter: ['misc_filters', 'area_level'], value: item.areaLevel, span: 5, level: true, tile: true });
  // Gem level: exactly yours at first (a level 20 gem is not priced against level 21 corrupted ones); min and max can change.
  if (item.rarity === 'Gem' && item.gemLevel && !/^Uncut /.test(item.base))
    item.mods.push({ text: `Gem level ${item.gemLevel}`, short: 'Gem level', shown: String(item.gemLevel), type: 'item', id: 'misc.gem_level', filter: ['misc_filters', 'gem_level'], value: item.gemLevel, exact: true, pin: true, level: true, tile: true });
  // Waystone bonuses the trade site can search: off at first (waystones sell by tier), at least yours when switched on.
  // The ones added in Dec 2026 come after the others, so a check saved before keeps its choices.
  const late = ([k]) => /^(Revives|Monster (Rarity|Effectiveness))/.test(k);
  for (const [k, v] of [...item.area || []].sort((a, b) => late(a) - late(b))) { const [, key, cap] = WAY_FILTERS.find(([re]) => re.test(k)) || []; if (!key || !(parseFloat(v) >= 0)) continue;
    item.mods.push({ text: `${k}: ${v}`, short: k, shown: v, type: 'item', id: 'map.' + key, filter: ['map_filters', key], value: parseFloat(v), cap: Math.max(cap, parseFloat(v)), exact: true, tile: true, optional: true }); }
  item.mods.push(...last);
  if (unique) return;
  // Open affix slots (known from the advanced copy): crafting room buyers pay for, though not on waystones. Rares 3+3 (jewels and tablets 2+2), magic 1+1.
  if (item.advanced && !item.area && (item.rarity === 'Rare' || item.rarity === 'Magic')) {
    const left = [], max = s => item.rarity === 'Magic' ? 1 : (/Jewel|Tablet/.test(item.cls) ? 2 : 3) + allowed(item, s);
    for (const [slot, n] of [['prefix', max('Prefix') - item.prefixes], ['suffix', max('Suffix') - item.suffixes]]) if (n > 0) { left.push(n);
      item.mods.push({ text: `${n} empty ${slot}${n > 1 ? 'es' : ''}`.replace('prefixes', 'prefix slots').replace('suffixes', 'suffix slots').replace(/empty (prefix|suffix)$/, 'empty $1 slot'), type: 'item', id: `pseudo.pseudo_number_of_empty_${slot}_mods`, value: n, exact: true, pin: true, optional: true }); } // pin: as many as yours, not more
    const any = left.reduce((a, b) => a + b, 0);
    if (any) item.mods.push({ text: any > 1 ? `${any} empty slots, any kind` : '1 empty slot, any kind', type: 'item', id: 'pseudo.pseudo_number_of_empty_affix_mods', value: any, exact: true, pin: true, optional: true });
  }
  // Waystone tier: always searched, exactly yours at first; a higher minimum means that tier or better
  if (item.area && item.tier) item.mods.push({ text: `Waystone tier ${item.tier}`, short: 'Waystone tier', shown: String(item.tier), type: 'item', id: 'map.map_tier', value: item.tier, cap: 16, exact: true, pin: true, level: true, tile: true, wayTier: true }); // last, so a check saved by an older version keeps its choices
}

// [name, trade filter, the most it can be]: the best 4 prefixes and 4 suffixes a corrupted waystone can hold, added up from the game's data and checked against the highest ones listed (Dec 2026)
// shortcut: fixed numbers, look them up again when a patch changes waystone modifiers (your own waystone's number is always allowed)
const WAY_FILTERS = [[/pack size/i, 'map_packsize', 65], [/item rarity/i, 'map_iir', 100], [/waystone drop/i, 'map_bonus', 165], [/monster effectiveness/i, 'map_magic_monsters', 86], [/monster rarity/i, 'map_rare_monsters', 103], [/revives/i, 'map_revives', 5]];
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
  [/^Rings/, "accessory.ring"], [/Jewels?$/, "jewel"], [/^Life Flasks/, "flask.life"], [/^Mana Flasks/, "flask.mana"], [/^Charms/, "flask.charm"], [/Relics$/, "sanctum.relic"], [/^Tablet/, "map.tablet"]];
const categoryOf = cls => (CATEGORY.find(([re]) => re.test(cls)) || [])[1];
const STATUS = ['available', 'securable', 'online'], LISTED = ['1day', '3days', '1week', '2weeks'];
const RARITIES = ['normal', 'magic', 'rare', 'nonunique'];
const CORRUPT = { any: {}, no: { corrupted: 'false' }, yes: { corrupted: 'true' }, twice: { corrupted: 'true', twice_corrupted: 'true' } }; // the Corrupted buttons; not chosen: the item's own lines decide
function buildQuery(item, picked, sameBase = /^Tablet/.test(item.cls) /* each kind of tablet has its own use and price */, factor = 0.9, mins = {}, spare = 0, maxes = {}, trade = {}) {
  const q = { query: { status: { option: STATUS.includes(trade.status) ? trade.status : 'available' }, stats: [{ type: 'and', filters: [] }], filters: {} }, sort: { price: 'asc' } };
  const f = q.query.filters, set = (group, k, v) => { f[group] = f[group] || { filters: {} }; f[group].filters[k] = v; };
  // Only listings priced in exalted or divine orbs: the trade site sorts other currencies by its own fixed values
  // (it puts every "1 Chaos" listing before "1 Exalted", though chaos is worth more), so the cheapest were missed.
  set('trade_filters', 'price', { option: 'exalted_divine' });
  if (LISTED.includes(trade.listed)) set('trade_filters', 'indexed', { option: trade.listed });
  if (item.rarity === 'Unique' && item.name) { q.query.name = item.name; q.query.type = item.base; }
  else if (item.rarity === 'Unique') { q.query.type = item.base; set('type_filters', 'rarity', { option: 'unique' }); } // unidentified: any unique on this base
  else if (/Waystone/.test(item.base) && item.tier) {
    const m = item.mods.find(m => m.wayTier), min = m ? minFor(item, m, factor, mins, maxes) : item.tier, max = m ? maxFor(item, m, factor, maxes, mins) : item.tier;
    if (min === item.tier && max === item.tier) q.query.type = `Waystone (Tier ${item.tier})`;
    else { set('type_filters', 'category', { option: 'map.waystone' }); set('map_filters', 'map_tier', { min, ...(max != null ? { max } : {}) }); }
  }
  else if (/^Uncut /.test(item.base) && item.gemLevel) q.query.type = `${item.base.replace(/ \(Level \d+\)$/, '')} (Level ${item.gemLevel})`;
  else if (!(["Rare", "Magic"].includes(item.rarity) && categoryOf(item.cls) && !sameBase)) q.query.type = item.base;
  else set("type_filters", "category", { option: categoryOf(item.cls) });
  const rar = RARITIES.includes(trade.rarity) && trade.rarity, way = /Waystone/.test(item.base); // magic items are compared with magic ones, unless you choose another; waystones with any
  if (['Rare', 'Magic', 'Normal'].includes(item.rarity) && !(way && (!rar || rar === 'nonunique'))) set('type_filters', 'rarity', { option: rar || item.rarity.toLowerCase() });
  const on = picked || autoPick(item), cor = Object.hasOwn(CORRUPT, trade.corrupted || '') && CORRUPT[trade.corrupted], mods = item.mods.filter((m, i) => m.id && on.includes(i) && !m.wayTier && !(cor && /^misc\.(twice_)?corrupted$/.test(m.id))), own = [];
  for (const [k, option] of Object.entries(cor || {})) set('misc_filters', k, { option });
  const asked = m => { const i = item.mods.indexOf(m); return m.swapped || Number.isFinite(mins[i]) || Number.isFinite(maxes[i]); }; // swapped in, or a number set by hand: always required
  // One stat from two modifiers (124% and 28% increased Physical Damage): the trade site has a single number for it, 152%, fractured and desecrated ones included (checked Dec 2026; runes aren't). So lines with the same stat are asked for as their sum, once.
  const code = m => OWN_TYPE.includes(m.type) && !m.filter && m.id.replace(/^\w+\./, ''), alike = m => m.id.startsWith('explicit.') && code(m) ? mods.filter(x => code(x) === code(m)) : code(m) ? mods.filter(x => x.id === m.id) : [m];
  const sum = l => l.some(v => v != null) ? +l.reduce((a, v) => a + (v ?? 0), 0).toFixed(2) : null, done = new Set();
  let ownLines = 0; for (const m of mods) {
    if (done.has(m.id)) continue;
    const all = alike(m), tops = all.map(x => maxFor(item, x, factor, maxes, mins)); if (all.length > 1) done.add(m.id);
    const min = sum(all.map(x => minFor(item, x, factor, mins, maxes))), max = sum(tops.some(v => v != null) ? tops.map((v, i) => v ?? all[i].value) : tops), [lo, hi] = m.flip && !(min < 0 || max < 0) ? [max && -max, min && -min] : [min, max] /* "8% reduced or better" is -8 or less there; a number typed with its minus is kept */, range = { ...(lo != null ? { min: lo } : {}), ...(hi != null ? { max: hi } : {}) };
    if (m.option) set(...m.filter, { option: m.option });
    else if (m.filter) set(...m.filter, range);
    else { const lines = [{ id: m.id, ...(Object.keys(range).length ? { value: range } : {}) }, ...(m.alt || []).map(id => ({ id, ...(Object.keys(range).length ? { value: range } : {}) }))];
      if (spare && (OWN(m) || m.inTotal) && !all.some(asked)) { own.push(...lines); ownLines++; } else if (m.alt) q.query.stats.push({ type: 'count', value: { min: 1 }, filters: lines }); else q.query.stats[0].filters.push(...lines); }
  }
  // Broad: items may miss `spare` of your own modifiers (a trade "count" group); totals, item filters and lines you asked for still apply.
  if (own.length) q.query.stats.push({ type: 'count', value: { min: Math.max(1, ownLines - spare) }, filters: own });
  if (q.query.stats.length > 1 && !q.query.stats[0].filters.length) q.query.stats.shift(); // an empty group counts towards the limit too
  const searched = mods.filter(m => !m.flag && !m.level); // levels alone don't make it a search by modifiers: then it's the base type
  if (!searched.length && !q.query.type && !f.map_filters?.filters.map_tier && !/^Tablet/.test(item.cls) /* there, all is only ever your choice */) q.query.type = item.base, delete f.type_filters.filters.category;
  if (!searched.length && !on.some(i => item.mods[i]?.id === 'type.ilvl') && item.ilvl && item.rarity !== 'Unique' && !item.area && !item.areaLevel && /Rare|Magic|Normal/.test(item.rarity)) set('type_filters', 'ilvl', { min: item.ilvl });
  return q;
}
// Without a login the trade site refuses a search that is too big ("Query is too complex"). Measured with 18 searches, Dec 2026:
// 12 at most, where every line and item filter is 1 (its name, base type and numbers are free), a group of lines 1, and a "count" group 2.
const LIMIT = 12;
// With the optional login (login.js, desktop app only) the limit isn't known: everything is sent until the trade site refuses one, then no more than it took before.
let login = null, room = LIMIT, took = LIMIT, lastSent = null;
const useLogin = l => { login = l; room = l ? Infinity : LIMIT; took = LIMIT; };
const weight = ({ query: q }) => q.stats.reduce((a, s) => a + s.filters.length + (s.type === 'count' ? 2 : 1), 0) + Object.values(q.filters).reduce((a, g) => a + Object.keys(g.filters).length, 0);
// The lines that still fit: required level goes first, then item level, then your weakest modifiers (by tier). Never one you set a number for, swapped in or that is fractured.
function fit(item, used, build, mins = {}, maxes = {}) {
  const rank = i => { const m = item.mods[i]; return m.swapped || Number.isFinite(mins[i]) || Number.isFinite(maxes[i]) ? 0 : m.id === 'req.lvl' ? 1e6 : m.id === 'type.ilvl' ? 1e5 : OWN(m) && m.type !== 'fractured' && !m.key ? 1 + (m.tier || 0) + (1 - (m.roll ?? 1)) / 2 : 0; };
  for (const i of used.filter(rank).sort((a, b) => rank(b) - rank(a) || b - a)) { if (weight(build(used)) <= room) break; used = used.filter(x => x !== i); }
  return used;
}
// The minimum searched for a line: yours if you set one, the exact value for counts (item level, empty slots),
// otherwise rolls at least ~90% as good as yours (Close) or ~80% (Broad), like EE2's stat range.
const minFor = (item, m, factor, mins = {}, maxes = {}) => { const i = item.mods.indexOf(m), dps = m.id === 'equipment.pdps' ? mins[item.mods.findIndex(x => x.id === 'equipment.dps')] : null; // a lower DPS set by hand lowers Physical DPS too
  return Number.isFinite(mins[i]) ? mins[i] : m.seed && (factor < 0.9 || Number.isFinite(maxes[i])) ? null /* Broad: the same name with any number */ : m.id === 'type.ilvl' && maxes[i] < m.value ? null /* "up to 81" */ : m.wayTier && maxes[i] < m.value ? maxes[i] /* a lower tier asked for */ : Number.isFinite(dps) ? Math.min(dps, rollMin(m.value, factor)) : m.atMost || m.low ? null : m.span ? m.value - m.span : m.exact ? m.value : m.value == null ? null : rollMin(m.value, factor); };
const maxFor = (item, m, factor, maxes = {}, mins = {}) => { const i = item.mods.indexOf(m); return Number.isFinite(maxes[i]) ? maxes[i] : m.seed && (factor < 0.9 || Number.isFinite(mins[i])) || m.wayTier && mins[i] > m.value ? null : m.span ? m.value + m.span : m.atMost || m.pin ? Math.max(m.value, mins[i] ?? m.value) : /* a higher minimum set by hand lifts it */ m.low ? Math.ceil((m.value * (m.value > 0 ? 2 - factor : factor)).toFixed(4)) : null; };
// Same idea as Exiled Exchange 2: search for rolls at least ~90% as good as yours.
const rollMin = (v, f = 0.9) => v < 0 ? Math.round(v * (2 - f)) : v >= 10 ? Math.floor(v * f) : Math.round(v * f * 10) / 10;
// What a search ticks by default (PoE Overlay II's model): every searchable modifier of the item's own, with
// resistances and life as totals and local defence/damage lines as the item's armour, energy shield or DPS. Item level
// and empty slots start off. Too few matches? Switch lines off or use Broad.
const OWN_TYPE = ['explicit', 'fractured', 'desecrated', 'crafted'];
const OWN = m => (OWN_TYPE.includes(m.type) || m.key) && !m.inPseudo && !m.inProp;
function autoPick(item) {
  const idx = f => item.mods.map((m, i) => i).filter(i => item.mods[i].id && f(item.mods[i]));
  // Required level starts ticked, and item level too except on rares: a finished rare is bought for its modifiers, and
  // asking for item level 82+ compared it only with pricier crafting-grade items (a rare bow came out ~5x too high).
  const flags = idx(m => m.flag), levels = idx(m => m.level && !m.optional && !(m.id === 'type.ilvl' && item.rarity === 'Rare'));
  if (item.rarity === 'Unique' || item.area) return [...idx(m => m.key), ...levels, ...flags]; // waystones sell by tier, not by their modifiers; a unique jewel by its random lines
  return [...idx(m => !m.flag && !m.level && !m.optional && (m.pseudo || m.prop || OWN(m))), ...levels, ...flags];
}
// best: the White bases guide asks for the extra socket and the base's own stat from the start too
const startPick = (item, best) => [...autoPick(item).filter(i => !best || !item.mods[i].pseudo) /* a total would only repeat that stat */, ...(best ? item.mods.flatMap((m, i) => m.id === 'equipment.rune_sockets' || m.id && m.type === 'implicit' ? [i] : []) : [])];

const cache = new Map(); // query -> { at, value }, 5 minutes, like EE2
// Magic items carry affix words in the name ("Hale Plate Belt of the Whelpling"): find the real base inside it.
async function resolveBase(item) {
  if (item.rarity !== 'Magic' && item.rarity !== 'Normal') return;
  const types = new Set((await tradeData('items')).filter(g => g.id !== 'gem').flatMap(g => g.entries.map(e => e.type)));
  if (types.has(item.base)) return; // no gems: "Seal Relic of Unyielding" is not the gem Unyielding
  const found = [...types].filter(t => (' ' + item.base + ' ').includes(' ' + t + ' ')).sort((x, y) => y.length - x.length)[0];
  if (found) item.base = found;
}

// The next ten of a search: those whose own numbers really are what was asked for go on pool.out.
async function fetchTen(pool) {
  const { src } = pool, { result } = await request('fetch', `${SITE}/api/trade2/fetch/${src.ids.slice(src.at, src.at + 10).join(',')}?query=${src.id}&realm=poe2`); src.at += 10;
  for (const r of result || []) {
    if (!r || !r.listing.price) continue;
    const p = r.listing.price, ex = pool.rates[p.currency] != null ? p.amount * pool.rates[p.currency] : null;
    const stats = listingStats(r.item); if (!asAsked(stats, pool.eq)) continue;
    if (r.id && r.listing.account?.name) { offers.delete(r.id); offers.set(r.id, { lg: src.lg, q: src.q, account: r.listing.account.name, price: p }); if (offers.size > 1000) offers.delete(offers.keys().next().value); }
    pool.out.push({ id: r.id, amount: p.amount, currency: p.currency, ex: ex && +ex.toPrecision(3), indexed: r.listing.indexed,
      online: r.listing.account?.online ? (r.listing.account.online.status || 'online') : 'offline', seller: r.listing.account?.lastCharacterName || r.listing.account?.name || '',
      ilvl: r.item.ilvl, corrupted: !!r.item.corrupted, stats, url: src.link,
      // Instant buyout listings carry a gold fee; in-person ones a whisper to copy. The picture and card let
      // the panel show what is actually for sale.
      instant: r.listing.fee != null, whisper: r.listing.fee == null ? String(r.listing.whisper || '').slice(0, 400) : '',
      icon: /^https:\/\/web\.poecdn\.com\//.test(r.item.icon || '') ? r.item.icon : '',
      card: card(r.item) });
  }
}
// Travel: the same search again for one listing only, by its seller and exact price, so the trade site opens on just that item. No url: it isn't for sale any more.
const offers = new Map(); // listing id -> what finds it
async function travel(id) {
  const o = offers.get(id); if (!o) throw new Error('This list is too old. Press Search for a new one.');
  if (o.url) return { url: o.url };
  const q = structuredClone(o.q); (q.query.filters.trade_filters ||= { filters: {} }).filters = { ...q.query.filters.trade_filters.filters, account: { input: o.account }, price: { option: o.price.currency, min: o.price.amount, max: o.price.amount } };
  const s = await request('search', `${SITE}/api/trade2/search/poe2/${o.lg}`, q);
  return s.result?.includes(id) ? { url: o.url = `${SITE}/trade2/search/poe2/${o.lg}/${s.id}` } : { gone: true };
}
// Results that can go on: a click on "Next" in the panel fetches ten more of the same search, without searching again.
const lists = new Map(); let listId = 0;
const open = pool => pool.src.at < pool.src.ids.length;
// about: the number listed isn't exact, as some don't really have the numbers. looked: how many of the cheapest were looked at.
function tell({ src, out }) {
  const looked = Math.min(src.at, src.ids.length), all = looked >= src.total;
  const total = all ? out.length : Math.max(out.length, Math.round(src.total * out.length / (looked || 1)));
  return { total, looked, estimate: estimate(out.slice(0, 10), total), ...(!all && out.length < looked ? { about: true } : {}) };
}
async function nextPage(id, page) {
  const pool = lists.get(id); if (!pool) throw new Error('This list is too old to go on. Press Search for a new one.');
  const run = async () => {
    if (pool.out.length < page * 10 && open(pool)) await fetchTen(pool); // one request a click, however few of them fit
    return { ...tell(pool), listings: pool.out.map(l => ({ ...l, like: like(l, pool.want || []) })), end: !open(pool) };
  };
  return pool.busy = (pool.busy || Promise.resolve()).catch(() => {}).then(run); // one at a time: two clicks must not fetch the same ten twice
}
async function search(league, query, rates, quick) {
  const key = league + JSON.stringify(query), hit = cache.get(key), lg = encodeURIComponent(league);
  if (hit && Date.now() - hit.at < 5 * 60 * 1000) return { ...hit.value, cached: true };
  if (quick) return { league, pending: true, total: 0, listings: [], estimate: null, url: `${SITE}/trade2/search/poe2/${lg}` };
  // One search and the sellers of its ten cheapest, never more by itself: extra ones used up the player's own and got us blocked for 10 minutes (Dec 2026).
  const q = realQuery(query), s = await request('search', `${SITE}/api/trade2/search/poe2/${lg}`, q), ids = s.result || [], url = `${SITE}/trade2/search/poe2/${lg}/${s.id}`;
  const pool = { eq: query.query.filters.equipment_filters?.filters || {}, rates, out: [], src: { id: s.id, ids, total: Math.max(s.total || 0, ids.length), at: 0, link: url, lg, q } };
  if (ids.length) await fetchTen(pool);
  const more = open(pool) ? ++listId : 0; if (more) { lists.set(more, pool); if (lists.size > 20) lists.delete(lists.keys().next().value); }
  const value = { league, ...tell(pool), listings: [...pool.out], url, ...(more ? { more } : {}) };
  for (const [k, v] of cache) if (Date.now() - v.at >= 5 * 60 * 1000) cache.delete(k); // forget expired results
  cache.set(key, { at: Date.now(), value });
  return value;
}

// One search and one fetch per check, like EE2. near: the "Find similar items" button, also one search: with lower rolls and one line allowed to be missing.
// quick: the item and its lines at once, without asking the trade site ("pending"), so the panel needn't stay empty until it answers.
async function check({ text, item, picked, near, sameBase, broad, mins = {}, maxes = {}, trade = {}, league: wanted, rates = {}, swaps = {}, exact, best, quick }) {
  const auto = !picked && !exact; // your own ticks are never changed: too many of them gives a message instead
  item = item || parseItem(text);
  await matchMods(item); await resolveBase(item);
  await swapMods(item, swaps); addLimits(item);
  // For "Buying one instead" in the crafting simulator: the item's rolls are the lowest that will do, so exactly those (a negative one or lower), on the same base, and not corrupted.
  if (exact) { picked = []; trade = { ...trade, rarity: 'nonunique' }; sameBase = (await tradeData('items')).some(g => g.entries.some(e => e.type === item.base)); /* it doesn't list every Runeforged one */ if (!item.mods.some(m => m.id === 'misc.corrupted')) item.mods.push({ text: 'Not corrupted', type: 'item', id: 'misc.corrupted', filter: ['misc_filters', 'corrupted'], option: 'false', prop: true, flag: true }); // flasks and charms don't have that line
    for (const [i, m] of item.mods.entries()) if (m.id && (OWN_TYPE.includes(m.type) || m.id === 'misc.corrupted')) {
    picked.push(i); if (m.value == null) continue; const nums = rolls(m.text, m.label).nums.map(Math.abs);
    const v = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : Math.abs(m.value); if (m.value < 0) { mins[i] = -9999; maxes[i] = -v; } else mins[i] = v; } }
  const league = await leagueFor(wanted);
  let used = (picked || startPick(item, best)).filter(i => item.mods[i]) /* a saved check can know more lines than there are now */, own; const all = used;
  const count = u => { own = item.mods.filter((m, i) => m.id && (OWN_TYPE.includes(m.type) || m.key) && (m.inTotal || (u.includes(i) && OWN(m)))).length; }; // lines inside a total still count as yours
  // Two unique jewels are seldom the same: Broad takes one with half of the lines or so, down to a single one.
  const mode = b => [b ? 0.8 : 0.9, !b ? 0 : randomOf(item) ? Math.max(0, Math.min(2, own - 1)) : own >= 3 ? 1 : 0];
  const ask = u => { count(u); return buildQuery(item, u, sameBase, mode(broad)[0], mins, mode(broad)[1], maxes, trade); };
  if (auto) used = fit(item, used, ask, mins, maxes);
  const query = ask(used), left = (a, b) => a.filter(i => !b.includes(i)).map(i => item.mods[i].text);
  const small = q => { const n = weight(q) - room; if (n > 0) throw new Error(exact ? 'This item has too many modifiers for one search.' : broad ? `Too many lines for one search. Untick ${n} or choose Close, then press Search.` : `Too many lines for one search. Untick ${n}, then press Search.`); return q; };
  near = near && !broad && !!own; if (!quick && !near) small(query);
  // near only uses the exact answer it still has: asking for that again would be a second search
  let value = await search(league, query, rates, quick || near), similar = null, autoBroad = false;
  // One of your own lines may be missing. With just one left outside the totals, that means not asking for it.
  const spare = mode(true)[1], lone = spare && used.filter(i => OWN(item.mods[i])).length <= spare, few = !value.pending && !broad && !!own && value.total < 10 && new Set(value.listings.map(l => l.seller)).size < 5;
  if (near && !quick) {
    const wide = u => buildQuery(item, lone ? u.filter(i => !OWN(item.mods[i])) : u, sameBase, spare ? 0.9 : 0.8, mins, spare, maxes, trade), some = fit(item, used, wide, mins, maxes), got = await search(league, small(wide(some)), rates);
    if (!value.total) { value = got; used = some; broad = autoBroad = true; } // nothing exact to show it beside
    // A few sellers can ask anything, so similar items go beside their price. When the cheap ones mostly lack the same line, that line makes the price.
    else if (got.total > value.total) { const lack = lacking(got.listings, scored(item, some)); similar = { ...got, left: left(all, some), spare: !!spare, lacks: lack && lack.at.map(i => item.mods[i].text).join(' + ') }; }
  }
  const factor = mode(broad)[0], want = scored(item, used), off = left(all, used);
  // For the panel: the minimum each line would search for (mine: worked out from your own roll, which its box shows), and which lines start folded away: only text the trade site has no search for, never one of the item's modifiers.
  for (const [i, m] of item.mods.entries()) { m.min = m.id && !m.option ? minFor(item, m, factor, mins, maxes) : null; m.max = maxFor(item, m, factor, maxes, mins); m.mine = !m.span && !m.exact && m.value != null && (m.low ? !Number.isFinite(maxes[i]) : !Number.isFinite(mins[i]) && m.min === rollMin(m.value, factor)); m.hidden = !m.id && !m.affix; }
  for (const v of [value, similar]) if (v?.listings) { const pool = lists.get(v.more); if (pool) pool.want = want; v.listings = v.listings.map(l => ({ ...l, like: like(l, want) })); }
  return { ...value, item, picked: used, broad: !!broad, autoBroad, ...(off.length ? { left: off } : {}), ...(similar ? { similar } : few && !autoBroad ? near ? { none: true } : { near: true } : {}) };
}
// A listed item's own numbers, as the game shows them now. The trade site's ("extended") are as if it had 20% quality: kept as "full".
const DEFENCES = { ar: 'Armour', ev: 'Evasion Rating', es: 'Energy Shield', ward: 'Runic Ward' };
function listingStats(it) {
  const x = it.extended || {}, out = {}, full = {}, value = n => (it.properties || []).filter(p => clean(p.name) === n).flatMap(p => p.values || []).map(v => v[0]).join(', ').replace(/(\d),(?=\d{3})/g, '$1');
  const own = {}; for (const [k, n] of Object.entries(DEFENCES)) own[k] = parseFloat(value(n));
  const aps = parseFloat(value('Attacks per Second')), hit = (...n) => n.reduce((a, k) => a + avgRanges(value(k)), 0) * aps;
  if (aps) { own.pdps = hit('Physical Damage'); own.edps = hit('Elemental Damage', 'Fire Damage', 'Cold Damage', 'Lightning Damage'); own.dps = own.pdps + own.edps + hit('Chaos Damage'); }
  for (const k of ['dps', 'pdps', 'edps', 'ar', 'ev', 'es', 'ward']) { const v = own[k] || x[k]; if (v > 0) out[k] = Math.round(v * 10) / 10; if (x[k] > out[k] + 1) full[k] = Math.round(x[k]); }
  if (Object.keys(full).length) out.full = full;
  const lvl = (it.requirements || []).find(r => /level/i.test(r.name));
  if (lvl) out.req = parseInt(lvl.values?.[0]?.[0], 10) || undefined;
  return out;
}
const asAsked = (stats, eq) => ['dps', 'pdps', 'edps', ...Object.keys(DEFENCES)].every(k => !eq[k] || !((stats[k] || 0) < (eq[k].min ?? -Infinity) - 0.05) && !((stats[k] || 0) > (eq[k].max ?? Infinity) + 0.05));
// The trade site searches armour, evasion, energy shield, ward and physical DPS as if every item had 20% quality: "at least 905 Armour"
// also finds 757 (checked on 80 listed items, Dec 2026; corrupted items and those with 20% or more count as they are). We want the real
// numbers. The search as asked finds them all, among others, which asAsked drops; only a maximum has to be asked for higher.
function realQuery(query) {
  const f = query.query.filters, keys = [...Object.keys(DEFENCES), 'pdps', 'dps'].filter(k => f.equipment_filters?.filters[k]?.max != null);
  if (!keys.length || f.misc_filters?.filters?.corrupted?.option === 'true') return query;
  const q = structuredClone(query), e = q.query.filters.equipment_filters.filters; for (const k of keys) e[k].max = Math.ceil(e[k].max * 1.2) + 1;
  return q;
}
// A listed item as the game shows it. The trade site sends a modifier as a plain string or as an object:
// { description: "64% increased [Physical] Damage", domain: "fractured", mods: [{ tier: "P7" }] }. "[a|b]" is its link markup.
const clean = t => String(t ?? '').replace(/\[([^|\]]+\|)?([^\]]+)\]/g, '$2').slice(0, 300);
const MOD_ORDER = ['enchant', 'rune', 'implicit', 'explicit'], AFFIX = /^(explicit|fractured|desecrated|crafted)$/;
function card(it) {
  const list = x => Array.isArray(x) ? x : [], rank = k => (MOD_ORDER.indexOf(k) + 1) || 99;
  // [label, value, raised by a modifier]; "Recovers {0} Life over {1} Seconds" has its values inside the label
  const prop = p => { const v = list(p.values).map(x => clean(x?.[0])), name = clean(p.name), in_ = /\{\d\}/.test(name);
    return [in_ ? name.replace(/\{(\d)\}/g, (x, n) => v[n] ?? '') : name, in_ ? '' : v.join(', '), list(p.values).some(x => x?.[1] === 1)]; };
  const mods = {}; for (const k of Object.keys(it).filter(k => /Mods$/.test(k) && list(it[k]).length).map(k => k.slice(0, -4))) (mods[AFFIX.test(k) ? 'explicit' : k] ||= []).push(...list(it[k + 'Mods']).map(m => typeof m === 'string' ? { text: clean(m), kind: k } : { text: clean(m?.description), kind: m?.domain || k, tier: list(m?.mods).map(x => clean(x?.tier)).filter(Boolean).join(' + '), ...(AFFIX.test(k) ? { of: list(m?.mods).filter(x => x?.name && x.tier).map(x => [m.domain, clean(x.tier), clean(x.name)].join('|')) } : {}) }));
  // Desecrated but not revealed yet: it already takes its slot
  for (const m of mods.veiled || []) (mods.explicit ||= []).push(/^(Pre|Suf)fix/.test(m.text) ? { text: `Unrevealed ${m.text.slice(0, 6).toLowerCase()}`, kind: 'desecrated', tier: m.text[0] } : { ...m, kind: 'desecrated' });
  delete mods.veiled;
  // A modifier with two lines ("increased Armour" and "to maximum Life") comes as two entries: joined again, so it takes one slot. One line can also be the sum of two modifiers ("P2 + P5").
  const slots = { P: new Set(), S: new Set() }, seen = new Map();
  if (mods.explicit) mods.explicit = mods.explicit.filter(m => { const of = m.of || []; delete m.of; for (const k of of.length ? of : [m]) slots[(of.length ? k.split('|')[1] : m.tier || '')[0]]?.add(k);
    const was = of.length === 1 && seen.get(of[0]); if (was) was.text += '\n' + m.text; else if (of.length === 1) seen.set(of[0], m); return !was; });
  // Prefixes, then suffixes, each with its free slots: the site puts a fractured or desecrated one first, whatever it is. No free slots where nothing can be added, or a modifier doesn't say its side.
  if (/^(Magic|Rare)$/.test(it.rarity)) {
    const own = mods.explicit || [], side = m => /^[PS]/.exec(m.tier || '')?.[0], base = clean(it.baseType || it.typeLine), cls = modPools().bases[base]?.[1] || (/(Tablet|Relic)$|^Waystone/.test(base) ? base : '');
    const open = cls && it.identified !== false && !it.corrupted && !it.mirrored && !it.duplicated && !it.sanctified && own.every(side);
    const free = (s, word) => { const n = (it.rarity === 'Magic' ? 1 : (/Jewel|Tablet/.test(cls) ? 2 : 3) + allowed({ mods: Object.values(mods).flat() }, word[0].toUpperCase() + word.slice(1))) - slots[s].size; return open && n > 0 ? [{ text: `${n} empty ${word} slot${n > 1 ? 's' : ''}`, kind: 'free', tier: s }] : []; };
    mods.explicit = [...own.filter(m => side(m) === 'P'), ...free('P', 'prefix'), ...own.filter(m => side(m) === 'S'), ...free('S', 'suffix'), ...own.filter(m => !side(m))];
  }
  const groups = Object.keys(mods).filter(k => mods[k].length).sort((a, b) => rank(a) - rank(b));
  return { name: clean(it.name), base: clean(it.typeLine), rarity: clean(it.rarity), ilvl: it.ilvl || null,
    props: [...list(it.properties), ...list(it.grantedSkills)].map(prop),
    req: list(it.requirements).map(p => { const [n, v] = prop(p); return p.displayMode === 1 ? v + ' ' + n : n + ' ' + v; }).join(', '),
    sockets: list(it.sockets).length || list(it.gemSockets).length, inside: list(it.socketedItems).map(x => clean(x.typeLine || x.baseType)).filter(Boolean),
    groups: groups.map(k => mods[k]),
    flags: [it.identified === false && 'Unidentified', it.corrupted && 'Corrupted', (it.mirrored || it.duplicated) && 'Mirrored', it.sanctified && 'Sanctified'].filter(Boolean), flavour: list(it.flavourText).map(clean).join('\n') };
}
// The match score: what a listed item is compared on, the numbers of the lines searched (levels, sockets and flags aside).
const OTHER_KIND = ['implicit', 'rune', 'enchant', 'sanctum', 'skill'], kindOf = k => OTHER_KIND.includes(k) ? k : 'own';
// "Loads an additional bolt" and "Loads 2 additional bolts" are the same line
const lineOf = (kind, text) => kindOf(kind) + '|' + norm(text).toLowerCase().replace(/(?:\ban|#) additional (\w+?)s?\b/, '# additional $1').replace(/^(has # \w+ slot|.* cooldown use)s$/, '$1');
function scored(item, used) {
  const out = new Map(), dps = used.some(i => item.mods[i]?.id === 'equipment.dps');
  for (const i of used) {
    const m = item.mods[i]; if (!m?.id || !(m.value > 0 || m.key) || dps && /^equipment\.[pe]dps$/.test(m.id)) continue; // those are part of the DPS
    const stat = /^equipment\.(dps|pdps|edps|ar|ev|es|ward)$/.exec(m.id)?.[1], total = PSEUDO.find(p => p[0] === m.id)?.[2]; if (!stat && !total && m.type === 'item') continue;
    const line = lineOf(m.type, m.text), k = stat || (total ? m.id : line), was = out.get(k);
    if (was) { was.value += m.value; was.at.push(i); } else out.set(k, { stat, total, line, label: m.label, value: m.value, at: [i], ...(m.key && (m.seed || !(m.value > 0)) ? { named: true } : {}) }); // the same line twice counts as one, as on the trade site
  }
  return [...out.values()];
}
// How much of each of those a listed item has: 1 is as good as yours, 2 twice as good, 0 means it isn't there.
function parts(l, want) {
  const have = [...(l.card?.groups || []).flat(), ...(l.card?.props || []).filter(p => p[0] === 'Grants Skill').map(p => ({ text: p.join(': '), kind: 'skill' }))].filter(m => m.kind !== 'free').flatMap(m => [...new Set([m.text, ...m.text.split('\n')])].map(text => ({ text, line: lineOf(m.kind, text) })));
  const num = (text, label) => { const n = rolls(text, label).nums.map(Math.abs); return n.length ? n.reduce((a, b) => a + b, 0) / n.length : /\ban additional/i.test(text) ? 1 : 0; };
  // a line without a number to compare: there or not. A timeless jewel of the same name with another number: half.
  return want.map(w => w.named ? Math.max(0, ...have.filter(h => h.line === w.line).map(h => w.value > 0 && num(h.text, w.label) !== w.value ? 0.5 : 1)) : (w.stat ? l.stats?.[w.stat] || 0 : have.reduce((sum, h) => sum + (w.total ? w.total(h.line.replace(/^\w+\|/, '')) * num(h.text) : h.line === w.line ? num(h.text, w.label) : 0), 0)) / w.value);
}
// The line that most of the cheapest ones lack
const lacking = (listings, want) => { const all = listings.map(l => parts(l, want)), n = want.map((w, i) => all.filter(p => p[i] < 0.5).length), top = Math.max(...n, 0); return top >= 3 && top >= listings.length * 0.6 ? want[n.indexOf(top)] : null; };
// How close it is to yours. Twice your number is as far off as half of it: a much better item isn't a match, and its price says little about yours.
const like = (l, want) => want.length > 1 ? Math.round(parts(l, want).reduce((a, p) => a + (p > 1 ? 1 / p : p), 0) / want.length * 100) : null;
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
const swapGroup = (m, item) => /Relics$/.test(item.cls) ? 'sanctum' : m.key && m.type === 'desecrated' ? 'desecrated' : ['implicit', 'rune', 'enchant'].includes(m.type) ? m.type : 'explicit';
// base (+ slot P/S) narrows the list to what can roll on that base, from mod-pools.json (tools/build-mod-pools.js); unknown bases get the full list
// The website rebuilds that list daily and after a patch; update-prices.js downloads it to MODS_FILE. The newer of that and the shipped copy is used.
const MODS_FILE = path.join(process.env.LOOTSMITH_DATA || __dirname, 'cache', 'mod-pools.json');
const goodPools = p => !!(p && p.format === 1 && !isNaN(Date.parse(p.built)) && Array.isArray(p.mods) && p.mods.length > 1000 && p.mods.every(m => Array.isArray(m) && /^[PS]$/.test(m[0]) && Array.isArray(m[1]) && Number.isInteger(m[3]) && typeof m[4] === 'string' && typeof m[5] === 'string')
  && Array.isArray(p.pools) && Array.isArray(p.weights) && p.weights.length === p.pools.length && p.pools.every((l, i) => Array.isArray(l) && Array.isArray(p.weights[i]) && p.weights[i].length === l.length && l.every(n => p.mods[n]) && p.weights[i].every(w => w >= 0))
  && p.bases && Object.keys(p.bases).length > 1000 && Object.values(p.bases).every(b => Array.isArray(b) && p.pools[b[0]] && typeof b[1] === 'string') && p.implicits && Object.values(p.implicits).every(Array.isArray)
  // what the crafting simulator needs: a list made before it had this is passed over for the shipped one
  && p.craft && ['des', 'other', 'more', 'cor'].every(k => p.craft[k]?.length === p.pools.length) && ['des', 'other', 'more'].every(k => p.craft[k].every(l => l.every(n => p.mods[n]))) && Object.keys(p.craft.made || {}).length > 60
  && Object.values(p.craft.made).every(m => /^(up|swap)$/.test(m.how) && Object.values(m.at).every(l => l.every(n => p.mods[n]))) && p.craft.modTags?.length === p.mods.length && Array.isArray(p.craft.tags));
let pools, poolsAt; const modPools = () => {
  let at = 0; try { at = fs.statSync(MODS_FILE).mtimeMs; } catch {}
  if (!pools || at !== poolsAt) {
    poolsAt = at; pools = { mods: [], pools: [], weights: [], bases: {}, implicits: {} }; try { pools = require('./mod-pools.json'); } catch {}
    if (at) try { const p = JSON.parse(fs.readFileSync(MODS_FILE, 'utf8')); if (goodPools(p) && !(p.built < pools.built)) pools = p; } catch {}
  }
  return pools; };
const NONLOCAL = ['Ring', 'Amulet', 'Belt', 'Quiver', 'Jewel'], WEAPONS = /^(One|Two) Hand|^(Spear|Claw|Dagger|Warstaff|Flail|Bow|Crossbow|TrapTool|Talisman)$/;
// name, id: a unique's name and the stat of the line to swap
// augs: what each rune, soul core and idol does per kind of gear: { name: [[gear, lines, Bonded lines], …] }
async function statList(group, base, slot, name, id, augs) {
  const kind = { UtilityFlask: 'Charm', LifeFlask: 'Flask', ManaFlask: 'Flask' }[modPools().bases[base]?.[1]];
  const all = ((await tradeData('stats')).find(g => g.id === group)?.entries || []).filter(e => !modPools().bases[base] || (/ \((Charm|Flask)\)$/.exec(e.text)?.[1] ?? kind) === kind).map(e => ({ id: e.id, text: e.text }));
  if (group === 'sanctum') return relicLines(RELICS[base], slot).flatMap((t, i, l) => { const e = l.indexOf(t) === i && all.find(e => e.text === t || e.text === t.replace('reduced', 'increased')); return e ? [{ id: e.id, text: t, ...(e.text === t ? {} : { flip: true }) }] : []; }); // flip: the trade site has it as "increased"
  if (group === 'skill') return []; // a base's own skill is always the same
  const jewel = base && randomOf({ rarity: 'Unique', name });
  if (jewel?.only && group !== jewel.only && ['explicit', 'desecrated'].includes(group)) return [];
  if (jewel && ['explicit', 'desecrated', jewel.as].includes(group) && !(group === 'enchant' && !inList(jewel.lists.flat(), id))) {
    let lists = jewel.as === 'desecrated' ? slot ? [jewel.lists['PS'.indexOf(slot)]] : jewel.lists : [...jewel.lists, jewel.worse, jewel.extra].filter(l => inList(l, id) || inList(jewel.old, id)), out = new Map(); const real = jewel.as === 'enchant' && new Set((await tradeData('stats')).find(g => g.id === 'explicit')?.entries.map(e => e.id.split('.')[1])); // the enchants hold notables from anointing only as well
    if (!lists.length) lists = [jewel.extra]; // what cultivating can turn a line into
    for (const e of all) if (lists.some(l => inList(l, e.id)) && !(real && !real.has(e.id.split('.')[1]))) out.has(e.text) ? (out.get(e.text).alt ||= []).push(e.id) : out.set(e.text, e);
    return out.size > 1 ? [...out.values()] : []; // one: a line that is always the same
  }
  const tab = group === 'explicit' && /Tablet$/.test(base || '') && smallMods()[base];
  if (tab) { const said = new Set(), ids = new Set(); for (const [s, , text] of tab) if (!slot || s === slot) for (const t of [text, ...text.split('\n')]) { const k = statKey(t.replace(RANGE, '#')), w = wording(k), same = all.some(e => statKey(e.text) === k), several = /\(/.test(t); if (!same || !several || !w) said.add(k); if (!same || several) w?.[0].forEach(x => ids.add(x)); // "1 additional Azmeri Spirit" and "(1-2) additional Azmeri Spirits" are two stats
      for (const [from, to] of REWORD) if (from.test(k)) said.add(loose(k.replace(from, to))); }
    const hit = all.filter(e => said.has(statKey(e.text)) || ids.has(e.id.split('.')[1])), old = e => /\bAreas?\b/.test(e.text), out = []; // a stat's older text: "Area contains …"
    for (const e of hit) if (!(old(e) && hit.some(o => o.id === e.id && !old(o)))) { const twin = out.find(o => sameLine(o, e)); if (twin) (twin.alt ||= []).push(e.id); else out.push(e); }
    for (const e of out) { const t = TWINS[e.id.split('.')[1]]; if (t) (e.alt ||= []).push('explicit.' + t); } return out; }
  const b = base && modPools().bases[base === 'Timeless Jewel' ? 'Diamond' : base], gem = b?.[1] === 'Jewel'; if (!b || !['explicit', 'implicit', 'enchant', 'rune'].includes(group) || group === 'rune' && !Object.keys(augs || {}).length) return all;
  if (name && group === 'explicit') return []; // any other unique always has the same lines
  const [i, cls] = b, { craft } = pools, added = [...craft.des[i], ...craft.other[i], ...craft.more[i], ...Object.values(craft.made).flatMap(m => m.at[i] || [])]; // what desecrating, essences, alloys, Liquid Emotions and the like add too
  const lines = group === 'enchant' ? craft.cor[i].flat().filter(Boolean).map(l => l.replace(RANGE, '#')) : group === 'rune' ? Object.values(augs).flat().filter(([gear]) => Craft.gearFits(gear, cls)).flatMap(([, own, bonded]) => [...own, own.join('\n'), ...(bonded || []).flatMap((t, n, l) => ['Bonded: ' + t, 'Bonded: ' + l.join('\n')])]) : group === 'implicit' ? pools.implicits[cls] || [] : [...pools.pools[i], ...added].map(n => pools.mods[n]).filter(m => !slot || m[0] === slot).flatMap(m => { const t = m[5].replace(/\(-?[\d.]+--?[\d.]+\)/g, '#'); return [t, ...t.split('\n')]; }); // two lines can be one stat
  const key = t => loose(norm(t.replace(/ \((Local|Global|Jewel|Charm|Flask)\)$/, '').replace(/-#/g, '#')).toLowerCase()), known = new Set(all.map(e => key(e.text))), want = new Set(), said = new Set(lines.map(key));
  for (const l of lines) { const k = key(l); { const w = wording(k); if (w) for (const e of all) if (w[0].includes(e.id.split('.')[1])) want.add(key(e.text)); }
    for (const [from, to] of REWORD) if (from.test(k) && known.has(loose(k.replace(from, to)))) { want.add(loose(k.replace(from, to))); break; } } // the trade site lists "15% reduced X" as "#% increased X"
  const also = group === 'enchant' && cls === 'Amulet' ? /^Allocates / : group === 'explicit' && cls === 'Belt' && slot !== 'P' ? /^Legacy of / : null; // an amulet's anointment, and Mageblood's lines as an "of Blood" suffix
  const twins = new Set(gem ? all.filter(e => / \(Jewel\)$/.test(e.text)).map(e => key(e.text)) : []); // a jewel's own "Mana on Kill", not the other one
  const hit = sided(all.filter(e => (want.has(key(e.text)) || also?.test(e.text) || group === 'implicit' && /\n/.test(e.text) && e.text.split('\n').every(t => said.has(key(t)))) && !(twins.has(key(e.text)) && !/ \(Jewel\)$/.test(e.text))), WEAPONS.test(cls)), local = new Set(hit.filter(e => / \(Local\)$/.test(e.text)).map(e => key(e.text)));
  // the same text as a local and a global stat: armour and weapons roll the local one, jewellery the global one
  const out = []; // the trade site lists a few texts twice: show each once, either will do
  for (const e of hit) if (/ \(Local\)$/.test(e.text) ? !NONLOCAL.includes(cls) : NONLOCAL.includes(cls) || !local.has(key(e.text))) { const same = out.find(o => sameLine(o, e)); if (same) (same.alt ||= []).push(e.id); else out.push(e); }
  if (group === 'explicit') for (const e of out) { const w = partner(base, slot, e.text); if (w) e.with = w; }
  // only ever a "reduced" line here (Charges per use on a flask): shown that way, though the trade site has it as "increased"
  if (group === 'explicit' || group === 'enchant') for (const e of out) for (const [more, less] of [['increased', 'reduced'], ['more', 'less'], ['faster', 'slower']]) { const t = e.text.replace(more, less); if (t !== e.text && !said.has(key(e.text)) && said.has(key(t))) { e.text = t; e.flip = true; } }
  return out;
}
// What a line always comes with, when the modifier that has it is two lines: "Instant Recovery" is never without "50% reduced Amount Recovered"
function partner(base, slot, text) {
  const p = modPools(), i = p.bases[base]?.[0]; if (i == null) return null; const key = statKey(text), found = new Set();
  for (const n of new Set([...p.pools[i], ...p.craft.des[i], ...p.craft.other[i], ...p.craft.more[i], ...Object.values(p.craft.made).flatMap(m => m.at[i] || [])])) {
    const m = p.mods[n]; if (slot && m[0] !== slot) continue; if (statKey(m[5].replace(RANGE, '#')) === key) return null; const l = m[5].replace(RANGE, '#').split('\n').map(t => t.trim()), is = t => { const k = statKey(t); return k === key || REWORD.some(([from, to]) => from.test(k) && loose(k.replace(from, to)) === key); }; if (!l.some(is)) continue;
    if (l.length === 1) return null; found.add(l.filter(t => !is(t)).join('\n')); }
  return found.size === 1 ? [...found][0] || null : null; // several kinds of partner: nothing to say for sure
}
// ---------- the most a line can be ----------
// Bases' own lines, uniques and runes, from the list update-prices.js keeps. Only what limits() needs is held in memory.
const INFO_FILE = path.join(CACHE_DIR, 'item-info.json');
let facts = { at: 0, imp: {}, uniques: {}, augs: [] }; const itemFacts = () => {
  try { const at = fs.statSync(INFO_FILE).mtimeMs; if (at !== facts.at) { const all = JSON.parse(fs.readFileSync(INFO_FILE, 'utf8')); facts = { at, imp: {}, uniques: {}, augs: [] };
    for (const [n, v] of Object.entries(all)) { if (n.startsWith('__')) continue; if (v.imps || v.imp) facts.imp[n] = v.imps || [v.imp]; /* some bases come in several versions */ if (Array.isArray(v.aug)) facts.augs.push(...v.aug); }
    for (const [n, u] of Object.entries(all.__uniques || {})) facts.uniques[n] = { imp: u.imp || [], mods: u.mods || [] }; } } catch {}
  return facts; };
const statKey = t => loose(norm(t.replace(/ \((Local|Global|Jewel|Charm|Flask)\)$/, '').replace(/-#/g, '#')).toLowerCase()), ENDS = /\((-?[\d.]+)-(-?[\d.]+)\)/g;
// Uniques whose ranges are wider than the list above says (from poe2db, Dec 2026), and those that couldn't be compared: no limit for them
const WIDER = { 'Seeing Stars': ['Adds 32 to 45 Cold Damage', 'Adds 1 to 94 Lightning Damage'], "Fairgraves' Curse": ['300% increased Flammability Magnitude', '100% increased Ignite Magnitude'], Windripper: ['120% increased Physical Damage', '18% increased Attack Speed'], Agnar: ['+8% to Critical Hit Chance'], 'The Sentry': ['+30% to Fire Resistance'], 'Idle Hands': ['+25 to Intelligence'], "Dreamer's Benediction": ['+100 to maximum Energy Shield'], Killjoy: ['100% increased Evasion and Energy Shield', '+90 to maximum Life'], 'The Knight-errant': ['100% increased Armour and Evasion'], 'The Infinite Pursuit': ['15% increased Movement Speed'], Trampletoe: ['20% increased Movement Speed'], Bristleboar: ['Gain 30 Rage when Critically Hit by an Enemy'], 'Enfolding Dawn': ['+20% to all Elemental Resistances'], Foxshade: ['+120 to Evasion Rating', '20% increased Movement Speed when on Full Life'], 'Vow of Naoma': ['+30% to Lightning Resistance'], Reverie: ['70% less Life Flask Recovery'], "Quatl's Molt": ['+31% to Chaos Resistance'], Irongrasp: ['+100 to Strength'], 'The Brass Dome': ['-10% to all Maximum Elemental Resistances'], "Zerphi's Serape": ['270% increased Evasion and Energy Shield', '50% less Life Regeneration Rate'], 'Radiant Grief': ['+35% to Fire Resistance'], 'Revered Resin': ['Life Flasks gain 0.5 charges per Second'], "Hinekora's Sight": ['+1000 to Accuracy Rating', '+1000 to Evasion Rating'], 'Icefang Orbit': ['35% increased Magnitude of Poison you inflict'], Glowswarm: ['Mana Flasks gain 0.5 charges per Second'], "Meginord's Girdle": ['+45% to Cold Resistance'], 'Redblade Banner': ['30% increased Block chance', '120% increased Armour'], "Arakaali's Gift": ["Recover Life equal to 60% of Mana Flask's Recovery Amount when used"] };
const UNSURE = ['Blessed Bonds', "Demigod's Virtue", 'Forbidden Gaze', 'Forgotten By Time', 'Gatecrasher', 'Goldshaper', 'Graveturn Bell', 'Guiding Palm', 'Merit of Service', "Ralakesh's Impatience", 'Solar Lance', 'The Dancing Dervish', 'The Deepest Tower', 'The Remembered Tales', 'The Road Warrior', 'The Wailing Wall', "Wylund's Stake", "Zalatl's Ire"];
// "an additional Shrine" and "2 additional Shrines" are one line
const counted = (t, n) => t.replace(/\ban additional(?= [a-z])/gi, n + ' additional').replace(/\b(additional \w+) are\b/i, '$1 is');
// What a line of the game's data ("(20-30)% of Recovery applied Instantly") gives a stat of the trade site: [least, most], or null when it is another stat
// relics and tablets: only in the shipped list until the website has made a new one
const smallMods = () => modPools().small || require('./mod-pools.json').small || {};
const saidAs = new Map(); let saidIn; // each line's names on the trade site, worked out once
function gives(line, label, id) {
  if (!label.includes('#')) { line = counted(line, 1); label = counted(label, '#'); } // "50% chance to fire an additional Projectile" has its number already
  if (saidIn !== modPools()) { saidAs.clear(); saidIn = pools; }
  let said = saidAs.get(line); if (!said) { const k = statKey(line.replace(ENDS, '#')); saidAs.set(line, said = { k, w: wording(k), as: REWORD.filter(([from]) => from.test(k)).map(([from, to, by]) => [loose(k.replace(from, to)), by]) }); }
  const want = saidAs.get('=' + label) || statKey(label); saidAs.set('=' + label, want); let times = said.k === want ? 1 : null, is;
  if (times == null && said.w?.[0].includes(String(id).split('.')[1])) said.w[1] ? times = said.w[1] : is = said.w[2];
  if (times == null && is === undefined) { const a = said.as.find(x => x[0] === want); if (a) typeof a[1] === 'number' || a[1] === undefined ? times = a[1] || 1 : is = a[1].is; }
  if (times == null) { if (is === undefined) return null; if (is !== null) return [is, is]; const n = line.match(/\((-?[\d.]+)-(-?[\d.]+)\)/)?.slice(1).map(Number) || (/\d/.test(line) ? [parseFloat(line.match(/\d[\d.]*/)[0])] : null); return n && [Math.min(...n), Math.max(...n)]; } // "Dazes on Hit" for "(10-20)% chance to Daze on Hit"
  const ends = [Math.min, Math.max].map(f => { const { nums, fits } = rolls(line.replace(ENDS, (x, a, b) => f(+a, +b)), label); if (!fits || !nums.length) return null;
    const own = label.match(/#/g)?.length === 1 ? nums.slice(0, 1) : nums; return /-#/.test(label) ? Math.abs(own[0]) : times * own.reduce((a, b) => a + b, 0) / own.length; });
  return ends.includes(null) ? null : ends.sort((a, b) => a - b);
}
// A modifier can be several lines, one or all of them the stat
const givesAll = (text, read) => { const whole = read(text); if (whole || !text.includes('\n')) return whole; const l = text.split('\n').map(read).filter(Boolean); return l.length ? l.reduce((a, b) => [a[0] + b[0], a[1] + b[1]]) : null; };
const widest = l => { l = l.filter(Boolean); return l.length ? [Math.min(...l.map(x => x[0])), Math.max(...l.map(x => x[1]))] : null; };
const sum = l => { l = l.filter(Boolean); return l.length ? l.reduce((a, b) => [a[0] + b[0], a[1] + b[1]]) : null; };
// The best prefixes and suffixes for the stat that fit on one item: one of each group, one desecrated
function together(list, room) {
  const best = (at, dir) => { const left = { P: room, S: room }, taken = new Set(); let total = 0, des = false;
    for (const m of [...list].sort((a, b) => dir * (b.v[at] - a.v[at]))) { if (dir * m.v[at] <= 0 || !left[m.slot] || m.des && des || m.groups.some(g => taken.has(g))) continue; total += m.v[at]; left[m.slot]--; des ||= m.des; m.groups.forEach(g => taken.add(g)); }
    return total; };
  return list.length ? [best(0, -1), best(1, 1)] : null;
}
// [least, most] for every line whose limit the game's data gives, or null. By the item's class, not its base: the search takes any base.
// shortcut: a modifier raised by a rune or alloy ("increased Explicit … Modifier magnitudes") on someone else's item can be a little higher; your own item's number is always allowed
function limits(item, m) {
  const p = modPools(), f = itemFacts(), label = m.label || m.text, unique = item.rarity === 'Unique', read = t => gives(t, label, m.id), one = t => givesAll(t, read);
  const small = smallMods(), kin = Object.keys(small).filter(b => /Tablet/.test(item.cls) ? /Tablet$/.test(b) : /Relics$/.test(item.cls) && /Relic$/.test(b));
  if (kin.length) return unique ? null : widest(kin.map(b => m.type === 'implicit' ? null : together(small[b].map(([slot, groups, text]) => ({ slot, groups, v: one(text) })).filter(x => x.v), /Tablet/.test(item.cls) ? 2 : 1))); // a relic is Magic at most
  const b = p.bases[item.base]; if (!b) return null; const { craft } = p, cls = k => KIND_CLASS[k] || k + 's', like = Object.entries(p.bases).filter(([, x]) => cls(x[1]) === cls(b[1])), at = [...new Set(like.map(([, x]) => x[0]))];
  const stone = /^(Ring|Amulet)$/.test(b[1]), quality = /Ring$|^(Amulet|Jewel)$/.test(b[1]) ? Math.max(b[1] === 'Jewel' ? 20 : unique ? 30 : 50, item.quality || 0) / 100 : 0, mail = p.bases['Grasping Mail']?.[0], // quality: 50% is the most a ring or amulet can be brought to, a unique one 30%; Grasping Mail takes catalysts too
    ripe = new Set(Object.values(Craft.TOOLS).filter(t => t.op === 'quality' && t.tag).map(t => craft.tags.indexOf(t.tag)));
  const grow = (v, by) => v && by ? v.map(x => Math.sign(x) * Math.floor(Math.abs(x) * (1 + by) * (Number.isInteger(x) ? 1 : 100) + 1e-9) / (Number.isInteger(x) ? 1 : 100)) : v, more = Math.max((m.incr || 0) / 100, item.sanctified ? 0.22 : 0);
  const affixes = r => widest(at.map(i => together([...new Set([...p.pools[i], ...craft.other[i], ...craft.more[i], ...craft.des[i], ...Object.values(craft.made).flatMap(x => x.at[i] || [])])]
    .map(n => ({ slot: p.mods[n][0], groups: p.mods[n][1], des: craft.des[i].includes(n), v: grow(givesAll(p.mods[n][5], r), Math.max(more, craft.modTags[n].some(t => ripe.has(t)) ? i === mail ? 0.2 : quality : 0)) })).filter(x => x.v), most(item))));
  const own = r => grow(widest([...(unique ? [f.uniques[item.name]?.imp || []] : []), ...like.flatMap(([n]) => f.imp[n] || []), b[1] === 'Belt' ? ['Has (1-3) Charm Slots'] : []].map(l => sum(l.map(t => givesAll(t, r))))), stone ? quality : 0);
  // sockets (none on jewellery, quivers and jewels): one more on an Exceptional base, one from corrupting and one or two from the base itself; then the most that "increased effect of Socketed Augment Items" adds
  const runes = r => { const sockets = Math.max(item.sockets || 0, Craft.socketsMost({ cls: b[1] }) && Craft.socketsMost({ cls: b[1] }) + ({ 'One Hand Mace': 4, 'One Hand Sword': 3, Helmet: 3 }[b[1]] || 2)) * (/^(Gloves|Boots)$/.test(b[1]) ? 1.6 : b[1] === 'Wand' ? 1.95 : Craft.gearFits('Weapon', b[1]) ? 1.3 : 1), v = widest(f.augs.filter(([gear]) => Craft.gearFits(gear, b[1])).flatMap(([, lines, bonded]) => [sum(lines.map(t => givesAll(t, r))) , ...(bonded || []).map(t => r('Bonded: ' + t))])); return v && v.map(x => x * sockets); };
  const corrupted = r => widest(at.flatMap(i => craft.cor[i].flat().filter(Boolean).map(t => givesAll(t, r))));
  if (m.pseudo) { if (!f.at) return null; const weigh = PSEUDO.find(([id]) => id === m.id)?.[2]; if (!weigh) return null; const r = t => { const key = norm(t.replace(ENDS, '#')).toLowerCase(), w = weigh(key), v = w && gives(t, key, ''); return v ? v.map(x => x * w) : null; }; return sum([affixes(r), own(r), runes(r), corrupted(r)]); }
  if (m.type === 'implicit') return own(read);
  if (m.type === 'rune') return unique ? null : runes(read); // some uniques make their runes stronger
  if (m.type === 'enchant') return corrupted(read);
  if (!OWN_TYPE.includes(m.type)) return null;
  if (!unique) return affixes(read);
  if (UNSURE.includes(item.name) || inList(randomOf(item)?.extra || [], m.id)) return null; // cultivating can add to a line it already has
  const l = f.uniques[item.name]?.mods || [], one2 = l.map(one), joined = one2.some(Boolean) ? one2 : [2, 3, 4].flatMap(n => l.map((x, i) => one(l.slice(i, i + n).join('\n')))); // one stat written on several lines
  const v = grow(widest([one2 === joined ? sum(joined) : widest(joined), ...(WIDER[item.name] || []).map(one)]), Math.max(more, quality));
  return v && v.map(x => x * 1.3).map(x => Number.isInteger(v[0]) && Number.isInteger(v[1]) ? Math.round(x) : x); // a Vaal Orb can push a unique's numbers up to about a quarter past what it says, after rounding
}
function addLimits(item) {
  for (const m of item.mods) { if (!m.id || m.cap != null || m.option || m.key || m.type === 'item') continue;
    const l = limits(item, m); if (!l) continue; if (m.count < l[1] && /Tablet/.test(item.cls)) m.value = m.count; // "Expeditions contain 1 Vaal Relic": there can be two
    const v = [...l, ...(m.value != null ? [m.value] : [])].map(x => Math.round(x * 100) / 100);
    m.floor = Math.min(0, ...v); m.cap = Math.max(...v, 0); }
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
// An item that can be crafted on, and what it can still roll. Else it says why not.
function craftable(text) {
  const item = parseItem(text), roll = canRoll(item);
  if (!roll) throw new Error(item.unid ? 'Identify this item first. Its modifiers aren’t known yet.'
    : !['Normal', 'Magic', 'Rare'].includes(item.rarity) || !item.ilvl ? 'Nothing can be crafted on this item.'
    : item.rarity !== 'Normal' && !item.advanced ? 'The game didn’t say which of its modifiers are prefixes and suffixes. Hover the item and press the key again.'
    : 'Lootsmith doesn’t know what can roll on this item.');
  return { item, roll };
}
// The gear check window: the item, what is on it, what it can still get and what its kind can have. Never asks the trade site.
function gearInfo(text) {
  const { item, roll } = craftable(text);
  return { item: { name: item.name || item.base, base: roll.base, cls: item.cls, rarity: item.rarity, ilvl: item.ilvl, corrupted: !!item.corrupted }, roll, all: kindMods(roll.base) };
}
// The kinds the game names in a modifier's heading ("{ Unique Modifier — Elemental, Fire }"), as craft.js calls them: { line: [kinds] }
function headKinds(text) {
  const out = {}; let l = null;
  for (const raw of text.split('\n').map(x => x.trim())) { const h = /^\{ .*?(?: [—-] (.*?))?\s*\}$/.exec(raw);
    if (h) l = (h[1] || '').toLowerCase().split(/ [—-] /)[0].split(/,\s*/).map(t => /^(armour|evasion|energy shield|defences?)$/.test(t) ? 'defences' : t); else if (/^-+$/.test(raw)) l = null; else if (l && raw) out[norm(raw.replace(/\([^()]*\d[^()]*\)/g, ''))] = l; }
  return out;
}
// The skill it grants is at level 20 already, so a Perfect Flux does nothing
const skilled = text => { const l = [...text.matchAll(/^Grants Skill: .*?Level (\d+)/gm)]; return l.length && l.every(m => m[1] >= 20) ? { skilled: true } : {}; };
// A unique can't be crafted on, but it has upgrades too
function uniqueGuide(text) {
  const p = modPools(), item = parseItem(text), base = item.base; if (!p.bases[base] || item.unid) return { steps: [] }; const kinds = headKinds(text), lines = k => item.mods.filter(m => m.type === k).map(m => ({ text: m.text })), rolled = k => item.mods.filter(m => m.type === k).map(m => ({ text: m.text, rolled: m.roll != null || !/^\{ /m.test(text) && /\d/.test(m.text) })) /* a plain copy doesn't say what can roll */, locked = lockedBy(item), tag = craftTag(item);
  const it = { base, cls: p.bases[base][1], ilvl: item.ilvl, rarity: 'Unique', ...skilled(text), ...(locked ? { locked } : {}), ...(item.twice ? { twice: true } : {}), enchants: lines('enchant'), implicits: rolled('implicit'), ...(item.quality ? { quality: { pct: item.quality, ...(tag ? { tag } : {}) } } : {}), sockets: Array.from({ length: item.sockets || 0 }, (x, i) => lines('rune')[i] || null),
    mods: rolled('explicit').map(m => ({ ...m, n: null, slot: '', tags: kinds[norm(m.text)] })) };
  return { rarity: 'Unique', steps: [], ...(locked ? { locked } : {}), finish: item.mirrored || item.sanctified ? [] : Craft.finish(p, it) };
}
// The craft guide of the gear check. wants: the modifiers you marked for this kind of item, { key: [tier or 0, …] }; none: the ones most builds want.
function craftGuide(text, wants = {}) {
  if (/^Unique$/.test(parseItem(text).rarity)) return uniqueGuide(text);
  const p = modPools(), item = craftItem(text), own = p.pools[p.bases[item.base][0]], keyOf = n => wantKey(p.mods[n][0], p.mods[n][5]), any = Object.keys(wants).length > 0, mine = {};
  if (item.locked) return { steps: [], locked: item.locked, finish: (i => i.mirrored || i.sanctified)(parseItem(text)) ? [] : Craft.finish(p, item) };
  const levels = new Map(); for (const n of own) { const k = keyOf(n); if (k in wants) levels.set(k, [...(levels.get(k) || []), p.mods[n][3]]); }
  for (const l of levels.values()) l.sort((a, b) => b - a); // the level of each tier, best first: what an essence or a bone gives is measured by it too
  const ok = any ? n => { const w = wants[keyOf(n)]; return !!w && (!w[0] || p.mods[n][3] >= (levels.get(keyOf(n))?.[w[0] - 1] ?? 0)); } : n => Craft.good(p, item, { n, text: p.mods[n][5] });
  if (any) for (const n of [...own, ...item.mods.filter(m => m.n != null).map(m => m.n)]) mine[Craft.kind(item, p.mods[n][5])] = item.mods.some(m => m.n === n) ? ok(n) : keyOf(n) in wants;
  if (any) for (const m of item.mods) if (m.n == null) mine[Craft.kind(item, m.text)] = wantKey(m.slot, m.text) in wants;
  return { any, base: item.base, rarity: item.rarity, ilvl: item.ilvl, gear: Craft.gearFits('Equipment', item.cls), ...Craft.guide(p, item, ok, mine) };
}
// A copied item as the crafting simulator starts from it (craft.js): its prefixes and suffixes by their place in the modifier list
const craftTag = item => { const kind = item.qualityKind?.toLowerCase().replace(/s$/, ''); return kind && modPools().craft.tags.find(t => t.replace(/s$/, '') === kind); }; // what a catalyst raised
function craftItem(text) {
  const { item, roll: { base, locked, P, S } } = craftable(text), { mods, pools: lists, bases, craft } = modPools(), at = bases[base][0], key = t => norm(t.replace(RANGE, '#')).toLowerCase();
  const pool = [...lists[at], ...craft.des[at], ...craft.other[at], ...Object.values(craft.made).flatMap(m => m.at[at] || [])], lines = k => item.mods.filter(m => m.type === k).map(m => m.text);
  const tag = craftTag(item), kinds = headKinds(text);
  return { base, cls: bases[base][1], ilvl: item.ilvl, rarity: item.rarity, ...skilled(text), ...(locked ? { locked } : {}), ...(item.twice ? { twice: true } : {}), ...(item.fractured ? { fractured: true } : {}), extra: { P: P.max - most(item), S: S.max - most(item) }, // beyond a Rare's own
    implicits: item.mods.filter(m => m.type === 'implicit').map(m => ({ text: m.text, ...(m.roll != null ? { rolled: true } : {}) })), enchants: lines('enchant').map(text => ({ text })), ...(item.quality ? { quality: { name: 'Quality', pct: item.quality, ...(tag ? { tag } : {}) } } : {}),
    sockets: Array.from({ length: item.sockets || 0 }, (x, i) => lines('rune')[i] ? { name: 'Socketed', text: lines('rune')[i] } : null),
    mods: item.affixes.filter(a => a.text).map(a => { const same = pool.filter(n => mods[n][0] === a.slot && key(mods[n][5]) === key(a.text)), n = same.find(n => mods[n][4] === a.name) ?? null;
      return { n, slot: a.slot, text: a.text, ...(n == null && kinds[norm(a.text.split('\n')[0])] ? { tags: kinds[norm(a.text.split('\n')[0])] } : {}), ...Object.fromEntries([['fractured', 'fixed'], ['desecrated', 'des'], ['crafted', 'crafted']].filter(([k]) => lines(k).some(l => a.text.split('\n').includes(l))).map(([, f]) => [f, true])),
        ...(/^(Unrevealed )?Desecrated (Prefix|Suffix)( Modifier)?$/i.test(a.text.trim()) ? { n: null, des: true, hidden: { min: 0 } } : {}) }; }) }; // still to be revealed at the Well of Souls
}
async function swapMods(item, swaps) {
  for (const [k, id] of Object.entries(swaps || {})) {
    const m = item.mods[+k]; if (!m || m.type === 'item' || m.pseudo || m.prop) continue;
    const e = (await statList(swapGroup(m, item), undefined, undefined, item.name, m.id)).find(e => e.id === id);
    // as this kind of item lists it: its wording ("Map contains …" on a Tablet), the ids that mean the same, and what it comes with
    const fit = e && (await statList(swapGroup(m, item), item.base, m.affix, item.rarity === 'Unique' ? item.name : undefined, m.id)).find(e => e.id === id), w = fit?.with; Object.assign(e || {}, fit);
    if (e) item.mods[+k] = { text: e.text, type: swapGroup(m, item), id: e.id, swapped: true, own: m.text, ...(w ? { with: w } : {}), ...(m.key ? { key: true } : {}), ...(e.alt ? { alt: e.alt } : {}), ...(e.flip ? { flip: true } : {}), ...(m.affix ? { affix: m.affix } : {}) };
  }
  if (!item.mods.some(m => m.swapped)) return;
  // Totals no longer count a line that was swapped away. A total with nothing left keeps its place in the list, without
  // an id (never searched) and not shown: the panel's choices go by position.
  for (const p of item.mods) if (p.pseudo) {
    const t = pseudoTotal(item, PSEUDO.find(([id]) => id === p.id)[2], p.id);
    if (t.parts) { p.value = Math.round(t.total); p.text = p.label.replace('#', p.value); } else { p.id = null; p.gone = true; }
  }
}

module.exports = { LIMIT, useLogin, sent: () => lastSent, weight, fit, limits, addLimits, scored, parts, like, lacking, card, nextPage, travel, lockedBy, LOCAL_CLASSES, MODS_FILE, goodPools, canRoll, gearInfo, craftGuide, craftItem, modPools, norm, loose, statList, swapMods, _addProps: addProps, autoPick, startPick, waitTime, resolveBase, parseItem, matchMods, buildQuery, check, estimate, tradeData, leagueFor };
