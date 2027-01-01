import * as THREE from 'three';

// Flat meshing of an outline with holes on a grid. The outline is cut into columns, then
// into cells, and each cell is triangulated on its own. Grid lines are nudged so that they
// never touch an outline point: every cut is then a clean crossing, neighbouring cells share
// exactly the same points, and the curved result has no cracks.

const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

export const signedArea = (loop) => loop.reduce((s, p, i) => {
  const q = loop[(i + 1) % loop.length];
  return s + (p[0] * q[1] - q[0] * p[1]) / 2;
}, 0);

// Grid line positions, roughly `step` apart, each as far as possible from the given values.
function gridLines(values, step) {
  const sorted = [...values].sort((a, b) => a - b);
  const clearance = (v) => {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (sorted[m] < v) lo = m + 1;
      else hi = m;
    }
    return Math.min(v - (sorted[lo - 1] ?? -Infinity), (sorted[lo] ?? Infinity) - v);
  };
  const lines = [];
  const max = sorted[sorted.length - 1];
  for (let k = Math.floor(sorted[0] / step) + 1; k * step < max; k++) {
    let best = null;
    let room = 1e-6;
    for (let j = 0; j <= 24; j++) {
      // Try the regular position first and move away only when it gains something.
      const v = (k + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 0.018) * step;
      if (v <= sorted[0] || v >= max) continue;
      const c = Math.min(clearance(v), step * 0.06);
      if (c > room * 1.001) { room = c; best = v; }
    }
    if (best !== null) lines.push(best);
  }
  return lines;
}

const crossing = (p, q, axis, value) => {
  const t = (value - p[axis]) / (q[axis] - p[axis]);
  const c = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  c[axis] = value;
  return c;
};

// Split loops (outer counter-clockwise, holes clockwise) at axis = value.
function split(loops, axis, value) {
  const lo = [];
  const hi = [];
  const next = [new Map(), new Map()]; // successor of each point on the low and high side
  const hits = [];
  const starts = [[], []];
  for (const loop of loops) {
    const side = loop.map((p) => (p[axis] < value ? 0 : 1));
    if (side.every((s) => s === side[0])) {
      (side[0] ? hi : lo).push(loop);
      continue;
    }
    loop.forEach((p, i) => {
      const j = (i + 1) % loop.length;
      const q = loop[j];
      starts[side[i]].push(p);
      if (side[i] === side[j]) next[side[i]].set(p, q);
      else {
        const c = crossing(p, q, axis, value);
        next[side[i]].set(p, c);
        next[side[j]].set(c, q);
        hits.push({ c, leaves: side[i] });
      }
    });
  }
  // Crossings pair up along the cut: the span between each pair is inside the outline.
  const other = 1 - axis;
  hits.sort((a, b) => a.c[other] - b.c[other]);
  for (let i = 0; i + 1 < hits.length; i += 2) {
    const [a, b] = [hits[i], hits[i + 1]];
    next[a.leaves].set(a.c, b.c);
    next[b.leaves].set(b.c, a.c);
  }
  [lo, hi].forEach((out, s) => {
    const used = new Set();
    for (const first of starts[s]) {
      if (used.has(first)) continue;
      const ring = [];
      for (let p = first; p && !used.has(p); p = next[s].get(p)) {
        used.add(p);
        ring.push(p);
      }
      if (ring.length > 2) out.push(ring);
    }
  });
  return [lo, hi];
}

function slabs(loops, axis, lines) {
  const out = [];
  let rest = loops;
  for (const v of lines) {
    if (!rest.length) break;
    const [lo, hi] = split(rest, axis, v);
    if (lo.length) out.push(lo);
    rest = hi;
  }
  if (rest.length) out.push(rest);
  return out;
}

// Ear clipping that keeps points lying on straight edges, and prefers well shaped ears.
function earClip(loop) {
  const ring = [...loop];
  const out = [];
  while (ring.length > 3) {
    const n = ring.length;
    let best = -1;
    let score = 0;
    for (let i = 0; i < n; i++) {
      const a = ring[(i + n - 1) % n];
      const b = ring[i];
      const c = ring[(i + 1) % n];
      const area = cross(a, b, c);
      if (area <= 1e-13) continue;
      const blocked = ring.some((p) => p !== a && p !== b && p !== c
        && cross(a, b, p) >= -1e-13 && cross(b, c, p) >= -1e-13 && cross(c, a, p) >= -1e-13);
      if (blocked) continue;
      const len = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]), Math.hypot(c[0] - b[0], c[1] - b[1]), Math.hypot(a[0] - c[0], a[1] - c[1]));
      if (area / (len * len) > score) { score = area / (len * len); best = i; }
    }
    if (best < 0) return [...out, ...earcut([ring])];
    out.push([ring[(best + n - 1) % n], ring[best], ring[(best + 1) % n]]);
    ring.splice(best, 1);
  }
  out.push(ring);
  return out;
}

function earcut(loops) {
  const flat = loops.flat();
  const v = loops.map((l) => l.map((p) => new THREE.Vector2(p[0], p[1])));
  return THREE.ShapeUtils.triangulateShape(v[0], v.slice(1)).map((f) => {
    const t = f.map((i) => flat[i]);
    return cross(...t) < 0 ? [t[0], t[2], t[1]] : t;
  });
}

const inside = (p, loop) => {
  let hit = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [a, b] = [loop[i], loop[j]];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
};

// Returns { triangles, lines }. Triangles are counter-clockwise point triples in (a, b).
export function gridMesh(loops, grid) {
  const oriented = loops.map((l, i) => {
    const ccw = signedArea(l) > 0;
    return ccw === (i === 0) ? l : [...l].reverse();
  });
  const all = oriented.flat();
  const la = gridLines(all.map((p) => p[0]), grid[0]);
  // Also keep the second set of lines away from the points made by the first cut.
  const bs = all.map((p) => p[1]);
  for (const l of oriented) {
    l.forEach((p, i) => {
      const q = l[(i + 1) % l.length];
      for (const v of la) if (p[0] < v !== q[0] < v) bs.push(crossing(p, q, 0, v)[1]);
    });
  }
  const lb = gridLines(bs, grid[1]);

  const triangles = [];
  for (const column of slabs(oriented, 0, la)) {
    for (const cell of slabs(column, 1, lb)) {
      const solids = cell.filter((l) => signedArea(l) > 0);
      const holes = cell.filter((l) => signedArea(l) <= 0);
      for (const s of solids) {
        const own = holes.filter((h) => inside(h[0], s));
        triangles.push(...(own.length ? earcut([s, ...own]) : earClip(s)));
      }
    }
  }
  return { triangles, lines: [la, lb] };
}

// Split a segment at every grid line it crosses.
export function splitEdge(p, q, lines) {
  const ts = [0, 1];
  for (const axis of [0, 1]) {
    for (const v of lines[axis]) {
      if (p[axis] < v !== q[axis] < v) ts.push((v - p[axis]) / (q[axis] - p[axis]));
    }
  }
  return ts.sort((a, b) => a - b).map((t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
}
