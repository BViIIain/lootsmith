// The optional login for the trade site. You sign in on the real pathofexile.com, in a window with its own storage: no Lootsmith
// code runs on that page, so your password is never seen. The website's login cookie stays in that storage, encrypted on this PC.
// Searches are sent from the same storage, which adds the cookie by itself, and only to the trade site's search address.
const { BrowserWindow, session } = require('electron');
const fs = require('fs'), path = require('path');
const SITE = 'https://www.pathofexile.com';
// The website, and the services it lets you sign in with. Nothing else opens in that window.
const HOSTS = /(^|\.)(pathofexile\.com|steamcommunity\.com|steampowered\.com|epicgames\.com|live\.com|microsoftonline\.com|xbox\.com|sony\.com|playstation\.com)$/;
const allowed = url => { try { const u = new URL(url); return u.protocol === 'https:' && HOSTS.test(u.hostname); } catch { return false; } };

// dir: where "you are logged in" is remembered. changed(state): 'in', 'out', or 'ended' when the trade site stopped accepting the login.
module.exports = function ({ dir, parent, title, icon, changed, site = SITE, ok = allowed }) {
  const ses = session.fromPartition('persist:trade'), mark = path.join(dir, 'trade-login');
  let state = 'out', win = null;
  const set = s => { state = s; try { if (s === 'in') fs.writeFileSync(mark, ''); else fs.rmSync(mark, { force: true }); } catch {} changed(s); };
  ses.setPermissionRequestHandler((wc, what, done) => done(false)); ses.on('will-download', e => e.preventDefault());
  const clear = async () => { await ses.clearStorageData(); await ses.clearCache(); await ses.cookies.flushStore(); };
  return {
    state: () => state,
    // the cookie can be gone at the next start: then you are not logged in any more
    async start() { if (!fs.existsSync(mark)) return; set((await ses.cookies.get({ url: site })).some(c => c.name === 'POESESSID') ? 'in' : 'ended'); },
    open() {
      if (win) return win.focus();
      win = new BrowserWindow({ width: 1000, height: 820, parent: parent(), title, icon, autoHideMenuBar: true, backgroundColor: '#141110', webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false } });
      const wc = win.webContents, w = win, stay = e => { if (e.isMainFrame && !ok(e.url)) e.preventDefault(); };
      wc.on('will-navigate', stay); wc.on('will-redirect', stay);
      wc.setWindowOpenHandler(({ url }) => { if (ok(url)) wc.loadURL(url).catch(() => {}); return { action: 'deny' }; });
      w.on('page-title-updated', e => e.preventDefault());
      wc.on('did-navigate', (e, url, code) => {
        const u = new URL(url); w.setTitle(`${title} · ${u.origin}`); // there is no address bar, so the title says where you are
        if (u.origin !== site) return;
        if (u.pathname === '/') wc.loadURL(site + '/my-account').catch(() => {}); // where some sign-ins end. Without a login this page goes to /login
        else if (/^\/my-account\/?$/.test(u.pathname) && code === 200) ses.cookies.flushStore().catch(() => {}).then(() => { set('in'); if (!w.isDestroyed()) w.close(); });
      });
      w.on('closed', () => { win = null; });
      w.loadURL(site + '/login').catch(() => {});
    },
    async out() { if (win) win.destroy(); set('out'); await clear(); },
    async ended() { if (state !== 'in') return; set('ended'); await clear(); },
    fetch(url, init) { if (!url.startsWith(site + '/api/trade2/')) throw new Error('Only the trade site gets the login.'); return ses.fetch(url, { ...init, credentials: 'include' }); },
  };
};
module.exports.allowed = allowed;
