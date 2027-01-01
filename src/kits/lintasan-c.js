import { clamp, lerp, smoothstep } from '../geometry/curve.js';
import { panel, sweep } from '../geometry/panel.js';
import { mesh } from '../viewport/materials.js';
import { GAP, RIM } from './anchors.js';
import { bar, bumperPoint, exhaust, facing, fin, grille, group, HAS_EXHAUST, mirrored, recess, rounded, symmetric, trayOut, undertray, withMounts } from './tools.js';

// LINTASAN C: aggressive track-aero kit. Wide angular honeycomb centre mouth, boomerang outer
// intakes, bold front splitter with upturned endplates, wide finned side skirts, multi-strake
// race diffuser with stacked twin hexagonal exhaust tips and louvered rear corner vents.

// Flat splitter/spat plate with tall upturned outer endplates.
function aeroPlate(anchor, a0, a1, y, ends, sides, fence, steps = 80, material = 'paint') {
  const { chart, scale: u } = anchor;
  const top = y + 0.017 * u;
  const section = (a, t) => {
    const out = chart.reach(a, y, ends, sides);
    const h = fence(t);
    const wall = h > 0.001 ? Math.max(out - 0.003, chart.reach(a, top + h, ends, sides) - 0.003) : out;
    return [[-RIM, y], [out - 0.004, y], [out, y + 0.006], [wall, top + h], [wall - 0.013, top + h], [out - 0.014, top], [-RIM, top]];
  };
  return { top, mesh: mesh(sweep(chart, a0, a1, section, { steps }), material) };
}

const rampUp = (height, from, to) => (t) => height * smoothstep(from, to, t);

// Aggressive tall sculpted vertical winglet on the side skirt.
function trackWing(chart, x0, x1, yBase, height, sides, { rear = true } = {}) {
  const topY = (t) => yBase + height * (rear ? (1 - t) ** 0.72 : t ** 0.72);
  return mesh(sweep(chart, x0, x1, (x, t) => {
    const h = Math.max(0.004, topY(t) - yBase);
    const k = clamp(h / Math.max(0.01, height), 0, 1);
    const out = Math.max(0.016, chart.reach(x, yBase + h * 0.45, sides) - 0.002);
    const tip = lerp(out, out * 0.74, k);
    return [[-RIM, yBase - 0.005], [out, yBase - 0.005], [out, yBase + 0.014], [tip, yBase + h], [tip - 0.013, yBase + h], [-RIM, yBase + h * 0.85]];
  }, { steps: 16, ends: true }), 'paint');
}

function frontBumper(anchor) {
  const { chart, edgeEnd, freeEnd, limits, scale: u } = anchor;
  const hw = anchor.width / 2;
  const base = anchor.bottom(0);
  const seam = anchor.seam(0);
  const Y = (f) => lerp(base, seam, f);
  const ends = Math.min(0.046, limits.maxExtraFront - 0.004);
  const sides = Math.min(0.024 * u, limits.maxExtraSide - 0.004);
  const y = Math.max(base - 0.028 * u, anchor.lowest(ends));
  const endWall = rampUp(0.102 * u, 0.85, 0.96);
  const splitter = aeroPlate(anchor, -edgeEnd, edgeEnd, y, ends, sides, (t) => endWall(0.5 + (Math.abs(t - 0.5) * edgeEnd) / freeEnd), 64, 'paint');

  // Wide angular hexagonal honeycomb central mouth.
  const mouthHalf = [
    [0.40 * hw, Y(0.70)],
    [0.52 * hw, Y(0.32)],
    [0.43 * hw, Y(0.10)],
  ];
  const mouth = rounded(facing(anchor, symmetric(mouthHalf)), 0.02, 3);

  // Aggressive wide angular boomerang outer side intakes leaning sharply outward.
  const duct = rounded(facing(anchor, [
    [0.57 * hw, Y(0.15)],
    [0.82 * hw, Y(0.15)],
    [0.88 * hw, Y(0.46)],
    [0.84 * hw, Y(0.76)],
    [0.72 * hw, Y(0.70)],
    [0.64 * hw, Y(0.44)],
  ]), 0.015, 2);
  const openings = [mouth, duct, mirrored(duct)];

  // Sculpted protruding lower chin frame hugging the centre mouth.
  const out = (a, v) => {
    const zf = Math.abs(chart.point(a, v, 0)[2]) / hw;
    const low = 1 - smoothstep(0.08, 0.42, (v - anchor.bottom(a)) / anchor.height);
    return 0.014 * low * (1 - smoothstep(0.52, 0.82, zf));
  };
  const skin = panel(chart, anchor.outline(() => splitter.top - 0.002), {
    holes: openings,
    out,
    grid: [0.072, 0.052],
    rim: RIM,
    holeRim: 0.048,
  });

  // Painted boomerang accent ribs hugging the outer cheek beside each side intake.
  const cheekRibs = [-1, 1].map((k) => mesh(panel(chart, facing(anchor, [
    [k * 0.82 * hw, Y(0.18)],
    [k * 0.86 * hw, Y(0.18)],
    [k * 0.91 * hw, Y(0.46)],
    [k * 0.86 * hw, Y(0.76)],
    [k * 0.82 * hw, Y(0.76)],
    [k * 0.87 * hw, Y(0.46)],
  ], 0.05), { out: (a, v) => out(a, v) + 0.008, rim: 0.016, grid: [0.08, 0.04] }), 'paint'));

  // Low dark blade backing under the central splitter nose for crisp contrast.
  const chinEdge = mesh(sweep(chart, -anchor.aAtZ(0.5 * hw), anchor.aAtZ(0.5 * hw), (a) => {
    const o = chart.reach(a, y, ends, sides) + 0.001;
    return [[-0.02, y], [o, y], [o, y + 0.007 * u], [-0.02, y + 0.007 * u]];
  }, { steps: 32 }), 'trim');

  return withMounts(
    group(
      'lintasan-c-front',
      mesh(skin, 'paint'),
      splitter.mesh,
      chinEdge,
      grille(chart, mouth, 0.046, out),
      recess(chart, duct, 0.072, 'trim', 0.02, out),
      recess(chart, mirrored(duct), 0.072, 'trim', 0.02, out),
      cheekRibs,
    ),
    { canard: { from: 0.88 } },
  );
}

function sideSkirt(anchor) {
  const { end, freeEnd, limits, scale: u } = anchor;
  const sides = Math.min(0.026 * u, limits.maxExtraSide - 0.004);
  const low = Math.max(anchor.bottom(0) - 0.046 * u, anchor.lowest());
  const rearWingH = Math.min(0.185 * u, anchor.seam(-end) - low + 0.008);
  const frontWingH = rearWingH * 0.62;

  return group('lintasan-c-skirt', anchor.charts.flatMap((chart) => {
    // Bold sculpted track skirt: deep lower aero blade stepping out aggressively, crisp dark undercut groove above.
    const section = (x, t) => {
      const k = smoothstep(0, 0.08, Math.min(t, 1 - t));
      const top = anchor.seam(x) - GAP;
      const y = lerp(anchor.bottom(x), low, k);
      const bladeOut = lerp(0.008, chart.reach(x, y, sides), k);
      const shelf = lerp(y, top, 0.56);
      const lower = lerp(y, shelf, 0.42);
      return [
        [0, top],
        [0.014 * u * k, shelf + 0.006],
        [0.015 * u * k, shelf],
        [0.003 * u * k, shelf - 0.016 * u],
        [0.002 * u * k, lower],
        [bladeOut - 0.005, y + 0.024 * u],
        [bladeOut, y + 0.014 * u],
        [bladeOut, y],
        [-RIM, y],
        [-RIM, top],
      ];
    };
    const undercut = (x, t) => {
      const [, , [o0, y0], [o1, y1]] = section(x, t);
      return [[o0 + 0.002, y0 - 0.001], [o1 + 0.003, y1 + 0.001], [o1 + 0.003, y1 - 0.008 * u], [-0.01, y1 - 0.008 * u], [-0.01, y0 - 0.001]];
    };

    const skirtBody = mesh(sweep(chart, -end, end, section, { steps: 40, ends: true }), 'paint');
    const groove = mesh(sweep(chart, -end + 0.16 * u, end - 0.13 * u, (x) => undercut(x, (x + end) / (2 * end)), { steps: 36, ends: true }), 'trim');
    const rearWing = trackWing(chart, -freeEnd + 0.006, -freeEnd + 0.35 * u, low + 0.016 * u, rearWingH, sides, { rear: true });
    const frontWing = trackWing(chart, freeEnd - 0.21 * u, freeEnd - 0.006, low + 0.016 * u, frontWingH, sides, { rear: false });
    return [skirtBody, groove, rearWing, frontWing];
  }));
}

function rearBumper(anchor) {
  const { chart, edgeEnd, freeEnd, dir, limits, scale: u } = anchor;
  const P = bumperPoint(anchor);
  const inner = P(0.52, 0)[0];
  const outer = P(0.68, 0)[0];
  const notch = (a) => 1 - smoothstep(inner, outer, Math.abs(a));
  const y = Math.max(anchor.bottom(edgeEnd) - 0.028 * u, anchor.lowest(0));
  const sides = Math.min(0.022 * u, limits.maxExtraSide - 0.004);
  const start = outer - 0.018;
  const spatWall = rampUp(0.08 * u, 0.70, 0.88);
  const corners = [-1, 1].map((k) => aeroPlate(anchor, k * start, k * edgeEnd, y, -0.006, sides,
    (t) => spatWall((t * (edgeEnd - start)) / Math.max(0.05, freeEnd - start)), 32, 'paint'));
  const edge = (a) => lerp(corners[0].top - 0.002, lerp(anchor.bottom(a), anchor.seam(a), 0.44), notch(a));

  // Deep multi-slat corner vents behind the rear wheels.
  const vent = rounded([P(0.71, 0.22), P(0.89, 0.24), P(0.88, 0.70), P(0.74, 0.66)], 0.014, 2);
  const vents = [vent, mirrored(vent)];
  const skin = panel(chart, anchor.outline(edge, [inner, outer]), {
    holes: vents,
    holeRim: 0.024,
    grid: [0.072, 0.052],
    rim: (a, v) => (Math.abs(a) < outer && v < edge(a) + 0.01 ? 0.085 : RIM),
  });

  // 3 horizontal painted louvers crossing each rear corner vent.
  const height = (f) => (a) => lerp(anchor.bottom(a), anchor.seam(a), f);
  const slats = [-1, 1].flatMap((k) => [0.35, 0.47, 0.58].map((f) => bar(
    chart,
    P(k * (lerp(0.71, 0.74, (f - 0.22) / 0.44) - 0.01), f)[0],
    P(k * 0.895, f)[0],
    height(f),
    0.012 * u,
    { out: -0.004, depth: 0.024, material: 'paint', n: 5 },
  )));

  // Sculpted painted frame wrapping the diffuser opening arch.
  const archSpan = outer + 0.012;
  const collar = sweep(chart, -archSpan, archSpan, (a) => {
    const k = 1 - smoothstep(inner - 0.02, outer + 0.01, Math.abs(a));
    const v = edge(a);
    return [[-0.02, v + 0.002], [0.018 * u * k + 0.002, v + 0.012 * u], [0.02 * u * k + 0.002, v + 0.028 * u], [-0.016, v + 0.028 * u]];
  }, { steps: 52 });

  // Aggressive 6-strake tall vertical race diffuser.
  const tray = [0.068, 0.024];
  const trayFn = trayOut(anchor, outer, edge, ...tray);
  const finPositions = [-0.25, -0.15, -0.05, 0.05, 0.15, 0.25];
  const fins = finPositions.map((z) => fin(anchor, P(z, 0)[0], edge, trayFn, 0.062 * u, 0.017 * u, 'paint'));

  // Stacked twin angled hexagonal exhaust tips inside each outer diffuser channel (quad total).
  const pipes = [-1, 1].flatMap((k) => [
    { z: 0.39, f: 0.17 },
    { z: 0.41, f: 0.31 },
  ].map(({ z, f }) => {
    const [a, py] = P(k * z, f);
    return exhaust(chart.point(a, py, 0.036), 0.036 * u, 0.125, dir, { sides: 6, stretch: 1.25 });
  }));

  return withMounts(
    group(
      'lintasan-c-rear',
      mesh(skin, 'paint'),
      mesh(collar, 'paint'),
      vents.map((v) => recess(chart, v, 0.065)),
      slats,
      corners.map((c) => c.mesh),
      undertray(anchor, outer, edge, ...tray),
      fins,
      pipes,
    ),
    { exhaust: HAS_EXHAUST },
  );
}

export const lintasanC = { front_bumper: frontBumper, side_skirt: sideSkirt, rear_bumper: rearBumper };
