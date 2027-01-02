// The Purge: endless waves on a shared field. Offline it runs its own ledger;
// online the hub's ledger decides health and waves.
import { Sim } from './sim.js';
import { BOSSES } from './data.js';
import { N, purgeWave, purgeField } from './net.js';

export function purgeBeat(seed) {
  const [env, mood] = purgeField(seed);
  return { type: 'fight', env, mood, place: 'The Purge', goal: 'Hold the field against the enemies of mankind', foes: [], boss: { name: '', arch: 'brute', tier: 4 }, set: ['braziers'] };
}

export class Purge extends Sim {
  constructor(seed, o = {}) {
    super(purgeBeat(seed), { ...o, seed: 'purge' + purgeField(seed)[0], gifts: { staff: true, daemon: true, codicium: true } });
    this.external = true; this.pseed = seed; this.pwave = 0; this.slots = []; this.gapT = 1.5; this.net = null; this.cleared = 0; this.downs = 0;
    this.allies = [];
    if (!o.noAlly) { this.addAlly('Fischig', -2, this.p.z); this.addAlly('Medea', 2, this.p.z); }
  }

  attach(net) { this.clearField(); this.net = net; this.pwave = 0; this.allies = this.allies.filter(a => a.remote || a.summon); }
  detach() { if (!this.net) return; this.net = null; this.clearField(); this.pwave = Math.max(0, this.cleared); this.gapT = 2; if (!this.allies.length) this.addAlly('Fischig', this.p.x - 2, this.p.z); }
  clearField() { this.foes = []; this.slots = []; this.bolts = []; this.zones = []; this.tokens = { m: 0, r: 0 }; this.boss = null; }

  spawnWave(wave, crew, hp) {
    this.clearField(); this.pwave = wave;
    const roster = purgeWave(this.pseed, wave, crew);
    roster.forEach((r, i) => {
      const s = this.L.spawns[(i * 3 + wave) % this.L.spawns.length];
      let f;
      if (r.boss) {
        const kit = BOSSES[r.kind];
        f = this.spawn(kit.base, 0, -6, { boss: true, name: r.boss, arch: r.kind, tier: Math.floor(r.tier), kit, r: kit.r || 0.6, phase: 1, mi: 0, cd: 1.5 });
        this.boss = f; this.emit('boss', { f });
      } else f = this.spawn(r.kind, s.x, s.z);
      f.slot = i; f.max = r.hp; f.hp = hp ? hp[i] : r.hp; f.shield = 0; f.remote = !!this.net; f.born = this.t;
      if (this.quick && !this.net) f.hp = f.max = 10;
      if (f.hp <= 0) { f.st = 'dead'; f.stT = 5; }
      this.slots.push(f); this.emit('spawned', { f });
    });
    this.emit('wave', { i: wave - 1, n: 0 });
  }

  // Hub ledger.
  adopt(w) {
    if (!this.net || !w.wave) return;
    if (w.seed !== this.pseed) return;
    if (w.wave !== this.pwave) { if (this.pwave) this.waveCleared(); this.spawnWave(w.wave, w.crew, w.hp); }
    w.hp.forEach((hp, i) => {
      const f = this.slots[i]; if (!f || f.st === 'dead') return;
      if (hp <= 0) { f.hp = 0; super.kill(f, f.touched ? 'net' : 'ally'); }
      else { f.hub = hp; f.hp = Math.min(f.hp, hp); }
    });
    if (w.next && this.cleared < w.wave) this.waveCleared();
  }
  waveCleared() {
    if (this.cleared >= this.pwave) return;
    this.cleared = this.pwave; this.addScore(200 + this.pwave * 50, 'wave');
    this.p.hp = Math.min(this.p.max, this.p.hp + this.p.max * 0.35); this.emit('cleared', { wave: this.pwave });
  }

  // Local damage is predicted; the hub confirms each kill.
  kill(f, how) {
    if (f.remote && how !== 'net') { f.hp = 1; return; }
    super.kill(f, how);
  }
  emit(type, d = {}) {
    if (type === 'netHit') { d.f.touched = true; d.f.hitAt = this.t; const n = Math.round(Math.min(d.n, d.f.hp + 50)); if (n > 0 && this.net) this.net.hit(this.pwave, d.f.slot, n); return; }
    super.emit(type, d);
  }

  update(dt, input) {
    super.update(dt, input);
    // forgive predictions the hub never confirmed
    if (this.net) for (const f of this.slots) if (f.hub > f.hp && f.st !== 'dead' && this.t - (f.hitAt || 0) > 1.5) f.hp = f.hub;
    if (this.p.st === 'dead') {
      // in the Purge you rise again while allies hold, or the run ends alone
      if (this.failed && this.net && this.net.peers() > 0) { this.respawn(); }
      return;
    }
    if (this.net || this.done) return;
    if (!this.live().length) {
      if (this.pwave && this.cleared < this.pwave) { this.waveCleared(); this.gapT = this.quick ? 0.3 : N.waveGapMs / 1000; }
      this.gapT -= dt; if (this.gapT <= 0) this.spawnWave(this.pwave + 1, 1);
    }
  }
  respawn() {
    const p = this.p; this.failed = false; this.downs++;
    Object.assign(p, { hp: p.max, x: this.L.start.x, z: this.L.start.z, inv: 3, st: 'move', stT: 0, peril: 0 });
    this.emit('respawn');
  }
}
