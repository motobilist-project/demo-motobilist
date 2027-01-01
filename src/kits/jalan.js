import { lerp, smoothstep } from '../geometry/curve.js';
import { panel, sweep } from '../geometry/panel.js';
import { mesh } from '../viewport/materials.js';
import { GAP, RIM } from './anchors.js';
import { bar, bumperPoint, fin, group, mirrored, recess, rounded, symmetric, trayOut, undertray, withMounts } from './tools.js';

// JALAN A: smooth street kit. One calm surface, slim openings, a thin continuous lip.

// Thin painted lip with a dark groove above it. Returns meshes and the height of its top.
function lip(anchor, a0, a1, y, ends, sides, fade = 0) {
  const { chart, scale: u } = anchor;
  const top = y + 0.022 * u;
  const blade = sweep(chart, a0, a1, (a, t) => {
    // `fade` lets the lip grow out of the bumper instead of starting with a blunt end.
    const k = fade ? smoothstep(0, fade, t) : 1;
    const out = lerp(0.006, chart.reach(a, y, ends, sides), k);
    const low = lerp(top - 0.004, y, k);
    const at = (h) => lerp(low, top, h);
    return [[-RIM, low], [out - 0.004, low], [out, at(0.18)], [out - 0.002, at(0.45)], [0.004, top], [-RIM, top]];
  }, { steps: 56 });
  const groove = sweep(chart, a0, a1, [[-RIM, top - 0.004], [-0.012, top - 0.004], [-0.012, top + 0.016 * u], [-RIM, top + 0.016 * u]], { steps: 40 });
  return { meshes: [mesh(blade, 'paint'), mesh(groove, 'trim')], top: top + 0.01 * u };
}

function frontBumper(anchor) {
  const { chart, edgeEnd } = anchor;
  const P = bumperPoint(anchor);
  const y = Math.max(anchor.bottom(0) - 0.024 * anchor.scale, anchor.lowest(0));
  const edge = lip(anchor, -edgeEnd, edgeEnd, y, -0.008, -0.008);

  // A tall bumper gets a taller grille with more blades (cars.json, "kits").
  const { grilleTop = 0.42, grilleBars = 1 } = anchor.tune;
  const grille = rounded(symmetric([P(0.47, grilleTop), P(0.54, 0.19)]), 0.026);
  const intake = rounded([P(0.735, 0.74), P(0.775, 0.74), P(0.83, 0.2), P(0.76, 0.2)], [0.016, 0.016, 0.022, 0.022]);
  const openings = [grille, intake, mirrored(intake)];
  const skin = panel(chart, anchor.outline(() => edge.top), { holes: openings, grid: [0.06, 0.04], rim: RIM, holeRim: 0.02 });
  const blade = Array.from({ length: grilleBars }, (_, i) => (i + 1) / (grilleBars + 1)).map((t) => {
    const f = lerp(0.19, grilleTop, t);
    const w = P(lerp(0.545, 0.475, t), 0.3)[0];
    return bar(chart, -w, w, (a) => lerp(anchor.bottom(a), anchor.seam(a), f), 0.012 * anchor.scale, { out: -0.012, depth: 0.03, material: 'paint' });
  });
  return group('jalan-front', mesh(skin, 'paint'), edge.meshes, openings.map((o) => recess(chart, o, 0.08)), blade);
}

function sideSkirt(anchor) {
  const { end, scale: u } = anchor;
  return group('jalan-skirt', anchor.charts.map((chart) => {
    // One crease rising towards the rear, then a soft hollow down to a small outward edge.
    const section = (x, t) => {
      const k = u * smoothstep(0, 0.12, Math.min(t, 1 - t));
      const top = anchor.seam(x) - GAP;
      const low = Math.max(anchor.bottom(x) - 0.04 * k, anchor.lowest());
      const crease = lerp(low, top, lerp(0.78, 0.58, t));
      const mid = lerp(low, crease, 0.45);
      return [[0, top], [0.016 * k, crease + 0.005], [0.018 * k, crease], [0.005 * k, crease - 0.016 * u],
        [0.002 * k, mid], [0.012 * k, lerp(low, mid, 0.5)], [0.034 * k, low + 0.014 * u], [0.034 * k, low], [-RIM, low], [-RIM, top]];
    };
    // The shadow under the crease, as a dark line, is what makes the skirt readable from afar.
    const shadow = (x, t) => {
      const [, , [o0, y0], [o1, y1]] = section(x, t);
      return [[o0 + 0.001, y0 - 0.001], [o1 + 0.002, y1 + 0.001], [o1 + 0.002, y1 - 0.006 * u], [-0.01, y1 - 0.006 * u], [-0.01, y0 - 0.001]];
    };
    return [
      mesh(sweep(chart, -end, end, section, { steps: 36, ends: true }), 'paint'),
      mesh(sweep(chart, -end + 0.01, end - 0.01, (x) => shadow(x, (x + end) / (2 * end)), { steps: 36, ends: true }), 'trim'),
    ];
  }));
}

function rearBumper(anchor) {
  const { chart, edgeEnd, scale: u } = anchor;
  const P = bumperPoint(anchor);
  const inner = P(0.44, 0)[0];
  const outer = P(0.56, 0)[0];
  const y = Math.max(anchor.bottom(edgeEnd) - 0.02 * u, anchor.lowest(0));
  const corners = [-1, 1].map((k) => lip(anchor, k * outer, k * edgeEnd, y, -0.03, -0.01, 0.45));
  const notch = (a) => 1 - smoothstep(inner, outer, Math.abs(a));
  const edge = (a) => lerp(corners[0].top, lerp(anchor.bottom(a), anchor.seam(a), 0.3), notch(a));
  // The slim upright openings of the front bumper return here as air outlets behind the wheel.
  const outlet = rounded([P(0.77, 0.18), P(0.835, 0.18), P(0.79, 0.72), P(0.75, 0.72)], [0.022, 0.022, 0.016, 0.016]);
  const outlets = [outlet, mirrored(outlet)];
  const skin = panel(chart, anchor.outline(edge), {
    holes: outlets, holeRim: 0.02, grid: [0.06, 0.04], rim: (a, v) => (Math.abs(a) < outer && v < edge(a) + 0.01 ? 0.06 : RIM),
  });
  const tray = [0.04, 0.012];
  const fins = [-0.27, 0, 0.27].map((z) => fin(anchor, P(z || 1e-6, 0)[0], edge, trayOut(anchor, outer, edge, ...tray), 0.03 * u, 0.022 * u));
  return withMounts(group('jalan-rear', mesh(skin, 'paint'), outlets.map((o) => recess(chart, o, 0.07)), corners.map((c) => c.meshes), undertray(anchor, outer, edge, ...tray), fins), { exhaust: { z: 0.365, f: 0.16, out: 0.03 } });
}

export const jalan = { front_bumper: frontBumper, side_skirt: sideSkirt, rear_bumper: rearBumper };
