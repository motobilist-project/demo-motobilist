import { clamp, lerp, smoothstep } from '../geometry/curve.js';
import { panel, sweep } from '../geometry/panel.js';
import { mesh } from '../viewport/materials.js';
import { GAP, RIM } from './anchors.js';
import { bar, bumperPoint, exhaust, facing, fin, group, HAS_EXHAUST, mirrored, recess, rounded, symmetric, trayOut, undertray, withMounts } from './tools.js';

// JALAN C: sleek street-sport kit. Smooth front fascia with slim lower air slit,
// tall corner intakes, upturned winglet lips, sculpted rear diffuser with 4 fins and twin round exhausts.

// Continuous painted lip blade with optional upturned corner endplate near the wheel arch.
function cornerLip(anchor, a0, a1, y, ends, sides, { grow = 0, fence = () => 0, steps = 56, material = 'paint' } = {}) {
  const { chart, scale: u } = anchor;
  const top = y + 0.022 * u;
  return {
    top,
    mesh: mesh(sweep(chart, a0, a1, (a, t) => {
      const k = grow ? smoothstep(0, grow, t) : 1;
      const out = lerp(0.004, chart.reach(a, y, ends, sides), k);
      const low = lerp(top - 0.005, y, k);
      const h = fence(t) * k;
      const wall = h > 0.001 ? Math.max(out - 0.004, chart.reach(a, top + h, ends, sides) - 0.004) : out;
      const at = (f) => lerp(low, top, f);
      return [
        [-RIM, low],
        [out - 0.004, low],
        [out, at(0.28)],
        [wall, top + h],
        [wall - 0.012, top + h],
        [lerp(out - 0.012, -0.006, clamp(h / (0.06 * u), 0, 1)), top + h * 0.65],
        [0.002, top + 0.003],
        [-RIM, top + 0.003],
      ];
    }, { steps }), material),
  };
}

// Ramp height for an upturned endplate between parameter values [from, to].
const endplate = (height, from, to) => (t) => height * smoothstep(from, to, t);

// Upright painted aero fin mounted cleanly onto a side skirt chart.
function skirtFin(chart, x0, x1, yBase, height, sides, { rear = true } = {}) {
  // Build a solid tapered fin anchored inside the body (out = -RIM) out to the blade edge.
  const zEdge = (x, y) => Math.max(0.014, chart.reach(x, y, sides) - 0.003);
  const topY = (t) => yBase + height * (rear ? (1 - t) ** 0.85 : t ** 0.85);
  return mesh(sweep(chart, x0, x1, (x, t) => {
    const h = Math.max(0.004, topY(t) - yBase);
    const k = clamp(h / Math.max(0.01, height), 0, 1);
    const out = zEdge(x, yBase + h * 0.5);
    const tip = lerp(out, out * 0.68, k);
    return [[-RIM, yBase - 0.004], [out, yBase - 0.004], [out, yBase + 0.012], [tip, yBase + h], [tip - 0.012, yBase + h], [-RIM, yBase + h * 0.88]];
  }, { steps: 14, ends: true }), 'paint');
}

function frontBumper(anchor) {
  const { chart, edgeEnd, freeEnd, limits, scale: u } = anchor;
  const P = bumperPoint(anchor);
  const ends = Math.min(0.032, limits.maxExtraFront - 0.004);
  const sides = Math.min(0.019 * u, limits.maxExtraSide - 0.004);
  const y = Math.max(anchor.bottom(0) - 0.025 * u, anchor.lowest(ends));
  const wing = endplate(0.075 * u, 0.85, 0.96);
  const lip = cornerLip(anchor, -edgeEnd, edgeEnd, y, ends, sides, {
    steps: 60,
    fence: (t) => wing(0.5 + (Math.abs(t - 0.5) * edgeEnd) / freeEnd),
  });

  // Clean smooth upper nose with a slim low horizontal intake slit below the plate area.
  const { grilleTop = 0.34, grilleBars = 1 } = anchor.tune;
  const slitTop = Math.min(grilleTop, 0.35);
  const slit = rounded(symmetric([P(0.46, slitTop), P(0.55, 0.11)]), [0.022, 0.022, 0.022, 0.022], 3);
  // Tall slim sculpted side intakes curving gently inward at the bottom.
  const intake = rounded([P(0.63, 0.72), P(0.81, 0.70), P(0.85, 0.18), P(0.70, 0.15)], [0.022, 0.022, 0.024, 0.022], 3);
  const openings = [slit, intake, mirrored(intake)];
  const skin = panel(chart, anchor.outline(() => lip.top - 0.002), {
    holes: openings,
    grid: [0.072, 0.05],
    rim: RIM,
    holeRim: 0.024,
  });

  // Thin horizontal painted divider bar inside the low central air slit.
  const bars = Array.from({ length: Math.min(grilleBars, 2) }, (_, i) => (i + 1) / (Math.min(grilleBars, 2) + 1)).map((t) => {
    const f = lerp(0.11, slitTop, t);
    const w = P(lerp(0.555, 0.465, t), f)[0];
    return bar(chart, -w, w, (a) => lerp(anchor.bottom(a), anchor.seam(a), f), 0.011 * u, { out: -0.012, depth: 0.028, material: 'paint' });
  });

  // Crisp subtle sculpted corner surround frame hugging the outer edge of each side intake.
  const frameOuter = [-1, 1].map((k) => {
    const p0 = P(k * 0.80, 0.73);
    const p1 = P(k * 0.855, 0.20);
    const w = 0.012 * u;
    return mesh(panel(chart, facing(anchor, [
      [k * 0.79 * (anchor.width / 2), p0[1]],
      [k * 0.82 * (anchor.width / 2), p0[1]],
      [k * 0.875 * (anchor.width / 2), p1[1]],
      [k * 0.84 * (anchor.width / 2), p1[1]],
    ], 0.05), { out: 0.008 * u, rim: 0.018 + w * 0.2, grid: [0.08, 0.04] }), 'paint');
  });

  return withMounts(
    group('jalan-c-front', mesh(skin, 'paint'), lip.mesh, openings.map((o) => recess(chart, o, 0.075)), bars, frameOuter),
    { canard: { from: 0.87 } },
  );
}

function sideSkirt(anchor) {
  const { end, freeEnd, limits, scale: u } = anchor;
  const sides = Math.min(0.022 * u, limits.maxExtraSide - 0.004);
  const low = Math.max(anchor.bottom(0) - 0.042 * u, anchor.lowest());
  const rearFinH = Math.min(0.165 * u, anchor.seam(-end) - low + 0.006);
  const frontFinH = rearFinH * 0.58;

  return group('jalan-c-skirt', anchor.charts.flatMap((chart) => {
    // Sleek sculpted skirt with a crisp longitudinal shadow crease above the lower blade.
    const section = (x, t) => {
      const k = smoothstep(0, 0.09, Math.min(t, 1 - t));
      const top = anchor.seam(x) - GAP;
      const y = lerp(anchor.bottom(x), low, k);
      const out = lerp(0.005, chart.reach(x, y, sides), k);
      const crease = lerp(y, top, 0.56);
      const lower = lerp(y, crease, 0.42);
      return [
        [0, top],
        [0.013 * u * k, crease + 0.006],
        [0.014 * u * k, crease],
        [0.003 * u * k, crease - 0.016 * u],
        [0.002 * u * k, lower],
        [out - 0.006, y + 0.022 * u],
        [out, y + 0.012 * u],
        [out - 0.002, y],
        [-RIM, y],
        [-RIM, top],
      ];
    };
    const groove = (x, t) => {
      const [, , [o0, y0], [o1, y1]] = section(x, t);
      return [[o0 + 0.001, y0 - 0.001], [o1 + 0.002, y1 + 0.001], [o1 + 0.002, y1 - 0.008 * u], [-0.01, y1 - 0.008 * u], [-0.01, y0 - 0.001]];
    };

    const skirtBody = mesh(sweep(chart, -end, end, section, { steps: 40, ends: true }), 'paint');
    const skirtLine = mesh(sweep(chart, -end + 0.14 * u, end - 0.11 * u, (x) => groove(x, (x + end) / (2 * end)), { steps: 34, ends: true }), 'trim');
    const rearFin = skirtFin(chart, -freeEnd + 0.008, -freeEnd + 0.34 * u, low + 0.014 * u, rearFinH, sides, { rear: true });
    const frontFin = skirtFin(chart, freeEnd - 0.18 * u, freeEnd - 0.008, low + 0.014 * u, frontFinH, sides, { rear: false });
    return [skirtBody, skirtLine, rearFin, frontFin];
  }));
}

function rearBumper(anchor) {
  const { chart, edgeEnd, freeEnd, dir, limits, scale: u } = anchor;
  const P = bumperPoint(anchor);
  const inner = P(0.46, 0)[0];
  const outer = P(0.60, 0)[0];
  const y = Math.max(anchor.bottom(edgeEnd) - 0.022 * u, anchor.lowest(0));
  const sides = Math.min(0.016 * u, limits.maxExtraSide - 0.004);
  const start = outer - 0.015;
  const wing = endplate(0.048 * u, 0.72, 0.90);
  const corners = [-1, 1].map((k) => cornerLip(anchor, k * start, k * edgeEnd, y, -0.012, sides, {
    grow: 0.35,
    steps: 26,
    fence: (t) => wing((t * (edgeEnd - start)) / Math.max(0.05, freeEnd - start)),
  }));
  const notch = (a) => 1 - smoothstep(inner, outer, Math.abs(a));
  const edge = (a) => lerp(corners[0].top - 0.002, lerp(anchor.bottom(a), anchor.seam(a), 0.36), notch(a));

  // Tall clean angled corner air outlets behind the rear wheels.
  const outlet = rounded([P(0.74, 0.19), P(0.83, 0.19), P(0.80, 0.73), P(0.72, 0.73)], [0.02, 0.02, 0.016, 0.016], 3);
  const outlets = [outlet, mirrored(outlet)];
  const skin = panel(chart, anchor.outline(edge, [inner, outer]), {
    holes: outlets,
    holeRim: 0.024,
    grid: [0.072, 0.05],
    rim: (a, v) => (Math.abs(a) < outer && v < edge(a) + 0.01 ? 0.065 : RIM),
  });

  // Sculpted painted arch collar along the top of the diffuser cutout.
  const archSpan = outer + 0.01;
  const collar = sweep(chart, -archSpan, archSpan, (a) => {
    const k = 1 - smoothstep(inner - 0.02, outer + 0.01, Math.abs(a));
    const v = edge(a);
    return [[-0.02, v + 0.002], [0.014 * u * k + 0.002, v + 0.012 * u], [0.016 * u * k + 0.002, v + 0.028 * u], [-0.016, v + 0.028 * u]];
  }, { steps: 48 });

  // Recessed diffuser tray with 4 sharp sculpted painted fins.
  const tray = [0.055, 0.016];
  const trayFn = trayOut(anchor, outer, edge, ...tray);
  const fins = [-0.28, -0.11, 0.11, 0.28].map((z) => fin(anchor, P(z, 0)[0], edge, trayFn, 0.045 * u, 0.025 * u, 'paint'));

  // Twin round exhaust tips nestled inside the outer diffuser channels.
  const pipes = [-1, 1].map((k) => {
    const [a, py] = P(k * 0.39, 0.21);
    return exhaust(chart.point(a, py, 0.032), 0.044 * u, 0.13, dir);
  });

  return withMounts(
    group(
      'jalan-c-rear',
      mesh(skin, 'paint'),
      mesh(collar, 'paint'),
      outlets.map((o) => recess(chart, o, 0.075)),
      corners.map((c) => c.mesh),
      undertray(anchor, outer, edge, ...tray),
      fins,
      pipes,
    ),
    { exhaust: HAS_EXHAUST },
  );
}

export const jalanC = { front_bumper: frontBumper, side_skirt: sideSkirt, rear_bumper: rearBumper };
