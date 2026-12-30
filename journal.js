// Character summary from Path of Exile 2's own game log (logs\Client.txt): play sessions, where the time went,
// map runs, levels and deaths. Read-only; nothing leaves your PC.
// createJournal().feed(text) takes log text (in order, any chunk size); summary(name) builds the report.

// Total experience at the start of each character level (Path of Exile 2's table, from the game data via poe2db).
const XP = [0, 0, 525, 1760, 3781, 7184, 12186, 19324, 29377, 43181, 61693, 85990, 117506, 157384, 207736, 269997, 346462, 439268, 551295, 685171, 843709, 1030734, 1249629, 1504995, 1800847, 2142652, 2535122, 2984677, 3496798, 4080655, 4742836, 5490247, 6334393, 7283446, 8348398, 9541110, 10874351, 12361842, 14018289, 15859432, 17905634, 20171471, 22679999, 25456123, 28517857, 31897771, 35621447, 39721017, 44225461, 49176560, 54607467, 60565335, 67094245, 74247659, 82075627, 90631041, 99984974, 110197515, 121340161, 133497202, 146749362, 161191120, 176922628, 194049893, 212684946, 232956711, 255001620, 278952403, 304972236, 333233648, 363906163, 397194041, 433312945, 472476370, 514937180, 560961898, 610815862, 664824416, 723298169, 786612664, 855129128, 929261318, 1009443795, 1096169525, 1189918242, 1291270350, 1400795257, 1519130326, 1646943474, 1784977296, 1934009687, 2094900291, 2268549086, 2455921256, 2658074992, 2876116901, 3111280300, 3364828162, 3638186694, 3932818530, 4250334444];
// The game usually writes this as it closes. After a crash it can't: then play time stops this long after the log's
// last line (the longest quiet spell while playing, in a year of real log, was 27 minutes).
const CLOSED = /^\S+ \S+ \d+ \w+ \[INFO Client (\d+)\] Closing game gracefully\s*$/, QUIET = 30 * 60;
// What a log line says, without its "date time number hash [INFO Client 123] " start. The game's own messages then begin
// with ": "; chat begins with a channel sign or a name, so nothing another player types can pass for one.
const said = l => (l.match(/^\S+ \S+ \d+ \w+ \[(?:INFO|DEBUG) Client \d+\] (.*)$/) || [])[1] || '';
const LEVEL_UP = /^: (\S+) \((.+?)\) (?:is now level|достигает|es ahora nivel) (\d+)/, JOINED = /^: (\S+) (?:has joined the area|присоединился|se unió al área)/; // the game writes its own messages in its language
const heroClass = m => / is now level /.test(m[0]) ? m[2] : require('./lang/item.js').hero(m[2]); // m: a LEVEL_UP match
const { REWARDS, found } = require('./rewards.js');
const kindOf = id => /hideout/i.test(id) ? 'hideout'
  : /town|^IncursionHub|_Hub$/i.test(id) ? 'town'
  : /^Map/.test(id) ? 'map'
  : /^(G|P|C)\d/.test(id) ? 'campaign' : 'other';
// "G3_6" -> "Act 3", "P2_4" -> "Interlude 2"
const actOf = id => { const m = id.match(/^(G|P|C)(\d+)/); return m ? (m[1] === 'P' ? 'Interlude ' : 'Act ') + m[2] : null; };
// "MapSpiderWoods" -> "Spider Woods", "MapUberBoss_Monolith" -> "Monolith (boss)"
const prettyMap = id => id.replace(/^Map(Unique|UberBoss_)?/, '').replace(/_Quest$/, '').replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim() + (/UberBoss/.test(id) ? ' (boss)' : '');

// A piece cut out of a log line keeps the whole chunk it came from in memory. Stored pieces are copied
// (and repeats shared), so memory stays small however big the game log is.
const own = (pool, s) => s == null ? s : pool.get(s) ?? (pool.set(s, s = Buffer.from(s, 'utf8').toString('utf8')), s);

function createJournal() {
  const pool = new Map(), keep = s => own(pool, s);
  const sessions = [], visits = [], levels = [], deaths = [], afk = [], chars = Object.create(null), others = new Set(); // others: players who joined your area, so never you
  let partial = '', session = null, visit = null, afkStart = null, char = null, lastT = 0, closed = null; // closed: the number of the game window that did

  const close = t => { if (visit) { visit.t1 = t; visit = null; } };
  const endSession = () => { if (!session) return; close(lastT); if (afkStart) { afk.push([afkStart, lastT]); afkStart = null; } session.end = lastT; session = null; };
  const setChar = name => {
    char = name;
    for (let i = visits.length - 1; i >= 0 && visits[i].session === session && !visits[i].char; i--) visits[i].char = name; // earlier visits this session
    if (session) session.char = name; // who you played last in it
  };

  function line(l) {
    if (/^\S+ \S+ \*{5} LOG FILE OPENING/.test(l)) { endSession(); closed = null; const t = time(l); if (t) lastT = t; session = { start: lastT, end: lastT, char: null, slain: [], trades: 0, identified: 0, passives: 0 }; sessions.push(session); char = null; return; }
    const t = time(l); if (!t) return;
    if (closed) { const w = l.match(/^\S+ \S+ \d+ \w+ \[\w+ Client (\d+)\]/); if (!w || w[1] === closed) return; closed = null; } // a second game window is still open
    lastT = t; let m = l.match(CLOSED);
    if (m) { endSession(); closed = m[1]; return; }
    if (!session) { session = { start: t, end: t, char: null, slain: [], trades: 0, identified: 0, passives: 0 }; sessions.push(session); }
    session.end = t;
    const s = said(l);
    if ((m = s.match(/^Generating level (\d+) area "([^"]+)"(?: with seed (\d+))?/))) {
      close(t);
      visit = { t0: t, t1: null, id: keep(m[2]), level: +m[1], seed: keep(m[3]), kind: kindOf(m[2]), name: null, char, session, trades: 0, identified: 0, passives: 0 };
      visits.push(visit);
    } else if ((m = s.match(/^\[SCENE\] Set Source \[([^\]]+)\]/))) {
      if (visit && !visit.name && m[1] !== '(null)') visit.name = keep(m[1]);
    } else if ((m = s.match(JOINED))) {
      const n = m[1]; if (others.has(n)) return;
      others.add(keep(n));
      if (!chars[n]) return; // else a friend who levelled up before the log showed them joining
      delete chars[n]; if (char === n) char = null;
      for (const x of [...visits, ...sessions]) if (x.char === n) x.char = null;
    } else if ((m = s.match(LEVEL_UP))) {
      if (others.has(m[1])) return;
      m[1] = keep(m[1]); m[2] = keep(m[2]);
      setChar(m[1]);
      const c = chars[m[1]] = chars[m[1]] || { name: m[1], first: t };
      Object.assign(c, { cls: heroClass(m), level: +m[3], last: t, up: t });
      levels.push({ t, name: m[1], level: +m[3], visit });
    } else if ((m = s.match(/^: (\S+) (?:has been slain|был повержен|ha muerto)\.$/))) {
      if (others.has(m[1])) return;
      m[1] = keep(m[1]);
      // Another player's death in your party doesn't count. Before your name is known this session it could be either:
      // it's kept, and summary() counts it once that name turns out to be one of your characters.
      if (chars[m[1]] && m[1] !== char) setChar(m[1]); // one of yours: you switched to it since
      if (!char) session.slain.push(m[1]);
      if (!char || m[1] === char) {
        deaths.push({ t, name: m[1], visit });
        if (chars[m[1]]) chars[m[1]].last = t;
      }
    } else if (/^: (AFK mode is now ON|Режим .отошёл. включён|El modo Ausente está habilitado)/.test(s)) { if (!afkStart) afkStart = t; }
    else if (/^: (AFK mode is now OFF|Режим .отошёл. выключен|El modo Ausente está deshabilitado)/.test(s)) { if (afkStart) { afk.push([afkStart, t]); afkStart = null; } }
    else if (/^: (Trade accepted|Сделка совершена|Intercambio aceptado)/.test(s)) { session.trades++; if (visit) visit.trades++; }
    // shortcut: English only, the game's Russian and Spanish wording isn't known yet. The next line isn't a message to you, so it is English in every language
    else if ((m = s.match(/^: (\d+) Items? identified/))) { session.identified += +m[1]; if (visit) visit.identified += +m[1]; }
    // Campaign rewards (rewards.js). shortcut: English only, the wording in Russian and Spanish isn't known yet; the skulls are written the same in every language
    else if (/^: You have received \d+ Passive Skill Points/.test(s)) got('points');
    else if ((m = s.match(/^Achivement stored: FRGemSkull(\d)/))) got('skull' + m[1]);
    else if ((m = s.match(/^: (\S+) has received (.+?)\.?$/))) got(m[2].replace(/\[([^\]|]*\|)?([^\]]*)\]/g, '$2'), m[1]); // before 1.0
    else if (s.startsWith('Successfully allocated passive skill')) { session.passives++; if (visit) visit.passives++; }
  }

  const got = (what, name) => { if (visit) (visit.got ||= []).push([keep(what), keep(name)]); };

  function feed(text) {
    const parts = (partial + text).split(/\r?\n/); partial = parts.pop();
    for (const l of parts) line(l);
  }

  // Time inside [a, b] that you weren't AFK.
  function active(a, b) {
    let d = b - a;
    for (const [x, y] of afk) if (y > a && x < b) d -= Math.min(b, y) - Math.max(a, x);
    if (afkStart && b > afkStart) d -= b - Math.max(a, afkStart);
    return Math.max(0, d);
  }

  const characters = () => Object.values(chars).sort((a, b) => b.last - a.last).map(c => ({ name: c.name, cls: c.cls, level: c.level, last: c.last })); // the one you played last first
  function summary(name, clock = lastT) {
    const now = session && !afkStart ? Math.min(clock, lastT + QUIET) : clock;
    // The log names your character only on a level-up or a death. A session with neither counts for whoever you played
    // last. shortcut: an alt played without levelling or dying counts for the other character; the log can't tell.
    const guess = new Map(); { let c = null; for (const s of sessions) { c = s.slain.find(n => chars[n]) || c; guess.set(s, c); c = s.char || c; } }
    const played = v => v.char || guess.get(v.session);
    const names = characters();
    const who = (name && chars[name]) || names[0] && chars[names[0].name] || null;
    const isMine = x => who ? x.name === who.name : !others.has(x.name); // a death or level that is yours. Someone may join after the log named them
    const mine = visits.filter(v => !who || played(v) === who.name);
    const diedIn = new Map(); for (const d of deaths) if (isMine(d)) diedIn.set(d.visit, (diedIn.get(d.visit) || 0) + 1);
    const dur = v => active(v.t0, v.t1 ?? (v === visit ? now : v.t0));
    const total = mine.reduce((n, v) => n + dur(v), 0);
    const idle = v => Math.max(0, (v.t1 ?? (v === visit ? now : v.t0)) - v.t0 - dur(v)); // AFK time inside a visit
    const afkTotal = mine.reduce((n, v) => n + idle(v), 0);

    const by = {}; // time per place: Act 1..., Maps, Hideout, Town, Other
    for (const v of mine) { const k = v.kind === 'campaign' ? actOf(v.id) : { map: 'Maps', hideout: 'Hideout', town: 'Towns', other: 'League & special areas' }[v.kind]; by[k] = (by[k] || 0) + dur(v); }

    const area = v => !v ? 'Unknown area' : v.name && v.name !== '(null)' ? v.name : v.kind === 'map' ? prettyMap(v.id) : v.id;
    // One map run = visits to the same map instance (same seed) with only hideout/town trips in between (portals out and back).
    const runs = [];
    let run = null;
    for (const v of mine) {
      if (v.kind === 'map') {
        if (run && run.id === v.id && run.seed === v.seed) { run.time += dur(v); run.deaths += diedIn.get(v) || 0; continue; }
        run = { id: v.id, seed: v.seed, name: area(v), level: v.level, at: v.t0, time: dur(v), deaths: diedIn.get(v) || 0 };
        runs.push(run);
      } else if (v.kind !== 'hideout' && v.kind !== 'town') run = null;
    }
    const mapTime = runs.reduce((n, r) => n + r.time, 0);

    // Time spent on each level (active play time between level-ups).
    const lv = levels.filter(isMine), perLevel = [];
    for (let i = 1; i < lv.length; i++) if (lv[i].level === lv[i - 1].level + 1) perLevel.push({ level: lv[i].level, time: mine.filter(v => v.t0 < lv[i].t && (v.t1 ?? now) > lv[i - 1].t).reduce((n, v) => n + Math.max(0, active(Math.max(v.t0, lv[i - 1].t), Math.min(v.t1 ?? now, lv[i].t))), 0) });

    const sess = sessions.map(s => {
      const vs = mine.filter(v => v.session === s);
      return { start: s.start, end: s === session ? now : s.end, time: vs.reduce((n, v) => n + dur(v), 0), afk: vs.reduce((n, v) => n + idle(v), 0), ...Object.fromEntries(['trades', 'identified', 'passives'].map(k => [k, vs.reduce((n, v) => n + v[k], 0)])),
        deaths: deaths.filter(d => isMine(d) && d.t >= s.start && d.t <= (s === session ? now : s.end)).length,
        levels: levels.filter(l => isMine(l) && l.t >= s.start && l.t <= (s === session ? now : s.end)).length,
        maps: runs.filter(r => r.at >= s.start && r.at <= (s === session ? now : s.end)).length };
    }).filter(s => s.time > 0);

    // The newest session (going on now, or the last one once the game is closed), in more detail for the AFK screen: time by kind of place, and level over time.
    const newest = sessions[sessions.length - 1], cur = sess.length && sess[sess.length - 1].start === newest.start ? sess[sess.length - 1] : null;
    const curPlaces = [], levelLine = [];
    if (cur) {
      const KIND = { campaign: 'Campaign', map: 'Maps', hideout: 'Hideout & towns', town: 'Hideout & towns', other: 'League & special areas' }, t = {};
      for (const v of mine) if (v.session === newest) t[KIND[v.kind]] = (t[KIND[v.kind]] || 0) + dur(v);
      for (const [place, time] of Object.entries(t)) if (time > 0) curPlaces.push({ place, time });
      curPlaces.sort((a, b) => b.time - a.time);
      const before = lv.filter(l => l.t < cur.start).pop(), during = lv.filter(l => l.t >= cur.start && l.t <= cur.end);
      const start = before ? before.level : during.length ? during[0].level - 1 : who ? who.level : 1;
      levelLine.push([cur.start, start], ...during.map(l => [l.t, l.level]), [cur.end, during.length ? during[during.length - 1].level : start]);
    }
    const last = mine[mine.length - 1];
    const sum = k => mine.reduce((n, v) => n + v[k], 0);
    const myDeaths = deaths.filter(isMine);
    // Campaign: which acts and interludes this character has entered, in game order.
    const seen = new Set(mine.filter(v => v.kind === 'campaign').map(v => actOf(v.id)));
    // Path of Exile 2 1.0 replaced the three Interludes with Acts 5 and 6. Interludes still show for a character that
    // played them before that patch.
    const ACTS = ['Act 1', 'Act 2', 'Act 3', 'Act 4', 'Act 5', 'Act 6', ...['Interlude 1', 'Interlude 2', 'Interlude 3'].filter(a => seen.has(a))];
    // Every area this character has been in (not towns or hideouts): each map, campaign zone and league area once.
    const areaBy = new Map(), key = v => [v.kind, v.kind === 'campaign' ? actOf(v.id) : '', area(v)].join('|'), spot = v => { const k = key(v); let a = areaBy.get(k); if (!a) areaBy.set(k, a = { id: v.id, name: area(v), kind: v.kind, act: v.kind === 'campaign' ? actOf(v.id) : null, low: v.level, high: v.level, visits: 0, time: 0, best: null, levels: 0, deaths: [], last: 0 }); return a; };
    for (const v of mine) if (v.kind !== 'town' && v.kind !== 'hideout') { const a = spot(v); a.low = Math.min(a.low, v.level); a.high = Math.max(a.high, v.level); a.time += dur(v); a.last = v.t0; if (v.kind !== 'map') a.visits++; }
    for (const r of runs) { const a = areaBy.get('map||' + r.name); if (a) { a.visits++; if (r.time > 60) a.best = Math.min(a.best ?? Infinity, r.time); } }
    for (const d of deaths) if (d.visit && isMine(d)) areaBy.get(key(d.visit))?.deaths.push(d.t);
    for (const l of lv) if (l.visit) { const a = areaBy.get(key(l.visit)); if (a) a.levels++; }
    const recentLv = perLevel.slice(-10);
    // Play time per day for the last 14 days (local dates).
    const dayKey = t => { const d = new Date(t * 1000); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const byDay = {};
    for (const v of mine) { const k = dayKey(v.t0); byDay[k] = (byDay[k] || 0) + dur(v); }
    const daily = Array.from({ length: 14 }, (_, i) => { const k = dayKey(clock - (13 - i) * 86400); return { day: k, time: byDay[k] || 0 }; });
    return {
      characters: names,
      character: who && { name: who.name, cls: who.cls, level: who.level, first: who.first, last: who.last, up: who.up },
      now: last && { area: last.name && last.name !== '(null)' ? last.name : last.kind === 'map' ? prettyMap(last.id) : last.id, areaLevel: last.level, kind: last.kind, since: last.t0 },
      played: total, afk: afkTotal, afkSince: afkStart && session && (!who || (char || guess.get(session)) === who.name) ? afkStart : null, deaths: deaths.filter(isMine).length,
      places: Object.entries(by).map(([place, time]) => ({ place, time })).filter(p => p.time > 0).sort((a, b) => b.time - a.time),
      maps: { count: runs.length, time: mapTime, avg: runs.length ? mapTime / runs.length : 0, perHour: mapTime ? runs.length / (mapTime / 3600) : 0, recent: runs.slice(-15).reverse() },
      perLevel: perLevel.slice(-30),
      totals: { trades: sum('trades'), identified: sum('identified'), passives: sum('passives'), deathsPerHour: total ? myDeaths.length / (total / 3600) : 0,
        levelPace: recentLv.length ? recentLv.reduce((n, l) => n + l.time, 0) / recentLv.length : 0, zones: new Set(mine.map(v => v.id)).size },
      rewards: { have: found(mine.map(v => ({ id: v.id, got: v.got?.filter(([, n]) => !n || !who || n === who.name).map(([w]) => w) }))), old: seen.has('Interlude 1') && !seen.has('Act 5'), been: [...new Set(mine.map(v => v.id))].filter(id => REWARDS.some(x => x.at === id)) },
      campaign: { acts: ACTS.map(a => ({ act: a, reached: seen.has(a) })), endgame: mine.some(v => v.kind === 'map') },
      recentDeaths: myDeaths.slice(-500).reverse().map(d => ({ t: d.t, id: d.visit?.id, area: area(d.visit), level: d.visit ? d.visit.level : null })),
      daily, areas: [...areaBy.values()],
      // XP the levels gained this session are worth. The log only records level-ups, so progress within a level and
      // XP lost on death aren't counted.
      session: cur && { ...cur, places: curPlaces, levelLine, xp: levelLine.length ? (XP[levelLine[levelLine.length - 1][1]] || 0) - (XP[levelLine[0][1]] || 0) : 0, xpLine: levelLine.map(([t, l]) => [t, XP[l] || 0]) },
      sessions: sess.slice(-12).reverse(),
    };
  }
  return { feed, summary, characters };
}
// "2026/12/12 13:46:46 ..." -> seconds (local time)
function time(l) {
  const m = l.match(/^(\d{4})\/(\d\d)\/(\d\d) (\d\d):(\d\d):(\d\d)/);
  return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() / 1000 : 0;
}

module.exports = { XP, createJournal, said, LEVEL_UP, JOINED, heroClass };
