import { clamp, lerp } from '../geometry/curve.js';
import { panel, strip } from '../geometry/panel.js';
import { mesh } from '../viewport/materials.js';
import { RIM } from './anchors.js';
import { cladding, exhaust, facing, group, mirrored, recess, trayOut, undertray, HAS_EXHAUST, withMounts } from './tools.js';

// BILAH: one cut angle repeated on every part, straight lines only, like a golok blade.
// A cuts upwards to the outside, B cuts downwards.
export const CUT_ANGLE = 25; // degrees
const CUT = Math.tan((CUT_ANGLE * Math.PI) / 180);
const TIP = 0.01; // blunt blade tips, so they can be moulded in fiberglass

const zOf = (anchor) => (a) => Math.abs(anchor.chart.point(a, anchor.bottom(a), 0)[2]);

function front(anchor, rising) {
  const { chart, scale: u } = anchor;
  const hw = anchor.width / 2;
  const base = anchor.bottom(0);
  const seam = anchor.seam(0);
  const outer = hw * 0.867;
  const flat = 0.06 * u;
  // Cars with dark factory cladding keep it. The openings move up to make room for the band.
  const { lowerBand: band = 0 } = anchor.tune;
  const lift = 0.4 * band;

  let blade;
  let slash;
  if (rising) {
    const y = base + 0.062 * u + lift;
    const h = Math.min(seam - 0.06 * u - y, (outer - flat - 0.1 * u) * CUT + TIP);
    const inner = outer - flat - (h - TIP) / CUT;
    blade = [[inner, y], [outer, y], [outer, y + h], [outer - flat, y + h], [inner, y + TIP]];
    const run = 0.23 * u;
    const s = seam - 0.055 * u - 0.032 * u - run * CUT;
    slash = [[0.05, s], [0.05 + run, s + run * CUT], [0.05 + run, s + run * CUT + 0.032 * u], [0.05, s + 0.032 * u]];
  } else {
    const y = seam - 0.065 * u;
    const h = Math.min(y - base - 0.05 * u - lift, (outer - flat - 0.14 * u) * CUT + TIP);
    const inner = outer - flat - (h - TIP) / CUT;
    blade = [[inner, y - TIP], [outer - flat, y - h], [outer, y - h], [outer, y], [inner, y]];
    const run = 0.22 * u;
    const s = y - TIP + (inner - 0.05) * CUT - 0.16 * u;
    slash = [[0.05, s], [0.05 + run, s - run * CUT], [0.05 + run, s - run * CUT + 0.036 * u], [0.05, s + 0.036 * u]];
  }
  const openings = [blade, slash].flatMap((o) => { const l = facing(anchor, o); return [l, mirrored(l)]; });

  // Chin: a blunt V that guides air to both sides.
  const chin = Math.max(base - 0.025 * u, anchor.lowest(0));
  const z = zOf(anchor);
  const bottom = (a) => lerp(chin, base, clamp(z(a) / 0.3, 0, 1));
  // The V of the chin is then cut from the dark band.
  const corner = anchor.aAtZ(0.3);
  const edge = band ? () => base + band : bottom;
  const lower = band ? cladding(chart, -anchor.edgeEnd, anchor.edgeEnd, bottom, edge, { marks: [-corner, 0, corner] }) : [];
  const skin = panel(chart, anchor.outline(edge, [corner]), { holes: openings, grid: [0.06, 0.045], rim: RIM, holeRim: 0.02 });
  return withMounts(group('bilah-front', mesh(skin, 'paint'), lower, openings.map((o) => recess(chart, o, 0.08))), { canard: { from: 0.89 } });
}

function skirt(anchor, rising) {
  const { end, charts, scale: u } = anchor;
  const base = anchor.bottom(0);
  const deep = Math.max(base - 0.045 * u, anchor.lowest());
  // Lower edge: thin behind the front wheel, deep at the rear, then a sharp notch.
  const notch = -end + 0.1 * u;
  const back = notch - (base - deep) * CUT;
  const step = -end + 0.56 * u;
  const stepEnd = step - (base - deep) / CUT;
  const low = (x) => {
    if (x <= back) return base;
    if (x <= notch) return lerp(base, deep, (x - back) / (notch - back));
    if (rising) return lerp(deep, base, (x - notch) / (end - notch));
    return lerp(deep, base, clamp((x - stepEnd) / (step - stepEnd), 0, 1));
  };
  const thick = (x) => lerp(0.03 * u, 0.004, (x + end) / (2 * end));
  const out = (x, y) => thick(x) * clamp((anchor.seam(x) - y) / (anchor.height * 0.5), 0, 1);

  const r = -end + 0.14 * u;
  const top = anchor.seam(r) - 0.022 * u;
  // Dark band along the lower edge, with the same cuts; the duct moves up to make room.
  const { lowerBand = 0 } = anchor.tune;
  const band = 0.7 * lowerBand;
  const lift = 0.4 * lowerBand;
  const split = (x) => low(x) + band;
  const marks = rising ? [back, notch] : [back, notch, stepEnd, step];
  const y = deep + 0.03 * u + lift;
  const run = (top - y - TIP) / CUT;
  const duct = rising
    ? [[r, y], [r + 0.05 * u + run, y], [r + 0.05 * u + run, y + TIP], [r + 0.05 * u, top], [r, top]]
    : [[r, y], [r + 0.17 * u, y], [r + 0.17 * u + run, top - TIP - 0.004], [r + 0.17 * u + run, top - 0.004], [r, top - 0.004]];
  const nose = duct[rising ? 2 : 3][0] + 0.03;
  const line = rising ? (x) => low(x) + 0.036 * u + lift : (x) => anchor.seam(x) - 0.03 * u;
  const path = Array.from({ length: 13 }, (_, i) => { const x = lerp(nose, end - 0.03, i / 12); return [x, line(x)]; });
  return group('bilah-skirt', charts.map((chart) => [
    mesh(panel(chart, anchor.outline(split, marks), { holes: [duct], out, grid: [0.08, 0.03], rim: RIM, holeRim: 0.02 }), 'paint'),
    band ? cladding(chart, -end, end, low, split, { base: out, marks }) : [],
    recess(chart, duct, 0.055, 'trim', 0.02, out),
    mesh(strip(chart, path, 0.009 * u, (x, v) => out(x, v) + 0.002, [0.08, 0.03]), 'trim'),
  ]));
}

// Diffuser strake leaning outwards by the cut angle.
const strake = (anchor, z, lo, hi, out) => {
  const lean = Math.sign(z) * (hi - lo) * CUT;
  const w = 0.011 * anchor.scale;
  return mesh(panel(anchor.chart, facing(anchor, [[z - w, lo], [z + w, lo], [z + w + lean, hi], [z - w + lean, hi]], 0.08), { out, rim: 0.03, grid: [0.2, 0.05] }), 'paint');
};

function rear(anchor, rising) {
  const { chart, dir, scale: u } = anchor;
  const hw = anchor.width / 2;
  const k = hw / 0.9;
  const z = zOf(anchor);
  const seam = anchor.seam(0);
  const base = anchor.bottom(0);

  // Corner cut at the shared angle, lets air out behind the wheel.
  const [z0, z1] = [0.57 * k, 0.83 * k];
  const t = 0.052 * u;
  const rise = (z1 - z0) * CUT;
  const s = seam - 0.055 * u - t - (rising ? rise : 0);
  const slit = facing(anchor, [[z0, s], [z1, s + (rising ? rise : -rise)], [z1, s + (rising ? rise : -rise) + t], [z0, s + t]]);
  const slits = [slit, mirrored(slit)];

  // Notch for the diffuser: high and wide on A, a low step under the hexagon on B.
  const [zb, zt, top] = rising ? [0.54 * k, 0.45 * k, Math.min(base + 0.16 * u, seam - 0.19 * u)] : [0.5 * k, 0.46 * k, base + 0.05 * u];
  const edge = (a) => lerp(top, anchor.bottom(a), clamp((z(a) - zt) / (zb - zt), 0, 1));
  const [at, ab] = [anchor.aAtZ(zt + 0.02), anchor.aAtZ(zb + 0.02)];
  const holes = [...slits];
  const parts = [];
  const tray = rising ? [0.06, 0.01] : [0.03, 0.01];
  const ramp = trayOut(anchor, ab, edge, ...tray);
  const out = (a, y) => ramp(a, y) + 0.028;

  if (rising) {
    // Second, lower step of the diffuser.
    const mid = lerp(base, top, 0.42);
    const tier = facing(anchor, [[-0.27 * k, base + 0.004], [0.27 * k, base + 0.004], [0.22 * k, mid], [-0.22 * k, mid]]);
    parts.push(mesh(panel(chart, tier, { out: (a, y) => ramp(a, y) + 0.014, rim: 0.03, grid: [0.1, 0.05] }), 'lens'));
    for (const q of [-0.17, -0.06, 0.06, 0.17]) parts.push(strake(anchor, q * k, base + 0.002, top - 0.004, out));
    for (const q of [-1, 1]) {
      const a = anchor.aAtZ(0.36 * k) * q;
      parts.push(...exhaust(chart.point(a, lerp(base, top, 0.58), 0.03), 0.05 * u, 0.12, dir, { sides: 6, stretch: 1.25 }));
    }
  } else {
    // One wide hexagon with a single hexagonal outlet inside.
    const h = Math.min(0.085 * u, (seam - 0.06 * u - top - 0.025 * u) / 2);
    const yc = top + 0.025 * u + h;
    const w = 0.33 * k;
    const c = h * (1 / CUT) * 0.42;
    const hex = facing(anchor, [[-w, yc], [-w + c, yc - h], [w - c, yc - h], [w, yc], [w - c, yc + h], [-w + c, yc + h]]);
    holes.push(hex);
    parts.push(recess(chart, hex, 0.07));
    parts.push(...exhaust(chart.point(0, yc, 0.012), h * 0.62, 0.08, dir, { sides: 6, stretch: 2 }));
    for (const q of [-0.36, -0.24, -0.12, 0.12, 0.24, 0.36]) parts.push(strake(anchor, q * k, base + 0.002, top - 0.004, out));
  }
  // Dark band on both corners, ending where the diffuser notch cuts through it.
  const { lowerBand: band = 0 } = anchor.tune;
  const split = (a) => Math.max(edge(a), band ? anchor.bottom(a) + band : 0);
  const from = band ? anchor.aAtZ(lerp(zb, zt, band / (top - base)) + 0.02) : at;
  const marks = band ? [at, from] : [at, ab];
  const lower = band ? [-1, 1].map((q) => cladding(chart, Math.min(q * from, q * anchor.edgeEnd), Math.max(q * from, q * anchor.edgeEnd), edge, split, { marks: [q * ab] })) : [];
  const skin = panel(chart, anchor.outline(split, marks), {
    holes, grid: [0.06, 0.045], holeRim: 0.02, rim: (a, y) => (Math.abs(a) < ab && y < edge(a) + 0.01 ? tray[0] + 0.02 : RIM),
  });
  return withMounts(group('bilah-rear', mesh(skin, 'paint'), lower, slits.map((o) => recess(chart, o, 0.06)), undertray(anchor, ab, edge, ...tray), parts), { exhaust: HAS_EXHAUST });
}

const family = (rising) => ({
  front_bumper: (a) => front(a, rising),
  side_skirt: (a) => skirt(a, rising),
  rear_bumper: (a) => rear(a, rising),
});
export const bilahA = family(true);
export const bilahB = family(false);
