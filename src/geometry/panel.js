import * as THREE from 'three';
import { gridMesh, signedArea, splitEdge } from './cells.js';

// A "chart" maps flat coordinates onto a curved car surface:
//   chart.point(a, b, out) -> [x, y, z], where `out` is the offset along the outward normal.
// Panels are drawn as flat outlines with holes in (a, b) and then projected, so any
// part drawn this way follows the body exactly, whatever the car's dimensions are.

const num = (v, a, b) => (typeof v === 'function' ? v(a, b) : v);

function normalAt(chart, a, b, out) {
  const e = 0.004;
  const p = (u, v) => chart.point(u, v, num(out, u, v));
  const a0 = p(a - e, b), a1 = p(a + e, b), b0 = p(a, b - e), b1 = p(a, b + e);
  const ax = a1[0] - a0[0], ay = a1[1] - a0[1], az = a1[2] - a0[2];
  const bx = b1[0] - b0[0], by = b1[1] - b0[1], bz = b1[2] - b0[2];
  // db x da points outward, except on charts marked with `flip`.
  const n = [by * az - bz * ay, bz * ax - bx * az, bx * ay - by * ax];
  const l = (Math.hypot(...n) || 1) * (chart.flip ? -1 : 1);
  return [n[0] / l, n[1] / l, n[2] / l];
}

function clean(loop) {
  return loop.filter((p, i) => {
    const q = loop[(i + loop.length - 1) % loop.length];
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-5;
  });
}

// Every meshed panel can be audited by scripts/check.mjs: flat area meshed against area drawn.
export const audit = { enabled: false, worst: 0 };

// Curved sheet with holes. Options:
//   out   offset from the chart surface, number or (a, b) => number (used for sculpting)
//   grid  [da, db] tessellation step
//   rim   depth of the folded edge along all borders, number or (a, b) => number
//   holeRim  same, for the hole borders only (deeper intakes)
//   skipRim(p, q) => true leaves a border edge open (for example on the centre line)
export function panel(chart, outline, { holes = [], out = 0, grid = [0.06, 0.05], rim = 0, holeRim = rim, skipRim } = {}) {
  const loops = [outline, ...holes].map(clean);
  const { triangles, lines } = gridMesh(loops, grid);
  if (audit.enabled) {
    const drawn = loops.reduce((s, l, i) => s + (i ? -1 : 1) * Math.abs(signedArea(l)), 0);
    const meshed = triangles.reduce((s, t) => s + signedArea(t), 0);
    audit.worst = Math.max(audit.worst, Math.abs(drawn - meshed));
  }
  const pos = [];
  const nor = [];
  const uv = []; // flat coordinates in metres, used by the grille texture
  const idx = [];
  const ids = new Map();
  const vertex = (p) => {
    const [a, b] = p;
    const key = `${a.toFixed(7)},${b.toFixed(7)}`;
    if (!ids.has(key)) {
      ids.set(key, pos.length / 3);
      pos.push(...chart.point(a, b, num(out, a, b)));
      nor.push(...normalAt(chart, a, b, out));
      uv.push(a, b);
    }
    return ids.get(key);
  };
  for (const [i, j, k] of triangles) {
    if (chart.flip) idx.push(vertex(i), vertex(j), vertex(k));
    else idx.push(vertex(i), vertex(k), vertex(j));
  }

  if (rim || holeRim) {
    loops.forEach((loop, li) => {
      const depth = li ? holeRim : rim;
      for (let i = 0; i < loop.length; i++) {
        const p = loop[i];
        const q = loop[(i + 1) % loop.length];
        if (skipRim?.(p, q)) continue;
        const pts = splitEdge(p, q, lines);
        for (let k = 0; k < pts.length - 1; k++) {
          const quad = [pts[k], pts[k + 1]].flatMap(([a, b]) => {
            const o = num(out, a, b);
            return [chart.point(a, b, o), chart.point(a, b, o - num(depth, a, b))];
          });
          pushQuad(pos, nor, idx, quad[0], quad[2], quad[3], quad[1]);
          while (uv.length / 2 < pos.length / 3) uv.push(...pts[k]);
        }
      }
    });
  }
  const g = toGeometry(pos, nor, idx);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

function pushQuad(pos, nor, idx, a, b, c, d) {
  const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const w = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
  const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  const l = Math.hypot(...n);
  if (l < 1e-12) return;
  const i = pos.length / 3;
  pos.push(...a, ...b, ...c, ...d);
  for (let k = 0; k < 4; k++) nor.push(n[0] / l, n[1] / l, n[2] / l);
  idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
}

function toGeometry(pos, nor, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

const faceNormal = (a, b, c, d) => {
  const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const w = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
  const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  const l = Math.hypot(...n) || 1;
  return n.map((v) => v / l);
};

// Solid bar: a closed cross-section [[out, b], ...] carried along a chart from a0 to a1.
// The section may be a function (a, t), as long as the point count stays the same.
// Shading is smooth along the bar and crisp across its edges. `ends` puts more steps near
// both ends, for sections that change shape there. `marks` adds steps at exact positions,
// for sections with a corner.
export function sweep(chart, a0, a1, section, { steps = 24, ends = false, marks = [] } = {}) {
  const at = (a, t) => (typeof section === 'function' ? section(a, t) : section);
  const rows = [];
  const ts = Array.from({ length: steps + 1 }, (_, i) => (ends ? (1 - Math.cos((Math.PI * i) / steps)) / 2 : i / steps));
  if (marks.length) {
    ts.push(...marks.map((a) => (a - a0) / (a1 - a0)).filter((t) => t > 0 && t < 1));
    ts.sort((p, q) => p - q);
    steps = ts.length - 1;
  }
  for (const t of ts) {
    const a = a0 + (a1 - a0) * t;
    rows.push(at(a, t).map(([out, b]) => chart.point(a, b, out)));
  }
  const pos = [];
  const nor = [];
  const idx = [];
  const n = rows[0].length;
  for (let j = 0; j < n; j++) {
    const k = (j + 1) % n;
    const faces = [];
    for (let i = 0; i < steps; i++) faces.push(faceNormal(rows[i][j], rows[i + 1][j], rows[i + 1][k], rows[i][k]));
    const first = pos.length / 3;
    for (let i = 0; i <= steps; i++) {
      const [p, q] = [faces[Math.max(0, i - 1)], faces[Math.min(steps - 1, i)]];
      const m = p.map((v, c) => v + q[c]);
      const l = Math.hypot(...m) || 1;
      pos.push(...rows[i][j], ...rows[i][k]);
      for (let r = 0; r < 2; r++) nor.push(m[0] / l, m[1] / l, m[2] / l);
      if (i < steps) {
        const v = first + 2 * i;
        idx.push(v, v + 2, v + 3, v, v + 3, v + 1);
      }
    }
  }
  const cap = THREE.ShapeUtils.triangulateShape(at(a0, 0).map((p) => new THREE.Vector2(p[0], p[1])), []);
  for (const row of [rows[0], rows[steps]]) {
    for (const f of cap) pushQuad(pos, nor, idx, row[f[0]], row[f[1]], row[f[2]], row[f[2]]);
  }
  return toGeometry(pos, nor, idx);
}

// Thin line drawn as a flat strip on a chart (shut lines, door edges).
export function strip(chart, path, width, out, grid) {
  const left = [];
  const right = [];
  path.forEach((p, i) => {
    const a = path[Math.max(0, i - 1)];
    const b = path[Math.min(path.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = (-(b[1] - a[1]) / l) * (width / 2);
    const ny = ((b[0] - a[0]) / l) * (width / 2);
    left.push([p[0] + nx, p[1] + ny]);
    right.push([p[0] - nx, p[1] - ny]);
  });
  return panel(chart, [...left, ...right.reverse()], { out, grid });
}
