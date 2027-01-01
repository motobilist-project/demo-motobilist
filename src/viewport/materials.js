import * as THREE from 'three';
import { smoothCurve } from '../geometry/curve.js';

// Procedural matcap, so there is no third-party texture to license.
function makeMatcap(base, light, dark) {
  // No canvas when the geometry checks run in Node.
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(96, 80, 8, 128, 128, 150);
  // Blend through the three tones without a kink, which would show up as a stripe.
  const tone = [light, base, dark].map((hex) => parseInt(hex.slice(1, 3), 16));
  const ramp = smoothCurve([[0, tone[0]], [0.55, tone[1]], [1, tone[2]]], 0.16);
  for (let i = 0; i <= 32; i++) {
    const v = ramp(i / 32).toFixed(1);
    grad.addColorStop(i / 32, `rgb(${v} ${v} ${v})`);
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const clay = (base, light, dark) =>
  new THREE.MeshMatcapMaterial({ matcap: makeMatcap(base, light, dark), side: THREE.DoubleSide });

// Honeycomb grille drawn in code. One tile holds two rows of cells; panels carry their
// texture coordinates in metres, so the cells keep their size on every part.
const CELL = 0.021; // m, width of one cell
function makeHoneycomb() {
  if (typeof document === 'undefined') return null;
  const w = 128;
  const h = Math.round(w * Math.sqrt(3));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#121212';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#b8b8b8';
  g.lineWidth = w * 0.12;
  const r = w / Math.sqrt(3);
  for (const [x, y] of [[0, 0], [w, 0], [w / 2, h / 2], [0, h], [w, h]]) {
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const t = ((i + 0.5) * Math.PI) / 3;
      g.lineTo(x + r * Math.cos(t), y + r * Math.sin(t));
    }
    g.closePath();
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1 / CELL, 1 / (CELL * Math.sqrt(3)));
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
function makeGrille() {
  const m = clay('#a0a0a0', '#e6e6e6', '#4a4a4a');
  m.map = makeHoneycomb();
  return m;
}

// Shared by every part. Never dispose these when a part is swapped.
export const materials = {
  paint: clay('#9a9a9a', '#e6e6e6', '#3f3f3f'),
  glass: clay('#2f2f2f', '#9a9a9a', '#101010'),
  trim: clay('#232323', '#4e4e4e', '#0b0b0b'),
  lens: clay('#3c3c3c', '#787878', '#1a1a1a'),
  grille: makeGrille(),
  light: clay('#dedede', '#ffffff', '#a8a8a8'),
  tire: clay('#262626', '#5c5c5c', '#0c0c0c'),
  rim: clay('#b4b4b4', '#f4f4f4', '#4a4a4a'),
};

const wire = new THREE.MeshBasicMaterial({ color: '#c8c8c8', wireframe: true });

export function mesh(geometry, material, name = '') {
  const m = new THREE.Mesh(geometry, materials[material]);
  m.name = name;
  m.userData.material = material;
  return m;
}

// Silhouette: flat grey body with black openings, to judge shapes without shading.
const flat = (color) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
const grey = flat('#a6a6a6');
const black = flat('#0a0a0a');
const silhouette = { paint: grey, rim: grey, light: grey, trim: black, lens: black, grille: black, glass: flat('#6c6c6c'), tire: flat('#3a3a3a') };

// Solid = clay shading. Wireframe = same meshes drawn as lines.
export function applyShading(root, mode) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const key = o.userData.material;
    o.material = mode === 'wire' ? wire : mode === 'silhouette' ? silhouette[key] : materials[key];
  });
}

// Free GPU memory of a removed part. Materials are shared and stay alive.
export function disposeGeometry(root) {
  root.traverse((o) => o.geometry?.dispose());
}
