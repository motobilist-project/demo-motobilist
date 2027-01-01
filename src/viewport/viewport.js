import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// Camera directions for the preset views.
const VIEWS = {
  front: new THREE.Vector3(1, 0, 0),
  rear: new THREE.Vector3(-1, 0, 0),
  side: new THREE.Vector3(0, 0, 1),
  top: new THREE.Vector3(0, 1, 0.0001),
};

// The 3D view looks at the part being edited.
const FOCUS = {
  front_bumper: new THREE.Vector3(1, 0.42, 0.95),
  side_skirt: new THREE.Vector3(-0.22, 0.3, 1),
  rear_bumper: new THREE.Vector3(-1, 0.42, 0.95),
};

export function createViewport(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#393939');

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN };
  controls.minDistance = 3;
  controls.maxDistance = 30;
  controls.maxPolarAngle = Math.PI / 2; // stay above the floor

  // Floor grid and axis lines, all grayscale.
  const grid = new THREE.GridHelper(20, 20, '#525252', '#4a4a4a');
  scene.add(grid);
  const axis = (from, to, color) =>
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([from, to]),
      new THREE.LineBasicMaterial({ color }),
    );
  scene.add(
    axis(new THREE.Vector3(-10, 0.002, 0), new THREE.Vector3(10, 0.002, 0), '#8a8a8a'),
    axis(new THREE.Vector3(0, 0.002, -10), new THREE.Vector3(0, 0.002, 10), '#6c6c6c'),
  );

  // Render only when something changes, to save battery on phones.
  let queued = false;
  const render = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      renderer.render(scene, camera);
    });
  };
  controls.addEventListener('change', render);

  let currentView = 'persp';
  let focus = 'front_bumper';
  function setView(name) {
    currentView = name;
    const target = new THREE.Vector3(0, 0.62, 0);
    // Pull back far enough for the car to fit, including on portrait screens.
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const halfWidth = { persp: focus === 'side_skirt' ? 2.45 : 2.3, front: 1.25, rear: 1.25, side: 2.5, top: camera.aspect < 1 ? 1.3 : 2.5 }[name];
    const halfHeight = name === 'top' ? (camera.aspect < 1 ? 2.5 : 1.3) : 1.2;
    const dist = Math.max(halfWidth / (tan * camera.aspect), halfHeight / tan) + 1;
    // On a portrait screen, turn the top view so the car runs vertically.
    const dir = name === 'top' && camera.aspect < 1
      ? new THREE.Vector3(-0.0001, 1, 0)
      : VIEWS[name] ?? FOCUS[focus];
    camera.position.copy(dir).normalize().multiplyScalar(dist).add(target);
    controls.target.copy(target);
    controls.update();
    render();
  }

  let userMoved = false;
  controls.addEventListener('start', () => { userMoved = true; });

  function resize() {
    const { clientWidth: w, clientHeight: h } = container;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // Keep the framing right after rotation, unless the user has moved the camera.
    if (!userMoved) setView(currentView);
    render();
  }
  new ResizeObserver(resize).observe(container);
  resize();

  return {
    scene,
    render,
    setFocus(slot) {
      focus = slot;
    },
    setView(name) {
      userMoved = false;
      setView(name);
    },
  };
}
