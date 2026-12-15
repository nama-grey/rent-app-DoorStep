// Renders the launcher icons from the planner's "D" logo using the bundled Manrope font.
// Usage: node tools/make-icons.js   (needs Playwright)
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const root = path.resolve(__dirname, '..', 'android');
const font = 'data:font/woff2;base64,' + fs.readFileSync(path.join(root, 'assets/fonts/manrope-latin.woff2')).toString('base64');
const css = `@font-face{font-family:M;src:url(${font})}html,body{margin:0;background:transparent}
.bg{width:432px;height:432px;background:linear-gradient(145deg,#f2f3f5,#8c8f95)}
.fg{width:432px;height:432px;display:grid;place-items:center;font:800 170px M;color:#1c1d20;letter-spacing:-.02em}
.legacy{width:192px;height:192px;border-radius:44px;background:linear-gradient(145deg,#f2f3f5,#8c8f95);display:grid;place-items:center;font:800 104px M;color:#1c1d20}`;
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
    await p.setContent(`<style>${css}</style><div class="${cls}">${cls === 'bg' ? '' : 'D'}</div>`);
    await p.evaluate(() => document.fonts.ready);
    const file = path.join(root, 'res', out);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await p.locator('.' + cls).screenshot({ path: file, omitBackground: true });
  }
  await b.close();
})();
