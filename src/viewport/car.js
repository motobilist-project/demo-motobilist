import * as THREE from 'three';
import limitsData from '../data/limits.json' with { type: 'json' };
import { buildBody } from '../body/body.js';
import { archTrim } from '../body/overfender.js';
import { createSurface } from '../body/surface.js';
import { resolveAnchors } from '../kits/anchors.js';
import { accessories } from '../kits/accessories.js';
import { kits, SLOTS } from '../kits/index.js';
import { resolveLimits } from '../kits/limits.js';
import { applyShading, disposeGeometry } from './materials.js';

// The width in cars.json includes the factory overfenders; the panels are that much narrower.
function bodyOf(data) {
  const t = data.overfender?.thickness ?? 0;
  return { ...data, style: data.style ?? {}, dimensions: { ...data.dimensions, width: data.dimensions.width - 2 * t } };
}

// A car = fixed body + one swappable part per slot + any number of accessories.
// `parts` = kit per slot to start with; slots left out get the standard part.
export function createCar(data, parts = {}) {
  const car = bodyOf(data);
  const surface = createSurface(car);
  const limits = resolveLimits(limitsData, car);
  const anchors = resolveAnchors(surface, car, limits);
  const root = new THREE.Group();
  root.name = car.id;
  root.add(...buildBody(car, surface, anchors));

  const mounted = {};
  const fitted = {}; // accessory id -> group
  const wanted = new Set(); // chosen accessories, also the ones that do not fit right now
  const ctx = { surface, anchors, limits, mounted, trim: car.overfender?.width ?? 0 };
  let mode = 'solid';
  let inGarage = false;
  const remove = (part) => {
    root.remove(part);
    disposeGeometry(part);
  };
  const drop = (id) => {
    remove(fitted[id]);
    delete fitted[id];
  };
  const api = {
    root, surface, anchors, limits, mounted, fitted, wanted,
    // Why an accessory cannot be fitted right now, or null when it can.
    whyNot: (id) => accessories[id].reason(ctx),
    // Returns the new group, or null when nothing was added. An accessory that does not fit is
    // remembered and comes back with the first bumper that takes it.
    setAccessory(id, on) {
      if (on) wanted.add(id);
      else wanted.delete(id);
      if (on === Boolean(fitted[id])) return null;
      if (!on) {
        drop(id);
        return null;
      }
      if (api.whyNot(id)) return null;
      const next = accessories[id].build(ctx);
      next.userData = { accessory: id, slot: accessories[id].slot, from: accessories[id].from };
      applyShading(next, mode, { inGarage });
      fitted[id] = next;
      root.add(next);
      return next;
    },
    // Returns the new part, or null when it was already mounted.
    setPart(slot, kit) {
      if (mounted[slot]?.userData.kit === kit) return null;
      const next = kits[kit][slot](anchors[slot]);
      if (car.overfender) next.add(...archTrim(surface, anchors, car, slot, next));
      const old = mounted[slot];
      if (old) remove(old);
      Object.assign(next.userData, { slot, kit });
      applyShading(next, mode, { inGarage });
      mounted[slot] = next;
      root.add(next);
      // Accessories on this bumper are fitted again, or wait when they do not fit.
      for (const id of [...wanted].filter((k) => accessories[k].slot === slot)) {
        if (fitted[id]) drop(id);
        api.setAccessory(id, true);
      }
      return next;
    },
    setMode(name) {
      mode = name;
      applyShading(root, mode, { inGarage });
    },
    setGarageMode(on) {
      inGarage = Boolean(on);
      applyShading(root, mode, { inGarage });
    },
    dispose() {
      root.removeFromParent();
      disposeGeometry(root);
    },
  };
  for (const slot of SLOTS) api.setPart(slot, parts[slot] ?? 'standard');
  return api;
}
