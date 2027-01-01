// The garage must stay light, and may never touch the car or stand between it and the camera.
import * as THREE from 'three';
import { accessories } from '../src/kits/accessories.js';
import { SLOTS } from '../src/kits/index.js';
import { createCar } from '../src/viewport/car.js';
import { FOV, frame } from '../src/viewport/framing.js';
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

// The MOTOBILIST sign must be whole in every preset view that shows the back wall: inside the
// picture, not under the Studio / Garasi buttons, not behind the car or a lamp.
const BUTTONS = { width: 136, height: 46 }; // px, top right corner, with 2 px to spare
function checkSign(garage, car, body, report) {
  const { root, boxes } = garage;
  const sign = root.getObjectByName('sign');
  const lamps = root.getObjectByName('lamps');
  const size = { ...car.dimensions, height: car.shape.cabin.height };
  const problems = new Set();
  let least = Infinity;
  let pictures = 0;
  const screens = [];
  for (const w of [360, 375, 390, 412]) for (let h = 280; h <= 640; h += 10) screens.push([w, h]);
  // Tablets and desktops: every shape from upright to very wide, scaled to a usual height.
  for (let aspect = 0.75; aspect <= 3.4; aspect += 0.05) for (const h of [420, 560, 840]) if (aspect * h > 600) screens.push([Math.round(aspect * h), h]);
  for (const [w, h] of screens) {
    const camera = new THREE.PerspectiveCamera(FOV, w / h, 0.1, 100);
    for (const [name, focus] of [['persp', 'front_bumper'], ['persp', 'side_skirt'], ['persp', 'rear_bumper'], ['side', 'side_skirt'], ['front', 'front_bumper'], ['rear', 'rear_bumper'], ['top', 'front_bumper']]) {
      const { target, offset } = frame(name, { focus, aspect: w / h, size, garage: true });
      camera.position.copy(target).add(offset);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      garage.update(camera.position, camera.aspect);
      root.updateMatrixWorld(true);
      const label = `${w}x${h} ${name} ${focus}`;
      if (!sign.visible) {
        if (name === 'persp' || name === 'side') problems.add(`${label}: tidak tampil`);
        continue;
      }
      if (sign.material.opacity < 0.99) problems.add(`${label}: memudar`);
      pictures++;
      const box = new THREE.Box2();
      const p = new THREE.Vector3();
      const ray = new THREE.Ray(camera.position.clone());
      const hit = new THREE.Vector3();
      const blockers = [body, ...(lamps.visible ? boxes.filter((b) => b.mesh === 'lamps').map((b) => b.box) : [])];
      const at = sign.geometry.attributes.position;
      for (let i = 0; i < at.count; i++) {
        p.fromBufferAttribute(at, i).applyMatrix4(sign.matrixWorld);
        ray.direction.copy(p).sub(ray.origin).normalize();
        if (blockers.some((b) => ray.intersectBox(b, hit) && hit.distanceTo(ray.origin) < p.distanceTo(ray.origin))) problems.add(`${label}: tertutup`);
        p.project(camera);
        box.expandByPoint(new THREE.Vector2(((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h));
      }
      const margin = Math.min(box.min.x, w - box.max.x, box.min.y);
      least = Math.min(least, margin);
      if (margin < 4) problems.add(`${label}: terpotong, sisa ${margin.toFixed(0)} px`);
      if (box.max.x > w - BUTTONS.width && box.min.y < BUTTONS.height) problems.add(`${label}: di bawah tombol`);
    }
  }
  const list = [...problems];
  report(!list.length, `${car.id}: tulisan MOTOBILIST utuh di ${pictures} gambar (HP, tablet, desktop), jarak tepi paling kecil ${least.toFixed(0)} px${list.length ? ` -> ${list.length} masalah, contoh ${list.slice(0, 6).join('; ')}` : ''}`);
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

    checkSign(garage, car, body, report);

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
