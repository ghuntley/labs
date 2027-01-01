import { BOTS, CLASSES, MOBS, NPCS, QUESTS, T, clamp, dist, wrap } from './tuning.js';
import {
  abilityOf, applyXp, canPay, freshHero, inRange, pay, powerOf, questAdvance, rollLoot, tickCooldowns, turnIn,
} from './rules.js';

const keysHeld = { f: 0, b: 0, l: 0, r: 0 };

export function createGame(cls = 0) {
  const hero = freshHero(cls);
  const mobs = MOBS.map(m => ({
    ...m, max: m.hp, hp: m.hp, homeX: m.x, homeZ: m.z, yaw: 0,
    aggro: false, target: null, cd: 1 + Math.random(), flash: 0, snare: 0,
    threat: 0, tagged: false, dead: false, vx: 0, vz: 0,
  }));
  const bots = BOTS.map(b => ({
    ...b, hp: 80, mhp: 80, yaw: 0, target: -1, cd: 1, flash: 0, dead: 0,
  }));
  return {
    time: 0, hero, mobs, bots, npcs: NPCS, loot: [], floats: [], fx: [],
    camYaw: 0.4, camPitch: 0.38, shake: 0, hitStop: 0,
    toast: '', toastT: 0, hint: 'Speak with Marshal Needs. The gold ! marks a quest.',
    shared: null, live: false, peers: new Map(), hit: { n: 0, id: 0, dmg: 0 },
    bossCast: 0, bossUntil: 0, bossPhase: 1, menu: false, paused: false,
    input: { x: 0, z: 0, sprint: false, lookX: 0, lookY: 0 },
    over: false, won: false,
  };
}

function toast(g, text) {
  g.toast = text;
  g.toastT = 2.6;
}

function float(g, x, z, text, color) {
  g.floats.push({ x, z, y: 2.1, text, color, life: 0.9 });
}

function burst(g, x, z, color, n = 10) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = 1.4 + Math.random() * 2.4;
    g.fx.push({ x, z, y: 1, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 1.5 + Math.random(), life: 0.45, color });
  }
}

function nearestNpc(g) {
  let best = null, d = T.npcRangeM;
  for (const n of g.npcs) {
    const dd = dist(g.hero, n);
    if (dd < d) { d = dd; best = n; }
  }
  return best;
}

export function tabTarget(g, dir = 1) {
  const live = g.mobs.filter(m => !m.dead && dist(g.hero, m) <= T.tabRangeM);
  if (!live.length) { g.hero.target = -1; return; }
  live.sort((a, b) => dist(g.hero, a) - dist(g.hero, b));
  const i = live.findIndex(m => m.id === g.hero.target);
  const next = live[(i + dir + live.length) % live.length];
  g.hero.target = next.id;
  g.hero.auto = true;
}

function hurtHero(g, amount, src) {
  const h = g.hero;
  if (h.dead || h.invuln > 0) return;
  let dmg = amount;
  if (h.pact > 0) {
    const share = Math.round(dmg * T.pactShare);
    dmg -= share;
    for (const b of g.bots) if (!b.dead) b.hp = Math.max(1, b.hp - Math.ceil(share / 2));
  }
  h.hp -= dmg;
  h.invuln = T.mercyInvulnSec;
  g.shake = Math.min(T.shakeMax, g.shake + 0.22);
  float(g, h.x, h.z, `-${dmg}`, '#ff6b7a');
  if (h.hp <= 0) {
    h.hp = 0;
    h.dead = T.deathHoldSec;
    h.auto = false;
    toast(g, src ? `${src} cut you down. You rise in Hearthmere.` : 'You fall.');
  }
}

function killMob(g, mob) {
  mob.dead = true;
  mob.hp = 0;
  mob.aggro = false;
  g.hero.kills++;
  applyXp(g.hero, mob.xp);
  g.hero.gold += mob.gold;
  questAdvance(g.hero, mob.kind);
  if (mob.kind === 'boss') {
    g.hero.boss++;
    questAdvance(g.hero, 'boss');
    g.won = g.hero.quest >= QUESTS.length - 1 && g.hero.qn >= 1;
    toast(g, 'The Unchecked Borrow falls. Ownership holds.');
  } else toast(g, `${mob.name} falls.`);
  const item = rollLoot(mob.kind);
  g.loot.push({ x: mob.x, z: mob.z, item, life: 40 });
  burst(g, mob.x, mob.z, '#a31228', 16);
}

function deal(g, mob, raw, heavy) {
  if (mob.dead) return 0;
  const dmg = Math.max(1, Math.round(raw * powerOf(g.hero)));
  mob.hp -= dmg;
  mob.flash = T.hitFlashSec;
  mob.aggro = true;
  mob.tagged = true;
  mob.threat += dmg * (g.hero.cls === 1 ? 2.2 : 1);
  g.hitStop = heavy ? T.hitStopHeavySec : T.hitStopLightSec;
  g.shake = Math.min(T.shakeMax, g.shake + (heavy ? 0.28 : 0.12));
  float(g, mob.x, mob.z, `${dmg}`, heavy ? '#ffd36a' : '#fff1d6');
  burst(g, mob.x, mob.z, '#e23b4a', heavy ? 12 : 6);
  g.hit = { n: g.hit.n + 1, id: mob.id, dmg };
  if (mob.hp <= 0) killMob(g, mob);
  return dmg;
}

function healHero(g, amount) {
  const h = g.hero;
  const n = Math.min(h.mhp - h.hp, amount);
  h.hp += n;
  if (n) float(g, h.x, h.z, `+${n}`, '#7dffb1');
}

export function queueAbility(g, slot, nowMs) {
  const h = g.hero;
  if (h.dead || g.paused) return;
  h.queued = slot;
  h.queuedAt = nowMs;
}

function tryAbility(g, slot) {
  const h = g.hero;
  const ab = abilityOf(h, slot);
  if (!ab) return false;
  if (!canPay(h, ab)) {
    toast(g, h.cds[slot] > 0 ? 'Not ready.' : ab.essence ? 'Need essence.' : ab.hp ? 'Too little blood.' : 'Wait.');
    return false;
  }
  const mob = g.mobs[h.target];
  if (['bolt', 'melee', 'cleave', 'taunt', 'snare', 'harvest'].includes(ab.kind)) {
    if (!mob || mob.dead) { toast(g, 'No target.'); return false; }
    if (!inRange(h, mob, ab.range)) { toast(g, 'Out of range.'); return false; }
  }
  if (ab.kind === 'harvest' && mob.hp > mob.max * 0.45) {
    toast(g, 'Harvest the wounded or the fallen.');
    return false;
  }
  pay(h, ab);
  h.auto = true;
  if (ab.kind === 'harvest') {
    h.essence = Math.min(T.essenceMax, h.essence + T.harvestEssence);
    h.harvests++;
    questAdvance(h, 'harvest');
    float(g, h.x, h.z, `+${T.harvestEssence} essence`, '#ff8aa0');
    toast(g, 'Essence drawn.');
    return true;
  }
  if (ab.kind === 'heal') { healHero(g, -ab.dmg); return true; }
  if (ab.kind === 'well') {
    healHero(g, -ab.dmg);
    for (const b of g.bots) if (!b.dead && dist(h, b) < ab.range) b.hp = Math.min(b.mhp, b.hp - ab.dmg);
    return true;
  }
  if (ab.kind === 'pact') {
    h.pact = T.pactDurationSec;
    h.grp = h.grp || 1;
    toast(g, 'Blood pact sealed. Pain is shared.');
    return true;
  }
  if (ab.kind === 'nova' || ab.kind === 'cleave') {
    for (const m of g.mobs) if (!m.dead && dist(h, m) <= ab.range + m.r) deal(g, m, ab.dmg, true);
    return true;
  }
  if (ab.kind === 'taunt') {
    mob.threat += 80;
    mob.aggro = true;
    deal(g, mob, ab.dmg, false);
    toast(g, `${mob.name} turns on you.`);
    return true;
  }
  if (ab.kind === 'snare') {
    mob.snare = 3.2;
    deal(g, mob, ab.dmg, false);
    return true;
  }
  deal(g, mob, ab.dmg, ab.dmg >= 24);
  return true;
}

export function interact(g) {
  const h = g.hero;
  if (h.dead) return;
  const drop = g.loot.find(l => dist(h, l) <= T.lootRangeM);
  if (drop) {
    const slot = drop.item.slot;
    h.gear[slot] = drop.item.id;
    g.loot = g.loot.filter(l => l !== drop);
    toast(g, `Looted ${drop.item.name}.`);
    return;
  }
  const npc = nearestNpc(g);
  if (!npc) { toast(g, 'Nothing to use.'); return; }
  if (npc.kind === 'quest') {
    const q = QUESTS[h.quest];
    if (!q) { toast(g, 'Hearthmere is quiet. The keep stays watched.'); return; }
    if (h.quest === 0) {
      h.qn = 1;
      const done = turnIn(h);
      toast(g, done ? 'Needs: The copse wolves grow bold. Cull six.' : q.text);
      return;
    }
    if (h.qn >= q.need) {
      const done = turnIn(h);
      toast(g, done?.done ? 'The realm holds. You may hunt still.' : `Quest complete. ${QUESTS[h.quest]?.text ?? ''}`);
    } else toast(g, `${q.name}: ${h.qn}/${q.need}. ${q.text}`);
    return;
  }
  if (npc.kind === 'inn') {
    h.hp = h.mhp;
    toast(g, 'Derive pours a quiet draught. You are restored.');
    return;
  }
  if (npc.kind === 'vendor') {
    if (h.gold < 12) { toast(g, 'Ownership wants 12 gold for a wrap.'); return; }
    h.gold -= 12;
    h.gear[0] = Math.max(h.gear[0], 1);
    toast(g, 'You buy a Wolfhide Vest.');
    return;
  }
  toast(g, 'Effect: needs are services. Blood is one of them. The mural behind me is a quine.');
}

export function infuse(g) {
  const h = g.hero;
  if (h.essence < T.infuseCost) { toast(g, 'Infusing needs 3 essence.'); return; }
  h.essence -= T.infuseCost;
  h.infuse = 1;
  toast(g, 'Gear infused. Crimson light answers.');
}

export function inviteGroup(g) {
  g.hero.grp = g.hero.grp || 1;
  toast(g, g.live ? 'You raise a group banner. Nearby adventurers may join.' : 'Bots rally to your banner.');
}

function moveHero(g, dt) {
  const h = g.hero;
  if (h.dead) return;
  let ix = g.input.x, iz = g.input.z;
  const mag = Math.hypot(ix, iz);
  if (mag > 1) { ix /= mag; iz /= mag; }
  const speed = g.input.sprint ? T.sprintSpeedMps : T.walkSpeedMps;
  const yaw = g.camYaw;
  const wx = Math.sin(yaw) * iz + Math.cos(yaw) * ix;
  const wz = Math.cos(yaw) * iz - Math.sin(yaw) * ix;
  const tx = wx * speed, tz = wz * speed;
  const rate = mag > 0.05 ? T.accelSec : T.stopSec;
  const k = 1 - Math.exp(-dt / rate);
  h.vx += (tx - h.vx) * k;
  h.vz += (tz - h.vz) * k;
  h.x = clamp(h.x + h.vx * dt, -T.zoneHalfM, T.zoneHalfM);
  h.z = clamp(h.z + h.vz * dt, -T.zoneHalfM, T.zoneHalfM);
  if (mag > 0.08) h.yaw = wrap(Math.atan2(h.vx, h.vz));
}

function autoSwing(g) {
  const h = g.hero;
  const mob = g.mobs[h.target];
  if (!h.auto || !mob || mob.dead || h.swing > 0 || h.gcd > 0.15) return;
  const ab = abilityOf(h, 0);
  if (!inRange(h, mob, ab.range)) return;
  h.swing = T.autoAttackSec;
  deal(g, mob, Math.round(ab.dmg * 0.55), false);
}

function stepMobs(g, dt) {
  const h = g.hero;
  for (const m of g.mobs) {
    m.flash = Math.max(0, m.flash - dt);
    m.snare = Math.max(0, m.snare - dt);
    if (m.dead) continue;
    const prey = !h.dead ? h : g.bots.find(b => !b.dead) ?? h;
    const d = dist(m, prey);
    if (!m.aggro && d < (m.kind === 'boss' ? 16 : T.aggroRangeM) && prey.z < 18) m.aggro = true;
    if (m.aggro && dist(m, { x: m.homeX, z: m.homeZ }) > T.leashRangeM && m.kind !== 'boss') {
      m.aggro = false;
      m.hp = Math.min(m.max, m.hp + 20 * dt);
    }
    let tx = m.homeX + Math.sin(g.time * 0.4 + m.id) * 2.2;
    let tz = m.homeZ + Math.cos(g.time * 0.33 + m.id) * 2.2;
    if (m.aggro && !h.dead) { tx = prey.x; tz = prey.z; }
    const sp = (m.kind === 'boss' ? 2.4 : 3.3) * (m.snare ? 0.35 : 1);
    const dx = tx - m.x, dz = tz - m.z, len = Math.hypot(dx, dz) || 1;
    if (len > (m.aggro ? m.r + 1.3 : 0.4)) {
      m.x += (dx / len) * sp * dt;
      m.z += (dz / len) * sp * dt;
      m.yaw = Math.atan2(dx, dz);
    }
    m.cd -= dt;
    const reach = m.kind === 'boss' ? 4.2 : 2.1;
    if (m.aggro && m.cd <= 0 && dist(m, h) < reach && !h.dead) {
      m.cd = m.kind === 'boss' ? 1.7 : 1.35;
      if (m.kind === 'boss' && g.bossCast) continue;
      hurtHero(g, m.dmg + Math.floor(m.id / 8), m.name);
    }
  }
}

function stepBoss(g) {
  const boss = g.mobs[16];
  if (!boss || boss.dead) { g.bossCast = 0; return; }
  if (g.shared) {
    g.bossCast = g.shared.cast;
    g.bossUntil = g.shared.castUntil;
    g.bossPhase = g.shared.phase;
  } else {
    const period = g.bossPhase === 1 ? 8 : g.bossPhase === 2 ? 7 : 6.2;
    const slot = Math.floor(g.time / period);
    const warn = (g.bossPhase === 1 ? T.bossSlamWarnMs : g.bossPhase === 2 ? T.bossWellWarnMs : T.bossPactWarnMs) / 1000;
    const local = g.time - slot * period;
    g.bossCast = local < warn ? (slot % 3) + 1 : 0;
    const frac = boss.hp / boss.max;
    g.bossPhase = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
    if (local >= warn && local < warn + 0.05 && dist(g.hero, boss) < 18) {
      hurtHero(g, 16 + g.bossPhase * 4, 'The Unchecked Borrow');
    }
  }
}

function stepBots(g, dt) {
  for (const b of g.bots) {
    if (b.dead) { b.dead -= dt; if (b.dead <= 0) { b.hp = b.mhp; b.x = 0; b.z = 6; } continue; }
    const hunt = g.mobs.filter(m => !m.dead).sort((a, c) => dist(b, a) - dist(b, c))[0];
    const dest = g.hero.grp ? g.hero : hunt;
    if (!dest) continue;
    const dx = dest.x - b.x, dz = dest.z - 1.4 - b.z, len = Math.hypot(dx, dz) || 1;
    if (len > 2.4) {
      b.x += (dx / len) * 4.4 * dt;
      b.z += (dz / len) * 4.4 * dt;
      b.yaw = Math.atan2(dx, dz);
    }
    b.cd -= dt;
    if (hunt && b.cd <= 0 && dist(b, hunt) < 3.2) {
      b.cd = 1.4;
      hunt.hp -= 4;
      hunt.tagged = true;
      hunt.aggro = true;
      if (hunt.hp <= 0 && !g.live) killMob(g, hunt);
    }
    if (hunt && dist(hunt, b) < 2 && hunt.aggro) {
      b.hp -= 3 * dt;
      if (b.hp <= 0) { b.hp = 0; b.dead = 5; }
    }
  }
}

function applyShared(g) {
  if (!g.shared?.hp) return;
  g.shared.hp.forEach((hp, i) => {
    const m = g.mobs[i];
    if (!m) return;
    if (hp <= 0 && !m.dead) killMob(g, m);
    m.hp = hp;
    m.dead = hp <= 0;
    if (!m.dead && m.hp > m.max) m.hp = m.max;
  });
}

export function step(g, dt, nowMs = g.time * 1000) {
  if (g.paused) return;
  const slow = g.hitStop > 0 ? 0.15 : 1;
  const sdt = dt * slow;
  g.hitStop = Math.max(0, g.hitStop - dt);
  g.time += sdt;
  g.toastT = Math.max(0, g.toastT - dt);
  g.shake = Math.max(0, g.shake - T.shakeDrain * dt);
  g.camYaw += g.input.lookX;
  g.camPitch = clamp(g.camPitch + g.input.lookY, 0.12, 1.05);
  g.input.lookX = 0;
  g.input.lookY = 0;
  const h = g.hero;
  tickCooldowns(h, sdt);
  if (h.dead) {
    h.dead -= dt;
    if (h.dead <= 0) {
      h.dead = 0;
      h.hp = Math.round(h.mhp * T.respawnHpFrac);
      h.x = 0; h.z = 0; h.invuln = 2;
      toast(g, 'You wake by the Hearthmere well.');
    }
  } else moveHero(g, sdt);
  if (h.queued != null && nowMs - h.queuedAt <= T.abilityBufferMs) {
    if (tryAbility(g, h.queued)) h.queued = null;
  } else h.queued = null;
  autoSwing(g);
  stepMobs(g, sdt);
  stepBoss(g);
  stepBots(g, sdt);
  applyShared(g);
  for (const f of g.floats) { f.life -= dt; f.y += dt * 1.1; }
  g.floats = g.floats.filter(f => f.life > 0);
  for (const p of g.fx) {
    p.life -= dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; p.vy -= 6 * dt;
  }
  g.fx = g.fx.filter(p => p.life > 0);
  g.loot = g.loot.filter(l => (l.life -= dt) > 0);
  const q = QUESTS[h.quest];
  if (q) g.hint = q.kind === 'talk' ? 'Find Marshal Needs. Gold !' : `${q.name}  ${h.qn}/${q.need}`;
}

export function snapshot(g) {
  const h = g.hero;
  return {
    screen: h.dead ? 'dead' : 'play',
    hp: Math.round(h.hp), mhp: h.mhp, lv: h.lv, xp: h.xp, gold: h.gold, essence: h.essence,
    quest: h.quest, qn: h.qn, target: h.target, cls: h.cls, live: g.live,
    x: h.x, z: h.z, won: g.won, paused: g.paused, toast: g.toast,
  };
}

export { keysHeld, nearestNpc };
