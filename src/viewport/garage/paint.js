import * as THREE from 'three';

// Small helpers for the pictures on the garage surfaces. All of them are painted in code, so
// nothing is downloaded. Without a canvas (Node, or a browser that refuses one) there is no
// picture and the surface keeps its plain colour.

export function picture(width, height, draw) {
  try {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    // Painted in normal memory: reading it back from the graphics chip takes far longer.
    draw(c.getContext('2d', { willReadFrequently: true }), c);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  } catch {
    return null;
  }
}

// Small repeatable random generator, so the stains look the same on every visit.
export function random(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

// Soft round patch. `stops` = [[distance 0..1, strength 0..1], ...]; the edge fades to nothing.
export function spot(g, x, y, rx, ry, color, strength, stops = [[0, 1], [0.5, 0.5]], turn = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(rx, ry);
  const s = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [t, v] of [...stops, [1, 0]]) s.addColorStop(t, `rgb(${color} / ${strength * v})`);
  g.fillStyle = s;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}
export const POOL = [[0, 1], [0.35, 0.72], [0.7, 0.22]]; // light with a wide soft edge

// Wear on every painted object: blotches, grain and scratches on white, repeating without seams.
// Batches multiply their colours with it; stretched along a plank it reads as wood grain.
export const WEAR = 1.2; // m covered by one tile
export const wear = () => picture(512, 512, (g) => {
  const n = 512;
  const r = random(23);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, n, n);
  // Draw everything nine times, so whatever crosses an edge comes back on the other side.
  const wrapped = (draw) => { for (const i of [-n, 0, n]) for (const j of [-n, 0, n]) { g.save(); g.translate(i, j); draw(); g.restore(); } };
  for (let i = 0; i < 34; i++) {
    const [x, y, a, b, k, w] = [r() * n, r() * n, 20 + r() * 80, 15 + r() * 50, 0.05 + r() * 0.13, r() * 3];
    wrapped(() => spot(g, x, y, a, b, '40 32 24', k, undefined, w));
  }
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgb(30 24 18 / ${0.05 + r() * 0.16})`;
    g.fillRect(r() * n, r() * n, 1 + r() * 1.6, 1 + r() * 1.6);
  }
  for (let i = 0; i < 46; i++) {
    const [x, y, a, l] = [r() * n, r() * n, r() * 6.3, 6 + r() * 46];
    wrapped(() => {
      g.strokeStyle = `rgb(30 24 18 / ${0.1 + (i % 5) * 0.05})`;
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    });
  }
  // One clean corner for things that must stay unmarked, see `clean` in batch.js.
  g.fillStyle = '#fff';
  g.fillRect(0, n - 6, 6, 6);
});
