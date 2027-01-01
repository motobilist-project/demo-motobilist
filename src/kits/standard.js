import { gauss, lerp, smoothstep } from '../geometry/curve.js';
import { panel, sweep } from '../geometry/panel.js';
import { mesh } from '../viewport/materials.js';
import { RIM } from './anchors.js';
import { bar, bumperPoint, group, mirrored, recess, rounded, symmetric } from './tools.js';

// Factory-look parts. Deliberately quiet, so every kit reads as a change.

function frontBumper(anchor) {
  const { chart } = anchor;
  const P = bumperPoint(anchor);
  const mouth = rounded(symmetric([P(0.5, 0.7), P(0.62, 0.22)]), 0.035);
  const depth = 0.07;
  // Firm chin below the opening and a shallow hollow at each corner.
  const corner = P(0.84, 0)[0];
  const out = (a, y) => {
    const f = (y - anchor.bottom(a)) / anchor.height;
    return 0.008 * (1 - smoothstep(0.1, 0.2, f)) - 0.014 * gauss(f - 0.45, 0.2) * gauss(Math.abs(a) - corner, 0.13);
  };
  const skin = panel(chart, anchor.outline(), {
    holes: [mouth], out, grid: [0.06, 0.04], rim: RIM, holeRim: 0.02,
  });
  const shell = mesh(panel(chart, mouth, { out: -depth, grid: [0.1, 0.08] }), 'trim');
  const bars = [0.34, 0.46, 0.58].map((f) => {
    const w = P(lerp(0.615, 0.5, (f - 0.22) / 0.48), f)[0];
    return bar(chart, -w, w, (a) => lerp(anchor.bottom(a), anchor.seam(a), f), 0.01, { out: -0.018, depth: 0.03 });
  });
  // Thin dark lip, tucked under the painted edge.
  const end = anchor.edgeEnd;
  const lip = sweep(chart, -end, end, (a) => {
    const y = anchor.bottom(a);
    return [[-0.03, y + 0.004], [0.01, y + 0.004], [0.014, y - 0.01], [-0.03, y - 0.012]];
  }, { steps: 48 });
  return group('standard-front', mesh(skin, 'paint'), shell, bars, mesh(lip, 'trim'));
}

function rearBumper(anchor) {
  const { chart, edgeEnd } = anchor;
  const P = bumperPoint(anchor);
  const inner = P(0.62, 0)[0];
  const outer = P(0.84, 0)[0];
  // Painted skin stops above a plain dark valance in the middle.
  const edge = (a) => lerp(anchor.bottom(a), anchor.seam(a), 0.34 * (1 - smoothstep(inner, outer, Math.abs(a))));
  const reflector = rounded([P(0.66, 0.56), P(0.86, 0.56), P(0.86, 0.5), P(0.66, 0.5)], 0.008);
  const crease = (a, y) => 0.006 * gauss((y - lerp(anchor.bottom(a), anchor.seam(a), 0.72)) / anchor.height, 0.1);
  const n = 20;
  const valance = [];
  for (let i = 0; i <= n; i++) { const a = lerp(-outer, outer, i / n); valance.push([a, anchor.bottom(a) + 0.002]); }
  for (let i = n; i >= 0; i--) { const a = lerp(-outer, outer, i / n); valance.push([a, edge(a) + 0.012]); }
  const skin = panel(chart, anchor.outline(edge), {
    holes: [reflector, mirrored(reflector)], out: crease, grid: [0.06, 0.04], rim: RIM, holeRim: 0.01,
  });
  return group('standard-rear',
    mesh(skin, 'paint'),
    mesh(panel(chart, valance, { out: -0.018, grid: [0.08, 0.05], rim: RIM }), 'trim'),
    [reflector, mirrored(reflector)].map((c) => recess(chart, c, 0.008, 'lens')));
}

function sideSkirt(anchor) {
  const out = (x, y) => 0.004 * gauss((y - anchor.bottom(x)) / anchor.height - 0.3, 0.22);
  return group('standard-skirt', anchor.charts.map((chart) =>
    mesh(panel(chart, anchor.outline(), { out, grid: [0.08, 0.03], rim: RIM }), 'paint')));
}

export const standard = { front_bumper: frontBumper, side_skirt: sideSkirt, rear_bumper: rearBumper };
