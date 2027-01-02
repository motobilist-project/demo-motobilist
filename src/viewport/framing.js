import * as THREE from 'three';

// Where the camera stands for every preset view. Kept apart from the viewport so the checks
// can use the same numbers without a browser.

export const FOV = 32;
export const GARAGE_DARK = '#12181a'; // around the garage; floor and walls fade into it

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
// is in the picture. `lift` moves the picture of the plain views up, without changing the size
// of the car.
const GARAGE = { rise: 0.14, back: 1.3, look: 0.46, lookTall: 0.3, lift: 0.25 };

// Returns the point to look at and the offset of the camera from it. `size` is the car's
// length, width and height; the framing was tuned on a 4.40 x 1.80 x 1.29 m car and other
// sizes shift it by the difference.
export function frame(name, { focus, aspect, size, garage }) {
  const more = { length: size.length - 4.4, width: size.width - 1.8, height: size.height - 1.29 };
  const target = new THREE.Vector3(0, 0.62 + more.height / 2, 0);
  // Pull back far enough for the car to fit, including on portrait screens.
  const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const along = 2.5 + more.length / 2;
  const across = 1.25 + more.width / 2;
  const halfWidth = { persp: along - (focus === 'side_skirt' ? 0.05 : 0.2), front: across, rear: across, side: along, top: aspect < 1 ? across + 0.05 : along }[name];
  const halfHeight = name === 'top' ? (aspect < 1 ? along : across + 0.05) : 1.2 + more.height / 2;
  let dist = Math.max(halfWidth / (tan * aspect), halfHeight / tan) + 1;
  // On a portrait screen, turn the top view so the car runs vertically.
  const dir = name === 'top' && aspect < 1
    ? new THREE.Vector3(-0.0001, 1, 0)
    : (VIEWS[name] ?? FOCUS[focus]).clone();
  if (garage && name === 'persp') {
    const tall = aspect < 1;
    dir.y = GARAGE.rise;
    target.y += tall ? GARAGE.lookTall : GARAGE.look;
    if (!tall) dist *= GARAGE.back;
  } else if (garage && name !== 'top') target.y += GARAGE.lift;
  return { target, offset: dir.normalize().multiplyScalar(dist) };
}
