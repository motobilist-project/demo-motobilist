import * as THREE from 'three';
import { lerp } from '../geometry/curve.js';
import { panel } from '../geometry/panel.js';
import { mesh } from '../viewport/materials.js';

// Drawing helpers shared by all kit generators.

export function group(name, ...children) {
  const g = new THREE.Group();
  g.name = name;
  g.add(...children.flat());
  return g;
}

// Round the corners of a flat outline. radius may be a number or one value per corner.
export function rounded(points, radius, steps = 5) {
  return points.flatMap((p, i) => {
    const a = points[(i + points.length - 1) % points.length];
    const b = points[(i + 1) % points.length];
    const r = Array.isArray(radius) ? radius[i] : radius;
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]);
    const lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ra = Math.min(r, la * 0.48);
    const rb = Math.min(r, lb * 0.48);
    if (r <= 0) return [p];
    const s = [lerp(p[0], a[0], ra / la), lerp(p[1], a[1], ra / la)];
    const e = [lerp(p[0], b[0], rb / lb), lerp(p[1], b[1], rb / lb)];
    return Array.from({ length: steps + 1 }, (_, k) => {
      const t = k / steps;
      const u = 1 - t;
      return [u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]];
    });
  });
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

// Dark floor of an opening.
export const recess = (chart, outline, depth, material = 'trim') =>
  mesh(panel(chart, outline, { out: -depth, grid: [0.1, 0.08] }), material);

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
