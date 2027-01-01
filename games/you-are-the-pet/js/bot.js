// A reasonably cunning pet. Drives rivals, the attract screen and tests
// through the same input struct a player uses.
import { T } from './tuning.js';
import { ICONS, ICON, TRICKS } from './content.js';
import { rng, clamp } from './rng.js';
import { isFood, has } from './sim.js';

export class Bot {
  constructor(world, pet, { skill = 0.8, seed = 3, lazy = 0 } = {}) {
    this.w = world; this.p = pet; this.skill = skill; this.r = rng(seed * 7919 + pet.id);
    this.think = 0; this.goalX = pet.x; this.act = null; this.hold = 0; this.wait = 0; this.cool = 1; this.lazy = lazy;
    this.wander = pet.x < 0 ? world.W / 2 : pet.x;
  }

  update(dt) {
    const p = this.p, I = p.in, w = this.w;
    if (!p.alive || w.over) { I.x = 0; I.jump = false; return; }
    this.cool -= dt; this.wait -= dt;
    if (this.hold > 0) { this.hold -= dt; I.jump = this.hold > 0; } else I.jump = false;
    if ((this.think -= dt) <= 0) { this.think = 0.22 - this.skill * 0.14 + this.r() * 0.05; this.plan(); }

    // reflexes every step
    let x = 0;
    const dx = this.goalX - p.x;
    if (Math.abs(dx) > 10) x = clamp(dx / 40, -1, 1);
    if (Math.abs(dx) > 10 && Math.abs(x) < 0.5) x = Math.sign(dx) * 0.5;

    for (const h of w.hazards) {
      if (h.kind === 'wave' && !h.passed.has(p.id) && !has(p, 'fins')) {
        const d = (p.x - h.x) * h.dir, tt = h.t < 0 ? 9 : d / T.waveSpeed;
        if (tt < 0.2 && tt > -0.05 && p.ground) { this.hop(this.w.room.lift > 1 ? 0.05 : 0.16); }
        if (h.t > -0.2 && d > 0 && d < 420) { if (this.mode === 'bonk') x = 0; }
      }
    }
    if (this.mode === 'bonk' && Math.abs(dx) < 22 && p.ground && this.wait <= 0) {
      const b = w.buttons[this.btn];
      if (b.cd <= 0) { this.hop(0.5); this.wait = 0.7; x = 0; }
    }
    if (this.mode === 'bonk' && !p.ground) x = clamp(dx / 30, -1, 1);
    I.x = x;
  }
  hop(t) { const I = this.p.in; I.jumpP = true; I.jump = true; this.hold = t; }

  danger(x) {
    for (const h of this.w.hazards) {
      if (h.done || h.kind === 'wave') continue;
      if (h.kind === 'needle' && h.track) continue;
      const w = h.kind === 'poke' ? T.pokeW / 2 + 40 : h.kind === 'drop' ? 80 : 70;
      if (Math.abs(x - h.x) < w) return h;
    }
    for (const q of this.w.pests) if (q.kind === 'glitch' && q.phase !== 'track' && Math.abs(x - q.x) < 85) return q;
    return null;
  }

  want() {
    const w = this.w, p = this.p;
    if (w.script) return w.script.want ?? null;
    const n = w.needs(p);
    if (w.mode === 'party') {
      if (p.tummy < 55) return 'meal';
      return n[0]?.[0] ?? ['cake', 'meal', 'toy'][Math.floor(w.t / 7 + p.id) % 3];
    }
    return n[0]?.[0] ?? null;
  }

  plan() {
    const w = this.w, p = this.p, I = p.in, o = w.owner;
    const quiet = (w.day.look && w.look.state !== 'board') || false;
    this.mode = 'go';

    // 1. get out from under things
    const hz = this.danger(p.x);
    if (hz && this.r() < 0.5 + this.skill * 0.5) {
      let best = p.x, bd = 1e9;
      for (let x = 60; x <= this.w.W - 60; x += 30) if (!this.danger(x) && Math.abs(x - p.x) < bd) { bd = Math.abs(x - p.x); best = x; }
      this.goalX = best + Math.sign(best - p.x) * 20; this.mode = 'flee';
      if (Math.abs(best - p.x) > 90 && p.kickCd <= 0 && hz.t > -0.4) { I.x = Math.sign(best - p.x); p.face = I.x; this.kickDir(I.x); }
      return;
    }
    const S = w.show, trick = S?.trick;

    // 2. pests
    if (w.script?.poop) { if (w.t - w.script.since > 0.8) I.poopP = true; return; }
    if (w.script?.id === 'move') { this.goalX = w.W * (Math.floor(w.t / 1.2) % 2 ? 0.7 : 0.3); return; }
    let pest = null, pd = 1e9;
    for (const q of w.pests) if (!q.dead && q.kind !== 'glitch' && q.born >= 1) { const d = Math.abs(q.x - p.x); if (d < pd) { pd = d; pest = q; } }
    if (pest && (pd < 200 || (!trick && pd < 500 && this.skill > 0.5 && w.day.night) || (pest.kind === 'fly' && pd < 260))) {
      if (pest.kind === 'fly') {
        const d = Math.hypot(pest.x - p.x, pest.y - p.y);
        if (d < T.beepRadius && !quiet && (!w.day.night || w.noise < 0.6)) { I.beepP = true; return; }
        if (d < 110 && p.kickCd <= 0 && Math.abs(pest.y - p.y) < 60) { this.kickDir(Math.sign(pest.x - p.x) || 1); return; }
        if (pd < 200) { this.goalX = pest.x; if (pd < 60 && p.ground && pest.y < p.y - 70) this.hop(0.2); return; }
      } else {
        // use a poop if one is handy
        const ammo = w.props.find(q => q.kind === 'poop' && q.ground && Math.sign(pest.x - q.x) === Math.sign(q.x - p.x) && Math.abs(q.x - p.x) < 160);
        const tgt = ammo ?? pest, d = tgt.x - p.x;
        this.goalX = tgt.x;
        if (Math.abs(d) < 105 && p.kickCd <= 0 && p.ground) { if (this.r() < 0.4 + this.skill * 0.6) this.kickDir(Math.sign(d) || 1); }
        return;
      }
    }

    // 3. show tricks that need no button
    if (trick === 'flip' && this.cool <= 0) { if (p.ground) this.hop(0.3); else if (p.kickCd <= 0) { I.kickP = true; this.cool = 0.5; } this.goalX = clamp(p.x + p.face * 50, 100, w.W - 100); return; }
    if (trick === 'beep') { if (p.beepCd <= 0 && this.r() < 0.8) I.beepP = true; return; }
    if ((trick === 'poop' || (p.digest >= 1 && p.urge > 1.5)) && p.digest >= T.poopMin) { I.poopP = true; }

    // 4. buttons
    const want = this.want();
    const pending = w.props.some(q => isFood(q.kind) && q.kind !== 'crumb' && !q.claimed) ;
    if (o.state === 'choose' && want && !quiet && o.cursor >= 0) {
      const wi = ICON[want], cur = ICONS[o.cursor].id;
      const ok = w.mode === 'party' ? (o.cursor === wi || (o.byMe)) : (cur === want || (!w.script && !trick && w.useful(p, cur) && this.skill < 0.9) || (w.useful(p, cur) && !trick && !w.script && o.fuse < 1.2));
      if (w.mode !== 'party' || this.r() < 0.25 + this.skill * 0.3 || this.sticky === o.cursor + ':' + wi) {
        if (!(w.mode === 'party' && ok)) {
          const bi = ok ? o.cursor : wi;
          // grab falling food first only if there's loads of time
          this.sticky = o.cursor + ':' + wi;
          if (!(ok && w.script?.noConfirm)) return this.goBonk(bi);
        }
      }
    }

    // 5. food and pickups
    let food = null, fd = 1e9;
    for (const q of w.props) {
      if (q.dead || q.claimed || q.delay > 0 || q.kind === 'poop' || q.kind === 'ball') continue;
      if (isFood(q.kind) && !w.wants(p, q)) continue;
      if (q.fly > 0) continue;
      let d = Math.abs(q.x - p.x) - (q.kind === 'gold' ? 400 : 0) - (q.landed ? 0 : 80);
      if (this.danger(q.x)) continue;
      if (d < fd) { fd = d; food = q; }
    }
    const urgentTrick = trick && TRICKS[trick].icon && !(trick === 'eat' && food) && !(trick === 'juggle' && w.props.some(q => q.kind === 'ball')) && !(trick === 'cake' && w.props.some(q => q.kind === 'cake'));
    if (food && !urgentTrick) {
      const lead = food.ground ? 0 : 0.25;
      this.goalX = clamp(food.x + food.vx * lead, 40, this.w.W - 40);
      if (!food.landed && Math.abs(food.x - p.x) < 70 && food.y < p.y - 110 && food.y > p.y - 260 && food.vy > 0 && p.ground && this.r() < this.skill) this.hopSafe(0.12);
      return;
    }

    // 6. ask for what we want
    const busy = w.hazards.length > 0 || (pending && !urgentTrick);
    const ball = w.props.find(q => q.kind === 'ball');
    if (want && !quiet && !busy && this.cool <= 0 && !(ball && !urgentTrick && p.tummy > 30 && w.mode === 'solo' && !w.script)) {
      const wi = ICON[want];
      const canHack = w.hackOn && (p.zaps > 0 || p.zoomies > 0) && !w.script?.noHack;
      const noiseOk = !w.day.night || w.noise < 0.5;
      if (o.state === 'away' && !w.jail) {
        if (canHack && (w.script || urgentTrick || w.day.night || (w.mode === 'party' ? this.r() < 0.3 : (p.tummy < 30 || this.r() < 0.04)))) return this.goBonk(wi);
        if (noiseOk && o.rest <= 0 && !w.script?.noBeep && (w.mode !== 'party' || this.r() < 0.3)) { if (o.att < 1) I.beepP = true; this.cool = 0.35; return; }
      } else if (canHack && (w.jail || (urgentTrick && o.state === 'watch') || (o.state === 'watch' && p.tummy < 25))) return this.goBonk(wi);
      else if (w.mode === 'party' && canHack && o.state !== 'choose' && this.r() < 0.15) return this.goBonk(wi);
    }
    if (w.script?.beep && o.state === 'away' && this.cool <= 0) { I.beepP = true; this.cool = 0.5; }

    // 7. ball
    if (ball) {
      this.goalX = clamp(ball.x + ball.vx * 0.3, 40, this.w.W - 40);
      const d = Math.abs(ball.x - p.x);
      if (d < 60 && p.ground && ball.y < T.floorY - 90 && ball.y > T.floorY - 220 && ball.vy > 0 && this.r() < this.skill * 0.6) this.hopSafe(0.1);
      if (d < 90 && ball.ground && p.kickCd <= 0) this.kickDir(Math.sign(ball.x - p.x) || 1);
      if (d < 14 && p.ground) this.goalX = p.x + (this.r.chance(0.5) ? 30 : -30);
      return;
    }

    // 8. mischief
    if (this.cool <= 0 && !w.script) {
      const poop = w.props.find(q => q.kind === 'poop' && q.ground);
      if (poop && !quiet && w.mode === 'solo' && Math.abs(poop.x - p.x) < 300 && this.skill > 0.6 && (this.mischief ??= this.r.chance(0.5))) {
        this.goalX = poop.x;
        if (Math.abs(poop.x - p.x) < 90 && p.kickCd <= 0) { this.kickDir(Math.sign(poop.x - p.x) || 1); this.cool = 2; this.mischief = undefined; }
        return;
      }
      if (w.mode === 'party') {
        const rival = w.pets.find(o2 => o2 !== p && o2.alive && Math.abs(o2.x - p.x) < 110 && Math.abs(o2.y - p.y) < 40);
        if (rival && p.kickCd <= 0 && this.r() < 0.12) { this.kickDir(Math.sign(rival.x - p.x) || 1); this.cool = 2; return; }
      }
      if (o.state === 'watch' && this.r() < 0.10 * this.skill + 0.02) {
        if (p.ground) { this.hopSafe(0.25); this.flipNext = true; } 
        this.cool = 0.3;
      }
    }
    if (this.flipNext && !p.ground && p.vy > -300) { this.flipNext = false; I.kickP = true; this.cool = 1.5; }
    if (pest && this.skill > 0.7 && !quiet && w.mode === 'solo') { this.goalX = pest.x; return; }
    if (Math.abs(this.wander - p.x) < 30 || this.r() < 0.02) this.wander = this.r.range(140, this.w.W - 140);
    this.goalX = this.lazy || this.r() < 0.9 ? this.wander : p.x;
    if (w.script) this.goalX = w.script.standX ?? p.x;
  }
  hopSafe(t) {
    // don't bonk a button by accident
    const near = this.w.buttons.some(b => Math.abs(b.x - this.p.x) < 80);
    this.hop(near ? Math.min(t, 0.1) : t);
  }
  kickDir(d) { const I = this.p.in; I.x = d; this.p.face = d; I.kickP = true; this.goalX = this.p.x + d * 60; }
  goBonk(i) {
    const b = this.w.buttons[i];
    if (this.danger(b.x)) return;
    this.mode = 'bonk'; this.btn = i; this.goalX = b.x;
  }
}
