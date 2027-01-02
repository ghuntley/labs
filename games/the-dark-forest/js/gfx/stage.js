// Where the cast stands, whom they watch, and how conversations are filmed.
// Methods mixed into View. Shot choice and framing live in js/areas/motion/camera.js.
import * as THREE from './three.js';
import { V3 } from './props.js';
import { faceOf, onRadio } from '../cast.js';
import { trackOf } from './face.js';
import { duration } from '../voice.js';
import { clamp, damp, wrap, dist2 } from '../util.js';
import { Director, choose, single, over, two, moveFor, moved, CAM } from '../areas/motion/camera.js';
import { Space, fill } from '../areas/motion/space.js';
import { familyOf } from '../areas/motion/acting.js';

const at = (o, dy = 0) => V3(o.x, o.y + dy, o.z);
const POSE = { look: 'look', point: 'point', work: 'work', pickup: 'pickup' };
const TASK = { laptop: 'bench', fire: 'inspect' };
const tracks = new WeakMap();
const yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const turns = a => a.pose === 'idle' || a.pose === 'float';
const lineDur = (g, l) => (l && l.c !== undefined && duration(l.c + 1, l.v)) || Math.max(1.5, ((l?.t || l?.q || '').length) * 0.06);
const _p = V3(), _l = V3();

// Per-figure staging state.
const mark = (f, a) => f.stg ||= { yaw: a.yaw, goal: a.yaw, v: 0, eye: null, wait: 0, watch: null };

export const STAGE = {
  // Seconds into the line being spoken.
  lineAt(g) { return this.clock >= 0 && g.choice ? this.clock : g.lineT; },
  // A question is spoken once, then waits.
  asking(g) { const l = g.choice.l; return !g.choice.tried.size && this.lineAt(g) < (duration(l.c + 1, l.v) || 0); },
  trackOf(l) { if (!l) return null; if (!tracks.has(l)) tracks.set(l, trackOf(l)); return tracks.get(l); },
  listener(a) {
    const m = this.g.m; if (a !== m.hero && m.hero) return m.hero;
    if (this.lastOther && this.lastOther !== a && !this.lastOther.hidden) return this.lastOther;
    // before anyone else has spoken, the next to speak
    const next = this.nextSpeaker?.(a); if (next) return next;
    return m.cast.find(c => c !== a && !c.hidden) || null;
  },
  nextSpeaker(a) {
    for (const q of (this.g.queue || []).slice(0, 8)) { const o = q.l?.w && !onRadio(this.g.beat, q.l) && this.actorFor(q.l); if (o && o !== a) return o; }
    return null;
  },
  director() { if (!this.dir || this.dir.g !== this.g) { this.dir = new Director((this.L.seed || 1) + (this.g.beat.i || 0) * 31); this.dir.g = this.g; } return this.dir; },

  placeCast(dt, line, spk, talking) {
    const g = this.g, m = g.m, p = m.p, L = this.L;
    // decide the cut before posing, so that bodies are already turned for it
    let cut = false;
    if (talking && this.figs.size && !this.cine) { const was = this.shot; this.talkShot(); cut = this.shot !== was; }
    const dur = line ? lineDur(g, line) : 0, now = this.lineAt(g);
    for (const [a, f] of this.figs) {
      if (a.hidden || this.dark > 0.9) { f.root.visible = false; if (f.blob) f.blob.visible = false; continue; }
      f.root.visible = true;
      const S = mark(f, a);
      const say = spk === a && (!g.choice || this.asking(g)) && !(g.voiced && !g.choice && now > dur + 0.15);
      const s = { speed: a.speed, pose: a.pose, seat: a.seat, talk: say, mouth: say && this.mouth !== null ? this.mouth : undefined, face: spk === a ? faceOf(line.m) : '',
        actor: a, view: this, mood: line?.m || '', heard: line, at: now, listen: !!spk && spk !== a, talking, dur };
      if (spk === a) { s.line = line; s.track = this.trackOf(line); s.gesture = s.track?.gesture || ''; }
      let y = a.y, gazeAt = null;
      if (a === m.hero) {
        if (m.working) { s.pose = TASK[m.near?.id] || POSE[m.working] || m.working; if (m.near?.a?.gaze) gazeAt = V3(...m.near.a.gaze); else if (m.near && s.pose !== 'work' && s.pose !== 'pickup') gazeAt = at(m.near); }
        if (g.mode === 'forest' && !m.working && p.speed < 0.3) s.pose = 'crouch';
        if (g.mode === 'forest' && m.working) s.pose = m.working === 'point' ? 'crouch_point' : 'crouch';
        if (g.mode === 'rig' && g.phase === 'play') { if (g.o.look === 'ice') s.pose = 'haul'; else if (g.o.look === 'cradle' && L.id === 'graveyard') { s.pose = 'kneel'; s.face = 'frown'; } }
        if (m.gaze) gazeAt = at(m.gaze);
      }
      let look = spk === a ? this.listener(a) : spk || (a !== m.hero ? m.hero : talking ? this.listener(a) : null);
      if (look && (look === a || look.hidden || dist2(look, a) > 14)) look = null;
      // listeners take a moment to find a new speaker
      if (look !== S.watch) { if (!S.seen || cut || spk === a) { S.watch = look; S.wait = 0; } else if ((S.wait += dt) > 0.15 + (a.slot || 0) * 0.12) { S.watch = look; S.wait = 0; } }
      look = S.watch && !S.watch.hidden ? S.watch : null;
      s.target = look;
      const voice = !look && L.voice && (a === m.hero || talking) ? L.voice : null;

      // ---- facing
      const focus = gazeAt || look || voice;
      if (!turns(a) || a.speed > 0.4) { S.yaw = S.goal = a.yaw; S.v = 0; S.held = false; }
      else {
        const engaged = focus && (talking || spk || g.mode === 'talk' || g.mode === 'rig') && dist2(focus, a) < 12;
        if (engaged && !gazeAt) {
          const to = yawTo(a, focus), off = wrap(to - S.goal);
          // keep some of the placed angle unless it turns the back on the other
          const home = Math.abs(wrap(to - a.yaw));
          const att = look && talking ? this.attention(a, look) : null;
          const want = att ? a.yaw + wrap(to - a.yaw) * 0.35 : g.mode === 'talk' && home < 0.7 && !L.float ? a.yaw + wrap(to - a.yaw) * 0.5 : to - Math.sign(wrap(a.yaw - to)) * Math.min(home, 0.18);
          if (!S.seen || cut && Math.abs(off) > 1.2) { S.yaw = S.goal = want; S.v = 0; }
          else if (Math.abs(wrap(want - S.goal)) > (spk === a || look === m.hero ? 0.45 : CAM.turnAfterRad)) S.goal = S.yaw + wrap(want - S.yaw);
          S.held = true;
        } else if (S.held && !talking && !spk) { S.goal = S.yaw + wrap(a.yaw - S.yaw); if (Math.abs(wrap(S.goal - S.yaw)) < 0.02) S.held = false; }
        else if (!S.held) {
          // the simulation snaps facing; follow it with some weight
          const d = wrap(a.yaw - S.yaw);
          if (!S.seen || cut) S.yaw = S.goal = a.yaw; else S.goal = S.yaw + d;
        }
        const d = wrap(S.goal - S.yaw), rate = S.held ? (a.pose === 'float' ? 1.6 : CAM.turnPerS) : 7;
        const want = clamp(d * rate, S.held ? -3 : -9, S.held ? 3 : 9);
        S.v = damp(S.v, want, S.held ? 10 : 20, dt); S.yaw += S.v * dt;
      }
      S.seen = true;
      const yaw = S.yaw;

      if (focus && (gazeAt || dist2(focus, a) < 14)) {
        const e = this.eyeOf(a), t = gazeAt || (voice ? at(voice) : this.eyeOf(look));
        let rel = wrap(yawTo(a, t) - yaw);
        s.lookUp = Math.atan2(t.y - e.y, Math.max(0.8, dist2(t, a))) * (gazeAt ? 1 : 0.85);
        if (gazeAt) s.lookUp = clamp(s.lookUp, -0.4, 0.6);
        if (a.pose === 'lie') rel = clamp(rel, -1.2, 1.2) * 0.7;
        // in a close shot, open the face a little toward the lens
        const sh = this.shot;
        if (talking && sh?.subj === a && sh.kind === 'single' && a.pose !== 'lie') { const c = wrap(yawTo(a, sh.pos) - yaw); rel += clamp(wrap(c - rel) * 0.25, -0.2, 0.2); }
        s.look = rel;
      }
      f.aura = f.o.glow || (a === m.hero && g.boost > 0 ? 0.25 : 0);
      f.cheat = undefined;
      if (a.pose === 'float') y += 0.3;
      if (s.pose === 'haul') y -= 1.05 - (m.done || 0) * 0.3;
      f.root.position.set(a.x, y, a.z); f.root.rotation.y = yaw;
      s.yaw = yaw;
      if (!L.float) { s.world = { x: a.x, y, z: a.z, yaw }; if (a.home?.y === undefined && (L.terrain || L.floor || L.pads)) s.ground = S.ground ||= (x, z) => L.ground(x, z); }
      if (a.pose === 'sit') { if (S.table === undefined) S.table = this.tableBefore(a); if (S.table) s.table = S.table; }
      f.update(dt, s);
      // where the eyes really are, steadied for the camera
      const an = f.mover?.a;
      if (an?.init) {
        an.body.fk(an.cur); const e = an.body.eyes(), c = Math.cos(yaw), n = Math.sin(yaw), k = f.scale;
        _p.set(a.x + (e[0] * c + e[2] * n) * k, y + e[1] * k, a.z + (-e[0] * n + e[2] * c) * k);
        if (!S.eye || cut || S.eye.distanceTo(_p) > 0.6) S.eye = _p.clone(); else S.eye.lerp(_p, 1 - Math.exp(-dt * 1.5));
      }
      if (a !== m.hero && !talking && !this.cine && g.mode !== 'rig' && this.blocks(a)) f.root.visible = false;
      if (talking && this.shot?.hide?.includes(a)) f.root.visible = false;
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
    const f = this.figs.get(a), h = f?.eyeH || a.h * 0.92;
    if (f?.stg?.eye && a.speed < 0.5) return f.stg.eye.clone();
    const e = at(a, a.pose === 'sit' ? (a.seat ?? 0.46) + h * 0.45 : a.pose === 'lie' ? (a.seat || 0) + 0.2 : a.pose === 'kneel' || a.pose === 'crouch' ? h * 0.68 : a.pose === 'float' ? h + 0.3 : h);
    const k = a.pose === 'lie' ? -0.35 : a.pose === 'sit' ? 0.02 : 0;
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

  // ---------------------------------------------------------------- the space around the cast
  spaceAt(c) {
    const L = this.L; if (L.space || !this.sc?.root) return null;
    if (this.room?.root === this.root && this.room.S.covers(c.x, c.y, c.z)) return this.room.S;
    const H = this.sc.hooks || {}, skip = new Set([H.ground, H.grass, H.water, H.clouds, H.cloudsea, H.holo, ...(H.planets || []), ...[...this.figs.values()].map(f => f.root), ...(this.crowd || []).map(e => e.f.root)]);
    const S = L.float ? new Space(c.x, c.y, c.z, 8, 6, 6, 0.2) : new Space(c.x, c.y, c.z, L.indoor ? 9 : 11, 4.5, 1.5, L.indoor ? 0.12 : 0.2);
    try { fill(S, [this.sc.root, this.root], skip, THREE); } catch (e) { console.warn('stage space', e); }
    this.room = { root: this.root, S }; return S;
  },
  // A table within reach of someone seated: { y, z } above and ahead of them.
  tableBefore(a) {
    if (a.home?.table !== undefined) return a.home.table || null;
    const S = this.spaceAt(a); if (!S) return null;
    const seat = a.seat ?? 0.46, fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
    for (let d = 0.25; d <= 0.6; d += 0.06) {
      const top = S.below(a.x + fx * d, a.y + seat + 0.75, a.z + fz * d, 0.6); if (top === null) continue;
      const h = top - a.y - seat;
      if (h > 0.18 && h < 0.42 && !S.at(a.x + fx * d, top + 0.3, a.z + fz * d)) return { y: top - a.y + S.cell * 0.3, z: d };
      return null;
    }
    return null;
  },
  camEnv(c, cast) {
    const L = this.L, S = this.spaceAt(c), R = this.R;
    const people = cast.map(a => ({ a, eye: this.eyeOf(a) }));
    for (const e of this.crowd || []) if (e.f?.root?.visible !== false && dist2(e, c) < 10) people.push({ a: e, eye: V3(e.x, (e.y ?? L.ground(e.x, e.z)) + (e.pose === 'sit' ? 1.2 : 1.6), e.z) });
    let light = null;
    if (!L.indoor && R.sunDir && R.sunBase > 0.3) light = { a: Math.atan2(R.sunDir.x, R.sunDir.z), k: 0.6 };
    return {
      aspect: (this.w || 16) / (this.h || 9), people, light,
      free: (a, b) => {
        const q = this.clampCam(a, b.clone()), full = a.distanceTo(b), h0 = dist2(a, b), h1 = dist2(a, q);
        let d = L.float ? a.distanceTo(q) : h0 > 1e-3 && h1 < h0 - 0.01 ? full * h1 / h0 : full;
        if (S) { const k = S.clear(a, b, 0.45); if (k < full) d = Math.min(d, k); }
        for (const o of L.balls || []) { const seg = b.clone().sub(a).normalize(), w = at(o).sub(a), t = w.dot(seg); if (t > 0 && t < d + o.r && w.addScaledVector(seg, -t).length() < o.r + 0.3) d = Math.min(d, Math.max(0.3, t - o.r)); }
        return d;
      },
      settle: p => { if (!L.float) { const gy = Math.max(L.ground(p.x, p.z), L.water ? L.water.y : -1e9) + 0.25; if (p.y < gy) p.y = gy; if (L.ceil) p.y = Math.min(p.y, L.ceil - 0.25); } },
      crowd: p => (S ? S.crowd(p) : 0),
    };
  },

  // ---------------------------------------------------------------- coverage
  cover(subj, other, pick, cast) {
    const L = this.L, D = this.director(), env = this.camEnv(subj, cast);
    const who = a => ({ a, eye: this.eyeOf(a), h: a.h, lie: a.pose === 'lie' });
    const S = who(subj), O = other && who(other);
    const face = pick.toVoice ? yawTo(subj, L.voice) : other ? yawTo(subj, other) : L.voice ? yawTo(subj, L.voice) : this.figs.get(subj)?.stg?.yaw ?? subj.yaw;
    const base = turns(subj) ? face : subj.pose === 'lie' ? subj.yaw + clamp(wrap(face - subj.yaw), -0.7, 0.7) * 0.6 : subj.yaw + clamp(wrap(face - subj.yaw), -0.9, 0.9);
    let side = this.side || 1;
    if (other) side = D.sideFor(subj, other, () => {
      // open on the side with more room and a better background
      const score = sg => { const a = face + sg * 1.2, m = S.eye.clone().lerp(O.eye, 0.5), q = m.clone().add(V3(Math.sin(a) * 4, 0, Math.cos(a) * 4)); let v = env.free(m, q) + (sg === this.side ? 0.3 : 0);
        if (L.focus) v += Math.cos(wrap(yawTo(L.focus, m) - a)) * 1.5; if (L.wide) v += Math.cos(wrap(Math.atan2(L.wide[0] - m.x, L.wide[2] - m.z) - a)) * 2;
        return v + this.crowdPenalty(m, q, cast.filter(c => c !== subj && c !== other), null, 2); };
      return score(1) >= score(-1) ? 1 : -1;
    });
    const fam = pick.fam, lift = fam === 'firm' || fam === 'stern' || fam === 'angry' ? -0.12 : fam === 'sad' || fam === 'fear' ? 0.08 : -0.03;
    const o = { size: pick.size, side, face: base, lift, grow: L.float ? 1.1 : 1, avoid: D.lastA, front: pick.abreast ? pick.front : undefined };
    let shot = null;
    if (O && subj.pose !== 'lie' && other.pose !== 'lie') {
      if (pick.kind === 'ots' && !pick.toVoice) shot = over(env, S, O, o);
      else if (pick.kind === 'two') shot = two(env, S, O, o);
      if (shot && shot.sc < -3.5) shot = null;
    }
    if (!shot) {
      if (subj.pose === 'lie') { o.offs = [0.3, 0.5, 0.15, 0.7]; if (o.size === 'tight') o.size = 'close'; }
      else if (!other) o.offs = [0.35, 0.55, 0.2, 0.8];
      shot = single(env, S, o);
      if (shot.sc < -5 && pick.size !== 'close') { const alt = single(env, S, { ...o, size: 'close' }); if (alt.sc > shot.sc) shot = alt; }
    }
    D.lastA = shot.a;
    // anyone standing in the lens steps out of this shot
    shot.hide = cast.filter(c => c !== subj && dist2(c, shot.pos) < 0.55);
    return Object.assign(shot, { subj, other: other || null });
  },

  // What two people watch together instead of each other.
  attention(a, b) { const L = this.L; return b && L.voice && dist2(a, L.voice) < 14 && this.voiceHeavy() ? L.voice : null; },
  voiceHeavy() {
    const D = this.director();
    if (D.voiceHeavy === undefined) { const b = this.g.beat, all = [...(b.intro || []), ...(b.outro || [])].filter(l => l.w); D.voiceHeavy = all.filter(l => !this.actorFor(l)).length > all.length * 0.3; }
    return D.voiceHeavy;
  },

  talkShot() {
    const g = this.g, m = g.m, L = this.L, line = this.line, prev = this.shot, D = this.director();
    if (!line) return prev || (this.shot = this.wide(0));
    if (prev?.key === line) return prev;
    const i = this.seen++, cast = this.near(), subj = onRadio(g.beat, line) && !this.actorFor(line)?.ghost ? null : this.actorFor(line);
    const dur = lineDur(g, line), fam = familyOf(line.m);
    if (prev?.key && !(this.heating && !prev.hot)) {
      const same = (prev.speaker ?? prev.subj) === subj;
      // stay with a speaker for a while; ride over very short interjections
      if (same && prev.t < (subj ? CAM.holdS : 9) && (subj || i % 3) && !(prev.fam !== fam && prev.t > 3 && ['angry', 'sad', 'start', 'urgent', 'hush'].includes(fam))) { prev.key = line; prev.speaker = subj; return prev; }
      if (!same && prev.kind === 'two' && prev.t < 5 && (subj === prev.other || subj === prev.subj)) { prev.key = line; prev.speaker = subj; return prev; }
      if (!same && subj && prev.subj && dur < 1.1 && prev.t < CAM.minS && !g.choice) { prev.key = line; prev.speaker = subj; return prev; }
    }
    let other = subj ? this.listener(subj) : null;
    if (other && (other.hidden || dist2(other, subj) > 14)) other = null;
    let shot;
    const hint = this.hintFor(line, subj, i);
    if (hint) shot = hint;
    else if (subj && cast.includes(subj) && !(i === 0 && !L.indoor && g.mode === 'talk')) {
      // when both attend to something else, they stand abreast
      const att = this.attention(subj, other);
      const pick = choose(D, { mood: line.m, other, dur, group: cast.length, choice: !!g.choice, abreast: !!att });
      if (att) { pick.front = yawTo(subj, att); pick.abreast = true; }
      if (pick.kind === 'wide') { shot = this.wide(i); D.note('wide', fam); }
      else {
        shot = this.cover(subj, other, pick, cast); D.note(shot.kind, fam, subj, shot.size);
        shot.move = moveFor(D, shot.kind, fam, dur);
        // on a long line, glance at the one listening
        if (other && dur > CAM.reactAfterS && shot.kind !== 'two' && !g.choice && D.count - D.reacted > 2 && cast.includes(other)) { shot.react = { at: dur * (0.55 + D.r() * 0.2), who: other }; D.reacted = D.count; }
      }
      shot.fam = fam;
    } else if (!subj && L.voice && line.w && m.hero) {
      const h = m.hero, v = at(L.voice), d = v.clone().sub(at(h, 1.6)).setY(0).normalize(), n = D.voices = (D.voices || 0) + 1;
      if (n % 2 === 0 && cast.length) {
        // the faces of those who hear it
        const a = cast[(n / 2 - 1) % cast.length], o = cast.find(c => c !== a);
        shot = this.cover(a, o || null, { kind: o && n % 4 === 0 ? 'two' : 'single', size: n % 3 ? 'mcu' : 'close', fam, abreast: true, front: yawTo(a, v), toVoice: true }, cast);
        shot.move = moveFor(D, shot.kind, fam, dur); shot.quiet = true;
      } else {
        const env = this.camEnv(h, cast), e = this.eyeOf(h); let best = null;
        for (const sd of [0.9, -0.9, 1.4, -1.4]) { const q = at(h, 1.7).addScaledVector(d, -1.8).add(V3(d.z * sd, 0, -d.x * sd)), sc = env.free(e, q) + this.crowdPenalty(e, q, cast, h, 4) + this.crowdPenalty(v, q, cast, h, 2); if (!best || sc > best.sc) best = { sc, q }; }
        shot = { pos: this.clampCam(e, best.q), look: v.clone().lerp(e, 0.25), fov: this.w < this.h ? 55 : 42, subj: null, focus: best.q.distanceTo(v), kind: 'voice', dof: 0.3 };
      }
    } else if (!subj && this.mirrors.drop && (i % 2 || this.heating)) {
      const v = this.mirrors.drop.position.clone(); shot = { pos: v.clone().add(V3(i % 4 === 1 ? 1.5 : -2.2, 0.9, 4.2)), look: v, fov: 50, subj: null, focus: 4.5 };
    } else if (!subj && i > 0 && g.mode === 'talk' && cast.length && i % 3 === 2 && (this.lastOther || m.hero)) {
      // narration over someone's face
      const a = (i % 2 ? this.lastOther : m.hero) || cast[0], o = this.listener(a);
      shot = this.cover(a, o && dist2(o, a) < 8 ? o : null, { kind: 'single', size: 'mcu', fam }, cast); shot.move = moveFor(D, 'single', 'grave', dur); shot.quiet = true;
    } else { shot = this.wide(i); D.sinceWide = 0; }
    Object.assign(shot, { key: line, speaker: subj, t: 0, hot: !!this.heating, seed: i * 3.7 });
    shot.move ||= moveFor(D, 'wide', fam, dur);
    this.shot = shot; this.snap = true;
    return shot;
  },
  // Shots a set owner suggests: L.shots = [{ pos, at, fov, on, when }].
  hintFor(line, subj, i) {
    const list = this.L.shots; if (!list?.length) return null;
    const h = list.find(s => (s.line && (line.t || '').includes(s.line)) || (s.n !== undefined && s.n === i) || (s.on && subj && s.on === subj.id && (s.always || this.director().r() < (s.chance ?? 0.35))));
    if (!h) return null;
    return this.fromHint(h, subj);
  },
  fromHint(h, subj) {
    const tall = this.w < this.h, c = tall && h.tall ? h.tall : h, pos = V3(...c.pos), look = V3(...(c.at || c.look));
    return { pos, look, fov: (c.fov || 40) * (tall && !h.tall ? 1.3 : 1), subj: h.on ? subj : null, other: null, kind: 'hint', focus: h.focus || pos.distanceTo(look), dof: h.dof ?? 0.3, t: 0 };
  },
  wide(i) {
    const g = this.g, L = this.L, tall = this.w < this.h, cast = this.near(10), c = V3();
    const hints = (L.shots || []).filter(s => !s.on && !s.line && s.n === undefined);
    if (hints.length && i % 2 === 0) return this.fromHint(hints[(i / 2) % hints.length], null);
    for (const a of cast) c.add(at(a)); if (cast.length) c.multiplyScalar(1 / cast.length); else c.copy(at(g.m.p));
    let r = 1.2; for (const a of cast) r = Math.max(r, Math.hypot(a.x - c.x, a.z - c.z) + 0.3);
    const W = (pos, look, fov, focus) => ({ pos, look, fov: fov * (tall && g.mode !== 'rig' ? 1.3 : 1), subj: null, t: 0, focus, kind: 'wide', dof: 0.15 });
    if (L.focus && !L.indoor && i % 2 === 0 && g.mode === 'talk') {
      const f = at(L.focus), dir = f.clone().sub(c).setY(0).normalize(), env = this.camEnv(c, cast), anchor = c.clone().setY(c.y + 1.5);
      let best = null;
      for (const [k, sd] of [1.2, -1.2, 2.4, -2.4, 0].entries()) {
        const want = c.clone().addScaledVector(dir, -(r + 3.5)).add(V3(dir.z * sd, 1.4, -dir.x * sd)), full = anchor.distanceTo(want), free = env.free(anchor, want);
        const sc = free / full - k * 0.03; if (!best || sc > best.sc) best = { sc, pos: anchor.clone().lerp(want, free < full ? Math.max(0.3, (free - 0.3) / full) : 1) };
      }
      const look = c.clone().addScaledVector(dir, 30); look.y = c.y + clamp((f.y - c.y) / Math.max(30, dist2(f, c)) * 30, 2, 14) * 0.6;
      return W(best.pos, look, 50, r + 3.5);
    }
    if (L.wide && i % 2 === 0) return W(V3(...L.wide), c.clone().setY(c.y + (tall ? 0.8 : 1.1)), 46);
    const small = L.indoor && (L.ceil < 4 || L.float), dist = clamp(r * (tall ? 2.8 : 2.1) + 2.4, 3.2, small ? 6 : 14), anchor = c.clone().setY(c.y + 1.3);
    const env = this.camEnv(c, cast), ax = this.dir?.g === g ? this.dir.axis : null;
    let best = -1e9, pos; const a0 = (L.seed % 7) + i * 1.9;
    for (let j = 0; j < 16; j++) {
      const a = a0 + j * 0.3927, want = c.clone().add(V3(Math.sin(a) * dist, 1.5 + (i % 2) * 0.4 + r * 0.12 + (L.float ? 0.4 : 0), Math.cos(a) * dist));
      const full = anchor.distanceTo(want), free = env.free(anchor, want), q = free < full ? anchor.clone().lerp(want, Math.max(0.15, (free - 0.3) / full)) : want.clone();
      env.settle(q);
      let sc = -(full - free) * 3 - j * 0.03 - Math.max(0, 2.2 - q.distanceTo(anchor)) * 6 - env.crowd(q) * 3;
      if (!L.float && L.blocked(q.x, q.z, 0.3)) sc -= 2;
      for (const o of cast) { sc += Math.cos(wrap(o.yaw - a)) * 0.4; const e = this.eyeOf(o); if (env.free(e, q) < e.distanceTo(q) - 0.4) sc -= 2; }
      if (cast.length > 1) { const xs = cast.map(o => (o.x - c.x) * Math.cos(a) - (o.z - c.z) * Math.sin(a)); sc += (Math.max(...xs) - Math.min(...xs)) * 0.5; }
      if (L.focus && L.indoor) sc += Math.cos(wrap(Math.atan2(c.x - L.focus.x, c.z - L.focus.z) - a)) * 1.5;
      if (ax) sc += Math.cos(wrap(yawTo(c, ax.p) - a)) * 1.5;
      sc += this.crowdPenalty(anchor, q, env.people.filter(p => !cast.includes(p.a)).map(p => p.a), null, 3);
      if (sc > best) { best = sc; pos = q; }
    }
    const look = c.clone().setY(c.y + (tall ? 0.8 : 1.1) + (L.float ? 0.2 : 0));
    // a longer lens where there is room for it
    const d = pos.distanceTo(look), fov = clamp(2 * Math.atan((r * 0.6 + 1.1) / Math.max(1, d)) * 180 / Math.PI, 32, 52);
    return W(pos, look, fov, d);
  },
  // The camera while people talk.
  talkCam(dt, tall) {
    let s = this.talkShot(); s.t += dt;
    const g = this.g;
    if (s.react && this.lineAt(g) > s.react.at && s.key === this.line) {
      const D = this.director(), r = this.cover(s.react.who, s.subj, { kind: 'single', size: 'close', fam: s.fam }, this.near());
      const back = lineDur(g, s.key) - this.lineAt(g) > CAM.reactS + 2.5 ? s : null;
      Object.assign(r, { key: s.key, speaker: s.speaker, t: 0, hot: s.hot, fam: s.fam, seed: s.seed + 1, move: moveFor(D, 'single', 'grave', 3), back, reaction: true });
      this.shot = s = r; this.snap = true;
    } else if (s.back && s.t > CAM.reactS) {
      const b = s.back; Object.assign(b, { key: s.key, react: null }); this.shot = s = { ...b, pos: b.pos.clone().lerp(b.look, 0.06), t: 0 }; this.snap = true;
    }
    moved(s, s.t, this.opts.motion, _p, _l);
    // follow the subject gently if they shift
    if (s.subj && (s.kind === 'single' || s.kind === 'ots')) {
      const e = this.eyeOf(s.subj); s.eye0 ||= e.clone();
      const d = e.sub(s.eye0).clampLength(0, 0.25); _l.addScaledVector(d, 0.7);
    }
    return { pos: _p.clone(), look: _l.clone(), fov: s.fov, k: 6, dof: s.dof ?? (s.subj ? 0.6 : 0.2), focus: s.focus ? Math.max(0.3, s.focus + _p.distanceTo(s.look) - s.pos.distanceTo(s.look)) : _p.distanceTo(_l), roll: this.L.float && s.subj ? Math.sin(s.seed) * 0.025 * this.opts.motion : 0 };
  },
};
