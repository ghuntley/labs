// Conversation coverage for act 2. Framing itself lives in core/director.js.
import { dist, flatDist, yawTo, angle, mix, clamp } from '../../../core/math.js';
import { heading, isDown, isSeated, build, pair, twoShot } from '../../../core/director.js';
export * from '../../../core/director.js';

// Takes over framing and conversation coverage for this game.
export function direct(g) {
  if (g.cam.directed) return;
  g.cam.directed = true;
  const talk = g.talk.bind(g), choose = g.choose.bind(g);

  g.talk = async (ids, o = {}) => {
    if (!(o.cam ?? g.cine)) return talk(ids, o);
    if (typeof ids === 'string') ids = g.group(ids);
    const cast = [...new Set(ids.filter(i => typeof i === 'string').map(i => g.speaker(g.lineDef(i))).filter(Boolean))];
    const shots = o.shots || ['medium', 'ots', 'close', 'two', 'ots', 'close'];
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
          if (feel === 'near' && (k === 'medium' || k === 'two') && n > 0) k = 'close';
          else if (feel === 'big' && (k === 'medium' || k === 'ots') && power >= 0.7) k = 'low';
        }
        if ((k === 'ots' || k === 'two') && (!b || dist(a.pos, b.pos) > 6)) k = 'medium';
        // The same speaker carrying on in the same framing holds the shot.
        if (!(held && held.a === a && held.k === k && g.cam.shotState === held.s)) {
          if (o.keep && b) sideFor(g, a, b, o.side ?? 1, true);
          cover(g, a, k, { from: b, side: o.keep ? 1 : o.side ?? 1, dur: g.lineDur(l) + 0.5, push: feel === 'near' ? 0.1 : power >= 0.8 ? 0.08 : 0.05, tight: feel === 'near' || power >= 0.8, light: o.light ?? (power >= 0.8 ? SHOTLIGHT[feel] : undefined) });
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
    else if (x.tight && kind === 'close' && g.aspect >= 1) x.zoom = 0.95;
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
    x.angle = lean(g, x.angle ?? 0.4);
  }
  return g.cam.frame(a, kind, x);
}

const FEEL = {};
for (const m of 'sad tender pleading desperate grieving whisper afraid pained weary anxious embarrassed'.split(' ')) FEEL[m] = 'near';
for (const m of 'grandiose triumphant commanding furious menacing determined shouting'.split(' ')) FEEL[m] = 'big';
// Per-shot lighting (see gfx) for the strongest beats.
const SHOTLIGHT = { near: 'soft', big: 'drama' };

// Two-shot leaning `angle` radians toward a's face.
export function duo(g, a, b, o = {}) {
  if (g.aspect < 1 && leanSignOf() < 0) {
    const side = o.side ?? sideFor(g, a, b);
    const r = twoShot(g, b, a, { ...o, side: -side, angle: (o.angle ?? 0.25) - 0.4, drop: o.drop ?? a.height * 0.35 });
    if (g.cam.shotState) g.cam.shotState.subject = a;
    return r;
  }
  return twoShot(g, a, b, { ...o, angle: lean(g, o.angle ?? 0.35) });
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
