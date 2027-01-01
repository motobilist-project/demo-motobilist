// Screenshots of the production build. Usage: npm run shots
// Uses the installed Chrome, so no browser download is needed.
import fs from 'node:fs';
import { preview } from 'vite';
import { chromium } from 'playwright';

fs.mkdirSync('shots', { recursive: true });
const server = await preview({ preview: { port: 4179, strictPort: false }, logLevel: 'error' });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const sheet = ['persp', 'front', 'side', 'rear'];

for (const [name, width, height, scale] of [['hp', 390, 844, 2], ['desktop', 1280, 720, 1]]) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/favicon|404/.test(m.text()) && errors.push(m.text()));
  await page.goto(url);
  for (const view of ['persp', 'front', 'side', 'rear', 'top']) {
    await page.click(`[data-view=${view}]`);
    await page.waitForTimeout(250);
    await page.screenshot({ path: `shots/${name}-${view}.png` });
  }
  // Free orbit to the rear three-quarter view.
  await page.click('[data-view=persp]');
  const box = await page.locator('#viewport canvas').boundingBox();
  await page.mouse.move(width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(width / 2 + box.height * 0.27, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `shots/${name}-rear34.png` });
  const size = await page.evaluate(() => {
    const h = (q) => document.querySelector(q).getBoundingClientRect().height;
    return { viewport: Math.round((h('#viewport') / innerHeight) * 100), button: Math.min(...[...document.querySelectorAll('button')].map((b) => b.offsetHeight)) };
  });
  console.log(`${name}: viewport ${size.viewport}% of screen height, smallest button ${size.button}px`);
  await page.close();
}
// One overview image with the four main views.
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const cells = sheet.map((v) => `<img src="data:image/png;base64,${fs.readFileSync(`shots/desktop-${v}.png`).toString('base64')}">`);
await page.setContent(`<style>body{margin:0;display:grid;grid-template-columns:1fr 1fr}img{width:100%;display:block}</style>${cells.join('')}`);
await page.screenshot({ path: 'shots/ringkasan.png' });
await browser.close();
await server.close();
if (errors.length) {
  console.error('Page errors:', errors);
  process.exit(1);
}
console.log('Screenshots saved in shots/');
process.exit(0);
