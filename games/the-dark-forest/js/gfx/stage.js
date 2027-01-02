// Where the cast stands, whom they watch, and how conversations are filmed.
// Methods mixed into View.
import { V3 } from './props.js';
import { faceOf, onRadio } from '../cast.js';
import { trackOf } from './face.js';
import { duration } from '../voice.js';
import { clamp, dampA, wrap, dist2 } from '../util.js';

const at = (o, dy = 0) => V3(o.x, o.y + dy, o.z);
const POSE = { look: 'tend', point: 'cast', work: 'work', pickup: 'pickup' };
const CLOSE = new Set(['hush', 'sad', 'wistful', 'fear', 'dread', 'tender', 'whisper', 'grief']);
const tracks = new WeakMap();

export const STAGE = {
  // Seconds into the line being spoken.
  lineAt(g) { return this.clock >= 0 && g.choice ? this.clock : g.lineT; },
  // A question is spoken once, then waits.
  asking(g) { const l = g.choice.l; return !g.choice.tried.size && this.lineAt(g) < (duration(l.c + 1, l.v) || 0); },
  trackOf(l) { if (!l) return null; if (!tracks.has(l)) tracks.set(l, trackOf(l)); return tracks.get(l); },
  listener(a) {
    const m = this.g.m; if (a !== m.hero && m.hero) return m.hero;
    if (this.lastOther && this.lastOther !== a && !this.lastOther.hidden) return this.lastOther;
    return m.cast.find(c => c !== a && !c.hidden) || null;
  },
  placeCast(dt, line, spk, talking) {
    const g = this.g, m = g.m, p = m.p, L = this.L;
    for (const [a, f] of this.figs) {
      if (a.hidden || this.dark > 0.9) { f.root.visible = false; if (f.blob) f.blob.visible = false; continue; }
      f.root.visible = true;
      const say = spk === a && (!g.choice || this.asking(g));
      const s = { speed: a.speed, pose: a.pose, seat: a.seat, talk: say, mouth: say && this.mouth !== null ? this.mouth : undefined, face: spk === a ? faceOf(line.m) : '',
        actor: a, view: this, mood: line?.m || '', heard: line, at: this.lineAt(g), listen: !!spk && spk !== a, talking };
      if (spk === a) { s.line = line; s.track = this.trackOf(line); s.gesture = s.track?.gesture || ''; }
      let yaw = a.yaw, y = a.y;
      if (a === m.hero) {
        if (m.working) s.pose = POSE[m.working] || 'work';
        if (g.mode === 'forest' && !m.working && p.speed < 0.3) s.pose = 'crouch';
        if (g.mode === 'rig' && g.phase === 'play') { if (g.o.look === 'ice') s.pose = 'haul'; else if (g.o.look === 'cradle' && L.id === 'graveyard') { s.pose = 'kneel'; s.face = 'frown'; } }
        if (m.gaze) s.lookUp = clamp(Math.atan2(m.gaze.y - a.y - 1.6, dist2(m.gaze, a)), -0.3, 0.5);
      }
      const look = spk === a ? this.listener(a) : spk || (a !== m.hero ? m.hero : null);
      s.target = look && look !== a ? look : null;
      if (look && look !== a && dist2(look, a) < 12 && !m.gaze) { s.look = wrap(Math.atan2(look.x - a.x, look.z - a.z) - a.yaw); s.lookUp = Math.atan2((look.y + look.h) - (a.y + a.h), Math.max(1, dist2(look, a))) * 0.7; }
      else if (!look && L.voice && a === m.hero) s.look = wrap(Math.atan2(L.voice.x - a.x, L.voice.z - a.z) - a.yaw);
      f.aura = f.o.glow || (a === m.hero && g.boost > 0 ? 0.25 : 0);
      if (talking && this.shot?.subj === a && this.shot.other && (a.pose === 'idle' || a.pose === 'float')) {
        const o = this.shot.other, c = this.shot.pos, to = Math.atan2(o.x - a.x, o.z - a.z), tc = Math.atan2(c.x - a.x, c.z - a.z);
        f.cheat = dampA(f.cheat ?? a.yaw, to + wrap(tc - to) * 0.45, 8, dt || 1); yaw = f.cheat; s.look = 0;
      } else f.cheat = undefined;
      if (a.pose === 'float') y += 0.3;
      if (s.pose === 'haul') y -= 1.05 - (m.done || 0) * 0.3;
      f.root.position.set(a.x, y, a.z); f.root.rotation.y = yaw;
      f.update(dt, s);
      if (a !== m.hero && !talking && !this.cine && g.mode !== 'rig' && this.blocks(a)) f.root.visible = false;
      if (!L.float) {
        if (!f.blob) f.blob = this.blob();
        f.blob.position.set(a.x, a.y + 0.03, a.z); f.blob.visible = f.root.visible && a.pose !== 'sit' && a.pose !== 'lie';
      }
    }
  },
  blocks(a) {
    const c = this.R.cam.position, p = this.g.m.p;
    if (this.g.mode !== 'walk') return Math.hypot(a.x - c.x, a.y + 1.4 - c.y, a.z - c.z) < 0.7;
    if (Math.hypot(a.x - c.x, a.z - c.z) < 1) return true;
    const vx = p.x - c.x, vz = p.z - c.z, l2 = vx * vx + vz * vz; if (l2 < 1) return false;
    const u = ((a.x - c.x) * vx + (a.z - c.z) * vz) / l2; if (u <= 0 || u > 0.85) return false;
    return Math.hypot(c.x + vx * u - a.x, c.z + vz * u - a.z) < 0.45;
  },
  eyeOf(a) {
    const h = this.figs.get(a)?.eyeH || a.h * 0.92;
    const e = at(a, a.pose === 'sit' ? (a.seat ?? 0.46) + h * 0.45 : a.pose === 'lie' ? (a.seat || 0) + 0.2 : a.pose === 'kneel' || a.pose === 'crouch' ? h * 0.68 : a.pose === 'float' ? h + 0.3 : h);
    const k = a.pose === 'lie' ? -0.35 : a.pose === 'sit' ? 0.12 : 0;
    e.x += Math.sin(a.yaw) * h * k; e.z += Math.cos(a.yaw) * h * k; return e;
  },
  near(r = 14) { const p = this.g.m.hero || this.g.m.p; return [...this.figs.keys()].filter(a => !a.hidden && dist2(a, p) < r); },
  crowdPenalty(eye, q, cast, skip, w) {
    let sc = 0;
    for (const o of cast) {
      if (o === skip) continue;
      const vx = q.x - eye.x, vz = q.z - eye.z, l2 = vx * vx + vz * vz || 1, u = clamp(((o.x - eye.x) * vx + (o.z - eye.z) * vz) / l2, 0, 1.2);
      const gap = Math.hypot(eye.x + vx * u - o.x, eye.z + vz * u - o.z) - 0.3; if (gap < 0.35) sc -= (0.35 - gap) * w;
    }
    return sc;
  },
  talkShot() {
    const g = this.g, m = g.m, L = this.L, line = this.line, prev = this.shot;
    if (!line) return prev || (this.shot = this.wide(0));
    if (prev?.key === line) return prev;
    const i = this.seen++, cast = this.near(), subj = onRadio(g.beat, line) && !this.actorFor(line)?.ghost ? null : this.actorFor(line);
    if (prev && prev.subj === subj && prev.t < 9 && prev.key && (subj || i % 3) && !(this.heating && !prev.hot)) { prev.key = line; return prev; }
    let other = subj ? this.listener(subj) : null;
    if (other && (other.hidden || dist2(other, subj) > 14)) other = null;
    const tall = this.w < this.h; let shot;
    if (subj && cast.includes(subj) && (i % 5 !== 4 || !other) && !(i === 0 && !L.indoor && g.mode === 'talk')) {
      const eye = this.eyeOf(subj), face = other ? Math.atan2(other.x - subj.x, other.z - subj.z) : L.voice ? Math.atan2(L.voice.x - subj.x, L.voice.z - subj.z) : subj.yaw;
      const base = subj.pose === 'idle' || subj.pose === 'float' ? face : subj.yaw + clamp(wrap(face - subj.yaw), -0.6, 0.6);
      const side = this.side * (subj === m.hero ? 1 : -1), dist = (CLOSE.has(line.m) ? 1.7 : 2.3) * (tall ? 1.35 : 1) * (subj.h < 1.5 ? 0.85 : 1) * (L.float ? 1.2 : 1);
      let best = -1e9, pos;
      for (const off of [0.45, -0.45, 0.8, -0.8, 0.2, -0.2, 1.2, -1.2]) for (const s of [1, 0.7]) {
        const a = base + off * side, want = eye.clone().add(V3(Math.sin(a) * dist * s, subj.pose === 'lie' ? 1.1 : 0.05, Math.cos(a) * dist * s)), q = this.clampCam(eye, want.clone());
        let sc = -Math.abs(Math.abs(off) - 0.45) * 2 - (off < 0 ? 0.5 : 0) - (s < 1 ? 0.8 : 0) - want.distanceTo(q) * 5 + this.crowdPenalty(eye, q, cast, subj, 8);
        if (!L.float && L.blocked(q.x, q.z, 0.1)) sc -= 1.5;
        for (const b of L.balls || []) { const c = at(b), seg = q.clone().sub(eye), u = clamp(c.clone().sub(eye).dot(seg) / (seg.lengthSq() || 1), 0, 1); if (eye.clone().addScaledVector(seg, u).distanceTo(c) < b.r + 0.4) sc -= 10; }
        if (sc > best) { best = sc; pos = q; }
      }
      const look = eye.clone(); look.y -= 0.13 * subj.h * (tall ? 1.8 : 1);
      shot = { pos, look, fov: 36, subj, other, focus: pos.distanceTo(eye) };
    } else if (!subj && L.voice && line.w) {
      const h = m.hero, v = at(L.voice), d = v.clone().sub(at(h, 1.6)).setY(0).normalize();
      shot = { pos: at(h, 1.8).addScaledVector(d, -1.6).add(V3(d.z * 0.9, 0, -d.x * 0.9)), look: v, fov: 40, subj: null, focus: 4 };
    } else if (!subj && this.mirrors.drop && (i % 2 || this.heating)) {
      const v = this.mirrors.drop.position.clone(); shot = { pos: v.clone().add(V3(i % 4 === 1 ? 1.5 : -2.2, 0.9, 4.2)), look: v, fov: 50, subj: null, focus: 4.5 };
    } else shot = this.wide(i);
    Object.assign(shot, { key: line, t: 0, hot: !!this.heating }); this.shot = shot; this.snap = true;
    return shot;
  },
  wide(i) {
    const g = this.g, L = this.L, tall = this.w < this.h, cast = this.near(10), c = V3();
    for (const a of cast) c.add(at(a)); if (cast.length) c.multiplyScalar(1 / cast.length); else c.copy(at(g.m.p));
    let r = 1.2; for (const a of cast) r = Math.max(r, Math.hypot(a.x - c.x, a.z - c.z) + 0.3);
    if (L.focus && !L.indoor && i % 2 === 0 && g.mode === 'talk') {
      const f = at(L.focus), dir = f.clone().sub(c).setY(0).normalize();
      const pos = c.clone().addScaledVector(dir, -(r + 3.5)).add(V3(dir.z * 1.2, 1.5, -dir.x * 1.2));
      const look = c.clone().addScaledVector(dir, 30); look.y = c.y + clamp((f.y - c.y) / Math.max(30, dist2(f, c)) * 30, 2, 14) * 0.6;
      return { pos: this.clampCam(c.clone().setY(c.y + 1.5), pos), look, fov: 55, subj: null, t: 0, focus: r + 3.5 };
    }
    if (L.wide && i % 2 === 0) return { pos: V3(...L.wide), look: c.clone().setY(c.y + (tall ? 0.8 : 1.1)), fov: 50, subj: null, t: 0 };
    const small = L.indoor && (L.ceil < 4 || L.float), dist = clamp(r * (tall ? 2.8 : 2.1) + 2.2, 3, small ? 5.5 : 14), anchor = c.clone().setY(c.y + 1.3);
    let best = -1e9, pos; const a0 = (L.seed % 7) + i * 1.9;
    for (let j = 0; j < 12; j++) {
      const a = a0 + j * 0.52, want = c.clone().add(V3(Math.sin(a) * dist, 1.6 + (i % 2) * 0.5 + r * 0.15, Math.cos(a) * dist)), q = this.clampCam(anchor, want.clone());
      let sc = -want.distanceTo(q) * 3 - j * 0.05 - Math.max(0, 2.2 - q.distanceTo(anchor)) * 6;
      if (!L.float && L.blocked(q.x, q.z, 0.4)) sc -= 3;
      for (const o of cast) sc += Math.cos(wrap(o.yaw - a)) * 0.4;
      if (cast.length > 1) { const xs = cast.map(o => (o.x - c.x) * Math.cos(a) - (o.z - c.z) * Math.sin(a)); sc += (Math.max(...xs) - Math.min(...xs)) * 0.5; }
      if (L.focus && L.indoor) sc += Math.cos(wrap(Math.atan2(c.x - L.focus.x, c.z - L.focus.z) - a)) * 1.5;
      if (sc > best) { best = sc; pos = q; }
    }
    return { pos, look: c.clone().setY(c.y + (tall ? 0.8 : 1.1)), fov: 48, subj: null, t: 0 };
  },
  // The camera while people talk.
  talkCam(dt, tall) {
    const s = this.talkShot(); s.t += dt;
    return { pos: s.pos.clone().lerp(s.look, Math.min(0.1, s.t * 0.01) * this.opts.motion), look: s.look, fov: s.fov * (tall ? 1.3 : 1), k: 6, dof: s.subj ? 0.6 : 0.2, focus: s.focus || s.pos.distanceTo(s.look) };
  },
};
