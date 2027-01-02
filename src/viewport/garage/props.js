import * as THREE from 'three';
import cars from '../../data/cars.json' with { type: 'json' };
import limitsData from '../../data/limits.json' with { type: 'json' };
import { createSurface } from '../../body/surface.js';
import { resolveAnchors } from '../../kits/anchors.js';
import { kits } from '../../kits/index.js';
import { resolveLimits } from '../../kits/limits.js';
import { drawSign } from './sign.js';

// Everything that stands in the garage. Coordinates: x along the wall, y up, z into the room.
// Tones are sRGB greys or colours. All stay below the car's paint, and the strong colours are
// darkened as well, so the car remains the brightest thing in the picture.

// Palette of the workshop. The second number darkens the colour.
const hex = (h, k = 1) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) * k);
const DARK = 0.1;
const RED = hex('#e61c27', 0.47); // the red of the logo
const WOOD = hex('#75503a');
const YELLOW = hex('#b3943f', 0.62);
const METAL = hex('#46494a', 0.72);

const scale = (t, k) => (typeof t === 'number' ? t * k : t.map((v) => v * k));

// --- Kit parts on display -------------------------------------------------------------------
// Real parts from the kit generators, made once on the coupe's anchors. The four bumpers are
// the most expensive objects here, so there is no room for a fifth.
const SHOWN = ['lintasan-a', 'bilah-a', 'jalan-b', 'warisan-b'];
const TONES = { paint: 0.37, rim: 0.32, light: 0.32, trim: 0.11, lens: 0.15, grille: 0.1, glass: 0.12, tire: 0.1 };

function makeDonor() {
  const car = { ...cars[0], style: cars[0].style ?? {} };
  const surface = createSurface(car);
  return resolveAnchors(surface, car, resolveLimits(limitsData, car));
}

// Stand a part with its outer face towards the room, its back at z and its lowest point at y.
function display(batch, anchors, kit, slot, x, y, z) {
  const part = kits[kit][slot](anchors[slot]);
  part.updateMatrixWorld(true);
  const skirt = slot === 'side_skirt';
  const meshes = [];
  const box = new THREE.Box3();
  part.traverse((o) => {
    if (!o.isMesh) return;
    const b = new THREE.Box3().setFromObject(o);
    if (skirt && b.max.z < 0) return o.geometry.dispose(); // one side is enough
    box.union(b);
    return meshes.push(o);
  });
  const c = box.getCenter(new THREE.Vector3());
  const turn = skirt ? [0, 0, 0] : [0, -Math.PI / 2, 0]; // nose out of the wall
  const shift = skirt ? new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -box.min.z) : new THREE.Matrix4().makeTranslation(-box.min.x, -box.min.y, -c.z);
  for (const m of meshes) batch.add(m.geometry, TONES[m.userData.material], { at: [x, y, z], turn, matrix: shift.clone().multiply(m.matrixWorld), back: -0.05, small: 2e-5, surface: 'clean' });
}

export const SHELF = 2.3; // m, above the roof line of the SUV as seen from the side
// The sign and the two skirts hang above the shelf and can slide along the wall. A narrow screen
// shows only the left half of the wall in the 3D front view and only the right half in the 3D
// rear view, so there they move to the part in the picture. x = left end of the sign, middle of
// the skirts; narrow = screens below this width to height ratio.
export const SIGN = {
  y: 2.85, width: 2.3, narrow: 1.9,
  wide: { sign: -1.75, width: 2.3, skirts: 1.75 },
  front: { sign: -2.8, width: 1.95, skirts: 1.75 },
  frontShort: { sign: -4, width: 1.95, skirts: 1.75 }, // picture wider than high: clear of the Studio / Garasi buttons
  side: { sign: -2, width: 1.95, skirts: 1.75 },
  rear: { sign: 0.06, width: 1.95, skirts: 3.2 },
};
export function wallSign(b) {
  b.object('tulisan', () => drawSign('MOTOBILIST', 0, SIGN.y, SIGN.width, 0.03, (g) => b.add(g, hex('#d8cfc0', 0.72), { at: [0, 0, 0.02], glow: true })));
}
export function wallSkirts(b) {
  const anchors = makeDonor();
  b.object('skirt pajangan', () => {
    for (const [kit, y] of [['bilah-a', 3.14], ['lintasan-a', 2.9]]) {
      display(b, anchors, kit, 'side_skirt', 0, y, 0.06);
      for (const x of [-0.6, 0.6]) b.block(0.03, 0.05, 0.14, x, y - 0.05, 0.07, DARK);
    }
  });
}
export function kitRack(b) {
  const anchors = makeDonor();
  b.object('rak kit', () => {
    b.block(8.1, 0.045, 0.5, 0, SHELF - 0.045, 0.27, WOOD, { surface: 'wood' });
    for (const x of [-4, -2.15, 0, 2.15, 4]) {
      b.block(0.04, 0.3, 0.04, x, SHELF - 0.33, 0.03, DARK);
      b.block(0.03, 0.03, 0.42, x, SHELF - 0.18, 0.22, DARK, { turn: [-0.5, 0, 0] });
    }
    SHOWN.forEach((kit, i) => display(b, anchors, kit, 'front_bumper', -3.15 + 2.1 * i, SHELF, 0.04));
  });
}

// --- Tools ----------------------------------------------------------------------------------
function spanner(b, x, y, length, tone) {
  b.block(0.022, length, 0.012, x, y, 0.05, tone);
  for (const end of [0, length]) b.round(0.026, 0.014, x, y + end, 0.05, tone, { axis: 'z', seg: 6 });
}
function screwdriver(b, x, y, length, tone) {
  b.round(0.018, 0.1, x, y + length, 0.055, DARK, { seg: 6 });
  b.block(0.01, length - 0.04, 0.01, x, y, 0.055, tone);
}
function hammer(b, x, y, tone) {
  b.block(0.024, 0.27, 0.02, x, y, 0.055, DARK);
  b.block(0.12, 0.04, 0.035, x, y + 0.26, 0.055, tone);
}
function pliers(b, x, y, tone) {
  for (const k of [-1, 1]) b.block(0.016, 0.15, 0.014, x + k * 0.018, y, 0.055, DARK, { turn: [0, 0, k * 0.14] });
  b.block(0.032, 0.07, 0.016, x, y + 0.14, 0.055, tone);
}
function clamp(b, x, y, tone) {
  b.block(0.02, 0.3, 0.02, x, y, 0.055, tone);
  b.block(0.14, 0.022, 0.02, x + 0.06, y + 0.28, 0.055, tone);
  b.block(0.14, 0.022, 0.02, x + 0.06, y + 0.06, 0.055, tone);
}

export function pegboard(b, x, y) {
  b.object('pegboard', () => {
    b.block(1.7, 0.85, 0.025, x, y, 0.02, hex('#5b4433'));
    b.block(1.74, 0.03, 0.04, x, y + 0.84, 0.025, DARK);
    const m = 0.46;
    for (let i = 0; i < 6; i++) spanner(b, x - 0.76 + i * 0.075, y + 0.5 - i * 0.012, 0.2 + i * 0.02, m);
    for (let i = 0; i < 4; i++) screwdriver(b, x - 0.18 + i * 0.07, y + 0.5, 0.16 + 0.02 * i, m);
    hammer(b, x + 0.2, y + 0.46, m);
    hammer(b, x + 0.36, y + 0.46, m);
    for (const k of [0, 1, 2]) pliers(b, x - 0.72 + k * 0.13, y + 0.14, m);
    clamp(b, x - 0.28, y + 0.08, m);
    clamp(b, x - 0.06, y + 0.08, m);
    // Rolls of masking tape and a laminating roller.
    for (const k of [0, 1]) b.round(0.062, 0.05, x + 0.24 + k * 0.17, y + 0.22, 0.06, k ? YELLOW : hex('#a89a80', 0.8), { axis: 'z', seg: 12 });
    b.round(0.03, 0.14, x + 0.64, y + 0.66, 0.07, 0.36, { axis: 'x', seg: 8 });
    b.block(0.016, 0.24, 0.016, x + 0.64, y + 0.4, 0.07, DARK);
    // Steel ruler.
    b.block(0.035, 0.62, 0.008, x + 0.79, y + 0.12, 0.045, 0.34);
  });
}

// --- Fiberglass corner ----------------------------------------------------------------------
// Female mould of a bumper: a flanged trough, open to the top.
function mould(b, x, y, z, length, tone) {
  // Section: flange, front face, lip, back face, flange. It stands on four ribs.
  const pts = [[-0.25, 0.2], [-0.18, 0.2], [-0.15, 0.06], [-0.08, 0.02], [0.08, 0.02], [0.16, 0.08], [0.19, 0.24], [0.26, 0.24]];
  for (let i = 0; i < pts.length - 1; i++) {
    const [[a, h], [c, k]] = [pts[i], pts[i + 1]];
    const g = new THREE.PlaneGeometry(length, Math.hypot(c - a, k - h), 1, 1);
    // Facing up, because the inside is what one sees.
    b.add(g, scale(tone, i === 0 || i === pts.length - 2 ? 1.2 : 0.8), { at: [x, y + (h + k) / 2, z - (a + c) / 2], turn: [-Math.PI / 2 + Math.atan2(k - h, c - a), 0, 0] });
  }
  for (const k of [-0.5, -0.17, 0.17, 0.5]) {
    b.block(0.025, 0.07, 0.3, x + k * length * 0.9, y, z, scale(tone, 0.6));
  }
}
function can(b, x, y, z, r, h, tone) {
  b.round(r, h, x, y + h / 2, z, tone, { r2: r * 1.1, seg: 12 });
  b.round(r * 1.08, h * 0.42, x, y + h * 0.48, z, hex('#b9b09a', 0.6), { r2: r * 1.11, seg: 12, open: true }); // label
  b.round(r * 1.14, 0.018, x, y + h, z, scale(METAL, 1.1), { seg: 12 });
}

export function fiberglassBench(b, x) {
  b.object('meja fiberglass', () => {
    b.shadow(x, 0.45, 1.35, 0.65);
    for (let i = 0; i < 5; i++) b.block(2.1, 0.05, 0.15, x, 0.85, 0.108 + i * 0.156, hex('#75503a', [1.1, 0.92, 1.04, 0.86, 1][i]), { surface: 'wood' });
    for (const i of [-0.98, 0.98]) for (const z of [0.09, 0.75]) b.block(0.055, 0.85, 0.055, x + i, 0, z, DARK);
    b.block(1.95, 0.03, 0.62, x, 0.25, 0.42, hex('#75503a', 0.6), { surface: 'wood' });
    mould(b, x - 0.3, 0.9, 0.44, 1.2, hex('#8f8a72', 0.9));
    can(b, x + 0.55, 0.9, 0.28, 0.1, 0.22, RED);
    can(b, x + 0.82, 0.9, 0.24, 0.075, 0.17, YELLOW);
    // Brush lying on the small can, sanding blocks and sheets.
    b.round(0.01, 0.24, x + 0.82, 1.1, 0.24, 0.42, { axis: 'x', seg: 6 });
    for (const k of [0, 1]) b.block(0.12, 0.035, 0.07, x + 0.52 + k * 0.17, 0.9, 0.58 + k * 0.04, 0.24 + k * 0.1, { turn: [0, 0.3 * k, 0] });
    for (const k of [0, 1, 2]) b.block(0.2, 0.004, 0.15, x + 0.84, 0.9 + k * 0.005, 0.64, 0.3 + k * 0.05, { turn: [0, 0.2 * k - 0.1, 0] });
    // Shelf below: rolls of glass mat.
    for (const [i, z] of [[-0.5, 0.3], [-0.5, 0.52], [0.3, 0.4]]) b.round(0.095, 0.75, x + i, 0.375, z, hex('#a39c88', 0.85), { axis: 'x', seg: 10 });
  });
  b.object('ember resin', () => {
    for (const [i, z, s] of [[1.35, 0.35, 1], [1.38, 0.76, 0.85]]) {
      b.shadow(x + i, z, 0.25 * s, 0.25 * s, 0.5);
      can(b, x + i, 0, z, 0.15 * s, 0.36 * s, s === 1 ? hex('#8d9390', 0.8) : METAL);
    }
  });
}

// Half-mask respirator with two filters, on a hook.
export function respirator(b, x, y) {
  b.object('masker', () => {
    b.add(new THREE.SphereGeometry(0.085, 10, 6), 0.26, { at: [x, y, 0.09] });
    for (const k of [-1, 1]) b.round(0.052, 0.045, x + k * 0.085, y - 0.03, 0.13, 0.4, { axis: 'z', seg: 10 });
    b.block(0.012, 0.16, 0.01, x - 0.05, y + 0.05, 0.05, DARK);
    b.block(0.012, 0.16, 0.01, x + 0.05, y + 0.05, 0.05, DARK);
  });
}

// Long shelf high on the wall with spare moulds and tins.
export function mouldShelf(b, x) {
  b.object('rak cetakan', () => {
    b.block(4.4, 0.045, 0.44, x, SHELF - 0.045, 0.24, WOOD, { surface: 'wood' });
    for (const i of [-2, 0, 2]) b.block(0.04, 0.28, 0.04, x + i, SHELF - 0.3, 0.03, DARK);
    mould(b, x - 1.35, SHELF, 0.25, 1.3, hex('#8f8a72', 0.8));
    mould(b, x + 0.25, SHELF, 0.25, 1.3, hex('#6d7a78', 0.8));
    for (const [i, r, h, t] of [[1.2, 0.1, 0.24, METAL], [1.46, 0.1, 0.24, hex('#e61c27', 0.5)], [1.72, 0.08, 0.17, METAL], [1.95, 0.08, 0.17, hex('#b3943f', 0.6)]]) can(b, x + i, SHELF, 0.24, r, h, t);
  });
}

export function workLight(b, x, z) {
  b.object('lampu sorot', () => {
    b.shadow(x, z, 0.4, 0.4, 0.3);
    for (const a of [0.5, 2.6, 4.7]) b.block(0.025, 0.5, 0.025, x + 0.15 * Math.cos(a), 0, z + 0.15 * Math.sin(a), DARK, { turn: [-0.5 * Math.sin(a), 0, 0.5 * Math.cos(a)] });
    b.round(0.016, 1.45, x, 1.1, z, DARK, { seg: 6 });
    b.block(0.34, 0.22, 0.1, x, 1.78, z, DARK, { turn: [0.25, 0.5, 0] });
    b.add(new THREE.PlaneGeometry(0.28, 0.16), [1, 0.86, 0.62], { at: [x + 0.028, 1.875, z + 0.05], turn: [0.25, 0.5, 0], glow: true });
  });
}

// --- Workshop equipment ---------------------------------------------------------------------
export function toolCabinet(b, x) {
  b.object('lemari perkakas', () => {
    b.shadow(x, 0.34, 0.75, 0.5);
    b.block(1.05, 0.78, 0.5, x, 0.13, 0.32, RED);
    b.block(1.09, 0.03, 0.54, x, 0.91, 0.32, 0.12);
    for (let i = 0; i < 5; i++) {
      b.block(0.97, 0.012, 0.01, x, 0.25 + i * 0.13, 0.571, 0.07);
      b.block(0.7, 0.014, 0.02, x, 0.3 + i * 0.13, 0.58, 0.38);
    }
    for (const i of [-0.42, 0.42]) for (const z of [0.14, 0.5]) b.round(0.055, 0.04, x + i, 0.06, z, 0.1, { axis: 'x', seg: 10 });
    // Push handle, and a polisher on the worktop.
    b.round(0.014, 0.46, x + 0.6, 0.8, 0.32, 0.36, { axis: 'z', seg: 6 });
    b.round(0.07, 0.05, x - 0.2, 0.97, 0.32, 0.36, { seg: 12 });
    b.block(0.26, 0.07, 0.08, x - 0.1, 1, 0.32, 0.18);
  });
}

export function compressor(b, x) {
  b.object('kompresor', () => {
    b.shadow(x, 0.42, 0.75, 0.42);
    b.round(0.2, 0.9, x, 0.38, 0.42, hex('#e61c27', 0.42), { axis: 'x', seg: 16 });
    for (const k of [-1, 1]) b.add(new THREE.SphereGeometry(0.2, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1), hex('#e61c27', 0.42), { at: [x + k * 0.45, 0.38, 0.42], turn: [0, 0, (-k * Math.PI) / 2] });
    b.block(0.5, 0.03, 0.24, x, 0.58, 0.42, DARK);
    b.block(0.2, 0.24, 0.18, x - 0.12, 0.61, 0.42, 0.2);
    b.round(0.085, 0.22, x + 0.15, 0.71, 0.42, 0.24, { axis: 'x', seg: 12 });
    b.round(0.07, 0.03, x + 0.33, 0.9, 0.42, 0.36, { axis: 'z', seg: 10 });
    for (const k of [-0.34, 0.34]) b.block(0.05, 0.2, 0.3, x + k, 0, 0.42, DARK);
    b.round(0.014, 0.6, x - 0.62, 0.62, 0.42, 0.3, { seg: 6 });
  });
}

// Coiled air hose on a hook, above the compressor.
export function airHose(b, x, y) {
  b.object('selang angin', () => {
    b.block(0.05, 0.12, 0.07, x, y + 0.2, 0.035, DARK);
    for (const [k, r] of [[0, 0.24], [1, 0.22], [2, 0.245]]) b.add(new THREE.TorusGeometry(r, 0.014, 5, 20), YELLOW, { at: [x + k * 0.006, y - k * 0.012, 0.04 + k * 0.022] });
    b.round(0.014, 0.5, x + 0.2, y - 0.4, 0.06, YELLOW, { seg: 5 });
    b.round(0.018, 0.09, x + 0.2, y - 0.68, 0.06, METAL, { seg: 6 });
  });
}

function tire(b, x, y, z, tone) {
  const pts = [[0.2, -0.08], [0.315, -0.095], [0.315, 0.095], [0.2, 0.08]].map(([r, h]) => new THREE.Vector2(r, h));
  b.add(new THREE.LatheGeometry(pts, 12), tone, { at: [x, y, z], turn: [0, 0, Math.PI / 2] });
}
export function tireRack(b, x) {
  b.object('rak ban', () => {
    b.shadow(x, 0.36, 1.15, 0.5);
    for (const k of [-0.93, 0.93]) for (const z of [0.1, 0.62]) b.block(0.045, 1.95, 0.045, x + k, 0, z, METAL);
    for (const y of [0.22, 1.12]) {
      for (const z of [0.18, 0.54]) b.block(1.86, 0.04, 0.03, x, y, z, METAL);
      for (let i = 0; i < 4; i++) tire(b, x - 0.66 + i * 0.3 + (y > 1 ? 0.3 : 0), y + 0.35, 0.36, 0.1 + 0.012 * (i % 2));
    }
  });
}

export function jackAndStands(b, x) {
  b.object('dongkrak', () => {
    b.shadow(x, 0.62, 0.3, 0.55, 0.5);
    for (const k of [-0.11, 0.11]) b.block(0.03, 0.1, 0.62, x + k, 0.05, 0.6, RED);
    b.block(0.24, 0.03, 0.2, x, 0.14, 0.36, RED);
    b.block(0.08, 0.05, 0.42, x, 0.14, 0.66, RED, { turn: [-0.18, 0, 0] });
    b.round(0.055, 0.03, x, 0.25, 0.86, 0.36, { seg: 12 });
    for (const k of [-0.15, 0.15]) for (const z of [0.34, 0.86]) b.round(0.05, 0.035, x + k, 0.05, z, 0.1, { axis: 'x', seg: 10 });
    b.round(0.016, 0.95, x, 0.58, 0.16, 0.3, { seg: 6, turn: [-0.24, 0, 0] });
  });
  b.object('jack stand', () => {
    for (const k of [0.55, 0.95]) {
      b.shadow(x + k, 0.5, 0.25, 0.25, 0.45);
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.block(0.035, 0.32, 0.035, x + k + i * 0.07, 0, 0.5 + j * 0.07, YELLOW, { turn: [-j * 0.26, 0, i * 0.26] });
      b.block(0.24, 0.02, 0.24, x + k, 0.04, 0.5, 0.2);
      b.round(0.03, 0.24, x + k, 0.36, 0.5, 0.36, { seg: 8 });
      b.block(0.1, 0.025, 0.05, x + k, 0.45, 0.5, 0.36);
    }
  });
}

// Roller door, half open to the night. The opening stays behind the car in the plain views.
export function rollerDoor(b, width, opening) {
  b.object('pintu gulung', () => {
    const top = 2.9;
    b.add(new THREE.PlaneGeometry(width, opening, 1, 10), (x, y) => {
      const k = y / opening + 0.5; // 0 floor .. 1 under the door
      return hex('#a8603f', 0.66 - 0.36 * k);
    }, { at: [0, opening / 2, 0.012], glow: true });
    // Dark street and roofs against the sky.
    b.add(new THREE.PlaneGeometry(width, 0.3), hex('#171313'), { at: [0, 0.15, 0.013], glow: true });
    for (const [bx, w, h] of [[-1.25, 0.6, 0.62], [-0.6, 0.7, 0.48], [0.35, 1.2, 0.42], [1.25, 0.6, 0.7]]) b.add(new THREE.PlaneGeometry(w, h), hex('#241815'), { at: [bx, h / 2, 0.014], glow: true });
    // Kerb and the far side of the street, barely visible.
    const n = 12;
    const h = (top - opening) / n;
    for (let i = 0; i < n; i++) b.block(width, h * 0.86, 0.03, 0, opening + i * h, 0.045, METAL, { surface: 'wood' });
    b.block(width, top - opening, 0.01, 0, opening, 0.025, 0.1);
    b.block(width, 0.07, 0.06, 0, opening - 0.05, 0.045, YELLOW);
    b.block(0.3, 0.03, 0.05, 0, opening + 0.05, 0.08, DARK);
    for (const k of [-1, 1]) b.block(0.09, top, 0.1, k * (width / 2 + 0.045), 0, 0.05, 0.17);
    b.block(width + 0.3, 0.34, 0.36, 0, top, 0.18, METAL, { surface: 'wood' });
    b.round(0.01, 1.3, width / 2 - 0.12, 1.75, 0.12, 0.34, { seg: 5 }); // chain
  });
}

// --- Building -------------------------------------------------------------------------------
export const ROOM = { x: 4.3, z: 3.6, height: 3.6 };

// Strip on top of the concrete band, skirting board, and dark steel corner columns.
export function trim(b, half) {
  b.object('lis dinding', () => {
    b.block(2 * half, 0.025, 0.012, 0, 1.18, 0.006, 0.17);
    b.block(2 * half, 0.1, 0.02, 0, 0, 0.01, 0.13);
    // Corner I-beam steel columns framing the workshop bay for architectural depth.
    for (const side of [-1, 1]) {
      const cx = side * (half - 0.09);
      b.block(0.14, ROOM.height, 0.14, cx, 0, 0.07, 0.14);
      b.block(0.18, 0.12, 0.18, cx, 0, 0.09, 0.11); // steel baseplate
    }
  });
}

export function socket(b, x) {
  b.object('stopkontak', () => {
    b.block(0.02, 1.5, 0.02, x, 1.35, 0.01, 0.22);
    b.block(0.13, 0.09, 0.04, x, 1.27, 0.02, 0.28);
  });
}

// Two rows of hanging tubes.
export function lamps(b) {
  for (const z of [-1.45, 1.45]) for (const x of [-1.35, 1.35]) {
    b.object('lampu tabung', () => {
      b.block(1.5, 0.05, 0.16, x, 3.36, z, 0.2);
      for (const k of [-0.04, 0.04]) b.round(0.018, 1.42, x, 3.335, z + k, 0.86, { axis: 'x', seg: 6, glow: true });
      for (const k of [-0.6, 0.6]) b.block(0.008, 0.3, 0.008, x + k, 3.4, z, 0.16);
    });
  }
}
