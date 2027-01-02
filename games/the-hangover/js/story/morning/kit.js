// Staging helpers shared by the friday and morning acts. Pure simulation.
import { FEEL } from './tuning.js';
import { clamp, flat, headingTo, offset, mix, mixV } from '../../core/math.js';
import { ITEMS } from '../../core/catalog.js';

export { FEEL };
export const PI = Math.PI;

// ---------------------------------------------------------------- cast
const MARKS = {
  day: {}, night: { alan: ['satchel'] },
  rough: { alan: ['satchel'], phil: ['bracelet'], stu: ['tooth'] },
  late: { alan: ['satchel'], stu: ['tooth'] },
};
export function dress(a, era) {
  for (const m of MARKS[era]?.[a.who] || []) a.mark(m, 1);
  return a;
}
const lookFor = era => (era === 'late' ? 'rough' : era);
// Add one friend in the wardrobe of an era: day | night | rough | late (after the hospital).
export function pal(g, who, at, era = 'rough', o = {}) { return dress(g.add(who, `${who}:${o.look || lookFor(era)}`, at, o), era); }
// Lead plus friends. Returns a map by name, with `me` and `all`.
export function crew(g, names, at, era = 'rough', o = {}) {
  const me = g.pack(names.map(n => `${n}:${o.looks?.[n] || lookFor(era)}`), at, o);
  const out = { me, all: [] };
  for (const n of names) { out[n] = dress(g.find(n), era); out.all.push(out[n]); }
  if (o.baby) out.baby = carry(g, out.alan);
  g.flank?.(out.all.filter((a, i) => i && !o.spots?.[i - 1]));
  if (FEEL.on.idle && o.idle !== false) liven(g, out.all);
  return out;
}
export function carry(g, host) { const b = g.actors.get('baby') || g.add('baby', host.pos); b.carriedBy(host); return b; }
export function extra(g, id, who, at, o = {}) { let s = 0; for (const c of id) s = (s * 31 + c.charCodeAt(0)) % 9973; return g.add(id, who, at, { seed: s + 11, ...o }); }

// Occasional idle business so bystanders never freeze.
const FIDGETS = ['look_around', 'rub_head', 'check_watch', 'sigh', 'adjust_glasses', 'shrug'];
export function liven(g, list) {
  const next = list.map(() => g.rand.range(FEEL.idleMinSec, FEEL.idleMaxSec));
  return g.every(dt => list.forEach((a, i) => {
    if ((next[i] -= dt) > 0) return;
    next[i] = g.rand.range(FEEL.idleMinSec, FEEL.idleMaxSec);
    if (a.gone || a.act || a.line || a.speed > 0.1 || a.fixed || g.cine || (a === g.me)) return;
    const f = g.rand.pick(FIDGETS);
    a.play(f === 'adjust_glasses' && a.who !== 'stu' ? 'look_around' : f, { upper: true });
  }));
}

// ---------------------------------------------------------------- blocking
export const at = (g, t, dx = 0, dz = 0, h) => { const w = g.where(t); return [w.pos[0] + dx, w.pos[1], w.pos[2] + dz, h ?? w.heading ?? 0]; };
export const facing = (g, t, toward) => { const p = g.where(t).pos; return [p[0], p[1], p[2], headingTo(p, g.where(toward).pos)]; };
export function stay(list, on = true) { for (const a of [].concat(list)) { a.stay = on; if (on) a.stop(); } if (!on && list[0]) list[0].g.regroup(); }
// A mark wins over a body of the same name when placing or sending someone there.
export const mark = (g, t) => (typeof t === 'string' && g.placeDef?.marks?.[t]) || t;
// Put several people on marks at once: stage(g, { phil: 'a', stu: 'b' }).
export function stage(g, map, face) {
  for (const [id, t0] of Object.entries(map)) { const a = g.find(id), t = mark(g, t0); a.stop(); a.place(t); if (face !== undefined) a.turn(face, true); }
}
// Bring friends into a loose arc around the player, facing `focus`.
export async function gather(g, focus, o = {}) {
  const me = g.me; if (!me || !FEEL.on.gather) return;
  const f = g.where(focus ?? me.at(0, 0, 1.5)).pos;
  const pals = g.party.filter(a => a !== me && !a.fixed && !a.stay);
  if (focus !== undefined && flat(me.pos, f) > 0.3) me.turn(f, !!o.snap);
  const h = headingTo(me.pos, f), r = o.r ?? FEEL.gatherRadiusM, moves = [];
  pals.forEach((a, i) => {
    const side = i % 2 ? -1 : 1, k = 1 + (i >> 1) * 0.8;
    let p = g.world.free(offset(me.pos, h, side * r * k * 0.85, 0, -0.3 - (i >> 1) * 0.5));
    const d = flat(a.pos, p);
    a.stop();
    if (o.snap || d > FEEL.gatherWalkM || g.quick) { a.place(p); a.turn(f, true); }
    else if (d > 0.6) moves.push(a.go([...p, headingTo(p, f)], { speed: 2.6, limit: 2.5 }));
    else a.turn(f);
  });
  if (moves.length) await g.race(g.all(moves), g.wait(o.wait ?? 1.6));
}
// Walk several people to marks together.
export function moveAll(g, map, o = {}) {
  return g.all(Object.entries(map).map(([id, t0]) => { const a = g.find(id), t = mark(g, t0); if (g.quick || o.snap) { a.stop(); a.place(t); return null; } return a.go(t, { speed: o.speed || 2.2, limit: o.limit || 5 }); }));
}

// ---------------------------------------------------------------- camera and talk
// A hand-placed shot with an optional slow push toward the subject.
export function shot(g, from, look, o = {}) {
  const L = Array.isArray(look) ? look : g.cam.point(look);
  let push = o.push ?? 0.08, fov = o.fov ?? 45; const sec = o.sec ?? 6;
  // `fit`: metres of width to keep in view on narrow screens.
  if (o.fit && g.aspect < 1.2) {
    const d = Math.hypot(from[0] - L[0], from[1] - L[1], from[2] - L[2]), k = 1 + (1.2 - g.aspect) * 0.75;
    fov = Math.max(fov, Math.min(75, 2 * Math.atan(o.fit / 2 / d / g.aspect) * 180 / PI) / k); push = 0;
  }
  const subject = o.subject ?? (Array.isArray(look) ? undefined : look);
  return g.cam.shot({ from, at: L, fov, sec, blur: o.blur ?? 0.15, ease: o.ease || 'linear', subject, light: o.light, focus: o.focus, to: o.to || (push ? { from: mixV(from, L, push) } : undefined), ...o.x });
}
// Establishing move that the scene waits on.
export async function establish(g, from, look, to, o = {}) {
  const sec = g.quick ? 0.05 : o.sec ?? FEEL.establishSec;
  await g.cam.shot({ from, at: look, fov: o.fov ?? 50, sec, blur: o.blur ?? 0.05, subject: o.subject, light: o.light, ease: 'inOut', to: { from: to || mixV(from, look, 0.15), at: o.look2 || look, fov: o.fov2 ?? o.fov ?? 50 } });
}
// Conversation in a cutscene.
export const scene = (g, ids, o = {}) => { const l = seq(g, ids); return g.cine ? g.talk(l, o) : g.cut(() => g.talk(l, o), o); };
// Lines spoken while the player keeps control.
export const over = (g, ids, o = {}) => g.talk(seq(g, ids), { cam: false, ...o });
export const bg = (g, ids, o) => g.chatter(ids, o);
// A reaction beat on someone.
export async function react(g, a, face, o = {}) {
  a = g.find(a); if (!a) return;
  if (face) a.emote(face, o.w ?? 0.9);
  if (o.clip) a.play(o.clip, { upper: o.upper });
  if (g.cine && o.cam !== false) g.cam.frame(a, o.cam || 'close', { sec: 2, side: o.side ?? 1, fixedSide: o.side !== undefined, with: o.with, light: o.light });
  await g.wait(o.sec ?? FEEL.reactHoldSec);
  if (!o.keep) a.emote('neutral');
}
// Expand group names inside a mixed list.
export const seq = (g, ...parts) => parts.flat().filter(p => p !== null && p !== undefined && p !== false).flatMap(p => (typeof p === 'string' && !g.lines[p] ? g.group(p) : [p]));
export const say = (g, ...parts) => g.talk(seq(g, ...parts));
export const sayOver = (g, ...parts) => g.talk(seq(g, ...parts), { cam: false });

// A choice that always gives something. opts: [{ text, line, value, need, good, then }]
export async function pickOne(g, title, opts, o = {}) {
  const limit = o.limit ? o.limit * (g.easy ? FEEL.easyChoiceScale : 1) : 0;
  const best = Math.max(0, opts.findIndex(c => c.good));
  const i = await g.choose(opts.map((c, i) => ({ text: c.text, line: c.line, need: c.need, tag: c.tag, value: i })), { title, limit, auto: best, timeout: o.timeout ?? best });
  const c = opts[i];
  if (o.key) g.memo[o.key] = c.value ?? i;
  if (c.good) { g.points(FEEL.pointsChoice, 'choice'); g.sound('good'); }
  if (c.then) await (typeof c.then === 'function' ? c.then(g) : g.talk(seq(g, c.then)));
  return c.value ?? i;
}

// ---------------------------------------------------------------- things in the world
// A loose hand item lying somewhere.
export function item(g, id, what, pos, o = {}) {
  if (!ITEMS.includes(what) && !o.custom) g.warn(`unknown item ${what}`);
  return g.thing(id, { model: 'mor-item', at: pos, size: [0.2, 0.15, 0.2], solid: false, data: { item: what, scale: o.scale || 1, lie: o.lie ?? true, tilt: o.tilt || 0 } });
}
export function prop(g, id, model, pos, o = {}) { return g.thing(id, { model, at: pos, ...o }); }
export async function take(g, a, t, what, hand = 'R') {
  const low = !t || t.pos[1] < 0.5;
  await a.play(low ? 'pickup' : 'take', { sec: g.quick ? 0.05 : 0.8 });
  t?.hide(); g.sound('grab', { vol: 0.5 }); if (what) a.hold(what, hand);
}
export function door(g, id, open = 1, sec = 0.7) {
  const t = g.thing(id); g.sound(open ? 'door_open' : sec < 0.3 ? 'door_slam' : 'door_close', { at: t });
  return t.tween({ open }, sec, open ? 'out' : 'inOut');
}

// ---------------------------------------------------------------- vehicles
export function load(g, car, list) { list.forEach((a, i) => { if (a) { a = g.find(a); a.stop(); if (a.ride?.socket) a.carriedBy(null); car.seat(a, i); } }); return car; }
export function unload(g, car) { for (const a of g.actors.values()) if (a.ride?.host === car) car.unseat(a); }
// Keep a car rolling north along a road for as long as the returned stop is not called.
export function cruise(g, car, mps = 22, o = {}) {
  car.solid = false; car.sync();
  const len = g.placeDef.road?.length || 3000, st = { mps, x: car.pos[0] };
  st.stop = g.every(dt => {
    car.speed = st.mps; car.pos[2] -= st.mps * dt; car.pos[0] += (st.x - car.pos[0]) * Math.min(1, dt * (o.lane || 2));
    if (car.pos[2] < -len + 100) { car.pos[2] += len - 400; car.jumps++; }
  });
  return st;
}
// Cameras fixed to a car. rel and relAt are [right, up, fwd], measured against the real cabins:
// the convertible's windscreen tops out at 1.44 m with its mirror at 1.34 m, and the cruiser has a cage 0.36 m behind its middle.
export const CARCAM = {
  hood: { rel: [0.35, 1.5, 5.2], relAt: [0, 1.08, -0.4], fov: 13, blur: 0.5 },
  grille: { rel: [1.4, 0.9, 14], relAt: [0, 0.85, 0], fov: 15, blur: 0.4 },
  driver: { rel: [0.2, 1.24, 0.5], relAt: [-0.38, 1.13, -0.2], fov: 40 },
  rider: { rel: [-0.2, 1.24, 0.5], relAt: [0.38, 1.13, -0.2], fov: 40 },
  rear: { rel: [0, 1.5, -0.15], relAt: [0, 1.1, -1.0], fov: 60 },
  side: { rel: [7, 1.2, 1.2], relAt: [0, 0.95, -0.3], fov: 21, blur: 0.45 },
  sideL: { rel: [-7, 1.2, 1.2], relAt: [0, 0.95, -0.3], fov: 21, blur: 0.45 },
  quarter: { rel: [2.6, 1.5, 3.6], relAt: [0, 1.1, -0.5], fov: 17, blur: 0.5 },
  chase: { rel: [0.8, 1.9, -9], relAt: [0, 1, 4], fov: 36 },
  dash: { rel: [0, 1.21, 0.6], relAt: [0, 1.11, -0.3], fov: 62 },
  back: { rel: [0, 1.5, -0.15], relAt: [0, 1.1, -1.0], fov: 60 },
};
// The same for a closed cabin.
export const CABCAM = {
  hood: { rel: [0.5, 1.3, 4.6], relAt: [0, 1.2, 0.1], fov: 12, blur: 0.5 },
  grille: { rel: [1.2, 1.0, 13], relAt: [0, 0.95, 0], fov: 16, blur: 0.4 },
  driver: { rel: [0.6, 1.3, 0.6], relAt: [-0.4, 1.22, 0.08], fov: 36 },
  rider: { rel: [-0.6, 1.3, 0.6], relAt: [0.4, 1.21, 0.08], fov: 36 },
  rear: { rel: [0.55, 1.35, -0.45], relAt: [-0.4, 1.2, -0.85], fov: 44 },
  side: { rel: [2.3, 1.3, 0.75], relAt: [-0.1, 1.2, 0.1], fov: 18, blur: 0.5 },
  sideL: { rel: [-2.3, 1.3, 0.75], relAt: [0.1, 1.2, 0.1], fov: 18, blur: 0.5 },
  quarter: { rel: [-3.6, 1.5, 5], relAt: [0, 1.0, -0.2], fov: 24, blur: 0.4 },
  chase: { rel: [0.8, 2.0, -9], relAt: [0, 1, 4], fov: 36 },
  dash: { rel: [0, 1.28, 0.72], relAt: [0, 1.17, 0], fov: 60 },
  back: { rel: [0.55, 1.35, -0.45], relAt: [-0.4, 1.2, -0.85], fov: 44 },
};
const closedCar = car => car.model !== 'classic';
const inCabin = rel => Math.abs(rel[0]) < 0.9 && Math.abs(rel[2]) < 1.4;
const flip = c => ({ ...c, rel: [-c.rel[0], c.rel[1], c.rel[2]], relAt: [-c.relAt[0], c.relAt[1], c.relAt[2]] });
export function carCam(g, car, kind = 'hood', o = {}) {
  const c = { ...(closedCar(car) ? CABCAM : CARCAM)[kind], ...o };
  return g.cam.shot({ mount: car, rel: c.rel, relAt: c.relAt, fov: c.fov, blur: c.blur ?? (inCabin(c.rel) ? 0.4 : 0.3), subject: c.subject, light: c.light, from: car.at(...c.rel), at: car.at(...c.relAt) });
}
// A mount at `rel` holding `h` metres of height around the point `e`, which lands `sx` across the frame (-1 left, 1 right).
function aimMount(rel, e, h, sx = 0, o = {}) {
  const dx = e[0] - rel[0], dy = e[1] - rel[1], dz = e[2] - rel[2], d = Math.hypot(dx, dy, dz), l = Math.hypot(dx, dz) || 1;
  const k = -sx * h * 0.89, A = o.aspect || 1.78, widen = A < 1.2 ? 1 + (1.2 - A) * 0.75 : 1;
  const fov = 2 * Math.atan((A < 1.2 ? Math.max(h, 0.55 / A) : h) / 2 / d) * 180 / PI / widen;
  // screen right in car space is (dz, -dx)
  return { rel, relAt: [e[0] + dz / l * k, e[1] - h * (o.drop ?? 0.13), e[2] - dx / l * k], fov: clamp(fov, 7, 64), blur: o.blur ?? 0.6 };
}
const seatEye = (car, a) => [a.ride.off[0], a.eye[1] - car.pos[1] - 0.02, a.ride.off[2] + 0.04];
// A single on whoever sits in one seat, from inside the cabin or close beside it. `alt` picks the second angle.
export function seatCam(car, a, alt = false) {
  const [x, , z] = a.ride.off, s = x < 0 ? -1 : 1, eye = a.eye[1] - car.pos[1];
  if (closedCar(car)) {
    // behind the cage the only clear view is across the bench from the far corner
    if (z < -0.4) return { rel: [-s * (alt ? 0.5 : 0.6), 1.35, alt ? -0.55 : -0.45], relAt: [x, eye - 0.07, z], fov: alt ? 40 : 36 };
    return { rel: [-s * (alt ? 0.45 : 0.62), 1.3, alt ? 0.7 : 0.6], relAt: [x, eye - 0.08, z - 0.02], fov: alt ? 40 : 34 };
  }
  if (z < -0.5) return { rel: [-s * (alt ? 0.3 : 0.12), alt ? 1.4 : 1.42, alt ? -0.42 : -0.25], relAt: [x, eye - 0.08, z], fov: alt ? 44 : 42 };
  return alt ? { rel: [s * 1.5, 1.3, 0.5], relAt: [x, eye - 0.08, z - 0.05], fov: 28 } : { rel: [-s * 0.2, 1.24, 0.5], relAt: [x, eye - 0.07, z - 0.05], fov: 40 };
}
// Long-lens mounts outside the car for one seat, best first. Each is [across, up, fwd, height, place]:
// `across` is positive on the passenger's own side, `place` is where the face sits for someone on the left.
const LONG = {
  open: {
    front: [[-1.15, 1.42, 3.1, 0.56, -0.3], [1.1, 1.5, 3.2, 0.56, 0.3], [2.6, 1.3, 0.9, 0.6, 0.3], [-1.0, 1.38, 3.4, 0.8, -0.2]],
    rear: [[-2.3, 1.36, 0.3, 0.58, -0.3], [-2.2, 1.42, 0.7, 0.6, -0.3], [-2.6, 1.3, -0.15, 0.6, -0.3]],
  },
  closed: {
    front: [[-2.1, 1.3, 0.7, 0.64, -0.3], [-0.3, 1.25, 3.2, 0.66, -0.25]],
    rear: [],
  },
};
export function longCams(car, a, o = {}) {
  const [x, , z] = a.ride.off, s = x < 0 ? -1 : 1, e = seatEye(car, a), A = o.aspect || 1.78;
  const list = LONG[closedCar(car) ? 'closed' : 'open'][z < -0.4 ? 'rear' : 'front'];
  return list.map(([ac, up, fw, h, sx]) => aimMount([s * ac, up, fw], e, h * (o.zoom || 1), A < 1.1 ? 0 : -s * sx, { aspect: A }));
}
// Is an outside mount clear of walls, other vehicles and bystanders?
export function mountClear(g, car, c) {
  if (inCabin(c.rel)) return true;
  const p = car.at(...c.rel), from = car.at(0, Math.max(1.7, c.relAt[1]), 0), d = [p[0] - from[0], p[1] - from[1], p[2] - from[2]], l = Math.hypot(...d);
  if (l > 0.1 && g.world.ray(from, d.map(v => v / l), l + 0.2)) return false;
  for (const t of g.things.values()) {
    if (t === car || !t.vehicle || !t.visible || t.gone) continue;
    const co = Math.cos(t.heading), si = Math.sin(t.heading), ahead = t.speed ? 3 : 0.4;
    // the lens itself and the line of sight to it
    for (const u of [1, 0.75, 0.5]) {
      const q = u === 1 ? p : car.at(c.rel[0] * u, 0, c.rel[2] * u), dx = q[0] - t.pos[0], dz = q[2] - t.pos[2];
      const lx = dx * co - dz * si, lz = dx * si + dz * co, m = u === 1 ? 0.5 : 0.1;
      if (Math.abs(lx) < t.size[0] / 2 + m && Math.abs(lz) < t.size[2] / 2 + ahead) return false;
    }
  }
  for (const a of g.actors.values()) {
    if (!a.visible || a.ride || a.creature) continue;
    if (flat(a.pos, p) < 0.9) return false;
    const rx = a.pos[0] - car.pos[0], rz = a.pos[2] - car.pos[2], vx = p[0] - car.pos[0], vz = p[2] - car.pos[2], L = Math.hypot(vx, vz) || 1, t = (rx * vx + rz * vz) / L;
    if (t > 0.5 && t < L && Math.abs(rx * vz - rz * vx) / L < 0.5) return false;
  }
  return true;
}
// Turn a passenger's eyes toward a point that travels with the car.
export function glance(a, car, rel) {
  if (!a || !FEEL.on.carGlance) return;
  a.gaze = rel ? { car: true, get eye() { return car.at(...rel); }, get gone() { return car.gone || a.ride?.host !== car; } } : null;
}
// The best clear mount on one passenger. `n` rotates through the choices.
export function rideCam(g, car, a, n = 0, o = {}) {
  const A = g.aspect || 1.78, long = longCams(car, a, { aspect: A, zoom: o.zoom });
  const order = closedCar(car) ? [null, ...long] : long;
  for (let i = 0; i < order.length; i++) {
    const c = order[(n + i) % order.length];
    if (!c) break;
    if (mountClear(g, car, c)) return { ...c, subject: a };
  }
  return { ...seatCam(car, a, !closedCar(car) ? false : n % 2 === 1), subject: a };
}
// Talk in a car, cutting between mounts by seat.
export async function carTalk(g, car, ids, o = {}) {
  const list = seq(g, ids), closed = closedCar(car), T = closed ? CABCAM : CARCAM, narrow = (g.aspect || 1.78) < 1;
  const riders = [...g.actors.values()].filter(a => a.ride?.host === car && !a.creature);
  let n = o.n || 0, prev = null, wides = 0;
  const wide = () => {
    const order = closed ? ['hood', 'side', 'quarter', 'dash'] : ['hood', 'quarter', 'side', 'grille'];
    for (let i = 0; i < order.length; i++) {
      const c = T[order[(wides + i) % order.length]];
      if (narrow && c === T.dash) continue;
      for (const v of c.rel[0] ? [c, flip(c)] : [c]) if (mountClear(g, car, v)) { wides += i + 1; return v; }
    }
    return riders[0] ? seatCam(car, riders[0]) : T.dash;
  };
  const seen = {};
  for (const id of list) {
    if (typeof id !== 'string') { await g.talk([id], { cam: false }); continue; }
    const l = g.lineOf(id), a = g.speaker(l);
    if (!g.skipping && o.cam !== false) {
      const seated = a?.ride?.host === car, cut = g.cam.cover?.cuts?.[id];
      let c;
      if (cut?.mount) c = { ...(T[cut.mount] || cut), subject: seated ? a : undefined, light: cut.light };
      else if (seated && (cut || n % 4 !== 3 || narrow || a.ride.off[2] < -0.5)) { // rear passengers are hidden in the wide shots
        const k = seen[a.id] = (seen[a.id] ?? (n >> 2) - 1) + 1;
        c = rideCam(g, car, a, cut?.i ?? k, { zoom: cut?.zoom ?? ((l.power || 2) >= 3 ? 0.85 : 1) });
        if (cut?.light !== undefined) c.light = cut.light;
      } else if (a && !a.ride && !a.fixed && o.outside !== false && flat(a.pos, car.pos) < 8 && n % 4 !== 3) { g.cam.frame(a, 'mcu', { sec: g.length(l) + 0.4 }); c = null; }
      else if (!seated && narrow && (prev || riders[0])) c = rideCam(g, car, prev || riders[0]);
      else c = wide();
      if (c) carCam(g, car, 'hood', c);
      if (seated && c) {
        // look across toward the listener, or just off the lens from the back seat
        const s = a.ride.off, to = (l.to && g.actors.get(l.to)) || (prev !== a && prev) || riders.find(r => r !== a);
        const eye = a.eye[1] - car.pos[1], out = !inCabin(c.rel);
        if (s[2] < -0.4) glance(a, car, out ? [mix(s[0], c.rel[0], 0.6), eye, s[2] + 0.9] : [mix(c.rel[0], s[0], 0.25), eye, c.rel[2] + 0.15]);
        else if (s[0] > 0 && to?.ride?.host === car && to.ride.off[2] > -0.4) glance(a, car, [mix(s[0], to.ride.off[0], 0.6), eye, s[2] + 0.8]);
        else if (s[0] > 0 && out && Math.abs(c.rel[0]) > 1.8) glance(a, car, [mix(s[0], c.rel[0], 0.4), eye, s[2] + 1.2]);
      }
    }
    n++;
    const eyes = a?.gaze?.car ? a.gaze : null, said = g.say(id, { gap: 0.2 });
    if (eyes) a.gaze = eyes;
    await said;
    if (a?.gaze?.car) a.gaze = null;
    if (a?.ride?.host === car) prev = a;
  }
}

// ---------------------------------------------------------------- flow
export function open(g, title, sub, music) {
  g.fx.fade = 1; g.fadeIn(0.8);
  if (music) g.music(music);
  if (title) g.title(title, sub || '');
}
export const black = g => { g.fx.fade = 1; };
export async function dip(g, fn, sec = 0.35) { await g.fadeOut(sec); await fn(); await g.fadeIn(sec); }
export const teach = (g, text, sec = 6) => g.hint(text, sec);
export function control(g, a, cam) { if (a && g.me !== a) { if (!g.party.includes(a)) g.join(a); g.become(a, cam || { blend: 0.4 }); } g.hold(false); }
export function solo(g, a) { for (const p of [...g.party]) if (p !== a) g.leave(p); g.become(a, { snap: true }); return a; }

// Hand-offs: run fn with control paused but no letterbox.
export async function paused(g, fn) { const had = g.control; g.hold(true); const r = await fn(g); if (had) g.hold(false); return r; }

// Evidence card shown for a moment.
export async function show(g, card, sec = 2.5) { g.card(card); await g.wait(g.quick ? 0.05 : sec); g.card(null); }

// Inspect evidence with a painted card.
export const inspect = (g, title, text, paint, spots, o = {}) => g.play('inspect', { title, text, paint, spots, ...o });

// A press-to-fill or hold meter the player drives; used for comic beats. Never fails.
export function strain(g, o = {}) {
  const sec = g.quick ? 0.4 : o.sec ?? FEEL.coolSec;
  if (o.text) g.goal(o.text);
  g.hint(o.hint || (g.holdToMash ? 'Hold {use}' : 'Keep pressing {use}'), 4);
  return g.minigame({
    kind: 'strain', labels: { use: o.label || 'Hold it' }, stick: false, state: { v: o.start ?? 0.6, low: 1, sum: 0 },
    step(s, dt, g, inp) {
      const k = g.easy ? 0.6 : 1;
      s.v -= (o.drain ?? FEEL.coolDrainPerSec) * k * dt * (1 - g.assist * 0.3);
      if (inp.take('use')) { s.v += FEEL.coolGainPerPress; o.onPress?.(s); }
      if ((g.holdToMash || g.easy || o.hold) && inp.held.use) s.v += FEEL.coolHoldPerSec * dt;
      s.v = clamp(s.v); s.low = Math.min(s.low, s.v); s.sum += s.v * dt;
      g.meter('strain', o.meter || 'Composure', s.v, { bad: false });
      o.step?.(s, dt);
      if (s.t >= sec) return { won: true, grade: clamp(s.sum / sec + 0.2) };
    },
    bot(s, inp) { if (s.v < 0.8 && Math.floor(s.t * 8) !== s.k) { s.k = Math.floor(s.t * 8); inp.tap('use'); } },
    end() { g.meter('strain', null); if (o.text) g.goal(''); g.hint(''); },
  }).then(r => { g.points(60 + 140 * r.grade, 'strain'); g.sound('good'); return r; });
}

// Wait until background lines finish, within reason.
export const hush = (g, limit = 8) => g.until(() => !g.line, g.quick ? 1 : limit);

export function impact(g, pos, o = {}) {
  g.sound(o.sound || 'thud', { at: pos }); g.shake(o.shake ?? FEEL.shakeLight); g.hitStop(o.stop ?? FEEL.hitStopSec);
  if (o.fx) g.effect(o.fx, { pos, scale: o.scale || 1 });
}
export { clamp, mix, flat, headingTo, offset };

// Scripted drive along points. A destination named like the car itself means the mark of that name.
export function drive(g, car, points, o = {}) {
  const list = Array.isArray(points) && typeof points[0] !== 'number' ? points : [points];
  const dest = p => (p === car.id && g.placeDef?.marks?.[p] ? g.spot(p) : p);
  const pts = [[...car.pos], ...list.map(p => [...g.where(dest(p)).pos])], seg = []; let total = 0;
  for (let i = 1; i < pts.length; i++) { const l = flat(pts[i - 1], pts[i]); seg.push(l); total += l; }
  const sec = g.quick ? 0.1 : o.sec || Math.max(0.1, total / (o.speed || 10));
  const solid = car.solid; car.solid = false; car.sync();
  const a = o.rolling ? 0 : 0.25, b = o.through ? 0 : 0.3, v = 1 / (1 - a / 2 - b / 2);
  const curve = u => (u < a ? v * u * u / (2 * a) : u > 1 - b ? 1 - v * (1 - u) ** 2 / (2 * b) : v * (u - a / 2));
  let prev = 0;
  return g.tween(sec, (_, raw) => {
    const d = curve(raw) * total; let s = d, i = 0;
    while (i < seg.length - 1 && s > seg[i]) s -= seg[i++];
    const A = pts[i], B = pts[i + 1], k = seg[i] ? clamp(s / seg[i]) : 1;
    car.pos = [mix(A[0], B[0], k), mix(A[1], B[1], k), mix(A[2], B[2], k)];
    if (seg[i] > 0.01) {
      const h = headingTo(A, B) + (o.reverse ? PI : 0); let dh = (h - car.heading) % (2 * PI);
      if (dh > PI) dh -= 2 * PI; if (dh < -PI) dh += 2 * PI;
      car.heading = raw === 0 || g.skipping || g.quick ? h : car.heading + dh * Math.min(1, (g.dt || 0.016) * 6);
      car.steer = clamp(dh * 2, -1, 1);
    }
    car.speed = (o.reverse ? -1 : 1) * (d - prev) / Math.max(1e-3, g.dt || 0.016); prev = d;
    car.brake = !o.through && raw > 0.75;
  }, 'linear').then(() => { if (!o.through) car.speed = 0; car.steer = 0; car.brake = false; car.solid = solid; car.sync(); return true; });
}
