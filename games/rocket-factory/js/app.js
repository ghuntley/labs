// Game controller: sessions, tools, orders, guidance and the frame loop.
import { ITEMS, MACHINES, MI, UPGRADES, PHASES, ORE_PHASE, SIZE, SITES, phaseDef } from './data.js';
import { Sim, ST, DX, DZ, cellOf, inside, cx, cz, hasOutput, frontCells } from './sim.js';
import { connect, endpoint, autoFacing } from './route.js';
import { bestRecipe, choices, History, Streak, fmtTime, costText } from './guide.js';
import { askHint, askPrefab } from './foreman.js';
import { toSave, fromSave, hasProgress, TIME_BOARD } from './save.js';
import { coop } from './live.js';
import { Hud, $, BUILD_ORDER, BUILD_KEYS, toolName, toolPhase } from './hud.js';
import { bindInput, Keys } from './input.js';
import { icon, itemIcon } from './icons.js';
import { wx, CREW } from './view.js';
import { LaunchShow, LAUNCH } from './launch.js';
import { feel as F, rules as T } from './tuning.js';
import { guidance } from './guidance.js';
import { panels } from './panels.js';

const TICK = T.tickMs / 1000;
const PINGS = ['Look here!', 'Build here', 'Need power', 'Nice one!', '🚀', 'Help!'];

export class App {
  constructor({ view, audio, prefs, savePrefs, progress }) {
    Object.assign(this, { view, audio, prefs, savePrefs, progress });
    this.screen = 'title';
    this.mode = 'solo';
    this.sim = null;
    this.tool = 'select'; this.recipe = -1; this.rot = 0; this.manualRot = false;
    this.speed = 1; this.acc = 0;
    this.history = new History();
    this.streak = new Streak(F.streakResetSec, F.streakMaxSteps);
    this.keys = new Keys();
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.rates = []; this.rateAcc = ITEMS.map(() => 0); this.rateT = 0;
    this.cursor = { x: 24, z: 26 };
    this.netLabel = 'Connecting…';
    this.tags = new Map();
    this.hud = new Hud(this);
    this.show = new LaunchShow(view, { cue: (n, m) => this.cue(n, m), fade: (f) => { $('fade').style.opacity = f; $('fade').style.background = view.flash < 0.5 ? '#000' : '#fff'; } });
    view.complex.onThud = () => { this.audio.play('thud'); view.kick(0.3); const p = view.complex.root.position; view.dust(p.x - 1, p.z - 1, 16, 3); };
    this.net = coop({
      status: (s, why) => this.netStatus(s, why),
      world: (sim, again) => this.enterWorld(sim, again),
      joined: (p) => { this.audio.play('join'); this.hud.toast(`${p.name} joined the crew`, 'good', icon('crew')); },
      left: (p) => this.hud.toast(`${p.name} left the site`),
      ping: (p, k, x, z) => p && this.showPing(k, x, z, CREW[p.color], p.name),
    });
    this.bind();
    this.applyPrefs();
  }

  // ------------------------------------------------------------ screens
  setScreen(s) {
    this.screen = s;
    document.body.dataset.screen = s;
    $('title').hidden = s !== 'title';
    $('hud').hidden = s !== 'play';
    $('cine').hidden = s !== 'launch';
    $('results').hidden = s !== 'results';
    $('tags').hidden = s !== 'play';
    this.view.overlay.visible = s === 'play';
    this.view.showBadges = s === 'play';
    this.input?.reset(); this.keys.clear();
  }
  get career() { const d = this.progress.data; return { best: d.best || 0, total: d.total || 0 }; }

  toTitle() {
    if (this.screen !== 'title') this.persist();
    if (this.mode === 'coop') this.net.stop();
    this.closePanel();
    this.show.stop();
    this.audio.hush(); this.audio.mode('calm'); this.audio.level(1);
    this.clearSession();
    this.mode = 'solo';
    this.setScreen('title');
    this.refreshTitle();
    this.progress.menu();
    const saved = hasProgress(this.progress.data);
    if (saved) { const own = fromSave(this.progress.data); own.prime(F.joinWarmupTicks); this.backdrop(own, true); }
    else if (this.demo) this.backdrop(this.demo, false);
    else {
      this.backdrop(new Sim(0), false);
      askPrefab(3, 0, { lines: 1 }).then((d) => {
        this.demo = fromSave(d);
        this.demo.phase = 4; this.demo.ready = true; this.demo.goal = this.demo.goals.map(([, n]) => n);
        this.warm(this.demo);
        if (this.screen === 'title' && !hasProgress(this.progress.data)) this.backdrop(this.demo, false);
      });
    }
  }
  warm(sim) { this.rates = sim.prime(F.warmupTicks) || []; }
  backdrop(sim, own) {
    this.sim = sim; sim.record = false;
    this.view.setSim(sim);
    const h = sim.site.hub, c = this.view.cam;
    this.orbit = 0.5;
    c.pitch = 24; c.lift = own ? 3 : 6;
    this.view.lookAt(wx(h.x + 5), wx(h.z + 8), own ? 40 : 44, true);
  }
  refreshTitle() {
    const d = this.progress.data, saved = hasProgress(d);
    $('play-label').textContent = saved ? 'Continue' : 'Start building';
    $('play-sub').textContent = saved ? `${d.phase < PHASES.length ? `Phase ${d.phase + 1} · ` : ''}${d.ready ? 'Ready for launch' : phaseDef(d.phase).name} · ${fmtTime(d.secs)}` : 'Solo campaign · saves automatically';
    $('new').hidden = !saved;
    $('career').textContent = d.total ? `🏁 ${d.total} launch${d.total > 1 ? 'es' : ''} · best ${fmtTime(d.best)}` : '';
  }
  clearSession() {
    this.tool = 'select'; this.sel = null; this.ghost = null; this.beltFrom = null; this.path = null; this.hintPlan = null; this.lesson = null; this.pulse = '';
    this.toolError = ''; this.history.clear(); this.speed = 1; this.acc = 0; this.reveal = null; this.lessonDone = false; this.nudge = false; this.justBuilt = null; this.warned = false;
    this.rates = []; this.rateAcc.fill(0); this.idle = 0; this.refusals = 0; this.seen = new Set(); this.asking = false; this.session = (this.session || 0) + 1;
    this.view.hideGhost(); this.view.showPath(null); this.view.showMarks(null); this.view.select(null); this.view.showHint(null); this.view.hover(null); this.view.canvas.style.cursor = '';
    if (this.view.world) this.view.world.grid.value = 0;
    for (const t of this.tags.values()) t.remove();
    this.tags.clear();
    for (const c of this.view.crew) c.visible = false;
    document.body.dataset.tool = 'select';
    $('inspect').hidden = true;
  }

  startSolo(fresh = false, demo = null) {
    this.clearSession();
    this.mode = 'solo';
    this.unranked = !!demo;
    const d = this.progress.data;
    let sim;
    if (demo) sim = demo;
    else if (!fresh && hasProgress(d)) { sim = fromSave(d, { record: true }); this.warm(sim); }
    else sim = new Sim(fresh ? ((d.site + 1 + (d.total || 0)) % SITES) : (d.total || 0) % SITES, { record: true });
    this.progress.start('launch-v1');
    this.enter(sim);
    if (!demo && !sim.machines.length && sim.phase === 0) this.intro();
    else if (!fresh) this.hud.toast(`Welcome back. ${sim.ready ? 'Your rocket is ready!' : phaseDef(sim.phase).brief}`);
    this.persist();
  }
  startCoop() {
    this.clearSession();
    this.mode = 'coop';
    this.progress.hold();
    const sim = new Sim(0, { record: true, puppet: true });
    this.enter(sim);
    this.netLabel = 'Connecting…';
    this.net.start();
    if (!this.client) this.netStatus(this.sdkFailed ? 'offline' : 'connecting');
  }
  enter(sim) {
    this.sim = sim;
    const c = this.view.cam; c.pitch = null; c.lift = 0; c.k = 0; c.tyaw = c.yaw = 0;
    this.view.setSim(sim);
    this.setScreen('play');
    this.home(true);
    this.saveT = F.autosaveSec;
    this.hud.reset();
    this.think(true);
    this.audio.mode('calm');
  }
  enterWorld(sim, again) {
    if (this.mode !== 'coop') return;
    if (this.screen === 'launch' || this.screen === 'results') { this.show.stop(); this.audio.hush(); }
    this.clearSession();
    this.enter(sim);
    if (again) this.hud.toast('A fresh site for the crew', 'good');
    else if (sim.machines.length) this.hud.toast(`Joined a crew factory in progress: ${phaseDef(sim.phase).name}`, 'good', icon('crew'));
    if (sim.launching()) { const t = (sim.tick - sim.launchAt) * TICK; if (t < LAUNCH.end - 3) this.beginLaunch(t, true); }
  }
  netStatus(s, why) {
    this.netState = s;
    this.netLabel = { connecting: 'Connecting…', retrying: 'Reconnecting…', live: 'Live', stopped: 'Offline', offline: 'Offline' }[s] || s;
    $('hud').dataset.net = s;
    if (s === 'stopped') this.hud.toast(why === 'replaced' || why === 'already_seated' ? 'Your crew seat moved to another tab.' : 'Disconnected from the crew.', 'bad');
    if (this.mode === 'coop' && this.screen === 'play') this.think(true);
    this.hud.poke();
  }
  home(snap) {
    const h = this.sim.site.hub, portrait = innerWidth < innerHeight;
    const early = this.sim.phase === 0;
    const n = this.sim.site.nodes[0];
    const mix = portrait ? 0.6 : 0.5;
    const x = early ? wx(h.x + 5) + (wx(n.x + 3) - wx(h.x + 5)) * mix : wx(h.x + 5), z = wx(h.z + (early ? (portrait ? 14 : 12) : 13));
    this.view.lookAt(x, z, F.camStartDist + (early ? -3 : 8), snap === true);
  }
  intro() {
    if (!F.on.reveal || this.prefs.reduced) return;
    const c = this.view.cam, h = this.sim.site.hub;
    const end = { x: c.tx, z: c.tz, d: c.tdist };
    this.view.lookAt(wx(h.x + 5), wx(h.z + 6), 46, true);
    c.yaw = c.tyaw = -0.7;
    this.reveal = { t: 0, end };
    c.k = 1.6;
    this.view.lookAt(end.x, end.z, end.d); c.tyaw = 0;
    this.hud.banner('Welcome, engineer', 'Orbital Joyride', 'That empty pad needs a rocket. The rocket needs a car.');
  }
  endReveal() { if (!this.reveal) return; this.reveal = null; this.view.cam.k = 0; }

  persist() {
    if (this.mode !== 'solo' || !this.sim || this.screen === 'title' || this.unranked) return;
    this.progress.checkpoint(toSave(this.sim, this.bank || this.career));
  }

  // ------------------------------------------------------------ orders
  order(op, quiet = false) {
    let err;
    if (op.pre) { const { pre, ...rest } = op; err = this.order(pre, quiet); return err || this.order(rest, quiet); }
    if (this.mode === 'coop') err = this.net.order(op);
    else if (['put', 'belt', 'split', 'del', 'rot', 'recipe'].includes(op.t)) err = this.history.record(this.sim, () => this.sim.apply(op));
    else err = this.sim.apply(op);
    if (err) { if (!quiet) this.refuse(err); return err; }
    this.idle = 0; this.refusals = 0;
    this.dirtyThink = true;
    this.handleEvents();
    this.hud.poke();
    return '';
  }
  // Several ops as one undo step.
  batch(ops) {
    if (this.mode === 'coop') { for (const o of ops) { const e = this.order(o); if (e) return e; } return ''; }
    let done = 0, err = '';
    this.history.record(this.sim, () => { for (const o of ops) { err = this.sim.apply(o); if (err) break; done++; } return done ? '' : err; });
    if (err) this.refuse(err);
    this.idle = 0; this.dirtyThink = true;
    this.handleEvents(); this.hud.poke();
    return err;
  }
  refuse(msg) {
    const now = performance.now();
    this.refusals++;
    if (now - (this.lastRefuse || 0) < F.refuseCooldownMs) return;
    this.lastRefuse = now;
    this.audio.play('refuse');
    this.hud.toast(msg, 'bad');
    this.buzz(30);
  }
  buzz(ms) { if (F.on.haptics && this.prefs.haptics && this.touch) try { navigator.vibrate?.(ms); } catch { /* unsupported */ } }
  undo() {
    if (this.mode !== 'solo') return;
    const err = this.history.undo(this.sim);
    if (err) return this.refuse(err);
    this.audio.play('undo');
    this.select(null); this.dirtyThink = true; this.hud.poke();
  }

  handleEvents() {
    const ev = this.sim.events;
    if (!ev.length) return;
    const list = ev.splice(0);
    let removed = 0;
    for (const e of list) {
      this.view.onEvent(e);
      switch (e.e) {
        case 'put':
          this.audio.play('place');
          if (!e.remote) { this.buzz(F.hapticTapMs); this.view.kick(F.traumaPlace); }
          this.dirtyThink = true; break;
        case 'del': if (!removed++) { this.audio.play('remove'); this.buzz(F.hapticTapMs); } if (this.sel?.m === e.m) this.select(null); this.dirtyThink = true; break;
        case 'unbelt': if (!removed++) this.audio.play('remove'); if (this.sel?.c === e.c) this.select(null); this.dirtyThink = true; break;
        case 'rot': this.audio.play('rotate'); if (this.sel?.m === e.m) this.view.select(e.m); this.dirtyThink = true; break;
        case 'belt': {
          const n = Math.min(8, Math.ceil(e.cells.length / 2));
          const base = this.streak.hit(this.view.time);
          for (let i = 0; i < n; i++) this.audio.play('belt', F.on.streakPitch ? Math.min(11, base + i) : 2, i * 0.035);
          this.buzz(F.hapticTapMs); this.dirtyThink = true; break;
        }
        case 'got':
          this.rateAcc[e.item]++;
          if (e.toGoal && this.screen === 'play') {
            const now = this.view.time;
            if (now - (this.lastFly || 0) > 1 / F.flyToHudMaxPerSec * 2) {
              this.lastFly = now;
              this.audio.play('got', e.item);
              if (F.on.flyToHud && !this.prefs.reduced) {
                const p = e.from ? this.view.toScreen(wx(e.from.x + 1), 1, wx(e.from.z + 1)) : this.view.toScreen(this.view.complex.root.position.x, 2, this.view.complex.root.position.z);
                if (p.on) this.hud.fly(e.item, p.x, p.y);
              }
            }
          }
          break;
        case 'phase': this.onPhase(e); break;
        case 'up': this.audio.play('upgrade'); this.hud.toast(`${UPGRADES[e.u].name} installed. ${UPGRADES[e.u].desc}`, 'good', icon('flask')); break;
        case 'boost':
          this.audio.play('boost'); this.buzz(F.hapticBigMs); this.view.kick(0.25);
          for (const m of this.sim.machines.slice(0, 30)) this.view.burst(wx(m.x + 1), 1.5, wx(m.z + 1), 5, '#ffb040', { up: 5 });
          this.hud.toast(`Overdrive! Double speed for ${T.overdriveTicks / 10} seconds.`, 'good', icon('bolt')); break;
        case 'launch': this.onLaunch(); break;
      }
    }
  }
  onPhase(e) {
    const def = phaseDef(e.done), p = this.view.complex.root.position;
    this.audio.play('phase'); this.buzz([60, 40, 120]);
    this.view.kick(F.traumaPhase);
    this.view.ring(p.x, p.z, '#ffc060', 16, 1.4);
    for (let i = 0; i < 6; i++) setTimeout(() => this.view.burst(p.x + (Math.random() - 0.5) * 8, 6 + Math.random() * 8, p.z + (Math.random() - 0.5) * 8, 26, ['#ffcf60', '#ff7a40', '#60e0ff', '#c090ff'][i % 4], { speed: 7, up: 4, size: 0.3, life: 1.2, grav: 4 }), 300 + i * 260);
    this.clearHint();
    if (e.ready) this.hud.banner('All systems go', 'Ready for launch', def.stage);
    else {
      this.hud.banner(`Phase ${e.done + 1} complete · ${def.stage.replace(/\.$/, '')}`, phaseDef(e.done + 1).name, `Unlocked: ${def.unlocks}`);
      if (def.grant.length) setTimeout(() => this.screen === 'play' && this.hud.toast(`Supply drop: ${costText(def.grant)}`, 'good', icon('depot')), 1800);
    }
    this.history.clear();
    if (MI[this.tool] !== undefined && !choices(this.sim, MI[this.tool]).includes(this.recipe) && this.recipe !== -1) this.setTool('select');
    this.persist();
    this.dirtyThink = true;
    this.nudge = !e.ready;
  }

  // ------------------------------------------------------------ launch
  onLaunch() {
    const sim = this.sim;
    this.lastRun = { secs: Math.floor(sim.tick * TICK), first: sim.launches === 1, machines: sim.machines.length, belts: sim.tileCount, rate: sim.perMinute(), n: sim.launches };
    if (this.mode === 'solo' && !this.unranked) {
      const c = this.bank || this.career;
      const secs = Math.max(1, sim.firstLaunch || this.lastRun.secs);
      const best = sim.launches === 1 && (!c.best || secs < c.best);
      this.lastRun.best = best && !!c.best;
      this.bank = { best: best ? secs : c.best, total: Math.min(999999, c.total + 1) };
      const save = toSave(sim, this.bank);
      if (sim.launches === 1) { this.progress.finish(secs >= 60 && secs < TIME_BOARD ? TIME_BOARD - secs : null, save); this.progress.hold(); }
      else this.progress.checkpoint(save);
    }
    this.beginLaunch(0);
  }
  beginLaunch(from = 0, lateJoin = false) {
    if (lateJoin) this.lastRun = { secs: Math.floor(this.sim.launchAt * TICK), machines: this.sim.machines.length, belts: this.sim.tileCount, rate: 0, n: this.sim.launches };
    this.closePanel();
    this.setTool('select'); this.select(null); this.endReveal();
    this.setScreen('launch');
    $('count').replaceChildren(); $('caption').replaceChildren(); $('caption').className = ''; $('telemetry').classList.remove('on');
    this.view.complex.setPaint(Math.max(0, this.sim.launches - 1) % 5);
    this.audio.mode('hush');
    this.show.start(from);
    if (from > LAUNCH.lift) this.audio.mode(from > LAUNCH.orbit ? 'orbit' : 'launch');
  }
  caption(text, final = false) {
    const c = $('caption'); c.className = final ? 'final' : '';
    c.replaceChildren(); if (text) { const s = document.createElement('span'); s.textContent = text; c.append(s); }
  }
  cue(n, muted) {
    const A = (s, a) => !muted && this.audio.play(s, a);
    const count = (s, go) => { if (muted) return; const c = $('count'); c.className = go ? 'go' : ''; c.innerHTML = `<span>${s}</span>`; };
    switch (n) {
      case 'load': this.caption('Precious cargo going up.'); A('hoist'); break;
      case 'close': A('clunk'); this.caption(''); break;
      case '3': case '2': case '1': count(n); A('beep'); this.buzz(20); break;
      case 'ignite': count('IGNITION', true); A('go'); A('roar', 10); this.buzz(F.hapticBigMs * 3); this.caption('[Engines thunder]'); break;
      case 'lift': this.audio.mode('launch'); this.caption('Liftoff! We have liftoff.'); $('telemetry').classList.add('on'); break;
      case 'stage': A('sep'); this.caption('Booster separation.'); $('telemetry').classList.remove('on'); break;
      case 'fairing': A('sep'); this.caption('Fairings away. Looking good.'); break;
      case 'orbit': this.audio.mode('orbit'); this.caption('Parked in orbit', true); clearTimeout(this.capT); this.capT = setTimeout(() => this.screen === 'launch' && this.caption(''), 4500); break;
      case 'end': this.results(); break;
    }
  }
  skipLaunch() {
    if (this.screen !== 'launch') return;
    this.audio.hush();
    if (this.show.t < LAUNCH.orbit + 5) this.show.seek(LAUNCH.orbit + 5);
    this.audio.mode('orbit');
    this.results();
  }
  results() {
    const r = this.lastRun || { secs: 0, machines: 0, belts: 0, rate: 0, n: 1 };
    this.setScreen('results');
    this.show.shift = 1;
    const quips = ['Mileage: 400 km straight up. One careful owner.', 'Parallel parking was never this hard. Or this high.', 'The ultimate designated driver.', 'No traffic up here. None at all.', 'Warranty void above the Kármán line.'];
    $('quip').textContent = quips[(r.n - 1 + quips.length) % quips.length];
    const stats = [[r.best ? 'New best time!' : 'Time to launch', fmtTime(r.secs), r.best], ['Machines built', r.machines], ['Belts laid', r.belts],
      this.mode === 'coop' ? ['Crew size', this.net.peers.size + 1] : ['Deliveries / min', r.rate]];
    $('stats').innerHTML = stats.map(([k, v, b]) => `<div class="${b ? 'best' : ''}"><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  }
  leaveResults() {
    this.show.stop();
    this.audio.mode('calm');
    if (this.mode === 'solo' && this.sim.launching()) { this.sim.finishLaunch(); this.sim.events.length = 0; }
    this.view.syncComplex(false);
    this.setScreen('play');
    this.home(true);
    this.hud.reset();
    this.persist();
    this.think(true);
  }

  // ------------------------------------------------------------ tools
  pickTool(id) {
    $('tip').hidden = true;
    if (this.sim.phase < toolPhase(id)) return this.refuse(`${toolName(id)} unlocks in phase ${toolPhase(id) + 1}`);
    this.hud.toolEls[id]?.classList.remove('fresh');
    this.setTool(this.tool === id ? 'select' : id);
  }
  setTool(id) {
    if (id !== this.tool && this.screen === 'play') this.audio.play('select');
    this.tool = id; this.ghost = null; this.beltFrom = null; this.path = null; this.toolError = ''; this.manualRot = false; this.kb = false; this.justBuilt = null;
    document.body.dataset.tool = MI[id] !== undefined ? 'build' : id;
    this.view.hideGhost(); this.view.showPath(null); this.view.showMarks(null); this.view.hover(null); this.view.canvas.style.cursor = '';
    if (id !== 'select') this.select(null);
    const type = MI[id];
    if (type !== undefined) {
      const hinted = this.hintPlan?.plan.find((o) => o.t === 'put' && o.k === type && !this.sim.occ[cellOf(o.x, o.z)]);
      this.recipe = hinted ? hinted.r : bestRecipe(this.sim, type);
      if (this.touch) {
        // Offer a starting spot so touch players see the ghost at once.
        const spot = hinted ? [hinted.x, hinted.z] : this.suggestSpot(type);
        if (spot) this.aim(spot[0] + 1, spot[1] + 1);
      } else if (this.mouse) this.hover(this.mouse);
    }
    this.gridOn = id !== 'select' && id !== 'ping';
    this.hud.poke();
    this.think();
  }
  suggestSpot(type) {
    if (this.lesson?.spot && this.lesson.tool === MACHINES[type].id) return this.lesson.spot;
    return null;
  }
  setRecipe(r) { this.recipe = r; if (this.ghost) this.aimCell(this.ghost.x, this.ghost.z); this.hud.poke(); }
  rotate() {
    if (this.tool === 'select') { if (this.sel?.m && hasOutput(this.sel.m.type)) this.order({ t: 'rot', c: this.sel.m.c }); return; }
    this.rot = ((this.ghost?.rot ?? this.rot) + 1) & 3; this.manualRot = true;
    this.audio.play('rotate');
    if (this.ghost) this.aimCell(this.ghost.x, this.ghost.z);
  }
  aim(fx, fz) {
    const type = MI[this.tool];
    if (type === undefined) return;
    let x = Math.round(fx - 1), z = Math.round(fz - 1);
    if (F.on.snapAssist) {
      const rad = this.touch ? F.touchSnapRadiusCells : F.snapRadiusCells;
      if (type === MI.drill) {
        let best = rad + 0.8;
        for (const n of this.sim.site.nodes) {
          const d = Math.hypot(n.x + 1 - fx, n.z + 1 - fz);
          if (d < best && !this.sim.occ[cellOf(n.x, n.z)]) { best = d; x = n.x; z = n.z; }
        }
      }
      for (const o of this.hintSpots()) if (o.k === type && Math.hypot(o.x + 1 - fx, o.z + 1 - fz) < 1.8) { x = o.x; z = o.z; }
    }
    this.aimCell(Math.max(0, Math.min(SIZE - 2, x)), Math.max(0, Math.min(SIZE - 2, z)));
  }
  hintSpots() {
    const out = (this.hintPlan?.plan || []).filter((o) => o.t === 'put');
    if (this.lesson?.op) out.push(this.lesson.op);
    return out;
  }
  aimCell(x, z) {
    const type = MI[this.tool], sim = this.sim;
    const hinted = this.hintSpots().find((o) => o.k === type && o.x === x && o.z === z);
    const moved = !this.ghost || this.ghost.x !== x || this.ghost.z !== z;
    if (hinted && moved && hinted.r !== this.recipe && choices(sim, type).includes(hinted.r)) { this.recipe = hinted.r; this.hud.poke(); }
    let rot = this.rot;
    if (!this.manualRot) rot = hinted ? hinted.d : F.on.autoFace ? this.faceFor(type, x, z) : this.rot;
    const err = sim.check(type, x, z, this.recipe);
    // Don't paint the machine just placed with a red ghost.
    if (this.justBuilt === cellOf(x, z) && err) { this.ghost = null; this.toolError = ''; this.view.hideGhost(); this.hud.drawTool(); return; }
    this.justBuilt = null;
    const changed = !this.ghost || this.ghost.x !== x || this.ghost.z !== z || this.ghost.err !== err;
    this.ghost = { type, x, z, rot, ok: !err, err };
    this.toolError = err && !(err === 'Drills go on a deposit') ? (err === 'Not enough materials' ? `Need ${costText(MACHINES[type].cost)}` : err) : '';
    this.view.showGhost(this.ghost);
    this.cursor = { x: x + 1, z: z + 1 };
    if (changed) this.hud.drawTool();
  }
  faceFor(type, x, z) {
    // Face away from a neighbour that would feed us; otherwise toward the hub.
    let r = autoFacing(this.sim, type, x, z, this.rot);
    for (const m of this.sim.machines) {
      if (!hasOutput(m.type)) continue;
      const c = frontCells(m.x, m.z, m.rot)[0];
      if (c >= 0 && cx(c) >= x && cx(c) <= x + 1 && cz(c) >= z && cz(c) <= z + 1) {
        const out = frontCells(x, z, m.rot)[0];
        if (out >= 0 && this.sim.terrain[out] !== 2) r = m.rot;
      }
    }
    return r;
  }
  confirm() {
    const g = this.ghost;
    if (!g) return this.refuse(MI[this.tool] === MI.drill ? 'Tap a deposit first' : 'Tap the ground to choose a spot');
    if (g.err) { this.aimCell(g.x, g.z); if (this.ghost.err) return this.refuse(this.ghost.err === 'Not enough materials' ? `Need ${costText(MACHINES[g.type].cost)}` : this.ghost.err); }
    const err = this.order({ t: 'put', k: g.type, x: g.x, z: g.z, d: g.rot, r: this.recipe });
    if (err) return;
    const followLesson = this.lesson && this.lesson.n < 5;
    if (this.touch || followLesson) {
      this.ghost = null; this.view.hideGhost(); this.toolError = '';
      if (followLesson) this.setTool('select');
      this.hud.poke();
    } else if (this.kb) this.aimCell(g.x, g.z);
    else { this.justBuilt = cellOf(g.x, g.z); this.aimCell(g.x, g.z); }
  }
  quickDrill(n) {
    const err = this.order({ t: 'put', k: MI.drill, x: n.x, z: n.z, d: this.lesson?.op?.x === n.x && this.lesson.op.z === n.z ? this.lesson.op.d : autoFacing(this.sim, MI.drill, n.x, n.z), r: -1 });
    if (!err) this.select(null);
  }
  select(s) {
    this.sel = s;
    this.view.hover(null);
    if (s?.m) this.view.select(s.m); else if (s?.node) { this.view.select(null); this.view.sel.visible = true; this.view.sel.position.set(wx(s.node.x + 1), 0.1, wx(s.node.z + 1)); this.view.sel.scale.setScalar(1); }
    else this.view.select(null, s?.c ?? null);
    if (s) this.audio.play('click');
    this.hud.insKey = '';
    this.hud.drawInspector();
    this.hud.poke();
  }
  connectFrom(m) {
    this.setTool('belt');
    this.beltFrom = { m, c: m.c };
    this.hud.poke();
  }

  // ------------------------------------------------------------ picking
  cellAt(p) {
    const g = this.view.pick(p.x, p.y);
    if (!g) return null;
    const x = Math.floor(g.x), z = Math.floor(g.z);
    return { ...g, cx: x, cz: z, c: inside(x, z) ? cellOf(x, z) : -1 };
  }
  endAt(p) {
    const m = this.view.pickMachine(p.x, p.y);
    if (m) return { m, c: m.c };
    const g = this.cellAt(p);
    if (!g) return null;
    if (g.c >= 0 && this.sim.terrain[g.c] === 1) return { hub: true, c: g.c };
    // The hub walls have height too.
    const hi = this.view.pick(p.x, p.y, 1);
    if (hi && inside(Math.floor(hi.x), Math.floor(hi.z)) && this.sim.terrain[cellOf(Math.floor(hi.x), Math.floor(hi.z))] === 1) return { hub: true, c: cellOf(Math.floor(hi.x), Math.floor(hi.z)) };
    if (g.c < 0) return null;
    let e = endpoint(this.sim, g.c);
    if (!e.tile && p.touch) { // forgive fat fingers near belt ends
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = g.cx + dx, z = g.cz + dz;
        if (inside(x, z) && this.sim.tiles[cellOf(x, z)] && !this.beltFrom && !this.dragFrom) { e = endpoint(this.sim, cellOf(x, z)); break; }
      }
    }
    return e;
  }
  route(a, b) {
    if (!a || !b) return null;
    const key = `${a.c}>${b.c}:${this.sim.rev}`;
    if (this.path?.key === key) return this.path;
    let op;
    if (!a.m && !a.tile && !b.m && !b.tile && !b.hub && a.c === b.c) op = { error: 'Drag further to lay belt' };
    else {
      const hinted = this.hintedPath(a, b);
      op = hinted || connect(this.sim, a, b);
    }
    let cells = [];
    if (!op.error) cells = this.sim.planPath(op.c, op.dirs).cells;
    else if (b.c !== undefined) cells = [{ c: a.c, dir: 0 }, { c: b.c, dir: 0 }];
    this.path = { key, op, cells };
    this.view.showPath(cells, !op.error);
    const err = op.error ? (op.wrong !== undefined ? `${op.error.replace('that', ITEMS[op.wrong].name.toLowerCase())}` : op.error) : '';
    if (err !== this.toolError) { this.toolError = err; this.hud.drawTool(); }
    return this.path;
  }
  hintedPath(a, b) {
    const plans = [...(this.hintPlan?.plan || []), ...(this.lesson?.path ? [this.lesson.path] : [])];
    if (!a.m) return null;
    const front = frontCells(a.m.x, a.m.z, a.m.rot)[0];
    for (const o of plans) {
      if (o.t !== 'belt' || o.c !== front) continue;
      const plan = this.sim.planPath(o.c, o.dirs);
      if (plan.error) continue;
      const last = plan.cells[plan.cells.length - 1], d = o.dirs[o.dirs.length - 1];
      const nx = cx(last.c) + DX[d], nz = cz(last.c) + DZ[d];
      if (!inside(nx, nz)) continue;
      const t = cellOf(nx, nz);
      if ((b.hub && this.sim.terrain[t] === 1) || (b.m && this.sim.occ[t] === b.m)) return o;
    }
    return null;
  }
  layPath() {
    const p = this.path;
    this.path = null; this.view.showPath(null); this.toolError = '';
    this.hud.poke();
    if (!p) return false;
    if (p.op.error) { this.refuse(p.op.wrong !== undefined ? p.op.error.replace('that', ITEMS[p.op.wrong].name.toLowerCase()) : p.op.error); return false; }
    const { pre, ...op } = p.op;
    const ok = !this.batch(pre ? [pre, op] : [op]);
    if (ok) { this.beltFrom = null; if (this.lesson && this.lesson.n < 5) this.setTool('select'); }
    return ok;
  }

  // ------------------------------------------------------------ gestures
  bind() {
    const v = this.view;
    const ground = (p) => v.pick(p.x, p.y);
    this.input = bindInput(v.canvas, {
      enabled: () => this.screen === 'play' && !$('panel').open,
      down: (p) => { this.endReveal(); v.cam.vx = v.cam.vz = 0; if (p.touch !== this.touch) { this.touch = p.touch; this.hud.poke(); this.think(true); } this.kb = false; },
      hover: (p) => this.hover(p),
      leave: () => { this.mouse = null; v.hover(null); if (!this.kb && MI[this.tool] !== undefined && !this.touch) { v.hideGhost(); this.ghost = null; this.toolError = ''; } if (this.tool === 'remove') v.showMarks(null); },
      tap: (p) => this.tap(p),
      secondary: () => this.back(),
      longPress: (p) => {
        if (this.tool !== 'select') return false;
        const g = this.cellAt(p);
        if (this.mode === 'coop' && g) { this.ping(g.x, g.z); return true; }
        return false;
      },
      dragStart: (g) => {
        const p = g.start;
        if (this.tool === 'belt') {
          const a = this.beltFrom || this.endAt(p);
          if (!a) return 'pan';
          this.dragFrom = a; return 'belt';
        }
        if (this.tool === 'remove') { this.swipe = new Set(); this.swipeKind = ''; this.swipeAt(p); return 'remove'; }
        if (this.tool === 'select' && !p.touch) {
          const m = v.pickMachine(p.x, p.y);
          if (m && hasOutput(m.type)) { this.dragFrom = { m, c: m.c }; this.select(null); return 'belt'; }
        }
        if (MI[this.tool] !== undefined && p.touch && this.ghost) {
          const c = this.cellAt(p);
          const s = v.toScreen(wx(this.ghost.x + 1), 0.5, wx(this.ghost.z + 1));
          if ((c && Math.hypot(c.x - this.ghost.x - 1, c.z - this.ghost.z - 1) < 2) || Math.hypot(s.x - p.x, s.y - p.y) < 50) return 'ghost';
        }
        return 'pan';
      },
      dragMove: (g, p) => {
        if (g.mode === 'belt') { const b = this.endAt(p); this.edgePan = p; if (b && !(b.c === this.dragFrom.c)) this.route(this.dragFrom, b); else { this.path = null; v.showPath(null); } const c = ground(p); if (c) this.cursor = c; }
        else if (g.mode === 'remove') this.swipeAt(p);
        else if (g.mode === 'ghost') { const c = ground(p); if (c) this.aim(c.x, c.z); }
      },
      dragEnd: (g, cancelled) => {
        this.edgePan = null;
        if (g.mode === 'belt') {
          this.dragFrom = null;
          if (cancelled || !this.path) { this.path = null; v.showPath(null); this.toolError = ''; this.hud.poke(); }
          else this.layPath();
        } else if (g.mode === 'remove') {
          const cells = [...this.swipe]; this.swipe = null; v.showMarks(null);
          if (!cancelled && cells.length) this.order({ t: 'del', cells });
        }
      },
      panStart: () => document.body.classList.add('panning'),
      pan: (a, b) => this.panScreen(a, b),
      panEnd: (vx, vy) => {
        document.body.classList.remove('panning');
        if (!F.on.inertia || (!vx && !vy)) return;
        const k = this.unitsPerPx(), c = v.cam, s = Math.sin(c.yaw), co = Math.cos(c.yaw);
        const dx = -vx * k, dz = -vy * k * 1.3, sp = Math.hypot(dx, dz), lim = Math.min(1, F.camInertiaMax / (sp || 1));
        c.vx = (dx * co + dz * s) * lim; c.vz = (-dx * s + dz * co) * lim;
      },
      pinch: (scale, dx, dy, m, turn) => { v.cam.yaw += turn; v.cam.tyaw += turn; this.zoomBy(1 / scale, m, true); this.panScreen({ x: m.x - dx, y: m.y - dy }, m); },
      zoom: (f, p) => { this.endReveal(); this.zoomBy(f, p); },
    });
    addEventListener('keydown', (e) => this.key(e));
    addEventListener('keyup', (e) => this.keys.release(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.input.reset(); });
  }
  unitsPerPx() { return (2 * this.view.cam.dist * Math.tan((this.view.camera.fov * Math.PI) / 360)) / this.view.h; }
  panScreen(a, b) {
    const A = this.view.pick(a.x, a.y), B = this.view.pick(b.x, b.y), c = this.view.cam;
    if (!A || !B) return;
    // Move immediately so the ground sticks to the finger.
    const dx = A.x - B.x, dz = A.z - B.z;
    const ox = c.tx, oz = c.tz;
    c.tx += dx; c.tz += dz; this.view.clampCam();
    c.x += c.tx - ox; c.z += c.tz - oz;
    this.view.updateCamera(0);
  }
  zoomBy(f, p, instant) {
    const c = this.view.cam, before = c.tdist;
    c.tdist = Math.max(F.camMinDist, Math.min(F.camMaxDist, c.tdist * f));
    if (p) {
      const g = this.view.pick(p.x, p.y), k = 1 - c.tdist / before;
      if (g) { c.tx += (wx(g.x) - c.tx) * k; c.tz += (wx(g.z) - c.tz) * k; this.view.clampCam(); }
    }
    if (instant) { c.dist = c.tdist; c.x = c.tx; c.z = c.tz; this.view.updateCamera(0); }
  }
  rotateCam(d) { this.endReveal(); this.view.cam.tyaw = Math.round(this.view.cam.tyaw / (Math.PI / 2)) * (Math.PI / 2) + (d * F.camRotateStepDeg * Math.PI) / 180; }
  cycleSpeed() { if (this.mode !== 'solo') return; this.speed = this.speed >= 3 ? 1 : this.speed + 1; this.hud.poke(); }

  hover(p) {
    this.mouse = p; this.kb = false;
    const c = this.cellAt(p);
    if (!c) return;
    this.cursor = { x: c.x, z: c.z };
    if (this.tool === 'select' || this.tool === 'belt') {
      const m = this.view.pickMachine(p.x, p.y);
      this.view.hover(m && m !== this.sel?.m ? m : null);
      this.view.canvas.style.cursor = m && this.tool === 'select' ? 'pointer' : '';
    }
    if (MI[this.tool] !== undefined) this.aim(c.x, c.z);
    else if (this.tool === 'belt' && this.beltFrom) { const b = this.endAt(p); if (b && b.c !== this.beltFrom.c) this.route(this.beltFrom, b); }
    else if (this.tool === 'remove' || this.tool === 'split') {
      const e = this.endAt(p);
      this.view.showMarks(e?.m && this.tool === 'remove' ? [0, 1, SIZE, SIZE + 1].map((o) => e.m.c + o) : e?.tile ? [e.c] : e && this.tool === 'split' && !e.m && !e.hub ? [e.c] : null, this.tool === 'split' ? '#6dffb0' : '#ff5a4a');
    }
  }
  swipeAt(p) {
    const e = this.endAt(p);
    if (!e) return;
    // A swipe that starts on a machine clears machines; otherwise only belts.
    this.swipeKind ||= e.m ? 'm' : e.tile ? 't' : '';
    if (e.m && this.swipeKind === 'm') this.swipe.add(e.m.c);
    else if (e.tile && this.swipeKind === 't') this.swipe.add(e.c);
    const cells = [];
    for (const c of this.swipe) { if (this.sim.occ[c]) cells.push(c, c + 1, c + SIZE, c + SIZE + 1); else cells.push(c); }
    this.view.showMarks(cells);
  }

  tap(p) {
    const c = this.cellAt(p);
    if (c) this.cursor = { x: c.x, z: c.z };
    if (p.alt && this.mode === 'coop' && c) return this.ping(c.x, c.z);
    switch (this.tool) {
      case 'select': {
        const e = this.endAt(p);
        if (e?.m) return this.select({ m: e.m });
        if (e?.hub) return this.select({ hub: true });
        if (e?.tile) return this.select({ c: e.c });
        const n = e && this.sim.nodeAt(e.c);
        return this.select(n ? { node: n } : null);
      }
      case 'belt': {
        const e = this.endAt(p);
        if (!e) return;
        if (!this.beltFrom) {
          if (e.hub) return this.refuse('Start the belt at a machine, then pick the hub.');
          if (e.m && !hasOutput(e.m.type)) return this.refuse(`Start from the machine that supplies the ${MACHINES[e.m.type].name.toLowerCase()}.`);
          this.beltFrom = e; this.audio.play('select');
          this.view.showMarks([e.m ? frontCells(e.m.x, e.m.z, e.m.rot)[0] : e.c].filter((k) => k >= 0), '#6dffb0');
          this.hud.poke(); return;
        }
        if (e.c === this.beltFrom.c) { this.beltFrom = null; this.path = null; this.view.showPath(null); this.view.showMarks(null); this.toolError = ''; this.hud.poke(); return; }
        this.route(this.beltFrom, e);
        if (this.layPath()) this.view.showMarks(null);
        return;
      }
      case 'split': {
        const e = this.endAt(p);
        if (e && !e.m) this.order({ t: 'split', c: e.c, d: this.rot }); else this.refuse('Place splitters on a belt or open ground');
        return;
      }
      case 'remove': {
        const e = this.endAt(p);
        if (e?.m || e?.tile) { this.order({ t: 'del', cells: [e.c] }); this.view.showMarks(null); }
        return;
      }
      case 'ping': if (c) { this.ping(c.x, c.z); this.setTool('select'); } return;
      default: {
        if (!c) return;
        if (p.touch) {
          const g = this.ghost, prev = g && { ...g };
          const s = g && this.view.toScreen(wx(g.x + 1), 0.6, wx(g.z + 1));
          if (g && ((Math.abs(c.x - g.x - 1) < 1.1 && Math.abs(c.z - g.z - 1) < 1.1) || Math.hypot(s.x - p.x, s.y - p.y) < 28)) return this.confirm();
          this.aim(c.x, c.z);
          if (prev && prev.x === this.ghost.x && prev.z === this.ghost.z) return this.confirm();
          this.audio.play('tick', 3);
          return;
        }
        this.aim(c.x, c.z);
        this.confirm();
      }
    }
  }
  back() {
    if (this.beltFrom) { this.beltFrom = null; this.path = null; this.toolError = ''; this.view.showPath(null); this.view.showMarks(null); this.hud.poke(); return true; }
    if (this.tool !== 'select') { this.setTool('select'); return true; }
    if (this.sel) { this.select(null); return true; }
    if (this.hintPlan) { this.clearHint(); this.think(true); return true; }
    return false;
  }
  ping(x, z, k = this.pingKind || 0) {
    if (this.net.ping(k, x, z)) this.showPing(k, x, z, CREW[this.net.me?.color || 0], 'You');
    else this.refuse('Not connected');
  }
  showPing(k, x, z, color, who) {
    this.audio.play('ping');
    this.view.ring(wx(x), wx(z), color, 5, 1.2);
    setTimeout(() => this.view.ring(wx(x), wx(z), color, 5, 1.2), 350);
    (this.pings ||= []).push({ x, z, color, text: `${who}: ${PINGS[k]}`, until: this.view.time + 4, id: Math.random() });
  }

  key(e) {
    if (e.target.closest?.('input, select, textarea')) return;
    if (document.querySelector('#labs-panel[open]')) return;
    const code = e.code;
    if (code === 'KeyM' && !e.ctrlKey && !e.metaKey) { this.prefs.muted = !this.prefs.muted; this.applyPrefs(); this.savePrefs(); if (this.screen === 'play') this.hud.toast(this.prefs.muted ? 'Sound off' : 'Sound on'); return; }
    if (this.screen === 'launch') { if (e.repeat) return; if (code === 'Escape' || code === 'Enter' || code === 'Space') { e.preventDefault(); this.skipLaunch(); } return; }
    if (this.screen !== 'play' || $('panel').open) return;
    if ((e.ctrlKey || e.metaKey) && code === 'KeyZ') { e.preventDefault(); this.undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const onButton = e.target.closest?.('button');
    if (onButton && (code === 'Enter' || code === 'Space' || code === 'NumpadEnter')) return;
    this.endReveal();
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrows[code] && this.tool !== 'select') { e.preventDefault(); this.nudgeCursor(...arrows[code]); return; }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', ...Object.keys(arrows)].includes(code)) { e.preventDefault(); this.keys.press(code); return; }
    if (e.repeat && !['Equal', 'Minus'].includes(code)) return;
    const bi = BUILD_KEYS.indexOf(code);
    if (bi >= 0) return this.pickTool(BUILD_ORDER[bi]);
    switch (code) {
      case 'Escape': e.preventDefault(); if (!this.back()) this.openPanel('menu'); break;
      case 'KeyB': this.pickTool('belt'); break;
      case 'KeyR': this.rotate(); break;
      case 'KeyQ': this.rotateCam(-1); break;
      case 'KeyE': this.rotateCam(1); break;
      case 'KeyX': case 'Delete': case 'Backspace':
        if (this.sel && (this.sel.m || this.sel.c !== undefined) && this.tool === 'select') this.order({ t: 'del', cells: [this.sel.m ? this.sel.m.c : this.sel.c] });
        else this.pickTool('remove');
        break;
      case 'KeyZ': this.undo(); break;
      case 'KeyH': this.hint(); break;
      case 'KeyF': this.cycleSpeed(); break;
      case 'KeyU': this.openPanel('research'); break;
      case 'KeyG': this.openPanel('codex'); break;
      case 'KeyP': if (this.mode === 'coop') this.ping(this.cursor.x, this.cursor.z); break;
      case 'KeyT': if (this.mode === 'coop') this.openPanel('crew'); break;
      case 'Tab': if (MI[this.tool] !== undefined) { const o = choices(this.sim, MI[this.tool]); if (o.length > 1) { e.preventDefault(); this.setRecipe(o[(o.indexOf(this.recipe) + 1) % o.length]); } } break;
      case 'Home': this.home(); break;
      case 'Equal': case 'NumpadAdd': this.zoomBy(1 / 1.2); break;
      case 'Minus': case 'NumpadSubtract': this.zoomBy(1.2); break;
      case 'Space': e.preventDefault(); if (this.sim.ready) this.order({ t: 'launch' }); else this.order({ t: 'boost' }); break;
      case 'Enter': case 'NumpadEnter': e.preventDefault(); this.kbConfirm(); break;
    }
  }
  // Keyboard cursor for building without a pointer.
  nudgeCursor(dx, dz) {
    const q = Math.round(this.view.cam.yaw / (Math.PI / 2)), a = ((q % 4) + 4) % 4;
    for (let i = 0; i < a; i++) [dx, dz] = [dz, -dx];
    if (!this.kb) { this.kb = true; if (!this.ghost) this.cursor = { x: this.view.cam.x + SIZE / 2, z: this.view.cam.z + SIZE / 2 }; }
    if (this.ghost) {
      let { x, z } = this.ghost;
      if (MI[this.tool] === MI.drill) {
        const cand = this.sim.site.nodes.filter((n) => !this.sim.occ[cellOf(n.x, n.z)] && (n.x - x) * dx + (n.z - z) * dz > 0)
          .sort((m, n) => Math.hypot(m.x - x - dx * 3, m.z - z - dz * 3) - Math.hypot(n.x - x - dx * 3, n.z - z - dz * 3))[0];
        if (cand) { x = cand.x; z = cand.z; }
      } else { x = Math.max(0, Math.min(SIZE - 2, x + dx)); z = Math.max(0, Math.min(SIZE - 2, z + dz)); }
      this.aimCell(x, z);
    } else if (MI[this.tool] !== undefined) this.aim(this.cursor.x, this.cursor.z);
    else {
      this.cursor = { x: Math.max(0, Math.min(SIZE - 1, Math.floor(this.cursor.x) + dx)) + 0.5, z: Math.max(0, Math.min(SIZE - 1, Math.floor(this.cursor.z) + dz)) + 0.5 };
      const e = endpoint(this.sim, cellOf(Math.floor(this.cursor.x), Math.floor(this.cursor.z)));
      if (this.tool === 'belt' && this.beltFrom) this.route(this.beltFrom, e); else this.view.showMarks([e.c], '#ffe066');
    }
    const s = this.view.toScreen(wx(this.cursor.x), 0, wx(this.cursor.z));
    if (s.x < 80 || s.y < 80 || s.x > innerWidth - 80 || s.y > innerHeight - 140) this.view.lookAt(wx(this.cursor.x), wx(this.cursor.z));
  }
  kbConfirm() {
    if (this.tool === 'select') { if (this.sim.ready) this.order({ t: 'launch' }); return; }
    if (MI[this.tool] !== undefined) {
      if (!this.ghost) {
        const h = this.hintSpots().find((o) => o.k === MI[this.tool]);
        this.kb = true;
        if (h) this.aimCell(h.x, h.z); else this.nudgeCursor(0, 0);
        return;
      }
      return this.confirm();
    }
    const s = this.view.toScreen(wx(this.cursor.x), 0, wx(this.cursor.z));
    this.tap({ x: s.x, y: s.y, touch: false });
  }

  // ------------------------------------------------------------ frame
  frame(dt) {
    const v = this.view, sim = this.sim;
    if (!sim) return;
    const paused = this.mode === 'solo' && $('panel').open;
    let simDt = 0;
    if (this.screen === 'launch' || this.screen === 'results') {
      this.show.update(dt);
      if (this.screen === 'launch') {
        const t = Math.max(0, this.show.t - LAUNCH.lift);
        $('alt').textContent = (t * t * t * 0.35 + t * 0.2).toFixed(1);
      }
      if (this.mode === 'coop') { this.step(dt); sim.events.length = 0; }
    } else if (!paused) {
      simDt = dt * (this.screen === 'play' ? this.speed : 1) * (this.turbo || 1);
      this.step(simDt);
      if (this.screen === 'play') this.handleEvents();
    }
    if (this.mode === 'coop') this.net.update(dt);

    if (this.screen === 'title') {
      this.orbit += dt * (this.prefs.reduced ? 0 : 0.05);
      v.cam.yaw = v.cam.tyaw = Math.sin(this.orbit) * 0.9;
    } else if (this.screen === 'play') this.play(dt, simDt, paused);

    if (v.world) {
      const gw = v.world.grid;
      gw.value += ((this.gridOn && this.screen === 'play' ? 1 : 0) - gw.value) * (1 - Math.exp(-10 * dt));
      v.world.cursor.value.set(wx(this.cursor.x), 0, wx(this.cursor.z));
    }
    v.simRunning = simDt > 0;
    // Title framing: shift the scene away from the menu.
    const off = this.screen === 'title' ? 1 : 0;
    if (off !== this.off || this.offW !== v.w) {
      this.off = off; this.offW = v.w;
      if (off && v.w > 760) v.camera.setViewOffset(v.w, v.h, -v.w * 0.16, 0, v.w, v.h);
      else if (off) v.camera.setViewOffset(v.w, v.h, 0, v.h * 0.2, v.w, v.h);
      else v.camera.clearViewOffset();
    }
    v.frame(dt, paused ? 0 : Math.min(1, this.acc / TICK), simDt);
    if (this.screen === 'play') this.drawTags();
  }
  step(dt, limit) {
    this.acc += dt;
    let n = 0;
    const cap = limit || F.maxCatchUpTicks * Math.max(1, this.speed) * (this.turbo || 1);
    while (this.acc >= TICK && n < cap) { this.sim.update(); this.acc -= TICK; n++; }
    if (n >= cap) this.acc = 0;
  }
  play(dt, simDt, paused) {
    const v = this.view, sim = this.sim, c = v.cam;
    if (this.reveal && (this.reveal.t += dt) > F.revealSec) this.endReveal();
    // keyboard pan with quick start, quicker stop
    const kx = this.keys.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']), kz = this.keys.axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']);
    const sp = c.dist * F.camKeyPanPerSec;
    this.kv ||= { x: 0, z: 0 };
    const rate = (kx || kz ? F.camKeyAccelSec : F.camKeyStopSec);
    const a = 1 - Math.exp((-dt * 3) / rate);
    this.kv.x += (kx * sp - this.kv.x) * a; this.kv.z += (kz * sp - this.kv.z) * a;
    if (Math.abs(this.kv.x) + Math.abs(this.kv.z) > 0.01) v.panBy(this.kv.x * dt, this.kv.z * dt);
    if (this.edgePan) {
      const { x, y } = this.edgePan, m = 36;
      const ex = x < m ? -1 : x > v.w - m ? 1 : 0, ez = y < m ? -1 : y > v.h - m ? 1 : 0;
      if (ex || ez) v.panBy(ex * sp * 0.6 * dt, ez * sp * 0.6 * dt);
    }
    if (!paused) {
      this.idle += dt;
      this.rateT += simDt;
      if (this.rateT >= 5) {
        this.rateAcc.forEach((n, i) => { const r = (n * 60) / this.rateT; this.rates[i] = this.rates[i] === undefined ? r : this.rates[i] * 0.5 + r * 0.5; });
        this.rateAcc.fill(0); this.rateT = 0;
      }
      if ((this.saveT -= dt) <= 0) { this.saveT = F.autosaveSec; this.persist(); }
    }
    this.thinkT = (this.thinkT || 0) - dt;
    if (this.dirtyThink || this.thinkT <= 0) {
      this.thinkT = 1;
      this.think();
      if (this.ghost && !this.input.active) this.aimCell(this.ghost.x, this.ghost.z);
      let working = 0;
      for (const m of sim.machines) if (sim.shown(m, F.workingGraceTicks) === ST.work) working++;
      this.working = working;
      this.audio.level(sim.boosting() ? 3 : Math.min(3, Math.floor(sim.phase * 0.6 + working / 12)));
      this.audio.ambience(working, !paused);
      if (sim.power < 100 && !this.warned && sim.tick > 50) { this.warned = true; this.audio.play('warn'); this.hud.toast('Low power! Machines are slowing down.', 'bad', icon('bolt')); }
      if (sim.power === 100 && sim.demand < sim.supply * 0.95) this.warned = false;
    }
    if (this.working && !paused && Math.random() < dt * Math.min(4, this.working * 0.3)) this.audio.clank(Math.max(0.2, 1.4 - c.dist / 40));
    if (this.mode === 'coop') this.net.move(this.cursor.x, this.cursor.z, this.tool === 'select' ? 0 : this.tool === 'remove' ? 30 : 1 + Math.max(0, BUILD_ORDER.indexOf(this.tool)));
    this.hud.refresh(dt);
  }

  tag(id, make) {
    let t = this.tags.get(id);
    if (!t) { t = make(); t.className = 'tag ' + (t.className || ''); $('tags').append(t); this.tags.set(id, t); }
    t._live = true;
    return t;
  }
  place(t, x, y, z) {
    const s = this.view.toScreen(x, y, z, this._s ||= {});
    const vis = s.on && s.x > -50 && s.y > -20 && s.x < this.view.w + 50 && s.y < this.view.h + 20;
    t.style.display = vis ? '' : 'none';
    if (vis) t.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) translate(-50%,-100%)`;
  }
  drawTags() {
    const sim = this.sim, v = this.view;
    for (const t of this.tags.values()) t._live = false;
    // One label per ore field.
    if (this.prefs.labels) {
      if (this.fieldsFor !== sim.site) {
        this.fieldsFor = sim.site; this.fields = [];
        for (const n of sim.site.nodes) {
          const f = this.fields.find((f) => f.ore === n.ore && f.nodes.some((o) => Math.abs(o.x - n.x) + Math.abs(o.z - n.z) <= 2));
          if (f) f.nodes.push(n); else this.fields.push({ ore: n.ore, nodes: [n] });
        }
      }
      const showAll = this.tool === 'drill';
      this.fields.forEach((f, i) => {
        const free = f.nodes.filter((n) => !sim.occ[cellOf(n.x, n.z)]).length;
        const locked = sim.phase < ORE_PHASE[f.ore];
        if (!free || (!showAll && (free < f.nodes.length || (locked && sim.phase === 0) || v.cam.dist > 58))) return;
        if (!showAll && locked && ORE_PHASE[f.ore] > sim.phase + 1) return;
        const t = this.tag(`f${i}:${locked}:${free}:${showAll}`, () => {
          const e = document.createElement('div'); e.className = 'res-tag' + (locked ? ' locked' : '');
          e.innerHTML = `${locked ? icon('lock') : itemIcon(f.ore)}${ITEMS[f.ore].name}${locked ? ` · phase ${ORE_PHASE[f.ore] + 1}` : showAll ? ` ×${free}` : ''}`;
          return e;
        });
        const mx = f.nodes.reduce((a, n) => a + n.x + 1, 0) / f.nodes.length, mz = f.nodes.reduce((a, n) => a + n.z + 1, 0) / f.nodes.length;
        this.place(t, wx(mx), 1.6, wx(mz));
      });
    }
    v.crew.forEach((g) => { g.visible = false; });
    if (this.mode === 'coop') for (const p of this.net.peers.values()) {
      const g = v.crew[p.color]; if (!g) continue;
      g.visible = true; g.position.set(wx(p.x), 0, wx(p.z));
      const dx = p.tx - p.x, dz = p.tz - p.z;
      if (Math.hypot(dx, dz) > 0.05) g.children[0].rotation.y = Math.atan2(-dz, dx);
      const t = this.tag('p' + p.seat, () => { const e = document.createElement('div'); e.className = 'peer'; e.textContent = p.name; e.style.color = CREW[p.color]; return e; });
      this.place(t, wx(p.x), 4.2, wx(p.z));
    }
    this.pings = (this.pings || []).filter((p) => p.until > v.time);
    for (const p of this.pings) {
      const t = this.tag('g' + p.id, () => { const e = document.createElement('div'); e.className = 'say'; e.textContent = p.text; e.style.borderColor = p.color; return e; });
      this.place(t, wx(p.x), 2.5, wx(p.z));
    }
    for (const [id, t] of this.tags) if (!t._live) { t.remove(); this.tags.delete(id); }
  }
}

Object.assign(App.prototype, guidance, panels);
