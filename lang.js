// Lootsmith in another language. The app itself is written in English; this swaps the words as they reach the screen.
// ru: Russian, es: Spanish.
//   lang/ru.js       our own words, { English: Russian }. {0}, {1}… stand for the changing parts, which are translated too;
//                    {0|предмет|предмета|предметов} picks the word that goes with the number (Spanish has two: {0|objeto|objetos}). <1>…</1>, <2/>… are the bold words, links and
//                    pictures inside the sentence, numbered in the English order.
//   lang/ru-game.js  the game's words, made by tools/make-lang.js
//   lang/item.js     turns an item copied from a game in another language into the English one the rest of Lootsmith reads
(root => {
  const NUM = '[+-]?(?:\\d+(?:[.,]\\d+)*(?:\\([+-]?[\\d.]+[-–—][+-]?[\\d.]+\\))?|\\([+-]?[\\d.]+[-–—][+-]?[\\d.]+\\)|#)', NUMS = new RegExp(NUM, 'g');
  const squash = s => s.replace(/\s+/g, ' ').trim(), up = s => s.charAt(0).toUpperCase() + s.slice(1), down = s => s.charAt(0).toLowerCase() + s.slice(1);
  const LATIN = /[A-Za-z]/;
  // 1 предмет, 2 предмета, 5 предметов; 1 objeto, 2 objetos
  const plural = (n, a, es) => { n = Math.abs(parseFloat(/[\d.]+(?=\D*$)/.exec(String(n).replace(/[\s,]/g, '')))); /* the last number: "Free: 2 prefixes, 3" suffixes */ if (es) return a[n === 1 ? 0 : 1]; if (n % 1) return a[1]; const d = n % 10, h = n % 100; return d === 1 && h !== 11 ? a[0] : d >= 2 && d <= 4 && (h < 12 || h > 14) ? a[1] : a[2] ?? a[1]; };
  const put = (to, args, es) => to.replace(/\{(\d+)(?:\|([^}]*))?\}/g, (m, i, w) => w ? plural(args[i], w.split('|'), es) : args[i] ?? '');

  // One modifier wording as a key with its numbers taken out, and which of them change: "+{0} to Strength" -> "# to Strength", ['{0}']
  function shape(s) { const parts = []; const key = squash(s.replace(/[+-]?\{(\d+)\}|[+-]?\d+(?:[.,]\d+)*/g, (m, i) => { parts.push(i != null ? +i : m.replace(/^\+/, '')); return '#'; })); return { key, parts }; }
  const bare = s => s.replace(/[+-]?\{(\d+)\}/g, '{$1}'); // the sign comes with the number
  function lines(pairs, from, to) {
    const m = new Map();
    for (const p of pairs) { const { key, parts } = shape(p[from]); if (!m.has(key)) m.set(key, []); m.get(key).push([parts, bare(p[to])]); }
    return (s, better) => { // better: where one wording stands for several, the one to prefer
      let first = null; const found = s.match(NUMS) || [], l = m.get(squash(s.replace(NUMS, '#'))); if (!l) return null;
      for (const [parts, out] of l) { const args = []; if (parts.length === found.length && parts.every((p, i) => typeof p === 'number' ? (args[p] = found[i], true) : found[i].replace(/^\+/, '') === p || found[i] === '#')) { const r = put(out, args); if (!better || better(r)) return r; first ??= r; } }
      return first;
    };
  }

  function make(game, ui = {}, code = 'ru') {
    const es = code === 'es', names = new Map(Object.entries(game.names)), tidy = s => squash(s.replace(/["“”]/g, '')), texts = new Map(Object.entries(game.texts).map(([k, v]) => [tidy(k), v])), line = lines([...game.shown, ...game.stats], 0, 1);
    // placeholders that touch: [index of the first mark, how many]
    const runs = k => { const out = []; let i = 0; for (const m of k.matchAll(/((?:\{\d+\})+)|<\d+\/?>/g)) { const n = m[1] ? m[1].split('}').length - 1 : 1; if (n > 1) out.push([i, n]); i += n; } return out; };
    const own = new Map(), own2 = [], cache = new Map(), missed = new Set();
    for (const [k, v] of Object.entries(ui)) {
      if (!/\{\d/.test(k)) { own.set(squash(k), v); continue; }
      const bits = squash(k).split(/\{(\d+)\}/), lit = bits.filter((b, i) => !(i % 2)), any = /[A-Za-z]{3}/.test(k.replace(/\{\d+\}/g, ' ')) ? '(.*?)' : '([^A-Za-z]*?)' /* "{0}h" is only for numbers */, re = bits.map((b, i) => i % 2 ? any : b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/<(\/?)(\d+)(\/?)>/g, (m, a, n, z) => a ? `</\\k<t${n}>>` : `<(?<t${n}>\\d+)${z}>`)).join('');
      own2.push({ re: new RegExp('^' + re + '$'), order: k.match(/\{\d+\}|<\d+\/?>/g).map(x => x[0] === '{' ? +x.slice(1, -1) : null), v, runs: runs(k), size: lit.join('').length, has: lit.flatMap(b => b.split(/<[^>]*>/)).reduce((a, b) => b.length > a.length ? b : a, '') });
    }
    own2.sort((a, b) => b.size - a.size); // the most exact wording first
    // "3 steps, done" for "{0} step{1}{2}": where two changing parts touch, cut so that each is something known, and the plural s falls where it is left out
    const ending = /^(s|es|ies|y|)$/;
    function share(p, m) {
      const raw = m.slice(1), fits = (x, n) => p.v.includes('{' + n) ? !/^(s|es)$/.test(x) && (!LATIN.test(x) || look(squash(x), 7) != null) : ending.test(x);
      const cut = (x, ns) => { if (ns.length === 1) return fits(x, ns[0]) ? [x] : null; for (let i = 0; i <= x.length; i++) if (fits(x.slice(0, i), ns[0])) { const r = cut(x.slice(i), ns.slice(1)); if (r) return [x.slice(0, i), ...r]; } return null; };
      for (const [i, n] of p.runs) { const r = cut(raw.slice(i, i + n).join(''), p.order.slice(i, i + n)); if (r) raw.splice(i, n, ...r); }
      return raw;
    }
    const cutTag = s => (s.match(/<\d+>/g) || []).length !== (s.match(/<\/\d+>/g) || []).length;
    const lost = (a, b) => cutTag(a) || a === b && (a.match(/[A-Za-z]{2,}/g) || []).length > 3; // a whole sentence that stayed English: the wrong wording was matched
    function look(s, deep) {
      if (/<\d/.test(s)) { // number the marks from 1, as the dictionary does
        const ids = [], c = s.replace(/<(\d+)(\/?)>/g, (m, n, z) => `<${ids.push(n)}${z}>`).replace(/<\/(\d+)>/g, (m, n) => `</${ids.indexOf(n) + 1}>`), hit = own.get(c);
        if (hit != null) return hit.replace(/<(\/?)(\d+)(\/?)>/g, (m, a, n, z) => `<${a}${ids[n - 1]}${z}>`);
      }
      let r = own.get(s) ?? names.get(s) ?? texts.get(tidy(s)) ?? line(s.replace(/ \((?:Local|Jewel|Jewellery)\)$/, '')); if (r != null) return r;
      for (const p of own2) if (s.includes(p.has)) { const m = p.re.exec(s); if (!m) continue; const args = [], raw = share(p, m); let bad = false; p.order.forEach((n, i) => { if (n != null) { args[n] = T(raw[i], deep + 1); bad = bad || lost(raw[i], args[n]); } }); if (bad || [...p.v.matchAll(/\{(\d+)\|/g)].some(x => !/\d/.test(args[x[1]]))) continue; // "Great items" is not "3 items"
        return put(p.v.replace(/<(\/?)(\d+)(\/?)>/g, (x, a, n, z) => `<${a}${m.groups['t' + n]}${z}>`), args, es); }
      if (deep > 6) return null;
      const end = /^(.*[^\s.:,…!?])([.:,…!?]+)$/s.exec(s); if (end) { r = look(end[1], deep + 1); if (r != null) return r + end[2]; }
      const mark = /^([✓▾▴▲▼↻↺☆★·•⚡]\s*)(.+)$/s.exec(s); if (mark) { r = look(mark[2], deep + 1); return r == null ? null : mark[1] + r; }
      const inside = /^(\d+) \((.+)\)$/.exec(s); if (inside) { r = look(inside[2], deep + 1); return r == null ? null : inside[1] + ' (' + r + ')'; } // sockets: "1 (Greater Storm Rune)"
      const colon = /^([^:]+): (\S+(?: \S+){0,3})$/.exec(s); if (colon && look(colon[2], deep + 1) == null) { r = look(colon[1], deep + 1); return r == null ? null : r + ': ' + colon[2]; } // "Helmet: Doom Veil", a rare item's made-up name
      for (const sep of ['. ', '; ', ' — ', ' · ', ': ', ', ', ' / ', ' + ']) if (s.includes(sep)) { const l = s.split(sep).map(x => LATIN.test(x) ? look(x, deep + 1) : x); if (l.every(x => x != null)) return l.join(sep); }
      if (/^[a-z]/.test(s)) { r = own.get(up(s)) ?? names.get(up(s)) ?? names.get(s.replace(/(^| )[a-z]/g, x => x.toUpperCase())); if (r != null) return down(r); }
      if (/^(Increased|Reduced|More|Less) /.test(s)) { r = line('#% ' + down(s)); if (r?.startsWith('#% ')) return up(r.slice(3)); } // My gear's names for a line without its number
      return null;
    }
    // Text in, text out. What isn't known stays as it was (and is remembered, for tests).
    function T(s, deep = 0) {
      if (typeof s !== 'string' || !LATIN.test(s)) return s;
      const hit = cache.get(s); if (hit != null) return hit;
      const keep = out => { if (cache.size > 20000) cache.clear(); cache.set(s, out); if (es && !cache.has(out)) cache.set(out, out); return out; }; // Spanish is written in Latin letters too: its own words must not be translated again
      const [, a, m, b] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), q = squash(m), list = m.includes('\n') && !own.has(q) && !names.has(q) && !texts.has(tidy(q)) && !line(q); // a list of lines, or one sentence wrapped in the page's code
      if (list) { const l = m.split('\n').map(x => LATIN.test(x) ? look(squash(x), deep + 1) : x); if (l.every(x => x != null)) return keep(a + l.join('\n') + b); }
      const r = look(q, deep); if (r == null && list) return s.split('\n').map(x => T(x, deep)).join('\n');
      if (r == null && !deep) missed.add(q);
      return keep(r == null ? s : a + r + b);
    }
    const known = s => look(squash(s), 0) != null;

    return { T, known, missed };
  }

  // ---------- the page ----------
  const INLINE = /^(B|I|EM|STRONG|A|KBD|SPAN|CODE|SMALL|U|S|SUP|SUB|MARK|TIME)$/, SKIP = /^(SCRIPT|STYLE|TEXTAREA|PRE)$/, ATTRS = ['title', 'placeholder', 'aria-label', 'alt', 'label', 'data-t', 'data-tip'];
  // An element's content as one sentence: "Press <1>Enter</1> to save"
  function flat(el, els) { let s = ''; for (const c of el.childNodes) if (c.nodeType === 3) s += c.data; else if (c.nodeType === 1) { const n = els.push(c); s += INLINE.test(c.tagName) && c.childNodes.length ? `<${n}>${flat(c, els)}</${n}>` : `<${n}/>`; } return s; }
  function fill(el, s, els) {
    const kids = new Map([[el, []]]), open = [el];
    for (const m of s.matchAll(/<(\d+)(\/?)>|<\/\d+>|[^<]+|</g)) { const top = kids.get(open[open.length - 1]);
      if (m[1]) { const e = els[m[1] - 1]; if (!e) continue; top.push(e); if (!m[2]) { kids.set(e, []); open.push(e); } } else if (m[0].startsWith('</')) open.pop(); else top.push(m[0]); }
    for (const [e, l] of kids) { const old = [...e.childNodes].filter(c => c.nodeType !== 8);
      if (old.length === l.length && l.every((x, i) => typeof x === 'string' ? old[i].nodeType === 3 : old[i] === x)) l.forEach((x, i) => { if (typeof x === 'string' && old[i].data !== x) old[i].data = x; }); else e.replaceChildren(...l); }
  }
  function page(L, doc) {
    const filled = new WeakMap(); // sentences already put in place
    const T = L.T, attr = (el, a) => { const v = el.getAttribute(a); if (!v || !LATIN.test(v)) return; const w = a === 'data-tip' ? v.split('|').map((x, i) => i ? T(x) : x).join('|') : T(v); if (w !== v) el.setAttribute(a, w); };
    const off = el => SKIP.test(el.tagName) || el.getAttribute('translate') === 'no';
    function walk(el) {
      if (off(el)) return;
      for (const a of ATTRS) if (el.hasAttribute(a)) attr(el, a);
      if (el.tagName === 'OPTION' && !el.hasAttribute('value')) el.value = el.value; // its text is its value: keep the English one
      let own = false; for (const c of el.childNodes) if (c.nodeType === 3 && LATIN.test(c.data)) own = true;
      if (el.dataset.say) { const r = T(el.dataset.say); if (r !== el.textContent) el.textContent = r; return; } // a word with two meanings says which one it is: <button data-say="Close match">Close</button>
      if (own && el.firstElementChild) { const els = [], s = flat(el, els), r = filled.get(el) === s ? s : T(s); if (r !== s) { fill(el, r, els); filled.set(el, flat(el, [])); own = false; } else if (filled.has(el)) own = false; else L.missed.delete(squash(s)); }
      for (const c of [...el.childNodes]) if (c.nodeType === 1) walk(c); else if (own && c.nodeType === 3 && LATIN.test(c.data)) { const r = T(c.data); if (r !== c.data) c.data = r; }
    }
    const seen = new MutationObserver(l => {
      const todo = new Set();
      for (const m of l) if (m.type === 'attributes') { if (!m.target.closest('[translate=no]')) attr(m.target, m.attributeName); } else { let e = m.type === 'characterData' ? m.target.parentElement : m.target; while (e && INLINE.test(e.tagName) && e.parentElement) e = e.parentElement; if (!e || !doc.body.contains(e)) continue; if (m.type === 'characterData' || [...m.addedNodes].some(n => n.nodeType === 3)) todo.add(e); else for (const n of m.addedNodes) if (n.nodeType === 1) todo.add(INLINE.test(n.tagName) ? e : n); }
      for (const e of todo) if (doc.body.contains(e) && !e.closest('script, style, textarea, pre, [translate=no]') && ![...todo].some(o => o !== e && o.contains(e))) walk(e);
      seen.takeRecords(); // our own changes
    });
    const go = () => { if (!root.lootsmith) doc.title = T(doc.title); /* in the app, a window is known by its title */ walk(doc.body); seen.observe(doc, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS }); };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', go); else go();
  }
  // Called in the page's head once the dictionaries are in: from here on the page speaks that language.
  function start(code) {
    const L = make(root.LANG_GAME, root.LANG_UI, code); document.documentElement.lang = code; page(L, document);
    const Note = root.Notification; for (const f of ['confirm', 'alert']) { const say = root[f].bind(root); root[f] = m => say(L.T(m)); }
    if (Note) root.Notification = class extends Note { constructor(t, o) { super(L.T(t), { ...o, body: L.T(o?.body) }); } };
    // Dates in that language; numbers as its game writes them: 1 956 in Russian, 1,956 in Spanish, and 2.74 in both
    for (const [P, f] of [[Date, 'toLocaleString'], [Date, 'toLocaleDateString'], [Date, 'toLocaleTimeString']]) { const was = P.prototype[f]; P.prototype[f] = function (l, o) { return was.call(this, Array.isArray(l) || !l ? code : l, o); }; }
    const num = Number.prototype.toLocaleString; Number.prototype.toLocaleString = function (l, o) { const s = num.call(this, 'en-US', o); return code === 'ru' ? s.replace(/,/g, '\u00a0') : s; };
    api.T = L.T; api.missed = L.missed; api.both = s => { const t = L.T(s); return s + ' ' + t + ' ' + t.normalize('NFD').replace(/\p{M}/gu, ''); }; // "maná" is found with "mana" too
  }
  // T: a word or sentence in the chosen language; both: that and the English, for search boxes. Without a language they change nothing.
  const api = { make, lines, plural, start, missed: new Set(), T: s => s, both: s => s };
  if (typeof module !== 'undefined') module.exports = api; else root.Lang = api;
})(typeof window === 'undefined' ? globalThis : window);
