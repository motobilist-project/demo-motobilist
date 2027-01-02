import * as THREE from 'three';
import { GARAGE_CONFIG } from './config.js';
import { createFloorPBR } from './textures.js';

const SIZE = 15; // m, side of the floor square

export function createFloor() {
  const { map, roughnessMap, bumpMap, aoMap } = createFloorPBR(SIZE);
  const geo = new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2);
  // Copy primary UVs to uv1 so aoMap samples correctly in Three.js r152+.
  geo.setAttribute('uv1', geo.attributes.uv);

  const F = GARAGE_CONFIG.floor;
  const mat = new THREE.MeshPhysicalMaterial({
    color: map ? '#ffffff' : '#23282d',
    map,
    roughnessMap,
    roughness: 1.0, // multiplied by roughnessMap (0.20..0.85)
    bumpMap,
    bumpScale: F.bumpScale,
    aoMap,
    aoMapIntensity: F.aoMapIntensity,
    metalness: F.metalness,
    clearcoat: F.clearcoat,
    clearcoatRoughness: F.clearcoatRoughness,
    envMapIntensity: GARAGE_CONFIG.envIntensity.floor,
  });

  const floor = new THREE.Mesh(geo, mat);
  floor.name = 'floor';
  floor.receiveShadow = true;
  return floor;
}

// Bay lines and the shadow under the car. Both follow the car's size by moving the vertices
// of this one mesh, so a body change creates nothing new.
const LINE = 0.07;
export const bayOf = ({ length, width }) => ({ x: length / 2 + 0.5, z: width / 2 + 0.48 });

export function createBay(material) {
  const pos = [];
  const col = [];
  const idx = [];
  const movers = []; // one (dimensions) => [x, y, z] per vertex
  const uv = [];
  // `wear` = place on the wear picture; the clean corner when left out.
  const vertex = (at, color, alpha, wear = [0.005, 0.005]) => {
    col.push(...color, alpha);
    uv.push(...wear);
    return movers.push(at) - 1;
  };
  const quad = (a, b, c, d) => idx.push(a, b, c, a, c, d);

  // Soft patch: rings with fading strength around a centre, rounded like a car from above.
  const patch = (centre, radius, strength, power, y) => {
    const seg = 32;
    const rings = [[0, 1], [0.55, 0.96], [0.78, 0.7], [0.9, 0.32], [1, 0]];
    const rows = rings.map(([t, a]) => Array.from({ length: seg }, (_, i) => {
      const w = (i / seg) * 2 * Math.PI;
      const [cx, cz] = [Math.cos(w), Math.sin(w)].map((v) => Math.sign(v) * Math.abs(v) ** (2 / power));
      return vertex((d) => {
        const [x, z] = centre(d);
        const [rx, rz] = radius(d);
        return [x + cx * t * rx, y, z + cz * t * rz];
      }, [0.002, 0.002, 0.002], a * strength);
    }));
    for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      quad(rows[r][i], rows[r + 1][i], rows[r + 1][j], rows[r][j]);
    }
  };
  // Four painted lines with open corners at the door side.
  for (const [sx, sz, along] of [[0, 1, 'x'], [0, -1, 'x'], [-1, 0, 'z'], [1, 0, 'z']]) {
    const ends = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => vertex((d) => {
      const bay = bayOf(d);
      return along === 'x' ? [a * (bay.x + LINE / 2), 0.003, sz * bay.z + (b * LINE) / 2] : [sx * bay.x + (b * LINE) / 2, 0.003, a * (bay.z - LINE / 2)];
    }, [0.2, 0.135, 0.03], 0.75, [((a + 1) / 2) * 3.7 + sz * 0.3, (b + 1) * 0.06 + sx * 0.4]));
    quad(...ends);
  }
  patch(() => [0, 0], (d) => [d.length / 2 + 0.3, d.width / 2 + 0.34], 0.82, 3.4, 0.005);
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    patch((d) => [(sx * d.wheelbase) / 2, sz * (d.width / 2 - d.wheelWidth / 2)], (d) => [d.wheelRadius * 0.95, d.wheelWidth * 0.95], 0.85, 2.4, 0.007);
  }

  const g = new THREE.BufferGeometry();
  const position = new THREE.Float32BufferAttribute(new Float32Array(movers.length * 3), 3);
  g.setAttribute('position', position);
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const bay = new THREE.Mesh(g, material);
  bay.name = 'bay';
  bay.frustumCulled = false;
  return {
    bay,
    fit(dimensions) {
      movers.forEach((at, i) => position.setXYZ(i, ...at(dimensions)));
      position.needsUpdate = true;
    },
  };
}
