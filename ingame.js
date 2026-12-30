// What the Lootsmith symbol opens over the game: Stash search and the guides, small enough for the price check's pop-up (overlay.html).
// The marks are the ones of the app's Stash search tab (stash.js) and the guides are its texts (boss-data.js, map-data.js, bases-data.js).
(() => {
  const TABS = { boss: 'Bosses', maps: 'Map content', mine: 'My gear', stash: 'Stash search', temple: 'Temple planner', bases: 'White bases' }, { esc } = PC, T = s => window.Lang ? Lang.T(s) : s;
  const seek = l => [].concat(l).filter(Boolean).map(window.Lang ? Lang.both : String).join(' ').toLowerCase(); // the English words and, in another language, those too
  const words = () => find.toLowerCase().split(/\s+/).filter(Boolean), fits = l => { const t = seek(l); return words().every(w => t.includes(w)); };
  let out, tab = 'stash', kind = 'way', find = '', mods = null, lines = [], items = null, shown = null; // shown: the item you pressed the key on
  const $ = q => out.querySelector(q), api = p => fetch('/api/' + p, { headers: { 'x-lootsmith-token': TOKEN } }).then(r => r.ok ? r.json() : null).catch(() => null);

  const css = document.createElement('style'); css.textContent = `
    .ig { height:470px; display:flex; flex-direction:column; gap:8px; }
    .ig-seg { display:grid; grid-template-columns:repeat(3, 1fr); flex-wrap:wrap; gap:3px; } .ig-seg button { flex:1 1 auto; padding:4px 5px; border-radius:8px; background:none; color:#b8ab99; font-size:13px; white-space:nowrap; } .ig-seg button:hover { color:#fff3dc; background:#ffffff14; } .ig-seg button[aria-pressed=true] { color:#17110b; font-weight:700; background:#dcb774; }
    .ig-seg.kinds { display:flex; } .ig-seg.kinds button { flex:0 0 auto; padding:4px 7px; background:#ffffff0f; font-size:12.5px; } .ig-seg.kinds button[aria-pressed=true] { background:#dcb774; }
    .ig input { width:100%; padding:6px 10px; font:inherit; color:var(--bone); background:#0f0c0bb3; border:1px solid #ffffff1f; border-radius:9px; } .ig input::placeholder { color:#958877; }
    .ig-body { flex:1; min-height:0; overflow-y:auto; border-radius:10px; } .ig-wb { display:grid; gap:5px; padding-top:8px; border-top:1px solid #ffffff1a; } .ig p { margin:0; } .ig-body > p, .ig-note { color:#b3a899; font-size:12.5px; }
    .ig-saved { flex:none; max-height:98px; overflow-y:auto; margin:0; padding:0; list-style:none; } .ig-saved li { display:flex; align-items:center; gap:8px; padding:2px 0; } .ig-saved b { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } .ig-saved small { color:#b3a899; } .ig-saved button { padding:2px 10px; font-size:13px; }
    .ig .pc-wm { padding:2px 4px; border-radius:7px; font-size:13.5px; line-height:1.3; color:#e6e1dc; } .ig .pc-wm:hover { background:#ffffff0a; } .ig .pc-wm button { width:26px; height:24px; } .ig .pc-wm.bad { color:#ff8a70; } .ig .pc-wm.good { color:#9fd07a; }
    .ig-foot { display:flex; align-items:center; gap:8px; } .ig-foot .pc-go { flex:1; padding:7px 14px; } .ig-long { color:#ffb09c; font-size:13px; } .ig-long:empty { display:none; }
    .ig h3 { margin:10px 0 4px; font:700 14.5px var(--display); color:var(--gold-hi); } .ig h3:first-child { margin-top:0; }
    .ig details { margin-bottom:4px; border-radius:10px; background:#ffffff0d; } .ig summary { padding:6px 11px; border-radius:10px; font-weight:700; cursor:pointer; } .ig summary:hover { background:#ffffff14; } .ig details[open] > summary { color:#fff3dc; } .ig summary small { font-weight:400; color:#b3a899; }
    .ig-in { display:grid; gap:7px; padding:2px 11px 10px; font-size:13.5px; line-height:1.4; } .ig-in p b, .ig-in li b { color:#f3e3c4; } .ig-in ol, .ig-in ul { margin:0; padding-left:19px; } .ig-in li + li { margin-top:4px; } .ig-in em { display:block; color:#b3a899; }
    .ig-in h4 { margin:4px 0 0; font:700 13.5px var(--display); color:var(--gold-hi); }
    .ig-it { display:grid; grid-template-columns:26px 1fr auto; align-items:center; gap:3px 8px; } .ig-it img { width:26px; height:26px; object-fit:contain; } .ig-it > span { min-width:0; } .ig-it small { display:block; color:#b3a899; } .ig-it > div { text-align:right; font-size:12.5px; white-space:nowrap; } .ig-it > div img { width:15px; height:15px; vertical-align:-3px; }
    .ig .r5 { color:#8fd694; } .ig .r4 { color:#cfd8a0; } .ig .r3 { color:#f0c46a; } .ig .r2 { color:#f09a5a; } .ig .r1 { color:#f07a7a; } .ig .r0 { color:#bdb5ae; }`;
  css.textContent += `
    .ig.one { height:auto; max-height:470px; } .ig.gear { height:auto; } body.wide { .ig-seg:not(.kinds) { grid-template-columns:repeat(6, 1fr); } } .ig-name { font:700 17px/1.2 var(--display); color:#e6e1dc; } .ig-name.Magic { color:#9a9aff; } .ig-name.Rare { color:#ffff77; } .ig-name.Unique { color:#e08c4e; }
    .ig p.ig-sum { font-weight:700; color:#b3a899; } .ig p.ig-sum.good { color:#9fd07a; } .ig p.ig-sum.bad { color:#ff8a70; } .ig .pc-wm small { display:block; font-weight:400; color:#e3bd79; } .ig .pc-wm .plain { padding-left:64px; } .ig .pc-wm [data-want][aria-pressed="true"] { background:#4b8a2b; color:#fff; }`;
  document.head.append(css);

  // ---- Stash search ----
  // The app only copies searches made of quoted parts, so your own text gets quotes round its loose words, which means the same to the game
  const quoted = t => (String(t || '').replace(/[\r\n]+/g, ' ').match(/!?"[^"]*"|[^\s"]+/g) || []).map(p => p.endsWith('"') ? p.replace(/^!"/, '"!') : `"${p}"`).filter(p => !/^"!?"$/.test(p)).join(' '); // !"x" becomes "!x": none with x
  const text = (k, s) => k === 'own' ? quoted(s.text) : k === 'way' || mods ? Stash.search(k, s, mods) : '';
  const needMods = async k => { if (!['way', 'own'].includes(k) && !mods) { const p = await api('mods'); if (p?.craft && Object.keys(p.bases).length) mods = p; } };
  const NOLIST = 'The list of modifiers couldn’t be loaded. Check your internet connection, then open this page again.';
  async function copy(b, t) {
    const long = $('.ig-long'), say = t.length > Stash.MAX ? `Too long: the game’s box takes ${Stash.MAX} characters and this has ${t.length}. Unmark something.` : !t ? NOLIST : await window.lootsmith?.copy(t) ? '' : 'Copying didn’t work. Copy it from the Stash search tab in Lootsmith.';
    if (long) long.textContent = say; if (say || b.dataset.was) return;
    const was = b.dataset.was = b.dataset.copy === 'now' ? 'Copy the search' : 'Copy'; b.textContent = 'Copied'; setTimeout(() => { b.textContent = was; delete b.dataset.was; }, 1500);
  }
  function foot() { // only what follows from the marks
    const s = Stash.read(kind), t = text(kind, s), more = Object.values(s.f).some(Boolean) || Object.entries(s.n).some(([k, v]) => v && s.wt.includes(k)) || s.rarity || s.corrupted;
    $('[data-copy=now]').disabled = !t || t.length > Stash.MAX; $('.ig-long').textContent = t.length > Stash.MAX ? `Too long: the game’s box takes ${Stash.MAX} characters and this has ${t.length}. Unmark something.` : '';
    $('.ig-note').textContent = !t ? 'Mark ✓ on what you want and ⚠ on what to avoid.' : more ? 'The numbers and choices you set in the Stash search tab count too.' : '';
    const c = $('[data-clear]'); if (!c) return; c.hidden = !t; c.textContent = 'Clear all'; delete c.dataset.sure;
  }
  const row = (x, n, s, note = '') => { const no = s.av.includes(x.key), yes = s.wt.includes(x.key) && !note;
    return `<div class="pc-wm${no ? ' bad' : yes ? ' good' : ''}"><button data-avoid="${esc(x.key)}" aria-pressed="${no}" aria-label="Avoid this modifier" aria-describedby="ig${n}" title="Avoid this modifier">⚠</button><button data-want="${esc(x.key)}" aria-pressed="${s.wt.includes(x.key)}" aria-label="I want this modifier" aria-describedby="ig${n}" title="I want this modifier">✓</button><span id="ig${n}"><span>${esc(x.text)}</span>${note}</span></div>`; };
  function rows() {
    const s = Stash.read(kind), marked = l => s.av.includes(l.key) || s.wt.includes(l.key);
    const l = lines.filter(x => fits(x.text)); l.sort((a, b) => marked(b) - marked(a)); // what you marked comes first, until you look for something else
    $('.ig-body').innerHTML = l.map((x, n) => row(x, n, s)).join('')
      || `<p>${lines.length ? 'No modifier has those words.' : NOLIST}</p>`;
  }
  function savedList() {
    const l = Stash.store().saved; $('.ig-saved').hidden = !l.length;
    $('.ig-saved').innerHTML = l.map((x, n) => `<li><b translate="no">${esc(x.name)}</b><small>${esc(Stash.NAMES[x.kind] || 'Your own text')}</small><button data-copy="${n}">Copy</button></li>`).join('');
  }
  async function stash() {
    const k = Stash.store().kind; if (Object.hasOwn(Stash.NAMES, k)) kind = k; // the kind you last looked at, here or in the app
    const now = kind; $('.ig-main').innerHTML = `<ul class="ig-saved" aria-label="Saved searches"></ul><div class="ig-seg kinds">${Object.entries(Stash.NAMES).map(([k, n]) => `<button data-kind="${k}" aria-pressed="${k === kind}">${n}</button>`).join('')}</div>
      <input type="search" placeholder="Find a modifier…" aria-label="Find a modifier" value="${esc(find)}"><div class="ig-body"><p>Loading…</p></div>
      <p class="ig-long" role="status"></p><p class="ig-note"></p><div class="ig-foot"><button class="pc-go" data-copy="now" disabled>Copy the search</button><button data-clear hidden>Clear all</button></div>`;
    savedList(); await needMods(now); if (tab !== 'stash' || now !== kind || !$('.ig-saved')) return;
    lines = now === 'way' || mods ? Stash.lines(now, mods) : []; rows(); foot();
  }
  function mark(b) { // one or the other, never both
    const { avoid, want } = b.dataset, k = avoid || want, [to, other] = avoid ? ['av', 'wt'] : ['wt', 'av'], s = Stash.read(kind);
    if (s[to].includes(k)) s[to] = s[to].filter(x => x !== k); else { s[to].push(k); s[other] = s[other].filter(x => x !== k); }
    Stash.write(kind, s); if (tab === 'item') return drawItem(); const row = b.closest('.pc-wm'), no = s.av.includes(k), yes = s.wt.includes(k); // the list stays where it is under your mouse
    row.className = 'pc-wm' + (no ? ' bad' : yes ? ' good' : ''); row.querySelector('[data-avoid]').setAttribute('aria-pressed', no); row.querySelector('[data-want]').setAttribute('aria-pressed', yes); foot();
  }

  // ---- one item, with your marks on it ----
  function drawItem() {
    const it = shown, s = Stash.read(kind), low = l => s.wt.includes(l.key) && s.n[l.key] > l.v, good = it.lines.filter(l => s.wt.includes(l.key) && !low(l)).length, bad = it.lines.filter(l => s.av.includes(l.key)).length;
    const sum = good && bad ? `${good} you want, ${bad} to avoid` : good ? `${good} you want` : bad ? `${bad} to avoid` : it.lines.some(low) ? 'What you want is on it, but too low' : 'Nothing you marked is on it';
    $('.ig-sum').className = 'ig-sum' + (bad ? ' bad' : good ? ' good' : ''); $('.ig-sum').textContent = sum;
    $('.ig-body').innerHTML = it.lines.map((l, n) => l.key ? row(l, n, s, low(l) ? `<small>You want at least ${s.n[l.key]}</small>` : '') : `<div class="pc-wm"><span class="plain">${esc(l.text)}</span></div>`).join(''); foot();
  }
  async function itemCard(el, text) {
    tab = 'item'; const it = shown = Stash.item(text, mods); let say = !it.english ? 'The search finds English words, so the game has to be in English.' : !it.kind ? 'Stash search has no marks for this kind of item.' : it.unid ? 'Identify this item first. Its modifiers aren’t known yet.' : '';
    frame(el, `<div class="ig one">${it.name ? `<div class="ig-name ${it.rarity || ''}">${esc(it.name)}</div>` : ''}<p class="ig-sum" role="status">Loading…</p><div class="ig-body"></div><p class="ig-long" role="status"></p><p class="ig-note"></p><div class="ig-foot"></div></div>`);
    if (!say) { kind = it.kind; await needMods(kind); if (tab !== 'item' || shown !== it) return; if (kind !== 'way' && !mods) say = NOLIST; else { shown = Stash.item(text, mods); if (!shown.lines.length) say = 'This item has no modifiers.'; } }
    $('.ig-foot').innerHTML = (say ? '' : '<button class="pc-go" data-copy="now">Copy the search</button>') + '<button data-list>Open Stash search</button>';
    if (say) { shown = null; $('.ig-sum').textContent = say; } else drawItem();
  }

  // ---- the guides ----
  const load = src => document.querySelector(`script[src="${src}"]`)?.ready || (() => { const s = document.createElement('script'); s.src = src; document.head.append(s); return s.ready = new Promise((ok, no) => { s.onload = ok; s.onerror = () => { s.remove(); no(new Error(src)); }; }); })();
  // Pictures and prices of the things the guides name. The price list is big, so only those are kept, for ten minutes.
  async function guideItems() {
    if (items && Date.now() - items.at < 600000) return items.of;
    const t = await fetch('/data.js').then(r => r.text()), D = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)), of = {};
    const names = new Set([...BOSSES.flatMap(b => [b.keys, b.one, b.also, b.run]), ...MAP_CONTENT.flatMap(m => [m.keys, m.get])].flatMap(l => (l || []).map(d => d[0])).concat(WHITE_BASES.flatMap(g => g.bases.map(b => b[0])))), pic = p => p && 'https://repoe-fork.github.io/poe2/' + p;
    for (const c of D.categories || []) for (const i of c.items) if (names.has(i.name)) of[i.name] = { ex: i.ex, icon: i.icon };
    for (const u of D.uniques || []) if (names.has(u.name) && !u.corrupted && !(of[u.name]?.ex <= u.ex)) of[u.name] = { ex: u.ex, icon: u.icon }; // a unique with several versions: the cheapest
    for (const u of D.uniqueList || []) if (names.has(u.name) && !of[u.name]?.icon) of[u.name] = { ...of[u.name], icon: pic(u.art) };
    for (const n of names) if (!of[n]?.icon) of[n] = { ...of[n], icon: pic(D.art?.[n]) };
    items = { at: Date.now(), of }; return of;
  }
  const item = (of, [n, note], right = '') => `${of[n]?.icon ? `<img src="${esc(of[n].icon)}" alt="" loading="lazy">` : '<i></i>'}<span><span>${esc(n)}</span>${note ? `<small>${esc(note)}</small>` : ''}</span><div>${right}${of[n]?.ex != null ? `<div>${PC.html(of[n].ex)}</div>` : ''}</div>`;
  const list = (t, l, row) => l?.length ? `<h4>${t}</h4><div class="ig-it">${l.map(row).join('')}</div>` : '';
  const fold = (name, small, body) => `<details name="ig"><summary><span>${esc(name)}</span>${small ? ` <small>${small}</small>` : ''}</summary><div class="ig-in">${body}</div></details>`;
  const say = (b, x) => x ? `<p><b>${esc(b)}</b> <span>${esc(x)}</span></p>` : '';
  const groups = (l, of, card) => [...new Set(l.map(x => x.group))].map(g => `<h3>${esc(g)}</h3>` + l.filter(x => x.group === g).map(x => card(x, of)).join('')).join('');
  const drop = of => ([n, c, note]) => { const [cls, words] = PC.dropRarity(c); return item(of, [n, note], `<span class="${cls}">${words}</span>`); };
  const GUIDES = {
    boss: of => groups(BOSSES.filter(b => fits([b.name, b.where, ...[b.keys, b.one, b.also, b.run].flatMap(l => (l || []).map(d => d[0]))])), of, b => fold(b.name, '', say('Where:', b.where) + say('How:', b.how) +
        list('You need', b.keys, ([n, k]) => item(of, [n], k > 1 ? `<span>${k} ×</span>` : '')) + list('Always drops one of these', b.one, drop(of)) + list('Always drops', b.also?.filter(d => d[1] === 100), drop(of)) + list('Can also drop', b.also?.filter(d => d[1] !== 100), drop(of)) + list('Win a run with a relic', b.run, drop(of)))) +
      ['Campaign bosses', 'Map bosses'].map((t, i) => { const l = Object.entries(MORE_BOSSES).filter(([k]) => (k === 'Maps') === !!i).flatMap(x => x[1]).filter(fits); return l.length ? (i ? '' : '<h3>These have no drops of their own.</h3>') + fold(t, l.length, l.map(([n, w, r]) => say(n, w) + say('First kill:', r)).join('')) : ''; }).join(''),
    maps: of => groups(MAP_CONTENT.filter(m => fits([m.name, m.what, ...m.facts.flat(), ...(m.parts || []).map(p => p.name), ...[...m.keys || [], ...m.get || []].map(d => d[0])])), of, m => fold(m.name, '', `<p>${esc(m.what)}</p>` + m.facts.map(([t, x]) => say(t, x)).join('') +
        (m.parts || []).map(p => `<h4>${esc(p.name)}</h4>` + p.say.map(([t, x]) => say(t, x)).join('')).join('') + (m.steps ? `<h4>Step by step</h4><ol>${m.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : '') +
        list('Keys to look for', m.keys, d => item(of, d)) + list(m.keys ? 'What else you get' : m.id === 'tablets' ? 'The Tablets' : 'What you get', m.get, d => item(of, d)) +
        (m.ask ? '<h4>What players ask</h4>' + m.ask.map(([q, a, why]) => `<div><p><b>${esc(q)}</b></p><p>${esc(a)}</p>${why ? `<em>${esc(why)}</em>` : ''}</div>`).join('') : '') +
        (m.tree ? `<h4>${esc(m.tree.name)}</h4><p>${esc(m.tree.earn)}</p><ul>${m.tree.first.map(([n, x]) => `<li><b>${esc(n)}</b> <span>${esc(x)}</span></li>`).join('')}</ul>` : ''))),
    bases: of => WHITE_BASES.map(g => [g, fits(g.name) ? g.bases : g.bases.filter(b => fits([b[0], b[3]]))]).filter(x => x[1].length).map(([g, l]) => fold(g.name, `${l.length} ${l.length > 1 ? 'bases' : 'base'}`,
        `<ul>${g.why.map(([lv, x]) => `<li><b>Item level ${lv}</b> <span>${esc(x)}</span></li>`).join('')}</ul>` + l.map(([n, want, low, x]) => `<div class="ig-wb"><div class="ig-it">${item(of, [n, ['', 'For certain builds', 'Wanted', 'Most wanted'][want]])}</div>${say('Item level', low < g.why[0][0] ? `${g.why[0][0]} is best, ${low} still sells` : `${g.why[0][0]} or higher`)}<p>${esc(x)}</p></div>`).join(''))).join(''),
  };
  async function guide() {
    const now = tab; $('.ig-main').innerHTML = `<input type="search" placeholder="Search this guide…" aria-label="Search this guide" value="${esc(find)}"><div class="ig-body"><p>Loading…</p></div>`;
    let ok = true; try { await Promise.all(['boss-data.js', 'map-data.js', 'bases-data.js'].map(load)); } catch { ok = false; }
    if (tab !== now) return; if (!ok) return void ($('.ig-body').innerHTML = '<p>This guide couldn’t be opened. Try again.</p>');
    drawGuide(); if (await guideItems().catch(() => null) && tab === now && !$('.ig details[open]')) drawGuide(); // the texts are there at once, pictures and prices a moment later
  }
  const drawGuide = () => { $('.ig-body').innerHTML = GUIDES[tab](items?.of || {}) || '<p>Nothing matches. Try another word.</p>'; };

  function open(el, what) {
    tab = Object.hasOwn(TABS, what) ? what : 'stash'; find = ''; window.lootsmith?.typing?.(false);
    frame(el, `<div class="ig${['mine', 'temple'].includes(tab) ? ' gear' : ''}"><div class="ig-seg" aria-label="Lootsmith">${Object.entries(TABS).sort((a, b) => T(a[1]).localeCompare(T(b[1]))).map(([k, n]) => `<button data-tab="${k}" aria-pressed="${k === tab}">${n}</button>`).join('')}</div><div class="ig-main" style="display:contents"></div></div>`);
    if (tab === 'mine') PC.mine($('.ig-main'), ''); else if (tab === 'temple') { $('.ig-main').innerHTML = '<div></div>'; Temple.mount($('.ig-main').firstChild, true); } else (tab === 'stash' ? stash : guide)();
  }
  function frame(el, html) {
    out = el; out.innerHTML = html; const ig = $('.ig');
    ig.addEventListener('click', async e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.tab) window.lsOpen(d.tab);
      else if (d.kind) { const o = Stash.store(); o.kind = d.kind; Stash.keep(o); find = ''; stash(); }
      else if (d.avoid || d.want) mark(b);
      else if ('list' in d) { if (shown) { const o = Stash.store(); o.kind = kind; Stash.keep(o); } window.lsOpen('stash'); }
      else if (d.copy === 'now') copy(b, text(kind, Stash.read(kind)));
      else if (d.copy) { const x = Stash.store().saved[+d.copy]; if (!x) return; await needMods(x.kind); copy(b, text(x.kind, x.s)); }
      else if ('clear' in d) { if (!d.sure) { d.sure = '1'; b.textContent = 'Click again to clear'; return; } // no question box: it would take the keyboard from the game
        const s = Stash.read(kind); Object.assign(s, { av: [], wt: [], n: {}, f: {}, all: '', rarity: '', corrupted: '' }); Stash.write(kind, s); rows(); foot(); } });
    // The find box: the panel has the keyboard only while you type in it (see overlay:typing in app.js)
    const isFind = t => t.type === 'search', free = () => setTimeout(() => { if (!(document.hasFocus() && document.activeElement?.type === 'search')) window.lootsmith?.typing?.(false); }, 60);
    ig.addEventListener('mousedown', e => { const t = e.target; if (!isFind(t) || document.activeElement === t || e.button) return; e.preventDefault(); Promise.resolve(window.lootsmith?.typing?.(true)).then(() => { if (t.isConnected) t.focus(); else free(); }); });
    ig.addEventListener('focusout', e => { if (isFind(e.target)) free(); });
    ig.addEventListener('keydown', e => { if (isFind(e.target) && e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); e.target.blur(); } });
    ig.addEventListener('input', e => { if (!isFind(e.target)) return; find = e.target.value; tab === 'stash' ? rows() : drawGuide(); $('.ig-body').scrollTop = 0; });
    ig.addEventListener('toggle', e => { if (e.target.open) e.target.scrollIntoView({ block: 'start' }); }, true); // opening one closes the other, which can be a long one above it
  }
  addEventListener('storage', e => { // marked or saved in the app
    if (!out?.querySelector('.ig') || !/^lootsmith\.(stash|avoid|waywant)$/.test(e.key)) return; if (tab === 'stash') { savedList(); rows(); foot(); } else if (tab === 'item' && shown) drawItem(); });
  window.InGame = { open, item: itemCard, quoted };
})();
