import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FOV, frame, GARAGE_DARK } from './framing.js';
import { GARAGE_CONFIG } from './garage/config.js';

// Keeps the car whole in the garage: the camera target may only move near it.
const REACH = new THREE.Vector3(1.6, 1.5, 0.9);

export function createViewport(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.toneMappingExposure = 1;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const plain = new THREE.Color('#393939');
  scene.background = plain;

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN };
  controls.minDistance = 3;
  controls.maxDistance = 30;
  controls.maxPolarAngle = Math.PI / 2; // stay above the floor

  // Optional subtle post-processing bloom pipeline (built lazily and used ONLY in Garasi mode).
  let composer = null;
  let bloomPass = null;
  const ensureComposer = () => {
    if (composer || !GARAGE_CONFIG.bloom.enabled) return composer;
    try {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      composer.setSize(w, h);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(w, h),
        GARAGE_CONFIG.bloom.strength,
        GARAGE_CONFIG.bloom.radius,
        GARAGE_CONFIG.bloom.threshold,
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    } catch {
      composer = null;
      bloomPass = null;
    }
    return composer;
  };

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

  // The garage is fetched and built the first time it is wanted, after the car is on screen, and
  // then kept. Until then the car stands in the dark; if it cannot be had, in the studio.
  const dark = new THREE.Color(GARAGE_DARK);
  let garage = null;
  let coming = null;
  let missing = false;
  let inGarage = false; // chosen by the user
  let bare = false; // wireframe is hard to read in front of the garage, so it borrows the studio
  let stageCallback = null;
  let size = { length: 4.4, width: 1.8, height: 1.29 };
  const garageActive = () => inGarage && !bare && !missing && Boolean(garage);
  function showStage() {
    const on = inGarage && !bare && !missing;
    const ready = on && Boolean(garage);
    studio.visible = !on;
    if (garage) garage.root.visible = on;
    scene.background = on ? dark : plain;
    // Apply Garasi-only lighting, fog, IBL, and ACES filmic tone mapping.
    scene.fog = ready ? garage.fog : null;
    scene.environment = ready ? garage.envMap : null;
    renderer.toneMapping = ready ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    renderer.toneMappingExposure = ready ? GARAGE_CONFIG.toneMappingExposure : 1;
    renderer.shadowMap.enabled = ready;
    stageCallback?.(ready);
    container.dataset.shown = !on ? 'studio' : garage ? 'garage' : 'waiting';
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
      garage?.update(camera.position, camera.aspect);
    }
    if (garageActive() && GARAGE_CONFIG.bloom.enabled) {
      const fx = ensureComposer();
      if (fx) {
        fx.render();
        return;
      }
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

  let currentView = 'persp';
  let focus = 'front_bumper';
  let stopCamera = () => {};
  function setView(name, smooth = false) {
    stopCamera();
    currentView = name;
    const { target, offset: goal } = frame(name, { focus, aspect: camera.aspect, size, garage: inGarage });
    const place = (offset, centre) => {
      controls.target.copy(centre);
      camera.position.copy(centre).add(offset);
      controls.update();
    };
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
    if (composer) {
      composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      composer.setSize(w, h);
      bloomPass?.resolution.set(w, h);
    }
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
    isGarageActive: garageActive,
    onStageChange(fn) {
      stageCallback = fn;
    },
    // `dimensions` from cars.json plus the height of the cabin.
    setCar(dimensions, height) {
      size = { ...dimensions, height };
      garage?.fit(size);
      if (!userMoved) setView(currentView);
    },
    // `load` returns a promise of the function that builds the garage.
    setStage(on, load) {
      inGarage = on;
      // Two frames and a pause: the car is drawn before the work for the garage starts.
      if (on) coming ??= new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done))); })
        .then(load)
        .then((make) => {
          garage = make(renderer);
          garage.fit(size);
          scene.add(garage.root);
        })
        .catch(() => { missing = true; })
        .then(() => {
          showStage();
          render();
        });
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
