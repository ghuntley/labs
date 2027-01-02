// A camera operator for scripted conversation shots. It leaves the camera where the scene put it and works
// only the lens and the aim: singles come in to the sizes the film favours, eyes rise toward the upper third,
// a turned face gets room to look into, and groups close up around the people in them. On a tall screen a
// group shot favours whoever is speaking.
//
// Wides, inserts, moving and steeply angled shots, and people doing something physical are left alone.
// Opt out with `exact: true` on a camera, `reframe: false` on a scene or in the options of g.talk(),
// or `g.reframe = false`. Shots from lens.js are already composed and pass through.
// Pure: the stage calls it with real heads, tests call it headless.
import { clamp, wrap } from './world.js';
import { T } from './tuning.js';
import { headAt, fovFor } from './lens.js';
import { VOCAB } from './vocab.js';

const PI = Math.PI;
const DREAMS = new Set(['gutterballs', 'overcity', 'dream']);
const set = t => new Set(t.split(' '));
// Poses in which the face is what matters.
const TALKING = set('idle idle2 look arms listen think nervous sad angry proud slouch hips clasped rail lean pockets belly talk talk2 talkAngry talkSad talkNervous laugh rant whisper ' +
  'sit sitTalk sitTable sitThink sitSlouch sitStool sitChair slump drive sitCar lounge bath sitAngry sitLaugh sitPhone sitForward sitCry phone hands menace guard cower smoke drinkHold clutch ' +
  'sitSlumped sitCarPhone deflated sitBall sitArms sitSprawl sitHunch sitDespair sitTurned sitStoolPhone phoneLow strain easy sitStiff');
// Poses, gestures and carried things that want more of the body in frame.
const ROOMY = set('handsUp plead conduct sitRead read write bowlHold bowlReady hold offer count inspect sitWrite sitLap sitCarLap sitPolish late_stir');
const BROAD = set('offerUp give slam shove pick punch recoil stumble spin hop getup jump toss throw slap stretch cheerOnce wave clap swipe kick knock hit swing duck bowl underhand highfive brush');
const BULKY = /bag|case|rugroll|carrier|crowbar|record|trident|mallet|ringer|groceries|parcel|sword|clipboard|menu|sheet|photo|mirror|ball|pistol/;
const INTIMATE = /^(angry|furious|outraged|shout|menace|whisper|grief|deadpan|scheming|incredulous|pain|cold|tender|fear|sad|contempt|solemn|sly)$/;

// Authored size -> size on screen, in metres of frame height. Fitted so that the spread of our singles
// approaches the spread measured over the film's dialogue, keeping their order.
const CURVE = [[0.4, 0.4], [0.6, 0.53], [0.8, 0.65], [1.0, 0.77], [1.2, 0.9], [1.5, 1.16], [1.9, 1.66], [2.3, 2.3]];
export function tighter(s) {
  if (s <= CURVE[0][0] || s >= CURVE[CURVE.length - 1][0]) return s;
  for (let i = 1; i < CURVE.length; i++) if (s <= CURVE[i][0]) { const [a, b] = CURVE[i - 1], [c, d] = CURVE[i]; return b + (d - b) * (s - a) / (c - a); }
  return s;
}
// Where the eyes sit, 0 top .. 1 bottom of the visible picture.
export const eyeline = s => clamp(T.eyeLineWide + (T.eyeLineClose - T.eyeLineWide) * clamp((1.1 - s) / 0.7, 0, 1), 0.2, 0.5);

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const half = fov => Math.tan(fov * PI / 360);

// The axes of a camera.
export function axes(pos, at) { const f = unit(sub(at, pos)), r = unit(cross(f, [0, 1, 0])); return { f, r, u: cross(r, f) }; }
// Where p falls in the frame: x -0.5..0.5 across, y 0..1 down, z depth, h metres of height there.
export function project(cam, p, A = 16 / 9, ax = axes(cam.pos, cam.at)) {
  const v = sub(p, cam.pos), z = dot(v, ax.f), h = 2 * z * half(cam.fov);
  return { x: dot(v, ax.r) / (h * A), y: 0.5 - dot(v, ax.u) / h, z, h };
}
// The aim that puts p at (x, y) in a frame of that fov.
export function aimFor(pos, p, x, y, fov, A) {
  const k = 2 * half(fov), tx = x * k * A, ty = (0.5 - y) * k, v = sub(p, pos), L = len(v);
  let at = p;
  for (let i = 0; i < 3; i++) {
    const { f, r, u } = axes(pos, at), z = dot(v, f);
    const d = unit([0, 1, 2].map(j => v[j] - (r[j] * tx + u[j] * ty) * z));
    at = [pos[0] + d[0] * L, pos[1] + d[1] * L, pos[2] + d[2] * L];
  }
  return at;
}

const kindOf = n => (TALKING.has(n) ? 1 : ROOMY.has(n) ? 2 : VOCAB.moves[n] && !/^(sitLunge|sitBail|sitExam|bathFlail|late_toss|blade|bagSwing|winded|doubled|late_hair|evade)$/.test(n) && TALKING.has(VOCAB.moves[n]) ? 1 : 0);
const calm = a => kindOf(a.anim) > 0 && !a.walker && !a.ride && !a.with && !a.moving && !a.tilt?.[0] && !a.tilt?.[1];

// Whom a person is looking at, as a bearing.
function gaze(g, a, H, S, other) {
  const L = S?.figs?.[a.id]?.f?.look;
  let to = null;
  if (L) to = [L.x, L.y, L.z];
  else if (a.lookAt === 'cam' || a.lookAt === 'none') return a.ry;
  else if (a.lookAt && (typeof a.lookAt === 'string' || a.lookAt.b)) { const o = g.who(typeof a.lookAt === 'string' ? a.lookAt.replace('$', '') : a.lookAt); if (o && o !== a) to = headAt(g, o, S); }
  else if (!a.lookAt && other) to = headAt(g, other, S);
  let body = a.faceTo ?? a.ry;
  // seated poses often turn the whole upper body; read that from the head itself
  const hb = S?.figs?.[a.id]?.f?.bones?.head;
  if (hb?.matrixWorld && a.faceTo === undefined) {
    const e = hb.matrixWorld.elements;
    if (Math.hypot(e[8], e[10]) > 0.5) { const real = Math.atan2(e[8], e[10]); if (!L || Math.abs(wrap(real - body)) < 1.6) body = real; }
  }
  if (!to || Math.hypot(to[0] - H[0], to[2] - H[2]) < 0.3) return body;
  const want = Math.atan2(to[0] - H[0], to[2] - H[2]);
  return hb?.matrixWorld ? body + clamp(wrap(want - body), -0.6, 0.6) : body + clamp(wrap(want - body), -1.1, 1.1);
}

// The line being played or about to be.
function lineNow(g) {
  if (g.cueS?.kind === 'cue') return { line: g.cueS.line, who: g.cueS.who || g.who(g.cueS.line.role) };
  if (g.dlg?.line && !(g.dlg.over && !g.dlg.waiting)) return { line: g.dlg.line, who: g.dlg.who };
  return null;
}

export function allowed(g, C) {
  if (!C || C.lens || C.exact || C.reframe === false || C.chase || C.orbit || C.glide || C.cut) return false;
  if (g.reframe === false || g.sc.reframe === false || g.talking?.o?.reframe === false || g.ch.id === 'preview' || g.ch.id === 'league') return false;
  if (DREAMS.has(g.sc.set) || g.game || g.free || g.vars.unhide || g.vars.fallen) return false;
  // a deliberate move across the scene
  if (typeof C === 'object') {
    if (C.roll || (Array.isArray(C.fov) && Math.abs(C.fov[1] / C.fov[0] - 1) > 0.3)) return false;
    if (Array.isArray(C.pos) && Array.isArray(C.at) && Array.isArray(C.to)) {
      const a = sub(C.at, C.pos), b = sub(C.to, C.pos), along = dot(b, unit(a)), side = len(sub(b, unit(a).map(v => v * along)));
      if (side > 0.25 * Math.max(0.5, Math.abs(along)) + 0.1 || along < 0) return false;
    }
    if (Array.isArray(C.at) && Array.isArray(C.at2) && len(sub(C.at, C.at2)) > 0.4) return false;
  }
  return true;
}

// Reads an authored shot and decides how to hold it. Returns null to leave it be.
// cam: { pos, at, fov, roll, subject }. o: { aspect, bars, other }
export function compose(g, S, cam, o = {}) {
  const A = o.aspect || 16 / 9, tall = A < 1, bars = o.bars || 0;
  if (Math.abs(cam.roll || 0) > 0.01) return null;
  const ax = axes(cam.pos, cam.at);
  if (Math.abs(ax.f[1]) > T.reframeMaxPitch) return null;
  const now = lineNow(g), spk = now?.who || null, unseen = g.vars.unseen || [];
  // judge the shot in the frame it was written for
  const W = tall ? 16 / 9 : A, wide = tall ? { ...cam, fov: cam.fov0 || cam.fov } : cam;
  const seen = [];
  for (const id in g.cast) {
    const a = g.cast[id];
    if (a.hidden || a.o.ghost || a.animal || a.extra || unseen.includes(id)) continue;
    if (S && !S.figs?.[id]?.posed) continue;
    const H = headAt(g, a, S), p = project(wide, H, W, ax);
    if (p.z < 0.35 || Math.abs(p.x) > 0.52 || p.y < -0.05 || p.y > 1.05) continue;
    const bear = Math.atan2(cam.pos[0] - H[0], cam.pos[2] - H[2]);
    seen.push({ a, H, ...p, bear, off: Math.abs(wrap(bear - (a.faceTo ?? a.ry))), size: p.h / (a.scale || 1) });
  }
  if (!seen.length) return null;
  const aim = len(sub(cam.at, cam.pos));
  let named = cam.subject; if (typeof named === 'string') named = g.who(named.replace('$', ''));
  let one = named ? seen.find(p => p.a === named) : null, many = null;
  if (named && !one) return null;
  if (!one) {
    // the person the shot is aimed at
    const score = p => Math.abs(p.x) * 2 + Math.abs(p.y - 0.38) * 1.5 + (p.off > 2 ? 1 : 0) + (p.a === spk ? -0.15 : 0) + Math.min(0.5, Math.abs(Math.log(p.z / aim)));
    const best = seen.slice().sort((p, q) => score(p) - score(q))[0];
    const peers = seen.filter(p => p !== best && p.z > best.z * 0.62 && p.z < best.z * 1.6 && Math.abs(p.x) < 0.47 && p.y > 0.05 && p.y < 0.8);
    const fore = seen.filter(p => p.z <= best.z * 0.62);
    if (!peers.length) one = best;
    else if (Math.abs(best.x) < 0.06 && best.size < 1.3 && peers.every(p => Math.abs(p.x) > 0.3 && p.z > best.z * 1.15)) one = best; // others well behind
    else many = [best, ...peers];
    if (one && fore.some(p => Math.abs(p.x - one.x) < 0.15)) return null;
  }
  if (one) {
    if (!calm(one.a) || one.size > T.reframeMaxM || one.off > 1.9) return null;
    if (!named && (Math.abs(one.x) > 0.2 || one.y < 0.12 || one.y > 0.62 || Math.abs(Math.log(one.z / aim)) > 0.7)) return null;
    if (named && (Math.abs(one.x) > 0.3 || one.y > 0.7)) return null;
  } else {
    if (many.length > 4 || !many.every(p => calm(p.a))) return null;
    const mid = many.reduce((s, p) => s + p.size, 0) / many.length;
    if (mid > T.reframeGroupMaxM) return null;
    if (spk && !many.some(p => p.a === spk) && !seen.some(p => p.a === spk) && !spk.hidden) return null;
    if (many.every(p => p.off > 2)) return null;
    if (tall) {
      one = many.find(p => p.a === spk) || many.filter(p => p.off < 1.9)[0];
      if (!one) return null;
      many = null;
    }
  }
  const lift = y => bars + y * (1 - 2 * bars);

  if (one) {
    const a = one.a, sc = a.scale || 1;
    let s = tighter(one.size);
    const broad = kindOf(a.anim) === 2 || (a.once && (BROAD.has(a.once.anim) || BROAD.has(VOCAB.once[a.once.anim]))) || (a.held && BULKY.test(a.held));
    if (broad) s = Math.max(s, Math.min(one.size, T.reframeBroadM));
    else if (now && spk === a && (INTIMATE.test(now.line.mood) || now.line.how === 'cue' || now.line.how === 'cut') && s > 0.5) s = Math.max(0.5, s * T.reframeIntimate);
    if (o.keep && Math.abs(o.keep / s - 1) < 0.25) s = Math.min(one.size, o.keep);
    s = Math.min(s, one.size);
    // room on the side the face is turned to
    let other = S?.other?.(a) || (o.other && o.other !== a ? o.other : null);
    if (!other) other = spk && spk !== a ? spk : !a.isMe && !g.me.hidden ? g.me : null;
    if (other && (other.hidden || Math.hypot(other.x - a.x, other.z - a.z) > 8)) other = null;
    const turn = Math.sin(wrap(gaze(g, a, one.H, S, other) - one.bear));
    let x = clamp(-turn * 0.16, -T.reframeLeadRoom, T.reframeLeadRoom);
    // an authored offset that already leads the look is kept
    if (Math.abs(one.x) > 0.04 && (Math.sign(one.x) === Math.sign(x) || (Math.abs(one.x) > 0.1 && Math.abs(turn) < 0.4))) x = one.x;
    let y = eyeline(s);
    // authored headroom far from the norm is only partly overruled
    const authored = (one.y - bars) / (1 - 2 * bars);
    if (authored < y - 0.08) y = (y + authored) / 2;
    let H = s * sc / (1 - bars); // letterbox bars take some of the height
    if (tall) { H = Math.min(Math.max(Math.min(H, 1.3 * sc) * 1.5, 0.46 * sc / A), Math.max(2 * one.z * half(cam.fov), 0.46 * sc / A)); x = clamp(-turn * 0.06 * sc / (H * A), -0.12, 0.12); y = 0.36; }
    const fov = clamp(fovFor(H, one.z), 8, 85), k = tall ? Math.min(1.6, half(fov) / half(cam.fov)) : Math.min(1, half(fov) / half(cam.fov));
    return { kind: 'one', who: a, size: s, k, x, y: lift(y), c: one.H.slice(), c0: one.H.slice(), rel: [one.x, one.y], z: one.z, dof: s < 0.6 ? 0.8 : s < 0.9 ? 0.7 : 0.55 };
  }

  // a group: close in until the outer heads near the edges
  const z = many.reduce((s, p) => s + p.z, 0) / many.length, h0 = 2 * z * half(cam.fov);
  const X = many.map(p => p.x * h0 * A), Y = many.map(p => (0.5 - p.y) * h0);
  const x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
  const vis = 1 - 2 * bars, sc = many.reduce((s, p) => s + (p.a.scale || 1), 0) / many.length;
  const roomy = many.some(p => kindOf(p.a.anim) === 2 || (p.a.once && (BROAD.has(p.a.once.anim) || p.a.once.anim === 'shrug')) || (p.a.held && BULKY.test(p.a.held)));
  const want = Math.max((roomy ? T.reframeGroupM * 1.3 : T.reframeGroupM) * sc / (1 - bars), tighter(h0 / sc) * sc * 0.95 / (1 - bars), (x1 - x0) / T.reframeGroupSpan / A, (x1 - x0 + (roomy ? 1.2 : 0.8) * sc) / A, ((y1 - y0) / 0.4 + 0.5 * sc) / vis);
  const h = Math.min(h0, want);
  if (h > h0 * 0.97 && Math.abs((0.5 - y1 / h0 - bars) / vis - T.eyeLineWide) < 0.05) return null;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const c = [0, 1, 2].map(i => cam.pos[i] + ax.f[i] * z + ax.r[i] * cx + ax.u[i] * cy);
  // keep some of the authored balance
  const x = clamp(cx / (h0 * A) * 0.5, -0.08, 0.08);
  let y = lift(clamp(eyeline(h / sc) + (y1 - y0) / 2 / h / vis, 0.2, 0.55));
  if (h > h0 * 0.97) y = (y + 0.5 - cy / h0) / 2;
  const fov = fovFor(h, z);
  return { kind: 'many', who: null, group: many.map(p => p.a), size: h / sc, k: half(fov) / half(cam.fov), x, y, c, c0: c.slice(), rel: [cx / (h0 * A), 0.5 - cy / h0], z, dof: 0.45 };
}

// Holds the decision for the life of a shot.
export class Operator {
  constructor() { this.reset(); }
  reset() { this.n = -1; this.plan = null; this.open = false; this.age = 0; this.w = 1; this.prev = null; this.last = null; this.other = null; this.speaker = null; this.cut = false; this.memo = new Map(); }

  // cam: { pos: [x,y,z], at: [x,y,z], fov, fov0, roll, dof, subject }. Returns { at, fov, dof, focus, subject } or null.
  apply(g, S, C, cam, dt, o = {}) {
    this.cut = false;
    const A = o.aspect || g.aspect || 16 / 9, ax = axes(cam.pos, cam.at);
    const jump = this.prev && (len(sub(cam.pos, this.prev.pos)) > Math.max(0.6, 20 * dt) || dot(ax.f, this.prev.f) < 0.85 || Math.abs(Math.log(cam.fov / this.prev.fov)) > 0.25);
    this.prev = { pos: cam.pos.slice(), f: ax.f, fov: cam.fov };
    if (g.camN !== this.n || jump || o.cut) { this.n = g.camN; this.plan = null; this.open = allowed(g, C); this.age = 0; this.w = 1; this.out = false; }
    else this.age += dt;
    const now = g.talking && !g.talking.o.free ? lineNow(g) : null;
    if (now?.who && now.who !== this.speaker) { this.other = this.speaker; this.speaker = now.who; }

    if (this.open && now) {
      this.open = false;
      if (allowed(g, C)) {
        const opts = { aspect: A, bars: o.bars || 0, other: this.other };
        let P = compose(g, S, cam, opts);
        if (P?.who) {
          // coming back to the same set-up on the same person: hold the same size
          const m = this.memo.get(P.who.id), same = m && len(sub(m.pos, cam.pos)) < 0.25 && Math.abs(m.fov / cam.fov - 1) < 0.05 && g.time - m.t < 30;
          if (same) P = compose(g, S, cam, { ...opts, keep: m.size }) || P;
          this.memo.set(P.who.id, { pos: cam.pos.slice(), fov: cam.fov, size: P.size, t: g.time });
        }
        if (P) { this.plan = P; this.w = this.age > 0.25 ? 0 : 1; if (this.w === 1 && this.age > 0) this.cut = true; }
      }
    } else if (this.plan && A < 1 && now?.who && now.who !== this.plan.who && this.age > 0.2 && allowed(g, C)) {
      // on a tall screen follow the speaker through a held group shot
      const P = compose(g, S, cam, { aspect: A, bars: o.bars || 0, other: this.other });
      if (P?.who === now.who) { this.plan = P; this.w = 1; this.cut = true; this.out = false; }
    }
    const P = this.plan; if (!P) return null;

    // let go when the scene moves on without cutting
    if (!this.out) {
      const gone = a => a.hidden || g.cast[a.id] !== a || a.walker || !calm(a) && !a.once;
      if (g.game || g.free || g.reframe === false) this.out = true;
      else if (P.who ? gone(P.who) : P.group.some(gone)) this.out = true;
    }
    if (P.who && !this.out) {
      const H = headAt(g, P.who, S), d = sub(H, P.c), off = len(d);
      if (len(sub(H, P.c0)) > 0.9) this.out = true;
      else {
        const k = 1 - Math.exp(-(off > P.size * 0.1 ? 3 : 0.8) * dt);
        for (let i = 0; i < 3; i++) P.c[i] += d[i] * k;
      }
    }
    // an authored pan away from the subject takes over
    if (!this.out && A >= 1) { const q = project(cam, P.c, A, ax); if (q.z < 0.2 || Math.abs(q.x - P.rel[0]) > 0.25 || Math.abs(q.y - P.rel[1]) > 0.3) this.out = true; }
    this.w = this.out ? Math.max(0, this.w - dt / T.reframeEaseSec) : Math.min(1, this.w + dt / T.reframeEaseSec);
    if (this.out && this.w <= 0) { this.plan = null; return null; }
    const e = this.w * this.w * (3 - 2 * this.w);
    let fov = 2 * Math.atan(half(cam.fov) * P.k) * 180 / PI;
    let at = aimFor(cam.pos, P.c, P.x, P.y, fov, A);
    if (e < 1) {
      fov = cam.fov + (fov - cam.fov) * e;
      const L = len(sub(cam.at, cam.pos)), d0 = ax.f, d1 = unit(sub(at, cam.pos)), d = unit(d0.map((v, i) => v + (d1[i] - v) * e));
      at = d.map((v, i) => cam.pos[i] + v * L);
    }
    const dof = cam.dof ? Math.max(cam.dof, cam.dof + (P.dof - cam.dof) * e) : 0;
    return { at, fov, dof, focus: len(sub(P.c, cam.pos)), subject: P.who };
  }
}
