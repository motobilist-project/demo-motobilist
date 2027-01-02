import * as THREE from 'three';
import { createAtmosphere } from './atmosphere.js';
import { createBatch } from './batch.js';
import { GARAGE_CONFIG } from './config.js';
import { createBay, createFloor } from './floor.js';
import { buildGarageEnvMap, createGarageLights, createLedStrips } from './lighting.js';
import { wear } from './paint.js';
import { airHose, compressor, fiberglassBench, jackAndStands, kitRack, lamps, mouldShelf, pegboard, respirator, rollerDoor, ROOM, SIGN, socket, tireRack, toolCabinet, trim, wallSign, wallSkirts, workLight } from './props.js';
import { createPropRoughness } from './textures.js';
import { createWall } from './walls.js';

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

const CONTENT = {
  back: {
    fixed(b) {
      trim(b, ROOM.x);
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
      trim(b, ROOM.z);
      mouldShelf(b, 0.1);
    },
    loose(b) {
      fiberglassBench(b, -0.85);
      pegboard(b, -0.95, 1.28);
      respirator(b, 0.25, 1.62);
      workLight(b, 1.15, 0.6);
      compressor(b, 2.55);
      airHose(b, 2.5, 1.62);
    },
  },
  door: {
    fixed(b) {
      trim(b, ROOM.z);
      rollerDoor(b, 3.1, 1.3);
    },
    loose() {},
  },
  front: {
    fixed(b) {
      trim(b, ROOM.x);
      socket(b, -0.9);
    },
    loose(b) {
      tireRack(b, -2.5);
      tireRack(b, 1.6);
    },
  },
};

export function createGarage(renderer = null) {
  const root = new THREE.Group();
  root.name = 'garage';
  const map = wear();
  if (map) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const propRoughness = createPropRoughness();
  const envTarget = buildGarageEnvMap(renderer);
  const fog = new THREE.FogExp2(GARAGE_CONFIG.fogColor, GARAGE_CONFIG.fogDensity);

  // Subtle unlit material for bay lines, contact shadow, and the glowing MOTOBILIST sign.
  const bayMat = new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, dithering: true });
  // PBR material for workshop props so they catch overhead LED highlights & cast/receive shadows.
  const propMat = new THREE.MeshStandardMaterial({
    map,
    roughnessMap: propRoughness,
    roughness: 1.0,
    bumpMap: propRoughness,
    bumpScale: 0.004,
    metalness: 0.24,
    vertexColors: true,
    transparent: true,
    side: THREE.DoubleSide,
    dithering: true,
    envMapIntensity: GARAGE_CONFIG.envIntensity.props,
  });
  const solid = (batch, name, { lit = true, shadow = true } = {}) => {
    const base = lit ? propMat : bayMat;
    const m = new THREE.Mesh(batch.build(), base.clone());
    m.name = name;
    m.renderOrder = 2;
    if (lit && shadow) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
    root.add(m);
    return m;
  };

  const lights = createGarageLights();
  const { group: ledStrips, material: ledMat } = createLedStrips();
  const atmosphere = createAtmosphere();
  root.add(lights, ledStrips, atmosphere.group);

  const floor = createFloor();
  const { bay, fit } = createBay(bayMat);
  bay.renderOrder = 1;
  root.add(floor, bay);

  const boxes = []; // { name, mesh, box } for the checks
  const walls = Object.entries(WALLS).map(([name, [at, turn, inward]]) => {
    const place = new THREE.Matrix4().makeRotationY(turn).setPosition(...at);
    const parts = ['fixed', 'loose'].map((kind) => {
      const b = createBatch(place);
      CONTENT[name][kind](b);
      boxes.push(...b.boxes.map((o) => ({ ...o, mesh: `${name}-${kind}` })));
      const m = solid(b, `${name}-${kind}`, { lit: true, shadow: kind === 'loose' });
      if (!m.geometry.index.count) m.removeFromParent();
      return m;
    });
    const half = name === 'back' || name === 'front' ? ROOM.x : ROOM.z;
    const pane = createWall(name, half, place);
    root.add(pane);
    boxes.push({ name: 'dinding', mesh: pane.name, box: new THREE.Box3().setFromObject(pane).expandByVector(new THREE.Vector3(0.01, 0, 0.01)) });
    return { name, inward, pane, fixed: parts[0], loose: parts[1] };
  });
  // The sign and the skirts slide along the back wall, see SIGN.
  const onBack = new THREE.Matrix4().setPosition(...WALLS.back[0]);
  const [sign, skirts] = [['sign', wallSign, false], ['skirts', wallSkirts, true]].map(([name, make, isLit]) => {
    const b = createBatch(onBack);
    make(b);
    const m = solid(b, name, { lit: isLit, shadow: false });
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
  const tubes = solid(hanging, 'lamps', { lit: false, shadow: false });

  const show = (m, k) => {
    m.visible = k > 0.01;
    m.material.opacity = k;
  };
  const step = THREE.MathUtils.smoothstep;
  return {
    root,
    boxes,
    fog,
    envMap: envTarget?.texture ?? null,
    fit,
    // Shows what may be seen from this camera position. Called right before every frame.
    update({ x, y, z }, aspect = 2) {
      const far = Math.hypot(x, y, z) || 1;
      const lined = Math.max(Math.abs(x), Math.abs(z)) / Math.hypot(x, z || 1e-6);
      for (const w of walls) {
        const depth = x * w.inward[0] + z * w.inward[1];
        const k = step(depth / far, 0.1, 0.3) * step(depth, 0.2, 0.9);
        show(w.fixed, k);
        show(w.pane, k);
        show(w.loose, k * (1 - step(lined, 0.95, 0.975))); // gone in the 3D side view too
        if (w.name !== 'back') continue;
        // On narrow screens the sign fades out, moves and fades in again while turning.
        const turn = x / Math.hypot(x, z || 1e-6);
        const narrow = aspect < SIGN.narrow;
        hang(narrow ? (turn > 0.45 ? (aspect < 1 ? SIGN.front : SIGN.frontShort) : turn > -0.45 ? SIGN.side : SIGN.rear) : SIGN.wide);
        for (const m of [sign, skirts]) show(m, k * (narrow ? step(Math.abs(Math.abs(turn) - 0.45), 0.02, 0.16) : 1));
      }
      // Seen from above the tubes would cover the car; in the plain views only their ends show.
      const lampAlpha = (1 - step(y, 2.9, 3.2)) * (1 - step(lined, 0.972, 0.995));
      show(tubes, lampAlpha);
      ledStrips.visible = lampAlpha > 0.01;
      ledMat.opacity = lampAlpha;
      atmosphere.update(lampAlpha);
    },
    dispose() {
      atmosphere.dispose();
      envTarget?.dispose();
      const geos = new Set();
      const mats = new Set();
      const texs = new Set();
      root.traverse((o) => {
        if (o.geometry) geos.add(o.geometry);
        if (o.material) {
          mats.add(o.material);
          for (const key of ['map', 'roughnessMap', 'bumpMap', 'aoMap', 'alphaMap']) {
            if (o.material[key]) texs.add(o.material[key]);
          }
        }
      });
      if (propRoughness) texs.add(propRoughness);
      if (map) texs.add(map);
      mats.add(bayMat);
      mats.add(propMat);
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
    },
  };
}
