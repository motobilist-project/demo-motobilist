// The garage must stay light, and may never touch the car or stand between it and the camera.
import * as THREE from 'three';
import { accessories } from '../src/kits/accessories.js';
import { SLOTS } from '../src/kits/index.js';
import { createCar } from '../src/viewport/car.js';
import { createGarage } from '../src/viewport/garage/index.js';

const MAX_TRIANGLES = 20000;
const ROOM_AROUND = 0.3; // free floor around the widest kit, in metres

// Smallest box that holds the car with every kit and accessory.
function outline(car, families) {
  const model = createCar(car);
  const box = new THREE.Box3();
  for (const id of Object.keys(accessories)) model.setAccessory(id, true);
  for (const kit of families) {
    for (const slot of SLOTS) model.setPart(slot, kit);
    model.root.updateMatrixWorld(true);
    box.union(new THREE.Box3().setFromObject(model.root, true));
  }
  model.dispose();
  return box;
}

export function checkGarage(cars, kitsFor, { report, triangles, vertices }) {
  console.log('\ngarasi');
  const garage = createGarage();
  const { root, boxes } = garage;
  const meshes = Object.fromEntries(root.children.map((m) => [m.name, m]));
  const total = triangles(root);
  let bad = 0;
  vertices(root, (v) => { if (!Number.isFinite(v.x + v.y + v.z)) bad++; });
  report(total < MAX_TRIANGLES && !bad, `${total} segitiga (batas ${MAX_TRIANGLES}), ${root.children.length} mesh, ${bad} titik rusak`);
  const orphans = boxes.filter((b) => !meshes[b.mesh]);
  report(boxes.length > 10 && !orphans.length, `${boxes.length} benda tercatat untuk dicek`);

  for (const car of cars) {
    const body = outline(car, kitsFor(car));
    garage.fit({ ...car.dimensions, height: car.shape.cabin.height });
    const free = body.clone().expandByVector(new THREE.Vector3(ROOM_AROUND, 0.1, ROOM_AROUND));
    const hits = boxes.filter((b) => b.box.intersectsBox(free)).map((b) => b.name);
    report(!hits.length, `${car.id}: tidak ada benda dalam ${ROOM_AROUND * 100} cm dari mobil${hits.length ? ` -> ${hits.join(', ')}` : ''}`);

    // Look at the car from everywhere, and follow the line of sight to points all over it.
    const points = [];
    for (const i of [0, 0.25, 0.5, 0.75, 1]) for (const j of [0.02, 0.5, 1]) for (const k of [0, 0.5, 1]) {
      points.push(new THREE.Vector3(i, j, k).multiply(body.getSize(new THREE.Vector3())).add(body.min));
    }
    const ray = new THREE.Ray();
    const at = new THREE.Vector3();
    const eye = new THREE.Vector3();
    const blocked = new Set();
    let inside = 0;
    let cameras = 0;
    let shown = 0;
    for (let turn = 0; turn < 360; turn += 4) for (const tilt of [0.5, 4, 8, 15, 25, 40, 60, 80, 89.9]) for (const far of [3.2, 4.5, 6, 8, 11, 16, 30]) {
      eye.setFromSphericalCoords(far, THREE.MathUtils.degToRad(90 - tilt), THREE.MathUtils.degToRad(turn));
      eye.y += 0.62;
      if (body.containsPoint(eye)) continue;
      cameras++;
      garage.update(eye);
      const seen = boxes.filter((b) => meshes[b.mesh].visible);
      shown += seen.length;
      for (const { name, box } of seen) {
        if (box.containsPoint(eye)) inside++;
        for (const p of points) {
          ray.origin.copy(eye);
          ray.direction.copy(p).sub(eye).normalize();
          if (ray.intersectBox(box, at) && at.distanceTo(eye) < p.distanceTo(eye)) blocked.add(`${name} (putar ${turn}, naik ${tilt}, jarak ${far})`);
        }
      }
    }
    const list = [...blocked];
    report(!list.length && !inside && shown > cameras, `${car.id}: mobil terlihat utuh dari ${cameras} posisi kamera, ${inside} kamera di dalam benda${list.length ? ` -> ${list.length} terhalang, contoh ${list.slice(0, 4).join('; ')}` : ''}`);
  }
  garage.dispose();
}
