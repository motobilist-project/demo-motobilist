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
  let mode = 'solid';
  const api = {
    root, surface, anchors, limits, mounted,
    // Returns the new part, or null when it was already mounted.
    setPart(slot, kit) {
      if (mounted[slot]?.userData.kit === kit) return null;
      const next = kits[kit][slot](anchors[slot]);
      const old = mounted[slot];
      if (old) {
        root.remove(old);
        disposeGeometry(old);
      }
      next.userData = { slot, kit };
      applyShading(next, mode);
      mounted[slot] = next;
      root.add(next);
      return next;
    },
    setMode(name) {
      mode = name;
      applyShading(root, mode);
    },
    dispose() {
      root.removeFromParent();
      disposeGeometry(root);
    },
  };
  for (const slot of SLOTS) api.setPart(slot, 'standard');
  return api;
}
