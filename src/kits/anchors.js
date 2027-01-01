import { clamp, lerp, smoothstep } from '../geometry/curve.js';
import { rampHeight } from './limits.js';

// Anchors tell a kit where its slot is. cars.json only stores the seam heights; width,
// height, position and wheel arch cuts are read from the body surface, so they always match.
//
// Bumper charts use (a, y): a = distance around the bumper from the car's centre line,
// negative on one side and positive on the other. Front and rear work the same way.
// Skirt charts use (x, y): x = position along the car, positive to the front.

export const GAP = 0.003; // half of a shut line
export const RIM = 0.03; // depth of folded panel edges

// Slot heights the kits were drawn on. `scale` tells a kit how much taller or lower this car's
// slot is, so lips, fins and ducts keep their proportions on every body.
const DRAWN = { front_bumper: 0.365, side_skirt: 0.12, rear_bumper: 0.41 };
const scaleOf = (slot, height) => Math.round((height / DRAWN[slot]) * 1000) / 1000;

// Cars with factory overfenders: whatever a kit draws next to the wheel arch stays below the
// overfender, so the overfender always lies on top and kits need not know about it.
const TUCK = 0.02; // m, distance over which a part comes back to its full depth
const archDistance = (surface, car, point) => (a, y) => {
  const cy = car.dimensions.wheelRadius;
  const x = Math.abs(point(a, y, 0)[0]) - surface.axle;
  return (y < cy ? Math.abs(x) : Math.hypot(x, y - cy)) - surface.archR;
};
function underTrim(surface, car, point) {
  const o = car.overfender;
  if (!o) return point;
  const q = archDistance(surface, car, point);
  return (a, y, out) => point(a, y, out <= 0.003 ? out : lerp(0.003, out, smoothstep(o.width + 0.006, o.width + TUCK, q(a, y))));
}
// 0..1 factor for full, rounded surfaces: lets them flatten out softly towards an overfender.
function calmAt(surface, car, point) {
  const o = car.overfender;
  if (!o) return () => 1;
  const q = archDistance(surface, car, point);
  return (a, y) => smoothstep(o.width - 0.01, o.width + 0.12, q(a, y));
}
const trimWidth = (car) => (car.overfender ? car.overfender.width + TUCK : 0);

// Arch outline from the height y0 down to `bottom`, on the side facing away from the door
// (dir = 1) or facing the door (dir = -1). Returned as [reach from axle, y].
function archPath(surface, d, y0, bottom) {
  const r = surface.archR;
  const t0 = Math.asin(clamp((y0 - d.wheelRadius) / r, -1, 1));
  const path = [];
  const n = 10;
  for (let i = 0; i <= n; i++) {
    const t = lerp(t0, 0, i / n);
    path.push([Math.cos(t) * r, d.wheelRadius + Math.sin(t) * r]);
  }
  path.push([r, bottom]);
  return path;
}

// Sample positions plus the corner marks, dropping samples that sit almost on a mark.
const withMarks = (samples, marks) =>
  [...samples.filter((a) => marks.every((m) => Math.abs(m - a) > 0.012)), ...marks].sort((a, b) => a - b);

function bumperAnchor(slot, surface, car, limits) {
  const d = car.dimensions;
  const rear = slot === 'rear_bumper';
  const def = car.anchors[slot];
  const dir = rear ? -1 : 1;
  const aAtX = (x) => (rear ? surface.S - surface.sAtX(x) : surface.sAtX(x));
  const aAtZ = (z) => (rear ? surface.S - surface.sAtZ(z, true) : surface.sAtZ(z));
  const reach = Math.cos(Math.asin((def.seamArch - d.wheelRadius) / surface.archR)) * surface.archR;
  const seamEnd = aAtX(dir * (surface.axle + reach));
  const edgeEnd = aAtX(dir * (surface.axle + surface.archR));
  const seam = (a) => lerp(def.seamCenter, def.seamArch, smoothstep(0.25, 1, Math.abs(a) / seamEnd));
  const chart = rear ? {
    point: underTrim(surface, car, (a, y, out) => surface.wall.point(surface.S + a, y, out)),
    reach: (a, y, ends, sides) => surface.wall.reach(surface.S + a, y, ends, sides),
  } : { ...surface.wall, point: underTrim(surface, car, surface.wall.point) };
  const bottom = rear
    ? (a) => surface.base + 0.045 * (1 - smoothstep(0.35, 1, Math.abs(a) / edgeEnd))
    : () => surface.base;

  // Closed outline of the slot. Kits may pass their own bottom edge; `marks` are positions
  // where that edge has a corner, so the corner stays sharp.
  const outline = (bottomFn = bottom, marks = []) => {
    const top = (a) => seam(a) - GAP;
    const half = [];
    const n = 16;
    for (let i = 0; i <= n; i++) half.push([(seamEnd * i) / n, top((seamEnd * i) / n)]);
    const arch = archPath(surface, d, top(seamEnd), bottomFn(edgeEnd))
      .map(([r, y]) => [aAtX(dir * (surface.axle + r)), y]);
    half.push(...arch.slice(1));
    const along = withMarks(Array.from({ length: n }, (_, i) => (edgeEnd * i) / n), marks);
    for (const a of along.reverse()) half.push([a, bottomFn(a)]);
    const mirror = half.slice(1, -1).reverse().map(([a, y]) => [-a, y]);
    return [...half, ...mirror];
  };

  const tip = chart.point(0, lerp(surface.base, def.seamCenter, 0.45), 0);
  return {
    slot, chart, dir, seam, bottom, outline, aAtX, aAtZ, seamEnd, edgeEnd,
    // Like edgeEnd, but clear of an overfender. For things that must stay fully visible.
    freeEnd: aAtX(dir * (surface.axle + surface.archR + trimWidth(car))),
    scale: scaleOf(slot, def.seamCenter - surface.base),
    calm: calmAt(surface, car, chart.point),
    // Lowest height a front part may have when it sticks out `extra` past the car.
    lowest: (extra) => Math.max(limits.minGroundClearance,
      rear ? 0 : rampHeight(surface.hl + extra - surface.axle, limits.minApproachAngle, d.wheelRadius)) + 0.002,
    position: [tip[0], surface.base, 0],
    width: d.width,
    height: def.seamCenter - surface.base,
    archCut: { axleX: dir * surface.axle, radius: surface.archR, centerY: d.wheelRadius },
    factory: car.factory ?? {},
    tune: car.kits ?? {}, // optional numbers per car, see cars.json
    dimensions: d, limits,
  };
}

function skirtAnchor(surface, car, limits) {
  const d = car.dimensions;
  const def = car.anchors.side_skirt;
  const end = surface.axle - surface.archR;
  const seam = (x) => lerp(def.seamRear, def.seamFront, clamp((x + end) / (2 * end), 0, 1));
  const bottom = () => surface.base;
  const sideChart = (side) => ({
    flip: side > 0,
    side,
    point: underTrim(surface, car, (x, y, out) => surface.wall.point(side * surface.sAtX(x), y, out)),
    reach: (x, y, sides) => surface.wall.reach(side * surface.sAtX(x), y, 0, sides),
  });
  return {
    slot: 'side_skirt', charts: [sideChart(1), sideChart(-1)], seam, bottom, end,
    freeEnd: end - trimWidth(car),
    scale: scaleOf('side_skirt', seam(0) - surface.base),
    calm: calmAt(surface, car, (x, y, out) => surface.wall.point(surface.sAtX(x), y, out)),
    outline: (bottomFn = bottom, marks = []) => {
      const n = 12;
      const at = (i) => lerp(-end, end, i / n);
      const top = [];
      const low = [];
      for (let i = 0; i <= n; i++) {
        top.push([at(i), seam(at(i)) - GAP]);
      }
      for (const x of withMarks(Array.from({ length: n + 1 }, (_, i) => at(i)), marks)) low.push([x, bottomFn(x)]);
      return [...low, ...top.reverse()];
    },
    lowest: () => limits.minGroundClearance + 0.002,
    position: [0, surface.base, d.width / 2],
    width: 2 * end,
    height: seam(0) - surface.base,
    archCut: { axleX: surface.axle, radius: surface.archR, centerY: d.wheelRadius },
    factory: car.factory ?? {},
    tune: car.kits ?? {}, // optional numbers per car, see cars.json
    dimensions: d, limits,
  };
}

export function resolveAnchors(surface, car, carLimits) {
  // The side limit counts from the full width, so panels next to an overfender get a bit more.
  const limits = { ...carLimits, maxExtraSide: carLimits.maxExtraSide + (car.overfender?.thickness ?? 0) };
  // Heights shared by all three slots, for lines that run around the whole car. They are
  // set by the lowest skirt seam, because the skirt has the least room.
  const sk = car.anchors.side_skirt;
  const size = car.kits?.beltScale ?? scaleOf('side_skirt', (sk.seamFront + sk.seamRear) / 2 - surface.base);
  const width = 0.017 * size;
  const pitch = 0.038 * size;
  const high = Math.min(sk.seamFront, sk.seamRear) - 0.015 - width / 2;
  const belt = { width, heights: [high - 2 * pitch, high - pitch, high] };
  return {
    front_bumper: { ...bumperAnchor('front_bumper', surface, car, limits), belt },
    side_skirt: { ...skirtAnchor(surface, car, limits), belt },
    rear_bumper: { ...bumperAnchor('rear_bumper', surface, car, limits), belt },
  };
}
