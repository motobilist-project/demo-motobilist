import { carFromAddress } from './data/car.js';
import cars from './data/cars.json';
import parts from './data/parts.json';
import presets from './data/presets.json';
import { SLOTS } from './kits/index.js';
import { createCar } from './viewport/car.js';
import { playInstall, stopInstall } from './viewport/install.js';
import { createViewport } from './viewport/viewport.js';

const $ = (id) => document.getElementById(id);
const viewport = createViewport($('viewport'));
let car;
let model;
// Put a body on the floor. Only one exists at a time, so switching never piles up geometry.
function placeCar(next, parts) {
  if (model) for (const part of installed()) stopInstall(part);
  model?.dispose();
  car = next;
  model = createCar(car, parts);
  model.setGarageMode(viewport.isGarageActive());
  viewport.scene.add(model.root);
  viewport.setCar(car.dimensions, car.shape.cabin.height);
}
viewport.onStageChange((on) => model?.setGarageMode(on));
const installed = () => [...Object.values(model.mounted), ...Object.values(model.fitted)];
placeCar(carFromAddress());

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
  viewport.setBare(on);
  viewport.render();
});

// Background: the garage unless the visitor chose the plain studio before.
const STAGE = 'motobilist-latar';
const stages = $('stages');
function showStage(name) {
  for (const b of stages.children) b.setAttribute('aria-pressed', String(b.dataset.stage === name));
  viewport.setStage(name === 'garage', () => import('./viewport/garage/index.js').then((m) => m.createGarage));
}
const stored = () => {
  try { return localStorage.getItem(STAGE); } catch { return null; } // storage may be blocked
};
showStage(stored() === 'studio' ? 'studio' : 'garage');
stages.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  showStage(b.dataset.stage);
  try { localStorage.setItem(STAGE, b.dataset.stage); } catch { /* works, but is not remembered */ }
});

// Part library: family buttons, plus a small A/B choice for families with two versions.
const catalog = parts;
const fits = (p) => p.compatibility.includes(car.bodyType);
const extras = catalog.filter((p) => p.slot === 'accessory');
const families = [...new Set(catalog.filter((p) => p.family).map((p) => p.family))];
const partOf = (slot, kit) => catalog.find((p) => p.slot === slot && p.kit === kit);
const kitsOf = (family) => [...new Map(catalog.filter((p) => p.family === family).map((p) => [p.kit, p])).values()];
const title = (p) => (p.variant ? `${p.name} ${p.variant}` : p.name);

const selected = Object.fromEntries(SLOTS.map((slot) => [slot, 'standard']));
// Last version used per family, so switching back and forth keeps it.
const lastKit = Object.fromEntries(families.map((f) => [f, kitsOf(f)[0].kit]));
const slots = $('slots');
const variants = $('variants');
const actions = $('actions');
let activeSlot = SLOTS[0]; // a slot, or 'accessory'

// Body choice. Parts and accessories stay on when the new body takes them.
const bodies = $('bodies');
bodies.append(...cars.map((c) => button(c.name, {
  key: `body-${c.bodyType}`, pressed: c === car, onClick: () => c !== car && chooseBody(c),
})));
function chooseBody(next) {
  const wanted = [...model.wanted];
  for (const slot of SLOTS) if (!partOf(slot, selected[slot]).compatibility.includes(next.bodyType)) selected[slot] = 'standard';
  placeCar(next, selected);
  for (const id of wanted) model.setAccessory(id, true);
  if (wire.getAttribute('aria-pressed') === 'true') model.setMode('wire');
  for (const b of bodies.children) b.setAttribute('aria-pressed', String(b.dataset.key === `body-${car.bodyType}`));
  showView(views.querySelector('[aria-pressed=true]').dataset.view);
  viewport.render();
  renderLibrary();
}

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

// `extra` lists the accessories that must be on afterwards; leave it out to keep them.
function install(choice, extra) {
  for (const [slot, kit] of Object.entries(choice)) {
    selected[slot] = kit;
    lastKit[partOf(slot, kit).family] = kit;
    if (model.mounted[slot].userData.kit === kit) continue;
    stopInstall(model.mounted[slot]);
    for (const a of Object.values(model.fitted)) stopInstall(a);
    playInstall(viewport, model.setPart(slot, kit), slot);
    // Accessories on this bumper were rebuilt and move in together with it.
    for (const a of Object.values(model.fitted)) if (a.userData.slot === slot) playInstall(viewport, a, slot);
  }
  if (extra) for (const { id } of extras) toggle(id, extra.includes(id));
  viewport.render();
  renderLibrary();
}
function toggle(id, on) {
  if (model.fitted[id]) stopInstall(model.fitted[id]);
  const added = model.setAccessory(id, on);
  if (added) playInstall(viewport, added, added.userData.from);
}
const presetOf = (kit) => presets[kit] ?? [];
const fullKit = (kit) => install(Object.fromEntries(SLOTS.map((slot) => [slot, kit])), presetOf(kit));
const isFull = (kit) => SLOTS.every((slot) => selected[slot] === kit)
  && extras.every(({ id }) => model.wanted.has(id) === presetOf(kit).includes(id));
// Accessories that are best seen from behind.
const REAR = ['lip-spoiler', 'exhaust-tip', 'roof-fin'];

const reasonFor = (p) => (fits(p) ? model.whyNot(p.id) : 'Tidak tersedia untuk bodi ini');

function renderAccessories() {
  variants.replaceChildren(...extras.map((p) => {
    const on = Boolean(model.fitted[p.id]);
    const why = on ? null : reasonFor(p);
    return button(p.name, {
      key: `accessory-${p.id}`, pressed: on, disabled: Boolean(why), label: `${p.name}: ${why ?? p.description}`,
      onClick: () => {
        toggle(p.id, !on);
        if (!on) {
          viewport.setFocus(REAR.includes(p.id) ? 'rear_bumper' : 'front_bumper');
          showView('persp');
        }
        viewport.render();
        renderLibrary();
      },
    });
  }));
  const note = document.createElement('p');
  note.className = 'note';
  const refused = extras.filter((p) => !model.fitted[p.id] && reasonFor(p));
  // Accessories chosen earlier that have to wait say so, in few words: small phones have no room.
  note.textContent = refused.map((p) => `${p.name}: ${reasonFor(p)}${model.wanted.has(p.id) ? ' (menunggu)' : ''}.`).join(' ');
  actions.replaceChildren(note, resetButton());
}
// Small phones show only "Reset", so the longest kit name next to it still fits.
function resetButton() {
  const b = button('Reset', { key: 'reset', label: 'Reset ke standar', disabled: isFull('standard'), onClick: () => fullKit('standard') });
  const rest = document.createElement('span');
  rest.className = 'rest';
  rest.textContent = ' ke standar';
  b.append(rest);
  return b;
}

function renderLibrary() {
  // Rebuilding the buttons would drop keyboard focus, so put it back afterwards.
  const focused = document.activeElement?.dataset?.key;
  const current = activeSlot === 'accessory' ? null : partOf(activeSlot, selected[activeSlot]);
  const count = Object.keys(model.fitted).length;
  variants.classList.toggle('toggles', !current);
  for (const tab of slots.children) {
    const slot = tab.dataset.slot;
    tab.setAttribute('aria-selected', String(slot === activeSlot));
    tab.querySelector('small').textContent = slot === 'accessory' ? (count ? `${count} terpasang` : 'Tidak ada') : title(partOf(slot, selected[slot]));
  }
  if (current) renderKits(current);
  else renderAccessories();
  if (focused) document.querySelector(`[data-key="${focused}"]`)?.focus();
}

function renderKits(current) {
  variants.replaceChildren(...families.map((family) => {
    const kit = family === current.family ? current.kit : lastKit[family];
    const p = partOf(activeSlot, kit);
    return button(p.name, {
      disabled: !fits(p),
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
  const standard = current.kit === 'standard';
  actions.replaceChildren(
    ...(versions.length > 1 ? [ab] : []),
    button(standard ? 'Full kit' : `Full kit ${title(current)}`, {
      key: 'full', pressed: !standard && isFull(current.kit), disabled: standard, onClick: () => fullKit(current.kit),
    }),
    resetButton(),
  );
}

slots.addEventListener('click', (e) => {
  const tab = e.target.closest('button');
  if (!tab) return;
  activeSlot = tab.dataset.slot;
  // Turn the car so the chosen part faces the user.
  if (activeSlot !== 'accessory') {
    viewport.setFocus(activeSlot);
    showView('persp');
  }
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
