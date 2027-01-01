// An autopilot that plays through the same inputs a person uses. Drives the
// attract loop, trailer capture and the balance tests.
import * as R from './realm.js';
import { QUESTS, NPCS } from './data.js';
import * as H from './hero.js';
import { solidsNear } from './world.js';

export class Pilot {
  constructor(game, o = {}) { this.g = game; this.o = { dodge: true, quests: true, side: false, ...o }; this.wait = 0; this.stuck = 0; this.side = 1; this.last = { x: 0, z: 0 }; this.detour = 0; }

  go(x, z, stop = 1) {
    const g = this.g, p = g.p, d = Math.hypot(x - p.x, z - p.z);
    if (d <= stop) { g.input.x = g.input.z = 0; return true; }
    let [wx, wz] = d > 30 ? this.route(x, z) : [x, z];
    let a = Math.atan2(wx - p.x, wz - p.z);
    // feel around obstacles
    for (const off of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
      const b = a + off * this.side, px = p.x + Math.sin(b) * 2.2, pz = p.z + Math.cos(b) * 2.2;
      if (R.openness(px, pz) > 1 && !solidsNear(px, pz).some((s) => Math.hypot(s.x - px, s.z - pz) < s.r + 0.6)) { a = b; break; }
    }
    if (this.detour > 0) a += 1.4 * this.side;
    this.dir(a);
    return false;
  }
  dir(a) { const g = this.g; g.input.x = -Math.sin(a - g.input.camYaw); g.input.z = Math.cos(a - g.input.camYaw); g.pilotYaw = a; }
  route(x, z) {
    // Follow road waypoints greedily through a tiny graph.
    const p = this.g.p;
    if (!this.graph) {
      const nodes = [], idx = new Map();
      const id = ([a, b]) => { const k = a + ',' + b; if (!idx.has(k)) { idx.set(k, nodes.length); nodes.push({ x: a, z: b, e: [] }); } return idx.get(k); };
      for (const r of R.ROADS) for (let i = 1; i < r.length; i++) { const a = id(r[i - 1]), b = id(r[i]); const d = R.dist(nodes[a], nodes[b]); nodes[a].e.push([b, d]); nodes[b].e.push([a, d]); }
      this.graph = nodes;
    }
    const N = this.graph, near = (q) => N.reduce((b, n, i) => (R.dist(n, q) < R.dist(N[b], q) ? i : b), 0);
    const goal = { x, z }, s = near(p), t = near(goal);
    if (s === t) return [x, z];
    const D = N.map(() => 1e9), prev = []; D[t] = 0;
    const todo = new Set(N.keys());
    while (todo.size) { let u = -1; for (const i of todo) if (u < 0 || D[i] < D[u]) u = i; todo.delete(u); for (const [v, w] of N[u].e) if (D[u] + w < D[v]) { D[v] = D[u] + w; prev[v] = u; } }
    let n = s;
    if (prev[s] !== undefined && R.dist(p, N[prev[s]]) < R.dist(N[s], N[prev[s]])) n = prev[s];
    if (R.dist(p, goal) < 45 && Math.abs(p.x - x) + Math.abs(p.z - z) < 50) return [x, z];
    return [N[n].x, N[n].z];
  }

  fight(m) {
    const g = this.g, p = g.p, ab = g.cls.abilities;
    if (g.target !== m.i) g.setTarget(m.i);
    const d = R.dist(p, m), melee = g.cls.melee;
    // mechanics
    if (this.o.dodge) {
      const soak = g.teles.find((t) => t.shape === 'soak' && g.t - t.start < t.dur);
      const bad = g.teles.find((t) => t.shape !== 'soak' && (g.t - t.start < t.dur || t.shape === 'pool') && R.inShape(t, p.x, p.z, 0.6));
      if (soak && !(bad && bad.shape !== 'pool')) { if (!R.inShape(soak, p.x, p.z, -1.5)) { this.go(soak.x, soak.z, 1); this.act(m, ab, d); return; } }
      else if (bad) {
        if (!this.esc || this.esc.id !== bad.id || R.inShape(bad, this.esc.x, this.esc.z, 1)) {
          this.esc = null;
          outer: for (let r = 2; r < 26; r += 2) for (let i = 0; i < 16; i++) {
            const a = (i / 16) * 6.283 + Math.atan2(m.x - p.x, m.z - p.z), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
            if (!g.teles.some((t) => t.shape !== 'soak' && R.inShape(t, x, z, 1.5)) && R.openness(x, z) > 1) { this.esc = { id: bad.id, x, z }; break outer; }
          }
        }
        if (this.esc) { this.dir(Math.atan2(this.esc.x - p.x, this.esc.z - p.z)); if (bad.dur - (g.t - bad.start) < 0.5 && p.dodgeCd <= 0 && !bad.hitDone) g.dodge(); return; }
      }
    }
    const want = melee ? 2.5 + m.k.r : 16;
    if (d > want + (melee ? 0.5 : 6)) this.go(m.x, m.z, want); else g.input.x = g.input.z = 0;
    this.act(m, ab, d);
  }
  act(m, ab, d) {
    const g = this.g, p = g.p;
    const hp = p.hp / g.st.maxHp;
    if (hp < 0.4 && p.flasks && p.flaskCd <= 0) g.flask();
    if (g.party && g.party.cd - (g.t - g.viewT) <= 0 && !g.pactOn && (m.k.boss || m.k.elite) && hp > 0.5) g.sealPact();
    if (p.cast || p.dash) return;
    const ok = (i) => !g.blocker(i) && (ab[i].target !== 'enemy' || d <= g.reach(ab[i], m));
    const low = Math.min(hp, ...g.allies().filter((a) => a.hp > 0).map((a) => a.hp / 1000));
    const order = [2, 1, 4, 3, 0];
    for (const i of order) {
      if (!ok(i)) continue;
      const a = ab[i];
      if (!a.offGcd && p.gcd > 0) continue;
      const kicks = a.kick || a.hit === R.HIT.KICK || a.hit === R.HIT.STUN;
      if (kicks && m.cast?.interrupt) { g.use(i); return; }
      if (a.heal && low > 0.65) continue;
      if (a.ward && (a.target === 'ally' ? low : hp) > 0.8) continue;
      if (a.selfRegen && hp < 0.3 && g.allies().length) continue;
      if (a.price && !a.heal && hp < 0.45) continue;
      if ((a.charge || a.blink) && d < 8 && !(m.k.boss && a.charge && m.target !== g.link.id)) continue;
      if (a.id === 'rupture' && m.k.special?.interrupt && !m.cast && p.ess < 80) continue;
      if (a.buff && m.hp < g.st.power * 4) continue;
      g.use(i); return;
    }
  }

  update(dt) {
    const g = this.g, p = g.p;
    this.wait -= dt; this.detour -= dt;
    if (!p.alive) { g.input.x = g.input.z = 0; if (p.deadT > 3) g.respawn(); return; }
    // unstick
    this.chk = (this.chk || 0) + dt;
    if (this.chk > 1) {
      if ((g.input.x || g.input.z) && R.dist(p, this.last) < 1.5) { this.detour = 0.8; this.side = -this.side; this.stuck++; if (this.stuck > 6 && this.goal) { g.place(this.goal.x, this.goal.z); this.stuck = 0; this.warps = (this.warps || 0) + 1; } }
      else if (R.dist(p, this.last) > 3) this.stuck = 0;
      this.last = { x: p.x, z: p.z }; this.chk = 0;
    }
    // gear
    for (let i = g.hero.bag.length - 1; i >= 0; i--) {
      const it = g.hero.bag[i];
      if (H.itemScore(it) > H.itemScore(g.hero.gear[it.slot])) g.equip(i); else if (this.o.quests) g.salvage(i);
    }
    let foes = g.mobs.filter((m) => m.state === 'fight' && !m.k.dummy && g.engagedByMe(m) && R.dist(m, p) < 50);
    if (this.o.hunt) { const f = this.o.hunt(); if (f && g.valid(f)) foes = [f, ...foes]; }
    if (foes.length) {
      if (g.dialog) g.closeDialog();
      foes.sort((a, b) => (b.k.add ? 1 : 0) - (a.k.add ? 1 : 0) || (a.i === g.target ? -8 : 0) + R.dist(a, p) - ((b.i === g.target ? -8 : 0) + R.dist(b, p)));
      if (this.o.hunt && g.valid(this.o.hunt()) && !foes[0].k.add) this.fight(this.o.hunt()); else this.fight(foes[0]);
      return;
    }
    if (!this.o.quests) { g.input.x = g.input.z = 0; return; }
    if (g.dialog) {
      g.input.x = g.input.z = 0;
      if (this.wait > 0) return;
      this.wait = this.o.talkSec ?? 0.5;
      if (g.dialog.pick?.q.side && !this.o.side) g.closeDialog(); else g.confirmDialog();
      return;
    }
    if (p.gather || p.recall) { g.input.x = g.input.z = 0; return; }
    if (p.hp < g.st.maxHp * 0.5 && !g.inCombat) { g.input.x = g.input.z = 0; this.resting = true; }
    if (this.resting) { if (p.hp < g.st.maxHp * 0.85) { g.input.x = g.input.z = 0; return; } this.resting = false; }
    // prefer any open quest from a nearby giver
    for (const n of NPCS) if (R.dist(n, p) < 12) {
      const f = g.npcQuests(n.id)[0];
      if (f && f.s !== 'active' && (!f.q.side || this.o.side)) { if (this.go(n.x, n.z, 3)) { g.talk(n); this.wait = this.o.talkSec ?? 0.5; } return; }
    }
    const ob = g.objective();
    if (!ob) { g.input.x = g.input.z = 0; this.finished = true; return; }
    const q = QUESTS[ob.i];
    if (q?.side && !this.o.side) { g.input.x = g.input.z = 0; this.finished = true; return; }
    if (ob.kind === 'infuse') { const it = g.hero.gear.find((x) => x && x.rank < 3); if (!g.infuse(it, 1)) g.addIchor(50); return; }
    if (ob.kind === 'pact') { if (this.wait <= 0) { g.sealPact(); this.wait = 1; } return; }
    this.goal = ob;
    if (ob.kind === 'turnin' && R.dist(ob, p) > 120 && R.dist(ob, R.CAMPS[0]) < 20 && !g.inCombat) { g.recall(); return; }
    if (ob.kind === 'goal' && q.goal.kill) {
      if (q.goal.kill.includes('boss') && g.allies().length < 3 && this.wait <= 0) { g.muster(); this.wait = 2; }
      const m = g.mobs.filter((m) => q.goal.kill.includes(m.kind) && g.valid(m)).sort((a, b) => R.dist(a, p) - R.dist(b, p))[0];
      if (m && R.dist(m, p) < 26) { this.fight(m); return; }
      if (!m) { this.go(ob.x, ob.z, 8); return; }
    }
    if (this.go(ob.x, ob.z, 2.5)) {
      const n = g.nearby();
      if (n) { if (n.type === 'npc') { g.talk(n.o); this.wait = this.o.talkSec ?? 0.5; } else g.interact(n); }
    }
  }
}
