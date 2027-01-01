import { lerp, smoothstep } from '../geometry/curve.js';
import { panel, sweep } from '../geometry/panel.js';
import { mesh } from '../viewport/materials.js';
import { GAP, RIM } from './anchors.js';
import { bar, bumperPoint, fin, grille, group, mirrored, rounded, symmetric, trayOut, undertray, withMounts } from './tools.js';

// JALAN B: rounded and calm, for daily use. Honeycomb openings, every added edge in body
// colour, a shallow splitter and a short diffuser.

const ENDS = 0.025; // m, how far the splitter goes past the car

// Soft body-coloured blade. `grow` lets it rise out of the bumper at the start.
function blade(anchor, a0, a1, y, ends, sides, grow = 0, steps = 56) {
  const { chart } = anchor;
  const top = y + 0.024 * anchor.scale;
  return {
    top,
    mesh: mesh(sweep(chart, a0, a1, (a, t) => {
      const k = grow ? smoothstep(0, grow, t) : 1;
      const out = lerp(0.004, chart.reach(a, y, ends, sides), k);
      const low = lerp(top - 0.006, y, k);
      const at = (h) => lerp(low, top, h);
      return [[-RIM, low], [out - 0.007, low], [out - 0.001, at(0.2)], [out, at(0.45)], [out - 0.006, at(0.72)], [lerp(out, 0, 0.6), at(0.84)], [0.001, top + 0.004], [-RIM, top + 0.004]];
    }, { steps }), 'paint'),
  };
}

function frontBumper(anchor) {
  const { chart, edgeEnd } = anchor;
  const P = bumperPoint(anchor);
  const y = Math.max(anchor.bottom(0) - 0.022 * anchor.scale, anchor.lowest(ENDS));
  const splitter = blade(anchor, -edgeEnd, edgeEnd, y, ENDS, 0.012);

  // Low trapezoid mouth and two separate corner pockets, both leaning the same way.
  const mouth = rounded(symmetric([P(0.4, 0.78), P(0.53, 0.2)]), 0.035, 6);
  const pocket = rounded([P(0.55, 0.7), P(0.825, 0.74), P(0.858, 0.2), P(0.665, 0.17)], [0.03, 0.05, 0.05, 0.03], 6);
  const openings = [mouth, pocket, mirrored(pocket)];
  // Full chin under the openings that runs into the splitter.
  const out = (a, v) => 0.012 * (1 - smoothstep(0.08, 0.34, (v - anchor.bottom(a)) / anchor.height));
  const skin = panel(chart, anchor.outline(() => splitter.top), { holes: openings, out, grid: [0.06, 0.04], rim: RIM, holeRim: 0.046 });
  const height = (f) => (a) => lerp(anchor.bottom(a), anchor.seam(a), f);
  // Plain bar along the upper edge of each pocket.
  const bars = [-1, 1].map((k) => bar(chart, P(k * 0.55, 0)[0], P(k * 0.852, 0)[0], height(0.6), 0.016 * anchor.scale, { out: -0.012, depth: 0.03, material: 'paint' }));
  return withMounts(
    group('jalan-b-front', mesh(skin, 'paint'), splitter.mesh, openings.map((o) => grille(chart, o, 0.045, out)), bars),
    { canard: { from: 0.875 } },
  );
}

function sideSkirt(anchor) {
  const { end, scale: u } = anchor;
  const low = Math.max(anchor.bottom(0) - 0.04 * u, anchor.lowest());
  return group('jalan-b-skirt', anchor.charts.map((chart) => {
    // One smooth wave: full at the seam, hollow in the middle, running out into the lip.
    const section = (x, t) => {
      const k = smoothstep(0, 0.1, Math.min(t, 1 - t));
      const top = anchor.seam(x) - GAP;
      const y = lerp(anchor.bottom(x), low, k);
      const at = (h) => lerp(y, top, h);
      const lip = lerp(0.006, chart.reach(x, y, 0.022 * u), k);
      return [[0, top], [0.012 * u * k, at(0.86)], [0.014 * u * k, at(0.74)], [0.004 * u * k, at(0.6)], [-0.01 * k, at(0.46)], [-0.012 * k, at(0.34)],
        [lerp(-0.012 * k, lip, 0.45), at(0.25)], [lip - 0.004, at(0.2)], [lip, at(0.12)], [lip - 0.003, y], [-RIM, y], [-RIM, top]];
    };
    return mesh(sweep(chart, -end, end, section, { steps: 36, ends: true }), 'paint');
  }));
}

function rearBumper(anchor) {
  const { chart, edgeEnd } = anchor;
  const P = bumperPoint(anchor);
  const inner = P(0.52, 0)[0];
  const outer = P(0.64, 0)[0];
  const y = Math.max(anchor.bottom(edgeEnd) - 0.02 * anchor.scale, anchor.lowest(0));
  const corners = [-1, 1].map((k) => blade(anchor, k * outer, k * edgeEnd, y, -0.02, 0.006, 0.4, 20));
  const notch = (a) => 1 - smoothstep(inner, outer, Math.abs(a));
  const edge = (a) => lerp(corners[0].top, lerp(anchor.bottom(a), anchor.seam(a), 0.33), notch(a));

  // A soft crease runs along the bumper and turns down at the corner. Below it the surface
  // steps back; the turn ends in a slim air outlet.
  const turn = P(0.84, 0)[0];
  const crease = (a) => lerp(anchor.bottom(a), anchor.seam(a), lerp(0.66, 0.8, smoothstep(0, turn, Math.abs(a))));
  const out = (a, v) => {
    const below = smoothstep(0, 0.03, crease(a) - v);
    const within = 1 - smoothstep(turn - 0.03, turn + 0.006, Math.abs(a));
    return -0.024 * below * within * smoothstep(0, 0.05, v - y - 0.02);
  };
  const slit = rounded([P(0.853, 0.2), P(0.887, 0.2), P(0.873, 0.74), P(0.845, 0.74)], 0.012);
  const slits = [slit, mirrored(slit)];
  // Mesh the skin in heights relative to the crease, so its grid rows run along the crease
  // and the step stays a clean line.
  const shift = (a) => crease(a) - crease(0);
  const flat = (loop) => loop.map(([a, v]) => [a, v - shift(a)]);
  const along = { point: (a, v, o) => chart.point(a, v + shift(a), o) };
  const skin = panel(along, flat(anchor.outline(edge)), {
    holes: slits.map(flat), out: (a, v) => out(a, v + shift(a)), grid: [0.05, 0.022], holeRim: 0.026, rim: (a, v) => (Math.abs(a) < outer && v + shift(a) < edge(a) + 0.01 ? 0.05 : RIM),
  });
  const tray = [0.05, 0.008];
  const fins = [-0.22, 0, 0.22].map((z) => fin(anchor, P(z || 1e-6, 0)[0], edge, trayOut(anchor, outer, edge, ...tray), 0.024 * anchor.scale, 0.02 * anchor.scale));
  return withMounts(
    group('jalan-b-rear', mesh(skin, 'paint'), slits.map((o) => grille(chart, o, 0.025, out)), corners.map((c) => c.mesh), undertray(anchor, outer, edge, ...tray), fins),
    { exhaust: { z: 0.41, f: 0.17, out: 0.03 } },
  );
}

export const jalanB = { front_bumper: frontBumper, side_skirt: sideSkirt, rear_bumper: rearBumper };
