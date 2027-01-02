// Player control, brawling and shared challenges. Pure simulation: no DOM, no three.js.
import { clamp, damp, dampAngle, flatDist, yawTo, angle } from '../core/math.js';
import { TUNE } from '../core/tuning.js';
import { PLAY as P } from './tuning.js';
import { mover } from './move.js';
import { fighter } from './fight.js';
import { challenges } from './challenges.js';
import { cues } from './draw.js';
import BARKS from './lines/barks.js';

export function create(g) { return new Play(g); }

class Play {
  constructor(g) {
    this.g = g; this.boost = { dealt: 1, taken: 1 }; this.losses = {}; this.heroOpts = {}; this.speedMul = 1; this.barkAt = -99; this.barkN = {};
    this.reset();
    this.challenges = Object.fromEntries(Object.keys(challenges).map(k => [k, s => this[k](s || {})]));
    this.draw = cues;
  }
  reset() {
    Object.assign(this, { fighters: [], shots: [], fight: null, hud: null, bodies: [], m: this.fresh(), strike: null, queued: null, held: null, target: null, steed: null,
      specialCool: 0, combo: 0, comboT: 0, chain: 0, chainT: 0, stun: 0, counterT: 0, hurtAt: -9, lastHit: 0, ease: 1, wave: 0, armed: false, carrying: false,
      obstacles: [], hazards: [], parcels: [], watch: null, toss: null, camK: 1 });
  }
  possess(a, o = {}) {
    // Changing abilities mid-fight keeps the wounds.
    const frac = this.fight && this.body === a && a.alive ? a.hp / a.maxHp : 1;
    a.maxHp = o.hp || a.maxHp || 100; a.hp = a.maxHp * frac;
    a.alive = true; a.f = { inv: a.f?.inv || 0 };
    this.speedMul = o.speed || 1; this.noJump = !!o.noJump; this.heroOpts = o;
    if (this.body !== a) { this.m = this.fresh(); this.strike = null; this.queued = null; this.body = a; }
    a.driver = (b, dt) => this.drive(b, dt);
    if (this.fight && !this.fighters.includes(a)) this.fighters.push(a);
    this.g.cam.assist = (c, t, dt) => this.camAssist(c, t, dt);
  }
  release(a) {
    this.drop(); this.abort(); a.driver = null; a.f = null; a.crouch = false; this.body = null;
    this.fighters = this.fighters.filter(f => f !== a);
    if (this.steed) { this.steed.driver = null; this.steed = null; }
  }
  // Grant abilities for the length of a challenge.
  lend(list) { const add = list.filter(k => !this.g.kit.has(k)), kit = this.g.kit; for (const k of add) kit.add(k); return () => { for (const k of add) kit.delete(k); }; }

  // A short voiced aside that never talks over the story.
  bark(kind, who = this.g.player) {
    const g = this.g; if (!who || g.line || g.cine || g.quick || g.clock - this.barkAt < (kind === 'ko' ? 9 : 5)) return;
    const pre = `${who.char}_${kind}.`, ids = Object.keys(BARKS).filter(k => k.startsWith(pre)); if (!ids.length) return;
    if (kind === 'ko' && g.rand() < 0.5) return;
    const n = (this.barkN[pre] = ((this.barkN[pre] ?? Math.floor(g.rand() * ids.length)) + 1) % ids.length), id = ids[n], def = BARKS[id];
    this.barkAt = g.clock;
    const dur = g.env.voice?.('barks', id) || Math.max(0.8, def.text.length / 14);
    g.emitEvent('line', { chapter: 'barks', bark: true, line: { id, ...def, body: who, t: 0, dur } });
    g.emitEvent('bark', { id, actor: who, text: def.text });
  }

  // Frame the fight, widen with speed, and tuck in indoors.
  camAssist(c, t, dt) {
    const g = this.g; if (!dt || !g.free) return;
    const b = g.body() || t, o = c.opts;
    let zoom = 1;
    // A giant's camera is wide enough already; swinging it about only loses the street.
    if (this.fight && b.k > 3) zoom = 1.05;
    else if (this.fight) {
      const near = this.foes.filter(f => flatDist(f.pos, b.pos) < 14 * Math.max(1, b.k));
      zoom = near.length ? P.camFightDistMul + Math.min(0.3, near.length * 0.05) : 1.1;
      // Small heroes squaring up to big foes need a wider view.
      const tall = Math.max(0, ...near.map(f => f.height)); if (tall > b.height * 1.5) zoom *= Math.min(2.2, 0.6 + (0.4 * tall) / b.height);
      const f = this.target?.alive ? this.target : near[0];
      if (f && o.fixedYaw === undefined && o.align !== false && c.idleLook > 1) {
        // Look over the hero's shoulder, never through the foe.
        const to = yawTo(b.pos, f.pos), off = angle(to - c.yaw), side = off > 0 ? -0.45 : 0.45, want = to + side;
        if (Math.abs(off) > 1.1 || (Math.abs(off) > 0.7 && (g.input.device !== 'keys' || f.f?.boss))) c.yaw = dampAngle(c.yaw, want, P.camFightPull * (g.input.device === 'keys' ? 0.7 : 1.2), dt);
      }
    }
    if (g.stageDef?.env?.interior && o.dist === undefined) zoom *= Math.min(1, (P.camIndoorDistM * (this.fight ? 1.15 : 1)) / TUNE.camDistM);
    this.camK = damp(this.camK, zoom, 2.5, dt); c.zoom = this.camK;
    if (o.fov === undefined) c.baseFov = TUNE.camFovDeg + clamp((b.speed / Math.max(0.5, b.k) - 6) / 8) * P.camSpeedFovDeg;
  }

  update(dt, rdt = dt) {
    const g = this.g, p = g.player;
    if (g.cam && !g.cam.assist && p) g.cam.assist = (c, t, d) => this.camAssist(c, t, d);
    // A mounted hero steers the mount.
    const m = p?.mount?.on?.uid && p.mount.on.driver !== undefined ? p.mount.on : null;
    if (m !== (this.steed || null)) { if (this.steed) this.steed.driver = null; this.steed = m; if (m) { m.driver = (b, d) => this.drive(b, d); this.m = this.fresh(); } }
    this.stepShots(dt);
    if (this.fighters.length) {
      for (const f of this.fighters) if (f.f?.flash > 0 && (f.f.flash -= rdt) <= 0) f.effect('flash', 0);
      if (this.fighters.some(f => f.gone)) this.fighters = this.fighters.filter(f => !f.gone);
    }
    if (p && this.fight && p.alive) {
      // Catch a breath between scraps.
      if (g.clock - this.hurtAt > P.regenDelaySec && p.hp < p.maxHp * (g.difficulty ? P.regenCap : 1)) p.hp = Math.min(p.maxHp, p.hp + P.regenPerSec * dt);
      // Bodies don't overlap.
      const b = g.body();
      if (b.mode === 'ground' && g.free && this.m.dash <= 0) for (const f of this.fighters) {
        if (f === p || !f.alive || f.f?.held || f.f?.thrown || f.team === 'none' || Math.abs(f.pos[1] - b.pos[1]) > b.height) continue;
        const d = flatDist(f.pos, b.pos), min = (f.radius + b.radius) * 0.9;
        if (d < min && d > 1e-3) { const push = (min - d) * 0.5, nx = (b.pos[0] - f.pos[0]) / d, nz = (b.pos[2] - f.pos[2]) / d; b.pos[0] += nx * push; b.pos[2] += nz * push; g.world.push(b.pos, b.radius, b.height); }
      }
    }
    if (p && this.fight) {
      const kit = this.kitOf(), buttons = ['act'];
      if (g.can('special')) buttons.push('special'); if (g.can('dodge')) buttons.push('dodge'); if (!g.can('stomp') && !this.noJump) buttons.push('jump');
      const labels = { act: this.held ? 'Throw' : kit.act, special: kit.label };
      if (kit.grab && g.can('grab') && !this.held && g.input.device === 'touch') { const f = this.nearest(p, 4 * Math.max(1, p.k)); if (f && this.grabbable(f, p)) { buttons.push('use'); labels.use = 'Grab'; } }
      this.hud = { hp: clamp(p.hp / p.maxHp), special: g.can('special') ? clamp(1 - this.specialCool / P.specialCooldownSec) : null, combo: this.combo, buttons, labels };
    } else this.hud = null;
  }
  get foes() { return this.fighters.filter(f => f.alive && !f.gone && f.team === 'foe'); }
  get telegraphs() { const out = []; for (const f of this.fighters) if (f.alive && f.f?.tele) out.push(f.f.tele); return out; }
}
Object.assign(Play.prototype, mover, fighter, challenges);
