import * as THREE from 'three';
import { GARAGE_DARK } from '../framing.js';
import { picture, POOL, random, spot } from './paint.js';

// Procedural PBR textures (map, roughnessMap, bumpMap, aoMap) generated via CanvasTexture.
// Zero external asset dependencies; safe when running headless checks in Node.

const makeDataCanvas = (size, draw, { colorSpace = THREE.NoColorSpace, repeat = 1 } = {}) => {
  if (typeof document === 'undefined') return null;
  try {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    draw(c.getContext('2d', { willReadFrequently: true }), size);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = colorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (repeat !== 1) t.repeat.set(repeat, repeat);
    t.anisotropy = 8;
    return t;
  } catch {
    return null;
  }
};

// Reusable fine concrete micro-grain tile (fast stamped pattern).
function grainTile(size, seed, lightAlpha, darkAlpha) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const r = random(seed);
  const img = g.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const d = (r() - 0.5) * 2;
    const v = d > 0 ? 255 : 0;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = Math.abs(d) * (d > 0 ? lightAlpha : darkAlpha);
  }
  g.putImageData(img, 0, 0);
  return c;
}

// --- Floor PBR Textures: Polished Dark Slate Epoxy Concrete ---
export function createFloorPBR(sizeMeters) {
  const N = 1024;
  const k = N / sizeMeters;
  const X = (x) => (x + sizeMeters / 2) * k;

  // Slab grid coordinates (metres)
  const jointsX = [-4.3, -2.15, 0, 2.15, 4.3];
  const jointsZ = [-3.6, -1.8, 0, 1.8, 3.6];

  const map = picture(N, N, (g, { width: n }) => {
    const r = random(17);
    // Dark slate / charcoal epoxy base with subtle centre illumination
    const base = g.createRadialGradient(n / 2, n / 2, n * 0.05, n / 2, n / 2, n * 0.52);
    base.addColorStop(0, '#242a30');
    base.addColorStop(0.34, '#1d2227');
    base.addColorStop(0.64, '#161b1f');
    base.addColorStop(1, '#0f1417');
    g.fillStyle = base;
    g.fillRect(0, 0, n, n);

    // Subtle per-slab concrete tone variation inside the main room
    for (let ix = 0; ix < jointsX.length - 1; ix++) {
      for (let iz = 0; iz < jointsZ.length - 1; iz++) {
        const shade = 240 + Math.round((r() - 0.5) * 32);
        g.fillStyle = `rgb(${shade} ${shade} ${shade} / 0.045)`;
        g.fillRect(
          X(jointsX[ix]) + 2,
          X(jointsZ[iz]) + 2,
          (jointsX[ix + 1] - jointsX[ix]) * k - 4,
          (jointsZ[iz + 1] - jointsZ[iz]) * k - 4,
        );
      }
    }

    // Cloudy troweled epoxy blotches
    for (let i = 0; i < 110; i++) {
      const v = r() < 0.5 ? 18 : 115;
      spot(
        g,
        X((r() - 0.5) * 10.5),
        X((r() - 0.5) * 9.5),
        (0.35 + r() * 1.1) * k,
        (0.25 + r() * 0.85) * k,
        `${v} ${v + 4} ${v + 8}`,
        0.048,
        [[0, 1], [0.65, 0.55]],
        r() * Math.PI,
      );
    }

    // Realistic muted oil/work-zone stains near benches & jack area
    for (const [x, z, s] of [[-3.3, -0.3, 0.45], [-3.1, 0.9, 0.24], [3.2, 1.9, 0.3], [1.7, 2.2, 0.35], [-1.1, -2.3, 0.28], [3.4, -2, 0.25]]) {
      spot(g, X(x), X(z), s * k, s * 0.65 * k, '10 12 14', 0.35, [[0, 1], [0.7, 0.55]], r() * 3);
    }

    // Subtle warm bounce on floor from work lamp & open roller door dusk
    g.globalCompositeOperation = 'lighter';
    spot(g, X(-3.3), X(-1.0), 2.1 * k, 1.8 * k, '140 84 38', 0.22, POOL);
    spot(g, X(4.4), X(0), 2.5 * k, 2.0 * k, '150 82 48', 0.24, POOL);
    g.globalCompositeOperation = 'source-over';

    // Natural faint tire tracks from the roller door into the bay
    g.lineCap = 'round';
    g.strokeStyle = 'rgb(8 10 12 / 0.28)';
    g.lineWidth = 0.21 * k;
    for (const z of [-0.78, 0.78]) {
      g.beginPath();
      g.moveTo(X(1.3), X(z));
      g.bezierCurveTo(X(2.5), X(z), X(3.3), X(z * 1.09), X(4.4), X(z * 1.14));
      g.stroke();
    }

    // Faint tool scuffs & fine scratches
    for (let i = 0; i < 85; i++) {
      const x = X((r() - 0.5) * 8.4);
      const z = X((r() - 0.5) * 7.0);
      const a = r() * Math.PI * 2;
      const l = 6 + r() * 32;
      g.strokeStyle = r() < 0.45 ? `rgb(155 168 180 / ${0.04 + r() * 0.08})` : `rgb(6 8 10 / ${0.12 + r() * 0.16})`;
      g.lineWidth = 0.6 + r() * 0.9;
      g.beginPath();
      g.moveTo(x, z);
      g.lineTo(x + Math.cos(a) * l, z + Math.sin(a) * l);
      g.stroke();
    }

    // Thin expansion joint grid (saw cuts)
    g.fillStyle = 'rgb(8 10 12 / 0.72)';
    for (const x of jointsX) g.fillRect(X(x) - 1, X(-4.5), 2, 9.0 * k);
    for (const z of jointsZ) g.fillRect(X(-5.0), X(z) - 1, 10.0 * k, 2);
    // Subtle chamfer highlight along one side of joints
    g.fillStyle = 'rgb(160 175 190 / 0.09)';
    for (const x of jointsX) g.fillRect(X(x) + 1, X(-4.5), 1, 9.0 * k);
    for (const z of jointsZ) g.fillRect(X(-5.0), X(z) + 1, 10.0 * k, 1);

    // Fine aggregate micro-grain
    g.fillStyle = g.createPattern(grainTile(256, 71, 6, 15), 'repeat');
    g.fillRect(0, 0, n, n);

    // Fade outer edges seamlessly into the garage dark fog horizon
    const edge = g.createRadialGradient(n / 2, n / 2, n * 0.3, n / 2, n / 2, n * 0.5);
    edge.addColorStop(0, `${GARAGE_DARK}00`);
    edge.addColorStop(1, GARAGE_DARK);
    g.fillStyle = edge;
    g.fillRect(0, 0, n, n);
  });

  // Roughness map: polished epoxy centre (0.20–0.32), rougher scuffs/joints/margins (0.50–0.85)
  const roughnessMap = makeDataCanvas(512, (g, n) => {
    const r = random(29);
    const rk = n / sizeMeters;
    const RX = (x) => (x + sizeMeters / 2) * rk;

    // Base mid-low polished epoxy roughness (~0.27 -> 69/255)
    g.fillStyle = 'rgb(68 68 68)';
    g.fillRect(0, 0, n, n);

    // Outer perimeter slightly more matte (~0.52)
    const rim = g.createRadialGradient(n / 2, n / 2, n * 0.16, n / 2, n / 2, n * 0.52);
    rim.addColorStop(0, 'rgb(52 52 52 / 0)');
    rim.addColorStop(1, 'rgb(155 155 155 / 0.92)');
    g.fillStyle = rim;
    g.fillRect(0, 0, n, n);

    // Natural epoxy pooling variation (darker = glossier, lighter = more satin)
    for (let i = 0; i < 120; i++) {
      const v = r() < 0.5 ? 42 : 128;
      spot(
        g,
        RX((r() - 0.5) * 10.5),
        RX((r() - 0.5) * 9.5),
        (0.35 + r() * 1.1) * rk,
        (0.25 + r() * 0.8) * rk,
        `${v} ${v} ${v}`,
        0.22 + r() * 0.18,
        [[0, 1], [0.6, 0.5]],
        r() * Math.PI,
      );
    }

    // Tire marks are noticeably rougher (rubber scuff breaks the epoxy sheen)
    g.lineCap = 'round';
    g.strokeStyle = 'rgb(172 172 172 / 0.65)';
    g.lineWidth = 0.22 * rk;
    for (const z of [-0.78, 0.78]) {
      g.beginPath();
      g.moveTo(RX(1.2), RX(z));
      g.bezierCurveTo(RX(2.5), RX(z), RX(3.3), RX(z * 1.09), RX(4.4), RX(z * 1.14));
      g.stroke();
    }

    // Expansion joints are matte dust-filled seams
    g.fillStyle = 'rgb(225 225 225)';
    for (const x of jointsX) g.fillRect(RX(x) - 1, RX(-4.5), 2, 9.0 * rk);
    for (const z of jointsZ) g.fillRect(RX(-5.0), RX(z) - 1, 10.0 * rk, 2);

    // Micro speckles
    g.fillStyle = g.createPattern(grainTile(128, 37, 26, 22), 'repeat');
    g.fillRect(0, 0, n, n);
  });

  // Bump map: recessed expansion joints & fine concrete relief
  const bumpMap = makeDataCanvas(512, (g, n) => {
    const rk = n / sizeMeters;
    const RX = (x) => (x + sizeMeters / 2) * rk;
    g.fillStyle = '#808080';
    g.fillRect(0, 0, n, n);
    g.fillStyle = g.createPattern(grainTile(128, 53, 30, 30), 'repeat');
    g.fillRect(0, 0, n, n);
    g.fillStyle = '#1a1a1a';
    for (const x of jointsX) g.fillRect(RX(x) - 1, RX(-4.5), 2, 9.0 * rk);
    for (const z of jointsZ) g.fillRect(RX(-5.0), RX(z) - 1, 10.0 * rk, 2);
  });

  // Subtle AO map darkening room perimeter and saw cuts
  const aoMap = makeDataCanvas(512, (g, n) => {
    const rk = n / sizeMeters;
    const RX = (x) => (x + sizeMeters / 2) * rk;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, n, n);
    const vig = g.createRadialGradient(n / 2, n / 2, n * 0.22, n / 2, n / 2, n * 0.52);
    vig.addColorStop(0, 'rgb(255 255 255 / 0)');
    vig.addColorStop(1, 'rgb(95 95 95 / 0.85)');
    g.fillStyle = vig;
    g.fillRect(0, 0, n, n);
    g.fillStyle = 'rgb(120 120 120)';
    for (const x of jointsX) g.fillRect(RX(x) - 1.5, RX(-4.5), 3, 9.0 * rk);
    for (const z of jointsZ) g.fillRect(RX(-5.0), RX(z) - 1.5, 10.0 * rk, 3);
  });

  return { map, roughnessMap, bumpMap, aoMap };
}

// --- Wall PBR Maps: Ribbed Metal Panels + Exposed Matte Concrete Dado ---
export function createWallPBR(halfWidth, roomHeight, bandHeight) {
  const w = 512;
  const h = Math.max(128, Math.round((roomHeight / (2 * halfWidth)) * w));
  const k = w / (2 * halfWidth);
  const X = (x) => (x + halfWidth) * k;
  const Y = (y) => h - y * k;

  const roughnessMap = (() => {
    if (typeof document === 'undefined') return null;
    try {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      const r = random(61);
      // Ribbed petrol metal above: satin metallic roughness (~0.44)
      g.fillStyle = 'rgb(112 112 112)';
      g.fillRect(0, 0, w, h);
      for (let x = -halfWidth; x < halfWidth; x += 0.16) {
        g.fillStyle = 'rgb(88 88 88 / 0.55)';
        g.fillRect(X(x), 0, Math.max(1, 0.03 * k), Y(bandHeight));
      }
      // Concrete band below: matte rough (~0.84)
      g.fillStyle = 'rgb(212 212 212)';
      g.fillRect(0, Y(bandHeight), w, bandHeight * k);
      for (let i = 0; i < 36; i++) {
        const v = r() < 0.5 ? 165 : 235;
        spot(g, r() * w, Y(r() * bandHeight), (0.25 + r() * 0.5) * k, (0.1 + r() * 0.25) * k, `${v} ${v} ${v}`, 0.25);
      }
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = 4;
      return t;
    } catch {
      return null;
    }
  })();

  const bumpMap = (() => {
    if (typeof document === 'undefined') return null;
    try {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      g.fillStyle = '#808080';
      g.fillRect(0, 0, w, h);
      for (let x = -halfWidth; x < halfWidth; x += 0.16) {
        g.fillStyle = '#b4b4b4';
        g.fillRect(X(x), 0, Math.max(1, 0.035 * k), Y(bandHeight));
        g.fillStyle = '#484848';
        g.fillRect(X(x) + Math.max(1, 0.035 * k), 0, Math.max(1, 0.025 * k), Y(bandHeight));
      }
      // Panel seams
      g.fillStyle = '#202020';
      for (let x = -halfWidth; x < halfWidth; x += 1.28) {
        g.fillRect(X(x), 0, 1.5, h);
      }
      // Concrete micro-grain below
      g.fillStyle = g.createPattern(grainTile(128, 83, 42, 42), 'repeat');
      g.fillRect(0, Y(bandHeight), w, bandHeight * k);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = 4;
      return t;
    } catch {
      return null;
    }
  })();

  return { roughnessMap, bumpMap };
}

// --- Workshop Prop Surface Maps ---
export function createPropRoughness() {
  return makeDataCanvas(256, (g, n) => {
    const r = random(41);
    g.fillStyle = 'rgb(122 122 122)';
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 40; i++) {
      const v = r() < 0.5 ? 78 : 178;
      spot(g, r() * n, r() * n, 12 + r() * 48, 10 + r() * 38, `${v} ${v} ${v}`, 0.25, undefined, r() * 3);
    }
    g.fillStyle = g.createPattern(grainTile(128, 97, 28, 28), 'repeat');
    g.fillRect(0, 0, n, n);
  });
}

// --- Soft Radial Glow Sprite for Dust Particles ---
export function createDustTexture() {
  if (typeof document === 'undefined') return null;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(235,244,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  } catch {
    return null;
  }
}

// --- Soft Vertical Gradient Texture for Subtle Volumetric Light Cones ---
export function createBeamTexture() {
  if (typeof document === 'undefined') return null;
  try {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, 'rgba(255,255,255,0.72)');
    grad.addColorStop(0.28, 'rgba(255,255,255,0.34)');
    grad.addColorStop(0.75, 'rgba(255,255,255,0.06)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  } catch {
    return null;
  }
}
