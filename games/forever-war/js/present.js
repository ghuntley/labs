// Connects the director to the renderer: staging, camera work and effects.
import { makeProp, propInfo } from './gfx/props.js';
import { clamp, damp, smooth } from './util.js';

const AMB = { missouri: 'rain', london: 'rain', raid: 'fire', sadeWar: 'fire', tet: 'fire', aleph: 'wind', alephNight: 'wind', prairie: 'wind', dawn: 'wind', desert: 'wind', predawn: 'wind', sade: 'wind', home: 'wind', heaven: 'wind', autumn: 'wind', sea: 'hum', charon: 'hum', darkside: 'hum', stargate: 'hum', glass: 'hum', man: 'hum', stasis: 'hum' };

export class Presenter {
  constructor(view, stage, sound) { this.v = view; this.stage = stage; this.sound = sound; this.R = view.R; this.anims = []; this.look = { fade: 0, frenzy: 0 }; this.flash = 0; this.quake = 0; this.peers = new Map(); this.chain = Promise.resolve(); }
  // Loads run one at a time; a superseded one is skipped.
  serial(d, fn) { const gen = d.gen; const run = this.chain.then(() => (gen === d.gen ? fn() : undefined)); this.chain = run.catch(() => {}); return run; }
  resetLook() { this.look = { fade: 0, frenzy: 0 }; this.flash = 0; this.quake = 0; this.anims = []; this.tint = null; this.R.fx.flash = [1, 1, 1, 0]; this.dropPeers(); }

  scene(b, d, need) {
    return this.serial(d, async () => {
      this.stage.clear(); this.resetLook();
      const props = [...need.props]; if ((b.cast || []).some(c => c.broom)) props.push('broom');
      const sim = d.sim; await this.v.load(d.W, b.env, [...need.bodies, d.body, ...sim.ents.map(e => e.body)], props);
      if (d.sim !== sim) return;
      for (const p of d.W.props) if (p.tag && p.on !== undefined) this.v.S.show(p.tag, p.on);
      this.v.attach(d.sim, d.body, { camo: d.camo });
      this.music = b.music || 'calm'; this.sound.score(this.music);
      const amb = d.W.indoor ? 'hum' : AMB[this.v.envId]; this.sound.ambience(amb, amb === 'hum' ? 0.05 : 0.1);
      this.fadeIn = 1;
    });
  }
  vista(b, d) {
    return this.serial(d, async () => { this.resetLook(); await this.stage.space(b.env, b.ships, b.cam); this.stage.battle = !!b.battle; this.sound.score(b.battle ? 'battle' : 'cold'); this.sound.ambience('engine', 0.06); this.fadeIn = 1; });
  }
  staged(b, m, d) {
    return this.serial(d, async () => {
      this.resetLook();
      if (b.k === 'ride') { await this.stage.ride(m); this.sound.score(b.targets ? 'battle' : ['cab', 'trike', 'air', 'bike'].includes(b.course) ? 'earth' : 'tense'); this.sound.ambience(b.course === 'sled' ? 'wind' : 'engine', 0.16); }
      else { await this.stage.transit(m); this.sound.score('cold'); this.sound.ambience('engine', 0.12); this.sound.play('warp', 0.6); }
      this.fadeIn = 1;
    });
  }

  fx(f, d, instant) {
    const v = this.v, s = d.sim;
    if (f.look) { for (const k of ['fade', 'frenzy']) if (f.look[k] !== undefined) this.look[k] = f.look[k]; if ('tint' in f.look) this.tint = f.look.tint; }
    if (s && v.sim === s) {
      if (f.body && v.meBody !== f.body) { const yaw = v.cam.yaw; v.me?.dispose(); v.me = v.figure(f.body, { camo: d.camo || v.env.camo, seed: 1 }); v.meBody = f.body; v.wid = null; v.carried = null; v.cam.yaw = yaw; }
      if (f.camo && v.me?.u.uCamoA) { v.camo = f.camo; v.me.setCamo(f.camo); for (const a of v.actors.values()) if (a?.heavy && a.u.uCamoA) a.setCamo(f.camo); }
      if (f.at) { v.cam.yaw = s.p.yaw; v.cam.init = false; }
    }
    if (f.music) { this.music = f.music; this.sound.score(f.music); }
    if (instant) {
      if (f.flyby && s) { const e = s.npc(f.flyby); if (e) e.hidden = true; }
      if (f.rise) { const o = v.S?.get(f.rise); if (o) o.visible = false; }
      return;
    }
    for (const [x, z, r] of f.boom || []) { v.fx.explode(x, (d.W ? d.W.height(x, z) : 0) + 1, z, r); this.sound.play(r > 6 ? 'bigboom' : 'boom0', 0.9); }
    if (f.shake) v.shake(f.shake);
    if (f.flash) this.flash = f.flash;
    if (f.sfx) this.sound.play(f.sfx, 0.9);
    if (f.quake) { this.quake = f.quake; this.sound.play('quake', 1); }
    if (f.flyby && s) {
      const e = s.npc(f.flyby); if (e) { e.x = -30; e.yaw = Math.PI / 2; e.pose = 'sit'; this.anims.push(dt => { e.x += dt * 5; if (e.x > 60) e.hidden = true; });
        const p = s.p; v.shot({ from: [p.x + 1.5, p.y + 1.2, p.z - 3], to: [0, e.y + e.lift, e.z], track: () => [e.x, e.y + e.lift, e.z], dur: 12, fov: 40, talk: true, hold: 3, snap: true }); }
    }
    if (f.rise && s) this.depart(f.rise, s);
  }
  // A ship climbs away over the watcher's shoulder, flares like a new star and dwindles.
  depart(tag, s) {
    const v = this.v, o = v.S?.get(tag), fx = v.fx; if (!o) return;
    const p = s.p, P = o.position, s0 = o.scale.x, dir = P.clone().set(0, 0, 1).applyQuaternion(o.quaternion), tail = P.clone(), eng = propInfo('cruiser')?.o.marks.engine || [0, 0, -80];
    const yaw = Math.atan2(P.x + dir.x * 110 - p.x, P.z + dir.z * 110 - p.z), fxw = Math.sin(yaw), fzw = Math.cos(yaw), rx = -fzw, rz = fxw;
    p.yaw = yaw; p.vx = p.vz = 0;
    const tall = this.R.camera.aspect < 1, back = tall ? 6 : 4.6, side = tall ? -0.5 : -1.7;
    const from = [p.x - fxw * back + rx * side, p.y + 1.1, p.z - fzw * back + rz * side];
    v.shot({ from, from2: [from[0] + fxw * 0.8, from[1] + 0.2, from[2] + fzw * 0.8], to: [p.x + fxw * 60, p.y + (tall ? 18 : 12), p.z + fzw * 60], to2: [p.x + fxw * 60, p.y + (tall ? 24 : 17), p.z + fzw * 60], dur: 9, fov: 52, snap: true, keep: true });
    let t = 0, acc = 0;
    this.anims.push(dt => {
      t += dt; const burn = smooth((t - 3.5) / 3);
      P.addScaledVector(dir, dt * (24 + t * 6 + burn * burn * 300));
      const k = s0 * (1 - 0.97 * smooth((t - 4.5) / 3)); o.scale.setScalar(k); o.visible = t < 7.5;
      o.updateMatrixWorld(); tail.set(eng[0], eng[1], eng[2]).applyMatrix4(o.matrixWorld);
      const flare = Math.exp(-(((t - 5.6) / 0.9) ** 2)), fade = 1 - smooth((t - 6.5) / 5), size = (16 * k + 12) * (1 + flare * 2.2) * (0.4 + 0.6 * fade), g = fx.gain;
      if (fade > 0.01) { fx.glow(tail.x, tail.y, tail.z, size * 2, 0x80b0ff, 3 * g * fade, 0.9); fx.glow(tail.x, tail.y, tail.z, size * 0.6, 0xffffff, 8 * g * fade); if (flare > 0.05) fx.glint(tail.x, tail.y, tail.z, size * 1.1, 0xc0d8ff, 3 * g * flare); }
      if (t < 6.5) {
        fx.streak(tail.x - dir.x * 50 * k, tail.y - dir.y * 50 * k, tail.z - dir.z * 50 * k, -dir.x, -dir.y, -dir.z, 9 * k, 50 * k, 0x90b8ff, 4 * g, 1);
        for (acc += dt * 30 * fx.k; acc > 1; acc--) fx.emit({ x: tail.x, y: tail.y, z: tail.z, kind: 8, s0: 7 * k + 3, s1: 26, life: 5, c: [0.9, 0.95, 1.2], a: 0.16, fin: 0.04, hold: 0.2, spin: 0.2 });
      }
    });
  }

  // Frame the speaker: over the listener's shoulder up close, a clean single from further off.
  frameLine(l, d) {
    const v = this.v, s = d.sim; if (!s || v.sim !== s) return;
    for (const e of s.ents) e.talking = false;
    v.talking = !!l && l.w === 'M' && !!l.t; v.talkT = 0; v.talkLen = l?.t ? 0.6 + l.t.length * 0.06 : 0;
    if (!l) { v.partner = null; if (v.cine?.talk) v.shot(null); this.shotOf = null; this.other = null; this.cuts = 0; return; }
    if (v.cine?.hold > 0) { v.cine.hold--; return; }
    if (v.cine?.keep) return;
    const p = s.p, e = s.npc(l.w);
    if (e && Math.hypot(e.x - p.x, e.z - p.z) < 24 && !e.hidden) { e.talking = true; this.other = e; }
    else if (l.w !== 'M' || !this.other || !s.ents.includes(this.other)) { if (!v.cine?.talk) { v.partner = null; this.establish(s); } return; }
    const o = this.other; v.partner = o;
    const dist = Math.hypot(o.x - p.x, o.z - p.z); if (dist > 24 || dist < 0.6) { if (!v.cine?.talk) this.establish(s); return; }
    const key = (e ? 'o' : 'p') + o.id; if (this.shotOf === key) return; this.shotOf = key;
    const [A, B] = e ? [o, p] : [p, o]; // looking at A from B's side
    p.yaw = Math.atan2(o.x - p.x, o.z - p.z);
    if (o.st === 'move' && !o.pose) { o.yaw = Math.atan2(p.x - o.x, p.z - o.z); if (o.rest !== undefined) o.rest = o.yaw; }
    const lying = A.st === 'lie' || A.st === 'down', fig = e ? v.actorFor(o) : v.me, tall = (fig?.def?.h || 1.78) * (fig?.scale || 1);
    const eye = A.y + (lying ? (A.lift || 0) + 0.3 : A.body === 'cat' ? 0.25 : A.pose === 'sit' ? 1.2 : tall - 0.13);
    const base = Math.atan2(B.x - A.x, B.z - A.z), W = s.w, [x0, z0, x1, z1] = W.bounds, side = this.side || 1;
    const tallFrame = this.R.camera.aspect < 1, fov = tallFrame ? 46 : 34;
    // vary between a medium close-up and a slightly wider two-shot
    const wide = (this.cuts = (this.cuts || 0) + 1) % 3 === 0;
    const reach = (wide ? 2.5 : 1.75) * (fig?.heavy ? 1.2 : 1) * (tallFrame ? 1.25 : 1) * (lying ? 1.5 : 1);
    const clear = (cx, cy, cz) => {
      if (W.indoor && (cx < x0 + 0.25 || cx > x1 - 0.25 || cz < z0 + 0.25 || cz > z1 - 0.25)) return false;
      if (W.inside(cx, cz, 0.15)) { const c = W.inside(cx, cz, 0.15); if (c.h > cy - W.ground(cx, cz) - 0.2) return false; }
      const tgt = { x: A.x, y: eye, z: A.z };
      if (!lying && !W.sees({ x: cx, y: cy, z: cz }, tgt)) return false;
      const dx = A.x - cx, dz = A.z - cz, L2 = dx * dx + dz * dz;
      for (const q of [...s.ents, p]) {
        if (q === A || q.hidden || q.alive === false) continue;
        const t = ((q.x - cx) * dx + (q.z - cz) * dz) / L2; if (t > 0.92 || t < -0.3) continue;
        const off = Math.hypot(q.x - (cx + dx * t), q.z - (cz + dz * t));
        if (off < (q === B ? 0.42 : 0.55) + Math.max(0, 0.6 - t) * 0.3) return false;
      }
      return true;
    };
    // anyone standing close beside the lens would fill the edge of the frame
    const crowd = (cx, cz) => {
      const dx = A.x - cx, dz = A.z - cz, L = Math.hypot(dx, dz), out = [];
      for (const q of [...s.ents, p]) {
        if (q === A || q.hidden || q.alive === false) continue;
        const qx = q.x - cx, qz = q.z - cz, t = (qx * dx + qz * dz) / L, off = Math.abs(qx * dz - qz * dx) / L;
        if (t > -0.5 && t < L * 0.8 && off < 0.45 + Math.max(0, t) * 0.75) out.push(q);
      }
      return out;
    };
    let best = null;
    search: for (const k of [1, 0.75, 1.3]) for (const ang of [0.42, 0.62, 0.25, 0.85, 1.15]) for (const sd of [side, -side]) {
      const a = base + ang * sd, r = reach * k, cx = A.x + Math.sin(a) * r, cz = A.z + Math.cos(a) * r;
      const cy = lying ? eye + 1.3 : eye + 0.02;
      if (!clear(cx, cy, cz)) continue;
      // keep the face in the upper third, clear of the subtitles
      const span = 2 * r * Math.tan(fov * Math.PI / 360), drop = lying ? 0.1 : span * (tallFrame ? 0.2 : 0.16);
      const shift = tallFrame ? 0 : span * 0.12 * sd, rx = Math.cos(a), rz = -Math.sin(a);
      const to = [A.x + rx * shift, eye - drop, A.z + rz * shift];
      best = { from: [cx, cy, cz], from2: [cx + (A.x - cx) * 0.1, cy, cz + (A.z - cz) * 0.1], to, focus: r, hide: crowd(cx, cz) };
      this.side = sd; break search;
    }
    if (!best) { this.establish(s); return; }
    v.shot({ ...best, dur: 9, fov, dof: 0.55, talk: true, snap: true });
  }
  establish(s) {
    const p = s.p, W = s.w, r = W.indoor ? 3 : 6, y = p.y + (W.indoor ? 1.9 : 2.4); this.shotOf = 'est';
    const spot = a => {
      let x = p.x - Math.sin(a) * r, z = p.z - Math.cos(a) * r;
      if (W.indoor) { const [x0, z0, x1, z1] = W.bounds; x = clamp(x, x0 + 0.4, x1 - 0.4); z = clamp(z, z0 + 0.4, z1 - 0.4); }
      return [a, x, z];
    };
    const open = ([, x, z]) => { const c = W.inside(x, z, 0.15); return !(c && c.h > y - W.ground(x, z) - 0.2) && W.sees({ x, y, z }, { x: p.x, y: p.y + 1.5, z: p.z }); };
    // swing round to the first angle with a clear view
    const tries = [0.6, -0.6, 1.3, -1.3, 2.2, -2.2].map(o => spot(this.v.cam.yaw + o)), [a, x, z] = tries.find(open) || tries[0];
    this.v.shot({ from: [x, y, z], from2: [x + (p.x - x) * 0.15, y, z + (p.z - z) * 0.15], to: [p.x + Math.sin(a) * 2, p.y + 1.3, p.z + Math.cos(a) * 2], dur: 10, fov: 50, talk: true, snap: true });
  }

  // ------------------------------------------------------------ peers
  dropPeers() { for (const a of this.peers.values()) a?.dispose(); this.peers.clear(); }
  drawPeers(dt, list) {
    const v = this.v, seen = new Set();
    for (const p of list) {
      seen.add(p.id); let a = this.peers.get(p.id);
      if (a === undefined) { a = v.figure(v.meBody, { camo: 'blue', seed: p.id, dye: [0.8, 0.95, 1.2] }); this.peers.set(p.id, a); }
      if (!a) continue;
      const swim = v.sim.rules.swim;
      a.update(dt, { x: p.x, y: p.y - (swim ? 1 : 0), z: p.z, yaw: p.yaw, speed: p.speed || 0, st: p.f & 4 ? 'down' : swim ? 'swim' : 'move', aim: !!(p.f & 1) });
    }
    for (const [id, a] of this.peers) if (!seen.has(id)) { a?.dispose(); this.peers.delete(id); }
  }

  frame(dt) {
    const v = this.v, F = this.R.fx;
    for (const f of this.anims) f(dt);
    if (this.quake > 0) { this.quake -= dt; v.cam.trauma = Math.max(v.cam.trauma, Math.min(0.9, this.quake)); }
    if (v.sim) for (const e of v.sim.ents) if (e.broom) {
      const a = v.actors.get(e.id); if (!a) continue;
      if (!a.broom) { a.broom = makeProp('broom'); v.layer.add(a.broom); const d0 = a.dispose.bind(a); a.dispose = () => { a.broom.removeFromParent(); d0(); }; }
      a.broom.position.set(e.x, e.y + e.lift + 0.4, e.z); a.broom.rotation.y = e.yaw; v.fx.bubble(e.x, e.y + e.lift + 0.8, e.z, 2.2, 0xc0c8b0, 1, 0.9, 0.3);
    }
    this.fadeIn = Math.max(0, (this.fadeIn || 0) - dt * 2.2);
    F.fade = Math.max(this.fadeIn, (this.curFade = damp(this.curFade || 0, this.look.fade, 4, dt)));
    F.frenzy = damp(F.frenzy, this.look.frenzy * (0.4 + 0.6 * v.opt.motion), 3, dt);
    if (this.stage.mode !== 'transit') { this.flash = Math.max(0, this.flash - dt * 1.2); F.flash = [1, 0.97, 0.9, this.flash * v.opt.flash]; }
    v.frame(dt);
  }
}
