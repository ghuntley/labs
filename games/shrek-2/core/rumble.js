// The Royal Rumble: eight waves of slapstick in front of the palace.
// Offline the hub's rules run here; online the hub decides waves and health.
import { TUNE } from './tuning.js';
import { N, initial, presence, tick, reduce, pace, rumbleWave, waveTitle } from './net.js';
import { clamp, flatDist, yawTo } from './math.js';

export const RUMBLE_HEROES = [
  { ref: 'shrek', name: 'Shrek', about: 'Heavy swings and a mighty roar.' },
  { ref: 'fiona', name: 'Fiona', about: 'Flying kicks and kung-fu flair.' },
  { ref: 'donkey', name: 'Donkey', about: 'Buck kicks. Lots of talking.' },
  { ref: 'puss', name: 'Puss in Boots', about: 'A quick rapier and irresistible eyes.', weapon: 'rapier' },
  { ref: 'shrek:human', name: 'Handsome Shrek', about: 'Scrappy swordplay, excellent hair.', weapon: 'sword' },
  { ref: 'lillian', name: 'Queen Lillian', about: 'Surprisingly good at headbutts.' },
];
export const ARENA = { stage: 'palace-front', variant: 'quiet', mark: 'meet', offset: [0, 0, 2] };
const CAST = ['villager', 'elf', 'guard', 'guard:visor', 'guard:captain', 'pirate', 'witch', 'henchman', 'charming'];

// A private copy of the hub for one player.
class Ledger {
  constructor(seed, k, from = 0) {
    this.w = pace(initial(seed), k, from); this.t = 1000; this.seat = 1; this.live = true;
    this.s = { l: [N.rumble, 0, 0, 0], p: [0, 0, 0, 0, 0, 0], a: [0, 0, 0, 100], d: 0, k: 0, w: 0, h: [] };
    presence(this.w, [{ seatId: 1, online: true }]); this.push();
  }
  push() { const s = { ...this.s, h: this.s.h.map(Math.round) }; reduce(this.w, s, this.prev, { seatId: 1, now: this.t }); this.prev = s; }
  hit(round, i, dmg) { if (round !== this.s.w) { this.s.w = round; this.s.h = []; } while (this.s.h.length <= i) this.s.h.push(0); this.s.h[i] = Math.min(N.maxHit, this.s.h[i] + Math.ceil(dmg)); this.push(); }
  step(dt) { this.t += dt * 1000; tick(this.w, this.t); if (this.w.r.phase === 2) this.push(); }
}

export class Rumble {
  constructor(o = {}) {
    Object.assign(this, { hero: RUMBLE_HEROES[o.hero] || RUMBLE_HEROES[0], seed: o.seed ?? 7, lives: TUNE.rumbleLives, round: 0, wave: 0, cleared: 0, slots: [],
      net: null, ledger: null, state: null, over: null, downT: 0, score: 0, kos: 0, phase: 0, won: false });
  }
  get shared() { return !!this.net; }
  get crew() { let n = 0; if (this.net) for (const p of this.net.peers.values()) if (p.ch === N.rumble) n++; return n; }

  chapter() {
    const R = this;
    return { id: 'rumble', mode: true, lines: {}, stages: [ARENA.stage], cast: [this.hero.ref, ...CAST], scenes: [{ id: 'rumble', title: 'Royal Rumble', stage: ARENA.stage, variant: ARENA.variant, async run(g) {
      R.begin(g);
      await g.brawl({ text: 'Get ready!', music: 'fight', foes: [], external: true, noFail: true, weapon: R.hero.weapon, until: () => !!R.over });
      if (R.over === 'won') { g.player.play('celebrate'); g.fx('confetti', { actor: g.player }); g.fx('firework', { pos: g.player.at(0, 12, 10) }); g.sound('fanfare'); g.music('triumph'); g.banner('Champions of Far Far Away!', '', 3); await g.wait(g.quick ? 0.2 : 3); }
      else await g.fail(`Knocked flat in wave ${R.wave + 1}.`);
    } }] };
  }
  begin(g) {
    this.g = g; Object.assign(this, { lives: TUNE.rumbleLives, round: 0, wave: 0, cleared: 0, slots: [], over: null, downT: 0, score: 0, kos: 0, phase: 0, won: false, net: null });
    const m = g.mark(ARENA.mark); this.mid = [m[0] + ARENA.offset[0], m[1], m[2] + ARENA.offset[2]];
    const p = g.hero(this.hero.ref, [...this.spot(0, 3), Math.PI], { kit: 'auto', cam: { dist: 6 } });
    if (!g.can('brawl')) g.abilities('hero');
    if (this.hero.weapon) p.hold(this.hero.weapon);
    g.every((dt, rdt) => this.update(rdt));
    for (const t of ['hit', 'ko', 'score']) g.on(t, e => this.tap(e));
    this.local(0);
    if (g.coop?.live && g.coop.link.world) this.adopt(g.coop.link.world.r, g.coop.link);
  }
  spot(a, r) {
    const g = this.g, p = [this.mid[0] + Math.sin(a) * r, this.mid[1], this.mid[2] + Math.cos(a) * r];
    g.world.push(p, 0.6, 1.8); p[1] = g.world.ground(p[0], p[1] + 1, p[2])?.y ?? p[1]; return p;
  }
  local(from) { this.ledger = new Ledger(this.seed, this.g.quick ? 0.1 : 1, Math.min(from, N.waves - 1)); this.round = 0; this.phase = 0; this.clear(); this.follow(this.ledger.w.r); }
  adopt(r, link) {
    if (!this.g || this.over || !r) return;
    if (this.net !== link) {
      // Well into a private run with nobody waiting? Stay put until someone turns up.
      let others = 0; for (const p of link.peers.values()) if (p.ch === N.rumble) others++;
      if (!others && this.ledger && (this.cleared > 0 || this.kos > 0)) return;
      this.net = link; this.ledger = null; this.round = 0; this.phase = 0; this.clear();
      const a = (link.seat || 0) * 1.05; if (others) this.g.player.place(this.spot(a, 3), Math.PI);
    }
    this.follow(r);
  }
  detach() { if (!this.net) return; this.net = null; if (!this.over && this.g) this.local(this.phase === 3 ? this.wave + 1 : this.wave); }

  add(n) { this.score += n; this.g.stats.score = this.score; }
  clear() { for (const s of this.slots) if (s.a && !s.a.gone) s.a.remove(); this.slots = []; if (this.g) this.g.ui.boss = null; }

  follow(r) {
    const g = this.g; this.state = r;
    if (r.phase === 2 && r.round !== this.round) { if (this.phase === 2) this.waveDone(); this.spawn(r); }
    else if (r.round === this.round && this.slots.length) r.hp.forEach((hp, i) => {
      const s = this.slots[i]; if (!s) return;
      s.hub = hp; if (s.out) return;
      if (hp <= 0) this.fell(s);
      else if (s.a.alive) { s.a.hp = Math.max(1, Math.min(s.a.hp, hp)); if (g.clock - s.hitAt > 1.5) s.a.hp = hp; }
    });
    if (this.phase === 2 && (r.phase === 3 || r.phase === 4) && r.round === this.round) { for (const s of this.slots) if (!s.out) this.fell(s); this.waveDone(); }
    this.phase = r.phase;
    if (r.phase === 4 && this.slots.length) { this.won = true; this.over = 'won'; }
  }
  spawn(r) {
    const g = this.g; this.clear(); this.round = r.round; this.wave = r.wave;
    const roster = rumbleWave(r.seed + r.runs, r.wave, r.crew);
    this.slots = roster.map((f, i) => {
      const s = { i, f, hub: r.hp[i], out: r.hp[i] <= 0, hitAt: -9, mine: false, a: null };
      if (s.out) return s;
      const ang = Math.PI + (f.boss ? 0 : (i - roster.length / 2) * 0.55 + (r.wave % 2 ? 0.3 : -0.3)), at = this.spot(ang, TUNE.rumbleRadiusM * (f.boss ? 1 : 0.8 + 0.2 * (i % 2)));
      const hp = g.quick && !this.net ? 20 : f.hp;
      s.a = g.play.addFighter({ type: f.type, id: `r${r.round}_${i}`, at: [...at, yawTo(at, this.mid)], hp, boss: f.boss, name: f.boss ? (f.type === 'captain' ? 'Captain of the Guard' : 'Prince Charming') : undefined, slot: i }, i);
      s.a.rumble = s; s.a.hp = Math.min(hp, s.hub);
      const L = g.play.fight?.list; if (Array.isArray(L) && !L.includes(s.a)) L.push(s.a);
      g.fx('poof', { pos: s.a.chest });
      return s;
    });
    g.banner(`Wave ${r.wave + 1} of ${N.waves}`, waveTitle(r.wave), 2.5); g.sound(roster[0].boss ? 'sting_drama' : 'horn', { vol: 0.7 });
    g.intensity(0.6 + (0.4 * r.wave) / N.waves);
  }
  fell(s) {
    const g = this.g; s.out = true; s.outAt = g.clock;
    if (s.a?.alive) { s.a.hp = 0; g.play.knockOut(s.a, s.mine ? g.player : null, { remote: !s.mine }); }
    if (s.mine) this.kos++;
    this.add(s.f.boss ? TUNE.rumbleBossScore : TUNE.rumbleKoScore); g.stats.kos = this.kos;
  }
  waveDone() {
    const g = this.g, p = g.player; this.cleared = Math.max(this.cleared, this.wave + 1);
    this.add(TUNE.rumbleWaveBonus * (this.wave + 1));
    if (!p.alive) this.rise(); else g.play.heal(p.maxHp * TUNE.rumbleWaveHealFrac);
    if (this.wave + 1 < N.waves) { g.banner('Wave cleared!', 'Catch your breath', 2); g.sound('success'); g.coins(Array.from({ length: 6 }, (_, i) => this.spot(i * 1.05, 4)), { kind: 'gumdrop', onGet: () => g.play.heal(5) }); }
    this.phase = 3;
  }
  tap(e) {
    const g = this.g; if (!g) return;
    const s = e.target?.rumble, theirs = e.remote && e.src !== g.player;
    if (e.type === 'hit' && s && !s.out && !theirs) {
      const to = this.net || this.ledger; if (!to) return;
      s.mine = true; s.hitAt = g.clock;
      let d = e.raw ?? e.dmg; if (g.quick && !this.net) d = 500;
      // A local knockout claims whatever the ledger still holds.
      if (e.target.hp <= 0) d = Math.max(d, s.hub);
      if (d > 0) { this.add(Math.round(Math.min(d, 200) / 2)); to.hit(this.round, s.i, d); }
    } else if (e.type === 'ko' && s && !s.out && !theirs && e.target.hp <= 0 && g.clock - s.hitAt > 0.05) {
      s.mine = true; s.hitAt = g.clock; (this.net || this.ledger)?.hit(this.round, s.i, s.hub);
    } else if (e.type === 'ko' && e.target === g.player) {
      this.downT = 0; if (!this.crew) this.lives--;
    } else if (e.type === 'score' && e.why !== 'coin') g.stats.score = this.score;
    else if (e.type === 'score') { this.score += e.n; g.stats.score = this.score; }
  }
  rise(by) {
    const g = this.g, p = g.player; if (!p || p.alive) return;
    g.play.revive(p, 1); if (p.f) p.f.inv = TUNE.rumbleMercySec; g.meter(null); this.downT = 0;
    if (!by) g.fx('poof', { pos: p.chest });
  }
  update(dt) {
    const g = this.g, p = g.player; if (this.over || !p) return;
    if (!g.play.fight) return;
    if (this.ledger) { this.ledger.step(dt); this.follow(this.ledger.w.r); if (this.over) return; }
    // Keep the brawl in the square.
    const d = flatDist(p.pos, this.mid), lim = TUNE.rumbleRadiusM + 5;
    if (d > lim) { const k = lim / d; p.pos[0] = this.mid[0] + (p.pos[0] - this.mid[0]) * k; p.pos[2] = this.mid[2] + (p.pos[2] - this.mid[2]) * k; }
    let left = 0;
    for (const s of this.slots) {
      if (!s.out) {
        left++;
        if (!s.a.alive || s.a.gone) {
          // Knocked out here but still standing on the ledger: insist, then stand it back up.
          if (!s.claimed) { s.claimed = g.clock; s.mine = true; (this.net || this.ledger).hit(this.round, s.i, s.hub); }
          else if (g.clock - s.claimed > 4 && !s.a.gone) { s.claimed = 0; g.play.revive(s.a, s.hub / s.a.maxHp); }
        } else if (flatDist(s.a.pos, this.mid) > lim + 6) s.a.place(this.spot(s.i, 8));
      }
      else if (s.a && !s.a.gone && g.clock - s.outAt > 3) { g.fx('poof', { pos: s.a.chest, scale: 0.7 }); s.a.remove(); }
    }
    const r = this.state;
    if (r?.phase === 2) { g.ui.goal = waveTitle(this.wave); g.counter(`Wave ${this.wave + 1} · Foes left`, left, this.slots.length); }
    else { g.counter(null); g.ui.goal = r?.phase === 4 ? 'The last rumble just ended. The next one starts shortly.' : r?.phase === 3 ? 'Catch your breath' : 'Get ready for the Royal Rumble!'; }
    if (!p.alive) {
      if (!this.crew && this.lives <= 0) { this.over = 'lost'; g.meter(null); return; }
      this.downT += dt; const wait = this.crew ? TUNE.rumbleDownSec : 2;
      g.meter(this.crew ? 'Down! A cheer gets you up sooner' : `Getting up… ${this.lives} ${this.lives === 1 ? 'try' : 'tries'} left`, clamp(this.downT / wait), { color: '#ffd76a' });
      if (this.downT >= wait) this.rise();
    }
  }
}
