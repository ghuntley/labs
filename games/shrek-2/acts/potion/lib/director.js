// Conversation coverage for act 2. Framing itself lives in core/director.js.
import { dist, flatDist, yawTo, angle, mix, clamp, offset, rightward, forward } from '../../../core/math.js';
import { heading, isDown, isSeated, build, pair, twoShot, eyes, room, fitting } from '../../../core/director.js';
export * from '../../../core/director.js';

// Takes over framing and conversation coverage for this game.
export function direct(g) {
  if (g.cam.directed) return;
  g.cam.directed = true;
  const talk = g.talk.bind(g), choose = g.choose.bind(g), frame = g.cam.frame.bind(g.cam);
  g.cam.plainFrame = frame;
  g.cam.frame = (subject, kind = 'medium', o = {}) => compose(g, subject, kind, o);

  g.talk = async (ids, o = {}) => {
    if (!(o.cam ?? g.cine)) return talk(ids, o);
    if (typeof ids === 'string') ids = g.group(ids);
    const cast = [...new Set(ids.filter(i => typeof i === 'string').map(i => g.speaker(g.lineDef(i))).filter(Boolean))];
    const shots = o.shots || ['ots', 'close', 'ots', 'medium', 'two', 'close'];
    let n = 0, prev = null, held = null;
    // `keep` pins the camera to the given side of the first speaker.
    if (o.keep) g.cam.director = null;
    for (const id of ids) {
      if (typeof id === 'function') { held = null; await id(g); continue; }
      if (typeof id === 'number') { await g.wait(id); continue; }
      const l = g.lineDef(id), a = g.speaker(l);
      let b = (l.to && g.actor(l.to)) || (prev && prev !== a && !prev.gone ? prev : cast.find(c => c !== a)) || (a !== g.player ? g.player : null);
      if (a && !b) b = listener(g, a);
      if (b && a && (b === a || flatDist(a.pos, b.pos) > 12)) b = null;
      if (a && b && o.look !== false) {
        a.lookAt(b); b.lookAt(a);
        if (o.turn !== false) { square(a, b, o.turn); square(b, a, o.turn); if (o.keep) sideFor(g, a, b, o.side ?? 1, true); if (o.cheat !== false) cheat(g, a, b, o.side); }
      }
      if (a && a.visible) {
        let k = l.shot || shots[n % shots.length];
        // Left to itself, the coverage follows the feeling of the line.
        const feel = FEEL[l.mood] || '', power = l.power ?? 0.5;
        if (!o.shots && !l.shot) {
          if (feel === 'near' && (k === 'medium' || k === 'two' || (k === 'ots' && power >= 0.7))) k = 'close';
          else if (feel === 'big' && (k === 'medium' || k === 'ots') && power >= 0.7) k = 'low';
        }
        if ((k === 'ots' || k === 'two') && (!b || dist(a.pos, b.pos) > 6)) k = 'medium';
        // The same speaker carrying on in the same framing holds the shot.
        if (!(held && held.a === a && held.k === k && g.cam.shotState === held.s)) {
          if (o.keep && b) sideFor(g, a, b, o.side ?? 1, true);
          cover(g, a, k, { from: b, side: o.keep ? 1 : o.side ?? 1, dur: g.lineDur(l) + 0.5, push: feel === 'near' ? 0.1 : power >= 0.8 ? 0.08 : 0.05, tight: feel === 'near' || power >= 0.8 });
          held = { a, k, s: g.cam.shotState };
        }
      }
      n++; await g.say(id, { gap: o.gap ?? (g.quick ? 0 : 0.25) }); if (a) prev = a;
    }
    if (o.look !== false && !o.keepLook) for (const c of cast) c.lookAt(null);
  };

  // Show whoever is about to answer.
  g.choose = (opts, o) => {
    const first = opts.find(c => c?.line);
    if (first && g.cam.mode === 'shot') {
      const a = g.speaker(g.lineDef(first.line)), s = g.cam.shotState;
      if (a?.visible && s && !(s.subject === a || (s.kind === 'two' && s.subject && flatDist(s.subject.pos, a.pos) < 6))) cover(g, a, 'medium', { from: s.subject !== a ? s.subject : listener(g, a) });
    }
    return choose(opts, o);
  };
}

// Frames a speaker with room for long ears, and leans two-shots toward the speaker's face.
export function cover(g, a, kind = 'medium', o = {}) {
  const B = build(a), x = { ...o };
  if (x.zoom === undefined) {
    const t = (x.tight ? 0.94 : 1) * (kind === 'close' && isSeated(a) ? 1.12 : 1);
    if (B.quad && (kind === 'close' || kind === 'ots')) x.zoom = 1.1 * t;
    else if (a.char === 'shrek' && !a.look.startsWith('human') && kind === 'close') x.zoom = 1.1 * t;
    // Crowns and tall hair need headroom.
    else if (kind === 'close' && /^(harold|lillian|fiona)$/.test(a.char)) x.zoom = 1.1 * t;
    else if (g.aspect >= 1 && TIGHT[kind]) x.zoom = TIGHT[kind] * t;
  }
  if (kind === 'two') {
    const b = o.from && g.actor(o.from);
    if (b && g.aspect < 1 && leanSignOf() < 0 && flatDist(a.pos, b.pos) < 8) {
      // Tall screens need a steeper lean than the shared director allows this way round, so swap the pair.
      sideFor(g, a, b, o.side ?? 1);
      const r = g.cam.frame(b, 'two', { ...x, from: a, side: 1, angle: 0.3, drop: x.drop ?? a.height * 0.35 });
      if (g.cam.shotState) g.cam.shotState.subject = a;
      return r;
    }
    x.angle = lean(g, x.angle ?? 0.45);
  }
  return g.cam.frame(a, kind, x);
}

// ---------------------------------------------------------------- composition
const FEEL = {};
for (const m of 'sad tender pleading desperate grieving whisper afraid pained weary anxious embarrassed'.split(' ')) FEEL[m] = 'near';
for (const m of 'grandiose triumphant commanding furious menacing determined shouting'.split(' ')) FEEL[m] = 'big';
// Longer lenses and closer framing than the shared defaults, and how far off centre a face sits (share of half the frame width).
const TIGHT = { close: 0.95, medium: 0.86, ots: 0.95, two: 0.88, low: 0.9, high: 0.92, full: 0.92 };
const LONG = { close: 26, medium: 30, low: 34, high: 34, full: 34, two: 34 };
const LEAD = { ecu: 0.12, close: 0.24, medium: 0.3, low: 0.26, high: 0.24, full: 0.3, wide: 0.3 };

// Runs a framing call and lets `edit` adjust the shot it asks for.
function edited(g, run, edit) {
  const shot = g.cam.shot;
  g.cam.shot = function (o) { return shot.call(this, edit(o) || o); };
  try { return run(); } finally { delete g.cam.shot; }
}

// Moves the aim sideways so the subject sits `k` of the half width off centre (k > 0 puts the subject right of centre).
function shift(g, o, k) {
  const d = dist(o.pos, o.look), half = d * Math.tan((o.fov * Math.PI) / 360) * g.aspect, r = rightward(yawTo(o.pos, o.look));
  const look = [o.look[0] - r[0] * k * half, o.look[1], o.look[2] - r[2] * k * half];
  return { ...o, look };
}

function compose(g, subject, kind, o) {
  const a = g.actor(subject), plain = g.cam.plainFrame || ((s, k, x) => g.cam.frame(s, k, x));
  if (!a || g.aspect < 1.2 || o.plain || o.track || a.data.frame || a.frameScale) return plain(subject, kind, o);
  let b = o.from ? g.actor(o.from) : null; if (b === a || b?.gone || (b && !b.visible)) b = null;
  const x = { ...o }; if (!x.fov && LONG[kind]) x.fov = LONG[kind];
  if (kind === 'ots' && b) {
    const r = shoulder(g, a, b, o); if (r) return r;
    kind = 'medium'; x.fov = o.fov || LONG.medium; if (x.zoom === TIGHT.ots || x.zoom === undefined) x.zoom = TIGHT.medium;
  }
  if (kind === 'two' || isDown(a) || !(kind in LEAD)) return plain(subject, kind, x);
  return edited(g, () => plain(subject, kind, x), s => {
    let k = o.lead;
    if (k === undefined) {
      // Leave room on the side the face looks toward.
      const r = rightward(yawTo(s.pos, s.look));
      let f = forward(heading(a));
      if (b) { const t = [b.pos[0] - a.pos[0], 0, b.pos[2] - a.pos[2]], l = Math.hypot(t[0], t[2]) || 1; f = [f[0] * 0.5 + t[0] / l * 0.5, 0, f[2] * 0.5 + t[2] / l * 0.5]; }
      const across = f[0] * r[0] + f[2] * r[2];
      k = -Math.sign(across) * LEAD[kind] * clamp(Math.abs(across) / 0.35, 0.35, 1);
    }
    return k ? shift(g, s, k) : s;
  });
}

// Over the listener's shoulder, tolerating closer pairs and unequal heights.
function shoulder(g, a, b, o) {
  const A = build(a), B = build(b), e = eyes(a, A), f = eyes(b, B), gap = flatDist(e, f);
  if (gap < 0.9 || gap > 7 || Math.abs(e[1] - f[1]) > 1.5 || isDown(a) || isDown(b) || a.mount || b.mount || A.custom || B.custom || B.quad) return null;
  if (Math.abs(angle(yawTo(a.pos, b.pos) - heading(a))) > 1.2) return null;
  const side = sideFor(g, a, b, o.side ?? 1), axis = yawTo(f, e);
  const size = Math.max(A.face * 2.3, a.height * 0.4) * (o.zoom ?? 1);
  const anchor = B.quad ? mix(b.pos, f, 0.4) : [f[0], f[1], f[2]];
  let best = null;
  const far = clamp(size * 1.6 - gap, 0.8, 2.4);
  for (const [s, pen] of [[side, 0], [-side, 1.5]]) for (const bk of [1, 1.4]) for (const out of [1, 1.4, 1.9, 2.5]) {
    const back = (far + B.half + (B.quad ? B.len * 0.6 : 0)) * bk;
    const lift = clamp((e[1] - f[1]) * 0.55, -0.5, 0.7);
    const pos = offset([anchor[0], f[1], anchor[2]], axis, s * (B.half + 0.22) * out, 0.06 + lift, -back);
    const gr = g.world.ground(pos[0], pos[1], pos[2], 0.3); if (gr && pos[1] < gr.y + 0.3) pos[1] = gr.y + 0.3;
    const L = dist(e, pos);
    if (room(g, e, pos, 0.2) < L - 0.01) continue;
    let fov = (2 * Math.atan(size / 2 / L) * 180) / Math.PI;
    if (fov > 52) continue; fov = Math.max(fov, 20);
    const look0 = [e[0], e[1] - size * 0.17, e[2]];
    // Which side of frame the listener is on; the speaker goes to the other.
    const r = rightward(yawTo(pos, look0)), sgn = Math.sign((f[0] - e[0]) * r[0] + (f[2] - e[2]) * r[2]) || 1;
    const sh = shift(g, { pos, look: look0, fov }, -sgn * 0.28);
    // Keep the sight line clear of the listener and of bystanders.
    const clearOf = (p, rad, y1) => { const dx = e[0] - pos[0], dz = e[2] - pos[2], t = clamp(((p[0] - pos[0]) * dx + (p[2] - pos[2]) * dz) / (dx * dx + dz * dz || 1)); if (t > 0.92) return 9; const y = pos[1] + (e[1] - pos[1]) * t; return y > y1 ? 9 : Math.hypot(p[0] - pos[0] - dx * t, p[2] - pos[2] - dz * t) - rad; };
    const bodyR = q => (q.rig === 'quad' ? q.height * 0.28 : q.height * (q.char === 'shrek' && !q.look.startsWith('human') ? 0.24 : 0.17));
    const pts = q => (q.rig === 'quad' ? [q.pos, q.at(0, 0, q.height * 0.4), q.at(0, 0, -q.height * 0.35)] : [q.pos]);
    let blocked = false;
    for (const q of g.actors.values()) {
      if (q === a || !q.visible || q.gone) continue;
      if (pts(q).some(p => clearOf(p, Math.max(bodyR(q), build(q).half) + 0.1, q.eye[1] + q.height * 0.12) < 0)) { blocked = true; break; }
    }
    if (blocked) continue;
    // The listener's head should overlap the edge of frame.
    const half = Math.atan(Math.tan((fov * Math.PI) / 360) * g.aspect), df = Math.max(0.3, flatDist(pos, f));
    const edge = (Math.abs(angle(yawTo(pos, f) - yawTo(pos, sh.look))) - Math.atan((B.face * 0.5) / df)) / half;
    if (edge > 1.0 || edge < 0.25) continue;
    const cost = pen + Math.abs(edge - 0.7) + (bk - 1) * 0.2 + (out - 1) * 0.1;
    if (!best || cost < best.cost) best = { cost, ...sh };
  }
  if (!best) return null;
  const push = o.push ?? (o.dur ? 0.06 : 0);
  const r = g.cam.shot({ pos: best.pos, look: best.look, fov: best.fov, dur: o.dur, blend: o.blend, blur: o.blur ?? 0.6, to: push ? { pos: mix(best.pos, best.look, push * 0.6) } : undefined, subject: a, light: o.light, ease: 'linear' });
  const s = g.cam.shotState; s.kind = 'ots';
  s.faces = o.fit === false ? null : fitting([a], 'ots');
  if (o.drift !== false) s.drift = { a, anchor: () => a.pos, a0: [...a.pos], cur: [0, 0, 0], max: 6, A: { pos: [...s.A.pos], look: [...s.A.look] }, B: { pos: [...s.B.pos], look: [...s.B.look] } };
  return r;
}

// Two-shot leaning `angle` radians toward a's face.
export function duo(g, a, b, o = {}) {
  if (g.aspect < 1 && leanSignOf() < 0) {
    const side = o.side ?? sideFor(g, a, b);
    const r = twoShot(g, b, a, { ...o, side: -side, angle: (o.angle ?? 0.25) - 0.4, drop: o.drop ?? a.height * 0.35 });
    if (g.cam.shotState) g.cam.shotState.subject = a;
    return r;
  }
  const x = g.aspect >= 1.2 && !o.dist ? { zoom: TIGHT.two, fov: LONG.two, ...o } : o;
  return twoShot(g, a, b, { ...x, angle: lean(g, o.angle ?? 0.4) });
}

// core/director.js adds its own lean and may apply it the other way round, so measure it once.
let leanSign = 0;
const lean = (g, want) => leanSignOf() * want - (g.aspect < 1 ? 0.6 : 0.2);
function leanSignOf() {
  if (!leanSign) {
    const open = { aspect: 1.7, actors: new Map(), cam: {}, world: { ray: () => null, near: () => [], ground: () => null } };
    const body = z => ({ char: 'servant', look: '', rig: 'biped', height: 1.8, pos: [0, 0, z], yaw: z ? Math.PI : 0, pose: 'idle', data: {}, facing: null, g: open });
    leanSign = pair(open, body(0), body(2), { side: 1, angle: 0.5 }, []).pos[2] < 1 ? -1 : 1;
  }
  return leanSign;
}

// The side of the pair the camera keeps to, chosen as core/director.js would unless `force`d.
function sideFor(g, a, b, s = 1, force = false) {
  const key = [a.uid, b.uid].sort().join(':'); let D = g.cam.director;
  if (!D || D.key !== key || D.gen !== g.gen) {
    if (s === 1 && !force) { const rel = angle(yawTo(mix(a.pos, b.pos, 0.5), g.cam.pos) - yawTo(a.pos, b.pos)); if (Math.abs(rel) > 0.05 && Math.abs(rel) < 3.09 && dist(g.cam.pos, a.pos) < 15) s = Math.sign(rel); }
    D = g.cam.director = { key, gen: g.gen, first: a.uid, s, asked: 1 };
  }
  return D.first === a.uid ? D.s : -D.s;
}

const free = a => !(a.mount || a.trip || a.mode === 'fixed' || isDown(a) || isSeated(a) || a.move?.hold || a.data.still);
// Standing close together, both speakers open up toward the camera side so neither hides the other's face.
function cheat(g, a, b, side) {
  if (b.mount?.on === a || a.mount?.on === b || isDown(a) || isDown(b)) return;
  const gap = flatDist(a.pos, b.pos), A = build(a), B = build(b), roomy = 2.2 + (A.len || 0) + (B.len || 0) + A.half + B.half;
  const k = clamp(1.6 - gap / roomy, 0, 1); if (k <= 0.05) return;
  const axis = yawTo(a.pos, b.pos), D = g.cam.director, key = [a.uid, b.uid].sort().join(':');
  let s;
  if (D && D.key === key && D.gen === g.gen) s = D.first === a.uid ? D.s : -D.s;
  else if (side !== undefined && side !== 1) s = side;
  else { const rel = angle(yawTo(mix(a.pos, b.pos, 0.5), g.cam.pos) - axis); s = Math.abs(rel) > 0.05 && Math.abs(rel) < 3.09 && dist(g.cam.pos, a.pos) < 15 ? Math.sign(rel) : 1; }
  const open = (who, to, sign, W) => {
    if (!free(who) || Math.abs(angle(heading(who) - to)) > 0.9) return;
    who.turn(to + sign * k * (W.quad ? 0.6 : 0.4), true);
  };
  open(a, axis, s, A); open(b, axis + Math.PI, -s, B);
}

function listener(g, a) {
  if (a.gaze?.eye && !a.gaze.gone) return a.gaze;
  if (a.facing?.eye) return a.facing;
  let best = null, bd = 5;
  for (const o of g.actors.values()) {
    if (o === a || !o.visible || o.gone || o.leader || o.height < 0.5 || /^(w|s|fan)\d/.test(o.id)) continue;
    const d = flatDist(o.pos, a.pos); if (d < bd) { bd = d; best = o; }
  }
  return best;
}

// Turn a standing speaker toward the one they address.
function square(a, b, force) {
  if (!free(a)) return;
  if (b.mount?.on === a) return;
  const d = angle(yawTo(a.pos, b.pos) - heading(a));
  if (force) a.turn(b);
  else if (Math.abs(d) > 0.7) a.turn(heading(a) + d * 0.85, true);
}
