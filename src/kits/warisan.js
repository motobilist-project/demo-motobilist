import { clamp, lerp } from '../geometry/curve.js';
import { panel } from '../geometry/panel.js';
import { mesh } from '../viewport/materials.js';
import { RIM } from './anchors.js';
import { bar, belt, beltOpening, cladding, exhaust, group, recess, rounded, HAS_EXHAUST, withMounts } from './tools.js';

// WARISAN: 90s coupe. Three parallel grooves run around the car at one height.
// A keeps the belt whole below the mouth. B runs the belt into soft dark openings, where
// the grooves turn into three blades.

const EDGE = 0.014; // painted edge left between a groove and the wheel arch

// Full, round section: fattest in the middle, tucked in at the top seam and the lower edge.
const bulge = (anchor, low, amount) => (a, y) => {
  const t = clamp((y - low) / (anchor.seam(a) - low), 0, 1);
  return amount * anchor.calm(a, y) * (1 - Math.abs(2 * t - 1) ** 2.6) - 0.012 * (1 - clamp(t / 0.12, 0, 1)) ** 2;
};

function circle(a, y, r, n = 28) {
  return Array.from({ length: n }, (_, i) => [a + Math.cos((i / n) * 2 * Math.PI) * r, y + Math.sin((i / n) * 2 * Math.PI) * r]);
}

// Lower edge low enough to leave paint below the belt.
const lowEdge = (anchor) => Math.max(Math.min(anchor.bottom(anchor.edgeEnd), anchor.belt.heights[0] - anchor.belt.width / 2 - 0.02 * anchor.scale - (anchor.tune.lowerBand ?? 0)), anchor.lowest(0.012));

// Cars with dark factory cladding keep it below the belt, at one height around the car.
const paintEdge = (anchor, low) => (anchor.tune.lowerBand ? anchor.belt.heights[0] - anchor.belt.width / 2 - 0.016 : low);
const lowerBand = (anchor, chart, end, low, base) => (anchor.tune.lowerBand ? cladding(chart, -end, end, () => low, () => paintEdge(anchor, low), { base }) : []);

function fogLamps(anchor, y, base) {
  const a = anchor.aAtZ(0.715 * (anchor.width / 2));
  const r = 0.06 * anchor.scale;
  const rims = [a, -a].map((c) => circle(c, y, r));
  return {
    holes: rims,
    meshes: [a, -a].flatMap((c, i) => [
      recess(anchor.chart, rims[i], 0.045, 'trim', 0.02, base),
      mesh(panel(anchor.chart, circle(c, y, r * 0.72), { out: (u, v) => base(u, v) - 0.026, rim: 0.02, grid: [0.05, 0.05] }), 'rim'),
      mesh(panel(anchor.chart, circle(c, y, r * 0.54), { out: (u, v) => base(u, v) - 0.02, rim: 0.01, grid: [0.05, 0.05] }), 'light'),
    ]),
  };
}

const blades = (anchor, chart, a0, a1, heights, base, depth, thickness = 0.014) => heights.map((y) =>
  bar(chart, a0, a1, () => y, thickness, { out: (a, v) => base(a, v) - depth, depth: 0.014, material: 'paint' }));

function front(anchor, through) {
  const { chart, edgeEnd, scale: u } = anchor;
  const hw = anchor.width / 2;
  const { heights, width } = anchor.belt;
  const low = lowEdge(anchor);
  const out = bulge(anchor, low, 0.014);
  const end = edgeEnd - EDGE;
  const seam = anchor.seam(0);
  const above = heights[2] + width / 2;
  const a = anchor.aAtZ((through ? 0.5 : 0.47) * hw);

  let openings;
  let meshes;
  const fogs = fogLamps(anchor, lerp(above, seam, 0.5), out);
  if (through) {
    const mouth = beltOpening(anchor, [-a, a], [heights[0] - width / 2 - 0.004, lerp(above, seam, 0.46)], 0.035, -end, end);
    openings = [mouth];
    meshes = [recess(chart, mouth, 0.035, 'trim', 0.02, out), ...blades(anchor, chart, -a - 0.004, a + 0.004, heights, out, 0.012, 0.014 * u)];
    meshes[0].name = 'belt';
  } else {
    const [y0, y1] = [above + 0.04 * u, seam - 0.06 * u];
    const mouth = rounded([[-a, y0], [a, y0], [a, y1], [-a, y1]], 0.035, 6);
    const line = belt(anchor, chart, [[-end, end]], out);
    openings = [mouth];
    meshes = [recess(chart, mouth, 0.07, 'trim', 0.012, out), ...blades(anchor, chart, -a - 0.004, a + 0.004, [0.25, 0.5, 0.75].map((f) => lerp(y0, y1, f)), out, 0.016, 0.014 * u), ...line.floors];
    openings.push(...line.holes);
  }
  const skin = panel(chart, anchor.outline(() => paintEdge(anchor, low)), { holes: [...openings, ...fogs.holes], out, grid: [0.065, 0.05], rim: RIM, holeRim: through ? 0.02 : 0.012 });
  return withMounts(group('warisan-front', mesh(skin, 'paint'), lowerBand(anchor, chart, edgeEnd, low, out), meshes, fogs.meshes), { canard: { from: 0.86, base: out } });
}

function skirt(anchor, through) {
  const { end, freeEnd, charts, scale: u } = anchor;
  const { heights, width } = anchor.belt;
  const low = Math.max(anchor.bottom(0) - (anchor.tune.lowerBand ? 0.06 : through ? 0.045 : 0.035) * u, anchor.lowest());
  const out = bulge(anchor, low, (through ? 0.032 : 0.026) * u);
  const stop = end - EDGE;
  return group('warisan-skirt', charts.map((chart) => {
    let holes;
    let meshes;
    if (through) {
      // Cooling duct ahead of the rear wheel, in the same soft shape as the mouth.
      const [x0, x1] = [-freeEnd + 0.05, -freeEnd + 0.05 + 0.31 * u];
      const duct = beltOpening(anchor, [x0, x1], [heights[0] - width / 2 - 0.008, heights[2] + width / 2 + 0.008], 0.024, null, stop);
      holes = [duct];
      const floor = recess(chart, duct, 0.035, 'trim', 0.02, out);
      floor.name = 'belt';
      meshes = [floor, ...blades(anchor, chart, x0 - 0.004, x1 + 0.004, heights, out, 0.01, 0.012 * u)];
    } else {
      const line = belt(anchor, chart, [[-stop, stop]], out);
      holes = line.holes;
      meshes = line.floors;
    }
    return [mesh(panel(chart, anchor.outline(() => paintEdge(anchor, low)), { holes, out, grid: [0.1, 0.03], rim: RIM, holeRim: through ? 0.02 : 0.012 }), 'paint'), lowerBand(anchor, chart, end, low, out), ...meshes];
  }));
}

function rear(anchor, through) {
  const { chart, edgeEnd, dir, scale: u } = anchor;
  const hw = anchor.width / 2;
  const { heights, width } = anchor.belt;
  const low = lowEdge(anchor);
  const out = bulge(anchor, low, 0.014);
  const end = edgeEnd - EDGE;
  const pipe = { stretch: 1.9 };
  let holes;
  let meshes;
  if (through) {
    const a = anchor.aAtZ(0.37 * hw);
    const [y0, y1] = [heights[0] - width / 2 - 0.004, heights[2] + width / 2 + 0.08 * u];
    const opening = beltOpening(anchor, [-a, a], [y0, y1], 0.045, -end, end);
    const floor = recess(chart, opening, 0.035, 'trim', 0.02, out);
    floor.name = 'belt';
    holes = [opening];
    meshes = [floor, ...exhaust(chart.point(0, (y0 + y1) / 2, 0.03), 0.06 * u, 0.08, dir, pipe)];
  } else {
    // One large oval outlet on the right, interrupting the belt.
    const c = -anchor.aAtZ(0.5 * hw); // negative side of the rear chart = right side of the car
    const y = Math.max(heights[1] + 0.02, low + 0.095 * u);
    const [rx, ry] = [0.128 * u, 0.068 * u];
    const oval = Array.from({ length: 36 }, (_, i) => [c + Math.cos((i / 18) * Math.PI) * rx, y + Math.sin((i / 18) * Math.PI) * ry]);
    const line = belt(anchor, chart, [[-end, c - rx - 0.014], [c + rx + 0.014, end]], out);
    holes = [oval, ...line.holes];
    meshes = [recess(chart, oval, 0.06, 'trim', 0.012, out), ...exhaust(chart.point(c, y, 0.03), 0.056 * u, 0.1, dir, pipe), ...line.floors];
  }
  const skin = panel(chart, anchor.outline(() => paintEdge(anchor, low)), { holes, out, grid: [0.065, 0.05], rim: RIM, holeRim: through ? 0.02 : 0.012 });
  return withMounts(group('warisan-rear', mesh(skin, 'paint'), lowerBand(anchor, chart, edgeEnd, low, out), meshes), { exhaust: HAS_EXHAUST });
}

const family = (through) => ({
  front_bumper: (a) => front(a, through),
  side_skirt: (a) => skirt(a, through),
  rear_bumper: (a) => rear(a, through),
});
export const warisanA = family(false);
export const warisanB = family(true);
