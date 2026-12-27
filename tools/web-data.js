// The website's data job: runs the app's own server against a scratch folder, refreshes prices,
// and writes what the page needs as plain files. Run hourly by the website's GitHub Action.
//   node tools/web-data.js <out dir>
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
const PORT = 47890;
// out file <- server path. index.html's WEB_FILES must stay in step with the data/ ones (test.js checks).
const FILES = { 'data.js': '/data.js', 'anoints.js': '/anoints.js', 'essences.js': '/essences.js',
  'data/iteminfo.json': '/api/iteminfo', 'data/history.json': '/api/history', 'data/uniques.json': '/api/uniques' };

async function run(out) {
  const kept = process.env.WEB_DATA_DIR, work = kept || fs.mkdtempSync(path.join(os.tmpdir(), 'lootsmith-web-'));
  fs.mkdirSync(path.join(work, 'dir'), { recursive: true });
  process.env.LOOTSMITH_DATA = path.join(work, 'market'); // its own download cache, set before update-prices.js loads
  const prices = path.join(work, 'market', 'prices'); fs.mkdirSync(prices, { recursive: true });
  await require('./market-prices.js').collect(prices).catch(e => console.log('  Market prices: kept old (' + e.message + ')'));
  const started = Date.now(), srv = spawn(process.execPath, [path.join(ROOT, 'server.js'), '--no-open'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'],
    // its own temp folder too: the server writes its key there, and would replace the one of a Lootsmith running on this PC
    env: { ...process.env, TEMP: work, TMP: work, TMPDIR: work, LOOTSMITH_PORT: String(PORT), LOOTSMITH_DATA: work, LOOTSMITH_PRICES: prices, LOOTSMITH_DIR: path.join(work, 'dir') } });
  srv.stdout.on('data', d => process.stdout.write('  server: ' + d));
  const gone = new Promise(ok => srv.once('exit', ok));
  const base = `http://127.0.0.1:${PORT}`;
  try {
    let page;
    for (let i = 0; i < 60 && !page && srv.exitCode === null; i++) { await new Promise(r => setTimeout(r, 500)); page = await fetch(base + '/').then(r => r.text()).catch(() => null); }
    if (!page || srv.exitCode !== null) throw new Error('server did not start');
    const token = /lootsmith-token" content="([^"]+)"/.exec(page)[1], h = { 'x-lootsmith-token': token };
    const r = await fetch(base + '/api/refresh', { method: 'POST', headers: h });
    if (!r.ok) throw new Error('refresh failed: ' + r.status);
    // the answer is OK even when nothing could be downloaded, or after 3 minutes with the download still going
    let s; const status = async () => { const x = await fetch(base + '/api/status', { headers: h }); if (!x.ok) throw new Error('status: ' + x.status); return x.json(); };
    while ((s = await status()).refreshing && Date.now() - started < 8 * 60000) await new Promise(ok => setTimeout(ok, 3000));
    if (s.refreshing || !(new Date(s.checked) >= started)) throw new Error('no fresh data (last checked ' + s.checked + ')');
    for (const [file, url] of Object.entries(FILES)) {
      const res = await fetch(base + url, { headers: h });
      if (!res.ok) throw new Error(url + ': ' + res.status);
      const body = await res.text();
      if (file.endsWith('.json')) JSON.parse(body); // never publish a broken file
      if (body.length < 50) throw new Error(url + ' came back nearly empty');
      fs.mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
      fs.writeFileSync(path.join(out, file), body);
      console.log('wrote', file, (body.length / 1024).toFixed(0) + ' KB');
    }
    fs.cpSync(prices, path.join(out, 'data/prices'), { recursive: true }); // what every Lootsmith reads its market prices from
    await require('./build-mod-pools.js').forSite(path.join(out, 'data/mods.json'), work); // the modifier list the app downloads
  } finally {
    srv.kill(); await gone;
    if (!kept) try { fs.rmSync(work, { recursive: true, force: true, maxRetries: 5 }); } catch (e) { console.log('temp folder left behind:', e.message); }
  }
}
module.exports = { FILES };
if (require.main === module) run(path.resolve(process.argv[2] || 'web-dist/app')).catch(e => { console.error(e.message); process.exit(1); });
