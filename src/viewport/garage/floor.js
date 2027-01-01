import * as THREE from 'three';

export const VOID = '#1b1b1b'; // colour outside the garage; floor and walls fade into it
const SIZE = 15; // m, side of the floor square

// Small repeatable random generator, so the stains look the same on every visit.
function random(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

// Concrete: pool of light under the lamps, fine grain, saw cuts and faint stains.
function makeConcrete() {
  if (typeof document === 'undefined') return null;
  const n = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  const r = random(7);
  const k = n / SIZE;
  const X = (x) => (x + SIZE / 2) * k;
  const pool = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  for (const [t, v] of [[0, 84], [0.3, 74], [0.55, 54], [0.78, 36], [1, 27]]) pool.addColorStop(t, `rgb(${v} ${v} ${v})`);
  g.fillStyle = pool;
  g.fillRect(0, 0, n, n);
  // Cloudy patches, then stains near the work areas.
  const blot = (x, z, rx, rz, a, v) => {
    g.save();
    g.translate(X(x), X(z));
    g.rotate(r() * 3);
    g.scale(rx * k, rz * k);
    const s = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    s.addColorStop(0, `rgb(${v} ${v} ${v} / ${a})`);
    s.addColorStop(0.7, `rgb(${v} ${v} ${v} / ${a * 0.6})`);
    s.addColorStop(1, `rgb(${v} ${v} ${v} / 0)`);
    g.fillStyle = s;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  for (let i = 0; i < 90; i++) blot((r() - 0.5) * 10, (r() - 0.5) * 9, 0.3 + r() * 0.9, 0.2 + r() * 0.6, 0.05, r() < 0.5 ? 20 : 120);
  for (const [x, z, s] of [[-3.3, -0.3, 0.45], [-3.1, 0.9, 0.22], [3.2, 1.9, 0.3], [1.7, 2.2, 0.35], [-1.1, -2.3, 0.28], [3.4, -2, 0.25]]) blot(x, z, s, s * 0.6, 0.32, 14);
  // Saw cuts in the slab.
  g.fillStyle = 'rgb(18 18 18 / 0.45)';
  for (const x of [-4.3, 4.3]) g.fillRect(X(x), X(-3.6), 1.5, 7.2 * k);
  for (const z of [-2.3, 2.3]) g.fillRect(X(-4.3), X(z), 8.6 * k, 1.5);
  // Grain: one small tile of faint black and white dots, repeated. Much faster than touching
  // every pixel of the floor.
  const tile = document.createElement('canvas');
  tile.width = tile.height = 256;
  const t = tile.getContext('2d');
  const grain = t.createImageData(256, 256);
  for (let i = 0; i < grain.data.length; i += 4) {
    const d = (r() - 0.5) * 2;
    grain.data.fill(d > 0 ? 255 : 0, i, i + 3);
    grain.data[i + 3] = Math.abs(d) * (d > 0 ? 5 : 14); // on dark grey, black needs more to show
  }
  t.putImageData(grain, 0, 0);
  g.fillStyle = g.createPattern(tile, 'repeat');
  g.fillRect(0, 0, n, n);
  // Fade into the surroundings, grain included.
  const edge = g.createRadialGradient(n / 2, n / 2, n * 0.3, n / 2, n / 2, n / 2);
  edge.addColorStop(0, `${VOID}00`);
  edge.addColorStop(1, VOID);
  g.fillStyle = edge;
  g.fillRect(0, 0, n, n);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createFloor() {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: makeConcrete() }));
  floor.name = 'floor';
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
  const vertex = (at, grey, alpha) => {
    col.push(grey, grey, grey, alpha);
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
      }, 0.002, a * strength);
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
    }, 0.19, 0.85));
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
