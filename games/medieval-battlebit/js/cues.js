// Maps game events to sounds heard from the listener's position. No DOM.
import { WEAPONS, VEHICLES, CLASSES, WID } from '../core/data.js';
import { getMap, MAT } from '../core/map.js';
import { ALIVE } from '../core/sim.js';
import { T } from '../core/tuning.js';
import { clamp, rng } from '../core/util.js';

const SHOT = { longbow: 'bow', crossbow: 'xbow', repeater: 'repeater', axes: 'toss', bombard: 'cannon', firepot: 'toss', smokepot: 'toss', ballista: 'ballista', boulder: 'catapult', skybolts: 'repeater', skyfire: 'toss', lance: 'heave' };
export const CAPTIONS = { horn: 'War horn: banner taken', hornfoe: 'Horn: banner lost', incoming: 'Boulders incoming', warn: 'Foe about to strike', gallop: 'Hooves', fuse: 'Fuse burning', scout: "Hunter's horn", quake: 'Heavy impact', boom0: 'Explosion', cannon: 'Bombard fires', catapult: 'Mangonel looses', ready: 'Barrage ready' };

export class Cues {
  constructor() { this.r = rng(99); this.t = 0; this.last = {}; this.coin = 0; this.coinT = 0; this.loopT = {}; this.heartT = 0; this.wasReady = false; this.out = []; this.L = { x: 0, y: 0, z: 0, yaw: 0 }; this.heat = 0; }
  pick(base, n) { let i = (this.r() * n) | 0; if (i === this['l' + base]) i = (i + 1) % n; this['l' + base] = i; return base + i; }
  // flat (non-positional) or positional
  play(name, vol = 1, o = {}) {
    const gap = o.gap ?? 0.03; if (this.t - (this.last[name] ?? -9) < gap) return;
    let pan = 0, v = vol, dir = null;
    if (o.x !== undefined) {
      const dx = o.x - this.L.x, dz = o.z - this.L.z, d = Math.hypot(dx, dz, (o.y ?? this.L.y) - this.L.y), range = o.range || 60;
      if (d > range) return;
      v *= Math.pow(1 - d / range, 1.6) * Math.min(1, 6 / Math.max(d, 1) + 0.35);
      const hd = Math.hypot(dx, dz) || 1; pan = clamp((dx * Math.cos(this.L.yaw) - dz * Math.sin(this.L.yaw)) / hd, -1, 1) * 0.8 * Math.min(1, hd / 3);
      dir = Math.atan2(dx * Math.cos(this.L.yaw) - dz * Math.sin(this.L.yaw), -dx * Math.sin(this.L.yaw) - dz * Math.cos(this.L.yaw));
    }
    if (v < 0.02) return;
    this.last[name] = this.t;
    const vary = o.vary ?? 0.07;
    this.out.push({ name, vol: Math.min(1.2, v), rate: (o.rate || 1) * (1 + (this.r() * 2 - 1) * vary), pan, delay: o.delay || 0, duck: o.duck || 0, cap: o.cap ? CAPTIONS[name] || o.cap : null, dir });
  }
  crumble(ids, into) {
    const p = getMap().pieces[ids[0]]; if (!p) return;
    const n = ids.length > 6 ? 'collapse' : p.mat === MAT.stone || p.mat === MAT.plaster || p.mat === MAT.dark ? 'stone' : 'wood';
    if (into) this.out = into;
    this.play(n, 0.9, { x: p.cx, y: p.cy, z: p.cz, range: n === 'collapse' ? 130 : 70, gap: 0.12 });
  }
  frame(g, evs, dt, L) {
    this.t += dt; this.out = []; if (L) this.L = L;
    const w = g.world, me = g.me, P = g.p, mi = me ? me.i : -1, at = (s, range = 50, x = {}) => ({ x: s.x, y: s.y, z: s.z, range, ...x });
    this.heat = Math.max(0, this.heat - dt * 0.08);
    for (const e of evs) {
      const W = WEAPONS[e.w];
      switch (e.type) {
        case 'swing': this.play(W.heavy ? 'heave' : 'swing' + (e.n % 3), 0.7); break;
        case 'hit':
          this.heat = Math.min(1, this.heat + 0.15);
          if (e.melee) { this.play(this.pick('hit', 3), 0.9, { rate: e.heavy ? 0.8 : 1 }); if (this.r() < 0.4) this.play(this.pick('clang', 3), 0.25); }
          this.play(e.head ? 'headshot' : 'tick', e.head ? 0.8 : 0.6, { vary: 0.02 }); break;
        case 'vhit': this.play(e.melee ? 'knock' : 'thunk', 0.7); this.play('tick', 0.4); break;
        case 'repair': this.play(this.pick('clang', 3), 0.5, { rate: 0.7 }); break;
        case 'smash': this.play(e.mat === MAT.stone || e.mat === MAT.rock || e.mat === MAT.plaster ? 'chip' : 'knock', 0.9, { rate: e.heavy ? 0.75 : 1 }); break;
        case 'fire': this.play(SHOT[W.id], W.auto ? 0.55 : 0.8, { duck: W.kind === 'lob' ? 0.4 : 0 }); break;
        case 'vfire': this.play(SHOT[W.id], W.auto ? 0.4 : 0.9, { rate: W.auto ? 0.8 : 1 }); break;
        case 'draw': this.play('draw', 0.7); break;
        case 'reload': this.play('reload', 0.7, { rate: clamp(0.9 / W.reloadS * 1.3, 0.6, 1.3), vary: 0 }); break;
        case 'reloaded': if (W.reloadS > 0.6) this.play('loaded', 0.7); break;
        case 'toss': this.play('toss', 0.8, { rate: 0.8 }); break;
        case 'thunk': this.play('thunk', 0.5, at(e.p, 40)); break;
        case 'impact': if (W && W.kind !== 'lob') this.play('thunk', 0.5, at(e, 50, { gap: 0.05 })); break;
        case 'swap': this.play('swap', 0.7); break;
        case 'guard': this.play('swap', 0.4, { rate: 0.7 }); break;
        case 'refuse': this.play('refuse', 0.7, { gap: 0.25, vary: 0 }); break;
        case 'jump': this.play('jump', 0.8); break;
        case 'land': this.play('land', clamp(e.v / 10, 0.3, 1)); break;
        case 'step': this.play(e.wet ? 'splash' : this.pick('step', 3), e.run ? 0.9 : 0.6, { vary: 0.1 }); break;
        case 'chan': this.play('bandage', 0.9); break;
        case 'healed': this.play('heal', 0.7, { vary: 0 }); break;
        case 'gadgetUsed': this.play({ charge: 'charge', satchel: 'place', supply: 'place', keg: 'place', mark: 'scout' }[e.g], 0.8); if (e.g === 'keg') this.play('fuse', 0.8); break;
        case 'spotted': this.play('spot', 0.8, { vary: 0 }); break;
        case 'mounted': { const V = VEHICLES[w.vehs[e.v].type]; this.play(V.id === 'horse' ? 'neigh' : V.air ? 'flap' : 'creak', 0.8); break; }
        case 'spur': this.play('neigh', 0.6, { rate: 1.1 }); break;
        case 'dismounted': this.play('land', 0.7); break;
        case 'bump': this.play('knock', 1, { rate: 0.6, gap: 0.4 }); break;
        // ---- battle
        case 'shot': {
          if (!W || e.by === mi) break; const n = SHOT[W.id]; if (!n) break;
          this.play(n, W.mounted ? 0.9 : 0.55, at(e, W.mounted ? 140 : W.kind === 'lob' && !W.thrown ? 90 : 45, { gap: W.auto ? 0.09 : 0.05, vary: 0.1 }));
          // near misses whistle past
          if (W.kind === 'shot') { const sp = Math.hypot(e.vx, e.vy, e.vz), dx = this.L.x - e.x, dy = this.L.y - e.y, dz = this.L.z - e.z, t = (dx * e.vx + dy * e.vy + dz * e.vz) / (sp * sp); if (t > 0.05 && t < 1.5 && Math.hypot(dx - e.vx * t, dy - e.vy * t, dz - e.vz * t) < 3) this.play('whizz', 0.8, { delay: Math.max(0, t - 0.12), gap: 0.15 }); }
          break;
        }
        case 'hurt': if (e.s === mi) { this.play(this.pick('hurt', 2), clamp(0.5 + e.amt / 50, 0.5, 1), { gap: 0.12 }); this.heat = Math.min(1, this.heat + 0.3); } break;
        case 'wind': if (e.to === mi) this.play('warn', 0.9, at(w.men[e.s], 20, { gap: 0.3, cap: 1 })); break;
        case 'block': { const s = w.men[e.s]; if (e.s === mi || e.by === mi) this.play(W && W.kind === 'shot' ? 'block' : this.pick('clang', 3), 0.8); else if (s) this.play(this.pick('clang', 3), 0.5, at(s, 35, { gap: 0.1 })); break; }
        case 'parry': if (e.s === mi || e.by === mi) this.play('parry', 0.9, { vary: 0, duck: 0.4 }); break;
        case 'guardbreak': if (e.s === mi || e.by === mi) this.play('wood', 0.9); break;
        case 'kill': {
          const s = w.men[e.s]; if (!s) break;
          if (e.by === mi && e.s !== mi) { this.play('killmark', 0.8, { vary: 0, rate: 1 + Math.min(5, (e.multi || 1) - 1) * 0.06 }); if (W?.kind === 'melee') this.play('slay', 0.8); this.heat = Math.min(1, this.heat + 0.3); }
          if (e.s === mi) { this.play('slay', 1, { rate: 0.7, duck: 0.8 }); break; }
          if (this.r() < 0.6 || e.by === mi) this.play(this.pick('cry', 3), 0.6, at(s, 40, { gap: 0.25, vary: 0.12 }));
          if (W?.kind === 'melee' && e.by !== mi) this.play(this.r() < 0.5 ? this.pick('clang', 3) : this.pick('hit', 3), 0.5, at(s, 40, { gap: 0.08 }));
          break;
        }
        case 'revive': if (e.s === mi || e.by === mi) this.play('heal', 0.9, { vary: 0 }); break;
        case 'supplied': if (e.s === mi && e.got) this.play('loaded', 0.8); break;
        case 'boom': {
          if (!W) break; const d = Math.hypot(e.x - this.L.x, e.z - this.L.z);
          if (W.smoke) { this.play('smoke', 0.8, at(e, 50)); break; }
          if (d < 30) this.heat = Math.min(1, this.heat + 0.2);
          if (d > 110) this.play('farboom', 0.8, at(e, 450, { gap: 0.2, delay: Math.min(0.5, d / 600) }));
          else { this.play(e.w === WID.boulder ? 'quake' : this.pick('boom', 2), 1, at(e, 160, { gap: 0.06, duck: d < 30 ? 0.5 : 0, rate: W.radiusM > 6 ? 0.85 : 1.05, cap: d < 40 ? 'Explosion' : 0 })); if (W.fire) this.play('fire', 0.6, at(e, 50)); }
          break;
        }
        case 'wreck': if (VEHICLES[w.vehs[e.v]?.type]?.id === 'horse') this.play('neigh', 0.7, at(e, 60, { rate: 0.8 })); else this.play('collapse', 0.9, at(e, 120)); break;
        case 'broke': this.crumble(e.ids); break;
        case 'vhurt': if (me && P.veh === e.v) this.play(VEHICLES[P.v.type].id === 'horse' ? 'hit1' : 'knock', 0.8, { gap: 0.15, rate: 0.7 }); break;
        case 'score': if (e.s === mi && e.k !== 'kill') { this.coin = this.t - this.coinT < 1.5 ? Math.min(8, this.coin + 1) : 0; this.coinT = this.t; this.play('coin', 0.6, { vary: 0, rate: Math.pow(2, [0, 2, 4, 5, 7, 9, 11, 12, 14][this.coin] / 12), gap: 0.06 }); } break;
        case 'taken': if (me) this.play(e.team === me.team ? 'horn' : 'hornfoe', 0.75, { vary: 0, duck: 0.5, cap: 1, gap: 1 }); break;
        case 'neutral': this.play('order', 0.5, { rate: 0.75, vary: 0, gap: 1 }); break;
        case 'order': if (me && e.q === me.squad) this.play('order', 0.8, { vary: 0 }); break;
        case 'barrage': this.play('hornfoe', 0.8, { rate: 0.8, vary: 0, duck: 0.6 }); for (let i = 0; i < 4; i++) { this.last.incoming = -9; this.play('incoming', 0.9, { x: e.x, z: e.z, range: 160, delay: T.barrageDelayS - 1.1 + i * 0.8, cap: i === 0 }); } break;
        case 'gadget': if (e.s !== mi) { const id = CLASSES[e.c]?.gadget; if (id === 'mark') this.play('scout', 0.5, at(e, 90, { gap: 2, cap: 1 })); else if (id === 'keg') this.play('fuse', 0.9, at(e, 30, { cap: 1 })); else if (id !== 'charge') this.play('place', 0.6, at(e, 30)); } break;
        case 'end': if (me) this.play(e.w === me.team ? 'victory' : 'defeat', 1, { vary: 0, duck: 1 }); break;
        case 'spawned': if (!this.cried) { this.cried = true; this.play('warcry', 0.6, { delay: 0.3 }); this.play('horn', 0.5, { vary: 0 }); } break;
      }
    }
    // engines in motion
    for (const v of w.vehs) {
      if (!v.alive || v.driver < 0) continue; const V = VEHICLES[v.type], sp = Math.abs(v.speed), k = 'v' + v.i;
      if (Math.abs(v.x - this.L.x) > 60 || Math.abs(v.z - this.L.z) > 60) continue;
      this.loopT[k] = (this.loopT[k] || 0) - dt; if (this.loopT[k] > 0) continue;
      const own = me && P.veh === v.i, o = own ? { gap: 0 } : at(v, 55, { gap: 0.1, cap: V.id === 'horse' && v.team !== me?.team });
      if (V.air) { this.loopT[k] = 0.9; this.play('flap', own ? 0.5 : 0.8, o); }
      else if (sp > 3) { if (V.id === 'horse') { this.loopT[k] = clamp(5 / sp, 0.3, 0.7); this.play('gallop', own ? 0.55 : 0.9, o); } else { this.loopT[k] = 0.55; this.play('creak', own ? 0.5 : 0.9, { ...o, rate: V.id === 'ram' ? 0.7 : 1 }); } }
    }
    if (me) {
      const ready = g.squad.renown >= T.renownMax; if (ready && !this.wasReady) this.play('ready', 0.8, { vary: 0, cap: 1 }); this.wasReady = ready;
      if (me.st === ALIVE && me.hp < me.maxHp * 0.35 || me.st === 2) { this.heartT -= dt; if (this.heartT <= 0) { this.heartT = 0.9; this.play('heart', 0.8, { vary: 0 }); } }
    }
    return this.out;
  }
}
