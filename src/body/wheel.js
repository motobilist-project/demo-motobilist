import * as THREE from 'three';
import { mesh } from '../viewport/materials.js';

export function buildWheel(d, x, side, { spokes = 5, splitSpokes = true } = {}) {
  const g = new THREE.Group();
  const r = d.wheelRadius;
  const w = d.wheelWidth;
  const lathe = (pts, mat) => {
    const m = mesh(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a * r, side * b * w)), 40), mat);
    m.rotation.x = Math.PI / 2;
    return m;
  };
  // Cross-sections revolved around the axle, as [radius / r, offset / width].
  g.add(
    lathe([[0.7, -0.5], [0.93, -0.5], [1, -0.36], [1, 0.36], [0.94, 0.5], [0.74, 0.5]], 'tire'),
    lathe([[0.765, 0.5], [0.755, 0.508], [0.735, 0.47], [0.69, 0.4], [0.66, 0.1], [0.66, -0.4]], 'rim'),
    lathe([[0.001, 0.02], [0.52, 0.02], [0.52, -0.06]], 'lens'), // brake disc
    lathe([[0.001, -0.3], [0.7, -0.3]], 'trim'),
    lathe([[0.001, 0.37], [0.09, 0.37], [0.15, 0.31], [0.17, 0.1]], 'rim'),
  );
  // Single or split spokes, each a tapered bar from hub to rim.
  for (let i = 0; i < spokes; i++) {
    for (const k of splitSpokes ? [-1, 1] : [0]) {
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const p = geo.attributes.position;
      for (let v = 0; v < p.count; v++) {
        const t = p.getY(v) + 0.5; // 0 = hub, 1 = rim
        const wide = (t ? 0.06 : 0.07) * r * (splitSpokes ? 1 : 1.9);
        const centre = k * (t ? 0.13 : 0.045) * r;
        p.setXYZ(v, p.getX(v) * wide + centre, (0.1 + 0.6 * t) * r, side * w * (0.34 + 0.07 * t + p.getZ(v) * 0.12));
      }
      geo.computeVertexNormals();
      const spoke = mesh(geo, 'rim');
      spoke.rotation.z = (i / spokes) * Math.PI * 2;
      g.add(spoke);
    }
  }
  g.position.set(x, r, side * (d.width / 2 - w / 2 - 0.022));
  return g;
}
