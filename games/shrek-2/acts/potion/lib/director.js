// Conversation coverage for act 2. Framing itself lives in core/director.js.
import { dist, flatDist, yawTo, angle, mix, clamp } from '../../../core/math.js';
import { heading, isDown, isSeated, build } from '../../../core/director.js';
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
    for (const id of ids) {
      if (typeof id === 'function') { held = null; await id(g); continue; }
      if (typeof id === 'number') { await g.wait(id); continue; }
      const l = g.lineDef(id), a = g.speaker(l);
      let b = (l.to && g.actor(l.to)) || (prev && prev !== a && !prev.gone ? prev : cast.find(c => c !== a)) || (a !== g.player ? g.player : null);
      if (a && !b) b = listener(g, a);
      if (b && a && (b === a || flatDist(a.pos, b.pos) > 12)) b = null;
      if (a && b && o.look !== false) {
        a.lookAt(b); b.lookAt(a);
        if (o.turn !== false) { square(a, b, o.turn); square(b, a, o.turn); if (o.cheat !== false) cheat(g, a, b, o.side); }
      }
      if (a && a.visible) {
        let k = l.shot || shots[n % shots.length];
        if ((k === 'ots' || k === 'two') && (!b || dist(a.pos, b.pos) > 6)) k = 'medium';
        // The same speaker carrying on in the same framing holds the shot.
        if (!(held && held.a === a && held.k === k && g.cam.shotState === held.s)) {
          cover(g, a, k, { from: b, side: o.side ?? 1, dur: g.lineDur(l) + 0.5, push: 0.05 });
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
    if (B.quad && (kind === 'close' || kind === 'ots')) x.zoom = 1.15;
    else if (a.char === 'shrek' && !a.look.startsWith('human') && kind === 'close') x.zoom = 1.2;
  }
  if (kind === 'two' && x.angle === undefined) x.angle = 0.45;
  return g.cam.frame(a, kind, x);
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
