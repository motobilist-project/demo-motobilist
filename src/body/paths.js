import { lerp } from '../geometry/curve.js';

// Small helpers for drawing outlines.
export const lerp2 = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];
export const range = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));

// Band between two heights, following a pair of edge functions.
export const band = (s0, s1, lo, hi, n = 10) => [
  ...range(n, (t) => { const s = lerp(s0, s1, t); return [s, lo(s, t)]; }),
  ...range(n, (t) => { const s = lerp(s1, s0, t); return [s, hi(s, 1 - t)]; }),
];
