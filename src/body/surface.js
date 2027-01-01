import { clamp, curve, gauss, lerp, segment, smoothstep } from '../geometry/curve.js';

// Mathematical body surface. Everything visible on the car, including every kit part,
// is projected through these charts, so parts cannot drift away from the body.
//
// Axes: +X front, +Y up, Z width, meters.
//
// wall  (s, y)  s runs around the car in plan view: 0 = front centre, S = rear centre,
//               positive on the +Z side. Periodic, so parts may cross either centre line.
// deck  (x, z)  hood and trunk lid.
// cabin (x, w)  greenhouse, w = signed angle from the roof centre (0) to the beltline (1).

const SHOULDER = 0.05; // radius between wall and deck

// Superellipse quarter used for the nose and tail in plan view.
function outlinePoints(d) {
  const hl = d.length / 2;
  const hw = d.width / 2;
  const axle = d.wheelbase / 2;
  const pts = []; // [x, z, nx, nz]
  const end = (xa, n, sign) => {
    const a = hl - xa;
    const list = [];
    for (let i = 0; i <= 400; i++) {
      const t = (i / 400) * (Math.PI / 2);
      const u = Math.cos(t) ** (2 / n);
      const v = Math.sin(t) ** (2 / n);
      const gx = u ** (n - 1) / a;
      const gz = v ** (n - 1) / hw;
      const l = Math.hypot(gx, gz);
      list.push([sign * (xa + a * u), hw * v, (sign * gx) / l, gz / l]);
    }
    return list;
  };
  const xf = axle + 0.1;
  const xr = axle + 0.12;
  pts.push(...end(xf, 2.9, 1));
  // Flanks, slightly pinched at the doors.
  const pinch = 0.022;
  for (let i = 1; i < 120; i++) {
    const t = i / 120;
    const x = lerp(xf, -xr, t);
    const w = Math.sin(Math.PI * t) ** 2;
    const slope = (pinch * Math.PI * Math.sin(2 * Math.PI * t)) / (xf + xr);
    const l = Math.hypot(1, slope);
    pts.push([x, hw - pinch * w, -slope / l, 1 / l]);
  }
  pts.push(...end(xr, 3.5, -1).reverse());
  return pts;
}

export function createSurface(car) {
  const d = car.dimensions;
  const sh = car.shape;
  const hl = d.length / 2;
  const axle = d.wheelbase / 2;
  const base = d.rideHeight;
  const archR = d.wheelRadius + 0.05;

  const pts = outlinePoints(d);
  const ss = [0];
  for (let i = 1; i < pts.length; i++) {
    ss.push(ss[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const S = ss[ss.length - 1];

  const outline = (a) => {
    const i = segment(ss, a);
    const t = clamp((a - ss[i]) / (ss[i + 1] - ss[i]), 0, 1);
    return pts[i].map((v, k) => lerp(v, pts[i + 1][k], t));
  };

  // Height of the shoulder line along the car.
  const shoulder = curve([
    [hl, sh.shoulder.nose],
    [lerp(axle, hl, 0.5), lerp(sh.shoulder.nose, sh.shoulder.frontAxle, 0.62)],
    [axle, sh.shoulder.frontAxle],
    [sh.cowlX, sh.shoulder.cowl],
    [-axle, sh.shoulder.rearAxle],
    [-hl, sh.shoulder.tail],
  ]);

  // Section shapes, as inset from the widest line against relative height 0..1.
  const nose = curve([[0, 0.05], [0.2, 0.014], [0.42, 0], [0.7, 0.012], [0.86, 0.035], [1, 0.075]]);
  const tail = curve([[0, 0.075], [0.22, 0.03], [0.45, 0], [0.6, 0.006], [0.68, 0.034], [0.88, 0.03], [1, 0.006]]);
  const flank = curve([[0, 0.03], [0.22, 0.014], [0.5, 0], [0.66, 0.001], [0.73, 0.013], [0.88, 0.022], [1, 0.045]]);
  const rel = (y, top) => (y - base) / (top - base);

  const inset = (x, nx, nz, y) => {
    const end = nx > 0 ? nose(rel(y, sh.shoulder.nose)) : tail(rel(y, sh.shoulder.tail));
    const t = rel(y, shoulder(x));
    // Scooped doors between the wheels.
    const scoop = 0.016 * gauss(t - 0.36, 0.2) * smoothstep(axle - archR - 0.02, axle - archR - 0.4, Math.abs(x));
    return nx * nx * end + nz * nz * (flank(t) + scoop);
  };

  const wrap = (s) => {
    const m = ((((s + S) % (2 * S)) + 2 * S) % (2 * S)) - S;
    return [Math.abs(m), m < 0 ? -1 : 1];
  };

  const wall = {
    point(s, y, out = 0) {
      const [a, side] = wrap(s);
      const [x, z, nx, nz] = outline(a);
      const k = out - inset(x, nx, nz, y);
      return [x + nx * k, y, side * (z + nz * k)];
    },
  };

  // Outline lookups, all for the +Z side.
  const sAtX = (x) => {
    let lo = 0;
    let hi = S;
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2;
      if (outline(m)[0] > x) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  };
  const sAtZ = (z, rear = false) => {
    let lo = 0;
    let hi = S / 2;
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2;
      if (outline(rear ? S - m : m)[1] < z) lo = m;
      else hi = m;
    }
    return rear ? S - lo : lo;
  };
  const topAt = (s) => shoulder(outline(wrap(s)[0])[0]);

  // Deck edge: where the shoulder radius ends.
  const edge = [];
  const N = 150;
  for (let i = 0; i <= N; i++) {
    const s = (S * i) / N;
    const p = wall.point(s, topAt(s), -SHOULDER);
    edge.push([p[0], topAt(s) + SHOULDER, i === 0 || i === N ? 0 : p[2]]);
  }
  const back = [...edge].reverse();
  const ex = back.map((p) => p[0]);
  const edgeAt = (x) => {
    const i = segment(ex, x);
    const t = clamp((x - ex[i]) / (ex[i + 1] - ex[i] || 1), 0, 1);
    return [lerp(back[i][1], back[i + 1][1], t), lerp(back[i][2], back[i + 1][2], t)];
  };
  const deckY = (x, z) => {
    const [y, half] = edgeAt(x);
    const q = clamp(1 - (z / Math.max(half, 1e-4)) ** 2, 0, 1);
    const ends = smoothstep(0, 0.5, Math.min(ex[ex.length - 1] - x, x - ex[0]));
    const fender = gauss(Math.abs(z) / Math.max(half, 0.2) - 0.74, 0.17) * gauss(x - axle, 0.5);
    return y + ends * q * (0.022 + 0.05 * fender);
  };
  const deck = { point: (x, z, out = 0) => [x, deckY(x, z) + out, z] };

  // Shoulder radius, joining wall and deck. Chart (s, t) with t from 0 to 1.
  const lean = 0.3;
  const shoulderBand = {
    point(s, t, out = 0) {
      const th = lerp(lean, Math.PI / 2, t);
      const k = (Math.cos(lean) - Math.cos(th)) / Math.cos(lean);
      const h = (Math.sin(th) - Math.sin(lean)) / (1 - Math.sin(lean));
      const y = topAt(s);
      const p = wall.point(s, y, -SHOULDER * k + out * Math.cos(th));
      p[1] = y + SHOULDER * h + out * Math.sin(th);
      return p;
    },
  };

  // Greenhouse: roof line along the centre, superellipse section across.
  const c = sh.cabin;
  const beltY = (x) => edgeAt(x)[0] - 0.02;
  const roof = curve([
    [c.frontX, beltY(c.frontX)],
    [lerp(c.frontX, c.headerX, 0.5), lerp(beltY(c.frontX), c.height, 0.575)],
    [c.headerX, c.height - 0.035],
    [c.peakX, c.height],
    [lerp(c.peakX, c.rearX, 0.45), c.height - 0.3 * (c.height - beltY(c.rearX)) * (c.rearFullness ?? 1)],
    [c.rearX, beltY(c.rearX)],
  ]);
  const hw = d.width / 2;
  const cabinHalf = curve([
    [c.frontX, hw - 0.2], [c.headerX, hw - 0.135], [c.peakX - 0.3, hw - 0.135], [c.rearX, hw - 0.3],
  ]);
  const cabin = {
    point(x, w, out = 0) {
      const raw = (u, v) => {
        const th = Math.abs(v) * (Math.PI / 2);
        const e = 2 / 2.5;
        const y0 = beltY(u);
        return [u, y0 + Math.max(0, roof(u) - y0) * Math.cos(Math.min(th, 1.5707)) ** e, Math.sign(v) * cabinHalf(u) * Math.sin(th) ** e];
      };
      const p = raw(x, w);
      if (!out) return p;
      const e = 0.01;
      const a0 = raw(x - e, w), a1 = raw(x + e, w), b0 = raw(x, w - e), b1 = raw(x, w + e);
      const a = a1.map((v, i) => v - a0[i]);
      const b = b1.map((v, i) => v - b0[i]);
      const n = [b[1] * a[2] - b[2] * a[1], b[2] * a[0] - b[0] * a[2], b[0] * a[1] - b[1] * a[0]];
      const l = Math.hypot(...n) || 1;
      return p.map((v, i) => v + (n[i] / l) * out);
    },
  };

  return {
    S, base, archR, axle, hl, shoulder, topAt, sAtX, sAtZ, outline, wall, deck, shoulderBand, cabin, edge, edgeAt, beltY, roof,
  };
}
