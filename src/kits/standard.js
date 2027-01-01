import { gauss, lerp, smoothstep } from '../geometry/curve.js';
import { panel, sweep } from '../geometry/panel.js';
import { grow } from '../geometry/shape.js';
import { mesh } from '../viewport/materials.js';
import { RIM } from './anchors.js';
import { bar, bumperPoint, group, mirrored, recess, rounded, symmetric, undertray } from './tools.js';

// Factory-look parts. Deliberately quiet, so every kit reads as a change. cars.json may
// describe the openings, the dark lower cladding and the rear valance under "factory".

const MOUTH = [{ outline: [[0.5, 0.7], [0.62, 0.22]], bars: [0.34, 0.46, 0.58] }];

// Dark lower band that the painted skin stands on. `share` = part of the slot height.
function cladding(chart, a0, a1, lo, hi, holes = []) {
  const n = 40;
  const at = (i) => lerp(a0, a1, i / n);
  const loop = [...Array.from({ length: n + 1 }, (_, i) => [at(i), lo(at(i))]), ...Array.from({ length: n + 1 }, (_, i) => [at(n - i), hi(at(n - i)) + 0.008])];
  return mesh(panel(chart, loop, { holes, out: -0.005, grid: [0.08, 0.05], rim: RIM, holeRim: 0.02 }), 'trim');
}

function frontBumper(anchor) {
  const { chart } = anchor;
  const P = bumperPoint(anchor);
  const openings = anchor.factory.openings ?? MOUTH;
  const mouths = openings.map((o) => rounded(symmetric(o.outline.map((p) => P(...p))), o.radius ?? 0.035));
  const split = (a) => lerp(anchor.bottom(a), anchor.seam(a), anchor.factory.cladding ?? 0);
  // Openings below the split are cut into the dark band instead of the paint.
  const inBand = mouths.filter((m) => m.every(([a, y]) => y < split(a)));
  const depth = 0.07;
  // Firm chin below the opening.
  const out = (a, y) => 0.008 * (1 - smoothstep(0.06, 0.24, (y - anchor.bottom(a)) / anchor.height));
  const skin = panel(chart, anchor.outline(split), {
    holes: mouths.filter((m) => !inBand.includes(m)), out, grid: [0.06, 0.04], rim: RIM, holeRim: 0.02,
  });
  const shell = mouths.map((m) => recess(chart, grow(m, 0.001), depth, 'trim', 0.018)); // tucked behind the painted edge
  const bars = openings.flatMap(({ outline: [[z1, f1], [z0, f0]], bars: rows = [] }) => rows.map((f) => {
    const w = P(lerp(z0 - 0.005, z1, (f - f0) / (f1 - f0)), f)[0];
    return bar(chart, -w, w, (a) => lerp(anchor.bottom(a), anchor.seam(a), f), 0.01, { out: -0.018, depth: 0.03 });
  }));
  // Thin dark lip, tucked under the painted edge.
  const end = anchor.edgeEnd;
  const lip = sweep(chart, -end, end, (a) => {
    const y = anchor.bottom(a);
    return [[-0.03, y + 0.004], [0.01, y + 0.004], [0.014, y - 0.01], [-0.03, y - 0.012]];
  }, { steps: 48 });
  const lower = anchor.factory.cladding ? cladding(chart, -end, end, anchor.bottom, split, inBand) : [];
  return group('standard-front', mesh(skin, 'paint'), shell, bars, mesh(lip, 'trim'), lower);
}

function rearBumper(anchor) {
  const { chart, edgeEnd } = anchor;
  const P = bumperPoint(anchor);
  const inner = P(0.62, 0)[0];
  const outer = P(0.84, 0)[0];
  // Painted skin stops above a plain dark valance in the middle.
  const { valance = 0.34, cladding: side = 0 } = anchor.factory;
  const edge = (a) => lerp(anchor.bottom(a), anchor.seam(a), lerp(side, valance, 1 - smoothstep(inner, outer, Math.abs(a))));
  const reflector = rounded([P(0.66, 0.56), P(0.86, 0.56), P(0.86, 0.5), P(0.66, 0.5)], 0.008);
  const crease = (a, y) => 0.006 * gauss((y - lerp(anchor.bottom(a), anchor.seam(a), 0.72)) / anchor.height, 0.1);
  const skin = panel(chart, anchor.outline(edge), {
    holes: [reflector, mirrored(reflector)], out: crease, grid: [0.06, 0.04], rim: RIM, holeRim: 0.01,
  });
  return group('standard-rear',
    mesh(skin, 'paint'),
    undertray(anchor, outer, edge, 0.018),
    side ? cladding(chart, -edgeEnd, edgeEnd, anchor.bottom, edge) : [],
    [reflector, mirrored(reflector)].map((c) => recess(chart, c, 0.008, 'lens')));
}

function sideSkirt(anchor) {
  const out = (x, y) => 0.004 * gauss((y - anchor.bottom(x)) / anchor.height - 0.3, 0.22);
  const { skirtCladding: share = 0 } = anchor.factory;
  const split = (x) => lerp(anchor.bottom(x), anchor.seam(x), share);
  return group('standard-skirt', anchor.charts.map((chart) => [
    mesh(panel(chart, anchor.outline(split), { out, grid: [0.08, 0.03], rim: RIM }), 'paint'),
    share ? cladding(chart, -anchor.end, anchor.end, anchor.bottom, split) : [],
  ]));
}

export const standard = { front_bumper: frontBumper, side_skirt: sideSkirt, rear_bumper: rearBumper };
