// Pastimes and ordeals: dancing, holding out, keepy-uppy, bingo and scrambling over a wall.
import { BPM } from './tuning.js';
import { Play, P, clamp, damp, lerp, dist2, ring, blob, freeAll } from './base.js';

const STYLES = { loose: ['dance', 'dance2', 'dance', 'dance3'], stiff: ['dance3', 'idle2', 'dance'], wild: ['dance2', 'cheer2', 'dance'] };

// dance: { bpm, n, partner, style, lanes, pass, onHit, barks }
export class Dance extends Play {
  start() {
    const g = this.g, o = this.o, me = this.mine();
    this.controls = { move: 'x', moveLabel: 'Step', act: 'Move', lanes: true }; this.help = 'Hit each beat as it reaches the line: left, button, right.';
    this.spb = 60 / (o.bpm || BPM[g.musicName] || P.danceBpm); this.n = o.n || P.danceBeats; this.moves = STYLES[o.style] || (Array.isArray(o.style) ? o.style : STYLES.loose);
    this.list = []; let t = P.rhythmLeadSec + 0.6, phrase = []; const gap = this.spb * (this.spb < 0.6 ? 2 : 1);
    for (let i = 0; i < this.n; i++) {
      if (i % 4 === 0) { const pats = i < 8 ? [[1, 1, 1, 1], [0, 1, 2, 1], [1, 0, 1, 2]] : [[0, 2, 0, 2], [0, 0, 2, 2], [1, 2, 1, 0], [2, 1, 0, 1], [0, 1, 1, 2]]; phrase = this.one(pats); }
      this.list.push({ t, lane: phrase[i % 4], hit: 0 }); t += gap * (i % 8 === 7 ? 1.5 : i >= 8 && i % 4 === 1 && gap > 0.8 ? 0.5 : 1);
    }
    this.hits = 0; this.q = 0; this.combo = 0; this.best = 0; this.px = 0; this.vibe = 0.3; this.mi = 0;
    if (o.partner) { this.partner = this.cast(o.partner, g.w.free(g.near(me, 1.3)), { anim: this.moves[1 % this.moves.length] }); me.face(this.partner, true); }
    me.pose(this.moves[0]);
    this.clearView = true;
    this.lights = [0, 1].map(i => this.light({ x: me.x, y: me.y + 2.6, z: me.z }, i ? '#ff2a6a' : '#2a8aff', 1.2, 7));
    if (o.cam) g.cam(o.cam); else {
      // circle the pair from the side, far enough back to see the footwork
      const q = this.partner, c = q ? { x: lerp(me.x, q.x, 0.35), z: lerp(me.z, q.z, 0.35) } : { x: me.x, z: me.z }, room = a => g.w.ray(c.x, c.z, Math.sin(a), Math.cos(a), P.danceCamM + 0.4, 1.2) - 0.4;
      const tries = (q ? [1.0, -1.0, 1.4, -1.4, 0.7, -0.7, 2.0, -2.0] : [0.6, -0.6, 1.2, -1.2, 0, 2, -2]).map(a => me.ry + a);
      this.ang = tries.find(a => room(a) >= P.danceCamM - 0.5) ?? tries.slice().sort((a, b) => room(b) - room(a))[0]; this.a0 = this.ang;
      this.view(dt => { this.ang = this.a0 + Math.sin(this.t * 0.25) * 0.45; const r = clamp(room(this.ang), 1.6, P.danceCamM); this.cr = damp(this.cr || r, r, 3, dt); const pulse = Math.exp(-((this.t / this.spb) % 1) * 5) * this.vibe;
        return { pos: [c.x + Math.sin(this.ang) * this.cr, me.y + 1.6, c.z + Math.cos(this.ang) * this.cr], at: [c.x, me.y + 1.0, c.z], fov: 50 + (P.danceCamM - this.cr) * 8 - pulse * 2 }; }); }
  }
  tick(dt, inp) {
    const g = this.g, me = this.me, win = this.easier(P.danceWindowMs / 1000); let lane = -1;
    const sx = Math.abs(inp.x || 0) > 0.5 ? Math.sign(inp.x) : 0;
    if (inp.act) lane = 1; if (sx && sx !== this.px) lane = sx < 0 ? 0 : 2; this.px = sx; if (inp.lane !== undefined) lane = inp.lane;
    if (lane >= 0) {
      const b = this.list.find(b => !b.hit && b.lane === lane && Math.abs(b.t - this.t) < win);
      if (b) { b.hit = 1; this.hits++; this.combo++; this.best = Math.max(this.best, this.combo); const pf = Math.abs(b.t - this.t) < P.dancePerfectMs / 1000; this.q += pf ? 1 : 0.75; this.vibe = Math.min(1, this.vibe + 0.08);
        g.sfx(pf ? 'perfect' : 'good', 0.5, 1 + (this.combo % 8) * 0.05); this.step = lane - 1; this.kickT = this.t;
        if (this.combo % 4 === 0) { this.mi++; me.pose(this.moves[this.mi % this.moves.length]); }
        if (this.combo % 8 === 0) { g.toast(`${this.combo} in a row`, 'good'); g.burst('confetti', me, 16, 1, 2.2); this.bark(this.o.barks); }
        this.o.onHit?.(this.hits, pf, this);
      } else if (!this.list.some(b => !b.hit && Math.abs(b.t - this.t) < win * 2)) g.sfx('tick', 0.3);
    }
    for (const b of this.list) if (!b.hit && this.t - b.t > win) { b.hit = -1; this.combo = 0; this.vibe = Math.max(0, this.vibe - 0.12); if (this.vibe < 0.15) me.pose('idle2'); }
    const k = Math.exp(-(this.t - (this.kickT ?? -9)) * 8); me.roll = (this.step || 0) * -0.08 * k; me.dy = this.step === 0 ? k * 0.06 : 0;
    const beat = Math.exp(-((this.t / this.spb) % 1) * 4);
    this.lights.forEach((l, i) => { const a = this.t * 1.5 + i * 3; l.p = [me.x + Math.sin(a) * 1.8, me.y + 2.5, me.z + Math.cos(a) * 1.8]; l.i = 0.5 + beat * this.vibe * 1.5; });
    g.intensity = 0.4 + this.vibe * 0.6;
    g.show({ k: 'beats', list: this.list, lanes: 3, now: this.t, lead: P.rhythmLeadSec, label: this.combo > 2 ? `${this.combo} in a row` : '' });
    g.meter('vibe', this.o.meter || 'Groove', this.vibe);
    if (this.list.every(b => b.hit) && this.t > this.list[this.list.length - 1].t + 0.4) {
      if (this.hits / this.n >= this.harder(this.o.pass ?? P.dancePass)) { g.sfx('cheer', 0.6); this.finish(this.q / this.n, { hits: this.hits, best: this.best }, 0.5); } else this.fail('You never found the beat');
    }
  }
  auto() { const b = this.list.find(b => !b.hit && Math.abs(b.t - this.t) < 0.03); return b ? { lane: b.lane } : {}; }
  draw(kit) { const r = ring(kit, 0.55, [2, 0.8, 0.2], 0.06, 0.7); return { update: () => { r.position.set(this.me.x, this.me.y + 0.03, this.me.z); r.scale.setScalar(1 + Math.exp(-((this.t / this.spb) % 1) * 5) * 0.15); }, dispose: () => freeAll(kit) }; }
}

// endure: { sec, waves, meter, onWave, verb, anim, orbs, grade, barks, labels }
// Waves of pressure. Hold on through each one; between them, push away what drifts in.
export class Endure extends Play {
  static seated = true;
  start() {
    const g = this.g, o = this.o, me = this.mine();
    this.controls = { move: false, act: o.verb || 'Hold on' }; this.help = 'Hold on through each wave. Between waves, tap to push the dread away.';
    if (o.anim) me.pose(o.anim);
    this.sec = o.sec || P.endureSec; this.waves = o.waves || P.endureWaves; this.v = 0.8; this.low = 1; this.grip = 1; this.orbs = []; this.beat = 0; this.orbT = 2; this.pushed = 0;
    this.span = this.sec / this.waves; this.gk = o.grade || 'fever';
    if (o.cam) g.cam(o.cam); else if (o.cam !== false) g.frame(me, o.kind || 'mid', { side: o.side ?? 0.7 });
    this.phase = 'calm';
  }
  tick(dt, inp) {
    const g = this.g, o = this.o, me = this.me, w = Math.min(this.waves - 1, Math.floor(this.t / this.span)), u = this.t - w * this.span;
    const len = Math.min(P.endureWaveSec + w * 0.3, this.span * 0.5), startAt = this.span - len - 0.3;
    const phase = u < startAt - P.endureWarnSec ? 'calm' : u < startAt ? 'warn' : u < startAt + len ? 'wave' : 'calm';
    if (phase !== this.phase) {
      this.phase = phase;
      if (phase === 'warn') { g.sfx('breath'); g.sfx('sting', 0.4, 0.7); if (o.labels?.[w]) g.toast(o.labels[w], 'bad'); this.bark(o.barks); for (const b of this.orbs) b.p.remove(); this.orbs = []; if (this.call(o.onWave, w)) return; }
      if (phase === 'wave') { g.shake(0.3); g.sfx('whoosh', 0.8, 0.5); }
    }
    const head = me.head;
    if (phase === 'wave') {
      const holding = inp.held && this.grip > 0;
      if (holding) { this.grip = Math.max(0, this.grip - dt / this.easier(P.endureBreathSec)); this.v -= dt * 0.02; }
      else this.v -= dt * this.harder(P.endureDrainPerSec) * (1 + w * 0.12);
      this.prompt = holding ? '' : 'Hold on!';
    } else {
      this.grip = Math.min(1, this.grip + dt * P.endureBreathRegen); this.v += dt * P.endureRegenPerSec * 0.5;
      if (phase === 'calm' && o.orbs !== false && (this.orbT -= dt) <= 0 && u < startAt - 2.5) {
        this.orbT = this.r(1.1, 1.8); const a = this.r(0, 6.28), R = g.w.indoor ? 1.8 : 4;
        this.orbs.push({ a, d: R, R, p: this.prop(o.orb || 'g_shade', { x: head.x, y: head.y, z: head.z }, { s: 0.5 }), y: this.r(-0.3, 0.3) }); g.sfx('static', 0.25);
      }
      this.prompt = phase === 'warn' ? 'Get ready…' : this.orbs.length ? o.push || 'Push it away' : '';
      if (inp.act && this.orbs.length) { const b = this.orbs.shift(); g.burst('smoke', { x: b.p.x, y: b.p.y, z: b.p.z }, 6, 0.5); b.p.remove(); this.v += 0.06; this.pushed++; g.sfx('whoosh', 0.6, 1.3); }
    }
    for (const b of this.orbs.slice()) {
      b.d -= dt * b.R / 2.6; b.a += dt * 0.8; Object.assign(b.p, { x: head.x + Math.sin(b.a) * b.d, y: head.y + b.y * (b.d / b.R), z: head.z + Math.cos(b.a) * b.d, ry: this.t * 3 });
      if (b.d < 0.3) { b.p.remove(); this.orbs.splice(this.orbs.indexOf(b), 1); this.v -= this.harder(0.1); g.sfx('thud', 0.5, 0.6); g.shake(0.2); }
    }
    this.v = clamp(this.v, 0, 1); this.low = Math.min(this.low, this.v);
    const press = phase === 'wave' ? 1 : phase === 'warn' ? 0.5 : 0.15; this.press = damp(this.press || 0, press, 3, dt);
    if ((this.beat -= dt) <= 0) { this.beat = lerp(1.1, 0.45, Math.max(this.press, 1 - this.v)); g.sfx('heartbeat', 0.5 + this.press * 0.5); }
    g.grade({ [this.gk]: (this.g0[this.gk] || 0) + this.press * 0.6 + (1 - this.v) * 0.3, warp: (this.g0.warp || 0) + this.press * 0.35, hurt: (1 - this.v) * 0.5 }, 4);
    g.intensity = 0.3 + this.press * 0.7; o.onTick?.(this.v, this.press, this);
    g.meter('will', o.meter || 'Will', this.v, { kind: this.v < 0.3 ? 'bad' : 'good' }); g.meter('grip', 'Grip', this.grip, { kind: 'warn' }); g.timer(this.sec - this.t);
    if (this.v <= 0) return this.fail('It overwhelmed you');
    if (this.t >= this.sec) { g.sfx('breath'); this.finish(clamp(0.3 + this.v * 0.5 + this.low * 0.4, 0.3, 1), { left: this.v }, 0.6); }
  }
  auto() { if (this.phase === 'wave') return { held: true }; return { act: this.orbs.length > 0 && this.orbs[0].d < this.orbs[0].R * 0.6 }; }
}

// keepy: { n, wall: at | true, flat, drops }
export class Keepy extends Play {
  start() {
    const g = this.g, o = this.o, me = this.mine();
    this.wall = o.wall ? (o.wall === true ? g.pos(g.has('wall') ? 'wall' : g.near(me, 3, 0, 0)) : g.pos(o.wall)) : null;
    this.controls = this.wall ? { move: false, act: 'Kick' } : { move: 'x', moveLabel: 'Shift', act: 'Kick' };
    this.help = this.wall ? 'Kick it back as it returns off the wall.' : 'Stay under the ball and kick as it drops.';
    this.need = o.n || P.keepyN; this.n = 0; this.drops = 0; this.max = (o.drops || P.keepyDrops) + Math.round(this.ease * 3); this.q = 0;
    if (this.wall) { const d = dist2(me, this.wall); let ry = d > 0.8 ? Math.atan2(this.wall.x - me.x, this.wall.z - me.z) : this.wall.ry; const reach = clamp(g.w.ray(me.x, me.z, Math.sin(ry), Math.cos(ry), 5, 0.5), 1.5, 4); this.wd = o.dist || (d > 0.8 && d < 6 ? Math.max(d, 1.8) : reach); me.face(ry, true); }
    this.home = g.pos(me); this.fx = Math.sin(me.ry); this.fz = Math.cos(me.ry);
    this.ball = this.prop(o.prop || (o.flat ? 'g_flatball' : 'g_ball'), me, { s: 1.2 }); this.x = 0; this.bx = 0; this.serve();
    const side = this.wall ? 2.2 : 0, c = this.wall ? { x: me.x - this.fx * 1.6 + this.fz * side, z: me.z - this.fz * 1.6 - this.fx * side } : { x: me.x + this.fx * 3.4 + this.fz * 1.2, z: me.z + this.fz * 3.4 - this.fx * 1.2 };
    if (o.cam) g.cam(o.cam); else if (!g.w.indoor || !g.w.blocked(c.x, c.z, 0.2)) g.shot([c.x, me.y + 1.5, c.z], this.wall ? [me.x + this.fx * this.wd * 0.5, me.y + 0.8, me.z + this.fz * this.wd * 0.5] : [me.x, me.y + 1.0, me.z], { fov: 55, dof: 0.2 }); else g.frame(me, 'wide');
    g.count(0, this.need, 'kicks');
  }
  serve() { this.T = this.easier(P.keepyAirSec * (this.wall ? 1.25 : 1.15)); this.u = 0; this.from = this.x; this.to = this.x; this.wait = 0.8; this.live = false; }
  at(x, f, y) { return { x: this.home.x - this.fz * x + this.fx * f, y: this.home.y + y, z: this.home.z + this.fx * x + this.fz * f }; }
  tick(dt, inp) {
    const g = this.g, me = this.me, win = this.easier(P.keepyWindowMs / 1000);
    if (!this.wall) { const was = this.x; this.x = clamp(this.x + (inp.x || 0) * 2.6 * dt, -1.6, 1.6); const q = this.at(this.x, 0, 0); me.b.x = q.x; me.b.z = q.z; me.b.speed = Math.abs(this.x - was) / dt; }
    if (!this.live) { this.wait -= dt; Object.assign(this.ball, this.at(this.x + 0.08, 0.5, this.o.flat ? 0 : 0.13)); g.show(null); if (this.wait <= 0) { this.live = true; this.kick(false, true); } this.buf.clear(); return; }
    this.u += dt / this.T; const left = (1 - this.u) * this.T, lift = this.o.flat ? 0 : 0.13;
    // the ball waits on the foot for the instant the leg takes to arrive
    const lag = P.keepyContactSec / this.T, u = this.u < 1 ? Math.max(0, (this.u - lag) / (1 - lag)) : this.u;
    let f = 0.5, y;
    if (this.wall) { f = 0.5 + (this.wd - 0.5) * (u < 0.5 ? u * 2 : Math.max(-0.3, 2 - u * 2)); y = 0.13 + Math.sin(Math.min(1, u) * Math.PI) * 0.5; if (!this.knock && this.u >= 0.5) { this.knock = true; g.sfx('bounce'); g.burst('dust', this.at(0, this.wd, 0.6), 4, 0.5); } }
    else { const h = this.o.flat ? 0.8 : 1.3; y = 0.38 + h * 4 * u * (1 - u); y = Math.max(0.13, y); this.bx = lerp(this.from, this.to, Math.min(1.1, u)); }
    Object.assign(this.ball, this.at((this.wall ? 0 : this.bx) + 0.08, f, Math.max(0, y - 0.13 + lift))); this.ball.rx += dt * 10;
    g.show({ k: 'timing', v: clamp(this.u / 1.25, 0, 1), lo: (1 - win / this.T) / 1.25, hi: Math.min(1, (1 + win / this.T) / 1.25), label: 'Kick' });
    if (inp.act && this.t >= (this.whiff || 0)) {
      if (Math.abs(left) <= win && (this.wall || Math.abs(this.bx - this.x) < this.easier(0.55))) return this.kick(Math.abs(left) < P.keepyPerfectMs / 1000);
      if (left > win) { me.act('kick', 0.35); g.sfx('whoosh', 0.4); if (left < win + 0.6) this.whiff = this.t + this.harder(P.keepyWhiffSec); }
    }
    if (left < -win) {
      this.drops++; this.live = false; g.sfx('bounce', 0.7, 0.7); g.sfx('bad', 0.5); this.bark(this.o.barks);
      if (this.drops >= this.max) return this.fail('You kept losing the ball');
      g.toast(`Dropped · ${this.max - this.drops} left`); if (this.o.reset) { this.n = 0; g.count(0, this.need, 'kicks'); } this.serve();
    }
  }
  kick(pf, first) {
    const g = this.g; this.me.act('kick', 0.4, { rate: 1.3 }); g.sfx('kick', 0.7, (this.o.flat ? 0.7 : 1) + this.n * 0.03); this.knock = false;
    if (!first) { this.n++; this.q += pf ? 1 : 0.7; g.count(this.n, this.need, 'kicks'); if (pf) g.sfx('perfect', 0.35, 1 + this.n * 0.04); this.o.onKick?.(this.n, this); if (this.n >= this.need) { this.toss(this.ball, this.fx, 5, this.fz, { floor: this.home.y + 0.1 }); return this.finish(clamp(this.q / this.need - this.drops * 0.1, 0.3, 1), {}, 0.8); } }
    this.T = this.easier(P.keepyAirSec * (this.wall ? 1.25 : 1)) * (1 - Math.min(0.2, this.n * 0.02)); this.u = 0; this.from = this.wall ? 0 : this.bx = first ? this.x : this.bx;
    this.to = this.n < 2 ? this.from : clamp(this.from + this.r(-1, 1) * P.keepyDriftM * 1.6, -1.4, 1.4);
  }
  auto() { if (!this.live) return {}; const left = (1 - this.u) * this.T; return { x: clamp((this.to - this.x) * 4, -1, 1), act: left < 0.02 }; }
  draw(kit) { const r = ring(kit, 0.3, [2, 1, 0.3], 0.05, 0.7), s = blob(kit, 0.13); return { update: () => { r.visible = this.live && !this.wall; const q = this.at(this.to + 0.08, 0.5, 0.03); r.position.set(q.x, q.y, q.z); s.position.set(this.ball.x, this.home.y + 0.02, this.ball.z); }, dispose: () => freeAll(kit) }; }
}

const CALLS = { 1: "Kelly's eye", 11: 'Legs eleven', 22: 'Two little ducks', 7: 'Lucky seven', 13: 'Unlucky for some', 21: 'Key of the door', 50: 'Half a century', 90: 'Top of the shop', 9: "Doctor's orders", 3: 'Cup of tea', 16: 'Sweet sixteen', 45: 'Halfway there', 5: 'Man alive', 30: 'Burlington Bertie', 66: 'Clickety click', 10: "Cock and hen", 2: 'One little duck', 8: 'Garden gate', 25: 'Duck and dive', 40: 'Life begins', 59: 'Brighton line', 64: 'Red raw' };

// bingo: { calls: n | [numbers], need, rigged, every, lines: { number: ref }, onCall }
export class Bingo extends Play {
  static seated = true;
  start() {
    const g = this.g, o = this.o; this.mine();
    this.controls = { move: true, moveLabel: 'Choose', act: 'Mark' }; this.help = 'When a called number is on your card, mark it.';
    const fixed = Array.isArray(o.calls) ? o.calls : null, pool = Array.from({ length: 90 }, (_, i) => i + 1).filter(n => !fixed?.includes(n));
    const draw = () => pool.splice(Math.floor(this.rand() * pool.length), 1)[0];
    this.need = o.need || (fixed ? Math.min(fixed.length, P.bingoNeed) : P.bingoNeed);
    const size = 15, mine = fixed ? fixed.filter((_, i) => !o.miss?.includes(i)).slice(0, Math.max(this.need, size - 6)) : [];
    if (fixed && mine.length < this.need) this.need = mine.length;
    while (mine.length < size) mine.push(draw());
    this.cells = mine.sort((a, b) => a - b).map(n => ({ n, text: String(n), on: false, mark: false }));
    if (fixed) this.seq = fixed.slice();
    else { const total = Math.max(this.need + 2, o.calls || this.need + 5), order = mine.slice().sort(() => this.rand() - 0.5); this.seq = []; let h = 0; for (let i = 0; i < total; i++) { const leftN = total - i, want = this.need + 2 - h; if (want > 0 && (leftN <= want || this.rand() < 0.6)) { this.seq.push(order[h++]); } else this.seq.push(draw()); } }
    this.extra = () => { const c = this.cells.find(c => !this.called.has(c.n)); return c ? c.n : draw(); };
    this.called = new Set(); this.i = 0; this.at = 7; this.got = 0; this.wrong = 0; this.nextT = 1; this.rep = 0; this.dirWas = ''; this.every = this.easier(o.every || P.bingoEverySec);
    if (o.cam) g.cam(o.cam); else if (o.cam !== false) g.frame(this.me, 'mid', { side: 0.8 });
    this.show();
  }
  show() { this.g.show({ k: 'grid', cols: 5, cells: this.cells, at: this.at, label: this.cur ? `${this.cur}${CALLS[this.cur] ? ' · ' + CALLS[this.cur] : ''}` : 'Eyes down' }); this.g.count(this.got, this.need, 'marked'); }
  tick(dt, inp) {
    const g = this.g, o = this.o;
    if ((this.nextT -= dt) <= 0) {
      this.cur = this.i < this.seq.length ? this.seq[this.i] : this.extra(); this.i++; this.called.add(this.cur); this.nextT = this.every; g.sfx('ding', 0.6);
      const ref = o.lines?.[this.cur]; if (ref) this.say(ref); else if (o.barks && this.i % 3 === 0) this.bark(o.barks);
      if (this.call(o.onCall, this.cur, this.i - 1)) { this.show(); return; }
    }
    // after a while unmarked numbers that were called are pointed out
    for (const c of this.cells) c.mark = !c.on && this.called.has(c.n) && (c.n !== this.cur ? true : this.nextT < this.every * 0.4 || this.ease > 0.2) && (o.hints ?? true);
    let dir = inp.cell !== undefined ? '' : (inp.x > 0.5 ? 'r' : inp.x < -0.5 ? 'l' : inp.y > 0.5 ? 'u' : inp.y < -0.5 ? 'd' : '');
    if (inp.cell !== undefined) this.at = inp.cell;
    this.rep -= dt * 1000;
    if (dir && (dir !== this.dirWas || this.rep <= 0)) { this.rep = dir !== this.dirWas ? P.repeatDelayMs : P.repeatMs; const c = this.at % 5, r = Math.floor(this.at / 5); this.at = dir === 'r' ? r * 5 + (c + 1) % 5 : dir === 'l' ? r * 5 + (c + 4) % 5 : dir === 'u' ? (this.at + 10) % 15 : (this.at + 5) % 15; g.sfx('tick', 0.4); }
    this.dirWas = dir;
    if (inp.act) {
      const c = this.cells[this.at];
      if (c.on) { /* already marked */ }
      else if (this.called.has(c.n)) { c.on = true; c.mark = false; this.got++; g.sfx('stamp', 0.8, 1 + this.got * 0.05); }
      else { this.wrong++; g.sfx('deny'); if (this.wrong > 6 + this.ease * 10 && !o.rigged) return this.fail('Your card is a mess'); }
    }
    this.show();
    if (this.got >= this.need) {
      if (o.rigged) { g.sfx('groan', 0.6); if (typeof o.rigged === 'string') g.toast(o.rigged, 'bad'); }
      else { g.sfx('fanfare'); g.sfx('applause', 0.6); g.toast('House!', 'good'); }
      this.call(o.onWin); this.finish(clamp(1 - this.wrong * 0.1, 0.4, 1), { wrong: this.wrong, rigged: !!o.rigged }, 1.2);
    }
  }
  auto() { const i = this.cells.findIndex(c => !c.on && this.called.has(c.n)); return i >= 0 && this.nextT < this.every - 0.6 ? { cell: i, act: true } : {}; }
}

// climb: { at, to, n, height, slips }
export class Climb extends Play {
  start() {
    const g = this.g, o = this.o, me = this.mine();
    this.controls = { move: true, moveLabel: 'Reach', act: 'Grab' }; this.help = 'Follow the arrows to find each handhold.';
    const a = g.pos(o.at ?? (g.has('wall') ? 'wall' : me)); this.base = a; this.fx = Math.sin(a.ry); this.fz = Math.cos(a.ry);
    this.need = o.n || P.climbN; this.n = 0; this.slips = 0; this.max = (o.slips || P.climbSlips) + Math.round(this.ease * 4);
    this.H = o.height || this.need * P.climbStepM; this.h = 0; this.x = 0; this.tx = 0;
    me.place(a); me.b.free = true; me.lockPose = true; me.pose('idle'); me.overlay = o.overlay || 'climb';
    this.face = clamp(g.w.ray(a.x, a.z, this.fx, this.fz, 1.5, 1), 0.4, 1.2);
    this.seq = Array.from({ length: this.need }, (_, i) => i === 0 ? 'up' : this.one(['left', 'right', 'up', 'up', 'act']));
    this.holds = []; let hx = 0; this.seq.forEach((k, i) => { hx = clamp(hx + (k === 'left' ? -0.35 : k === 'right' ? 0.35 : 0), -1, 1); const q = this.at(hx + (i % 2 ? 0.2 : -0.2), this.face - 0.03, 1.7 + (i + 1) / this.need * this.H * 0.8); this.holds.push({ k, x: hx, p: o.holds === false || q.y - a.y > this.H + 1 ? null : this.prop('g_hold', q, { ry: a.ry }) }); });
    this.limit = this.easier(P.climbWindowSec); this.left = this.limit + 1.5; this.prev = '';
    this.view(() => { const c = this.at(this.x * 0.5 + 1.3, -2.6, this.h + 1.5), t = this.at(this.x, 0, this.h + 1.3); return { pos: [c.x, c.y, c.z], at: [t.x, t.y, t.z], fov: 55, k: 5 }; });
  }
  at(x, f, y) { return { x: this.base.x - this.fz * x + this.fx * f, y: this.base.y + y, z: this.base.z + this.fx * x + this.fz * f }; }
  tick(dt, inp) {
    const g = this.g, me = this.me, want = this.seq[this.n];
    const dir = inp.x > 0.5 ? 'right' : inp.x < -0.5 ? 'left' : inp.y > 0.5 ? 'up' : inp.y < -0.5 ? 'down' : '';
    const k = inp.key || (inp.act ? 'act' : dir && dir !== this.prev ? dir : ''); this.prev = dir; this.left -= dt;
    if (k === want || (k && inp.touch && k !== 'down' && this.slips > 1)) {
      this.tx = this.holds[this.n].x; this.n++; this.left = this.limit; g.sfx('grab', 0.8, 1 + this.n * 0.05); g.sfx('step', 0.8); g.burst('dust', this.at(this.tx, this.face, this.h + 1.6), 5, 0.5); this.kickT = this.t;
      this.o.onStep?.(this.n, this);
    } else if (k || this.left <= 0) {
      this.slips++; this.n = Math.max(0, this.n - 1); this.left = this.limit; g.sfx('skid', 0.7); g.shake(0.3); g.burst('debris', this.at(this.x, this.face, this.h + 1), 8); this.bark(this.o.barks);
      if (this.slips >= this.max) return this.fail('You slid back down');
    }
    this.pose(dt);
    g.show({ k: 'keys', list: this.seq.slice(this.n, this.n + 4), at: 0, label: 'Reach' }); g.meter('grip', 'Grip', this.left / this.limit, { kind: this.left < 0.7 ? 'bad' : 'good' }); g.count(this.n, this.need);
    if (this.n >= this.need) { g.sfx('vault'); g.show(null); this.over_ = 0; this.from = { x: me.x, y: me.y, z: me.z }; this.dest = this.o.to ? g.pos(this.o.to) : null; this.finish(clamp(1 - this.slips * 0.15, 0.3, 1), {}, this.dest ? 0.9 : 0.5); }
  }
  pose(dt) { this.h = damp(this.h, this.n / this.need * this.H, 10, dt); this.x = damp(this.x, this.tx, 10, dt); const q = this.at(this.x, 0, this.h); Object.assign(this.me.b, { x: q.x, y: q.y, z: q.z }); const k = Math.exp(-(this.t - (this.kickT ?? -9)) * 7); this.me.roll = (this.n % 2 ? 1 : -1) * 0.04 * k; this.me.tilt = 0; }
  idle(dt) {
    if (!this.dest) return this.pose(dt);
    this.over_ = Math.min(1, this.over_ + dt / 0.8); const u = this.over_, b = this.me.b; b.x = lerp(this.from.x, this.dest.x, u); b.z = lerp(this.from.z, this.dest.z, u); b.y = lerp(this.from.y, this.dest.y, u * u) + Math.sin(u * Math.PI) * 0.5;
    if (u >= 1 && !this.landed) { this.landed = true; this.g.sfx('land'); this.g.burst('dust', this.me, 8, 1, 0.1); }
  }
  stop() { const won = !!this.result, top = { x: this.me.x, y: this.me.y, z: this.me.z }; super.stop(); if (won) { if (this.dest) this.me.place(this.dest); else if (this.o.stay) { this.me.b.free = true; this.me.b.place(top); } } }
  auto() { return this.limit - this.left > 0.35 || this.t > 0.5 && this.n === 0 && this.left < this.limit + 1 ? { key: this.seq[this.n] } : {}; }
}
