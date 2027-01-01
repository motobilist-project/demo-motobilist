import { lerp, smoothstep } from '../geometry/curve.js';
import { panel, sweep } from '../geometry/panel.js';
import { mesh } from '../viewport/materials.js';
import { GAP, RIM } from './anchors.js';
import { bar, bumperPoint, fin, group, mirrored, recess, rounded, symmetric, undertray } from './tools.js';

// JALAN: smooth street kit. One calm surface, slim openings, a thin continuous lip.

// Thin painted lip with a dark groove above it. Returns meshes and the height of its top.
function lip(anchor, a0, a1, y, ends, sides) {
  const { chart } = anchor;
  const top = y + 0.022;
  const blade = sweep(chart, a0, a1, (a) => {
    const out = chart.reach(a, y, ends, sides);
    return [[-RIM, y], [out - 0.004, y], [out, y + 0.004], [out - 0.002, y + 0.01], [0.004, top], [-RIM, top]];
  }, { steps: 56 });
  const groove = sweep(chart, a0, a1, [[-RIM, top - 0.004], [-0.012, top - 0.004], [-0.012, top + 0.016], [-RIM, top + 0.016]], { steps: 40 });
  return { meshes: [mesh(blade, 'paint'), mesh(groove, 'trim')], top: top + 0.01 };
}

function frontBumper(anchor) {
  const { chart, edgeEnd } = anchor;
  const P = bumperPoint(anchor);
  const y = Math.max(anchor.bottom(0) - 0.024, anchor.lowest(0));
  const edge = lip(anchor, -edgeEnd, edgeEnd, y, -0.008, -0.008);

  const grille = rounded(symmetric([P(0.47, 0.42), P(0.54, 0.19)]), 0.026);
  const intake = rounded([P(0.7, 0.72), P(0.76, 0.72), P(0.87, 0.2), P(0.7, 0.2)], [0.02, 0.02, 0.03, 0.03]);
  const openings = [grille, intake, mirrored(intake)];
  const skin = panel(chart, anchor.outline(() => edge.top), { holes: openings, grid: [0.06, 0.04], rim: RIM, holeRim: 0.02 });
  const w = P(0.51, 0.3)[0];
  const blade = bar(chart, -w, w, (a) => lerp(anchor.bottom(a), anchor.seam(a), 0.305), 0.012, { out: -0.012, depth: 0.03, material: 'paint' });
  return group('jalan-front', mesh(skin, 'paint'), edge.meshes, openings.map((o) => recess(chart, o, 0.08)), blade);
}

function sideSkirt(anchor) {
  const { end } = anchor;
  return group('jalan-skirt', anchor.charts.map((chart) => {
    // One crease rising towards the rear, then a soft hollow down to a small outward edge.
    const section = (x, t) => {
      const k = smoothstep(0, 0.12, Math.min(t, 1 - t));
      const top = anchor.seam(x) - GAP;
      const low = Math.max(anchor.bottom(x) - 0.04 * k, anchor.lowest());
      const crease = lerp(low, top, lerp(0.78, 0.58, t));
      const mid = lerp(low, crease, 0.45);
      return [[0, top], [0.016 * k, crease + 0.005], [0.018 * k, crease], [0.005 * k, crease - 0.016],
        [0.002 * k, mid], [0.012 * k, lerp(low, mid, 0.5)], [0.034 * k, low + 0.014], [0.034 * k, low], [-RIM, low], [-RIM, top]];
    };
    return mesh(sweep(chart, -end, end, section, { steps: 36, ends: true }), 'paint');
  }));
}

function rearBumper(anchor) {
  const { chart, edgeEnd } = anchor;
  const P = bumperPoint(anchor);
  const inner = P(0.44, 0)[0];
  const outer = P(0.56, 0)[0];
  const y = Math.max(anchor.bottom(edgeEnd) - 0.02, anchor.lowest(0));
  const corners = [-1, 1].map((k) => lip(anchor, k * outer, k * edgeEnd, y, -0.03, -0.01));
  const notch = (a) => 1 - smoothstep(inner, outer, Math.abs(a));
  const edge = (a) => lerp(corners[0].top, lerp(anchor.bottom(a), anchor.seam(a), 0.3), notch(a));
  const skin = panel(chart, anchor.outline(edge), {
    grid: [0.06, 0.04], rim: (a, v) => (Math.abs(a) < outer && v < edge(a) + 0.01 ? 0.06 : RIM),
  });
  const fins = [-0.27, 0, 0.27].map((z) => {
    const a = P(z || 1e-6, 0)[0];
    const [lo, hi] = [anchor.bottom(a) - 0.012, edge(a) - 0.004];
    return fin(chart, a, [[-0.06, hi], [-0.012, hi], [0.036, lo + 0.03], [0.036, lo], [-0.06, lo]], 0.02);
  });
  return group('jalan-rear', mesh(skin, 'paint'), corners.map((c) => c.meshes), undertray(anchor, outer, edge, 0.04, 0.012), fins);
}

export const jalan = { front_bumper: frontBumper, side_skirt: sideSkirt, rear_bumper: rearBumper };
