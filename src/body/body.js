import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../geometry/curve.js';
import { panel, strip, sweep } from '../geometry/panel.js';
import { rounded } from '../geometry/shape.js';
import { GAP, RIM } from '../kits/anchors.js';
import { mesh } from '../viewport/materials.js';
import { headlamp, lamps, taillamp } from './lamps.js';
import { archTrim } from './overfender.js';
import { band, lerp2, range } from './paths.js';
import { buildWheel } from './wheel.js';

function part(name, ...children) {
  const g = new THREE.Group();
  g.name = name;
  g.add(...children);
  return g;
}

// Wheel arch edge, front to rear, above the wheel centre. Points are [x, y].
const archTop = (surface, d, axleX, y0, y1) => {
  const r = surface.archR;
  const t0 = Math.asin(clamp((y0 - d.wheelRadius) / r, -1, 1));
  const t1 = Math.PI - Math.asin(clamp((y1 - d.wheelRadius) / r, -1, 1));
  return range(28, (t) => {
    const a = lerp(t0, t1, t);
    return [axleX + Math.cos(a) * r, d.wheelRadius + Math.sin(a) * r];
  });
};

// Front door shut line: x at relative height t (0 = skirt seam, 1 = shoulder).
export const frontDoorX = (surface, t) => lerp(surface.axle - surface.archR - 0.1, surface.axle - surface.archR - 0.17, t);

// Painted side of the car: fenders, doors, lamp surrounds. Bumpers and rocker panels are
// separate slots, so this panel stops at their seams.
function sidePanel(surface, anchors, d, style, side) {
  const { front_bumper: fb, rear_bumper: rb, side_skirt: sk } = anchors;
  const { S, axle } = surface;
  const q = (s, y) => [side * s, y];
  const atX = ([x, y]) => q(surface.sAtX(x), y);
  const cr = d.wheelRadius;
  const line = [
    ...range(16, (t) => q(fb.seamEnd * t, fb.seam(fb.seamEnd * t) + GAP)),
    ...archTop(surface, d, axle, fb.seam(fb.seamEnd) + GAP, cr).map(atX).slice(1),
    ...range(12, (t) => { const x = lerp(sk.end, -sk.end, t); return atX([x, sk.seam(x) + GAP]); }),
    ...archTop(surface, d, -axle, cr, rb.seam(rb.seamEnd) + GAP).map(atX),
    ...range(16, (t) => { const a = rb.seamEnd * (1 - t); return q(S - a, rb.seam(a) + GAP); }).slice(1),
    ...range(90, (t) => q(S * (1 - t), surface.side.topAt(S * (1 - t)))),
  ];
  const head = headlamp(surface, fb, style.headlamp).map(([s, y]) => q(s, y));
  const tail = taillamp(surface, rb, style.taillamp).map(([s, y]) => q(s, y));
  const onCentre = (p, r) => Math.abs(p[0] - r[0]) < 1e-6 && (Math.abs(p[0]) < 1e-6 || Math.abs(Math.abs(p[0]) - S) < 1e-6);
  const onTop = (p, r) => [p, r].every((v) => v[1] > surface.topAt(v[0]) + 0.01);
  return mesh(panel(surface.side, line, {
    holes: [head, tail], grid: [0.07, 0.03], rim: RIM, skipRim: (p, r) => onCentre(p, r) || onTop(p, r),
  }), 'paint', `side-${side > 0 ? 'l' : 'r'}`);
}

function deckPanels(surface) {
  const half = surface.deckLoop;
  const loop = [...half, ...half.slice(1, -1).reverse().map(([x, z]) => [x, -z])];
  return [mesh(panel(surface.deck, loop, { grid: [0.1, 0.07] }), 'paint', 'deck')];
}

// Small ducktail spoiler edge, part of the standard trunk lid.
function ducktail(surface, rb, d) {
  const S = surface.S;
  const half = rb.aAtZ(0.86 * d.width / 2);
  const lip = (a, t) => {
    const k = smoothstep(0, 0.2, Math.min(t, 1 - t));
    const y = surface.topAt(a);
    return [[-0.05, y + 0.01], lerp2([-0.03, y + 0.02], [-0.004, y + 0.016], k), lerp2([-0.03, y + 0.03], [0.006, y + 0.05], k),
      lerp2([-0.035, y + 0.032], [-0.006, y + 0.062], k), [-0.12, y + 0.045]];
  };
  return [mesh(sweep(surface.wall, S - half, S + half, lip, { steps: 44, ends: true }), 'paint', 'ducktail')];
}

// Upright tailgate: side shut lines from the bumper to the roof, and a small visor on the
// roof edge.
function tailgateLines(surface, rb, d, width, out) {
  const { S, cabin } = surface;
  const g = [];
  const a = rb.aAtZ(0.8 * (d.width / 2 - 0.15));
  const w = 0.64;
  for (const k of [1, -1]) {
    const low = range(12, (t) => [S - k * a, lerp(rb.seam(a), surface.side.topAt(S - a), t)]);
    g.push(mesh(strip(surface.side, low, width, out, [0.07, 0.03]), 'trim'));
    const high = range(14, (t) => [lerp(surface.cabinEnd + 0.03, surface.rearGlassX + 0.03, t), k * w]);
    g.push(mesh(strip(cabin, high, width, out, [0.05, 0.07]), 'trim'));
  }
  const across = { point: (v, u, o) => cabin.point(u, v, o) };
  const edge = surface.rearGlassX + 0.05;
  const visor = (v, t) => {
    const k = smoothstep(0, 0.14, Math.min(t, 1 - t));
    return [[-0.01, edge + 0.1], [0.006 * k, edge + 0.06], [0.014 * k, edge], [lerp(0.002, 0.05, k), edge - 0.035], [lerp(0, 0.044, k), edge - 0.045], [-0.006, edge - 0.02]];
  };
  g.push(mesh(sweep(across, -0.6, 0.6, visor, { steps: 40, ends: true }), 'paint', 'visor'));
  return g;
}

// Rear edge of the rear door, from the skirt seam to the shoulder. Points are [x, y].
function rearDoorEdge(surface, sk, d, gap) {
  const r = surface.archR + gap;
  const cx = -surface.axle;
  const y0 = sk.seam(-sk.end);
  const turn = 0.9; // radians around the arch before the line turns upwards
  const on = (t) => [cx + Math.cos(t) * r, d.wheelRadius + Math.sin(t) * r];
  const start = Math.asin(clamp((y0 - d.wheelRadius) / r, 0, 0.7)); // where the line leaves the seam
  const from = on(turn);
  const top = [cx + 0.3, surface.side.topAt(surface.sAtX(cx + 0.3))];
  const ctrl = [from[0] - 0.05, from[1] + 0.07];
  return [
    ...(start ? [] : range(3, (t) => [cx + r, lerp(y0, d.wheelRadius, t)]).slice(0, -1)),
    ...range(12, (t) => on(lerp(start, turn, t))),
    ...range(10, (t) => lerp2(lerp2(from, ctrl, t), lerp2(ctrl, top, t), t)).slice(1),
  ];
}

// Shut lines and small exterior details.
function details(surface, anchors, d, car) {
  const { style } = car;
  const g = [];
  const { side_skirt: sk, rear_bumper: rb } = anchors;
  const W = 0.007;
  const OUT = 0.0025;
  const doorF = (t) => frontDoorX(surface, t);
  const pillar = style.pillarX ?? -0.42;
  const doorR = (t) => lerp(pillar, pillar - (style.doors === 4 ? 0.03 : 0.14), t ** 1.6);
  for (const side of [1, -1]) {
    for (const door of [doorF, doorR]) {
      const path = range(18, (t) => {
        const x = door(t);
        const s = surface.sAtX(x);
        return [side * s, lerp(sk.seam(x), surface.side.topAt(s), t)];
      });
      g.push(mesh(strip(surface.side, path, W, OUT, [0.07, 0.03]), 'trim'));
    }
    const handles = [pillar + 0.2];
    if (style.doors === 4) {
      // Rear door: its rear edge steps around the wheel arch.
      const path = rearDoorEdge(surface, sk, d, car.overfender ? 0.085 : 0.045).map(([x, y]) => [side * surface.sAtX(x), y]);
      g.push(mesh(strip(surface.side, path, W, OUT, [0.07, 0.03]), 'trim'));
      handles.push(-surface.axle + 0.55);
    }
    // Flush door handles.
    const y = (s) => lerp(surface.base, surface.topAt(s), 0.84);
    for (const s0 of handles.map(surface.sAtX)) g.push(mesh(panel(surface.wall, band(s0, s0 + 0.17, (s) => y(s) - 0.011, (s) => y(s) + 0.011, 4).map(([s, v]) => [side * s, v]),
      { out: 0.004, rim: 0.004 }), 'trim'));
  }
  // Hood shut line: one continuous curve following the nose, from cowl to cowl.
  const end = surface.sAtX(car.shape.cowlX + 0.06);
  const hood = range(72, (t) => {
    const s = end * (2 * t - 1);
    const p = surface.wall.point(s, surface.topAt(s), -lerp(0.1, 0.15, Math.abs(2 * t - 1)));
    return [p[0], p[2]];
  });
  g.push(mesh(strip(surface.deck, hood, W, OUT, [0.1, 0.07]), 'trim'));

  const S = surface.S;
  g.push(...(surface.hasTrunk ? ducktail(surface, rb, d) : tailgateLines(surface, rb, d, W, OUT)));

  // Blank number plate between the tail lamps.
  const plateY = lerp(rb.seam(0), surface.topAt(S), 0.44);
  const ph = 0.06;
  const pw = 0.21;
  const rect = (w, h) => band(S - w, S + w, () => plateY - h, () => plateY + h, 4);
  g.push(
    mesh(panel(surface.wall, rect(pw + 0.02, ph + 0.014), { out: 0.003, rim: 0.003 }), 'trim'),
    mesh(panel(surface.wall, rect(pw, ph), { out: 0.008, rim: 0.005 }), 'rim'),
  );
  return g;
}

function cabinPanels(surface, car) {
  const c = car.shape.cabin;
  const { style } = car;
  const chart = surface.cabin;
  const a = c.frontX;
  const b = surface.cabinEnd;
  const shell = [[b, -1], [a, -1], [a, 1], [b, 1]];

  // Glass openings in (x, w).
  const wsBase = a - 0.03;
  const wsTop = c.headerX + 0.04;
  const wsW = (t) => lerp(0.76, 0.6, t ** 0.5);
  const windshield = [
    ...range(10, (t) => [lerp(wsBase, wsTop, t), -wsW(t)]),
    ...range(10, (t) => [wsTop + 0.05 * Math.sin(Math.PI * t) * 0.6, lerp(-wsW(1), wsW(1), t)]).slice(1, -1),
    ...range(10, (t) => [lerp(wsTop, wsBase, t), wsW(1 - t)]),
  ];
  // Rear glass: framed by paint all around, so the pillars run down into the trunk lid.
  const rgTop = surface.rearGlassX;
  const rgEnd = surface.rearGlassEnd;
  const rgW = (t) => lerp(0.55, 0.47, t);
  const rearGlass = rounded([[rgTop, rgW(0)], [rgEnd, rgW(1)], [rgEnd, -rgW(1)], [rgTop, -rgW(0)]], [0.09, 0.1, 0.1, 0.09], 6);
  const sgF = a - 0.2;
  const sgR = style.sideGlassEnd ?? lerp(c.peakX, b, 0.5);
  // Side glass: the upper edge falls in one line to a narrow rounded end at the rear pillar.
  const side = (k) => [
    ...range(14, (t) => [lerp(sgF, sgR, t), k * lerp(0.955, 0.93, t * t)]),
    ...range(20, (t) => {
      const u = lerp(sgR - 0.012, sgF - 0.02, t);
      const front = clamp((u - c.headerX) / (sgF - c.headerX), 0, 1);
      const rear = clamp((c.peakX + 0.1 - u) / (c.peakX + 0.1 - sgR), 0, 1);
      return [u, k * (0.67 + 0.19 * front ** 1.3 + 0.235 * rear ** 2)];
    }),
  ];
  // Long roof: the glass keeps its height and ends in a slanted rear edge.
  const tall = (k) => {
    const loop = [
      ...range(20, (t) => [lerp(sgF, sgR, t), lerp(0.975, 0.98, t)]),
      ...range(22, (t) => {
        const u = lerp(sgR + 0.13, sgF - 0.02, t);
        const front = clamp((u - c.headerX) / (sgF - c.headerX), 0, 1);
        return [u, 0.64 + 0.22 * front ** 1.3 + 0.05 * clamp((c.peakX - u) / (c.peakX - sgR), 0, 1) ** 2];
      }),
    ];
    const soft = loop.map((_, i) => (i === 20 || i === 21 ? 0.05 : 0));
    return rounded(loop, soft, 5).map(([u, w]) => [u, k * w]);
  };
  const glass = surface.hasTrunk ? side : tall;
  const holes = [windshield, rearGlass, glass(1), glass(-1)];
  const g = [mesh(panel(chart, shell, { holes, grid: [0.09, 0.07], rim: (x, w) => (Math.abs(w) < 0.999 ? 0.006 : 0) }), 'paint', 'roof')];
  for (const h of holes) g.push(mesh(panel(chart, h, { out: -0.004, grid: [0.09, 0.07] }), 'glass'));
  // Dark pillars in front of the side glass.
  for (const k of [1, -1]) {
    if (!surface.hasTrunk) {
      // A second post only where a quarter glass follows the rear door.
      const posts = [[style.pillarX - 0.03, 0.01, 0.06], ...(sgR < -surface.axle - 0.1 ? [[-surface.axle + 0.27, 0.05, 0.045]] : [])];
      for (const [u, lean, wide] of posts) g.push(mesh(strip(chart, range(6, (t) => [lerp(u, u + lean, t), k * lerp(0.975, 0.66, t)]), wide, -0.002, [0.09, 0.07]), 'trim'));
      continue;
    }
    g.push(mesh(strip(chart, range(6, (t) => [lerp(-0.56, -0.5, t), k * lerp(0.94, 0.68, t)]), 0.045, -0.002, [0.09, 0.07]), 'trim'));
  }
  if (style.roofRails) {
    const [r0, r1] = [surface.rearGlassX + 0.2, c.headerX - 0.1];
    for (const k of [1, -1]) {
      const rail = (u, t) => {
        const h = 0.034 * smoothstep(0, 0.07, Math.min(t, 1 - t));
        return [[-0.01, k * 0.5], [h, k * 0.505], [h, k * 0.53], [-0.01, k * 0.54]];
      };
      g.push(mesh(sweep(chart, r0, r1, rail, { steps: 30, ends: true }), 'trim', 'rail'));
    }
  }
  return g;
}

function mirror(surface, car, side) {
  const c = car.shape.cabin;
  const x = lerp(c.frontX, c.headerX, 0.4);
  const foot = surface.cabin.point(x, side * 0.95, 0);
  const shell = new THREE.SphereGeometry(1, 20, 14);
  const p = shell.attributes.position;
  const box = (v) => Math.sign(v) * Math.abs(v) ** 0.62;
  for (let i = 0; i < p.count; i++) {
    const u = box(p.getX(i));
    const v = box(p.getY(i));
    const w = box(p.getZ(i));
    // Flat glass side to the rear, rounded to the front, slimmer towards the tip.
    const fx = u < 0 ? u * 0.035 : u * 0.08 * (1 - 0.35 * w * side);
    p.setXYZ(i, fx - 0.03 * (w * side), v * 0.052 * (1 - 0.18 * w * side), w * 0.095);
  }
  shell.computeVertexNormals();
  const housing = mesh(shell, 'paint');
  const cx = x - 0.03;
  const cy = foot[1] + 0.07;
  const cz = foot[2] + side * 0.13;
  housing.position.set(cx, cy, cz);
  const glass = mesh(new THREE.PlaneGeometry(0.15, 0.072), 'glass');
  glass.rotation.y = -Math.PI / 2;
  glass.position.set(cx - 0.041, cy, cz);
  // Body-coloured foot: wide on the door, rising into the underside of the housing.
  const arm = new THREE.BoxGeometry(1, 1, 1);
  const q = arm.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const t = q.getZ(i) * side + 0.5; // 0 = door, 1 = housing
    const len = lerp(0.15, 0.07, t);
    const mid = lerp(foot[1] + 0.01, cy - 0.022, t);
    q.setXYZ(i, lerp(x - 0.01, cx + 0.012, t) + q.getX(i) * len, mid + q.getY(i) * lerp(0.05, 0.045, t), foot[2] + side * lerp(-0.05, 0.12, t));
  }
  arm.computeVertexNormals();
  return [housing, glass, mesh(arm, 'paint')];
}

// Dark inner structure: wheel wells, floor and backing behind the shut lines.
// It keeps every gap closed without placing a second shell under the bumpers.
function inner(surface, anchors, d) {
  const g = [];
  const { front_bumper: fb, rear_bumper: rb, side_skirt: sk } = anchors;
  const r = surface.archR;
  const deep = d.width / 2 - d.wheelWidth - 0.14;
  for (const cx of [surface.axle, -surface.axle]) {
    for (const side of [1, -1]) {
      // Slightly wider than the painted arch edge, so no light slips between the two.
      const q = r + 0.004;
      const arch = [[cx + q, surface.base], ...range(24, (t) => [cx + Math.cos(Math.PI * t) * q, d.wheelRadius + Math.sin(Math.PI * t) * q]), [cx - q, surface.base]];
      const pos = [];
      const idx = [];
      arch.forEach(([x, y], i) => {
        pos.push(...surface.wall.point(side * surface.sAtX(x), y, -RIM + 0.006), x, y, side * deep);
        if (i) idx.push(2 * i - 2, 2 * i, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i - 1);
      });
      const liner = new THREE.BufferGeometry();
      liner.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      liner.setIndex(idx);
      liner.computeVertexNormals();
      g.push(mesh(liner, 'trim', 'liner'));
      const wall = new THREE.ShapeGeometry(new THREE.Shape(arch.map(([x, y]) => new THREE.Vector2(x, y))));
      wall.translate(0, 0, side * deep);
      g.push(mesh(wall, 'trim', 'liner'));
    }
  }
  // Floor with wheel well notches.
  const rows = range(160, (t) => {
    const p = surface.wall.point(surface.S * t, surface.base, -RIM + 0.002);
    return [p[0], t === 0 || t === 1 ? 0 : p[2]];
  });
  const edgeZ = (x) => rows.reduce((m, p) => (Math.abs(p[0] - x) < Math.abs(m[0] - x) ? p : m))[1];
  const between = (hi, lo) => rows.filter((p) => p[0] < hi - 1e-4 && p[0] > lo + 1e-4);
  const notch = (ax) => [[ax + r, edgeZ(ax + r)], [ax + r, deep], [ax - r, deep], [ax - r, edgeZ(ax - r)]];
  const ax = surface.axle;
  const half = [...between(Infinity, ax + r), ...notch(ax), ...between(ax - r, -ax + r), ...notch(-ax), ...between(-ax - r, -Infinity)];
  const floorChart = { point: (x, z, out = 0) => [x, surface.base + 0.02 + 0.045 * clamp((-ax - r - x) / 0.3, 0, 1) + out, z] };
  g.push(mesh(panel(floorChart, [...half, ...half.slice(1, -1).reverse().map(([x, z]) => [x, -z])], { grid: [0.3, 0.3] }), 'trim', 'floor'));

  // Backing strips behind the seams.
  const H = 0.02;
  const back = -0.022;
  for (const b of [fb, rb]) {
    const s = b.seamEnd;
    g.push(mesh(panel(b.chart, band(-s, s, (a) => b.seam(a) - H, (a) => b.seam(a) + H, 24), { out: back, grid: [0.07, 0.05] }), 'trim', 'backing'));
  }
  for (const chart of sk.charts) {
    g.push(mesh(panel(chart, band(-sk.end, sk.end, (x) => sk.seam(x) - H, (x) => sk.seam(x) + H, 8), { out: back, grid: [0.1, 0.05] }), 'trim', 'backing'));
  }
  return g;
}

// Fixed part of the car: everything except the three kit slots.
export function buildBody(car, surface, anchors) {
  const d = car.dimensions;
  const ax = surface.axle;
  return [
    part('body', sidePanel(surface, anchors, d, car.style, 1), sidePanel(surface, anchors, d, car.style, -1), ...deckPanels(surface)),
    part('lamps', ...lamps(surface, anchors, car.style, 1), ...lamps(surface, anchors, car.style, -1)),
    part('details', ...details(surface, anchors, d, car)),
    ...(car.overfender ? [part('overfender', ...archTrim(surface, anchors, car, 'body'))] : []),
    part('cabin', ...cabinPanels(surface, car)),
    part('mirrors', ...mirror(surface, car, 1), ...mirror(surface, car, -1)),
    part('inner', ...inner(surface, anchors, d)),
    part('wheels', ...[ax, -ax].flatMap((x) => [1, -1].map((side) => buildWheel(d, x, side, car.style)))),
  ];
}
