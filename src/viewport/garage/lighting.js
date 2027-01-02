import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { GARAGE_CONFIG } from './config.js';
import { ROOM } from './props.js';

// Automotive studio/workshop lighting rig + procedural PMREM environment map (IBL).
// Guarded so headless Node geometry checks can construct the garage without WebGL.

let rectLibReady = false;
const ensureRectLib = () => {
  if (typeof document === 'undefined' || rectLibReady) return;
  try {
    RectAreaLightUniformsLib.init();
    rectLibReady = true;
  } catch {
    // Fallback cleanly if RectAreaLight uniforms fail to initialize.
  }
};

// Positions of the 4 ceiling LED fixtures (matched to lamps() in props.js).
export const LAMP_FIXTURES = [
  [-1.35, 3.3, -1.45],
  [1.35, 3.3, -1.45],
  [-1.35, 3.3, 1.45],
  [1.35, 3.3, 1.45],
];

// Procedural garage room scene baked into a PMREM cubemap for sharp LED reflections on
// car paint, glass, rims, and the polished epoxy floor.
export function buildGarageEnvMap(renderer) {
  if (typeof document === 'undefined' || !renderer) return null;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#13191d');

  // Room enclosure matching the garage proportions and dark petrol/slate palette.
  const roomMat = (color, roughness = 0.7) => new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  const enclosure = new THREE.Mesh(
    new THREE.BoxGeometry(ROOM.x * 2.2, ROOM.height * 1.15, ROOM.z * 2.2),
    roomMat('#1d272c'),
  );
  enclosure.position.y = ROOM.height * 0.55;
  envScene.add(enclosure);

  // Dark epoxy floor bounce
  const floorBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM.x * 2.2, ROOM.z * 2.2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#1a1e22' }),
  );
  envScene.add(floorBounce);

  // Crisp balanced overhead linear LED strips — sleek automotive reflections without glare.
  const ledStripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.65, 3.0) });
  for (const [x, y, z] of LAMP_FIXTURES) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.24).rotateX(Math.PI / 2), ledStripMat);
    strip.position.set(x, y + 0.04, z);
    envScene.add(strip);
  }
  // Subtle broad softbox fill panel above centre so roof & hood curves read continuously.
  const centerFill = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 1.4).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 0.92, 1.0) }),
  );
  centerFill.position.set(0, 3.65, 0);
  envScene.add(centerFill);

  // Thin vertical side highlight strips for crisp fender & shoulder reflection lines.
  const sideStripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, 1.3, 1.45) });
  for (const zSign of [-1, 1]) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 0.18), sideStripMat);
    s.position.set(0, 1.8, zSign * (ROOM.z * 1.05));
    if (zSign > 0) s.rotation.y = Math.PI;
    envScene.add(s);
  }

  // Warm work-lamp accent on the rear-left corner
  const workBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 1.2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.35, 0.65) }),
  );
  workBounce.position.set(-ROOM.x * 1.05, 1.9, -1.0);
  workBounce.rotation.y = Math.PI / 2;
  envScene.add(workBounce);

  // Dusk glow peeking under the open roller door (+x)
  const duskBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(3.0, 1.2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.05, 0.58) }),
  );
  duskBounce.position.set(ROOM.x * 1.05, 0.65, 0);
  duskBounce.rotation.y = -Math.PI / 2;
  envScene.add(duskBounce);

  const target = pmrem.fromScene(envScene, 0.025);
  envScene.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
  pmrem.dispose();
  return target;
}

// Creates the balanced studio-grade lighting group attached to the garage root.
export function createGarageLights() {
  ensureRectLib();
  const L = GARAGE_CONFIG.lights;
  const group = new THREE.Group();
  group.name = 'garage-lights';

  // Soft cool-slate ambient bounce from ceiling down to dark warm floor.
  const hemi = new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemiIntensity);
  group.add(hemi);

  // Primary front-3/4 key light with high-res PCFSoft shadow map.
  const key = new THREE.DirectionalLight(L.keyColor, L.keyIntensity);
  key.position.set(...L.keyPosition);
  key.castShadow = true;
  key.shadow.mapSize.set(L.shadowMapSize, L.shadowMapSize);
  key.shadow.camera.near = 1.0;
  key.shadow.camera.far = 16;
  const frustum = 5.4;
  key.shadow.camera.left = -frustum;
  key.shadow.camera.right = frustum;
  key.shadow.camera.top = frustum;
  key.shadow.camera.bottom = -frustum;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.022;
  key.shadow.radius = 2.6;
  group.add(key);

  // Rear-opposite rim light to cleanly separate the silhouette from the dark background.
  const rim = new THREE.DirectionalLight(L.rimColor, L.rimIntensity);
  rim.position.set(...L.rimPosition);
  group.add(rim);

  // Subtle side fill so side skirts and recessed bumper intakes keep legible detail.
  const fill = new THREE.DirectionalLight(L.fillColor, L.fillIntensity);
  fill.position.set(...L.fillPosition);
  group.add(fill);

  // Overhead linear LED RectAreaLights right below the ceiling fixtures.
  if (rectLibReady) {
    for (const [x, y, z] of LAMP_FIXTURES) {
      const area = new THREE.RectAreaLight(L.panelColor, L.panelIntensity, L.panelWidth, L.panelDepth);
      area.position.set(x, y - 0.04, z);
      area.lookAt(x, 0, z);
      group.add(area);
    }
  }

  // Warm practical accent from the corner work lamp.
  const work = new THREE.PointLight(L.workColor, L.workIntensity, L.workDistance, 2);
  work.position.set(-3.15, 1.9, -1.0);
  group.add(work);

  // Subtle warm dusk bounce coming through the open roller door (pulled back to avoid hot spots).
  const dusk = new THREE.PointLight(L.duskColor, L.duskIntensity, L.duskDistance, 2);
  dusk.position.set(4.6, 1.05, 0);
  group.add(dusk);

  return group;
}

// Emissive LED bar overlays tucked right under the 4 ceiling fixtures so UnrealBloomPass
// gives them a soft halo without blooming walls or the car.
export function createLedStrips() {
  const { color, emissive, emissiveIntensity } = GARAGE_CONFIG.led;
  const group = new THREE.Group();
  group.name = 'led-strips';
  const geo = new THREE.BoxGeometry(1.42, 0.022, 0.09);
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity,
    roughness: 0.2,
    metalness: 0,
    transparent: true,
    toneMapped: false,
    depthWrite: true,
  });
  for (const [x, , z] of LAMP_FIXTURES) {
    const bar = new THREE.Mesh(geo, mat);
    bar.position.set(x, 3.33, z);
    bar.renderOrder = 2.1;
    group.add(bar);
  }
  return { group, material: mat };
}
