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
  // A price people actually list at, just under the cheapest: whole numbers from 10 up, one decimal below, two digits under 0.1, in the shown currency
  function listAt(ex) { const u = unit(ex * 0.97); if (!u || !(u.n > 0)) return ex; const p = u.n >= 10 ? 1 : u.n >= 0.1 ? 10 : 10 ** (1 - Math.floor(Math.log10(u.n))); return Math.floor(u.n * p) / p * cur[u.id].ex; }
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
    /* real photographs (CC0: Poly Haven), toned in: dark veined stone */
    :root { --pc-rock:url(data:image/webp;base64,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); }
    .pc { --mod:#9a9aff; --line:#ffffff10; --g-hi:#f6e2a8; --g:#c29a55; --g-lo:#5e4422; --ink:#2b1c0c;
      --br-tl:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 14 14'%3E%3Cg transform=''%3E%3Cpath d='M1 13V4Q1 1 4 1h9' fill='none' stroke='%23e2c07a' stroke-width='1.6'/%3E%3Cpath d='M1 1.2l2.2 2.2' stroke='%23e2c07a'/%3E%3C/g%3E%3C/svg%3E"); --br-tr:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 14 14'%3E%3Cg transform='translate(14 0) scale(-1 1)'%3E%3Cpath d='M1 13V4Q1 1 4 1h9' fill='none' stroke='%23e2c07a' stroke-width='1.6'/%3E%3Cpath d='M1 1.2l2.2 2.2' stroke='%23e2c07a'/%3E%3C/g%3E%3C/svg%3E");
      --br-bl:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 14 14'%3E%3Cg transform='translate(0 14) scale(1 -1)'%3E%3Cpath d='M1 13V4Q1 1 4 1h9' fill='none' stroke='%23e2c07a' stroke-width='1.6'/%3E%3Cpath d='M1 1.2l2.2 2.2' stroke='%23e2c07a'/%3E%3C/g%3E%3C/svg%3E"); --br-br:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 14 14'%3E%3Cg transform='translate(14 14) scale(-1 -1)'%3E%3Cpath d='M1 13V4Q1 1 4 1h9' fill='none' stroke='%23e2c07a' stroke-width='1.6'/%3E%3Cpath d='M1 1.2l2.2 2.2' stroke='%23e2c07a'/%3E%3C/g%3E%3C/svg%3E"); display:flex; flex-direction:column; gap:7px; font-size:13.5px; }
    .pc [hidden] { display:none !important; }
    .pc .cv, .cv { display:inline-flex; align-items:center; gap:2px; white-space:nowrap; }
    .pc .cv img, .cv img { width:1.3em; height:1.3em; object-fit:contain; vertical-align:middle; filter:drop-shadow(0 1px 1px #000); }

    /* nameplate: an aged parchment scroll on gilded rollers, the name in ink tinted by rarity, embers glowing behind */
    .pc-plate { --rc:#c8c8c8; position:relative; display:flex; align-items:center; gap:10px; margin:2px 3px 0; padding:6px 12px 6px 16px; border:1px solid #8a6a36; border-radius:2px;
      background:radial-gradient(120% 150% at 50% 0%, color-mix(in srgb, var(--rc) 13%, #1d1610e0), #0b0907f0 75%), var(--pc-rock) center / 300px;
      box-shadow:0 0 0 1px #000, 0 0 0 3px #1a140d, 0 0 0 4px #c29a5566, inset 0 1px 0 #ffffff14, inset 0 0 18px #000c, 0 -6px 16px #e0832f2e; }
    .pc-plate::after { content:''; position:absolute; left:16px; right:16px; bottom:-1px; height:1px; background:linear-gradient(90deg, transparent, var(--rc), transparent); opacity:.7; }
    .pc-plate .pc-gem { position:absolute; z-index:3; left:-5.5px; top:50%; z-index:1; width:8px; height:8px; margin-top:-4px; transform:rotate(45deg);
      background:radial-gradient(circle at 35% 35%, #fff 0, var(--rc) 45%, color-mix(in srgb, var(--rc) 50%, #000) 100%); box-shadow:0 0 0 1.5px #0d0804, 0 0 7px var(--rc); }
    .pc-plate.m { --rc:#8888ff; } .pc-plate.r { --rc:#ffff77; } .pc-plate.u { --rc:#d27a3c; } .pc-plate.g { --rc:#1ba29b; } .pc-plate.c { --rc:#c9b78a; }
    .pc-art { flex:none; width:38px; height:38px; display:grid; place-items:center; }
    .pc-art img { max-width:38px; max-height:38px; filter:drop-shadow(0 2px 2px #3b2a14cc); }
    .pc-name { flex:1; min-width:0; }
    .pc-name h3 { display:flex; align-items:center; gap:7px; margin:0; font:700 17px/1.15 var(--display); letter-spacing:.02em; color:var(--rc); text-shadow:0 1px 2px #000, 0 0 12px color-mix(in srgb, var(--rc) 30%, transparent); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .pc-name .base { color:#a8987a; font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .pc-name .base b { color:#e8dcc0; font-weight:700; } .pc-name .base .bad { color:#e0603a; font-weight:700; }
    .pc-links { display:flex; flex-direction:column; gap:3px; }
    .pc-chip { display:inline-flex; align-items:center; justify-content:center; padding:0 8px; border-radius:3px; font-size:11px; font-weight:700; color:var(--g-hi); background:#00000073; border:1px solid #8a6a3699; text-decoration:none; white-space:nowrap; }
    a.pc-chip:hover { color:#fff; background:#2a2016; border-color:var(--g-hi); }

    /* value card */
    .pc-val { padding:9px 13px 8px; border-radius:3px; background:radial-gradient(90% 120% at 0% 0%, #3a2a1499, transparent 70%), linear-gradient(#0c0907e0, #0c0907ec), var(--pc-rock) center / 320px;
      border:1px solid #6b5330; box-shadow:inset 0 0 0 3px #0d0b09, inset 0 0 0 4px #c29a5533, inset 0 8px 18px #0008; transition:opacity .2s; }
    .pc-val.dim { opacity:.45; }
    .pc-val .vt { display:flex; align-items:center; gap:8px; }
    .pc-val .big { font:700 27px/1 var(--display); background:linear-gradient(var(--g-hi), var(--g) 70%, #9a7740); -webkit-background-clip:text; background-clip:text; color:transparent; filter:drop-shadow(0 2px 3px #000); }
    .pc-val .big img { filter:none; }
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
    .pc-trials { display:flex; flex-wrap:wrap; align-items:center; gap:4px 6px; margin:-2px 3px 0; font-size:11.5px; color:#a8987a; }
    .pc-trials button { padding:1px 8px; border:1px solid #3a2e1c; border-radius:999px; background:#16120e; color:#d8d4dc; font:inherit; font-weight:500; cursor:pointer; }
    .pc-trials button:hover { border-color:#c29a5599; color:#fff; }
    .pc-trials button.on { border-color:#c8742e99; background:linear-gradient(90deg, #2e190c, #16120e); color:#f6ece0; }
    .pc-trials button.pick { border-color:#e0b25a; box-shadow:0 0 0 1px #e0b25a55; color:#ffe9b8; }
    .pc-note { margin:0; padding:6px 10px; border-radius:8px; color:var(--bone); font-size:12px; background:#c9a86a14; border:1px solid #c9a86a33; }
    .pc-spark { width:100%; height:40px; display:block; margin-top:6px; }

    /* modifier lines: flat rows, min and max boxes on the right */
    .pc-sec { display:flex; align-items:center; gap:8px; margin:3px 2px -3px; color:var(--g); font:700 13px var(--display); letter-spacing:.07em; text-shadow:0 1px 1px #000; }
    .pc-sec::before { content:''; flex:none; width:6px; height:6px; transform:rotate(45deg); border:1px solid var(--g); background:#0d0b09; }
    .pc-sec::after { content:''; flex:1; height:1px; background:linear-gradient(90deg, #c29a5599, #5e442266 60%, transparent); order:1; }
    .pc-sec > :not(span:first-child) { order:2; }
    .pc-sec .hint { font:400 11px var(--text); letter-spacing:0; color:#7d7366; }
    .pc-seg { display:inline-flex; padding:2px; border-radius:999px; background:#16120e; border:1px solid #3a2e1c; }
    .pc-seg button { border:0; border-radius:999px; padding:1px 9px; font:500 11.5px var(--text); color:#d8d4dc; background:none; cursor:pointer; }
    .pc-pick { margin:2px 0 6px; border:1px solid #6a5232; border-radius:6px; background:#16120e; overflow:hidden; }
    .pc-pick input { width:100%; box-sizing:border-box; border:0; border-bottom:1px solid #3a2e1c; padding:5px 8px; background:#0e0b08; color:#f0e6d8; font:500 12px var(--text); outline:none; }
    .pc-pick ul { list-style:none; margin:0; padding:0; max-height:180px; overflow-y:auto; }
    .pc-pick li { padding:3px 8px; font:12px var(--text); color:#d8d4dc; cursor:pointer; } .pc-pick li:hover, .pc-pick li.back { color:#f0c878; } .pc-pick li:hover { background:#2a1f14; }
    .pc-pick p { margin:0; padding:5px 8px; font:12px var(--text); color:#9a8f80; }
    .pc-r.sw .tx { font-style:italic; }
    /* what can still roll: closed until asked for, then a list that scrolls inside its own box */
    .pc-can { margin:4px 2px 0; border:1px solid #6a5232; border-radius:6px; background:#16120e; overflow:hidden; font:12px var(--text); }
    .pc-can input { width:100%; box-sizing:border-box; border:0; border-bottom:1px solid #3a2e1c; padding:5px 8px; background:#0e0b08; color:#f0e6d8; font:500 12px var(--text); outline:none; }
    .pc-can > div { max-height:300px; overflow-y:auto; }
    .pc-can h4 { position:sticky; top:0; display:flex; justify-content:space-between; margin:0; padding:4px 8px; background:#1d1610; font:700 12.5px var(--display); letter-spacing:.04em; }
    .pc-can h4.P { color:#f0d270; } .pc-can h4.S { color:#8fd68c; } .pc-can h4 small { font:400 11px var(--text); letter-spacing:0; color:#a8987a; }
    .pc-can ul { list-style:none; margin:0; padding:0; }
    .pc-can li { display:flex; justify-content:space-between; gap:10px; padding:3px 8px; color:#d8d4dc; } .pc-can li:hover { background:#2a1f14; }
    .pc-can li b { flex:none; color:#e8dcc0; } .pc-can li i { font-style:normal; font-weight:400; color:#8f8474; }
    .pc-can li em { display:inline-block; min-width:52px; margin-left:8px; text-align:right; font-style:normal; font-weight:500; color:#c9b27c; }
    .pc-can > small { display:block; padding:4px 8px; border-bottom:1px solid #3a2e1c; color:#a8987a; font:11px/1.35 var(--text); }
    .pc-star { flex:none; width:22px; height:20px; padding:0; border-radius:5px; border:1px solid var(--line); background:#ffffff08; color:#8f8474; font-size:13px; line-height:1; cursor:pointer; }
    .pc-star:hover { color:#f0d270; border-color:#8a6a36; } .pc-star.on { color:#f0d270; border-color:#8a6a36; background:#3a2a10; }
    .pc-verdict { display:flex; align-items:baseline; gap:10px; color:#cfc4ae; font:13px/1.35 var(--text); } .pc-verdict b { flex:none; font:700 21px var(--display); letter-spacing:.03em; color:#e6c98d; }
    .pc-verdict.great b { color:#9fd07a; } .pc-verdict.good b { color:#f0d270; } .pc-verdict.weak b { color:#d8937f; }
    .pc-sec .room { margin-left:auto; font:500 12px var(--text); font-style:normal; letter-spacing:0; color:#c9b27c; }
    .pc-gear { font:12.5px var(--text); border:1px solid #6a5232; border-radius:6px; background:#16120e; overflow:hidden; }
    .pc-hint { margin:4px 2px; font:12px/1.4 var(--text); color:#a8987a; }
    .pc-worn { margin-top:6px; border:1px solid #6a5232; border-radius:6px; background:#16120e; overflow:hidden; font:12.5px var(--text); } .pc-worn > div { display:grid; grid-template-columns:1fr 62px 16px 62px 60px; gap:2px; align-items:center; padding:3px 10px; color:#d8d4dc; border-top:1px solid #2a2118; }
    .pc-worn span { text-align:right; min-width:0; } .pc-worn span:first-child { text-align:left; } .pc-worn i { font-style:normal; text-align:center; color:#7d7060; } .pc-worn .hd { border:0; background:#1e1410; color:#a8987a; font-size:11.5px; } .pc-worn .tot { font-weight:700; } .pc-worn .up { color:#9fd07a; font-weight:700; } .pc-worn .dn { color:#e88672; font-weight:700; }
    .mg-top { display:flex; align-items:center; gap:11px; min-height:52px; padding:7px 12px; border:1px solid #8a6a36; border-radius:6px; background:#1c140c; font:12.5px/1.4 var(--text); color:#cfc4ae; } .mg-top img { height:36px; max-width:60px; object-fit:contain; } .mg-top > div { flex:1; min-width:0; } .mg-top div > b { display:block; font:700 15px var(--display); }
    .mg-top b.r, .mg-card.r h4 { color:#ffff77; } .mg-top b.m, .mg-card.m h4 { color:#8f8fff; } .mg-top b.u, .mg-card.u h4 { color:#e08a4a; } .mg-who { display:flex; align-items:center; justify-content:space-between; gap:8px; margin:8px 2px; font:12.5px var(--text); color:#a8987a; } .mg-who b { color:#e8dcc0; }
    .mg-sets { display:flex; align-items:center; gap:7px; margin:0 0 8px; font:500 12.5px var(--text); color:#a8987a; } .mg-sets button { padding:2px 13px; border-radius:999px; border:1px solid #6a5232; background:#16120e; color:#e8dcc0; font-weight:600; cursor:pointer; } .mg-sets button.on { background:linear-gradient(#a85a28,#6e3414); border-color:#e0a13f; color:#fff; }
    .mg { display:grid; grid-template-columns:repeat(8,1fr); grid-template-rows:repeat(5,56px); gap:8px; grid-template-areas:"w w . h h . o o" "w w . h h . o o" "w w a b b r2 o o" "g g r1 b b bo bo bo" "g g be b b bo bo bo"; }
    .mg-box { position:relative; display:grid; place-items:center; min-width:0; min-height:0; padding:0; border:1px solid #6a5232; border-radius:4px; background:radial-gradient(circle at 50% 40%,#241c14,#0c0a08); box-shadow:inset 0 0 14px #000,0 0 0 1px #000; overflow:hidden; color:#a8987a; cursor:default; } .mg-box:hover { border-color:#c29a55; }
    .mg-box img { position:absolute; inset:5% 8% 12%; width:84%; height:83%; object-fit:contain; } .mg-box.two img { opacity:.25; } .mg-box span { padding:4px 4px 14px; font:600 11px var(--text); color:#e8dcc0; } .mg-box i { position:absolute; left:0; right:0; bottom:1px; text-align:center; font:500 10.5px var(--text); font-style:normal; text-shadow:0 0 3px #000,0 0 3px #000; } .mg-box.e i { top:0; bottom:0; display:grid; place-items:center; color:#8a7d6b; }
    .mg-box .mg-so { position:absolute; inset:0 0 12px; padding:0; display:flex; flex-flow:column wrap; align-content:center; align-items:center; justify-content:center; gap:4px; pointer-events:none; } .mg-so b { position:relative; display:grid; place-items:center; width:27px; height:27px; border-radius:50%; background:radial-gradient(circle,#241a12 45%,#0a0705); box-shadow:0 0 0 1.5px #9a7a45,0 0 0 2.5px #000,0 2px 6px #000; } .mg-box .mg-so img { position:static; width:23px; height:23px; }
    .mg-so b.j { border-radius:6px; transform:rotate(45deg); width:22px; height:22px; margin:5px; background:conic-gradient(from 45deg,#d9e6f2,#7f9ab5,#4a6079,#a9c0d6,#d9e6f2); }
    .mg-box em { position:absolute; top:4px; right:4px; width:8px; height:8px; border-radius:50%; background:#d8937f; box-shadow:0 0 0 1px #000; } .mg-box em.good { background:#f0d270; } .mg-box em.great { background:#9fd07a; } .mg-box.sel { border-color:#f6e2a8; box-shadow:0 0 0 1px #f6e2a8; }
    .mg-box.lit { border:2px solid #f0a04a; box-shadow:0 0 16px #e0832f99,inset 0 0 18px #e0832f55; cursor:pointer; } .mg-box.lit i { color:#f6e2a8; } .mg-box.lit:hover { border-color:#ffd08a; } .mg-low { display:flex; gap:5px; justify-content:center; margin-top:9px; } .mg-low .mg-box { flex:0 1 50px; height:50px; } .mg-low u { flex:0 0 6px; }
    .mg-pop { position:fixed; z-index:9998; width:290px; pointer-events:none; } .mg-pop .mg-card { box-shadow:0 10px 28px #000e; }
    .mg-card { padding:9px 12px; border:1px solid #8a6a36; border-radius:4px; background:#120e0b; font:12.5px/1.45 var(--text); color:#d8d4dc; } .mg-card h4 { margin:0; font:700 16px var(--display); color:#e8e0d0; } .mg-card p { margin:2px 0 0; color:#a8987a; font-size:12px; } .mg-card p.bad { color:#e88672; font-weight:700; } .mg-card p.great { color:#9fd07a; } .mg-card p.good { color:#f0d270; } .mg-card p.weak { color:#d8937f; } .mg-card p.at { margin-top:6px; }
    .mg-card dl, .mg-tot dl { margin:7px 0 0; padding-top:6px; border-top:1px solid #3a2e1c; } .mg-card dl div, .mg-tot dl div { display:flex; justify-content:space-between; gap:10px; } .mg-card dt, .mg-tot dt { color:#b8ab95; } .mg-card dd, .mg-tot dd { margin:0; font-weight:700; color:#f0e6d8; }
    .mg-card ul { list-style:none; margin:7px 0; padding:6px 0; border:solid #3a2e1c; border-width:1px 0; } .mg-card li { display:flex; align-items:baseline; gap:7px; padding:1px 0; } .mg-card li b { flex:none; min-width:24px; padding:0 4px; border-radius:3px; background:#ffffff12; color:#a8987a; font:700 10.5px/16px var(--text); text-align:center; } .mg-card li span { flex:1; min-width:0; } .mg-card li small { color:#8a7d6b; } .mg-card li em { font-style:normal; color:#c9b27c; }
    .mg-card li.P { color:#f0d270; } .mg-card li.S { color:#8fd68c; } .mg-card li.R { color:#93bdf2; } .mg-card li.P b { background:#dcc05e; color:#0f0d10; } .mg-card li.S b { background:#86bd7c; color:#0f0d10; } .mg-card li.R b { background:#86a9cf; color:#0f0d10; }
    .mg-page { display:grid; grid-template-columns:minmax(0,430px) minmax(260px,1fr) minmax(210px,280px); gap:22px; align-items:start; } .mg-page .mg-box { cursor:pointer; } .mg-page [data-drop] { margin-top:10px; } .mg-page .mg-card { font-size:14px; } .mg-tot h4 { margin:0; font:700 15px var(--display); color:#fff4e0; } .mg-tot { font:14px/1.6 var(--text); } @media (max-width:1250px) { .mg-page { grid-template-columns:minmax(0,430px) 1fr; } }
    .pc-add { position:relative; } .pc-add input { width:100%; box-sizing:border-box; padding:6px 9px; border:1px solid #8a6a36; border-radius:6px; background:#0e0b08; color:#f0e6d8; font:500 12.5px var(--text); outline:none; } .pc-add input:focus { border-color:#e0832f; }
    .pc-add ul { position:absolute; z-index:5; left:0; right:0; top:calc(100% + 2px); max-height:240px; overflow-y:auto; margin:0; padding:0; list-style:none; border:1px solid #8a6a36; border-radius:6px; background:#16120e; box-shadow:0 8px 20px #000c; font:12px var(--text); }
    .pc-add ul[hidden] { display:none; } .pc-add li { display:flex; align-items:center; gap:8px; padding:3px 8px; color:#d8d4dc; cursor:pointer; } .pc-add li:hover { background:#2a1f14; } .pc-add li > span { flex:1; min-width:0; }
    .pc-add li i { flex:none; width:12px; font:700 12px var(--text); } .pc-add li i.P { color:#f0d270; } .pc-add li i.S { color:#8fd68c; } .pc-add ul p { margin:0; padding:5px 8px; color:#9a8f80; }
    .pc-gear h4 { margin:0; padding:4px 8px; background:#1d1610; font:700 12.5px var(--display); letter-spacing:.04em; color:#e0c48a; }
    .pc-gear ul { list-style:none; margin:0; padding:0; } .pc-gear li { display:flex; align-items:center; gap:8px; padding:3px 8px; color:#d8d4dc; } .pc-gear li > span:nth-child(2) { flex:1; min-width:0; }
    .pc-gear li small { color:#a8987a; font-size:11px; } .pc-gear li.ok { color:#9fd07a; } .pc-gear li.low small { color:#e59a84; } .pc-gear li.miss { color:#a8987a; }
    .pc-gear .gt { flex:none; display:flex; align-items:center; gap:4px; color:#c9b27c; } .pc-gear .gt i { min-width:74px; text-align:center; font-style:normal; }
    .pc-gear .gt button { width:18px; height:18px; padding:0; border-radius:4px; border:1px solid var(--line); background:#ffffff08; color:#e8dcc0; line-height:1; cursor:pointer; } .pc-gear .gt button:disabled { opacity:.35; cursor:default; }
    .pc-gear p { margin:0; padding:5px 8px; color:#a8987a; font-size:11px; line-height:1.35; }
    .pc-can li { align-items:center; } .pc-can li > span { flex:1; min-width:0; }
    .pc-can p { margin:0; padding:5px 8px; color:#9a8f80; }
    .pc-more:disabled { cursor:default; color:#a8987a; border-color:#3a2e1c; background:#16120e; }
    .pc-seg button.on { background:linear-gradient(#74401c, #4a260e); color:#f8eee4; box-shadow:inset 0 0 0 1px #e8985877; }
    .pc-rows { display:flex; flex-direction:column; border-radius:2px; overflow:hidden; border:1px solid #8a6a36;
      background:var(--br-tl) left 2px top 2px / 10px no-repeat, var(--br-tr) right 2px top 2px / 10px no-repeat, var(--br-bl) left 2px bottom 2px / 10px no-repeat, var(--br-br) right 2px bottom 2px / 10px no-repeat,
        linear-gradient(#0d0a08e6, #0d0a08ee), var(--pc-rock) center / 320px;
      box-shadow:0 0 0 1px #000, 0 0 0 3px #1a140d, 0 0 0 4px #c29a5540, inset 0 2px 8px #000c; margin:2px; }
    .pc-rows:has(.pc-r) { padding:3px 0; }
    .pc-r { position:relative; display:flex; align-items:center; gap:8px; padding:4px 6px 5px 8px; cursor:pointer; user-select:none; color:#e6e3ea;
      border-left:2px solid transparent; transition:background .12s; }
    .pc-r + .pc-r { border-top:1px solid var(--line); }
    .pc-r:hover { background:#ffffff09; }
    .pc-r.on { color:#f6ece0; border-left-color:#c8742e; background:linear-gradient(90deg, #2e190c, #2e190c00 85%); }
    .pc-r.total.on { color:#f6ece0; border-left-color:#c8742e; background:linear-gradient(90deg, #2e190c, #2e190c00 85%); }
    .pc-r.na { cursor:default; opacity:.5; }
    .pc-r .tx { flex:1; min-width:0; line-height:1.25; }
    .pc-r .tg { flex:none; min-width:24px; padding:0 4px; text-align:center; font:700 10.5px/16px var(--text); border-radius:4px; color:#0f0d10; background:#5d5866; }
    .pc-r .tg.P { background:#dcc05e; } .pc-r .tg.S { background:#86bd7c; } .pc-r .tg.R { background:#86a9cf; } .pc-r .tg.t1 { box-shadow:0 0 0 1px #14110e, 0 0 0 2.5px var(--gold-hi); } .pc-r .tg.x { background:#ffffff12; color:var(--ash); }
    .pc-r .roll { position:absolute; left:42px; right:110px; bottom:1px; height:2px; border-radius:2px; background:#ffffff08; overflow:hidden; }
    .pc-r .roll b { display:block; height:100%; background:linear-gradient(90deg, #5a4a2c, var(--gold-hi)); }
    .pc-rg { flex:none; display:flex; border-radius:6px; overflow:hidden; box-shadow:inset 0 0 0 1px #ffffff14; }
    .pc-bx { width:46px; margin:0; padding:2px 0; border:0; border-radius:0; outline:0; text-align:center; font:inherit; font-size:12px; font-variant-numeric:tabular-nums; color:var(--bone); background:#0000004d; cursor:text; }
    .pc-bx + .pc-bx { border-left:1px solid #ffffff14; }
    .pc-bx::placeholder { color:#5d5764; font-size:11px; }
    .pc-bx:hover { background:#ffffff0d; }
    .pc-bx:focus { color:#fff; background:#e0832f33; box-shadow:inset 0 0 0 1px #e0832f; }
    .pc-r:not(.on) .pc-bx { color:#9d98a4; }
    .pc-bx.set { color:#ffd9b8; }
    .pc-flags { display:flex; flex-wrap:wrap; gap:5px; }
    .pc-flags .pc-r { padding:2px 3px 2px 10px; border-radius:999px; border:1px solid #3a2e1c; border-left-width:1px; background:#16120e; }
    .pc-flags .pc-r + .pc-r { border-top:1px solid var(--line); }
    .pc-flags .pc-r.on { border-color:#c8742e99; background:linear-gradient(90deg, #2e190c, #2e190c00 85%), #16120e; }
    .pc-flags .pc-r .tx { font-size:12.5px; } .pc-flags .pc-rg { border-radius:999px; } .pc-flags .pc-bx { width:40px; }
    .pc-flags .pc-r:not(:has(.pc-rg)) { padding-right:10px; }
    /* item lines: levels side by side on top, then the item's own numbers (DPS, defences) */
    .pc-pair { display:grid; grid-auto-columns:1fr; grid-auto-flow:column; }
    .pc-pair .pc-r + .pc-r { border-top:0; border-left:1px solid var(--line); }
    .pc-pair + .pc-r { border-top:1px solid var(--line); }
    /* the item's base numbers kept small, two to a line, so the modifiers below stand out */
    .pc-base .pc-r { gap:6px; padding:2px 7px 2px 9px; font-size:12.5px; }
    .pc-base .pc-bx { width:34px; padding:2px 0; font-size:11.5px; }
    .pc-base .tx { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; } .pc-pair .pc-bx { width:30px; }
    .pc-grid { display:grid; grid-template-columns:1fr 1fr; }
    .pc-grid .pc-r + .pc-r { border-top:0; } .pc-grid .pc-r:nth-child(even) { box-shadow:-1px 0 0 var(--line); } /* a divider that keeps the switched-on colour bar */
    .pc-grid .pc-r:nth-child(n+3), .pc-pair + .pc-grid .pc-r { border-top:1px solid var(--line); }
    .pc-r .pv { margin-left:4px; font-weight:700; color:var(--bone); font-variant-numeric:tabular-nums; }
    .pc-r .pv.aug { color:var(--mod); }
    .pc-r.on .pv { color:#fff; } .pc-r.on .pv.aug { color:#fff; }
    /* selected text by modifier type: prefix yellow, suffix green, rune blue (the ember fill shows it is on) */
    .pc-r.on.af-P { color:#f0d270; } .pc-r.on.af-S { color:#8fd68c; } .pc-r.on.af-R { color:#93bdf2; }
    .pc-lf { display:flex; flex-wrap:wrap; align-items:center; gap:4px 7px; color:var(--ash); font-size:11px; }
    .pc-lf .pc-seg button { padding:1px 6px; }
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
    .pc-split { position:relative; display:block; height:1px; margin:4px 12px; background:linear-gradient(90deg, transparent, var(--g) 20%, var(--g-hi) 50%, var(--g) 80%, transparent); }
    .pc-split::after { content:''; position:absolute; left:50%; top:-3px; width:6px; height:6px; margin-left:-3px; transform:rotate(45deg); background:var(--g-hi); box-shadow:0 0 0 1.5px #0d0a08; }
    .pc-split + .pc-r { border-top:0; }
    .pc-r[hidden] + .pc-split, .pc-split:has(+ .pc-r[hidden]) { display:none; } /* no divider while its rune line is hidden */
    /* 4. the hidden-lines switch: a solid gilt-edged pill so it is easy to spot */
    .pc-more { align-self:flex-start; padding:2px 11px; border-radius:999px; border:1px solid #8a6a36; background:#16120e; color:#e8dcc0; font-size:12px; font-weight:600; cursor:pointer; box-shadow:0 0 0 1px #000; }
    .pc-mores { display:flex; gap:8px; } .pc-mores:empty { display:none; }
    .pc-more:hover { color:#fff; border-color:#e0832f; background:linear-gradient(90deg, #3a1e0c, #16120e); }
    /* 3. pop-ups: a small framed stone plaque like the panel */
    .pc-tip { position:fixed; z-index:9999; pointer-events:none; width:max-content; max-width:240px; padding:5px 11px 6px; border:1px solid #8a6a36; border-radius:2px; background:linear-gradient(#1d1610, #0e0b08);
      box-shadow:0 0 0 1px #000, 0 0 0 3px #1a140d, 0 0 0 4px #c29a5566, 0 8px 18px #000d; color:#e8dcc0; font-size:12px; line-height:1.3; }
    .pc-tip.app { max-width:320px; padding:7px 12px 8px; font:13.5px/1.4 var(--text, sans-serif); } .pc-tip span { white-space:pre-line; }
    .pc-tip b { display:block; font:700 13.5px var(--display, serif); letter-spacing:.04em; color:#f6e2a8; }
    .pc-tip b.P { color:#f0d270; } .pc-tip b.S { color:#8fd68c; } .pc-tip b.R { color:#93bdf2; }
    .pc-tip small { white-space:pre-line; display:block; margin-top:1px; color:#a8987a; font-size:11px; }

    /* actions */
    .pc-act { display:flex; gap:10px; align-items:center; }
    /* a dark bar in a gilt frame with an ornament cap, like the stash's tab bars */
    button.pc-go { position:relative; border-radius:4px 18px 18px 4px; padding:5px 24px 5px 30px; font:700 15px var(--display); letter-spacing:.08em; color:var(--g-hi); cursor:pointer;
      background:linear-gradient(#2a2117, #120e0a); border:1px solid var(--g); box-shadow:0 0 0 1px #000, inset 0 0 0 2px #0d0b09, inset 0 0 0 3px #c29a5544, 0 2px 8px #000a; text-shadow:0 1px 2px #000; }
    button.pc-go::before { content:''; position:absolute; left:9px; top:50%; width:8px; height:8px; margin-top:-4px; transform:rotate(45deg);
      background:linear-gradient(135deg, var(--g-hi), var(--g) 50%, var(--g-lo)); box-shadow:0 0 0 1px #000, 0 0 6px #e0832f66; }
    button.pc-go:disabled { opacity:.5; cursor:default; }
    .pc-rows:not(:has(> .pc-r:not([hidden]))):not(.pc-base) { display:none; } /* every line is hidden: only the Show button */
    button.pc-go:hover:not(:disabled) { color:#fff; border-color:var(--g-hi); box-shadow:0 0 0 1px #000, inset 0 0 0 2px #0d0b09, inset 0 0 0 3px #c29a5577, 0 0 14px #e0832f55; }
    .pc-act .ck { display:inline-flex; align-items:center; gap:5px; color:var(--ash); font-size:12px; }
    .pc-act a { margin-left:auto; color:var(--gold); font-size:12px; white-space:nowrap; }

    /* listings */
    .pc-list { display:flex; flex-direction:column; border-radius:4px; border:1px solid #3a2e1c; background:#120e0b; box-shadow:0 0 0 1px #000; }
    .pc-l { position:relative; display:grid; grid-template-columns:24px 76px 50px 1fr auto; align-items:center; gap:8px; padding:3px 8px; }
    .pc-l + .pc-l { border-top:1px solid var(--line); }
    .pc-l:hover { background:#ffffff0a; }
    .pc-l.hd { padding:3px 8px 2px; font-size:10.5px; color:#7d7366; } .pc-l.hd:hover { background:none; } .pc-l.hd span:nth-child(3) { text-align:right; }
    .pc-l .ic { width:24px; height:24px; object-fit:contain; }
    .pc-l .pr { font-weight:700; color:var(--gold-hi); font-variant-numeric:tabular-nums; }
    .pc-l .st { font-size:12px; color:var(--bone); font-variant-numeric:tabular-nums; text-align:right; white-space:nowrap; }
    .pc-l .st small { display:block; margin-top:-1px; font-size:10px; color:#7d7366; }
    .pc-l .st.up { color:#a9cf8a; } .pc-l .st.down { color:#e4a07f; }
    .pc-l .who { min-width:0; font-size:12px; color:#d8d4dc; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .pc-l .who i { display:inline-block; width:7px; height:7px; border-radius:50%; margin-right:5px; background:#55505c; vertical-align:1px; }
    .pc-l .who i.online { background:#8fbf6a; } .pc-l .who i.afk { background:var(--gold); } .pc-l .who i.instant { background:#86a9cf; border-radius:2px; }
    .pc-l .end { display:flex; align-items:center; gap:6px; font-size:11.5px; color:var(--ash); white-space:nowrap; }
    .pc-l .end button { border-radius:6px; padding:1px 7px; font-size:11.5px; }
    .pc-l .end .go { display:inline-flex; align-items:center; border:1px solid #e8985877; border-radius:6px; padding:1px 7px; background:linear-gradient(#74401c, #4a260e); color:#f8eee4; text-decoration:none; }
    .pc-l .end .go svg { width:12px; height:12px; margin:0 4px -2px 0; color:#f0c878; }
    .pc-peek { display:none; position:absolute; z-index:5; left:6px; right:6px; bottom:calc(100% + 3px); padding:8px 11px; border-radius:9px; background:#0c0b0ef7; border:1px solid #4a3f2c; box-shadow:0 10px 30px #000c; pointer-events:none; }
    .pc-l:hover .pc-peek { display:block; }
    .pc-peek b { display:block; margin-bottom:3px; color:#ffff77; font:700 13px var(--display); }
    .pc-peek div { color:var(--mod); font-size:12.5px; line-height:1.35; }
  </style>`);
  // styled pop-up for anything with data-tip="kind|title|detail"; every ordinary title="" (and a chart's <title>) in the app
  // is taken over on first hover, since a native tooltip can't be styled. Things with their own item card only lose theirs.
  const tip = document.createElement('div'), CARD = '.chip[data-key]:not([data-key^="r:"]), .chip[data-name], [data-tipu], [data-tipb], [data-tipm]'; let tipT, tipFor = null;
  const takeTitle = (n, text) => { n.dataset.tip = '||' + text.replace(/\|/g, '/'); if (!n.textContent.trim() && !n.getAttribute('aria-label')) n.setAttribute('aria-label', text); };
  document.addEventListener('mouseover', e => {
    const el = e.target, card = el.closest?.(CARD), n0 = el.closest?.('[title]'), st = el.closest?.('svg')?.querySelector(':scope > title');
    for (let n = n0; n; n = n.closest('[title]')) { // the outer ones too, or theirs would show instead
      if (n === card) n.dataset.t = n.title; else if (n.title) takeTitle(n, n.title); else delete n.dataset.tip; // emptied since: no pop-up
      n.removeAttribute('title'); }
    if (st) { const s = st.parentNode, text = st.textContent; st.remove(); s.setAttribute('aria-label', text); takeTitle(s, text); }
    const t = !card && el.closest?.('[data-tip]'); if (!t) { tipFor = null; clearTimeout(tipT); return tip.remove(); }
    if (t === tipFor && !n0) return; tipFor = t; clearTimeout(tipT); tip.remove();
    // at once in the price check, after a short rest elsewhere, so crossing the page doesn't set them all off
    if (t.closest('.pc, .panel')) showTip(t); else tipT = setTimeout(() => { if (t.isConnected && t.matches(':hover')) showTip(t); }, 350);
  });
  function showTip(t) {
    tip.className = 'pc-tip' + (t.closest('.pc, .panel') ? '' : ' app');
    const [k, h, sub] = t.dataset.tip.split('|');
    tip.innerHTML = (h ? `<b class="${esc(k)}">${esc(h)}</b>` : '') + (sub ? (h ? `<small>${esc(sub)}</small>` : `<span>${esc(sub)}</span>`) : ''); (t.closest('dialog[open]') || document.body).append(tip); // a dialog covers everything outside it
    const b = t.getBoundingClientRect(), w = tip.offsetWidth, h2 = tip.offsetHeight;
    tip.style.left = Math.max(4, Math.min(innerWidth - w - 4, b.left + b.width / 2 - w / 2)) + 'px';
    tip.style.top = (b.top - h2 - 8 < 4 ? Math.max(4, Math.min(innerHeight - h2 - 4, b.bottom + 8)) : b.top - h2 - 8) + 'px';
  }

  // the mouse leaving, another window, a scroll or a redraw: the pop-up's owner is no longer under the mouse
  const noTip = () => { clearTimeout(tipT); tipFor = null; tip.remove(); }, dropTip = () => { noTip(); pop.remove(); };
  document.addEventListener('mousedown', noTip, true); // clicked: don't cover what opens
  document.addEventListener('mouseleave', dropTip); document.addEventListener('scroll', dropTip, true); addEventListener('blur', dropTip);

  async function post(body, url = '/api/price') {
    const r = await fetch(url, { method: 'POST', headers: { 'x-lootsmith-token': TOKEN, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Lootsmith is not running. Start it with Launch.bat.'); return j;
  }

  // In game the panel can't take the keyboard until asked (it would keep it from the game): ask, then focus. It is given
  // back once no box has it; moving from one box to another keeps it. A redraw removes the boxes, so it lets go at once.
  let hold = 0; const typing = on => Promise.resolve(window.lootsmith?.typing?.(on));
  const takeKeys = box => { hold++; return typing(true).then(() => { if (box.isConnected) box.focus(); else typing(false); }); };
  const freeKeys = () => { const h = hold; setTimeout(() => { if (h === hold && !(document.hasFocus() && document.activeElement?.matches('.pc-bx, .pc-pick input, .pc-can input, .pc-add input'))) typing(false); }); };
  const dropKeys = () => { hold++; typing(false); dropTip(); };

  async function check(el, body, opts = {}) {
    if (!TOKEN) { el.innerHTML = '<p class="pc-msg">Price checks need Lootsmith running. Start it with Launch.bat.</p>'; return; }
    // Only a new search of the item already shown keeps its panel; a different item never shows the last one's result.
    const key = body.text || body.name + '|' + body.type, seq = el._pcSeq = (el._pcSeq || 0) + 1;
    const old = el._pcItem === key && el.querySelector('.pc-val');
    if (el._pcItem !== key) swapMode = false; // Swap starts off for every new item
    el._pcItem = key; el._pcBusy = true;
    const goBtn = () => el.querySelector('[data-go]');
    if (old) { old.classList.add('dim'); if (goBtn()) goBtn().disabled = true; } else dropKeys(), el.innerHTML = `<div class="pc"><p class="pc-msg">Asking the trade site…</p></div>`;
    body = { status: pref('status') || undefined, listed: pref('listed') || undefined, ...body };
    try { const r = await post(body); if (seq === el._pcSeq) { el._pcBusy = false; draw(el, r, body, opts); } }
    catch (e) {
      if (seq !== el._pcSeq) return; // a newer check has taken over the panel
      el._pcBusy = false; if (goBtn()) goBtn().disabled = false;
      // a panel is already showing: keep it (and your choices), put the error in its note
      const note = old && el.querySelector('[data-dirty]');
      if (note) { if (!el._pcDirty) el.querySelector('.pc-val')?.classList.remove('dim'); /* else the price is still for your old choices */ note.textContent = e.message; note.hidden = false; }
      else dropKeys(), el.innerHTML = `<div class="pc"><p class="pc-note">${esc(e.message)}</p></div>`;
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
  // how many trials each area level gives (the trade site can't search by it, so we show it)
  function trialBlock(it, lo, hi) { // lo-hi: the Area level line's current range, to outline the range picked
    const g = it.trialGuide;
    return `<div class="pc-trials" title="How many trials each area level gives. Click one to search that range. The trade site can't search by number of trials."><span>Trials by area level:</span>${g.map(([lv, n], k) => {
      const top = g[k + 1]?.[0], on = it.areaLevel >= lv && (!top || it.areaLevel < top);
      const pick = lo === lv && hi === (top ? top - 1 : 100);
      return `<button class="${on ? 'on' : ''}${pick ? ' pick' : ''}" data-trial="${lv},${top ? top - 1 : 100}">${top ? (lv === 1 ? `below ${top}` : `${lv}–${top - 1}`) : (lv === 1 ? 'any level' : `${lv}+`)}: ${n} trial${n > 1 ? 's' : ''}</button>`;
    }).join('')}</div>`;
  }
  function wayBlock(it) {
    const tiled2 = k => it.mods.some(m => m.tile && m.short === k); // bonuses the search can use are lines of their own
    const av = avoided(), mods = it.mods.filter(m => m.type !== 'item' && !m.pseudo), bad = mods.filter(m => av.has(wayKey(m.text)));
    return `<div class="pc-way${bad.length ? ' bad' : ''}" data-way>
      <div class="wh">${bad.length ? `⚠ ${bad.length} modifier${bad.length > 1 ? 's' : ''} you avoid` : mods.length ? '✓ Nothing you avoid' : 'No modifiers'}</div>
      ${it.area?.some(([k]) => !tiled2(k)) ? `<div class="wb">${it.area.filter(([k]) => !tiled2(k)).map(([k, v]) => `<span>${esc(k)} <b>${esc(v)}</b></span>`).join('')}</div>` : ''}
      ${mods.map(m => { const k = wayKey(m.text), on = av.has(k), bonus = BONUS.test(m.text);
        return `<div class="pc-wm${on ? ' bad' : ''}">${bonus ? '<span style="width:22px"></span>' : `<button data-avoid="${esc(k)}" aria-pressed="${on}" title="${on ? 'You avoid this one. Click to stop warning about it' : 'Warn me about this modifier'}">⚠</button>`}<span>${esc(m.text)}</span></div>`; }).join('')}
      ${mods.some(m => !BONUS.test(m.text)) ? '<div class="wn">Click ⚠ to mark a modifier you avoid. Lootsmith warns you whenever a waystone has one.</div>' : ''}
    </div>`;
  }
  // ---- gear check window: how good an item is for you, and what it can still roll ----
  // The modifiers you want on each kind of item, kept with the app's other choices.
  // { 'Rings': { key: [the tier it must be or better (0 = any), how many tiers it has, its text] } }
  const wants = () => { try { const w = JSON.parse(localStorage.getItem('lootsmith.wants')); if (w && typeof w === 'object' && !Array.isArray(w)) return w; } catch {} return {}; };
  // How good the item is for you: what it has of the most it could have (a Rare can't hold ten modifiers you marked)
  function gearScore(c, want) {
    const own = new Map(c.own.map(o => [o.key, o])), met = k => own.has(k) && (!want[k][0] || (own.get(k).tier || 99) <= want[k][0]);
    const keys = Object.keys(want), most = ['P', 'S'].reduce((n, s) => n + Math.min(c[s].max, keys.filter(k => k[0] === s).length), 0), hits = keys.filter(met).length, part = hits / most;
    return { met, most, hits, word: hits >= most ? 'Perfect' : part >= 0.75 ? 'Great' : part >= 0.5 ? 'Good' : hits ? 'Weak' : 'Not for you', cls: part >= 0.75 ? 'great' : part >= 0.5 ? 'good' : 'weak' };
  }
  const flat = t => t.replace(/\n/g, ' / '), noNumbers = t => t.replace(/\(-?[\d.]+--?[\d.]+\)|\d+(\.\d+)?/g, '#');
  const starTip = on => on ? 'You want this one. Click to unmark it' : 'Mark this as a modifier you want';
  const starBtn = (on, key, of, text) => `<button class="pc-star${on ? ' on' : ''}" data-want="${esc(key)}" data-of="${of}" data-text="${esc(noNumbers(text))}" aria-pressed="${on}" title="${starTip(on)}">${on ? '★' : '☆'}</button>`;
  const free = (c, s) => c.locked ? 0 : Math.max(0, c[s].max - c[s].used);
  const pct = (c, v) => v == null ? '' : (c.odds === 'about' ? '≈ ' : '') + (v < 0.1 ? 'under 0.1' : v < 10 ? v.toFixed(1) : Math.round(v)) + '%';
  function verdict(it, c, want) {
    const n = Object.keys(want).length, g = n && gearScore(c, want);
    return `<div class="pc-val pc-verdict ${n && c.own.length ? g.cls : ''}" data-verdict>${!n ? `<b>No list yet</b><span>Mark the modifiers you want on ${esc(it.cls)}. Every one you check is then rated by them.</span>`
      : !c.own.length ? `<b>Nothing on it yet</b><span>You want ${n} modifier${n > 1 ? 's' : ''} on ${esc(it.cls)}.</span>`
      : `<b>${g.word}</b><span>${g.hits} of ${g.most} you want${n > g.most ? `, the most it can hold of the ${n} you marked` : ''}</span>`}</div>`;
  }
  // the chance of getting it at the tier you accept (0 = any) or better; null when it isn't known
  function chanceAt(m, t) {
    if (!t) return m.chance;
    const p = m.tiers.slice(m.tier - 1, t).map(x => x[2]); return p.length && p.every(x => x != null) ? p.reduce((a, b) => a + b, 0) : null;
  }
  function wantList(it, c, want) {
    const g = gearScore(c, want), have = new Set(c.own.map(o => o.key)), next = new Map(['P', 'S'].filter(s => free(c, s)).flatMap(s => c[s].list.map(m => [m.key, m])));
    const tier = k => { const [t, of] = want[k]; return of > 1 ? `<span class="gt"><button data-tier="1" data-key="${esc(k)}" title="Accept a lower tier" ${t ? '' : 'disabled'}>−</button><i>${t === 1 ? 'T1 only' : t ? `T${t} or better` : 'any tier'}</i><button data-tier="-1" data-key="${esc(k)}" title="Ask for a better tier" ${t === 1 ? 'disabled' : ''}>+</button></span>` : ''; };
    const row = o => { const on = o.key in want, ok = on && g.met(o.key);
      return `<li class="${ok ? 'ok' : on ? 'low' : ''}">${starBtn(on, o.key, o.of, o.text)}<span>${ok ? '✓ ' : ''}${esc(flat(o.text))}${o.tier ? ` <small>T${o.tier}${on && !ok ? ', too low' : ''}</small>` : ''}</span>${on ? tier(o.key) : ''}</li>`; };
    const missing = Object.entries(want).filter(([k]) => !have.has(k)).map(([k, [t, of, text]]) => { const m = next.get(k), low = m && t && m.tier > t, p = m && !low ? chanceAt(m, t) : null; // low: its item level doesn't reach that tier
      return `<li class="miss">${starBtn(true, k, of, text)}<span>${esc(flat(text))} <small>missing${low ? `, T${t} needs item level ${m.tiers[t - 1][0]}` : m ? `, can still roll${p != null ? ' (' + pct(c, p) + ')' : ''}` : ''}</small></span>${tier(k)}</li>`; });
    const mine = [...c.own.filter(o => o.key in want).map(row), ...missing], rest = c.own.filter(o => !(o.key in want)).map(row);
    return `<div class="pc-gear" data-wants>${mine.length ? `<ul>${mine.join('')}</ul>` : ''}${rest.length ? `<h4>${mine.length ? 'Also on this item' : 'On this item'}</h4><ul>${rest.join('')}</ul>` : ''}${mine.length || rest.length ? '' : '<p>Nothing marked yet. Add the modifiers you want below.</p>'}</div>`;
  }
  function canBlock(it, c, want) {
    if (c.locked) return `<div class="pc-sec"><span>Can still roll</span></div><p class="pc-note">Nothing: ${esc(c.locked.toLowerCase())} items can’t be changed.</p>`;
    const say = (n, w) => n ? `${n} ${w}${n > 1 ? 'es' : ''}` : '', room = [say(free(c, 'P'), 'prefix'), say(free(c, 'S'), 'suffix')].filter(Boolean).join(', ');
    const range = t => (t.match(/\(-?[\d.]+--?[\d.]+\)%?|\d[\d.]*%?/g) || [t]).join(', ');
    const odds = { exact: '% is the chance that the next random modifier is this one, at any tier.', about: '≈ is roughly the chance that the next random modifier is this one, at any tier. A few chances (?) aren’t known yet.', unknown: 'The chances aren’t known for this item yet.' }[c.odds];
    const side = (s, name) => `<section><h4 class="${s}">${name}<small>${c[s].used} of ${c[s].max} used, best tier at item level ${it.ilvl}</small></h4><ul>${c[s].list.map(m =>
      `<li data-tip="${esc(`${s}|${flat(m.text)}|${m.tiers.map(([lvl, t, p], i) => `T${i + 1}: ${range(t)}, needs item level ${lvl}${p == null ? '' : ', ' + pct(c, p)}`).join('\n')}`)}"><span>${esc(flat(m.text))}</span><b>T${m.tier} <i>of ${m.tiers.length}</i>${/exact|about/.test(c.odds) && free(c, s) ? `<em>${pct(c, m.chance) || '?'}</em>` : ''}</b>${starBtn(m.key in want, m.key, m.tiers.length, m.tiers[0][1])}</li>`).join('')}</ul></section>`;
    return `<div class="pc-sec"><span>Can still roll</span><em class="room">${room ? room + (c.asRare ? ' once Rare' : ' free') : 'no free slots'}</em></div>
      <div class="pc-can"><input placeholder="Search what can roll…" aria-label="Search what can roll" spellcheck="false" maxlength="60">${odds ? `<small>${odds}</small>` : ''}<div>${side('P', 'Prefixes')}${side('S', 'Suffixes')}<p hidden>No modifier matches.</p></div></div>`;
  }
  // ---- compared with what you wear (r.worn: one entry for each saved item of its kind) ----
  function wornBlock(r, want) {
    if (!r.worn?.length) return r.wearable ? `<p class="pc-hint">To compare it with yours, hover the one you’re wearing and press ${esc(r.mineKey)}.</p>` : '';
    const at = Math.min(r.at || 0, r.worn.length - 1), w = r.worn[at], n = Object.keys(want).length, score = c => c && n ? gearScore(c, want) : null, a = score(w.roll), b = score(r.roll);
    const rows = [...w.rows, ...(a && b ? [{ label: 'Modifiers you want', a: `${a.hits} of ${a.most}`, b: `${b.hits} of ${b.most}`, d: b.hits === a.hits ? 'same' : (b.hits > a.hits ? '+' : '−') + Math.abs(b.hits - a.hits), good: b.hits === a.hits ? null : b.hits > a.hits, total: true }] : [])];
    return `<div class="pc-sec"><span>Compared with ${esc(w.slot)}</span>${r.worn.length > 1 ? `<span class="pc-seg">${r.worn.map((x, i) => `<button data-wornat="${i}" class="${i === at ? 'on' : ''}" title="${esc(x.name)}">${esc(x.slot)}</button>`).join('')}</span>` : ''}</div>
      ${w.same ? '<p class="pc-hint">This is the one you saved.</p>' : `<div class="pc-worn"><div class="hd"><span>${esc(w.name)}</span><span>yours</span><i></i><span>this one</span><span></span></div>${rows.map(x =>
        `<div class="${x.total ? 'tot' : ''}"><span>${esc(flat(x.label))}</span><span>${esc(x.a)}</span><i>→</i><span>${esc(x.b)}</span><span class="${x.good == null ? '' : x.good ? 'up' : 'dn'}">${esc(x.d)}</span></div>`).join('')}</div>${w.note ? `<p class="pc-hint">${esc(w.note)}</p>` : ''}`}`;
  }
  // ---- My gear: the items you say you wear, laid out like the inventory ----
  let mineSet = 1, mineSel = null; // the weapon set on show; the box picked on the Character page
  const ROMAN = ['', 'I', 'II', 'III'], NAMES = { h: 'Helmet', b: 'Body armour', a: 'Amulet', r1: 'Ring 1', r2: 'Ring 2', g: 'Gloves', be: 'Belt', bo: 'Boots', w: 'Weapon', o: 'Offhand' }, IDS = { h: 'helmet', b: 'body', a: 'amulet', r1: 'ring1', r2: 'ring2', g: 'gloves', be: 'belt', bo: 'boots' };
  const LOW = [['life', 'Life flask'], ['mana', 'Mana flask'], null, ['charm1', 'Charm 1'], ['charm2', 'Charm 2'], ['charm3', 'Charm 3'], ['charm4', 'Charm 4'], ['charm5', 'Charm 5'], ['charm6', 'Charm 6']], slotName = id => /^[wo]\d$/.test(id) ? `${id[0] === 'w' ? 'Weapon' : 'Offhand'}, set ${ROMAN[id[1]]}` : NAMES[Object.keys(IDS).find(k => IDS[k] === id)] || LOW.find(x => x && x[0] === id)?.[1];
  const scoreOf = v => { const w = wants()[v.cls]; return v.roll && w && Object.keys(w).length ? gearScore(v.roll, w) : null; };
  const post2 = body => post(body, '/api/mygear'), who = s => s.char ? `<b>${esc(s.char)}</b>${s.cls ? `, level ${s.level} ${esc(s.cls)}` : ''}` : '<b>Your character</b>';
  const sockets = v => v.sockets.in.length ? `<span class="mg-so">${v.sockets.in.map(x => x.jewel ? '<b class="j"></b>' : `<b>${x.icon ? `<img src="${esc(x.icon)}" alt="">` : ''}</b>`).join('')}</span>` : '';
  // the same in words, for the item card
  const socketLine = v => { const all = v.sockets.in, names = all.filter(x => x.name).map(x => x.name), count = n => names.filter(x => x === n).length, unknown = all.filter(x => x.rune).length, jewels = all.filter(x => x.jewel).length;
    return [names.length && [...new Set(names)].map(n => (count(n) > 1 ? count(n) + ' × ' : '') + esc(n)).join(', ') + (v.sockets.sure ? '' : ' (most likely)'), unknown && `${unknown} rune socket${unknown > 1 ? 's' : ''}`, jewels && 'Jewel socket (the game’s copy doesn’t say which jewel)'].filter(Boolean).join('<br>'); };
  function doll(s, lit = []) {
    if (mineSet > s.sets) mineSet = 1;
    const box = (id, name, area) => { const v = s.slots[id], on = lit.includes(id), two = !v && id[0] === 'o' && s.slots['w' + id[1]]?.two && s.slots['w' + id[1]], g = v && scoreOf(v);
      return `<button class="mg-box${v ? '' : ' e'}${two ? ' two' : ''}${on ? ' lit' : ''}" data-slot="${id}" ${area ? `style="grid-area:${area}"` : ''} aria-label="${esc(slotName(id) + (v ? ': ' + v.name : ': empty') + (on ? '. Click to save the item here' : ''))}">${(v || two)?.icon ? `<img src="${esc((v || two).icon)}" alt="">` : v ? `<span>${esc(v.name)}</span>` : ''}${v ? sockets(v) : ''}${g ? `<em class="${g.cls}"></em>` : ''}<i>${name}</i></button>`; };
    const sets = Array.from({ length: s.sets }, (_, i) => i + 1);
    return `<div class="mg-sets"><span>Weapons</span>${sets.map(n => `<button data-set="${n}" class="${n === mineSet ? 'on' : ''}" aria-pressed="${n === mineSet}" title="Weapon set ${ROMAN[n]}">${ROMAN[n]}</button>`).join('')}</div>
      <div class="mg">${box('w' + mineSet, NAMES.w, 'w')}${box('o' + mineSet, NAMES.o, 'o')}${Object.entries(IDS).map(([a, id]) => box(id, NAMES[a], a)).join('')}</div>
      <div class="mg-low">${LOW.map(x => x ? box(x[0], x[1].replace(/ (flask|\d)$/, '')) : '<u></u>').join('')}</div>`;
  }
  function itemCard(v, slot) {
    const g = scoreOf(v), tag = m => m.affix ? [m.affix, m.affix + (m.tier ?? '')] : m.type === 'rune' ? ['R', 'R'] : ['x', (m.type || '?')[0].toUpperCase()], group = m => m.type === 'rune' ? 0 : /implicit|enchant/.test(m.type) ? 1 : 2;
    const mods = [...v.mods].sort((a, b) => group(a) - group(b));
    return `<div class="mg-card ${RARITY[v.rarity] || 'n'}"><h4>${esc(v.name)}</h4><p>${[v.base && esc(v.base), v.ilvl && `item level ${v.ilvl}`, v.quality && `quality ${v.quality}%`, v.req && `needs level ${v.req}`].filter(Boolean).join(' · ')}</p>
      ${v.props.length ? `<dl>${v.props.map(([k, x]) => `<div><dt>${esc(k)}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl>` : ''}
      ${mods.length ? `<ul>${mods.map(m => { const [c, t] = tag(m); return `<li class="${c}"><b>${esc(t)}</b><span>${esc(m.text)}${/fractured|crafted|desecrated/.test(m.type) ? ` <em>${esc(m.type[0].toUpperCase() + m.type.slice(1))}</em>` : ''}</span>${m.range || m.incr ? `<small>${esc([m.range, m.incr && `${m.incr}% increased`].filter(Boolean).join(', '))}</small>` : ''}</li>`; }).join('')}</ul>` : ''}
      ${v.sockets.in.length ? `<p>${socketLine(v)}</p>` : ''}${v.locked ? `<p class="bad">${esc(v.locked)}</p>` : ''}${g ? `<p class="${g.cls}"><b>${g.word}</b>, ${g.hits} of ${g.most} you want</p>` : ''}<p class="at">${esc(slotName(slot))}, saved ${new Date(v.at).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })}</p></div>`;
  }
  const pop = document.createElement('div'); pop.className = 'mg-pop';
  // hovering (or tabbing to) a box shows the item beside it
  function hoverCards(root, s) {
    const show = e => { const b = e.target.closest('[data-slot]'), id = b?.dataset.slot, v = id && s().slots[id]; if (!v) return pop.remove();
      pop.innerHTML = itemCard(v, id); document.body.append(pop); const r = b.getBoundingClientRect(), left = r.left + r.width / 2 < innerWidth / 2 ? r.right + 8 : r.left - pop.offsetWidth - 8;
      pop.style.left = Math.max(4, Math.min(innerWidth - pop.offsetWidth - 4, left)) + 'px'; pop.style.top = Math.max(4, Math.min(innerHeight - pop.offsetHeight - 4, r.top)) + 'px'; };
    root.addEventListener('mouseover', show); root.addEventListener('focusin', show); root.addEventListener('mouseleave', () => pop.remove()); root.addEventListener('focusout', () => pop.remove());
  }
  // The pop-up over the game. text: the item just copied, or '' to only look.
  async function mine(el, text) {
    const seq = el._pcSeq = (el._pcSeq || 0) + 1; el._pcItem = 'mine|' + text; el._pcBusy = false; let s, said = '', undo = null;
    dropKeys(); pop.remove(); if (!el.querySelector('.pc')) el.innerHTML = '<div class="pc"><p class="pc-msg">Opening your gear…</p></div>';
    const paint = () => { if (seq !== el._pcSeq) return; pop.remove(); const it = s.item, lit = it ? it.slots : [], near = lit.filter(x => !/^[wo]\d$/.test(x) || +x[1] === mineSet);
      el.innerHTML = `<div class="pc"><div class="mg-top">${it ? `${it.icon ? `<img src="${esc(it.icon)}" alt="">` : ''}<div><b class="${RARITY[it.rarity] || 'n'}">${esc(it.name)}</b><span>${near.length > 1 ? 'Where do you wear it? Click a lit box to save it.' : 'Click the lit box to save it.'}</span></div>`
          : `<div><span>${said || `Hover something you’re wearing and press ${esc(s.key)} to save it.`}</span></div>${undo ? '<button class="pc-chip" data-undo>Undo</button>' : ''}`}</div>
        <div class="mg-who"><span>${it ? 'Saving for' : 'Worn by'} ${who(s)}</span>${s.chars.length > 1 ? '<button class="pc-chip" data-who title="The game only tells Lootsmith who you’re playing when you level up or die">Change character</button>' : ''}</div>
        ${doll(s, near)}</div>`; };
    const act = async f => { try { const r = await f(); if (seq !== el._pcSeq) return; s = r; paint(); } catch (e) { if (seq !== el._pcSeq) return; if (s) { said = esc(e.message); undo = null; delete s.item; paint(); } else el.innerHTML = `<div class="pc"><p class="pc-note">${esc(e.message)}</p></div>`; } };
    el.onclick = e => { if (seq !== el._pcSeq) return;
      const set = e.target.closest('[data-set]'); if (set) { mineSet = +set.dataset.set; return paint(); }
      if (e.target.closest('[data-who]')) { const next = s.chars[(s.chars.indexOf(s.char) + 1) % s.chars.length]; undo = null; return act(async () => { const r = await post2({ pick: next }); return s.item ? post2({ look: text }) : r; }); }
      if (e.target.closest('[data-undo]')) { const u = undo; undo = null; said = 'Put back as it was.'; return act(() => post2({ slot: u.slot, text: u.was, char: u.char })); }
      const b = e.target.closest('[data-slot].lit'); if (!b || !s.item) return;
      const slot = b.dataset.slot, was = s.slots[slot], name = s.item.name, char = s.char;
      act(async () => { const r = await post2({ slot, text, char }); said = `Saved <b>${esc(name)}</b> as ${esc(slotName(slot))}.${was ? ` It replaced ${esc(was.name)}.` : ''}`; undo = { slot, was: r.was, char }; text = ''; return r; }); };
    if (!el._mg) { el._mg = true; hoverCards(el, () => el._mineState?.() || { slots: {} }); }
    el._mineState = () => String(el._pcItem).startsWith('mine|') && s;
    await act(() => text ? post2({ look: text }) : getMine());
  }
  async function getMine(char) { const r = await fetch('/api/mygear' + (char == null ? '' : '?char=' + encodeURIComponent(char)), { headers: { 'x-lootsmith-token': TOKEN } }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Lootsmith is not running.'); return j; }
  // The card on the Character page: the same boxes, the picked item in full, and your gear added up
  async function minePage(el, char) {
    const seq = el._mgSeq = (el._mgSeq || 0) + 1; // a slow answer for the character you looked at before is dropped
    let s; try { s = await getMine(char); } catch (e) { if (seq === el._mgSeq) el.innerHTML = `<p class="hint">${esc(e.message)}</p>`; return; }
    const paint = () => { if (seq !== el._mgSeq) return; if (!s.slots[mineSel]) mineSel = Object.keys(s.slots)[0] || null; pop.remove(); const v = s.slots[mineSel], tot = s.totals[mineSet - 1];
      const held = document.activeElement?.closest?.('[data-slot], [data-set]')?.dataset;
      el.innerHTML = `<div class="mg-page"><div>${doll(s)}</div><div>${v ? itemCard(v, mineSel) + '<button data-drop>Remove from My gear</button>' : `<p class="hint">Nothing saved yet. In game, hover something you’re wearing, press <b>${esc(s.key)}</b> and click its box. New items are then compared with it in the gear check.</p>`}</div>
        <div class="mg-tot">${tot.length ? `<h4>Written on your gear, weapon set ${ROMAN[mineSet]}</h4><dl>${tot.map(([k, x]) => `<div><dt>${esc(k)}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl><p class="hint">Only what the items say, without passives or skills, so it won’t match your character sheet.</p>` : ''}</div></div>`;
      if (mineSel) el.querySelector(`[data-slot="${mineSel}"]`)?.classList.add('sel');
      if (held) el.querySelector(held.slot ? `[data-slot="${held.slot}"]` : `[data-set="${held.set}"]`)?.focus(); };
    paint();
    el.onclick = async e => { const set = e.target.closest('[data-set]'), b = e.target.closest('[data-slot]');
      if (set) { mineSet = +set.dataset.set; paint(); } else if (b && s.slots[b.dataset.slot]) { mineSel = b.dataset.slot; paint(); }
      else if (e.target.closest('[data-drop]') && confirm(`Remove ${s.slots[mineSel].name} from My gear? This only affects Lootsmith, not the game.`)) try { s = await post2({ slot: mineSel, char: s.char }); paint(); } catch (x) { alert(x.message); } };
  }
  // opts.price(text): the button back to the price check
  async function gear(el, text, opts = {}) {
    const seq = el._pcSeq = (el._pcSeq || 0) + 1; el._pcItem = 'gear|' + text; el._pcBusy = false;
    dropKeys();
    if (!text) { el.innerHTML = '<div class="pc"><p class="pc-note">The game didn’t copy an item. Point at an item in the game itself, not at a picture in this window, and press the key again.</p></div>'; return; }
    if (!el.querySelector('.pc')) el.innerHTML = '<div class="pc"><p class="pc-msg">Reading the item…</p></div>'; // else what's there stays until the answer, so the window doesn't blink
    try { const r = await post({ text }, '/api/gear'); if (seq === el._pcSeq) drawGear(el, r, text, opts); }
    catch (e) { if (seq === el._pcSeq) el.innerHTML = `<div class="pc"><p class="pc-note">${esc(e.message)}</p></div>`; }
  }
  function drawGear(el, r, text, opts) {
    const it = r.item, c = r.roll, mine = () => wants()[it.cls] || {}, w0 = mine();
    el.innerHTML = `<div class="pc">
      <div class="pc-plate ${RARITY[it.rarity] || 'n'}"><i class="pc-gem" title="${esc(it.rarity)}"></i>${r.icon ? `<span class="pc-art"><img src="${esc(r.icon)}" alt=""></span>` : ''}
        <div class="pc-name"><h3 title="${esc(it.name)}">${esc(it.name)}</h3><div class="base">${[it.name === it.base ? '' : esc(it.base), it.ilvl && `ilvl <b>${it.ilvl}</b>`, it.corrupted && '<span class="bad">Corrupted</span>'].filter(Boolean).join(' · ')}</div></div>
        ${opts.price ? `<div class="pc-links"><button class="pc-chip" data-price title="Check this item’s price">Price check</button>${c && !c.locked && opts.craft ? '<button class="pc-chip" data-craft title="Practise on a copy of it in the crafting simulator, without spending anything">Try crafting this</button>' : ''}</div>` : ''}</div>
      ${c ? verdict(it, c, w0) : `<p class="pc-note">${esc(r.note)}</p>`}
      <div data-worn>${wornBlock(r, w0)}</div>${c ? `
      <div class="pc-sec"><span>What you want on ${esc(it.cls)}</span></div>
      ${wantList(it, c, w0)}
      <div class="pc-add"><input placeholder="Add a modifier you want…" aria-label="Add a modifier you want" spellcheck="false" maxlength="60"><ul hidden></ul></div>
      ${canBlock(it, c, w0)}` : ''}</div>`;
    const root = el.firstElementChild, $ = s => root.querySelector(s);
    // changing the list redraws only the verdict and the list, so what you were searching or scrolled to stays put
    const change = (key, next) => {
      const all = wants(), w = all[it.cls] = all[it.cls] || {}, v = next(w[key]); if (v) w[key] = v; else delete w[key];
      const now = { ...w }; if (!Object.keys(w).length) delete all[it.cls];
      localStorage.setItem('lootsmith.wants', JSON.stringify(all)); dropTip();
      $('[data-verdict]').outerHTML = verdict(it, c, now); $('[data-wants]').outerHTML = wantList(it, c, now); $('[data-worn]').innerHTML = wornBlock(r, now);
      root.querySelectorAll('.pc-can [data-want], .pc-add [data-want]').forEach(b => { if (b.dataset.want !== key) return; b.classList.toggle('on', !!v); b.textContent = v ? '★' : '☆'; b.setAttribute('aria-pressed', !!v); b.title = starTip(!!v); });
    };
    root.addEventListener('click', e => {
      if (e.target.closest('[data-price]')) return opts.price(text);
      if (e.target.closest('[data-craft]')) return opts.craft(text);
      const wb = e.target.closest('[data-wornat]'); if (wb) { r.at = +wb.dataset.wornat; $('[data-worn]').innerHTML = wornBlock(r, mine()); return; }
      const t = e.target.closest('[data-tier]'); if (t) return change(t.dataset.key, ([at, of, tx]) => { const n = (at || of) + +t.dataset.tier; return [n >= of ? 0 : Math.max(1, n), of, tx]; });
      const b = e.target.closest('[data-want]') || e.target.closest('.pc-add li')?.querySelector('[data-want]'); if (b) change(b.dataset.want, had => had ? null : [0, +b.dataset.of, b.dataset.text]);
    });
    if (!c) return; // a unique: nothing to mark or roll
    // both boxes ask for the keyboard only when clicked, and give it back when left; Esc leaves the box, it doesn't close the panel
    const box = (q, show) => { q.addEventListener('mousedown', e => { if (document.activeElement !== q && e.button === 0) { e.preventDefault(); takeKeys(q); } }); q.addEventListener('blur', freeKeys);
      q.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') q.blur(); }); q.addEventListener('input', show); };
    const hits = (q, t) => q.value.toLowerCase().split(/\s+/).filter(Boolean).every(x => t.toLowerCase().includes(x));
    const add = $('.pc-add input'), ul = $('.pc-add ul');
    const list = () => { const want = mine(), hit = r.all.filter(m => hits(add, m.text)); ul.hidden = false;
      ul.innerHTML = hit.length ? hit.map(m => `<li><i class="${m.slot}">${m.slot}</i><span>${esc(flat(m.text))}</span>${starBtn(m.key in want, m.key, m.of, m.text)}</li>`).join('') : '<p>No modifier matches.</p>'; };
    box(add, list); add.addEventListener('focus', list); add.addEventListener('blur', () => { ul.hidden = true; }); ul.addEventListener('mousedown', e => e.preventDefault()); // picking one keeps the box open for the next
    const cq = $('.pc-can input'); if (cq) box(cq, () => { let any = false;
      root.querySelectorAll('.pc-can section').forEach(s => { let n = 0; s.querySelectorAll('li').forEach(li => { li.hidden = !hits(cq, li.firstChild.textContent); n += !li.hidden; }); s.hidden = !n; any = any || n > 0; }); $('.pc-can p').hidden = any; });
  }
  // runes, then implicits and enchants, then everything else, with a line between each group
  const grp = x => x.m.type === 'rune' ? 0 : ['implicit', 'enchant'].includes(x.m.type) ? 1 : 2;
  let swapMode = false; const statLists = {}; // Swap: click a modifier to replace it with another from the trade site's list
  function draw(el, r, body, opts) {
    const it = r.item, rareish = ['Rare', 'Magic'].includes(it.rarity) && it.cls && !it.area;
    const on = new Set(body.picked || r.picked || []), mins = { ...(body.mins || {}) }, maxes = { ...(body.maxes || {}) }, swaps = { ...(body.swaps || {}) }, wasOff = { ...(body.wasOff || {}) }; // wasOff: lines that were off before their swap
    let broad = !!r.broad, showHidden = false, dirty = el._pcDirty = !!opts.dirty;
    const est = r.estimate, REL = { high: 'High', medium: 'Medium', low: 'Low' };
    const way = !!it.area, rows = it.mods.map((m, i) => ({ m, i })), mainRows = rows.filter(x => x.m.type !== 'item' && !x.m.gone && !way).sort((a, b) => grp(a) - grp(b)), tileRows = rows.filter(x => x.m.tile), itemRows = rows.filter(x => x.m.type === 'item' && !x.m.tile);
    let status = body.status || 'available', listed = body.listed || '', sameBase = !!body.sameBase;
    const levels = tileRows.filter(x => /^(type\.ilvl|req\.lvl|type\.quality|misc\.gem_level|misc\.area_level)$/.test(x.m.id)), stats = tileRows.filter(x => !levels.includes(x));
    const hiddenCount = mainRows.filter(x => x.m.hidden && !on.has(x.i)).length;
    const val = (o, i, d) => Number.isFinite(o[i]) ? o[i] : d;
    const nice = v => v == null ? '' : String(+(+v).toFixed(1));
    const tag = m => m.affix ? `<span class="tg ${m.affix}${m.tier === 1 ? ' t1' : ''}" data-tip="${m.affix}|${m.affix === 'P' ? 'Prefix' : 'Suffix'}${m.swapped ? '|Swapped in' : ` · Tier ${m.tier ?? '?'}|Tier 1 is the best`}">${m.affix}${m.tier ?? ''}</span>`
      : m.pseudo ? '<span class="tg x" data-tip="|Total|Several lines added together">Σ</span>' : `<span class="tg ${m.type === 'rune' ? 'R' : 'x'}" data-tip="${m.type === 'rune' ? 'R' : ''}|${esc((m.type || '')[0]?.toUpperCase() + (m.type || '').slice(1))} modifier">${esc((m.type || '?')[0].toUpperCase())}</span>`;
    // min and max boxes: scroll to change, right-click to reset (min) or clear (max)
    const boxes = x => { const m = x.m; if (!m.id || (m.min == null && !m.atMost && !m.swapped)) return '';
      const lo = val(mins, x.i, m.min), hi = val(maxes, x.i, m.max);
      const box = (b, v, set, tip) => `<input class="pc-bx${set ? ' set' : ''}" data-b="${b}" value="${v == null ? '' : nice(v)}" placeholder="${b}" inputmode="decimal" maxlength="8" spellcheck="false" title="${tip}">`;
      return `<span class="pc-rg">${box('min', lo, Number.isFinite(mins[x.i]), 'Minimum. Click to type, scroll to change, right-click to reset')}${m.exact && m.type === 'item' && !m.pin ? '' : box('max', hi, Number.isFinite(maxes[x.i]), 'Maximum. Click to type, scroll to change, right-click to clear')}</span>`; };
    const row = x => { const m = x.m; return `<div class="pc-r${on.has(x.i) ? ' on' : ''}${m.affix ? ' af-' + m.affix : m.type === 'rune' ? ' af-R' : ''}${m.id ? '' : ' na'}${m.pseudo || m.prop ? ' total' : ''}${m.swapped ? ' sw' : ''}" data-i="${x.i}"${m.id ? '' : ' title="The trade site has no search for this line"'}${m.hidden && !showHidden && !on.has(x.i) ? ' hidden' : ''}>
        ${m.type === 'item' ? '' : tag(m)}<span class="tx">${m.short ? `${esc(m.short)}<b class="pv${m.aug ? ' aug' : ''}"${m.aug ? ' title="Raised by a modifier"' : ''}>${esc(m.shown)}</b>` : esc(m.text)}</span>${boxes(x)}
        ${m.roll != null ? `<span class="roll" title="Roll: ${Math.round(m.roll * 100)}% of its range"><b style="width:${Math.max(4, Math.round(m.roll * 100))}%"></b></span>` : ''}</div>`; };
    // each listing shows the number that matters for this kind of item: DPS, its main defence, else item level
    const main = (it.mods.find(m => m.tile && /^equipment\.(dps|ar|ev|es|ward)$/.test(m.id)) || {}), mk = main.id?.split('.')[1];
    const MK = { dps: 'DPS', ar: 'AR', ev: 'EV', es: 'ES', ward: 'Ward' };
    const stat = l => { const v = mk ? l.stats?.[mk] : l.ilvl, mine = mk ? main.value : it.ilvl;
      const cls = v == null || mine == null ? '' : v > mine * 1.05 ? ' up' : v < mine * 0.95 ? ' down' : '';
      return `<span class="st${cls}" title="${mk ? MK[mk] : 'Item level'}${l.stats?.req ? ', requires level ' + l.stats.req : ''}">${v == null ? '—' : esc(mk ? Math.round(v) : v)}<small>${mk ? MK[mk] : 'ilvl'}${l.stats?.req ? ' · lv ' + l.stats.req : ''}</small></span>`; };
    // one line per listing: equal prices can hide very different items (the DPS column shows the better buy)
    const PURSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.2 2.2h5.6L9.4 4.6c2.9 1 4.6 3.7 4.6 6.3 0 2.5-2.4 3.4-6 3.4s-6-.9-6-3.4c0-2.6 1.7-5.3 4.6-6.3z" fill="currentColor"/><path d="M5.6 4.9h4.8" stroke="#2a1608" stroke-width="1.1" stroke-linecap="round"/></svg>';
    const listing = l => { const person = l.whisper ? l : null; return `<div class="pc-l">
        ${l.icon ? `<img class="ic" src="${esc(l.icon)}" alt="">` : '<span></span>'}
        <span class="pr">${own(l.amount, l.currency)}</span>${stat(l)}
        <span class="who"><i class="${l.instant ? 'instant' : esc(l.online)}" title="${l.instant ? 'Instant buyout' : l.online === 'offline' ? 'In person, seller offline' : 'In person, seller online'}"></i>${l.instant ? 'Instant' : esc(l.seller)}</span>
        <span class="end">${l.indexed ? ago(l.indexed) : ''}${l.instant ? `<a class="go" href="${esc(r.url)}" data-ext target="_blank" rel="noopener" title="Open this search on the trade site, where you can travel to the seller's hideout">${PURSE}Travel</a>`
          : person ? `<button data-whisper="${esc(person.whisper)}" title="Copy the trade message for ${esc(person.seller)}">Whisper</button>` : ''}</span>
        ${l.mods?.length ? `<div class="pc-peek"><b>${esc(l.name)}</b>${l.mods.map(m => `<div>${esc(m)}</div>`).join('')}</div>` : ''}</div>`; };
    const tiled = id => tileRows.some(x => x.m.id === id);
    const facts = [it.name ? esc(it.base) : '', it.ilvl && !tiled('type.ilvl') && `ilvl <b>${it.ilvl}</b>`, it.req && !tiled('req.lvl') && `req <b>${it.req}</b>`, it.quality && !tiled('type.quality') && `q <b>${it.quality}%</b>`, it.stack > 1 && `stack <b>${it.stack}</b>`, it.corrupted && '<span class="bad">Corrupted</span>'].filter(Boolean);
    const wikiName = it.rarity === 'Unique' && it.name ? it.name : it.base;
    const unitBtn = `<span class="unit pc-seg">${['auto', 'exalted', 'divine', 'chaos'].map(id => `<button data-unit="${id}" class="${PC.priceIn === id ? 'on' : ''}" title="Show prices in ${CURRENCIES[id]}">${id === 'auto' ? 'Auto' : SHORT[id]}</button>`).join('')}</span>`;
    dropKeys();
    el.innerHTML = `<div class="pc">
      <div class="pc-plate ${RARITY[it.rarity] || (r.market ? 'c' : 'n')}"><i class="pc-gem" title="${esc(it.rarity || '')}"></i>
        ${r.icon ? `<span class="pc-art"><img src="${esc(r.icon)}" alt=""></span>` : ''}
        <div class="pc-name"><h3 title="${esc(it.name || it.base)}">${esc(it.name || it.base)}</h3>${facts.length ? `<div class="base">${facts.join(' · ')}</div>` : ''}</div>
        <div class="pc-links"><a class="pc-chip" href="https://www.poe2wiki.net/wiki/${encodeURIComponent(wikiName.replace(/ /g, '_'))}" data-ext target="_blank" rel="noopener">Wiki</a><a class="pc-chip" href="https://poe2db.tw/us/${encodeURIComponent(wikiName.replace(/ /g, '_'))}" data-ext target="_blank" rel="noopener">poe2db</a></div>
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
        ${tileRows.length ? `<div class="pc-rows pc-base">${levels.length ? `<div class="pc-pair">${levels.map(row).join('')}</div>` : ''}${stats.length ? `<div class="pc-grid">${stats.map(row).join('')}</div>` : ''}</div>` : ''}` : ''}
      ${it.trialGuide ? (() => { const x = rows.find(x => x.m.id === 'misc.area_level'); return trialBlock(it, x && val(mins, x.i, x.m.min), x && val(maxes, x.i, x.m.max)); })() : ''}
      ${mainRows.length && !r.market ? `
        <div class="pc-sec"><span>Modifiers</span><span class="pc-seg"><button data-swap class="${swapMode ? 'on' : ''}" title="When on, click a modifier to replace it with another one in the search">Swap</button></span><span class="seg pc-seg"><button data-mode="close" class="${broad ? '' : 'on'}" title="Rolls at least 90% as good as yours">Close</button><button data-mode="broad" class="${broad ? 'on' : ''}" title="Rolls at least 80% as good as yours, and one of your modifiers may be missing">Broad</button></span></div>
        <div class="pc-rows">${mainRows.map((x, k) => (k && grp(mainRows[k - 1]) !== grp(x) ? '<i class="pc-split"></i>' : '') + row(x)).join('')}</div>
        ` : ''}
      ${r.market ? '' : `<div class="pc-mores">${hiddenCount && mainRows.length ? `<button class="pc-more" data-more>▾ Show ${hiddenCount} hidden line${hiddenCount > 1 ? 's' : ''}</button>` : ''}${opts.gear && body.text && !way && it.ilvl && ['Normal', 'Magic', 'Rare'].includes(it.rarity) ? '<button class="pc-more" data-gear title="How good this item is for you, and what it can still roll">Gear check ›</button>' : ''}</div>`}
      ${itemRows.length && !r.market ? `<div class="pc-flags">${itemRows.map(row).join('')}</div>` : ''}
      <p class="pc-note" data-dirty ${dirty ? '' : 'hidden'}>Changed. Press Search for an updated price.</p>
      <div class="pc-act">${r.market ? '' : `<button class="pc-go" data-go${el._pcBusy ? ' disabled' : ''}>Search</button>`}
        <a href="${esc(r.url)}" data-ext target="_blank" rel="noopener">Trade site ↗</a></div>
      ${r.market ? '' : `<div class="pc-lf"><span>Sellers</span><span class="pc-seg">${Object.entries(SELLERS).map(([k, t]) => `<button data-status="${k}" class="${status === k ? 'on' : ''}">${t}</button>`).join('')}</span>
        <span>Listed</span><span class="pc-seg">${Object.entries(LISTED).map(([k, t]) => `<button data-listed="${k}" class="${listed === k ? 'on' : ''}">${t}</button>`).join('')}</span></div>`}
      ${r.listings.length ? `<div class="pc-list" data-list ${opts.showListings ? '' : 'hidden'}><div class="pc-l hd"><span></span><span>Price</span><span>${mk ? MK[mk] : 'ilvl'}</span><span>Seller</span><span>Listed</span></div>${r.listings.map(listing).join('')}</div>` : ''}
    </div>`;
    const $ = s => el.querySelector(s);
    if (r.market) trend($('[data-trend]'), it.name || it.base);
    const changed = () => { dirty = el._pcDirty = true; $('[data-est]').classList.add('dim'); const n = $('[data-dirty]'); n.textContent = 'Changed. Press Search for an updated price.'; n.hidden = false; };
    const turnOn = (rw, i) => { if (!on.has(i)) { on.add(i); rw.classList.add('on'); } };
    el.querySelectorAll('[data-i]').forEach(rw => {
      const i = +rw.dataset.i, m = it.mods[i];
      const swappable = m.type !== 'item' && !m.pseudo && !m.prop;
      if (swappable) rw.addEventListener('click', e => { if (swapMode && !e.target.closest('[data-b]')) { e.stopImmediatePropagation(); openPick(rw, i, m); } });
      if (!m.id) return;
      rw.addEventListener('click', e => { if (e.target.closest('[data-b]') || (swapMode && swappable)) return; on.has(i) ? on.delete(i) : on.add(i); rw.classList.toggle('on', on.has(i)); changed(); });
      rw.querySelectorAll('[data-b]').forEach(bx => {
        const isMin = bx.dataset.b === 'min', store = isMin ? mins : maxes;
        const show = () => { const v = val(store, i, isMin ? m.min : m.max); bx.value = v == null ? '' : nice(v); bx.classList.toggle('set', Number.isFinite(store[i])); };
        bx.addEventListener('wheel', e => {
          e.preventDefault();
          const cur = val(store, i, isMin ? (m.min ?? m.value) : (m.max ?? m.value ?? m.min)) ?? 0, step = Math.abs(m.value ?? cur) >= 100 ? 5 : Number.isInteger(+cur) ? 1 : 0.1;
          store[i] = Math.round((+cur + (e.deltaY < 0 ? step : -step)) * 10) / 10;
          turnOn(rw, i); show(); changed(); // changing a value switches the line on, like Exiled Exchange
        }, { passive: false });
        bx.addEventListener('contextmenu', e => { e.preventDefault(); delete store[i]; show(); changed(); });
        bx.addEventListener('mousedown', e => {
          if (document.activeElement === bx || e.button !== 0) return;
          e.preventDefault();
          takeKeys(bx).then(() => bx.select());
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
          cancel = false; show(); freeKeys();
        });
      });
    });
    $('[data-swap]')?.addEventListener('click', e => { swapMode = !swapMode; e.target.classList.toggle('on', swapMode); el.querySelector('.pc-pick')?.remove(); freeKeys(); });
    // the picker: a search box over the trade site's list for this kind of line; picking one searches again with it
    function openPick(rw, i, m) {
      const open = el.querySelector('.pc-pick'); open?.remove(); if (open && open._i === i) return freeKeys();
      const group = ['implicit', 'rune', 'enchant'].includes(m.type) ? m.type : 'explicit';
      const p = document.createElement('div'); p.className = 'pc-pick'; p._i = i;
      p.innerHTML = '<input placeholder="Search ' + (group === 'explicit' && m.affix ? (m.affix === 'P' ? 'prefixes' : 'suffixes') + ' for ' + esc(it.base || 'this item') : group + ' modifiers') + '…" spellcheck="false" maxlength="60"><ul><p>Loading…</p></ul>';
      rw.after(p); const q = p.querySelector('input'), ul = p.querySelector('ul'); takeKeys(q);
      q.addEventListener('mousedown', e => { if (document.activeElement !== q && e.button === 0) { e.preventDefault(); takeKeys(q); } }); q.addEventListener('blur', freeKeys);
      ul.addEventListener('mousedown', e => { if (e.target.closest('li')) e.preventDefault(); }); // the search box keeps the keyboard until a line is picked
      const go = id => { if (id) { if (!swaps[i] && !on.has(i)) wasOff[i] = true; swaps[i] = id; on.add(i); } else { delete swaps[i]; if (wasOff[i]) on.delete(i); else on.add(i); delete wasOff[i]; } delete mins[i]; delete maxes[i];
        check(el, { ...body, picked: [...on], mins, maxes, broad, status, listed, sameBase, swaps, wasOff }, { ...opts }); };
      const lk = [group, it.base || '', m.affix || ''].join('|'), list = statLists[lk] = statLists[lk] || fetch('/api/stat-list?' + new URLSearchParams({ group, base: it.base || '', slot: m.affix || '' }), { headers: { 'x-lootsmith-token': TOKEN } }).then(x => { if (!x.ok) throw new Error('refused'); return x.json(); });
      list.catch(() => { delete statLists[lk]; }); // a failed answer isn't kept: opening the list again asks again
      const show = async () => { let all; try { all = await list; } catch { ul.innerHTML = '<p>The list could not be loaded. Click the line twice to try again.</p>'; return; }
        const w = q.value.toLowerCase().split(/\s+/).filter(Boolean);
        const hit = all.filter(e => w.every(x => e.text.toLowerCase().includes(x))).slice(0, 80);
        ul.innerHTML = (swaps[i] ? '<li class="back" data-back>↶ Back to this item’s own line</li>' : '') + (hit.length ? hit.map(e => `<li data-id="${esc(e.id)}">${esc(e.text)}</li>`).join('') : '<p>No modifier matches.</p>'); };
      q.addEventListener('input', show); q.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); p.remove(); freeKeys(); } });
      ul.addEventListener('click', e => { const li = e.target.closest('li'); if (!li) return; const back = 'back' in li.dataset; p.remove(); freeKeys(); const own = m.own || m.text, now = back ? own : li.textContent, pd = it.mods.findIndex(x => x.id === 'equipment.pdps' && !x.optional); rw.querySelector('.tx').textContent = now;
        if (pd >= 0 && /Physical Damage/.test(own)) /Physical Damage/.test(now) ? on.add(pd) : on.delete(pd); // "what if this were fire": don't ask for the old Physical DPS
        go(back ? null : li.dataset.id); });
      show();
    }
    el.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { broad = b.dataset.mode === 'broad'; el.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('on', x === b)); changed(); }));
    el.querySelectorAll('[data-unit]').forEach(b => b.addEventListener('click', () => { setPriceIn(b.dataset.unit); draw(el, { ...r, broad }, { ...body, picked: [...on], mins, maxes, status, listed, sameBase, swaps }, { ...opts, showListings: !$('[data-list]')?.hidden, dirty }); }));
    $('[data-gear]')?.addEventListener('click', () => opts.gear(body.text));
    $('[data-more]')?.addEventListener('click', e => { showHidden = !showHidden; el.querySelectorAll('.pc-r').forEach(rw => { if (it.mods[+rw.dataset.i]?.hidden) rw.hidden = !showHidden && !on.has(+rw.dataset.i); }); const n = el.querySelectorAll('.pc-r[hidden]').length; e.target.textContent = showHidden || !n ? '▴ Hide them again' : `▾ Show ${n} hidden line${n > 1 ? 's' : ''}`; });
    el.querySelectorAll('[data-base]').forEach(b => b.addEventListener('click', () => { sameBase = b.dataset.base === '1'; el.querySelectorAll('[data-base]').forEach(x => x.classList.toggle('on', x === b)); changed(); }));
    const seg = (attr, set) => el.querySelectorAll(`[data-${attr}]`).forEach(b => b.addEventListener('click', () => {
      set(b.dataset[attr]); localStorage.setItem('lootsmith.' + attr, b.dataset[attr]);
      el.querySelectorAll(`[data-${attr}]`).forEach(x => x.classList.toggle('on', x === b)); changed();
    }));
    seg('status', v => { status = v; }); seg('listed', v => { listed = v; });
    $('[data-go]')?.addEventListener('click', () => {
      if (!dirty) { const t = el.querySelectorAll('[data-list]'); if (t.length) t.forEach(x => { x.hidden = false; }); else check(el, body, { ...opts, showListings: true }); return; }
      check(el, { ...body, picked: [...on], mins, maxes, broad, status, listed, sameBase, swaps }, { ...opts, showListings: true });
    });
    // marking a waystone modifier only redraws this block: no new search
    const wireWay = () => el.querySelectorAll('[data-avoid]').forEach(b => b.addEventListener('click', () => {
      const av = avoided(), k = b.dataset.avoid; av.has(k) ? av.delete(k) : av.add(k);
      localStorage.setItem('lootsmith.avoid', JSON.stringify([...av]));
      $('[data-way]').outerHTML = wayBlock(it); wireWay();
    }));
    wireWay();
    // a trials range sets the Area level line to it, ready to search
    el.querySelectorAll('[data-trial]').forEach(b => b.addEventListener('click', () => {
      const i = it.mods.findIndex(m => m.id === 'misc.area_level'), rw = el.querySelector(`[data-i="${i}"]`); if (!rw) return;
      const [lo, hi] = b.dataset.trial.split(',').map(Number); mins[i] = lo; maxes[i] = hi; turnOn(rw, i);
      rw.querySelectorAll('[data-b]').forEach(bx => { bx.value = bx.dataset.b === 'min' ? lo : hi; bx.classList.add('set'); });
      el.querySelectorAll('[data-trial]').forEach(x => x.classList.toggle('pick', x === b)); changed();
    }));
    el.querySelectorAll('[data-whisper]').forEach(b => b.addEventListener('click', () => {
      const t = b.dataset.whisper; (window.lootsmith?.copy ? Promise.resolve(window.lootsmith.copy(t)) : navigator.clipboard.writeText(t)).then(() => { b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Whisper'; }, 1500); });
    }));
    el.querySelectorAll('[data-ext]').forEach(a => a.addEventListener('click', e => { if (opts.open) { e.preventDefault(); opts.open(a.href); } }));
  }

  window.PC = { check, gear, mine, minePage, gearScore, chanceAt, fmt, html, listAt, esc, CURRENCIES, setCurrencies, setPriceIn, get priceIn() { return priceIn; } };
})();
