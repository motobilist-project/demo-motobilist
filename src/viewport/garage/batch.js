import * as THREE from 'three';

// Collects many small shapes into one geometry with baked light, so a whole wall is a single
// draw call. The car uses matcaps and ignores lights; the garage is unlit too, and every
// vertex gets its grey tone here once.

const LAMPS = [[-1.35, 3.3, -1.45], [1.35, 3.3, -1.45], [-1.35, 3.3, 1.45], [1.35, 3.3, 1.45]];

const linear = (v) => (v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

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
  const idx = [];
  const boxes = []; // one per object, used by the checks
  let box = null;
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const local = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);

  // tone: sRGB grey 0..1, or (x, y, z) => grey in local coordinates. glow: ignore the light.
  // Triangles turned to the wall further than `back`, or lying on the floor, are never seen
  // and left out: the camera is always on the room's side of a visible wall. `small` leaves out
  // triangles below that area (m2), for parts that are only seen from far away.
  const tri = new THREE.Triangle();
  function add(geometry, tone, { at = [0, 0, 0], turn = [0, 0, 0], matrix, glow = false, alpha, back = -0.98, small = 0 } = {}) {
    local.compose(p.set(...at), quat.setFromEuler(euler.set(...turn)), one);
    if (matrix) local.multiply(matrix);
    const world = place.clone().multiply(local);
    const normals = new THREE.Matrix3().getNormalMatrix(world);
    const { position, normal } = geometry.attributes;
    const first = pos.length / 3;
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      const t = typeof tone === 'function' ? tone(p.x, p.y, p.z) : tone;
      p.applyMatrix4(world);
      n.fromBufferAttribute(normal, i).applyMatrix3(normals).normalize();
      pos.push(p.x, p.y, p.z);
      const v = linear(Math.min(1, glow ? t : t * lightAt(p, n)));
      col.push(v, v, v, alpha ? alpha(i) : 1);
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
      g.setIndex(idx);
      return g;
    },
  };
  return api;
}
