// Small numeric helpers shared by the body and the kits.

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const gauss = (v, width) => Math.exp(-((v / width) ** 2));

// Index i so that xs[i] <= x <= xs[i + 1]; xs must be ascending.
export function segment(xs, x) {
  let lo = 0;
  let hi = xs.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= x) lo = mid;
    else hi = mid;
  }
  return lo;
}

// Monotone cubic interpolation (no overshoot). Constant outside the range.
export function curve(points) {
  const pts = [...points].sort((a, b) => a[0] - b[0]);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const n = xs.length;
  const d = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  const m = ys.map((_, i) => {
    if (i === 0) return d[0];
    if (i === n - 1) return d[n - 2];
    return d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  });
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    const i = segment(xs, x);
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i]
      + (3 * t2 - 2 * t3) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

// Same curve with every bend softened (Gaussian average). Reflections show even small
// kinks as stripes, so visible body sections use this instead of `curve`.
export function smoothCurve(points, sigma) {
  const base = curve(points);
  const xs = points.map((p) => p[0]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const e = (x1 - x0) * 1e-3;
  const s0 = (base(x0 + e) - base(x0)) / e;
  const s1 = (base(x1) - base(x1 - e)) / e;
  // Continue straight past both ends so the average does not flatten them.
  const ext = (x) => (x < x0 ? base(x0) + s0 * (x - x0) : x > x1 ? base(x1) + s1 * (x - x1) : base(x));
  const table = [];
  for (let i = 0; i <= 120; i++) {
    const x = lerp(x0, x1, i / 120);
    let sum = 0;
    let weight = 0;
    for (let k = -24; k <= 24; k++) {
      const w = gauss(k / 8, Math.SQRT2);
      sum += w * ext(x + (k / 8) * sigma);
      weight += w;
    }
    table.push([x, sum / weight]);
  }
  return curve(table);
}
