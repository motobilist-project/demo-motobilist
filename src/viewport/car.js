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
export function createCar(data) {
  const car = bodyOf(data);
  const surface = createSurface(car);
  const limits = resolveLimits(limitsData, car);
  const anchors = resolveAnchors(surface, car, limits);
  const root = new THREE.Group();
  root.name = car.id;
  root.add(...buildBody(car, surface, anchors));

  const mounted = {};
  const fitted = {}; // accessory id -> group
  const ctx = { surface, anchors, limits, mounted };
  let mode = 'solid';
  const remove = (part) => {
    root.remove(part);
    disposeGeometry(part);
  };
  const api = {
    root, surface, anchors, limits, mounted, fitted,
    // Why an accessory cannot be fitted right now, or null when it can.
    whyNot: (id) => accessories[id].reason(ctx),
    // Returns the new group, or null when nothing was added.
    setAccessory(id, on) {
      if (fitted[id]) {
        if (on) return null;
        remove(fitted[id]);
        delete fitted[id];
        return null;
      }
      if (!on || api.whyNot(id)) return null;
      const next = accessories[id].build(ctx);
      next.userData = { accessory: id, slot: accessories[id].slot, from: accessories[id].from };
      applyShading(next, mode);
      fitted[id] = next;
      root.add(next);
      return next;
    },
    // Returns the new part, or null when it was already mounted.
    setPart(slot, kit) {
      if (mounted[slot]?.userData.kit === kit) return null;
      const next = kits[kit][slot](anchors[slot]);
      if (car.overfender) next.add(...archTrim(surface, anchors, car, slot));
      const old = mounted[slot];
      if (old) remove(old);
      Object.assign(next.userData, { slot, kit });
      applyShading(next, mode);
      mounted[slot] = next;
      root.add(next);
      // Accessories on this bumper are fitted again, or dropped when they no longer fit.
      for (const id of Object.keys(fitted).filter((k) => accessories[k].slot === slot)) {
        api.setAccessory(id, false);
        api.setAccessory(id, true);
      }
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
