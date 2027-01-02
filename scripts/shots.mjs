// Screenshots of the production build for every kit. Usage: npm run shots [-- bodi]
// A body type ("suv") only takes all kits on that body. "bodi" only takes the standard parts on every car body. Sheets per body: kit-semua-<body>.png.
// "garasi" takes the garage with every body, big and phone size: garasi-<body>.png, and every preset
// view on a phone: garasi-hp-360.png and garasi-hp-390.png.
// Every other picture uses the plain studio, which shows the shapes best.
// Uses the installed Chrome, so no browser download is needed.
import fs from 'node:fs';
import os from 'node:os';
import { preview } from 'vite';
import { chromium } from 'playwright';

const parts = JSON.parse(fs.readFileSync('src/data/parts.json'));
const bodies = JSON.parse(fs.readFileSync('src/data/cars.json')).map((c) => c.bodyType);
const onlyBodies = process.argv[2] === 'bodi';
const inGarage = process.argv[2] === 'garasi';
const onlyBody = bodies.find((b) => b === process.argv[2]);
const kits = [...new Map(parts.filter((p) => p.kit).map((p) => [p.kit, p])).values()];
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

const SHEET = ['3d-depan', 'samping', '3d-belakang'];

async function open(width, height, scale, address = url) {
  // Reduced motion skips the animations, so every shot shows the final state.
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: 'reduce' });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errors.push(m.text()));
  await page.addInitScript((name) => localStorage.setItem('motobilist-latar', name), inGarage ? 'garage' : 'studio');
  await page.goto(address);
  // The garage arrives after the car.
  if (inGarage) await page.waitForSelector('#viewport[data-shown=garage]');
  return page;
}

// Wait until the frame asked for by the last click is on screen.
const drawn = (page) => page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));

async function capture(device, width, height, scale, kit, body = bodies[0]) {
  const page = await open(width, height, scale, url);
  if (body !== bodies[0]) await page.click(`[data-key=body-${body}]`);
  const file = `${device}-${body === bodies[0] ? '' : `${body}-`}${kit}`;
  // The reset button is disabled on a fresh page, which already shows the standard parts.
  const { family, variant } = kits.find((p) => p.kit === kit);
  if (kit !== 'standard') {
    await page.click(`[data-key=family-${family}]`);
    if (variant) await page.click(`[data-key=version-${variant}]`);
    await page.click('[data-key=full]');
  }
  for (const [name, [slot, view]] of Object.entries(ANGLES).filter(([n]) => body === bodies[0] || SHEET.includes(n))) {
    await page.click(`[data-slot=${slot}]`);
    await page.click(`[data-view=${view}]`);
    await drawn(page);
    await page.screenshot({ path: `shots/${file}-${name}.png` });
  }
  const accessoryTab = async () => {
    await page.click('[data-slot=accessory]');
    await page.screenshot({ path: `shots/${file}-aksesori.png` });
    return page.evaluate(() => Math.round((document.querySelector('#viewport').offsetHeight / innerHeight) * 100));
  };
  const size = await page.evaluate(() => ({
    top: document.querySelector('#viewport').offsetTop,
    height: document.querySelector('#viewport').offsetHeight,
    width: innerWidth,
    viewport: Math.round((document.querySelector('#viewport').offsetHeight / innerHeight) * 100),
    button: Math.min(...[...document.querySelectorAll('button')].map((b) => b.offsetHeight)),
    wide: document.documentElement.scrollWidth - innerWidth,
    rows: new Set([...document.querySelectorAll('#display button')].map((b) => Math.round(b.getBoundingClientRect().top))).size,
    overflow: [...document.querySelectorAll('button')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent),
  }));
  size.accessory = await accessoryTab();
  await page.close();
  return size;
}

// The unlabelled test page: as seen on a phone, and wide enough to show all variants at once.
async function captureTest(file, width, height, scale, body = bodies[0]) {
  const page = await open(width, height, scale, `${url}?uji=1&mobil=${body}`);
  await page.waitForSelector('[data-ready=solid]');
  await page.screenshot({ path: `shots/${file}.png` });
  await page.click('header button');
  await page.waitForSelector('[data-ready=silhouette]');
  await page.screenshot({ path: `shots/${file}-siluet.png` });
  await page.click('#reveal');
  await page.screenshot({ path: `shots/${file}-siluet-jawaban.png` });
  await page.click('header button');
  await page.screenshot({ path: `shots/${file}-jawaban.png` });
  await page.close();
}

// Same camera and picture size as the drawings in referensi/, placed next to them.
const REFERENCES = {
  'jalan-b': /^Kit[ _]Jalan[ _]B\./i,
  'jalan-c': /^Kit[ _]Jalan[ _]C\./i,
  'lintasan-b': /^Kit[ _]Lintasan[ _]B\./i,
  'lintasan-c': /^Kit[ _]Lintasan[ _]C\./i,
  'bilah-c': /^Kit[ _]Modern[ _]Cut\./i,
  'warisan-c': /^Kit[ _]Old[ _]Style\./i,
};
async function captureReference(kit, file) {
  const page = await open(1664, 1000, 1);
  const { family, variant } = kits.find((p) => p.kit === kit);
  await page.click(`[data-key=family-${family}]`);
  await page.click(`[data-key=version-${variant}]`);
  await page.click('[data-key=full]');
  const rest = await page.evaluate(() => innerHeight - document.querySelector('#viewport').offsetHeight);
  await page.setViewportSize({ width: 1664, height: 804 + rest });
  const own = [];
  for (const slot of ['front_bumper', 'side_skirt', 'rear_bumper']) {
    await page.click(`[data-slot=${slot}]`);
    await page.waitForTimeout(200);
    own.push((await page.screenshot({ clip: await page.locator('#viewport').boundingBox() })).toString('base64'));
  }
  await page.close();
  const ref = fs.readFileSync(`referensi/${file}`).toString('base64');
  const sheetPage = await browser.newPage({ viewport: { width: 1664, height: 400 } });
  const head = (t) => `<b>${t}</b>`;
  await sheetPage.setContent(`<!DOCTYPE html><style>body{margin:0;background:#1d1d1d;color:#eee;font:20px sans-serif;display:grid;grid-template-columns:1fr 1fr;gap:4px}
    b{padding:8px}div{overflow:hidden;aspect-ratio:1664/804}img{display:block;width:100%}.r img{width:300%}</style>${head('Referensi')}${head('Hasil')}
    ${own.map((o, i) => `<div class="r"><img style="margin-left:-${i * 100.2}%" src="data:image/jpeg;base64,${ref}"></div><div><img src="data:image/png;base64,${o}"></div>`).join('')}`);
  await sheetPage.screenshot({ path: `shots/referensi-${kit}.png`, fullPage: true });
  await sheetPage.close();
}

// Contact sheet: one row per kit, one column per angle.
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

// The garage around every body: 3D front, side, 3D rear. Phones also 3D side, front, rear, top.
async function captureGarage() {
  const SHOTS = [['front_bumper', 'persp'], ['side_skirt', 'side'], ['rear_bumper', 'persp']];
  const PHONE = [...SHOTS, ['side_skirt', 'persp'], ['front_bumper', 'front'], ['rear_bumper', 'rear'], ['front_bumper', 'top']];
  const KIT = { coupe: ['lintasan', 'B'], hatchback: ['jalan', 'B'], suv: ['bilah', 'A'] };
  const collect = async (file, images, columns, width) => {
    const page = await browser.newPage({ viewport: { width, height: 300 } });
    await page.setContent(`<!DOCTYPE html><style>body{margin:0;background:#000;display:grid;align-content:start;grid-template-columns:repeat(${columns},1fr);gap:4px}img{width:100%;display:block}</style>${images.map((i) => `<img src="data:image/png;base64,${i}">`).join('')}`);
    await page.screenshot({ path: `shots/${file}`, fullPage: true });
    await page.close();
  };
  const take = async (body, width, height, scale, views = SHOTS) => {
    const page = await open(width, height, scale, `${url}?mobil=${body}`);
    const [family, version] = KIT[body] ?? ['jalan', 'A'];
    await page.click(`[data-key=family-${family}]`);
    await page.click(`[data-key=version-${version}]`);
    await page.click('[data-key=full]');
    const out = [];
    for (const [slot, view] of views) {
      await page.click(`[data-slot=${slot}]`);
      await page.click(`[data-view=${view}]`);
      await drawn(page);
      out.push((await page.screenshot()).toString('base64'));
    }
    await page.close();
    return out;
  };
  const phones = await Promise.all(bodies.map(async (body) => {
    const [big, ...phone] = await Promise.all([take(body, 1280, 800, 1), take(body, 360, 640, 2, PHONE), take(body, 390, 844, 2, PHONE)]);
    await collect(`garasi-${body}.png`, big, 1, 1280);
    return phone;
  }));
  await collect('garasi-hp-360.png', phones.flatMap((p) => p[0]), PHONE.length, 2100);
  await collect('garasi-hp-390.png', phones.flatMap((p) => p[1]), PHONE.length, 2100);
}
if (inGarage) {
  await captureGarage();
  await browser.close();
  await server.close();
  console.log(errors.length ? `Page errors: ${errors}` : 'Garage screenshots saved in shots/');
  process.exit(errors.length ? 1 : 0);
}

const ids = kits.map((p) => p.kit);
const DEVICES = { hp: [390, 844, 2], desktop: [1280, 800, 1] };
// Small phones are the tight case for the 55% rule.
const small = [[360, 640], [375, 667]];
const jobs = onlyBody ? ids.map((id) => ['desktop', ...DEVICES.desktop, id, onlyBody]) : [
  ...bodies.slice(1).flatMap((body) => Object.entries(DEVICES).flatMap(([name, size]) => (onlyBodies || name === 'hp' ? ['standard'] : ids).map((id) => [name, ...size, id, body]))),
  ...(onlyBodies ? ['standard'] : ids).flatMap((id) => Object.entries(DEVICES).map(([name, size]) => [name, ...size, id])),
  // Bilah shows the A/B buttons, which makes it the fullest panel.
  ...(onlyBodies ? [] : small).map(([w, h]) => [`kecil-${w}`, w, h, 1, 'bilah-a']),
];
// A few pages at a time: every page renders WebGL on the CPU.
const sizes = [];
const queue = [
  ...jobs.map((job, i) => async () => { sizes[i] = await capture(...job); }),
  ...(onlyBodies || onlyBody ? [] : [...Object.entries(REFERENCES).flatMap(([kit, name]) => fs.readdirSync('referensi').filter((f) => name.test(f)).map((f) => () => captureReference(kit, f))),
  () => captureTest('uji-hp', 390, 844, 2),
  () => captureTest('uji-semua', 1400, 940, 1),
    ...bodies.slice(1).map((b) => () => captureTest(`uji-${b}`, 1400, 940, 1, b))]),
];
await Promise.all(Array.from({ length: Math.max(2, Math.floor(os.cpus().length / 2)) }, async () => {
  while (queue.length) await queue.shift()();
}));
jobs.forEach(([name, w, h, , kit, body], i) => {
  const s = sizes[i];
  if (kit === 'bilah-a' || name === 'hp' && body) console.log(`${name} ${body ?? bodies[0]} ${w}x${h}: viewport ${s.viewport}% (accessory tab: ${s.accessory}%), smallest button ${s.button}px, view buttons on ${s.rows} row(s), clipped: ${s.overflow.join(', ') || 'none'}${s.wide > 0 ? `, page ${s.wide}px too wide` : ''}`);
});
const sizeOf = (name) => sizes[jobs.findIndex((j) => j[0] === name)];

const main = ['3d-depan', '3d-samping', '3d-belakang'];
const rows = bodies.map((b, i) => (i ? `${b}-standard` : 'standard'));
await Promise.all(onlyBody ? [
  sheet(`kit-semua-${onlyBody}.png`, 'desktop', ids.map((id) => (onlyBody === bodies[0] ? id : `${onlyBody}-${id}`)), SHEET, 2100, sizeOf('desktop')),
] : [
  sheet('bodi-hp.png', 'hp', rows, SHEET, 1170, sizeOf('hp')),
  sheet('bodi-desktop.png', 'desktop', rows, SHEET, 2400, sizeOf('desktop')),
  ...(onlyBodies ? [] : bodies.map((b, i) => sheet(`kit-semua-${b}.png`, 'desktop', ids.map((id) => (i ? `${b}-${id}` : id)), SHEET, 2100, sizeOf('desktop')))),
  ...(onlyBodies ? [] : [sheet('banding-hp.png', 'hp', ids, main, 1170, sizeOf('hp')),
  sheet('banding-desktop.png', 'desktop', ids, main, 1920, sizeOf('desktop')),
  ...ids.map((id) => sheet(`kit-${id}.png`, 'desktop', [id], main, 2400, sizeOf('desktop')))]),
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
