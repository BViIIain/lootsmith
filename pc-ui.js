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
  const CORRUPT = { any: ['Any', 'Corrupted or not'], no: ['No', 'Only items that are not corrupted'], yes: ['Yes', 'Only corrupted items, once or twice'], twice: ['Twice', 'Only items corrupted twice'] };
  const RARITIES = { normal: 'Normal', magic: 'Magic', rare: 'Rare', nonunique: 'Any rarity' };
  const RARITY = { Normal: 'n', Magic: 'm', Rare: 'r', Unique: 'u', Gem: 'g', Currency: 'c' };
  // a listing's own price ("5 ex") with its currency picture when known
  const own = (amount, id) => { const c = cur[id]; return `<span class="cv">${num(amount)}${c?.icon ? `<img src="${esc(c.icon)}" alt="${esc(CUR[id] || id)}" title="${esc(CUR[id] || id)}">` : ' ' + esc(CUR[id] || id)}</span>`; };

  document.head.insertAdjacentHTML('beforeend', `<style>
    .pc { --mod:#9a9aff; --line:#ffffff12; --card:#ffdcaa0f; --well:#0b0807;
      display:flex; flex-direction:column; gap:8px; font-size:13.5px; }
    .pc [hidden] { display:none !important; }
    .pc .cv, .cv { display:inline-flex; align-items:center; gap:2px; white-space:nowrap; }
    .pc .cv img, .cv img { width:1.3em; height:1.3em; object-fit:contain; vertical-align:middle; filter:drop-shadow(0 1px 1px #000); }

    /* the item: its picture and name, in its rarity's colour */
    .pc-plate { --rc:#c8c8c8; display:flex; align-items:center; gap:11px; padding:9px 12px; border-radius:12px; background:linear-gradient(100deg, color-mix(in srgb, var(--rc) 15%, #1c1714), #1c1714 65%); }
    .pc-plate.m { --rc:#8888ff; } .pc-plate.r { --rc:#ffff77; } .pc-plate.u { --rc:#d27a3c; } .pc-plate.g { --rc:#1ba29b; } .pc-plate.c { --rc:#c9b78a; }
    .pc-art { flex:none; width:38px; height:38px; display:grid; place-items:center; }
    .pc-art img { max-width:38px; max-height:38px; }
    .pc-name { flex:1; min-width:0; }
    .pc-name h3 { display:flex; align-items:center; gap:7px; margin:0; font:700 17px/1.15 var(--display); color:var(--rc); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .pc-name .base { color:#a8987a; font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .pc-name .base b { color:#e8dcc0; font-weight:700; } .pc-name .base .bad { color:#e0603a; font-weight:700; }
    .pc-links { display:flex; flex-direction:column; gap:3px; }
    .pc-chip { display:inline-flex; align-items:center; justify-content:center; padding:2px 9px; border-radius:7px; font-size:11.5px; font-weight:600; color:#eadcc2; background:#ffffff14; border:0; text-decoration:none; white-space:nowrap; }
    :is(a, button).pc-chip:hover { color:#fff; background:#ffffff26; }

    /* value card */
    .pc-val { padding:8px 12px 7px; border-radius:12px; background:var(--card); transition:opacity .2s; }
    .pc-val.dim { opacity:.45; }
    .pc-val .vt { display:flex; align-items:center; gap:8px; }
    .pc-val .big { font:700 25px/1 var(--text); color:#ffe6b3; }
    .pc-val .unit { margin-left:auto; }
    .pc-tagx { display:inline-flex; align-items:center; gap:5px; padding:1px 8px 1px 6px; border-radius:999px; font-size:11.5px; color:var(--bone); background:#ffffff12; white-space:nowrap; }
    .pc-tagx i { width:7px; height:7px; border-radius:50%; background:#e4a07f; box-shadow:0 0 6px #e4a07f; }
    .pc-tagx.high i { background:#8fbf6a; box-shadow:0 0 6px #8fbf6a; } .pc-tagx.medium i { background:var(--gold); box-shadow:0 0 6px var(--gold); }
    .pc-tagx.broad { color:var(--gold-hi); cursor:help; }
    .pc-val .sub { margin-top:3px; color:var(--ash); font-size:12px; display:flex; flex-wrap:wrap; justify-content:space-between; gap:0 8px; }
    .pc-val .sub b { color:var(--bone); font-weight:600; }
    .pc-strip { position:relative; height:14px; margin:4px 4px 0; }
    .pc-strip::before { content:''; position:absolute; left:0; right:0; top:50%; height:1px; background:linear-gradient(90deg, #ffffff10, #ffffff26, #ffffff10); }
    .pc-strip .dot { position:absolute; top:50%; width:8px; height:8px; margin:-4px 0 0 -4px; border-radius:50%; background:#c9a86a99; box-shadow:0 0 0 1.5px #14110c; }
    .pc-strip .mk { position:absolute; top:0; bottom:0; width:1.5px; margin-left:-.75px; background:var(--gold-hi); box-shadow:0 0 8px #e6c98d99; }
    .pc-strip .mk::before { content:''; position:absolute; top:-3px; left:-3px; width:6px; height:6px; transform:rotate(45deg); background:var(--gold-hi); }
    .pc-sim { display:flex; align-items:center; gap:10px; margin-top:7px; padding-top:7px; border-top:1px solid var(--line); color:var(--bone); font-size:12.5px; line-height:1.35; } .pc-sim > span { flex:1; min-width:0; } .pc-sim b { color:#ffe6b3; } .pc-sim small { display:block; color:var(--ash); font-size:11.5px; } .pc-sim button { flex:none; }
    .pc-none { padding:22px 16px; border-radius:12px; background:var(--card); text-align:center; color:var(--ash); font-size:13px; line-height:1.45; } .pc-none strong { display:block; margin-bottom:3px; color:#f2ece2; font:700 17px/1.3 var(--display); } .pc-none button { margin-top:10px; }
    .pc-val.dim ~ :is(.pc-list, .pc-page) { opacity:.45; } .pc-busy :is(.pc-list, .pc-page, .pc-none) { opacity:.35; pointer-events:none; }
    .pc-l .who small { display:block; margin-top:-1px; color:#9a8d7c; font-size:10.5px; line-height:1.2; } .pc-l .who small.hi { color:#a9cf8a; }
    .pc-msg { color:var(--ash); font-size:13px; line-height:1.4; }
    .pc-trials { display:flex; flex-wrap:wrap; align-items:center; gap:4px 6px; margin:-2px 3px 0; font-size:11.5px; color:#a8987a; }
    .pc-trials button { padding:2px 9px; border:1px solid transparent; border-radius:8px; background:#ffffff12; color:#e0d8cc; font:inherit; font-weight:500; cursor:pointer; }
    .pc-trials button:hover { background:#ffffff21; color:#fff; }
    .pc-trials button.on { background:#c4532c59; color:#fff1e4; }
    .pc-trials button.pick { border-color:#e0b25a; box-shadow:0 0 0 1px #e0b25a55; color:#ffe9b8; }
    .pc-note { margin:0; padding:6px 10px; border-radius:10px; color:var(--bone); font-size:12.5px; background:#c98a3f24; }
    .pc-spark { width:100%; height:40px; display:block; margin-top:6px; }

    /* modifier lines: flat rows, min and max boxes on the right */
    .pc-sec { display:flex; align-items:center; gap:8px; margin:2px 2px -3px; color:#fff3dc; font:600 14px var(--text); }
    .pc-sec > span:first-child { margin-right:auto; }
    .pc-seg { display:inline-flex; padding:2px; border-radius:9px; background:var(--well); }
    .pc-seg button { border:0; border-radius:7px; padding:2px 9px; font:500 12px var(--text); color:#c9beae; background:none; cursor:pointer; } .pc-seg button:hover { color:#fff3dc; background:#ffffff14; }
    .pc-pick { margin:2px 0 6px; border-radius:12px; background:#1c1714; overflow:hidden; }
    .pc-pick input { width:100%; box-sizing:border-box; border:0; border-bottom:1px solid var(--line); padding:8px 11px; background:var(--well); color:#f0e6d8; font:500 12px var(--text); outline:none; }
    .pc-pick ul { list-style:none; margin:0; padding:0; max-height:180px; overflow-y:auto; }
    .pc-pick li { padding:3px 8px; font:12px var(--text); color:#d8d4dc; cursor:pointer; } .pc-pick li:hover, .pc-pick li.back { color:#f0c878; } .pc-pick li:hover { background:#2a1f14; }
    .pc-pick p { margin:0; padding:5px 8px; font:12px var(--text); color:#9a8f80; }
    .pc-r.sw .tx { font-style:italic; }
    /* the gear check's sections: one panel each, with a bar to open and close it. A smaller bar inside for a part of it. */
    .pc-fold { border-radius:12px; background:var(--card); } .pc-fold > summary { margin:0; padding:7px 11px; list-style:none; cursor:pointer; border-radius:12px; background:#ffdcaa1a; } .pc-fold[open] > summary { border-radius:12px 12px 0 0; } .pc-fold > summary:hover { background:#ffdcaa29; }
    .pc-fold > summary::before { content:'▸'; flex:none; width:9px; color:#dcb774; font-size:12px; } .pc-fold[open] > summary::before { content:'▾'; } .pc-fold > :is(.pc-gear, .pc-can, .pc-worn) { margin:0; background:none; } .pc-fold > .pc-add { margin:4px 11px 11px; } .pc-fold > :is(.pc-hint, .pc-note) { margin:8px 11px; }
    .pc-fold .pc-fold { border-radius:0; background:none; } .pc-fold .pc-fold > summary { padding:6px 11px; border-radius:0; background:#ffdcaa0d; color:#e6c98d; font-size:13px; } .pc-fold .pc-fold + .pc-fold { border-top:1px solid #ffffff24; } .pc-fold > .pc-buys { margin:0; padding:8px 11px; border-top:1px solid var(--line); }
    [data-coin] { cursor:help; } [data-coin]:hover { text-decoration:underline dotted #dcb774; text-underline-offset:3px; } .pc-peek.coin { display:block; }
    /* what can still roll: closed until asked for, then a list that scrolls inside its own box */
    .pc-guides { display:contents; }
    .pc-guide details + details { border-top:1px solid var(--line); }
    .pc-guide summary { display:flex; align-items:center; gap:8px; padding:6px 11px; cursor:pointer; list-style:none; color:#e9e2d8; } .pc-guide summary:hover { background:#ffffff09; }
    .pc-guide summary::before { content:'▸'; flex:none; width:9px; color:#a8987a; } .pc-guide details[open] > summary::before { content:'▾'; }
    .pc-guide summary > span { flex:1; min-width:0; } .pc-guide summary > .pc-ttl { display:flex; align-items:center; } .pc-ttl > span { min-width:0; } .pc-ttl small { display:block; font-size:12px; color:#a8987a; } .pc-guide .pc-ttl small b { color:#cfc3b0; font-weight:500; } .pc-ttl > :is(i, img) { flex:none; } .pc-guide summary b { color:#fff3dc; font-weight:600; } .pc-guide summary em { flex:none; font-style:normal; font-weight:700; color:#9fd07a; } .pc-guide summary i { font-style:normal; font-size:11px; padding:1px 7px; margin-right:6px; border-radius:999px; color:#17110b; background:#dcb774; font-weight:700; }
    .pc-gear.pc-guide details p { margin:0; padding:0 11px 7px; color:#b9ad9a; font-size:12px; line-height:1.4; }
    .pc-guide summary img { width:20px; height:20px; object-fit:contain; vertical-align:-5px; margin-right:6px; } .pc-buy { display:flex; align-items:center; gap:8px; margin:0 11px 6px; font-size:12.5px; } .pc-buy img { flex:none; width:22px; height:22px; object-fit:contain; } .pc-buy > b { flex:1; min-width:0; color:#e9e2d8; font-weight:500; } .pc-buy .cv { flex:none; }
    .pc-buy .pc-peek img { width:16px; height:16px; } .pc-gear .pc-buy .pc-peek p { padding:0; } .pc-peek.c { --rc:#d8b878; } .pc-buy .pc-peek .use { color:#a9a29a; font-style:italic; }
    .pc-picks { max-height:270px; overflow-y:auto; margin:0 11px 8px; border-radius:9px; background:var(--card); } .pc-buy.pick + .pick { border-top:1px solid var(--line); } .pc-buy.pick:hover { background:#ffffff09; } .pc-buy.pick { display:grid; grid-template-columns:22px minmax(0, 1fr) auto auto; gap:0 8px; margin:0; padding:5px 9px; } .pc-buy.pick > img { grid-row:1 / 3; } .pc-buy.pick > b { grid-column:2; color:#a8987a; } .pc-buy.pick > small { grid-area:2 / 2; color:#a8987a; font-size:12px; } .pc-buy.pick > small span { display:block; } .pc-buy.pick > .cv, .pc-buy.pick > span { grid-area:1 / 3 / 3; } .pc-buy.pick > button { grid-area:1 / 4 / 3; } .pc-buy.pick.want > b { color:#fff3dc; } .pc-buy.pick.want > small { color:#e9f3dc; }
    .pc-nobuy .pick > :is(img, span, button) { display:none; } .pc-nobuy :is(.pc-buy:not(.pick), .pc-guide summary img) { display:none; } .pc-buys { display:flex; justify-content:flex-end; margin:6px 2px 0; }
    .pc-omns { margin:0 11px 8px; border-radius:9px; background:var(--card); overflow:hidden; font-size:12.5px; } .pc-omn { display:grid; grid-template-columns:minmax(0, 1fr) 64px 48px; gap:0 6px; padding:5px 10px 5px 8px; align-items:center; border-left:3px solid transparent; } .pc-omn + .pc-omn { border-top:1px solid var(--line); } .pc-omn:not(.head, .grp):hover { background:#ffffff09; } .nohit .pc-omn { grid-template-columns:minmax(0, 1fr) 0 48px; } .nolose .pc-omn { grid-template-columns:minmax(0, 1fr) 64px 0; } .nohit.nolose .pc-omn { grid-template-columns:minmax(0, 1fr); }
    .pc-omn b { color:#e9e2d8; font-weight:500; } .pc-omn small { display:block; color:#a8987a; font-size:12px; line-height:1.35; } .pc-omn em { font-style:normal; font-weight:600; text-align:right; color:#9fd07a; } .pc-omn em.risk { color:#e59a84; } .pc-omn.on { border-left-color:#e0843f; background:linear-gradient(90deg, #c4532c4d, #c4532c0d); } .pc-omn.on b { color:#fff3dc; font-weight:600; } .pc-omn.head { color:#a8987a; }
    .pc-omn.grp { background:#ffdcaa12; } .pc-omn.grp b { color:#fff3dc; font-weight:600; } .pc-omn.in { padding-left:33px; } .pc-omn > span:has(> .tg) { display:flex; align-items:center; gap:8px; } .pc-omn .tg, .pc-guide details li > i:is(.P, .S) { flex:none; width:17px; text-align:center; font:700 10.5px/16px var(--text); border-radius:4px; color:#0f0d10; } .pc-omn .tg.P, .pc-guide details li > i.P { background:#dcc05e; } .pc-omn .tg.S, .pc-guide details li > i.S { background:#86bd7c; } .pc-omn.head em { font-weight:500; }
    .pc-need { max-height:190px; overflow-y:auto; margin-bottom:6px; } .pc-gear.pc-guide > p.pc-sub { margin-top:4px; } .pc-sub b { color:#fff3dc; } .pc-later li { display:flex; align-items:center; gap:6px; } .pc-later li img { width:20px; height:20px; object-fit:contain; } .pc-later li span { flex:1; min-width:0; } .pc-later li em { flex:none; max-width:55%; text-align:right; font-style:normal; }
    .pc-guide summary i.opt { color:#e9e2d8; background:#ffffff1f; } .pc-gear.pc-guide > p.done { color:#e9e2d8; }
    .pc-gear.pc-guide details p.risk { color:#e59a84; } .pc-guide summary em.luck { color:#e3bd79; } .pc-guide summary em.risk { color:#ff8a70; } .pc-guide summary em.no { color:#a8987a; }
    .pc-guide details ul { max-height:190px; overflow-y:auto; margin:0 11px 8px; border-radius:9px; background:var(--card); } .pc-guide details li { padding:4px 9px; font-size:12.5px; color:#b9ad9a; } .pc-guide details li + li { border-top:1px solid var(--line); } .pc-guide details li.want { color:#f1eadf; }
    .pc-guide details li > i { flex:none; width:12px; font-style:normal; font-weight:700; } .pc-guide details li em { flex:none; font-style:normal; } .pc-gear.pc-guide details li > span { flex:1; min-width:0; }
    .pc-can { margin:4px 2px 0; border-radius:12px; background:var(--card); overflow:hidden; font:12px var(--text); }
    .pc-can input { width:100%; box-sizing:border-box; border:0; border-bottom:1px solid var(--line); padding:8px 11px; background:var(--well); color:#f0e6d8; font:500 12px var(--text); outline:none; }
    .pc-can > div { max-height:300px; overflow-y:auto; }
    .pc-can h4 { position:sticky; top:0; display:flex; justify-content:space-between; margin:0; padding:6px 11px; background:#28211b; font:600 13px var(--text); }
    .pc-can h4.P { color:#f0d270; } .pc-can h4.S { color:#8fd68c; } .pc-can h4 small { font:400 11px var(--text); letter-spacing:0; color:#a8987a; }
    .pc-can ul { list-style:none; margin:0; padding:0; }
    .pc-can li { display:flex; justify-content:space-between; gap:10px; padding:4px 11px; color:#d8d4dc; } .pc-can li:hover { background:#2a1f14; }
    .pc-can li b { flex:none; color:#e8dcc0; } .pc-can li i { font-style:normal; font-weight:400; color:#8f8474; }
    .pc-can li em { display:inline-block; min-width:52px; margin-left:8px; text-align:right; font-style:normal; font-weight:500; color:#c9b27c; }
    .pc-can > small { display:block; padding:6px 11px; border-bottom:1px solid var(--line); color:#a8987a; font:11px/1.35 var(--text); }
    .pc-star { flex:none; width:22px; height:20px; padding:0; border-radius:7px; border:0; background:#ffffff12; color:#a39684; font-size:13px; line-height:1; cursor:pointer; }
    .pc-star:hover { color:#f0d270; background:#ffffff21; } .pc-star.on { color:#f0d270; background:#c9a86a3d; }
    .pc-verdict { display:flex; align-items:baseline; gap:10px; color:#cfc4ae; font:13px/1.35 var(--text); } .pc-verdict b { flex:none; font:700 23px/1.1 var(--text); color:#e6c98d; }
    .pc-verdict.great b { color:#9fd07a; } .pc-verdict.good b { color:#f0d270; } .pc-verdict.weak b { color:#d8937f; }
    .pc-sec .room { margin-left:auto; font:500 12px var(--text); font-style:normal; letter-spacing:0; color:#c9b27c; }
    .pc-gear { font:12.5px var(--text); border-radius:12px; background:var(--card); overflow:hidden; }
    .pc-hint { margin:4px 2px; font:12px/1.4 var(--text); color:#a8987a; }
    .pc-lost { display:flex; flex-wrap:wrap; gap:4px 14px; margin:8px 0; padding:9px 12px; border-radius:12px; background:color-mix(in srgb, #ee6c3c 20%, var(--card)); color:#f3ece2; font:13px/1.4 var(--text); } .pc-lost b { flex-basis:100%; color:#ffb08c; } .pc-lost em { font-style:normal; font-weight:700; color:#ffb08c; } .pc-lost small { flex-basis:100%; color:#cfc4b4; font-size:12px; }
    .pc-worn { margin-top:6px; border-radius:12px; background:var(--card); overflow:hidden; font:12.5px var(--text); } .pc-worn > div { display:grid; grid-template-columns:1fr 62px 16px 62px 60px; gap:2px; align-items:center; padding:4px 11px; color:#e0d8cc; border-top:1px solid var(--line); }
    .pc-worn span { text-align:right; min-width:0; } .pc-worn span:first-child { text-align:left; } .pc-worn i { font-style:normal; text-align:center; color:#7d7060; } .pc-worn .hd { border:0; background:none; color:#a8987a; font-size:11.5px; } .pc-worn .tot { font-weight:700; } .pc-worn .up { color:#9fd07a; font-weight:700; } .pc-worn .dn { color:#e88672; font-weight:700; }
    .mg-top { display:flex; align-items:center; gap:11px; min-height:52px; padding:9px 12px; border-radius:12px; --rc:#5d8f9c; background:linear-gradient(100deg, color-mix(in srgb, var(--rc) 24%, #1b1b20), #1b1b20 75%); font:12.5px/1.4 var(--text); color:#cfc4ae; } .mg-top img { height:36px; max-width:60px; object-fit:contain; } .mg-top > div { flex:1; min-width:0; } .mg-top div > b { display:block; font:700 15px var(--display); }
    .mg-top:has(b.r) { --rc:#ffff77; } .mg-top:has(b.m) { --rc:#8888ff; } .mg-top:has(b.u) { --rc:#d27a3c; }
    .mg-top b.r, .mg-card.r h4 { color:#ffff77; } .mg-top b.m, .mg-card.m h4 { color:#8f8fff; } .mg-top b.u, .mg-card.u h4 { color:#e08a4a; } .mg-who { display:flex; align-items:center; justify-content:space-between; gap:8px; margin:8px 2px; font:12.5px var(--text); color:#a8987a; } .mg-who b { color:#e8dcc0; }
    .mg-sets { display:flex; align-items:center; gap:7px; margin:0 0 8px; font:500 12.5px var(--text); color:#a8987a; } .mg-sets button { padding:3px 14px; border-radius:8px; border:0; background:#ffffff14; color:#e8dcc0; font-weight:600; cursor:pointer; } .mg-sets button:is(.on, .on:hover) { background:#dcb774; color:#17110b; }
    .mg { display:grid; grid-template-columns:repeat(8,1fr); grid-template-rows:repeat(5,56px); gap:8px; grid-template-areas:"w w . h h . o o" "w w . h h . o o" "w w a b b r2 o o" "g g r1 b b bo bo bo" "g g be b b bo bo bo"; }
    .mg-box { position:relative; display:grid; place-items:center; min-width:0; min-height:0; padding:0; border:1px solid transparent; border-radius:10px; background:radial-gradient(circle at 50% 42%, #385058, #1b2226 95%) border-box; overflow:hidden; color:#a8987a; cursor:default; } .mg-box.e { background:linear-gradient(#5d8f9c26, #5d8f9c12); } .mg-box:hover { border-color:#c29a55; }
    .mg-box img { position:absolute; inset:5% 8% 12%; width:84%; height:83%; object-fit:contain; } .mg-box.two img { opacity:.25; } .mg-box span { padding:4px 4px 14px; font:600 11px var(--text); color:#e8dcc0; } .mg-box i { position:absolute; left:0; right:0; bottom:1px; text-align:center; font:500 10.5px var(--text); font-style:normal; text-shadow:0 0 3px #000,0 0 3px #000; } .mg-box.e i { top:0; bottom:0; display:grid; place-items:center; color:#8a7d6b; }
    .mg-box .mg-so { position:absolute; inset:0 0 12px; padding:0; display:flex; flex-flow:column wrap; align-content:center; align-items:center; justify-content:center; gap:4px; pointer-events:none; } .mg-so b { position:relative; display:grid; place-items:center; width:27px; height:27px; border-radius:50%; background:radial-gradient(circle,#241a12 45%,#0a0705); box-shadow:0 0 0 1.5px #9a7a45,0 0 0 2.5px #000,0 2px 6px #000; } .mg-box .mg-so img { position:static; width:23px; height:23px; }
    .mg-so b.j { width:34px; height:34px; background:url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20viewBox%3D%270%200%2048%2048%27%3E%3Cdefs%3E%3CradialGradient%20id%3D%27g%27%20cx%3D%27.35%27%20cy%3D%27.3%27%20r%3D%27.9%27%3E%3Cstop%20offset%3D%270%27%20stop-color%3D%27%23f3dc9a%27%2F%3E%3Cstop%20offset%3D%27.45%27%20stop-color%3D%27%23a57f3a%27%2F%3E%3Cstop%20offset%3D%271%27%20stop-color%3D%27%233d2a10%27%2F%3E%3C%2FradialGradient%3E%3CradialGradient%20id%3D%27e%27%20cx%3D%27.4%27%20cy%3D%27.32%27%20r%3D%27.8%27%3E%3Cstop%20offset%3D%270%27%20stop-color%3D%27%234fe08a%27%2F%3E%3Cstop%20offset%3D%27.45%27%20stop-color%3D%27%230d8a43%27%2F%3E%3Cstop%20offset%3D%271%27%20stop-color%3D%27%2302250f%27%2F%3E%3C%2FradialGradient%3E%3C%2Fdefs%3E%3Ccircle%20cx%3D%2724%27%20cy%3D%2724%27%20r%3D%2720.5%27%20fill%3D%27url(%23g)%27%20stroke%3D%27%23120b04%27%20stroke-width%3D%271.5%27%2F%3E%3Ccircle%20cx%3D%2724%27%20cy%3D%2724%27%20r%3D%2715.5%27%20fill%3D%27%23120c06%27%2F%3E%3Cpath%20d%3D%27M18.5%2010.8h11l7.7%207.7v11l-7.7%207.7h-11l-7.7-7.7v-11z%27%20fill%3D%27url(%23e)%27%2F%3E%3Cpath%20d%3D%27M20.8%2016.4h6.4l4.4%204.4v6.4l-4.4%204.4h-6.4l-4.4-4.4v-6.4zM18.5%2010.8l2.3%205.6M29.5%2010.8l-2.3%205.6M37.2%2018.5l-5.6%202.3M37.2%2029.5l-5.6-2.3M29.5%2037.2l-2.3-5.6M18.5%2037.2l2.3-5.6M10.8%2029.5l5.6-2.3M10.8%2018.5l5.6%202.3%27%20fill%3D%27%23ffffff14%27%20stroke%3D%27%23b9ffd6%27%20stroke-opacity%3D%27.38%27%20stroke-width%3D%27.8%27%2F%3E%3Cpath%20d%3D%27M19%2012.6h7l-7.8%207.8-3.4-3.4z%27%20fill%3D%27%23fff%27%20opacity%3D%27.3%27%2F%3E%3Cg%20fill%3D%27%23f0ddaa%27%20stroke%3D%27%232a1c0a%27%20stroke-width%3D%27.7%27%3E%3Ccircle%20cx%3D%2743.6%27%20cy%3D%2724.0%27%20r%3D%272.5%27%2F%3E%3Ccircle%20cx%3D%2737.9%27%20cy%3D%2737.9%27%20r%3D%272.5%27%2F%3E%3Ccircle%20cx%3D%2724.0%27%20cy%3D%2743.6%27%20r%3D%272.5%27%2F%3E%3Ccircle%20cx%3D%2710.1%27%20cy%3D%2737.9%27%20r%3D%272.5%27%2F%3E%3Ccircle%20cx%3D%274.4%27%20cy%3D%2724.0%27%20r%3D%272.5%27%2F%3E%3Ccircle%20cx%3D%2710.1%27%20cy%3D%2710.1%27%20r%3D%272.5%27%2F%3E%3Ccircle%20cx%3D%2724.0%27%20cy%3D%274.4%27%20r%3D%272.5%27%2F%3E%3Ccircle%20cx%3D%2737.9%27%20cy%3D%2710.1%27%20r%3D%272.5%27%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E") center/contain no-repeat; box-shadow:none; filter:drop-shadow(0 2px 4px #000); }
    .mg-box em { position:absolute; top:4px; right:4px; width:8px; height:8px; border-radius:50%; background:#d8937f; box-shadow:0 0 0 1px #000; } .mg-box em.good { background:#f0d270; } .mg-box em.great { background:#9fd07a; } .mg-box.sel { border-color:#f6e2a8; box-shadow:0 0 0 1px #f6e2a8; }
    .mg-box.lit { border:2px solid #f0a04a; box-shadow:0 0 14px #e0832f80; cursor:pointer; } .mg-box.lit i { color:#f6e2a8; } .mg-box.lit:hover { border-color:#ffd08a; } .mg-low { display:flex; gap:5px; justify-content:center; margin-top:9px; } .mg-low .mg-box { flex:0 1 50px; height:50px; } .mg-low u { flex:0 0 6px; }
    .mg-side .mg-box:not(.e) { cursor:pointer; } .mg-side .mg-card { margin-top:11px; } .mg-side .pc-hint { margin-top:11px; }
    .mg-pop { position:fixed; z-index:9998; width:290px; pointer-events:none; } .mg-pop .mg-card { box-shadow:0 10px 28px #000e; }
    .mg-card { padding:11px 14px; border:1px solid #ffffff1f; border-radius:12px; background:linear-gradient(150deg, color-mix(in srgb, var(--rc, #5d8f9c) 20%, #1c1c21), #1c1c21 60%); font:12.5px/1.45 var(--text); color:#d8d4dc; } .mg-card.r { --rc:#d8c93c; } .mg-card.m { --rc:#6f7dff; } .mg-card.u { --rc:#d2682c; } .mg-card h4 { margin:0; font:700 16px var(--display); color:#e8e0d0; } .mg-card p { margin:2px 0 0; color:#a8987a; font-size:12px; } .mg-card p.bad { color:#e88672; font-weight:700; } .mg-card p.great { color:#9fd07a; } .mg-card p.good { color:#f0d270; } .mg-card p.weak { color:#d8937f; } .mg-card p.at { margin-top:6px; }
    .mg-card dl, .mg-tot dl { margin:7px 0 0; padding-top:6px; border-top:1px solid var(--line, #ffffff14); } .mg-card dl div, .mg-tot dl div { display:flex; justify-content:space-between; gap:10px; } .mg-card dt, .mg-tot dt { color:#b8ab95; } .mg-card dd, .mg-tot dd { margin:0; font-weight:700; color:#f0e6d8; }
    .mg-card ul { list-style:none; margin:7px 0; padding:6px 0; border:solid var(--line, #ffffff14); border-width:1px 0; } .mg-card li { display:flex; align-items:baseline; gap:7px; padding:1px 0; } .mg-card li b { flex:none; min-width:24px; padding:0 4px; border-radius:3px; background:#ffffff12; color:#a8987a; font:700 10.5px/16px var(--text); text-align:center; } .mg-card li span { flex:1; min-width:0; } .mg-card li small { color:#8a7d6b; } .mg-card li em { font-style:normal; color:#c9b27c; }
    .mg-card li.P { color:#f0d270; } .mg-card li.S { color:#8fd68c; } .mg-card li.R { color:#93bdf2; } .mg-card li.P b { background:#dcc05e; color:#0f0d10; } .mg-card li.S b { background:#86bd7c; color:#0f0d10; } .mg-card li.R b { background:#86a9cf; color:#0f0d10; }
    .mg-up { margin-top:18px; padding-top:14px; border-top:1px solid #ffffff14; } .mg-up h4 { margin:0; font:600 15px var(--text); color:#fff4e0; } .mg-up > p { margin:3px 0 8px; } .mg-up ol { margin:0; padding:0; list-style:none; } .mg-up ol > li { display:grid; grid-template-columns:minmax(200px,270px) 110px minmax(0,1fr); gap:4px 16px; align-items:center; padding:8px 0; border-top:1px solid #ffffff10; font:14px/1.35 var(--text); } .mg-up small { display:block; color:#b8ab95; font-size:13px; }
    .mg-up button { display:grid; grid-template-columns:34px minmax(0,1fr); gap:10px; align-items:center; padding:3px 6px; text-align:left; background:none; border:1px solid transparent; border-radius:8px; color:inherit; font:inherit; cursor:pointer; } .mg-up button:is(:hover, :focus-visible) { border-color:#dcb774; } .mg-up button b { display:block; color:#fff4e0; } .mg-up img { width:34px; height:34px; object-fit:contain; } .mg-up em { font-style:normal; } .mg-up em b { display:block; } .mg-up em.great b { color:#8fbf6a; } .mg-up em.good b { color:#dcb774; } .mg-up em.weak b { color:#ff9d75; } .mg-up ul { display:flex; flex-wrap:wrap; gap:2px 16px; margin:0; padding:0; list-style:none; } .mg-up ul small { display:inline; color:#ff9d75; }
    .mg-page { display:grid; grid-template-columns:minmax(0,430px) minmax(260px,1fr) minmax(210px,280px); gap:22px; align-items:start; } .mg-page .mg-box { cursor:pointer; } .mg-page [data-drop] { margin-top:10px; } .mg-page .mg-card { font-size:14px; } .mg-tot h4 { margin:0; font:600 15.5px var(--text); color:#fff4e0; } .mg-tot { font:14px/1.6 var(--text); } @media (max-width:1250px) { .mg-page { grid-template-columns:minmax(0,430px) 1fr; } }
    .pc-add { position:relative; } .pc-add input { width:100%; box-sizing:border-box; padding:8px 11px; border:1px solid var(--line); border-radius:10px; background:var(--well); color:#f0e6d8; font:500 12.5px var(--text); outline:none; } .pc-add input:focus { border-color:#e0832f; }
    .pc-add ul { position:absolute; z-index:5; left:0; right:0; top:calc(100% + 2px); max-height:240px; overflow-y:auto; margin:0; padding:0; list-style:none; border:1px solid #ffffff1f; border-radius:10px; background:#241d18; box-shadow:0 8px 20px #000c; font:12px var(--text); }
    .pc-add ul[hidden] { display:none; } .pc-add li { display:flex; align-items:center; gap:8px; padding:3px 8px; color:#d8d4dc; cursor:pointer; } .pc-add li:hover { background:#2a1f14; } .pc-add li > span { flex:1; min-width:0; }
    .pc-add li i { flex:none; width:12px; font:700 12px var(--text); } .pc-add li i.P { color:#f0d270; } .pc-add li i.S { color:#8fd68c; } .pc-add ul p { margin:0; padding:5px 8px; color:#9a8f80; }
    .pc-gear h4 { margin:0; padding:7px 11px 3px; border-top:1px solid var(--line); font:600 13px var(--text); color:#c9b27c; }
    .pc-gear ul { list-style:none; margin:0; padding:0; } .pc-gear li { display:flex; align-items:center; gap:8px; padding:5px 11px; color:#d8d4dc; } .pc-gear li > span:nth-child(2) { flex:1; min-width:0; }
    .pc-gear li small { color:#a8987a; font-size:11px; } .pc-gear li.ok { color:#9fd07a; } .pc-gear li.low small { color:#e59a84; } .pc-gear li.miss { color:#a8987a; }
    .pc-gear .gt { flex:none; display:flex; align-items:center; gap:4px; color:#c9b27c; } .pc-gear .gt i { min-width:74px; text-align:center; font-style:normal; }
    .pc-gear .gt button { width:20px; height:20px; padding:0; border-radius:6px; border:0; background:#ffffff12; color:#e8dcc0; line-height:1; cursor:pointer; } .pc-gear .gt button:disabled { opacity:.35; cursor:default; }
    .pc-gear p { margin:0; padding:5px 8px; color:#a8987a; font-size:11px; line-height:1.35; }
    .pc-can li { align-items:center; } .pc-can li > span { flex:1; min-width:0; }
    .pc-can p { margin:0; padding:5px 8px; color:#9a8f80; }
    .pc-more:disabled { cursor:default; color:#8f8372; background:#ffffff0a; }
    .pc-seg button.on, .pc-seg button.on:hover { background:#dcb774; color:#17110b; font-weight:700; }
    .pc-rows { display:flex; flex-direction:column; border-radius:12px; overflow:hidden; background:var(--card); }
    .pc-rows:has(.pc-r) { padding:3px 0; }
    .pc-r { position:relative; display:flex; align-items:center; gap:8px; padding:3px 7px 4px 9px; cursor:pointer; user-select:none; color:#e9e2d8;
      border-left:3px solid transparent; transition:background .12s; }
    .pc-r + .pc-r { border-top:1px solid var(--line); }
    .pc-r:hover { background:#ffffff09; }
    .pc-r.on { color:#f6ece0; border-left-color:#e0843f; background:linear-gradient(90deg, #c4532c4d, #c4532c0d); }
    .pc-r.cnt { color:#f6ece0; border-left-color:#e0843f80; background:linear-gradient(90deg, #c4532c24, #c4532c08); } .pc-r.cnt .tx small:not(.wi)::before { content:'✓ '; color:#e0a06a; }
    .pc-r.na { cursor:default; opacity:.5; }
    .pc-r .tx { flex:1; min-width:0; line-height:1.25; }
    .pc-r .tg { flex:none; min-width:24px; padding:0 4px; text-align:center; font:700 10.5px/16px var(--text); border-radius:4px; color:#0f0d10; background:#5d5866; }
    .pc-r .tg.P { background:#dcc05e; } .pc-r .tg.S { background:#86bd7c; } .pc-r .tg.R { background:#86a9cf; } .pc-r .tg.t1 { box-shadow:0 0 0 1px #14110e, 0 0 0 2.5px var(--gold-hi); } .pc-r .tg.x { background:#ffffff12; color:var(--ash); }
    .pc-r .roll { position:absolute; left:42px; right:110px; bottom:1px; height:2px; border-radius:2px; background:#ffffff08; overflow:hidden; }
    .pc-r .roll b { display:block; height:100%; background:linear-gradient(90deg, #5a4a2c, var(--gold-hi)); }
    .pc-rg { flex:none; display:flex; border-radius:8px; overflow:hidden; background:var(--well); }
    .pc-bx { width:46px; margin:0; padding:2px 0; border:0; border-radius:0; outline:0; text-align:center; font:inherit; font-size:12px; font-variant-numeric:tabular-nums; color:var(--bone); background:none; cursor:text; }
    .pc-bx + .pc-bx { border-left:1px solid #ffffff14; }
    .pc-bx::placeholder { color:#85796b; font-size:11px; }
    .pc-bx:hover { background:#ffffff0d; }
    .pc-bx:focus { color:#fff; background:#e0832f33; box-shadow:inset 0 0 0 1px #e0832f; }
    .pc-r:not(.on) .pc-bx { color:#9d98a4; }
    .pc-bx.set { color:#ffd9b8; }
    .pc-rar { flex:none; padding:2px 24px 2px 10px; border:0; border-radius:9px; font:600 12px/18px var(--text); cursor:pointer; color:#e9e2d8; background:var(--well) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='9' height='6'%3E%3Cpath d='M1 1l3.5 3.5L8 1' fill='none' stroke='%23c9b592' stroke-width='1.5'/%3E%3C/svg%3E") no-repeat right 9px center; }
    .pc-rar:hover { background-color:#2b2622; }
    .pc-menu { position:fixed; inset:auto; position-area:bottom span-right; position-try-fallbacks:flip-block; margin:4px 0; padding:4px; min-width:112px; border:1px solid var(--line); border-radius:10px; background:#1b1815; box-shadow:0 8px 24px #000a; } .pc-menu:last-child { position-area:bottom span-left; } /* nothing right of the button: open inwards */
    .pc-menu button { display:block; width:100%; padding:5px 10px; border:0; border-radius:7px; text-align:left; font:500 12.5px var(--text); color:#e9e2d8; background:none; cursor:pointer; }
    .pc-menu button:hover { background:#ffffff14; } .pc-menu button.on { background:#c4532c66; }
    .pc-rar.magic, .pc-menu .magic { color:#a3a3ff; } .pc-rar.rare, .pc-menu .rare { color:#f4ee6b; }
    .pc-flags { display:flex; flex-wrap:wrap; gap:4px 8px; align-items:center; } .pc-cor { display:inline-flex; align-items:center; gap:7px; font-size:12.5px; color:#c9beae; }
    .pc-flags .use { padding:3px 10px; border:0; border-radius:9px; background:#e6c98d26; color:var(--gold-hi); font:inherit; font-weight:600; } .pc-flags button.use { cursor:pointer; } .pc-flags button.use:is(:hover, [aria-expanded=true]) { background:#e6c98d42; }
    .pc-flags [data-guide-base]::after { content:' ›'; } .pc-flags [data-chance]::after { content:' ▾'; } .pc-flags [data-chance][aria-expanded=true]::after { content:' ▴'; }
    .pc-flags .use.low { background:#ffffff12; color:#a9a29a; font-weight:400; }
    .pc-uses { margin-top:6px; padding:8px 12px; border-radius:10px; background:#ffffff0d; } .pc-uses > p { margin:0 0 6px; color:#a9a29a; font-size:12.5px; } .pc-uses > div { display:flex; justify-content:space-between; margin:0 -6px; padding:2px 6px; border-radius:6px; } .pc-uses > div > span { color:#d27a3c; } .pc-uses > div:is(:hover, :focus-visible) { background:#ffffff12; }
    .pc-flags .pc-r { padding:3px 3px 3px 9px; gap:6px; border-radius:9px; border:0; background:#ffffff12; }
    .pc-flags .pc-r + .pc-r { border-top:0; }
    .pc-flags .pc-r.on { background:#c4532c66; }
    .pc-flags .pc-r .tx { font-size:12.5px; } .pc-flags .pc-rg { border-radius:7px; } .pc-flags .pc-bx { width:28px; }
    .pc-flags .pc-r:not(:has(.pc-rg)) { padding-right:9px; }
    /* item lines: levels side by side on top, then the item's own numbers (DPS, defences) */
    .pc-pair { display:grid; grid-auto-columns:1fr; grid-auto-flow:column; }
    .pc-pair .pc-r + .pc-r { border-top:0; border-left:1px solid var(--line); }
    .pc-pair + .pc-r { border-top:1px solid var(--line); }
    /* the item's base numbers kept small, two to a line, so the modifiers below stand out */
    .pc-base .pc-r { gap:6px; padding:2px 7px 2px 9px; font-size:12.5px; }
    .pc-base .pc-bx { width:34px; padding:2px 0; font-size:11.5px; }
    .pc-base .tx { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; } .pc-pair .pc-bx { width:30px; } .pc-pair .tx { white-space:normal; }
    .pc-grid.way .tx { white-space:normal; } /* long names go on a second line, or their number is cut off */
    .pc-grid { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); }
    .pc-grid .pc-r + .pc-r { border-top:0; } .pc-grid .pc-r:nth-child(even) { box-shadow:-1px 0 0 var(--line); } /* a divider that keeps the switched-on colour bar */
    .pc-grid .pc-r:nth-child(n+3), .pc-pair + .pc-grid .pc-r { border-top:1px solid var(--line); }
    .pc-r .pv { margin-left:4px; font-weight:700; color:var(--bone); font-variant-numeric:tabular-nums; }
    .pc-r .pv.aug { color:var(--mod); }
    .pc-r.on .pv { color:#fff; } .pc-r.on .pv.aug { color:#fff; }
    /* selected text by modifier type: prefix yellow, suffix green, rune blue (the ember fill shows it is on) */
    .pc-r:is(.on, .cnt).af-P { color:#f0d270; } .pc-r:is(.on, .cnt).af-S { color:#8fd68c; } .pc-r:is(.on, .cnt).af-R { color:#93bdf2; }
    .pc-lf { display:flex; flex-wrap:wrap; align-items:center; gap:4px 7px; color:var(--ash); font-size:11px; }
    .pc-lf .pc-seg button { padding:1px 6px; }
    /* waystone: its bonuses, and its modifiers with the ones you avoid marked */
    .pc-way { display:flex; flex-direction:column; gap:6px; padding:8px 10px; border-radius:12px; border:1px solid transparent; background:var(--card); }
    .pc-way.bad { border-color:#d2503c99; background:#d2503c12; }
    .pc-way .wh { display:flex; align-items:center; gap:7px; font:600 14px var(--text); color:#9fd07a; }
    .pc-way.bad .wh { color:#ff8a70; }
    .pc-way .wb { display:flex; flex-wrap:wrap; gap:4px; }
    .pc-way .wb span { padding:1px 8px; border-radius:999px; font-size:11.5px; color:var(--ash); background:#ffffff12; }
    .pc-way .wb b { color:var(--bone); font-weight:600; }
    .pc-wm { display:flex; align-items:center; gap:8px; font-size:13px; color:var(--mod); }
    .pc-wm.bad { color:#ff8a70; font-weight:600; }
    .pc-wm button { flex:none; width:22px; height:20px; padding:0; border-radius:5px; font-size:12px; line-height:1; cursor:pointer; color:#5d5764; background:#ffffff08; border:1px solid var(--line); }
    .pc-wm button:hover { color:var(--bone); border-color:#d2503c99; }
    .pc-wm.bad [data-avoid] { color:#fff; background:#c2412e; border-color:#e06a55; }
    .pc-way .wh .g { color:#9fd07a; }
    .pc-wm.good { color:#9fd07a; font-weight:600; }
    .pc-wm [data-want]:hover { border-color:#6fae4a99; }
    .pc-wm.good [data-want] { color:#fff; background:#4c8a2c; border-color:#7dbb58; }
    .pc-wm button + button, .pc-wm span + button { margin-left:-4px; }
    .pc-way .wn { color:#9a8d7c; font-size:11px; }
    .pc-way .ws { display:flex; align-items:center; gap:6px; padding-top:8px; border-top:1px solid var(--line); } .pc-way .ws b { margin-right:auto; font:600 14px var(--text); color:var(--bone); } .pc-way .ws button { cursor:pointer; } .pc-way .ws button:disabled { opacity:.5; cursor:default; }
    .pc-split { display:block; height:1px; margin:3px 12px; background:#c9a86a66; }
    .pc-split + .pc-r { border-top:0; }
    .pc-r[hidden] + .pc-split, .pc-split:has(+ .pc-r[hidden]) { display:none; } /* no divider while its rune line is hidden */
    /* 4. the hidden-lines switch */
    .pc-more { align-self:flex-start; padding:4px 12px; border-radius:9px; border:0; background:#ffffff14; color:#f0e4cf; font-size:12.5px; font-weight:600; cursor:pointer; }
    .pc-mores { display:flex; gap:8px; } .pc-mores:empty { display:none; }
    .pc-more:hover { color:#fff; background:#ffffff26; }
    /* 3. pop-ups */
    .pc-tip { position:fixed; z-index:9999; pointer-events:none; width:max-content; max-width:240px; padding:6px 11px 7px; border:1px solid #ffffff1f; border-radius:10px; background:#2a221c;
      box-shadow:0 8px 20px #000c; color:#e8dcc0; font-size:12px; line-height:1.3; }
    .pc-tip.app { max-width:320px; padding:7px 12px 8px; font:13.5px/1.4 var(--text, sans-serif); } .pc-tip span { white-space:pre-line; }
    .pc-tip b { display:block; font:600 13.5px var(--text, sans-serif); color:#ffe6b3; }
    .pc-tip b.P { color:#f0d270; } .pc-tip b.S { color:#8fd68c; } .pc-tip b.R { color:#93bdf2; }
    .pc-tip small { white-space:pre-line; display:block; margin-top:1px; color:#a8987a; font-size:11px; }

    /* actions */
    .pc-act { display:flex; gap:10px; align-items:center; }
    /* the one gold button, like Save in the app */
    button.pc-go { border:0; border-radius:10px; padding:6px 22px; font:700 15px var(--text); color:#17110b; background:#e3bd79; cursor:pointer; }
    button.pc-go:disabled { opacity:.5; cursor:default; }
    .pc-rows:not(:has(> .pc-r:not([hidden]))):not(.pc-base) { display:none; } /* every line is hidden: only the Show button */
    button.pc-go:hover:not(:disabled) { color:#17110b; background:#f1d198; }
    .pc-act .pc-more { align-self:center; } .pc-act a { margin-left:auto; color:var(--gold); font-size:12px; white-space:nowrap; }

    /* listings */
    .pc-list { display:flex; flex-direction:column; border-radius:12px; background:var(--card); }
    .pc-l { position:relative; display:grid; grid-template-columns:22px 62px 50px 1fr auto; align-items:center; gap:7px; padding:3px 9px; }
    .pc-list.wide .pc-l { grid-template-columns:22px 48px 72px 1fr auto; }
    .pc-l + .pc-l { border-top:1px solid var(--line); }
    .pc-l:hover { background:#ffffff0a; }
    .pc-l.hd { padding:5px 10px 3px; font-size:11.5px; color:#9a8d7c; } .pc-l.hd:hover { background:none; } .pc-l.hd button { padding:0; border:0; background:none; font:inherit; color:inherit; text-align:left; white-space:nowrap; cursor:pointer; } .pc-l.hd button:hover { color:#f2ece2; } .pc-l.hd button.on { color:var(--gold-hi); } .pc-l.hd span button { margin-left:9px; } .pc-l.hd button i { margin-left:3px; font-style:normal; font-size:8px; vertical-align:1px; } .pc-l.hd button:nth-child(3), .pc-l.hd button:last-child { text-align:right; }
    .pc-page { display:flex; align-items:center; gap:8px; } .pc-page[hidden] { display:none; } .pc-page .pc-seg:empty { display:none; } .pc-page .pc-more { align-self:center; } .pc-page small { color:#9a8d7c; font-size:11.5px; } .pc-page small.bad { color:#e4a07f; } .pc-page a { margin-left:auto; color:var(--gold); font-size:12px; white-space:nowrap; }
    /* the trade site said "not yet" */
    .pc-note.late { display:flex; align-items:center; gap:12px; padding:9px 13px; border:0; border-radius:12px; background:#a94a27; color:#fff1e4; font-size:12.5px; line-height:1.3; } .pc-note.late > b { flex:none; min-width:46px; color:inherit; font:700 21px/1 var(--display); text-align:center; font-variant-numeric:tabular-nums; } .pc-note.late strong { display:block; color:inherit; font-size:14px; }
    button.pc-go.wait { color:#e8cfa0; background:#ffffff1c; box-shadow:none; } button.pc-go.wait:hover { color:#e8cfa0; background:#ffffff26; } .pc.stale :is(.pc-l > :not(.pc-peek), .pc-page) { opacity:.45; }
    .pc-note.late.hey { animation:pc-hey .3s ease-in-out 3; } @keyframes pc-hey { 50% { background:#ffcf6b; color:#2a1608; transform:scale(1.02); } } @media (prefers-reduced-motion:reduce) { .pc-note.late.hey { animation:none; outline:3px solid #ffcf6b; } }
    .pc-l .ic { width:22px; height:22px; object-fit:contain; }
    .pc-l .pr { font-weight:700; color:var(--gold-hi); font-variant-numeric:tabular-nums; }
    .pc-l .st { font-size:12px; line-height:1.2; color:var(--bone); font-variant-numeric:tabular-nums; text-align:right; white-space:nowrap; }
    .pc-l .st small { display:block; margin-top:-1px; font-size:10.5px; color:#9a8d7c; }
    .pc-l .st.up { color:#a9cf8a; } .pc-l .st.down { color:#e4a07f; }
    .pc-l .who { min-width:0; font-size:12px; color:#d8d4dc; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .pc-l .who i { display:inline-block; width:7px; height:7px; border-radius:50%; margin-right:5px; background:#55505c; vertical-align:1px; }
    .pc-l .who i.online { background:#8fbf6a; } .pc-l .who i.afk { background:var(--gold); } .pc-l .who i.instant { background:#86a9cf; border-radius:2px; }
    .pc-l .end { display:flex; align-items:center; gap:6px; font-size:11.5px; color:var(--ash); white-space:nowrap; }
    .pc-l .end button { border-radius:6px; padding:1px 7px; font-size:11.5px; }
    .pc-l .end .go { display:inline-flex; align-items:center; border:0; border-radius:8px; padding:3px 9px; background:#a94a27; color:#fff1e4; font-weight:600; text-decoration:none; } .pc-l .end .go:hover { background:#c05a33; color:#fff; } .pc-l .end .go.gone { background:#ffffff14; color:#b3a899; cursor:default; } .pc-l .end .go .spin { width:8px; height:8px; margin:0 4px 0 0; }
    .pc-l .end .go svg { width:12px; height:12px; margin:0 4px -2px 0; color:#f0c878; }
    /* the whole item, as the game shows it; placed by the hover code, clear of the line when there is room */
    .pc-peek { --rc:#c8c8c8; display:none; position:fixed; z-index:50; width:min(416px, calc(100vw - 8px)); max-height:calc(100vh - 16px); overflow:hidden; border-radius:12px; background:#15131afa; border:1px solid color-mix(in srgb, var(--rc) 45%, #ffffff1f); box-shadow:0 10px 30px #000c; pointer-events:none; text-align:center; font-size:12.5px; line-height:1.35; }
    .pc-l:is(:hover, :focus-visible) .pc-peek, :is(.pc-uses > div, .pc-buy):is(:hover, :focus-visible) > .pc-peek { display:block; } .pc-l.loose .pc-peek { display:none; } .pc-l.loose { background:#ffffff12; } button.pc-closeall { position:fixed; right:22px; bottom:22px; z-index:60; box-shadow:0 6px 18px #000a; }
    .pc-peek .x { display:none; position:absolute; top:4px; right:5px; padding:2px 8px; border:0; background:none; font-size:15px; }
    .pc-peek em { display:inline-block; padding:0 6px; border:1px solid; border-radius:6px; font:600 10.5px/15px var(--text); text-transform:capitalize; vertical-align:1px; } .pc-peek em.fractured { color:#e0b872; } .pc-peek em.desecrated { color:#5fd3a8; } .pc-peek em.crafted { color:#a9cdf5; }
    .pc-r .tx small.wi, .pc-pick small { display:block; margin:0; padding:0; background:none; color:#a89f94; font-size:11px; white-space:normal; } .wi i { font-style:normal; }
    .pc-r .tx small { margin-left:5px; padding:0 6px; border-radius:6px; background:#ffffff14; color:#a89f94; font-size:11px; white-space:nowrap; }
    .pc-r.joined { border-top-color:transparent; } .pc-r.joined .tg { position:relative; background:none; color:transparent; box-shadow:none; }
    .pc-r.joined .tg::before { content:''; position:absolute; left:50%; top:-15px; bottom:7px; width:calc(50% + 2px); border:solid #dcc05e; border-width:0 0 2px 2px; border-radius:0 0 0 6px; } .pc-r.joined .tg.S::before { border-color:#86bd7c; }
    /* against yours: tier, their modifier, your number, each in its own column; the light runs over the whole row */
    .pc-peek.vs .mo { display:grid; grid-template-columns:minmax(0, 1fr) minmax(38px, max-content); gap:0 7px; align-items:baseline; margin:0 -12px; padding:1.5px 11px; font-size:12px; text-align:left; } .pc-peek.vs.ti .mo { grid-template-columns:18px minmax(0, 1fr) minmax(38px, max-content); }
    .pc-peek.vs .s1 > span { font-size:11.3px; letter-spacing:-.1px; } .pc-peek.vs .s2 > span { font-size:10.6px; letter-spacing:-.15px; } .pc-peek.vs em { padding:0 4px; font-size:9.5px; line-height:13px; }
    .pc-peek .mo > .up { color:#b9f227; } .pc-peek .mo > .down { color:#ff7567; }
    .pc-peek.vs .mo i { margin:0; } .pc-peek.vs.ti .mo > span { grid-column:2; } .pc-peek .mo > b { grid-column:-2; text-align:right; white-space:nowrap; font-variant-numeric:tabular-nums; } .pc-peek .mo > .no, .pc-peek .mo.hd > b { color:#8f867c; font-weight:400; } .pc-peek .mo.same { background:#ffffff17; }
    .pc-peek section .mo.hd { color:#8f867c; font-size:11px; } .pc-peek.vs .two > span { padding-left:7px; border-left:2px solid; }
    .pc-peek footer { padding:3px 10px 7px; color:#8f867c; font-size:11px; height:26px; box-sizing:border-box; } .pc-peek footer b { color:var(--gold-hi); font-size:12.5px; } .pc-peek footer img { width:16px; height:16px; margin-left:3px; vertical-align:-3px; } .pc-peek .free { opacity:.75; font-style:italic; }
    .pc-l[data-l] { cursor:pointer; scroll-margin-bottom:56px; } .pc-l.cm { background:#e3bd791f; box-shadow:inset 3px 0 #e3bd79; }
    .pc-bar { position:sticky; bottom:0; display:flex; align-items:center; gap:8px; margin-top:6px; padding:7px 8px; border-radius:12px; background:#26201c; box-shadow:0 -6px 14px #0008; } .pc-bar[hidden] { display:none; } .pc-bar button { margin:0; align-self:center; }
    .pc.cmp > :not(.pc-cmp) { display:none; } .pc-cmp { border-radius:12px; background:var(--card); font-size:12.5px; } .pc-cmp > .pc-msg { padding:6px 11px 9px; font-size:11.5px; }
    .pc-cmp .cr { display:grid; grid-template-columns:minmax(0, 1fr) repeat(var(--n), 64px); gap:4px; align-items:center; padding:4px 10px; color:#d8d0c4; } .pc-cmp .cr + .cr { border-top:1px solid var(--line); } .pc-cmp .cut { border-top-color:#ffffff40 !important; } .pc-cmp .hd { color:#f2ece2; font-weight:700; } .pc-cmp .hd button { justify-self:start; }
    .pc-cmp .v { text-align:right; font-variant-numeric:tabular-nums; } .pc-cmp .v.best { color:#a9cf8a; font-weight:700; } .pc-cmp .P { color:#ffe066; } .pc-cmp .S { color:#8fdc9a; }
    .pc-peek.m { --rc:#8888ff; } .pc-peek.r { --rc:#ffff77; } .pc-peek.u { --rc:#d27a3c; } .pc-peek.g { --rc:#1ba29b; }
    .pc-peek header { padding:6px 10px; color:var(--rc); font:700 14.5px/1.2 var(--display); background:linear-gradient(90deg, transparent, color-mix(in srgb, var(--rc) 20%, transparent), transparent); } .pc-peek header span { display:block; }
    .pc-peek section { margin:0 12px; padding:5px 0; border-top:1px solid #ffffff1c; color:#a9a29a; } .pc-peek section b { color:#f2ece2; font-weight:600; } .pc-peek section b.aug { color:#8f9dff; }
    .pc-peek section div { white-space:pre-line; color:#a3a3ff; } .pc-peek section div i { margin-right:6px; font-style:normal; font-size:10.5px; opacity:.75; }
    .pc-peek .P { color:#ffe066; } .pc-peek .S { color:#8fdc9a; } .pc-peek .rune, .pc-peek .enchant { color:#8fc4ff; } .pc-peek .fl { color:#c08a5a; font-style:italic; white-space:pre-line; } .pc-peek .bad { color:#ff6a50; font-weight:700; }
    /* searching: a light runs along the price card, and the button says so */
    .pc-busy .pc-val, .pc-wait { position:relative; overflow:hidden; }
    .pc-busy .pc-val::after, .pc-wait::after { content:""; position:absolute; left:0; bottom:0; width:35%; height:3px; border-radius:3px; background:linear-gradient(90deg, transparent, #7fe0f4, transparent); animation:pc-run 1.1s linear infinite; }
    :is(.pc-go, .pc-more, .pc-l .go) .spin { display:inline-block; width:12px; height:12px; margin-right:8px; vertical-align:-1px; border-radius:50%; border:2px solid color-mix(in srgb, currentColor 35%, transparent); border-top-color:currentColor; animation:pc-spin .8s linear infinite; }
    @keyframes pc-run { from { transform:translateX(-100%); } to { transform:translateX(390%); } } @keyframes pc-spin { to { transform:rotate(1turn); } }
    @media (prefers-reduced-motion:reduce) { .pc-busy .pc-val::after, .pc-wait::after { animation:none; width:100%; } button.pc-go .spin { animation:none; } }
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

  // The trade site said "not yet": a banner by the Search button counts down, and then that one search runs. Pressing Search meanwhile only makes it flash.
  // again: null when it refused everything for a while. Then nothing runs until you press Search.
  const flash = el => { const n = el.querySelector('.pc-note.late'); if (!n) return; n.scrollIntoView({ block: 'nearest' }); n.classList.remove('hey'); void n.offsetWidth; n.classList.add('hey'); };
  // What is shown belongs to your earlier choices: no price and no sellers until there is an answer to the new ones.
  const wipe = (el, text) => { const v = el.querySelector('.pc-val'); if (v) { v.classList.remove('dim'); v.innerHTML = '<div class="pc-msg">No price yet for what you chose.</div>'; } el.querySelectorAll('.pc-page, .pc-bar').forEach(x => { x.hidden = true; });
    const l = el.querySelector('[data-list], [data-none]'); if (l) l.outerHTML = `<div class="pc-none" data-none><strong>No sellers yet</strong>${text}</div>`; };
  function late(el, secs, again) {
    const seq = el._pcSeq, end = Date.now() + secs * 1000, stop = () => { clearInterval(el._pcLate); el._pcLate = 0; };
    const tick = () => {
      const n = el.querySelector('[data-dirty]'), go = el.querySelector('[data-go]'), left = Math.ceil((end - Date.now()) / 1000), t = left > 90 ? Math.ceil(left / 60) + ' min' : left + ' s';
      if (seq !== el._pcSeq || !n || !go || !el.isConnected) return stop();
      if (left > 0) { if (!n.matches('.late')) { n.className = 'pc-note late'; n.hidden = false; n.innerHTML = '<b></b><span>' + (again ? '<strong>Not searched yet</strong>The trade site only allows a few searches a minute. Lootsmith searches by itself when the time is up.' : '<strong>Paused by the trade site</strong>It takes no searches from your connection until the time is up. Then press Search.') + '</span>'; } n.firstChild.textContent = t; go.textContent = 'Wait ' + t; go.classList.add('wait'); el.querySelector('.pc').classList.add('stale'); return; }
      stop(); if (again && !document.hidden) return again();
      el.querySelector('.pc').classList.remove('stale'); if (!el._pcDirty) el.querySelector('.pc-val')?.classList.remove('dim');
      n.className = 'pc-note'; n.textContent = 'Ready again. Press Search.'; go.textContent = 'Search'; go.classList.remove('wait'); // closed meanwhile: don't use up a search nobody sees
    };
    stop(); el._pcLate = setInterval(tick, 250); tick();
  }

  async function check(el, body, opts = {}) {
    opts = { ...opts, dirty: false }; const waited = !!el._pcLate; clearInterval(el._pcLate); el._pcLate = 0;
    if (!TOKEN) { el.innerHTML = '<p class="pc-msg">Price checks need Lootsmith running. Start it with Launch.bat.</p>'; return; }
    // Only a new search of the item already shown keeps its panel; a different item never shows the last one's result.
    const key = body.text || body.name + '|' + body.type, seq = el._pcSeq = (el._pcSeq || 0) + 1;
    const old = el._pcItem === key && el.querySelector('.pc-val');
    if (el._pcItem !== key) swapMode = false; // Swap starts off for every new item
    el._pcItem = key; el._pcBusy = true;
    const goBtn = () => el.querySelector('[data-go]');
    const busy = on => { el.querySelector('.pc')?.classList.toggle('pc-busy', on); const b = goBtn(); if (b) { b.disabled = on; b.innerHTML = on ? '<span class="spin"></span>Searching…' : 'Search'; } };
    if (old) { old.classList.add('dim'); busy(true); const n = el.querySelector('[data-dirty]'); if (n) n.hidden = true; } else dropKeys(), el.innerHTML = `<div class="pc"><p class="pc-msg pc-wait" role="status">Searching the trade site…</p></div>`;
    body = { status: pref('status') || undefined, listed: pref('listed') || undefined, ...body };
    let early = false; // the item and its lines are up already, while the trade site is still being asked
    try {
      if (!old) { const r = await post({ ...body, quick: true }); if (seq !== el._pcSeq) return; if (!r.pending) { el._pcBusy = false; return draw(el, r, body, opts); } early = true; draw(el, r, body, opts); busy(true); }
      const r = await post(body); if (seq !== el._pcSeq) return;
      if (early && el.contains(document.activeElement)) document.activeElement.blur(); // a number being typed counts too
      el._pcBusy = false; busy(false);
      if (early && el._pcDirty) draw(el, { ...r, item: el._pcLast.item }, el._pcLast.mine(), { ...opts, dirty: true }); else draw(el, r, body, opts); // what you changed meanwhile stays
    } catch (e) {
      if (seq !== el._pcSeq) return; // a newer check has taken over the panel
      el._pcBusy = false; busy(false);
      // a panel is already showing: keep it (and your choices), put the error in its note
      const note = (old || early) && el.querySelector('[data-dirty]'), wait = el.querySelector('[data-pending]'); if (wait) wait.textContent = 'No price yet.';
      const secs = /Ready again in (\d+) second/.exec(e.message)?.[1], paused = / paused searches /.test(e.message);
      if (note && el._pcDirty) el._pcLast.redo = true, wipe(el, secs && !paused ? 'They show up here as soon as the trade site lets Lootsmith search again.' : 'The search didn’t go through, so the old ones are gone.');
      if (note && secs && el._pcLast) { late(el, +secs, paused ? null : () => check(el, { ...el._pcLast.mine(), near: body.near }, { ...opts, showListings: true })); if (waited) flash(el); else el.querySelector('.late')?.scrollIntoView({ block: 'nearest' }); }
      else if (note) { if (!el._pcDirty) el.querySelector('.pc-val')?.classList.remove('dim'); /* else the price is still for your old choices */ note.textContent = e.message; note.hidden = false; }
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
  const copyText = t => window.lootsmith?.copy ? Promise.resolve(window.lootsmith.copy(t)) : navigator.clipboard.writeText(t);
  // The marks and the search text come from stash.js, shared with the Stash search tab
  const wayKey = t => Stash.key(t), avoided = () => new Set(Stash.read('way').av), wanted = () => new Set(Stash.read('way').wt);
  // how many trials each area level gives (the trade site can't search by it, so we show it)
  function trialBlock(it, lo, hi) { // lo-hi: the Area level line's current range, to outline the range picked
    const g = it.trialGuide;
    return `<div class="pc-trials" title="How many trials each area level gives. Click one to search that range. The trade site can't search by number of trials."><span>Trials by area level:</span>${g.map(([lv, n], k) => {
      const top = g[k + 1]?.[0], on = it.areaLevel >= lv && (!top || it.areaLevel < top);
      const pick = lo === lv && hi === (top ? top - 1 : 100);
      return `<button class="${on ? 'on' : ''}${pick ? ' pick' : ''}" data-trial="${lv},${top ? top - 1 : 100}">${top ? (lv === 1 ? `below ${top}` : `${lv}–${top - 1}`) : (lv === 1 ? 'any level' : `${lv}+`)}: ${n} trial${n > 1 ? 's' : ''}</button>`;
    }).join('')}</div>`;
  }
  // Only the marks: the numbers and choices set in the Stash search tab don't show here, so they aren't copied from here either
  const waySearch = () => { const { av, wt } = Stash.read('way'); return Stash.search('way', { av, wt }); };
  const wayRow = (text, id, av, wt) => { const k = wayKey(text), on = av.has(k), yes = wt.has(k), bonus = Stash.BONUS.test(text);
    return `<div class="pc-wm${on ? ' bad' : yes ? ' good' : ''}">${bonus ? '<span style="width:22px"></span>' : `<button data-avoid="${esc(k)}" aria-pressed="${on}" aria-label="${on ? 'You avoid this one. Click to stop warning about it' : 'Warn me about this modifier'}" aria-describedby="${id}" title="${on ? 'You avoid this one. Click to stop warning about it' : 'Warn me about this modifier'}">⚠</button>`}<button data-want="${esc(k)}" aria-pressed="${yes}" aria-label="${yes ? 'You want this one. Click to unmark it' : 'I want this modifier'}" aria-describedby="${id}" title="${yes ? 'You want this one. Click to unmark it' : 'I want this modifier'}">✓</button><span id="${id}">${esc(text)}</span></div>`; };
  function wayBlock(it) {
    const tiled2 = k => it.mods.some(m => m.tile && m.short === k); // bonuses the search can use are lines of their own
    const av = avoided(), wt = wanted(), mods = it.mods.filter(m => m.type !== 'item' && !m.pseudo), bad = mods.filter(m => av.has(wayKey(m.text))), good = mods.filter(m => wt.has(wayKey(m.text)));
    const find = waySearch(), long = find.length > Stash.MAX;
    return `<div class="pc-way${bad.length ? ' bad' : ''}" data-way>
      <div class="wh"><span>${bad.length ? `⚠ ${bad.length} modifier${bad.length > 1 ? 's' : ''} you avoid` : mods.length ? '✓ Nothing you avoid' : 'No modifiers'}</span>${good.length ? `<span class="g">✓ ${good.length} modifier${good.length > 1 ? 's' : ''} you want</span>` : ''}</div>
      ${it.area?.some(([k]) => !tiled2(k)) ? `<div class="wb">${it.area.filter(([k]) => !tiled2(k)).map(([k, v]) => `<span>${esc(k)} <b>${esc(v)}</b></span>`).join('')}</div>` : ''}
      ${mods.map((m, n) => wayRow(m.text, 'wm' + n, av, wt)).join('')}
      ${mods.length ? '<div class="wn">Click ⚠ on a modifier you avoid, or ✓ on one you want. Lootsmith points them out on every waystone.</div>' : ''}
      <div class="ws"><b>Stash search</b><button class="pc-chip" data-stashtab>Change</button><button class="pc-chip" data-stash title="Paste it into the search box of your stash. Waystones that fit your list light up. The game has to be in English."${find && !long ? '' : ' disabled'}>Copy</button></div>${long ? `<div class="wn">Too long: the game’s box takes ${Stash.MAX} characters and this has ${find.length}. Unmark something.</div>` : ''}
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
      : `<b data-say="Verdict: ${g.word}">${g.word}</b><span>${g.hits} of ${g.most} you want${n > g.most ? `, the most it can hold of the ${n} you marked` : ''}</span>`}</div>`;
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
  // The craft guide: the best next step for this item, then what else you can do, each with the chance that it adds a modifier you want
  const OMEN_SAYS = [[/(Sinistral) (Exaltation|Necromancy)/, 'With this omen it’s always a prefix.'], [/(Dextral) (Exaltation|Necromancy)/, 'With this omen it’s always a suffix.'], [/Sinistral/, 'With this omen it only takes off a prefix.'], [/Dextral/, 'With this omen it only takes off a suffix.'], [/Greater Exaltation/, 'With this omen it adds two modifiers.'], [/Whittling/, 'With this omen it takes off the modifier with the lowest level.'], [/Light/, 'With this omen it only takes off the desecrated modifier.'], [/Sovereign|Liege|Blackblooded/, 'With this omen, one of the three is sure to be a modifier of the omen’s lord.']];
  const GUIDE_SAYS = { trans: 'Makes a white item Magic, with one modifier. It’s cheap: if you don’t get a good one, start again on another white base.', aug: 'Adds a second modifier to a Magic item.', regal: 'Makes a Magic item Rare. It keeps its modifiers and adds one.', alch: 'Makes the item Rare, with 4 new modifiers. A Magic item loses the ones it has.', exalt: 'Adds one random modifier. It never removes any.', chaos: 'Takes off one random modifier, then adds a random one.', annul: 'Takes off one random modifier.', up: 'Makes a Magic item Rare and adds the modifier it is made for.', swap: 'Takes off a random modifier and adds the one it is made for.', emotion: 'Takes off a random modifier and adds the one it is made for.',
    bone: 'Adds a hidden modifier. At the Well of Souls you choose one of three.',
    fracture: 'Locks one random modifier for good. No currency can take it off after that, so you can safely change the others.', lock: 'Shows you what the next currency will do to this item, before you use it. Turn your omens on first. If you don’t like it, use a different currency instead. Any change to the item uses up the Lock.' };
  // What an omen does, in a few words. What a Chaos Orb, an Annulment or an essence can take off is counted for this item instead.
  const OMEN_SHORT = [[/Sinistral (Exaltation|Necromancy)/, 'Always a prefix'], [/Dextral (Exaltation|Necromancy)/, 'Always a suffix'], [/Greater Exaltation/, 'Adds two modifiers'], [/Catalysing/, 'Uses up the catalyst quality. Modifiers of its kind are more likely'], [/Sovereign/, 'One of the three is sure to be Ulaman’s'], [/Liege/, 'One of the three is sure to be Amanamu’s'], [/Blackblooded/, 'One of the three is sure to be Kurgal’s'],
    [/Echoes/, 'If you don’t like the three, you can swap them for three new ones, once'], [/Putrefaction/, 'Replaces every modifier with a hidden one, and Corrupts the item']];
  // The finishing touches (craft.js finish): [label, its colour, title when there is nothing to name, what it does, what can go wrong]
  const FINISH = {
    mark: ['Permanent · Luck', 'luck', '', 'Swaps the modifiers you don’t want. Put a Forgemark on each of them. When everything is marked, use Varric’s Reforging Bench. Every Forgemark becomes a random new modifier. Your other modifiers stay. Best when most of them are already good.', 'The new modifiers are random, can’t be changed again and can be worse. It works once for each item, so mark every bad one first.'],
    vial: ['Permanent · Luck', 'luck', '', 'Marks a suffix you choose. At Varric’s Reforging Bench it becomes a special Bloodforged modifier. Use it before you reforge, so it goes in together with any Forgemarks.', 'You don’t choose which special modifier you get. One for each item, and it can’t be changed again.'],
    flux: ['Luck', 'luck', '', 'Turns one resistance on it into another kind. Only useful if you need a different resistance.', 'If more than one could change, the game picks. If the item already has that resistance, don’t count on it working.'],
    special: ['Permanent', 'luck', 'A rune that changes crafting', 'These change what can be on the item. If you want one, use it first, before the crafting it is for.', 'You can’t take it out again, and most of them can’t be replaced either.'],
    raise: ['Luck', 'luck', '', 'Only for items of level 35 or lower. Mark a modifier you choose, then use Varric’s Reforging Bench. It goes up one tier.', 'Guides say the item can’t be marked again afterwards, so mark all you want first.'],
    stone: ['Luck', 'luck', '', 'It’s for Rare jewels. What it can add isn’t known yet, not even to the guides.', 'Don’t use it on a jewel you want to keep as it is.'],
    master: ['No risk', 'safe', '', 'Upgrades a tiered rune that is already in a socket.', ''],
    skill: ['No risk', 'safe', '', 'Raises the skill this item gives you to level 20.', ''],
    mirror: ['No risk', 'safe', '', 'Makes a copy of the item. The copy can never be changed, so finish the item first. It can’t copy a Corrupted or Sanctified item.', ''],
    cultivate: ['Permanent · Risk', 'risk', '', 'Turns this unique into a random other unique of the same kind, and Corrupts it.', 'You lose the unique you have.'],
    extract: ['Destroys it', 'risk', '', 'Gives you back the runes and cores in its sockets, except the ones that are there for good.', 'It destroys the item. Only for one you don’t need any more.'],
    catalyst: ['No risk', 'safe', 'A catalyst', 'Adds quality, which makes modifiers of one kind stronger. You need several. It raises these:', ''],
    quality: ['No risk', 'safe', '', 'Makes the item itself stronger. You need several to fill it.', ''],
    socket: ['No risk', 'safe', '', 'Adds a socket. Then put a rune in it.', ''], rune: ['No risk', 'safe', 'Put a rune in the empty socket', 'You can replace most runes later, but you can’t take them out again.', ''],
    anoint: ['No risk', 'safe', 'Anoint the amulet', 'Three Liquid Emotions give it a notable passive skill. It takes no modifier slot, and you can change it later. See the Anoints guide.', ''],
    forge: ['Trade-off', 'luck', 'Runeforge it', 'The Verisium Anvil adds Runic Ward and keeps the prefixes and suffixes.', 'Nearly all high-level bases lose some Armour, Evasion or Energy Shield for it, and the base’s own bonus can change. Compare before you do it.'],
    divine: ['Luck', 'luck', '', 'Rolls the numbers again, each inside its own range. You keep the same modifiers.', 'Numbers can go down too. It doesn’t change Fractured modifiers.'],
    infuse: ['Risk', 'risk', '', '', 'It can Corrupt the item, and you can’t undo that. It ends normal crafting, and then a Vaal Orb or Sanctification is out too. Players find that the risk grows as the quality goes up.'],
    vaal: ['Permanent · Risk', 'risk', '', 'The last step. It Corrupts the item, and one of these happens. Guides say each is about equally likely, but the game doesn’t publish it.', 'You can’t undo it. Only use it on an item you can afford to lose. Hinekora’s Lock shows you the result first, but it is very expensive.'],
    holy: ['Permanent · Risk', 'risk', '', 'The other last step, instead of a Vaal Orb: an item can’t have both. Each number changes by its own random amount, up to 22% up or down, and is rounded up. It can go above the normal limit, so get good numbers with normal Divine Orbs first.', 'You can’t undo it. Numbers can get worse, and nearly all crafting is over afterwards.'],
    sacrifice: ['Permanent · Risk', 'risk', '', 'Makes its corruption enchantment much stronger. It can become:', 'It takes off a random modifier.'],
    siphon: ['Permanent · Risk', 'risk', '', 'Wear the item and kill enough monsters. Then the numbers of its modifiers go up, to 10% above their normal limit at most.', 'One random modifier drops a tier instead, and you can’t choose which.'],
    architect: ['Permanent · Risk', 'risk', '', 'Can add a corruption enchantment. If you want to try it, do it first.', 'It destroys the item about half the time.'] };
  const VAAL = { jewellery: 'Nothing for this kind of item (others can gain a socket)', socket: 'It gains a socket, even above the normal limit', jewel: 'It gains or loses a modifier', other: 'Something special. What it is for this kind of item isn’t known for sure' };
  // a row's own card opens above it, or below where there is no room
  const place = (l, p) => { const a = l.getBoundingClientRect(), h = p.offsetHeight, H = innerHeight;
    p.style.left = Math.max(4, Math.min(a.left + a.width / 2 - p.offsetWidth / 2, innerWidth - p.offsetWidth - 4)) + 'px'; p.style.top = (a.top - h - 4 >= 8 ? a.top - h - 4 : a.bottom + 4 + h <= H - 8 ? a.bottom + 4 : Math.max(8, H - h - 8)) + 'px'; };
  const cardAt = (el, rows) => el.querySelectorAll(rows).forEach(l => { const p = l.querySelector('.pc-peek'); if (p) for (const ev of ['mouseenter', 'focus']) l.addEventListener(ev, () => place(l, p)); });
  // The currencies a step uses: picture, name to copy, price for one. Hidden as a whole with the button under the guide.
  const buyPic = (g, n) => g.buy?.[n]?.icon ? `<img src="${esc(g.buy[n].icon)}" alt="" loading="lazy">` : '';
  const buyCard = (g, n) => g.buy?.[n]?.desc || g.buy?.[n]?.use ? peek({ name: '', base: n, rarity: 'Currency', props: [['Stack size', String(g.buy[n].stack || 1)]], inside: [], flags: [], flavour: '', groups: [[{ text: (g.buy[n].desc || '').replace(/\r/g, ''), kind: 'implicit', whole: true }], [{ text: g.buy[n].use || '', kind: 'use' }]].filter(x => x[0].text) }, null, null, g.buy[n].ex != null && buyOn() ? `<b>${html(g.buy[n].ex)}</b>` : '') : '';
  const coinName = (g, n, tag = 'b') => `<${tag}${g.buy?.[n]?.desc ? ` data-coin="${esc(n)}"` : ''}>${esc(n)}</${tag}>`; // a currency's name: hovering it shows its card (drawGear)
  // a section you can fold. Which ones are folded is remembered, for every item.
  const folded = () => (localStorage.getItem('lootsmith.folds') || '').split(',').filter(Boolean), fold = (id, head, body) => `<details class="pc-fold" data-fold="${id}"${folded().includes(id) ? '' : ' open'}><summary class="pc-sec">${head}</summary>${body}</details>`;
  const buyRows = (g, l) => l.map(n => g.buy?.[n]).some(Boolean) ? l.map(n => `<div class="pc-buy" tabindex="0">${buyPic(g, n)}<b>${esc(n)}</b>${g.buy[n]?.ex != null ? `<span title="Price for one">${html(g.buy[n].ex)}</span>` : ''}<button class="pc-chip" data-buy title="Copy the name, to paste it into the Currency Exchange">Copy</button>${buyCard(g, n)}</div>`).join('') : '';
  // the same rows to choose from, with what each one adds. These stay when pictures and prices are hidden.
  const pickRows = (g, l) => `<div class="pc-picks">${l.map(c => (buyRows({ buy: { ...g.buy, [c.name]: g.buy?.[c.name] || {} } }, [c.name])).replace('class="pc-buy"', `class="pc-buy pick${c.want ? ' want' : ''}"`).replace('</b>', () => `</b><small>${c.texts.length > 1 ? '<span>One of these:</span>' : ''}${c.texts.map(t => `<span>${esc(flat(t))}</span>`).join('')}${c.name === 'Essence of the Breach' ? '<span>It is Fractured, so Forgemarks and a Fracturing Orb no longer work.</span>' : ''}</small>`)).join('')}</div>`;
  const buyOn = () => localStorage.getItem('lootsmith.guideBuy') !== 'off', buyText = () => buyOn() ? 'Hide pictures and prices' : 'Show pictures and prices';
  function finishBlock(g) {
    if (!g.finish?.length) return ''; const li = l => l?.length ? `<ul>${l.map(m => `<li class="want">${m.slot ? `<i class="${m.slot}">${m.slot}</i>` : ''}<span>${esc(flat(m.text))}</span></li>`).join('')}</ul>` : '', p = (t, cls = '') => t ? `<p${cls && ` class="${cls}"`}>${t}</p>` : '', b = l => l.map(n => coinName(g, n)).join(' / ');
    const row = s => { let [label, cls, title, does, risk] = FINISH[s.id], more = '';
      if (s.id === 'mark' && s.no) { [label, cls, risk] = [s.no === 'fixed' ? 'Can’t' : 'Not needed', 'no', '']; does = s.no === 'fixed' ? 'This item already has a Fractured modifier, so it can’t take a Forgemark.' : 'Its modifiers are all good ones, so leave this alone. A Forgemark would swap one for a random one.'; }
      else if (s.id === 'skill' && s.no) { [label, cls, risk] = ['Done', 'no', '']; does = 'The skill this item gives you is already level 20 or higher.'; }
      else if (s.no === 'full') { [label, cls, risk] = ['Done', 'no', '']; does = 'It already has all the quality it can normally get.'; if (s.names.length) title = ''; }
      else if (s.id === 'mark') more = (s.names.length > 1 ? p('The last one is the best: it skips more of the weak tiers.') : '') + (s.list.length ? p('Worth marking:') + li(s.list) : '') + (s.unsure ? p('Players disagree on whether you can mark a desecrated modifier, and nobody has confirmed it for a crafted one.') : '');
      else if (s.id === 'vial') more = p('Suffixes it could take:') + li(s.list);
      else if (s.id === 'catalyst') { if (s.none) does = 'Adds quality, which makes modifiers of one kind stronger. Each catalyst says which kind it raises.'; else title = ''; more = li(s.list) + p(`Its quality can go up to ${s.cap}%.`) + (s.swap ? p('It replaces the quality the item has now.', 'risk') : '') + buyRows(g, s.names) + (s.other.length ? p('Others that fit:') + (buyRows(g, s.other) ? `<div class="pc-need">${buyRows(g, s.other)}</div>` : p(b(s.other))) : ''); }
      else if (s.id === 'special') more = (s.none ? p('It needs an empty socket.') : '') + pickRows(g, s.runes);
      else if (s.id === 'cultivate' && s.locked) [does, risk] = ['Works on a Corrupted unique only if it is a Vaal one. It replaces up to 2 of its modifiers with others.', 'You don’t choose which ones go, so it can take off good ones.'];
      else if (s.id === 'divine' && s.bless) more = p('With an Omen of the Blessed, only the implicit gets new numbers.') + buyRows(g, ['Omen of the Blessed']);
      else if (s.id === 'quality') { if (s.skill) does = 'Makes the skill this item gives you stronger. You need several to fill it.'; more = p(`Its quality can go up to ${s.cap}%.`); }
      else if (s.id === 'infuse') { does = `Raises its quality above the normal limit, from ${s.cap}% to ${s.most}% at most.`; more = s.full ? '' : p(`Fill its quality to ${s.cap}% first.`); }
      else if (s.id === 'forge' && s.unique) does = 'Some uniques can be Runeforged at the Verisium Anvil, which changes them. It takes Verisium and one of these Crests. The Anvil shows whether yours is one of them.', risk = 'Compare before you do it.';
      else if (s.id === 'anoint' && s.has) does = 'It has a notable passive skill already. Three other Liquid Emotions give it a different one. See the Anoints guide.';
      else if (s.id === 'vaal' && s.kind === 'flask') does = 'The last step. It Corrupts the item, and its quality goes up or down by up to 10%, to 23% at most.';
      else if (s.id === 'vaal' && (s.white || s.unique)) { does = 'The last step. It Corrupts the item, and one of these happens. How often isn’t published.'; more = `<ul>${['Nothing changes', s.unique && 'The numbers of its modifiers change, by up to 22% up or down', 'It gains a corruption enchantment', s.kind === 'socket' && VAAL.socket].filter(Boolean).map(t => `<li class="want"><span>${t}</span></li>`).join('')}</ul>` + (s.list.length ? p('The enchantments it can gain:') + li(s.list) : ''); }
      else if (s.id === 'vaal') more = `<ul>${['Nothing changes', s.fixed ? '1 to 3 modifiers are replaced with random ones, but not the Fractured ones' : '1 to 3 modifiers are replaced with random ones', 'It gains a corruption enchantment', VAAL[s.kind]].map(t => `<li class="want"><span>${t}</span></li>`).join('')}</ul>` + (s.list.length ? p('The enchantments it can gain:') + li(s.list) : '');
      else if (s.id === 'architect' && s.second) does = 'Can add a second corruption enchantment, of a different kind. If you want to try it, do it first.';
      else if (s.id === 'rune' && s.locked) more = p('A few special runes, such as Thrud’s Might, don’t work on a Corrupted item.');
      else if (s.id === 'holy' && s.fixed) more = p('What it does to Fractured modifiers isn’t known for sure.');
      else if (s.list) more = li(s.list);
      if (s.id === 'infuse' && g.rarity !== 'Rare') risk = 'It can Corrupt the item, and you can’t undo that. It ends normal crafting, and then a Vaal Orb is out too. Players find that the risk grows as the quality goes up.';
      const room = g.open && !g.stop && /^(vaal|holy|infuse)$/.test(s.id) ? 'This item still has room for modifiers. Fill it first, because you may not be able to afterwards.' : '';
      return `<details><summary><span>${s.id === 'special' ? '' : buyPic(g, s.names[0])}${title ? `<b>${title}</b>` : b(s.names)}${(s.omens || []).map(o => ` + ${coinName(g, o)}`).join('')}</span><em class="${cls}"${/^Perm/.test(label) ? ' title="You can’t undo this step"' : ''}>${label}</em></summary>${p(does)}${p(risk, 'risk')}${p(room, 'risk')}${more}${s.no || /^(catalyst|special)$/.test(s.id) ? '' : buyRows(g, [...s.names, ...(s.omens || [])])}</details>`; };
    return fold('finish', '<span>Finishing touches</span>', `<div class="pc-gear pc-guide pc-finish">${p(g.locked ? 'It’s Corrupted, so normal crafting is over. These still work.' : g.open && !g.stop ? 'This item still has room for modifiers, so fill that first. Then go from top to bottom, because a later step can rule out an earlier one. You don’t need them all.' : g.open || g.rarity === 'Unique' ? 'Go from top to bottom, because a later step can rule out an earlier one. You don’t need them all.' : 'The slots are full, but these can still improve it. Go from top to bottom, because a later step can rule out an earlier one. You don’t need them all.')}${g.finish.map(row).join('')}</div>`);
  }
  // full: every slot is taken, so each step only swaps something. Then none of them is a must.
  function guideBlock(g) {
    const full = !g.open && g.rarity === 'Rare' && g.steps.length > 0;
    const say = (v, about) => v == null ? '' : `${about ? '≈ ' : ''}${v < 0.1 ? 0 : v < 10 ? +v.toFixed(1) : Math.round(v)}%`;
    // Every way to use it: the versions of the orb first, then the omens and the pairs that work together
    const takes = l => !l ? '' : l.length === 1 ? `Takes off: ${esc(flat(l[0].text))}` : `Takes off one of ${l.length} ${l.every(m => m.slot === 'P') ? 'prefixes' : l.every(m => m.slot === 'S') ? 'suffixes' : 'modifiers'}`;
    const sided = w => w.omens.find(o => /Sinistral|Dextral/.test(o)), tag = o => /Sinistral/.test(o) ? '<i class="tg P">P</i>' : '<i class="tg S">S</i>', short = o => OMEN_SHORT.find(([re]) => re.test(o))?.[1];
    const way = (s, w, { plain, group, seen = new Set() } = {}) => { const on = !w.says && w.name === (w.name && s.name) && w.omens.length === s.omens.length && w.omens.every(o => s.omens.includes(o)), notes = [w.other && `On the ${esc(w.name)}`, w.says === 'low' && 'Takes off the one with the lowest level. We can’t tell which one that is here', takes(w.takes), ...(w.takes || w.says === 'low' ? [] : w.omens.filter(o => o !== group).map(short).filter(t => !seen.has(t) && seen.add(t))), w.only && `Works with: ${w.only.map(esc).join(', ')}`].filter(Boolean);
      const side = !group && sided(w), rest = w.omens.filter(o => o !== group), text = `${plain ? w.name ? coinName(g, w.name) : '<b>Without an omen</b>' : rest.length ? `${group ? '+ ' : ''}${rest.map(o => coinName(g, o)).join(' + ')}` : '<b>On its own</b>'}${notes.length ? `<small>${notes.join(' · ')}</small>` : ''}`;
      return `<div class="pc-omn${on ? ' on' : ''}${group ? ' in' : ''}"><span>${side ? `${tag(side)}<span>${text}</span>` : text}</span><em>${w.hit == null ? '' : say(w.hit)}</em><em class="risk">${w.lose >= 0.5 ? `${w.upTo ? '≤ ' : ''}${say(w.lose)}` : ''}</em></div>`; };
    const wayRows = s => { if (!s.ways) return ''; const [a, b] = [s.ways.filter(w => !w.omens.length), s.ways.filter(w => w.omens.length)], hit = s.ways.some(w => w.hit != null), lose = s.ways.some(w => w.lose >= 0.5), of = b.find(w => w.name && !w.other)?.name, seen = new Set();
      const sides = [...new Set(b.map(sided).filter(Boolean))].map(o => [o, b.filter(w => sided(w) === o)]), group = ([o, l]) => l.length < 2 ? way(s, l[0], { seen }) : `<div class="pc-omn grp"><span>${tag(o)}<span>${coinName(g, o)}${short(o) ? `<small>${short(o)}</small>` : ''}</span></span></div>${l.map(w => way(s, w, { group: o, seen })).join('')}`;
      return `<div class="pc-omns${hit ? '' : ' nohit'}${lose ? '' : ' nolose'}"><div class="pc-omn head"><span>${b.length ? 'Every way to use it' : 'Every version'}</span><em>${hit ? `${s.ways.some(w => w.about) ? '≈ ' : ''}<span>Adds</span>` : ''}</em><em class="risk">${lose ? 'Loses' : ''}</em></div>${a.map(w => way(s, w, { plain: true })).join('')}${b.length ? `<div class="pc-omn head"><span>${of && a.length > 1 ? `With omens, on the ${esc(of)}` : 'With omens'}</span></div>` : ''}${b.filter(w => !sided(w)).map(w => way(s, w, { seen })).join('')}${sides.map(group).join('')}</div>`; };
    const need = s => [...new Set([s.choices ? '' : s.name, ...s.omens, ...(s.ways || []).flatMap(w => [s.choices ? '' : w.name, ...w.omens])])].filter(Boolean);
    const step = (s, k) => `<details${k || full ? '' : ' open'}><summary><span class="pc-ttl">${full ? '<i class="opt">Optional</i>' : s.best ? '<i>Best next step</i>' : ''}${buyPic(g, s.name)}<span>${s.choices ? `<b>${s.op === 'up' ? 'An essence of your choice' : 'An essence or alloy of your choice'}</b>` : coinName(g, s.name)}${s.omens.map(o => `<small>+ ${coinName(g, o)}</small>`).join('')}</span></span><em title="${s.op === 'fracture' ? 'The chance that it locks a modifier you want' : 'The chance that it adds at least one modifier you want'}">${/^(annul|lock)$/.test(s.op) ? '' : say(s.hit, s.about)}</em></summary>
      <p>${[GUIDE_SAYS[s.op], ...s.omens.map(o => OMEN_SAYS.find(([re]) => re.test(o))?.[1])].filter(Boolean).map(t => `<span>${t}</span>`).join(' ')}</p>${s.op === 'fracture' ? '<p class="risk">You don’t choose which one. It works once for each item, and a Fractured item can’t take a Forgemark.</p>' : ''}${s.lose >= 0.5 ? `<p class="risk">${s.upTo ? `Up to ${say(s.lose)}` : say(s.lose, s.about)} chance that it takes off one you want.</p>` : ''}${wayRows(s)}${s.plain && !s.ways ? `<p>${s.plain.name === s.name ? 'Without the omen' : `With only the ${esc(s.plain.name)}`}: ${say(s.plain.hit, s.about)}</p>` : ''}
      ${s.choices ? `<p>${g.any ? 'Pick the one your build needs. The bright ones add a modifier you marked.' : 'Pick the one your build needs. The bright ones add a modifier most builds want.'}</p>${pickRows(g, s.choices)}` : s.list.length ? `<p>${s.op === 'fracture' ? 'What it can lock:' : 'What it can add:'}</p><ul>${s.list.map(m => `<li class="${m.want ? 'want' : ''}"><i class="${m.slot}">${m.slot}</i><span>${esc(flat(m.text))}</span><em>${say(m.p, s.about)}</em></li>`).join('')}</ul>` : ''}${need(s).length > 4 ? `<div class="pc-need">${buyRows(g, need(s))}</div>` : buyRows(g, need(s))}</details>`;
    let luck = g.chance?.length ? `<details><summary><span>${buyPic(g, 'Orb of Chance')}<b>Orb of Chance</b></span></summary><p>Turns this white base into one of the uniques below, or destroys it. The dear ones are very rare, and the game doesn’t tell the chances. With an Omen of Chance the item isn’t destroyed. With an Omen of the Ancients it becomes a random unique of the same kind of item, not only of this base.</p><ul>${g.chance.map(u => `<li class="want"><span>${esc(u.name)}</span><em>${u.ex != null ? html(u.ex) : '—'}</em></li>`).join('')}</ul>${buyRows(g, ['Orb of Chance', 'Omen of Chance', 'Omen of the Ancients'])}</details>` : '';
    if (!luck && g.rarity === 'Normal' && g.gear) luck = `<details><summary><span>${buyPic(g, 'Orb of Chance')}<b>Orb of Chance</b></span></summary><p>We don’t know a unique for this base. With an Omen of the Ancients it becomes a random unique of the same kind of item. Without that omen, don’t use it here.</p>${buyRows(g, ['Orb of Chance', 'Omen of the Ancients'])}</details>`;
    // Crafting is one section with two parts: its modifiers, then the finishing touches
    const whole = steps => { const t = steps + finishBlock(g); return t && fold('craft', '<span>Craft guide</span>', t + (Object.keys(g.buy || {}).length ? `<div class="pc-buys"><button class="pc-chip" data-buys>${buyText()}</button></div>` : '')); };
    if (!g.steps.length && !luck && !g.stop) return whole('');
    const good = g.steps.filter(s => !s.weak), weak = g.steps.filter(s => s.weak), rows = good.map(step), at = g.steps[0]?.best ? 1 : 0; rows.splice(at, 0, luck);
    if (weak.length) rows.push(`<p class="pc-sub"><b>Also possible</b> <span>They add nothing you want, lose more than they add, or do a special job.</span></p>`, ...weak.map(s => step(s, 1)));
    if (g.later?.length) rows.push(`<details class="pc-later"><summary><span><b>Not possible or no use right now</b></span><em class="no">${g.later.length}</em></summary><ul>${g.later.map(x => `<li>${buyPic(g, x.name)}${(t => t ? `<span>${t}</span>` : coinName(g, x.name, 'span'))({ up: 'Lesser, normal and Greater Essences', swap: 'Perfect and Corrupted Essences, Alloys', emotion: 'Liquid Emotions', bone: 'Bones' }[x.op])}<em>${x.why}</em></li>`).join('')}</ul></details>`);
    return whole(fold('steps', `<span>Modifiers</span><em class="room">${g.any ? 'chance of one you want' : 'chance of one most builds want'}</em>`, `<div class="pc-gear pc-guide">${g.stop ? `<p>${esc(g.stop)}</p>` : ''}${full ? `<p class="done">${g.stop ? '' : '<span>All its slots are full, so you can keep it as it is.</span> '}<span>You don’t have to do the steps below. They are only for changing a modifier, and you can’t undo a change.</span></p>` : ''}${rows.join('')}${g.any ? '' : '<p>Mark the modifiers you want, and the guide follows your list.</p>'}</div>`));
  }
  function canBlock(it, c, want) {
    if (c.locked) return fold('roll', '<span>Can still roll</span>', `<p class="pc-note">Nothing: ${esc(c.locked.toLowerCase())} items can’t be changed.</p>`);
    const say = (n, w) => n ? `${n} ${w}${n > 1 ? 'es' : ''}` : '', room = [say(free(c, 'P'), 'prefix'), say(free(c, 'S'), 'suffix')].filter(Boolean).join(', ');
    const range = t => (t.match(/\(-?[\d.]+--?[\d.]+\)%?|\d[\d.]*%?/g) || [t]).join(', ');
    const odds = { exact: '% is the chance that the next random modifier is this one, at any tier.', about: '≈ is roughly the chance that the next random modifier is this one, at any tier. A few chances (?) aren’t known yet.', unknown: 'The chances aren’t known for this item yet.' }[c.odds];
    const side = (s, name) => `<section><h4 class="${s}">${name}<small>${c[s].used} of ${c[s].max} used, best tier at item level ${it.ilvl}</small></h4><ul>${c[s].list.map(m =>
      `<li data-en="${esc(flat(m.text))}" data-tip="${esc(`${s}|${flat(m.text)}|${m.tiers.map(([lvl, t, p], i) => `T${i + 1}: ${range(t)}, needs item level ${lvl}${p == null ? '' : ', ' + pct(c, p)}`).join('\n')}`)}"><span>${esc(flat(m.text))}</span><b>T${m.tier} <i>of ${m.tiers.length}</i>${/exact|about/.test(c.odds) && free(c, s) ? `<em>${pct(c, m.chance) || '?'}</em>` : ''}</b>${starBtn(m.key in want, m.key, m.tiers.length, m.tiers[0][1])}</li>`).join('')}</ul></section>`;
    return fold('roll', `<span>Can still roll</span><em class="room">${room ? (c.asRare ? 'Free once Rare: ' : 'Free: ') + room : 'no free slots'}</em>`, `<div class="pc-can"><input placeholder="Search what can roll…" aria-label="Search what can roll" spellcheck="false" maxlength="60">${odds ? `<small>${odds}</small>` : ''}<div>${side('P', 'Prefixes')}${side('S', 'Suffixes')}<p hidden>No modifier matches.</p></div></div>`);
  }
  // ---- compared with what you wear (r.worn: one entry for each saved item of its kind) ----
  function wornBlock(r, want) {
    if (!r.worn?.length) return r.wearable ? `<p class="pc-hint">To compare it with yours, hover the one you’re wearing and press ${esc(r.mineKey)}.</p>` : '';
    const at = Math.min(r.at || 0, r.worn.length - 1), w = r.worn[at], n = Object.keys(want).length, score = c => c && n ? gearScore(c, want) : null, a = score(w.roll), b = score(r.roll);
    const rows = [...w.rows, ...(a && b ? [{ label: 'Modifiers you want', a: `${a.hits} of ${a.most}`, b: `${b.hits} of ${b.most}`, d: b.hits === a.hits ? 'same' : (b.hits > a.hits ? '+' : '−') + Math.abs(b.hits - a.hits), good: b.hits === a.hits ? null : b.hits > a.hits, total: true }] : [])];
    const lost = w.rows.filter(x => x.good === false && /^(Fire|Cold|Lightning|Chaos) Resistance$/.test(x.label));
    return `${lost.length && !w.same ? `<p class="pc-lost"><b>⚠ Less resistance</b>${lost.map(x => `<span><span>${esc(x.label)}</span> <em>${esc(x.d)}</em></span>`).join('')}<small>Check you can make up for it before you swap.</small></p>` : ''}` + fold('worn', `<span>Compared with ${esc(w.slot)}</span>${r.worn.length > 1 ? `<span class="pc-seg">${r.worn.map((x, i) => `<button data-wornat="${i}" class="${i === at ? 'on' : ''}" title="${esc(x.name)}">${esc(x.slot)}</button>`).join('')}</span>` : ''}`, `${w.same ? '<p class="pc-hint">This is the one you saved.</p>' : `<div class="pc-worn"><div class="hd"><span>${esc(w.name)}</span><span>yours</span><i></i><span>this one</span><span></span></div>${rows.map(x =>
        `<div class="${x.total ? 'tot' : ''}"><span>${esc(flat(x.label))}</span><span>${esc(x.a)}</span><i>→</i><span>${esc(x.b)}</span><span class="${x.good == null ? '' : x.good ? 'up' : 'dn'}">${esc(x.d)}</span></div>`).join('')}</div>${w.note ? `<p class="pc-hint">${esc(w.note)}</p>` : ''}`}`);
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
  // a right-click on a piece you wear asks for the gear check on it (overlay.html)
  const rightCheck = (el, s) => { el.oncontextmenu = e => { e.preventDefault(); const v = (s() || {}).slots?.[e.target.closest('[data-slot]')?.dataset.slot]; if (v) el.dispatchEvent(new CustomEvent('check', { detail: v.text, bubbles: true })); }; };
  // Where an item goes without asking, or null when only you can tell. near: the boxes it fits, in the weapon set on show.
  const autoSlot = (it, near, slots) => {
    if (near.length < 2) return near[0] || null;
    const old = near.filter(x => slots[x]?.name === it.name && slots[x].base === it.base); // the same item again, crafted on since: its own box. Two alike that aren't Rare could be a pair, so that is asked
    if (old.length) return old.length === 1 && it.rarity === 'Rare' ? old[0] : null;
    return /^[wo]/.test(near[0]) ? null : near.slice(0, 3).find(x => !slots[x]) || null; // most characters have 3 charms or fewer
  };
  let saving = Promise.resolve(); // one item after the other, so two quick rings don't both take the same empty box
  // The pop-up over the game. text: the item just copied, or '' to only look.
  async function mine(el, text) {
    const seq = el._pcSeq = (el._pcSeq || 0) + 1; el._pcItem = 'mine|' + text; el._pcBusy = false; let s, said = '', undo = null;
    dropKeys(); pop.remove(); if (!el.querySelector('.pc')) el.innerHTML = '<div class="pc"><p class="pc-msg">Opening your gear…</p></div>';
    const fits = () => (s.item?.slots || []).filter(x => !/^[wo]\d$/.test(x) || +x[1] === mineSet);
    const keep = async slot => { const was = s.slots[slot], { name, base } = s.item, char = s.char, r = await post2({ slot, text, char }); said = `Saved <b>${esc(name)}</b> as ${esc(slotName(slot))}.${was && !(was.name === name && was.base === base) ? ` It replaced ${esc(was.name)}.` : ''}`; undo = { slot, was: r.was, char }; text = ''; return r; };
    const paint = () => { if (seq !== el._pcSeq) return; pop.remove(); const it = s.item, near = fits();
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
      act(() => keep(b.dataset.slot)); };
    if (!el._mg) { el._mg = true; hoverCards(el, () => el._mineState?.() || { slots: {} }); }
    el._mineState = () => String(el._pcItem).startsWith('mine|') && s; rightCheck(el, () => el._mineState());
    await (saving = saving.then(() => act(async () => { if (!text) return getMine(); s = await post2({ look: text }); if (s.sets < mineSet) mineSet = 1; const slot = autoSlot(s.item, fits(), s.slots); return slot ? keep(slot) : s; })));
  }
  async function getMine(char) { const r = await fetch('/api/mygear' + (char == null ? '' : '?char=' + encodeURIComponent(char)), { headers: { 'x-lootsmith-token': TOKEN } }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Lootsmith is not running.'); return j; }
  // Which piece to change first: the ones that have the least of what you marked for that kind of item. Uniques and kinds without a list aren't rated.
  const weakest = (slots, set) => Object.entries(slots).filter(([id]) => !/^[wo]\d$/.test(id) || +id[1] === set).map(([id, v]) => ({ id, v, g: scoreOf(v) })).filter(x => x.g).sort((a, b) => a.g.hits / a.g.most - b.g.hits / b.g.most || (b.g.most - b.g.hits) - (a.g.most - a.g.hits));
  function upgrades(s) {
    const l = weakest(s.slots, mineSet), none = [...new Set(Object.entries(s.slots).filter(([id, v]) => (!/^[wo]\d$/.test(id) || +id[1] === mineSet) && v.roll && !scoreOf(v)).map(([, v]) => v.cls))]; if (!l.length && !none.length) return '';
    const lacks = ({ v, g }) => Object.entries(wants()[v.cls]).filter(([k]) => !g.met(k)).map(([k, [t, , text]]) => { const o = v.roll.own.find(x => x.key === k); return `<li><span>${esc(flat(text))}</span>${o && t ? ` <small>T${o.tier}, too low</small>` : ''}</li>`; }).join('');
    return `<div class="mg-up"><h4>What to upgrade first</h4><p class="hint">Weakest first, by the modifiers you marked in the gear check. It doesn’t know your damage or your passives.</p>${l.length ? `<ol>${l.map(x => `<li><button data-slot="${x.id}"><img src="${esc(x.v.icon || '')}" alt=""><span><b>${esc(slotName(x.id))}</b><small>${esc(x.v.name)}</small></span></button><em class="${x.g.cls}"><b>${x.g.word}</b><small>${x.g.hits} of ${x.g.most}</small></em>${x.g.hits < x.g.most ? `<div><small>${Object.keys(wants()[x.v.cls]).length > x.g.most ? 'Could still have:' : 'Missing:'}</small><ul>${lacks(x)}</ul></div>` : '<div><small>Nothing missing</small></div>'}</li>`).join('')}</ol>` : ''}
      ${none.length ? `<p class="hint"><span>Not rated, because you haven’t marked what you want on them:</span> ${none.map(c => `<span>${esc(c)}</span>`).join(', ')}. <span>Do that in the gear check.</span></p>` : ''}</div>`;
  }
  // My gear beside the gear check: the same boxes, with one item in full. id: the piece the new item is compared with; without it, the one on show stays
  async function beside(el, id) {
    const seq = el._mgSeq = (el._mgSeq || 0) + 1; let s; if (id) { el._at = id; if (/^[wo]\d$/.test(id)) mineSet = +id[1]; }
    try { s = await getMine(); } catch (e) { if (seq === el._mgSeq) el.innerHTML = `<div class="pc"><p class="pc-note">${esc(e.message)}</p></div>`; return; }
    if (seq !== el._mgSeq) return;
    const paint = () => { const v = s.slots[el._at]; el.innerHTML = `<div class="pc mg-side"><div class="mg-who"><span>Worn by ${who(s)}</span></div>${doll(s)}${v ? itemCard(v, el._at) : ''}<p class="pc-hint">${Object.keys(s.slots).length ? 'Click a piece to see it here. Right-click it to open it in the gear check.' : `Nothing saved yet. In game, hover something you’re wearing and press ${esc(s.key)} to save it.`}</p></div>`; el.querySelector(`[data-slot="${el._at}"]`)?.classList.add('sel'); };
    paint(); rightCheck(el, () => s); el.onclick = e => { const set = e.target.closest('[data-set]'), b = e.target.closest('[data-slot]'); if (set) mineSet = +set.dataset.set; else if (b && s.slots[b.dataset.slot]) el._at = b.dataset.slot; else return; paint(); };
  }
  // The card on the Character page: the same boxes, the picked item in full, and your gear added up
  async function minePage(el, char) {
    const seq = el._mgSeq = (el._mgSeq || 0) + 1; // a slow answer for the character you looked at before is dropped
    let s; try { s = await getMine(char); } catch (e) { if (seq === el._mgSeq) el.innerHTML = `<p class="hint">${esc(e.message)}</p>`; return; }
    const paint = () => { if (seq !== el._mgSeq) return; if (!s.slots[mineSel]) mineSel = Object.keys(s.slots)[0] || null; if (mineSet > s.sets) mineSet = 1; pop.remove(); const v = s.slots[mineSel], tot = s.totals[mineSet - 1];
      const held = document.activeElement?.closest?.('[data-slot], [data-set]')?.dataset;
      el.innerHTML = `<div class="mg-page"><div>${doll(s)}</div><div>${v ? itemCard(v, mineSel) + '<button data-drop>Remove from My gear</button>' : `<p class="hint">Nothing saved yet. In game, hover something you’re wearing, press <b>${esc(s.key)}</b> to save it. New items are then compared with it in the gear check.</p>`}</div>
        <div class="mg-tot">${tot.length ? `<h4>Written on your gear, weapon set ${ROMAN[mineSet]}</h4><dl>${tot.map(([k, x]) => `<div><dt>${esc(k)}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl><p class="hint">Only what the items say, without passives or skills, so it won’t match your character sheet.</p>` : ''}</div></div>${upgrades(s)}`;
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
    dropKeys(); pop.remove();
    if (!text) { el.innerHTML = '<div class="pc"><p class="pc-note">The game didn’t copy an item. Point at an item in the game itself, not at a picture in this window, and press the key again.</p></div>'; return; }
    if (!el.querySelector('.pc')) el.innerHTML = '<div class="pc"><p class="pc-msg">Reading the item…</p></div>'; // else what's there stays until the answer, so the window doesn't blink
    try { const r = await post({ text }, '/api/gear'); if (seq === el._pcSeq) drawGear(el, r, text, opts); }
    catch (e) { if (seq === el._pcSeq) el.innerHTML = `<div class="pc"><p class="pc-note">${esc(e.message)}</p></div>`; }
  }
  function drawGear(el, r, text, opts) {
    const it = r.item, c = r.roll, mine = () => wants()[it.cls] || {}, w0 = mine(); r.at ??= Math.max(0, (r.worn || []).findIndex(w => w.same)); // one you wear: its own box, not the other ring's
    el.innerHTML = `<div class="pc">
      <div class="pc-plate ${RARITY[it.rarity] || 'n'}">${r.icon ? `<span class="pc-art"><img src="${esc(r.icon)}" alt=""></span>` : ''}
        <div class="pc-name"><h3 title="${esc(it.name)}">${esc(it.name)}</h3><div class="base">${[[/^(Normal|Magic|Rare)$/.test(it.rarity) ? it.rarity : '', it.name === it.base ? '' : esc(it.base)].filter(Boolean).join(' '), it.ilvl && `ilvl <b>${it.ilvl}</b>`, it.corrupted && '<span class="bad">Corrupted</span>'].filter(Boolean).join(' · ')}</div></div>
        ${opts.price ? `<div class="pc-links"><button class="pc-chip" data-price title="Check this item’s price">Price check</button>${c && !c.locked && opts.craft ? '<button class="pc-chip" data-craft title="Practise on a copy of it in the crafting simulator, without spending anything">Try crafting this</button>' : ''}</div>` : ''}</div>
      ${c ? verdict(it, c, w0) : `<p class="pc-note">${esc(r.note)}</p>`}
      <div data-worn>${wornBlock(r, w0)}</div>${c ? `
      ${fold('want', `<span>What you want on ${esc(it.cls)}</span>`, `${wantList(it, c, w0)}<div class="pc-add"><input placeholder="Add a modifier you want…" aria-label="Add a modifier you want" spellcheck="false" maxlength="60"><ul hidden></ul></div>`)}
      <div class="pc-guides" data-guide></div>
      ${canBlock(it, c, w0)}` : '<div class="pc-guides" data-guide></div>'}</div>`;
    const root = el.firstElementChild, $ = s => root.querySelector(s);
    let asked = 0, made = {}, tip = null; const guide = () => { const n = ++asked; post({ text, wants: mine() }, '/api/guide').then(g => { if (n === asked && root.isConnected) { made = g; $('[data-guide]').innerHTML = guideBlock(g); $('[data-guide]').classList.toggle('pc-nobuy', !buyOn()); cardAt(root, '.pc-buy'); } }).catch(() => {}); }; // without it the rest of the check still works
    guide(); const worn = id => el.dispatchEvent(new CustomEvent('worn', { detail: id })); worn(r.worn?.[Math.min(r.at || 0, r.worn.length - 1)]?.id); // My gear beside it shows that piece
    // one card for all the names: its place is worked out after the translation, which can change its height
    const untip = () => { tip?.remove(); tip = null; };
    root.addEventListener('mouseover', e => { const n = e.target.closest('[data-coin]'); if (n === (tip && tip._for)) return; untip(); if (!n) return;
      root.insertAdjacentHTML('beforeend', buyCard(made, n.dataset.coin)); tip = root.lastElementChild; tip._for = n; tip.classList.add('coin'); requestAnimationFrame(() => { if (tip?._for === n) place(n, tip); }); });
    root.addEventListener('mouseleave', untip); el.addEventListener('scroll', untip, { capture: true, passive: true });
    root.addEventListener('toggle', e => { const id = e.target.dataset?.fold; if (id) localStorage.setItem('lootsmith.folds', [...folded().filter(x => x !== id), ...(e.target.open ? [] : [id])].join(',')); }, true);
    // changing the list redraws only the verdict and the list, so what you were searching or scrolled to stays put
    const change = (key, next) => {
      const all = wants(), w = all[it.cls] = all[it.cls] || {}, v = next(w[key]); if (v) w[key] = v; else delete w[key];
      const now = { ...w }; if (!Object.keys(w).length) delete all[it.cls];
      localStorage.setItem('lootsmith.wants', JSON.stringify(all)); dropTip();
      $('[data-verdict]').outerHTML = verdict(it, c, now); $('[data-wants]').outerHTML = wantList(it, c, now); $('[data-worn]').innerHTML = wornBlock(r, now); worn(); guide();
      root.querySelectorAll('.pc-can [data-want], .pc-add [data-want]').forEach(b => { if (b.dataset.want !== key) return; b.classList.toggle('on', !!v); b.textContent = v ? '★' : '☆'; b.setAttribute('aria-pressed', !!v); b.title = starTip(!!v); });
    };
    root.addEventListener('click', e => {
      const copy = e.target.closest('[data-buy]'); if (copy) { copyText(copy.parentElement.querySelector('b').textContent).then(ok => { if (ok === false) return; copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy'; }, 1500); }); return; } // the name as shown, so it fits the game's language
      const all = e.target.closest('[data-buys]'); if (all) { if (buyOn()) localStorage.setItem('lootsmith.guideBuy', 'off'); else localStorage.removeItem('lootsmith.guideBuy'); all.textContent = buyText(); $('[data-guide]').classList.toggle('pc-nobuy', !buyOn()); return; }
      if (e.target.closest('[data-price]')) return opts.price(text);
      if (e.target.closest('[data-craft]')) return opts.craft(text);
      const wb = e.target.closest('[data-wornat]'); if (wb) { r.at = +wb.dataset.wornat; $('[data-worn]').innerHTML = wornBlock(r, mine()); return worn(r.worn[r.at].id); }
      const t = e.target.closest('[data-tier]'); if (t) return change(t.dataset.key, ([at, of, tx]) => { const n = (at || of) + +t.dataset.tier; return [n >= of ? 0 : Math.max(1, n), of, tx]; });
      const b = e.target.closest('[data-want]') || e.target.closest('.pc-add li')?.querySelector('[data-want]'); if (b) change(b.dataset.want, had => had ? null : [0, +b.dataset.of, b.dataset.text]);
    });
    if (!c) return; // a unique: nothing to mark or roll
    // both boxes ask for the keyboard only when clicked, and give it back when left; Esc leaves the box, it doesn't close the panel
    const box = (q, show) => { q.addEventListener('mousedown', e => { if (document.activeElement !== q && e.button === 0) { e.preventDefault(); takeKeys(q); } }); q.addEventListener('blur', freeKeys);
      q.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') q.blur(); }); q.addEventListener('input', show); };
    const hits = (q, t) => q.value.toLowerCase().split(/\s+/).filter(Boolean).every(x => (window.Lang ? Lang.both(t) : t).toLowerCase().includes(x));
    const add = $('.pc-add input'), ul = $('.pc-add ul');
    const list = () => { const want = mine(), hit = r.all.filter(m => hits(add, m.text)); ul.hidden = false;
      ul.innerHTML = hit.length ? hit.map(m => `<li><i class="${m.slot}">${m.slot}</i><span>${esc(flat(m.text))}</span>${starBtn(m.key in want, m.key, m.of, m.text)}</li>`).join('') : '<p>No modifier matches.</p>'; };
    box(add, list); add.addEventListener('focus', list); add.addEventListener('blur', () => { ul.hidden = true; }); ul.addEventListener('mousedown', e => e.preventDefault()); // picking one keeps the box open for the next
    const cq = $('.pc-can input'); if (cq) box(cq, () => { let any = false;
      root.querySelectorAll('.pc-can section').forEach(s => { let n = 0; s.querySelectorAll('li').forEach(li => { li.hidden = !hits(cq, li.dataset.en); n += !li.hidden; }); s.hidden = !n; any = any || n > 0; }); $('.pc-can p').hidden = any; });
  }
  // runes, then implicits and enchants, then everything else, with a line between each group
  const grp = x => x.m.type === 'rune' ? 0 : ['implicit', 'enchant'].includes(x.m.type) ? 1 : 2;
  // a listed item, whole: numbers, requirements, sockets, every kind of modifier with its tier, and what was done to it
  const KINDS = { fractured: 'Locked: crafting can’t change it or take it off', desecrated: 'Added with a bone at the Well of Souls. An item can have only one', crafted: 'From an essence, alloy or emotion. An item can normally have only one' };
  function peek(c, l, it, foot = 'Shift keeps this card open. Click the line to compare.') { // it: your own item, for the "Yours" column. Without one, or with nothing to compare, there is no such column
    const pairs = versus(it, c), two = ownMods(it).length > 0, tiers = c.groups.flat().some(m => m.tier);
    const yours = (n, t) => !n ? '—' : n.length ? n.map(x => +x.toFixed(2)).join(' – ') + (/\d%/.test(t) ? '%' : '') : '✓', row = (cls, tier, html, n, how = '') => `<div class="${cls}">${tier ? `<i>${esc(tier)}</i>` : ''}<span>${html}</span>${two && n != null ? `<b class="${how}">${n}</b>` : ''}</div>`;
    // a line for each line of a modifier, so your number stands beside the right one
    const rows = m => { const l = m.whole ? [m.text] : m.text.split('\n'), p = pairs.get(m) || [], long = (t, i) => { const n = t.length + (!i && KINDS[m.kind] ? 11 : 0); return !two || n < 56 || n > 72 ? '' : n < 61 ? ' s1' : ' s2'; }; // a long line in smaller letters, so its label stays beside it; one that takes two rows anyway keeps its size
      return l.map((t, i) => row(`mo ${/^[PS]/.exec(m.tier || '')?.[0] || ''} ${esc(m.kind)}${p[i] ? ' same' : ''}${l.length > 1 && m.tier ? ' two' : ''}${long(t, i)}`, i ? '' : m.tier, esc(t) + (i ? '' : kind(m)), m.kind === 'free' ? '' : yours(p[i], t), p[i] ? against(p[i], t) : 'no')).join(''); };
    const box = (...x) => x.some(Boolean) ? `<section>${x.filter(Boolean).join('')}</section>` : '', line = (a, b, aug) => `<p style="margin:0">${esc(a)}${b ? `${a ? ': ' : ''}<b${aug ? ' class="aug"' : ''}>${esc(b)}</b>` : ''}</p>`;
    const kind = m => KINDS[m.kind] ? ` <em class="${m.kind}" title="${KINDS[m.kind]}">${m.kind}</em>` : /^(explicit|implicit|enchant|rune|free|use)$/.test(m.kind) ? '' : ` (${esc(m.kind)})`;
    return `<div class="pc-peek ${RARITY[c.rarity] || 'n'}${two ? ' vs' : ''}${tiers ? ' ti' : ''}"><button class="x" data-unpin aria-label="Close this card">×</button><header>${c.name ? `<span>${esc(c.name)}</span>` : ''}<span>${esc(c.base)}</span></header>` +
      box(...c.props.map(p => line(...p)), c.sockets && line('Sockets', c.sockets + (c.inside.length ? ` (${c.inside.join(', ')})` : ''))) + box(c.ilvl && line('Item level', c.ilvl), c.req && line('Requires', c.req)) +
      c.groups.map((g, i) => box(!i && two && row('mo hd', '', 'This item', 'Yours'), ...g.map(rows))).join('') +
      (c.flavour ? `<section class="fl">${esc(c.flavour)}</section>` : '') + (c.flags.length ? `<section class="bad">${esc(c.flags.join(' · '))}</section>` : '') + `<footer>${l ? `<b>${own(l.amount, l.currency)}</b> · ${l.instant ? 'Instant' : `<span translate="no">${esc(l.seller)}</span>`}` : foot}</footer></div>`;
  }
  // Shift gives the open card a window of its own (card.html, placed by app.js): drag it anywhere, as many as you like. In game the app hears the key and calls this.
  const loose = new Map(); let toClose = null; // id -> its window
  function pinCard() {
    const row = document.querySelector('.pc-l[data-id]:is(:hover, :focus-visible)'), id = row?.dataset.id; if (!id || !window.lootsmith?.onCards || loose.has(id)) return;
    const p = row.querySelector('.pc-peek'), a = p.getBoundingClientRect(); made.set(id, peek(row._l.card, row._l, row._it));
    const w = window.open('/card.html#' + [a.left, a.top, a.width, p.scrollHeight + 2, id].map(x => typeof x === 'number' ? Math.round(x) : encodeURIComponent(x)).join(), '_blank'); if (w) loose.set(id, w); else made.delete(id);
  }
  const made = new Map(), cardHtml = id => { const h = made.get(id); made.delete(id); return h || ''; }, closeCards = () => { for (const w of loose.values()) w.close(); };
  const markLoose = () => document.querySelectorAll('.pc-l[data-id]').forEach(l => l.classList.toggle('loose', loose.has(l.dataset.id)));
  window.lootsmith?.onCards?.(ids => { for (const id of loose.keys()) if (!ids.includes(id)) loose.delete(id); markLoose(); const n = ids.length;
    if (window.PC.cards) return window.PC.cards(n); // the pop-up has its own place for the button
    toClose?.remove(); toClose = null; if (n > 1) { toClose = document.createElement('button'); toClose.className = 'pc-go pc-closeall'; toClose.textContent = `Close all ${n} cards`; toClose.onclick = closeCards; document.body.append(toClose); } });
  addEventListener('keydown', e => { if (e.key === 'Shift' && !e.repeat) pinCard(); });
  // Your item beside the listed ones you picked: every number and modifier once, "—" where an item doesn't have it.
  const NUMS = [['dps', 'DPS'], ['pdps', 'Physical DPS'], ['edps', 'Elemental DPS'], ['ar', 'Armour'], ['ev', 'Evasion'], ['es', 'Energy Shield'], ['ward', 'Runic Ward']];
  // your item's own modifiers, as it was copied
  const ownMods = it => (it?.mods || []).filter(m => !m.swapped && !m.pseudo && !m.prop && /^(explicit|implicit|enchant|rune|fractured|desecrated|crafted)$/.test(m.type));
  // the same modifier, whatever its number. A rune, a built-in line and a normal modifier are never the same one, though they can read alike.
  const sigOf = (kind, t) => (/^(implicit|enchant|rune)$/.test(kind) ? kind : 'own') + '|' + t.replace(/[+-]?\d+(?:\.\d+)?/g, '#').toLowerCase().replace(/(?:\ban|#) additional (\w+?)s?\b/, '# additional $1');
  // One listed item against yours, line by line: each of yours stands beside one of theirs, the one nearest in size. Gives their modifier -> per line, your numbers
  const nums = t => (t.match(/-?\d+(?:\.\d+)?/g) || []).map(Number), size = n => n.reduce((a, b) => a + b, 0);
  // Your numbers beside their line: 'up' when yours is better, 'down' when it is worse. On a few lines the lower number is the better one.
  const WORSE = /reduced (Attack Speed|Movement Speed$|Cast Speed|Amount Recovered|Effect of Small Passive)|increased Attribute Requirements|\bslower$/i;
  const against = (n, t) => { const d = (size(n) - size(nums(t))) * (WORSE.test(t) || /^Enemies .*have -/i.test(t) ? -1 : 1); return d > 0 ? 'up' : d < 0 ? 'down' : ''; };
  function versus(it, c) {
    const pairs = new Map(), near = [];
    const ours = ownMods(it).map(m => ({ m, k: sigOf(m.type, m.text), n: nums(m.text) })), used = new Set();
    for (const m of c.groups.flat()) if (m.kind !== 'free') m.text.split('\n').forEach((t, i) => { const k = sigOf(m.kind, t), n = nums(t); for (const o of ours) if (o.k === k) near.push({ o, m, i, far: Math.abs(size(n) - size(o.n)) }); });
    for (const { o, m, i } of near.sort((a, b) => a.far - b.far)) { const p = pairs.get(m) || []; if (used.has(o) || p[i]) continue; used.add(o); p[i] = o.n; pairs.set(m, p); }
    return pairs;
  }
  function compareRows(it, listings) {
    const rows = new Map(), n = listings.length + 1;
    const add = (k, label, side, col, nums) => { if (!rows.has(k)) rows.set(k, { label, side, vals: Array(n).fill(null) }); const w = rows.get(k), v = w.vals; if (w.side === 'x') w.side = side; v[col] = v[col] ? v[col].map((x, i) => x + (nums[i] || 0)) : nums; };
    const text = (t, side, col) => { const nums = (t.match(/-?\d+(?:\.\d+)?/g) || []).map(Number), label = t.replace(/[+-]?\d+(?:\.\d+)?/g, '#'); add('m' + label.toLowerCase(), label, side, col, nums); };
    const name = t => t.replace(/# to # /, '').replace(/#%? (to )?/, '').replace(/^./, c => c.toUpperCase()); // "#% to Fire Resistance" -> "Fire Resistance": the number stands beside it
    const num = (k, label, col, v) => { if (v > 0) add('n' + k, label, 'n', col, [v]); };
    for (const [k, label] of NUMS) { num(k, label, 0, it.mods.find(m => m.id === 'equipment.' + k)?.value); listings.forEach((l, i) => num(k, label, i + 1, l.stats?.[k])); }
    for (const m of ownMods(it)) text(m.text, m.affix || 'x', 0);
    listings.forEach((l, i) => l.card.groups.flat().forEach(m => { if (m.kind !== 'free') for (const t of m.text.split('\n')) text(t, /^[PS]/.exec(m.tier || '')?.[0] || 'x', i + 1); })); // your own copy has each line apart too
    const size = v => v ? v.reduce((a, b) => a + b, 0) : -Infinity, out = [...rows.values()];
    for (const r of out) { const top = Math.max(...r.vals.map(size)); r.best = r.vals.map(v => !!v?.length && size(v) === top && r.vals.some(x => size(x) < top)); r.text = r.vals.map(v => !v ? '—' : v.length ? v.map(x => +x.toFixed(1)).join(' – ') + (/#%/.test(r.label) ? '%' : '') : '✓'); r.label = name(r.label); }
    return ['n', 'P', 'S', 'x'].flatMap(s => out.filter(r => r.side === s));
  }
  let swapMode = false; const statLists = {}; // Swap: click a modifier to replace it with another from the trade site's list
  function draw(el, r, body, opts) {
    const it = r.item, rareish = ['Rare', 'Magic'].includes(it.rarity) && it.cls && !it.area;
    const on = new Set(body.picked || r.picked || []), mins = { ...(body.mins || {}) }, maxes = { ...(body.maxes || {}) }, swaps = { ...(body.swaps || {}) }, wasOff = { ...(body.wasOff || {}) }; // wasOff: lines that were off before their swap
    let broad = !!r.broad, showHidden = false, dirty = el._pcDirty = !!opts.dirty;
    if (r.estimate) opts.seen?.(r.estimate.typical, r, body);
    const est = r.estimate, REL = { high: 'High', medium: 'Medium', low: 'Low' };
    const way = !!it.area, rows = it.mods.map((m, i) => ({ m, i })), slot = m => way ? undefined : /empty_(prefix|suffix|affix)_mods$/.exec(m.id)?.[1], // free slots sit among the modifiers; a waystone has no such list
      mainRows = rows.filter(x => (x.m.type !== 'item' || slot(x.m)) && !x.m.gone && !way).sort((a, b) => grp(a) - grp(b)), tileRows = rows.filter(x => x.m.tile), cor = id => rows.find(x => x.m.id === 'misc.' + id), itemRows = rows.filter(x => x.m.type === 'item' && !x.m.tile && !slot(x.m) && !/^misc\.(twice_)?corrupted$/.test(x.m.id));
    // Any, No, Yes or Twice: with a single button, off meant "either", and a corrupted item had no way to ask for clean ones (Jan 2027)
    const canCor = !!cor('corrupted') || (way || it.rarity === 'Magic' && it.ilvl && !it.unid && !/Relics$/.test(it.cls)) && !it.unmodifiable && !it.sanctified;
    let corrupted = !canCor ? undefined : Object.hasOwn(CORRUPT, body.corrupted || '') ? body.corrupted : on.has(cor('twice_corrupted')?.i) ? 'twice' : on.has(cor('corrupted')?.i) ? cor('corrupted').m.option === 'true' ? 'yes' : 'no' : 'any';
    let status = body.status || 'available', listed = body.listed || '', rarity = Object.hasOwn(RARITIES, body.rarity || '') ? body.rarity : way ? 'nonunique' : it.rarity.toLowerCase(), sameBase = !!(body.sameBase ?? /^Tablet/.test(it.cls));
    const levels = tileRows.filter(x => /^(type\.ilvl|req\.lvl|type\.quality|misc\.gem_level|misc\.area_level|map\.map_tier)$/.test(x.m.id)).sort((a, b) => !!b.m.wayTier - !!a.m.wayTier), stats = tileRows.filter(x => !levels.includes(x));
    const hiddenCount = mainRows.filter(x => x.m.hidden && !on.has(x.i)).length;
    const val = (o, i, d) => Number.isFinite(o[i]) ? o[i] : d;
    rows.forEach(x => { if (x.m.wayTier) on.add(x.i); }); // always searched: a waystone's price means nothing without its tier
    const under = (m, i) => m.id === 'type.ilvl' && val(maxes, i, Infinity) < m.value && !Number.isFinite(mins[i]); // a lower maximum typed: "up to 81", so your own item's level is no minimum any more
    const least = (m, i) => under(m, i) ? null : m.wayTier ? Math.min(m.value, val(maxes, i, m.value)) : m.mine && !m.low && !((val(maxes, i, m.max) ?? Infinity) < m.value) ? m.value : m.min, most = m => m.wayTier ? (mins[it.mods.indexOf(m)] > m.value ? null : m.value) : m.mine && m.low ? m.value : m.max; // the box shows your own roll; Close and Broad then allow a bit less, unless you set a number
    const nice = v => v == null ? '' : String(+(+v).toFixed(2)); // two decimals: 1.15 attacks per second
    const SLOT = { prefix: 'P', suffix: 'S', affix: 'x' };
    const tag = m => slot(m) ? `<span class="tg ${SLOT[slot(m)]}" data-tip="${{ prefix: 'P|Prefix', suffix: 'S|Suffix', affix: '|Prefix or suffix' }[slot(m)]}">${{ prefix: 'P', suffix: 'S', affix: 'P/S' }[slot(m)]}</span>` : m.affix ? `<span class="tg ${m.affix}${m.tier === 1 ? ' t1' : ''}" data-tip="${m.affix}|${m.affix === 'P' ? 'Prefix' : 'Suffix'}${m.swapped ? '|Swapped in' : ` · Tier ${m.tier ?? '?'}|${several.has(m) ? 'One modifier with several lines, joined here. It takes one slot. ' : ''}Tier 1 is the best`}">${m.affix}${m.tier ?? ''}</span>`
      : m.pseudo ? '<span class="tg x" data-tip="|Total|Several lines added together">Σ</span>' : `<span class="tg ${m.type === 'rune' ? 'R' : 'x'}" data-tip="${m.type === 'rune' ? 'R' : ''}|${esc((m.type || '')[0]?.toUpperCase() + (m.type || '').slice(1))} modifier">${esc((m.type || '?')[0].toUpperCase())}</span>`;
    // min and max boxes: scroll to change, right-click to reset (min) or clear (max)
    // "22% reduced Charges per use" is -22 on the trade site, at most: its boxes show it the way the line reads, so its minimum is that maximum turned round
    const turned = m => !!m.low && m.value < 0, turn = v => v == null ? v : 0 - v, ends = m => turned(m) ? [turn(m.cap), turn(m.floor)] : [m.floor, m.cap];
    const boxes = x => { const m = x.m; if (!m.id || (m.min == null && m.id !== 'type.ilvl' && !m.seed && !m.atMost && !m.swapped && !(m.low && m.value != null)) || (m.swapped || m.label) && !/#/.test(m.label || m.text) && !(m.cap > 1 || m.value > 1)) return ''; // "Instant Recovery": there or not, no number to ask for
      let lo = val(mins, x.i, least(m, x.i)), hi = val(maxes, x.i, most(m)); if (turned(m)) [lo, hi] = [turn(hi), turn(lo)];
      const [floor, cap] = ends(m), most1 = cap == null ? '' : floor < 0 ? `. It can be from ${nice(floor)} to ${nice(cap)}` : `. The most it can be is ${nice(cap)}`, set = turned(m) ? [maxes, mins] : [mins, maxes], accepts = turned(m) ? turn(m.max) : m.min;
      const box = (b, v, set, tip) => `<input class="pc-bx${set ? ' set' : ''}" data-b="${b}" value="${v == null ? '' : nice(v)}" placeholder="${b}" inputmode="decimal" maxlength="8" spellcheck="false" title="${tip}${most1}">`;
      return `<span class="pc-rg">${box('min', lo, Number.isFinite(set[0][x.i]), m.mine && (!m.low || turned(m)) && !Number.isFinite(set[0][x.i]) ? `Your roll. The search accepts ${nice(accepts)} or more. Click to type your own minimum, scroll to change` : 'Minimum. Click to type, scroll to change, right-click to reset')}${m.exact && m.type === 'item' && !m.pin && m.id !== 'type.ilvl' ? '' : box('max', hi, Number.isFinite(set[1][x.i]), 'Maximum. Click to type, scroll to change, right-click to clear')}</span>`; };
    const along = t => t ? `<small class="wi"><i>Comes with</i> <i>${esc(t)}</i></small>` : ''; // the other line of the same modifier
    // two lines of one modifier: one tag, with a bracket down to its second line
    const same = (a, b) => a?.m.part != null && a.m.part === b?.m.part, joined = new Set(mainRows.filter((x, k) => same(mainRows[k - 1], x))), several = new Set(mainRows.filter((x, k) => joined.has(x) || same(x, mainRows[k + 1])).map(x => x.m));
    const counted = m => !on.has(it.mods.indexOf(m)) && !!m.via?.some(id => it.mods.some((t, i) => t.id === id && on.has(i))); // searched through its total
    const row = x => { const m = x.m; return `<div class="pc-r${joined.has(x) ? ' joined' : ''}${on.has(x.i) ? ' on' : counted(m) ? ' cnt' : ''}${m.affix ? ' af-' + m.affix : slot(m) ? ' af-' + SLOT[slot(m)] : m.type === 'rune' ? ' af-R' : ''}${m.id ? '' : ' na'}${m.pseudo || m.prop ? ' total' : ''}${m.swapped ? ' sw' : ''}" data-i="${x.i}"${m.id ? '' : ' title="The trade site has no search for this line"'}${m.hidden && !showHidden && !on.has(x.i) ? ' hidden' : ''}>
        ${m.type === 'item' && !slot(m) ? '' : tag(m)}<span class="tx">${m.short ? `${esc(m.short)}<b class="pv${m.aug ? ' aug' : ''}"${m.aug ? ' title="Raised by a modifier"' : ''}>${esc(m.shown)}</b>` : esc(m.text)}${m.inProp || m.inPseudo ? ` <small title="Already counted in ${m.inProp ? 'the ' + esc(m.inProp) + ' above' : 'the total below'}, so it starts off. Click the line to ask for it too.">in ${m.inProp ? esc(m.inProp) : 'total'}</small>` : ''}${along(m.with)}</span>${boxes(x)}
        ${m.roll != null ? `<span class="roll" title="Roll: ${Math.round(m.roll * 100)}% of its range"><b style="width:${Math.max(4, Math.round(m.roll * 100))}%"></b></span>` : ''}</div>`; };
    // each listing shows the number that matters for this kind of item: DPS, its main defence, else item level
    const main = (it.mods.find(m => m.tile && /^equipment\.(dps|ar|ev|es|ward)$/.test(m.id)) || {}), mk = main.id?.split('.')[1];
    const MK = { dps: 'DPS', ar: 'AR', ev: 'EV', es: 'ES', ward: 'Ward' };
    // armour with several defences shows them all ("798 / 725, AR / EV"), as they are now; the hint says what 20% quality makes of them
    const defs = /^(ar|ev|es|ward)$/.test(mk) ? it.mods.filter(m => m.tile && /^equipment\.(ar|ev|es|ward)$/.test(m.id)).map(m => ({ k: m.id.split('.')[1], v: m.value })) : [];
    const lots = l => defs.length > 1 && l.stats;
    const plain = l => way ? +/Tier (\d+)/.exec(l.card?.base)?.[1] || null : l.ilvl, PLAIN = way ? 'Tier' : 'ilvl'; // no DPS or defence to show: a waystone's tier, else the item level
    // the listings so far, ten to a page, sorted by the heading you click. "Next" past the last one fetches ten more; after PAGES the trade site is the better place.
    const PAGES = 5, all = () => r.all || r.listings, sum = l => lots(l) ? defs.reduce((a, d) => a + (l.stats[d.k] || 0), 0) : mk ? l.stats?.[mk] : plain(l);
    const SORT = { price: l => l.ex, stat: l => sum(l) == null ? null : -sum(l), listed: l => l.indexed ? -new Date(l.indexed) : null, like: l => l.like == null ? null : -l.like }; // lowest first: cheapest, highest number, newest, most like yours
    const sorted = () => { const [k, d] = r.sort || ['price', 1], v = SORT[k]; return [...all()].sort((a, b) => { const x = v(a), y = v(b); return x == null || y == null ? (x == null) - (y == null) : d * (x - y); }); };
    const stat = l => { const many = lots(l), of = k => l.stats[k] || 0, v = many ? defs.reduce((a, d) => a + of(d.k), 0) : mk ? l.stats?.[mk] : plain(l), mine = many ? defs.reduce((a, d) => a + d.v, 0) : mk ? main.value : way ? it.tier : it.ilvl;
      const name = mk ? many ? defs.map(d => MK[d.k]).join(' / ') : MK[mk] : PLAIN, full = Object.entries(l.stats?.full || {}).filter(([k]) => MK[k]).map(([k, x]) => x + ' ' + MK[k]).join(', ');
      const cls = v == null || mine == null ? '' : v > mine * 1.05 ? ' up' : v < mine * 0.95 ? ' down' : '';
      return `<span class="st${cls}" title="${mk ? name + ' as it is now' : way ? 'Waystone tier' : 'Item level'}${mk && full ? '. With 20% quality: ' + full : ''}${l.stats?.req ? '. Requires level ' + l.stats.req : ''}">${v == null ? '—' : many ? defs.map(d => Math.round(of(d.k))).join(' / ') : esc(mk ? Math.round(v) : v)}<small>${many ? '' : name}${l.stats?.req ? (many ? '' : ' · ') + 'lv ' + l.stats.req : ''}</small></span>`; };
    // one line per listing: equal prices can hide very different items (the DPS column shows the better buy)
    const PURSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.2 2.2h5.6L9.4 4.6c2.9 1 4.6 3.7 4.6 6.3 0 2.5-2.4 3.4-6 3.4s-6-.9-6-3.4c0-2.6 1.7-5.3 4.6-6.3z" fill="currentColor"/><path d="M5.6 4.9h4.8" stroke="#2a1608" stroke-width="1.1" stroke-linecap="round"/></svg>';
    const listing = l => { const person = l.whisper ? l : null; return `<div class="pc-l"${l.card ? ` tabindex="0" data-l="${all().indexOf(l)}"${l.id ? ` data-id="${esc(l.id)}"` : ''}` : ''}>
        ${l.icon ? `<img class="ic" src="${esc(l.icon)}" alt="">` : '<span></span>'}
        <span class="pr">${own(l.amount, l.currency)}</span>${stat(l)}
        <span class="who"><i class="${l.instant ? 'instant' : esc(l.online)}" title="${l.instant ? 'Instant buyout' : l.online === 'offline' ? 'In person, seller offline' : 'In person, seller online'}"></i>${l.instant ? 'Instant' : `<span translate="no">${esc(l.seller)}</span>`}${l.like == null ? '' : `<small${l.like >= 95 ? ' class="hi"' : ''} title="How close this one is to yours: each line you search with counts the same, and a number far above yours lowers it just like one far below">${l.like}% match</small>`}</span>
        <span class="end">${l.indexed ? ago(l.indexed) : ''}${l.instant ? `<a class="go" href="${esc(l.url || r.url)}" ${l.id ? `data-travel="${esc(l.id)}"` : 'data-ext'} target="_blank" rel="noopener" title="Open just this item on the trade site, where you can travel to the seller's hideout">${PURSE}Travel</a>`
          : person ? `<button data-whisper="${esc(person.whisper)}" title="Copy the trade message for ${esc(person.seller)}">Whisper</button>` : ''}</span>
        ${l.card ? peek(l.card, null, it) : ''}</div>`; };
    const tiled = id => tileRows.some(x => x.m.id === id);
    const facts = [[/^(Normal|Magic|Rare)$/.test(it.rarity) && !r.market ? it.rarity : '', it.name ? esc(it.base) : ''].filter(Boolean).join(' '), it.ilvl && !tiled('type.ilvl') && `ilvl <b>${it.ilvl}</b>`, it.req && !tiled('req.lvl') && `req <b>${it.req}</b>`, it.quality && !tiled('type.quality') && `q <b>${it.quality}%</b>`, it.stack > 1 && `stack <b>${it.stack}</b>`, it.corrupted && '<span class="bad">Corrupted</span>'].filter(Boolean);
    const wikiName = it.rarity === 'Unique' && it.name ? it.name : it.base;
    const unitBtn = `<span class="unit pc-seg">${['auto', 'exalted', 'divine', 'chaos'].map(id => `<button data-unit="${id}" class="${PC.priceIn === id ? 'on' : ''}" title="Show prices in ${CURRENCIES[id]}">${id === 'auto' ? 'Auto' : SHORT[id]}</button>`).join('')}</span>`;
    // few sellers can ask anything: what similar items go for, or a button that looks for them
    const s = r.similar, quote = t => `“${esc(flat(t))}”`;
    const near = r.back ? `<div class="pc-sim"><span>${r.spare ? 'Items like yours: one line may be missing' : 'Items like yours, with lower rolls'}${r.lacks ? `<small>Most of these don’t have ${quote(r.lacks)}</small>` : ''}</span><button class="pc-more" data-back>‹ Exact matches</button></div>`
      : s?.estimate ? `<div class="pc-sim"><span>Similar items: about <b>${html(s.estimate.typical)}</b> · ${s.about ? 'about ' : ''}${s.total >= 10000 ? '10,000+' : s.total.toLocaleString()} listed<small>${s.lacks ? `Most lack ${quote(s.lacks)}, so yours should be worth more` : s.spare ? 'One line may be missing' : 'With slightly lower rolls'}</small></span><button class="pc-more" data-similar>Show</button></div>`
      : r.near && r.total ? `<div class="pc-sim"><span>${r.total > 1 ? `Only ${r.total} match, so this price` : 'Only one matches, so this price'} is a rough guess</span><button class="pc-more" data-near title="Search once more, with one line allowed to be missing">Find similar items</button></div>`
      : r.none ? '<div class="pc-sim"><span>No similar items for sale either</span></div>' : '';
    const use = r.white, craft = opts.guide && use?.craft, chanceOpen = el._pcChance === body.text; // open stays open when the price comes in
    dropKeys();
    el.innerHTML = `<div class="pc">
      <div class="pc-plate ${RARITY[it.rarity] || (r.market ? 'c' : 'n')}">
        ${r.icon ? `<span class="pc-art"><img src="${esc(r.icon)}" alt=""></span>` : ''}
        <div class="pc-name"><h3 title="${esc(it.name || it.base)}">${esc(it.name || it.base)}</h3>${facts.length ? `<div class="base">${facts.join(' · ')}</div>` : ''}</div>
        <div class="pc-links"><a class="pc-chip" href="https://www.poe2wiki.net/wiki/${encodeURIComponent(wikiName.replace(/ /g, '_'))}" data-ext target="_blank" rel="noopener">Wiki</a><a class="pc-chip" href="https://poe2db.tw/us/${encodeURIComponent(wikiName.replace(/ /g, '_'))}" data-ext target="_blank" rel="noopener">poe2db</a></div>
      </div>
      <div class="pc-val${dirty ? ' dim' : ''}" data-est>
        ${r.market ? `<div class="vt"><span class="big">${html(est.typical)}</span><span class="pc-tagx high"><i></i>Exchange</span>${unitBtn}</div>
          <div class="sub"><span>each, on the Currency Exchange</span>${r.stackValue ? `<span>your ${r.stack}: <b>${html(r.stackValue)}</b></span>` : ''}</div><div data-trend></div>`
        : est ? `<div class="vt"><span class="big">${html(est.typical)}</span><span class="pc-tagx ${est.reliability}" title="Reliability: how much there is to go on, and how closely the cheapest prices agree"><i></i><span data-say="Reliability: ${REL[est.reliability]}">${REL[est.reliability]}</span></span>${r.autoBroad ? '<span class="pc-tagx broad" title="Similar items, found with Broad: rolls at least 80% as good as yours, and one modifier may be missing">Broad</span>' : ''}${unitBtn}</div>
          ${strip(r.listings, est)}
          <div class="sub"><span>${est.high > est.low ? `${html(est.low)} – ${html(est.high)}` : 'all at ' + html(est.low)}</span>${est.reliability !== 'low' ? `<span title="Just under the cheapest matching listings, so yours is among the first a buyer sees">Sell fast: <b>${html(listAt(est.low))}</b></span>` : ''}<span><b>${r.about ? 'about ' : ''}${r.total >= 10000 ? '10,000+' : r.total.toLocaleString()}</b> listed${r.cached ? ' · < 5 min ago' : ''}</span></div>${near}
`
        : r.pending ? '<div class="pc-msg" data-pending role="status">Searching the trade site…</div>' : `<div class="pc-msg">${r.total ? 'Listings found, but their prices could not be converted.' : r.more && !r.end ? `No price yet: none of the ${r.looked} cheapest really has your numbers.` : 'No price: nobody is selling a match right now.'}</div>`}
      </div>
      ${way ? wayBlock(it) : ''}
      ${(tileRows.length || rareish) && !r.market ? `<div class="pc-sec"><span>Item</span>${/^(Normal|Magic|Rare)$/.test(it.rarity) ? `<button class="pc-rar ${rarity}" data-rar title="Which rarity to compare with">${RARITIES[rarity]}</button>
          <div class="pc-menu" popover>${Object.entries(RARITIES).map(([k, t]) => `<button class="${k}${k === rarity ? ' on' : ''}" data-rarity="${k}">${t}</button>`).join('')}</div>` : ''}${rareish ? `<span class="pc-seg" title="Compare with every item of this kind, or only with this base type">
          <button data-base="0" class="${sameBase ? '' : 'on'}">All ${esc(it.cls.replace(/^Tablet$/, 'Tablets'))}</button><button data-base="1" class="${sameBase ? 'on' : ''}">${esc(it.base)} only</button></span>` : ''}</div>
        ${tileRows.length ? `<div class="pc-rows pc-base">${levels.length ? `<div class="pc-pair">${levels.map(row).join('')}</div>` : ''}${stats.length ? `<div class="pc-grid${way ? ' way' : ''}">${stats.map(row).join('')}</div>` : ''}</div>` : ''}` : ''}
      ${it.trialGuide ? (() => { const x = rows.find(x => x.m.id === 'misc.area_level'); return trialBlock(it, x && val(mins, x.i, x.m.min), x && val(maxes, x.i, x.m.max)); })() : ''}
      ${mainRows.length && !r.market ? `
        <div class="pc-sec"><span>Modifiers</span><span class="pc-seg"><button data-swap class="${swapMode ? 'on' : ''}" title="When on, click a modifier to replace it with another one in the search">Swap</button></span><span class="seg pc-seg"><button data-mode="close" data-say="Close match" class="${broad ? '' : 'on'}" title="Rolls at least 90% as good as yours">Close</button><button data-mode="broad" class="${broad ? 'on' : ''}" title="Rolls at least 80% as good as yours, and one of your modifiers may be missing. Never one you swapped in or typed a number for">Broad</button></span></div>
        <div class="pc-rows">${mainRows.map((x, k) => (k && grp(mainRows[k - 1]) !== grp(x) ? '<i class="pc-split"></i>' : '') + row(x)).join('')}</div>
        ` : ''}
      ${r.market ? '' : `<div class="pc-mores">${hiddenCount && mainRows.length ? `<button class="pc-more" data-more>▾ Show ${hiddenCount} hidden line${hiddenCount > 1 ? 's' : ''}</button>` : ''}</div>`}
      ${(itemRows.length || use || canCor) && !r.market ? `<div class="pc-flags">${canCor ? `<span class="pc-cor"><span>Corrupted</span><span class="pc-seg">${Object.entries(CORRUPT).map(([k, [t, tip]]) => `<button data-cor="${k}" class="${corrupted === k ? 'on' : ''}" title="${tip}">${t}</button>`).join('')}</span></span>` : ''}${itemRows.map(row).join('')}${craft ? craft.ok ? '<button class="use" data-guide-base title="Open it in the White bases guide">Good for crafting</button>' : `<span class="use low" title="This one’s item level is too low for the modifiers they want">Crafters want item level ${craft.low}</span>` : ''}${use?.chance ? `<button class="use" data-chance aria-expanded="${chanceOpen}" title="A valuable unique has this base">Good for chancing</button>` : ''}</div>` : ''}
      ${use?.chance && !r.market ? `<div class="pc-uses" data-uses ${chanceOpen ? '' : 'hidden'}><p>Turns this white base into one of the uniques below, or destroys it. The dear ones are very rare, and the game doesn’t tell the chances. With an Omen of Chance the item isn’t destroyed.</p>${use.chance.map(u => `<div tabindex="0"><span>${esc(u.name)}</span><b>${u.ex != null ? html(u.ex) : '—'}</b>${u.card ? peek(u.card, null, null, u.ex != null ? `<b>${html(u.ex)}</b>` : '') : ''}</div>`).join('')}</div>` : ''}
      ${r.left?.length && !dirty ? `<p class="pc-note" data-left>Too many lines for one search, so these are off: ${r.left.map(t => `<span>${esc(flat(t))}</span>`).join(', ')}</p>` : ''}
      <p class="pc-note" data-dirty ${dirty ? '' : 'hidden'}>Changed. Press Search for an updated price.</p>
      <div class="pc-act">${r.market ? '' : `<button class="pc-go" data-go${el._pcBusy ? ' disabled' : ''}>Search</button>`}${opts.save && body.text ? `<button class="pc-more" data-save title="Keep this item and your choices in your saved list">${opts.saved(body.text) ? '★ Saved' : '☆ Save'}</button>` : ''}${opts.gear && body.text && !/^\s*Rarity: /.test(body.text) /* copied on a website: no prefixes and suffixes to check */ && !way && !r.market && it.ilvl && ['Normal', 'Magic', 'Rare'].includes(it.rarity) ? '<button class="pc-more" data-gear title="How good this item is for you, and what it can still roll">Gear check ›</button>' : ''}
        <a href="${esc(r.url)}" data-ext target="_blank" rel="noopener">Trade site ↗</a></div>
      ${r.market ? '' : `<div class="pc-lf"><span>Sellers</span><span class="pc-seg">${Object.entries(SELLERS).map(([k, t]) => `<button data-status="${k}" class="${status === k ? 'on' : ''}">${t}</button>`).join('')}</span>
        <span>Listed</span><span class="pc-seg">${Object.entries(LISTED).map(([k, t]) => `<button data-listed="${k}" class="${listed === k ? 'on' : ''}">${t}</button>`).join('')}</span></div>`}
      ${!r.total && !r.pending && !r.market ? `<div class="pc-none" data-none>${r.more && !r.end ? `<strong>None in the ${r.looked} cheapest</strong>The trade site counts every item as if it had 20% quality, and these have less than you asked for.<br><button class="pc-more" data-further>Load 10 more</button>` : `<strong>No matches found</strong>Nobody is selling an item with everything you chose. ${on.size ? 'Switch some lines off or lower a number, then Search.' : ''}`}${r.near ? '<br><button class="pc-more" data-near>Find similar items</button>' : ''}</div>` : ''}
      ${r.listings.length ? `<div class="pc-list${defs.length > 1 ? ' wide' : ''}" data-list ${opts.showListings ? '' : 'hidden'}></div><div class="pc-page" data-page hidden></div><div class="pc-bar" data-bar hidden><button class="pc-go" data-cmp></button><button class="pc-more" data-cmpno>Clear</button></div>` : ''}
    </div>`;
    const $ = s => el.querySelector(s), rar = $('[data-rar]');
    // its own menu, not a <select>: over the game the panel can't take the keyboard, and a <select>'s list closes without it
    if (rar) { const menu = rar.popoverTargetElement = rar.nextElementSibling;
      menu.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { menu.hidePopover(); if (b.dataset.rarity === rarity) return; menu.querySelector('.on').classList.remove('on'); b.classList.add('on'); rarity = b.dataset.rarity; rar.className = 'pc-rar ' + rarity; rar.textContent = b.textContent; changed(); })); }
    $('[data-guide-base]')?.addEventListener('click', () => opts.guide(it.base));
    cardAt(el, '[data-uses] > div'); $('[data-chance]')?.addEventListener('click', e => { const b = $('[data-uses]'), on = b.hidden; b.hidden = !on; el._pcChance = on ? body.text : null; e.target.setAttribute('aria-expanded', on); });
    if (r.market) trend($('[data-trend]'), it.name || it.base);
    const changed = () => { dirty = el._pcDirty = true; el.querySelectorAll('.pc-r[data-i]').forEach(r => r.classList.toggle('cnt', counted(it.mods[r.dataset.i]))); $('[data-left]')?.remove(); $('[data-est]').classList.add('dim'); if (el._pcLate) return; const n = $('[data-dirty]'); n.textContent = 'Changed. Press Search for an updated price.'; n.hidden = false; };
    const turnOn = (rw, i) => { if (!on.has(i)) { on.add(i); rw.classList.add('on'); } };
    el.querySelectorAll('[data-i]').forEach(rw => {
      const i = +rw.dataset.i, m = it.mods[i];
      const swappable = m.type !== 'item' && !m.pseudo && !m.prop;
      if (swappable) rw.addEventListener('click', e => { if (swapMode && !e.target.closest('[data-b]')) { e.stopImmediatePropagation(); openPick(rw, i, m); } });
      if (!m.id) return;
      rw.addEventListener('click', e => { if (e.target.closest('[data-b]') || (swapMode && swappable) || m.wayTier) return; on.has(i) ? on.delete(i) : on.add(i); rw.classList.toggle('on', on.has(i)); changed(); });
      const shows = [], showAll = () => shows.forEach(f => f()); // a maximum below your roll changes what the minimum shows
      rw.querySelectorAll('[data-b]').forEach(bx => {
        const back = turned(m), way = back ? turn : v => v, isMin = (bx.dataset.b === 'min') !== back, store = isMin ? mins : maxes, [floor, cap] = ends(m);
        const show = () => { const v = way(val(store, i, isMin ? least(m, i) : most(m))); bx.value = v == null ? '' : nice(v); bx.classList.toggle('set', Number.isFinite(store[i])); };
        shows.push(show);
        const within = (v, typed) => { if (typed && (cap === 0 && v > 0 || (m.flip || back) && v < 0)) v = -v; return cap == null ? v : Math.min(Math.max(v, floor ?? 0), cap); }; // the numbers stop at the most the game can roll
        bx.addEventListener('wheel', e => {
          e.preventDefault();
          const cur = way(val(store, i, isMin ? (least(m, i) ?? m.value) : (most(m) ?? (m.wayTier ? mins[i] : m.value) ?? m.min))) ?? 0, step = Math.abs(m.value ?? cur) >= 100 ? 5 : Number.isInteger(+cur) ? 1 : 0.1;
          store[i] = way(within(Math.round((+cur + (e.deltaY < 0 ? step : -step)) * 10) / 10));
          turnOn(rw, i); showAll(); changed(); // changing a value switches the line on, like Exiled Exchange
        }, { passive: false });
        bx.addEventListener('contextmenu', e => { e.preventDefault(); delete store[i]; showAll(); changed(); });
        bx.addEventListener('mousedown', e => {
          if (document.activeElement === bx || e.button !== 0) return;
          e.preventDefault();
          takeKeys(bx).then(() => bx.select());
        });
        let cancel = false, typed = false; // typed: your own roll typed back in still counts, as "at least this"
        bx.addEventListener('input', () => { typed = true; });
        bx.addEventListener('keydown', e => {
          e.stopPropagation(); // Esc here cancels the edit, it doesn't close the panel
          if (e.key === 'Enter') bx.blur();
          if (e.key === 'Escape') { cancel = true; bx.blur(); }
        });
        bx.addEventListener('blur', () => {
          const t = bx.value.trim().replace(',', '.'), v = way(within(Number(t), true));
          if (!cancel && t === '' && Number.isFinite(store[i])) { delete store[i]; changed(); }
          else if (!cancel && t !== '' && Number.isFinite(v) && typed && v !== store[i]) { store[i] = v; turnOn(rw, i); changed(); }
          cancel = typed = false; showAll(); freeKeys();
        });
      });
    });
    $('[data-swap]')?.addEventListener('click', e => { swapMode = !swapMode; e.target.classList.toggle('on', swapMode); el.querySelector('.pc-pick')?.remove(); freeKeys(); });
    // the picker: a search box over the trade site's list for this kind of line; picking one changes the line, ready to search
    function openPick(rw, i, m) {
      const open = el.querySelector('.pc-pick'); open?.remove(); if (open && open._i === i) return freeKeys();
      const relic = /Relics$/.test(it.cls), group = relic ? 'sanctum' : m.key && m.type === 'desecrated' ? 'desecrated' : ['implicit', 'rune', 'enchant', 'skill'].includes(m.type) ? m.type : 'explicit';
      const p = document.createElement('div'); p.className = 'pc-pick'; p._i = i;
      p.innerHTML = '<input placeholder="Search ' + ((relic || group === 'explicit') && m.affix ? (m.affix === 'P' ? 'prefixes' : 'suffixes') + ' for ' + esc(it.base || 'this item') : (relic ? 'relic' : group) + ' modifiers') + '…" spellcheck="false" maxlength="60"><ul><p>Loading…</p></ul>';
      rw.after(p); const q = p.querySelector('input'), ul = p.querySelector('ul'); takeKeys(q);
      q.addEventListener('mousedown', e => { if (document.activeElement !== q && e.button === 0) { e.preventDefault(); takeKeys(q); } }); q.addEventListener('blur', freeKeys);
      ul.addEventListener('mousedown', e => { if (e.target.closest('li')) e.preventDefault(); }); // the search box keeps the keyboard until a line is picked
      const go = id => { if (id) { if (!swaps[i] && !on.has(i)) wasOff[i] = true; swaps[i] = id; on.add(i); } else { delete swaps[i]; if (wasOff[i]) on.delete(i); else on.add(i); delete wasOff[i]; } delete mins[i]; delete maxes[i]; changed();
        // only the item's lines change here, without asking the trade site: Search does that, once for everything you changed
        const n = $('[data-dirty]'), k = el._pcSwap = (el._pcSwap || 0) + 1; post({ ...mine(), quick: true }).then(x => { if (root.isConnected && k === el._pcSwap) draw(el, { ...r, item: x.item, broad }, mine(), { ...opts, showListings: opts.showListings || list && !list.hidden, dirty: true }); }, e => { n.textContent = e.message; n.hidden = false; }); };
      const who = it.rarity === 'Unique' ? { name: it.name || '', id: m.id || '' } : {}, lk = [group, it.base || '', m.affix || '', who.name, who.id].join('|'), list = statLists[lk] = statLists[lk] || fetch('/api/stat-list?' + new URLSearchParams({ group, base: it.base || '', slot: m.affix || '', ...who }), { headers: { 'x-lootsmith-token': TOKEN } }).then(x => { if (!x.ok) throw new Error('refused'); return x.json(); });
      list.catch(() => { delete statLists[lk]; }); // a failed answer isn't kept: opening the list again asks again
      const show = async () => { let all; try { all = await list; } catch { ul.innerHTML = '<p>The list could not be loaded. Click the line twice to try again.</p>'; return; }
        if (!all.length) { ul.innerHTML = '<p>Nothing to swap: this item always has this line.</p>'; return; }
        const w = q.value.toLowerCase().split(/\s+/).filter(Boolean);
        const hit = all.filter(e => w.every(x => [e.text, e.with || ''].map(t => window.Lang ? Lang.both(t) : t).join(' ').toLowerCase().includes(x))).slice(0, 80);
        ul.innerHTML = (swaps[i] ? '<li class="back" data-back>↶ Back to this item’s own line</li>' : '') + (hit.length ? hit.map(e => `<li data-id="${esc(e.id)}" data-en="${esc(e.text)}"><span>${esc(e.text)}</span>${along(e.with)}</li>`).join('') : '<p>No modifier matches.</p>'); };
      q.addEventListener('input', show); q.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); p.remove(); freeKeys(); } });
      ul.addEventListener('click', e => { const li = e.target.closest('li'); if (!li) return; const back = 'back' in li.dataset; p.remove(); freeKeys(); const own = m.own || m.text, now = back ? own : li.dataset.en /* not the text shown: that may be translated */, pd = it.mods.findIndex(x => x.id === 'equipment.pdps' && !x.optional); rw.querySelector('.tx').textContent = now;
        if (pd >= 0 && /Physical Damage/.test(own)) /Physical Damage/.test(now) ? on.add(pd) : on.delete(pd); // "what if this were fire": don't ask for the old Physical DPS
        go(back ? null : li.dataset.id); });
      show();
    }
    el.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { broad = b.dataset.mode === 'broad'; el.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('on', x === b)); changed(); }));
    const mine = () => ({ ...body, picked: [...on], mins, maxes, broad, status, listed, rarity, corrupted, sameBase, swaps, wasOff, near: undefined }), list = $('[data-list]');
    const again = () => draw(el, { ...r, broad }, mine(), { ...opts, showListings: list && !list.hidden, dirty }); // the same check, with what you changed since
    el._pcLast = { key: body.text || body.name + '|' + body.type, again, mine, opts, item: it, redo: !!r.pending }; // redo: no answer yet, so coming back to it asks again
    el.querySelectorAll('[data-unit]').forEach(b => b.addEventListener('click', () => { setPriceIn(b.dataset.unit); again(); }));
    $('[data-save]')?.addEventListener('click', async e => { const b = e.currentTarget; b.disabled = true; try { await opts.save(mine(), dirty ? null : r.back || r); b.textContent = '★ Saved'; } catch (x) { const n = $('[data-dirty]'); n.textContent = x.message; n.hidden = false; } b.disabled = false; });
    // the card opens above its line, or below it, or as near as it fits
    // click listings to mark them, up to three, then see them beside your own item
    const marked = new Set(), bar = $('[data-bar]'), root = $('.pc'), scroller = () => { let x = root; while (x && !(x.scrollHeight > x.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(x).overflowY))) x = x.parentElement; return x; };
    const mark = l => { const k = +l.dataset.l; if (!marked.delete(k) && marked.size < 3) marked.add(k); showMarks(); };
    const showMarks = () => { el.querySelectorAll('[data-l]').forEach(l => { l.classList.toggle('cm', marked.has(+l.dataset.l)); }); bar.hidden = !marked.size; $('[data-cmp]').textContent = `Compare ${marked.size} with yours`; };
    const markable = () => el.querySelectorAll('[data-l]').forEach(l => { l._l = all()[+l.dataset.l]; l._it = it; l.addEventListener('click', e => { if (!e.target.closest('a, button, .pc-peek')) mark(l); }); l.addEventListener('keydown', e => { if (e.target === l && ['Enter', ' '].includes(e.key)) { e.preventDefault(); mark(l); } }); });
    $('[data-cmpno]')?.addEventListener('click', () => { marked.clear(); showMarks(); });
    $('[data-cmp]')?.addEventListener('click', () => {
      const ls = [...marked].sort((a, b) => a - b).map(k => all()[k]), s = scroller(), at = s?.scrollTop, c = document.createElement('div'); c.className = 'pc-cmp'; c.style.setProperty('--n', ls.length + 1);
      c.innerHTML = `<div class="cr hd"><button class="pc-more" data-back>‹ Back</button><span class="v">Yours</span>${ls.map(l => `<span class="v">${own(l.amount, l.currency)}</span>`).join('')}</div>` +
        compareRows(it, ls).map((x, i, all) => `<div class="cr${i && all[i - 1].side !== x.side ? ' cut' : ''}"><span class="${x.side}">${esc(x.label)}</span>${x.text.map((t, k) => `<span class="v${x.best[k] ? ' best' : ''}">${esc(t)}</span>`).join('')}</div>`).join('') + '<p class="pc-msg">Green is the highest number in its row. The same modifier from several places, like a rune, is added up.</p>';
      root.append(c); root.classList.add('cmp'); if (s) s.scrollTop = 0; c.querySelector('[data-back]').onclick = () => { root.classList.remove('cmp'); c.remove(); if (s) s.scrollTop = at; };
    });
    $('[data-near]')?.addEventListener('click', () => { if (el._pcLate) return flash(el); check(el, { ...(dirty ? mine() : body), near: true }, { ...opts, showListings: true }); });
    const view = x => draw(el, { ...x, broad }, mine(), { ...opts, showListings: true, dirty });
    $('[data-similar]')?.addEventListener('click', () => view({ ...r, ...s, similar: null, near: false, cached: false, all: null, page: 0, sort: null, end: false, back: r }));
    // ten more of the same search. While the first ten aren't full, the price comes from them too.
    const further = async page => { const x = await post({ more: r.more, page }), had = all().length; if (!root.isConnected) return; Object.assign(r, { end: x.end, all: x.listings, total: x.total, about: x.about, looked: x.looked, dry: x.listings.length === had }); if (had < 10) view({ ...r, listings: x.listings, estimate: x.estimate, near: r.near && x.total < 10 }); return true; };
    $('[data-further]')?.addEventListener('click', async e => { const b = e.currentTarget; b.disabled = true; b.innerHTML = '<span class="spin"></span>Loading…'; try { await further(1); } catch (x) { b.disabled = false; b.textContent = 'Try again'; const n = $('[data-dirty]'); n.textContent = x.message; n.hidden = false; } });
    $('[data-back]')?.addEventListener('click', () => view(r.back));
    $('[data-gear]')?.addEventListener('click', () => opts.gear(body.text));
    $('[data-more]')?.addEventListener('click', e => { showHidden = !showHidden; el.querySelectorAll('.pc-r').forEach(rw => { if (it.mods[+rw.dataset.i]?.hidden) rw.hidden = !showHidden && !on.has(+rw.dataset.i); }); const n = el.querySelectorAll('.pc-r[hidden]').length; e.target.textContent = showHidden || !n ? '▴ Hide them again' : `▾ Show ${n} hidden line${n > 1 ? 's' : ''}`; });
    el.querySelectorAll('[data-base]').forEach(b => b.addEventListener('click', () => { sameBase = b.dataset.base === '1'; el.querySelectorAll('[data-base]').forEach(x => x.classList.toggle('on', x === b)); changed(); }));
    el.querySelectorAll('[data-cor]').forEach(b => b.addEventListener('click', () => { if (b.dataset.cor === corrupted) return; corrupted = b.dataset.cor; el.querySelectorAll('[data-cor]').forEach(x => x.classList.toggle('on', x === b)); changed(); }));
    const seg = (attr, set) => el.querySelectorAll(`[data-${attr}]`).forEach(b => b.addEventListener('click', () => {
      set(b.dataset[attr]); localStorage.setItem('lootsmith.' + attr, b.dataset[attr]);
      el.querySelectorAll(`[data-${attr}]`).forEach(x => x.classList.toggle('on', x === b)); changed();
    }));
    seg('status', v => { status = v; }); seg('listed', v => { listed = v; });
    $('[data-go]')?.addEventListener('click', () => {
      if (el._pcLate) return flash(el);
      if (!dirty) { const t = el.querySelectorAll('[data-list]'); if (t.length) t.forEach(x => { x.hidden = false; }); else check(el, body, { ...opts, showListings: true }); return; }
      check(el, mine(), { ...opts, showListings: true });
    });
    // marking a waystone modifier only redraws this block: no new search
    const redrawWay = () => { $('[data-way]').outerHTML = wayBlock(it); wireWay(); };
    const wireWay = () => { $('[data-way]')?.addEventListener('waymarks', redrawWay); el.querySelectorAll('[data-way] :is([data-avoid], [data-want])').forEach(b => b.addEventListener('click', () => {
      const av = avoided(), wt = wanted(), k = b.dataset.avoid ?? b.dataset.want, [to, other] = b.dataset.want == null ? [av, wt] : [wt, av];
      if (!to.delete(k)) { to.add(k); other.delete(k); } // one or the other, never both
      Stash.write('way', { ...Stash.read('way'), av: [...av], wt: [...wt] });
      redrawWay();
    }));
      $('[data-stashtab]')?.addEventListener('click', () => { const tab = document.querySelector('[data-area=stash]'); if (!tab) return opts.stash?.(); const o = Stash.store(); o.kind = 'way'; Stash.keep(o); tab.click(); });
      $('[data-stash]')?.addEventListener('click', e => { const b = e.currentTarget; copyText(waySearch()).then(ok => { if (ok === false) return; b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1500); }); }); };
    wireWay();
    // a trials range sets the Area level line to it, ready to search
    el.querySelectorAll('[data-trial]').forEach(b => b.addEventListener('click', () => {
      const i = it.mods.findIndex(m => m.id === 'misc.area_level'), rw = el.querySelector(`[data-i="${i}"]`); if (!rw) return;
      const [lo, hi] = b.dataset.trial.split(',').map(Number); mins[i] = lo; maxes[i] = hi; turnOn(rw, i);
      rw.querySelectorAll('[data-b]').forEach(bx => { bx.value = bx.dataset.b === 'min' ? lo : hi; bx.classList.add('set'); });
      el.querySelectorAll('[data-trial]').forEach(x => x.classList.toggle('pick', x === b)); changed();
    }));
    const links = box => { box.querySelectorAll('[data-whisper]').forEach(b => b.addEventListener('click', () => {
      copyText(b.dataset.whisper).then(ok => { if (ok === false) return; b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Whisper'; }, 1500); });
    }));
    box.querySelectorAll('[data-travel]').forEach(a => a.addEventListener('click', async e => {
      e.preventDefault(); if (a.dataset.wait) return; a.dataset.wait = 1; a.innerHTML = '<span class="spin"></span>Travel'; const go = opts.open || (u => window.open(u));
      try { const x = await post({ travel: a.dataset.travel }); if (x.url) { go(x.url); a.innerHTML = PURSE + 'Travel'; } else { a.textContent = 'Gone'; a.classList.add('gone'); a.title = 'No longer for sale at this price'; return; } }
      catch { go(a.href); a.textContent = 'Full list'; a.title = 'The trade site was busy, so this opened the whole search. Click again for just this item'; } // still gets you there
      delete a.dataset.wait;
    }));
    box.querySelectorAll('[data-ext]').forEach(a => a.addEventListener('click', e => { if (opts.open) { e.preventDefault(); opts.open(a.href); } })); };
    links(el); if (list) fill();
    function fill() {
      const ls = sorted(), n = Math.ceil(ls.length / 10), at = r.page = Math.min(r.page || 0, n - 1), [by, dir] = r.sort || ['price', 1], cheap = by === 'price' && dir === 1, last = at === n - 1, more = r.more && !r.end && n < PAGES;
      const head = (k, t, tip) => `<button data-sort="${k}" class="${by === k ? 'on' : ''}" title="${tip}${by === k ? '. Click again to turn it round' : ''}">${t}${by === k ? `<i>${(k === 'price') === (dir === 1) ? '▲' : '▼'}</i>` : ''}</button>`;
      list.innerHTML = `<div class="pc-l hd"><span></span>${head('price', 'Price', 'Cheapest first')}${head('stat', defs.length > 1 ? defs.map(d => MK[d.k]).join(' / ') : mk ? MK[mk] : PLAIN, 'Highest first')}<span>Seller${ls.some(l => l.like != null) ? head('like', 'Match', 'Most like yours first') : ''}</span>${head('listed', 'Listed', 'Newest first')}</div>${ls.slice(at * 10, at * 10 + 10).map(listing).join('')}`;
      const pg = $('[data-page]'), of = cheap ? `of ${r.about ? 'about ' : ''}${r.total >= 10000 ? '10,000+' : Math.max(r.total, ls.length).toLocaleString()}` : `of the ${ls.length} cheapest`;
      pg.hidden = n < 2 && !more; pg.innerHTML = `<span class="pc-seg">${n > 1 ? [...Array(n)].map((_, k) => `<button data-p="${k}" class="${k === at ? 'on' : ''}" aria-label="Page ${k + 1}">${k + 1}</button>`).join('') : ''}</span>` +
        (last && !more ? '' : `<button class="pc-more" data-next>${last && (!cheap || ls.length % 10) ? 'Load 10 more' : 'Next ›'}</button>`) + `${r.dry && last ? '<small>None of the last 10 has your numbers.</small>' : ''}<small>${at * 10 + 1}–${Math.min(at * 10 + 10, ls.length)} ${of}</small>` + (last && !more && !r.end && n >= PAGES ? `<a href="${esc(r.url)}" data-ext target="_blank" rel="noopener">More on the trade site ↗</a>` : '');
      links(list); links(pg); cardAt(el, '.pc-l'); markable(); showMarks(); markLoose();
      const turn = p => { r.page = p; fill(); list.firstElementChild.scrollIntoView({ block: 'nearest' }); };
      list.querySelectorAll('[data-sort]').forEach(b => b.onclick = () => { r.sort = [b.dataset.sort, by === b.dataset.sort ? -dir : 1]; turn(0); });
      pg.querySelectorAll('[data-p]').forEach(b => b.onclick = () => turn(+b.dataset.p));
      const next = pg.querySelector('[data-next]'); if (next) next.onclick = async () => {
        if (!last) return turn(at + 1);
        next.disabled = true; next.innerHTML = '<span class="spin"></span>Loading…';
        try { if (await further(n + 1) && list.isConnected) turn(cheap ? at + 1 : 0); }
        catch (e) { next.disabled = false; next.textContent = 'Try again'; const s = pg.querySelector('small'); s.textContent = e.message; s.className = 'bad'; }
      };
    }
  }

  // The last price check again, as you left it; false when there hasn't been one.
  function last(el) {
    const l = el._pcLast; if (!l) return false;
    if (/^(mine|gear)\|/.test(el._pcItem)) { if (l.redo) { check(el, l.mine(), l.opts); return true; } el._pcSeq++; el._pcBusy = false; el._pcItem = l.key; swapMode = false; l.again(); }
    return true;
  }

  // How often a boss drops it, as a colour and words: for the Bosses guide, in the app and in the game
  const dropRarity = c => c == null ? ['r0', 'Not known yet'] : c === 100 ? ['r5', 'Always'] : [c >= 20 ? 'r4' : c >= 5 ? 'r3' : c >= 1 ? 'r2' : 'r1', (c >= 20 ? 'Common' : c >= 5 ? 'Uncommon' : c >= 1 ? 'Rare' : 'Very rare') + ' · ' + (c < 0 ? 'under ' + -c : c) + '%'];
  window.PC = { dropRarity, check, last, pinCard, cardHtml, closeCards, compareRows, gear, mine, minePage, beside, gearScore, chanceAt, fmt, html, listAt, esc, CURRENCIES, setCurrencies, setPriceIn, get priceIn() { return priceIn; } };
})();
