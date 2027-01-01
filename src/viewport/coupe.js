import * as THREE from 'three';
import { materials } from './materials.js';

// Axes: +X = front of the car, +Y = up, Z = width. Units are meters.

// Extrude a side profile across the width, then narrow it with taper(x, y).
function extrudeProfile(shape, width, bevel, taper) {
  const depth = width - bevel * 2;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 3,
    curveSegments: 20,
  });
  geo.translate(0, 0, -depth / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setZ(i, p.getZ(i) * taper(p.getX(i), p.getY(i)));
  }
  geo.computeVertexNormals();
  // The side caps are large triangles that the taper bends slightly. Point their
  // normals sideways so the bend does not show up as shading streaks.
  const n = geo.attributes.normal;
  const caps = geo.groups[0];
  for (let i = caps.start; i < caps.start + caps.count; i++) {
    n.setXYZ(i, 0, 0, Math.sign(p.getZ(i)));
  }
  return geo;
}

function lowerBody(d) {
  const half = d.length / 2;
  const axle = d.wheelbase / 2;
  const y0 = d.rideHeight;
  const arch = d.wheelRadius + 0.06;
  const dy = d.wheelRadius - y0; // wheel center height above the sill
  const a = Math.asin(dy / arch);
  const dx = Math.cos(a) * arch;

  const s = new THREE.Shape();
  s.moveTo(-half + 0.08, y0 + 0.06);
  s.lineTo(-axle - dx, y0);
  s.absarc(-axle, d.wheelRadius, arch, Math.PI + a, -a, true); // rear arch
  s.lineTo(axle - dx, y0);
  s.absarc(axle, d.wheelRadius, arch, Math.PI + a, -a, true); // front arch
  s.lineTo(half - 0.1, y0);
  s.quadraticCurveTo(half, y0 + 0.02, half, y0 + 0.18); // nose
  s.quadraticCurveTo(half, 0.62, half - 0.28, 0.69);
  s.quadraticCurveTo(1.35, 0.83, 0.78, 0.89); // hood
  s.lineTo(-1.35, 0.93); // beltline
  s.quadraticCurveTo(-1.75, 0.98, -half + 0.06, 0.93); // trunk lid
  s.quadraticCurveTo(-half - 0.02, 0.7, -half, 0.45);
  s.lineTo(-half + 0.08, y0 + 0.06);

  // Narrow the nose, tail and top edge a little.
  return extrudeProfile(s, d.width, 0.045, (x, y) => {
    const end = Math.max(0, (Math.abs(x) - 1.3) / (half - 1.3));
    const top = Math.max(0, (y - 0.6) / 0.4);
    return 1 - 0.14 * end * end - 0.07 * top;
  });
}

// Greenhouse: the glass volume sitting on the beltline.
const greenhouseTaper = (d) => (x, y) =>
  1 - 0.28 * THREE.MathUtils.clamp((y - 0.88) / 0.45, 0, 1);

function glasshouse() {
  const s = new THREE.Shape();
  s.moveTo(0.82, 0.86);
  s.quadraticCurveTo(0.35, 1.2, 0.02, 1.29); // windshield
  s.quadraticCurveTo(-0.45, 1.36, -0.85, 1.25);
  s.quadraticCurveTo(-1.25, 1.12, -1.6, 0.9); // fastback rear glass
  s.lineTo(0.82, 0.86);
  return s;
}

function roofPanel() {
  const s = new THREE.Shape();
  s.moveTo(0.06, 1.268);
  s.quadraticCurveTo(-0.45, 1.372, -0.92, 1.232);
  s.lineTo(-0.9, 1.2);
  s.quadraticCurveTo(-0.45, 1.318, 0.06, 1.232);
  s.lineTo(0.06, 1.268);
  return s;
}

function wheel(d, x, side) {
  const g = new THREE.Group();
  const r = d.wheelRadius;
  const w = d.wheelWidth;

  // Tire cross-section revolved around the axle.
  const profile = [
    [r * 0.66, -w / 2], [r * 0.93, -w / 2], [r, -w / 3],
    [r, w / 3], [r * 0.93, w / 2], [r * 0.66, w / 2],
  ].map(([px, py]) => new THREE.Vector2(px, py));
  const tire = new THREE.Mesh(new THREE.LatheGeometry(profile, 40), materials.tire);
  tire.rotation.x = Math.PI / 2;
  g.add(tire);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.66, r * 0.66, w * 0.7, 40, 1, true), materials.rim);
  barrel.rotation.x = Math.PI / 2;
  const back = new THREE.Mesh(new THREE.CircleGeometry(r * 0.66, 40), materials.tire);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.16, r * 0.16, 0.05, 20), materials.rim);
  hub.rotation.x = Math.PI / 2;
  hub.position.z = side * w * 0.38;
  g.add(barrel, back, hub);

  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(r * 0.13, r * 0.64, 0.03), materials.rim);
    const a = (i / 5) * Math.PI * 2;
    spoke.position.set(-Math.sin(a) * r * 0.34, Math.cos(a) * r * 0.34, side * w * 0.36);
    spoke.rotation.z = a;
    g.add(spoke);
  }

  g.position.set(x, r, side * (d.width / 2 - w / 2 - 0.03));
  return g;
}

function part(name, ...children) {
  const g = new THREE.Group();
  g.name = name;
  g.add(...children);
  return g;
}

export function buildCoupe(car) {
  const d = car.dimensions;
  const root = new THREE.Group();
  root.name = car.id;

  const body = new THREE.Mesh(lowerBody(d), materials.paint);
  const glass = new THREE.Mesh(extrudeProfile(glasshouse(), d.width - 0.22, 0.05, greenhouseTaper(d)), materials.glass);
  const roof = new THREE.Mesh(extrudeProfile(roofPanel(), d.width - 0.2, 0.012, greenhouseTaper(d)), materials.paint);

  const axle = d.wheelbase / 2;
  root.add(
    part('body', body),
    part('glass', glass),
    part('roof', roof),
    part('wheels', wheel(d, axle, 1), wheel(d, axle, -1), wheel(d, -axle, 1), wheel(d, -axle, -1)),
  );
  return root;
}
