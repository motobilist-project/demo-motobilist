import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../geometry/curve.js';
import { panel, sweep } from '../geometry/panel.js';
import { mesh } from '../viewport/materials.js';
import { RIM } from './anchors.js';

export { rounded } from '../geometry/shape.js';

// Drawing helpers shared by all kit generators.

export function group(name, ...children) {
  const g = new THREE.Group();
  g.name = name;
  g.add(...children.flat(Infinity));
  return g;
}

// Mirror a half outline (positive side, top centre to bottom centre) into a closed one.
export const symmetric = (half) => [...half, ...half.filter((p) => p[0] > 1e-6).reverse().map(([a, y]) => [-a, y])];
export const mirrored = (loop) => loop.map(([a, y]) => [-a, y]).reverse();

// Point inside a bumper slot: z as a fraction of half the car width, f = 0 at the bottom
// edge and 1 at the seam. Keeps drawings independent of the car's size.
export const bumperPoint = (anchor) => (z, f) => {
  const a = Math.sign(z) * anchor.aAtZ((Math.abs(z) * anchor.width) / 2);
  return [a, lerp(anchor.bottom(a), anchor.seam(a), f)];
};

// Inside of an opening: a floor at `depth` and side walls that start at `start`, where the
// folded edge of the painted panel ends.
export const recess = (chart, outline, depth, material = 'trim', start = 0.02) =>
  mesh(panel(chart, outline, { out: -depth, rim: -Math.max(0, depth - start), grid: [0.1, 0.08] }), material);

// Horizontal bar across an opening, as a raised strip on the chart.
export function bar(chart, a0, a1, yFn, thickness, { out = 0, depth = 0.02, material = 'lens', n = 12 } = {}) {
  const lo = [];
  const hi = [];
  for (let i = 0; i <= n; i++) {
    const a = lerp(a0, a1, i / n);
    lo.push([a, yFn(a) - thickness / 2]);
    hi.push([a, yFn(a) + thickness / 2]);
  }
  return mesh(panel(chart, [...lo, ...hi.reverse()], { out, rim: depth, grid: [0.08, 0.1] }), material);
}

// Diffuser fin growing out of the undertray: it follows the tray from top to bottom, ends
// flush with its lower edge, and stands `stand` proud of it at the bottom.
export function fin(anchor, a, edge, tray, stand, thickness, material = 'paint') {
  const lo = anchor.bottom(a) + 0.002;
  const hi = edge(a) - 0.004;
  const front = [1, 0.66, 0.33, 0.12, 0].map((f) => {
    const y = lerp(lo, hi, f);
    return [tray(a, y) + stand * (1 - f) ** 0.8 * (f === 0 ? 0.7 : 1) + 0.002, y];
  });
  const back = [...front].reverse().map(([, y]) => [tray(a, y) - 0.02, y]);
  return mesh(sweep(anchor.chart, a - thickness / 2, a + thickness / 2, [...front, ...back], { steps: 1 }), material);
}

// Straight round bar between two points.
export function rod(p, q, radius, material = 'rim') {
  const a = new THREE.Vector3(...p);
  const b = new THREE.Vector3(...q);
  const m = mesh(new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), 10), material);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
  return m;
}

// Exhaust tip along the X axis, with a dark inside. `end` is the centre of the open end.
export function exhaust(end, radius, length, dir) {
  const g = new THREE.Group();
  const lathe = (pts, material) => {
    const m = mesh(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r * radius, h)), 28), material);
    m.rotation.z = -dir * (Math.PI / 2);
    m.position.set(...end);
    g.add(m);
  };
  lathe([[1, -length], [1, -0.004], [0.96, 0], [0.86, 0], [0.82, -0.006], [0.82, -0.05]], 'rim');
  lathe([[0.82, -0.05], [0.001, -0.05]], 'trim');
  return g;
}

// Trim piece filling the notch under a raised bumper edge (diffuser area).
// edge(a) = height of the painted edge, half = half width along the bumper, depth = how far
// it sits back at the top. `kick` pushes its lower edge outwards, so the dark ramp stays
// visible from above. Use trayOut to line up fins with it.
export const trayOut = (anchor, half, edge, depth, kick) => (a, y) => {
  const t = clamp((edge(a) - y) / Math.max(0.02, edge(0) - anchor.bottom(0)), 0, 1);
  return lerp(-depth, kick, t * (1 - smoothstep(half - 0.16, half - 0.02, Math.abs(a))));
};

export function undertray(anchor, half, edge, depth, kick = -depth) {
  const { bottom } = anchor;
  // Reach past the notch on every side, also where its edge is steep.
  const wide = half + 0.03;
  const top = (a) => Math.max(edge(a), edge(Math.max(0, Math.abs(a) - 0.03))) + 0.012;
  const low = (a) => Math.min(bottom(a) + 0.002, edge(a) - 0.002);
  const n = 32;
  const loop = [];
  for (let i = 0; i <= n; i++) { const a = lerp(-wide, wide, i / n); loop.push([a, low(a)]); }
  for (let i = n; i >= 0; i--) { const a = lerp(-wide, wide, i / n); loop.push([a, top(a)]); }
  return mesh(panel(anchor.chart, loop, { out: trayOut(anchor, half, edge, depth, kick), grid: [0.08, 0.04], rim: RIM }), 'trim');
}
