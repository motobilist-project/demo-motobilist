// Resolve the design limits for one car. Every value is an ASSUMPTION kept in
// src/data/limits.json; a car may override any of them with its own "limits" block.
export function resolveLimits(defaults, car) {
  const out = {};
  for (const [key, entry] of Object.entries(defaults)) {
    if (!key.startsWith('_')) out[key] = car.limits?.[key] ?? entry.value;
  }
  return out;
}

// Steepest ramp (degrees) the car can meet before the point (x, y) touches it.
// `reach` is the horizontal distance from the wheel centre to the point.
export function rampAngle(reach, y, wheelRadius) {
  const h = wheelRadius - y;
  const dist = Math.hypot(reach, h);
  if (dist <= wheelRadius) return 90;
  return ((Math.asin(wheelRadius / dist) - Math.atan2(h, reach)) * 180) / Math.PI;
}
