// The wider vocabulary of attacks: rolling waves, crossing lanes, volleys, blinks and pulls.
import { T, FOES, BOSSES } from './tuning.js';
import { dist, clamp } from './util.js';

const angTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const made = {};
export function bossDef(kind) {
  const k = BOSSES[kind] ? kind : 'minotaur';
  return made[k] ||= { ...FOES.boss, ...BOSSES[k], kind: k };
}

// How much tougher a foe is against a player who carries gifts.
export function giftScale(perks, boss) {
  const G = T.giftPower, k = id => (perks[id] || 0) * G[id];
  let more = 1; for (const id in G) if (id !== 'edge') more += k(id);
  return 1 + ((1 + k('edge')) * more - 1) * (boss ? T.bossGiftShare : T.foeGiftShare);
}

export function chooseMove(g, f, d) {
  const D = f.D, far = d > D.reach + 2;
  if (f.chain > 0) { f.chain--; return f.chainMove; }
  let list = far ? D.far : D.near;
  if (f.phase && D.later?.length && (f.n - f.turned) % 3 === 1) list = D.later;
  const m = list[(f.n + (far ? 1 : 0)) % list.length];
  if (f.phase && D.chain && (m === 'lunge' || m === 'melee')) { f.chain = D.chain - 1; f.chainMove = m; }
  return m;
}
export const WIND = { rain: 1.2, wave: 1.15, cross: 1.0, volley: 0.9, blink: 0.6, pull: 1.0 };

// Telegraphs for the newer moves. Returns false for the old ones.
export function aim(g, f, k) {
  const D = f.D, p = g.p;
  switch (f.mode) {
    case 'wave': f.tele = { k, shape: 'disc', x: f.x, z: f.z, r: D.r + 1.6 }; return true;
    case 'pull': f.tele = { k, shape: 'disc', x: f.x, z: f.z, r: D.reach + 1 }; return true;
    case 'volley': f.tele = { k, shape: 'lane', x: f.x, z: f.z, yaw: f.yaw, len: 8, w: 1.6 }; return true;
    case 'blink': f.tele = { k, shape: 'none' }; return true;
    case 'cross':
      if (!f.tele) {
        f.tele = { k, shape: 'none' };
        const n = f.phase ? 4 : 3, base = f.yaw + (f.n % 2) * 0.78;
        for (let i = 0; i < n; i++) g.zones.push({ shape: 'lane', x: p.x, z: p.z, y: p.y, yaw: base + i * Math.PI / n, len: 26, w: 1.1, r: 0, t: -i * 0.25, dur: f.wind + 0.35, dmg: D.dmg * 0.8, src: f });
      }
      return true;
    case 'rain':
      if (!D.boss) {
        if (!f.tele) { f.tele = { k, shape: 'none' }; for (let i = 0; i < (D.drops || 2); i++) { const a = i * 2.4 + f.n, r = i ? 3 : 0; g.zones.push({ x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r, y: p.y, r: 2, t: -i * 0.2, dur: f.wind + 0.3, dmg: D.dmg, src: f }); } }
        return true;
      }
      return false;
  }
  return false;
}

export function blinkNear(g, f, r = 3) {
  const p = g.p;
  for (let i = 0; i < 12; i++) {
    const a = p.yaw + Math.PI + (i % 2 ? 1 : -1) * (0.6 + i * 0.25), x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
    if (g.L.clear(x, z, 0.5) && g.L.reach(x, z) && g.L.sight(p.x, p.z, x, z) && Math.abs(g.L.floor(x, z) - p.y) < 1.5) {
      g.emit('blink', { f, x: f.x, y: f.y, z: f.z });
      f.x = x; f.z = z; f.y = g.L.floor(x, z); f.yaw = angTo(f, p); f.repath = 0; f.path = null;
      g.emit('blink', { f, x, y: f.y, z }); return true;
    }
  }
  return false;
}

export function act(g, f, t) {
  const D = f.D, p = g.p;
  switch (f.mode) {
    case 'wave':
      g.waves.push({ x: f.x, z: f.z, y: f.y, r: D.r, max: 16, v: 9, dmg: D.dmg * 0.8, src: f, hit: false });
      if (f.phase) g.waves.push({ x: f.x, z: f.z, y: f.y, r: -5, max: 16, v: 9, dmg: D.dmg * 0.7, src: f, hit: false });
      return true;
    case 'pull':
      if (dist(f, p) < t.r + T.hurtRadiusM * 0.5) g.hurt(D.dmg, f);
      return true;
    case 'volley': {
      const n = f.phase ? 7 : 5;
      for (let i = 0; i < n; i++) { const a = f.yaw + (i - (n - 1) / 2) * 0.2; g.shots.push({ x: f.x, z: f.z, y: f.y + 1.4, vx: Math.sin(a) * 10, vz: Math.cos(a) * 10, life: 2.4, dmg: D.dmg * 0.6, r: 0.4, src: f }); }
      return true;
    }
    case 'blink': blinkNear(g, f, D.r + 2.2); f.chain = 1; f.chainMove = 'melee'; f.cd = 0.35; return true;
    case 'cross': return true;
  }
  return false;
}

// While a pull winds up, the player is drawn in.
export function winding(g, f, dt) {
  if (f.mode !== 'pull') return;
  const p = g.p, d = dist(f, p);
  if (d > f.r + 0.8 && d < 16 && p.st !== 'dodge') { const v = 3.2 * dt; g.L.move(p, (f.x - p.x) / d * v, (f.z - p.z) / d * v, T.bodyRadiusM); }
}

export function inZone(z, p) {
  if (z.shape !== 'lane') return dist(z, p) < z.r;
  const dx = Math.sin(z.yaw), dz = Math.cos(z.yaw), rx = p.x - z.x, rz = p.z - z.z;
  return Math.abs(rx * dx + rz * dz) < z.len / 2 && Math.abs(rx * dz - rz * dx) < z.w + T.hurtRadiusM * 0.5;
}
export function tickWaves(g, dt) {
  const p = g.p;
  for (const w of g.waves) {
    w.r += w.v * dt;
    if (!w.hit && w.r > 0 && Math.abs(dist(w, p) - w.r) < 0.6) { if (g.hurt(w.dmg, w.src) || p.st === 'dodge') w.hit = true; }
  }
  g.waves = g.waves.filter(w => w.r < w.max);
}

// The house itself turns on you.
export function tickHazards(g, dt) {
  const s = g.step, on = s?.hazard ?? g.mods.hazard;
  if (!on || !s || g.ending || g.p.st === 'down' || g.staged || (s.type === 'hold' && !s.started) || g.L.roomAt(g.p.x, g.p.z)?.out) return;
  g.hazT = (g.hazT ?? 2) - dt * on;
  if (g.hazT > 0) return;
  g.hazT = T.hazardEverySec * (0.7 + g.R() * 0.6);
  const p = g.p, x = p.x + p.vx * 0.5, z = p.z + p.vz * 0.5;
  if (g.L.at(x, z) < 0 || g.L.roomAt(x, z).out) return;
  g.zones.push({ x, z, y: g.L.floor(x, z), r: T.hazardRadiusM, t: 0, dur: T.hazardWarnSec, dmg: T.hazardDmg, src: { x, z, name: 'the house' }, hazard: true });
  g.emit('hazard', { x, z });
}
