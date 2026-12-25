// Plays the player: starts the pretend game and the test program, presses real keys with xdotool, and says what worked.
// node drive.js <fakegame.exe> <program> [its arguments]     needs DISPLAY and a window manager
const { spawn, execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const [exe, prog, ...args] = process.argv.slice(2), dir = path.resolve(process.env.PROOF_OUT || 'out'); fs.mkdirSync(dir, { recursive: true });
const LOG = path.join(dir, 'probe.log'), GAME = path.join(dir, 'game.log'); for (const f of [LOG, GAME]) fs.writeFileSync(f, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const x = (...a) => { try { return execFileSync('xdotool', a.map(String), { encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch (e) { return ''; } };
const probe = ev => fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map(JSON.parse).filter(e => !ev || e.ev === ev);
const game = re => fs.readFileSync(GAME, 'utf8').split(/\r?\n/).filter(l => re.test(l));
const until = async (f, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) { const v = f(); if (v) return v; } return null; };
const photo = f => execFileSync('import', ['-window', 'root', f], { timeout: 20000, stdio: 'ignore' });
const shot = n => { if (process.env.PROOF_KDE) return; try { photo(path.join(dir, n + '.png')); } catch {} };
const colour = (px, py) => { try { return execFileSync('convert', [path.join(dir, 'panel.png'), '-crop', `1x1+${px}+${py}`, '-depth', '8', 'txt:-'], { encoding: 'utf8', timeout: 15000 }).match(/#[0-9A-F]{6}/)?.[0]; } catch (e) { return 'no picture: ' + e.message.slice(0, 80); } };
const asks = () => game(/^asked/).length;
const results = [], say = (name, ok, note = '') => { results.push({ name, ok, note: String(note) }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (note !== '' ? '  (' + note + ')' : '')); };
const press = async () => { const was = probe('result').length; x('key', 'ctrl+d'); await until(() => probe('result').length > was, 3000); await sleep(250); };
const once = async () => { const a = asks(); await press(); return asks() === a + 1 && !!probe('result').pop().item; }; // one press, one copy, one item
const at = () => x('getmouselocation', '--shell').replace(/\n/g, ' ');
const click = async (px, py) => { x('mousemove', px - 5, py); await sleep(80); x('mousemove', px, py); await sleep(150); x('mousedown', 1); await sleep(80); x('mouseup', 1); await sleep(700); };
const focus = async (name, seen = name) => { x('search', '--name', name, 'windowactivate'); await until(() => (probe('front').pop() || {}).title?.match(seen), 4000); await sleep(500); };

(async () => {
  const kids = [];
  const env = { ...process.env, PROOF_LOG: LOG }, app = spawn(prog, args, { env, stdio: ['ignore', fs.openSync(path.join(dir, 'app.txt'), 'w'), fs.openSync(path.join(dir, 'app-errors.txt'), 'w')] }); kids.push(app);
  say('the test program started', await until(() => probe('ready').length, 40000));
  await until(() => /Lootsmith/.test(x('search', '--onlyvisible', '--name', '^Lootsmith test panel$', 'getwindowname')), 5000); say('it shows a start message', !!x('search', '--onlyvisible', '--name', '^Lootsmith test panel$'));
  kids.push(spawn('wine', [exe, 'Z:' + GAME.replace(/\//g, '\\')], { stdio: ['ignore', 'ignore', fs.openSync(path.join(dir, 'wine.txt'), 'w')] }));
  say('the pretend game started', await until(() => game(/^ready/).length, 60000)); if (!results.at(-1).ok) { shot('nogame'); fs.writeFileSync(path.join(dir, 'programs.txt'), execFileSync('ps', ['axfww', '-o', 'pid,etime,args'], { encoding: 'utf8' })); process.exit(1); }
  const starts = probe('start'); say('it restarted itself once in X11 mode', starts.length === 2 && !starts[0].x11 && starts[1].x11, starts.map(s => s.x11 ? 'x11' : 'default').join(' then '));
  await focus('^Path of Exile 2$');
  say('it sees the game in front', /^Path of Exile 2/.test((probe('front').pop() || {}).title), (probe('front').pop() || {}).title);
  say('Ctrl+D is taken while in game', probe('key on').pop()?.ok);

  for (let i = 0; i < 20; i++) await press();
  let r = probe('result'), c = game(/^copied/).length;
  say('20 presses gave 20 correct items', r.length === 20 && r.every((e, i) => e.item && new RegExp(` ${i + 1}$`).test(e.text)), `${r.filter(e => e.item).length} items, ${r.map(e => e.ms).sort((a, b) => a - b)[10]} ms typical`);
  say('20 presses made exactly 20 copies', c === 20 && game(/^asked/).length === 20, `${c} copies`);
  say('the game never saw the D', !game(/^key 68 /).length, game(/^key 68 /).length);

  const s0 = probe('shortcut').length; x('keydown', 'ctrl'); x('keydown', 'd'); await sleep(3000); x('keyup', 'd'); x('keyup', 'ctrl'); await sleep(1800);
  say('holding the key for 3 seconds made one copy', game(/^asked/).length === 21, `${game(/^asked/).length - 20} copies, the key repeated ${probe('shortcut').length - s0} times`);
  await press(); say('the next press works after holding', game(/^asked/).length === 22);

  say('opening the panel leaves the keyboard with the game', game(/^focus/).pop() === 'focus');
  const p = probe('panel').pop(), order = execFileSync('xprop', ['-root', '_NET_CLIENT_LIST_STACKING'], { encoding: 'utf8' }).match(/0x[0-9a-f]+/g).map(Number), pid = probe('ready').pop().panelId, gid = +x('search', '--name', '^Path of Exile 2$').split('\n')[0];
  say('the desktop keeps the panel above the game', order.indexOf(pid) > order.indexOf(gid) && order.includes(gid), `from the bottom: ${order.map(i => i === pid ? 'panel' : i === gid ? 'game' : i).join(', ')}`);
  if (p) {
    const lost = game(/^focus lost/).length;
    const wid = at(); await click(p.x + 120, p.y + 145); shot('clicked');
    say('clicks reach the panel', probe('page').some(e => e.said === 'click b'), `panel is ${probe('ready').pop().panelId}, under the mouse ${at()}, the game got ${game(/^click/).length}`);
    x('mousemove', 300, 300); await sleep(500); say('the game has the keyboard again when the mouse leaves', game(/^focus/).pop() === 'focus', `${game(/^focus lost/).length - lost} switches`);
    say('a price check works after clicking the panel', await once());
    const keys = game(/^key /).length;
    await click(p.x + 120, p.y + 205); x('type', '--delay', '60', '905'); await sleep(300); shot('typing'); x('key', 'Return');
    x('mousemove', 300, 300); const v = await until(() => probe('typed').pop(), 4000); await sleep(600);
    say('typing in the panel works', v?.value === '905', JSON.stringify(v?.value ?? null)); say('the game saw none of the typing', game(/^key /).length === keys, game(/^key /).length - keys);
    say('a price check works after typing', await once());
    await click(p.x + 120, p.y + 205); x('mousemove', 300, 300); await sleep(500); say('a price check works with the number box still open', await once());
    x('mousemove', p.x + 120, p.y + 40); await sleep(150); x('mousedown', 1); await sleep(150); x('mousemove', p.x + 20, p.y + 90); await sleep(150); x('mousemove', p.x - 180, p.y + 140); await sleep(300); x('mouseup', 1); await sleep(500); x('mousemove', 300, 300); await sleep(300); await press();
    const q = probe('panel').pop(); say('the panel can be dragged', Math.abs(q.x - (p.x - 300)) < 40, `moved ${q.x - p.x}, ${q.y - p.y}`); shot('dragged');
  }

  x('mousemove', 300, 300); x('key', 'F9'); await sleep(300); await press(); let e = probe('result').pop();
  say('nothing under the mouse: no old item is shown', !e.item, e.text); x('key', 'F9'); await sleep(300);
  x('key', 'F10'); await sleep(300); await press(); e = probe('result').pop(); say('a copy that comes 0.9 seconds late still works', e.item, e.ms + ' ms'); x('key', 'F10'); await sleep(300);

  kids.push(spawn('xterm', ['-T', 'Private name', '-e', 'sleep', '600'], { stdio: 'ignore' })); await sleep(1500); await focus('^Private name$', '^another window$');
  const a = game(/^asked/).length; x('key', 'ctrl+d'); await sleep(1500); say('in another window the key does nothing', game(/^asked/).length === a && !/Path of Exile/.test(probe('front').pop().title), probe('front').pop().title);
  await focus('^Path of Exile 2$'); await press(); say('back in the game it works again', probe('result').pop().item); shot('end');
  x('key', 'Escape'); await sleep(500); say('Esc closes the panel', probe('hidden').length);
  say('no crashes', !probe('crash').length && !probe('check failed').length, [...probe('crash'), ...probe('check failed'), ...probe('x11 error')].map(e => e.error).join(' ').slice(0, 300));
  say('the log holds no other window\'s name', !/Private name/.test(fs.readFileSync(LOG, 'utf8')));
  // no photo on KDE: taking one crashes a KDE without a graphics card
  if (!process.env.PROOF_KDE) { await press(); const z = probe('panel').pop(); shot('panel'); const c1 = colour(z.x + 420, z.y + 380); say('a photo shows the panel above the game', c1 === '#1C4F8A', c1); }

  await press(); const e2 = probe('panel').pop(); x('mousemove', e2.x + 120, e2.y + 340); await sleep(500); await click(e2.x + 120, e2.y + 360); say('Close the test closes it', await until(() => probe('quit').length, 4000));

  const bad = results.filter(r => !r.ok).length, md = [`## ${process.env.PROOF_NAME || 'Linux test'}: ${results.length - bad} of ${results.length} passed`, '', '| | Check | Note |', '|---|---|---|', ...results.map(r => `| ${r.ok ? '✅' : '❌'} | ${r.name} | ${r.note.replace(/\|/g, '/')} |`), ''].join('\n');
  fs.writeFileSync(path.join(dir, 'results.md'), md); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  try { execFileSync('pkill', ['-f', 'ozone-platform=x11']); } catch {} for (const k of kids) k.kill(); process.exit(bad ? 1 : 0);
})();
