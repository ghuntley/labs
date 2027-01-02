// Cards and chips on the casino tables, both as dressing and dealt live to match the hand being played.
import { THREE, PI, TAU, geo, cellOf, random } from '../../afternoon/view/kit.js';

const A = 'assets/homecoming/casino/';
export const cardCell = (r, s) => cellOf(1024, 560, r * 78, s * 110, 78, 110, 1.5);
export const BACK = cellOf(1024, 560, 0, 440, 78, 110, 1.5);
const faceCell = i => cellOf(512, 512, (i % 4) * 128, (i >> 2) * 128, 128, 128, 2);
const edgeCell = i => cellOf(512, 512, 0, 256 + i * 32, 512, 32, 0.5);

// A card lying flat, its top toward -Z.
export function cardGeo(cell, w = 0.064, h = 0.09) {
  const [u0, v0, u1, v1] = cell;
  return geo([-w / 2, 0, h / 2, w / 2, 0, h / 2, w / 2, 0, -h / 2, -w / 2, 0, -h / 2], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [u0, v0, u1, v0, u1, v1, u0, v1], [0, 1, 2, 0, 2, 3]);
}
// A stack of n chips of colour i.
const stacks = new Map();
export function stackGeo(i, n, r = 0.021, seg = 14) {
  const key = `${i},${n},${r},${seg}`; if (stacks.has(key)) return stacks.get(key);
  const P = [], N = [], U = [], I = [], t = 0.0036 * (r / 0.021), [e0, f0, e1, f1] = edgeCell(i), [c0, d0, c1, d1] = faceCell(i);
  for (let b = 0; b < n; b += 8) {
    const m = Math.min(8, n - b), y0 = b * t, y1 = (b + m) * t, o = P.length / 3, tw = b * 0.7;
    for (let j = 0; j <= seg; j++) {
      const a = j / seg * TAU + tw, x = Math.cos(a), z = Math.sin(a), u = e0 + (e1 - e0) * j / seg;
      P.push(x * r, y0, z * r, x * r, y1, z * r); N.push(x, 0, z, x, 0, z); U.push(u, f0, u, f0 + (f1 - f0) * m / 8);
      if (j) { const q = o + j * 2; I.push(q - 2, q - 1, q, q, q - 1, q + 1); }
    }
  }
  const o = P.length / 3, y = n * t, cu = (c0 + c1) / 2, cv = (d0 + d1) / 2, ru = (c1 - c0) / 2, rv = (d1 - d0) / 2;
  P.push(0, y, 0); N.push(0, 1, 0); U.push(cu, cv);
  for (let j = 0; j <= seg; j++) { const a = j / seg * TAU, x = Math.cos(a), z = Math.sin(a); P.push(x * r, y, z * r); N.push(0, 1, 0); U.push(cu + x * ru, cv - z * rv); if (j) I.push(o, o + j + 1, o + j); }
  const g = geo(P, N, U, I); stacks.set(key, g); return g;
}

export async function pieces(k) {
  const [cards, chips] = await Promise.all([k.tex(A + 'cards.webp', { repeat: false, max: 2048 }), k.tex(A + 'chips.webp', { repeat: false })]);
  const cm = k.custom({ map: cards, roughness: 0.38, color: new THREE.Color(0.85, 0.85, 0.85), emissive: new THREE.Color(0xffffff), emissiveMap: cards, emissiveIntensity: 0.06 }, false);
  const hm = k.custom({ map: chips, roughness: 0.5, emissive: new THREE.Color(0xffffff), emissiveMap: chips, emissiveIntensity: 0.05 }, false);
  const r = random(77), seg = k.detail < 3 ? 8 : 12;
  const T = {
    cardMat: cm, chipMat: hm,
    card(x, y, z, ry = 0, c) { k.flat(() => k.add(cardGeo(c || cardCell(r.int(0, 12), r.int(0, 3))), cm, x, y, z, ry)); },
    hand(x, y, z, ry = 0, n = 2) { k.at(x, y, z, ry, () => { for (let i = 0; i < n; i++) T.card(i * 0.03 - 0.015, 0.002 + i * 0.0015, -i * 0.025, r.range(-0.15, 0.15)); }); },
    stack(x, y, z, n, c = r.int(0, 6)) { k.flat(() => k.add(stackGeo(c, n, 0.021, seg), hm, x, y, z, r() * 6)); },
    // Chips on edge in a tray, running along z.
    row(x, y, z, n, c, r = 0.021, cheap) { k.flat(() => { if (cheap) k.add(stackGeo(c, 8, r, 6), hm, x, y + r, z, 0, PI / 2, 0, [1, n / 8, 1]); else k.add(stackGeo(c, n, r, k.lo ? 6 : 10), hm, x, y + r, z, 0, PI / 2, 0); }); },
    pile(x, y, z, n = 4, tall = 16) { for (let i = 0; i < n; i++) { const a = i * 2.4, d = i ? 0.046 * Math.sqrt(i) : 0; T.stack(x + Math.cos(a) * d, y, z + Math.sin(a) * d, r.int(4, tall)); } },
  };
  return T;
}

// The hand being played, laid out on the main table. Slightly oversized so that it reads from across the felt.
export function liveTable(k, T, o = {}) {
  const y = o.y ?? 0.952, S = o.scale ?? 1.45, root = new THREE.Group(); root.userData.bake = false; root.userData.hgIgnore = true; k.root.add(root);
  const shoe = o.shoe || [0.7, y + 0.08, -0.3];
  const geos = new Map(), G = (key, make) => { let g = geos.get(key); if (!g) geos.set(key, g = make()); return g; };
  const live = new Map(); let state = null, bank = -1, pile = new THREE.Group(); root.add(pile);
  const mesh = (g, m) => { const x = new THREE.Mesh(g, m); x.receiveShadow = true; x.castShadow = m === T.chipMat && k.detail >= 3; return x; };
  const put = (key, make, to, ry, from) => {
    let e = live.get(key);
    if (!e) { e = { o: make(), t: 0, from: from || [to[0], to[1] + 0.15, to[2]], to, ry }; root.add(e.o); live.set(key, e); }
    e.to = to; e.ry = ry; e.seen = true; return e;
  };
  const cardMesh = (c, down) => { const g = new THREE.Group(); g.add(mesh(G(down ? 'b' : `c${c.r}.${c.s}`, () => cardGeo(down ? BACK : cardCell(c.r, c.s), 0.064 * S, 0.09 * S)), T.cardMat)); return g; };
  const chipsOf = (amount, seed) => {
    const g = new THREE.Group(), n = Math.max(1, Math.min(5, Math.round(Math.log2(1 + amount / 1500)))), q = random(seed);
    for (let i = 0; i < n; i++) { const c = [2, 3, 4, 2, 1][i % 5], h = q.int(8, 16), m = mesh(stackGeo(c, h, 0.027, 20), T.chipMat); m.position.set((i % 3) * 0.057 - 0.05, 0, Math.floor(i / 3) * 0.057); g.add(m); }
    return g;
  };
  const idle = { dealer: [{ r: 9, s: 1 }, { r: 5, s: 0 }], hands: [{ cards: [{ r: 0, s: 0 }, { r: 12, s: 2 }], bet: 9000 }], hide: true, n: 0, cash: 44000 };
  k.tick((dt, t, g) => {
    const now = g?.ui?.game?.kind === 'blackjack' ? g.ui.game.T : null;
    if (now) state = now; else if (g && !g.director?.piece) state = null;
    const s = state || idle;
    for (const e of live.values()) e.seen = false;
    const id = s === idle ? 'i' : s.n;
    s.dealer.forEach((c, i) => { const down = s.hide && i === 1; put(`${id}d${i}${down ? 'x' : ''}`, () => cardMesh(c, down), [-0.1 + i * 0.1, y + 0.002 + i * 0.001, -0.06], PI, i === 1 && !down && s !== idle ? [-0.1 + i * 0.1, y + 0.06, -0.06] : shoe); });
    s.hands.forEach((h, j) => {
      const cx = s.hands.length > 1 ? (j ? 0.24 : -0.24) : 0;
      h.cards.forEach((c, i) => put(`${id}p${j}.${i}.${c.r}.${c.s}`, () => cardMesh(c), [cx - 0.06 + i * 0.05, y + 0.002 + i * 0.0015, 0.36 - i * 0.04], (i - 1) * 0.08, shoe));
      if (h.bet) put(`${id}b${j}.${h.bet}`, () => chipsOf(h.bet, 9 + j), [cx, y, 0.5], 0, [cx, y, 0.6]);
    });
    for (const [key, e] of live) {
      if (!e.seen) { root.remove(e.o); live.delete(key); continue; }
      e.t = s === idle ? 1 : Math.min(1, e.t + dt * 3.2); const u = 1 - (1 - e.t) ** 3;
      e.o.position.set(e.from[0] + (e.to[0] - e.from[0]) * u, e.from[1] + (e.to[1] - e.from[1]) * u + Math.sin(u * PI) * 0.02, e.from[2] + (e.to[2] - e.from[2]) * u);
      e.o.rotation.y = e.ry + (1 - u) * 1.2;
    }
    // Winnings pile up beside the player.
    const lvl = Math.max(2, Math.min(16, Math.round(s.cash / 5500)));
    if (lvl !== bank) {
      bank = lvl; pile.clear(); const q = random(4);
      for (let i = 0; i < lvl; i++) {
        const side = i % 2 ? 1 : -1, j = i >> 1, m = mesh(stackGeo([3, 2, 4, 2, 3, 4, 1, 2][j % 8], q.int(8, 20), 0.027, 20), T.chipMat);
        m.position.set(side * (0.36 + (j % 4) * 0.058), y, 0.52 - Math.floor(j / 4) * 0.058 - (j % 4) * 0.012); m.rotation.y = q() * 6; pile.add(m);
      }
    }
  });
  k.own.push({ dispose: () => { for (const g of geos.values()) g.dispose(); } });
}
