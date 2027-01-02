// A running fight: steps the core at a fixed rate and presents it through
// the renderer, animators, effects and camera.
import { Core } from './core.js';
import { setup } from './content.js';
import { ST, STAGE, CTRL } from './consts.js';
import { FEEL } from './tuning.js';
import { buildCharacter } from './character.js';
import { MoveBook } from './poses.js';
import { Animator } from './animator.js';
import { Effects } from './effects.js';
import { CameraRig, SHOTS, stageShot } from './camera.js';
import { Ending, ENDINGS } from './endings.js';
import { hex, mix3, dist, sub, add, scale } from './math.js';
import { clamp, damp, smooth, rng } from './noise.js';

/** Resolve a fighter's `look` (string, {model, variant} or inline) to a full description. */
export function resolveLook(content, def) {
  const L = def.look ?? {}, looks = content.pack.looks ?? {};
  let base = L;
  if (L.model) { const m = looks[L.model]; if (!m) throw new Error(`fighters.${def.id}.look: unknown model "${L.model}"`); base = { ...m, ...L }; }
  if (L.variant && base.variants?.[L.variant]) base = { ...base, ...base.variants[L.variant] };
  return base;
}
const lookKey = (def, L) => (L.model ? `${L.model}:${L.variant ?? ''}:${Object.keys(def.look).filter(k => !['model', 'variant', 'aura', 'ki', 'tint', 'arcs'].includes(k)).map(k => k + JSON.stringify(def.look[k])).join()}` : 'inline:' + def.id);

export class Scene {
  constructor(R, module, content, core) {
    this.R = R; this.content = content; this.core = core ?? new Core(module);
    this.book = new MoveBook(R.kit.anims, content.pack.anims, content.choreo);
    this.fx = new Effects(R, content); this.cam = new CameraRig(R);
    this.views = []; this.listeners = []; this.acc = 0; this.timeScale = 1; this.slow = 0; this.slowK = 1; this.input = null;
    this.prev = new Float32Array(this.core.limits.fighters * 3); this.me = 0; this.paused = false; this.lockTarget = -1; this.lockOn = true; this.time = 0;
  }
  on(fn) { this.listeners.push(fn); return this; }

  model(defIdx, lod) {
    const def = this.content.fighters[defIdx], L = resolveLook(this.content, def);
    return this.R.uploadModel(`${this.content.pack.id}/${lookKey(def, L)}/${lod}`, () => buildCharacter(this.R.kit.body, L, lod));
  }
  lodFor(defIdx) { const d = this.content.fighters[defIdx], q = this.R.q; return d.playable || d.boss || d.hero || this.content.fighters.some(o => o.playable && o.transform?.into === d.id) ? q.heroLod ?? q.charLod : q.charLod; }

  /** Build every model an encounter can show, yielding between them. */
  async preload(id, extra = [], tick = () => {}) {
    const c = this.content, e = c.encounters[id], set = new Set([e.player, ...e.allies, ...e.spawns.map(s => s.def), ...extra]);
    for (const d of [...set]) { const to = c.defs[d]?.transform_to; if (to >= 0) set.add(to); }
    let i = 0;
    for (const d of set) { if (d < 0 || !c.fighters[d]) continue; this.model(d, this.lodFor(d)); this.model(d, 2); tick(++i / set.size); await new Promise(r => setTimeout(r, 0)); }
  }

  async start(id, o = {}) {
    this.opts = o;
    this.ending?.stop(); this.ending = null; this.endingAt = -1;
    const g = setup(this.core, this.content, id, o);
    this.enc = g.enc; this.arena = g.arena; this.heroes = g.heroes; this.me = o.me ?? g.heroes[0] ?? 0;
    this.views = []; this.fx.reset(); this.cam.reset(); this.acc = 0; this.slow = 0; this.time = 0; this.r = rng(o.seed ?? 1); this.pendingFin = -1; this.stageKey = ''; this.anchor = [0, 0, 0]; this.axis = null; this.rival = -1; this.cineCool = 0; this.sawFinale = false; this.skipEnding = false; this.finalAt = -1; this.pendingLast = null;
    if (this.R.arena?.data === g.arena && !o.rebuild) { this.R.arena.version = -1; this.R.arena.core = this.core; this.R.nDebris = 0; }
    else await this.R.setArena(g.arena, this.core);
    this.R.env.dark = 0; this.R.custom = null; this.R.post.fx.fade = 0; this.R.cam.shift = null;
    this.capture();
    this.drain();
    return g;
  }
  capture() { const F = this.core.fighters; for (let i = 0; i < F.length; i++) { this.prev[i * 3] = F[i].x; this.prev[i * 3 + 1] = F[i].y; this.prev[i * 3 + 2] = F[i].z; } }

  slowmo(sec, k = FEEL.slowmoScale) { if (!FEEL.on.slowmo || this.noSlow || sec <= 0) return; this.slow = Math.max(this.slow, sec); this.slowK = k; }

  /** Advance by realDt seconds and draw. */
  frame(realDt, draw = true) {
    let k = this.timeScale;
    if (this.slow > 0) { this.slow -= realDt; k *= this.slowK + (1 - this.slowK) * (1 - smooth(0, 0.5, this.slow)); }
    else if (this.core.world.slowmo > 0 && FEEL.on.slowmo && !this.noSlow) k *= FEEL.slowmoScale;
    const dt = this.paused ? 0 : realDt * k;
    this.dt = dt;
    if (!this.paused) {
      const step = this.core.dt; this.acc += dt; let n = 0;
      const max = this.maxSteps ?? FEEL.maxCatchUpSteps;
      while (this.acc >= step && n < max) {
        this.capture();
        if (this.input) { const inp = this.input(this); if (inp) this.core.input(this.me, inp); }
        this.beforeStep?.();
        this.core.step(1); this.acc -= step; n++;
        this.drain();
      }
      if (n === max) this.acc = Math.min(this.acc, step);
    }
    this.present(dt, realDt, FEEL.interp ? clamp(this.acc / this.core.dt, 0, 1) : 1);
    if (this.endingAt >= 0 && !this.ending && (this.endingAt -= dt) < 0) this.playEnding();
    if (this.ending) { this.ending.update(dt); this.R.discard(); }
    if (draw) this.R.render(dt); else this.R.discard();
  }

  playEnding() {
    const id = this.enc.ending; if (this.ending || !Ending.has(id)) return;
    const v = this.views[this.me];
    const mv = this.content.moveList[this.enc.stages[this.core.world.stage]?.beat_move];
    this.ending = new Ending(this.R, id, { color: (mv ? this.fx.fxOf(mv.index, v) : v?.beamPal ?? v?.ki ?? this.fx.fallback).glow, land: scale(this.R.env.low, 1.1) });
    this.fx.screenFlash([0.8, 0.9, 1], 0.8);
  }
  /** True once the fight is over and any closing shot has played. */
  get settled() {
    const w = this.core.world; if (!w.outcome) return false;
    if (w.outcome === 1 && Ending.has(this.enc.ending) && this.sawFinale && !this.skipEnding) return !!this.ending?.done;
    return w.end_t > FEEL.endDelaySec || (this.finalAt >= 0 && this.slow <= 0 && w.end_t > 0.8);
  }

  drain() {
    for (const e of this.core.events()) {
      this.ensure(e.a); if (e.type !== 'break') this.ensure(e.b);
      this.direct(e);
      this.show(e);
    }
  }
  /** Present one event, from the core or injected by the host. */
  show(e, injected) {
    if (injected) this.direct(e);
    this.fx.event(e, this.views, this.me);
    for (const l of this.listeners) l(e, this);
  }

  ensure(i) {
    if (i < 0) return null;
    const f = this.core.fighters[i]; if (!f || !f.active) return null;
    let v = this.views[i];
    if (v && v.uid === f.uid) { if (v.def !== f.def) this.dress(v, f.def); return v; }
    v = this.views[i] = { i, uid: f.uid, def: -1, draw: { expr: [0, 0], flash: [1, 1, 1, 0], rim: [1, 1, 1, 0], tint: [1, 1, 1], anchor: [0, 0, 0, 0], mats: null }, pos: [f.x, f.y, f.z], deadT: 0 };
    this.dress(v, f.def);
    this.prev[i * 3] = f.x; this.prev[i * 3 + 1] = f.y; this.prev[i * 3 + 2] = f.z;
    v.anim.update(f, v.pos, 0, { content: this.content, alt: 0, secondary: false }); v.draw.mats = v.anim.sk.mats;
    return v;
  }
  dress(v, d) {
    const def = this.content.fighters[d], L = resolveLook(this.content, def);
    v.def = d; v.info = def; v.look = L;
    v.model = this.model(d, this.lodFor(d)); v.low = this.model(d, 2);
    if (v.anim) v.anim.setModel(v.model, def.stats.height); else v.anim = new Animator(this.book, v.model, def.stats.height, v.uid);
    v.aura = hex(L.aura ?? '#cfe6ff'); v.ki = L.ki ? this.fx.fx(L.ki) : { ...this.fx.palette(), glow: v.aura };
    v.arcs = L.arcs ?? !!L.variant;
    const to = this.content.defs[d].transform_to;
    v.nextAura = to >= 0 && to !== d ? hex(resolveLook(this.content, this.content.fighters[to]).aura ?? '#ffd040') : v.aura;
    Object.assign(v.draw, { model: v.model, shadowModel: v.low, tint: L.tint ? hex(L.tint) : [1, 1, 1], expr: v.anim.expr });
  }

  /** Cut low and close for the blow that ends the fight. */
  finalShot(a, b, sec) {
    const A = this.views[a], B = this.views[b]; if (!A || !B || this.finalAt >= 0) return;
    this.finalAt = this.time;
    this.slowmo(sec, FEEL.slowmoFinalScale);
    const k = this.slow > 0 ? FEEL.slowmoFinalScale : 1;
    // Follow the posed bodies: a leaping strike carries the hips well above the hit volume.
    const body = v => () => { const h = mix3(v.anim.sk.at('hips'), v.anim.sk.at('head'), 0.4); return [h[0], Math.max(h[1] - 0.2, v.air || v.ground === undefined ? -1e9 : v.ground + 0.6), h[2]]; };
    this.cam.cut('final', sec * k * 1.05, SHOTS.final(body(A), body(B), { landed: () => this.core.fighters[b].hp <= 0, side: this.r() < 0.5 ? 1 : -1, scale: Math.max(1, (A.info.stats.height + B.info.stats.height) / 3.6), roll: FEEL.on.fovKick ? FEEL.finalRollDeg : 0 }), { hard: true, cutOut: true });
  }

  /** Camera and time reactions to events. */
  direct(e) {
    const cam = this.cam, me = this.me, mine = e.a === me, hurt = e.b === me, V = this.views;
    const near = () => { const v = V[me]; return v ? clamp(1 - dist(v.pos, [e.x, e.y, e.z]) / 60, 0, 1) : 0; };
    const P = v => () => v.anim.pos;
    const mv = this.content.moveList[e.mv];
    switch (e.type) {
      case 'hit': {
        const heavy = e.w >= 2;
        if (mine) { cam.shake(heavy ? FEEL.traumaHeavy : mv?.kind === 'beam' ? 0.05 : FEEL.traumaHit); if (heavy && (mv?.shake > 0.3 || mv?.kind === 'finisher')) cam.punch(1); if (mv?.shake) cam.shake(mv.shake * 0.5); }
        if (hurt) cam.shake(heavy ? FEEL.traumaHurt * 1.3 : FEEL.traumaHurt * 0.6);
        break;
      }
      case 'swing': if (mine && e.w > 0) { if (mv?.kind === 'melee' && !mv.flags.includes('quick') && !mv.flags.includes('execute')) cam.unpush(); cam.swing([e.dx, e.dy, e.dz], this.core.fighters[me].travel); } break;
      case 'evade': if (mine && e.v === 1) cam.swing([e.dx, e.dy, e.dz], 4, 'vault'); break;
      case 'grab':
        if (mine && (mv?.kind === 'finisher' || (mv?.paired && this.content.choreo.get(mv.anim)?.cam === 'low'))) { const was = cam.pushT > 0 ? cam.pushAxis : null, keep = was && (was[0] * e.dx + was[2] * e.dz) > 0.9 * Math.hypot(was[0], was[2]) ? cam.pushYaw : null; cam.push(FEEL.camPushTakedown, e.v + 0.25, [e.dx, 0, e.dz]); cam.pushYaw = keep; }
        else if (mine) cam.across(e.w === 1 ? [-e.dz, 0, e.dx] : [e.dx, 0, e.dz]); // two victims stand either side of the frame's axis
        break;
      case 'beatdown': if (mine && e.w === 1) { const keep = cam.pushYaw; cam.push(FEEL.camPushEnder, 0.9, [e.dx, 0, e.dz]); cam.pushYaw = keep; } break;
      case 'thud': if (hurt) cam.shake(FEEL.traumaThud * e.v); break;
      case 'ko': if (mine) cam.shake(FEEL.traumaKo); break;
      case 'lastStand': if (mine) this.pendingLast = { a: e.a, b: e.b, v: e.v, paired: !!mv?.paired }; break;
      case 'finalBlow':
        if (this.finalAt >= 0) { if (this.slow > 0) this.slow = Math.max(this.slow, 1.6); if (cam.shot?.id === 'final') cam.shot.dur = Math.max(cam.shot.dur, cam.shot.t + 0.6); break; }
        if (V[e.b] && this.core.world.stage_kind !== STAGE.finale && V[e.a] && dist(V[e.a].pos, V[e.b].pos) < 8) { this.finalShot(e.a, e.b, FEEL.slowmoFinalSec * 0.8); break; }
        this.slowmo(1.1, 0.2);
        if (V[e.b] && this.core.world.stage_kind !== STAGE.finale) cam.cut('final', 0.5, SHOTS.orbit(P(V[e.b]), { r: 5, r1: 7, h: 0.5, a0: cam.yaw + 2.2, speed: 1.5, dur: 0.5 }), { hard: true });
        break;
      case 'counter': if (mine) { cam.shake(0.12); if (e.v) this.slowmo(FEEL.slowmoPerfectSec); } break;
      case 'perfect': if (mine) this.slowmo(FEEL.slowmoPerfectSec); break;
      case 'explode': if (e.v > 2.5) cam.shake(FEEL.traumaBlast * near() * Math.min(1.5, e.v / 5)); break;
      case 'crash': cam.shake(0.35 * near()); break;
      case 'break': cam.shake(0.2 * near()); break;
      case 'shockwave':
        if (e.w === 3) { this.sawFinale = true; if (Ending.has(this.enc.ending) && !this.skipEnding) this.endingAt = ENDINGS[this.enc.ending].delay; }
        // falls through
      case 'burst': cam.shake(0.6 * Math.max(near(), e.w === 3 || e.w === 0 && e.type === 'shockwave' ? 1 : 0)); break;
      case 'beamFire': if (mine) cam.shake(0.4); break;
      case 'finisher':
        if (mine && V[me]) {
          if (e.v === 1 && V[e.b]) { if (!mv?.paired) this.pendingFin = e.b; else cam.push(FEEL.camPushTakedown, 1.2, sub(V[e.b].pos, V[me].pos)); }
          else if (e.v === 2) cam.cut('ult', 0.8, SHOTS.orbit(P(V[me]), { yaw: () => V[me].anim.yaw + 0.8, r: 4, r1: 3, h: 0, speed: -0.6, dur: 0.8 }), { hard: true });
        }
        break;
      case 'transform': if (mine && V[me] && this.core.world.stage_kind !== STAGE.standoff) cam.cut('tr', e.v, SHOTS.orbit(P(V[me]), { yaw: () => V[me].anim.yaw + 0.7, r: 5, r1: 3.5, h: -0.3, look: 0.5, speed: -0.5, dur: e.v }), { hard: true }); break;
      case 'transformed': if (mine && e.v) cam.shake(0.8); break;
      case 'launched':
        // an occasional cutaway when a heavy blow sends the rival flying
        if (mine && e.v > 35 && this.enc.mode === 'duel' && this.cineCool <= 0 && !cam.shot && V[e.b] && this.r() < 0.35) {
          this.cineCool = 9; const B = V[e.b], d = [e.dx, e.dy, e.dz], s = [-d[2], 0, d[0]], at = add(add(B.pos, scale(d, 14)), add(scale(s, 7), [0, 1.5, 0]));
          cam.cut('launch', 0.7, () => ({ pos: at, target: B.anim.pos, fov: 55 }), { hard: true });
        }
        break;
      case 'stage': this.rival = e.b; if (cam.shot?.stage) cam.release(); this.stageKey = ''; break;
      case 'beat': this.anchor = [e.x, e.y, e.z]; this.rival = e.b; if (e.v === STAGE.opening && e.w === 0 && V[e.a] && V[e.b]) this.axis = sub(V[e.b].pos, V[e.a].pos); break;
      case 'clashStart': if ((mine || hurt) && !e.v && V[e.a] && V[e.b]) cam.cut('clash', 8, SHOTS.pair(P(V[e.a]), P(V[e.b]), { min: 10, k: 0.8, along: -0.3, up: 0.1, fov: 58 }), { k: 6 }); break;
      case 'clashEnd': if (cam.shot?.id === 'clash') cam.release(); cam.shake(0.7); break;
    }
  }

  present(dt, realDt, alpha) {
    const core = this.core, R = this.R, w = core.world, F = core.fighters;
    this.time += dt; this.cineCool -= dt;
    R.sync(core);
    R.chars.length = 0;
    const myTeam = F[this.me]?.team ?? 0;
    const calm = this.calm ?? (!!w.outcome || (w.alive_enemies === 0 && w.remaining === 0 && this.enc.mode !== 'pvp'));
    const foes = [], order = [];
    for (let i = 0; i < F.length; i++) {
      const f = F[i];
      if (!f.active) { this.views[i] = null; continue; }
      const v = this.ensure(i), o = i * 3;
      let p = [f.x, f.y, f.z]; const q = [this.prev[o], this.prev[o + 1], this.prev[o + 2]];
      if (dist(p, q) < 12) p = mix3(q, p, alpha);
      if (v.filter) p = v.filter(p, dt);
      v.pos = p; v.ground = Math.max(core.height(p[0], p[2]), this.arena.floor); v.alt = p[1] - v.info.stats.height / 2 - v.ground; v.air = f.flying > 0;
      v.isFoe = f.team !== myTeam;
      // Those being struck are posed first, so the striker can aim at them.
      if (f.state === ST.strike || f.state === ST.lunge) order.push(i); else order.unshift(i);
    }
    const ctx = { content: this.content, heldMove: w.stage_kind === STAGE.crater ? 'hammer' : 'punch', other: j => this.views[j]?.anim };
    const corpse = core.rules.corpseTimeSec > 0 ? core.rules.corpseTimeSec : 6;
    const H0 = this.views[this.me];
    for (const i of order) {
      const f = F[i], v = this.views[i], p = v.pos;
      const far = dist(p, R.cam.pos);
      v.skip = (v.skip ?? 0) + dt;
      // distant fighters and settled bodies animate at a lower rate
      const still = f.state === ST.dead && f.grounded && v.deadT > 1.5;
      if ((far < 80 && !still) || i === this.me || v.skip > (still ? 0.5 : 0.05) || !v.drawn) {
        ctx.alt = v.alt; ctx.ground = v.ground; ctx.calm = calm && !v.isFoe; ctx.secondary = far < 40 && !still;
        v.draw.mats = v.anim.update(f, p, v.skip, ctx);
        v.skip = 0; v.drawn = true;
      }
      if (f.state === ST.dead) v.deadT += dt; else v.deadT = 0;
      const d = v.draw;
      d.model = far > 45 ? v.low : v.model;
      d.dissolve = f.state === ST.dead && f.ctrl !== CTRL.player && f.ctrl !== CTRL.auto && i !== this.rival && !this.keepDead ? smooth(corpse - 1.5, corpse, v.deadT) : 0;
      // Thin out anyone standing between the lens and the hero.
      if (FEEL.on.camClear && H0 && i !== this.me && !this.cam.fixed && this.cam.cineW < 0.5) {
        const to = sub(H0.pos, R.cam.pos), L = Math.hypot(...to) || 1, rel = sub(p, R.cam.pos);
        const along = (rel[0] * to[0] + rel[1] * to[1] + rel[2] * to[2]) / L;
        const off = Math.hypot(rel[0] - to[0] / L * along, rel[1] - to[1] / L * along, rel[2] - to[2] / L * along);
        const closeUp = this.cam.wasClose > 0 ? 1 : 0; // clear a wider lane in front of a takedown
        const hide = along < L - 1 && f.pair === 0 && f.state !== ST.dead && i !== F[this.me].target ? Math.max(1 - smooth(FEEL.camClearM * 0.5, FEEL.camClearM, far), (1 - smooth(0.4 + closeUp * 0.8, 1.1 + closeUp, off)) * (1 - smooth(L * (0.4 + closeUp * 0.3), L * (0.75 + closeUp * 0.2), along))) : 0;
        v.clear = (v.clear ?? 0) + (hide - (v.clear ?? 0)) * damp(12, realDt);
        if (d.dissolve <= 0 && v.clear > 0.03) d.dissolve = -v.clear * (0.7 + closeUp * 0.15);
      }
      d.flash[3] = FEEL.on.flash ? Math.min(1, f.flash * 10) * FEEL.hitFlash * 0.45 * this.fx.flashScale : 0;
      let rim = v.aura, ra = 0.12 + f.aura * 0.9;
      if (f.tele_kind && v.isFoe) { rim = f.tele_kind === 2 ? [1, 0.1, 0.05] : f.tele_kind === 3 ? [1, 0.55, 0.1] : [0.2, 0.55, 1]; ra = 1.1 + Math.sin(this.time * 25) * 0.4; }
      else if ((f.flags & 4) && v.isFoe) { rim = [1, 0.6, 0.3]; ra = 0.5; }
      d.rim = [rim[0], rim[1], rim[2], ra];
      d.anchor = [p[0], p[1], p[2], Math.max(0, v.alt)];
      if (!v.hidden) { R.chars.push(d); this.fx.fighter(v, f, dt); }
      if (v.isFoe && f.state !== ST.dead && f.hp > 0) foes.push(p);
    }
    for (const i of order) {
      const a = this.views[i].anim; if (!a.pairClip) continue;
      a.grip((an, other) => {
        if (an.pairRole === 2) return this.views[an.partner]?.anim;
        for (const j of order) { const o = F[j]; if (o.pair === 2 && o.partner === i && (o.pair_side < 0) === !!other) return this.views[j].anim; }
        return null;
      });
    }
    this.fx.world(core, this.views, dt);

    // staged camera
    const H = this.views[this.me], V = this.views[this.rival];
    const kind = w.stage_kind;
    if (H && V && !this.noDirector) {
      const key = `${w.stage}:${w.beat}`;
      if (key !== this.stageKey) {
        this.stageKey = key;
        const s = kind !== STAGE.fight ? stageShot(kind, w.beat, H, V, { anchor: this.anchor, axis: this.axis }) : null;
        if (s && s.id !== this.cam.shot?.id) this.cam.cut(s.id, 60, s.fn, { ...s, stage: true, force: true });
      }
    }
    if (this.cam.shot?.id === 'clash' && !w.clash_active) this.cam.release();
    // Cut in for the last stretch of the blow that ends the fight.
    if (this.pendingLast && H) {
      const L = this.pendingLast, f = F[L.a];
      if (f.state !== ST.lunge && f.state !== ST.strike && f.state !== ST.finisher) this.pendingLast = null;
      else if (L.paired ? f.pair > 0 : f.clock > -FEEL.finalLeadSec) { this.pendingLast = null; this.finalShot(L.a, L.b, Math.max(FEEL.slowmoFinalSec, Math.min(4, ((L.paired ? L.v : FEEL.finalLeadSec) + 0.6) / FEEL.slowmoFinalScale))); }
    }
    // The predicted last blow never landed: hand the camera back.
    if (this.finalAt >= 0 && H && !w.outcome && w.alive_enemies > 0 && this.time - this.finalAt > 0.3) {
      const st = F[this.me].state;
      if (st !== ST.lunge && st !== ST.strike && st !== ST.finisher || this.time - this.finalAt > 3) { this.finalAt = -1; this.slow = 0; if (this.cam.shot?.id === 'final') this.cam.release(); }
    }
    if (this.pendingFin >= 0 && H) {
      const B = this.views[this.pendingFin], st = F[this.me].state;
      if (!B || (st !== ST.lunge && st !== ST.finisher)) this.pendingFin = -1;
      else if (st === ST.finisher) { this.pendingFin = -1; this.cam.cut('fin', F[this.me].dur, SHOTS.pair(() => H.pos, () => B.pos, { min: FEEL.cineFinisherDistM, k: 1.2, up: 0.05, along: -0.4, drift: 2.5, fov: 50, roll: 0.08, side: this.r() < 0.5 ? 1 : -1 }), { hard: true }); }
    }
    if (kind === STAGE.finale && w.beat === 3 || w.clash_active) this.cam.trauma = Math.max(this.cam.trauma, FEEL.on.shake ? 0.35 : 0);
    const dark = kind === STAGE.finale && w.beat >= 1 ? 0.5 : H && F[this.me].state === ST.transform ? 0.35 : 0;
    R.env.dark += (dark - R.env.dark) * damp(3, realDt);

    if (H) {
      const f = F[this.me];
      let lock = null;
      const lt = this.manualLock ? this.lockTarget : this.lockOn && f.target >= 0 && (this.enc.mode === 'duel' || this.enc.mode === 'pvp' || this.forceLock || foes.length === 1 && (F[f.target].flags & 2)) ? f.target : -1;
      if (lt >= 0 && this.views[lt] && F[lt].hp > 0) lock = this.views[lt].pos;
      const mate = f.pair === 1 && f.partner >= 0 ? f.partner : f.beat > 0 || this.cam.pushT > 0 ? f.target : -1;
      const partner = mate >= 0 && this.views[mate] && dist(this.views[mate].pos, H.pos) < 8 ? this.views[mate].pos : null;
      this.cam.update(dt, realDt, { me: H.pos, f, foes, lock, core, aspect: R.cssW / R.cssH, partner, beat: f.beat > 0, floor: H.ground + H.info.stats.height / 2 });
      const sp = Math.hypot(f.vx, f.vy, f.vz);
      const blur = FEEL.on.radialBlur && !this.cam.shot ? smooth(35, 90, sp) * 0.8 : this.cam.shot && (kind === STAGE.crater && w.beat === 2) ? 0.8 : 0;
      R.post.fx.blur += (blur - R.post.fx.blur) * damp(6, realDt);
    }
    this.fx.update(dt, realDt);
  }
}
