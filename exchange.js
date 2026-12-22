// Currency prices straight from Grinding Gear Games: the official, public Currency Exchange history
// (https://www.pathofexile.com/developer/docs/reference, "Currency Exchange", a public API).
// GGG publishes one digest per finished hour with every market (pair of items) traded in every league:
// how many of each side changed hands. From that we work out what each item trades for, in exalted orbs:
//   - Divine and Chaos rates from their Exalted markets;
//   - every item's price = total value paid for it (converted to exalted) / quantity bought,
//     over the last 24 hours (a volume-weighted average, so a few odd trades don't swing it).
// Hours are processed once into small per-item totals and cached on this PC; past hours never change.
const fs = require('fs');
const path = require('path');

const URL_BASE = 'https://web.poecdn.com/api/currency-exchange/poe2/';
const UA = 'Lootsmith/1.0 (loot filter and price check tool)';
const EX = 'Metadata/Items/Currency/CurrencyAddModToRare', DIV = 'Metadata/Items/Currency/CurrencyModValues', CHAOS = 'Metadata/Items/Currency/CurrencyRerollRare';
const HOUR = 3600, DAY = 86400;
const FILE = () => path.join(process.env.LOOTSMITH_DATA || __dirname, 'cache', 'exchange.json');
const MIN_EX_TRADED = 20; // over 24h; below this a market is too thin to trust, and poe.ninja's price is used instead

const read = () => { try { return JSON.parse(fs.readFileSync(FILE(), 'utf8')); } catch { return { hours: {} }; } };
// Write to a temporary file, then rename it over the old one: a power cut can't leave a half-written file.
function writeSafe(file, text) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', text); fs.renameSync(file + '.tmp', file); }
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

async function fetchHour(ts) {
  const res = await fetch(URL_BASE + ts, { signal: AbortSignal.timeout(60000), headers: { 'user-agent': UA } });
  if (res.status === 429) throw new Error('exchange: asked to slow down');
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
    try { s.hours[ts] = digest(await fetchHour(ts), league, names); got++; } catch (e) { log('  ' + e.message); break; }
    await new Promise(r => setTimeout(r, 400)); // gentle
  }
  for (const ts of Object.keys(s.hours)) if (+ts < now - 7 * DAY - HOUR) delete s.hours[ts];
  if (got || switched) write(s); // switched: the old league's hours must go even when nothing could be fetched
  return { added: got, hours: Object.keys(s.hours).length };
}

// Current prices. For each item, walk back from the newest hour and stop once enough has traded (at least
// 3 hours and 500 exalted worth, at most 24 hours): busy items reflect the last few hours, quiet ones look further back.
// Items with under 20 exalted traded in 24 hours are left out (too thin), so their poe.ninja price is used instead.
function prices(now = Date.now() / 1000) {
  const s = read(), recent = Object.entries(s.hours).filter(([ts]) => +ts >= now - DAY - 2 * HOUR).sort((x, y) => y[0] - x[0]).map(([, h]) => h);
  if (!recent.length) return null;
  const sum = {};
  for (const [i, h] of recent.entries()) for (const [n, [ex, q]] of Object.entries(h.items)) {
    const t = sum[n] || (sum[n] = [0, 0, false]);
    if (t[2]) continue; // already has enough recent trading
    t[0] += ex; t[1] += q;
    if (i >= 2 && t[0] >= 500) t[2] = true;
  }
  const out = { 'Exalted Orb': 1 };
  for (const [n, [ex, q]] of Object.entries(sum)) if (ex >= MIN_EX_TRADED && q > 0) out[n] = ex / q;
  const avg = k => { const v = recent.slice(0, 3).map(h => h.rates[k]).filter(Boolean); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; };
  out['Divine Orb'] = out['Divine Orb'] || avg('divine');
  out['Chaos Orb'] = out['Chaos Orb'] || avg('chaos');
  return out;
}

// Price points for trend lines: { name: [[ts, ex], ...] } (oldest first). Hourly for the last day,
// daily before that, so a new league gets lines straight away and they stretch to a week as it ages.
function history(now = Date.now() / 1000) {
  const s = read(), byDay = {};
  for (const [ts, h] of Object.entries(s.hours)) {
    const day = +ts >= now - DAY - HOUR ? +ts : Math.floor(+ts / DAY) * DAY;
    for (const [n, [ex, q]] of Object.entries(h.items)) { const d = (byDay[n] = byDay[n] || {}); const t = d[day] || (d[day] = [0, 0]); t[0] += ex; t[1] += q; }
  }
  const out = {};
  for (const [n, days] of Object.entries(byDay)) {
    const pts = Object.entries(days).filter(([, [ex, q]]) => q > 0 && ex > 0).map(([d, [ex, q]]) => [+d, ex / q]).sort((a, b) => a[0] - b[0]);
    if (pts.length >= 2) out[n] = pts;
  }
  return out;
}

module.exports = { writeSafe, digest, update, prices, history, EX, DIV, CHAOS };
