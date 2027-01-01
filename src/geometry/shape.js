import { lerp } from './curve.js';

// Move a closed flat outline outwards by d.
export function grow(loop, d) {
  const turn = Math.sign(loop.reduce((s, p, i) => {
    const q = loop[(i + 1) % loop.length];
    return s + p[0] * q[1] - q[0] * p[1];
  }, 0));
  return loop.map((p, i) => {
    const a = loop[(i + loop.length - 1) % loop.length];
    const b = loop[(i + 1) % loop.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] + (turn * d * (b[1] - a[1])) / l, p[1] - (turn * d * (b[0] - a[0])) / l];
  });
}

// Round the corners of a flat outline. radius may be a number or one value per corner.
export function rounded(points, radius, steps = 5) {
  return points.flatMap((p, i) => {
    const a = points[(i + points.length - 1) % points.length];
    const b = points[(i + 1) % points.length];
    const r = Array.isArray(radius) ? radius[i] : radius;
    if (r <= 0) return [p];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]);
    const lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ra = Math.min(r, la * 0.48);
    const rb = Math.min(r, lb * 0.48);
    const s = [lerp(p[0], a[0], ra / la), lerp(p[1], a[1], ra / la)];
    const e = [lerp(p[0], b[0], rb / lb), lerp(p[1], b[1], rb / lb)];
    return Array.from({ length: steps + 1 }, (_, k) => {
      const t = k / steps;
      const u = 1 - t;
      return [u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]];
    });
  });
}
