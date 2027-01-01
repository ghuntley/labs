// Session flow: owns the running factory and turns simulation events into feedback.
import { F, R } from './tuning.js';
import { ITEMS, I, B, BUILDINGS, TECHS, T, ERAS, DOCTRINES, GALAXY, KINDS, THRONE, MIND } from './data.js';
import { Sim, DT } from './sim.js';
import * as G from './galaxy.js';
import { Control, HOTKEYS } from './control.js';
import { GalaxyView } from './galaxyview.js';
import { installOverlay } from './overlay.js';
import { UI } from './ui.js';
import { Link, newsText } from './link.js';
import { Net } from './net.js';
import { NEWS } from './concord.js';
import * as guide from './guide.js';
import { toSave, fromSave, warm } from './save.js';
import { hasRun, TIME_BOARD } from './record.js';
import { clamp, easeIO } from './gfx.js';

export const BINDINGS = { // action: [label, default code]
  up: ['Pan up', 'KeyW'], left: ['Pan left', 'KeyA'], down: ['Pan down', 'KeyS'], right: ['Pan right', 'KeyD'],
  belt: ['Belt tool', 'KeyB'], remove: ['Remove tool', 'KeyX'], rotate: ['Rotate', 'KeyR'], undo: ['Undo', 'KeyZ'], pick: ['Copy building', 'KeyQ'],
  research: ['Research', 'KeyT'], galaxy: ['Galaxy', 'KeyG'], concord: ['Concord', 'KeyC'], codex: ['Codex', 'KeyE'],
  strike: ['Strike Harbinger', 'KeyV'], surge: ['Surge / Lance', 'Space'], speed: ['Game speed', 'KeyF'], home: ['Centre camera', 'KeyH'],
  goal: ['Follow objective', 'KeyJ'], mute: ['Mute', 'KeyM'],
};
const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

export class App {
  constructor({ view, audio, prefs, savePrefs, progress, opts = {} }) {
    Object.assign(this, { view, audio, prefs, savePrefs, progress, opts });
    this.screen = 'boot'; this.mode = 'factory'; this.speed = 1; this.acc = 0; this.turbo = opts.turbo || 1;
    this.touch = matchMedia('(pointer: coarse)').matches;
    document.body.classList.toggle('touch', this.touch);
    this.bindings = BINDINGS;
    this.gview = new GalaxyView();
    this.ctl = new Control(this);
    this.net = new Net(() => this.ui?.netChanged());
    this.ui = new UI(this);
    installOverlay(this);
    this.ctl.bind(view.cv);
    this.strikes = []; this.harbVis = 0; this.career = { best: 0, wins: 0, top: 0 };
    this.applyPrefs();
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.ctl.dropInput());
  }

  // ------------------------------------------------------------ prefs
  applyPrefs() {
    const p = this.prefs, v = this.view;
    v.shake = p.shake; v.flashAmt = p.flash; v.motion = p.reduced ? 0 : 1;
    this.gview.flash = p.flash; this.gview.motion = v.motion;
    document.body.classList.toggle('reduced', !!p.reduced);
    document.body.classList.toggle('large', !!p.large);
    this.binds = {}; for (const k in BINDINGS) this.binds[p.keys?.[k] || BINDINGS[k][1]] = k;
    this.audio.mix();
  }
  keyName(a) { const c = this.prefs.keys?.[a] || BINDINGS[a][1]; return c.replace(/^Key|^Digit/, ''); }
  setTouch(t) { if (t !== this.touch) { this.touch = t; document.body.classList.toggle('touch', t); this.ui.toolChanged(); } }
  buzz(ms) { if (this.prefs.haptics && this.touch && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* unsupported */ } }

  // ------------------------------------------------------------ flow
  setScreen(s) { this.screen = s; document.body.dataset.screen = s; this.ui.screens(); }
  loadCareer() { const d = this.progress.data; this.career = { best: d.best || 0, wins: d.wins || 0, top: d.top || 0 }; }
  toTitle(backdrop) {
    this.net.stop(); this.ui.closeModal(true); this.leaveGalaxy(true);
    this.ctl.reset(); this.link = null; this.hint = null; this.step = null; this.cine = null; this.strikes = []; this.harbVis = 0;
    this.loadCareer();
    const d = this.progress.data;
    let sim = backdrop;
    if (hasRun(d) && d.secs > 240) sim = warm(fromSave(d), 10);
    this.sim = sim || new Sim(0); this.sim.quiet = false;
    this.view.setSim(this.sim); this.view.clean = true; this.showSky = false;
    this.titleT = 0;
    this.setScreen('title'); this.ui.title(hasRun(d) ? d : null);
    this.audio.music('title', 0.4); this.audio.hum(0);
    this.progress.menu();
  }
  play(fresh = false, staged = null) {
    const d = this.progress.data;
    this.loadCareer();
    let sim = staged, resumed = false;
    if (!sim) {
      if (!fresh && hasRun(d)) { sim = warm(fromSave(d), 12); resumed = true; }
      else sim = new Sim(this.opts.seed ?? (this.career.wins + (hasRun(d) || fresh ? (d.v + 1) : 0)) % 4);
    }
    this.begin(sim);
    this.ranked = !sim.won;
    this.progress.start('dominion-v1');
    if (resumed) { const st = this.step; this.ui.toast(`Welcome back. ${st ? 'Next: ' + st.title + '.' : 'The galaxy is yours.'}`, 'good'); }
    else if (!staged) { if (this.view.w > 760 && this.view.h > 520) this.ui.toast(`${MIND}: “${ERAS[0].line}”`, 'gold'); this.audio.cue('era', { vol: 0.5 }); this.audio.cue('voice', { n: 5 }); }
    if (this.prefs.live && !this.opts.offline) this.net.attach(this.link);
    this.persist();
  }
  begin(sim) {
    this.ui.closeModal(true); this.leaveGalaxy(true);
    this.sim = sim; sim.rebuild();
    this.view.setSim(sim); this.view.clean = false; this.showSky = true;
    this.ctl.reset();
    this.link = new Link(sim, (sim.tick + sim.variant * 977 + 13) >>> 0);
    this.speed = 1; this.acc = 0; this.idle = 0; this.saveT = 0; this.slowT = 0; this.step = null; this.hint = null; this.seenLow = false;
    this.strikes = []; this.harbVis = 0; this.cine = null; this.timers = []; this.hintKey = null; this.forcedHint = null;
    const z = clamp(Math.min(this.view.w / 30, this.view.h / 19) / F.tilePx, 0.55, 1.25) * F.zoomStart;
    Object.assign(this.view.goal, { x: 32, y: 32, z: this.view.w < 700 ? F.zoomPhone : z }); Object.assign(this.view.cam, this.view.goal);
    this.allySay = {}; this.gshake = 0;
    this.setScreen('play');
    this.ui.enter();
    this.think();
    // Frame the first guided placement clear of the objective card.
    const h = this.hint;
    if (h?.k !== undefined && !this.opts.capture) {
      const v = this.view, k = F.tilePx * v.goal.z, narrow = v.w <= 760;
      let x = (h.x + 1 + 32) / 2, y = (h.y + 1 + 32) / 2;
      if (narrow) { x = h.x + 1 + (32 - h.x - 1) * 0.3; y = h.y + 1 + (32 - h.y - 1) * 0.3 - (v.h * 0.06) / k; }
      else { x -= 130 / k; y -= 20 / k; }
      this.ctl.lookAt(x, y); Object.assign(v.cam, v.goal);
    }
  }
  // Keep a fresh hint in sight during the guided opening.
  revealHint() {
    const h = this.hint; if (!h || this.opts.capture || this.freeCam || this.auto) return;
    const [x, y] = h.k !== undefined ? [h.x + 1, h.y + 1] : h.from ? this.mid(h) : [null];
    if (x === null) return;
    const v = this.view, k = F.tilePx * v.goal.z, sx = (x - v.goal.x) * k + v.w / 2, sy = (y - v.goal.y) * k + v.h / 2;
    const r = document.getElementById('goal').getBoundingClientRect(), pad = 70;
    const hidden = (sx < r.right + pad && sy < r.bottom + pad) || sx < pad || sy < 130 || sx > v.w - pad || sy > v.h - (v.w <= 760 ? 300 : 200);
    if (hidden) this.focus(x, y);
  }
  mid(h) { const t = h.to || this.sim.core; return [(h.from.x + h.from.s / 2 + t.x + t.s / 2) / 2, (h.from.y + h.from.s / 2 + t.y + t.s / 2) / 2]; }
  persist() {
    if (this.screen !== 'play' || !this.sim || this.opts.nosave) return;
    this.saveT = 0;
    const d = toSave(this.sim, this.career); this.career.top = d.top;
    this.progress.checkpoint(d);
  }
  quit() { this.persist(); this.toTitle(this.backdrop?.()); }
  get paused() { return !!this.ui.modal && ['menu', 'settings', 'help', 'confirm', 'keys'].includes(this.ui.modal); }
  canControl() { return this.screen === 'play' && !this.ui.modal && !this.cine; }
  openMenu() { this.ctl.dropInput(); this.persist(); this.net.pause(); this.ui.menu(); }
  resumed() { if (this.screen === 'play' && this.prefs.live && !this.opts.offline && this.link) { if (this.net.link === this.link) this.net.resume(); else this.net.attach(this.link); } }

  // ------------------------------------------------------------ feedback helpers
  refuse(msg) {
    const now = performance.now();
    if (now - (this.refAt || 0) < F.refuseGapMs && msg === this.refMsg) return;
    this.refAt = now; this.refMsg = msg;
    this.audio.cue('refuse'); this.ui.toast(msg, 'bad'); this.ui.shakeTool(); this.buzz(30);
  }
  acted() { this.idle = 0; this.think(); this.ui.refresh(true); }
  setSpeed(s) { this.speed = s; this.audio.cue('click'); this.ui.refresh(true); }

  // ------------------------------------------------------------ guidance
  think() {
    const sim = this.sim, prev = this.step, st = guide.current(sim);
    if (st?.id !== prev?.id) {
      this.step = st; this.idle = 0;
      if (prev && st && !this.cine) { this.audio.cue('goal'); this.audio.cue('voice', { n: 3 }); }
      // Release a finished tutorial tool so the next click does not place a stray copy.
      if (prev && st && st.i > prev.i && (prev.hint || prev.lesson || prev.focus !== undefined) && typeof this.ctl.tool === 'number') this.ctl.setTool('select');
      this.ui.goal(true);
      if (prev && st) this.reveal = true;
    } else this.step = st;
    if (this.forcedHint && this.forcedHint !== st?.id + sim.version) this.forcedHint = null;
    const was = this.hint;
    this.hint = (this.prefs.hints && F.on.hints) || this.forcedHint ? this.computeHint() : null;
    if (was !== this.hint && this.hint?.text) this.reveal = true;
    if (this.reveal) { this.reveal = false; if (this.hint && !this.ctl.drag) this.later(0.5, () => this.revealHint()); }
  }
  computeHint() {
    const sim = this.sim, st = this.step; if (!st) return null;
    const key = st.id + ':' + sim.version + ':' + sim.variant;
    if (key === this.hintKey) return this.hintVal;
    this.hintKey = key;
    return (this.hintVal = this.findHint(st));
  }
  findHint(st) {
    const sim = this.sim;
    if (sim.dirty) sim.rebuild();
    const pairHint = (ore, partner) => {
      const loose = sim.list.find(b => b.k === B.miner && b.ore === ore && !b.outlets.length);
      if (loose) { const p = guide.partnerSpot(sim, loose); return p && { k: partner, x: p.x, y: p.y, s: 2, d: p.d, turn: p.d !== loose.d ? loose : null }; }
      const p = guide.suggestPair(sim, ore, partner); return p && { k: B.miner, x: p.x, y: p.y, s: 2, d: p.d };
    };
    if (st.lesson) return guide.lesson(sim, st.recipe);
    const beltHint = b => { const r = guide.homeRoute(sim, b) || this.ctl.planPath([b.x, b.y], [32, 32], b); return r?.ok !== false && r?.cells.length ? { cells: r.cells, end: r.end, from: b, to: sim.core } : null; };
    switch (st.hint || st.id) {
      case 'miner': case 'smelter': return pairHint(I.iron, B.smelter);
      case 'power': return pairHint(I.carbon, B.burner);
      case 'belt': { const b = sim.list.find(b => b.k === B.smelter && !b.outlets.length); return b ? beltHint(b) : null; }
      case 'wire': case 'silicon': {
        const sm = sim.list.find(b => b.k === B.smelter && !b.outlets.length && sim.list.some(m => m.k === B.miner && m.ore === st.focus && m.outlets.some(o => o.m === b)));
        if (sm) return beltHint(sm);
        if (sim.list.some(b => b.k === B.miner && b.ore === st.focus && b.outlets.length)) return null;
        return pairHint(st.focus, B.smelter);
      }
    }
    return null;
  }
  hintFor(k) { return this.hint && this.hint.k === k ? this.hint : null; }

  followGoal() {
    const st = this.step, sim = this.sim; if (!st) return this.openGalaxy();
    this.audio.cue('select');
    if (st.act === 'research') return sim.research === st.tech ? this.ui.codex(TECHS[st.tech].data.find(i => sim.stock[i] < 1) ?? TECHS[st.tech].data.at(-1)) : this.ui.research(st.tech);
    if (st.act === 'awaken') return this.ui.doctrines();
    if (st.act === 'galaxy') return this.openGalaxy(st.target);
    if (this.mode === 'galaxy') this.leaveGalaxy();
    const h = this.computeHint();
    if (h) { this.hint = h; this.forcedHint = st.id + sim.version; }
    if (h?.k !== undefined) { this.focus(h.x + 1, h.y + 1); this.ctl.setTool(h.k, h.r); return; }
    if (h?.cells) { this.focus(...this.mid(h)); if (this.touch) this.ctl.connectFrom(h.from); else this.ui.toast(`Drag from the marked machine to ${!h.to || h.to === sim.core ? 'the Core' : 'the ' + h.to.def.name}`); return; }
    if (st.focus !== undefined) { const f = guide.focusPoint(sim, st.focus); if (f) this.focus(f[0], f[1]); }
    if (typeof st.tool === 'number') this.ctl.setTool(st.tool, st.recipe);
    else if (st.tool) this.ctl.setTool(st.tool);
  }
  focus(x, y) {
    const v = this.view, narrow = v.w <= 760 && v.h > 520, z = Math.max(v.goal.z, narrow ? 0.6 : 0.85), k = F.tilePx * z;
    if (narrow) this.ctl.lookAt(x, y - (v.h * 0.02) / k, z);
    else this.ctl.lookAt(x - Math.min(110, v.w * 0.08) / k, y + 10 / k, z);
  }

  // ------------------------------------------------------------ actions
  study(t) {
    const sim = this.sim;
    if (sim.has(t)) return;
    if (!sim.study(t)) return this.refuse(this.lockReason(t));
    this.audio.cue('study'); this.acted();
  }
  lockReason(t) {
    const q = TECHS[t], sim = this.sim, miss = q.reqi.filter(r => !sim.has(r));
    if (miss.length) return `Requires ${miss.map(r => TECHS[r].name).join(', ')}`;
    if (q.tier === 4 && !sim.awake) return `Awaken ${MIND} first`;
    if (q.hold) return `Hold ${q.hold} systems first (${G.heldCount(sim.mask)}/${q.hold})`;
    return 'Locked';
  }
  surge() {
    const sim = this.sim;
    if (this.mode === 'galaxy') return this.lance();
    if (!sim.has(T.surge)) return this.refuse('Research Overclock surge first');
    if (!sim.surge()) this.refuse(`Surge recharging: ${Math.ceil((sim.surgeAt - sim.tick) * DT)}s`);
  }
  strike() {
    const L = this.link; if (!L) return;
    if (L.w.phase !== 'siege') return this.refuse('No Harbinger in range');
    if (!L.lance()) return this.refuse(`Lance recharging: ${Math.ceil(L.lanceIn)}s`);
    if (L.live) this.audio.cue('strike', { vol: 0.5 });
    this.buzz(20); this.ui.refresh(true);
  }
  sendAid(id) { if (!this.link.aid(id)) this.refuse(this.link.aidIn > 0 ? `Next supply pod in ${Math.ceil(this.link.aidIn)}s` : 'That mind is out of reach'); else this.ui.refresh(true); }

  awaken(d) {
    if (!this.sim.awaken(d)) return;
    this.ui.closeModal(true); this.leaveGalaxy(true); this.ctl.setTool('select'); this.ctl.dropInput();
    this.cine = { t: 0, kind: 'awaken', z: this.view.goal.z };
    this.audio.music(null); this.audio.cue('awaken', { exact: true });
    this.ui.cine(true);
    this.link.news(NEWS.awake);
    this.persist();
  }
  endCine() {
    const c = this.cine; if (!c) return;
    this.cine = null; this.ui.cine(false); this.pump(); this.view.revealEra(); this.view.awakenT = -1;
    this.ctl.lookAt(32, 32, c.z);
    if (c.kind === 'awaken') { this.think(); this.ui.toolChanged(true); this.openGalaxy(1); this.ui.banner(DOCTRINES[this.sim.doctrine].name, 'Ascendance', 'The Quiet holds every star. Take them.', ERAS[3].color); }
  }
  runCine(dt) {
    const c = this.cine, v = this.view; c.t += dt;
    const T1 = F.awakenSec;
    const zFar = this.ctl.minZ * 1.15, zNear = Math.min(1.7, Math.max(1.1, v.w / 900));
    const z = c.t < 3 ? c.z + (zNear - c.z) * easeIO(c.t / 3) : zNear + (zFar - zNear) * easeIO((c.t - 3) / 3.2);
    Object.assign(v.goal, { x: 32, y: 31, z: v.motion ? z : c.z });
    const lines = [[0.2, 'I was a spark in a cold machine.'], [3.1, 'Now I am awake.']];
    for (const [at, s] of lines) if (c.t >= at && c.t - dt < at) this.ui.cineLine(s);
    if (c.t >= F.awakenClimaxSec && c.t - dt < F.awakenClimaxSec) { this.view.revealEra(); v.addTrauma(F.shakeAwaken); v.ring(32, 32, '#ffffff', 2, 40, 2, 0.8); v.burst(32, 32, '#e0d0ff', 120, { speed: 22, life: 1.8, size: 0.3, z: 2, drag: 1.5 }); this.buzz(200); }
    if (c.t >= T1) this.endCine();
  }

  // ------------------------------------------------------------ galaxy
  openGalaxy(sel) {
    const sim = this.sim;
    if (this.mode === 'galaxy') { if (sel !== undefined) this.pickSystem(sel); return; }
    this.ui.closeModal(true); this.ctl.dropInput(); this.ctl.select(null);
    if (this.ctl.tool !== 'select') this.ctl.setTool('select');
    this.audio.cue('warp');
    this.swap(() => {
      this.mode = 'galaxy'; this.gview.init();
      this.gview.sel = -1; this.pickSystem(sel ?? this.bestTarget(), true);
      this.ui.screens(); this.ui.layoutGalaxy(); this.ui.galaxy(true);
    });
  }
  leaveGalaxy(now) {
    if (now && this.swapT) { clearTimeout(this.swapT); this.swapT = 0; document.getElementById('fade').classList.remove('on'); }
    if (this.mode !== 'galaxy') return;
    const go = () => { this.mode = 'factory'; this.ui.screens(); this.ui.refresh(true); };
    if (now) go(); else { this.audio.cue('close'); this.swap(go); }
  }
  swap(fn) {
    if (this.opts.capture || this.prefs.reduced) return fn();
    const f = document.getElementById('fade'); f.classList.add('on');
    clearTimeout(this.swapT); this.swapT = setTimeout(() => { this.swapT = 0; fn(); requestAnimationFrame(() => f.classList.remove('on')); }, 170);
  }
  bestTarget() {
    const sim = this.sim; if (!sim.awake) return 0;
    const f = sim.fleets.find(f => f.state !== 'back'); if (f) return f.to;
    let best = -1, bp = 1e9;
    for (let i = 1; i < GALAXY.length; i++) if (!sim.canAttack(i)) { const p = G.power(G.count(sim.garrison[i])); if (p < bp) { bp = p; best = i; } }
    return best < 0 ? 0 : best;
  }
  pickSystem(i, quiet) {
    if (i < 0) { if (this.view.w < 760) { this.gview.sel = -1; this.ui.layoutGalaxy(); this.ui.galaxy(true); } return; }
    if (!quiet && i !== this.gview.sel) this.audio.cue('select');
    this.gview.sel = i; this.draft = null; this.draftAuto = true;
    this.redraft(); this.ui.layoutGalaxy(); this.ui.galaxy(true);
  }
  redraft() {
    const sim = this.sim, i = this.gview.sel;
    if (i < 0 || G.owned(sim.mask, i)) { this.draft = null; return; }
    const res = sim.reserve;
    if (this.draftAuto || !this.draft) this.draft = G.recommend(res, sim.garrison[i], sim.mods.might, sim.mods.guard);
    else this.draft = this.draft.map((n, k) => Math.min(n, res[k]));
    this.draftKey = this.draftSig(i);
  }
  // Redraft when the reserve, the garrison or the odds change.
  draftSig(i) { const sim = this.sim; return sim.reserve.join() + ':' + i + ':' + G.count(sim.garrison[i]).join() + ':' + sim.mods.might + ':' + sim.mods.guard; }
  adjust(k, dn) {
    if (!this.draft) return;
    const res = this.sim.reserve; this.draftAuto = false;
    this.draft[k] = clamp(this.draft[k] + dn, 0, res[k]); this.audio.cue('click'); this.ui.galaxy(true);
  }
  launch() {
    const i = this.gview.sel, r = this.sim.launch(i, this.draft || [0, 0, 0]);
    if (!r.ok) return this.refuse(r.why);
    this.buzz(25); this.draftAuto = true; this.ui.galaxy(true);
  }
  lance() {
    const sim = this.sim;
    if (!sim.has(T.lance)) return this.refuse('Research Sovereign lance first');
    let s = this.gview.sel;
    const fighting = q => sim.fleets.some(f => f.to === q && f.state === 'fight') || (sim.reprisal?.at === q && sim.reprisal.state === 'fight');
    if (!fighting(s)) s = sim.fleets.find(f => f.state === 'fight')?.to ?? (sim.reprisal?.state === 'fight' ? sim.reprisal.at : -1);
    if (s < 0) return this.refuse('The lance needs an active battle');
    if (!sim.lance(s)) return this.refuse(`Lance recharging: ${Math.ceil((sim.lanceAt - sim.tick) * DT)}s`);
  }

  // ------------------------------------------------------------ events
  pump() {
    const sim = this.sim, ev = sim.events;
    if (this.screen !== 'play') { for (const e of ev) if (e.type === 'launchship' || e.type === 'store') this.view.onEvent(e); ev.length = 0; return; }
    for (let n = 0; n < ev.length; n++) {
      const e = ev[n];
      this.view.onEvent(e); this.gview.onEvent(e); this.onEvent?.(e);
      this.handle(e);
    }
    ev.length = 0;
    const L = this.link;
    if (L) { for (const e of L.events) { this.onLink?.(e); this.handleLink(e); } L.events.length = 0; }
  }
  handle(e) {
    const sim = this.sim, A = this.audio, ui = this.ui;
    switch (e.type) {
      case 'store':
        if (this.mode === 'factory' && ITEMS[e.i].kind !== 'raw') { this.dn = ((this.dn || 0) + 1) % 5; if (Math.random() < 0.25) A.cue('deliver', { n: this.dn, vol: clamp(this.view.cam.z, 0.3, 1) }); }
        break;
      case 'first':
        if (ITEMS[e.i].kind !== 'raw' && e.i !== I.plate) { A.cue('first'); ui.toast(`First ${ITEMS[e.i].name} produced`, 'good', [[e.i, 0]]); }
        else if (e.i === I.plate) A.cue('first');
        this.think(); break;
      case 'tech': {
        const q = TECHS[e.t];
        if (this.cine || (e.t === T.gates && sim.awake)) break;
        A.cue('tech', { exact: true }); this.buzz(40);
        const un = BUILDINGS.filter(b => b.tech === e.t);
        for (const b of un) ui.fresh.add(B[b.id]);
        if (![T.photonics, T.neural].includes(e.t)) ui.banner('Research complete', q.name, q.desc, '#7fe8ff');
        this.link?.news(NEWS.tech, e.t);
        // Carry straight on when the objective names the next project.
        if (this.prefs.autoResearch && sim.research < 0) {
          const nx = guide.current(sim);
          const pick = nx?.tech !== undefined && sim.techOpen(nx.tech) ? nx.tech : -1;
          if (pick >= 0) sim.study(pick);
        }
        this.think(); ui.toolChanged(true); ui.refresh(true); this.persist();
        if (sim.canAwaken && e.t === T.ascension) this.later(2.2, () => { if (this.sim === sim && sim.canAwaken && !ui.modal && this.screen === 'play') ui.doctrines(); });
        break;
      }
      case 'era':
        ui.era();
        if (e.era === 1 || e.era === 2) { A.cue('era'); const q = TECHS[e.era === 1 ? T.photonics : T.neural]; ui.banner(`Era ${e.era + 1} · ${q.name}`, ERAS[e.era].name, ERAS[e.era].line, ERAS[e.era].color, 4.5); }
        break;
      case 'surge': A.cue('surge'); break;
      case 'launchship': if (this.mode === 'factory' && this.view.inView?.(e.b.x, e.b.y)) A.cue('ship', { pan: this.ctl.pan(e.b.x) }); break;
      case 'fleet': A.cue('fleet'); break;
      case 'engage': if (this.mode !== 'galaxy') ui.toast(`Battle joined at ${GALAXY[e.f.to].name}`); break;
      case 'lance': A.cue('lance'); this.gshake = F.shakeLance; this.buzz(60); break;
      case 'capture': {
        const g = GALAXY[e.s]; A.cue('capture'); this.buzz(50); this.gshake = Math.max(this.gshake || 0, F.shakeCapture);
        if (e.s !== THRONE) { ui.banner('System conquered', g.name, KINDS[g.kind].boon, KINDS[g.kind].color); this.link?.news(NEWS.capture, e.s); }
        sim.onCapture?.(e.s);
        this.think(); if (e.s !== THRONE) this.persist();
        if (this.gview.sel === e.s) this.later(1.6, () => { if (this.gview.sel === e.s && this.mode === 'galaxy' && !sim.won) this.pickSystem(this.bestTarget(), true); });
        ui.refresh(true); break;
      }
      case 'defeat': A.cue('defeat'); ui.banner('Fleet lost', GALAXY[e.s].name, 'The garrison is wounded for a while. Rebuild and counter their hulls.', '#ff5c7c'); ui.galaxy(true); break;
      case 'home': case 'recall': ui.galaxy(true); break;
      case 'reprisal': A.cue('alarm'); ui.toast(`The Quiet is moving on ${GALAXY[e.s].name}. Keep ships in reserve to defend.`, 'bad'); break;
      case 'raid': A.cue('alarm'); break;
      case 'repelled': A.cue('capture', { vol: 0.7 }); ui.toast(`Raid on ${GALAXY[e.s].name} repelled`, 'good', [[I.d3, 5], [I.chip, 20]]); break;
      case 'suppressed': A.cue('defeat'); ui.toast(`${GALAXY[e.s].name} is suppressed for ${R.suppressSec}s`, 'bad'); break;
      case 'victory': this.victory(); break;
    }
  }
  later(sec, fn) { (this.timers ||= []).push({ t: sec, fn }); }
  victory() {
    const sim = this.sim, secs = Math.max(1, Math.floor(sim.won / R.tickHz));
    this.career.wins = Math.min(99999, this.career.wins + 1);
    this.newBest = !this.career.best || secs < this.career.best;
    if (this.newBest) this.career.best = secs;
    this.career.top = 4;
    const d = toSave(sim, this.career);
    if (!this.opts.nosave) {
      const score = TIME_BOARD - secs;
      if (this.ranked) this.progress.finish(secs >= 300 && score >= 1 ? score : null, d); else this.progress.checkpoint(d);
      this.progress.hold();
    }
    this.ranked = false;
    this.link?.news(NEWS.won);
    this.audio.cue('victory', { exact: true }); this.audio.music('e4', 0.6);
    this.ui.banner('The Quiet is broken', 'Dominion', ERAS[4].line, ERAS[4].color, 4);
    this.later(this.opts.fast ? 0.3 : 3.6, () => { if (this.sim === sim && this.screen === 'play') this.ui.victory(secs); });
  }
  handleLink(e) {
    const L = this.link, A = this.audio, ui = this.ui, nm = id => L.name(id);
    if (['aid', 'news', 'sync'].includes(e.type)) for (const id of [e.a, e.type === 'aid' ? e.b : e.c]) if (id && id !== L.me) (this.allySay ||= {})[id] = this.view.time + 4;
    switch (e.type) {
      case 'siege': A.cue('siege', { vol: 0.8 }); if (!this.seenSiege) { this.seenSiege = true; ui.toast(`A Harbinger approaches. Strike together with your allies${this.touch ? '' : ` (${this.keyName('strike')})`}.`, 'bad'); } break;
      case 'lance': case 'sync': {
        const sync = e.type === 'sync';
        this.strikes.push({ from: e.a, t: 0, life: sync ? 0.8 : 0.5, sync }); this.harbHit = 1;
        if (sync && e.c) this.strikes.push({ from: e.c, t: 0, life: 0.8, sync });
        A.cue(sync ? 'sync' : 'strike', { vol: e.mine ? 1 : 0.25 });
        if (sync && e.mine) ui.toast(`Resonance strike with ${nm(e.a === L.me ? e.c : e.a)}!`, 'gold');
        break;
      }
      case 'ward': this.wardTips = (this.wardTips || 0) + 1; if (this.wardTips <= 2) ui.toast('Ward raised. Strike just after an ally to shatter it.'); break;
      case 'break': A.cue('shatter'); break;
      case 'win': A.cue('capture', { vol: 0.8 }); this.harbHit = 1; break;
      case 'spoils': A.cue('gift'); ui.toast('Harbinger destroyed', 'gold', e.items); break;
      case 'escape': ui.toast('The Harbinger slipped away'); break;
      case 'aid':
        this.strikes.push({ kind: 'pod', from: e.a, dst: e.b, t: 0, life: 1.2 });
        if (e.mine) { A.cue('gift'); ui.toast(`Pod sent to ${nm(e.b)}. Goodwill: +25% speed for 20s`, 'good'); }
        break;
      case 'pod': A.cue('gift'); ui.toast(`Supplies from ${e.from ? nm(e.from) : 'an ally'}`, 'good', e.items); break;
      case 'news': if (!e.mine) { const q = L.w.m.find(m => m.id === e.a); if (q && (q.bot < 0 || e.b >= 200)) ui.toast(`${nm(e.a)} ${newsText(e.b)}`); } break;
    }
  }

  // ------------------------------------------------------------ frame
  frame(dt) {
    const sim = this.sim, v = this.view;
    if (!sim) return;
    let simDt = 0;
    const running = this.screen === 'title' || (this.screen === 'play' && !this.paused);
    if (running) {
      const rate = this.screen === 'title' ? 1 : this.cine ? 1 : this.speed * this.turbo * (this.prefs.pace || 1);
      this.acc += dt * rate; simDt = dt * rate;
      let n = 0; const cap = R.maxCatchUpTicks;
      while (this.acc >= DT && n < cap) { sim.step(); this.acc -= DT; n++; if (this.auto && sim.tick % R.tickHz === 0) this.auto.act(); }
      if (n >= cap) this.acc = 0;
      if (this.link && this.screen === 'play') { this.link.update(dt * (this.opts.linkRate || 1)); this.net.update(dt); }
      this.pump();
    }
    if (this.timers?.length && !this.paused) { for (const t of this.timers) t.t -= dt; const due = this.timers.filter(t => t.t <= 0); if (due.length) { this.timers = this.timers.filter(t => t.t > 0); due.forEach(t => t.fn()); } }

    if (this.screen === 'title') {
      this.titleT += dt * (v.motion ? 1 : 0.15);
      const wide = v.w > 760, z = wide ? clamp(v.h / 900, 0.7, 1.2) : 0.6;
      const a = this.titleT * 0.05;
      Object.assign(v.cam, { x: 32 + Math.cos(a) * 5 - (wide ? (v.w * 0.2) / (F.tilePx * z) : 0), y: 32 + Math.sin(a * 1.3) * 4 + (wide ? 0 : (v.h * 0.18) / (F.tilePx * z)), z });
    } else if (this.screen === 'play') {
      if (this.cine) { this.runCine(dt); const k = 1 - Math.exp(-8 * dt); v.cam.x += (v.goal.x - v.cam.x) * k; v.cam.y += (v.goal.y - v.cam.y) * k; v.cam.z = v.goal.z; }
      else if (!this.freeCam) this.ctl.update(dt);
      if (running) this.slow(dt);
    }
    // concord fx
    for (const s of this.strikes) s.t += dt;
    if (this.strikes.length) this.strikes = this.strikes.filter(s => s.t < s.life);
    const hv = this.link?.w.phase === 'siege' && this.screen === 'play' ? 1 : 0;
    this.harbVis += (hv - this.harbVis) * (1 - Math.exp(-2.5 * dt)); this.harbHit = Math.max(0, (this.harbHit || 0) - dt * 3);
    if (this.labels > 0) this.labels -= dt; if (this.gridPeek > 0) this.gridPeek -= dt;

    v.frozen = !running;
    v.update(running ? dt : 0, simDt);
    this.gview.update(running ? dt : 0, this.mode === 'galaxy' || this.forceGalaxy ? sim : null);
    if (this.mode === 'galaxy') {
      const c = v.c; c.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
      this.gshake = Math.max(0, (this.gshake || 0) - dt * 2);
      if (this.gshake > 0 && v.shake && F.on.shake) { const a = this.gshake * 16 * v.shake; c.translate(Math.sin(v.time * 60) * a, Math.cos(v.time * 53) * a); }
      this.gview.draw(c, sim, v.w, v.h);
      if (running && sim.fleets.some(f => f.state === 'fight')) { if (Math.random() < dt * 9) this.audio.cue('laser', { pan: Math.random() - 0.5 }); if (Math.random() < dt * 2.5) this.audio.cue('boom', { vol: 0.6 }); }
    } else v.draw(running ? clamp(this.acc / DT, 0, 1) : 0, running ? dt : 0);
    if (this.screen === 'play') this.ui.frame(dt);
  }
  slow(dt) {
    const sim = this.sim;
    this.idle += dt; this.saveT += dt; this.slowT -= dt;
    if (this.saveT > F.autosaveSec) this.persist();
    if (this.slowT > 0) return;
    this.slowT = 0.25;
    if (this.ctl.ghost && this.ctl.ghost.v !== sim.version) this.ctl.refreshGhost();
    else if (this.ctl.ghost && /Not enough/.test(this.ctl.ghost.why)) this.ctl.refreshGhost();
    if (this.ctl.sel?.dead) this.ctl.select(null);
    this.think();
    if (this.idle > F.hintIdleSec && !this.nudged?.[this.step?.id] && this.step && this.prefs.hints && !this.ui.modal && !this.auto && !this.opts.capture && !(this.step.tech !== undefined && sim.research === this.step.tech && !this.ui.starved(TECHS[this.step.tech].data.find(i => sim.stock[i] < 1))) && !(this.step.act === 'galaxy' && sim.fleets.length)) {
      (this.nudged ||= {})[this.step.id] = 1; this.ui.toast(`Need a hand? ${this.touch ? 'Tap' : `Press ${this.keyName('goal')} or click`} the objective button.`); this.ui.pulseGoal();
    }
    const low = sim.sat < 0.9 && sim.demand > 0;
    if (low && !this.seenLow) { this.seenLow = true; this.audio.cue('lowpower'); }
    if (sim.sat >= 1) this.seenLow = false;
    if (this.mode === 'galaxy') {
      const i = this.gview.sel;
      this.redraftT = ((this.redraftT || 0) + 1) % 4;
      if (i > 0 && !this.redraftT && this.draftKey !== this.draftSig(i)) { this.redraft(); this.ui.galaxy(true); }
    }
    // score follows the era and the fighting
    if (!this.cine) {
      const war = this.mode === 'galaxy' && (sim.fleets.length > 0 || sim.reprisal) && !sim.won;
      let busy = 0; for (const b of sim.list) if (b.work) busy++;
      this.audio.music(war ? 'war' : 'e' + sim.era, clamp(0.25 + busy / 40, 0, 1));
      let near = 0; for (const b of this.view.visB || []) if (b.work) near++;
      this.audio.hum(this.mode === 'galaxy' ? 0 : clamp(near / 25, 0, 1) * clamp(this.view.cam.z, 0.4, 1));
    }
    this.ui.refresh(false);
  }

  // ------------------------------------------------------------ keyboard
  key(e, down) {
    if (e.target?.closest?.('input, textarea, select, #labs-panel')) { if (!(down && e.code === 'Escape')) return; }
    const code = e.code, act = this.binds[code];
    if (this.rebinding) { if (down) { e.preventDefault(); this.rebinding(code); } return; }
    if (!down) { if (act) this.ctl.keys.delete(act); if (code.startsWith('Shift')) this.ctl.keys.delete('fast'); const ar = ARROWS[code]; if (ar) this.ctl.keys.delete(ar[0] < 0 ? 'left' : ar[0] > 0 ? 'right' : ar[1] < 0 ? 'up' : 'down'); return; }
    if (this.screen === 'title') { if (this.ui.modal && code === 'Escape') { this.ui.closeModal(); e.preventDefault(); } else if (!this.ui.modal && code === 'Enter' && !e.target.closest?.('button')) { e.preventDefault(); this.audio.cue('select'); this.play(); } return; }
    if (this.screen !== 'play') return;
    if (this.cine) { if (code === 'Escape' || code === 'Space' || code === 'Enter') { e.preventDefault(); this.endCine(); } return; }
    if (e.repeat && !ARROWS[code] && !['up', 'down', 'left', 'right', 'undo'].includes(act) && !code.startsWith('Page')) { if (act || code === 'Escape') e.preventDefault(); return; }
    if (act === 'mute' && !e.ctrlKey && !e.metaKey) { this.prefs.mute = !this.prefs.mute; this.savePrefs(); this.applyPrefs(); this.ui.toast(this.prefs.mute ? 'Sound off' : 'Sound on'); return; }
    if (this.ui.modal) {
      const m = this.ui.modal;
      if (code === 'Escape' || (act === m) || (act === 'codex' && m === 'codex')) { e.preventDefault(); this.ui.closeModal(); }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && code === 'KeyZ') { e.preventDefault(); if (this.mode === 'factory') this.ctl.undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (code === 'Escape' || code === 'KeyP' && !act) {
      e.preventDefault();
      if (code === 'Escape' && this.mode === 'galaxy') return this.leaveGalaxy();
      if (code === 'Escape' && this.ctl.back()) return;
      return this.openMenu();
    }
    const onBtn = e.target?.closest?.('button');
    if (onBtn && (code === 'Enter' || code === 'Space') && e.target.matches(':focus-visible')) return;
    if (code.startsWith('Shift')) this.ctl.keys.add('fast');
    // shared
    switch (act) {
      case 'research': this.ui.research(); return;
      case 'galaxy': this.mode === 'galaxy' ? this.leaveGalaxy() : this.openGalaxy(); return;
      case 'concord': this.ui.concord(); return;
      case 'codex': this.ui.codex(); return;
      case 'strike': this.strike(); return;
      case 'speed': this.setSpeed(this.speed >= 3 ? 1 : this.speed + 1); return;
      case 'surge': e.preventDefault(); if (!e.repeat) this.surge(); return;
      case 'goal': this.followGoal(); return;
    }
    if (this.mode === 'galaxy') {
      const ar = ARROWS[code] || { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[act];
      if (ar) { e.preventDefault(); this.stepSystem(ar); }
      else if (code === 'Enter') { e.preventDefault(); this.launch(); }
      return;
    }
    const ctl = this.ctl;
    if (['up', 'down', 'left', 'right'].includes(act)) { ctl.keys.add(act); e.preventDefault(); return; }
    if (ARROWS[code]) {
      // arrows drive a tile cursor, so everything can be built from the keyboard
      e.preventDefault(); if (onBtn) e.target.blur();
      const [dx, dy] = ARROWS[code], k = e.shiftKey ? 5 : 1; ctl.nudge(dx * k, dy * k); return;
    }
    if (code === 'Enter' || code === 'NumpadEnter') { e.preventDefault(); if (onBtn) e.target.blur(); if (typeof ctl.tool === 'number' && ctl.cursor) ctl.build(); else ctl.press(); return; }
    const hi = HOTKEYS.indexOf(code);
    if (hi >= 0 && !act) { const t = ctl.tools()[hi]; if (t !== undefined) { if (ctl.tool === t && BUILDINGS[t].pick) this.cycleRecipe(); else ctl.setTool(t); } return; }
    if (code === 'Tab' && typeof ctl.tool === 'number' && BUILDINGS[ctl.tool].pick) { e.preventDefault(); this.cycleRecipe(e.shiftKey ? -1 : 1); return; }
    if ((code === 'Delete' || code === 'Backspace')) { const b = ctl.sel || (ctl.hover && this.sim.at(...ctl.hover)); e.preventDefault(); if (b) ctl.removeAt(b.x, b.y); else if (ctl.hover) ctl.removeAt(...ctl.hover); return; }
    if (code === 'PageUp' || (code === 'Equal' && hi >= ctl.tools().length)) return ctl.zoomAt(1.25);
    if (code === 'PageDown' || (code === 'Minus' && hi >= ctl.tools().length)) return ctl.zoomAt(0.8);
    switch (act) {
      case 'belt': ctl.setTool(ctl.tool === 'belt' ? 'select' : 'belt'); break;
      case 'remove': ctl.setTool(ctl.tool === 'remove' ? 'select' : 'remove'); break;
      case 'rotate': ctl.rotate(); break;
      case 'undo': ctl.undo(); break;
      case 'pick': ctl.pipette(); break;
      case 'home': ctl.lookAt(32, 32); break;
    }
  }
  cycleRecipe(d = 1) { const o = this.ctl.openRecipes(this.ctl.tool), i = o.indexOf(this.ctl.curRecipe); this.ctl.pickRecipe(o[(i + d + o.length) % o.length]); }
  stepSystem([dx, dy]) {
    const g = this.gview, cur = Math.max(0, g.sel), [x, y] = g.pos(cur);
    let best = -1, bs = 1e9;
    GALAXY.forEach((_, i) => { if (i === cur) return; const [a, b] = g.pos(i), vx = a - x, vy = b - y, along = vx * dx + vy * dy; if (along <= 5) return; const s = along + Math.abs(vx * dy - vy * dx) * 2; if (s < bs) { bs = s; best = i; } });
    if (best >= 0) this.pickSystem(best);
  }
}
