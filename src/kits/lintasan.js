import { lerp, smoothstep } from '../geometry/curve.js';
import { panel, sweep } from '../geometry/panel.js';
import { mesh } from '../viewport/materials.js';
import { GAP, RIM } from './anchors.js';
import { bar, bumperPoint, exhaust, fin, group, mirrored, recess, rod, rounded, symmetric, trayOut, undertray } from './tools.js';

// LINTASAN: functional track kit. Big dark openings and flat plates in dark trim.

function frontBumper(anchor) {
  const { chart, edgeEnd, limits } = anchor;
  const P = bumperPoint(anchor);
  const height = (f) => (a) => lerp(anchor.bottom(a), anchor.seam(a), f);

  // Flat splitter, as low as the approach angle allows.
  const ends = Math.min(0.046, limits.maxExtraFront - 0.004);
  const sides = Math.min(0.022, limits.maxExtraSide - 0.004);
  const y = Math.max(anchor.bottom(0) - 0.03, anchor.lowest(ends));
  const top = y + 0.014;
  const plate = (a) => {
    const k = smoothstep(0, 0.16, edgeEnd - Math.abs(a));
    const out = lerp(0.01, chart.reach(a, y, ends, sides), k);
    return [[-0.05, y], [out - 0.004, y], [out, y + 0.005], [out, top], [-0.05, top]];
  };
  const splitter = mesh(sweep(chart, -edgeEnd, edgeEnd, plate, { steps: 64 }), 'trim');

  const mouth = rounded(symmetric([P(0.58, 0.68), P(0.77, 0.1)]), 0.022);
  const skin = panel(chart, anchor.outline(() => top - 0.002), { holes: [mouth], grid: [0.06, 0.04], rim: RIM, holeRim: 0.02 });
  const bars = [0.3, 0.5].map((f) => {
    const w = P(lerp(0.77, 0.58, (f - 0.1) / 0.58) - 0.01, f)[0];
    return bar(chart, -w, w, height(f), 0.01, { out: -0.03, depth: 0.03, n: 20 });
  });
  // Two painted struts split the mouth into a wide centre and two brake ducts.
  const struts = [-1, 1].map((k) => {
    const [u, v] = [P(k * 0.4, 0.7), P(k * 0.5, 0.08)];
    const t = 0.02;
    return mesh(panel(chart, [[u[0] - t, u[1]], [u[0] + t, u[1]], [v[0] + t, v[1]], [v[0] - t, v[1]]], { out: -0.006, rim: 0.02 }), 'paint');
  });

  const rods = [-1, 1].map((k) => {
    const low = P(k * 0.25, 0)[0];
    const high = P(k * 0.22, 0.78);
    return rod(chart.point(low, top, chart.reach(low, top, ends - 0.02, sides)), chart.point(high[0], high[1], -0.004), 0.008, 'light');
  });

  // Two canards per corner, climbing towards the wheel.
  const canards = [-1, 1].flatMap((k) => [[0.34, 0.5], [0.58, 0.72]].map(([f0, f1], i) => {
    const a0 = P(0.83 + 0.02 * i, 0)[0];
    const a1 = edgeEnd - 0.015;
    const section = (a, t) => {
      const v = lerp(height(f0)(a), height(f1)(a), t ** 1.3);
      const full = Math.min(0.038, chart.reach(a, v, limits.maxExtraFront - 0.006, limits.maxExtraSide - 0.004));
      const w = full * smoothstep(0, 0.35, t) ** 0.7 + 0.001;
      return [[-0.01, v], [w, v + 0.006], [w, v + 0.013], [-0.01, v + 0.012]];
    };
    return mesh(sweep(chart, k * a0, k * a1, section, { steps: 16 }), 'trim');
  }));
  return group('lintasan-front', mesh(skin, 'paint'), recess(chart, mouth, 0.09), bars, struts, splitter, rods, canards);
}

function sideSkirt(anchor) {
  const { end, limits } = anchor;
  const sides = Math.min(0.026, limits.maxExtraSide - 0.004);
  const y = Math.max(anchor.bottom(0) - 0.05, anchor.lowest());
  const top = y + 0.013;
  return group('lintasan-skirt', anchor.charts.flatMap((chart) => {
    // Painted upper half, dark undercut below it that feeds air along the blade.
    const mid = (x) => lerp(top, anchor.seam(x), 0.52);
    const wall = sweep(chart, -end, end, (x) => {
      const seam = anchor.seam(x) - GAP;
      return [[0, seam], [0.004, mid(x) + 0.006], [0.001, mid(x)], [-0.035, mid(x)], [-RIM, seam]];
    }, { steps: 20 });
    const undercut = sweep(chart, -end, end, (x) => [[-0.016, mid(x) + 0.002], [-0.012, top - 0.002], [-0.045, top - 0.002], [-0.04, mid(x) + 0.002]], { steps: 20 });
    // Flat blade, narrow at the front and full width at the rear.
    const blade = sweep(chart, -end, end, (x, t) => {
      const out = lerp(chart.reach(x, y, sides), 0.012, smoothstep(0.55, 1, t));
      return [[-0.05, y], [out - 0.004, y], [out, y + 0.005], [out, top], [-0.05, top]];
    }, { steps: 28 });
    // Upright winglet on the outer edge, just ahead of the rear wheel.
    const z = chart.side * (Math.abs(chart.point(-end + 0.1, y, chart.reach(-end + 0.1, y, sides))[2]) - 0.004);
    const flat = { flip: chart.side > 0, point: (x, v, out = 0) => [x, v, z + chart.side * out] };
    const h = Math.min(0.15, anchor.seam(-end) - top + 0.01);
    const winglet = panel(flat, [[-end + 0.012, top - 0.004], [-end + 0.3, top - 0.004], [-end + 0.13, top + h], [-end + 0.012, top + h]],
      { rim: 0.01, grid: [0.2, 0.2] });
    const back = panel({ ...flat, flip: !flat.flip, point: (x, v) => [x, v, z - chart.side * 0.01] },
      [[-end + 0.012, top - 0.004], [-end + 0.3, top - 0.004], [-end + 0.13, top + h], [-end + 0.012, top + h]], { grid: [0.2, 0.2] });
    // End plate tying the winglet back to the skirt, so it is one moulding with its base.
    const x0 = -end + 0.012;
    const rim = (v) => chart.reach(x0, v, sides) - 0.006;
    const plate = sweep(chart, x0, x0 + 0.012, [[-0.02, top - 0.004], [rim(top), top - 0.004], [rim(top + h), top + h], [-0.01, top + h]], { steps: 1 });
    return [mesh(wall, 'paint'), ...[undercut, blade, winglet, back, plate].map((g) => mesh(g, 'trim'))];
  }));
}

function rearBumper(anchor) {
  const { chart, dir } = anchor;
  const P = bumperPoint(anchor);
  const inner = P(0.6, 0)[0];
  const outer = P(0.7, 0)[0];
  const edge = (a) => lerp(anchor.bottom(a), anchor.seam(a), 0.56 * (1 - smoothstep(inner, outer, Math.abs(a))));
  const vent = rounded([P(0.77, 0.76), P(0.9, 0.8), P(0.93, 0.36), P(0.82, 0.3)], 0.014);
  const vents = [vent, mirrored(vent)];
  const skin = panel(chart, anchor.outline(edge), {
    holes: vents, grid: [0.06, 0.04], holeRim: 0.02,
    rim: (a, v) => (Math.abs(a) < outer && v < edge(a) + 0.01 ? 0.09 : RIM),
  });
  // Slats run past both sides of the vent, behind the painted skin.
  const slats = [-1, 1].flatMap((k) => [0.44, 0.55, 0.66].map((f) => bar(chart,
    P(k * (lerp(0.82, 0.77, (f - 0.3) / 0.46) - 0.01), f)[0], P(k * (lerp(0.93, 0.9, (f - 0.36) / 0.44) + 0.01), f)[0],
    (a) => lerp(anchor.bottom(a), anchor.seam(a), f), 0.014, { out: -0.006, depth: 0.03, material: 'paint', n: 4 })));

  // Five tall fins on a flat tray.
  const tray = [0.07, 0.03];
  const fins = [-0.34, -0.17, 0, 0.17, 0.34].map((z) => fin(anchor, P(z || 1e-6, 0)[0], edge, trayOut(anchor, outer, edge, ...tray), 0.06, 0.016));
  const pipes = [-1, 1].map((k) => {
    const [a, y] = P(k * 0.49, 0.32);
    return exhaust(chart.point(a, y, 0.035), 0.05, 0.13, dir);
  });
  return group('lintasan-rear', mesh(skin, 'paint'), vents.map((v) => recess(chart, v, 0.06)), slats, undertray(anchor, outer, edge, ...tray), fins, pipes);
}

export const lintasan = { front_bumper: frontBumper, side_skirt: sideSkirt, rear_bumper: rearBumper };
