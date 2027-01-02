import * as THREE from 'three';
import { WEAR } from './paint.js';

// Collects many small shapes into one geometry with baked light, so a whole wall is a single
// draw call. The car uses matcaps and ignores lights; the garage is unlit too, and every
// vertex gets its colour here once. Wear (stains, grain, scratches) comes from one small picture
// laid over every object, so each vertex also gets a place on that picture.

const LAMPS = [[-1.35, 3.3, -1.45], [1.35, 3.3, -1.45], [-1.35, 3.3, 1.45], [1.35, 3.3, 1.45]];

const linear = (v) => (v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

// Warm work light and the dusk that comes in under the roller door: [position, colour, reach, strength].
const TINTS = [[[-3.6, 1.95, -1.1], [1, 0.62, 0.3], 1.5, 0.75], [[4.3, 0.55, 0], [1, 0.5, 0.27], 1.9, 0.6]];
function tintAt(p, n) {
  const out = [0, 0, 0];
  for (const [[x, y, z], c, reach, strength] of TINTS) {
    const [dx, dy, dz] = [x - p.x, y - p.y, z - p.z];
    const d = Math.hypot(dx, dy, dz) || 1;
    const k = (strength * (0.35 + 0.65 * Math.max(0, (dx * n.x + dy * n.y + dz * n.z) / d))) / (1 + (d / reach) ** 3);
    for (let i = 0; i < 3; i++) out[i] += k * c[i];
  }
  return out;
}
// Brightness of a surface at p with normal n, from the four hanging lamps.
function lightAt(p, n) {
  let sum = 0.5 + 0.1 * n.y;
  for (const [x, y, z] of LAMPS) {
    const [dx, dy, dz] = [x - p.x, y - p.y, z - p.z];
    const d = Math.hypot(dx, dy, dz);
    sum += (0.62 * Math.max(0, (dx * n.x + dy * n.y + dz * n.z) / d)) / (1 + (d / 3) ** 2);
  }
  return sum;
}

// `place` moves the local drawing (x along the wall, y up, z into the room) into the garage.
export function createBatch(place = new THREE.Matrix4()) {
  const pos = [];
  const col = [];
  const uv = [];
  const idx = [];
  const boxes = []; // one per object, used by the checks
  let box = null;
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const local = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);

  // tone: sRGB grey 0..1, sRGB [r, g, b], or (x, y, z) => one of those in local coordinates.
  // glow: ignore the light. surface: 'worn', 'wood' (grain along x) or 'clean'.
  // Triangles turned to the wall further than `back`, or lying on the floor, are never seen
  // and left out: the camera is always on the room's side of a visible wall. `small` leaves out
  // triangles below that area (m2), for parts that are only seen from far away.
  const tri = new THREE.Triangle();
  function add(geometry, tone, { at = [0, 0, 0], turn = [0, 0, 0], matrix, glow = false, alpha, back = -0.98, small = 0, surface = glow ? 'clean' : 'worn' } = {}) {
    local.compose(p.set(...at), quat.setFromEuler(euler.set(...turn)), one);
    if (matrix) local.multiply(matrix);
    const world = place.clone().multiply(local);
    const normals = new THREE.Matrix3().getNormalMatrix(world);
    const turned = new THREE.Matrix3().getNormalMatrix(local);
    const shift = (at[0] * 0.37 + at[1] * 0.61 + at[2] * 0.83) % 1; // no two objects alike
    const { position, normal } = geometry.attributes;
    const first = pos.length / 3;
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      const t = typeof tone === 'function' ? tone(p.x, p.y, p.z) : tone;
      // Lay the wear on from the side the surface faces.
      n.fromBufferAttribute(normal, i).applyMatrix3(turned);
      tri.a.copy(p).applyMatrix4(local);
      const [nx, ny, nz] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
      const [s, t2] = nx > ny && nx > nz ? [tri.a.z, tri.a.y] : ny > nz ? [tri.a.x, tri.a.z] : [tri.a.x, tri.a.y];
      if (surface === 'clean') uv.push(0.005, 0.005);
      else if (surface === 'wood') uv.push((s * 0.14) / WEAR + shift, (t2 * 2.2) / WEAR + shift);
      else uv.push(s / WEAR + shift, t2 / WEAR + shift);
      p.applyMatrix4(world);
      n.fromBufferAttribute(normal, i).applyMatrix3(normals).normalize();
      pos.push(p.x, p.y, p.z);
      const rgb = typeof t === 'number' ? [t, t, t] : t;
      const even = glow ? 1 : lightAt(p, n);
      const warm = glow ? [0, 0, 0] : tintAt(p, n);
      for (let c = 0; c < 3; c++) col.push(linear(Math.min(1, rgb[c] * (even + warm[c]))));
      col.push(alpha ? alpha(i) : 1);
      if (alpha === undefined) box?.expandByPoint(p);
    }
    const count = geometry.index?.count ?? position.count;
    for (let i = 0; i < count; i += 3) {
      const [a, b, c] = [i, i + 1, i + 2].map((k) => (geometry.index ? geometry.index.getX(k) : k));
      tri.setFromAttributeAndIndices(position, a, b, c);
      for (const q of [tri.a, tri.b, tri.c]) q.applyMatrix4(local);
      tri.getNormal(n);
      if (n.z < back || (n.y < -0.98 && tri.a.y < 0.15) || tri.getArea() < small) continue;
      idx.push(first + a, first + b, first + c);
    }
    geometry.dispose();
  }

  const api = {
    add,
    boxes,
    // Everything drawn inside fn counts as one object.
    object(name, fn) {
      box = new THREE.Box3();
      fn();
      boxes.push({ name, box });
      box = null;
    },
    // Box standing on y.
    block(w, h, d, x, y, z, tone, options = {}) {
      add(new THREE.BoxGeometry(w, h, d), tone, { at: [x, y + h / 2, z], ...options });
    },
    // Round bar centred on its position. axis: x, y or z.
    round(r, length, x, y, z, tone, { axis = 'y', seg = 10, r2 = r, open = false, ...rest } = {}) {
      const turn = { x: [0, 0, Math.PI / 2], y: [0, 0, 0], z: [Math.PI / 2, 0, 0] }[axis];
      add(new THREE.CylinderGeometry(r2, r, length, seg, 1, open), tone, { at: [x, y, z], turn, ...rest });
    },
    // Soft dark spot on the floor.
    shadow(x, z, rx, rz, strength = 0.55) {
      const seg = 14;
      const g = new THREE.RingGeometry(0.001, 1, seg, 2);
      g.rotateX(-Math.PI / 2).scale(rx, 1, rz);
      const row = seg + 1;
      add(g, 0.02, { at: [x, 0.004, z], glow: true, alpha: (i) => [strength, strength * 0.7, 0][Math.floor(i / row)] });
    },
    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      return g;
    },
  };
  return api;
}
