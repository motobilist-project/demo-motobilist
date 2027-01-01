import cars from './data/cars.json';
import { createCar } from './viewport/car.js';
import { createViewport } from './viewport/viewport.js';
import './style.css';

const viewport = createViewport(document.getElementById('viewport'));
const car = cars[0];
const model = createCar(car);
viewport.scene.add(model.root);
document.getElementById('car-name').textContent = car.name;
viewport.render();

function pick(group, button) {
  for (const b of group.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b === button));
}

const views = document.getElementById('views');
views.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  pick(views, b);
  viewport.setView(b.dataset.view);
});

const shading = document.getElementById('shading');
shading.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  pick(shading, b);
  model.setWireframe(b.dataset.mode === 'wire');
  viewport.render();
});

// Blender-style shortcuts: 1 front, 9 rear, 3 side, 7 top, 0 perspective, Z shading.
const keys = { 1: 'front', 9: 'rear', 3: 'side', 7: 'top', 0: 'persp' };
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (keys[e.key]) views.querySelector(`[data-view="${keys[e.key]}"]`).click();
  if (e.key.toLowerCase() === 'z') shading.querySelector('[aria-pressed="false"]').click();
});
