import { clamp, lerp, smoothstep } from '../geometry/curve.js';
import { panel, sweep } from '../geometry/panel.js';
import { mesh } from '../viewport/materials.js';
import { GAP, RIM } from './anchors.js';
import { bar, bumperPoint, exhaust, fin, group, HAS_EXHAUST, mirrored, recess, rounded, symmetric, trayOut, undertray, withMounts } from './tools.js';

// OLD STYLE C: retro-visioner classic kit. Wrap-around chrome bumper bars with upright vertical
// overriders ("gigi bumper"), deep rounded chin spoiler with round fog lamps, 3-ribbed classic
// chrome/body rocker molding, and compact retro rear valance with twin round exhausts.

// Classic rounded horizontal metallic bumper bar wrapping across a bumper face.
function chromeBar(anchor, yCenter, halfSpan, { out = 0.03, thick = 0.046, steps = 56 } = {}) {
  const { chart, limits, scale: u } = anchor;
  const maxEnd = Math.min(out, limits.maxExtraFront - 0.008, limits.maxExtraRear - 0.008);
  const maxSide = Math.min(out * 0.65, limits.maxExtraSide - 0.005);
  const h = thick * u * 0.5;
  return mesh(sweep(chart, -halfSpan, halfSpan, (a, t) => {
    const endFade = smoothstep(0, 0.08, Math.min(t, 1 - t));
    const reach = Math.max(0.008, chart.reach(a, yCenter, maxEnd, maxSide)) * lerp(0.55, 1, endFade);
    return [
      [-RIM, yCenter - h],
      [reach * 0.72, yCenter - h],
      [reach, yCenter - h * 0.45],
      [reach, yCenter + h * 0.45],
      [reach * 0.72, yCenter + h],
      [-RIM, yCenter + h],
    ];
  }, { steps, ends: true }), 'rim');
}

// Upright classic bumper guard / overrider ("gigi bumper") sitting across the chrome bar.
function overrider(anchor, aCenter, yLow, yHigh, { width = 0.046, out = 0.04, steps = 6 } = {}) {
  const { chart, limits, scale: u } = anchor;
  const hw = width * u * 0.5;
  const maxEnd = Math.min(out, limits.maxExtraFront - 0.005, limits.maxExtraRear - 0.005);
  const maxSide = Math.min(out * 0.7, limits.maxExtraSide - 0.005);
  return mesh(sweep(chart, aCenter - hw, aCenter + hw, (a) => {
    const yMid = lerp(yLow, yHigh, 0.5);
    const reach = Math.max(0.014, chart.reach(a, yMid, maxEnd, maxSide));
    const topR = reach * 0.86;
    return [
      [-RIM, yLow],
      [reach * 0.78, yLow],
      [reach, lerp(yLow, yHigh, 0.25)],
      [reach, lerp(yLow, yHigh, 0.72)],
      [topR, yHigh],
      [-RIM, yHigh],
    ];
  }, { steps, ends: true }), 'rim');
}

// Round retro fog/driving lamp assembly (metallic bezel ring + bright glass lens).
function fogLamp(anchor, aCenter, yCenter, radius) {
  const { chart } = anchor;
  const n = 16;
  const ring = (r) => Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    return [aCenter + Math.cos(t) * r, yCenter + Math.sin(t) * r];
  });
  const bezel = mesh(panel(chart, ring(radius * 1.24), {
    holes: [ring(radius * 0.88)],
    out: 0.008,
    rim: 0.018,
    holeRim: 0.014,
    grid: [0.06, 0.06],
  }), 'rim');
  const glass = mesh(panel(chart, ring(radius * 0.92), {
    out: 0.001,
    grid: [0.06, 0.06],
  }), 'light');
  return [bezel, glass];
}

function frontBumper(anchor) {
  const { chart, edgeEnd, limits, scale: u } = anchor;
  const P = bumperPoint(anchor);
  const ends = Math.min(0.032, limits.maxExtraFront - 0.005);
  const sides = Math.min(0.019 * u, limits.maxExtraSide - 0.004);
  const y = Math.max(anchor.bottom(0) - 0.024 * u, anchor.lowest(ends));

  // Classic deep rounded chin spoiler wrapping arch-to-arch.
  const chinTop = y + 0.03 * u;
  const chin = mesh(sweep(chart, -edgeEnd, edgeEnd, (a) => {
    const out = chart.reach(a, y, ends, sides);
    return [
      [-RIM, y],
      [out - 0.005, y],
      [out, lerp(y, chinTop, 0.34)],
      [out - 0.003, lerp(y, chinTop, 0.72)],
      [0.003, chinTop + 0.002],
      [-RIM, chinTop + 0.002],
    ];
  }, { steps: 56 }), 'paint');

  // Slim retro lower intake slit below the chrome bumper bar.
  const slit = rounded(symmetric([P(0.46, 0.36), P(0.50, 0.16)]), 0.018, 3);
  const openings = [slit];
  const skin = panel(chart, anchor.outline(() => chinTop - 0.002), {
    holes: openings,
    grid: [0.072, 0.052],
    rim: RIM,
    holeRim: 0.024,
  });

  // Two slim horizontal metallic slats inside the lower intake slit.
  const slats = [0.22, 0.30].map((f) => {
    const w = P(lerp(0.505, 0.465, (f - 0.16) / 0.2), f)[0];
    return bar(chart, -w, w, (a) => lerp(anchor.bottom(a), anchor.seam(a), f), 0.008 * u, { out: -0.01, depth: 0.022, material: 'rim' });
  });

  // Wrap-around chrome bumper bar + upright twin overriders.
  const barY = lerp(anchor.bottom(0), anchor.seam(0), 0.56);
  const barSpan = edgeEnd * 0.96;
  const mainBar = chromeBar(anchor, barY, barSpan, { out: 0.032, thick: 0.05 });
  const guards = [-1, 1].map((k) => {
    const [a] = P(k * 0.25, 0.56);
    return overrider(anchor, a, barY - 0.075 * u, barY + 0.078 * u, { width: 0.052, out: 0.044 });
  });

  // Round retro fog lamps tucked cleanly below the chrome bar at both front corners.
  const fogR = Math.min(0.046 * u, anchor.height * 0.13);
  const fogs = [-1, 1].flatMap((k) => {
    const [a, fy] = P(k * 0.67, 0.28);
    return fogLamp(anchor, a, fy, fogR);
  });

  return withMounts(
    group(
      'warisan-c-front',
      mesh(skin, 'paint'),
      chin,
      recess(chart, slit, 0.065),
      slats,
      mainBar,
      guards,
      fogs,
    ),
    { canard: { from: 0.88 } },
  );
}

function sideSkirt(anchor) {
  const { end, limits, scale: u } = anchor;
  const sides = Math.min(0.02 * u, limits.maxExtraSide - 0.004);
  const low = Math.max(anchor.bottom(0) - 0.032 * u, anchor.lowest());

  return group('warisan-c-skirt', anchor.charts.flatMap((chart) => {
    // Classic rounded rocker panel carrying 3 parallel stepped retro molding ribs.
    const section = (x, t) => {
      const k = smoothstep(0, 0.08, Math.min(t, 1 - t));
      const top = anchor.seam(x) - GAP;
      const y = lerp(anchor.bottom(x), low, k);
      const out = lerp(0.005, chart.reach(x, y, sides), k);
      const r1 = lerp(y, top, 0.26);
      const r2 = lerp(y, top, 0.50);
      const r3 = lerp(y, top, 0.74);
      const rib = 0.012 * u * k;
      return [
        [0, top],
        [rib * 0.85, r3 + 0.008 * u],
        [rib * 0.85, r3 - 0.006 * u],
        [0.002 * k, r2 + 0.01 * u],
        [rib, r2 + 0.006 * u],
        [rib, r2 - 0.008 * u],
        [0.002 * k, r1 + 0.01 * u],
        [out, r1 + 0.004 * u],
        [out, y + 0.006 * u],
        [out - 0.003, y],
        [-RIM, y],
        [-RIM, top],
      ];
    };
    const body = mesh(sweep(chart, -end, end, section, { steps: 36, ends: true }), 'paint');

    // Crisp horizontal chrome trim strips resting proud along the upper and middle ribs.
    const trimRib = (idx, hOff) => mesh(sweep(chart, -end + 0.06 * u, end - 0.06 * u, (x) => {
      const t = (x + end) / (2 * end);
      const [, [o0, y0], [o1, y1]] = section(x, t);
      const yA = idx === 0 ? y0 - 0.001 : lerp(anchor.bottom(x), anchor.seam(x) - GAP, hOff) + 0.005 * u;
      const yB = idx === 0 ? y1 + 0.001 : lerp(anchor.bottom(x), anchor.seam(x) - GAP, hOff) - 0.006 * u;
      const baseO = idx === 0 ? Math.max(o0, o1) : 0.012 * u * smoothstep(0, 0.08, Math.min(t, 1 - t));
      return [
        [baseO + 0.0025, yA],
        [baseO + 0.0045, lerp(yA, yB, 0.5)],
        [baseO + 0.0025, yB],
        [-0.008, yB],
        [-0.008, yA],
      ];
    }, { steps: 32, ends: true }), 'rim');

    const topTrim = trimRib(0, 0.74);
    const midTrim = trimRib(1, 0.50);

    // Subtle dark shadow groove between middle and lower ribs.
    const shadow = mesh(sweep(chart, -end + 0.06 * u, end - 0.06 * u, (x) => {
      const top = anchor.seam(x) - GAP;
      const y = lerp(anchor.bottom(x), low, smoothstep(0, 0.08, Math.min((x + end) / (2 * end), 1 - (x + end) / (2 * end))));
      const ya = lerp(y, top, 0.40);
      const yb = lerp(y, top, 0.34);
      return [[0.0045, ya], [0.0055, lerp(ya, yb, 0.5)], [0.0045, yb], [-0.008, yb], [-0.008, ya]];
    }, { steps: 32, ends: true }), 'trim');

    return [body, topTrim, midTrim, shadow];
  }));
}

function rearBumper(anchor) {
  const { chart, edgeEnd, dir, scale: u } = anchor;
  const P = bumperPoint(anchor);
  const inner = P(0.42, 0)[0];
  const outer = P(0.56, 0)[0];
  const notch = (a) => 1 - smoothstep(inner, outer, Math.abs(a));
  const y = Math.max(anchor.bottom(edgeEnd) - 0.018 * u, anchor.lowest(0));
  const edge = (a) => lerp(y, lerp(anchor.bottom(a), anchor.seam(a), 0.34), notch(a));

  const skin = panel(chart, anchor.outline(edge, [inner, outer]), {
    grid: [0.072, 0.052],
    rim: (a, v) => (Math.abs(a) < outer && v < edge(a) + 0.01 ? 0.06 : RIM),
  });

  // Compact classic lower valance with 3 painted diffuser strakes.
  const tray = [0.048, 0.014];
  const trayFn = trayOut(anchor, outer, edge, ...tray);
  const fins = [-0.20, 0, 0.20].map((z) => fin(anchor, P(z || 1e-6, 0)[0], edge, trayFn, 0.036 * u, 0.02 * u, 'paint'));

  // Wrap-around classic chrome rear bumper bar + upright twin overriders.
  const barY = lerp(anchor.bottom(0), anchor.seam(0), 0.58);
  const barSpan = edgeEnd * 0.96;
  const mainBar = chromeBar(anchor, barY, barSpan, { out: 0.032, thick: 0.048 });
  const guards = [-1, 1].map((k) => {
    const [a] = P(k * 0.24, 0.58);
    return overrider(anchor, a, barY - 0.072 * u, barY + 0.074 * u, { width: 0.05, out: 0.042 });
  });

  // Classic round metallic rear bumper reflectors / corner markers below the chrome bar.
  const markerR = Math.min(0.026 * u, anchor.height * 0.08);
  const markers = [-1, 1].flatMap((k) => {
    const [a, my] = P(k * 0.68, 0.34);
    return fogLamp(anchor, a, my, markerR);
  });

  // Dual classic round chrome exhaust tips exiting beneath the outer diffuser corners.
  const pipes = [-1, 1].map((k) => {
    const [a, py] = P(k * 0.35, 0.19);
    return exhaust(chart.point(a, py, 0.032), 0.042 * u, 0.125, dir);
  });

  return withMounts(
    group(
      'warisan-c-rear',
      mesh(skin, 'paint'),
      undertray(anchor, outer, edge, ...tray),
      fins,
      mainBar,
      guards,
      markers,
      pipes,
    ),
    { exhaust: HAS_EXHAUST },
  );
}

export const warisanC = { front_bumper: frontBumper, side_skirt: sideSkirt, rear_bumper: rearBumper };
