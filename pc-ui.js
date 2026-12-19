// Shared price-check view for the Market tab (index.html) and the in-game overlay (overlay.html).
// PC.check(el, body, opts) asks server.js -> official trade API and draws the result into el.
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TOKEN = document.querySelector('meta[name="lootsmith-token"]')?.content;
  const CUR = { exalted: 'Exalted', divine: 'Divine', chaos: 'Chaos', alch: 'Alchemy', regal: 'Regal', annul: 'Annulment', vaal: 'Vaal', mirror: 'Mirror', aug: 'Augmentation', transmute: 'Transmutation', chance: 'Chance', wisdom: 'Wisdom' };
  const ago = t => { const m = Math.round((Date.now() - new Date(t)) / 60000); return m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };

  // ---- which currency prices are shown in (saved; shared by the app and the overlay) ----
  // Rates are exalted orbs per unit, from the live market data. "auto" = Divine above 1 divine, else Exalted.
  const CURRENCIES = { auto: 'Auto', exalted: 'Exalted Orb', divine: 'Divine Orb', chaos: 'Chaos Orb', annul: 'Orb of Annulment' };
  const SHORT = { exalted: 'ex', divine: 'div', chaos: 'chaos', annul: 'annul' };
  let cur = { exalted: { ex: 1 } }, priceIn = localStorage.getItem('lootsmith.priceIn') || 'auto';
  if (!CURRENCIES[priceIn]) priceIn = 'auto';
  function setCurrencies(c) { cur = { exalted: { ex: 1 }, ...c }; }
  function setPriceIn(id) { priceIn = CURRENCIES[id] ? id : 'auto'; localStorage.setItem('lootsmith.priceIn', priceIn); }
  // null when the chosen currency has no rate right now: then no price is shown rather than a wrong one
  function unit(ex) {
    const id = priceIn === 'auto' ? (cur.divine?.ex && ex >= cur.divine.ex ? 'divine' : 'exalted') : priceIn;
    return cur[id]?.ex ? { id, n: ex / cur[id].ex } : null;
  }
  const num = n => n >= 100 ? Math.round(n).toLocaleString() : n >= 10 ? +n.toFixed(1) : n >= 1 ? +n.toFixed(2) : +n.toPrecision(2);
  // A price people actually list at, just under the cheapest: whole numbers from 10 up, one decimal below, in the shown currency
  function listAt(ex) { const u = unit(ex * 0.97); if (!u) return ex; const n = u.n >= 10 ? Math.floor(u.n) : Math.max(0.1, Math.floor(u.n * 10) / 10); return n * cur[u.id].ex; }
  // ex -> "23.3 chaos" (plain text, for tooltips)
  function fmt(ex) { const u = ex == null ? null : unit(ex); return u ? `${num(u.n)} ${SHORT[u.id]}` : '—'; }
  // ex -> "23.3" with the currency's icon
  function html(ex) {
    const u = ex == null ? null : unit(ex); if (!u) return '<span class="cv">—</span>'; const c = cur[u.id];
    return `<span class="cv">${num(u.n)}${c.icon ? `<img src="${esc(c.icon)}" alt="${SHORT[u.id]}" title="${CURRENCIES[u.id]}">` : ' ' + SHORT[u.id]}</span>`;
  }
  // which listings: all sellers / instant buyout only / online in person; how recent (saved, shared like the currency)
  const SELLERS = { available: 'All', securable: 'Instant', online: 'Online' }, LISTED = { '': 'Any time', '1day': '1 day', '3days': '3 days', '1week': '1 week' };
  const pref = k => localStorage.getItem('lootsmith.' + k) || '';
  const RARITY = { Normal: 'n', Magic: 'm', Rare: 'r', Unique: 'u', Gem: 'g', Currency: 'c' };
  // a listing's own price ("5 ex") with its currency picture when known
  const own = (amount, id) => { const c = cur[id]; return `<span class="cv">${num(amount)}${c?.icon ? `<img src="${esc(c.icon)}" alt="${esc(CUR[id] || id)}" title="${esc(CUR[id] || id)}">` : ' ' + esc(CUR[id] || id)}</span>`; };

  document.head.insertAdjacentHTML('beforeend', `<style>
    .pc { --mod:#9a9aff; --line:#ffffff10; display:flex; flex-direction:column; gap:9px; font-size:13.5px; }
    .pc [hidden] { display:none !important; }
    .pc .cv, .cv { display:inline-flex; align-items:center; gap:2px; white-space:nowrap; }
    .pc .cv img, .cv img { width:1.3em; height:1.3em; object-fit:contain; vertical-align:middle; filter:drop-shadow(0 1px 1px #000); }

    /* nameplate: the game's tooltip header, tinted by rarity */
    .pc-plate { --rc:#c8c8c8; position:relative; display:flex; align-items:center; gap:10px; padding:7px 12px; border-radius:9px;
      background:radial-gradient(120% 160% at 50% 0%, color-mix(in srgb, var(--rc) 15%, #1d1a17) 0%, #121014 72%);
      border:1px solid color-mix(in srgb, var(--rc) 42%, #3a332a); box-shadow:inset 0 1px 0 #ffffff14, inset 0 -10px 20px #0006; }
    .pc-plate::before, .pc-plate::after { content:''; position:absolute; top:50%; width:7px; height:7px; transform:translateY(-50%) rotate(45deg);
      background:#0d0b0e; border:1px solid color-mix(in srgb, var(--rc) 60%, #4a4033); }
    .pc-plate::before { left:-4.5px; } .pc-plate::after { right:-4.5px; }
    .pc-plate.m { --rc:#8888ff; } .pc-plate.r { --rc:#ffff77; } .pc-plate.u { --rc:#d27a3c; } .pc-plate.g { --rc:#1ba29b; } .pc-plate.c { --rc:#c9b78a; }
    .pc-art { flex:none; width:38px; height:38px; display:grid; place-items:center; }
    .pc-art img { max-width:38px; max-height:38px; filter:drop-shadow(0 2px 3px #000); }
    .pc-name { flex:1; min-width:0; }
    .pc-name h3 { margin:0; font:700 17px/1.15 var(--display); color:var(--rc); text-shadow:0 1px 2px #000; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .pc-name .base { color:color-mix(in srgb, var(--rc) 45%, var(--ash)); font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .pc-name .base b { color:var(--bone); font-weight:600; } .pc-name .base .bad { color:#e4a07f; }
    .pc-links { display:flex; flex-direction:column; gap:3px; }
    .pc-chip { display:inline-flex; align-items:center; justify-content:center; padding:1px 8px; border-radius:999px; font-size:11px; color:var(--ash); background:#ffffff08; border:1px solid var(--line); text-decoration:none; white-space:nowrap; }
    a.pc-chip:hover { color:var(--gold-hi); border-color:var(--gold); }

    /* value card */
    .pc-val { padding:8px 12px 7px; border-radius:9px; background:linear-gradient(160deg, #24201a, #141216 70%); border:1px solid #4a3f2c; box-shadow:inset 0 1px 0 #ffffff12; transition:opacity .2s; }
    .pc-val.dim { opacity:.45; }
    .pc-val .vt { display:flex; align-items:center; gap:8px; }
    .pc-val .big { font:700 26px/1 var(--display); color:var(--gold-hi); text-shadow:0 2px 6px #000; }
    .pc-val .unit { margin-left:auto; }
    .pc-tagx { display:inline-flex; align-items:center; gap:5px; padding:1px 8px 1px 6px; border-radius:999px; font-size:11.5px; color:var(--bone); background:#00000040; border:1px solid var(--line); white-space:nowrap; }
    .pc-tagx i { width:7px; height:7px; border-radius:50%; background:#e4a07f; box-shadow:0 0 6px #e4a07f; }
    .pc-tagx.high i { background:#8fbf6a; box-shadow:0 0 6px #8fbf6a; } .pc-tagx.medium i { background:var(--gold); box-shadow:0 0 6px var(--gold); }
    .pc-tagx.broad { color:var(--gold-hi); border-color:#c9a86a55; cursor:help; }
    .pc-val .sub { margin-top:5px; color:var(--ash); font-size:12px; display:flex; justify-content:space-between; gap:8px; }
    .pc-val .sub b { color:var(--bone); font-weight:600; }
    .pc-strip { position:relative; height:16px; margin:7px 4px 0; }
    .pc-strip::before { content:''; position:absolute; left:0; right:0; top:50%; height:1px; background:linear-gradient(90deg, #ffffff10, #ffffff26, #ffffff10); }
    .pc-strip .dot { position:absolute; top:50%; width:8px; height:8px; margin:-4px 0 0 -4px; border-radius:50%; background:#c9a86a99; box-shadow:0 0 0 1.5px #14110c; }
    .pc-strip .mk { position:absolute; top:0; bottom:0; width:1.5px; margin-left:-.75px; background:var(--gold-hi); box-shadow:0 0 8px #e6c98d99; }
    .pc-strip .mk::before { content:''; position:absolute; top:-3px; left:-3px; width:6px; height:6px; transform:rotate(45deg); background:var(--gold-hi); }
    .pc-msg { color:var(--ash); font-size:13px; line-height:1.4; }
    .pc-note { margin:0; padding:6px 10px; border-radius:8px; color:var(--bone); font-size:12px; background:#c9a86a14; border:1px solid #c9a86a33; }
    .pc-spark { width:100%; height:40px; display:block; margin-top:6px; }

    /* modifier lines: flat rows, min and max boxes on the right */
    .pc-sec { display:flex; align-items:center; gap:8px; margin:1px 2px -3px; color:var(--gold); font:700 12px var(--display); letter-spacing:.05em; }
    .pc-sec::after { content:''; flex:1; height:1px; background:linear-gradient(90deg, #4a3f2c, transparent); order:1; }
    .pc-sec > :not(span:first-child) { order:2; }
    .pc-sec .hint { font:400 11px var(--text); letter-spacing:0; color:#7d7366; }
    .pc-seg { display:inline-flex; padding:2px; border-radius:999px; background:#0000004d; border:1px solid var(--line); }
    .pc-seg button { border:0; border-radius:999px; padding:1px 9px; font:500 11.5px var(--text); color:var(--ash); background:none; cursor:pointer; }
    .pc-seg button.on { background:linear-gradient(#4a3f2a, #2e2719); color:var(--gold-hi); box-shadow:inset 0 0 0 1px #c9a86a55; }
    .pc-rows { display:flex; flex-direction:column; border-radius:8px; overflow:hidden; background:#00000026; border:1px solid var(--line); }
    .pc-r { position:relative; display:flex; align-items:center; gap:8px; padding:4px 6px 5px 8px; cursor:pointer; user-select:none; color:#8a8297;
      border-left:2px solid transparent; transition:background .12s; }
    .pc-r + .pc-r { border-top:1px solid var(--line); }
    .pc-r:hover { background:#ffffff09; }
    .pc-r.on { color:var(--mod); border-left-color:#9a9aff; background:#9a9aff0c; }
    .pc-r.total.on { color:var(--gold-hi); border-left-color:var(--gold); background:#c9a86a10; }
    .pc-r.na { cursor:default; opacity:.5; }
    .pc-r .tx { flex:1; min-width:0; line-height:1.25; }
    .pc-r .tg { flex:none; min-width:24px; padding:0 4px; text-align:center; font:700 10.5px/16px var(--text); border-radius:4px; color:#0f0d10; background:#5d5866; }
    .pc-r .tg.P { background:#d08770; } .pc-r .tg.S { background:#86a9cf; } .pc-r .tg.t1 { box-shadow:0 0 0 1.5px var(--gold-hi); } .pc-r .tg.x { background:#ffffff12; color:var(--ash); }
    .pc-r .roll { position:absolute; left:42px; right:110px; bottom:1px; height:2px; border-radius:2px; background:#ffffff08; overflow:hidden; }
    .pc-r .roll b { display:block; height:100%; background:linear-gradient(90deg, #5a4a2c, var(--gold-hi)); }
    .pc-rg { flex:none; display:flex; border-radius:6px; overflow:hidden; box-shadow:inset 0 0 0 1px #ffffff14; }
    .pc-bx { width:46px; margin:0; padding:2px 0; border:0; border-radius:0; outline:0; text-align:center; font:inherit; font-size:12px; font-variant-numeric:tabular-nums; color:var(--bone); background:#0000004d; cursor:text; }
    .pc-bx + .pc-bx { border-left:1px solid #ffffff14; }
    .pc-bx::placeholder { color:#5d5764; font-size:11px; }
    .pc-bx:hover { background:#ffffff0d; }
    .pc-bx:focus { color:#fff; background:#c9a86a26; box-shadow:inset 0 0 0 1px var(--gold); }
    .pc-r:not(.on) .pc-bx { color:#5d5764; }
    .pc-bx.set { color:var(--gold-hi); }
    .pc-flags { display:flex; flex-wrap:wrap; gap:5px; }
    .pc-flags .pc-r { padding:2px 3px 2px 10px; border-radius:999px; border:1px solid var(--line); border-left-width:1px; background:#ffffff05; }
    .pc-flags .pc-r + .pc-r { border-top:1px solid var(--line); }
    .pc-flags .pc-r.on { border-color:#c9a86a55; }
    .pc-flags .pc-r .tx { font-size:12.5px; } .pc-flags .pc-rg { border-radius:999px; } .pc-flags .pc-bx { width:40px; }
    .pc-flags .pc-r:not(:has(.pc-rg)) { padding-right:10px; }
    /* item lines: levels side by side on top, then the item's own numbers (DPS, defences) */
    .pc-pair { display:grid; grid-template-columns:1fr 1fr; }
    .pc-pair .pc-r + .pc-r { border-top:0; border-left:1px solid var(--line); }
    .pc-pair + .pc-r { border-top:1px solid var(--line); }
    .pc-r .pv { margin-left:4px; font-weight:700; color:var(--bone); font-variant-numeric:tabular-nums; }
    .pc-r .pv.aug { color:var(--mod); }
    .pc-r.on .pv { color:var(--gold-hi); } .pc-r.on .pv.aug { color:#b4b4ff; }
    .pc-lf { display:flex; flex-wrap:wrap; align-items:center; gap:6px 10px; color:var(--ash); font-size:11.5px; }
    .pc-lf .pc-seg button { padding:1px 8px; }
    /* waystone: its bonuses, and its modifiers with the ones you avoid marked */
    .pc-way { display:flex; flex-direction:column; gap:6px; padding:8px 10px; border-radius:9px; border:1px solid var(--line); background:#ffffff05; }
    .pc-way.bad { border-color:#d2503c99; background:#d2503c12; }
    .pc-way .wh { display:flex; align-items:center; gap:7px; font:700 13px var(--display); letter-spacing:.03em; color:#8fbf6a; }
    .pc-way.bad .wh { color:#ff8a70; }
    .pc-way .wb { display:flex; flex-wrap:wrap; gap:4px; }
    .pc-way .wb span { padding:1px 8px; border-radius:999px; font-size:11.5px; color:var(--ash); background:#00000040; border:1px solid var(--line); }
    .pc-way .wb b { color:var(--bone); font-weight:600; }
    .pc-wm { display:flex; align-items:center; gap:8px; font-size:13px; color:var(--mod); }
    .pc-wm.bad { color:#ff8a70; font-weight:600; }
    .pc-wm button { flex:none; width:22px; height:20px; padding:0; border-radius:5px; font-size:12px; line-height:1; cursor:pointer; color:#5d5764; background:#ffffff08; border:1px solid var(--line); }
    .pc-wm button:hover { color:var(--bone); border-color:#d2503c99; }
    .pc-wm.bad button { color:#fff; background:#c2412e; border-color:#e06a55; }
    .pc-way .wn { color:#7d7366; font-size:11px; }
    .pc-more { align-self:flex-start; background:none; border:0; padding:1px 4px; color:var(--ash); font-size:12px; cursor:pointer; }
    .pc-more:hover { color:var(--gold-hi); }

    /* actions */
    .pc-act { display:flex; gap:10px; align-items:center; }
    button.pc-go { border-radius:8px; padding:5px 20px; font:700 14px var(--display); letter-spacing:.04em; color:#1a140b; cursor:pointer;
      background:linear-gradient(#f0d9a3, #c9a86a 55%, #a8864a); border:1px solid #f3dfae; box-shadow:0 2px 10px #c9a86a33, inset 0 1px 0 #fff8; }
    button.pc-go:hover { filter:brightness(1.08); }
    .pc-act .ck { display:inline-flex; align-items:center; gap:5px; color:var(--ash); font-size:12px; }
    .pc-act a { margin-left:auto; color:var(--gold); font-size:12px; white-space:nowrap; }

    /* listings */
    .pc-list { display:flex; flex-direction:column; border-radius:8px; border:1px solid var(--line); background:#00000026; }
    .pc-l { position:relative; display:grid; grid-template-columns:24px 76px 50px 1fr auto; align-items:center; gap:8px; padding:3px 8px; }
    .pc-l + .pc-l { border-top:1px solid var(--line); }
    .pc-l:hover { background:#ffffff0a; }
    .pc-l.hd { padding:3px 8px 2px; font-size:10.5px; color:#7d7366; } .pc-l.hd:hover { background:none; } .pc-l.hd span:nth-child(3) { text-align:right; }
    .pc-l .ic { width:24px; height:24px; object-fit:contain; }
    .pc-l .pr { font-weight:700; color:var(--gold-hi); font-variant-numeric:tabular-nums; }
    .pc-l .st { font-size:12px; color:var(--bone); font-variant-numeric:tabular-nums; text-align:right; white-space:nowrap; }
    .pc-l .st small { display:block; margin-top:-1px; font-size:10px; color:#7d7366; }
    .pc-l .st.up { color:#a9cf8a; } .pc-l .st.down { color:#e4a07f; }
    .pc-l .who { min-width:0; font-size:12px; color:var(--ash); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .pc-l .who i { display:inline-block; width:7px; height:7px; border-radius:50%; margin-right:5px; background:#55505c; vertical-align:1px; }
    .pc-l .who i.online { background:#8fbf6a; } .pc-l .who i.afk { background:var(--gold); } .pc-l .who i.instant { background:#86a9cf; border-radius:2px; }
    .pc-l .end { display:flex; align-items:center; gap:6px; font-size:11.5px; color:var(--ash); white-space:nowrap; }
    .pc-l .end button { border-radius:6px; padding:1px 7px; font-size:11.5px; }
    .pc-peek { display:none; position:absolute; z-index:5; left:6px; right:6px; bottom:calc(100% + 3px); padding:8px 11px; border-radius:9px; background:#0c0b0ef7; border:1px solid #4a3f2c; box-shadow:0 10px 30px #000c; pointer-events:none; }
    .pc-l:hover .pc-peek { display:block; }
    .pc-peek b { display:block; margin-bottom:3px; color:#ffff77; font:700 13px var(--display); }
    .pc-peek div { color:var(--mod); font-size:12.5px; line-height:1.35; }
  </style>`);

  async function post(body) {
    const r = await fetch('/api/price', { method: 'POST', headers: { 'x-lootsmith-token': TOKEN, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Lootsmith is not running. Start it with Launch.bat.'); return j;
  }

  async function check(el, body, opts = {}) {
    if (!TOKEN) { el.innerHTML = '<p class="pc-msg">Price checks need Lootsmith running. Start it with Launch.bat.</p>'; return; }
    // Only a new search of the item already shown keeps its panel; a different item never shows the last one's result.
    const key = body.text || body.name + '|' + body.type, seq = el._pcSeq = (el._pcSeq || 0) + 1;
    const old = el._pcItem === key && el.querySelector('.pc-val');
    el._pcItem = key;
    if (old) { old.classList.add('dim'); } else el.innerHTML = `<div class="pc"><p class="pc-msg">Asking the trade site…</p></div>`;
    body = { status: pref('status') || undefined, listed: pref('listed') || undefined, ...body };
    try { const r = await post(body); if (seq === el._pcSeq) draw(el, r, body, opts); }
    catch (e) {
      if (seq !== el._pcSeq) return; // a newer check has taken over the panel
      // a panel is already showing: keep it (and your choices), put the error in its note
      const note = old && el.querySelector('[data-dirty]');
      if (note) { old.classList.remove('dim'); note.textContent = e.message; note.hidden = false; }
      else el.innerHTML = `<div class="pc"><p class="pc-note">${esc(e.message)}</p></div>`;
    }
  }

  // Every listed price as a dot on one line, with the estimate marked: where the price sits at a glance.
  function strip(listings, est) {
    const v = listings.map(l => l.ex).filter(x => x != null);
    if (v.length < 2 || Math.max(...v) === Math.min(...v)) return '';
    const lo = Math.min(...v), hi = Math.max(...v), x = p => (2 + (p - lo) / (hi - lo) * 96).toFixed(1) + '%';
    return `<div class="pc-strip" aria-hidden="true">${est ? `<span class="mk" style="left:${x(est.typical)}" title="Estimate ${esc(fmt(est.typical))}"></span>` : ''}${v.map(p => `<span class="dot" style="left:${x(p)}" title="${esc(fmt(p))}"></span>`).join('')}</div>`;
  }
  // 7-day trend for items priced on the Currency Exchange
  async function trend(el, name) {
    try {
      const h = (await (await fetch('/api/history', { headers: { 'x-lootsmith-token': TOKEN } })).json())[name];
      const pts = (h || []).filter(p => p[1] != null); if (pts.length < 3) return;
      const t0 = pts[0][0], t1 = pts[pts.length - 1][0], lo = Math.min(...pts.map(p => p[1])), hi = Math.max(...pts.map(p => p[1]));
      const X = t => 4 + (t - t0) / Math.max(1, t1 - t0) * 292, Y = v => hi > lo ? 40 - (v - lo) / (hi - lo) * 34 : 23;
      const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join(' ');
      const up = pts[pts.length - 1][1] >= pts[0][1];
      el.innerHTML = `<svg class="pc-spark" viewBox="0 0 300 46" preserveAspectRatio="none" aria-label="Price over the last days"><path d="${d} L296 46 L4 46Z" fill="${up ? '#8fbf6a' : '#e4a07f'}" fill-opacity=".12"/><path d="${d}" fill="none" stroke="${up ? '#8fbf6a' : '#e4a07f'}" stroke-width="1.8" vector-effect="non-scaling-stroke"/></svg>
        <div class="sub"><span>${new Date(t0 * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span><span>low ${html(lo)} · high ${html(hi)}</span><span>now</span></div>`;
    } catch {}
  }

  // The panel. An estimate straight away (one quick search); modifier lines you switch on or off with a click and
  // whose minimum the mouse wheel changes; Search runs it again with your choices and shows the listings.
  // Mouse only on purpose: the in-game panel never takes the keyboard from the game.
  // Waystone modifiers you'd rather not run, kept with the app's other choices. New players start with five that hurt
  // nearly every build; a click marks or clears any modifier.
  const wayKey = t => String(t).replace(/[+-]?\d+(?:\.\d+)?/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();
  const AVOID_START = ['#% maximum player resistances', 'players have #% less recovery rate of life and energy shield', 'monsters fire # additional projectiles',
    'players are periodically cursed with temporal chains', 'monster damage penetrates #% elemental resistances'];
  const avoided = () => { try { const a = JSON.parse(localStorage.getItem('lootsmith.avoid')); if (Array.isArray(a)) return new Set(a); } catch {} return new Set(AVOID_START); };
  const BONUS = /more (rarity|waystones|pack size|magic and rare)|increased (waystones|number of rare)|additional modifier|more chance of monster modifiers|more effectiveness/i;
  function wayBlock(it) {
    const av = avoided(), mods = it.mods.filter(m => m.type !== 'item' && !m.pseudo), bad = mods.filter(m => av.has(wayKey(m.text)));
    return `<div class="pc-way${bad.length ? ' bad' : ''}" data-way>
      <div class="wh">${bad.length ? `⚠ ${bad.length} modifier${bad.length > 1 ? 's' : ''} you avoid` : mods.length ? '✓ Nothing you avoid' : 'No modifiers'}</div>
      ${it.area?.length ? `<div class="wb">${it.area.map(([k, v]) => `<span>${esc(k)} <b>${esc(v)}</b></span>`).join('')}</div>` : ''}
      ${mods.map(m => { const k = wayKey(m.text), on = av.has(k), bonus = BONUS.test(m.text);
        return `<div class="pc-wm${on ? ' bad' : ''}">${bonus ? '<span style="width:22px"></span>' : `<button data-avoid="${esc(k)}" aria-pressed="${on}" title="${on ? 'You avoid this one. Click to stop warning about it' : 'Warn me about this modifier'}">⚠</button>`}<span>${esc(m.text)}</span></div>`; }).join('')}
      ${mods.some(m => !BONUS.test(m.text)) ? '<div class="wn">Click ⚠ to mark a modifier you avoid. Lootsmith warns you whenever a waystone has one.</div>' : ''}
    </div>`;
  }
  function draw(el, r, body, opts) {
    const it = r.item, rareish = ['Rare', 'Magic'].includes(it.rarity) && it.cls && !it.area;
    const on = new Set(body.picked || r.picked || []), mins = { ...(body.mins || {}) }, maxes = { ...(body.maxes || {}) };
    let broad = !!r.broad, showHidden = false, dirty = !!opts.dirty;
    const est = r.estimate, REL = { high: 'High', medium: 'Medium', low: 'Low' };
    const way = !!it.area, rows = it.mods.map((m, i) => ({ m, i })), mainRows = rows.filter(x => x.m.type !== 'item' && !way), tileRows = rows.filter(x => x.m.tile), itemRows = rows.filter(x => x.m.type === 'item' && !x.m.tile);
    let status = body.status || 'available', listed = body.listed || '', sameBase = !!body.sameBase;
    const levels = tileRows.filter(x => /^(type\.ilvl|req\.lvl)$/.test(x.m.id)), stats = tileRows.filter(x => !levels.includes(x));
    const hiddenCount = mainRows.filter(x => x.m.hidden).length;
    const val = (o, i, d) => Number.isFinite(o[i]) ? o[i] : d;
    const nice = v => v == null ? '' : String(+(+v).toFixed(1));
    const tag = m => m.affix ? `<span class="tg ${m.affix}${m.tier === 1 ? ' t1' : ''}" title="${m.affix === 'P' ? 'Prefix' : 'Suffix'}, tier ${m.tier ?? '?'} (tier 1 is the best)">${m.affix}${m.tier ?? ''}</span>`
      : m.pseudo ? '<span class="tg x" title="A total of several lines">Σ</span>' : `<span class="tg x" title="${esc(m.type)}">${esc((m.type || '?')[0].toUpperCase())}</span>`;
    // min and max boxes: scroll to change, right-click to reset (min) or clear (max)
    const boxes = x => { const m = x.m; if (!m.id || (m.min == null && !m.atMost)) return '';
      const lo = val(mins, x.i, m.min), hi = val(maxes, x.i, m.max);
      const box = (b, v, set, tip) => `<input class="pc-bx${set ? ' set' : ''}" data-b="${b}" value="${v == null ? '' : nice(v)}" placeholder="${b}" inputmode="decimal" maxlength="8" spellcheck="false" title="${tip}">`;
      return `<span class="pc-rg">${box('min', lo, Number.isFinite(mins[x.i]), 'Minimum. Click to type, scroll to change, right-click to reset')}${m.exact && m.type === 'item' ? '' : box('max', hi, Number.isFinite(maxes[x.i]), 'Maximum. Click to type, scroll to change, right-click to clear')}</span>`; };
    const row = x => { const m = x.m; return `<div class="pc-r${on.has(x.i) ? ' on' : ''}${m.id ? '' : ' na'}${m.pseudo || m.prop ? ' total' : ''}" data-i="${x.i}"${m.id ? '' : ' title="The trade site has no search for this line"'}${m.hidden && !showHidden ? ' hidden' : ''}>
        ${m.type === 'item' ? '' : tag(m)}<span class="tx">${m.short ? `${esc(m.short)}<b class="pv${m.aug ? ' aug' : ''}"${m.aug ? ' title="Raised by a modifier"' : ''}>${esc(m.shown)}</b>` : esc(m.text)}</span>${boxes(x)}
        ${m.roll != null ? `<span class="roll" title="Roll: ${Math.round(m.roll * 100)}% of its range"><b style="width:${Math.max(4, Math.round(m.roll * 100))}%"></b></span>` : ''}</div>`; };
    // each listing shows the number that matters for this kind of item: DPS, its main defence, else item level
    const main = (it.mods.find(m => m.tile && /^equipment\.(dps|ar|ev|es)$/.test(m.id)) || {}), mk = main.id?.split('.')[1];
    const MK = { dps: 'DPS', ar: 'AR', ev: 'EV', es: 'ES' };
    const stat = l => { const v = mk ? l.stats?.[mk] : l.ilvl, mine = mk ? main.value : it.ilvl;
      const cls = v == null || mine == null ? '' : v > mine * 1.05 ? ' up' : v < mine * 0.95 ? ' down' : '';
      return `<span class="st${cls}" title="${mk ? MK[mk] : 'Item level'}${l.stats?.req ? ', requires level ' + l.stats.req : ''}">${v == null ? '—' : esc(mk ? Math.round(v) : v)}<small>${mk ? MK[mk] : 'ilvl'}${l.stats?.req ? ' · lv ' + l.stats.req : ''}</small></span>`; };
    // one line per listing: equal prices can hide very different items (the DPS column shows the better buy)
    const listing = l => { const person = l.whisper ? l : null; return `<div class="pc-l">
        ${l.icon ? `<img class="ic" src="${esc(l.icon)}" alt="">` : '<span></span>'}
        <span class="pr">${own(l.amount, l.currency)}</span>${stat(l)}
        <span class="who"><i class="${l.instant ? 'instant' : esc(l.online)}" title="${l.instant ? 'Instant buyout' : l.online === 'offline' ? 'In person, seller offline' : 'In person, seller online'}"></i>${l.instant ? 'Instant buyout' : esc(l.seller)}</span>
        <span class="end">${l.indexed ? ago(l.indexed) : ''}${person ? `<button data-whisper="${esc(person.whisper)}" title="Copy the trade message for ${esc(person.seller)}">Whisper</button>` : ''}</span>
        ${l.mods?.length ? `<div class="pc-peek"><b>${esc(l.name)}</b>${l.mods.map(m => `<div>${esc(m)}</div>`).join('')}</div>` : ''}</div>`; };
    const tiled = id => tileRows.some(x => x.m.id === id);
    const facts = [it.name ? esc(it.base) : '', it.ilvl && !tiled('type.ilvl') && `ilvl <b>${it.ilvl}</b>`, it.req && !tiled('req.lvl') && `req <b>${it.req}</b>`, it.quality && `q <b>${it.quality}%</b>`, it.stack > 1 && `stack <b>${it.stack}</b>`, it.corrupted && '<span class="bad">Corrupted</span>'].filter(Boolean);
    const wikiName = it.rarity === 'Unique' && it.name ? it.name : it.base;
    const unitBtn = `<span class="unit pc-seg">${['auto', 'exalted', 'divine', 'chaos'].map(id => `<button data-unit="${id}" class="${PC.priceIn === id ? 'on' : ''}" title="Show prices in ${CURRENCIES[id]}">${id === 'auto' ? 'Auto' : SHORT[id]}</button>`).join('')}</span>`;
    el.innerHTML = `<div class="pc">
      <div class="pc-plate ${RARITY[it.rarity] || (r.market ? 'c' : 'n')}">
        ${r.icon ? `<span class="pc-art"><img src="${esc(r.icon)}" alt=""></span>` : ''}
        <div class="pc-name"><h3 title="${esc(it.name || it.base)}">${esc(it.name || it.base)}</h3>${facts.length ? `<div class="base">${facts.join(' · ')}</div>` : ''}</div>
        <div class="pc-links"><a class="pc-chip" href="https://www.poe2wiki.net/wiki/${encodeURIComponent(wikiName.replace(/ /g, '_'))}" data-ext>Wiki</a><a class="pc-chip" href="https://poe2db.tw/us/${encodeURIComponent(wikiName.replace(/ /g, '_'))}" data-ext>poe2db</a></div>
      </div>
      <div class="pc-val${dirty ? ' dim' : ''}" data-est>
        ${r.market ? `<div class="vt"><span class="big">${html(est.typical)}</span><span class="pc-tagx high"><i></i>Exchange</span>${unitBtn}</div>
          <div class="sub"><span>each, on the Currency Exchange</span>${r.stackValue ? `<span>your ${r.stack}: <b>${html(r.stackValue)}</b></span>` : ''}</div><div data-trend></div>`
        : est ? `<div class="vt"><span class="big">${html(est.typical)}</span><span class="pc-tagx ${est.reliability}" title="Reliability: how much there is to go on, and how closely the cheapest prices agree"><i></i>${REL[est.reliability]}</span>${r.autoBroad ? '<span class="pc-tagx broad" title="No close matches, so this used Broad: rolls at least 80% as good as yours, and one modifier may be missing">Broad</span>' : ''}${unitBtn}</div>
          ${strip(r.listings, est)}
          <div class="sub"><span>${est.high > est.low ? `${html(est.low)} – ${html(est.high)}` : 'all at ' + html(est.low)}</span><span><b>${r.total >= 10000 ? '10,000+' : r.total.toLocaleString()}</b> listed${r.cached ? ' · < 5 min ago' : ''}</span></div>
          ${est.reliability !== 'low' ? `<div class="sub sell" title="Just under the cheapest matching listings, so yours is among the first a buyer sees"><span>To sell fast, list at about <b>${html(listAt(est.low))}</b></span></div>` : ''}`
        : `<div class="pc-msg">${r.total ? 'Listings found, but their prices could not be converted.' : 'Nobody is selling a match right now.'} ${on.size ? 'Switch some lines off or choose Broad, then Search.' : ''}</div>`}
      </div>
      ${way ? wayBlock(it) : ''}
      ${(tileRows.length || rareish) && !r.market ? `<div class="pc-sec"><span>Item</span>${rareish ? `<span class="pc-seg" title="Compare with every item of this kind, or only with this base type">
          <button data-base="0" class="${sameBase ? '' : 'on'}">All ${esc(it.cls)}</button><button data-base="1" class="${sameBase ? 'on' : ''}">${esc(it.base)} only</button></span>` : ''}</div>
        ${tileRows.length ? `<div class="pc-rows">${levels.length ? `<div class="pc-pair">${levels.map(row).join('')}</div>` : ''}${stats.map(row).join('')}</div>` : ''}` : ''}
      ${mainRows.length && !r.market ? `
        <div class="pc-sec"><span>Modifiers</span><span class="seg pc-seg"><button data-mode="close" class="${broad ? '' : 'on'}" title="Rolls at least 90% as good as yours">Close</button><button data-mode="broad" class="${broad ? 'on' : ''}" title="Rolls at least 80% as good as yours, and one of your modifiers may be missing">Broad</button></span></div>
        <div class="pc-rows">${mainRows.map(row).join('')}</div>
        ${hiddenCount ? `<button class="pc-more" data-more>▾ Show ${hiddenCount} hidden line${hiddenCount > 1 ? 's' : ''}</button>` : ''}
        ${itemRows.length ? `<div class="pc-flags">${itemRows.map(row).join('')}</div>` : ''}` : ''}
      ${way && itemRows.length && !r.market ? `<div class="pc-flags">${itemRows.map(row).join('')}</div>` : ''}
      <p class="pc-note" data-dirty ${dirty ? '' : 'hidden'}>Changed. Press Search for an updated price.</p>
      <div class="pc-act">${r.market ? '' : '<button class="pc-go" data-go>Search</button>'}
        <a href="${esc(r.url)}" data-ext>Trade site ↗</a></div>
      ${r.market ? '' : `<div class="pc-lf"><span>Sellers</span><span class="pc-seg">${Object.entries(SELLERS).map(([k, t]) => `<button data-status="${k}" class="${status === k ? 'on' : ''}">${t}</button>`).join('')}</span>
        <span>Listed</span><span class="pc-seg">${Object.entries(LISTED).map(([k, t]) => `<button data-listed="${k}" class="${listed === k ? 'on' : ''}">${t}</button>`).join('')}</span></div>`}
      ${r.listings.length ? `<div class="pc-list" data-list ${opts.showListings ? '' : 'hidden'}><div class="pc-l hd"><span></span><span>Price</span><span>${mk ? MK[mk] : 'ilvl'}</span><span>Seller</span><span>Listed</span></div>${r.listings.map(listing).join('')}</div>` : ''}
    </div>`;
    const $ = s => el.querySelector(s);
    if (r.market) trend($('[data-trend]'), it.name || it.base);
    const changed = () => { dirty = true; $('[data-est]').classList.add('dim'); const n = $('[data-dirty]'); n.textContent = 'Changed. Press Search for an updated price.'; n.hidden = false; };
    const turnOn = (rw, i) => { if (!on.has(i)) { on.add(i); rw.classList.add('on'); } };
    el.querySelectorAll('[data-i]').forEach(rw => {
      const i = +rw.dataset.i, m = it.mods[i]; if (!m.id) return;
      rw.addEventListener('click', e => { if (e.target.closest('[data-b]')) return; on.has(i) ? on.delete(i) : on.add(i); rw.classList.toggle('on', on.has(i)); changed(); });
      rw.querySelectorAll('[data-b]').forEach(bx => {
        const isMin = bx.dataset.b === 'min', store = isMin ? mins : maxes;
        const show = () => { const v = val(store, i, isMin ? m.min : m.max); bx.value = v == null ? '' : nice(v); bx.classList.toggle('set', Number.isFinite(store[i])); };
        bx.addEventListener('wheel', e => {
          e.preventDefault();
          const cur = val(store, i, isMin ? (m.min ?? m.value) : (m.max ?? m.value ?? m.min)), step = Math.abs(m.value ?? cur) >= 100 ? 5 : Number.isInteger(+cur) ? 1 : 0.1;
          store[i] = Math.round((+cur + (e.deltaY < 0 ? step : -step)) * 10) / 10;
          turnOn(rw, i); show(); changed(); // changing a value switches the line on, like Exiled Exchange
        }, { passive: false });
        bx.addEventListener('contextmenu', e => { e.preventDefault(); delete store[i]; show(); changed(); });
        // In game the panel can't take the keyboard until asked (it would keep it from the game): ask, then focus.
        bx.addEventListener('mousedown', e => {
          if (document.activeElement === bx || e.button !== 0) return;
          e.preventDefault();
          Promise.resolve(window.lootsmith?.typing?.(true)).then(() => { bx.focus(); bx.select(); });
        });
        let cancel = false;
        bx.addEventListener('keydown', e => {
          e.stopPropagation(); // Esc here cancels the edit, it doesn't close the panel
          if (e.key === 'Enter') bx.blur();
          if (e.key === 'Escape') { cancel = true; bx.blur(); }
        });
        bx.addEventListener('blur', () => {
          const t = bx.value.trim().replace(',', '.'), v = Number(t);
          if (!cancel && t === '' && Number.isFinite(store[i])) { delete store[i]; changed(); }
          else if (!cancel && t !== '' && Number.isFinite(v) && v !== val(store, i, isMin ? m.min : m.max)) { store[i] = v; turnOn(rw, i); changed(); }
          cancel = false; show();
          window.lootsmith?.typing?.(false);
        });
      });
    });
    el.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { broad = b.dataset.mode === 'broad'; el.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('on', x === b)); changed(); }));
    el.querySelectorAll('[data-unit]').forEach(b => b.addEventListener('click', () => { setPriceIn(b.dataset.unit); draw(el, { ...r, broad }, { ...body, picked: [...on], mins, maxes, status, listed, sameBase }, { ...opts, showListings: !$('[data-list]')?.hidden, dirty }); }));
    $('[data-more]')?.addEventListener('click', e => { showHidden = !showHidden; el.querySelectorAll('.pc-r').forEach(rw => { if (it.mods[+rw.dataset.i]?.hidden) rw.hidden = !showHidden; }); e.target.textContent = showHidden ? '▴ Hide them again' : `▾ Show ${hiddenCount} hidden line${hiddenCount > 1 ? 's' : ''}`; });
    el.querySelectorAll('[data-base]').forEach(b => b.addEventListener('click', () => { sameBase = b.dataset.base === '1'; el.querySelectorAll('[data-base]').forEach(x => x.classList.toggle('on', x === b)); changed(); }));
    const seg = (attr, set) => el.querySelectorAll(`[data-${attr}]`).forEach(b => b.addEventListener('click', () => {
      set(b.dataset[attr]); localStorage.setItem('lootsmith.' + attr, b.dataset[attr]);
      el.querySelectorAll(`[data-${attr}]`).forEach(x => x.classList.toggle('on', x === b)); changed();
    }));
    seg('status', v => { status = v; }); seg('listed', v => { listed = v; });
    $('[data-go]')?.addEventListener('click', () => {
      if (!dirty) { const t = $('[data-list]'); if (t) t.hidden = false; else check(el, body, { ...opts, showListings: true }); return; }
      check(el, { ...body, picked: [...on], mins, maxes, broad, status, listed, sameBase }, { ...opts, showListings: true });
    });
    // marking a waystone modifier only redraws this block: no new search
    const wireWay = () => el.querySelectorAll('[data-avoid]').forEach(b => b.addEventListener('click', () => {
      const av = avoided(), k = b.dataset.avoid; av.has(k) ? av.delete(k) : av.add(k);
      localStorage.setItem('lootsmith.avoid', JSON.stringify([...av]));
      $('[data-way]').outerHTML = wayBlock(it); wireWay();
    }));
    wireWay();
    el.querySelectorAll('[data-whisper]').forEach(b => b.addEventListener('click', () => {
      const t = b.dataset.whisper; (window.lootsmith?.copy ? Promise.resolve(window.lootsmith.copy(t)) : navigator.clipboard.writeText(t)).then(() => { b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Whisper'; }, 1500); });
    }));
    el.querySelectorAll('[data-ext]').forEach(a => a.addEventListener('click', e => { if (opts.open) { e.preventDefault(); opts.open(a.href); } }));
  }

  window.PC = { check, fmt, html, esc, CURRENCIES, setCurrencies, setPriceIn, get priceIn() { return priceIn; } };
})();
