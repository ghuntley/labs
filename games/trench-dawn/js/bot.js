// A stand-in sentry. Drives the watch through the same commands a player
// uses; tests, the attract screen and capture rely on it.
import { Watch } from './sim.js';
import { believe } from './voice.js';
import { rng } from './rng.js';
import { T } from './tuning.js';

export class Bot {
  constructor(w, { skill = 1, seed = 7, mercy = true, passive = false, io = null } = {}) {
    this.w = w; this.skill = skill; this.r = rng(seed); this.mercy = mercy; this.passive = passive;
    this.io = io ?? ((c, a) => w.cmd(c, a));
    this.t = 0; this.goal = null; this.cool = 0; this.aimT = 0;
  }
  cmd(c, a) { return this.io(c, a); }
  // Look at what a facing offers without turning there.
  offers(f) {
    const p = this.w.p, keep = p.facing, up = p.up;
    p.facing = f; if (f !== 'front') p.up = false;
    const a = this.w.actions(); p.facing = keep; p.up = up; return a;
  }
  want(f, id) { const a = this.offers(f).find(a => (typeof id === 'string' ? a.id === id : id(a)) && a.ok); return a ? { f, id: a.id, hold: a.hold } : null; }

  update(dt) {
    const w = this.w, p = w.p;
    if (w.over || this.passive) return;
    this.cool -= dt;
    // Reflexes run every step.
    if (w.out) return this.crawl(dt);
    if (w.struggle) {
      if (p.facing !== w.struggle.side) { if (p.up) this.cmd('down'); this.cmd('face', w.struggle.side); }
      else if (this.cool <= 0) { this.cmd('act', 'strike'); this.cool = 0.35 / this.skill; }
      return;
    }
    const danger = w.shells.some(s => s.near && !s.gas) || p.sniper > 0 || p.warned;
    if (danger && p.up) { this.react = (this.react ?? 0) + dt; if (this.react > (1 - this.skill) * 2.2) { this.react = 0; this.cmd('down'); this.hide = 2.5; return; } }
    this.hide = (this.hide ?? 0) - dt;

    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.25 / this.skill + 0.05;
    // Weaker sentries hesitate and let things slide.
    if (this.skill < 0.7 && !w.p.act && this.r() < (0.7 - this.skill) * 1.2) { this.t = 1.5; return; }

    // Gas discipline.
    const g = w.gas;
    const suspect = g.phase !== 'none' && g.phase !== 'clear' && (g.real ? g.t > 3 || g.phase === 'on' || this.w.flags.gasWarned : false);
    const guess = this.skill >= 0.8 ? suspect : (g.phase === 'on' || (g.phase === 'warn' && g.t > 6));
    if (guess && !p.mask) this.cmd('mask');
    if (!guess && p.mask && g.level < 0.05 && g.phase !== 'warn') this.cmd('mask');

    if (p.act) {
      if (p.act.id === 'pump' && (w.water < 0.3 || this.urgent())) this.cmd('release');
      else return;
    }
    const task = this.choose(guess);
    if (task === 'fight') return this.fight();
    if (task) return this.perform(task);
    // Idle: watch the front in short spells, or rest below.
    if (p.loaded < T.magSize && p.spare > 0 && p.loaded <= 2) this.cmd('reload');
    if (p.facing !== 'front') { this.cmd('face', 'front'); return; }
    const v = w.voice;
    if (v.state === 'calling') { if (p.up && p.expose > T.exposeSafeSec) this.cmd('down'); else if (!p.up && p.expose < 1 && w.lightAt(v.x, v.z) > 0.4) this.cmd('up'); return; }
    if (p.up && p.expose > T.exposeSafeSec) this.cmd('down');
    else if (!p.up && p.expose < 2 && this.hide <= 0) this.cmd('up');
  }
  urgent() {
    const w = this.w;
    return w.raiders.some(e => e.alive && e.z > -25 && e.state !== 'back') || (w.officer.bleeding && w.officer.press <= 0) || ['pike', 'finch'].some(i => ['panic', 'bolting'].includes(w.men[i].state));
  }
  perform(t) {
    const p = this.w.p;
    if (p.facing !== t.f) { this.cmd('face', t.f); return; }
    if (t.f === 'front' && t.down && p.up) { this.cmd('down'); return; }
    if (p.turnT > 0) return;
    this.cmd('act', t.id);
  }
  choose(gas) {
    const w = this.w, p = w.p, o = w.officer, v = w.voice;
    const sides = ['left', 'right'];
    const any = (id, fs = ['left', 'right', 'dugout']) => { for (const f of fs) { const t = this.want(f, id); if (t) return t; } return null; };
    let t;
    const close = w.raiders.some(e => e.alive && !e.gone && e.state !== 'back' && e.z > -22);
    if ((t = any(a => a.id === 'steady' && a.kind === 'urgent', sides.filter(s => w.men[s === 'left' ? 'pike' : 'finch'].state === 'bolting')))) return t;
    if (gas) {
      if ((t = any(a => a.id.startsWith('fit:')))) return t;
      if ((t = this.want('right', 'gong'))) return t;
    }
    if (close) return 'fight';
    if ((t = any(a => a.id === 'steady' && a.kind === 'urgent'))) return t;
    if (o.alive && o.bleeding && o.press <= 0) {
      if ((p.dressings > 1 || o.hp < 40 || w.frac > 0.6) && (t = this.want('dugout', 'dress'))) return t;
      if ((t = this.want('dugout', 'press'))) return t;
    }
    if (w.raids.some(r => !r.done && !r.broken && (r.seen || r.t > 12))) return 'fight';
    if ((t = any('fix'))) return t;
    if (p.health < 40 && (t = this.want('dugout', 'self'))) return t;
    if ((!w.know.patrol || (v.state === 'calling' && !w.flags.advice && v.t > 30)) && (t = this.want('dugout', 'talk'))) return t;
    if ((t = any('answer'))) return t;
    for (const s of sides) { const m = w.men[s === 'left' ? 'pike' : 'finch']; if (m.state === 'shaken' && (t = this.want(s, 'steady'))) return t; }
    if (w.water > 0.5 && (t = this.want('left', 'pump'))) return t;

    if (v.state === 'calling' || v.state === 'coming') {
      const d = this.judge();
      if (d) return d;
    }
    if (w.ammo < 8 && (t = this.want('right', 'search'))) return t;
    if ((t = this.want('dugout', 'tend'))) return t;
    if (o.alive && o.hp < 35 && (t = this.want('dugout', 'dress'))) return t;
    if ((t = any(a => a.id.startsWith('aid:'))) && (w.ammo > 9 || t.id === 'aid:rounds' && w.ammo > 8)) return t;
    if (w.morale < 60) {
      if ((t = any('steady', sides))) return t;
      if ((t = this.want('dugout', 'talk'))) return t;
      if ((t = any('word', sides))) return t;
    }
    if (w.water > 0.42 && v.state !== 'calling' && (t = this.want('left', 'pump'))) return t;
    return null;
  }
  judge() {
    const w = this.w, v = w.voice, p = w.p;
    let t;
    if (v.state === 'coming') return null;
    if ((t = this.want('front', 'ask'))) return t;
    if (v.askCd > 0) return null;
    if (!v.helped && !v.seekT) for (const s of ['left', 'right']) if ((t = this.want(s, 'seek'))) return t;
    if (v.evidence.length < 5 && v.t < 50) {
      if (v.evidence.length >= 3 && !v.glimpsed && p.flares > 1 && !this.flared && w.lightAt(v.x, v.z) < 0.3) {
        if (p.facing !== 'front') { this.cmd('face', 'front'); return null; }
        this.flared = true; this.cmd('up'); this.cmd('flare', { x: v.x });
      }
      return null;
    }
    const b = believe(v.evidence);
    const human = b.own + b.foe;
    if (this.policy === 'go' || (this.policy !== 'stay' && human > 0.6 && this.mercy)) {
      if (w.frac > 0.75) return null;
      return this.want('front', 'goout');
    }
    if (b.lure > 0.6 && this.policy === 'shoot' && w.ammo > 2) { this.shootAt = true; return 'fight'; }
    return null;
  }
  fight() {
    const w = this.w, p = w.p;
    if (p.facing !== 'front') { this.cmd('face', 'front'); return; }
    if (p.loaded === 0) { if (p.spare > 0 && p.reload <= 0) this.cmd('reload'); if (p.up && p.spare > 0) this.cmd('down'); if (p.spare > 0) return; }
    if (this.hide > 0) return;
    if (!p.up) { if (w.ammo > 0 || p.flares > 0) this.cmd('up'); return; }
    if (p.stance < 1) return;
    if (this.shootAt) {
      this.shootAt = false; this.policy = 'stay';
      const tg = w.targets().find(t => t.kind === 'voice');
      if (tg) this.cmd('fire', { dir: Watch.dirTo(tg.x, tg.y, tg.z) });
      return;
    }
    const list = w.targets().filter(t => t.kind === 'raider' && t.ref.state !== 'back').sort((a, b) => b.z - a.z);
    if (!list.length) return;
    const tg = list[0], e = tg.ref;
    if (!e.raid.flared && p.flares > (e.raid.assault ? 0 : 1) && w.lightAt(e.x, e.z) < 0.3 && !w.flares.some(f => f.by === 'you') && e.z > -45 && (e.raid.n >= 3)) { this.cmd('flare', { x: e.x }); return; }
    const vis = w.visibility(e);
    if ((vis > 0.3 || e.z > -14) && e.z > -48 && p.bolt <= 0) {
      this.aimT += 0.3;
      if (this.aimT < 0.9 / this.skill) return;
      this.aimT = 0;
      const err = (1 - this.skill) * 0.09 + 0.006;
      const d = Watch.dirTo(tg.x + this.r.range(-1, 1) * err * 30, tg.y + this.r.range(-0.5, 0.5) * err * 20, tg.z);
      this.cmd('fire', { dir: d });
    }
  }
  crawl() {
    const w = this.w, o = w.out;
    if (o.phase === 'reach') { if (!w.p.act) this.cmd('act', 'reach'); return; }
    const stop = !o.sprung && (o.burn > 0 || o.warn > 0 && o.warn < 1.2) && this.skill > 0.3;
    this.cmd('move', stop ? 0 : o.phase === 'back' ? -1 : 1);
  }
}
