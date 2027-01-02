// Keeps the subjects of scripted shots in frame on narrow screens. Shots are composed for 16:9;
// when the screen is taller the camera turns toward whoever it was framing and opens up a little.
// It also pulls focus for the same shots. Pure simulation code that reads g.aspect. It changes framing
// and focus only, never outcomes.
import { viewFov } from '../../core/layout.js';
import { clamp, damp, sub, norm, cross, dot, madd, dist } from '../../core/util.js';
import { TUNE as T } from './tuning.js';

const WIDE = 16 / 9;
export const aspect = g => (g.aspect > 0 ? g.aspect : WIDE);
// 0 on a landscape screen, 1 on a phone held upright.
export const narrow = g => clamp((1.3 - aspect(g)) / 0.8, 0, 1);
// Half extents of the drawn view, as tangents.
export function extent(fov, asp) { const t = Math.tan(viewFov(fov, asp) * Math.PI / 360); return [t * asp, t]; }
// The simulation fov that draws at `shown` degrees.
export const fovFor = (shown, asp) => shown / (viewFov(10, asp) / 10);

// Mark the current shot. o: { keep: [actors or points] to hold in frame, fixed: true to leave it alone,
// focus: actor, point or metres to focus on, lens: false to leave the authored aperture alone }
export function mark(g, o = {}) {
  const c = g.cam, key = c.s || c.custom;
  if (key) key.rescue = o;
}

function basis(pos, look, roll) {
  const f = norm(sub(look, pos)); let r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
  if (roll) { const cs = Math.cos(roll), sn = Math.sin(roll), r2 = r.map((v, i) => v * cs + u[i] * sn), u2 = u.map((v, i) => v * cs - r[i] * sn); r = r2; u = u2; }
  return { f, r, u };
}

// Who matters in the frame the shot was composed for.
function subjects(g, c, B, head, o) {
  const [wx, wy] = extent(c.fov, WIDE), focus = dist(c.pos, c.look), out = [];
  const add = (p, w, a) => {
    const d = sub(p, c.pos), z = dot(d, B.f); if (z < 0.3) return;
    const x = dot(d, B.r) / z, y = dot(d, B.u) / z;
    if (Math.abs(x) > wx * 1.02 || Math.abs(y) > wy * 1.1) return;
    out.push({ p, x, y, z, w, a });
  };
  if (o.keep) { for (const k of o.keep) { const a = Array.isArray(k) ? null : g.actor(k); if (a) add(head(a), 3, a); else if (Array.isArray(k)) add(k, 3, null); } return out; }
  const speaker = g.line?.actorRef;
  // An insert on a body, hands or feet: the subject is whoever stands at the focus, head in frame or not.
  if (focus < 3) for (const a of g.actors.values()) {
    if (!a.visible || a.removed) continue;
    const h = head(a), lo = Math.min(a.pos[1], h[1]), hi = Math.max(a.pos[1], h[1]);
    if (Math.hypot(a.pos[0] - c.look[0], a.pos[2] - c.look[2]) < 0.45 && c.look[1] > lo - 0.2 && c.look[1] < hi - 0.35) return out;
  }
  for (const a of g.actors.values()) {
    if (!a.visible || a.removed) continue;
    const p = head(a), d = dist(p, c.pos);
    if (!a.alive && d > 6) continue;
    if (d > Math.max(14, Math.min(focus * 1.8, 60))) continue;
    // Whoever stands near the middle of the composed frame, around the focus distance, matters most.
    const v = sub(p, c.pos), z = Math.max(0.3, dot(v, B.f)), off = Math.abs(dot(v, B.r) / z) / wx;
    let w = (1 / (0.6 + d * 0.15)) * (1.3 - off) / (1 + Math.abs(Math.log(z / Math.max(0.5, focus))) * 1.5);
    if (a === speaker) w *= 6; if (a === g.player) w *= 1.5; if (a === c.s?.track) w *= 4;
    if (!a.alive) w *= 0.3; if (/^(sol|body|dead|civ|cop|guard)/.test(a.id) && a !== speaker) w *= 0.5;
    add(p, w, a);
  }
  return out;
}

// Work out the pan and the extra field of view that hold the subjects.
function solve(g, c, asp, head, o) {
  const B = basis(c.pos, c.look, c.roll);
  const S = subjects(g, c, B, head, o);
  if (!S.length) return { pan: 0, tilt: 0, k: 1 };
  const [hx, hy] = extent(c.fov, asp);
  S.sort((a, b) => b.w - a.w);
  const top = S[0], margin = T.frameMargin;
  let group = o.keep ? S : S.filter(s => s.w > top.w * 0.35);
  const span = l => { let lo = 9, hi = -9; for (const s of l) { const pad = Math.min(0.12, 0.28 / s.z); lo = Math.min(lo, s.x - pad); hi = Math.max(hi, s.x + pad); } return [lo, hi]; };
  const open = o.keep ? T.frameOpenKeep : T.frameOpenMax, room = hx * margin * open;
  while (group.length > 1) { const [lo, hi] = span(group); if ((hi - lo) / 2 <= room) break; group = group.slice(0, -1); }
  const [lo, hi] = span(group);
  const inside = lo > -hx * margin && hi < hx * margin;
  let pan = 0, k = 1;
  if (!inside) {
    const half = (hi - lo) / 2;
    k = clamp(half / (hx * margin), 1, open);
    const lim = hx * margin * k - half, mid = (lo + hi) / 2;
    // Move only as far as needed, then a little further in.
    pan = Math.abs(mid) <= lim ? 0 : mid - Math.sign(mid) * Math.max(0, lim) * 0.5;
  }
  let tilt = 0;
  if (Math.abs(top.y) > hy * margin) tilt = top.y - Math.sign(top.y) * hy * margin * 0.8;
  return { pan, tilt, k };
}

// ------------------------------------------------------------ focus
// The renderer's thin lens (gfx/frame.js): blur at infinity in 1080p pixels for aperture 1.
export const lensGain = (fov, focus) => { const t = Math.tan(fov * Math.PI / 360); return 4.32 / (t * t * Math.max(0.1, focus)); };
// Blur of something `z` metres deep when focused at `focus`.
export const blurAt = (blur, focus, z) => Math.abs(blur * (1 - focus / Math.max(0.05, z)));

// Choose focus and blur for a shot. people: [{z, hold}] depths of those in frame, most important first.
// `pull` moves focus onto them when the authored plane holds nobody; `on` is an explicit focus.
// The authored blur is kept, and opened up to a gentle floor when someone stands at the focus.
// Returns { focus, aperture }.
export function lens({ fov, focus, aperture, people = [], pull = false, on }) {
  if (!(aperture > 0)) return { focus, aperture: aperture || 0 };
  const held = people.some(p => Math.abs(p.z - focus) < focus * T.lensNearK);
  const f = on ?? (pull && people[0] && !held ? people[0].z : focus);
  const gain = lensGain(fov, f);
  let blur = lensGain(fov, focus) * aperture;
  if ((held || on !== undefined || (pull && people[0])) && f <= T.lensReachM) {
    const want = Math.max(T.lensBlurMinPx, T.lensBlurPx * Math.min(1, aperture));
    if (blur < want) {
      // Open up, but only as far as the others in the shot stay sharp.
      let room = want;
      if (on === undefined) for (const p of people) if (p.hold) { const k = Math.abs(1 - f / p.z); if (k > 1e-3) room = Math.min(room, T.lensHoldPx / k); }
      blur = Math.max(blur, room);
    }
  }
  return { focus: f, aperture: blur / gain };
}

// Who stands in the frame, for the focus puller.
function cast(g, c, head, o) {
  const B = basis(c.pos, c.look, c.roll), [hx, hy] = extent(c.fov, aspect(g)), out = [], focus = dist(c.pos, c.look);
  const add = (p, a, w) => {
    const d = sub(p, c.pos), z = dot(d, B.f); if (z < 0.4 || z > T.lensReachM * 1.5) return null;
    const x = Math.abs(dot(d, B.r) / z) / hx, y = dot(d, B.u) / z / hy;
    // Bodies reach below the head, so a head just above the frame still counts.
    if (x > 1 || y < -1 || y > 1 + 1.2 / z / hy) return null;
    const s = { z, a, w: w * (1.3 - x) / (1 + Math.abs(Math.log(z / Math.max(0.5, focus)))), hold: false }; out.push(s); return s;
  };
  if (o.keep) { for (const k of o.keep) { const a = Array.isArray(k) ? null : g.actor(k); const s = a ? add(head(a), a, 1) : Array.isArray(k) ? add(k, null, 1) : null; if (s) s.hold = true; } return out; }
  const speaker = g.line?.actorRef;
  for (const a of g.actors.values()) {
    if (!a.visible || a.removed || !a.alive) continue;
    let w = 1 / (0.6 + dist(a.pos, c.pos) * 0.15);
    if (a === speaker) w *= 6; if (a === g.player) w *= 1.5; if (a === c.s?.track) w *= 4;
    if (/^(sol|body|dead|civ|cop|guard)/.test(a.id) && a !== speaker) w *= 0.5;
    add(head(a), a, w);
  }
  out.sort((a, b) => b.w - a.w);
  for (const s of out) s.hold = s.w > out[0].w * 0.4;
  return out;
}

function puller(g, head) {
  const c = g.cam; let st = null;
  return (rdt, again) => {
    const key = c.s || c.custom, o = key?.rescue || {};
    // Cameras driven by combat or the bullet-time orbit keep their own lens.
    if (!key || c.mode === 'follow' || o.lens === false || (c.mode === 'custom' && !o.ride)) {
      if (st && st.key === key && c.aperture === st.out) { c.aperture = st.base; c.focus = c.focusOverride ?? dist(c.pos, c.look); }
      st = null; return;
    }
    if (!st || st.key !== key || c.aperture !== st.out) st = { key, base: c.aperture, cuts: -1, t: 0, age: 0 };
    if (!(st.base > 0)) { st.out = c.aperture; return; }
    const fresh = again || st.cuts !== c.cuts; st.cuts = c.cuts; st.age = fresh ? 0 : st.age + rdt;
    const focus = c.focusOverride ?? dist(c.pos, c.look);
    let on = typeof o.focus === 'number' ? o.focus : c.focusOverride;
    if (o.focus !== undefined && typeof o.focus !== 'number') {
      const a = Array.isArray(o.focus) ? null : g.actor(o.focus), p = a ? head(a) : o.focus;
      if (Array.isArray(p)) on = Math.max(0.3, dot(sub(p, c.pos), norm(sub(c.look, c.pos))));
    }
    if (fresh || st.age < 0.2 || c.mode !== 'shot' || o.keep || on !== undefined || (st.t -= rdt) <= 0) {
      st.t = 0.25;
      const people = on === undefined ? cast(g, c, head, o) : [];
      const r = lens({ fov: c.fov, focus, aperture: st.base, people, pull: !!o.keep, on });
      st.k = r.focus / Math.max(0.1, focus); st.want = r.aperture;
    }
    const snap = fresh || st.age < 0.1 || !rdt, f = on ?? focus * st.k;
    st.focus = snap || on !== undefined ? f : damp(st.focus, f, T.lensFollowK, rdt);
    st.out = snap ? st.want : damp(st.out, st.want, T.lensFollowK, rdt);
    c.focus = st.focus; c.aperture = st.out;
  };
}

export function install(g, head) {
  const c = g.cam;
  if (c.rescueFraming) return;
  c.rescueFraming = true;
  const update = c.update.bind(c), shot = c.shot.bind(c), pull = puller(g, head);
  c.rescuePull = () => pull(0, true);
  let st = null;
  // A shot that continues from the current camera starts from the composed one.
  c.shot = o => { if (st && (o.pos === undefined || o.look === undefined) && c.pos === st.out.pos) { c.pos = st.base.pos; c.look = st.base.look; c.fov = st.base.fov; } return shot(o); };
  c.update = (dt, rdt = dt) => { reframe(dt, rdt); pull(rdt); };
  const reframe = (dt, rdt) => {
    if (st && c.look === st.out.look) { c.look = st.base.look; c.fov = st.base.fov; }
    update(dt, rdt);
    const asp = aspect(g), key = c.s || c.custom;
    if (asp >= 1.3 || !key || c.mode === 'follow' || key.rescue?.fixed) { st = null; return; }
    const o = key.rescue || {};
    const base = { pos: c.pos, look: c.look, fov: c.fov };
    const fresh = !st || st.key !== key || st.cuts !== c.cuts;
    if (fresh) st = { key, cuts: c.cuts, age: 0, pan: 0, tilt: 0, k: 1, want: null };
    st.age += rdt;
    // Settle the choice just after the cut, once lines and blocking have started; follow moving subjects after that.
    if (fresh || st.age < 0.25 || c.mode === 'custom' || o.keep || (st.t = (st.t || 0) - rdt) <= 0) { st.want = solve(g, c, asp, head, o); st.t = 0.5; }
    const snap = fresh || st.age < 0.1 || !rdt;
    for (const n of ['pan', 'tilt', 'k']) st[n] = snap ? st.want[n] : damp(st[n], st.want[n], T.frameFollowK, rdt);
    const B = basis(c.pos, c.look, c.roll), d = dist(c.pos, c.look);
    const dir = norm([0, 1, 2].map(i => B.f[i] + B.r[i] * st.pan + B.u[i] * st.tilt));
    c.look = madd(c.pos, dir, d); c.fov = c.fov * st.k;
    st.base = base; st.out = { pos: c.pos, look: c.look };
  };
}
