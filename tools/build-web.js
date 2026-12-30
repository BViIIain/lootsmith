// Builds the website into web-dist/: the landing page (web/) and the app page in web mode (app/), with fresh data.
//   node tools/build-web.js            build and fetch fresh data
//   node tools/build-web.js --no-data  build only, keep the data already in web-dist/app
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'web-dist'), APP = path.join(OUT, 'app');
// The app page and what it loads. test.js checks every <script src> in index.html is here or made by web-data.js.
const APP_FILES = ['lang.js', 'lang/ru.js', 'lang/ru-game.js', 'lang/es.js', 'lang/es-game.js', 'core.js', 'craft.js', 'boss-data.js', 'rewards.js', 'map-data.js', 'bases-data.js', 'stash.js', 'temple.js', 'pc-ui.js', 'help.js', 'help/filter.jpg', 'help/looks.jpg', 'help/market.jpg', 'help/guides.jpg', 'help/pricecheck.jpg', 'help/gearcheck.jpg', 'help/mygear.jpg', 'help/waystone.jpg', 'help/sim.jpg', 'help/guideme.jpg', 'help/chances.jpg'];

const RELEASES = 'BViIIain/lootsmith-releases', EXE_MARK = `href="https://github.com/${RELEASES}/releases/latest" data-exe`;
// The newest installer's direct link. Its name has the version in it, so it is looked up on every build (hourly).
async function latestExe() {
  const r = await fetch(`https://api.github.com/repos/${RELEASES}/releases/latest`, { headers: process.env.GITHUB_TOKEN ? { authorization: 'Bearer ' + process.env.GITHUB_TOKEN } : {} });
  if (!r.ok) throw new Error('GitHub said ' + r.status);
  const a = (await r.json()).assets.find(a => /^Lootsmith-Setup-[\d.]+\.exe$/.test(a.name));
  if (!a) throw new Error('no installer in the latest release');
  return a.browser_download_url;
}

// The other languages: the page's head looks up your choice and only then loads the words. ?lang=ru in a link picks it for whoever opens it.
const langTag = files => `<script>{ let l; try { const q = /[?&]lang=(en|ru|es)\\b/.exec(location.search); if (q) { l = q[1]; localStorage.setItem('lootsmith.lang', l); } else l = localStorage.getItem('lootsmith.lang'); } catch {} if (l === 'ru' || l === 'es') document.write('${files.map(f => `<script src="${f}"><\\/script>`).join('')}<script>Lang.start("LL")<\\/script>'.replaceAll('LL', l)); }</script>`;
// The front pages need few words, so they get their own small file instead of the app's 6 MB
function siteWords(pages, l) {
  const { LANG_GAME: g } = require(`../lang/${l}-game.js`), { LANG_UI: u } = require(`../lang/${l}.js`);
  const all = pages.join(' ').replace(/&amp;/g, '&').replace(/<[^>]*>/g, m => ' ' + [...m.matchAll(/(?:alt|title|aria-label)="([^"]*)"/g)].map(x => x[1]).join(' ') + ' ').replace(/\s+/g, ' ');
  const here = k => k.split(/<\/?\d+\/?>|\{\d+\}/).every(x => all.includes(x.trim())), pick = o => Object.fromEntries(Object.entries(o).filter(([k]) => k.length > 1 && here(k)));
  return `window.LANG_GAME = ${JSON.stringify({ names: pick(g.names), texts: {}, affixes: {}, shown: [], stats: [] })};\nwindow.LANG_UI = ${JSON.stringify(pick(u))};\n`;
}

const APP_OG = "<meta property=\"og:type\" content=\"website\"><meta property=\"og:site_name\" content=\"Lootsmith\"><meta property=\"og:url\" content=\"https://lootsmith.app/app/\">\n<meta property=\"og:title\" content=\"Lootsmith: build a Path of Exile 2 loot filter in your browser\"><meta property=\"og:description\" content=\"Rank every drop by live market price, try a craft in the simulator, and look up prices, anoints and runes. Free, no account.\">\n<meta property=\"og:image\" content=\"https://lootsmith.app/og.jpg\"><meta property=\"og:image:width\" content=\"1200\"><meta property=\"og:image:height\" content=\"630\"><meta property=\"og:image:alt\" content=\"Lootsmith: a loot filter that follows the market, price check and gear check in game, a crafting simulator and guides\">\n<meta name=\"twitter:card\" content=\"summary_large_image\"><meta name=\"theme-color\" content=\"#c9a86a\">";

function build() {
  fs.mkdirSync(APP, { recursive: true });
  const page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  if (!page.includes('<!--TOKEN-->')) throw new Error('index.html lost its <!--TOKEN--> marker');
  fs.writeFileSync(path.join(APP, 'index.html'), page.replace('<!--TOKEN-->', () => '<script>window.LOOTSMITH_WEB = 1;</script>' + APP_OG).replace('<!--LANG-->', () => langTag(['lang/LL-game.js', 'lang/LL.js', 'lang.js'])));
  for (const f of APP_FILES) { fs.mkdirSync(path.dirname(path.join(APP, f)), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), path.join(APP, f)); }
  fs.copyFileSync(path.join(ROOT, 'build/icon.svg'), path.join(APP, 'icon.svg'));
  fs.mkdirSync(path.join(APP, 'sounds'), { recursive: true });
  for (const f of fs.readdirSync(path.join(ROOT, 'sounds')).filter(f => /^lootsmith_[a-z_]+\.(mp3|wav)$/.test(f))) fs.copyFileSync(path.join(ROOT, 'sounds', f), path.join(APP, 'sounds', f));
  for (const f of fs.readdirSync(path.join(ROOT, 'web'))) fs.copyFileSync(path.join(ROOT, 'web', f), path.join(OUT, f));
  const pages = ['index.html', 'policy.html'], html = pages.map(f => fs.readFileSync(path.join(ROOT, 'web', f), 'utf8'));
  pages.forEach((f, i) => { if (!html[i].includes('<!--LANG-->')) throw new Error(f + ' lost its <!--LANG--> marker'); fs.writeFileSync(path.join(OUT, f), html[i].replace('<!--LANG-->', () => langTag(['LL-site.js', 'app/lang.js']))); });
  for (const l of ['ru', 'es']) fs.writeFileSync(path.join(OUT, l + '-site.js'), siteWords(html, l));
  fs.copyFileSync(path.join(ROOT, 'build/icon.svg'), path.join(OUT, 'icon.svg'));
  fs.copyFileSync(path.join(ROOT, 'THIRD-PARTY-NOTICES.txt'), path.join(OUT, 'THIRD-PARTY-NOTICES.txt'));
  fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(OUT, 'LICENSE.txt'));
  fs.writeFileSync(path.join(OUT, '.nojekyll'), ''); // GitHub Pages: serve files as they are
}
const direct = (html, url) => html.split(EXE_MARK).join(`href="${url}" data-exe`); // data-exe stays: the page scrolls to the install steps when one is clicked
module.exports = { APP_FILES, EXE_MARK, direct, langTag };
if (require.main === module) {
  build(); console.log('built', OUT);
  latestExe().then(url => {
    const f = path.join(OUT, 'index.html'); fs.writeFileSync(f, direct(fs.readFileSync(f, 'utf8'), url)); console.log('download buttons ->', url);
  }, e => console.log('download buttons keep the release page:', e.message)).then(() => {
  if (!process.argv.includes('--no-data')) {
    const r = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'web-data.js'), APP], { stdio: 'inherit' });
    if (r.error || r.status !== 0) { console.error('web-data.js failed:', r.error ? r.error.message : r.signal || 'exit ' + r.status); process.exit(r.status || 1); } // status is null when it was killed
  }
  });
}
