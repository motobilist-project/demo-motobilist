// Screenshots of the production build for every kit family. Usage: npm run shots
// Uses the installed Chrome, so no browser download is needed.
import fs from 'node:fs';
import { preview } from 'vite';
import { chromium } from 'playwright';

const parts = JSON.parse(fs.readFileSync('src/data/parts.json'));
const families = [...new Map(parts.map((p) => [p.family, p.name])).entries()];
fs.mkdirSync('shots', { recursive: true });
const server = await preview({ preview: { port: 4179, strictPort: false }, logLevel: 'error' });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];

// name -> [library tab, view button]
const ANGLES = {
  '3d-depan': ['front_bumper', 'persp'],
  depan: ['front_bumper', 'front'],
  '3d-samping': ['side_skirt', 'persp'],
  samping: ['side_skirt', 'side'],
  '3d-belakang': ['rear_bumper', 'persp'],
  belakang: ['rear_bumper', 'rear'],
};

async function capture(device, width, height, scale, family) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errors.push(m.text()));
  await page.goto(url);
  // The reset button is disabled on a fresh page, which already shows the standard parts.
  if (family !== 'standard') await page.click(`[data-kit=${family}]`);
  for (const [name, [slot, view]] of Object.entries(ANGLES)) {
    await page.click(`[data-slot=${slot}]`);
    await page.click(`[data-view=${view}]`);
    await page.waitForTimeout(200);
    await page.screenshot({ path: `shots/${device}-${family}-${name}.png` });
  }
  const size = await page.evaluate(() => ({
    top: document.querySelector('#viewport').offsetTop,
    height: document.querySelector('#viewport').offsetHeight,
    width: innerWidth,
    viewport: Math.round((document.querySelector('#viewport').offsetHeight / innerHeight) * 100),
    button: Math.min(...[...document.querySelectorAll('button')].map((b) => b.offsetHeight)),
    rows: new Set([...document.querySelectorAll('#display button')].map((b) => Math.round(b.getBoundingClientRect().top))).size,
    overflow: [...document.querySelectorAll('button')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent),
  }));
  await page.close();
  return size;
}

// Contact sheet: one row per family, one column per angle.
async function sheet(file, device, rows, angles, width, size) {
  const ratio = Math.min(device === 'hp' ? 0.74 : 9 / 16, size.height / size.width);
  const shift = ((size.top + (size.height - size.width * ratio) / 2) / size.width) * 100;
  const page = await browser.newPage({ viewport: { width, height: 400 } });
  const img = (f, a) => `<figure><img src="data:image/png;base64,${fs.readFileSync(`shots/${device}-${f}-${a}.png`).toString('base64')}"></figure>`;
  await page.setContent(`<!DOCTYPE html><style>body{margin:0;background:#1d1d1d;display:grid;align-content:start;grid-template-columns:repeat(${angles.length},1fr);gap:4px}
    figure{margin:0;overflow:hidden;aspect-ratio:1/${ratio}}img{width:100%;margin-top:-${shift}%;display:block}</style>
    ${rows.flatMap((f) => angles.map((a) => img(f, a))).join('')}`);
  await page.screenshot({ path: `shots/${file}`, fullPage: true });
  await page.close();
}

const ids = families.map(([id]) => id);
const DEVICES = { hp: [390, 844, 2], desktop: [1280, 800, 1] };
// Small phones are the tight case for the 55% rule.
const small = [[360, 640], [375, 667]];
const jobs = [
  ...ids.flatMap((id) => Object.entries(DEVICES).map(([name, size]) => [name, ...size, id])),
  ...small.map(([w, h]) => [`kecil-${w}`, w, h, 1, 'standard']),
];
const sizes = await Promise.all(jobs.map((job) => capture(...job)));
jobs.forEach(([name, w, h, , family], i) => {
  const s = sizes[i];
  if (family === 'standard') console.log(`${name} ${w}x${h}: viewport ${s.viewport}%, smallest button ${s.button}px, view buttons on ${s.rows} row(s), clipped: ${s.overflow.join(', ') || 'none'}`);
});
const sizeOf = (name) => sizes[jobs.findIndex((j) => j[0] === name)];

const main = ['3d-depan', '3d-samping', '3d-belakang'];
await Promise.all([
  sheet('banding-hp.png', 'hp', ids, main, 1170, sizeOf('hp')),
  sheet('banding-desktop.png', 'desktop', ids, main, 1920, sizeOf('desktop')),
  ...ids.map((id) => sheet(`kit-${id}.png`, 'desktop', [id], main, 2400, sizeOf('desktop'))),
]);
for (const f of fs.readdirSync('shots')) if (f.startsWith('kecil-')) fs.rmSync(`shots/${f}`);
await browser.close();
await server.close();
if (errors.length) {
  console.error('Page errors:', errors);
  process.exit(1);
}
console.log('Screenshots saved in shots/');
process.exit(0);
