import { clamp, lerp, smoothstep } from '../geometry/curve.js';
import { panel, sweep } from '../geometry/panel.js';
import { mesh } from '../viewport/materials.js';
import { GAP, RIM } from './anchors.js';
import { bumperPoint, exhaust, facing, fin, grille, group, HAS_EXHAUST, mirrored, rounded, symmetric, trayOut, undertray, withMounts } from './tools.js';

// MODERN CUT C: sharp faceted aero kit. Honeycomb centre mouth and huge angled honeycomb
// side intakes divided by slanted painted blades, upturned splitter endplates, finned side
// skirts, honeycomb rear corner outlets, 4-fin angular diffuser, and quad side-by-side round exhausts.

// Sculpted aero lip/plate with sharp upturned outer endplates.
function aeroPlate(anchor, a0, a1, y, ends, sides, fence, steps = 64, material = 'paint') {
  const { chart, scale: u } = anchor;
  const top = y + 0.018 * u;
  const section = (a, t) => {
    const out = chart.reach(a, y, ends, sides);
    const h = fence(t);
    const wall = h > 0.001 ? Math.max(out - 0.003, chart.reach(a, top + h, ends, sides) - 0.003) : out;
    return [[-RIM, y], [out - 0.004, y], [out, y + 0.006], [wall, top + h], [wall - 0.013, top + h], [out - 0.014, top], [-RIM, top]];
  };
  return { top, mesh: mesh(sweep(chart, a0, a1, section, { steps }), material) };
}

const rampUp = (height, from, to) => (t) => height * smoothstep(from, to, t);

// Crisp faceted vertical winglet for the side skirt ends.
function cutFin(chart, x0, x1, yBase, height, sides, { rear = true } = {}) {
  const topY = (t) => yBase + height * (rear ? (1 - t) ** 0.78 : t ** 0.78);
  return mesh(sweep(chart, x0, x1, (x, t) => {
    const h = Math.max(0.004, topY(t) - yBase);
    const k = clamp(h / Math.max(0.01, height), 0, 1);
    const out = Math.max(0.015, chart.reach(x, yBase + h * 0.45, sides) - 0.002);
    const tip = lerp(out, out * 0.72, k);
    return [[-RIM, yBase - 0.005], [out, yBase - 0.005], [out, yBase + 0.014], [tip, yBase + h], [tip - 0.013, yBase + h], [-RIM, yBase + h * 0.85]];
  }, { steps: 14, ends: true }), 'paint');
}

function frontBumper(anchor) {
  const { chart, edgeEnd, freeEnd, limits, scale: u } = anchor;
  const hw = anchor.width / 2;
  const base = anchor.bottom(0);
  const seam = anchor.seam(0);
  const Y = (f) => lerp(base, seam, f);
  const ends = Math.min(0.044, limits.maxExtraFront - 0.004);
  const sides = Math.min(0.023 * u, limits.maxExtraSide - 0.004);
  const y = Math.max(base - 0.027 * u, anchor.lowest(ends));
  const endWall = rampUp(0.092 * u, 0.85, 0.96);
  const splitter = aeroPlate(anchor, -edgeEnd, edgeEnd, y, ends, sides, (t) => endWall(0.5 + (Math.abs(t - 0.5) * edgeEnd) / freeEnd), 64, 'paint');

  // Wide sharp central honeycomb mouth, narrowed at the chin by faceted divider cheeks.
  const mouthHalf = [
    [0.42 * hw, Y(0.69)],
    [0.48 * hw, Y(0.46)],
    [0.37 * hw, Y(0.11)],
  ];
  const mouth = rounded(facing(anchor, symmetric(mouthHalf)), 0.016, 2);

  // Huge bold faceted angular honeycomb side intakes leaning sharply outward.
  const intake = rounded(facing(anchor, [
    [0.54 * hw, Y(0.14)],
    [0.82 * hw, Y(0.14)],
    [0.88 * hw, Y(0.48)],
    [0.81 * hw, Y(0.74)],
    [0.64 * hw, Y(0.72)],
    [0.52 * hw, Y(0.32)],
  ]), 0.014, 2);
  const openings = [mouth, intake, mirrored(intake)];

  // Sculpted lower chin stepping forward around the central mouth.
  const out = (a, v) => {
    const zf = Math.abs(chart.point(a, v, 0)[2]) / hw;
    const low = 1 - smoothstep(0.1, 0.45, (v - anchor.bottom(a)) / anchor.height);
    return 0.012 * low * (1 - smoothstep(0.55, 0.85, zf));
  };
  const skin = panel(chart, anchor.outline(() => splitter.top - 0.002), {
    holes: openings,
    out,
    grid: [0.072, 0.052],
    rim: RIM,
    holeRim: 0.048,
  });

  // Signature slanted painted fang blades separating the centre mouth from each honeycomb side intake.
  const fangs = [-1, 1].map((k) => mesh(panel(chart, facing(anchor, [
    [k * 0.46 * hw, Y(0.11)],
    [k * 0.55 * hw, Y(0.14)],
    [k * 0.65 * hw, Y(0.71)],
    [k * 0.57 * hw, Y(0.70)],
  ], 0.05), { out: (a, v) => out(a, v) + 0.01, rim: 0.022, grid: [0.08, 0.04] }), 'paint'));

  // Subtle dark trim edge along the splitter leading nose.
  const chinTrim = mesh(sweep(chart, -anchor.aAtZ(0.48 * hw), anchor.aAtZ(0.48 * hw), (a) => {
    const o = chart.reach(a, y, ends, sides) + 0.001;
    return [[-0.02, y], [o, y], [o, y + 0.007 * u], [-0.02, y + 0.007 * u]];
  }, { steps: 28 }), 'trim');

  return withMounts(
    group(
      'bilah-c-front',
      mesh(skin, 'paint'),
      splitter.mesh,
      chinTrim,
      openings.map((o) => grille(chart, o, 0.046, out)),
      fangs,
    ),
    { canard: { from: 0.88 } },
  );
}

function sideSkirt(anchor) {
  const { end, freeEnd, limits, scale: u } = anchor;
  const sides = Math.min(0.025 * u, limits.maxExtraSide - 0.004);
  const low = Math.max(anchor.bottom(0) - 0.044 * u, anchor.lowest());
  const rearFinH = Math.min(0.18 * u, anchor.seam(-end) - low + 0.008);
  const frontFinH = rearFinH * 0.6;

  return group('bilah-c-skirt', anchor.charts.flatMap((chart) => {
    // Crisp faceted lower aero blade with clean vertical shadow crease (flicker-free topology).
    const section = (x, t) => {
      const k = smoothstep(0, 0.08, Math.min(t, 1 - t));
      const top = anchor.seam(x) - GAP;
      const y = lerp(anchor.bottom(x), low, k);
      const bladeOut = lerp(0.007, chart.reach(x, y, sides), k);
      const crease = lerp(y, top, 0.56);
      const lower = lerp(y, crease, 0.42);
      return [
        [0, top],
        [0.015 * u * k, crease + 0.006],
        [0.016 * u * k, crease],
        [0.003 * u * k, crease - 0.016 * u],
        [0.002 * u * k, lower],
        [bladeOut - 0.005, y + 0.022 * u],
        [bladeOut, y + 0.013 * u],
        [bladeOut, y],
        [-RIM, y],
        [-RIM, top],
      ];
    };
    const groove = (x, t) => {
      const [, , [o0, y0], [o1, y1]] = section(x, t);
      return [[o0 + 0.002, y0 - 0.001], [o1 + 0.003, y1 + 0.001], [o1 + 0.003, y1 - 0.008 * u], [-0.01, y1 - 0.008 * u], [-0.01, y0 - 0.001]];
    };

    const body = mesh(sweep(chart, -end, end, section, { steps: 40, ends: true }), 'paint');
    const line = mesh(sweep(chart, -end + 0.16 * u, end - 0.13 * u, (x) => groove(x, (x + end) / (2 * end)), { steps: 36, ends: true }), 'trim');
    const rearFin = cutFin(chart, -freeEnd + 0.006, -freeEnd + 0.34 * u, low + 0.016 * u, rearFinH, sides, { rear: true });
    const frontFin = cutFin(chart, freeEnd - 0.2 * u, freeEnd - 0.006, low + 0.016 * u, frontFinH, sides, { rear: false });
    return [body, line, rearFin, frontFin];
  }));
}

function rearBumper(anchor) {
  const { chart, edgeEnd, freeEnd, dir, limits, scale: u } = anchor;
  const P = bumperPoint(anchor);
  const inner = P(0.51, 0)[0];
  const outer = P(0.66, 0)[0];
  const notch = (a) => 1 - smoothstep(inner, outer, Math.abs(a));
  const y = Math.max(anchor.bottom(edgeEnd) - 0.025 * u, anchor.lowest(0));
  const sides = Math.min(0.021 * u, limits.maxExtraSide - 0.004);
  const start = outer - 0.018;
  const spatWall = rampUp(0.075 * u, 0.70, 0.88);
  const corners = [-1, 1].map((k) => aeroPlate(anchor, k * start, k * edgeEnd, y, -0.006, sides,
    (t) => spatWall((t * (edgeEnd - start)) / Math.max(0.05, freeEnd - start)), 32, 'paint'));
  const edge = (a) => lerp(corners[0].top - 0.002, lerp(anchor.bottom(a), anchor.seam(a), 0.42), notch(a));

  // Signature large tilted angular honeycomb rear corner air outlets.
  const outlet = rounded([P(0.69, 0.22), P(0.87, 0.25), P(0.85, 0.69), P(0.73, 0.66)], 0.014, 2);
  const outlets = [outlet, mirrored(outlet)];
  const skin = panel(chart, anchor.outline(edge, [inner, outer]), {
    holes: outlets,
    holeRim: 0.048,
    grid: [0.078, 0.056],
    rim: (a, v) => (Math.abs(a) < outer && v < edge(a) + 0.01 ? 0.075 : RIM),
  });

  // Sculpted painted arch collar along the top of the diffuser cutout.
  const archSpan = outer + 0.012;
  const collar = sweep(chart, -archSpan, archSpan, (a) => {
    const k = 1 - smoothstep(inner - 0.02, outer + 0.01, Math.abs(a));
    const v = edge(a);
    return [[-0.02, v + 0.002], [0.018 * u * k + 0.002, v + 0.012 * u], [0.02 * u * k + 0.002, v + 0.028 * u], [-0.016, v + 0.028 * u]];
  }, { steps: 36 });

  // Recessed angular diffuser with 4 crisp vertical fins.
  const tray = [0.062, 0.02];
  const trayFn = trayOut(anchor, outer, edge, ...tray);
  const fins = [-0.22, -0.075, 0.075, 0.22].map((z) => fin(anchor, P(z, 0)[0], edge, trayFn, 0.052 * u, 0.019 * u, 'paint'));

  // Quad side-by-side round metallic exhaust tips (2 per side).
  const pipes = [-1, 1].flatMap((k) => [
    { z: 0.34, f: 0.21 },
    { z: 0.445, f: 0.22 },
  ].map(({ z, f }) => {
    const [a, py] = P(k * z, f);
    return exhaust(chart.point(a, py, 0.036), 0.034 * u, 0.125, dir);
  }));

  return withMounts(
    group(
      'bilah-c-rear',
      mesh(skin, 'paint'),
      mesh(collar, 'paint'),
      outlets.map((o) => grille(chart, o, 0.044)),
      corners.map((c) => c.mesh),
      undertray(anchor, outer, edge, ...tray),
      fins,
      pipes,
    ),
    { exhaust: HAS_EXHAUST },
  );
}

export const bilahC = { front_bumper: frontBumper, side_skirt: sideSkirt, rear_bumper: rearBumper };
