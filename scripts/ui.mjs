// Interface checks on the production build, at phone size. Usage: npm run ui
// Body and kit switching, accessories that wait, studio and garage, memory, idle rendering and
// layout. The page opens in the garage, so every test runs there unless it says otherwise.
import assert from 'node:assert';
import { preview } from 'vite';
import { chromium } from 'playwright';

const server = await preview({ preview: { port: 4189, strictPort: false }, logLevel: 'error' });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
let failed = 0;
const test = async (name, fn) => {
  try {
    const note = await fn();
    console.log(`ok    ${name}${note ? `: ${note}` : ''}`);
  } catch (e) {
    failed++;
    console.log(`GAGAL ${name}: ${e.message.split('\n').slice(0, 4).join(' ')}`);
  }
};

// Counts live WebGL objects and draw calls from outside, so the app needs no test code.
const spy = () => {
  window.gl = { Buffer: 0, Texture: 0, Program: 0, VertexArray: 0, draws: 0 };
  const P = WebGL2RenderingContext.prototype;
  for (const k of ['Buffer', 'Texture', 'Program', 'VertexArray']) {
    const [make, drop] = [P[`create${k}`], P[`delete${k}`]];
    P[`create${k}`] = function create() { window.gl[k]++; return make.call(this); };
    P[`delete${k}`] = function remove(o) { if (o) window.gl[k]--; return drop.call(this, o); };
  }
  for (const k of ['drawElements', 'drawArrays']) {
    const draw = P[k];
    P[k] = function count(...a) { window.gl.draws++; return draw.apply(this, a); };
  }
};
async function open(query = '', { before, prepare, ready = '#viewport[data-shown=garage], #viewport[data-shown=studio], #uji', ...options } = {}) {
  const page = await browser.newPage({ viewport: { width: 360, height: 640 }, hasTouch: true, reducedMotion: 'reduce', ...options });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(spy);
  if (before) await page.addInitScript(before);
  await prepare?.(page);
  await page.goto(url + query);
  await page.waitForSelector(ready);
  return page;
}
const tools = (page) => ({
  key: (k) => page.tap(`[data-key=${k}]`),
  slot: (s) => page.tap(`[data-slot=${s}]`),
  tabs: () => page.$$eval('#slots small', (b) => b.map((x) => x.textContent).join()),
  fitted: () => page.$$eval('#variants [aria-pressed=true]', (b) => b.map((x) => x.dataset.key.replace('accessory-', '')).join()),
  pressed: (k) => page.getAttribute(`[data-key=${k}]`, 'aria-pressed'),
  settle: () => page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); })),
});

async function switching() {
  const page = await open();
  const { key, slot, tabs, fitted, pressed } = tools(page);
  await test('kit tetap saat ganti bodi', async () => {
    await key('family-bilah');
    await slot('side_skirt');
    await key('family-warisan');
    for (const body of ['suv', 'hatchback', 'coupe']) {
      await key(`body-${body}`);
      assert.equal(await tabs(), 'Modern Cut A,Old Style A,Standar,Tidak ada');
      assert.equal(await pressed(`body-${body}`), 'true');
    }
  });
  await test('spoiler bibir menunggu di SUV, kembali di coupe', async () => {
    await slot('accessory');
    await key('accessory-lip-spoiler');
    await key('accessory-canard');
    await key('body-suv');
    assert.equal(await fitted(), 'canard');
    assert((await page.innerText('.note')).includes('Bodi ini tidak punya bibir bagasi (menunggu)'));
    assert(await page.isDisabled('[data-key=accessory-lip-spoiler]'));
    await key('body-coupe');
    assert.equal(await fitted(), 'canard,lip-spoiler');
  });
  await test('ujung knalpot ditolak dengan alasan, kembali setelah ganti bumper', async () => {
    await key('accessory-exhaust-tip');
    await slot('rear_bumper');
    await key('family-bilah');
    await slot('accessory');
    assert.equal(await fitted(), 'canard,lip-spoiler');
    assert((await page.innerText('.note')).includes('Bumper ini sudah punya knalpot'));
    await slot('rear_bumper');
    await key('family-jalan');
    await slot('accessory');
    assert.equal(await fitted(), 'canard,lip-spoiler,exhaust-tip');
  });
  await test('full kit dan reset di SUV', async () => {
    await key('body-suv');
    await slot('front_bumper');
    await key('family-lintasan');
    await key('version-B');
    await key('full');
    assert.equal(await pressed('full'), 'true');
    await key('reset');
    await key('body-coupe');
    assert.equal(await tabs(), 'Standar,Standar,Standar,Tidak ada');
  });
  await test('wireframe dan sudut pandang bertahan saat ganti bodi', async () => {
    await page.tap('#wire');
    await page.tap('[data-view=side]');
    await key('body-hatchback');
    assert.equal(await page.getAttribute('[data-view=side]', 'aria-pressed'), 'true');
    assert.equal(await page.getAttribute('#wire', 'aria-pressed'), 'true');
  });
  await page.close();
}

// Studio or garage: the choice, what it changes on screen, and when it must not apply.
async function stage() {
  const shown = (page) => page.$$eval('#stages [aria-pressed=true]', (b) => b.map((x) => x.dataset.stage).join());
  // A few pixels in the top left corner, where only the background can be.
  const corner = async (page) => {
    await tools(page).settle();
    const { x, y } = await page.locator('#viewport').boundingBox();
    return (await page.screenshot({ clip: { x: x + 4, y: y + 4, width: 6, height: 6 } })).toString('base64');
  };
  const page = await open();
  await test('garasi jadi awal, pilihan latar diingat', async () => {
    assert.equal(await shown(page), 'garage');
    await page.tap('[data-stage=studio]');
    await page.reload();
    await page.waitForSelector('#variants button');
    assert.equal(await shown(page), 'studio');
    await page.tap('[data-stage=garage]');
    await page.reload();
    await page.waitForSelector('#variants button');
    assert.equal(await shown(page), 'garage');
  });
  await test('wireframe di garasi memakai latar Studio, lalu kembali', async () => {
    await page.waitForSelector('#viewport[data-shown=garage]');
    const garage = await corner(page);
    await page.tap('#wire');
    const wire = await corner(page);
    await page.tap('[data-stage=studio]');
    await page.tap('#wire');
    const studio = await corner(page);
    await page.tap('[data-stage=garage]');
    assert.notEqual(garage, studio);
    assert.equal(wire, studio);
    assert.equal(await corner(page), garage);
  });
  await test('garasi tetap jalan saat penyimpanan browser diblokir', async () => {
    const blocked = await open('', { before: () => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }) });
    assert.equal(await shown(blocked), 'garage');
    await blocked.tap('[data-stage=studio]');
    assert.equal(await shown(blocked), 'studio');
    await blocked.close();
  });
  // The garage is an extra: without it, or without its pictures, the configurator must still work.
  const usable = async (p) => {
    await p.tap('[data-key=family-bilah]');
    assert.equal(await tools(p).pressed('family-bilah'), 'true');
  };
  await test('mobil tampil sebelum garasi datang', async () => {
    let release;
    const held = new Promise((done) => { release = done; });
    const early = await open('', { ready: '#viewport[data-shown=waiting]', prepare: (p) => p.route(/garage-.*\.js/, async (route) => { await held; await route.continue(); }) });
    await tools(early).settle();
    assert(await early.evaluate(() => window.gl.draws) > 50, 'mobil belum digambar');
    await usable(early);
    release();
    await early.waitForSelector('#viewport[data-shown=garage]');
    await early.close();
  });
  await test('garasi gagal dimuat: pindah ke latar Studio', async () => {
    const without = await open('', { prepare: (p) => p.route(/garage-.*\.js/, (route) => route.abort()) });
    assert.equal(await without.getAttribute('#viewport', 'data-shown'), 'studio');
    await usable(without);
    await without.close();
  });
  await test('tekstur gagal dibuat: garasi memakai warna polos', async () => {
    const plain = await open('', { before: () => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function context(kind, ...rest) { return kind === '2d' && this.width > 300 ? null : get.call(this, kind, ...rest); };
    } });
    assert.equal(await plain.getAttribute('#viewport', 'data-shown'), 'garage');
    await usable(plain);
    await plain.screenshot({ path: 'shots/ui-polos.png' });
    await plain.close();
  });
  await test('tanpa WebGL muncul pesan, di halaman utama dan halaman uji', async () => {
    for (const query of ['', '?uji=1']) {
      const none = await open(query, { ready: '#no3d', before: () => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function context(kind, ...rest) { return kind.startsWith('webgl') ? null : get.call(this, kind, ...rest); };
      } });
      assert.equal(await none.innerText('#no3d'), 'Perangkat atau browser ini tidak bisa menampilkan 3D. Coba buka di Chrome atau Safari terbaru.');
      if (!query) await none.screenshot({ path: 'shots/ui-tanpa-webgl.png' });
      await none.close();
    }
  });
  await test('halaman uji selalu Studio dan tetap ada catatan', async () => {
    const shots = [];
    for (const choice of ['studio', 'garage']) {
      const quiz = await open('?uji=1', { before: `Math.random = () => 0.3; try { localStorage.setItem('motobilist-latar', '${choice}'); } catch {}` });
      await quiz.waitForSelector('[data-ready=solid]');
      assert(!(await quiz.$('#stages')));
      assert((await quiz.innerText('footer')).includes('Legalitas pemasangan belum diverifikasi'));
      shots.push((await quiz.screenshot()).toString('base64'));
      await quiz.close();
    }
    assert.equal(shots[0], shots[1]);
  });
  await page.close();
}

// The same scene before and after many swaps must use the same number of WebGL objects.
async function memory(motion) {
  const page = await open('', { reducedMotion: motion });
  const { settle } = tools(page);
  const cycle = (rounds) => page.evaluate(async (n) => {
    const press = (k) => document.querySelector(`[data-key=${k}]`).click();
    const tab = (s) => document.querySelector(`[data-slot=${s}]`).click();
    const stage = (s) => document.querySelector(`[data-stage=${s}]`).click();
    const frame = () => new Promise(requestAnimationFrame);
    let swaps = 0;
    for (let i = 0; i < n; i++) {
      for (const body of ['suv', 'hatchback', 'coupe']) {
        press(`body-${body}`);
        for (const family of ['jalan', 'lintasan', 'bilah', 'warisan']) {
          stage(swaps % 2 ? 'garage' : 'studio');
          tab('front_bumper');
          press(`family-${family}`);
          press('version-B');
          press('full');
          tab('accessory');
          for (const b of document.querySelectorAll('#variants button:not(:disabled)[aria-pressed=false]')) press(b.dataset.key);
          await frame();
          swaps++;
        }
      }
      press('reset');
      tab('front_bumper');
      await frame();
    }
    return swaps;
  }, rounds);
  const count = async () => {
    await page.waitForTimeout(motion === 'reduce' ? 50 : 900);
    await settle();
    return page.evaluate(() => { const { draws, ...rest } = window.gl; return rest; });
  };
  await test(`memori tetap setelah ganti latar, bodi, dan part berulang (${motion === 'reduce' ? 'tanpa' : 'dengan'} animasi)`, async () => {
    await cycle(1); // first round loads every shader once
    const before = await count();
    const swaps = await cycle(motion === 'reduce' ? 4 : 2);
    const after = await count();
    assert.deepEqual(after, before);
    return `${swaps} full kit, buffer ${after.Buffer}, tekstur ${after.Texture}, program ${after.Program}`;
  });
  await test(`diam = tidak render (${motion === 'reduce' ? 'tanpa' : 'dengan'} animasi)`, async () => {
    const draws = await page.evaluate(async () => {
      const from = window.gl.draws;
      await new Promise((done) => { setTimeout(done, 700); });
      return window.gl.draws - from;
    });
    assert.equal(draws, 0);
  });
  await page.close();
}

// Time the page is blocked by a tap, on a processor slowed down six times.
async function speed() {
  const page = await open();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await test('lama ganti (prosesor 6x lebih lambat, perkiraan HP murah)', async () => {
    const times = await page.evaluate(() => {
      const run = (k) => { const t = performance.now(); document.querySelector(`[data-key=${k}]`).click(); return Math.round(performance.now() - t); };
      const body = ['suv', 'hatchback', 'coupe', 'suv', 'hatchback', 'coupe'].map((b) => run(`body-${b}`));
      const part = ['jalan', 'lintasan', 'bilah', 'warisan'].map((f) => run(`family-${f}`));
      return { body: Math.max(...body.slice(3)), part: Math.max(...part) };
    });
    assert(times.part < 1000, `ganti part ${times.part} ms`);
    return `bodi ${times.body} ms, satu bumper ${times.part} ms`;
  });
  await page.close();
}

async function layout([width, height]) {
  const page = await open('', { viewport: { width, height } });
  const { key, slot } = tools(page);
  const measure = () => page.evaluate(() => ({
    view: (document.querySelector('#viewport').offsetHeight / innerHeight) * 100,
    button: Math.min(...[...document.querySelectorAll('button')].map((b) => b.offsetHeight)),
    wide: Math.max(0, ...[document.documentElement, ...document.querySelectorAll('header, footer, #variants, #actions, .group')].map((e) => e.scrollWidth - e.clientWidth)),
    cut: [...document.querySelectorAll('button')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent),
    // The sign check in check-garage.mjs counts on this corner being no larger.
    corner: (() => { const [v, s] = ['#viewport', '#stages'].map((q) => document.querySelector(q).getBoundingClientRect()); return v.right - s.left <= 136 && s.bottom - v.top <= 46; })(),
    note: [...document.querySelectorAll('#label, #label small')].every((e) => e.getBoundingClientRect().width > 0)
      && /Desain konsep, belum dijual\.\s+Legalitas pemasangan belum diverifikasi/.test(document.querySelector('#label').innerText),
  }));
  await test(`tata letak ${width}x${height}`, async () => {
    const seen = [];
    await key('family-lintasan');
    await key('version-B');
    await key('full');
    seen.push(await measure());
    await slot('accessory');
    seen.push(await measure());
    // Longest note: two accessories waiting at once.
    await key('accessory-exhaust-tip');
    await slot('rear_bumper');
    await key('family-bilah');
    await key('body-suv');
    await slot('accessory');
    seen.push(await measure());
    await page.screenshot({ path: `shots/ui-${width}.png` });
    const view = Math.min(...seen.map((s) => s.view));
    assert(view >= 55, `viewport ${view.toFixed(1)}%`);
    assert(seen.every((s) => s.button >= 36), 'tombol di bawah 36 px');
    assert(seen.every((s) => !s.wide && !s.cut.length), `melebar ${JSON.stringify(seen.map((s) => [s.wide, s.cut]))}`);
    assert(seen.every((s) => s.note), 'catatan hilang');
    assert(seen.every((s) => s.corner), 'tombol latar lebih besar dari yang dihitung cek garasi');
    return `viewport ${seen.map((s) => `${s.view.toFixed(0)}%`).join(' / ')}, tombol terkecil ${Math.min(...seen.map((s) => s.button))} px`;
  });
  // Every kit name on every body, as a part and as a full kit. The text itself is measured:
  // a centred label that is too wide also sticks out on the left, which scrollWidth misses.
  await test(`semua nama kit muat di ${width} px`, async () => {
    const { names, tight, least } = await page.evaluate(() => {
      const press = (k) => document.querySelector(`[data-key=${k}]`).click();
      const names = new Set();
      const tight = new Set();
      let least = Infinity;
      const look = () => {
        for (const b of document.querySelectorAll('button')) {
          const text = document.createRange();
          text.selectNodeContents(b);
          const [t, r] = [text.getBoundingClientRect(), b.getBoundingClientRect()];
          // A check mark drawn by CSS stands before the text and is not part of the range.
          const mark = getComputedStyle(b, '::before').content === 'none' ? 0 : 14;
          const room = Math.min(t.left - mark - r.left, r.right - t.right, r.left, innerWidth - r.right);
          least = Math.min(least, room);
          if (room < 2) tight.add(`${b.textContent} ${room.toFixed(1)}`);
        }
        names.add(document.querySelector('[data-key=full]').textContent);
      };
      for (const body of ['coupe', 'hatchback', 'suv']) {
        press(`body-${body}`);
        for (const slot of ['front_bumper', 'side_skirt', 'rear_bumper']) {
          document.querySelector(`[data-slot=${slot}]`).click();
          for (const f of [...document.querySelectorAll('#variants button:not(:disabled)')].map((b) => b.dataset.key)) {
            press(f);
            look();
            for (const v of [...document.querySelectorAll('.ab button')].map((b) => b.dataset.key)) {
              press(v);
              look();
              press('full');
              look();
            }
          }
        }
      }
      return { names: [...names], tight: [...tight], least };
    });
    assert(names.length >= 11, `hanya ${names.length} nama: ${names}`);
    assert(!tight.length, `terpotong: ${tight.join(', ')}`);
    return `${names.length} nama, ruang tersempit ${least.toFixed(1)} px`;
  });
  await page.close();
}

async function address() {
  await test('alamat ?mobil dan ?uji per bodi', async () => {
    const page = await open('?mobil=hatchback');
    assert.equal(await tools(page).pressed('body-hatchback'), 'true');
    await page.close();
    for (const [query, name] of [['?uji=1', 'Coupe'], ['?uji=1&mobil=hatchback', 'Hatchback'], ['?uji=1&mobil=suv', 'SUV']]) {
      const quiz = await open(query);
      await quiz.waitForSelector('[data-ready=solid]');
      assert((await quiz.innerText('header')).includes(name));
      assert.deepEqual(await quiz.$$eval('.strip', (r) => r.map((x) => x.querySelectorAll('figure').length)), [5, 5, 5]);
      assert(!/jalan|lintasan|bilah|warisan|street road|sporty|modern cut|old style/i.test(await quiz.content()), 'nama kit bocor');
      await quiz.close();
    }
  });
}

await Promise.all([switching(), stage(), memory('reduce'), memory('no-preference'), address(), ...[[360, 640], [375, 667], [390, 844], [1280, 800]].map(layout)]);
await speed(); // alone, so nothing else uses the processor
await browser.close();
await server.close();
if (errors.length) console.log('GAGAL error di halaman:', errors.slice(0, 5));
console.log(failed || errors.length ? `\n${failed} tes gagal` : '\nSemua tes UI lolos');
process.exit(failed || errors.length ? 1 : 0);
