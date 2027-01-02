// One chapter of the campaign: study race, praxis, (choice of tendency), Dialog, result.
import { T, FEEL, PACE } from './tuning.js';
import { CHAPTERS } from './story.js';
import { TURN } from './deck.js';
import { layout, collide } from './layouts.js';
import { FACTIONS, NONE, RHETOR, INCANTER, other } from './powers.js';
import { rng, hash, clamp, dist } from './util.js';
import { body, move, halt, walker, goTo, follow, emptyInput } from './move.js';
import { actOf } from './acts.js';
import { createPraxis, stepPraxis } from './praxis.js';
import { racerFor, isPerson, shortName } from './cast.js';
import { orderOf } from './arena.js';
import { STAGES, packSnap } from './save.js';

export const PHASES = ['intro', 'study', 'brief', 'praxis', 'choose', 'dialog', 'outro', 'done'];

export class Chapter {
  constructor(id, { f = NONE, pace = 'steady', seed = 1, quick = false, lore = 0, snap = null } = {}) {
    if (snap) { seed = snap.seed; if (snap.f) f = snap.f; }
    const ch = this.ch = CHAPTERS[id]; this.id = id; this.mode = 'chapter';
    this.L = layout(ch.env, ch.mood); this.pace = PACE[pace] || PACE.steady; this.quick = quick;
    this.r = rng(seed * 7919 + id); this.seed = seed;
    this.f = id > TURN && id < 58 ? f : NONE; this.chosen = f;
    this.def = actOf(ch);
    this.ph = 'intro'; this.t = 0; this.phT = 0; this.ev = []; this.score = 0; this.rscore = 0; this.parts = { study: 0, motes: 0, lore: 0, praxis: 0, dialog: 0 };
    const [sx, sz, sy] = this.L.spawn;
    this.p = body(sx, sz, sy, this.L.space ? 'drift' : this.L.id === 'ice' ? 'ice' : 'ground');
    this.collide = b => { collide(this.L, b, T.bodyRadiusM); for (const s of this.src) if (s.solid) { const dx = b.x - s.x, dz = b.z - s.z, d = Math.hypot(dx, dz), R = s.solid + T.bodyRadiusM; if (d < R && d > 1e-4) { b.x = s.x + dx / d * R; b.z = s.z + dz / d * R; } } };

    // placement is fixed per chapter so that fellow travellers agree on it
    const pr = rng(hash(ch.title)), spots = this.L.spots.slice();
    const n = ch.src.length, pool = pr.shuffle(spots.slice(0, Math.min(spots.length, n + 4)));
    const order = []; let cur = { x: sx, z: sz };
    while (order.length < n) { pool.sort((a, b) => dist(a, cur) - dist(b, cur)); const s = pool.splice(order.length ? Math.min(1, pool.length - 1) : 0, 1)[0]; order.push(s); cur = s; }
    this.src = ch.src.map(([who, title, text], i) => ({ i, who, title, text, x: order[i].x, z: order[i].z, person: isPerson(who), solid: isPerson(who) ? 0.4 : 0.7, owner: 0, read: false, open: false, peer: null, yaw: Math.atan2(sx - order[i].x, sz - order[i].z) }));
    const rest = spots.filter(s => !order.includes(s));
    const hide = rest.filter(s => Math.hypot(s.x - sx, s.z - sz) > 6).reverse(); if (hide.length < ch.lore.length) hide.push(...rest.filter(s => !hide.includes(s)));
    this.lore = ch.lore.map(([title, text], i) => { const s = hide[(i * Math.max(1, Math.floor(hide.length / 8))) % Math.max(1, hide.length)] || spots[i]; return { i, title, text, x: s.x, z: s.z, got: false, known: !!((lore >> i) & 1) }; });
    this.loreMask = 0;
    this.motes = [];
    const nm = quick ? 4 : T.motesPerChapter; cur = { x: sx, z: sz };
    for (let i = 0; this.motes.length < nm && i < 60; i++) {
      const s = this.src[i % n], path = [cur, ...this.L.nav.path(cur.x, cur.z, s.x, s.z)];
      for (let k = 1; k < path.length && this.motes.length < nm; k++) {
        const a = path[k - 1], b = path[k], d = dist(a, b);
        for (let u = 3; u < d - 2 && this.motes.length < nm; u += 3.2) if ((i + Math.round(u)) % 2 === 0 || d < 8) this.motes.push({ x: a.x + (b.x - a.x) * u / d, z: a.z + (b.z - a.z) * u / d, got: false, pull: false });
      }
      cur = s; if (i > n * 2 && this.motes.length < nm) { const q = rest[i % Math.max(1, rest.length)] || s; this.motes.push({ x: q.x, z: q.z, got: false, pull: false }); }
    }
    this.moteN = 0; this.streak = 0; this.streakT = 0;

    const rp = this.L.nav.snap(sx + 2.2, sz - 2.5);
    this.rival = Object.assign(walker(rp.x, rp.z, sy), { key: racerFor(ch, this.f), f: other(this.f), wait: T.rivalStartDelayS, target: -1, lost: 0, pwT: 8 + this.r() * 6, claims: 0 });
    this.ins = T.insightStart + (this.f ? 1 : 0); this.cd = 0; this.focus = 0; this.fore = 0; this.daze = 0;
    this.reading = null; this.near = null; this.graceT = 0; this.graceS = null; this.bufT = 0; this.idleT = 0;
    this.P = null; this.D = null; this.result = null; this.claims = 0; this.learned = 0;
    this.roomK = clamp((this.L.bounds.r || Math.max(this.L.bounds.w, this.L.bounds.d)) / 20, 0.5, 1.2);
    this.openMore();
    if (snap) this.restore(snap);
  }

  // ------------------------------------------------------------ checkpoints
  // Everything needed to pick this chapter up again. A praxis restarts from its brief.
  snapshot() {
    if (this.ph === 'intro' || this.ph === 'done') return [];
    if (this.ph === 'praxis' && this.P.done) this.endPraxis(); // finished work is kept
    const mask = (a, f) => a.reduce((m, v, i) => (f(v) ? m | (1 << i) : m), 0), D = this.D, P = this.parts, at = this.ph === 'praxis' && this.from ? this.from : this.p;
    const stage = this.ph === 'praxis' ? 'brief' : this.ph;
    return packSnap({ ch: this.id, stage: STAGES.indexOf(stage), seed: this.seed, f: this.f, read: this.mask, mine: mask(this.src, s => s.owner === 1), theirs: mask(this.src, s => s.owner === 2),
      lore: this.loreMask, motes: mask(this.motes, m => m.got), x: at.x * 10, z: at.z * 10, rx: this.rival.x * 10, rz: this.rival.z * 10, ins: this.ins, claims: this.claims, rclaims: this.rival.claims, rscore: this.rscore,
      study: P.study, motesP: P.motes, loreP: P.lore, praxis: P.praxis, dialog: P.dialog, pk: (this.praxisK || 0) * 1000,
      k: D ? D.k + (D.shown ? 1 : 0) : 0, right: D?.right, rright: D?.rright, streak: D?.streak, wrong: this.wrong });
  }
  restore(o) {
    const bit = (m, i) => !!((m >> i) & 1), put = (b, x, z) => { const q = this.L.nav.snap(x / 10, z / 10); b.x = q.x; b.z = q.z; };
    this.resumed = true;
    this.src.forEach((s, i) => { s.read = bit(o.read, i); s.owner = bit(o.mine, i) ? 1 : bit(o.theirs, i) ? 2 : 0; s.open = s.read; if (s.owner === 1 && !s.read) s.revised = true; });
    this.lore.forEach((l, i) => { l.got = bit(o.lore, i); }); this.loreMask = o.lore;
    this.motes.forEach((m, i) => { m.got = bit(o.motes, i); }); this.moteN = this.motes.filter(m => m.got).length;
    put(this.p, o.x, o.z); put(this.rival, o.rx, o.rz); this.collide(this.p);
    this.ins = Math.min(T.insightMax, o.ins); this.claims = o.claims; this.rival.claims = o.rclaims; this.rscore = o.rscore;
    this.parts = { study: o.study, motes: o.motesP, lore: o.loreP, praxis: o.praxis, dialog: o.dialog };
    this.score = Object.values(this.parts).reduce((a, b) => a + b, 0);
    this.openMore(); this.t = 1;
    const ahead = this.src.filter(s => s.open && !s.read).sort((a, b) => dist(a, this.p) - dist(b, this.p))[0];
    if (ahead) this.p.yaw = Math.atan2(ahead.x - this.p.x, ahead.z - this.p.z);
    let stage = STAGES[o.stage];
    if (stage === 'study' && this.src.every(s => s.read)) stage = 'brief';
    if (this.id === TURN && o.f) this.f = o.f;
    if (stage === 'choose' && (this.id < TURN || this.id >= 58 || (this.id > TURN && this.f))) stage = 'dialog';
    if (stage === 'study' || stage === 'brief') return this.go(stage);
    this.praxisK = o.pk / 1000;
    if (stage === 'choose') return this.go('choose');
    this.duelDone = stage === 'outro';
    this.startDialog(this.def.kind === 'duel', o);
    if (stage === 'outro' && this.ph !== 'outro') { this.D.k = this.D.qs.length; this.D.shown = null; this.go('outro'); }
  }

  emit(type, o = {}) { this.ev.push({ type, ...o }); }
  go(ph) { this.ph = ph; this.phT = 0; this.bufT = 0; this.p.buf = 0; this.emit('phase', { ph }); }
  award(n, part, o = {}) { n = Math.round(n); this.score += n; this.parts[part] += n; this.emit('score', { n, part, ...o }); }
  get mask() { return this.src.reduce((m, s) => m | (s.read ? 1 << s.i : 0), 0); }
  get readN() { return this.src.filter(s => s.read).length; }
  get moving() { return (this.ph === 'study' && !this.reading) || (this.ph === 'praxis' && this.P.world && !this.P.lock && !this.P.done); }
  get powers() { return FACTIONS[this.f].powers; }

  openMore() {
    let open = this.src.filter(s => s.open && !s.read).length;
    for (const s of this.src) if (open < T.openWindow && !s.open) { s.open = true; open++; if (this.t > 0) this.emit('open', { i: s.i }); }
  }

  // Advance through the non-interactive beats.
  next() {
    if (this.ph === 'intro') this.go('study');
    else if (this.ph === 'study' && this.reading) this.close();
    else if (this.ph === 'brief') {
      if (this.def.kind === 'faction') return this.go('choose');
      if (this.def.kind === 'duel') return this.startDialog(true);
      this.from = { x: this.p.x, z: this.p.z };
      this.P = createPraxis(this.def, this); this.go('praxis');
    } else if (this.ph === 'dialog' && this.D.shown) this.nextQ();
    else if (this.ph === 'outro') this.finish();
  }
  choose(f) {
    if (this.ph !== 'choose' || (f !== RHETOR && f !== INCANTER)) return;
    this.f = this.chosen = f; this.ins = T.insightMax; this.cd = 0; this.parts.praxis += T.ptsPraxis; this.score += T.ptsPraxis; this.praxisK = 1;
    this.emit('chosen', { f }); this.afterChoice = true; this.startDialog(false);
  }
  skipPraxis() { if (this.ph === 'praxis' && !this.P.done) { this.p.cap = 0; this.p.boost = 1; this.P.finish(0.15, 'Skipped.'); this.P.score = 0; } }

  // ------------------------------------------------------------ frame
  update(dt, inp = emptyInput()) {
    this.t += dt; this.phT += dt;
    if (this.ph === 'study') this.study(dt, inp);
    else if (this.ph === 'praxis') {
      const P = this.P;
      if (P.world && !P.lock && !P.done) this.walk(dt, inp); else if (P.world) halt(this.p);
      stepPraxis(P, dt, inp);
      if (P.done && P.endT > (this.quick ? 0.3 : T.outroDelayS + 0.6)) this.endPraxis();
    } else if (this.ph === 'dialog') this.dialog(dt);
  }
  endPraxis() {
    const P = this.P;
    this.p.cap = 0; this.p.boost = 1; this.praxisK = P.score;
    this.award(T.ptsPraxis * P.score, 'praxis'); this.rscore += Math.round(T.ptsPraxis * clamp(T.rivalPraxis + P.r() * 0.2 + this.pace.acc, 0, 1));
    if (P.score > 0.6) this.gain(1);
    this.afterPraxis();
  }
  afterPraxis() { if (this.id > TURN && this.id < 58 && !this.f) this.go('choose'); else this.startDialog(false); }
  walk(dt, inp) { const out = move(this.p, inp, dt, this.collide); for (const e of out) this.emit(e); }
  gain(n) { const o = this.ins; this.ins = Math.min(T.insightMax, this.ins + n); if (this.ins > o) this.emit('insight'); }

  study(dt, inp) {
    if (this.reading) { this.reading.t += dt; return; } // the race waits while you read
    this.cd = Math.max(0, this.cd - dt); this.focus = Math.max(0, this.focus - dt); this.fore = Math.max(0, this.fore - dt); this.daze = Math.max(0, this.daze - dt);
    this.p.boost = this.focus > 0 ? T.focusBoost : 1;
    this.walk(dt, inp);
    const b = this.p;
    // motes
    this.streakT -= dt; if (this.streakT <= 0) this.streak = 0;
    for (const m of this.motes) {
      if (m.got) continue; const d = dist(b, m);
      if (FEEL.pull && d < T.motePullM) m.pull = true;
      if (m.pull) { const k = Math.min(1, dt * 14 + 0.05); m.x += (b.x - m.x) * k; m.z += (b.z - m.z) * k; }
      if (d < (FEEL.pull ? 0.7 : T.moteRadiusM)) {
        m.got = true; this.moteN++; this.streak++; this.streakT = T.streakResetS;
        this.award(T.ptsMote, 'motes', { x: m.x, z: m.z, quiet: true }); this.emit('mote', { x: m.x, z: m.z, streak: this.streak });
        if (this.moteN % T.motesPerInsight === 0) this.gain(1);
      }
    }
    for (const l of this.lore) if (!l.got && dist(b, l) < T.loreRadiusM) {
      l.got = true; this.loreMask |= 1 << l.i; const k = this.mult();
      this.award(T.ptsLore * k, 'lore', { x: l.x, z: l.z }); this.gain(1); this.learned++; this.emit('lore', { i: l.i, x: l.x, z: l.z });
    }
    // reach, with a little grace after stepping away and a buffer before arriving
    let best = null, bd = T.reachM;
    for (const s of this.src) if (s.open && !s.read) { const d = dist(b, s) - s.solid * 0.5; if (d < bd) { bd = d; best = s; } }
    if (best) { this.graceS = best; this.graceT = FEEL.grace ? T.reachGraceMs / 1000 : 0; }
    else if ((this.graceT -= dt) > 0 && this.graceS && !this.graceS.read) best = this.graceS;
    this.near = best;
    if (inp.act) { if (best) this.study1(best); else if (FEEL.buffer) this.bufT = T.inputBufferMs / 1000; else this.emit('refuse'); }
    else if (this.bufT > 0) { this.bufT -= dt; if (best) { this.bufT = 0; this.study1(best); } else if (this.bufT <= 0) this.emit('refuse'); }
    if (this.reading) return;
    if (inp.p1) this.power(0); if (inp.p2) this.power(1);
    this.idleT += dt;
    if (this.idleT > T.hintAfterS) { this.idleT = 0; this.emit('hint'); }
    this.race(dt);
  }
  mult() { return this.fore > 0 ? 2 : 1; }

  study1(s) {
    halt(this.p); this.idleT = 0; this.near = null; this.graceS = null;
    s.read = true; const k = this.mult(), first = (!s.owner && !s.peer) || !!s.revised;
    if (!s.owner) s.owner = 1;
    if (first && !s.revised) { this.claims++; this.gain(1); this.rscore += Math.round(T.ptsLate * 0.75); }
    this.learned++;
    this.award((s.revised ? T.ptsLate : first ? T.ptsFirst : T.ptsLate) * k, 'study', { x: s.x, z: s.z });
    this.p.yaw = Math.atan2(s.x - this.p.x, s.z - this.p.z);
    this.reading = { s, t: 0, first };
    if (this.rival.target === s.i) { this.rival.target = -1; this.rival.path = null; this.rival.wait = 0.8; }
    this.emit('read', { i: s.i, first, x: s.x, z: s.z });
    this.roomK = clamp((this.L.bounds.r || Math.max(this.L.bounds.w, this.L.bounds.d)) / 20, 0.5, 1.2);
    this.openMore();
  }
  close() {
    this.reading = null; this.emit('closed');
    if (this.src.every(s => s.read)) { this.focus = this.fore = this.daze = 0; this.p.boost = 1; this.go('brief'); }
  }

  race(dt) {
    const R = this.rival;
    if (R.lost > 0) { R.lost -= dt; R.speed = 0; R.yaw += dt * 1.5; return; }
    if (R.f && (R.pwT -= dt) <= 0) { R.pwT = T.rivalPowerS + this.r() * 8; this.rivalPower(); }
    if (R.wait > 0) { R.wait -= dt; R.speed = 0; return; }
    if (R.target < 0) {
      const c = this.src.filter(s => s.open && !s.owner).sort((a, b) => dist(a, R) - dist(b, R));
      if (!c.length) { R.speed = 0; R.wait = 0.5; return; }
      // leave the very first source of the game to the player
      const s = this.id === 0 && !this.readN && c.length > 1 ? c[1] : c[0];
      R.target = s.i; const d = dist(R, s) || 1; goTo(R, this.L, s.x + (R.x - s.x) / d * 1.6, s.z + (R.z - s.z) / d * 1.6);
    }
    const lead = FEEL.rubber ? clamp((this.claims - R.claims) * 0.04, -T.rivalRubber, T.rivalRubber) : 0;
    const sp = T.rivalSpeedMps * this.pace.rival * (1 + lead + this.ch.part * T.rivalRampPerPart) * (this.L.space ? 1.15 : 1);
    if (follow(R, sp, dt)) {
      const s = this.src[R.target]; R.target = -1; R.wait = T.rivalDwellS * this.pace.dwell * this.roomK;
      if (s && !s.owner) { s.owner = 2; R.claims++; this.rscore += T.ptsFirst; R.yaw = Math.atan2(s.x - R.x, s.z - R.z); this.emit('rivalClaim', { i: s.i, x: s.x, z: s.z }); }
    }
  }
  rivalPower() {
    const R = this.rival;
    if (R.f === RHETOR) { this.daze = T.dazeS; this.emit('rivalPower', { key: 'misdirect', f: R.f }); }
    else if (R.f === INCANTER && R.target >= 0) {
      const s = this.src[R.target], d = dist(R, s); if (d < 6) { R.pwT = 3; return; }
      const k = Math.min(T.shiftRangeM * 0.7, d - 2) / d, q = this.L.nav.snap(R.x + (s.x - R.x) * k, R.z + (s.z - R.z) * k), ox = R.x, oz = R.z;
      R.x = q.x; R.z = q.z; goTo(R, this.L, s.x + (ox - s.x) / d * 1.6, s.z + (oz - s.z) / d * 1.6); this.emit('rivalPower', { key: 'shift', f: R.f, x: ox, z: oz });
    } else R.pwT = 3;
  }

  // ------------------------------------------------------------ powers
  reviseTarget() { let best = null, bd = T.reviseRangeM; for (const s of this.src) if (s.owner === 2 && dist(this.p, s) < bd) { bd = dist(this.p, s); best = s; } return best; }
  canPower(k) {
    const pw = this.powers[k]; if (!pw || this.ins < pw.cost || this.cd > 0) return false;
    if (this.ph === 'study') {
      if (this.reading) return false;
      if (pw.key === 'revise') return !!this.reviseTarget();
      if (pw.key === 'misdirect') return this.rival.lost <= 0;
      if (pw.key === 'foresee') return this.fore <= 0;
      if (pw.key === 'focus') return this.focus <= 0;
      return true;
    }
    if (this.ph === 'dialog') {
      const D = this.D;
      if (pw.key === 'revise' && D.shown) return !D.shown.ok && !D.revised;
      if (D.shown) return false;
      if (pw.key === 'revise' || pw.key === 'focus') return D.struck === 0;
      if (pw.key === 'misdirect') return !D.rivalIn;
      if (pw.key === 'foresee') return !D.shield;
      if (pw.key === 'shift') return !D.conv;
    }
    return false;
  }
  whyNot(k) {
    const pw = this.powers[k]; if (!pw) return '';
    if (this.ins < pw.cost) return 'Not enough insight'; if (this.cd > 0) return 'Recovering';
    if (pw.key === 'revise' && this.ph === 'study') return 'No rival claim nearby'; return 'Not now';
  }
  power(k) {
    if (!this.canPower(k)) { if (this.powers[k]) this.emit('refuse', { why: this.whyNot(k), k }); return false; }
    const F = FACTIONS[this.f], pw = F.powers[k], b = this.p, R = this.rival;
    this.ins -= pw.cost; this.cd = this.ph === 'dialog' ? 0 : F.cooldown;
    const e = { key: pw.key, f: this.f, x: b.x, z: b.z };
    if (this.ph === 'study') {
      if (pw.key === 'focus') this.focus = T.focusTimeS;
      else if (pw.key === 'revise') { const s = this.reviseTarget(); s.owner = 1; this.claims++; R.claims--; this.rscore = Math.max(0, this.rscore - T.ptsFirst); this.award(s.read ? T.ptsFirst - T.ptsLate : T.ptsFirst, 'study', { x: s.x, z: s.z }); if (!s.read) s.revised = true; Object.assign(e, { tx: s.x, tz: s.z, i: s.i }); }
      else if (pw.key === 'misdirect') { R.lost = T.misdirectTimeS; Object.assign(e, { tx: R.x, tz: R.z }); }
      else if (pw.key === 'foresee') { this.fore = T.foresightTimeS; }
      else if (pw.key === 'shift') {
        // toward the nearest open source roughly ahead, else straight on
        let dx = Math.sin(b.yaw), dz = Math.cos(b.yaw), len = T.shiftRangeM, bs = 1e9;
        for (const s of this.src) if (s.open && !s.read) { const d = dist(b, s); if (d < 4) continue; const ux = (s.x - b.x) / d, uz = (s.z - b.z) / d, dot = ux * dx + uz * dz; const sc = d * (2 - dot); if (dot > 0.3 && sc < bs) { bs = sc; e.ux = ux; e.uz = uz; len = Math.min(T.shiftRangeM, d - 2); } }
        if (e.ux !== undefined) { dx = e.ux; dz = e.uz; }
        const q = this.L.nav.snap(b.x + dx * len, b.z + dz * len); b.x = q.x; b.z = q.z; this.collide(b); e.tx = b.x; e.tz = b.z;
      }
    } else {
      const D = this.D; e.dialog = true;
      if (pw.key === 'revise' && D.shown) { if (D.shown.slot >= 0) D.struck |= 1 << D.shown.slot; D.shown = null; D.revised = true; D.t = Math.min(D.t, D.dur * 0.5); this.wrong--; }
      else if (pw.key === 'revise' || pw.key === 'focus') this.strike();
      else if (pw.key === 'misdirect') D.rivalAt += T.delayRivalS;
      else if (pw.key === 'foresee') D.shield = true;
      else if (pw.key === 'shift') D.conv = true;
    }
    this.emit('power', e); return true;
  }

  // ------------------------------------------------------------ dialog
  startDialog(duel, o = null) {
    halt(this.p);
    let qs = this.ch.qs.map((q, i) => ({ q, ch: this.id, i }));
    if (duel) { // draw on what came before
      const prior = []; for (let c = Math.max(0, this.id - 6); c < this.id; c++) CHAPTERS[c].qs.forEach((q, i) => prior.push({ q, ch: c, i }));
      qs = qs.concat(rng(this.seed * 31 + this.id).shuffle(prior).slice(0, T.duelExtra));
    }
    if (this.quick) qs = qs.slice(0, duel ? 2 : 1);
    this.D = { qs, k: -1, duel, who: this.ch.rival, right: 0, rright: 0, streak: 0 };
    this.right = 0; this.wrong = 0; this.cd = 0;
    // face the interlocutor
    const b = this.p; let spot = null;
    for (let i = 0; i < 16 && !spot; i++) { const a = b.yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.4, x = b.x + Math.sin(a) * 3, z = b.z + Math.cos(a) * 3; if (this.L.nav.ok(x, z) && this.L.nav.clear(b.x, b.z, x, z) && !this.src.some(s => Math.hypot(s.x - x, s.z - z) < 1.5)) spot = { x, z }; }
    this.D.at = spot || this.L.nav.snap(b.x + Math.sin(b.yaw) * 3, b.z + Math.cos(b.yaw) * 3);
    b.yaw = Math.atan2(this.D.at.x - b.x, this.D.at.z - b.z);
    if (o) { Object.assign(this.D, { k: Math.min(o.k, qs.length) - 1, right: o.right, rright: o.rright, streak: o.streak }); this.right = o.right; this.wrong = o.wrong; }
    this.go('dialog'); this.nextQ();
  }
  nextQ() {
    const D = this.D;
    if (++D.k >= D.qs.length) {
      if (D.duel && !this.duelDone) { this.duelDone = true; this.praxisK = D.right / D.qs.length; this.award(T.ptsPraxis * this.praxisK, 'praxis'); this.rscore += Math.round(T.ptsPraxis * D.rright / D.qs.length); }
      D.shown = null; return this.go('outro');
    }
    const Q = D.qs[D.k], ord = orderOf(this.seed * 31 + Q.ch, Q.i + D.k);
    Object.assign(D, { q: Q.q[0], opts: ord.map(i => Q.q[1 + i]), ok: ord.indexOf(0), why: Q.q[4], t: 0, dur: this.pace.timer ? T.answerTimeS * this.pace.timer * (D.duel ? 0.8 : 1) : 0,
      hold: 0, struck: 0, shield: false, conv: false, shown: null, revised: false, rivalIn: false, rivalOk: this.r() < clamp(T.rivalAccuracy + this.pace.acc + (D.duel ? 0.1 : 0), 0.2, 0.95),
      rivalAt: this.r.range(T.rivalAnswerMinS, T.rivalAnswerMaxS) * this.pace.dwell * (D.duel ? 0.8 : 1) });
    this.emit('ask', { k: D.k });
  }
  strike() { const D = this.D; const w = [0, 1, 2].filter(i => i !== D.ok && !((D.struck >> i) & 1)); if (w.length) D.struck |= 1 << this.r.pick(w); }
  dialog(dt) {
    const D = this.D;
    if (D.shown) { D.shown.t += dt; return; }
    if (D.hold > 0 && D.t < 0.5) { D.hold -= dt; return; } // let the question be spoken
    D.t += dt;
    if (!D.rivalIn && D.t >= D.rivalAt) { D.rivalIn = true; this.emit('rivalAnswered'); }
    if (D.dur && D.t >= D.dur) this.answer(-1);
  }
  answer(slot) {
    const D = this.D; if (this.ph !== 'dialog' || D.shown || (slot >= 0 && (D.struck >> slot) & 1)) return;
    const ok = slot === D.ok;
    if (!ok && slot >= 0 && D.shield) { D.shield = false; D.struck |= 1 << slot; this.emit('saved', { slot }); return; }
    let pts = 0;
    if (ok) {
      D.right++; this.right++; D.streak++; this.learned++;
      const sp = D.dur ? T.ptsSpeed * clamp(1 - D.t / D.dur, 0, 1) : T.ptsSpeed / 2;
      pts = Math.round((T.ptsAnswer + sp + (D.rivalIn ? 0 : T.ptsStreak) + T.ptsStreak * (D.streak - 1)) * (D.conv ? T.convergeK : D.shield ? T.foreseeK : 1) * (D.revised ? T.againK : 1));
      this.award(pts, 'dialog'); this.gain(1);
    } else { this.wrong++; D.streak = 0; }
    if (!D.scored || D.scored !== D.k + 1) { D.scored = D.k + 1; if (D.rivalOk) { D.rright++; this.rscore += T.ptsAnswer + Math.round(T.ptsSpeed * 0.5); } }
    D.shown = { slot, ok, pts, t: 0, first: !D.rivalIn };
    this.emit('answer', { k: D.k, ok, slot, pts, streak: D.streak });
  }

  finish() {
    if (this.result) return;
    const D = this.D, n = this.src.length;
    const k = 0.3 * Math.min(1, this.claims / n / 0.7) + 0.3 * (this.praxisK ?? 0) + 0.4 * (D.right / D.qs.length);
    const won = this.score >= this.rscore;
    const grade = k > 0.72 && won ? 3 : k > 0.45 || won ? 2 : 1;
    this.result = { id: this.id, score: Math.min(99999, this.score), rscore: this.rscore, won, grade, lore: this.loreMask, f: this.chosen, parts: this.parts, right: D.right, total: D.qs.length, claims: this.claims, n, praxis: this.praxisK ?? 0, rival: this.rival.key };
    this.go('done'); this.emit('end', this.result);
  }

  // ------------------------------------------------------------ autopilot
  auto(dt) {
    const inp = this._in || (this._in = emptyInput()); Object.assign(inp, emptyInput());
    const A = this._a || (this._a = { t: 0, wait: 0 });
    const pause = this.autoWait ?? 0.4;
    if (this.ph === 'intro' || this.ph === 'brief' || this.ph === 'outro') { if (this.phT > pause) this.next(); }
    else if (this.ph === 'choose') { if (this.phT > pause) this.choose(this.autoF || INCANTER); }
    else if (this.ph === 'study') {
      if (this.reading) { if (this.reading.t > (this.autoRead ?? pause)) this.close(); return inp; }
      const open = this.src.filter(s => s.open && !s.read).sort((a, b) => (dist(a, this.p) + (a.owner ? 8 : 0)) - (dist(b, this.p) + (b.owner ? 8 : 0)));
      const s = open[0]; if (!s) return inp;
      if (this.near) { inp.act = true; return inp; }
      if (A.s !== s || (A.t -= dt) < 0) { A.s = s; A.path = this.L.nav.path(this.p.x, this.p.z, s.x, s.z); A.t = 2; }
      while (A.path.length > 1 && dist(this.p, A.path[0]) < 0.6) A.path.shift();
      const t = A.path[0] || s, dx = t.x - this.p.x, dz = t.z - this.p.z, d = Math.hypot(dx, dz) || 1;
      inp.x = dx / d; inp.z = dz / d; inp.sprint = dist(this.p, s) > 12 && this.p.stam > 30;
      if (this.f && this.phT > 3) for (let k = 0; k < 2; k++) if (this.canPower(k) && (this.powers[k].key !== 'shift' || dist(this.p, s) > 10)) { inp[k ? 'p2' : 'p1'] = true; break; }
    } else if (this.ph === 'praxis' && !this.P.done) this.P.auto(inp, dt);
    else if (this.ph === 'dialog') { const D = this.D; if (D.shown) { if (D.shown.t > pause) this.next(); } else if (D.t > pause) this.answer(D.ok); }
    return inp;
  }
  get rivalName() { return shortName(this.rival.key); }
}
