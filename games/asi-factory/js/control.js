// Player intent: tools, placement, belt drawing, undo, pointer and keyboard input.
import { F, R } from './tuning.js';
import { ITEMS, I, B, BUILDINGS, RECIPES, TOOLBAR, recipesAt } from './data.js';
import { N } from './map.js';
import { DX, DY, edge, inside, dirTo } from './sim.js';
import { elbow, route, goalsInto, startsFrom } from './route.js';
import { roomLeft, fits } from './save.js';
import { clamp } from './gfx.js';

export const HOTKEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal', 'BracketRight'];

export class Control {
  constructor(app) {
    this.app = app; this.view = app.view;
    this.tool = 'select'; this.recipe = {}; this.dir = -1;
    this.ghost = null; this.hover = null; this.sel = null;
    this.path = null; this.undoStack = [];
    this.ptrs = new Map(); this.keys = new Set();
    this.vel = [0, 0]; this.kv = [0, 0];
    this.cursor = null; // keyboard cursor [x,y]
    this.streak = 0; this.streakAt = 0;
    this.beltFrom = null;
  }
  get sim() { return this.app.sim; }
  reset() { this.tool = 'select'; this.ghost = this.hover = this.sel = this.path = this.cursor = this.beltFrom = null; this.undoStack = []; this.recipe = {}; this.dir = -1; this.dropInput(); }
  dropInput() { this.ptrs.clear(); this.keys.clear(); this.drag = null; this.path = null; this.pinch = null; this.vel = [0, 0]; this.kv = [0, 0]; }

  // ------------------------------------------------------------ tools
  tools() { return TOOLBAR.filter(k => this.sim.unlocked(k)); }
  openRecipes(k) { return recipesAt(k).filter(r => this.sim.recipeOpen(r)); }
  setTool(t, r) {
    const sim = this.sim;
    if (typeof t === 'number') {
      if (!sim.unlocked(t)) return this.app.refuse('Not unlocked yet');
      if (BUILDINGS[t].pick) {
        const open = this.openRecipes(t);
        if (r !== undefined && r >= 0) this.recipe[t] = r;
        else if (!open.includes(this.recipe[t])) { const want = this.app.step?.recipe; this.recipe[t] = open.includes(want) ? want : open[0]; }
      } else if (t === B.gate) { if (r !== undefined && r >= 0) this.recipe[t] = r; else if (this.recipe[t] === undefined) this.recipe[t] = this.suggestGate(); }
    }
    if (t !== this.tool) this.app.audio.cue(t === 'select' ? 'close' : 'select');
    this.tool = t; this.sticky = false; this.dir = -1; this.path = null; this.beltFrom = null; this.sel = null;
    this.ghost = null;
    if (typeof t === 'number') {
      const h = this.app.hintFor?.(t);
      if (this.cursor) this.moveGhost(...this.cursor);
      else if (this.app.touch) { const [x, y] = h ? [h.x + h.s / 2, h.y + h.s / 2] : this.view.toWorld(this.view.w / 2, this.view.h * 0.42); this.moveGhost(x, y); }
      else if (this.mouse) this.moveGhost(...this.view.toWorld(...this.mouse));
    }
    this.app.ui.toolChanged();
  }
  suggestGate() {
    const y = this.sim.list.filter(b => b.def.pick && b.r >= 0).pop();
    if (y) { const miss = RECIPES[y.r].inp.find(([i]) => !this.sim.list.some(g => g.k === B.gate && g.r === i && Math.hypot(g.x - y.x, g.y - y.y) < 8)); if (miss) return miss[0]; }
    return I.plate;
  }
  pickRecipe(r) { this.recipe[this.tool] = r; this.app.audio.cue('click'); if (this.ghost) this.refreshGhost(); this.app.ui.toolChanged(); }
  get curRecipe() { const t = this.tool; return typeof t === 'number' && (BUILDINGS[t].pick || t === B.gate) ? this.recipe[t] ?? -1 : -1; }

  moveGhost(wx, wy) {
    const k = this.tool; if (typeof k !== 'number') return;
    const s = BUILDINGS[k].size, sim = this.sim;
    let x = Math.round(wx - s / 2), y = Math.round(wy - s / 2);
    // Forgiving snap: onto a tutorial hint, or onto nearby ore for extractors.
    const h = this.app.hintFor?.(k);
    if (h && Math.abs(h.x - x) <= F.snapTiles && Math.abs(h.y - y) <= F.snapTiles) { x = h.x; y = h.y; }
    else if (k === B.miner && sim.check(k, x, y) && !/Not enough/.test(sim.check(k, x, y)) && sim.oreUnder(x - 1, y - 1, 4) >= 0) {
      let best = null, bd = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!sim.check(k, x + i, y + j)) { const d = Math.hypot(x + i + 1 - wx, y + j + 1 - wy); if (d < bd) { bd = d; best = [x + i, y + j]; } }
      if (best) [x, y] = best;
    }
    if (this.ghost && this.ghost.x === x && this.ghost.y === y && this.ghost.k === k && this.ghost.v === sim.version) return;
    this.ghost = { k, x, y, s };
    this.refreshGhost();
  }
  refreshGhost() {
    const g = this.ghost, sim = this.sim; if (!g) return;
    const def = BUILDINGS[g.k];
    g.r = this.curRecipe; g.v = sim.version;
    g.why = sim.check(g.k, g.x, g.y, g.k === B.gate ? -1 : g.r);
    if (!g.why && !roomLeft(sim)) g.why = 'The Cradle is full. Remove something first.';
    const h = this.app.hintFor?.(g.k);
    g.d = this.dir >= 0 ? this.dir : h && h.x === g.x && h.y === g.y && h.d >= 0 ? h.d : F.on.autoFace ? sim.autoFace(g.k, g.x, g.y, g.r) : 0;
    g.pylons = [];
    g.power = true;
    if (!g.why && (def.kw || def.gen) && g.k !== B.splitter) {
      g.power = def.gen ? this.genLinks(g) : sim.covered(g.x, g.y, g.s);
      if (!g.power && F.on.autoPylons && this.app.prefs.autoPylon) {
        g.pylons = def.gen ? this.genPath(g) : sim.pylonPath(g.x, g.y, g.s);
        if (g.pylons.length && !sim.affords(BUILDINGS[B.pylon].cost, g.pylons.length)) g.pylons = [];
      }
    }
    this.app.ui.ghostChanged();
  }
  genLinks(g) { const cx = g.x + g.s / 2, cy = g.y + g.s / 2; if (this.sim.dirty) this.sim.rebuild(); return this.sim.list.some(n => n.live && Math.hypot(n.x + n.s / 2 - cx, n.y + n.s / 2 - cy) <= R.linkTiles + (n.k === B.core ? 3 : 0)); }
  genPath(g) {
    const sim = this.sim, cx = g.x + g.s / 2, cy = g.y + g.s / 2;
    let src = null, sd = 1e9; for (const n of sim.nodes) { const d = Math.hypot(n.x - cx, n.y - cy); if (d < sd) { sd = d; src = n; } }
    if (!src) return [];
    const hops = Math.ceil(sd / 8), out = [];
    for (let i = 1; i < hops; i++) {
      const gx = Math.floor(src.x + ((cx - src.x) * i) / hops), gy = Math.floor(src.y + ((cy - src.y) * i) / hops);
      let spot = null;
      for (let r = 0; r < 3 && !spot; r++) for (let j = -r; j <= r && !spot; j++) for (let q = -r; q <= r; q++) {
        const x = gx + q, y = gy + j;
        if (sim.open(x, y) && !(x >= g.x && y >= g.y && x < g.x + g.s && y < g.y + g.s)) { spot = [x, y]; break; }
      }
      if (!spot) return []; out.push(spot);
    }
    return out;
  }

  build() {
    const g = this.ghost, sim = this.sim; if (!g) return false;
    this.refreshGhost();
    if (g.why) { this.app.refuse(g.why); return false; }
    // A hinted partner behind an extractor turns that extractor to face it.
    const h = this.app.hintFor?.(g.k);
    const res = sim.place(g.k, g.x, g.y, g.d, g.r);
    if (!res.ok) { this.app.refuse(res.why); return false; }
    const made = [res.b];
    if (h && h.turn && h.x === g.x && h.y === g.y && !h.turn.dead) sim.rotate(h.turn, h.d);
    for (const [x, y] of g.pylons) { const p = sim.place(B.pylon, x, y, 0); if (p.ok) made.push(p.b); }
    this.record({ t: 'put', made, under: res.under >= 0 ? { x: g.x, y: g.y, d: res.under, d2: -1 } : null });
    this.app.audio.cue('place', { big: 0.8 + g.s * 0.25, pan: this.pan(g.x) });
    this.app.buzz(12);
    if (g.pylons.length) this.app.ui.toast(`Extended the grid with ${g.pylons.length} pylon${g.pylons.length > 1 ? 's' : ''}`);
    const guided = h && h.x === g.x && h.y === g.y;
    this.app.acted();
    if (guided) { // walk the guided opening from one piece to the next
      const nx = this.app.hint;
      if (nx?.k !== undefined && nx.k !== g.k) { this.setTool(nx.k, nx.r); return true; }
      if (this.tool === g.k) { this.setTool('select'); return true; }
    }
    // Single placements on touch drop back to select unless it is a repeatable piece.
    if (this.app.touch && !this.cursor && ![B.pylon, B.solar, B.lab, B.splitter].includes(g.k)) this.setTool('select');
    else { if (this.app.touch && this.ghost) { this.ghost = { ...this.ghost, x: g.x + g.s }; } this.dir = this.app.touch ? -1 : this.dir; this.refreshGhost(); }
    return true;
  }
  pan(x) { return clamp(((x - this.view.cam.x) * this.view.ppu) / (this.view.w / 2), -1, 1) * 0.6; }

  rotate() {
    if (this.ghost) { this.dir = (this.ghost.d + 1) % 4; this.refreshGhost(); this.app.audio.cue('rotate'); return; }
    const b = this.sel || (this.hover && this.sim.at(this.hover[0], this.hover[1]));
    if (b && b.def.out) { this.record({ t: 'rot', b, d: b.d }); this.sim.rotate(b); this.app.audio.cue('rotate'); this.app.ui.inspect(true); return; }
    const belt = this.hover && this.sim.beltAt(this.hover[0], this.hover[1]);
    if (belt && belt.d2 < 0) { const r = this.sim.buildBelt([[belt.x, belt.y]], (belt.d + 1) % 4); if (r.ok) { this.record({ t: 'belt', undo: r.undo }); this.app.audio.cue('rotate'); } return; }
    if (this.path) { this.flip = !this.flip; this.repath(true); }
  }

  // ------------------------------------------------------------ removal & undo
  record(e) { this.undoStack.push(e); if (this.undoStack.length > F.undoDepth) this.undoStack.shift(); this.app.ui.undoChanged(); }
  removeAt(x, y, batch) {
    const sim = this.sim, b = sim.at(x, y);
    if (b?.k === B.core) { if (!batch) this.app.refuse('Vela would rather you kept the Core'); return false; }
    const r = sim.remove(x, y);
    if (!r.ok) return false;
    if (batch) batch.push(r.undo); else { this.record({ t: 'del', list: [r.undo] }); this.app.audio.cue('remove', { pan: this.pan(x) }); }
    if (this.sel?.dead) this.select(null);
    this.app.acted();
    return true;
  }
  undo() {
    const sim = this.sim, e = this.undoStack.pop();
    this.app.ui.undoChanged();
    if (!e) return this.app.refuse('Nothing to undo');
    const free = (fn) => { const f = sim.free; sim.free = true; try { return fn(); } finally { sim.free = f; } };
    if (e.t === 'put') { for (const b of e.made.slice().reverse()) if (!b.dead) sim.remove(b.x, b.y); if (e.under) sim.restoreBelt(e.under); }
    else if (e.t === 'belt') { for (const u of e.undo.slice().reverse()) sim.restoreBelt(u); if (e.turned && !e.turned.b.dead) sim.rotate(e.turned.b, e.turned.d); }
    else if (e.t === 'rot') { if (!e.b.dead) sim.rotate(e.b, e.d); }
    else if (e.t === 'del') {
      for (const u of e.list.slice().reverse()) {
        if (u.belt) sim.restoreBelt(u);
        else {
          const cost = BUILDINGS[u.k].cost;
          if (!sim.affords(cost)) { this.app.refuse('Cannot afford to rebuild that'); continue; }
          const r = free(() => sim.place(u.k, u.x, u.y, u.d, u.r));
          if (r.ok) sim.pay(cost);
        }
      }
    }
    if (this.sel?.dead) this.select(null);
    this.app.audio.cue('close');
    this.refreshGhost(); this.app.acted();
  }

  // ------------------------------------------------------------ belts
  // Work out a belt from cell a (or building A) to cell b.
  planPath(a, b, A) {
    const sim = this.sim;
    let target = sim.at(b[0], b[1]);
    if (A && target === A) return null;
    if (target && !(target.def.sink || target.inv || target.k === B.splitter)) target = null;
    const src = A || null;
    const finish = (cells, end, extra = {}) => { const plan = sim.planBelt(cells, end); return { cells, end, plan, ok: plan.ok, why: plan.why, ...extra }; };
    const sideOf = (m, c) => (c[0] >= m.x + m.s ? 0 : c[0] < m.x ? 2 : c[1] >= m.y + m.s ? 1 : 3);

    const hint = this.app.hint;
    if (src && target && hint?.cells && hint.from === src && (hint.to || sim.core) === target) {
      const plan = finish(hint.cells, hint.end, { src, target, auto: true, face: sideOf(src, hint.cells[0]) });
      if (plan.ok) return plan;
    }
    if (!src) {
      // manual: straight or L, falling back to a routed path around obstacles
      if (target) {
        const goals = this.entryGoals(target);
        const r = this.manualInto(a, goals);
        if (r) return finish(r.cells, r.end, { target });
        const rr = sim.open(a[0], a[1]) ? route(sim, [[a[0], a[1], -1]], goals, { limit: 5000 }) : this.routeOut(a, goals);
        return rr ? finish(rr.cells, rr.end, { target, auto: true }) : { cells: [a], ok: false, why: 'No clear path there', plan: { steps: [] } };
      }
      for (const flip of [!!this.flip, !this.flip]) {
        const cells = elbow(a, b, flip);
        if (cells.length === 1) return finish(cells, this.dir >= 0 ? this.dir : this.guessDir(a));
        const p = finish(cells, -1);
        if (p.ok) return p;
      }
      const tb = sim.beltAt(b[0], b[1]);
      let goals = new Map();
      if (tb) { for (let d = 0; d < 4; d++) { const x = b[0] - DX[d], y = b[1] - DY[d]; if (sim.open(x, y) && tb.d !== (d + 2) % 4) goals.set(y * N + x, d); } }
      else if (sim.open(b[0], b[1])) goals.set(b[1] * N + b[0], -1);
      const rr = goals.size && (sim.open(a[0], a[1]) ? route(sim, [[a[0], a[1], -1]], goals, { limit: 5000 }) : this.routeOut(a, goals));
      if (rr) return finish(rr.cells, rr.end, { auto: true });
      return finish(elbow(a, b, !!this.flip), -1);
    }
    // from a building
    if (src.k === B.core || !(src.def.out || src.k === B.splitter)) return null;
    // touching target: just face it
    if (target && src.def.out) for (let d = 0; d < 4; d++) if (edge(src.x, src.y, src.s, d).some(([x, y]) => sim.at(x, y) === target)) return { cells: [], ok: true, direct: d, src, target, plan: { steps: [] } };
    let goals;
    if (target) goals = this.entryGoals(target);
    else {
      goals = new Map();
      const tb = sim.beltAt(b[0], b[1]);
      if (tb) { for (let d = 0; d < 4; d++) { const x = b[0] - DX[d], y = b[1] - DY[d]; if (sim.open(x, y)) goals.set(y * N + x, d); } }
      else if (sim.open(b[0], b[1])) goals.set(b[1] * N + b[0], -1);
    }
    const item = sim.product(src);
    const avoid = c => { // prefer not to brush past machines that would eat the cargo or dump into it
      const x = c % N, y = (c / N) | 0; let k = 0;
      for (let d = 0; d < 4; d++) { const m = sim.at(x + DX[d], y + DY[d]); if (!m || m === src || m === target) continue; if (m.def.out && m.d === (d + 2) % 4) k += 15; else if (item >= 0 && m.inv && sim.accepts(m, item)) k += 6; }
      return k;
    };
    const hasOut = src.outlets.length > 0;
    // Keep the current facing unless the machine is unconnected and another side is clearly better.
    let r = route(sim, startsFrom(sim, src, [src.d]), goals, { avoid, limit: 5000 });
    if (!r || !hasOut || src.k === B.splitter) {
      const any = route(sim, startsFrom(sim, src), goals, { avoid, limit: 5000 });
      if (any && (!r || src.k === B.splitter || any.cost < r.cost - 3)) r = any;
    }
    if (!r) return { cells: [], ok: false, why: target || sim.open(b[0], b[1]) ? 'No clear path there' : 'Cannot end a belt there', plan: { steps: [] }, src, target };
    return finish(r.cells, r.end, { src, target, auto: true, face: src.def.out ? sideOf(src, r.cells[0]) : -1 });
  }
  routeOut(a, goals) {
    // starting on an existing belt: branch off it
    const sim = this.sim; if (!sim.beltAt(a[0], a[1])) return null;
    const r = route(sim, startsFrom(sim, { x: a[0], y: a[1], s: 1 }), goals, { limit: 4000 });
    return r && { cells: [a, ...r.cells], end: r.end };
  }
  entryGoals(target) {
    const sides = [0, 1, 2, 3].filter(d => !(target.def.out && d === target.d && target.outlets.length));
    return goalsInto(this.sim, target, sides);
  }
  manualInto(a, goals) {
    let best = null;
    for (const [c, end] of goals) {
      const g = [c % N, (c / N) | 0];
      for (const flip of [false, true]) {
        const cells = elbow(a, g, flip);
        if (best && cells.length >= best.cells.length) continue;
        if (cells.length > 1 && dirTo(cells[cells.length - 2], g) === (end + 2) % 4) continue;
        const p = this.sim.planBelt(cells, end);
        if (p.ok && !p.steps.some(s => s.op === 'turn')) best = { cells, end };
      }
    }
    return best;
  }
  guessDir(a) {
    for (let d = 0; d < 4; d++) if (this.sim.feeds(a[0] - DX[d], a[1] - DY[d], d) && this.sim.beltAt(a[0] - DX[d], a[1] - DY[d])) return d;
    for (let d = 0; d < 4; d++) { const m = this.sim.at(a[0] - DX[d], a[1] - DY[d]); if (m?.def.out && m.d === d) return d; }
    const ex = this.sim.beltAt(a[0], a[1]); return ex ? (ex.d + 1) % 4 : 0;
  }
  startPath(cell, src) { this.path = { a: cell, src: src || null, b: cell, res: null, n: 0 }; this.flip = false; }
  repath(force, cell = this.path?.b) {
    const p = this.path; if (!p || !cell) return;
    if (!force && p.res && cell[0] === p.b[0] && cell[1] === p.b[1]) return;
    p.b = cell;
    p.res = this.planPath(p.a, cell, p.src);
    const n = p.res?.cells.length || 0;
    if (n !== p.n && n > 0) { this.app.audio.cue('belt', { n: F.on.streaks ? (n - 1) % (F.streakMaxSteps + 1) : 0, pan: this.pan(cell[0]) }); p.n = n; }
  }
  commitPath() {
    const p = this.path, sim = this.sim; this.path = null;
    if (!p?.res) return false;
    const r = p.res;
    if (!r.ok) { this.app.refuse(r.why || 'Cannot lay a belt there'); return false; }
    if (r.direct !== undefined) {
      if (r.src.d !== r.direct) { this.record({ t: 'rot', b: r.src, d: r.src.d }); sim.rotate(r.src, r.direct); }
      this.app.audio.cue('beltdone'); this.app.acted(); return true;
    }
    if (!roomLeft(sim)) { this.app.refuse('The Cradle is full. Remove something first.'); return false; }
    const res = sim.buildBelt(r.cells, r.end);
    if (!res.ok) { this.app.refuse(res.why); return false; }
    if (!fits(sim)) { for (const u of res.undo.slice().reverse()) sim.restoreBelt(u); this.app.refuse('The Cradle is full. Remove something first.'); return false; }
    let turned = null;
    if (r.src && r.face >= 0 && r.src.d !== r.face) { turned = { b: r.src, d: r.src.d }; sim.rotate(r.src, r.face); }
    // Feeding a machine through its idle output side: swing its output out of the way.
    const t = r.target;
    if (t && t.def.out && !t.outlets.length) {
      const last = r.cells[r.cells.length - 1];
      if (edge(t.x, t.y, t.s, t.d).some(([x, y]) => x === last[0] && y === last[1])) sim.rotate(t, (t.d + 2) % 4);
    }
    if (res.undo.length || turned) this.record({ t: 'belt', undo: res.undo, turned });
    this.app.audio.cue('beltdone', { n: r.cells.length, pan: this.pan(p.b[0]) });
    this.app.buzz(10); this.app.acted();
    return true;
  }

  // ------------------------------------------------------------ selection
  select(b) {
    if (b !== this.sel && b) this.app.audio.cue('click');
    this.sel = b; this.app.ui.inspect(true);
  }
  tap(wx, wy) {
    const sim = this.sim, x = Math.floor(wx), y = Math.floor(wy);
    if (this.app.tapWorld?.(wx, wy)) return;
    if (this.tool === 'remove') { if (!this.removeAt(x, y) && inside(x, y) && !sim.at(x, y)) this.app.audio.cue('click', { vol: 0.5 }); return; }
    if (typeof this.tool === 'number') {
      if (this.app.touch && !this.cursor) {
        const g = this.ghost;
        if (g && wx >= g.x - 0.3 && wy >= g.y - 0.3 && wx < g.x + g.s + 0.3 && wy < g.y + g.s + 0.3) { this.build(); return; }
        this.moveGhost(wx, wy); this.app.audio.cue('click', { vol: 0.6 }); return;
      }
      this.moveGhost(wx, wy); this.build(); return;
    }
    if (this.tool === 'belt') {
      // two-tap belts: pick a start, then an end
      const b = sim.at(x, y);
      if (!this.beltFrom) {
        if (b && !(b.def.out || b.k === B.splitter)) return this.app.refuse('Start from a machine that produces something, or from open ground');
        if (!b && !sim.open(x, y) && !sim.beltAt(x, y)) return this.app.refuse('Cannot start a belt there');
        this.beltFrom = { a: [x, y], src: b }; this.startPath([x, y], b); this.app.audio.cue('select'); this.app.ui.toolChanged(); return;
      }
      if (!this.path) this.startPath(this.beltFrom.a, this.beltFrom.src);
      this.repath(true, [x, y]);
      this.commitPath(); this.beltFrom = null; this.path = null;
      if (this.sticky) this.setTool('select'); else this.app.ui.toolChanged();
      return;
    }
    const b = sim.at(x, y) || this.pickTall(wx, wy);
    if (b) return this.select(b === this.sel ? null : b);
    if (this.sel) return this.select(null);
    if (inside(x, y) && sim.map.ore[y * N + x] >= 0 && !sim.beltAt(x, y)) {
      const o = sim.map.ore[y * N + x];
      if (!sim.oreOpen(o)) return this.app.refuse(o === I.star ? 'A dormant star well. Something sleeps inside.' : `${ITEMS[o].name} needs research before it can be mined`);
      if (sim.handMine(x, y) >= 0) {
        const now = this.view.time; this.streak = now - this.streakAt < F.streakResetSec * 1.5 ? Math.min(8, this.streak + 1) : 0; this.streakAt = now;
        this.app.audio.cue('mine', { n: this.streak, pan: this.pan(x) });
      }
    }
  }
  pickTall(wx, wy) { // tall sprites overhang the tile behind them
    const b = this.sim.at(Math.floor(wx), Math.floor(wy + 0.7));
    return b && b.k !== B.splitter && b.k !== B.solar ? b : null;
  }
  connectFrom(b) { this.setTool('belt'); this.sticky = true; this.beltFrom = { a: [b.x, b.y], src: b }; this.startPath([b.x, b.y], b); this.app.ui.toolChanged(); }

  // ------------------------------------------------------------ camera
  get minZ() { return Math.max(F.zoomMin * 0.8, Math.min(this.view.w, this.view.h) / (F.tilePx * 62)); }
  zoomAt(f, sx = this.view.w / 2, sy = this.view.h / 2) {
    const v = this.view, g = v.goal, z = clamp(g.z * f, this.minZ, F.zoomMax);
    const k0 = F.tilePx * g.z, k1 = F.tilePx * z, ox = sx - v.w / 2, oy = sy - v.h / 2;
    g.x += ox / k0 - ox / k1; g.y += oy / k0 - oy / k1; g.z = z; this.clampCam();
  }
  clampCam() { const g = this.view.goal; g.x = clamp(g.x, 4, N - 4); g.y = clamp(g.y, 4, N - 2); }
  lookAt(x, y, z) { Object.assign(this.view.goal, { x, y }, z ? { z: clamp(z, this.minZ, F.zoomMax) } : {}); this.vel = [0, 0]; this.clampCam(); }
  panBy(dx, dy) { const v = this.view, k = v.ppu; v.goal.x -= dx / k; v.goal.y -= dy / k; this.clampCam(); v.cam.x = v.goal.x; v.cam.y = v.goal.y; }

  update(dt) {
    const v = this.view;
    let ax = 0, ay = 0;
    for (const a of this.keys) { if (a === 'left') ax--; if (a === 'right') ax++; if (a === 'up') ay--; if (a === 'down') ay++; }
    const sp = (F.keyPanPxPerSec * (this.keys.has('fast') ? 1.8 : 1)), m = Math.hypot(ax, ay) || 1, q = 1 - Math.exp(-F.keyPanAccelPerSec * (ax || ay ? 1 : 1.6) * dt);
    this.kv[0] += ((ax / m) * sp - this.kv[0]) * q; this.kv[1] += ((ay / m) * sp - this.kv[1]) * q;
    if (Math.abs(this.kv[0]) + Math.abs(this.kv[1]) > 5) { v.goal.x += (this.kv[0] * dt) / v.ppu; v.goal.y += (this.kv[1] * dt) / v.ppu; this.clampCam(); v.cam.x = v.goal.x; v.cam.y = v.goal.y; if (this.mouse && !this.cursor) this.hoverAt(...this.mouse); }
    if (!this.drag && (Math.abs(this.vel[0]) + Math.abs(this.vel[1]) > 10)) {
      this.panBy(this.vel[0] * dt, this.vel[1] * dt); const d = Math.exp(-F.glideDecayPerSec * dt); this.vel[0] *= d; this.vel[1] *= d;
    }
    // edge scroll while drawing a belt
    if (this.drag?.mode === 'path' && this.drag.moved) {
      const e = 36, [mx, my] = this.drag.at; let ex = mx < e ? 1 : mx > v.w - e ? -1 : 0, ey = my < e ? 1 : my > v.h - e ? -1 : 0;
      if (ex || ey) { this.panBy(ex * 500 * dt, ey * 500 * dt); this.hoverAt(mx, my); }
    }
    const kz = 1 - Math.exp(-F.zoomSmoothing * dt), kp = 1 - Math.exp(-F.panSmoothing * dt);
    v.cam.z = Math.abs(v.goal.z - v.cam.z) < 0.0005 ? v.goal.z : Math.exp(Math.log(v.cam.z) + (Math.log(v.goal.z) - Math.log(v.cam.z)) * kz);
    v.cam.x += (v.goal.x - v.cam.x) * kp; v.cam.y += (v.goal.y - v.cam.y) * kp;
  }

  hoverAt(sx, sy) {
    const [wx, wy] = this.view.toWorld(sx, sy), cell = [Math.floor(wx), Math.floor(wy)];
    this.hover = cell; this.view.look = [wx, wy];
    if (typeof this.tool === 'number' && (!this.app.touch || this.drag?.mode === 'ghost')) this.moveGhost(wx, wy);
    if (this.path && (this.drag?.mode === 'path' || (this.beltFrom && !this.app.touch))) this.repath(false, cell);
  }

  // ------------------------------------------------------------ pointer
  bind(cv) {
    const on = (t, f, o) => cv.addEventListener(t, f, o);
    on('pointerdown', e => this.down(e));
    on('pointermove', e => this.move(e));
    on('pointerup', e => this.up(e));
    on('pointercancel', e => this.cancel(e));
    on('lostpointercapture', e => { if (this.ptrs.has(e.pointerId)) this.cancel(e); });
    on('pointerleave', e => { if (e.pointerType === 'mouse' && !this.drag) { this.hover = null; this.mouse = null; if (!this.cursor) this.ghost = null; this.view.look = null; } });
    on('wheel', e => {
      e.preventDefault();
      if (!this.app.canControl()) return;
      if (this.app.mode === 'galaxy') return;
      const dy = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
      this.zoomAt(F.wheelZoomStep ** (-clamp(dy, -240, 240) * (e.ctrlKey ? 4 : 1)), e.clientX, e.clientY);
    }, { passive: false });
    on('contextmenu', e => e.preventDefault());
  }
  down(e) {
    if (!this.app.canControl()) return;
    this.app.setTouch(e.pointerType !== 'mouse');
    try { this.view.cv.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    this.cursor = null;
    const sx = e.clientX, sy = e.clientY;
    this.ptrs.set(e.pointerId, { x: sx, y: sy });
    this.vel = [0, 0];
    if (this.ptrs.size === 2) { // second finger: abandon the stroke and pinch
      if (this.drag?.batch?.length) this.record({ t: 'del', list: this.drag.batch });
      if (!this.beltFrom) this.path = null;
      this.drag = null; this.pinch = this.pinchState(); return;
    }
    if (this.ptrs.size > 2) return;
    const [wx, wy] = this.view.toWorld(sx, sy), cell = [Math.floor(wx), Math.floor(wy)];
    const d = this.drag = { id: e.pointerId, x0: sx, y0: sy, at: [sx, sy], t0: performance.now(), moved: false, mode: 'tap', btn: e.button, cell, trail: [[sx, sy, performance.now()]] };
    if (this.app.mode === 'galaxy') return;
    if (e.button === 1 || e.button === 2) { d.mode = 'pan'; return; }
    const touch = this.app.touch, sim = this.sim, b = sim.at(cell[0], cell[1]);
    if (this.tool === 'belt') {
      if (this.beltFrom) { d.mode = 'tap'; return; }
      d.mode = 'path';
      const src = b && (b.def.out || b.k === B.splitter) ? b : null;
      if (b && !src) { d.mode = 'pan'; d.refuse = 'Belts start on open ground or at a producing machine'; return; }
      d.src = src;
    } else if (this.tool === 'remove') { d.mode = 'erase'; d.batch = []; }
    else if (typeof this.tool === 'number') {
      if (touch) { const g = this.ghost; d.mode = g && Math.abs(wx - g.x - g.s / 2) < g.s / 2 + 0.8 && Math.abs(wy - g.y - g.s / 2) < g.s / 2 + 0.8 ? 'ghost' : 'pan'; d.off = g ? [g.x + g.s / 2 - wx, g.y + g.s / 2 - wy] : [0, 0]; }
      else { this.mouse = [sx, sy]; this.moveGhost(wx, wy); d.mode = [B.solar, B.pylon, B.lab].includes(this.tool) ? 'paint' : 'tap'; }
    } else {
      d.mode = 'pan';
      if (!touch && b && (b.def.out || b.k === B.splitter) && !e.shiftKey) { d.mode = 'path'; d.src = b; }
    }
  }
  pinchState() { const [a, b] = [...this.ptrs.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  move(e) {
    const sx = e.clientX, sy = e.clientY, p = this.ptrs.get(e.pointerId);
    if (e.pointerType === 'mouse') { this.mouse = [sx, sy]; if (this.app.touch && !p && (e.movementX || e.movementY)) this.app.setTouch(false); }
    if (!this.app.canControl()) return;
    if (this.app.mode === 'galaxy') { if (!p) this.app.gview.hover = this.app.gview.pick(sx, sy); if (p) { p.x = sx; p.y = sy; if (this.drag && Math.hypot(sx - this.drag.x0, sy - this.drag.y0) > 14) this.drag.moved = true; } return; }
    if (!p) { if (e.pointerType === 'mouse') { this.cursor = null; this.hoverAt(sx, sy); } return; }
    p.x = sx; p.y = sy;
    if (this.pinch && this.ptrs.size >= 2) {
      const n = this.pinchState(), v = this.view;
      v.goal.z = v.cam.z; v.goal.x = v.cam.x; v.goal.y = v.cam.y;
      this.zoomAt(n.d / this.pinch.d, n.x, n.y); v.cam.z = v.goal.z; v.cam.x = v.goal.x; v.cam.y = v.goal.y;
      this.panBy(n.x - this.pinch.x, n.y - this.pinch.y); this.pinch = n; return;
    }
    const d = this.drag; if (!d || d.id !== e.pointerId) return;
    const lim = this.app.touch ? F.touchDragStartPx : F.dragStartPx;
    if (!d.moved && Math.hypot(sx - d.x0, sy - d.y0) < lim) return;
    const first = !d.moved; d.moved = true;
    const [wx, wy] = this.view.toWorld(sx, sy), cell = [Math.floor(wx), Math.floor(wy)];
    if (d.mode === 'pan') {
      this.panBy(sx - d.at[0], sy - d.at[1]);
      const now = performance.now(); d.trail.push([sx, sy, now]); while (d.trail.length > 2 && now - d.trail[0][2] > 90) d.trail.shift();
    } else if (d.mode === 'path') {
      if (first) this.startPath(d.cell, d.src);
      this.hover = cell; this.repath(false, cell);
    } else if (d.mode === 'ghost') this.moveGhost(wx + d.off[0], wy + d.off[1]);
    else if (d.mode === 'erase') {
      // walk every cell crossed so fast swipes leave no gaps
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(cell[0] - d.cell[0]), Math.abs(cell[1] - d.cell[1]))));
      for (let i = 0; i <= steps; i++) {
        const x = Math.round(d.cell[0] + ((cell[0] - d.cell[0]) * i) / steps), y = Math.round(d.cell[1] + ((cell[1] - d.cell[1]) * i) / steps);
        if (i === 0 && first) d.kind = this.sim.at(x, y) ? 'b' : this.sim.beltAt(x, y) ? 'l' : null;
        const isB = !!this.sim.at(x, y), isL = !!this.sim.beltAt(x, y);
        if (!d.kind && (isB || isL)) d.kind = isB ? 'b' : 'l';
        if ((d.kind === 'b' ? isB : isL) && this.removeAt(x, y, d.batch)) this.app.audio.cue('remove', { vol: 0.5 });
      }
      d.cell = cell; this.hover = cell;
    } else if (d.mode === 'paint') {
      if (first && !this.build()) { d.mode = 'none'; return; }
      this.moveGhost(wx, wy);
      if (this.ghost && !this.ghost.why && (this.tool !== B.pylon || !this.sim.list.some(b => b.k === B.pylon && Math.hypot(b.x - this.ghost.x, b.y - this.ghost.y) < 6))) this.build();
    } else if (d.mode === 'tap' && typeof this.tool === 'number') this.moveGhost(wx, wy);
    d.at = [sx, sy];
  }
  up(e) {
    if (!this.ptrs.delete(e.pointerId)) return;
    if (this.pinch) { if (this.ptrs.size < 2) this.pinch = null; this.drag = null; return; }
    const d = this.drag; if (!d || d.id !== e.pointerId) return;
    this.drag = null;
    if (!this.app.canControl()) { this.path = null; return; }
    const sx = e.clientX, sy = e.clientY;
    if (this.app.mode === 'galaxy') { if (!d.moved) this.app.pickSystem(this.app.gview.pick(sx, sy, this.app.touch ? 44 : 34)); return; }
    const [wx, wy] = this.view.toWorld(sx, sy);
    if (d.btn === 2) { if (!d.moved) this.back(); return; }
    if (d.btn === 1) return;
    if (d.batch?.length) this.record({ t: 'del', list: d.batch });
    if (!d.moved) { if (d.refuse) return this.app.refuse(d.refuse); this.tap(wx, wy); return; }
    if (d.mode === 'path') this.commitPath();
    else if (d.mode === 'tap' && typeof this.tool === 'number') this.build();
    else if (d.mode === 'pan' && F.on.glide && this.view.motion) {
      const a = d.trail[0], now = performance.now(), dt = (now - a[2]) / 1000;
      if (dt > 0.01 && now - d.trail[d.trail.length - 1][2] < 60) this.vel = [clamp((sx - a[0]) / dt, -F.glideMaxPxPerSec, F.glideMaxPxPerSec), clamp((sy - a[1]) / dt, -F.glideMaxPxPerSec, F.glideMaxPxPerSec)];
    }
  }
  cancel(e) {
    this.ptrs.delete(e.pointerId);
    if (this.drag?.batch?.length) this.record({ t: 'del', list: this.drag.batch });
    if (this.drag && !this.beltFrom) this.path = null;
    this.drag = null; if (this.ptrs.size < 2) this.pinch = null;
  }
  // Step out one level. Returns false when there was nothing to leave.
  back() {
    if (this.drag?.mode === 'path' && this.path) { this.path = null; this.drag = null; return true; }
    if (this.beltFrom) { this.beltFrom = null; this.path = null; if (this.sticky) this.setTool('select'); else this.app.ui.toolChanged(); return true; }
    if (this.tool !== 'select') { this.setTool('select'); return true; }
    if (this.sel) { this.select(null); return true; }
    if (this.cursor) { this.cursor = null; return true; }
    return false;
  }

  // ------------------------------------------------------------ keyboard cursor
  nudge(dx, dy) {
    const v = this.view;
    if (!this.cursor) { const g = this.ghost; this.cursor = g ? [g.x + g.s / 2, g.y + g.s / 2] : [Math.floor(v.cam.x) + 0.5, Math.floor(v.cam.y) + 0.5]; }
    else { this.cursor[0] = clamp(this.cursor[0] + dx, 0.5, N - 0.5); this.cursor[1] = clamp(this.cursor[1] + dy, 0.5, N - 0.5); }
    const [x, y] = this.cursor; this.hover = [Math.floor(x), Math.floor(y)]; this.mouse = null;
    if (typeof this.tool === 'number') this.moveGhost(x, y);
    if (this.beltFrom) { if (!this.path) this.startPath(this.beltFrom.a, this.beltFrom.src); this.repath(false, this.hover); }
    const [sx, sy] = v.toScreen(x, y), m = 140;
    if (sx < m || sy < m || sx > v.w - m || sy > v.h - m) this.lookAt(x, y);
  }
  press() { if (!this.cursor) return this.nudge(0, 0); this.tap(this.cursor[0] + 0.01, this.cursor[1] + 0.01); if (typeof this.tool === 'number') this.refreshGhost(); }
  pipette() {
    const b = this.sel || (this.hover && this.sim.at(...this.hover));
    if (b && b.k !== B.core) { this.setTool(b.k, b.def.pick || b.k === B.gate ? b.r : undefined); }
    else if (this.hover && this.sim.beltAt(...this.hover)) this.setTool('belt');
  }
}
