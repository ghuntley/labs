// Life for a background crowd that stands where the cast walks. Opt in with `live` on a look.crowds entry.
// Figures step aside for actors, keep out of the line of a staged shot, wander along given paths and keep their own moods.
import { random, hash, toSegment, angle } from '../../../engine/math.js';

const SEATED = { cheer: 'sit_cheer', clap: 'sit_clap', laugh: 'sit_laugh', gasp: 'sit_gasp', aww: 'sit_aww', boo: 'sit_boo', cower: 'sit_gasp', dance: 'sit_cheer' };
const xz = p => (p?.pos ? [p.pos[0], p.pos[2]] : p ? [p[0], p[p.length - 1]] : null);

// live: { part: metres kept clear round actors, sight: half width kept clear before a staged lens, walks: [[[x, z], ...]], speed }
// spots: [x, y, z, yaw, mood?]
export function enliven(K, C, e, spots) {
  const o = e.live === true ? {} : e.live, part0 = o.part ?? 1.3, sight0 = o.sight ?? 0.7, speed = o.speed ?? 1.1;
  const r = random(hash(e.id || 'live')), y = (x, z) => K.y(x, z) || 0.001;
  const F = spots.map((s, i) => { const own = s[4] || e.mood || 'idle'; return { i, hx: s[0], hz: s[2], hy: s[3] ?? 0, x: s[0], z: s[2], yaw: s[3] ?? 0, own, seated: own.startsWith('sit'), mood: null, walk: null, hidden: false, moving: false, k: r() }; });
  const walks = (o.walks || []).map(w => w.map(p => [p[0], p[p.length - 1]]));
  walks.forEach((w, k) => { const f = F[F.length - 1 - k]; if (f && w.length > 1) { f.walk = { w, k: 1, dir: 1, wait: r() * 3, v: speed * (0.8 + r() * 0.4) }; f.x = f.hx = w[0][0]; f.z = f.hz = w[0][1]; f.seated = false; f.own = e.mood || 'idle'; } });
  let all, face, look, clear, cuts, part, sight, zones, gather, gen = K.g?.gen;
  const put = f => C.set(f.i, [f.x, y(f.x, f.z), f.z], f.yaw);
  const pick = (m, f) => (Array.isArray(m) ? m[Math.floor(f.k * m.length) % m.length] : m);
  const zoneOf = f => { for (let i = zones.length - 1; i >= 0; i--) { const Z = zones[i]; if (Math.hypot(f.hx - Z.at[0], f.hz - Z.at[1]) < Z.r) return Z; } return null; };
  const feel = f => {
    const Z = zones.length ? zoneOf(f) : null, want = pick(Z?.mood || all, f);
    let m = f.moving ? 'walk' : want || f.own;
    if (f.seated && want) m = SEATED[want] || 'sit';
    if (m !== f.mood) { f.mood = m; C.mood(m, f.i); }
  };
  const reset = () => {
    all = face = look = gather = null; clear = []; zones = []; cuts = -1; part = part0; sight = sight0; C.look?.(null);
    for (const f of F) { if (!f.walk) { f.x = f.hx; f.z = f.hz; f.yaw = f.hy; } f.moving = false; f.mood = null; if (f.hidden) { f.hidden = false; C.show?.(f.i, true); } put(f); feel(f); }
  };
  const fresh = g => { if (g && g.gen !== gen) { gen = g.gen; reset(); } };
  reset();

  // g.cue('crowd', { mood, look, face, clear: [[x, z, r]], zones: [{ at, r, mood, away, face, back }], part, sight, gather })
  // mood may be a list to mix. look and face take a point or an actor. zones override those standing near `at`;
  // `back` makes them retreat that far from `away` or `face`. gather: { at, r, k, near } draws those within r of `at`
  // in toward it (k < 1) or out (k > 1), never nearer than `near`.
  C.cue = a => {
    fresh(K.g);
    if (a.mood !== undefined) all = a.mood === 'home' || a.mood === null ? null : a.mood;
    if (a.look !== undefined) { look = a.look; C.look?.(look?.eye || look || null); }
    if (a.face !== undefined) face = a.face;
    if (a.clear !== undefined) clear = a.clear || [];
    if (a.zones !== undefined) zones = (a.zones || []).map(Z => ({ ...Z, at: xz(Z.at) }));
    if (a.gather !== undefined) gather = a.gather ? { r: 12, k: 0.7, near: 2.5, ...a.gather, at: xz(a.gather.at) } : null;
    if (a.part !== undefined) part = a.part ?? part0;
    if (a.sight !== undefined) sight = a.sight ?? sight0;
    if (a.mood !== undefined || a.zones !== undefined) for (const f of F) feel(f);
  };
  C.reset = reset;

  K.tick((dt, g) => {
    if (!g) return;
    fresh(g);
    const cam = g.cam, staged = cam.mode !== 'follow' || !!cam.stroll?.active;
    const snap = cam.mode !== 'follow' && cam.cuts !== cuts; cuts = cam.cuts;
    if (look?.eye) C.look?.(look.eye);
    const F2 = xz(face), bodies = [];
    for (const a of g.actors.values()) if (a.visible && !a.mount && a.h * a.size > 0.6 && !a.data.crowdless && a.pos[1] - y(a.pos[0], a.pos[2]) < 1.5) bodies.push(a);
    for (const f of F) {
      let tx = f.hx, tz = f.hz, tyaw = f.hy, walking = false;
      if (f.walk) {
        const W = f.walk;
        if (W.wait > 0) W.wait -= dt;
        else if (!all) {
          const [gx, gz] = W.w[W.k], dx = gx - f.hx, dz = gz - f.hz, d = Math.hypot(dx, dz);
          if (d < 0.1) { if (W.k + W.dir < 0 || W.k + W.dir >= W.w.length) { W.dir = -W.dir; W.wait = 1 + r() * 4; } W.k += W.dir; }
          else { const s = Math.min(d, W.v * dt); f.hx += dx / d * s; f.hz += dz / d * s; f.hy = Math.atan2(dx, dz); walking = true; }
        }
        tx = f.hx; tz = f.hz; tyaw = f.hy;
      }
      if (!f.seated) {
        if (gather && !f.walk) {
          const dx = tx - gather.at[0], dz = tz - gather.at[1], d = Math.hypot(dx, dz);
          if (d < gather.r && d > 1e-3) { const e = Math.min(1, (gather.r - d) / (gather.r * 0.4)), nd = Math.max(Math.min(d, gather.near + f.k), d + (d * gather.k - d) * e); tx = gather.at[0] + dx / d * nd; tz = gather.at[1] + dz / d * nd; }
        }
        if (F2 && !walking) tyaw = Math.atan2(F2[0] - f.x, F2[1] - f.z) + (f.k - 0.5) * 0.4;
        const Z = zones.length ? zoneOf(f) : null;
        if (Z?.back && (Z.away || Z.face)) { const q = xz(Z.away || Z.face), dx = tx - q[0], dz = tz - q[1], d = Math.hypot(dx, dz) || 1; tx += dx / d * Z.back * (0.6 + f.k * 0.8); tz += dz / d * Z.back * (0.6 + f.k * 0.8); }
        if (Z?.away) { const q = xz(Z.away); tyaw = Math.atan2(q[0] - f.x, q[1] - f.z) + (f.k < 0.5 ? -1 : 1) * (1.3 + f.k * 1.2); }
        else if (Z?.face) { const q = xz(Z.face); tyaw = Math.atan2(q[0] - f.x, q[1] - f.z); }
        // give ground to whoever comes through
        if (part > 0) for (const a of bodies) {
          const R = part * (a === g.player ? 1 : 0.6) + a.r * a.size, dx = tx - a.pos[0], dz = tz - a.pos[2];
          if (Math.abs(dx) > R || Math.abs(dz) > R) continue;
          const d = Math.hypot(dx, dz);
          if (d < R) { const k = d > 1e-3 ? R / d : 1; tx = a.pos[0] + (d > 1e-3 ? dx * k : R); tz = a.pos[2] + dz * k; }
        }
        for (const [cx, cz, R] of clear) {
          const dx = tx - cx, dz = tz - cz, d = Math.hypot(dx, dz);
          if (d < R) { const k = d > 1e-3 ? R / d : 1; tx = cx + (d > 1e-3 ? dx * k : R); tz = cz + dz * k; }
        }
      }
      // keep out of the way of a staged lens
      let hide = false;
      if (staged && sight) {
        const c = cam.pos, l = cam.look, q = toSegment(tx, tz, c, l), near = Math.hypot(tx - c[0], tz - c[2]);
        const h = c[1] + (l[1] - c[1]) * q.t - y(tx, tz);
        hide = h < 2.6 && (near < 1.1 || (q.t > 0 && q.t < 0.95 && q.d < sight * (0.7 + q.t * 0.8)));
      }
      if (hide !== f.hidden && (snap || !staged || cam.mode !== 'shot' || cam.blendNow || (hide && Math.hypot(f.x - cam.pos[0], f.z - cam.pos[2]) < 1.1))) { f.hidden = hide; C.show?.(f.i, !hide); }
      const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz), turnBy = angle(tyaw - f.yaw);
      if (d < 0.01 && Math.abs(turnBy) < 0.03 && f.moving === walking) continue;
      if (snap || !dt) { f.x = tx; f.z = tz; f.yaw = tyaw; }
      else {
        const s = Math.min(d, Math.max(speed * 1.6, d * 3) * dt); if (d > 1e-4) { f.x += dx / d * s; f.z += dz / d * s; }
        f.yaw += turnBy * Math.min(1, dt * 5);
      }
      f.moving = walking || (!snap && d > (f.moving ? 0.08 : 0.3));
      put(f); feel(f);
    }
  });
  return C;
}
