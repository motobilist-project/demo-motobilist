import { sweep } from '../geometry/panel.js';
import { RIM } from '../kits/anchors.js';
import { mesh } from '../viewport/materials.js';

// Thin factory cladding around the wheel arches. The part above the bumper and skirt seams
// belongs to the body. The ends below the seams are added to whatever bumper or skirt is
// mounted, so the arch stays complete without any code in the kits.

// Path around one arch: negative = front leg below the wheel centre, then over the top,
// then the rear leg. `q` is the distance outwards from the arch edge.
function archChart(surface, cx, cy, side) {
  const r = surface.archR;
  const over = Math.PI * r;
  const at = (a, q) => {
    if (a < 0) return [cx + r + q, cy + a];
    if (a > over) return [cx - r - q, cy - (a - over)];
    return [cx + Math.cos(a / r) * (r + q), cy + Math.sin(a / r) * (r + q)];
  };
  return {
    over,
    point(a, q, out) {
      const [x, y] = at(a, q);
      return surface.side.point(side * surface.sAtX(x), y, out);
    },
    // Path position at height y on the front (1) or rear (-1) leg.
    pos(y, leg) {
      const a = y < cy ? y - cy : Math.asin(Math.min(1, (y - cy) / (r + 0.02))) * r;
      return leg > 0 ? a : over - a;
    },
  };
}

// where = 'body' or a slot name.
export function archTrim(surface, anchors, car, where) {
  const { width, thickness } = car.overfender;
  const cy = car.dimensions.wheelRadius;
  const { front_bumper: fb, side_skirt: sk, rear_bumper: rb } = anchors;
  const section = [[-RIM - 0.01, -0.008], [thickness - 0.003, -0.008], [thickness, -0.004], [thickness - 0.002, width * 0.62], [0.004, width - 0.002], [-0.006, width], [-0.006, 0.006], [-RIM - 0.01, -0.006]];
  const out = [];
  for (const side of [1, -1]) {
    for (const end of [1, -1]) {
      const chart = archChart(surface, end * surface.axle, cy, side);
      const bumper = end > 0 ? fb : rb;
      // Bumper on the outer leg, skirt on the inner one.
      const seamB = bumper.seam(bumper.seamEnd);
      const seamS = sk.seam(end * sk.end);
      const spans = {
        body: [chart.pos(seamB, end), chart.pos(seamS, -end)],
        [bumper.slot]: [chart.pos(surface.base, end), chart.pos(seamB, end)],
        side_skirt: [chart.pos(surface.base, -end), chart.pos(seamS, -end)],
      };
      if (!spans[where]) continue;
      const [a, b] = spans[where].sort((p, q) => p - q);
      const steps = Math.max(3, Math.round(Math.abs(b - a) / 0.04));
      out.push(mesh(sweep(chart, a, b, section, { steps }), 'trim', 'overfender'));
    }
  }
  return out;
}
