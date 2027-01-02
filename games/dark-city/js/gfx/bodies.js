// Shadows of people thrown by lamps that hold no full shadow map. Each such lamp gets one small view
// aimed at the people it lights, and only those people are drawn into it. The set itself casts
// nothing there, so lamps inside fittings or behind walls keep lighting the room as they were placed to.

const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

// Whether a lamp may throw the shadows of people.
export function throwsBodies(L) {
  if (L.bodyShadow !== undefined) return !!L.bodyShadow;
  if (L.flash || L.fill || L.keep || L.noShade || L.obj?.userData?.fxOwn || L.obj?.userData?.keep) return false;
  if (L.haze === 0 && L.bounce === false) return false; // a fill, not a lamp in the room
  if (L.range < 2.5) return false;
  return true;
}

// Chooses lamps for the bodies in view.
// bodies: [{ p: [x,y,z], r, w }]   lamps: [{ c, at(p) -> irradiance factor, p: [x,y,z], held }]
// Returns up to n of { lamp, score, centre: [x,y,z], r, bodies }.
export function chooseBodyLamps(lamps, bodies, n, { perBody = 2, least = 0.12, maxTan = 0.9 } = {}) {
  const picks = new Map();
  for (const b of bodies) {
    const got = []; let total = 0;
    for (const l of lamps) {
      const e = lum(l.c) * l.at(b.p); if (e <= 1e-5) continue;
      total += e; got.push([e, l]);
    }
    got.sort((x, y) => y[0] - x[0]);
    let used = 0;
    for (const [e, l] of got) {
      if (used >= perBody || e < total * least) break;
      used++;
      if (l.full) continue; // this one already casts everything
      let s = picks.get(l); if (!s) picks.set(l, (s = { lamp: l, score: 0, list: [] }));
      const sc = (e / total) * Math.sqrt(e) * b.w;
      s.score += sc; s.list.push([sc, b]);
    }
  }
  const all = [...picks.values()].map(s => ({ ...s, rank: s.score * (s.lamp.held ? 1.5 : 1) })).sort((x, y) => y.rank - x.rank).slice(0, n);
  return all.map(s => {
    s.list.sort((x, y) => y[0] - x[0]);
    const L = s.lamp.p, first = s.list[0][1];
    let c = first.p.slice(), r = first.r; const kept = [first];
    for (const [, b] of s.list.slice(1)) {
      const d = Math.hypot(b.p[0] - c[0], b.p[1] - c[1], b.p[2] - c[2]);
      if (d + b.r <= r) { kept.push(b); continue; }
      const r2 = (d + r + b.r) / 2, t = (r2 - r) / d, c2 = c.map((v, i) => v + (b.p[i] - v) * t);
      const dist = Math.hypot(c2[0] - L[0], c2[1] - L[1], c2[2] - L[2]);
      if (r2 / Math.max(dist, 0.1) > maxTan || d > 4) continue;
      c = c2; r = r2; kept.push(b);
    }
    return { lamp: s.lamp, score: s.score, centre: c, r, bodies: kept };
  });
}

// Half-angle tangent and near plane of a view from `dist` metres that holds a sphere of radius r.
export function fitBodyView(dist, r, maxTan = 1.8) {
  const d = Math.max(dist, r * 0.6);
  const tan = Math.min(maxTan, Math.max(0.08, (r * 1.15) / Math.sqrt(Math.max(d * d - r * r, d * d * 0.2))));
  return { tan, near: Math.max(0.1, d - r * 1.3) };
}

// Packs square tiles into a W x H atlas, splitting larger free squares as needed. Returns a function
// px => [x, y] or null.
export function packer(W, H) {
  const free = [];
  let top = 1; while (top * 2 <= Math.min(W, H)) top *= 2;
  for (let y = 0; y + top <= H; y += top) for (let x = 0; x + top <= W; x += top) free.push([x, y, top]);
  return px => {
    let best = -1;
    for (let i = 0; i < free.length; i++) if (free[i][2] >= px && (best < 0 || free[i][2] < free[best][2])) best = i;
    if (best < 0) return null;
    let [x, y, s] = free.splice(best, 1)[0];
    while (s / 2 >= px) { s /= 2; free.push([x + s, y + s, s], [x, y + s, s], [x + s, y, s]); }
    return [x, y];
  };
}
