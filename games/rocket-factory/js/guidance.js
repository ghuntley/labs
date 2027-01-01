// Contextual coaching: the opening lesson, on-demand hints and late nudges.
import { ITEMS, I, MACHINES, MI, RECIPES, PHASES, phaseDef, recipeFor } from './data.js';
import { cellOf, frontCells, DX, DZ, SPLIT, cx, cz } from './sim.js';
import { connect } from './route.js';
import { planCost } from './planner.js';
import { lesson, costText } from './guide.js';
import { askHint } from './foreman.js';
import { itemIcon, icon } from './icons.js';
import { costHTML } from './hud.js';
import { wx } from './view.js';
import { feel as F } from './tuning.js';

const name = (i) => ITEMS[i].name.toLowerCase();

function lessonPlan(sim, L) {
  const hub = sim.site.hub;
  if (L.id === 'drill') {
    const nodes = sim.site.nodes.filter((n) => n.ore === I.iron && !sim.occ[cellOf(n.x, n.z)])
      .sort((a, b) => Math.hypot(a.x - hub.x - 5, a.z - hub.z - 12) - Math.hypot(b.x - hub.x - 5, b.z - hub.z - 12));
    for (const n of nodes) for (const d of [hub.x > n.x ? 0 : 2, 1, 3]) {
      const op = { t: 'put', k: MI.drill, x: n.x, z: n.z, d, r: -1 };
      if (smelterSpot(sim, { x: n.x, z: n.z, rot: d })) return { ...L, op, spot: [n.x, n.z] };
    }
    return L;
  }
  if (L.id === 'smelter') { const op = smelterSpot(sim, L.from); return op ? { ...L, op, spot: [op.x, op.z] } : L; }
  if (L.id === 'link1' || L.id === 'link2') {
    const op = connect(sim, { m: L.from, c: L.from.c }, L.to === 'hub' ? { hub: true } : { m: L.to, c: L.to.c });
    return op.error ? { ...L, stuck: true } : { ...L, path: op };
  }
  return L;
}
function smelterSpot(sim, drill) {
  const hub = sim.site.hub;
  for (const gap of [2, 3, 1, 4, 0]) for (const side of [0, 1, -1, 2, -2]) {
    const d = drill.rot, px = DZ[d] ? side : 0, pz = DX[d] ? side : 0;
    const x = drill.x + DX[d] * (2 + gap) + px, z = drill.z + DZ[d] * (2 + gap) + pz;
    if (sim.check(MI.smelter, x, z, -1, true)) continue;
    const pref = Math.abs(hub.x + 4 - x) > Math.abs(hub.z + 8 - z) ? (hub.x + 4 > x ? 0 : 2) : hub.z + 8 > z ? 1 : 3;
    for (const r of [d, pref]) {
      const f = frontCells(x, z, r)[0];
      if (f < 0 || sim.occ[f] || sim.tiles[f] || sim.terrain[f] >= 2) continue;
      // keep the drill's own output cell clear
      const out = frontCells(drill.x, drill.z, d)[0];
      const covers = (c) => c >= 0 && cx(c) >= x && cx(c) <= x + 1 && cz(c) >= z && cz(c) <= z + 1;
      if (gap > 0 && covers(out)) continue;
      if (gap === 0 && !covers(out)) continue;
      return { t: 'put', k: MI.smelter, x, z, d: r, r: -1 };
    }
  }
  return null;
}

export const guidance = {
  think(force) {
    if (!this.sim || this.screen !== 'play') return;
    const sim = this.sim, H = this.hud;
    this.dirtyThink = false;
    if (this.sel?.m && sim.occ[this.sel.m.c] !== this.sel.m) this.select(null);

    if (this.mode === 'coop' && !this.net.online) {
      this.lesson = null; this.pulse = '';
      const dead = this.netState === 'offline' || this.netState === 'stopped' || (this.netState === 'retrying' && !this.net.sim);
      H.guide(`net:${this.netState}:${dead}`, dead ? 'Can’t reach the crew' : this.net.sim ? 'Reconnecting…' : 'Finding a crew…',
        dead ? 'Live co-op is unavailable right now. Your solo factory works offline.' : 'Linking up with the shared launch site.',
        dead || this.netState === 'retrying' ? [['g-solo', 'Play solo', () => { this.toTitle(); this.startSolo(); }, 'primary'], ['g-leave', 'Back', () => this.toTitle()]] : []);
      return;
    }

    // Drop finished parts of an active hint.
    if (this.hintPlan) {
      const left = this.hintPlan.plan.filter((o) => !this.opDone(o));
      if (!left.some((o) => o.t === 'put' || o.t === 'belt')) { this.clearHint(); this.hud.toast('Line complete. Nice engineering!', 'good'); }
      else if (left.length !== this.hintShown) { this.hintShown = left.length; this.view.showHint(left); }
    }

    let L = this.prefs.guide ? lesson(sim) : null;
    if (L && L.id === 'wait' && this.lessonDone) L = this.lesson?.id === 'wait' && sim.goal[0] < 6 ? L : null;
    if (L) {
      const sig = `${L.id}:${sim.rev}`;
      if (this.lessonSig !== sig || !this.lesson) {
        this.lesson = lessonPlan(sim, L); this.lessonSig = sig;
        const l = this.lesson;
        if (!this.hintPlan) this.view.showHint(l.op ? [l.op] : l.path ? [l.path] : null);
        if (l.id === 'wait') this.lessonDone = true;
      }
    } else if (this.lesson) { this.lesson = null; this.lessonSig = ''; if (!this.hintPlan) this.view.showHint(null); }

    L = this.lesson;
    this.pulse = '';
    const tap = this.touch ? 'Tap' : 'Click';
    if (this.hintPlan) return this.drawHint();
    if (L) {
      const skip = ['g-skip', 'Skip tips', () => { this.prefs.guide = false; this.savePrefs(); this.think(true); }];
      const holding = this.tool === L.tool;
      this.pulse = L.tool || '';
      const k = `L:${L.id}:${holding}:${this.touch}:${!!L.stuck}:${!!this.beltFrom}`;
      const act = holding || !L.tool ? [] : [['g-tool', `${icon(L.tool)}${L.tool === 'belt' ? 'Lay belt' : 'Pick ' + MACHINES[MI[L.tool]].name.toLowerCase()}`, () => {
        if (L.from && L.tool === 'belt') this.connectFrom(L.from); else this.pickTool(L.tool);
        this.focusLesson();
      }, 'primary']];
      const place = (what) => (this.touch ? `${what}, then tap <b>Build</b>.` : `Click the golden outline to place ${what}.`);
      switch (L.id) {
        case 'drill': H.guide(k, '1/4 · Mine some iron', holding ? place(this.touch ? 'Aim at any iron deposit' : 'your drill on the iron') : `Every rocket starts as rocks. ${tap} <b>Drill</b> in the build bar.`, [...act, skip]); break;
        case 'smelter': H.guide(k, '2/4 · Smelt it', holding ? place(this.touch ? 'Aim near your drill' : 'the smelter') : 'Raw ore won’t fly. Pick a <b>Smelter</b> to turn it into iron plates.', [...act, skip]); break;
        case 'link1': case 'link2': {
          const one = L.id === 'link1';
          const title = one ? '3/4 · Connect them' : '4/4 · Deliver to the hub';
          if (L.stuck) { H.guide(k, title, 'The yellow output arrow is blocked. Select that machine and press <b>Rotate</b>.', [skip]); break; }
          const src = one ? 'drill' : 'smelter', dst = one ? '<b>smelter</b>' : '<b>Launch Hub</b>';
          const body = this.beltFrom ? `${tap} the ${dst} to finish the belt.` : holding || !this.touch ? `Drag from the <b>${src}</b> to the ${dst}. The belt finds its own way.` : `Tap <b>Lay belt</b>, then tap the ${dst}.`;
          H.guide(k, title, body, [...(this.touch || !holding ? act : []), skip]); break;
        }
        case 'wait': H.guide(k, 'Your factory is alive', 'Plates are rolling in, filling both the project and your stores. Add a second line to go faster, or fire <b>Overdrive</b>.', []); break;
      }
      return;
    }

    // Situational nudges.
    if (sim.ready) return H.guide(null);
    if (!F.on.hints || !this.prefs.guide) return H.guide(null);
    const show = ['g-hint', `${icon('bulb')}Show me`, () => this.hint(), 'primary'];
    const later = (id) => ['g-ok', 'Got it', () => { this.seen.add(id); this.nudge = false; this.idle = 0; this.think(true); }];
    if (sim.power < 100 && sim.unlocked(MI.generator) && !this.seen.has('power' + sim.phase)) {
      this.pulse = sim.machines.some((m) => m.type === MI.generator) ? '' : 'generator';
      return H.guide('power' + sim.phase, 'Power shortage', `Demand exceeds supply, so everything runs at ${sim.power}%. Put a drill on ${itemIcon(I.coal)} <b>coal</b> and feed a <b>Generator</b>.`, [show, later('power' + sim.phase)]);
    }
    if (this.nudge && sim.phase >= 1 && sim.phase < PHASES.length) {
      const tips = [null,
        `Pick an <b>Assembler</b> and choose a recipe. Gears take plates; circuits take ${itemIcon(I.wire)} wire from copper plus plates. Watch your ${icon('bolt')} power.`,
        `Choose <b>Steel</b> when placing a smelter and feed it iron ore and coal on separate belts. Drag out of a busy belt to split it.`,
        `Drills on ${itemIcon(I.crude)} oil become pumps. Refine crude into fuel, and use a <b>Fabricator</b> for engines. A <b>Depot</b> saves long hauls.`,
        `Smelt ${itemIcon(I.quartz)} quartz into glass for avionics. The rest reuses lines you already have.`];
      return H.guide('nudge' + sim.phase, phaseDef(sim.phase).name, tips[sim.phase], [show, later('n')]);
    }
    if ((this.idle > F.hintAfterSec || this.refusals >= F.hintAfterRefusals) && !this.seen.has('idle' + sim.phase) && sim.perMinute() < 400) {
      const missing = sim.goals.findIndex(([, n], g) => sim.goal[g] < n && !(this.rates[sim.goals[g][0]] > 0));
      if (missing >= 0) return H.guide('idle' + sim.phase, 'Need a hand?', `No ${name(sim.goals[missing][0])} is arriving yet. The foreman can sketch out a production line.`, [show, later('idle' + sim.phase)]);
    }
    H.guide(null);
  },
  focusLesson() {
    const L = this.lesson; if (!L) return;
    const p = L.op || L.from; if (!p) return;
    if (L.to && innerWidth < innerHeight) {
      const h = this.sim.site.hub, q = L.to === 'hub' ? { x: h.x + 4, z: h.z + 8 } : L.to;
      this.view.lookAt(wx((p.x + q.x) / 2 + 1), wx((p.z + q.z) / 2 + 3), Math.max(26, Math.hypot(p.x - q.x, p.z - q.z) * 2.6));
      return;
    }
    const s = this.view.toScreen(wx(p.x + 1), 0, wx(p.z + 1));
    if (s.x < 60 || s.x > innerWidth - 60 || s.y < 120 || s.y > innerHeight - 200) this.view.lookAt(wx(p.x + 1), wx(p.z + 1));
  },
  opDone(o) {
    const sim = this.sim;
    if (o.t === 'put') return sim.occ[cellOf(o.x, o.z)]?.type === o.k;
    if (o.t === 'split') return sim.tiles[o.c]?.kind === SPLIT;
    if (o.t === 'belt') { const t = sim.tiles[o.c]; return !!t && t.lanes.some((l) => l.dir === o.dirs[0]); }
    return true;
  },
  async hint(want = -1) {
    if (this.asking || this.sim.ready) return;
    if (this.hintPlan) { const same = want < 0 || this.hintPlan.item === want; this.clearHint(); this.think(true); if (same) return; }
    this.asking = true; this.nudge = false;
    const ses = this.session;
    document.getElementById('hint').setAttribute('aria-busy', 'true');
    let h = await askHint(this.sim, { maxLines: 1, want });
    if (!h && ses === this.session) h = await askHint(this.sim, { maxLines: 3 });
    document.getElementById('hint').removeAttribute('aria-busy');
    if (ses !== this.session) return;
    this.asking = false;
    if (this.screen !== 'play') return;
    if (!h) { this.hud.toast(this.sim.machines.length ? 'All lines look connected. Give them time, or expand on your own.' : 'No suggestion right now.'); return; }
    this.hintPlan = h; this.hintShown = -1;
    const pts = h.plan.filter((o) => o.t === 'put');
    const focus = pts[0] || { x: cx(h.plan[0].c), z: cz(h.plan[0].c) };
    let mx = focus.x, mz = focus.z;
    if (pts.length) { mx = pts.reduce((a, o) => a + o.x, 0) / pts.length; mz = pts.reduce((a, o) => a + o.z, 0) / pts.length; }
    const spread = pts.length ? Math.max(...pts.map((o) => Math.hypot(o.x - mx, o.z - mz))) : 4;
    this.view.lookAt(wx(mx + 1), wx(mz + 1), Math.max(24, Math.min(55, 20 + spread * 2.2)));
    if (MI[this.tool] !== undefined) this.setTool('select');
    this.select(null);
    this.think(true);
  },
  clearHint() {
    if (!this.hintPlan) return;
    this.hintPlan = null; this.lessonSig = '';
    this.view.showHint(null);
  },
  drawHint() {
    const h = this.hintPlan, sim = this.sim;
    const left = h.plan.filter((o) => !this.opDone(o));
    const cost = planCost(left), afford = sim.affords(cost);
    const puts = left.filter((o) => o.t === 'put');
    const next = puts[0];
    this.pulse = next ? MACHINES[next.k].id : 'belt';
    const counts = {};
    for (const o of puts) counts[o.k] = (counts[o.k] || 0) + 1;
    const list = Object.entries(counts).map(([k, n]) => `${n} ${MACHINES[k].name.toLowerCase()}${n > 1 ? 's' : ''}`).join(', ');
    const title = { make: `Make ${name(h.item)}`, expand: `More ${name(h.item)}`, power: 'Add power', feed: `Supply ${name(h.item)}`, deliver: `Deliver ${name(h.item)}`, use: `Put that ${name(h.item)} to work` }[h.why];
    const r = recipeFor(h.item);
    const why = r >= 0 && (h.why === 'make' || h.why === 'feed') ? `${RECIPES[r].inp.map(([i, n]) => `${n} ${itemIcon(i)}`).join(' + ')} ➜ ${itemIcon(h.item)} in ${/^[aeiou]/i.test(RECIPES[r].machine) ? 'an' : 'a'} ${RECIPES[r].machine}. ` : '';
    const body = `${why}${list ? `Build ${list} on the golden outlines and join them with belts.` : 'Lay the highlighted belt.'} ${cost.length ? costHTML(sim, cost) : ''}`;
    const acts = [];
    if (next && this.tool !== MACHINES[next.k].id) acts.push(['g-next', `${icon(MACHINES[next.k].id)}Next: ${MACHINES[next.k].name}`, () => { this.setTool(MACHINES[next.k].id); this.view.lookAt(wx(next.x + 1), wx(next.z + 1)); }, 'primary']);
    else if (!next && this.tool !== 'belt') acts.push(['g-next', `${icon('belt')}Lay belts`, () => this.setTool('belt'), 'primary']);
    if (this.prefs.assist) acts.push(['g-auto', 'Build for me', () => this.autoBuild()]);
    acts.push(['g-close', 'Hide', () => { this.clearHint(); this.think(true); }]);
    this.hud.guide(`h:${h.why}:${h.item}:${left.length}:${afford}:${this.tool}:${cost.map(([i, n]) => sim.stock[i] >= n)}`, title, body, acts);
  },
  autoBuild() {
    const h = this.hintPlan; if (!h) return;
    const left = h.plan.filter((o) => !this.opDone(o)), cost = planCost(left);
    if (!this.sim.affords(cost)) return this.refuse(`Need ${costText(cost)}`);
    this.hintPlan = null; this.view.showHint(null); this.lessonSig = '';
    if (this.tool !== 'select') this.setTool('select');
    const err = this.batch(left);
    if (!err) this.hud.toast('The foreman’s crew built that line.', 'good');
    this.think(true);
  },
};
