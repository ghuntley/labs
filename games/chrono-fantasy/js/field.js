// Exploration: the party, the people and monsters on a map, and the camera.
import { T, feel, clamp, damp } from './tuning.js';
import { HEROES, FIGHT, ENEMY } from './data.js';
import * as S from './state.js';
import { ST, entities, objective, mapVariant, mapMood } from './story.js';
import { getMap } from './maps.js';
import { move, steer, dirOf, DIRS, findPath, blockedAt, nearestFree, cellPos } from './nav.js';
import { sprite, chestSprite, misc, glowSprite } from './art.js';
import { textCanvas } from './font.js';

export const GATE_COL = { vale: '#70e080', hearth: '#ffc060', ruin: '#ff7040', ash: '#c0a0ff', opera: '#ff80c0', sky: '#fff0a0', pass: '#80d0ff', still: '#a0b0ff', spire: '#ff4060' };
export const GATE_NAME = { vale: ['Year 400', 'Aldermoor'], hearth: ['Year 1000', 'Hearthmoor'], ruin: ['Year 1001', 'Cinders'], ash: ['Year 2300', 'Wastes'], opera: ['Year 1000', 'Opera'], sky: ['12,000 B.E.', 'Ilios'], pass: ['Frozen Instant', 'Shrine'], still: ['Outside Time', 'Still Hour'], spire: ['End of Days', 'Spire'] };
const R = Math.random;

export class Field {
  constructor(game) { this.g = game; this.ents = []; this.cast = new Map(); this.party = []; this.trail = []; this.t = 0; this.grace = 0; this.cam = { x: 0, y: 0 }; this.look = { x: 0, y: 0 }; this.camLock = null; this.hidden = new Set(); }

  load(id, spawn, pos) {
    const s = this.g.s;
    this.id = id; s.map = S.MAPLIST.indexOf(id);
    this.bakeScene();
    const sp = this.map.spawns[spawn] ?? this.map.spawns.start;
    let x = pos ? pos[0] : sp.x * 16, y = pos ? pos[1] : sp.y * 16;
    if (blockedAt(this.map, x, y)) { const c = nearestFree(this.map, x, y); if (c >= 0) [x, y] = cellPos(this.map, c); }
    this.p = { x, y, vx: 0, vy: 0, dir: sp.dir ?? 0, anim: 0, z: 0, pose: null, alpha: 1 };
    this.cast.clear(); this.hidden.clear(); this.solo = null; this.pet = null; this.path = null; this.goal = null; this.camLock = null;
    this.ents = []; this.populate(); this.syncParty(true);
    this.grace = T.ambushGraceSec; this.idle = 0;
    this.snapCam();
  }
  bakeScene() {
    const s = this.g.s;
    this.map = getMap(this.id, mapVariant(s, this.id));
    this.mood = mapMood(s, this.id);
    this.scene = this.g.r.scene(this.map, this.mood);
    this.g.scene = this.scene;
  }
  get music() { return this.mood.music ?? this.map.music; }
  get strider() { return this.id === 'pass' && this.g.s.stage === ST.PROLOGUE; }

  syncParty(reset) {
    const ids = this.solo ? [this.solo] : this.strider ? ['strider:lyra', 'strider:dunn', 'strider:pell'] : this.g.s.party.map(h => HEROES[h].id);
    const old = this.party;
    this.party = ids.map((look, i) => Object.assign(old[i] && !reset ? old[i] : { x: this.p.x, y: this.p.y, dir: this.p.dir, anim: i }, { look, hero: look.replace('strider:', '') }));
    if (reset) {
      this.trail = [];
      const [dx, dy] = DIRS[this.p.dir], gap = this.gap;
      for (let i = 0; i < 100; i++) { const x = this.p.x - dx * i, y = this.p.y - dy * i; if (blockedAt(this.map, x, y)) break; this.trail.push([x, y]); }
      if (this.trail.length < gap * 2) for (const [ax, ay] of [[-dx, -dy], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const tr = []; for (let i = 0; i < 100; i++) { const x = this.p.x + ax * i, y = this.p.y + ay * i; if (blockedAt(this.map, x, y)) break; tr.push([x, y]); } if (tr.length > this.trail.length) this.trail = tr; if (tr.length > gap * 2) break; }
      this.party.forEach((m, i) => { if (i) { const q = this.trailAt(i - 1, gap) ?? [this.p.x, this.p.y]; m.x = q[0]; m.y = q[1]; m.dir = this.p.dir; } });
    }
  }
  get gap() { return this.strider ? 36 : T.followGapPx + 5; }

  populate() {
    const s = this.g.s, prev = new Map(this.ents.map(e => [e.id, e]));
    this.ents = entities(s, this.id).filter(e => !(e.t === 'foe' && S.won(s, e.n)) && !e.gone?.(this.g) && !(e.id === 'cat' && this.g.mem.cat)).map(e => {
      const o = prev.get(e.id);
      const n = { ...e, hx: e.x * 16, hy: e.y * 16, x: e.x * 16, y: e.y * 16, dir: e.dir ?? 0, anim: R() * 4, wait: 1 + R() * 2 };
      if (o && o.t === e.t && o.hx === n.hx && o.hy === n.hy) Object.assign(n, { x: o.x, y: o.y, dir: o.dir, anim: o.anim });
      if (e.t === 'foe') { const f = FIGHT[e.fight].foes[0]; n.look = f === 'trooper' ? 'trooper' : 'm:' + f; n.E = ENEMY[f]; }
      if (e.t === 'chest' || e.icon === 'chest') { n.solid = true; n.bw = 7; n.bh = 4; }
      if (e.t === 'npc') { n.solid = e.look !== 'cat'; n.bw = 4; n.bh = 3; }
      return n;
    });
    this.solids = this.ents.filter(e => e.solid);
  }

  // ------------------------------------------------------------ per frame
  update(dt, input, free) {
    this.t += dt;
    const p = this.p;
    if (free) {
      let [ix, iy, run] = input;
      if (ix || iy) { this.path = null; this.goal = null; }
      else if (this.path) {
        const [tx, ty] = this.path[0], dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
        const last = this.path.length === 1;
        if (this.goal && Math.hypot(this.goal.x - p.x, this.goal.y - p.y) < T.interactReachPx - 4) { const e = this.goal; this.stopPath(); p.dir = dirOf(e.x - p.x, e.y - p.y, p.dir); this.g.interact(e); return; }
        if (d < (last ? T.tapArriveDistPx : 5)) { this.path.shift(); if (!this.path.length) { const e = this.goal; this.stopPath(); if (e && Math.hypot(e.x - p.x, e.y - p.y) < 40) { p.dir = dirOf(e.x - p.x, e.y - p.y, p.dir); this.g.interact(e); return; } } }
        else { ix = dx / d; iy = dy / d; run = true; }
      }
      const sp = (run ? T.runPxPerSec : T.walkPxPerSec) * (this.strider ? 0.85 : 1);
      steer(p, ix, iy, sp, dt);
      const ox = p.x, oy = p.y;
      if (p.vx || p.vy) move(this.map, p, p.vx * dt, p.vy * dt, this.path && this.squeeze ? null : this.solids);
      const moved = Math.hypot(p.x - ox, p.y - oy);
      if (ix || iy) p.dir = dirOf(ix, iy, p.dir);
      p.moving = moved > 0.05;
      if (this.path) { this.stuck = moved < 0.1 ? (this.stuck ?? 0) + dt : 0; if (this.stuck > 0.15 && !this.squeeze && !(this.goal && Math.hypot(this.goal.x - p.x, this.goal.y - p.y) < 30)) { this.squeeze = true; this.stuck = 0; }
        if (this.stuck > 0.4) { const e = this.goal; this.stopPath(); if (e && Math.hypot(e.x - p.x, e.y - p.y) < 44) { this.g.interact(e); return; } } }
      if (p.moving) { this.walked(moved, dt, run); this.idle = 0; } else this.idle += dt;
    } else if (!p.tw) { p.vx = p.vy = 0; p.moving = false; }

    this.stepTweens(dt);
    this.follow(dt);
    this.live(dt, free);
    if (free) this.triggers(dt);
    this.camera(dt);
  }
  walked(d, dt, run) {
    const p = this.p;
    p.anim += (d / T.walkPxPerSec) * T.walkCycleHz * (this.strider ? 0.7 : 1);
    const h0 = this.trail[0];
    if (!h0 || Math.hypot(h0[0] - p.x, h0[1] - p.y) >= 1) {
      const n = h0 ? Math.min(8, Math.floor(Math.hypot(h0[0] - p.x, h0[1] - p.y))) : 1;
      for (let i = 1; i <= n; i++) this.trail.unshift(h0 ? [h0[0] + ((p.x - h0[0]) * i) / n, h0[1] + ((p.y - h0[1]) * i) / n] : [p.x, p.y]);
      if (this.trail.length > 140) this.trail.length = 140;
    }
    const stepN = Math.floor(p.anim / 2);
    if (stepN !== this.stepN) {
      this.stepN = stepN;
      if (this.strider) { if (stepN % 2 === 0) { this.g.sfx('stomp', { vol: 0.18, rate: 1.3 }); this.g.fx.shake(0.08); for (let i = 0; i < 4; i++) this.g.fx.p({ x: p.x + (R() - 0.5) * 20, y: p.y, vx: (R() - 0.5) * 30, vy: -8, life: 0.6, s: 2, s1: 5, c: '#e8f0ff', add: false, k: 'smoke', a: 0.4, soft: true }); } this.g.fx.p({ x: p.x - 6, y: p.y - 44, vx: -6, vy: -18, life: 1.2, s: 2, s1: 6, c: '#d0d0e0', add: false, k: 'smoke', a: 0.3, soft: true }); }
      else if (run && stepN % T.dustEverySteps === 0) this.g.fx.p({ x: p.x, y: p.y - 1, vx: -p.vx * 0.1, vy: -6, life: 0.4, s: 1.5, s1: 3.5, c: this.map.theme === 'snow' ? '#ffffff' : '#d8c8a8', add: false, k: 'smoke', a: 0.35, soft: true });
    }
  }
  // Followers walk the leader's trail, fanned slightly to either side.
  trailAt(i, gap) {
    const n = Math.min(this.trail.length - 1, Math.round((i + 1) * gap)), q = this.trail[n];
    if (!q) return null;
    const a = this.trail[Math.max(0, n - 8)], dx = a[0] - q[0], dy = a[1] - q[1], d = Math.hypot(dx, dy);
    if (d < 1) return q;
    const off = (i % 2 ? -1 : 1) * (this.strider ? 14 : 7) * (Math.abs(dy) / d * 0.8 + 0.2);
    const x = q[0] - (dy / d) * off, y = q[1] + (dx / d) * off * 0.6;
    return blockedAt(this.map, x, y) ? q : [x, y];
  }
  follow(dt) {
    const gap = this.gap;
    const chain = [...this.party.slice(1), ...(this.pet ? [this.pet] : [])];
    chain.forEach((m, i) => {
      const q = this.trailAt(i, gap);
      if (!q) return;
      const dx = q[0] - m.x, dy = q[1] - m.y, d = Math.hypot(dx, dy);
      if (d > 120) { m.x = q[0]; m.y = q[1]; return; }
      const st = d > 0.5 ? Math.min(d, Math.max(d * damp(18, dt), 30 * dt)) : 0;
      m.moving = st > 0.15;
      if (st > 0) { m.x += (dx / d) * st; m.y += (dy / d) * st; if (d > 1.5) m.dir = dirOf(dx, dy, m.dir); m.anim += (st / T.walkPxPerSec) * T.walkCycleHz; }
    });
  }
  stopPath() { this.path = null; this.goal = null; this.stuck = 0; this.mark = null; }
  goTo(x, y, goal) {
    let path = findPath(this.map, this.p.x, this.p.y, x, y, this.solids);
    this.squeeze = false;
    const miss = q => (q?.length ? Math.hypot(q[q.length - 1][0] - x, q[q.length - 1][1] - y) : 1e9);
    // If someone blocks the only way, squeeze past them.
    if (miss(path) > 24) { const open = findPath(this.map, this.p.x, this.p.y, x, y); if (miss(open) < miss(path) - 16) { path = open; this.squeeze = true; } }
    if (!path?.length) return false;
    this.path = path; this.goal = goal ?? null; this.stuck = 0;
    this.mark = goal ? null : { x: path[path.length - 1][0], y: path[path.length - 1][1], t: 0 };
    return true;
  }

  live(dt, free) {
    const p = this.p;
    for (const e of this.ents) {
      e.anim += dt; e.moving = false;
      if (e.emote && (e.emote.t -= dt) <= 0) e.emote = null;
      if (!free) continue;
      if (e.t === 'npc' && e.wander) {
        if (e.to) {
          const dx = e.to[0] - e.x, dy = e.to[1] - e.y, d = Math.hypot(dx, dy);
          if (d < 2 || Math.hypot(p.x - e.x, p.y - e.y) < 14) { e.to = null; e.wait = 1.5 + R() * 3; }
          else { const st = Math.min(d, 28 * dt); if (!move(this.map, e, (dx / d) * st, (dy / d) * st)) e.to = null; e.dir = dirOf(dx, dy, e.dir); e.moving = true; }
        } else if ((e.wait -= dt) <= 0) { e.to = [e.hx + (R() - 0.5) * e.wander * 32, e.hy + (R() - 0.5) * e.wander * 24]; e.wait = 2; }
      }
      if (e.t === 'foe') {
        const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy), home = Math.hypot(e.x - e.hx, e.y - e.hy);
        if (!e.chase && !e.hold && d < T.aggroRadiusPx && this.grace <= 0) { e.chase = true; e.emote = { s: '!', t: 0.8 }; e.alert = 0.35; this.g.sfx('alert', { vol: 0.6 }); }
        if (e.chase && (home > T.enemyLeashPx || d > T.aggroRadiusPx * 2.2)) { e.chase = false; e.cool = 2; }
        if (e.cool > 0) { e.cool -= dt; e.chase = false; }
        let tx, ty, sp = 0;
        if (e.chase) { e.dir = dirOf(dx, dy, e.dir); if ((e.alert -= dt) <= 0) { tx = p.x; ty = p.y; sp = T.enemyChasePxPerSec; } }
        else if (home > 30 || e.cool > 0) { if (home > 4) { tx = e.hx; ty = e.hy; sp = 40; } }
        else if (!e.hold) { tx = e.hx + Math.cos(e.anim * 0.5) * 14; ty = e.hy + Math.sin(e.anim * 0.7) * 8; sp = 14; }
        else if (d < 80) e.dir = dirOf(dx, dy, e.dir);
        if (sp) { const ax = tx - e.x, ay = ty - e.y, ad = Math.hypot(ax, ay); if (ad > 1) { const st = Math.min(ad, sp * dt); move(this.map, e, (ax / ad) * st, (ay / ad) * st); e.dir = dirOf(ax, ay, e.dir); e.moving = true; } }
      }
    }
    for (const a of [p, ...this.party, ...this.cast.values()]) if (a.emote && (a.emote.t -= dt) <= 0) a.emote = null;
    if (this.mark) this.mark.t += dt;
    // gate motes
    for (const e of this.ents) if ((e.t === 'gate' || e.icon === 'save') && Math.abs(e.x - p.x) < 300 && Math.abs(e.y - p.y) < 250 && R() < dt * 10) this.g.fx.p({ x: e.x + (R() - 0.5) * 16, y: e.y - R() * 10, vy: -20 - R() * 20, life: 1, s: 1.5, c: e.t === 'gate' ? GATE_COL[e.to] : '#a0ffd0', k: R() < 0.3 ? 'spark' : undefined });
  }
  triggers(dt) {
    const p = this.p;
    this.grace -= dt;
    for (const e of this.ents) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (e.t === 'trig' && (d < e.r * 16 || e.zone?.(p.x / 16, p.y / 16))) { this.stopPath(); this.g.runScene(e.scene); return; }
      if (e.t === 'foe' && d < T.contactRadiusPx + (e.hold ? 6 : 0) && this.grace <= 0) { this.stopPath(); this.g.encounter(e); return; }
    }
  }

  // ------------------------------------------------------------ interaction
  usable(e) { return e.t === 'npc' || e.t === 'spot' || e.t === 'gate' || (e.t === 'chest' && !S.opened(this.g.s, e.n)); }
  target() {
    const p = this.p, [fx, fy] = DIRS[p.dir];
    let best = null, bs = 1e9;
    for (const e of this.ents) {
      if (!this.usable(e)) continue;
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy), reach = T.interactReachPx + (e.t === 'spot' || e.t === 'gate' ? 6 : 0);
      if (d > reach) continue;
      const dot = d < 4 ? 1 : (dx * fx + dy * fy) / d;
      if (dot < T.interactConeDot && d > 12) continue;
      const sc = d - dot * 10;
      if (sc < bs) { bs = sc; best = e; }
    }
    return best;
  }
  pick(x, y) {
    let best = null, bd = 18;
    for (const e of this.ents) {
      if (!this.usable(e) && e.t !== 'foe') continue;
      const cy = e.y - (e.t === 'npc' || e.t === 'gate' || e.t === 'foe' ? 14 : 6), d = Math.hypot(e.x - x, (cy - y) * 0.8);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  label(e) {
    if (e.t === 'npc') return e.id.startsWith('shop') ? 'Shop' : e.look === 'cat' ? 'Pet' : 'Talk';
    if (e.t === 'chest') return 'Open';
    if (e.t === 'gate') return `Travel: ${GATE_NAME[e.to][1]}`;
    return e.label ?? 'Look';
  }
  objectiveSpot() {
    const o = objective(this.g.s);
    if (o.map === this.id) return { x: o.x * 16, y: o.y * 16, text: o.text };
    const gate = this.ents.find(e => e.t === 'gate' && e.to === o.map) ?? this.ents.find(e => e.t === 'gate' && e.to === 'still');
    return gate ? { x: gate.x, y: gate.y, text: o.text, gate } : { text: o.text };
  }

  // ------------------------------------------------------------ scripted motion
  tween(a, x, y, o = {}) {
    a.tw?.res();
    return new Promise(res => { const d = Math.hypot(x - a.x, y - a.y); a.tw = { x0: a.x, y0: a.y, x1: x, y1: y, t: 0, d: o.dur ?? Math.max(0.01, d / (o.speed ?? 80)), arc: o.arc ?? 0, res }; if (d > 1) a.dir = dirOf(x - a.x, y - a.y, a.dir); });
  }
  stepTweens(dt) {
    for (const a of [this.p, ...this.cast.values()]) {
      if (a.fade) { a.alpha = Math.max(0, a.alpha - dt * a.fade.k); if (a.alpha <= 0) { const f = a.fade; a.fade = null; f.res(); } }
      const w = a.tw; if (!w) continue;
      w.t += dt; const k = clamp(w.t / w.d), ox = a.x, oy = a.y;
      a.x = w.x0 + (w.x1 - w.x0) * k; a.y = w.y0 + (w.y1 - w.y0) * k; a.z = Math.sin(k * Math.PI) * w.arc;
      a.moving = !w.arc;
      const d = Math.hypot(a.x - ox, a.y - oy);
      if (a === this.p) this.walked(d, dt, false); else a.anim = (a.anim ?? 0) + dt * 8;
      if (k >= 1) { a.tw = null; a.z = 0; a.moving = false; w.res(); }
    }
  }

  // ------------------------------------------------------------ camera
  clampCam(x, y) {
    const r = this.g.r, W = this.scene.W, H = this.scene.H;
    return { x: W <= r.vw ? (W - r.vw) / 2 : clamp(x, 0, W - r.vw), y: H <= r.vh ? (H - r.vh) / 2 : clamp(y, 0, H - r.vh) };
  }
  camGoal() {
    const r = this.g.r;
    const dl = this.g.dlg, lift = !dl.open || dl.cur.kind !== 'say' || dl.top ? 0 : dl.cur.opts ? 0.24 : 0.1;
    if (this.camLock) {
      const y = this.camLock.y - r.vh / 2 + r.vh * (lift ? lift - 0.02 : 0);
      // keep the one being asked in view above the choices
      return this.clampCam(this.camLock.x - r.vw / 2, lift > 0.2 ? Math.max(y, this.p.y - r.vh * 0.4) : y);
    }
    return this.clampCam(this.p.x + this.look.x - r.vw / 2, this.p.y - 14 + this.look.y - r.vh / 2 + r.vh * lift);
  }
  snapCam() { this.look = { x: 0, y: 0 }; Object.assign(this.cam, this.camGoal()); }
  camera(dt) {
    const p = this.p, on = feel.lookAhead && p.moving && !p.tw;
    this.look.x += ((on ? (p.vx / T.runPxPerSec) * T.camLookAheadPx : 0) - this.look.x) * damp(T.camLookAheadPerSec, dt);
    this.look.y += ((on ? (p.vy / T.runPxPerSec) * T.camLookAheadPx : 0) - this.look.y) * damp(T.camLookAheadPerSec, dt);
    const g = this.camGoal();
    if (this.camTw) {
      const w = this.camTw; w.t += dt; const k = w.d ? clamp(w.t / w.d) : 1, e = k * k * (3 - 2 * k);
      this.cam.x = w.x + (g.x - w.x) * e; this.cam.y = w.y + (g.y - w.y) * e;
      if (k >= 1) { this.camTw = null; w.res(); }
      return;
    }
    const k = damp(T.camFollowPerSec, dt);
    this.cam.x += (g.x - this.cam.x) * k; this.cam.y += (g.y - this.cam.y) * k;
  }
  panTo(x, y, d = 0.8) {
    this.camTw?.res();
    this.camLock = x === null ? null : { x, y };
    if (x === null) return Promise.resolve();
    return new Promise(res => { this.camTw = { x: this.cam.x, y: this.cam.y, t: 0, d, res }; });
  }

  // ------------------------------------------------------------ drawing
  body(a, look, extra) {
    const fig = !look.includes(':') && look !== 'cat';
    let spr, z = a.z ?? 0;
    if (fig) {
      let pose = a.pose ?? (a.moving ? 'walk' : 'idle'), f;
      if (pose === 'walk') f = Math.floor(a.anim ?? 0) % 4;
      else if (pose === 'idle') { const c = (this.t + (a.x % 7)) % 4; f = c < 0.12 ? 3 : Math.floor(c * 1.2) % 2; }
      else f = Math.floor(this.t * 3) % 2;
      if (a.moving && a.tw) { pose = a.tw.arc ? 'cheer' : 'walk'; f = Math.floor(a.anim) % 4; }
      spr = sprite(look, a.dir ?? 0, pose, pose === 'cheer' ? f % 2 : f);
    } else if (look === 'cat') spr = sprite('cat', a.dir === 2 ? 2 : 3, 'idle', a.moving ? Math.floor(this.t * 8) : Math.floor(this.t * 1.5));
    else spr = sprite(look, a.dir === 2 ? 2 : 3, a.moving ? 'walk' : 'idle', Math.floor(a.moving ? a.anim : this.t * 4 + a.x) % 4);
    return { x: a.x, y: a.y, z, spr, alpha: a.alpha ?? 1, shadow: fig ? 7 : clamp(spr.w * 0.35, 5, 60), ...extra };
  }
  view(free) {
    const out = [], lights = [], p = this.p, t = this.t;
    const marks = [];
    // While a scripted double stands on stage, hide the resident with the same look.
    const doubles = new Set([...this.cast.values()].map(a => a.look));
    this.party.forEach((m, i) => {
      const a = i ? m : p;
      if (this.hidden.has(m.hero) || (i && doubles.has(m.look))) return;
      out.push(this.body(a, m.look));
      if (a.emote) marks.push([a, a.emote, this.strider ? 56 : 38]);
      if (this.strider) lights.push({ x: a.x, y: a.y - 24, c: '#ffb070', r: 64, a: 0.5, bloom: 0.2 });
    });
    if (!this.strider) lights.push({ x: p.x, y: p.y - 16, c: '#ffe8d0', r: 70, a: 0.55, bloom: 0.15 });
    if (this.pet) out.push(this.body(this.pet, 'cat'));
    for (const a of this.cast.values()) {
      const b = this.body(a, a.look);
      if (a.k) { b.sx = b.sy = a.k; b.shadow *= a.k; }
      if (a.look.startsWith('a:')) { b.aura = '#ffe0a0'; b.z = 6 + Math.sin(t * 2) * 3; b.noShadow = true; lights.push({ x: a.x, y: a.y - 50, c: '#ffe0a0', r: 110, a: 1 }); }
      out.push(b);
      if (a.emote) marks.push([a, a.emote, Math.max(38, b.spr.h + 8)]);
    }
    for (const e of this.ents) {
      if (e.t === 'npc') {
        if (doubles.has(e.look) && HEROES.some(h => h.id === e.look)) continue;
        if (!free && this.g.inScene && this.party.some(m => m.look === e.look)) continue;
        out.push(this.body(e, e.look));
        if (e.mark && free) marks.push([e, { s: e.mark === 1 ? '!' : '?', c: e.mark === 1 ? '#ffd040' : '#80d8ff', pin: 1 }, 40]);
      } else if (e.t === 'foe') {
        if (this.g.inScene) continue;
        const b = this.body(e, e.look, e.chase ? { outline: '#ff5040' } : null);
        if (e.E.fly) b.z = 6 + Math.sin(t * 3 + e.hx) * 2;
        out.push(b);
        if (e.emote) marks.push([e, e.emote, b.spr.h + 10]);
      } else if (e.t === 'chest') {
        const open = S.opened(this.g.s, e.n);
        out.push({ x: e.x, y: e.y, spr: chestSprite(open, e.kind), shadow: 9 });
        if (!open && (t + e.n) % 2.5 < 0.03) this.g.fx.p({ x: e.x + (R() - 0.5) * 12, y: e.y - 12, life: 0.5, s: 2, c: '#fff0b0', k: 'spark' });
      } else if (e.t === 'gate') {
        const c = GATE_COL[e.to];
        out.push({ x: e.x, y: e.y, noShadow: true, draw: g => drawGate(g, e.x, e.y, c, t) });
        lights.push({ x: e.x, y: e.y - 16, c, r: 56, a: 0.9 });
      } else if (e.t === 'spot') {
        if (e.icon === 'purse') out.push({ x: e.x, y: e.y, spr: misc('purse'), shadow: 5 });
        if (e.icon === 'chest') out.push({ x: e.x, y: e.y, spr: chestSprite(false, 'iron'), shadow: 9, aura: '#80a0ff' });
        if (e.icon === 'save') { out.push({ x: e.x, y: e.y, noShadow: true, draw: g => drawSave(g, e.x, e.y, t) }); lights.push({ x: e.x, y: e.y - 8, c: '#80ffc0', r: 50, a: 0.9 }); }
        if (e.icon === 'rift') lights.push({ x: e.x, y: e.y - 30, c: this.g.s.stage >= ST.GATHER ? '#ff4060' : '#40e0ff', r: 90, a: 1, fl: 0.5 });
        if (!e.icon && (t * 0.8 + e.x) % 1.6 < 0.02) this.g.fx.p({ x: e.x + (R() - 0.5) * 10, y: e.y - 8 - R() * 8, life: 0.7, s: 2, c: '#fff4c0', k: 'spark' });
        if (e.mark && free) marks.push([e, { s: e.mark === 1 ? '!' : '?', c: e.mark === 1 ? '#ffd040' : '#80d8ff', pin: 1 }, e.icon === 'rift' ? 70 : 34]);
      }
    }
    if (this.id === 'opera' && this.g.s.stage <= ST.ARIA) for (const a of this.audience()) out.push(a);
    const peers = this.g.net?.bodies(this, out, marks, lights) ?? [];
    const obj = free ? this.objectiveSpot() : null;
    return {
      scene: this.scene, cam: this.cam, actors: out, fx: this.g.fx, mood: this.moodNow(), amb: this.amb(), focus: p, lights, tint: this.g.tint,
      under: g => {
        if (this.mark && this.path) { const k = (this.mark.t * 2) % 1; g.strokeStyle = `rgba(255,240,200,${0.8 - k * 0.7})`; g.lineWidth = 1; g.beginPath(); g.ellipse(this.mark.x, this.mark.y, 3 + k * 6, 1.5 + k * 3, 0, 0, 7); g.stroke(); }
      },
      over: g => {
        for (const [a, m, hgt] of marks) drawMark(g, a.x, a.y - hgt - (a.z ?? 0), m, t);
        for (const e of this.ents) if (e.t === 'gate' && e.to !== 'still' && free) {
          const near = Math.hypot(e.x - p.x, e.y - p.y) < 90;
          const [era, name] = GATE_NAME[e.to], c1 = textCanvas(name, GATE_COL[e.to]), c2 = textCanvas(era, '#e0e0f0');
          g.globalAlpha = near ? 1 : 0.75; g.drawImage(c1, Math.round(e.x - c1.width / 2), Math.round(e.y - 50)); if (near) g.drawImage(c2, Math.round(e.x - c2.width / 2), Math.round(e.y - 60)); g.globalAlpha = 1;
        }
        for (const q of peers) q(g);
        if (obj?.x !== undefined && this.g.opts.guide) this.drawGuide(g, obj);
      },
    };
  }
  audience() {
    if (this.crowd) return this.crowd;
    const looks = ['noble', 'man', 'woman', 'woman2', 'man2', 'elder', 'merchant'];
    this.crowd = [];
    let k = 0;
    for (const pr of this.map.props) if (pr.k === 'pew') for (let i = -1; i <= 1; i++) { k++; if ((k * 7) % 5 === 0) continue; const s = sprite(looks[(k * 3) % looks.length], 1, 'idle', 0), x = pr.x * 16 + i * 16, y = pr.y * 16;
      this.crowd.push({ x, y: y + 0.5, noShadow: true, draw: g => { const hh = Math.min(s.h, 20); g.drawImage(s.c, 0, 0, s.w, hh, Math.round(x - s.ax), Math.round(y - 8 - hh), s.w, hh); g.fillStyle = '#6a1428'; g.fillRect(x - 7, y - 9, 14, 5); g.fillStyle = '#a82a40'; g.fillRect(x - 7, y - 9, 14, 1); } }); }
    return this.crowd;
  }
  moodNow() { return this.g.weather ? { ...this.mood, weather: this.g.weather } : this.mood; }
  amb() { const a = this.mood.amb ?? this.map.amb ?? [1, 1, 1], k = this.g.lightK ?? 1; return k === 1 ? a : a.map(v => v * k); }
  drawGuide(g, o) {
    const r = this.g.r, p = this.p, d = Math.hypot(o.x - p.x, o.y - p.y);
    if (d < 40) return;
    const m = 16, top = this.g.placeT ? 30 : 34, sx = o.x - this.cam.x, sy = o.y - 20 - this.cam.y;
    const inside = sx > m && sx < r.vw - m && sy > top && sy < r.vh - m;
    const bob = Math.sin(this.t * 5) * 2;
    g.save();
    if (inside) {
      if (this.ents.some(e => e.mark === 1 && Math.hypot(e.x - o.x, e.y - o.y) < 60)) { g.restore(); return; }
      g.translate(Math.round(o.x), Math.round(o.y - (o.gate ? 66 : 30) + bob));
      diamond(g, 4);
    } else {
      const cx = r.vw / 2, cy = r.vh / 2, dx = sx - cx, dy = sy - cy;
      const k = Math.min((cx - m) / Math.abs(dx || 1e-6), (dy < 0 ? cy - top : cy - m) / Math.abs(dy || 1e-6));
      g.translate(Math.round(this.cam.x + cx + dx * k), Math.round(this.cam.y + cy + dy * k));
      g.rotate(Math.atan2(dy, dx)); g.translate(bob, 0);
      g.fillStyle = '#1a1028'; g.beginPath(); g.moveTo(9, 0); g.lineTo(-6, -8); g.lineTo(-2, 0); g.lineTo(-6, 8); g.fill();
      g.fillStyle = '#ffd040'; g.beginPath(); g.moveTo(6, 0); g.lineTo(-4, -5.5); g.lineTo(-0.5, 0); g.lineTo(-4, 5.5); g.fill();
    }
    g.restore();
  }
}

function diamond(g, s) {
  g.fillStyle = '#1a1028'; g.beginPath(); g.moveTo(0, -s - 3); g.lineTo(s + 2, 0); g.lineTo(0, s + 3); g.lineTo(-s - 2, 0); g.fill();
  g.fillStyle = '#ffd040'; g.beginPath(); g.moveTo(0, -s - 1); g.lineTo(s, 0); g.lineTo(0, s + 1); g.lineTo(-s, 0); g.fill();
  g.fillStyle = '#fff8d0'; g.fillRect(-1, -s + 2, 1, 3);
}
export function drawMark(g, x, y, m, t) {
  x = Math.round(x); y = Math.round(y + (m.pin ? Math.sin(t * 4 + x) * 2 : -Math.max(0, (m.t - 1.2) * 20)));
  if (m.pin) {
    g.fillStyle = '#1a1028'; g.fillRect(x - 6, y - 13, 12, 14); g.fillRect(x - 7, y - 12, 14, 12); g.fillRect(x - 2, y + 1, 4, 2);
    g.fillStyle = m.c; g.fillRect(x - 5, y - 12, 10, 12); g.fillRect(x - 6, y - 11, 12, 10); g.fillRect(x - 1, y, 2, 2);
    const c = textCanvas(m.s, '#1a1028', null); g.drawImage(c, x - Math.floor(c.width / 2), y - 12);
    return;
  }
  const c = textCanvas(m.s, m.c ?? (m.s === '!' ? '#e03030' : m.s === '♥' ? '#e04070' : '#2a2040'), null), w = Math.max(13, c.width + 6);
  g.fillStyle = '#1a1028'; g.fillRect(x - (w >> 1) - 1, y - 15, w + 2, 14); g.fillRect(x - (w >> 1), y - 16, w, 16); g.fillRect(x - 2, y, 4, 3);
  g.fillStyle = '#fffaf0'; g.fillRect(x - (w >> 1), y - 15, w, 14); g.fillRect(x - 1, y - 1, 2, 3);
  g.drawImage(c, x - Math.floor(c.width / 2), y - 14);
}
export function drawGate(g, x, y, c, t, k = 1) {
  x = Math.round(x); y = Math.round(y);
  g.save();
  g.globalAlpha = 0.5 * k; g.fillStyle = c; g.beginPath(); g.ellipse(x, y, 13, 5, 0, 0, 7); g.fill();
  g.globalAlpha = 0.9 * k; g.fillStyle = '#0a0828'; g.beginPath(); g.ellipse(x, y - 18, 10 * k, 16 * k, 0, 0, 7); g.fill();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.8 * k; g.drawImage(glowSprite(c), x - 26, y - 46, 52, 56);
  for (let i = 0; i < 4; i++) {
    g.globalAlpha = (0.9 - i * 0.15) * k; g.strokeStyle = i % 2 ? '#ffffff' : c; g.lineWidth = i ? 1 : 2;
    const a = t * (2 + i) * (i % 2 ? -1 : 1);
    g.beginPath(); g.ellipse(x, y - 18, Math.max(0.1, (10 - i * 2.4) * k), Math.max(0.1, (16 - i * 3.6) * k), 0, a, a + 4.4); g.stroke();
  }
  g.restore();
}
function drawSave(g, x, y, t) {
  g.save(); g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.7; g.drawImage(glowSprite('#60ffb0'), x - 18, y - 22, 36, 30);
  for (let i = 0; i < 4; i++) { const a = t * 2 + i * 1.57, s = 2 + Math.sin(t * 5 + i); g.fillStyle = i % 2 ? '#ffffff' : '#a0ffd0'; const px = Math.round(x + Math.cos(a) * 7), py = Math.round(y - 8 + Math.sin(a) * 4); g.fillRect(px - s, py, s * 2 + 1, 1); g.fillRect(px, py - s, 1, s * 2 + 1); }
  g.restore();
}
