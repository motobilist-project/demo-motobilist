import * as THREE from 'three';
import limitsData from '../data/limits.json' with { type: 'json' };
import { buildBody } from '../body/body.js';
import { createSurface } from '../body/surface.js';
import { resolveAnchors } from '../kits/anchors.js';
import { kits, SLOTS } from '../kits/index.js';
import { resolveLimits } from '../kits/limits.js';
import { applyShading, disposeGeometry } from './materials.js';

// A car = fixed body + one swappable part per slot.
export function createCar(car) {
  const surface = createSurface(car);
  const limits = resolveLimits(limitsData, car);
  const anchors = resolveAnchors(surface, car, limits);
  const root = new THREE.Group();
  root.name = car.id;
  root.add(...buildBody(car, surface, anchors));

  const mounted = {};
  let wireframe = false;
  const api = {
    root, surface, anchors, limits, mounted,
    setPart(slot, family) {
      if (mounted[slot]?.userData.family === family) return;
      const next = kits[family][slot](anchors[slot]);
      const old = mounted[slot];
      if (old) {
        root.remove(old);
        disposeGeometry(old);
      }
      next.userData = { slot, family };
      applyShading(next, wireframe);
      mounted[slot] = next;
      root.add(next);
    },
    setWireframe(on) {
      wireframe = on;
      applyShading(root, on);
    },
    dispose() {
      root.removeFromParent();
      disposeGeometry(root);
    },
  };
  for (const slot of SLOTS) api.setPart(slot, 'standard');
  return api;
}
