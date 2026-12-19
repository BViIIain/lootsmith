// Builds the website into web-dist/: the landing page (web/) and the app page in web mode (app/), with fresh data.
//   node tools/build-web.js            build and fetch fresh data
//   node tools/build-web.js --no-data  build only, keep the data already in web-dist/app
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'web-dist'), APP = path.join(OUT, 'app');
// The app page and what it loads. test.js checks every <script src> in index.html is here or made by web-data.js.
const APP_FILES = ['core.js', 'pc-ui.js', 'help.js', 'help/filter.jpg', 'help/looks.jpg', 'help/market.jpg', 'help/guides.jpg', 'help/pricecheck.jpg', 'help/waystone.jpg'];

function build() {
  fs.mkdirSync(APP, { recursive: true });
  const page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  if (!page.includes('<!--TOKEN-->')) throw new Error('index.html lost its <!--TOKEN--> marker');
  fs.writeFileSync(path.join(APP, 'index.html'), page.replace('<!--TOKEN-->', '<script>window.LOOTSMITH_WEB = 1;</script>'));
  for (const f of APP_FILES) { fs.mkdirSync(path.dirname(path.join(APP, f)), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), path.join(APP, f)); }
  fs.copyFileSync(path.join(ROOT, 'build/icon.svg'), path.join(APP, 'icon.svg'));
  fs.mkdirSync(path.join(APP, 'sounds'), { recursive: true });
  for (const f of fs.readdirSync(path.join(ROOT, 'sounds')).filter(f => /^lootsmith_[a-z_]+\.mp3$/.test(f))) fs.copyFileSync(path.join(ROOT, 'sounds', f), path.join(APP, 'sounds', f));
  for (const f of fs.readdirSync(path.join(ROOT, 'web'))) fs.copyFileSync(path.join(ROOT, 'web', f), path.join(OUT, f));
  fs.copyFileSync(path.join(ROOT, 'build/icon.svg'), path.join(OUT, 'icon.svg'));
  fs.writeFileSync(path.join(OUT, '.nojekyll'), ''); // GitHub Pages: serve files as they are
}
module.exports = { APP_FILES };
if (require.main === module) {
  build(); console.log('built', OUT);
  if (!process.argv.includes('--no-data')) {
    const r = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'web-data.js'), APP], { stdio: 'inherit' });
    if (r.status) process.exit(r.status);
  }
}
