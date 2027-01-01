// Stage geometry shared by the rules and the painter. 1600 x 900.
// floor: walkable polygon. depth: [yFar, scaleFar, yNear, scaleNear].
export const ROOMS = ['docks', 'tavern', 'shop', 'point', 'temple', 'ship'];

export const GEO = {
  docks: {
    name: 'Port Gibber Docks',
    floor: [[110, 730], [400, 700], [560, 735], [800, 735], [1000, 705], [1250, 700], [1480, 730], [1520, 860], [80, 860]],
    depth: [700, 0.86, 860, 1.14],
    start: [470, 800],
    cast: { tully: [975, 765, -1], duchess: [1130, 584, -1] },
  },
  tavern: {
    name: 'The Tipsy Tamarin',
    floor: [[130, 730], [600, 715], [960, 715], [1000, 760], [1500, 770], [1520, 860], [100, 860]],
    depth: [715, 0.92, 860, 1.14],
    start: [230, 790],
    cast: { mags: [1250, 668, -1], lorenzo: [780, 775, -1] },
  },
  shop: {
    name: 'Quell\'s Charms & Curios',
    floor: [[160, 745], [1080, 740], [1130, 790], [1480, 800], [1500, 860], [110, 860]],
    depth: [740, 0.94, 860, 1.14],
    start: [300, 800],
    cast: { saffron: [1010, 770, -1] },
  },
  point: {
    name: 'Widow\'s Point',
    floor: [[110, 730], [500, 720], [1250, 730], [1400, 760], [1440, 860], [80, 860]],
    depth: [720, 0.88, 860, 1.14],
    start: [250, 800],
    cast: { isolde: [880, 780, -1] },
  },
  temple: {
    name: 'Temple of the Grinning Ape',
    floor: [[110, 770], [420, 760], [640, 800], [760, 760], [1100, 760], [1440, 775], [1500, 865], [100, 865]],
    depth: [760, 0.86, 865, 1.1],
    start: [260, 820],
    cast: { figaro: [560, 742, -1] },
  },
  ship: {
    name: 'Aboard The Sore Loser',
    floor: [[130, 760], [1000, 765], [1300, 770], [1460, 790], [1500, 865], [100, 865]],
    depth: [760, 0.9, 865, 1.1],
    start: [250, 810],
    cast: { gloam: [1150, 800, -1], custard: [620, 470, -1] },
  },
};

export function scaleAt(room, y) {
  const [y0, s0, y1, s1] = GEO[room].depth;
  const t = Math.max(-0.3, Math.min(1.2, (y - y0) / (y1 - y0)));
  return s0 + (s1 - s0) * t;
}

export function inside(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

// Nearest walkable point.
export function clampFloor(room, x, y) {
  const poly = GEO[room].floor;
  if (inside(poly, x, y)) return [x, y];
  let best = poly[0], bd = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length];
    const dx = bx - ax, dy = by - ay, u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    const px = ax + dx * u, py = ay + dy * u, d = (px - x) ** 2 + (py - y) ** 2;
    if (d < bd) { bd = d; best = [px, py]; }
  }
  return best;
}
