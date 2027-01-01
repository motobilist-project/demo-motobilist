import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../geometry/curve.js';
import { panel, sweep } from '../geometry/panel.js';
import { rounded } from '../geometry/shape.js';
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

// What a bumper offers to accessories. canard: { from: start as a fraction of half the width,
// base: sculpted offset }. exhaust: { z, f, out } for the open end. A string is the reason
// why the accessory cannot be fitted.
export const withMounts = (part, mounts) => {
  part.userData.mounts = mounts;
  return part;
};
export const HAS_EXHAUST = 'Bumper ini sudah punya knalpot';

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
export const recess = (chart, outline, depth, material = 'trim', start = 0.02, base = () => 0) =>
  mesh(panel(chart, outline, { out: (a, y) => base(a, y) - depth, rim: -Math.max(0, depth - start), grid: [0.1, 0.08] }), material);

// Honeycomb floor of an opening. It closes the painted edge, so give the panel a holeRim of
// at least `depth`: the texture only works on the floor, not on side walls.
export const grille = (chart, outline, depth, base) => recess(chart, outline, depth, 'grille', depth, base);

// Dark lower band that the painted skin stands on, from the edge lo(a) up to just behind hi(a).
// `marks` are positions where either edge has a corner.
export function cladding(chart, a0, a1, lo, hi, { holes = [], base = () => 0, marks = [] } = {}) {
  const n = 40;
  const as = [...Array.from({ length: n + 1 }, (_, i) => lerp(a0, a1, i / n)), ...marks.filter((m) => m > a0 && m < a1)].sort((p, q) => p - q);
  const loop = [...as.map((a) => [a, lo(a)]), ...as.reverse().map((a) => [a, hi(a) + 0.008])];
  return mesh(panel(chart, loop, { holes, out: (a, y) => base(a, y) - 0.005, grid: [0.08, 0.05], rim: RIM, holeRim: 0.02 }), 'trim');
}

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
// sides = 6 gives a hexagon, stretch widens it sideways (oval).
export function exhaust(end, radius, length, dir, { sides = 28, stretch = 1 } = {}) {
  const lathe = (pts, material) => {
    let geo = new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), sides);
    if (sides < 12) {
      // Crisp facets: every triangle gets its own normals.
      geo = geo.toNonIndexed();
      geo.computeVertexNormals();
      geo.setIndex(Array.from({ length: geo.attributes.position.count }, (_, i) => i));
    }
    const m = mesh(geo, material);
    m.rotation.z = -dir * (Math.PI / 2);
    m.scale.z = stretch;
    m.position.set(...end);
    return m;
  };
  const r = radius;
  const wall = 0.008;
  return [
    lathe([[r, -length], [r, -0.004], [r - 0.002, 0], [r - wall, 0], [r - wall - 0.002, -0.006], [r - wall - 0.002, -0.05]], 'rim'),
    lathe([[r - wall - 0.002, -0.05], [0.0005, -0.05]], 'trim'),
  ];
}

// Outline given in metres as seen from straight ahead, [z, y]. Long edges are subdivided so
// they stay straight to the eye after wrapping around the bumper.
export function facing(anchor, loop, step = 0.05) {
  return loop.flatMap(([z0, y0], i) => {
    const [z1, y1] = loop[(i + 1) % loop.length];
    const n = Math.max(1, Math.ceil(Math.hypot(z1 - z0, y1 - y0) / step));
    return Array.from({ length: n }, (_, k) => {
      const z = lerp(z0, z1, k / n);
      return [Math.sign(z) * anchor.aAtZ(Math.abs(z)), lerp(y0, y1, k / n)];
    });
  });
}

// Shared belt: three parallel grooves from a0 to a1, as holes for the panel plus their floors.
// `base` is the sculpted offset of the panel the grooves are cut into.
const BELT_DEPTH = 0.012;
export function belt(anchor, chart, spans, base = () => 0) {
  const { heights, width } = anchor.belt;
  const holes = spans.flatMap(([a0, a1]) => heights.map((y) =>
    rounded([[a0, y - width / 2], [a1, y - width / 2], [a1, y + width / 2], [a0, y + width / 2]], 0.006, 2)));
  const floors = holes.map((h) => mesh(panel(chart, h, { out: (a, y) => base(a, y) - BELT_DEPTH, grid: [0.08, 0.1] }), 'trim', 'belt'));
  return { holes, floors, depth: BELT_DEPTH };
}

// Soft rectangular opening [a0, a1] x [y0, y1] that the belt grooves run into, as one outline.
// left / right = where the grooves end on that side, or null for none.
export function beltOpening(anchor, [a0, a1], [y0, y1], radius, left, right) {
  const { heights, width } = anchor.belt;
  const teeth = (a, end, ys) => (end === null ? [] : ys.flatMap((y) => {
    const s = Math.sign(end - a) * width / 2;
    return [[a, y - s], [end, y - s], [end, y + s], [a, y + s]];
  }));
  const pts = [[a0, y0], [a1, y0], ...teeth(a1, right, heights), [a1, y1], [a0, y1], ...teeth(a0, left, [...heights].reverse())];
  const corner = ([a, y]) => (a === a0 || a === a1) && (y === y0 || y === y1);
  return rounded(pts, pts.map((p) => (corner(p) ? radius : 0)), 5);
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
