// Computer gladiators: fill empty seats, and drive the autopilot.
import { T } from './tuning.js';
import { CLASSES, TRINKETS, BOONS } from './data.js';
import { dist, angleTo, inShape, TAU } from './util.js';

const PREF = [
  ['thornmail', 'giantsbelt', 'tuskcharm', 'fangnecklace', 'phoenix', 'hourglass'],
  ['whetstone', 'executioner', 'emberheart', 'drum', 'giantsbelt', 'fangnecklace'],
  ['drum', 'whetstone', 'stormglass', 'emberheart', 'executioner', 'giantsbelt'],
  ['hourglass', 'drum', 'stormglass', 'tuskcharm', 'giantsbelt', 'phoenix'],
];

export function botShop(sim, h, force = false) {
  const phase = sim.phase;
  if (force) sim.phase = 'prep';
  if (h.offer) {
    let best = 0, bv = -1;
    h.offer.forEach((b, i) => { const v = BOONS[b].rarity + sim.rand() + (BOONS[b].gold ? -0.8 : 0); if (v > bv) { bv = v; best = i; } });
    sim.choose(h, best);
  }
  for (let r = sim.talentOpen(h); r >= 0; r = sim.talentOpen(h)) sim.learn(h, r, sim.rand.int(2));
  for (let guard = 0; guard < 20; guard++) {
    const order = h.cls === 0 ? ['armor', 'weapon'] : ['weapon', 'armor'];
    const [a, b] = (h.weapon > h.armorR + (h.cls === 0 ? -1 : 1)) ? ['armor', 'weapon'] : h.armorR > h.weapon ? ['weapon', 'armor'] : order;
    const want = PREF[h.cls].map(id => TRINKETS.findIndex(t => t.id === id)).filter(i => i >= 0 && !h.trinkets.includes(i));
    if (h.trinkets.length < Math.min(3, 1 + (sim.wave >> 2)) && h.weapon >= 1) {
      const pick = want.filter(i => TRINKETS[i].cost <= h.gold).sort((x, y) => TRINKETS[y].cost - TRINKETS[x].cost)[0];
      if (pick !== undefined && sim.buy(h, 'trinket', pick)) continue;
    }
    if (sim.buy(h, a) || sim.buy(h, b)) continue;
    if (sim.wave >= 2 && !h.scrolls[1] && h.cls === 3 && sim.buy(h, 'scroll', 1)) continue;
    if (sim.wave >= 5 && sim.buy(h, 'draught')) continue;
    if (sim.wave >= 8 && !h.scrolls[0] && sim.buy(h, 'scroll', 0)) continue;
    break;
  }
  sim.phase = phase;
}

const ready = (sim, h, slot, tid) => h.cds[slot] <= 0 && !sim.check(h, slot, tid ?? h.target);
const can = (sim, h, slot, tid) => h.gcd <= 0 && !h.cast && ready(sim, h, slot, tid);

function danger(sim, x, z, pad = 0.8) {
  for (const q of sim.teles) if (q.shape !== 'soak' && inShape(q, x, z, pad)) return q;
  for (const q of sim.zones) if (q.team === 1 && Math.hypot(q.x - x, q.z - z) < q.r + pad) return q;
  return null;
}
function escape(sim, h) {
  let best = null, bd = 1e9;
  for (let r = 2; r <= 16; r += 2) {
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU, x = h.x + Math.sin(a) * r, z = h.z + Math.cos(a) * r;
      if (Math.hypot(x, z) > T.arenaRadiusM - 1 || danger(sim, x, z, 1.2)) continue;
      const t = sim.unit(h.target), cost = r + (t ? dist(t, { x, z }) * 0.15 : 0);
      if (cost < bd) { bd = cost; best = { x, z }; }
    }
    if (best) return best;
  }
  return null;
}

function chooseTarget(sim, h) {
  const foes = sim.foes;
  if (!foes.length) return null;
  const cur = sim.unit(h.target);
  const lead = sim.heroes.find(o => !o.bot && !o.dead && o !== h);
  let best = null, bv = 1e9;
  for (const f of foes) {
    let v = dist(h, f);
    if (f.type === 'priest') v -= 10;
    if (f.def.volatile) v -= h.cls >= 2 ? 12 : -8;
    if (f.cast?.kick) v -= 5;
    if (lead && lead.target === f.id) v -= 6;
    if (f === cur) v -= 6;
    if (h.cls === 0) { const tt = sim.unit(f.target); if (tt && tt !== h && tt.hero) v -= 8; }
    if (f.def.boss && sim.buff(f, 'ward')) v += 30;
    v += f.hp / f.maxHp * 4;
    if (v < bv) { bv = v; best = f; }
  }
  return best;
}

export function botThink(sim, h, dt) {
  const ai = h.ai, C = CLASSES[h.cls];
  h.moving = false;
  if (sim.phase === 'prep') {
    const i = sim.heroes.indexOf(h), x = (i - 1.5) * 3.2, z = 8 + (i % 2) * 2;
    if (h.pilot) { if (!h.ready && !(h.manualPrep > sim.wave)) { botShop(sim, h); sim.setReady(h); } return; }
    if (!sim.moveTo(h, x, z, dt, 0.6, 0.6)) return;
    h.face = Math.atan2(-h.x, -h.z - 10);
    return;
  }
  if (sim.phase !== 'fight' || sim.stunned(h)) return;
  ai.t -= dt;
  const think = ai.t <= 0;
  if (think) {
    ai.t = 0.15 + sim.rand() * 0.15;
    const t = chooseTarget(sim, h);
    h.target = t?.id || 0; h.auto = !!t;
    // reactions to ground danger, with a human-like delay
    const q = danger(sim, h.x, h.z);
    if (q) {
      if (ai.seen !== q.id) {
        ai.seen = q.id; ai.flee = null;
        ai.reactAt = sim.t + (h.pilot ? 0.15 : 0.35 + sim.rand() * 0.5) + (sim.rand() < (sim.lapse ?? T.botLapse) ? 1.5 : 0);
      }
      if (sim.t >= ai.reactAt && (!ai.flee || danger(sim, ai.flee.x, ai.flee.z))) ai.flee = escape(sim, h);
    } else if (ai.flee && dist(h, ai.flee) < 0.8) ai.flee = null;
    else if (!q && ai.flee && sim.t > ai.reactAt + 2) ai.flee = null;
  }
  const t = sim.unit(h.target);

  // off-GCD reactions
  if (think) {
    if (h.hp < h.maxHp * 0.35 && ready(sim, h, 8)) sim.use(h, 8);
    if (h.cds[6] <= 0) {
      const k = sim.foes.find(f => f.cast?.kick && f.cast.t > 0.5 && dist(h, f) - f.r < 18);
      if (k && (h.pilot || sim.rand() < 0.5)) sim.use(h, 6, k.id);
    }
    if (ready(sim, h, 9)) {
      const i = sim.pickScroll(h), hurt = sim.heroes.filter(o => !o.dead && o.hp < o.maxHp * 0.5).length;
      if (i === 1 || (i === 0 && sim.foesNear(h, 12).length >= 5) || (i === 2 && hurt >= 2) || (sim.wave === 11 && sim.boss && i !== 1 && sim.fightT > 30)) sim.use(h, 9);
    }
  }

  if (ai.flee) {
    if (h.cast) sim.cancelCast(h);
    const q = danger(sim, h.x, h.z, 0);
    if (q && q.dur - q.t < 0.45 && q.shape && ready(sim, h, 7) && dist(h, ai.flee) > 2) { sim.use(h, 7, 0, angleTo(h, ai.flee)); return; }
    if (h.cls === 2 && q && ready(sim, h, 3) && t && dist(h, t) < 8) { sim.use(h, 3, t.id); ai.flee = null; return; }
    if (sim.moveTo(h, ai.flee.x, ai.flee.z, dt, 0.3)) ai.flee = null;
    return;
  }
  const soak = sim.teles.find(q => q.shape === 'soak');
  if (soak) {
    if (dist(h, soak) > soak.r * 0.6) { if (h.cast) sim.cancelCast(h); sim.moveTo(h, soak.x, soak.z, dt, 1); return; }
  } else {
    // rescue the fallen when it is reasonably safe; one rescuer at a time
    const fallen = sim.heroes.find(o => o.dead);
    if (fallen) {
      const helpers = sim.heroes.filter(o => !o.dead && (o.bot || o.pilot)).sort((a, b) => dist(a, fallen) - dist(b, fallen));
      const humanNear = sim.heroes.some(o => !o.bot && !o.pilot && !o.dead && dist(o, fallen) < 4);
      if (helpers[0] === h && !humanNear && h.hp > h.maxHp * 0.3 && (sim.t - fallen.deadT > 3)) {
        if (dist(h, fallen) > T.reviveRangeM - 1) { if (h.cast) sim.cancelCast(h); sim.moveTo(h, fallen.x, fallen.z, dt, 1.5); return; }
        if (!h.cast) rotation(sim, h, t, true);
        return;
      }
    }
  }
  if (h.cast) return;

  // healers look after the party before anything else
  if (h.cls === 3 && think) {
    const w = sim.weakest(h, 30), hurt = sim.heroes.filter(o => !o.dead && o.hp < o.maxHp * 0.6).length;
    if (w) {
      const fr = w.hp / w.maxHp;
      if (hurt >= 2 && can(sim, h, 5)) return void sim.use(h, 5, 0);
      if (fr < 0.8 && dist(h, w) < 9 && can(sim, h, 3)) return void sim.use(h, 3, 0);
      if (fr < 0.72 && can(sim, h, 1)) return void sim.use(h, 1, w.id);
    }
  }
  if (!t || t.dead) {
    const lead = sim.heroes.find(o => !o.dead && o !== h && !o.bot) ;
    const goal = lead || { x: 0, z: 4 };
    if (!soak && dist(h, goal) > 7) sim.moveTo(h, goal.x, goal.z, dt, 5, 0.8);
    return;
  }
  const d = dist(h, t) - t.r;
  if (think || h.gcd <= 0) { if (rotation(sim, h, t, false)) { if (h.cast || h.force) return; } }
  if (soak) return;
  const want = C.melee ? C.range - 1.2 : 15;
  if (d > want + (C.melee ? 0.3 : 6)) {
    // approach on a personal bearing so the party fans out
    const i = sim.heroes.indexOf(h), base = angleTo(t, h) + (C.melee ? (h.cls === 1 ? 0.9 : 0) : (i - 1.5) * 0.25);
    const gx = t.x + Math.sin(base) * (want + t.r), gz = t.z + Math.cos(base) * (want + t.r);
    if (!danger(sim, gx, gz, 0.3) || d > want + 8) sim.moveTo(h, gx, gz, dt, 0.2);
    else if (d > C.range) sim.moveTo(h, t.x, t.z, dt, t.r + 1);
  } else if (!C.melee && d < 5 && t.target === h.id && !sim.buff(t, 'stun')) {
    const a = angleTo(t, h), p = sim.clampPos(h.x + Math.sin(a) * 4, h.z + Math.cos(a) * 4, T.arenaRadiusM - 2);
    if (h.cls === 2 && ready(sim, h, 3)) { sim.use(h, 3, t.id); return; }
    if (h.gcd > 0.3 && dist(p, h) > 2) sim.moveTo(h, p.x, p.z, dt, 0.2);
  } else h.face = angleTo(h, t);
}

function rotation(sim, h, t, still) {
  if (!t || t.dead || t.team !== 1) return false;
  const go = (slot, tid = t.id) => { if (ready(sim, h, slot, tid) && (h.kit[slot].gcd === false || (h.gcd <= 0 && !h.cast))) return sim.use(h, slot, tid); return false; };
  const d = dist(h, t) - t.r, big = t.def.boss || t.def.elite, near = r => sim.foesNear(h, r).length;
  const tough = big || t.hp > h.s.power * 6;
  switch (h.cls) {
    case 0:
      if (!still && d > 7 && go(1)) return true;
      if (d < 4 && tough && go(5)) return true;
      if (h.gcd > 0) return false;
      if ((near(10) >= 3 || (big && d < 8) || h.hp < h.maxHp * 0.5) && near(10) && go(3)) return true;
      if ((near(6) >= 2 || (big && near(6))) && go(4)) return true;
      if ((near(5) >= 2 || h.res > 70) && go(2)) return true;
      return go(0);
    case 1:
      if (!still && (d > 6 || tough) && d < 26 && !sim.buff(h, 'ambush') && go(1)) return true;
      if (d < 4 && (tough || near(8) >= 3) && go(5)) return true;
      if ((h.hp < h.maxHp * 0.45 || (t.target === h.id && big)) && d < 6 && go(4)) return true;
      if (h.gcd > 0) return false;
      if ((h.cp >= 4 || (h.cp >= 2 && t.hp < h.s.power * h.cp * 1.2)) && go(2)) return true;
      if (near(6) >= 2 && go(3)) return true;
      return go(0);
    case 2:
      if (h.gcd > 0) return false;
      if ((tough || sim.foesNear(t, 8).length >= 3) && go(5)) return true;
      if (tough && !sim.buff(t, 'sting') && go(4)) return true;
      if (sim.foesNear(t, 8).length >= 2 && go(2)) return true;
      if (go(1)) return true;
      return go(0);
    case 3: {
      if (h.gcd > 0) return false;
      if ((tough || near(14) >= 3) && go(4, t.id)) return true;
      const reserve = sim.heroes.length > 1 ? 30 : 10;
      if (h.res > reserve && go(2)) return true;
      if (h.res > 70 && near(12) >= 4 && go(5)) return true;
      return go(0);
    }
  }
  return false;
}
