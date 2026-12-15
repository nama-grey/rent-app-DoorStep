// Renders the launcher icons from the planner's "D" logo using the bundled Manrope font.
// Usage: node tools/make-icons.js   (needs Playwright)
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const root = path.resolve(__dirname, '..', 'android');
const font = 'data:font/woff2;base64,' + fs.readFileSync(path.join(root, 'assets/fonts/manrope-latin.woff2')).toString('base64');
const css = `@font-face{font-family:M;src:url(${font})}html,body{margin:0;background:transparent}
.bg{width:432px;height:432px;background:linear-gradient(145deg,#f2f3f5,#8c8f95)}
.fg{width:432px;height:432px;display:grid;place-items:center;align-content:center;font:800 170px/1 M;color:#1c1d20;letter-spacing:-.02em}
.fg i,.legacy i{display:block;background:#c0392b;border-radius:6px}
.fg i{width:118px;height:14px;margin-top:14px}
.legacy i{width:72px;height:9px;margin-top:8px}
.legacy{width:192px;height:192px;border-radius:44px;background:linear-gradient(145deg,#f2f3f5,#8c8f95);display:grid;place-items:center;align-content:center;justify-items:center;font:800 96px/1 M;color:#1c1d20}
.fg{justify-items:center}`;
const shots = [
  ['bg', 'mipmap-xxxhdpi/ic_bg.png', 432],
  ['fg', 'mipmap-xxxhdpi/ic_fg.png', 432],
  ['legacy', 'mipmap-xxxhdpi/ic_launcher.png', 192],
];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ deviceScaleFactor: 1 });
  for (const [cls, out, size] of shots) {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<style>${css}</style><div class="${cls}">${cls === 'bg' ? '' : '<span>D</span><i></i>'}</div>`);
    await p.evaluate(() => document.fonts.ready);
    const file = path.join(root, 'res', out);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await p.locator('.' + cls).screenshot({ path: file, omitBackground: true });
  }
  await b.close();
})();
