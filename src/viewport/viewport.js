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

// In the garage the 3D view sits lower and a little further back, so the wall behind the car
// is in the picture. Keeps the car whole: the target may only move near it.
// `lift` moves the picture of the plain views up, without changing the size of the car.
const GARAGE = { rise: 0.14, back: 1.3, look: 0.46, lookTall: 0.3, lift: 0.25 };
const REACH = new THREE.Vector3(1.6, 1.5, 0.9);

export function createViewport(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const plain = new THREE.Color('#393939');
  scene.background = plain;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN };
  controls.minDistance = 3;
  controls.maxDistance = 30;
  controls.maxPolarAngle = Math.PI / 2; // stay above the floor

  // Floor grid and axis lines, all grayscale.
  const studio = new THREE.Group();
  scene.add(studio);
  studio.add(new THREE.GridHelper(20, 20, '#525252', '#4a4a4a'));
  const axis = (from, to, color) =>
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([from, to]),
      new THREE.LineBasicMaterial({ color }),
    );
  studio.add(
    axis(new THREE.Vector3(-10, 0.002, 0), new THREE.Vector3(10, 0.002, 0), '#8a8a8a'),
    axis(new THREE.Vector3(0, 0.002, -10), new THREE.Vector3(0, 0.002, 10), '#6c6c6c'),
  );

  // The garage is made the first time it is shown and then kept.
  let garage = null;
  let inGarage = false; // chosen by the user
  let bare = false; // wireframe is hard to read in front of the garage, so it borrows the studio
  let size = { length: 4.4, width: 1.8, height: 1.29 };
  function showStage() {
    const on = inGarage && !bare;
    studio.visible = !on;
    if (garage) garage.root.visible = on;
    scene.background = on ? garage.background : plain;
  }
  // Keep the camera out of the car, the floor and the walls while the user moves it.
  const keep = new THREE.Vector3();
  const ray = new THREE.Vector3();
  function constrain() {
    const t = controls.target;
    keep.set(THREE.MathUtils.clamp(t.x, -REACH.x, REACH.x), THREE.MathUtils.clamp(t.y, 0.2, REACH.y), THREE.MathUtils.clamp(t.z, -REACH.z, REACH.z));
    camera.position.add(ray.copy(keep).sub(t));
    t.copy(keep);
    // Distance from the target to the outside of a box around the car, along the line of sight.
    ray.copy(camera.position).sub(t).normalize();
    const exit = Math.min(
      (Math.sign(ray.x) * (size.length / 2 + 0.3) - t.x) / (ray.x || 1e-9),
      (Math.sign(ray.z) * (size.width / 2 + 0.3) - t.z) / (ray.z || 1e-9),
      ray.y > 0 ? (size.height + 0.3 - t.y) / ray.y : Infinity,
    );
    controls.minDistance = Math.max(2.2, exit + 0.2);
    controls.update();
  }
  const draw = () => {
    if (inGarage) {
      constrain();
      garage.update(camera.position);
    }
    renderer.render(scene, camera);
  };

  // Render only when something changes, to save battery on phones.
  let queued = false;
  const render = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      draw();
      queued = false;
    });
  };
  controls.addEventListener('change', render);

  // Short animations. Frames are only drawn while one is running.
  const running = new Set();
  let ticking = false;
  const tick = (now) => {
    for (const a of [...running]) {
      a.start ??= now;
      const t = Math.min(1, (now - a.start) / a.ms);
      a.step(t);
      if (t === 1) running.delete(a);
    }
    draw();
    ticking = running.size > 0;
    if (ticking) requestAnimationFrame(tick);
  };
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  // step(t) gets 0..1 and must leave the final state at 1. Returns a function that jumps there.
  function animate(ms, step) {
    if (reduced.matches) {
      step(1);
      render();
      return () => {};
    }
    const a = { ms, step };
    step(0); // a render() before the first tick must already show the starting state
    running.add(a);
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(tick);
    }
    return () => { if (running.delete(a)) step(1); };
  }

  // The framing was tuned on a 4.40 x 1.80 x 1.29 m car; other sizes shift it by the difference.
  let more = { length: 0, width: 0, height: 0 };
  let currentView = 'persp';
  let focus = 'front_bumper';
  let stopCamera = () => {};
  function setView(name, smooth = false) {
    stopCamera();
    currentView = name;
    const target = new THREE.Vector3(0, 0.62 + more.height / 2, 0);
    // Pull back far enough for the car to fit, including on portrait screens.
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const along = 2.5 + more.length / 2;
    const across = 1.25 + more.width / 2;
    const halfWidth = { persp: along - (focus === 'side_skirt' ? 0.05 : 0.2), front: across, rear: across, side: along, top: camera.aspect < 1 ? across + 0.05 : along }[name];
    const halfHeight = name === 'top' ? (camera.aspect < 1 ? along : across + 0.05) : 1.2 + more.height / 2;
    let dist = Math.max(halfWidth / (tan * camera.aspect), halfHeight / tan) + 1;
    // On a portrait screen, turn the top view so the car runs vertically.
    const dir = name === 'top' && camera.aspect < 1
      ? new THREE.Vector3(-0.0001, 1, 0)
      : (VIEWS[name] ?? FOCUS[focus]).clone();
    if (inGarage && name === 'persp') {
      const tall = camera.aspect < 1;
      dir.y = GARAGE.rise;
      target.y += tall ? GARAGE.lookTall : GARAGE.look;
      if (!tall) dist *= GARAGE.back;
    } else if (inGarage && name !== 'top') target.y += GARAGE.lift;
    const place = (offset, centre) => {
      controls.target.copy(centre);
      camera.position.copy(centre).add(offset);
      controls.update();
    };
    const goal = dir.clone().normalize().multiplyScalar(dist);
    if (!smooth) {
      place(goal, target);
      render();
      return;
    }
    // Swing around the car on a sphere, the short way round.
    const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    const to = new THREE.Spherical().setFromVector3(goal);
    const turn = THREE.MathUtils.euclideanModulo(to.theta - from.theta + Math.PI, 2 * Math.PI) - Math.PI;
    const start = controls.target.clone();
    let cancelled = false;
    const finish = animate(480, (t) => {
      if (cancelled) return;
      const k = THREE.MathUtils.smootherstep(t, 0, 1);
      const at = new THREE.Spherical(
        THREE.MathUtils.lerp(from.radius, to.radius, k), THREE.MathUtils.lerp(from.phi, to.phi, k), from.theta + turn * k);
      place(new THREE.Vector3().setFromSpherical(at), start.clone().lerp(target, k));
    });
    // Interrupting leaves the camera where it is, so the user can take over.
    stopCamera = () => { cancelled = true; finish(); };
  }

  let userMoved = false;
  controls.addEventListener('start', () => {
    userMoved = true;
    stopCamera();
  });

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
    animate,
    // `dimensions` from cars.json plus the height of the cabin.
    setCar(dimensions, height) {
      const { length, width } = dimensions;
      more = { length: length - 4.4, width: width - 1.8, height: height - 1.29 };
      size = { ...dimensions, height };
      garage?.fit(size);
      if (!userMoved) setView(currentView);
    },
    // `make` builds the garage; it is only called when it is needed for the first time.
    setStage(on, make) {
      if (on && !garage) {
        garage = make();
        garage.fit(size);
        scene.add(garage.root);
      }
      inGarage = on;
      if (!on) controls.minDistance = 3;
      showStage();
      if (!userMoved) setView(currentView);
      render();
    },
    setBare(on) {
      bare = on;
      showStage();
    },
    setFocus(slot) {
      focus = slot;
    },
    setView(name) {
      userMoved = false;
      setView(name, true);
    },
  };
}
