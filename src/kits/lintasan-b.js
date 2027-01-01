import { clamp, lerp, smoothstep } from '../geometry/curve.js';
import { panel, sweep } from '../geometry/panel.js';
import { mesh } from '../viewport/materials.js';
import { GAP, RIM } from './anchors.js';
import { bar, bumperPoint, facing, fin, grille, group, mirrored, recess, symmetric, trayOut, undertray, withMounts } from './tools.js';

// LINTASAN B: broken lines and hard corners. One wide opening cut by crossing blades,
// dark plates with upright ends, a sharp shelf across the rear.

// Flat dark plate along a bumper edge. `fence(t)` = height of its upright outer wall.
function plate(anchor, a0, a1, y, ends, sides, fence, steps) {
  const { chart } = anchor;
  const top = y + 0.014 * anchor.scale;
  const section = (a, t) => {
    const out = chart.reach(a, y, ends, sides);
    const h = fence(t);
    const wall = h > 0.001 ? chart.reach(a, top + h, ends, sides) - 0.004 : out;
    return [[-0.05, y], [out - 0.004, y], [out, y + 0.005], [wall, top + h], [wall - 0.012, top + h], [out - 0.013, top], [-0.05, top]];
  };
  return { top, mesh: mesh(sweep(chart, a0, a1, section, { steps }), 'trim') };
}

// Upright end: a ramp up to full height near the wheel arch.
const fenceAt = (height, from, to) => (t) => height * clamp((t - from) / (to - from), 0, 1);

// Straight painted blade between two points seen from ahead, [z, y].
const blade = (anchor, [z0, y0], [z1, y1], w0, w1, out) =>
  mesh(panel(anchor.chart, facing(anchor, [[z0, y0 - w0], [z1, y1 - w1], [z1, y1 + w1], [z0, y0 + w0]]), { out, rim: 0.03, grid: [0.07, 0.05] }), 'paint');

function frontBumper(anchor) {
  const { chart, edgeEnd, freeEnd, limits, scale: u } = anchor;
  const hw = anchor.width / 2;
  const base = anchor.bottom(0);
  const seam = anchor.seam(0);
  const Y = (f) => lerp(base, seam, f);
  const ends = limits.maxExtraFront - 0.003;
  const sides = Math.min(0.022 * u, limits.maxExtraSide - 0.004);
  const y = Math.max(base - 0.03 * u, anchor.lowest(ends));
  const end = fenceAt(0.075 * u, 0.93, 0.965);
  const splitter = plate(anchor, -edgeEnd, edgeEnd, y, ends, sides, (t) => end(0.5 + (Math.abs(t - 0.5) * edgeEnd) / freeEnd), 88);

  const half = [[0.34, 0.86], [0.46, 0.68], [0.79, 0.8], [0.86, 0.46], [0.77, 0.1]].map(([z, f]) => [z * hw, Y(f)]);
  const mouth = facing(anchor, symmetric(half));
  const skin = panel(chart, anchor.outline(() => splitter.top - 0.002), { holes: [mouth], grid: [0.06, 0.04], rim: RIM, holeRim: 0.051 });
  const at = (k, z, f) => [k * z * hw, Y(f)];
  const blades = [-1, 1].flatMap((k) => [
    blade(anchor, at(k, 0.855, 0.63), at(k, 0.36, 0.04), 0.014 * u, 0.036 * u, -0.002),
    blade(anchor, at(k, 0.43, 0.76), at(k, 0.84, 0.17), 0.026 * u, 0.014 * u, -0.02),
  ]);
  return withMounts(
    group('lintasan-b-front', mesh(skin, 'paint'), grille(chart, mouth, 0.05), blades, splitter.mesh),
    { canard: { from: 0.88 } },
  );
}

function sideSkirt(anchor) {
  const { end, freeEnd, limits, scale: u } = anchor;
  const sides = Math.min(0.026 * u, limits.maxExtraSide - 0.004);
  const y = Math.max(anchor.bottom(0) - 0.045 * u, anchor.lowest());
  const top = y + 0.014 * u;
  const H = 0.085 * u;
  return group('lintasan-b-skirt', anchor.charts.flatMap((chart) => {
    // The painted edge breaks twice: a deep foot at either end, and between them a long dark
    // window crossed by two blades, like the mouth of the front bumper.
    const knee = -freeEnd + 0.3;
    const slope = 0.09 * u; // length of each break
    const w0 = knee + 0.2;
    const w1 = freeEnd - 0.2;
    const open = (x) => clamp(Math.min(x - w0, w1 - x) / slope, 0, 1);
    const mid = (x) => lerp(top, anchor.seam(x), lerp(0.08, 0.72, open(x)));
    // A pair of steps close together keeps each corner crisp.
    const marks = [w0, w0 + slope, w1 - slope, w1].flatMap((x) => [x - 0.002, x + 0.002]);
    const wall = sweep(chart, -end, end, (x) => {
      const seam = anchor.seam(x) - GAP;
      return [[0, seam], [0.014 * u * anchor.calm(x, mid(x)), mid(x) + 0.014 * u], [0.006, mid(x)], [-0.035, mid(x)], [-RIM, seam]];
    }, { steps: 20, marks });
    const wedge = sweep(chart, -end, end, (x) => [[-0.014, mid(x) + 0.002], [-0.01, top - 0.002], [-0.045, top - 0.002], [-0.04, mid(x) + 0.002]], { steps: 20, marks });
    // Crossing blades near the front: a long flat one and a short steep one, both tapered.
    // They slip behind the painted edge above and into the plate below.
    const strut = (t0, t1, n0, n1, out) => {
      const [low, high] = [lerp(w0, w1, t0), lerp(w0, w1, t1)];
      const [y0, y1] = [top - 0.006, mid(high) + 0.006];
      return mesh(panel(chart, [[low - n0, y0], [low + n0, y0], [high + n1, y1], [high - n1, y1]], { out, rim: 0.02, grid: [0.06, 0.05] }), 'paint');
    };
    const blades = [strut(0.3, 0.86, 0.022, 0.07, 0.002), strut(0.84, 0.56, 0.05, 0.02, -0.004)];
    // Dark plate whose rear end folds up in front of the wheel.
    const fence = (x) => H * clamp((knee - x) / 0.1, 0, 1);
    const blade = sweep(chart, -end, end, (x, t) => {
      const out = lerp(chart.reach(x, y, sides), 0.014, smoothstep(0.6, 1, t));
      const h = fence(x);
      const w = lerp(out, chart.reach(x, top + h, sides) - 0.003, h / H);
      return [[-0.05, y], [out - 0.004, y], [out, y + 0.005], [w, top + h], [w - 0.014, top + h], [lerp(out - 0.014, -0.012, h / H), top + h * 0.9], [-0.05, top]];
    }, { steps: 64 });
    return [mesh(wall, 'paint'), mesh(wedge, 'trim'), ...blades, mesh(blade, 'trim')];
  }));
}

function rearBumper(anchor) {
  const { chart, edgeEnd, freeEnd, limits, scale: u } = anchor;
  const P = bumperPoint(anchor);
  const inner = P(0.55, 0)[0];
  const outer = P(0.64, 0)[0];
  const notch = (a) => clamp((outer - Math.abs(a)) / (outer - inner), 0, 1);
  const y = Math.max(anchor.bottom(edgeEnd) - 0.03 * u, anchor.lowest(0));
  const sides = Math.min(0.02 * u, limits.maxExtraSide - 0.004);
  const start = outer - 0.02;
  const end = fenceAt(0.07 * u, 0.72, 0.84);
  const fence = (t) => end((t * (edgeEnd - start)) / (freeEnd - start));
  const corners = [-1, 1].map((k) => plate(anchor, k * start, k * edgeEnd, y, -0.005, sides, fence, 32));
  const edge = (a) => lerp(corners[0].top - 0.002, lerp(anchor.bottom(a), anchor.seam(a), 0.36), notch(a));

  const slot = symmetric([P(0.5, 0.6), P(0.46, 0.43)]);
  const vent = [P(0.72, 0.56), P(0.88, 0.72), P(0.9, 0.32), P(0.855, 0.2)];
  const vents = [vent, mirrored(vent)];
  const skin = panel(chart, anchor.outline(edge, [inner, outer]), {
    holes: [slot, ...vents], grid: [0.06, 0.04], holeRim: 0.02, rim: (a, v) => (Math.abs(a) < outer && v < edge(a) + 0.01 ? 0.08 : RIM),
  });
  const height = (f) => (a) => lerp(anchor.bottom(a), anchor.seam(a), f);
  // Slats run past both sides of the vent, behind the painted skin.
  const slats = [-1, 1].flatMap((k) => [0.33, 0.44, 0.55].map((f) => bar(chart, P(k * (lerp(0.855, 0.72, clamp((f - 0.2) / 0.36, 0, 1)) - 0.012), f)[0], P(k * 0.908, f)[0],
    height(f), 0.012 * u, { out: -0.008, depth: 0.02, material: 'paint', n: 4 })));

  // Sharp shelf: flat on top, undercut below, pointed at both ends.
  const tip = P(0.8, 0)[0];
  const shelf = sweep(chart, -tip, tip, (a) => {
    const t = Math.abs(a) / tip;
    const k = Math.min(1, (1 - t) / 0.3);
    const v = height(lerp(0.76, 0.66, t))(a);
    const d = lerp(0.002, Math.min(0.04, chart.reach(a, v, limits.maxExtraRear - 0.012, limits.maxExtraSide - 0.01)), k);
    return [[-0.012, v + lerp(0.006, 0.05 * u, k)], [d, v], [d - 0.003 * k, v - 0.01 * k - 0.001], [-0.012, v - lerp(0.006, 0.034 * u, k)]];
  }, { steps: 60 });

  const tray = [0.06, 0.02];
  const fins = [-0.32, -0.16, 0, 0.16, 0.32].map((z) => fin(anchor, P(z || 1e-6, 0)[0], edge, trayOut(anchor, outer, edge, ...tray), 0.055 * u, 0.014 * u));
  return withMounts(
    group('lintasan-b-rear', mesh(skin, 'paint'), mesh(shelf, 'paint'), grille(chart, slot, 0.019), vents.map((v) => recess(chart, v, 0.05)), slats,
      corners.map((c) => c.mesh), undertray(anchor, outer, edge, ...tray), fins),
    { exhaust: { z: 0.432, f: 0.18, out: 0.04 } },
  );
}

export const lintasanB = { front_bumper: frontBumper, side_skirt: sideSkirt, rear_bumper: rearBumper };
