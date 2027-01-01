import cars from './data/cars.json';
import parts from './data/parts.json';
import { SLOTS } from './kits/index.js';
import { createCar } from './viewport/car.js';
import { playInstall, stopInstall } from './viewport/install.js';
import { createViewport } from './viewport/viewport.js';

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
  model.setMode(on ? 'wire' : 'solid');
  viewport.render();
});

// Part library: family buttons, plus a small A/B choice for families with two versions.
const catalog = parts.filter((p) => p.compatibility.includes(car.bodyType));
const families = [...new Set(catalog.map((p) => p.family))];
const partOf = (slot, kit) => catalog.find((p) => p.slot === slot && p.kit === kit);
const kitsOf = (family) => [...new Map(catalog.filter((p) => p.family === family).map((p) => [p.kit, p])).values()];
const title = (p) => (p.variant ? `${p.name} ${p.variant}` : p.name);

const selected = Object.fromEntries(SLOTS.map((slot) => [slot, 'standard']));
// Last version used per family, so switching back and forth keeps it.
const lastKit = Object.fromEntries(families.map((f) => [f, kitsOf(f)[0].kit]));
const slots = $('slots');
const variants = $('variants');
const actions = $('actions');
let activeSlot = SLOTS[0];

function button(text, { pressed, key, label, onClick, disabled = false }) {
  const b = document.createElement('button');
  b.textContent = text;
  b.dataset.key = key;
  b.disabled = disabled;
  if (label) b.setAttribute('aria-label', label);
  if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed));
  b.addEventListener('click', onClick);
  return b;
}

function install(choice) {
  for (const [slot, kit] of Object.entries(choice)) {
    selected[slot] = kit;
    lastKit[partOf(slot, kit).family] = kit;
    if (model.mounted[slot].userData.kit === kit) continue;
    stopInstall(model.mounted[slot]);
    playInstall(viewport, model.setPart(slot, kit), slot);
  }
  viewport.render();
  renderLibrary();
}
const fullKit = (kit) => Object.fromEntries(SLOTS.map((slot) => [slot, kit]));

function renderLibrary() {
  // Rebuilding the buttons would drop keyboard focus, so put it back afterwards.
  const focused = document.activeElement?.dataset?.key;
  const current = partOf(activeSlot, selected[activeSlot]);
  for (const tab of slots.children) {
    const slot = tab.dataset.slot;
    tab.setAttribute('aria-selected', String(slot === activeSlot));
    tab.querySelector('small').textContent = title(partOf(slot, selected[slot]));
  }
  variants.replaceChildren(...families.map((family) => {
    const kit = family === current.family ? current.kit : lastKit[family];
    const p = partOf(activeSlot, kit);
    return button(p.name, {
      key: `family-${family}`, pressed: family === current.family, label: `${title(p)}: ${p.description}`,
      onClick: () => install({ [activeSlot]: kit }),
    });
  }));

  const versions = kitsOf(current.family);
  const ab = document.createElement('div');
  ab.className = 'group ab';
  ab.setAttribute('role', 'group');
  ab.setAttribute('aria-label', `Versi ${current.name}`);
  ab.append(...versions.map((v) => button(v.variant, {
    key: `version-${v.variant}`, pressed: v.kit === current.kit, label: title(partOf(activeSlot, v.kit)),
    onClick: () => install({ [activeSlot]: v.kit }),
  })));
  const isFull = (kit) => SLOTS.every((slot) => selected[slot] === kit);
  const standard = current.kit === 'standard';
  actions.replaceChildren(
    ...(versions.length > 1 ? [ab] : []),
    button(standard ? 'Full kit' : `Full kit ${title(current)}`, {
      key: 'full', pressed: !standard && isFull(current.kit), disabled: standard, onClick: () => install(fullKit(current.kit)),
    }),
    button('Reset ke standar', { key: 'reset', disabled: isFull('standard'), onClick: () => install(fullKit('standard')) }),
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
