import * as THREE from 'three';
import { GARAGE_CONFIG } from './config.js';
import { picture, POOL, random, spot } from './paint.js';
import { ROOM } from './props.js';
import { createWallPBR } from './textures.js';
import { GARAGE_DARK } from '../framing.js';

// One picture per wall: ribbed petrol metal above, a concrete band below. Light, shade, grime
// and the glow of the work lamp are painted in, so a wall is two triangles.

const PETROL = '#2b4048'; // brighter than the #223238 of the palette: the light layer darkens it
const BAND = 1.18; // m, height of the concrete band
const WARM = '74 38 13'; // added to the petrol: multiplied, orange light would turn it green
const DUSK = '60 27 13';

// lights = [x, y, strength] of the tubes, cast = [x0, x1, y] shelves that shade the wall below,
// warm = [x, y, rx, ry, colour, strength]. All in metres along the wall.
const LOOK = {
  back: { lights: [[-1.4, 2.7, 1], [1.5, 2.7, 1]], cast: [-4.05, 4.05, 2.26], warm: [[-3.6, 1.7, 1.9, 1.7, WARM, 0.55]] },
  tail: { lights: [[-1, 2.1, 1], [1.8, 2.6, 0.6]], cast: [-2.1, 2.3, 2.26], warm: [[1.1, 1.8, 2.1, 1.6, WARM, 0.8]] },
  door: { lights: [[-2.6, 2.3, 0.8], [2.6, 2.3, 0.8]], warm: [[0, 0.5, 2.9, 1.2, DUSK, 0.5]] },
  front: { lights: [[-1.4, 2.4, 1], [1.6, 2.4, 1]] },
};
const SEED = { back: 99, tail: 75, door: 83, front: 106 };

function paint(name, half) {
  const { lights, cast, warm = [] } = LOOK[name];
  const k = 1024 / (2 * half); // px per metre
  return picture(1024, Math.round(ROOM.height * k), (g, { width: w, height: h }) => {
    const r = random(SEED[name]);
    const X = (x) => (x + half) * k;
    const Y = (y) => h - y * k;
    const along = () => (r() * 2 - 1) * half;
    g.fillStyle = PETROL;
    g.fillRect(0, 0, w, h);
    for (let x = -half; x < half; x += 0.16) { // ribs
      g.fillStyle = 'rgb(255 255 255 / 0.05)';
      g.fillRect(X(x), 0, 0.03 * k, h);
      g.fillStyle = 'rgb(0 0 0 / 0.22)';
      g.fillRect(X(x) + 0.03 * k, 0, 0.025 * k, h);
    }
    for (let x = -half; x < half; x += 1.28) { // sheets, with a seam and screws
      g.fillStyle = r() < 0.5 ? 'rgb(0 0 0 / 0.07)' : 'rgb(255 255 255 / 0.025)';
      g.fillRect(X(x), 0, 1.28 * k, h);
      g.fillStyle = 'rgb(0 0 0 / 0.4)';
      g.fillRect(X(x), 0, 1.5, h);
      g.fillStyle = 'rgb(210 220 220 / 0.18)';
      for (let y = 1.4; y < 3.5; y += 0.5) g.fillRect(X(x) + 4, Y(y), 2, 2);
    }
    g.fillStyle = '#2a3235';
    g.fillRect(0, Y(BAND), w, BAND * k);
    for (let i = 0; i < 46; i++) spot(g, X(along()), Y(r() * 1.2), (0.2 + r() * 0.6) * k, (0.1 + r() * 0.3) * k, r() < 0.5 ? '12 14 14' : '120 112 100', 0.1);
    for (let i = 0; i < 26; i++) { // rust and water runs
      const [x, y, l] = [along(), BAND + 0.1 + r() * 2, 0.2 + r() * 0.7];
      const run = g.createLinearGradient(0, Y(y), 0, Y(y - l));
      run.addColorStop(0, `rgb(${r() < 0.4 ? '110 66 40' : '10 14 16'} / 0.28)`);
      run.addColorStop(1, 'rgb(10 14 16 / 0)');
      g.fillStyle = run;
      g.fillRect(X(x), Y(y), 2 + r() * 5, l * k);
    }
    for (let i = 0; i < 40; i++) { // scrapes on the band
      g.strokeStyle = `rgb(200 200 190 / ${0.04 + r() * 0.08})`;
      const [x, y] = [X(along()), Y(r() * 1.1)];
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 60, y + (r() - 0.5) * 12);
      g.stroke();
    }

    // Light: a small picture of everything dim with bright pools, multiplied over the wall.
    const c = document.createElement('canvas');
    c.width = w / 4;
    c.height = Math.ceil(h / 4);
    const l = c.getContext('2d');
    l.scale(0.25, 0.25);
    l.fillStyle = 'rgb(120 126 130)';
    l.fillRect(0, 0, w, h + 4);
    l.globalCompositeOperation = 'lighter';
    for (const [x, y, s] of lights) spot(l, X(x), Y(y), 2.3 * k, 1.7 * k, '150 148 140', 0.85 * s, POOL);
    g.globalCompositeOperation = 'multiply';
    g.drawImage(c, 0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    for (const [x, y, rx, ry, color, s] of warm) spot(g, X(x), Y(y), rx * k, ry * k, color, s, POOL);
    g.globalCompositeOperation = 'multiply';

    // Shade that gets lighter from (x0, y0) to (x1, y1), over the rectangle between them.
    const shade = (x0, y0, x1, y1, strength, rect) => {
      const s = g.createLinearGradient(x0, y0, x1, y1);
      const v = Math.round(255 * (1 - strength));
      s.addColorStop(0, `rgb(${v} ${v} ${v})`);
      s.addColorStop(1, '#fff');
      g.fillStyle = s;
      g.fillRect(...rect);
    };
    if (cast) shade(0, Y(cast[2]), 0, Y(cast[2] - 0.8), 0.5, [X(cast[0]), Y(cast[2]), (cast[1] - cast[0]) * k, 0.8 * k]);
    shade(0, h, 0, Y(0.45), 0.55, [0, Y(0.45), w, 0.45 * k]);
    shade(0, 0, 1.2 * k, 0, 0.5, [0, 0, 1.2 * k, h]);
    shade(w, 0, w - 1.2 * k, 0, 0.5, [w - 1.2 * k, 0, 1.2 * k, h]);
    g.globalCompositeOperation = 'source-over';
    // Fade into the dark above, and a little at both ends.
    for (const [x1, y1, rect, strength] of [[0, 0.6 * k, [0, 0, w, 0.6 * k], 'ff'], [0.5 * k, 0, [0, 0, 0.5 * k, h], 'b0'], [-0.5 * k, 0, [w - 0.5 * k, 0, 0.5 * k, h], 'b0']]) {
      const from = x1 < 0 ? w : 0;
      const fade = g.createLinearGradient(from, 0, from + x1, y1);
      fade.addColorStop(0, GARAGE_DARK + strength);
      fade.addColorStop(1, `${GARAGE_DARK}00`);
      g.fillStyle = fade;
      g.fillRect(...rect);
    }
  });
}

export function createWall(name, half, place) {
  const map = paint(name, half);
  const { roughnessMap, bumpMap } = createWallPBR(half, ROOM.height, BAND);
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(2 * half, ROOM.height).translate(0, ROOM.height / 2, 0).applyMatrix4(place),
    new THREE.MeshStandardMaterial({
      map,
      roughnessMap,
      roughness: 1.0,
      bumpMap,
      bumpScale: GARAGE_CONFIG.walls.bumpScale,
      metalness: GARAGE_CONFIG.walls.metalness,
      color: map ? '#d8dde0' : '#1c292e',
      transparent: true,
      dithering: true,
      envMapIntensity: GARAGE_CONFIG.envIntensity.walls,
    }),
  );
  wall.name = `${name}-wall`;
  wall.renderOrder = 1.5; // before the things that hang on it
  wall.receiveShadow = true;
  return wall;
}
