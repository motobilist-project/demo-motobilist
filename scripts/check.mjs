// Geometry checks for every kit part on every car. Usage: npm run check [-- car-id]
// Each car runs in its own process, at the same time, to keep the whole run short.
// Also runs on made-up extreme cars, so an anchor mistake shows up before new bodies exist.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { audit } from '../src/geometry/panel.js';
import { createCar } from '../src/viewport/car.js';
import { kits, SLOTS } from '../src/kits/index.js';
import { rampAngle } from '../src/kits/limits.js';

const cars = JSON.parse(fs.readFileSync(new URL('../src/data/cars.json', import.meta.url)));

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

const all = [...cars, ...stress];
const only = process.argv[2];
if (!only) {
  const runs = await Promise.all(all.map((car) => new Promise((done) => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), car.id]);
    let text = '';
    child.stdout.on('data', (b) => { text += b; });
    child.stderr.on('data', (b) => { text += b; });
    child.on('close', (code) => done({ text, code }));
  })));
  for (const r of runs) process.stdout.write(r.text);
  const bad = runs.filter((r) => r.code).length;
  console.log(bad ? `\n${bad} mobil punya cek gagal` : '\nSemua cek lolos');
  process.exit(bad ? 1 : 0);
}
const selected = all.filter((c) => c.id === only);
if (!selected.length) {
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
  const c = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.boundingBox ?? o.geometry.computeBoundingBox();
    if (o.geometry.boundingBox.distanceToPoint(point) > max) return;
    const g = o.geometry;
    for (let i = 0; i < g.index.count; i += 3) {
      tri.setFromAttributeAndIndices(g.attributes.position, g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2));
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

audit.enabled = true;
for (const car of selected) {
  const model = createCar(car);
  const { limits: L, surface, anchors } = model;
  const d = car.dimensions;
  console.log(`\n${car.id}`);
  const nan = [];
  model.root.updateMatrixWorld(true);
  vertices(model.root, (v) => { if (!Number.isFinite(v.x + v.y + v.z)) nan.push(v); });
  report(!nan.length, 'semua titik valid');
  console.log(`        total mobil ${triangles(model.root)} segitiga`);

  for (const family of Object.keys(kits)) {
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
          const inner = d.width / 2 - d.wheelWidth - 0.022;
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

    // Nothing may be see-through: shoot rays at the whole perimeter.
    model.root.updateMatrixWorld(true);
    const targets = model.root.children.filter((c) => c.name !== 'wheels');
    const ray = new THREE.Raycaster();
    let open = 0;
    let rays = 0;
    let worst = null;
    for (let i = 0; i < 260; i++) {
      const s = -surface.S + (2 * surface.S * (i + 0.37)) / 260;
      for (let y = surface.base + 0.03; y < surface.topAt(s) + 0.02; y += 0.0217) {
        const from = new THREE.Vector3(...surface.wall.point(s, y, 0.3));
        const to = new THREE.Vector3(...surface.wall.point(s, y, 0));
        ray.set(from, to.sub(from).normalize());
        ray.far = 0.9;
        rays++;
        if (!ray.intersectObjects(targets, true).length) { open++; worst ??= from; if (process.env.DEBUG_RAYS) console.log('ray', s, y, from.toArray()); }
      }
    }
    report(!open, `${family}: ${open} dari ${rays} sinar tembus${worst ? ` (contoh dekat ${worst.toArray().map((v) => v.toFixed(2))})` : ''}`);
  }
  // A part swapped in while wireframe is on must also be wireframe, and the old one freed.
  const old = model.mounted.front_bumper;
  let freed = 0;
  let meshes = 0;
  old.traverse((o) => { if (o.isMesh) { meshes++; o.geometry.addEventListener('dispose', () => freed++); } });
  model.setWireframe(true);
  model.setPart('front_bumper', 'standard');
  let solid = 0;
  model.root.traverse((o) => { if (o.isMesh && !o.material.wireframe) solid++; });
  report(!solid && freed === meshes && !old.parent, `ganti part saat wireframe: ${solid} mesh salah mode, ${freed}/${meshes} geometri lama dibebaskan`);

  report(audit.worst < 1e-7, `luas panel utuh (selisih terbesar ${audit.worst.toExponential(1)})`);
  model.dispose();
}
process.exit(failed ? 1 : 0);
