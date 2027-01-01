import * as THREE from 'three';
import { lerp } from '../geometry/curve.js';
import { panel } from '../geometry/panel.js';
import { mesh } from '../viewport/materials.js';

export { rounded } from '../geometry/shape.js';

// Drawing helpers shared by all kit generators.

export function group(name, ...children) {
  const g = new THREE.Group();
  g.name = name;
  g.add(...children.flat());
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
