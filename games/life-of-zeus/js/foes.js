// Foes and bosses. Every attack winds up visibly before it lands.
import { T } from './tuning.js';
import { clamp, approach, sign, damp, lerp } from './util.js';

export const FOES = {
  imp: { hp: 14, w: 50, h: 56, speed: 150, pts: 80, ai: 'melee', reach: 90, wind: 0.55, lunge: 520, rest: 1.3 },
  shade: { hp: 40, w: 56, h: 96, speed: 190, pts: 100, ai: 'melee', reach: 150, wind: 0.55, lunge: 760, rest: 1.2 },
  hoplite: { hp: 80, w: 60, h: 135, speed: 150, pts: 180, ai: 'melee', reach: 170, wind: 0.65, lunge: 620, rest: 1.4, armor: 'front' },
  slinger: { hp: 36, w: 52, h: 128, speed: 170, pts: 140, ai: 'ranged', keep: 480, wind: 0.7, rest: 2.3, shot: 'rock' },
  serpent: { hp: 55, w: 70, h: 90, speed: 130, pts: 150, ai: 'ranged', keep: 420, wind: 0.7, rest: 2.2, shot: 'venom' },
  harpy: { hp: 36, w: 80, h: 70, speed: 260, pts: 140, ai: 'flyer', wind: 0.65, rest: 2.0 },
  ember: { hp: 20, w: 54, h: 54, speed: 175, pts: 90, ai: 'bomber', wind: 0.75 },
  brute: { hp: 260, w: 120, h: 210, speed: 95, pts: 450, ai: 'brute', reach: 210, wind: 0.9, rest: 1.8, heavy: true },
  wisp: { hp: 40, w: 60, h: 70, speed: 200, pts: 120, ai: 'flyer', wind: 0.7, rest: 2.2, cause: 'atropos' },
  // stationary things to break
  target: { hp: 40, w: 80, h: 80, speed: 0, pts: 0, ai: 'none', anchored: true, objective: true },
};

export function makeFoe(w, kind, x, y, o) {
  const D = FOES[kind] ?? BOSSES[kind] ?? FOES.target;
  const k = o.hpK ?? w.vars.hpK ?? 1;
  const f = {
    id: w.id(), kind, x, y, px: x, py: y, vx: 0, vy: 0, kx: 0, face: x < w.W / 2 ? 1 : -1,
    w: D.w, h: D.h, hp: D.hp * k, maxHp: D.hp * k, speed: D.speed || 0, pts: D.pts || 0, ai: D.ai, D,
    armor: D.armor || null, heavy: !!D.heavy, anchored: !!D.anchored, objective: !!D.objective, boss: !!D.boss,
    state: 'enter', st: 0, t: w.r() * 10, cd: w.r.range(0.6, 1.4), flash: 0, guardBreak: 0, dead: false, deadT: 0, wake: T.foeWakeSec,
    cause: D.cause || kind, seed: w.r(), ...o,
  };
  if (o.hp) f.maxHp = o.maxHp ?? o.hp;
  if (f.ai === 'none' || f.boss) { f.state = 'idle'; f.wake = 0; }
  D.init?.(w, f);
  return f;
}

const go = (f, s) => { f.state = s; f.st = 0; };
function tokens(w, group) {
  if (!T.on.tokens) return true;
  let n = 0; for (const f of w.foes) if (!f.dead && f.token === group) n++;
  const me = w.me, low = me && me.hp <= 2 && !w.coop;
  const cap = (group === 'melee' ? T.meleeTokens : T.rangedTokens) + (w.vars.extraTokens || 0) - (low ? 1 : 0);
  return n < Math.max(1, cap);
}
const take = (w, f, g) => { if (!tokens(w, g)) return false; f.token = g; return true; };

export function updateFoe(w, f, dt) {
  f.t += dt; f.st += dt; f.flash -= dt; f.guardBreak -= dt; f.cd -= dt;
  if (f.kx) { f.x += f.kx * dt; f.kx = damp(f.kx, 0, T.foeKnockDecay, dt); if (Math.abs(f.kx) < 5) f.kx = 0; if (f.state !== 'enter') f.x = clamp(f.x, 30, w.W - 30); }
  if (f.update) return f.update(w, f, dt);
  if (f.D.update) return f.D.update(w, f, dt);
  if (f.ai === 'none') return;
  const h = w.nearestHero(f.x, f.y);
  if (f.state === 'enter') {
    f.wake -= dt;
    const inside = clamp(f.x, 60, w.W - 60);
    if (inside !== f.x) f.x = approach(f.x, inside, 300 * dt);
    if (f.wake <= 0 && inside === f.x) go(f, 'move');
    if (f.ai === 'flyer' || f.ai === 'bomber') f.y += Math.sin(f.t * 3) * 20 * dt;
    return;
  }
  if (!h || w.over) { f.vx = 0; f.token = null; if (f.state !== 'move') go(f, 'move'); return; }
  AI[f.ai](w, f, h, dt);
  // personal space
  if (f.ai !== 'flyer' && f.ai !== 'bomber') for (const g of w.foes) {
    if (g === f || g.dead || g.anchored || g.boss || g.ai === 'flyer' || g.ai === 'bomber') continue;
    const d = f.x - g.x, m = (f.w + g.w) * 0.45;
    if (Math.abs(d) < m) f.x += (d === 0 ? (f.id > g.id ? 1 : -1) : sign(d)) * 60 * dt;
  }
}

function walk(f, dir, sp, dt, w) { f.vx = approach(f.vx, dir * sp, 1400 * dt); f.x = clamp(f.x + f.vx * dt, 30, w.W - 30); }
function touch(w, f, h, pad = 0) {
  const b = w.hurtbox(h);
  if (Math.abs(b.x - f.x) < f.w / 2 + b.hw + pad && b.y + b.hh > f.y && b.y - b.hh < f.y + f.h) return w.hurt(h, 1, f.cause, f.x);
  return false;
}

const AI = {
  melee(w, f, h, dt) {
    const D = f.D, dx = h.x - f.x, ad = Math.abs(dx);
    switch (f.state) {
      case 'move': {
        f.face = sign(dx);
        const ready = f.cd <= 0;
        if (ad > D.reach * 0.8 || (!ready && ad > 260)) walk(f, f.face, f.speed, dt, w);
        else if (!ready && ad < 150) walk(f, -f.face, f.speed * 0.5, dt, w);
        else walk(f, 0, 0, dt, w);
        if (ready && ad < D.reach + 40 && h.y < 200) {
          if (take(w, f, 'melee')) { go(f, 'wind'); f.vx = 0; w.emit('windup', { f, kind: f.kind, x: f.x, y: f.y + f.h }); }
          else f.cd = 0.4;
        }
        break;
      }
      case 'wind':
        if (f.st > D.wind) { go(f, 'attack'); f.struck = false; w.emit('lunge', { f, kind: f.kind, x: f.x, y: f.y }); }
        break;
      case 'attack':
        f.x = clamp(f.x + f.face * D.lunge * (1 - f.st / 0.3) * dt, 30, w.W - 30);
        if (!f.struck) for (const q of w.heroes) if (!q.down && touch(w, f, q, f.kind === 'hoplite' ? 40 : 8)) f.struck = true;
        if (f.st > 0.26) { go(f, 'rest'); f.token = null; }
        break;
      default:
        if (f.st > 0.55) { go(f, 'move'); f.cd = D.rest * w.r.range(0.7, 1.3); }
    }
  },
  ranged(w, f, h, dt) {
    const D = f.D, dx = h.x - f.x, ad = Math.abs(dx);
    if (f.state === 'move') {
      f.face = sign(dx);
      const cornered = (f.x < 120 && dx > 0) || (f.x > w.W - 120 && dx < 0);
      if (ad > D.keep + 120) walk(f, f.face, f.speed, dt, w);
      else if (ad < D.keep - 160 && !cornered) walk(f, -f.face, f.speed * 0.8, dt, w);
      else walk(f, 0, 0, dt, w);
      if (f.cd <= 0 && ad < 1000) {
        if (take(w, f, 'ranged')) { go(f, 'wind'); f.vx = 0; w.emit('windup', { f, kind: f.kind, x: f.x, y: f.y + f.h }); } else f.cd = 0.5;
      }
    } else if (f.state === 'wind') {
      if (f.st > D.wind) {
        go(f, 'rest'); f.token = null;
        const sx = f.x + f.face * 30, sy = f.y + f.h * 0.8;
        f.shotsFired = (f.shotsFired || 0) + 1;
        if (D.shot === 'venom') {
          const a = Math.atan2(h.y + 60 - sy, h.x - sx);
          for (const o of [-0.16, 0.16]) w.orb(sx, sy, Math.cos(a + o) * 430, Math.sin(a + o) * 430, { kind: 'venom', cause: f.cause, r: 14 });
          if (f.shotsFired > 1) w.orb(sx, sy, Math.cos(a) * 470, Math.sin(a) * 470, { kind: 'venom', cause: f.cause, r: 14 });
        } else {
          const miss = f.shotsFired === 1 ? f.face * 130 : 0; // the first stone always misses, in plain view
          w.lob(sx, sy, h.x + miss, 40, clamp(ad / 650, 0.75, 1.25), { kind: 'rock', cause: f.cause, r: 15 });
        }
        w.emit('foeShoot', { f, kind: f.kind, x: sx, y: sy });
      }
    } else if (f.st > 0.5) { go(f, 'move'); f.cd = D.rest * w.r.range(0.8, 1.3); }
  },
  flyer(w, f, h, dt) {
    const D = f.D;
    if (f.state === 'move') {
      f.side ??= sign(f.x - h.x);
      let tx = h.x + f.side * 280; if (tx < 80 || tx > w.W - 80) { f.side = -f.side; tx = h.x + f.side * 280; }
      const ty = 330 + Math.sin(f.t * 1.7 + f.seed * 6) * 50;
      f.vx = damp(f.vx, clamp((tx - f.x) * 2, -f.speed, f.speed), 3, dt); f.vy = damp(f.vy, clamp((ty - f.y) * 2, -f.speed, f.speed), 3, dt);
      f.x += f.vx * dt; f.y += f.vy * dt; f.face = sign(h.x - f.x);
      if (f.cd <= 0 && Math.abs(h.x - f.x) < 520) {
        if (take(w, f, 'ranged')) { go(f, 'wind'); w.emit('windup', { f, kind: f.kind, x: f.x, y: f.y + f.h }); } else f.cd = 0.5;
      }
    } else if (f.state === 'wind') {
      f.vx = damp(f.vx, -f.face * 60, 6, dt); f.vy = damp(f.vy, 80, 6, dt); f.x += f.vx * dt; f.y += f.vy * dt;
      if (f.st < D.wind - 0.25 || f.tx == null) { f.tx = h.x; f.ty = Math.max(10, h.y + 20); f.face = sign(h.x - f.x); }
      if (f.st > D.wind) {
        go(f, 'attack'); const dx = f.tx - f.x, dy = f.ty - f.y, d = Math.hypot(dx, dy) || 1;
        f.vx = (dx / d) * 900; f.vy = (dy / d) * 900; f.dur = d / 900 + 0.12; f.struck = false;
        w.emit('lunge', { f, kind: f.kind, x: f.x, y: f.y });
      }
    } else if (f.state === 'attack') {
      f.x = clamp(f.x + f.vx * dt, 30, w.W - 30); f.y = Math.max(5, f.y + f.vy * dt);
      if (!f.struck) for (const q of w.heroes) if (!q.down && touch(w, f, q)) f.struck = true;
      if (f.st > f.dur) { go(f, 'rest'); f.token = null; f.tx = null; }
    } else {
      f.vx = damp(f.vx, 0, 5, dt); f.vy = damp(f.vy, 120, 4, dt); f.x = clamp(f.x + f.vx * dt, 30, w.W - 30); f.y += f.vy * dt;
      if (f.st > 0.7) { go(f, 'move'); f.cd = D.rest * w.r.range(0.8, 1.3); }
    }
  },
  bomber(w, f, h, dt) {
    if (f.state === 'move') {
      const dx = h.x - f.x, dy = h.y + 40 - f.y, d = Math.hypot(dx, dy) || 1;
      f.vx = damp(f.vx, (dx / d) * f.speed, 3, dt); f.vy = damp(f.vy, (dy / d) * f.speed + Math.sin(f.t * 5) * 60, 3, dt);
      f.x += f.vx * dt; f.y += f.vy * dt; f.face = sign(dx);
      if (d < 120) {
        go(f, 'wind');
        w.hazard({ shape: 'ring', x: f.x, y: f.y + 27, r: 135, warn: f.D.wind, live: 0.12, kind: 'burst', cause: 'ember',
          follow: (w, z) => { if (f.dead) z.dead = true; }, onFire: w => { f.dead = true; f.deadT = 1; f.hp = 0; w.emit('burst', { x: f.x, y: f.y + 27 }); w.script?.killed?.(w, f, null); } });
      }
    }
  },
  brute(w, f, h, dt) {
    const D = f.D, dx = h.x - f.x, ad = Math.abs(dx);
    if (f.state === 'move') {
      f.face = sign(dx);
      walk(f, ad > D.reach * 0.7 ? f.face : 0, f.speed, dt, w);
      if (f.cd <= 0 && ad < D.reach + 60) {
        if (take(w, f, 'melee')) {
          go(f, 'wind'); f.vx = 0; w.emit('windup', { f, kind: f.kind, x: f.x, y: f.y + f.h });
          const x = f.x + f.face * 110;
          w.hazard({ x, y: 0, w: 230, h: 150, warn: D.wind, live: 0.15, kind: 'slam', cause: 'brute', fromX: f.x,
            follow: (w, z) => { if (f.dead) z.dead = true; },
            onFire: w => { for (const d of [-1, 1]) w.hazard({ shape: 'wave', x: x + d * 60, y: 0, w: 60, h: 55, warn: 0, live: 1.1, vx: d * 560, kind: 'quake', cause: 'brute' }); } });
        } else f.cd = 0.5;
      }
    } else if (f.state === 'wind') { if (f.st > D.wind) { go(f, 'attack'); f.token = null; } }
    else if (f.state === 'attack') { if (f.st > 0.4) go(f, 'rest'); }
    else if (f.st > 0.8) { go(f, 'move'); f.cd = D.rest; }
  },
};

// ====================================================================== bosses
// A boss keeps `f.hp` as the shared pool. Extra weak points forward damage.
function part(w, boss, kind, o) {
  return w.spawn('target', boss.x, boss.y, { kind, boss: false, part: true, owner: boss, objective: false, noDrop: true, unkillable: true, hp: 1e9, anchored: true, quiet: true, prio: 100,
    onHit: (w, p, dmg, info, hero) => { p.hp = 1e9; damageBoss(w, boss, dmg * (p.mult || 1), info, hero); }, ...o });
}
function damageBoss(w, b, dmg, info, hero) {
  if (b.dead || b.hp <= 0) return;
  b.hp = Math.max(b.minHp ?? 0, b.hp - dmg); b.flash = T.hitFlashSec;
  if (b.hp <= 0) w.kill(b, hero, info);
}
const enraged = f => f.hp < f.maxHp * 0.5;
function nextMove(w, f, list) {
  const opts = list.filter(m => m !== f.last); f.last = w.r.pick(opts.length ? opts : list); return f.last;
}
function fan(w, x, y, tx, ty, n, spread, sp, o) {
  const a = Math.atan2(ty - y, tx - x);
  for (let i = 0; i < n; i++) { const q = a + (i - (n - 1) / 2) * spread; w.orb(x, y, Math.cos(q) * sp, Math.sin(q) * sp, o); }
}
function rain(w, n, o = {}, aimAt) {
  const xs = [];
  if (aimAt) xs.push(aimAt.x);
  let guard = 0;
  while (xs.length < n && guard++ < 100) { const x = w.r.range(100, w.W - 100); if (xs.every(q => Math.abs(q - x) > 230)) xs.push(x); }
  xs.forEach((x, i) => w.hazard({ x, y: 0, w: 130, h: 900, warn: 1.0 + i * 0.12, live: 0.2, kind: 'rock', cause: 'rock', ...o }));
}

export const BOSSES = {
  // ---------------------------------------------------------------- Kampe
  kampe: {
    name: 'Kampe', title: 'Jailer of Tartarus', hp: 1900, w: 170, h: 230, boss: true, heavy: true, pts: 4000, ay: 130,
    init(w, f) { f.cd = 1.4; f.y = 0; f.linger = 3; },
    update(w, f, dt) {
      const h = w.nearestHero(f.x); if (!h || w.over) return;
      const hot = enraged(f), dx = h.x - f.x;
      if (hot && !f.raged) { f.raged = true; w.emit('rage', { f, x: f.x, y: 150 }); w.sayNow('kampe', 'A thousand years I’ve kept this door. A thousand!'); w.pickup('nectar', w.W / 2, 450); }
      switch (f.state) {
        case 'idle': {
          f.face = sign(dx); f.y = damp(f.y, 0, 8, dt);
          const want = Math.abs(dx) > 420 ? f.face : Math.abs(dx) < 220 ? -f.face * 0.6 : 0;
          f.vx = damp(f.vx, want * 170, 4, dt); f.x = clamp(f.x + f.vx * dt, 140, w.W - 140);
          if (f.cd <= 0) {
            const m = nextMove(w, f, ['sting', 'charge', 'venom', hot ? 'brood' : 'sting']);
            go(f, m); f.vx = 0; f.n = 0; w.emit('bossMove', { f, move: m, x: f.x, y: 150 });
          }
          break;
        }
        case 'sting': {
          const count = hot ? 3 : 2, gap = hot ? 0.6 : 0.7;
          if (f.n < count && f.st >= f.n * gap) {
            f.n++; f.face = sign(dx);
            w.hazard({ x: h.x, y: 0, w: 110, h: 520, warn: 0.85, live: 0.2, kind: 'sting', cause: 'kampe', track: h, lockFor: 0.5, trackK: 8 });
          }
          if (f.st > count * gap + 0.9) { go(f, 'idle'); f.cd = hot ? 0.7 : 1.1; }
          break;
        }
        case 'charge': {
          if (f.n === 0) {
            // back off to a wall first
            f.wall = h.x < w.W / 2 ? w.W - 150 : 150;
            if (Math.abs(f.wall - f.x) > 700 || f.fromWall) f.wall = f.x < w.W / 2 ? 150 : w.W - 150;
            f.n = 1;
          }
          if (f.n === 1) {
            f.x = approach(f.x, f.wall, 1100 * dt); f.face = sign(w.W / 2 - f.wall);
            if (f.x === f.wall) {
              f.n = 2; f.st = 0; f.dir = f.face;
              w.hazard({ x: w.W / 2, y: 0, w: w.W, h: 120, warn: 0.85, live: 0.01, dmg: 0, kind: 'lane', cause: 'kampe', dir: f.dir });
            }
          } else if (f.n === 2) { if (f.st > 0.85) { f.n = 3; f.st = 0; w.emit('lunge', { f, kind: 'kampe', x: f.x, y: 60 }); } }
          else {
            f.x += f.dir * 1200 * dt;
            for (const q of w.heroes) { const b = w.hurtbox(q); if (Math.abs(b.x - f.x) < 90 && b.y - b.hh < 105) w.hurt(q, 1, 'kampe', f.x - f.dir * 50); }
            const end = f.dir > 0 ? w.W - 150 : 150;
            if ((f.dir > 0 && f.x >= end) || (f.dir < 0 && f.x <= end)) {
              f.x = end; w.emit('crash', { x: f.x + f.dir * 80, y: 80 });
              if (hot && !f.again) { f.again = true; f.fromWall = true; f.n = 0; }
              else { f.again = false; f.fromWall = false; go(f, 'tired'); f.vuln = 1.5; w.emit('exposed', { f, x: f.x, y: 200 }); }
            }
          }
          break;
        }
        case 'tired':
          if (f.st > 2.2) { f.vuln = 1; go(f, 'idle'); f.cd = 0.6; }
          break;
        case 'venom':
          f.y = damp(f.y, 120, 4, dt); f.face = sign(dx);
          if (f.n < (hot ? 3 : 2) && f.st > 0.6 + f.n * 0.75) {
            f.n++; fan(w, f.x + f.face * 60, f.y + 150, h.x, h.y + 60, hot ? 5 : 3, 0.26, 380, { kind: 'venom', cause: 'kampe', r: 16 });
            w.emit('foeShoot', { f, kind: 'kampe', x: f.x, y: f.y + 150 });
          }
          if (f.st > 0.6 + (hot ? 3 : 2) * 0.75 + 0.5) { go(f, 'idle'); f.cd = 1; }
          break;
        case 'brood':
          if (f.n === 0 && f.st > 0.5) { f.n = 1; if (w.liveFoes().length < 4) { w.spawn('ember', f.x - 100, 260); w.spawn('ember', f.x + 100, 300); w.spawn('shade', f.x < w.W / 2 ? w.W + 40 : -40, 0); } }
          if (f.st > 1.2) { go(f, 'idle'); f.cd = 1.2; }
          break;
      }
    },
  },

  // ---------------------------------------------------------------- Cronus
  // A colossus behind the field. His hands and sickle reach into it.
  cronus: {
    name: 'Cronus', title: 'King of the Titans', hp: 3000, w: 260, h: 300, boss: true, heavy: true, anchored: true, pts: 5000,
    init(w, f) {
      f.x = w.W / 2; f.y = 250; f.ay = 150; f.hitR = 120; f.cd = 2; f.linger = 4; f.armor = 'all'; f.armorK = 0.35; f.noDash = true; f.prio = -200;
      f.hands = [-1, 1].map(s => part(w, f, 'hand', { side: s, x: f.x + s * 430, y: 260, w: 150, h: 130, ay: 65, hitR: 85, inert: true, mult: 1.25, noDash: true, hx: f.x + s * 430, hy: 300 }));
      f.lean = 0; f.mouth = 0;
    },
    update(w, f, dt) {
      const h = w.nearestHero(f.x); if (!h || w.over) return;
      const hot = enraged(f);
      f.mouth = damp(f.mouth, f.state === 'idle' ? 0.1 : 0.7, 5, dt);
      f.x = damp(f.x, w.W / 2 + (h.x - w.W / 2) * 0.25, 1.5, dt);
      if (hot && !f.raged) { f.raged = true; w.emit('rage', { f, x: f.x, y: 400 }); w.sayNow('cronus', 'I devoured time itself! You are a MOMENT!'); w.pickup('nectar', w.W / 2, 500); }
      for (const p of f.hands) {
        if (!p.busy) { const low = f.state === 'exposed' ? -60 : 0; p.x = damp(p.x, f.x + p.side * 430, 4, dt); p.y = damp(p.y, 90 + low + Math.sin(f.t * 1.5 + p.side) * 20, 4, dt); p.inert = true; p.pose = 'open'; }
      }
      const done = (cd = 1.2) => { go(f, 'idle'); f.cd = hot ? cd * 0.65 : cd; f.armor = 'all'; f.exposedT = 0; };
      switch (f.state) {
        case 'idle':
          f.y = damp(f.y, 250, 3, dt);
          if (f.cd <= 0) {
            const m = nextMove(w, f, hot ? ['slam', 'sweep', 'reap', 'hours', 'mountains', 'summon'] : ['slam', 'sweep', 'reap', 'mountains', 'slam']);
            go(f, f.moves ? m : 'slam'); f.moves = (f.moves || 0) + 1; f.n = 0;
            w.emit('bossMove', { f, move: f.state, x: f.x, y: 400 });
          }
          break;
        case 'slam': {
          const count = hot ? 3 : 2;
          if (f.n < count && f.st >= f.n * 1.25) {
            const p = f.hands[(f.n + (h.x < f.x ? 0 : 1)) % 2];
            if (!p.busy || f.n >= 2) {
              f.n++; p.busy = true; p.inert = true; p.pose = 'fist';
              const last = f.n === count;
              const z = w.hazard({ x: clamp(h.x, 120, w.W - 120), y: 0, w: 210, h: 200, warn: 1.05, live: 0.15, kind: 'fist', cause: 'cronus', track: h, lockFor: 0.55, trackK: 7,
                follow: (w, z, dt) => { p.x = damp(p.x, z.x, 12, dt); p.y = damp(p.y, 380, 8, dt); },
                onFire: (w, z) => {
                  p.x = z.x; p.y = 0; p.inert = false; p.pose = 'rest'; p.restT = last ? 2.4 : 1.0;
                  if (last || hot) for (const d of [-1, 1]) w.hazard({ shape: 'wave', x: z.x + d * 110, y: 0, w: 60, h: 55, warn: 0, live: 0.8, vx: d * 560, kind: 'quake', cause: 'cronus' });
                } });
              p.z = z;
            } else f.n++;
          }
          let busy = false;
          for (const p of f.hands) if (p.busy) { if (p.pose === 'rest') { p.restT -= dt; if (p.restT <= 0) { p.busy = false; p.inert = true; } } busy = busy || p.busy; }
          if (f.n >= count && !busy) done(0.8);
          break;
        }
        case 'sweep': case 'reap': {
          // sweep: low, jump it. reap: high, stay on the ground.
          const reps = hot ? 2 : 1;
          if (f.n < reps && f.st >= f.n * 1.5) {
            const high = (f.state === 'reap') !== (f.n === 1); f.n++;
            const dir = h.x < w.W / 2 ? 1 : -1, y = high ? 175 : 0, hh = high ? 260 : 95;
            w.hazard({ x: w.W / 2, y, w: w.W, h: hh, warn: 1.0, live: 0.01, dmg: 0, kind: high ? 'laneHigh' : 'lane', cause: 'cronus', dir,
              onFire: w => { w.hazard({ shape: 'wave', x: dir > 0 ? -100 : w.W + 100, y, w: 150, h: hh, warn: 0, live: 2, vx: dir * 1500, kind: 'sickle', cause: 'cronus', dir }); w.emit('reap', { x: w.W / 2, y }); } });
          }
          if (f.st > reps * 1.5 + 0.9) { go(f, 'exposed'); f.armor = null; w.emit('exposed', { f, x: f.x, y: 400 }); }
          break;
        }
        case 'exposed': // he stoops, and the crown comes into reach
          f.y = damp(f.y, 150, 4, dt); f.vuln = 1.3;
          if (f.st > 2.6) { f.vuln = 1; done(0.8); }
          break;
        case 'mountains':
          if (f.n === 0) { f.n = 1; rain(w, hot ? 5 : 4, { cause: 'cronus', kind: 'rock' }, h); }
          if (hot && f.n === 1 && f.st > 1.3) { f.n = 2; rain(w, 4, { cause: 'cronus' }, h); }
          if (f.st > (hot ? 2.8 : 1.9)) done(0.8);
          break;
        case 'hours': // a clock face of slow golden motes
          if (f.n < 3 && f.st > 0.5 + f.n * 0.8) {
            f.n++; const n = 12, off = f.n * 0.26;
            for (let i = 0; i < n; i++) { const a = off + (i / n) * Math.PI * 2; if (Math.sin(a) > 0.5) continue; w.orb(f.x, f.y + 150, Math.cos(a) * 300, Math.sin(a) * 300, { kind: 'hour', cause: 'cronus', r: 15, life: 6 }); }
            w.emit('foeShoot', { f, kind: 'cronus', x: f.x, y: f.y + 150 });
          }
          if (f.st > 3.2) done(1);
          break;
        case 'summon':
          if (f.n === 0 && f.st > 0.6) { f.n = 1; if (w.liveFoes().filter(q => !q.part && !q.boss).length < 2) { w.spawn('shade', -40, 0); w.spawn('harpy', w.W + 40, 350); } }
          if (f.st > 1.4) done(1.5);
          break;
      }
    },
  },

  // ---------------------------------------------------------------- Typhon
  typhon: {
    name: 'Typhon', title: 'Father of Monsters', hp: 4600, w: 240, h: 240, boss: true, heavy: true, anchored: true, pts: 5000,
    init(w, f) {
      f.x = w.W / 2; f.y = 190; f.ay = 100; f.hitR = 100; f.inert = true; f.cd = 1.8; f.linger = 4; f.noDash = true; f.open = 0; f.dealt = 0;
      const spots = [[170, 250], [440, 400], [w.W - 440, 400], [w.W - 170, 250]];
      f.heads = spots.map(([x, y], i) => part(w, f, 'head', { i, bx: x, by: y, x, y: y - 500, w: 120, h: 100, ay: 50, hitR: 70, noDash: true, mode: 'sway', mt: 0, jaw: 0,
        onHit: (w, p, dmg, info, hero) => { p.hp = 1e9; f.dealt += dmg; damageBoss(w, f, Math.min(dmg, Math.max(0, f.hp - f.maxHp * 0.08)) || 0, info, hero); } }));
      f.vuln = 1.5;
    },
    update(w, f, dt) {
      const h = w.nearestHero(f.x); if (!h || w.over) return;
      const hot = enraged(f);
      if (hot && !f.raged) { f.raged = true; w.emit('rage', { f, x: f.x, y: 400 }); w.sayNow('typhon', 'THE EARTH BORE ME TO END YOU!'); w.pickup('nectar', w.W / 2, 450); }
      for (const p of f.heads) {
        p.mt += dt;
        const sx = p.bx + Math.sin(f.t * 0.9 + p.i * 2) * 50, sy = p.by + Math.cos(f.t * 1.3 + p.i) * 30 - (f.state === 'open' ? 60 : 0);
        if (p.mode === 'sway') { p.x = damp(p.x, sx, 3, dt); p.y = damp(p.y, sy, 3, dt); p.jaw = damp(p.jaw, 0.15, 6, dt); p.face = sign(h.x - p.x); }
        else if (p.mode === 'rear') { p.x = damp(p.x, p.rx, 8, dt); p.y = damp(p.y, p.ry, 8, dt); p.jaw = damp(p.jaw, 1, 8, dt); }
        else if (p.mode === 'bite') { const u = Math.min(1, p.mt / 0.14); p.x = lerp(p.rx, p.tx, u); p.y = lerp(p.ry, p.ty, u); p.jaw = 1 - u; if (p.mt > 0.9) { p.mode = 'sway'; p.mult = 1; } }
        else if (p.mode === 'spit') { p.jaw = damp(p.jaw, 1, 8, dt); p.face = sign(h.x - p.x); if (p.mt > 1.3) p.mode = 'sway'; }
      }
      f.open = damp(f.open, f.state === 'open' ? 1 : 0, 5, dt);
      const bite = (p, delay = 0) => {
        const tx = clamp(h.x + w.r.range(-40, 40), 80, w.W - 80), ty = Math.max(0, h.y - 10);
        p.mode = 'rear'; p.mt = 0; p.tx = tx; p.ty = ty; p.face = sign(tx - p.x);
        const d = Math.hypot(tx - p.x, ty - p.y) || 1; p.rx = p.x - ((tx - p.x) / d) * 70; p.ry = p.y - ((ty - p.y) / d) * 70 + 40;
        const sx = p.rx, sy = p.ry + 50;
        w.hazard({ shape: 'seg', x: sx, y: sy, x2: tx, y2: ty + 50, r: 48, warn: 0.9 + delay, live: 0.25, kind: 'bite', cause: 'typhon',
          onFire: () => { p.mode = 'bite'; p.mt = 0; p.mult = 1.5; } });
      };
      const free = () => f.heads.filter(p => p.mode === 'sway');
      switch (f.state) {
        case 'idle':
          if (f.dealt > f.maxHp * 0.16 || (f.hp <= f.maxHp * 0.09)) { go(f, 'open'); f.dealt = 0; f.inert = false; f.openHp = f.hp; w.emit('exposed', { f, x: f.x, y: f.y + 100 }); break; }
          if (f.cd <= 0) { go(f, nextMove(w, f, hot ? ['bites', 'fire', 'breath', 'brood', 'coil'] : ['bites', 'fire', 'breath', 'bites'])); f.n = 0; w.emit('bossMove', { f, move: f.state, x: f.x, y: 400 }); }
          break;
        case 'open':
          f.y = damp(f.y, 120, 4, dt);
          if (f.st > 3.6 || (f.openHp - f.hp > f.maxHp * 0.16 && f.hp > f.maxHp * 0.1)) { f.inert = true; go(f, 'idle'); f.cd = 1; f.dealt = 0; }
          break;
        case 'bites': {
          const n = hot ? 4 : 3;
          if (f.n < n && f.st > f.n * 0.7) { f.n++; const c = free().sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x)); if (c[0]) bite(c[f.n % 2 && c[1] ? 1 : 0]); }
          if (f.st > n * 0.7 + 1.3) { go(f, 'idle'); f.cd = 0.8; }
          break;
        }
        case 'fire':
          if (f.n < (hot ? 4 : 3) && f.st > f.n * 0.6) {
            const p = f.heads[(f.n * 3 + (f.seed * 4 | 0)) % 4]; f.n++;
            if (p.mode === 'sway') {
              p.mode = 'spit'; p.mt = 0;
              w.hazard({ shape: 'ring', x: p.x, y: p.y + 50, r: 60, warn: 0.55, live: 0.01, dmg: 0, kind: 'charge', follow: (w, z) => { z.x = p.x; z.y = p.y + 50; },
                onFire: w => { if (!f.dead) fan(w, p.x, p.y + 50, h.x, h.y + 60, 3, 0.22, 420, { kind: 'fire', cause: 'typhon', r: 17 }); } });
            }
          }
          if (f.st > (hot ? 4 : 3) * 0.6 + 1.2) { go(f, 'idle'); f.cd = 0.8; }
          break;
        case 'breath': { // fire walks across the floor, leaving one safe gap
          if (f.n === 0) {
            f.n = 1; const dir = w.r.chance(0.5) ? 1 : -1, n = 8, gapAt = w.r.int(2, 5);
            for (let i = 0; i < n; i++) {
              if (i === gapAt || i === gapAt + 1) continue;
              const x = ((dir > 0 ? i : n - 1 - i) + 0.5) * (w.W / n);
              w.hazard({ x, y: 0, w: w.W / n - 10, h: 330, warn: 1.1 + i * 0.13, live: 0.35, kind: 'flame', cause: 'typhon', silent: i % 3 !== 0 });
            }
          }
          if (f.st > 2.8) { go(f, 'idle'); f.cd = 0.7; }
          break;
        }
        case 'coil':
          if (f.n === 0) {
            f.n = 1;
            for (const d of [-1, 1]) w.hazard({ x: d < 0 ? w.W * 0.25 : w.W * 0.75, y: 0, w: w.W / 2, h: 80, warn: 0.9, live: 0.01, dmg: 0, kind: 'lane', dir: -d, silent: d > 0,
              onFire: w => w.hazard({ shape: 'wave', x: d < 0 ? 0 : w.W, y: 0, w: 90, h: 75, warn: 0, live: w.W / 2 / 700, vx: -d * 700, kind: 'coilwave', cause: 'typhon' }) });
          }
          if (f.st > 2.4) { go(f, 'idle'); f.cd = 0.7; }
          break;
        case 'brood':
          if (f.n === 0) { f.n = 1; if (w.liveFoes().filter(q => !q.part).length < 2) { w.spawn('serpent', -40, 0); w.spawn('harpy', w.W + 40, 380); } }
          if (f.st > 1.5) { go(f, 'idle'); f.cd = 1.2; }
          break;
      }
      if (f.state !== 'open') f.y = damp(f.y, 190, 3, dt);
    },
  },

  // ---------------------------------------------------------------- Atropos
  atropos: {
    name: 'Atropos', title: 'She Who Cuts the Thread', hp: 3800, w: 110, h: 230, boss: true, heavy: true, anchored: true, pts: 5000, ay: 120,
    init(w, f) { f.cd = 1.8; f.linger = 4; f.y = 200; f.tx = f.x; f.ty = 200; f.alpha = 1; f.noDash = false; },
    update(w, f, dt) {
      const h = w.nearestHero(f.x); if (!h || w.over) return;
      const hot = enraged(f);
      if (hot && !f.raged) { f.raged = true; w.emit('rage', { f, x: f.x, y: f.y + 120 }); w.sayNow('atropos', 'Everything ends. I have it in writing.'); w.pickup('nectar', w.W / 2, 450); }
      f.x = damp(f.x, f.tx, 5, dt); f.y = damp(f.y, f.ty + Math.sin(f.t * 2) * 10, 5, dt);
      f.alpha = damp(f.alpha, f.state === 'blink' && f.st < 0.3 ? 0 : 1, 14, dt);
      const cut = (x, y, x2, y2, warn = 0.95, o = {}) => w.hazard({ shape: 'seg', x, y, x2, y2, r: 26, warn, live: 0.22, kind: 'cut', cause: 'atropos', ...o });
      const through = (ang, warn, o) => { const cx = h.x, cy = h.y + 70, L = 2200, c = Math.cos(ang) * L, s = Math.sin(ang) * L; return cut(cx - c, cy - s, cx + c, cy + s, warn, o); };
      const rest = (cd = 1) => { go(f, 'idle'); f.cd = hot ? cd * 0.7 : cd; };
      switch (f.state) {
        case 'idle':
          f.face = sign(h.x - f.x);
          if (f.cd <= 0) { go(f, 'blink'); f.next = f.moves ? nextMove(w, f, hot ? ['cross', 'loom', 'snip', 'spindle', 'fates'] : ['cross', 'loom', 'snip', 'spindle']) : 'cross'; f.moves = 1; f.last = f.next; w.emit('blink', { x: f.x, y: f.y + 120 }); }
          break;
        case 'blink':
          f.inert = f.st < 0.45;
          if (f.st >= 0.3 && !f.moved) {
            f.moved = true; const side = h.x < w.W / 2 ? 1 : -1;
            f.x = f.px = f.tx = clamp(h.x + side * w.r.range(380, 560), 150, w.W - 150);
            f.y = f.py = f.ty = f.next === 'snip' ? 0 : w.r.range(60, 260);
          }
          if (f.st > 0.6) { f.moved = false; f.inert = false; go(f, f.next); f.n = 0; f.face = sign(h.x - f.x); w.emit('bossMove', { f, move: f.state, x: f.x, y: f.y + 120 }); }
          break;
        case 'cross':
          if (f.n < (hot ? 3 : 2) && f.st > f.n * 0.75) {
            const a = w.r.range(0.35, 1.2) * (f.n % 2 ? -1 : 1); f.n++;
            through(a, 0.9); through(a + Math.PI / 2, 0.9, { silent: true });
          }
          if (f.st > (hot ? 3 : 2) * 0.75 + 1.2) rest();
          break;
        case 'loom': // vertical warp threads, alternating
          if (f.n < 2 && f.st > f.n * 1.05) {
            if (f.n === 0) f.base = h.x % 260;
            const off = f.base + f.n * 130; f.n++;
            for (let x = off % 260; x < w.W + 100; x += 260) cut(x, -50, x, 1000, 0.95, { silent: x > 300 });
          }
          if (f.st > 3.2) rest(0.8);
          break;
        case 'snip': // closes in and shears the floor, then the air
          f.tx = approach(f.tx, h.x - sign(h.x - f.x) * 200, 500 * dt); f.face = sign(h.x - f.x);
          if (f.n === 0 && f.st > 0.5) { f.n = 1; cut(-100, 55, w.W + 100, 55, 0.9, { r: 40 }); }
          if (f.n === 1 && f.st > 1.7) { f.n = 2; cut(-100, 290, w.W + 100, 290, 0.8, { r: 60 }); if (hot) through(Math.PI / 2, 0.8, { silent: true }); }
          if (f.st > 2.9) { go(f, 'tired'); f.vuln = 1.5; f.ty = 0; w.emit('exposed', { f, x: f.x, y: f.y + 200 }); }
          break;
        case 'tired':
          if (f.st > 2) { f.vuln = 1; rest(0.5); }
          break;
        case 'spindle':
          if (f.n < (hot ? 4 : 3) && f.st > 0.4 + f.n * 0.55) {
            f.n++;
            for (const s of [-1, 1]) w.orb(f.x, f.y + 140, s * 250, 300, { kind: 'spindle', cause: 'atropos', r: 15, home: 2.2, homeT: 1.3, life: 4 });
            w.emit('foeShoot', { f, kind: 'atropos', x: f.x, y: f.y + 140 });
          }
          if (f.st > 0.4 + (hot ? 4 : 3) * 0.55 + 0.8) rest();
          break;
        case 'fates':
          if (f.n === 0) { f.n = 1; if (w.liveFoes().length < 3) { w.spawn('wisp', 100, 380); w.spawn('wisp', w.W - 100, 380); } through(0, 1.1); }
          if (f.st > 1.8) rest(1.2);
          break;
      }
    },
  },
};
