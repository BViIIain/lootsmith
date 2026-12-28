// Currency prices straight from Grinding Gear Games: the official, public Currency Exchange history
// (https://www.pathofexile.com/developer/docs/reference, "Currency Exchange", a public API).
// GGG publishes one digest per finished hour with every market (pair of items) traded in every league:
// how many of each side changed hands. From that we work out what each item trades for, in exalted orbs:
//   - Divine and Chaos rates from their Exalted markets;
//   - every item's price = total value paid for it (converted to exalted) / quantity bought, over the last
//     3 to 24 hours, with odd hours reined in (see prices below).
// Hours are processed once into small per-item totals and cached on this PC; past hours never change.
const fs = require('fs');
const path = require('path');

const URL_BASE = 'https://web.poecdn.com/api/currency-exchange/poe2/';
const UA = 'Lootsmith/1.0 (contact: https://github.com/BViIIain/lootsmith-releases/issues)';
const EX = 'Metadata/Items/Currency/CurrencyAddModToRare', DIV = 'Metadata/Items/Currency/CurrencyModValues', CHAOS = 'Metadata/Items/Currency/CurrencyRerollRare';
const HOUR = 3600, DAY = 86400;
const FILE = () => path.join(process.env.LOOTSMITH_DATA || __dirname, 'cache', 'exchange.json');
const MIN_EX_TRADED = 20; // over 24h; below this a market is too thin to trust, and poe.ninja's price is used instead
const LOOK_BACK_EX = 2000; // tested on a day of real trading: less let single odd hours set prices, more gained little and reacts slower
const FEW_EX = 5000, FEW_QTY = 20; // over 24h; below either, a price rests on few trades: in the same test about 1 in 4 was off by more than double
// Ten of these shards become one orb, their only use, so a shard is never worth more than a tenth of it (game data: stack_size, full_stack_turns_into).
const SHARDS = { 'Transmutation Shard': 'Orb of Transmutation', 'Regal Shard': 'Regal Orb', 'Chance Shard': 'Orb of Chance', "Artificer's Shard": "Artificer's Orb" };

const read = () => { try { return JSON.parse(fs.readFileSync(FILE(), 'utf8')); } catch { return { hours: {} }; } };
// Write to a temporary file, then rename it over the old one: a power cut can't leave a half-written file.
// An antivirus may hold the old file for a moment: then it tries again, for up to a third of a second.
function writeSafe(file, text) {
  const tmp = file + '.' + process.pid + '.tmp'; fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(tmp, text);
  for (let i = 0; ; i++) try { return fs.renameSync(tmp, file); }
    catch (e) { if (i < 6 && ['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50); continue; } try { fs.unlinkSync(tmp); } catch {} throw e; }
}
const write = s => writeSafe(FILE(), JSON.stringify(s));

// One hour's digest -> { rates: {divine, chaos} in ex, items: { name: [exPaid, qty] } } for one league.
function digest(json, league, names) {
  const markets = (json.markets || []).filter(m => m.league === league && m.volume_traded);
  const vol = (a, b) => { const m = markets.find(x => x.market_pair.includes(a) && x.market_pair.includes(b)); return m ? [m.volume_traded[a] || 0, m.volume_traded[b] || 0] : [0, 0]; };
  const [dQty, dEx] = vol(DIV, EX), [cQty, cEx] = vol(CHAOS, EX);
  const rates = { exalted: 1, divine: dQty ? dEx / dQty : null, chaos: cQty ? cEx / cQty : null };
  if (!rates.chaos && rates.divine) { const [c, d] = vol(CHAOS, DIV); if (c) rates.chaos = d * rates.divine / c; }
  const base = { [EX]: 1, [DIV]: rates.divine, [CHAOS]: rates.chaos };
  const items = {};
  for (const m of markets) {
    const [a, b] = m.market_pair;
    for (const [item, pay] of [[a, b], [b, a]]) {
      const rate = base[pay], q = m.volume_traded[item] || 0, paid = m.volume_traded[pay] || 0;
      if (!rate || !q || !paid || item === EX) continue; // priced in exalted, which is worth 1
      if (base[item] && pay !== EX) continue;            // divine/chaos are priced from their Exalted market only
      const name = names[item]; if (!name) continue;
      const t = items[name] || (items[name] = [0, 0]);
      t[0] += paid * rate; t[1] += q;
    }
  }
  return { rates, items };
}

let quietUntil = 0; // GGG asked for a pause: nothing is asked before this
async function fetchHour(ts) {
  if (Date.now() < quietUntil) throw new Error('exchange: waiting, as asked');
  const res = await fetch(URL_BASE + ts, { signal: AbortSignal.timeout(60000), headers: { 'user-agent': UA } });
  if (res.status === 429) { quietUntil = Date.now() + (+res.headers.get('retry-after') || 60) * 1000; throw new Error('exchange: asked to slow down'); }
  if (!res.ok) throw new Error(`exchange: ${res.status}`);
  return res.json();
}

// Fetches any finished hours not yet processed: the last 24 hours (6 on the first run) plus one sample hour
// per day for the previous 6 days (for trend lines). Keeps 7 days.
async function update(league, names, log = () => {}) {
  const s = read(), now = Math.floor(Date.now() / 1000), last = Math.floor(now / HOUR) * HOUR - HOUR; // newest finished hour
  const switched = s.league !== league; if (switched) { s.league = league; s.hours = {}; }
  const want = [];
  const first = !Object.keys(s.hours).length;
  for (let i = 0; i < (first ? 6 : 24); i++) want.push(last - i * HOUR);
  for (let d = 1; d <= 6; d++) want.push(last - d * DAY);
  let got = 0;
  for (const ts of want) {
    if (s.hours[ts]) continue;
    if (got >= 8) break; // catch up a few hours per refresh rather than all at once
    try { const j = await fetchHour(ts); if (j.next_change_id === ts) { if (ts === last) continue; break; } /* not published yet: ask again next time */ s.hours[ts] = digest(j, league, names); got++; } catch (e) { log('  ' + e.message); break; }
    await new Promise(r => setTimeout(r, 400)); // gentle
  }
  for (const ts of Object.keys(s.hours)) if (+ts < now - 7 * DAY - HOUR) delete s.hours[ts];
  if (got || switched) write(s); // switched: the old league's hours must go even when nothing could be fetched
  return { added: got, hours: Object.keys(s.hours).length };
}

// Keeps a price within half to double the middle one of the list: one absurd trade can't set the price of a quiet item.
function reinIn(list) {
  const p = [...list].sort((a, b) => a - b), k = p.length, mid = Math.sqrt(p[(k - 1) >> 1] * p[k >> 1]);
  return x => Math.min(Math.max(x, mid / 2), mid * 2);
}

// Current prices: { name: { ex, vol, few } }. For each item, walk back from the newest hour and stop once enough has traded (at
// least 3 hours with trades and 2000 exalted worth, at most 24 hours): busy items reflect the last few hours, quiet ones look further back.
// vol: exalted worth traded in the last 24 hours. few: true when too few trades back the price.
// Items with under 20 exalted traded in 24 hours are left out (too thin), so their poe.ninja price is used instead.
function prices(now = Date.now() / 1000) {
  const s = read(), hours = Object.entries(s.hours).filter(([ts]) => +ts >= now - DAY - 2 * HOUR).sort((x, y) => y[0] - x[0]);
  if (!hours.length) return null;
  const seen = {};
  for (const [ts, h] of hours) for (const [n, [ex, q]] of Object.entries(h.items)) {
    if (!(ex > 0 && q > 0)) continue;
    const t = seen[n] || (seen[n] = { used: [], paid: 0, day: 0, all: [], done: false });
    if (+ts > hours[0][0] - DAY) { t.day += q; t.all.push(ex / q); }
    if (t.done) continue; // already has enough recent trading
    t.used.push([ex / q, q]); t.paid += ex;
    if (t.used.length >= 3 && t.paid >= LOOK_BACK_EX) t.done = true;
  }
  const out = { 'Exalted Orb': { ex: 1, vol: null, few: false } };
  for (const [n, { used, day, all }] of Object.entries(seen)) {
    const fair = reinIn(used.map(u => u[0]));
    let ex = used.reduce((a, [price, q]) => a + fair(price) * q, 0) / used.reduce((a, [, q]) => a + q, 0);
    // A few absurd hours can't set the price: more than 4 times (or under a quarter of) the day's middle price counts as doubtful.
    const mid = all.sort((a, b) => a - b)[all.length >> 1], odd = all.length >= 6 && (ex > mid * 4 || ex < mid / 4); if (odd) ex = mid;
    const vol = day * ex;
    if (vol >= MIN_EX_TRADED) out[n] = { ex, vol, few: odd || vol < FEW_EX || day < FEW_QTY };
  }
  for (const [n, k] of [['Divine Orb', 'divine'], ['Chaos Orb', 'chaos']]) {
    const v = hours.slice(0, 3).map(([, h]) => h.rates[k]).filter(Boolean);
    if (!out[n] && v.length) out[n] = { ex: v.reduce((x, y) => x + y, 0) / v.length, vol: null, few: true };
  }
  return out;
}

// Price points for trend lines: { name: [[ts, ex], ...] } (oldest first). Hourly for the last day,
// daily before that, so a new league gets lines straight away and they stretch to a week as it ages.
// Lines follow the same rules as the prices: odd hours of quiet items reined in, shards at most a tenth of their orb.
function history(now = Date.now() / 1000) {
  const s = read(), now24 = prices(now) || {}, byDay = {};
  for (const [ts, h] of Object.entries(s.hours)) {
    const day = +ts >= now - DAY - HOUR ? +ts : Math.floor(+ts / DAY) * DAY;
    for (const [n, [ex, q]] of Object.entries(h.items)) { const d = (byDay[n] = byDay[n] || {}); const t = d[day] || (d[day] = [0, 0]); t[0] += ex; t[1] += q; }
  }
  const out = {};
  for (const [n, days] of Object.entries(byDay)) {
    const pts = Object.entries(days).filter(([, [ex, q]]) => q > 0 && ex > 0).map(([d, [ex, q]]) => [+d, ex / q]).sort((a, b) => a[0] - b[0]);
    if (pts.length < 2) continue;
    const fair = now24[n] && !now24[n].few ? x => x : reinIn(pts.map(p => p[1]));
    out[n] = pts.map(([d, x]) => [d, fair(x)]);
  }
  for (const [shard, orb] of Object.entries(SHARDS)) if (out[shard] && out[orb]) {
    const at = new Map(out[orb]);
    out[shard] = out[shard].map(([d, x]) => [d, at.has(d) ? Math.min(x, at.get(d) / 10) : x]);
  }
  return out;
}

module.exports = { writeSafe, digest, update, prices, history, SHARDS, EX, DIV, CHAOS };
