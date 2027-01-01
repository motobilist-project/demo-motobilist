import { lerp } from '../geometry/curve.js';
import { panel } from '../geometry/panel.js';
import { rounded } from '../geometry/shape.js';
import { RIM } from '../kits/anchors.js';
import { mesh } from '../viewport/materials.js';
import { band } from './paths.js';

// Lamps. Every style is drawn on the +Z side between the bumper seam (0) and the shoulder
// (1); which one a car uses is set in cars.json. `a` = distance around the bumper from the
// centre, the same coordinate the bumper anchors use.

const frontAt = (surface, fb) => ({
  at: (a, f) => [a, lerp(fb.seam(a), surface.topAt(a), f)],
  z: (f) => fb.aAtZ((f * fb.dimensions.width) / 2),
  back: (x) => fb.aAtX(surface.hl - x), // x metres behind the nose
});
const rearAt = (surface, rb) => ({
  at: (a, f) => [surface.S - a, lerp(rb.seam(a), surface.topAt(surface.S - a), f)],
  z: (f) => rb.aAtZ((f * rb.dimensions.width) / 2),
  back: (x) => rb.aAtX(-surface.hl + x),
});

// Strip from a0 to a1 between two relative heights, in (s, y).
const ribbon = ({ at }, a0, a1, f0, f1, n = 10) => [
  ...Array.from({ length: n + 1 }, (_, i) => at(lerp(a0, a1, i / n), f0)),
  ...Array.from({ length: n + 1 }, (_, i) => at(lerp(a1, a0, i / n), f1)),
];

// Each style: outline of the opening, and the lit shapes inside it.
const HEAD = {
  // Long blade that sweeps back into the fender.
  blade: {
    outline(surface, fb) {
      const { at, z, back } = frontAt(surface, fb);
      const end = back(0.47);
      const mid = lerp(z(0.72), end, 0.5);
      return [at(z(0.4), 0.5), at(z(0.56), 0.2), at(z(0.72), 0.14), at(mid, 0.22), at(end, 0.8),
        at(mid, 0.86), at(z(0.72), 0.84), at(z(0.5), 0.8)];
    },
    // One light blade along the lower edge and two projector modules.
    lit(surface, fb) {
      const fy = (f) => (s) => lerp(fb.seam(s), surface.topAt(s), f);
      const hw = fb.dimensions.width / 2;
      const h0 = fb.aAtZ(0.54 * hw);
      const h1 = fb.aAtX(surface.hl - 0.36);
      return [
        { loop: band(h0, h1, (s, t) => fy(0.27 + 0.16 * t * t)(s), (s, t) => fy(0.39 + 0.16 * t * t)(s)), out: -0.012, rim: 0.014, material: 'light' },
        ...[0.6, 0.73].map((f) => {
          const s = fb.aAtZ(f * hw);
          return { loop: band(s, s + 0.085, fy(0.5), fy(0.74), 3), out: -0.014, rim: 0.012, material: 'rim' };
        }),
      ];
    },
  },
  // Compact rounded block with a light line on top and one square module.
  block: {
    outline(surface, fb) {
      const k = frontAt(surface, fb);
      const end = k.back(0.33);
      return rounded([k.at(k.z(0.55), 0.3), k.at(k.z(0.78), 0.16), k.at(lerp(k.z(0.78), end, 0.6), 0.24), k.at(end, 0.52), k.at(lerp(k.z(0.78), end, 0.8), 0.9), k.at(k.z(0.78), 0.9), k.at(k.z(0.52), 0.84)], 0.03, 4);
    },
    lit(surface, fb) {
      const k = frontAt(surface, fb);
      const a = k.z(0.64);
      const b = k.z(0.8);
      return [
        { loop: ribbon(k, k.z(0.56), k.back(0.24), 0.7, 0.8), out: -0.012, rim: 0.014, material: 'light' },
        { loop: rounded(ribbon(k, a, a + 0.085, 0.32, 0.6, 2), 0.008, 2), out: -0.014, rim: 0.012, material: 'rim' },
        { loop: rounded(ribbon(k, b, b + 0.085, 0.3, 0.6, 2), 0.008, 2), out: -0.014, rim: 0.012, material: 'rim' },
      ];
    },
  },
  // Flat slot across the corner, for a tall and upright front.
  slim: {
    outline(surface, fb) {
      const k = frontAt(surface, fb);
      const end = k.back(0.3);
      return [k.at(k.z(0.55), 0.42), k.at(k.z(0.84), 0.36), k.at(end, 0.5), k.at(end, 0.84), k.at(k.z(0.84), 0.84), k.at(k.z(0.55), 0.84)];
    },
    lit(surface, fb) {
      const k = frontAt(surface, fb);
      return [
        { loop: ribbon(k, k.z(0.57), k.back(0.27), 0.7, 0.78), out: -0.012, rim: 0.014, material: 'light' },
        ...[0.6, 0.71, 0.82].map((f) => ({ loop: ribbon(k, k.z(f), k.z(f) + 0.07, 0.46, 0.62, 2), out: -0.014, rim: 0.012, material: 'rim' })),
      ];
    },
  },
};

const TAIL = {
  // Wide bar with a short return at the outer end.
  bar: {
    outline(surface, rb) {
      const { at, z, back } = rearAt(surface, rb);
      const end = back(0.3);
      const mid = lerp(z(0.8), end, 0.45);
      return [at(z(0.36), 0.56), at(z(0.42), 0.4), at(z(0.8), 0.38), at(mid, 0.42), at(end, 0.66),
        at(mid, 0.8), at(z(0.8), 0.82), at(z(0.36), 0.8)];
    },
    lit(surface, rb) {
      const ry = (f) => (s) => lerp(rb.seam(surface.S - s), surface.topAt(s), f);
      const hw = rb.dimensions.width / 2;
      const s = (a) => surface.S - a;
      return [
        { loop: band(s(rb.aAtZ(0.39 * hw)), s(rb.aAtX(-surface.hl + 0.2)), ry(0.64), ry(0.72), 12), out: -0.012, rim: 0.014, material: 'light' },
        { loop: band(s(rb.aAtZ(0.62 * hw)), s(rb.aAtX(-surface.hl + 0.14)), ry(0.47), ry(0.53), 8), out: -0.014, rim: 0.012, material: 'rim' },
      ];
    },
  },
  // Upright block on the corner.
  column: {
    outline(surface, rb) {
      const k = rearAt(surface, rb);
      const end = k.back(0.26);
      return rounded([k.at(k.z(0.76), 0.16), k.at(lerp(k.z(0.76), end, 0.55), 0.14), k.at(end, 0.4), k.at(end, 0.86), k.at(lerp(k.z(0.76), end, 0.55), 0.9), k.at(k.z(0.68), 0.9), k.at(k.z(0.7), 0.5)], 0.03, 4);
    },
    lit(surface, rb) {
      const k = rearAt(surface, rb);
      const a = k.z(0.8);
      return [
        // Two upright bars, the bright one on the inside.
        { loop: ribbon(k, a, a + 0.036, 0.26, 0.8, 2), out: -0.012, rim: 0.014, material: 'light' },
        { loop: ribbon(k, a + 0.066, a + 0.09, 0.34, 0.8, 2), out: -0.014, rim: 0.012, material: 'rim' },
      ];
    },
  },
  // Horizontal arm that turns down at the corner.
  hook: {
    outline(surface, rb) {
      const k = rearAt(surface, rb);
      const end = k.back(0.2);
      return [k.at(k.z(0.42), 0.62), k.at(k.z(0.74), 0.6), k.at(k.z(0.8), 0.2), k.at(lerp(k.z(0.8), end, 0.5), 0.2), k.at(end, 0.5), k.at(end, 0.84), k.at(k.z(0.84), 0.86), k.at(k.z(0.42), 0.82)];
    },
    lit(surface, rb) {
      const k = rearAt(surface, rb);
      const a = k.z(0.835);
      return [
        { loop: ribbon(k, k.z(0.44), k.back(0.15), 0.69, 0.76, 12), out: -0.012, rim: 0.014, material: 'light' },
        { loop: ribbon(k, a, a + 0.03, 0.27, 0.62, 2), out: -0.012, rim: 0.014, material: 'light' },
      ];
    },
  },
};

export const headlamp = (surface, fb, style = 'blade') => HEAD[style].outline(surface, fb);
export const taillamp = (surface, rb, style = 'bar') => TAIL[style].outline(surface, rb);

export function lamps(surface, anchors, style, side) {
  const { front_bumper: fb, rear_bumper: rb } = anchors;
  const q = ([s, y]) => [side * s, y];
  const { wall } = surface;
  const grid = [0.07, 0.05];
  const pocket = (shape) => mesh(panel(wall, shape.map(q), { out: -RIM + 0.002, grid }), 'lens');
  const shine = ({ loop, out, rim, material }) => mesh(panel(wall, loop.map(q), { out, rim, grid }), material);
  return [
    pocket(headlamp(surface, fb, style.headlamp)), pocket(taillamp(surface, rb, style.taillamp)),
    ...HEAD[style.headlamp ?? 'blade'].lit(surface, fb).map(shine),
    ...TAIL[style.taillamp ?? 'bar'].lit(surface, rb).map(shine),
  ];
}
