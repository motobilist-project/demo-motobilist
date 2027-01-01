import * as THREE from 'three';
import { rounded } from '../../geometry/shape.js';

// MOTOBILIST in heavy slanted letters, drawn here so no font is needed. Letters are 1 high.
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const LETTERS = {
  M: [1.15, [[0, 0], [0.27, 0], [0.27, 0.55], [0.49, 0.12], [0.66, 0.12], [0.88, 0.55], [0.88, 0], [1.15, 0], [1.15, 1], [0.85, 1], [0.575, 0.45], [0.3, 1], [0, 1]]],
  O: [0.95, rounded(rect(0, 0, 0.95, 1), 0.24, 3), rounded(rect(0.25, 0.24, 0.7, 0.76), 0.09, 2)],
  T: [0.9, [[0.325, 0], [0.575, 0], [0.575, 0.76], [0.9, 0.76], [0.9, 1], [0, 1], [0, 0.76], [0.325, 0.76]]],
  B: [0.92, rounded([[0, 0], [0.92, 0], [0.92, 0.46], [0.84, 0.51], [0.89, 0.56], [0.89, 1], [0, 1]], [0, 0.2, 0.08, 0, 0.08, 0.2, 0], 3),
    rounded(rect(0.25, 0.2, 0.67, 0.41), 0.06, 2), rounded(rect(0.25, 0.6, 0.64, 0.8), 0.06, 2)],
  I: [0.26, rect(0, 0, 0.26, 1)],
  L: [0.8, [[0, 0], [0.8, 0], [0.8, 0.24], [0.26, 0.24], [0.26, 1], [0, 1]]],
  S: [0.9, rounded([[0, 0], [0.9, 0], [0.9, 0.61], [0.25, 0.61], [0.25, 0.77], [0.9, 0.77], [0.9, 1], [0, 1], [0, 0.39], [0.65, 0.39], [0.65, 0.23], [0, 0.23]],
    [0, 0.2, 0.18, 0.04, 0.04, 0, 0, 0.2, 0.18, 0.04, 0.04, 0], 3)],
};
const GAP = 0.15;
const SLANT = 0.2;

// Calls add(geometry) for every letter. The word starts at x and is `width` wide.
export function drawSign(text, x, y, width, depth, add) {
  const total = [...text].reduce((s, c) => s + LETTERS[c][0] + GAP, SLANT - GAP);
  const k = width / total;
  let left = 0;
  for (const c of text) {
    const [w, ...loops] = LETTERS[c];
    const [outer, ...holes] = loops.map((loop) => loop.map(([a, b]) => new THREE.Vector2(x + (left + a + SLANT * b) * k, y + b * k)));
    const shape = new THREE.Shape(outer);
    shape.holes = holes.map((h) => new THREE.Path(h));
    add(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }));
    left += w + GAP;
  }
}
