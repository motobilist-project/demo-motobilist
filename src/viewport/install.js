import * as THREE from 'three';

// The "fitting" moment: a new part slides in from its mounting direction while its edges
// light up briefly.

const SLIDE = 250; // ms
const GLOW = 520;
const DISTANCE = 0.38; // m

const running = new WeakMap();

const FROM = { front_bumper: 'x', side_skirt: 'z', rear_bumper: '-x' };

// `from` is an axis, or a slot name for parts that move together with that slot.
export function playInstall(viewport, part, origin) {
  const from = FROM[origin] ?? origin;
  const pieces = [];
  const box = new THREE.Box3();
  for (const m of part.children) {
    if (!m.isMesh) continue;
    const dir = new THREE.Vector3();
    if (from === 'x') dir.x = 1;
    else if (from === '-x') dir.x = -1;
    else if (from === 'y') dir.y = 1;
    else dir.z = Math.sign(box.setFromObject(m).getCenter(new THREE.Vector3()).z);
    pieces.push({ m, home: m.position.clone(), dir });
  }
  // Collected first, because the glow lines are added below the meshes.
  const glow = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false });
  const lines = pieces.filter(({ m }) => m.userData.material !== 'lens').map(({ m }) => {
    const l = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 32), glow);
    m.add(l);
    return l;
  });
  let done = false;
  const finish = viewport.animate(GLOW, (t) => {
    if (done) return;
    const k = Math.min(1, (t * GLOW) / SLIDE);
    const left = (1 - k) ** 3 * DISTANCE;
    for (const { m, home, dir } of pieces) m.position.copy(home).addScaledVector(dir, left);
    glow.opacity = k < 1 ? k : 1 - (t * GLOW - SLIDE) / (GLOW - SLIDE);
    if (t === 1) {
      done = true;
      for (const l of lines) {
        l.removeFromParent();
        l.geometry.dispose();
      }
      glow.dispose();
    }
  });
  running.set(part, finish);
}

// Jump to the end, for example when the part is swapped again before it has landed.
export function stopInstall(part) {
  running.get(part)?.();
}
