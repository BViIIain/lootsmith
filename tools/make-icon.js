// Renders build/icon.svg into build/icon.png (512px) and build/icon.ico (16–256px) for the app and installer.
// Run with Electron (it has the SVG renderer): node_modules\electron\dist\electron.exe tools\make-icon.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'build');

app.whenReady().then(async () => { try {
  const svg = fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8');
  const win = new BrowserWindow({ show: false });
  await win.loadURL('data:text/html,<body></body>');
  const src = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
  const png = async size => Buffer.from((await win.webContents.executeJavaScript(`(async () => {
    const img = new Image(); img.src = ${JSON.stringify(src)}; await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = ${size};
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, ${size}, ${size});
    return c.toDataURL('image/png');
  })()`)).split(',')[1], 'base64');
  fs.writeFileSync(path.join(dir, 'icon.png'), await png(512));
  // ICO = small header + directory + PNG images (Windows Vista and later read PNG entries).
  const sizes = [16, 24, 32, 48, 64, 128, 256], imgs = [];
  for (const s of sizes) imgs.push(await png(s));
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let off = head.length;
  sizes.forEach((s, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(s >= 256 ? 0 : s, e); head.writeUInt8(s >= 256 ? 0 : s, e + 1); head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(imgs[i].length, e + 8); head.writeUInt32LE(off, e + 12); off += imgs[i].length;
  });
  fs.writeFileSync(path.join(dir, 'icon.ico'), Buffer.concat([head, ...imgs]));
  console.log('wrote build/icon.png and build/icon.ico');
  } catch (e) { console.log('FAILED:', e.stack); }
  app.quit();
});
