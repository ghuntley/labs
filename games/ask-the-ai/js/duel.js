// One interviewer against one evasive chatbot. Pure, deterministic, fixed step.
import { T, FEEL, clamp } from './tuning.js';
import { ROUNDS, LIVE_ROUND, DIFFS, LINE_COUNT, SHORT_COUNT, BAIT_COUNT, rng, baseMods, streakMul } from './rules.js';

export class Duel {
  constructor(o = {}) {
    this.seed = (o.seed ?? 1) >>> 0;
    this.r = rng(this.seed);
    this.round = o.round ?? 0;
    this.live = !!o.live;
    this.def = o.def ?? (this.live ? LIVE_ROUND : ROUNDS[this.round]);
    this.diff = DIFFS[o.diff] ?? DIFFS.normal;
    this.mods = baseMods(o.perks);
    this.kinds = [...(o.kinds ?? this.def.kinds)];
    this.maxHp = Math.round(o.hp ?? this.def.hp * this.diff.hp);
    this.hp = this.maxHp;
    this.air = o.air ?? this.def.air + this.mods.air;
    // Overtime perks can start above the usual ceiling; a bonus must never cost time.
    this.airCap = Math.max(T.airtimeMaxSec, this.air);
    this.t = 0;
    this.phase = 'intro';
    this.phaseT = o.intro ?? T.introSec;
    this.introLen = this.phaseT;
    this.ex = null;
    this.gap = T.firstGapSec;
    this.clutter = [];
    this.uid = 0;
    this.score = 0;
    this.streak = 0;
    this.saved = 0; this.savedT = 0;
    this.heat = Math.min(T.heatMax, this.mods.startHeat);
    this.grillT = 0;
    this.shields = this.mods.shields;
    this.gasped = false;
    this.comebackReady = false;
    this.events = [];
    this.buffer = null;
    this.lastPress = -9;
    this.count = 0;
    this.sinceSpecial = 0;
    this.lastSpecial = '';
    this.seen = {};
    this.recent = [];
    this.bags = {};
    this.slipClock = T.slipEverySec * 0.6;
    this.popClock = T.popupEverySec * 0.7;
    this.phase2 = false;
    this.hold = false; // live: a group event or red tape has the floor
    this.script = o.script ? [...o.script] : null; // forced exchanges, for teaching and capture
    this.teach = !!o.teach;
    this.frozen = false;
    this.pin = null;
    this.won = false;
    this.stats = { hits: 0, gotchas: 0, misses: 0, timeouts: 0, best: 0, slips: 0, swats: 0, popped: 0, baits: 0, baited: 0,
      chains: 0, decoys: 0, reads: 0, swerves: 0, grills: 0, rescued: 0, pin: 0, wrong: [0, 0, 0, 0], faced: [0, 0, 0, 0] };
    if (this.phaseT <= 0) this.begin();
  }

  emit(type, d = {}) { this.events.push({ type, t: this.t, ...d }); }
  get over() { return this.phase === 'over'; }
  get grilling() { return this.grillT > 0; }
  get mul() { return streakMul(this.streak) * (this.grilling ? T.grillPtsMul : 1); }
  get canGrill() { return !this.live && this.phase === 'play' && this.heat >= T.heatMax && !this.grilling; }

  begin() {
    this.phase = 'play'; this.phaseT = 0;
    this.emit('begin');
  }

  // ------------------------------------------------------------ input
  // Counter 0..3. During a decoy it picks that copy; during the finisher it pins.
  press(k) {
    if (this.phase === 'pin') return this.strike();
    if (this.phase === 'intro') return this.nope(k, 'wait');
    if (this.phase !== 'play') return false;
    if (this.hold) return this.nope(k, 'hold');
    const ex = this.ex;
    if (!ex || ex.done) {
      if (ex && ex.done && !this.grilling && ex.after >= T.skipReactAfterSec) { this.hurry(); return true; }
      if (ex && ex.done) return false; // the tail of the last answer: swallow quietly
      return this.nope(k, 'wait');
    }
    if (this.t - this.lastPress < T.repeatGuardSec && ex.type !== 'chain') return false;
    if (ex.type !== 'decoy' && !this.kinds.includes(k)) return this.nope(k, 'locked');
    if (ex.type === 'decoy' && k > 2) return this.nope(k, 'locked');
    if (ex.t < T.minReadSec && !ex.links) {
      if (FEEL.inputBuffer) { this.buffer = { k, at: this.t }; return true; }
    }
    this.lastPress = this.t;
    this.answer(k);
    return true;
  }
  nope(k, why) { this.emit('nope', { k, why }); return false; }
  hurry() {
    if (this.ex?.done) { this.ex = null; this.gap = Math.min(this.gap, 0.08); this.emit('hurry'); }
  }

  // Catch a slip or swat a pop-up. Without an id, take the most urgent.
  grab(id) {
    if (this.phase === 'pin') return this.strike();
    if (this.phase !== 'play') return false;
    if (this.hold) return this.nope(4, 'hold');
    let c = id != null ? this.clutter.find(c => c.id === id) : this.urgent();
    if (!c) {
      if (this.ex?.done && this.ex.after >= T.skipReactAfterSec) { this.hurry(); return true; }
      return this.nope(4, 'empty');
    }
    this.clutter.splice(this.clutter.indexOf(c), 1);
    if (c.type === 'slip') {
      this.stats.slips++;
      const dmg = T.slipDmg * this.mods.slipMul;
      this.addAir(T.slipGainSec);
      const pts = this.points(T.slipPts * this.mods.slipMul);
      this.addHeat(T.heatSlip);
      this.emit('slip', { c, pts, dmg });
      this.damage(dmg, 'slip');
    } else {
      this.stats.swats++;
      this.addAir(this.mods.swatAir);
      const pts = this.points(T.swatPts);
      this.addHeat(T.heatSwat);
      this.emit('swat', { c, pts, dmg: this.mods.swatDmg });
      if (this.mods.swatDmg) this.damage(this.mods.swatDmg, 'swat');
    }
    return true;
  }
  urgent() {
    let best = null;
    for (const c of this.clutter) if (!best || c.life - c.t < best.life - best.t) best = c;
    return best;
  }

  grill() {
    if (!this.canGrill) return this.phase === 'play' ? this.nope(5, 'cold') : false;
    this.heat = 0;
    this.startGrill(T.grillSec + this.mods.grill);
    return true;
  }
  startGrill(sec) {
    this.grillT = sec; this.grillLen = sec;
    this.stats.grills++;
    this.clutter = this.clutter.filter(c => c.type === 'slip');
    this.ex = null; this.gap = 0.45; this.buffer = null;
    this.emit('grill', { sec });
  }
  stopGrill() {
    if (!this.grilling) return;
    this.grillT = 0;
    if (this.ex?.grill && !this.ex.done) { this.ex = null; this.gap = 0.6; }
    this.emit('grillEnd');
  }

  // ------------------------------------------------------------ helpers
  points(base) {
    const p = Math.round(base * this.mul);
    this.score = Math.min(T.maxScore, this.score + p);
    return p;
  }
  addAir(s) { if (!this.live && s > 0) this.air = Math.min(this.airCap, this.air + s); }
  addHeat(h) {
    if (this.grilling) return;
    const was = this.heat;
    this.heat = clamp(this.heat + h * this.mods.heatMul, 0, T.heatMax);
    if (this.live) this.emit('heat', { h: Math.round(h) });
    else if (was < T.heatMax && this.heat >= T.heatMax) this.emit('heatFull');
  }
  bump(n = 1) {
    this.streak += n;
    this.stats.best = Math.max(this.stats.best, this.streak);
    if (this.streak % 5 === 0) this.emit('streak', { n: this.streak });
  }
  damage(d, src) {
    d *= 1 + Math.min(this.streak, T.streakDmgCap) * T.streakDmgStep;
    if (this.live) { this.emit('dmg', { d, src }); return d; }
    this.hp = Math.max(0, this.hp - d);
    if (this.def.finale && !this.phase2 && this.hp <= this.maxHp / 2 && this.hp > 0) {
      this.phase2 = true;
      this.emit('phase2');
    }
    if (this.hp <= 0 && this.phase === 'play') this.startPin();
    return d;
  }
  heal(d) {
    if (this.live) { this.emit('heal', { d }); return; }
    this.hp = Math.min(this.maxHp, this.hp + d);
  }
  // Returns the seconds actually lost.
  penalise(cost) {
    if (this.shields > 0) { this.shields--; this.emit('shield', { left: this.shields }); return 0; }
    if (this.mods.comeback) this.comebackReady = true;
    if (FEEL.streakRescue && this.streak >= 4) { this.saved = Math.floor(this.streak / 2); this.savedT = T.rescueWindowSec; }
    this.streak = 0;
    if (!this.live) this.heat = Math.max(0, this.heat - T.heatMissLoss);
    if (this.live) { this.emit('fault'); return 0; }
    let lost = cost * this.diff.cost;
    if (FEEL.lastGasp && !this.gasped && this.air - lost <= 0.5 && this.air > 0) {
      this.gasped = true;
      lost = Math.max(0, this.air - T.lastGaspSec);
      if (this.air < T.lastGaspSec) this.air = T.lastGaspSec;
      this.emit('gasp');
    }
    this.air = Math.max(0, this.air - lost);
    return lost;
  }

  draw(bag, n) {
    let b = this.bags[bag];
    if (!b || !b.length) {
      b = this.bags[bag] = Array.from({ length: n }, (_, i) => i);
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
      if (this.bags[bag + 'last'] === b[n - 1]) [b[0], b[n - 1]] = [b[n - 1], b[0]];
    }
    const v = b.pop();
    this.bags[bag + 'last'] = v;
    return v;
  }
  pickKind(not = -1) {
    const pool = this.kinds.filter(k => k !== not);
    if (!pool.length) return this.kinds[0];
    // Favour whatever has been quiet, and never three in a row.
    const w = pool.map(k => {
      const [a, b] = [this.recent.at(-1), this.recent.at(-2)];
      let x = 1;
      if (a === k) x = b === k ? 0.05 : 0.55;
      if (!this.recent.slice(-4).includes(k)) x = 1.8;
      if (k === this.def.fresh && this.count < 8) x *= 1.8;
      return x;
    });
    let roll = this.r() * w.reduce((s, x) => s + x, 0);
    for (let i = 0; i < pool.length; i++) { roll -= w[i]; if (roll <= 0) return pool[i]; }
    return pool.at(-1);
  }

  // ------------------------------------------------------------ exchanges
  chooseType() {
    if (this.script?.length) return this.script.shift();
    if (this.grilling) return { type: 'dodge' };
    if (this.teach && this.count < this.kinds.length) return { type: 'dodge', kind: this.kinds[this.count % this.kinds.length], lesson: true };
    if (this.def.fresh !== undefined && this.count === 0 && !this.live) return { type: 'dodge', kind: this.def.fresh, lesson: this.teachNew };
    const sp = this.def.specials;
    const names = Object.keys(sp);
    // Each round shows off its new tricks early, one at a time.
    const debut = this.def.debut ?? [];
    const due = debut.findIndex((n, i) => !this.seen[n] && this.count >= 2 + i * 3);
    if (due >= 0 && this.sinceSpecial >= 1) return { type: debut[due] };
    if (debut.some(n => !this.seen[n])) return { type: 'dodge' };
    if (this.count >= 2 && this.sinceSpecial >= 1) {
      let roll = this.r() / (this.phase2 ? 1.35 : 1);
      for (const n of names) {
        roll -= sp[n];
        if (roll < 0) return n === this.lastSpecial && n !== 'swerve' ? { type: 'dodge' } : { type: n };
      }
    }
    return { type: 'dodge' };
  }

  next(force) {
    const pick = force ?? this.chooseType();
    const type = pick.type;
    const fuseMul = this.diff.fuse * this.mods.fuse * (this.phase2 ? 0.92 : 1);
    const goldW = T.goldWidthSec * this.def.gold * this.diff.gold * this.mods.gold;
    const ex = { id: ++this.uid, type, t: 0, done: false, after: 0, first: !this.seen[type], lesson: !!pick.lesson };
    this.seen[type] = (this.seen[type] ?? 0) + 1;
    const kind = pick.kind ?? this.pickKind();
    ex.kind = kind;
    ex.line = pick.line ?? this.draw('l' + kind, LINE_COUNT);
    ex.v = Math.floor(this.r() * 1000);
    const fuse = this.def.fuse * fuseMul;
    if (type === 'dodge') {
      if (this.grilling) {
        ex.grill = true; ex.fuse = T.grillFuseSec * Math.max(1, this.diff.fuse); ex.short = this.draw('s' + kind, SHORT_COUNT);
        ex.g0 = 0.25; ex.g1 = ex.fuse;
      } else {
        ex.fuse = fuse;
        const at = fuse * (T.goldAtMin + this.r() * (T.goldAtMax - T.goldAtMin));
        ex.g0 = Math.max(0.7, at - goldW / 2); ex.g1 = ex.g0 + goldW;
      }
    } else if (type === 'swerve') {
      ex.fake = kind;
      ex.fakeLine = ex.line;
      ex.kind = pick.to ?? this.pickKind(kind);
      ex.line = pick.toLine ?? this.draw('l' + ex.kind, LINE_COUNT);
      ex.turn = T.swerveAtSec * (ex.first ? 1.25 : 1);
      ex.turned = false;
      ex.g0 = ex.turn + T.swerveGoldDelaySec + this.r() * 0.3; ex.g1 = ex.g0 + goldW;
      ex.fuse = ex.turn + fuse * 0.9;
    } else if (type === 'poker') {
      ex.reveal = T.pokerRevealSec * (this.diff.fuse > 1 ? 1.3 : 1);
      ex.g0 = 0; ex.g1 = ex.reveal;
      ex.fuse = ex.reveal + fuse * 0.75;
    } else if (type === 'bait') {
      ex.line = pick.line ?? this.draw('bait', BAIT_COUNT);
      ex.fuse = T.baitSec; ex.g0 = ex.g1 = -1;
    } else if (type === 'chain') {
      const n = pick.links?.length ?? (this.phase2 || this.round >= 4 ? 4 : 3);
      ex.links = [];
      let prev = -1;
      for (let i = 0; i < n; i++) {
        const k = pick.links?.[i] ?? this.pickKind(prev);
        ex.links.push({ kind: k, short: this.draw('s' + k, SHORT_COUNT), hit: false });
        prev = k;
      }
      ex.at = 0; ex.kind = ex.links[0].kind;
      ex.fuse = (T.chainBaseSec + T.chainPerLinkSec * n) * fuseMul; ex.g0 = ex.g1 = -1;
    } else if (type === 'decoy') {
      ex.real = pick.real ?? Math.floor(this.r() * 3);
      ex.fuse = T.decoySec * fuseMul * (ex.first ? 1.3 : 1); ex.g0 = ex.g1 = -1;
    }
    if (ex.first && type !== 'dodge' && !this.live) ex.fuse += 0.8;
    if (type !== 'decoy' && type !== 'bait') { this.recent.push(ex.kind); this.stats.faced[ex.kind]++; }
    if (this.recent.length > 8) this.recent.shift();
    if (type === 'dodge') this.sinceSpecial++; else { this.sinceSpecial = 0; this.lastSpecial = type; }
    this.count++;
    this.ex = ex;
    this.emit('ask', { ex });
    return ex;
  }

  // The family currently showing, or -1 while hidden.
  showing(ex = this.ex) {
    if (!ex) return -1;
    if (ex.type === 'swerve' && !ex.turned) return ex.fake;
    if (ex.type === 'poker' && ex.t < ex.reveal) return -1;
    return ex.kind;
  }
  inGold(ex = this.ex) {
    if (!ex || ex.g1 < 0) return false;
    const g = FEEL.goldGrace ? T.goldGraceSec : 0;
    return ex.t >= ex.g0 - g && ex.t <= ex.g1 + g;
  }

  close(result, sec, d = {}) {
    const ex = this.ex;
    ex.done = true; ex.result = result; ex.after = 0; ex.hold = sec;
    Object.assign(ex, d);
  }

  answer(k) {
    const ex = this.ex;
    switch (ex.type) {
      case 'bait': {
        this.stats.baited++; this.stats.misses++;
        const lost = this.penalise(T.baitCostSec);
        this.close('miss', T.reactMissSec, { k });
        this.emit('miss', { ex, k, lost, why: 'bait' });
        return;
      }
      case 'decoy': {
        if (ex.t < T.decoyTellSec * 0.5) { this.buffer = null; this.nope(k, 'wait'); return; }
        if (k === ex.real) {
          this.stats.decoys++; this.stats.hits++;
          this.bump();
          const pts = this.points(T.decoyPts);
          this.addHeat(T.heatSpecial); this.addAir(T.gotchaGainSec);
          this.close('gotcha', T.reactChainSec, { k });
          const dmg = this.boost(T.decoyDmg * this.mods.special);
          this.emit('hit', { ex, k, q: 2, pts, dmg, special: 'decoy' });
          this.damage(dmg, 'special');
        } else this.miss(k, 'decoy');
        return;
      }
      case 'chain': {
        const link = ex.links[ex.at];
        if (k !== link.kind) {
          this.stats.misses++; this.stats.wrong[link.kind]++;
          const lost = this.penalise(T.chainMissCostSec);
          ex.t = Math.min(ex.fuse - 0.4, ex.t + 0.3);
          this.emit('miss', { ex, k, lost, why: 'link' });
          return;
        }
        link.hit = true; ex.at++;
        if (ex.at < ex.links.length) {
          ex.kind = ex.links[ex.at].kind;
          const pts = this.points(T.linkPts);
          this.emit('link', { ex, k, pts, i: ex.at - 1 });
          this.damage(T.chainLinkDmg * this.mods.special, 'link');
          return;
        }
        this.stats.chains++; this.stats.hits++;
        this.bump(2);
        const pts = this.points(T.chainPts);
        this.addHeat(T.heatSpecial); this.addAir(T.gotchaGainSec * 1.5);
        this.close('gotcha', T.reactChainSec, { k });
        const dmg = this.boost((T.chainLinkDmg + T.chainDoneDmg) * this.mods.special);
        this.emit('hit', { ex, k, q: 2, pts, dmg, special: 'chain' });
        this.damage(dmg, 'special');
        return;
      }
      case 'swerve':
        if (!ex.turned) {
          if (k !== ex.fake) return this.miss(k, 'wrong', ex.fake);
          if (this.mods.quick) return this.land(k, 2, 'quick');
          // Cut the bluff short: a glancing blow.
          return this.land(k, 0);
        }
        break;
    }
    if (k !== ex.kind) return this.miss(k, 'wrong', ex.kind);
    let q = this.inGold(ex) ? 2 : 1;
    let tag = '';
    if (ex.type === 'poker' && q === 2) { tag = 'read'; this.stats.reads++; }
    if (q === 1 && this.mods.rhythm && (this.streak + 1) % this.mods.rhythm === 0) { q = 2; tag = 'rhythm'; }
    if (ex.type === 'swerve') this.stats.swerves++;
    this.land(k, q, tag);
  }
  boost(d) {
    if (this.comebackReady) { this.comebackReady = false; return d * (1 + this.mods.comeback); }
    return d;
  }
  land(k, q, tag = '') {
    const ex = this.ex;
    this.stats.hits++;
    if (q === 2 && !ex.grill) this.stats.gotchas++;
    this.bump();
    if (q === 2 && this.savedT > 0 && this.saved > 0) {
      this.streak += this.saved; this.stats.rescued++;
      this.stats.best = Math.max(this.stats.best, this.streak);
      this.emit('rescued', { n: this.saved });
      this.saved = 0; this.savedT = 0;
    }
    let dmg = [T.earlyDmg, T.hitDmg, T.gotchaDmg][q];
    if (q === 2) dmg *= 1 + 0.35 * this.mods.scoop;
    if (q === 1) dmg *= 1 + 0.3 * this.mods.quick;
    if (ex.type === 'swerve' || ex.type === 'poker') dmg *= q ? this.mods.special : 1;
    if (ex.grill) dmg *= T.grillDmgMul;
    dmg = this.boost(dmg);
    const pts = this.points([T.earlyPts, T.hitPts, T.gotchaPts][q]);
    if (q === 2 && !ex.grill) this.addAir(T.gotchaGainSec + this.mods.scoop);
    this.addHeat([T.heatHit * 0.5, T.heatHit, T.heatGotcha][q]);
    this.close(q === 2 ? 'gotcha' : 'hit', ex.grill ? T.grillReactSec : T.reactHitSec, { k, q, tag });
    this.emit('hit', { ex, k, q, pts, dmg, tag });
    this.damage(dmg, q === 2 ? 'gotcha' : 'hit');
  }
  miss(k, why, want = -1) {
    const ex = this.ex;
    if (ex.lesson) { this.emit('nudge', { ex, k, want }); return; }
    if (ex.grill) {
      // No penalty on the grill, it just fizzles.
      this.close('fizzle', T.grillReactSec, { k });
      this.emit('fizzle', { ex, k });
      return;
    }
    this.stats.misses++;
    if (want >= 0) this.stats.wrong[want]++;
    const lost = this.penalise(T.missCostSec);
    this.close('miss', T.reactMissSec, { k, want });
    this.emit('miss', { ex, k, lost, why, want });
  }
  expire() {
    const ex = this.ex;
    if (ex.type === 'bait') {
      this.stats.baits++; this.stats.hits++;
      this.bump();
      const pts = this.points(T.baitPts);
      this.addHeat(T.heatSpecial);
      this.close('blurt', T.reactChainSec + 0.2, {});
      const dmg = this.boost(T.baitDmg * this.mods.special);
      this.emit('blurt', { ex, pts, dmg });
      this.damage(dmg, 'special');
      return;
    }
    if (ex.grill) { this.close('fizzle', T.grillReactSec * 0.6, {}); this.emit('fizzle', { ex, k: -1 }); return; }
    this.stats.timeouts++;
    if (ex.type === 'dodge' || ex.type === 'swerve' || ex.type === 'poker') this.stats.wrong[ex.kind]++;
    if (FEEL.streakRescue && this.streak >= 4) { this.saved = Math.floor(this.streak / 2); this.savedT = T.rescueWindowSec; }
    this.streak = 0;
    const heal = (this.live ? 100 : this.maxHp) * T.timeoutHealFrac;
    this.heal(heal);
    this.close('timeout', T.reactTimeoutSec, {});
    this.emit('timeout', { ex, heal });
  }

  // ------------------------------------------------------------ clutter
  spawn(type, o = {}) {
    const used = this.clutter.map(c => c.slot);
    const free = [0, 1, 2, 3].filter(s => !used.includes(s));
    const c = { id: ++this.uid, type, t: 0, life: type === 'slip' ? T.slipLifeSec * Math.max(1, this.diff.fuse) : T.popupLifeSec,
      slot: o.slot ?? free[Math.floor(this.r() * free.length)], v: o.v ?? Math.floor(this.r() * 1000) };
    this.clutter.push(c);
    this.emit('spawn', { c });
    return c;
  }
  stepClutter(dt) {
    for (let i = this.clutter.length - 1; i >= 0; i--) {
      const c = this.clutter[i];
      c.t += dt;
      if (c.t < c.life + T.clutterGraceSec) continue;
      this.clutter.splice(i, 1);
      if (c.type === 'popup') {
        this.stats.popped++;
        let lost = 0;
        if (this.live) this.emit('fault', { soft: true });
        else { lost = Math.min(this.air, T.popupCostSec * this.diff.cost); if (this.air - lost < 1) lost = Math.max(0, this.air - 1); this.air -= lost; }
        this.emit('popped', { c, lost });
      } else this.emit('slipGone', { c });
    }
    if (this.grilling || this.frozen || this.clutter.length >= T.maxClutter || (this.ex?.lesson) || this.ex?.type === 'decoy') return;
    if (this.def.slips) {
      this.slipClock -= dt * this.def.slips * this.mods.slipRate;
      if (this.slipClock <= 0 && this.count >= 2) { this.slipClock = T.slipEverySec * (0.7 + this.r() * 0.6); this.spawn('slip'); }
    }
    if (this.def.popups) {
      this.popClock -= dt * this.def.popups * (this.phase2 ? 1.3 : 1);
      if (this.popClock <= 0 && this.count >= 3) { this.popClock = T.popupEverySec * (0.75 + this.r() * 0.5); this.spawn('popup'); }
    }
  }

  // ------------------------------------------------------------ finisher
  startPin() {
    this.phase = 'pin'; this.phaseT = 0;
    this.grillT = 0; this.clutter = []; this.buffer = null;
    this.pin = { t: -T.pinDelaySec, tries: 0, x: -1, dir: 1 };
    this.emit('pinStart');
  }
  pinPos(t) {
    // Triangle sweep from -1 to 1 and back.
    const p = ((Math.max(0, t) / (T.pinSweepSec / Math.max(0.8, Math.min(1.3, this.diff.fuse)))) % 2 + 2) % 2;
    const s = p < 1 ? p : 2 - p;
    return (s * 2 - 1);
  }
  strike() {
    const p = this.pin;
    if (!p || p.t < 0.15) return false;
    const d = Math.abs(p.x), zone = T.pinZone * Math.max(1, this.diff.gold);
    p.tries++;
    if (d <= zone || p.tries >= T.pinTries) {
      const perfect = d <= T.pinPerfect;
      this.stats.pin = perfect ? 2 : 1;
      const pts = d <= zone ? (perfect ? T.pinPerfectPts : T.pinPts) : Math.round(T.pinPts / 2);
      this.score = Math.min(T.maxScore, this.score + pts);
      this.emit('pinned', { perfect, pts, x: p.x });
      this.finish(true);
    } else this.emit('pinMiss', { x: p.x, tries: p.tries });
    return true;
  }
  finish(won) {
    if (this.over) return;
    this.won = won; this.phase = 'over'; this.phaseT = 0; this.grillT = 0; this.clutter = []; this.buffer = null;
    this.bonus = 0;
    if (won && !this.live) { this.bonus = Math.round(Math.floor(this.air) * T.airPtsPerSec); this.score = Math.min(T.maxScore, this.score + this.bonus); }
    this.emit('end', { won, bonus: this.bonus });
  }
  clearInput() { this.buffer = null; }
  setHold(on) {
    if (this.hold === on) return;
    this.hold = on;
    this.buffer = null;
    if (on) { this.ex = null; this.clutter = []; } else this.gap = 0.5;
  }

  // ------------------------------------------------------------ step
  step(dt = T.stepSec) {
    this.t += dt;
    if (this.phase === 'intro') { this.phaseT -= dt; if (this.phaseT <= 0) this.begin(); return; }
    if (this.phase === 'over') { this.phaseT += dt; return; }
    if (this.phase === 'pin') {
      this.phaseT += dt;
      const p = this.pin;
      p.t += dt; p.x = this.pinPos(p.t);
      if (p.t > 8) { p.tries = T.pinTries; this.strike(); }
      return;
    }
    const lesson = this.ex?.lesson && !this.ex.done;
    if (!this.live && !lesson && !this.frozenAir) {
      this.air -= this.grilling ? dt * 0.5 : dt;
      if (this.air <= 0) { this.air = 0; this.finish(false); return; }
    }
    if (this.savedT > 0) { this.savedT -= dt; if (this.savedT <= 0) this.saved = 0; }
    if (this.hold) return;
    if (this.grillT > 0) {
      const before = this.grillT;
      this.grillT -= dt;
      if (before > T.grillWarnSec && this.grillT <= T.grillWarnSec) this.emit('grillWarn');
      if (this.grillT <= 0) { this.grillT = 0.0001; this.stopGrill(); }
    }
    this.stepClutter(dt);
    if (this.phase !== 'play') return;
    const ex = this.ex;
    if (!ex) {
      if (this.frozen) return;
      this.gap -= dt;
      if (this.gap <= 0) this.next();
      return;
    }
    if (ex.done) {
      ex.after += dt;
      if (ex.after >= ex.hold) { this.ex = null; this.gap = this.grilling ? T.grillGapSec : T.gapSec; }
      return;
    }
    ex.t += dt;
    // A lesson waits for the right answer, parking just inside the gold.
    if (ex.lesson && ex.t > ex.g0 + 0.1) {
      ex.t = ex.g0 + 0.1; ex.waited = (ex.waited ?? 0) + dt;
      if (ex.waited > T.lessonMaxSec) ex.lesson = false;
    }
    if (this.buffer) {
      const b = this.buffer;
      if (this.t - b.at > T.inputBufferSec + T.minReadSec) this.buffer = null;
      else if (ex.t >= T.minReadSec) { this.buffer = null; if (ex.type === 'decoy' ? b.k < 3 : this.kinds.includes(b.k)) { this.lastPress = this.t; this.answer(b.k); } return; }
    }
    if (ex.type === 'swerve' && !ex.turned && ex.t >= ex.turn) { ex.turned = true; this.emit('swerve', { ex }); }
    if (ex.type === 'poker' && !ex.revealed && ex.t >= ex.reveal) { ex.revealed = true; this.emit('reveal', { ex }); }
    if (!ex.glint && ex.g0 > 0 && ex.t >= ex.g0) { ex.glint = true; this.emit('glint', { ex }); }
    if (ex.t >= ex.fuse) this.expire();
  }
}
