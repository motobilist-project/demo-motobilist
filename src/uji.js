import * as THREE from 'three';
import { carFromAddress } from './data/car.js';
import parts from './data/parts.json';
import { SLOTS } from './kits/index.js';
import { createCar } from './viewport/car.js';

// Unlabelled comparison page (?uji=1, body with &mobil=suv). Every variant of a slot is drawn with the same camera,
// in random order, marked only with a letter. Names stay out of the page until asked for.

const SIZE = [880, 620];
const TITLES = { front_bumper: 'Bagian depan', side_skirt: 'Bagian samping', rear_bumper: 'Bagian belakang' };
// Camera direction, point looked at, and visible half width in metres.
const CAMERAS = {
  front_bumper: [[1, 0.3, 0.72], [1.05, 0.5, 0.05], 1.5],
  side_skirt: [[0.12, 0.2, 1], [0, 0.42, 0], 1.6],
  rear_bumper: [[-1, 0.3, 0.72], [-1.05, 0.52, 0.05], 1.5],
};
const MODES = { solid: '#393939', silhouette: '#dcdcdc' };

const car = carFromAddress();
// The cameras were set on a 4.40 x 1.29 m car. Other bodies shift and widen the view.
const longer = car.dimensions.length / 2 - 2.2;
const taller = car.shape.cabin.height - 1.29;
const MAX = 5; // more than this and nobody can keep them apart
const catalog = parts.filter((p) => p.uji && p.compatibility.includes(car.bodyType));

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(...SIZE, false);
const scene = new THREE.Scene();
const model = createCar(car);
scene.add(model.root);

const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// The image addresses are random blob ids, so they give nothing away either.
const shoot = () => new Promise((done) => {
  renderer.domElement.toBlob((b) => done(URL.createObjectURL(b)), 'image/png');
});

const rows = SLOTS.map((slot) => ({
  slot,
  items: shuffle(catalog.filter((p) => p.slot === slot).slice(0, MAX)).map((part, i) => ({ part, letter: String.fromCharCode(65 + i), src: {} })),
}));

async function draw(mode) {
  model.setMode(mode);
  scene.background = new THREE.Color(MODES[mode]);
  for (const { slot, items } of rows) {
    const [dir, look, half] = CAMERAS[slot];
    const camera = new THREE.PerspectiveCamera(26, SIZE[0] / SIZE[1], 0.1, 100);
    const target = new THREE.Vector3(look[0] + Math.sign(look[0]) * longer, look[1] + taller / 3, look[2]);
    const dist = (half + taller / 2) / (Math.tan(THREE.MathUtils.degToRad(13)) * camera.aspect);
    camera.position.set(...dir).normalize().multiplyScalar(dist).add(target);
    camera.lookAt(target);
    for (const s of SLOTS) model.setPart(s, 'standard');
    for (const item of items) {
      model.setPart(slot, item.part.kit);
      renderer.render(scene, camera);
      item.src[mode] = await shoot();
    }
  }
}

const el = (tag, props = {}, ...children) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
};

let mode = 'solid';
const images = [];
const zoomed = el('img');
const caption = el('p');
const dialog = el('dialog', { className: 'zoom' }, zoomed, caption, el('button', { textContent: 'Tutup', onclick: () => dialog.close() }));
dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target === zoomed) dialog.close(); });

const answers = [];
const list = rows.map(({ slot, items }) => el('section', {},
  el('h2', { textContent: TITLES[slot] }),
  el('div', { className: 'strip', tabIndex: 0 }, ...items.map((item) => {
    const img = el('img', { alt: `Varian ${item.letter}`, width: SIZE[0], height: SIZE[1] });
    images.push({ img, item });
    const answer = el('span', { className: 'answer' });
    answers.push({ answer, item });
    return el('figure', {},
      el('button', {
        onclick: () => {
          zoomed.src = item.src[mode];
          caption.textContent = `${TITLES[slot]}, ${item.letter}`;
          dialog.showModal();
        },
      }, img),
      el('figcaption', {}, el('b', { textContent: item.letter }), answer));
  }))));

const toggle = el('button', { textContent: 'Mode siluet' });
toggle.setAttribute('aria-pressed', 'false');
toggle.onclick = async () => {
  mode = mode === 'solid' ? 'silhouette' : 'solid';
  toggle.setAttribute('aria-pressed', String(mode === 'silhouette'));
  await show();
};
const reveal = el('button', { textContent: 'Buka jawaban', id: 'reveal' });
reveal.onclick = () => {
  const open = reveal.textContent === 'Buka jawaban';
  reveal.textContent = open ? 'Tutup jawaban' : 'Buka jawaban';
  for (const { answer, item: { part } } of answers) answer.textContent = open ? ` ${part.name}${part.variant ? ` ${part.variant}` : ''}` : '';
};

async function show() {
  if (!images[0].item.src[mode]) await draw(mode);
  for (const { img, item } of images) img.src = item.src[mode];
  document.body.dataset.ready = mode;
}

document.title = 'Uji tanpa label';
document.getElementById('app').replaceWith(el('div', { id: 'uji' },
  el('header', {}, el('strong', { textContent: `Uji tanpa label: ${car.name}` }), toggle),
  el('p', { className: 'hint', textContent: 'Geser ke samping untuk melihat semua varian. Ketuk gambar untuk memperbesar.' }),
  ...list,
  el('footer', {}, reveal, el('small', { textContent: 'Prototype Project Motobilist. Original design, not commercial! Legalitas pemasangan belum diverifikasi.' })),
  dialog));
show();
