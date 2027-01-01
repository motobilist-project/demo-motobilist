import cars from './data/cars.json';
import parts from './data/parts.json';
import { SLOTS } from './kits/index.js';
import { createCar } from './viewport/car.js';
import { createViewport } from './viewport/viewport.js';
import './style.css';

const $ = (id) => document.getElementById(id);
const viewport = createViewport($('viewport'));
const car = cars[0];
const model = createCar(car);
viewport.scene.add(model.root);
$('car-name').textContent = car.name;

// Display controls.
const views = $('views');
function showView(name) {
  for (const b of views.children) b.setAttribute('aria-pressed', String(b.dataset.view === name));
  viewport.setView(name);
}
views.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) showView(b.dataset.view);
});

const wire = $('wire');
wire.addEventListener('click', () => {
  const on = wire.getAttribute('aria-pressed') !== 'true';
  wire.setAttribute('aria-pressed', String(on));
  model.setWireframe(on);
  viewport.render();
});

// Part library.
const catalog = parts.filter((p) => p.compatibility.includes(car.bodyType));
const families = [...new Map(catalog.map((p) => [p.family, p.name])).entries()];
const selected = Object.fromEntries(SLOTS.map((slot) => [slot, 'standard']));
const slots = $('slots');
const variants = $('variants');
const full = $('full');
let activeSlot = SLOTS[0];

function button(text, pressed, onClick, detail = '') {
  const b = document.createElement('button');
  b.append(text);
  if (detail) {
    const small = document.createElement('small');
    small.textContent = detail;
    b.append(small);
  }
  b.setAttribute('aria-pressed', String(pressed));
  b.addEventListener('click', onClick);
  return b;
}

function install(choice) {
  for (const [slot, family] of Object.entries(choice)) {
    selected[slot] = family;
    model.setPart(slot, family);
  }
  viewport.render();
  renderLibrary();
}

function renderLibrary() {
  // Rebuilding the buttons would drop keyboard focus, so put it back afterwards.
  const focused = document.activeElement?.dataset?.key;
  for (const tab of slots.children) {
    const slot = tab.dataset.slot;
    tab.setAttribute('aria-selected', String(slot === activeSlot));
    tab.querySelector('small').textContent = catalog.find((p) => p.slot === slot && p.family === selected[slot]).name;
  }
  variants.replaceChildren(...catalog.filter((p) => p.slot === activeSlot).map((p) => {
    const b = button(p.name, selected[activeSlot] === p.family, () => install({ [activeSlot]: p.family }), p.description);
    b.dataset.part = b.dataset.key = p.id;
    return b;
  }));
  const isFull = (family) => SLOTS.every((slot) => selected[slot] === family);
  const all = (family) => () => install(Object.fromEntries(SLOTS.map((slot) => [slot, family])));
  full.replaceChildren(
    ...families.filter(([id]) => id !== 'standard').map(([id, name]) => {
      const b = button(`Full kit ${name}`, isFull(id), all(id));
      b.dataset.kit = b.dataset.key = id;
      return b;
    }),
    (() => {
      const b = button('Reset ke standar', false, all('standard'));
      b.removeAttribute('aria-pressed');
      b.disabled = isFull('standard');
      b.dataset.kit = b.dataset.key = 'standard';
      return b;
    })(),
  );
  if (focused) document.querySelector(`[data-key="${focused}"]`)?.focus();
}

slots.addEventListener('click', (e) => {
  const tab = e.target.closest('button');
  if (!tab) return;
  activeSlot = tab.dataset.slot;
  // Turn the car so the chosen part faces the user.
  viewport.setFocus(activeSlot);
  showView('persp');
  renderLibrary();
});

renderLibrary();
viewport.render();

// Blender-style shortcuts: 1 front, 9 rear, 3 side, 7 top, 0 perspective, Z shading.
const keys = { 1: 'front', 9: 'rear', 3: 'side', 7: 'top', 0: 'persp' };
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (keys[e.key]) showView(keys[e.key]);
  if (e.key.toLowerCase() === 'z') wire.click();
});
