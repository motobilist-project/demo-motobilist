import * as THREE from 'three';
import { createBatch } from './batch.js';
import { createBay, createFloor, VOID } from './floor.js';
import { compressor, fiberglassBench, jackAndStands, kitRack, lamps, mouldShelf, pegboard, respirator, rollerDoor, ROOM, SHELF, SIGN, socket, tireRack, toolCabinet, wall, wallSign, wallSkirts, workLight } from './props.js';

// Body kit workshop around the car. Built once; changing the car only moves the bay lines.
//
// The room is an open dollhouse: a wall is shown only while the camera is on the opposite
// half of the room, so nothing can ever stand between the camera and the car. Floor-standing
// objects fade out as well when the view is lined up with the car, to keep its outline clean.

// Name -> [centre, turn, direction into the room]. The car points to +x.
const WALLS = {
  back: [[0, 0, -ROOM.z], 0, [0, 1]],
  front: [[0, 0, ROOM.z], Math.PI, [0, -1]],
  tail: [[-ROOM.x, 0, 0], Math.PI / 2, [1, 0]],
  door: [[ROOM.x, 0, 0], -Math.PI / 2, [-1, 0]],
};
const NIGHT = parseInt(VOID.slice(1, 3), 16) / 255;

const CONTENT = {
  back: {
    fixed(b) {
      wall(b, ROOM.x, NIGHT, { lights: [[-1.4, 2.6, 1], [1.4, 2.6, 1]], cast: [[-4, 4, SHELF - 0.03]] });
      kitRack(b);
      socket(b, 0.35);
    },
    loose(b) {
      toolCabinet(b, 2.6);
      jackAndStands(b, -3.3);
    },
  },
  tail: {
    fixed(b) {
      wall(b, ROOM.z, NIGHT, { lights: [[-1, 2.1, 1.1], [1.8, 2.6, 0.7]], cast: [[-2.1, 2.3, SHELF - 0.03]] });
      mouldShelf(b, 0.1);
    },
    loose(b) {
      fiberglassBench(b, -0.85);
      pegboard(b, -0.95, 1.28);
      respirator(b, 0.25, 1.62);
      workLight(b, 1.15, 0.6);
      compressor(b, 2.55);
    },
  },
  door: {
    fixed(b) {
      wall(b, ROOM.z, NIGHT, { lights: [[-2.6, 2.3, 0.8], [2.6, 2.3, 0.8]] });
      rollerDoor(b, 3.1, 1.3);
    },
    loose() {},
  },
  front: {
    fixed(b) {
      wall(b, ROOM.x, NIGHT, { lights: [[-1.4, 2.4, 1], [1.6, 2.4, 1]] });
      socket(b, -0.9);
    },
    loose(b) {
      tireRack(b, -2.5);
      tireRack(b, 1.6);
    },
  },
};

export function createGarage() {
  const root = new THREE.Group();
  root.name = 'garage';
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, dithering: true });
  const solid = (batch, name) => {
    const m = new THREE.Mesh(batch.build(), material.clone());
    m.name = name;
    m.renderOrder = 2;
    root.add(m);
    return m;
  };

  const floor = createFloor();
  const { bay, fit } = createBay(material);
  bay.renderOrder = 1;
  root.add(floor, bay);

  const boxes = []; // { name, mesh, box } for the checks
  const walls = Object.entries(WALLS).map(([name, [at, turn, inward]]) => {
    const place = new THREE.Matrix4().makeRotationY(turn).setPosition(...at);
    const parts = ['fixed', 'loose'].map((kind) => {
      const b = createBatch(place);
      CONTENT[name][kind](b);
      boxes.push(...b.boxes.map((o) => ({ ...o, mesh: `${name}-${kind}` })));
      const m = solid(b, `${name}-${kind}`);
      if (!m.geometry.index.count) m.removeFromParent();
      return m;
    });
    return { name, inward, fixed: parts[0], loose: parts[1] };
  });
  // The sign and the skirts slide along the back wall, see SIGN.
  const onBack = new THREE.Matrix4().setPosition(...WALLS.back[0]);
  const [sign, skirts] = [['sign', wallSign], ['skirts', wallSkirts]].map(([name, make]) => {
    const b = createBatch(onBack);
    make(b);
    const m = solid(b, name);
    for (const { name: object, box } of b.boxes) {
      for (const spot of [SIGN.wide, SIGN.front, SIGN.frontShort, SIGN.side, SIGN.rear]) {
        boxes.push({ name: object, mesh: name, box: box.clone().translate(new THREE.Vector3(spot[name], 0, 0)) });
      }
    }
    return m;
  });
  const hang = (spot) => {
    const k = spot.width / SIGN.width;
    sign.scale.set(k, k, 1);
    sign.position.set(spot.sign, SIGN.y * (1 - k), 0);
    skirts.position.x = spot.skirts;
  };

  const hanging = createBatch();
  lamps(hanging);
  boxes.push(...hanging.boxes.map((o) => ({ ...o, mesh: 'lamps' })));
  const tubes = solid(hanging, 'lamps');

  const show = (m, k) => {
    m.visible = k > 0.01;
    m.material.opacity = k;
  };
  const step = THREE.MathUtils.smoothstep;
  return {
    root, boxes, background: new THREE.Color(VOID),
    fit,
    // Shows what may be seen from this camera position. Called right before every frame.
    update({ x, y, z }, aspect = 2) {
      const far = Math.hypot(x, y, z) || 1;
      const lined = Math.max(Math.abs(x), Math.abs(z)) / Math.hypot(x, z || 1e-6);
      for (const w of walls) {
        const depth = x * w.inward[0] + z * w.inward[1];
        const k = step(depth / far, 0.1, 0.3) * step(depth, 0.2, 0.9);
        show(w.fixed, k);
        show(w.loose, k * (1 - step(lined, 0.972, 0.995)));
        if (w.name !== 'back') continue;
        // On narrow screens the sign fades out, moves and fades in again while turning.
        const turn = x / Math.hypot(x, z || 1e-6);
        const narrow = aspect < SIGN.narrow;
        hang(narrow ? (turn > 0.45 ? (aspect < 1 ? SIGN.front : SIGN.frontShort) : turn > -0.45 ? SIGN.side : SIGN.rear) : SIGN.wide);
        for (const m of [sign, skirts]) show(m, k * (narrow ? step(Math.abs(Math.abs(turn) - 0.45), 0.02, 0.16) : 1));
      }
      // Seen from above the tubes would cover the car; in the plain views only their ends show.
      show(tubes, (1 - step(y, 2.9, 3.2)) * (1 - step(lined, 0.972, 0.995)));
    },
    dispose() {
      root.traverse((o) => {
        o.geometry?.dispose();
        o.material?.map?.dispose();
        o.material?.dispose();
      });
    },
  };
}
