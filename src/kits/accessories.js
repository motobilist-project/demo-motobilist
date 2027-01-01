import { frontDoorX } from '../body/body.js';
import { clamp, lerp, smoothstep } from '../geometry/curve.js';
import { panel, sweep } from '../geometry/panel.js';
import { rounded } from '../geometry/shape.js';
import { mesh } from '../viewport/materials.js';
import { bumperPoint, exhaust, group, recess } from './tools.js';

// Stick-on accessories. Each one reads its position from the body surface, or from the bumper
// that is mounted right now, and can be fitted and removed on its own.
//
//   slot    bumper it sits on; it is rebuilt whenever that bumper changes
//   from    direction it slides in from
//   reason(ctx)  text for the user when it does not fit, otherwise null
//   build(ctx)   THREE.Group. ctx = { surface, anchors, limits, mounted, trim }, where trim =
//                width of the factory overfender or 0

const mountOf = (ctx, slot, name, fallback) => ctx.mounted[slot]?.userData.mounts?.[name] ?? fallback;
const canardMount = (ctx) => mountOf(ctx, 'front_bumper', 'canard', { from: 0.86 });
const exhaustMount = (ctx) => mountOf(ctx, 'rear_bumper', 'exhaust', { z: 0.42, f: 0.16, out: 0.03 });

const SIDES = [1, -1];
const sideChart = (surface, side) => ({
  flip: side > 0,
  point: (x, y, out) => surface.side.point(side * surface.sAtX(x), y, out),
});

// Two small blades per corner, climbing towards the wheel.
const CANARD_END = 0.015; // m, free edge in front of the wheel arch
const canard = {
  slot: 'front_bumper',
  from: 'x',
  reason(ctx) {
    const m = canardMount(ctx);
    if (typeof m === 'string') return m;
    const a = ctx.anchors.front_bumper;
    return a.freeEnd - CANARD_END - a.aAtZ((m.from * a.width) / 2) < 0.1 ? 'Sudut bumper terlalu pendek' : null;
  },
  build(ctx) {
    const anchor = ctx.anchors.front_bumper;
    const { chart, freeEnd, limits, scale: u } = anchor;
    const { from, base = () => 0 } = canardMount(ctx);
    const P = bumperPoint(anchor);
    return group('canard', SIDES.flatMap((k) => [[0.34, 0.5], [0.58, 0.72]].map(([f0, f1], i) => {
      const a0 = P(from + 0.02 * i, 0)[0];
      const a1 = freeEnd - CANARD_END;
      const section = (a, t) => {
        const v = lerp(anchor.bottom(a), anchor.seam(a), lerp(f0, f1, t ** 1.3));
        const on = base(a, v);
        const full = Math.min(0.038 * u + on, chart.reach(a, v, limits.maxExtraFront - 0.006, limits.maxExtraSide - 0.004));
        const w = lerp(on, full, smoothstep(0, 0.35, t) ** 0.7) + 0.001;
        return [[on - 0.01, v], [w, v + 0.006], [w, v + 0.013], [on - 0.01, v + 0.012]];
      };
      return mesh(sweep(chart, k * a0, k * a1, section, { steps: 16 }), 'trim');
    })));
  },
};

// Low frame with louvers over a dark base. The panel below stays uncut.
const hoodVent = {
  from: 'y',
  reason: ({ surface }) => (surface.hl - surface.axle < 0.5 || surface.edgeAt(surface.axle)[1] < 0.5 ? 'Kap mesin terlalu kecil' : null),
  build({ surface }) {
    const { deck } = surface;
    const x0 = surface.axle - 0.24;
    const x1 = surface.axle + 0.18;
    const half = surface.edgeAt(surface.axle)[1];
    // Centre line of each vent leans inwards to the front.
    const centre = (x) => half * lerp(0.53, 0.43, (x - x0) / (x1 - x0));
    const wide = (x) => lerp(0.085, 0.06, (x - x0) / (x1 - x0));
    const H = 0.014;
    return group('hood-vent', SIDES.flatMap((k) => {
      const loop = (grow, skew = 0.05) => {
        const [a, b] = [x0 - grow, x1 + grow];
        const p = (x, e, s) => [x + s, k * (centre(x) + e * (wide(x) + grow))];
        return [p(a, -1, skew / 2), p(b, -1, skew / 2), p(b, 1, -skew / 2), p(a, 1, -skew / 2)];
      };
      const hole = rounded(loop(-0.016), 0.014, 4);
      const frame = panel(deck, rounded(loop(0), 0.03, 5), {
        holes: [hole], grid: [0.06, 0.05], rim: H + 0.004, holeRim: H,
        out: H,
      });
      const floor = panel(deck, rounded(loop(-0.01), 0.014, 4), { out: 0.003, grid: [0.06, 0.05] });
      // Louvers run across the vent and open to the rear.
      const across = { point: (z, x, out) => deck.point(x, z, out) };
      const n = 4;
      const slats = Array.from({ length: n }, (_, i) => {
        const x = lerp(x0 + 0.05, x1 - 0.06, i / (n - 1));
        const z = (e) => k * (centre(x) + e * (wide(x) - 0.008));
        const lean = (t) => lerp(0.02, -0.02, t);
        return mesh(sweep(across, z(-1), z(1), (_, t) => [[0.002, x + 0.034 + lean(t)], [0.016, x - 0.018 + lean(t)], [0.013, x - 0.02 + lean(t)], [0.001, x + 0.024 + lean(t)]], { steps: 6 }), 'paint');
      });
      return [mesh(frame, 'paint'), mesh(floor, 'trim'), ...slats];
    }));
  },
};

// Slanted plate behind the front wheel with three rising slots.
const DOOR_GAP = 0.045; // m of plain fender between the door shut line and the vent
const fenderEdges = ({ surface, anchors, trim }) => {
  const sk = anchors.side_skirt;
  const wheelY = anchors.front_bumper.archCut.centerY;
  const r = surface.archR + 1.3 * trim;
  const rear = (y) => {
    const t = clamp((y - sk.seam(sk.end)) / (surface.topAt(surface.sAtX(sk.end)) - sk.seam(sk.end)), 0, 1);
    return frontDoorX(surface, t) + DOOR_GAP;
  };
  const front = (y) => surface.axle - Math.sqrt(Math.max(0, r * r - (y - wheelY) ** 2)) - 0.03;
  const y0 = wheelY + 0.14 + 2.4 * trim; // higher up, where an overfender leaves more room
  const y1 = Math.min(y0 + 0.185, surface.topAt(surface.sAtX(sk.end)) - 0.1);
  return { rear, front, y0, y1 };
};
const fenderVent = {
  from: 'z',
  reason(ctx) {
    const { rear, front, y0, y1 } = fenderEdges(ctx);
    return y1 - y0 < 0.14 || front(y0) - rear(y0) < 0.05 ? 'Ruang di belakang roda terlalu sempit' : null;
  },
  build(ctx) {
    const { rear, front, y0, y1 } = fenderEdges(ctx);
    const H = 0.01;
    const RISE = 0.035; // how much every line climbs to the front
    const n = 6;
    const at = (u, v) => {
      const y = lerp(y0, y1, v) + RISE * (u - 0.5);
      return [lerp(rear(y), front(y), u), y];
    };
    const quad = (u0, u1, v0, v1) => [
      ...Array.from({ length: n }, (_, i) => at(lerp(u0, u1, i / n), v0)),
      ...Array.from({ length: n }, (_, i) => at(u1, lerp(v0, v1, i / n))),
      ...Array.from({ length: n }, (_, i) => at(lerp(u1, u0, i / n), v1)),
      ...Array.from({ length: n }, (_, i) => at(u0, lerp(v1, v0, i / n))),
    ];
    return group('fender-vent', SIDES.flatMap((side) => {
      const chart = sideChart(ctx.surface, side);
      const slots = [0.1, 0.39, 0.68].map((v) => quad(0.17, 0.86, v, v + 0.2));
      // Front edge stands proud, so air is led past the slots.
      const out = (x, y) => H + 0.006 * clamp((x - rear(y)) / Math.max(0.05, front(y) - rear(y)), 0, 1);
      return [
        mesh(panel(chart, quad(0, 1, 0, 1), { holes: slots, out, rim: (x, y) => out(x, y) + 0.004, holeRim: H - 0.001, grid: [0.05, 0.04] }), 'paint'),
        mesh(panel(chart, quad(0.06, 0.94, 0.04, 0.94), { out: 0.003, grid: [0.05, 0.04] }), 'trim'),
      ];
    }));
  },
};

// Lip on the trunk edge, growing out of the standard ducktail.
const lipSpoiler = {
  from: 'y',
  reason: ({ surface }) => (surface.hasTrunk ? null : 'Bodi ini tidak punya bibir bagasi'),
  build({ surface, anchors, limits }) {
    const { S, wall } = surface;
    const rb = anchors.rear_bumper;
    const half = rb.aAtZ(0.9 * (rb.width / 2));
    const reach = Math.min(0.03, limits.maxExtraRear - 0.006);
    const section = (s, t) => {
      const k = smoothstep(0, 0.16, Math.min(t, 1 - t));
      const y = surface.topAt(s);
      const at = (low, high) => [lerp(low[0], high[0], k), y + lerp(low[1], high[1], k)];
      return [
        at([-0.1, 0.02], [-0.12, 0.04]), at([-0.09, 0.04], [-0.115, 0.056]), at([-0.07, 0.042], [-0.06, 0.07]),
        at([-0.055, 0.042], [-0.012, 0.092]), at([-0.047, 0.04], [reach - 0.003, 0.114]), at([-0.043, 0.037], [reach, 0.108]),
        // The underside wraps the ducktail, so both read as one moulding.
        at([-0.036, 0.028], [0.012, 0.062]), at([-0.034, 0.016], [0.004, 0.014]), at([-0.05, 0.012], [-0.03, 0.01]),
      ];
    };
    return group('lip-spoiler', mesh(sweep(wall, S - half, S + half, section, { steps: 64, ends: true }), 'paint'));
  },
};

// Decorative tip: one wide oval per side.
const exhaustTip = {
  slot: 'rear_bumper',
  from: '-x',
  reason(ctx) {
    const m = exhaustMount(ctx);
    return typeof m === 'string' ? m : null;
  },
  build(ctx) {
    const anchor = ctx.anchors.rear_bumper;
    const { z, f, out } = exhaustMount(ctx);
    const P = bumperPoint(anchor);
    const r = 0.042 * anchor.scale;
    return group('exhaust-tip', SIDES.flatMap((k) => {
      const [a, y] = P(k * z, f);
      const low = ctx.limits.minGroundClearance + r + 0.02;
      return exhaust(anchor.chart.point(a, Math.max(y, low), out), r, 0.14, anchor.dir, { stretch: 1.7 });
    }));
  },
};

// Small swept fin on the roof, just ahead of the rear glass.
const roofFin = {
  from: 'y',
  reason: () => null,
  build({ surface }) {
    const roof = (x) => surface.cabin.point(x, 0)[1];
    const tail = surface.rearGlassX + 0.05;
    const L = 0.19;
    const H = 0.062;
    // Stack of slices: the front edge sweeps back with height, the tail stays upright.
    const chart = { point: (h, x, out) => [x, roof(x) + h, out] };
    const n = 8;
    const slice = (h) => {
      const t = clamp(h / H, 0, 1);
      const back = tail + 0.03 * t;
      const len = lerp(L, 0.045, t ** 0.75) - 0.03 * t;
      const w = lerp(0.024, 0.005, t ** 0.6);
      const half = Array.from({ length: n + 1 }, (_, i) => {
        const u = i / n;
        return [w * Math.sin(Math.PI * u ** 0.62) ** 0.8 * (u < 1 ? 1 : 0), back + len * u];
      });
      return [...half, ...half.slice(1, -1).reverse().map(([o, x]) => [-o, x])];
    };
    return group('roof-fin', mesh(sweep(chart, -0.012, H, slice, { steps: 10 }), 'paint'));
  },
};

export const accessories = {
  canard, 'hood-vent': hoodVent, 'fender-vent': fenderVent, 'lip-spoiler': lipSpoiler, 'exhaust-tip': exhaustTip, 'roof-fin': roofFin,
};
