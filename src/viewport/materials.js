import * as THREE from 'three';

// Procedural matcap, so there is no third-party texture to license.
function makeMatcap(base, light, dark) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(96, 80, 8, 128, 128, 150);
  grad.addColorStop(0, light);
  grad.addColorStop(0.55, base);
  grad.addColorStop(1, dark);
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const clay = (base, light, dark) =>
  new THREE.MeshMatcapMaterial({ matcap: makeMatcap(base, light, dark), side: THREE.DoubleSide });

export const materials = {
  paint: clay('#9a9a9a', '#e6e6e6', '#3f3f3f'),
  glass: clay('#3a3a3a', '#a8a8a8', '#141414'),
  tire: clay('#262626', '#5c5c5c', '#0c0c0c'),
  rim: clay('#b4b4b4', '#f4f4f4', '#4a4a4a'),
};
