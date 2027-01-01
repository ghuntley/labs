// A reasonable autopilot. Used for balance runs, attract mode and tests.
import * as C from './content.js';
import { B, BARS } from './sim.js';

export class Bot {
  constructor(g, o = {}) { this.g = g; this.t = 0; this.o = { active: false, rebirthAt: 2, minRun: 240, ...o }; this.sinceBoss = 0; this.lastBoss = 0; }
  tick(dt) {
    const g = this.g, a = g.a;
    if (this.o.active && a.foe) {
      if (a.foe.wind > 0 && a.foe.wind < 0.2) g.dodge();
      if (a.barkCd <= 0 && (this.o.mash || g.r() < dt * 4)) g.bark();
      if (a.hype >= 100) g.frenzy();
    }
    this.t -= dt; this.sinceBoss += dt;
    if (this.t > 0) return; this.t = this.o.every ?? 1;
    this.think();
  }
  think() {
    const g = this.g, s = g.s, a = g.a;
    if (s.boss !== this.lastBoss) { this.lastBoss = s.boss; this.sinceBoss = 0; }
    this.shop();
    this.alloc();
    g.calc();
    if (g.canNuke()) g.nuke();
    // side systems
    if (g.has('drool') && s.drool >= 10) { g.castSpell(0, 0.5); g.castSpell(3, 0.5); g.castSpell(1, 0.6); g.castSpell(2, 1); }
    if (g.has('tape')) for (let i = C.TAPES.length - 1; i > s.tapeSel; i--) if (g.tapeOpen(i) && g.st.pow[0] * g.st.cap[0] > g.tapeWork() / C.TAPES[s.tapeSel].cost * C.TAPES[i].cost * 0.2) { g.setTape(i); break; }
    if (g.has('hole') && !s.holeCd && s.kibble > 5000 && (this.sinceBoss > 60)) g.throwHole();
    if (g.has('grove')) { C.FRUITS.forEach((f, i) => { if (g.fruitYield(i) >= 3) g.harvest(i); }); for (let i = C.FRUITS.length - 1; i >= 0; i--) g.growFruit(i); }
    if (g.has('dig')) C.DIGGERS.forEach((d, i) => { if (i < 8 && s.kibble > g.digCost(i) * 2 && g.gpsGross() > g.digDrain(i, s.dig[i] + 1) * 3) { if (((s.digOn >> i) & 1) || g.bits(s.digOn) < g.slots()) g.buyDigger(i); } });
    if (g.has('scruff')) for (let i = 0; i < 6; i++) if (g.bits(s.scruffOn) < g.slots() && !((s.scruffOn >> i) & 1)) g.toggleSlot('scruffOn', i);
    if (g.has('fetch')) g.claimQuest();
    if (g.has('mix')) for (let i = s.deck.length - 1; i >= 0; i--) g.playMix(i);
    g.ascendTag();
    for (const e of s.eq) if (e >= 0) g.polish(e, 5);
    if (g.shopN('daycare') && s.daycare[0] < 0) g.autoDaycare();

    // fighting
    if (a.mode === 'hunt' || a.mode === 'tower') {
      if (!a.ko) {
        for (let i = C.FIENDS.length - 1; i >= 0; i--) if (g.fiendOpen(i) && !s.fiendCd[i] && g.fiendOdds(i) > (this.o.active ? 0.7 : 1.1)) { g.fightFiend(i); return; }
        if (g.bossOdds() > (this.o.active ? 0.8 : 1.15)) { g.fightBoss(true); a.auto = false; return; }
        if (g.has('hunt')) {
          let z = 0; for (let i = C.ZONES.length - 1; i >= 0; i--) if (g.zoneOpen(i) && g.zoneOdds(i) > 1.2) { z = i; break; }
          // finish mastering an easy earlier set now and then
          if (this.o.farm) for (let i = 0; i < z; i++) if (!g.mastered(i)) { z = i; break; }
          const wantTower = g.has('tower') && Math.floor(s.time / 300) % 4 === 3;
          if (wantTower && a.mode !== 'tower') g.enterTower(Math.min(s.towerBest, g.bestFloor()));
          else if (!wantTower && (a.mode === 'tower' || z !== s.zone)) g.setZone(z);
        }
      }
    }
    // rebirth
    if (!this.o.noRebirth && g.canRebirth() && s.run > this.o.minRun && a.mode !== 'fiend') {
      const ratio = g.woofNext().total / s.woof;
      if ((ratio >= this.o.rebirthAt && this.sinceBoss > 45) || (s.run > 1200 && ratio > 1.1) || (s.run > 2400)) { g.rebirth(); this.sinceBoss = 0; }
    }
    if (this.o.ascend && s.diff < 2 && g.diffOpen(s.diff + 1) && s.chal < 0) g.rebirth({ diff: s.diff + 1 });
  }
  shop() {
    const g = this.g, s = g.s; if (!g.has('shop')) return;
    for (let n = 0; n < 30; n++) {
      let best = -1, bp = Infinity;
      C.SHOP.forEach((d, i) => {
        if ((d.req && !g.has(d.req)) || s.shop[i] >= (d.max ?? 9999)) return;
        let p = g.price(d, s.shop[i]); const w = { zreg: 2.5, mreg: 2.5, zcap: 1.3, mcap: 1.3, auto: 0.1, pounce: 0.2, gym: 1.5 }[d.id] ?? 1;
        if (p <= s.treats && p * w < bp) { bp = p * w; best = i; }
      });
      if (best < 0) break; g.buy('shop', best);
    }
    for (const [kind, defs, arr, cur] of [['perk', C.PERKS, s.perks, 'claws'], ['quirk', C.QUIRKS, s.quirks, 'qp']]) {
      for (let n = 0; n < 20; n++) {
        let best = -1, bp = Infinity;
        defs.forEach((d, i) => { const p = g.price(d, arr[i]); if (arr[i] < d.max && p <= s[cur] && p < bp) { bp = p; best = i; } });
        if (best < 0) break; g.buy(kind, best);
      }
    }
  }
  alloc() {
    const g = this.g, s = g.s;
    const plan = [[], []];
    if (g.has('forge') && !g.chal('noforge')) {
      for (let i = C.FORGE.length - 1; i >= 0; i--) {
        if (!g.forgeOpen(i)) continue;
        const L = s.lv[B.forge[i]], U = s.lv[B.forgeUp[i]];
        if (s.kibble > g.forgeCost(i) * (L + 1) * 3 && (g.st.pow[0] * g.st.cap[0]) / g.forgeWork(i) > 0.02) {
          plan[0].push([B.forge[i], 0.25]);
          if (s.kibble > g.forgeCost(i, true) * (U + 1) * 2) plan[0].push([B.forgeUp[i], 0.1]);
          break;
        }
      }
    }
    if (g.has('stash')) { plan[0].push([B.stash[0], 0.1]); plan[1].push([B.stash[1], 0.25]); }
    if (g.has('tape')) { plan[0].push([B.tape[0], 0.15]); plan[1].push([B.tape[1], 0.25]); }
    if (g.has('drool')) { let r = 0; for (let i = 0; i < 8; i++) if (g.ritOpen(i) && s.kibble > g.ritCost(i) * 20 && g.st.pow[1] * g.st.cap[1] / g.ritWork(i) > 0.05) r = i; plan[1].push([B.drool[r], 0.3]); }
    if (g.has('bgu') && !g.chal('nobgu')) {
      const share = this.sinceBoss > 60 ? 0.35 : 0.12;
      for (const r of [0, 1]) { const ids = B.bgu.filter((id, i) => C.BGU[i].res === r); for (const id of new Set([ids[0], ids[2], ids[1 + (Math.floor(s.time / 120) % 5)]])) plan[r].push([id, share / 3]); }
    }
    if (g.has('wish')) { plan[0].push([B.wish[0], 0.1]); plan[1].push([B.wish[1], 0.1]); }
    for (const r of [0, 1]) {
      const total = s.res[r] + g.used(r); if (total <= 0) continue;
      const sum = plan[r].reduce((t, p) => t + p[1], 0), norm = r === 1 ? 1 / Math.max(sum, 0.01) : 1;
      const want = new Map(plan[r].map(([id, sh]) => [id, Math.floor(total * sh * norm)]));
      let need = 0;
      for (const b of BARS) {
        if (b.res !== r || b.g === 'train') continue;
        const w = want.get(b.id) ?? 0;
        if (s.alloc[b.id] > w) g.pull(b.id, s.alloc[b.id] - w); else need += w - s.alloc[b.id];
      }
      if (r === 0 && need > s.res[0]) { let n = need - s.res[0]; for (const id of B.train) { if (n <= 0) break; n -= g.pull(id, n); } }
      for (const [id, w] of want) if (w > s.alloc[id]) g.give(id, w - s.alloc[id]);
    }
    g.autoTrain();
  }
}
