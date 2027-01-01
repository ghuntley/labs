// Ready-made game states for the attract screen, demos and capture.
import { Game } from './combat.js';
import { freshState, B, zoneForBoss } from './sim.js';
import * as C from './content.js';
import { E } from './tuning.js';

const PRESETS = {
  early: { boss: 4, pups: 0, gear: 0, lv: 5, pieces: 3, train: 500 },
  mid: { boss: 24, pups: 9, fiends: 1, lv: 45, train: 6000, shop: 14 },
  late: { boss: 62, pups: 30, fiends: 5, lv: 70, train: 20000, shop: 45 },
  end: { boss: 96, pups: 60, fiends: 7, lv: 90, train: 40000, shop: 80 },
};
export const STAGES = Object.keys(PRESETS);

export function stage(name = 'mid', o = {}) {
  const P = { ...(PRESETS[name] || PRESETS.mid), ...o };
  const s = freshState(P.breed ?? 0), g = new Game(s, P.seed ?? 7); g.quiet = true;
  s.best = s.bestD[0] = s.boss = P.boss; s.n.rebirths = P.pups; s.time = 600 + P.boss * 400; s.run = 420; s.prevBoss = Math.max(0, P.boss - 2);
  for (let i = 0; i < (P.fiends || 0); i++) { s.fiendKills[i] = 3; }
  g.unlockCheck(true);
  const z = P.zone ?? zoneForBoss(P.boss); s.zone = z;
  const gz = P.gear ?? z;
  for (let k = 0; k <= gz; k++) for (let i = 0; i < 6; i++) { if (k === gz && i >= (P.pieces ?? 6)) break; s.item[k * 6 + i] = k < gz - 1 ? 100 : k < gz ? 80 : Math.min(100, P.lv + ((i * 7) % 11)); }
  for (let i = 0; i < (P.fiends || 0); i++) s.item[72 + i] = 30;
  for (let i = 0; i < 6; i++) if (s.item[gz * 6 + i] >= 0) s.eq[i] = gz * 6 + i;
  s.auto.equip = 0; s.auto.pounce = 0;
  let L = P.train;
  for (let i = 0; i < 12; i += 2) {
    if (i && s.lv[B.train[i - 2]] < C.TRAINING[i].need) break;
    s.lv[B.train[i]] = s.lv[B.train[i + 1]] = Math.floor(L); L *= 0.6;
    for (const j of [i, i + 1]) if (C.TRAINING[j].skill >= 0) s.skills |= 1 << C.TRAINING[j].skill;
  }
  if (P.skills) s.skills = 255;
  C.SHOP.forEach((d, i) => { if (P.shop) s.shop[i] = Math.min(d.max ?? 9999, d.id === 'rich' || d.id === 'gym' ? Math.floor(P.shop / 4) : d.max ? 1 : P.shop); });
  if (P.shop) { for (let i = 0; i < 12; i++) s.caps[i] = Math.min(60, P.pups); }
  s.chew = 50 + P.boss * 10; s.treats = s.treatsAll = 20 * 1.12 ** P.boss; s.kibble = 500 * 8 ** z; s.bestDrop = 40 * 8 ** z; s.n.kills = P.boss * 60; s.n.elites = P.boss * 10; s.seen = 7;
  if (g.has('bgu')) B.bgu.forEach((id, i) => { s.lv[id] = Math.floor(P.boss * 4 / (1 + (i % 6))); });
  if (g.has('tower')) { s.towerBest = s.tower = P.boss * 2; s.claws = P.boss * 3; }
  if (g.has('grove')) { s.seeds = 300; s.fruitTier = [3, 2, 2, 1, 0, 0]; s.fruitT = [700, 500, 400, 100, 0, 0]; }
  if (g.has('dig')) { s.dig[0] = 3; s.dig[1] = 2; s.digOn = 1; }
  if (g.has('fetch')) { s.qp = 80; s.quest.got = 12; }
  if (g.has('mix')) for (let i = 0; i < 4; i++) g.addMix();
  if (g.has('stash')) { s.lv[B.stash[0]] = 40 + P.boss * 3; s.lv[B.stash[1]] = 30 + P.boss * 2; }
  if (g.has('drool')) s.drool = 50 * P.boss;
  if (g.has('forge')) C.FORGE.forEach((f, i) => { if (P.boss >= f.boss) s.lv[B.forge[i]] = 30; });
  g.calc();
  // Size WOOF so the next boss is a fair fight.
  const target = g.bossStat(P.boss + 1).def * (P.edge ?? 1.25);
  s.woof = s.woofBest = Math.max(1, Math.min(E.maxNum, target / Math.max(1, g.st.bite)));
  g.calc(); s.res = [g.st.cap[0], g.st.cap[1]];
  g.autoTrain();
  if (g.has('stash')) { g.give(B.stash[1], g.st.cap[1] * 0.4); if (g.has('drool')) g.give(B.drool[0], g.st.cap[1] * 0.4); }
  g.checkAch(); g.calc(); g.quiet = false; g.ev.length = 0;
  return g;
}
