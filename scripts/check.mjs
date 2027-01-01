// Geometry checks for every kit part on every car. Usage: npm run check [-- car-id [family]]
// Use "campuran" as the family for mixed kits with all accessories, "alur" for the WARISAN
// groove heights, "aksesori" for every accessory on every kit. "garasi" instead of a car checks
// the garage around every real car.
// Every car and kit family runs in its own process, a few at a time, to keep the run short.
// Also runs on made-up extreme cars, so an anchor mistake shows up before new bodies exist.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { lerp } from '../src/geometry/curve.js';
import { audit } from '../src/geometry/panel.js';
import { frontDoorX } from '../src/body/body.js';
import { createCar } from '../src/viewport/car.js';
import { accessories } from '../src/kits/accessories.js';
import { kits, SLOTS } from '../src/kits/index.js';
import { checkGarage } from './check-garage.mjs';
import { rampAngle } from '../src/kits/limits.js';

const parts = JSON.parse(fs.readFileSync(new URL('../src/data/parts.json', import.meta.url)));
const presets = JSON.parse(fs.readFileSync(new URL('../src/data/presets.json', import.meta.url)));
const cars = JSON.parse(fs.readFileSync(new URL('../src/data/cars.json', import.meta.url)));

// Kits whose three parts are all released for this body.
const kitsFor = (car) => Object.keys(kits).filter((k) => parts.filter((p) => p.kit === k).every((p) => p.compatibility.includes(car.bodyType)));
const variant = (id, dimensions, shape, anchors) => {
  const c = structuredClone(cars[0]);
  c.id = id;
  Object.assign(c.dimensions, dimensions);
  Object.assign(c.shape.shoulder, shape.shoulder);
  Object.assign(c.shape.cabin, shape.cabin);
  if (shape.cowlX) c.shape.cowlX = shape.cowlX;
  for (const k of Object.keys(anchors)) Object.assign(c.anchors[k], anchors[k]);
  return c;
};
const stress = [
  variant('uji-pendek-sempit', { length: 3.5, width: 1.6, wheelbase: 2.35, wheelRadius: 0.29, rideHeight: 0.17 },
    { shoulder: { nose: 0.68, frontAxle: 0.82, cowl: 0.9, rearAxle: 0.95, tail: 0.95 }, cowlX: 0.75, cabin: { frontX: 1.0, headerX: 0.35, peakX: -0.2, rearX: -1.5, height: 1.5 } },
    { front_bumper: { seamCenter: 0.56, seamArch: 0.56 }, rear_bumper: { seamCenter: 0.58, seamArch: 0.56 } }),
  variant('uji-panjang-lebar', { length: 5.0, width: 2.0, wheelbase: 2.95, wheelRadius: 0.37 },
    { shoulder: { nose: 0.7, frontAxle: 0.86, cowl: 0.89, rearAxle: 0.95, tail: 0.95 }, cabin: { height: 1.35 } },
    { front_bumper: { seamCenter: 0.6, seamArch: 0.65 }, rear_bumper: { seamCenter: 0.64, seamArch: 0.66 } }),
  variant('uji-tinggi', { length: 4.45, width: 1.85, wheelbase: 2.65, wheelRadius: 0.37, rideHeight: 0.24 },
    { shoulder: { nose: 0.86, frontAxle: 0.98, cowl: 1.04, rearAxle: 1.08, tail: 1.08 }, cabin: { height: 1.65 } },
    { front_bumper: { seamCenter: 0.68, seamArch: 0.68 }, side_skirt: { seamFront: 0.38, seamRear: 0.4 }, rear_bumper: { seamCenter: 0.7, seamArch: 0.68 } }),
];

// The catalog and the generators must describe the same parts.
function checkCatalog() {
  const out = [];
  const ids = new Set();
  for (const p of parts) {
    if (ids.has(p.id)) out.push(`id ganda ${p.id}`);
    ids.add(p.id);
    if (p.slot === 'accessory' ? !accessories[p.id] : !kits[p.kit]?.[p.slot]) out.push(`${p.id} tidak punya generator`);
    for (const key of ['name', 'compatibility', 'price']) if (!p[key]?.length) out.push(`${p.id} tanpa ${key}`);
  }
  for (const f of Object.keys(kits)) for (const s of SLOTS) {
    if (!parts.some((p) => p.kit === f && p.slot === s)) out.push(`${f}/${s} tidak ada di parts.json`);
  }
  for (const id of Object.keys(accessories)) if (!ids.has(id)) out.push(`aksesori ${id} tidak ada di parts.json`);
  for (const [kit, list] of Object.entries(presets)) {
    if (kit.startsWith('_')) continue;
    if (!kits[kit]) out.push(`preset ${kit} tidak punya kit`);
    for (const id of list) if (!accessories[id]) out.push(`preset ${kit} memakai aksesori ${id} yang tidak ada`);
  }
  for (const s of SLOTS) {
    const n = parts.filter((p) => p.slot === s && p.uji).length;
    if (n > 5) out.push(`${s} punya ${n} varian uji, maksimal 5`);
  }
  return out;
}

const all = [...cars, ...stress];
const [only, onlyFamily] = process.argv.slice(2);
if (!only) {
  const jobs = all.flatMap((car) => [...kitsFor(car), ...(kitsFor(car).length === Object.keys(kits).length ? ['campuran-0', 'campuran-1', 'campuran-2', 'campuran-3', 'alur', 'aksesori'] : [])].map((family) => [car.id, family]));
  jobs.push(['garasi']);
  const run = (args) => new Promise((done) => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), ...args]);
    let text = '';
    child.stdout.on('data', (b) => { text += b; });
    child.stderr.on('data', (b) => { text += b; });
    child.on('close', (code) => done({ text, code }));
  });
  const runs = [];
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const i = next++;
      runs[i] = await run(jobs[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.floor(os.cpus().length / 2)) }, worker));
  const problems = checkCatalog();
  for (const p of problems) console.log(`GAGAL katalog: ${p}`);
  if (!problems.length) console.log(`ok    katalog: ${parts.length} part, semua punya generator`);
  runs.forEach((r, i) => {
    process.stdout.write(r.text);
    if (r.code && !r.text.includes('GAGAL')) console.log(`GAGAL ${jobs[i].join(' + ')}: proses berhenti dengan kode ${r.code}`);
  });
  const bad = runs.filter((r) => r.code).length;
  console.log(bad || problems.length ? `\n${bad} dari ${runs.length} kombinasi mobil + kit gagal` : '\nSemua cek lolos');
  process.exit(bad || problems.length ? 1 : 0);
}
const selected = all.filter((c) => c.id === only);
if (!selected.length && only !== 'garasi') {
  console.error(`Mobil "${only}" tidak ada. Pilihan: ${all.map((c) => c.id).join(', ')}`);
  process.exit(1);
}

const triangles = (root) => {
  let n = 0;
  root.traverse((o) => { if (o.isMesh) n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; });
  return n;
};
const vertices = (root, fn) => root.traverse((o) => {
  if (!o.isMesh) return;
  const p = o.geometry.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) fn(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
});

// Distance from a point to the closest triangle below `root`.
function distanceTo(root, point, max = 0.1) {
  let best = Infinity;
  const tri = new THREE.Triangle();
  const boxes = new THREE.Box3();
  const c = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.boundingBox ?? o.geometry.computeBoundingBox();
    if (boxes.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).distanceToPoint(point) > max) return;
    const g = o.geometry;
    for (let i = 0; i < g.index.count; i += 3) {
      tri.setFromAttributeAndIndices(g.attributes.position, g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2));
      for (const q of [tri.a, tri.b, tri.c]) q.applyMatrix4(o.matrixWorld);
      best = Math.min(best, tri.closestPointToPoint(point, c).distanceTo(point));
    }
  });
  return best;
}

let failed = 0;
const report = (ok, text) => {
  if (!ok) failed++;
  console.log(`  ${ok ? 'ok   ' : 'GAGAL'} ${text}`);
};

// Nothing may be see-through: shoot level rays at the whole perimeter. All rays of one
// row share a height, so each row is solved exactly in 2D on a slice through the car.
function checkSolid(model, label) {
  const { surface } = model;
  model.root.updateMatrixWorld(true);
  const tris = [];
  for (const c of model.root.children) {
    if (c.name === 'wheels') continue;
    c.traverse((o) => {
      if (!o.isMesh) return;
      const p = o.geometry.attributes.position;
      const pts = Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
      const at = (i) => pts[o.geometry.index ? o.geometry.index.getX(i) : i];
      const n = o.geometry.index?.count ?? p.count;
      for (let i = 0; i < n; i += 3) tris.push([at(i), at(i + 1), at(i + 2)]);
    });
  }
  let open = 0;
  let rays = 0;
  let worst = null;
  for (let y = surface.base + 0.03; y < surface.hl; y += 0.0217) {
    const cuts = [];
    for (const t of tris) {
      const hit = [];
      for (let i = 0; i < 3; i++) {
        const [p, q] = [t[i], t[(i + 1) % 3]];
        if (p.y < y !== q.y < y) {
          const k = (y - p.y) / (q.y - p.y);
          hit.push(p.x + (q.x - p.x) * k, p.z + (q.z - p.z) * k);
        }
      }
      if (hit.length === 4) cuts.push(hit);
    }
    for (let i = 0; i < 260; i++) {
      const s = -surface.S + (2 * surface.S * (i + 0.37)) / 260;
      if (y >= surface.topAt(s) + 0.02) continue;
      const from = surface.wall.point(s, y, 0.3);
      const to = surface.wall.point(s, y, -0.6);
      const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
      rays++;
      const blocked = cuts.some(([x0, z0, x1, z1]) => {
        const s0 = dx * (z0 - from[2]) - dz * (x0 - from[0]);
        const s1 = dx * (z1 - from[2]) - dz * (x1 - from[0]);
        if (s0 < 0 === s1 < 0) return false;
        const k = s0 / (s0 - s1);
        const along = ((x0 + (x1 - x0) * k - from[0]) * dx + (z0 + (z1 - z0) * k - from[2]) * dz) / (dx * dx + dz * dz);
        return along >= 0 && along <= 1;
      });
      if (!blocked) { open++; worst ??= new THREE.Vector3(...from); }
    }
  }
  report(!open, `${label}: ${open} dari ${rays} sinar tembus${worst ? ` (contoh dekat ${worst.toArray().map((v) => v.toFixed(2))})` : ''}`);
}

// Two visible surfaces closer than this flicker on screen (z-fighting), because the depth
// buffer cannot tell them apart any more when the camera is far away.
const FLICKER = 0.0003;
// Level rays from outside plus rays from above: the first two surfaces hit must be clearly
// apart. Surfaces may cross, so only neighbouring rays that agree count as a problem. Rays of
// one row lie in one plane, so each row is solved exactly in 2D on a slice through the car.
function checkFlicker(model, label) {
  const { surface } = model;
  model.root.updateMatrixWorld(true);
  const tris = [];
  model.root.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    const pts = Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
    const n = o.geometry.index?.count ?? p.count;
    const at = (i) => pts[o.geometry.index ? o.geometry.index.getX(i) : i];
    for (let i = 0; i < n; i += 3) {
      const t = [at(i), at(i + 1), at(i + 2)];
      tris.push({ t, o, normal: t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).normalize() });
    }
  });
  const where = [];
  let rays = 0;
  // axis = direction across the slice, [u, v] = the two directions inside it.
  const row = (axis, value, [u, v], n, line) => {
    const cuts = [];
    for (const { t, o, normal } of tris) {
      const hit = [];
      for (let i = 0; i < 3; i++) {
        const [p, q] = [t[i], t[(i + 1) % 3]];
        if (p[axis] < value !== q[axis] < value) {
          const k = (value - p[axis]) / (q[axis] - p[axis]);
          hit.push(p[u] + (q[u] - p[u]) * k, p[v] + (q[v] - p[v]) * k);
        }
      }
      if (hit.length === 4) cuts.push({ hit, o, normal });
    }
    let last = null;
    for (let i = 0; i < n; i++) {
      const [from, to] = line((i + 0.5) / n);
      const length = from.distanceTo(to);
      const dir = to.clone().sub(from).divideScalar(length);
      rays++;
      const near = [{ at: Infinity }, { at: Infinity }];
      for (const { hit: [x0, z0, x1, z1], o, normal } of cuts) {
        const s0 = dir[u] * (z0 - from[v]) - dir[v] * (x0 - from[u]);
        const s1 = dir[u] * (z1 - from[v]) - dir[v] * (x1 - from[u]);
        if (s0 < 0 === s1 < 0 || normal.dot(dir) > -0.15) continue; // missed, or seen from behind
        const k = s0 / (s0 - s1);
        const at = (x0 + (x1 - x0) * k - from[u]) * dir[u] + (z0 + (z1 - z0) * k - from[v]) * dir[v];
        if (at < 0 || at > length) continue;
        if (at < near[0].at) { near[1] = near[0]; near[0] = { at, o }; } else if (at < near[1].at) near[1] = { at, o };
      }
      const [p, q] = near;
      const pair = q.o && p.o !== q.o && p.o.material !== q.o.material && q.at - p.at < FLICKER ? `${p.o.parent.name}/${q.o.parent.name}` : null;
      if (pair && pair === last) where.push(`${pair} dekat ${to.toArray().map((c) => c.toFixed(2))}`);
      last = pair;
    }
  };
  for (let y = surface.base - 0.05; y < surface.hl * 0.5; y += 0.0217) {
    row('y', y, ['x', 'z'], 320, (t) => {
      const s = surface.S * (2 * t - 1);
      const level = (out) => new THREE.Vector3(...surface.wall.point(s, y, out)).setY(y);
      return [level(0.3), level(-0.12)];
    });
  }
  for (let z = 0.0413; z < 0.8; z += 0.0437) {
    row('z', z, ['x', 'y'], 200, (t) => {
      const x = surface.hl * (1 - 2 * t) * 0.97;
      return [new THREE.Vector3(x, 2.5, z), new THREE.Vector3(x, 0.6, z)];
    });
  }
  report(!where.length, `${label}: ${where.length} dari ${rays} titik berisiko berkedip${where.length ? ` (${[...new Set(where)].slice(0, 3).join('; ')})` : ''}`);
}

// Seen from the side, every wheel must be free: no panel in front of it.
function checkWheels(model, d, label) {
  const ray = new THREE.Raycaster();
  model.root.updateMatrixWorld(true);
  const wheels = model.root.getObjectByName('wheels');
  const inWheels = (o) => { for (let p = o; p; p = p.parent) if (p === wheels) return true; return false; };
  let covered = 0;
  for (const ax of [1, -1]) for (const side of [1, -1]) for (const q of [0.5, 0.8, 0.96]) for (let i = 0; i < 24; i++) {
    const t = (i / 24) * 2 * Math.PI;
    ray.set(new THREE.Vector3(ax * model.surface.axle + Math.cos(t) * q * d.wheelRadius, d.wheelRadius * (1 + Math.sin(t) * q), side * 3), new THREE.Vector3(0, 0, -side));
    const hit = ray.intersectObject(model.root, true)[0];
    if (!hit || !inWheels(hit.object)) covered++;
  }
  report(!covered, `${label}: ${covered} dari 288 titik roda tertutup`);
}

// Every piece of a kit part must touch something else on the car.
function checkLoose(model, part, label) {
  model.root.updateMatrixWorld(true);
  const others = model.root.children.filter((c) => c.name !== 'wheels');
  let worst = 0;
  let which = '';
  part.children.forEach((m, index) => {
    const rest = others.flatMap((c) => (c === part ? part.children.filter((o) => o !== m) : [c]));
    let near = Infinity;
    const seen = new Set();
    const test = (v) => {
      const key = v.toArray().map((c) => c.toFixed(3)).join();
      if (near < 0.004 || seen.has(key)) return;
      seen.add(key);
      for (const r of rest) if (near >= 0.004) near = Math.min(near, distanceTo(r, v, 0.03));
    };
    vertices(m, test);
    // Pieces may run through each other without a corner nearby, so walk along the edges too.
    const pts = [];
    if (near >= 0.004) vertices(m, (v) => pts.push(v.clone()));
    const ix = m.geometry.index;
    for (let i = 0; near >= 0.004 && ix && i < ix.count; i++) {
      const [p, q] = [pts[ix.getX(i)], pts[ix.getX(i % 3 === 2 ? i - 2 : i + 1)]];
      const n = Math.ceil(p.distanceTo(q) / 0.006);
      for (let k = 1; k < n; k++) test(p.clone().lerp(q, k / n));
    }
    if (near > worst) { worst = near; which = `${m.userData.material} #${index}`; }
  });
  report(worst <= 0.012, `${label}: jarak bagian terjauh ke sekitarnya ${(worst * 1000).toFixed(1)} mm (${which})`);
}

// Whole car with everything on it, against the limits of this car.
function checkSize(model, d, label) {
  const { limits: L, surface } = model;
  const box = new THREE.Box3();
  for (const c of model.root.children) if (!['wheels', 'mirrors'].includes(c.name)) box.expandByObject(c, true);
  const e = 1e-3;
  const over = [
    [box.max.x - surface.hl, L.maxExtraFront, 'depan'], [-box.min.x - surface.hl, L.maxExtraRear, 'belakang'],
    [Math.max(box.max.z, -box.min.z) - d.width / 2, L.maxExtraSide, 'samping'],
  ];
  const bad = over.filter(([v, max]) => v > max + e).map(([v, , n]) => `${n} ${(v * 100).toFixed(1)} cm`);
  if (box.min.y < L.minGroundClearance - e) bad.push(`clearance ${(box.min.y * 100).toFixed(1)} cm`);
  report(!bad.length, `${label}: tambahan ${over.map(([v, , n]) => `${n} ${(Math.max(0, v) * 100).toFixed(1)}`).join(', ')} cm, clearance ${(box.min.y * 100).toFixed(1)} cm${bad.length ? ` -> lewat batas: ${bad.join(', ')}` : ''}`);
}

// Families can be mixed freely, so neighbours must stay out of each other's zone. Every mix
// carries all accessories that fit.
const PARTS = 4;
const MIXES = [
  ['bilah-a', 'warisan-a', 'lintasan-b'], ['warisan-b', 'bilah-b', 'jalan-b'],
  ['lintasan-b', 'bilah-a', 'warisan-b'], ['jalan-b', 'lintasan-b', 'bilah-a'],
  ['standard', 'lintasan-a', 'jalan-b'], ['bilah-b', 'jalan-b', 'warisan-a'],
  ['warisan-a', 'jalan-a', 'lintasan-b'], ['lintasan-a', 'warisan-a', 'standard'],
];
function checkMixes(model, car, mixes) {
  const d = car.dimensions;
  for (const mix of mixes) {
    SLOTS.forEach((slot, i) => model.setPart(slot, mix[i]));
    for (const id of Object.keys(accessories)) model.setAccessory(id, true);
    model.root.updateMatrixWorld(true);
    const [front, skirt, rear] = SLOTS.map((slot) => new THREE.Box3().setFromObject(model.mounted[slot], true));
    const between = Math.min(front.min.x - skirt.max.x, skirt.min.x - rear.max.x);
    report(between > 0, `${mix.join(' + ')}: jarak antar part ${(between * 100).toFixed(1)} cm`);
    checkSolid(model, mix.join(' + '));
    if (car.overfender) checkOverfender(model, car, mix.join(' + '));
    checkSize(model, d, mix.join(' + '));
    checkWheels(model, d, mix.join(' + '));
    checkFlicker(model, mix.join(' + '));
  }
  for (const id of Object.keys(accessories)) model.setAccessory(id, false);
}

// Every accessory on every kit: inside the limits, out of the wheels, and touching the car.
function checkAccessories(model, d) {
  const { limits: L, surface } = model;
  for (const id of Object.keys(accessories)) {
    const { slot } = accessories[id];
    const problems = [];
    const refused = new Map();
    let worst = 0;
    let n = 0;
    for (const kit of slot ? Object.keys(kits) : ['standard']) {
      if (slot) model.setPart(slot, kit);
      const why = model.whyNot(id);
      if (why) {
        refused.set(why, [...(refused.get(why) ?? []), kit]);
        if (model.setAccessory(id, true) || model.fitted[id]) problems.push(`${kit}: terpasang padahal ditolak`);
        model.setAccessory(id, false);
        continue;
      }
      const part = model.setAccessory(id, true);
      model.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(part, true);
      n = Math.max(n, triangles(part));
      const e = 1e-3;
      if (box.max.x > surface.hl + L.maxExtraFront + e) problems.push(`${kit}: terlalu maju`);
      if (-box.min.x > surface.hl + L.maxExtraRear + e) problems.push(`${kit}: terlalu mundur ${((-box.min.x - surface.hl) * 100).toFixed(1)} cm`);
      if (Math.max(box.max.z, -box.min.z) > d.width / 2 + L.maxExtraSide + e) problems.push(`${kit}: terlalu lebar`);
      if (box.min.y < L.minGroundClearance - e) problems.push(`${kit}: clearance ${(box.min.y * 100).toFixed(1)} cm`);
      let inWheel = 0;
      let bad = 0;
      vertices(part, (v) => {
        if (!Number.isFinite(v.x + v.y + v.z)) bad++;
        for (const ax of [surface.axle, -surface.axle]) {
          if (Math.hypot(v.x - ax, v.y - d.wheelRadius) < d.wheelRadius + 0.02 && Math.abs(v.z) > d.width / 2 - d.wheelWidth - 0.022) inWheel++;
        }
      });
      if (bad) problems.push(`${kit}: ${bad} titik rusak`);
      if (inWheel) problems.push(`${kit}: ${inWheel} titik di ruang roda`);
      if (id === 'fender-vent') {
        // Plain fender must stay visible between the vent and the door shut line.
        const sk = model.anchors.side_skirt;
        const [low, high] = [sk.seam(sk.end), surface.topAt(surface.sAtX(sk.end))];
        let gap = Infinity;
        vertices(part, (v) => { gap = Math.min(gap, v.x - frontDoorX(surface, (v.y - low) / (high - low))); });
        if (gap < 0.04) problems.push(`${kit}: hanya ${(gap * 100).toFixed(1)} cm dari garis pintu`);
      }
      // Loose parts: every connected piece on each side must come close to the car itself.
      const rest = model.root.children.filter((c) => c !== part && c.name !== 'wheels');
      for (const m of part.children) {
        let near = Infinity;
        const seen = new Set();
        vertices(m, (v) => {
          const key = v.toArray().map((c) => c.toFixed(3)).join();
          if (near < 0.004 || seen.has(key)) return;
          seen.add(key);
          for (const r of rest) near = Math.min(near, distanceTo(r, v, 0.03));
        });
        // Louvers rest on the frame of the same accessory.
        worst = Math.max(worst, near);
        if (near > 0.012) problems.push(`${kit}: bagian melayang ${(near * 1000).toFixed(0)} mm`);
      }
      model.setAccessory(id, false);
    }
    if (n > L.maxTrianglesPerPart) problems.push(`${n} segitiga`);
    const no = [...refused].map(([why, list]) => `; "${why}" di ${list.join(', ')}`).join('');
    report(!problems.length, `aksesori ${id}: ${n} segitiga, jarak ke bodi maks ${(worst * 1000).toFixed(1)} mm${no}${problems.length ? ' -> ' + [...new Set(problems)].join(', ') : ''}`);
  }
}

// Nothing may lie over the factory overfender: look straight at it all along both legs.
function checkOverfender(model, car, label) {
  const ray = new THREE.Raycaster();
  const { surface } = model;
  const solids = model.root.children.filter((c) => c.name !== 'wheels');
  const hidden = [];
  model.root.updateMatrixWorld(true);
  let n = 0;
  for (const end of [1, -1]) for (const side of [1, -1]) for (let i = 0; i <= 48; i++) {
    const t = lerp(-0.45, Math.PI + 0.45, i / 48); // past both ends, along the straight legs
    for (const q of [0.2, 0.8]) {
      const r = surface.archR + car.overfender.width * q;
      const leg = t < 0 ? 1 : t > Math.PI ? -1 : 0;
      const x = end * surface.axle + (leg ? leg * r : Math.cos(t) * r);
      const y = car.dimensions.wheelRadius + (leg ? -surface.archR * (t < 0 ? -t : t - Math.PI) : Math.sin(t) * r);
      if (y < surface.base + 0.004) continue;
      const s = side * surface.sAtX(x);
      const from = new THREE.Vector3(...surface.side.point(s, y, 0.2));
      const to = new THREE.Vector3(...surface.side.point(s, y, -0.02));
      ray.set(from, to.sub(from).normalize());
      n++;
      if (ray.intersectObjects(solids, true)[0]?.object.name !== 'overfender') hidden.push(`${x.toFixed(2)},${y.toFixed(2)}`);
    }
  }
  report(!hidden.length, `${label}: overfender tertutup di ${hidden.length} dari ${n} titik${hidden.length ? ` (contoh ${hidden.slice(0, 3).join(' ')})` : ''}`);
}

// The three WARISAN grooves must sit at the same heights on all three parts. Measured as the
// eye sees them: scan each part from bottom to top and note where a groove floor is hit first.
function checkBelt(model) {
  const ray = new THREE.Raycaster();
  for (const kit of ['warisan-a', 'warisan-b']) {
    const rows = SLOTS.map((slot) => {
      model.setPart(slot, kit);
      const part = model.mounted[slot];
      part.updateMatrixWorld(true);
      const a = model.anchors[slot];
      const chart = (a.charts ?? [a.chart])[0];
      // Near the wheel, away from mouth, duct and exhaust.
      const u = slot === 'side_skirt' ? a.end * 0.6 : a.edgeEnd * 0.85;
      const edges = [];
      let inside = false;
      for (let y = a.belt.heights[0] - 0.03; y < a.belt.heights[2] + 0.03; y += 0.0005) {
        const from = new THREE.Vector3(...chart.point(u, y, 0.15));
        const to = new THREE.Vector3(...chart.point(u, y, -0.15));
        to.y = from.y; // level line of sight
        ray.set(from, to.sub(from).normalize());
        const now = ray.intersectObject(part, true)[0]?.object.name === 'belt';
        if (now !== inside) edges.push(from.y * 1000);
        inside = now;
      }
      return edges;
    });
    const off = Math.max(...rows.flatMap((r) => r.map((y, i) => Math.abs(y - rows[0][i]))));
    report(rows.every((r) => r.length === 6) && off <= 2, `${kit}: tiga alur sejajar di tiga part, selisih maks ${off.toFixed(1)} mm (tepi depan ${rows[0].map((y) => y.toFixed(0)).join(' ')})`);
  }
}

if (only === 'garasi') checkGarage(cars, kitsFor, { report, triangles, vertices });

audit.enabled = true;
for (const car of selected) {
  const model = createCar(car);
  const { limits: L, surface, anchors } = model;
  const d = car.dimensions;
  const hw = d.width / 2 - (car.overfender?.thickness ?? 0); // half width of the painted body
  console.log(`\n${car.id}${onlyFamily ? ` + ${onlyFamily}` : ''}`);
  const nan = [];
  model.root.updateMatrixWorld(true);
  vertices(model.root, (v) => { if (!Number.isFinite(v.x + v.y + v.z)) nan.push(v); });
  report(!nan.length, 'semua titik valid');
  console.log(`        total mobil ${triangles(model.root)} segitiga`);

  if (onlyFamily === 'aksesori') checkAccessories(model, d);
  if (onlyFamily === 'alur') checkBelt(model);
  // "campuran" runs every mix; campuran-0, campuran-1, ... a quarter of them each.
  if (onlyFamily?.startsWith('campuran')) {
    const part = onlyFamily.split('-')[1];
    checkMixes(model, car, MIXES.filter((_, i) => part === undefined || i % PARTS === Number(part)));
  }
  for (const family of kitsFor(car).filter((f) => !onlyFamily || f === onlyFamily)) {
    for (const slot of SLOTS) {
      model.setPart(slot, family);
      const part = model.mounted[slot];
      part.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(part, true);
      const problems = [];
      const n = triangles(part);
      if (n > L.maxTrianglesPerPart) problems.push(`${n} segitiga`);
      const e = 1e-3;
      if (box.max.x > surface.hl + L.maxExtraFront + e) problems.push('terlalu maju');
      if (-box.min.x > surface.hl + L.maxExtraRear + e) problems.push('terlalu mundur');
      if (Math.max(box.max.z, -box.min.z) > d.width / 2 + L.maxExtraSide + e) problems.push('terlalu lebar');
      if (box.min.y < L.minGroundClearance - e) problems.push(`clearance ${(box.min.y * 100).toFixed(1)} cm`);

      let ramp = 90;
      let inWheel = 0;
      const dir = slot === 'rear_bumper' ? -1 : 1;
      vertices(part, (v) => {
        const reach = v.x * dir - surface.axle;
        if (slot !== 'side_skirt' && reach > 0) ramp = Math.min(ramp, rampAngle(reach, v.y, d.wheelRadius));
        for (const ax of [surface.axle, -surface.axle]) {
          const inner = hw - d.wheelWidth - 0.022;
          if (Math.hypot(v.x - ax, v.y - d.wheelRadius) < d.wheelRadius + 0.02 && Math.abs(v.z) > inner) inWheel++;
        }
      });
      if (slot === 'front_bumper' && ramp < L.minApproachAngle) problems.push(`sudut datang ${ramp.toFixed(1)}`);
      if (inWheel) problems.push(`${inWheel} titik masuk ruang roda`);

      // Shut line: both sides must sit within a few millimetres of the nominal seam.
      let gap = 0;
      const a = anchors[slot];
      const body = model.root.getObjectByName('body');
      const span = slot === 'side_skirt' ? a.end : a.seamEnd;
      for (const chart of a.charts ?? [a.chart]) {
        for (let i = 0; i <= 40; i++) {
          const u = span * (i / 20 - 1) * 0.995;
          const p = new THREE.Vector3(...chart.point(u, a.seam(u), 0));
          gap = Math.max(gap, distanceTo(part, p) + distanceTo(body, p));
        }
      }
      if (gap > 0.009) problems.push(`celah ${(gap * 1000).toFixed(1)} mm`);

      const extra = slot === 'front_bumper' ? `, sudut datang ${ramp.toFixed(1)}` : slot === 'rear_bumper' ? `, sudut pergi ${ramp.toFixed(1)}` : '';
      report(!problems.length, `${family}/${slot}: ${n} segitiga, clearance ${(box.min.y * 100).toFixed(1)} cm, celah maks ${(gap * 1000).toFixed(1)} mm${extra}${problems.length ? ' -> ' + problems.join(', ') : ''}`);
    }

    checkSolid(model, family);
    if (car.overfender) checkOverfender(model, car, family);
    checkWheels(model, d, family);
    checkFlicker(model, family);
    for (const slot of SLOTS) checkLoose(model, model.mounted[slot], `${family}/${slot}`);
  }
  // A part swapped in while wireframe is on must also be wireframe, and the old one freed.
  const old = model.mounted.front_bumper;
  let freed = 0;
  let meshes = 0;
  old.traverse((o) => { if (o.isMesh) { meshes++; o.geometry.addEventListener('dispose', () => freed++); } });
  model.setMode('wire');
  model.setPart('front_bumper', old.userData.kit === 'standard' ? 'jalan-a' : 'standard');
  let solid = 0;
  model.root.traverse((o) => { if (o.isMesh && !o.material.wireframe) solid++; });
  report(!solid && freed === meshes && !old.parent, `ganti part saat wireframe: ${solid} mesh salah mode, ${freed}/${meshes} geometri lama dibebaskan`);

  report(audit.worst < 1e-7, `luas panel utuh (selisih terbesar ${audit.worst.toExponential(1)})`);
  model.dispose();
}
// Let the process end by itself: a forced exit can crash on Windows while output is pending.
process.exitCode = failed ? 1 : 0;
