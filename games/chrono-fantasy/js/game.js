// Aeon Requiem: the conductor that ties exploration, story, battle and company together.
import { T, feel, clamp, damp } from './tuning.js';
import { HEROES, HERO, FIGHT, FIGHTS, ITEMS, AEONS, RELICS, xpFor, MAX_LEVEL, xpStep } from './data.js';
import * as S from './state.js';
import * as B from './battle.js';
import { ST, CAST, SCENES, ENDINGS, epilogue, onArrive, chapterOf } from './story.js';
import { Renderer } from './render.js';
import { FX, PAL, rise, swirl } from './fx.js';
import { Field, drawGate } from './field.js';
import { Arena, localSource } from './arena.js';
import { Cinema } from './cinema.js';
import { $, h, ui, List, Dialog, Toasts, Panels, ask, show, setText } from './ui.js';
import * as M from './menus.js';
import { Net, remoteSource } from './net.js';
import { OP, BUSY, FL, EMOTES, guestReward, raidScore, raidKit, RAID, RAID_ITEMS } from './coop.js';
import { dirOf, flood, cellPos } from './nav.js';

const ABORT = Symbol('abort');
const TIPS = {
  move: [['', 'WASD / Arrows', ' to march. Hold ', 'Shift', ' to hurry, or click the ground.'], ['Drag on the left to walk, or tap where you want to go. Push the stick far to run.']],
  battle: [['Choose a command when a gauge fills. ', 'Cannons', ' hit lines and groups. Press ', 'Space', ' as the ring closes for extra damage.'], ['Tap a command when a gauge fills. ', 'Cannons', ' hit lines and groups. Tap ', 'Strike', ' as the ring closes.']],
  talk: [['Walk up to people and press ', 'E', '. Kindness at the fair may echo later.'], ['Walk up to people and tap ', 'A', '. Kindness at the fair may echo later.']],
  combo: [['When two gauges are full, open ', 'Combo', ' for a joint tech. Try waiting for your ally.']],
  party: [['Open the ', 'Menu (Esc)', ' to review your party. Foes roam the field: touch one to fight.'], ['Open the ', 'Menu', ' to review your party. Foes roam the field: touch one to fight.']],
  aeon: [['Aeon shards grant spells and a once-per-battle ', 'Summon', '. Assign them in the menu.']],
  swap: [['Three heroes fight at a time. ', 'Swap', ' party members in the menu.']],
  gates: [['Step up to a gate to travel the ages. The northern arch holds the ', 'Echo Raid', '.']],
  charge: [['A heavy attack is charging! Hit its ', 'weakness', ' or use a breaking tech to stop it. Or ', 'Guard', '.']],
  limit: [['Resolve is full! Unleash the glowing ', 'Resolve art', ' at the top of the menu.']],
};
const F0 = src => FIGHTS[src.b.f].id;
const BOTS = ['Wren of 400', 'Old Cog', 'Sable', 'Juniper', 'Marrow'];

export class Game {
  constructor(o) {
    this.opts = o.opts; this.sound = o.sound; this.store = o.store; this.capture = !!o.capture;
    this.r = new Renderer($('game')); this.r.quality = this.opts.quality;
    this.fx = new FX(); this.dlg = new Dialog(); this.toasts = new Toasts(); this.panels = new Panels();
    ui.sfx = n => this.sfx(n);
    this.field = new Field(this); this.cam = this.field.cam;
    this.net = this.capture ? null : new Net(this);
    this.input = { x: 0, y: 0, run: false };
    this.waits = []; this.gen = 0; this.fadeA = 0; this.fadeC = '#000'; this.mode = 'boot'; this.time = 0;
    this.seenTips = new Set(); this.timings = 0;
    this.applyOpts();
    this.bindHud();
  }

  // ------------------------------------------------------------ plumbing
  sfx(n, o) { this.sound.sfx(n, o); }
  music(n, fade) { this.sound.music(n, fade); }
  toast(t, cls, d) { if (!this.autoplay) this.toasts.add(t, cls, d); }
  setMode(m) { this.mode = m; document.body.dataset.screen = m; show($('hud'), m === 'field'); show($('title'), m === 'title'); }
  setOpt(k, v) { this.opts[k] = v; this.applyOpts(); this.store.saveOpts(this.opts); if (k === 'online') this.syncNet(); }
  applyOpts() {
    const o = this.opts;
    this.fx.opts.shake = o.shake; this.fx.opts.flash = o.flash; this.fx.opts.density = o.quality ? 1 : 0.5;
    this.dlg.speed = o.text;
    document.body.classList.toggle('calm', o.shake === 0 && o.flash === 0);
    if (this.r.quality !== o.quality) { this.r.quality = o.quality; this.resize(); }
    this.sound.apply();
  }
  resize() {
    const w = innerWidth, hh = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    this.r.resize(w, hh, dpr);
    this.arena?.resize();
  }
  wait(sec) { const gen = this.gen; return new Promise(res => this.waits.push({ t: sec, res, gen })); }
  fade(to, d = 0.4, c) {
    if (c) this.fadeC = c; else if (to > 0 && this.fadeA === 0) this.fadeC = '#000';
    $('fade').style.background = this.fadeC;
    this.fadeTw?.res();
    if (d <= 0 || this.autoplay) { this.fadeA = to; this.fadeTw = null; $('fade').style.opacity = to; return Promise.resolve(); }
    return new Promise(res => { this.fadeTw = { a: this.fadeA, b: to, t: 0, d, res }; });
  }

  bindHud() {
    $('btn-menu').onclick = () => this.openMenu();
    $('btn-live').onclick = () => this.openMenu('live');
    $('objective').onclick = () => this.walkToObjective();
    $('btn-emote').onclick = () => { $('emotes').hidden = !$('emotes').hidden; };
    $('emotes').replaceChildren(...EMOTES.map((e, i) => h('button', { type: 'button', on: { click: () => { this.emote(i); $('emotes').hidden = true; } } }, e)));
    this.panels.onchange = () => { document.body.dataset.panel = this.panels.top?.el.id || (this.panels.open ? 'panel' : ''); if (!this.panels.open && this.s && this.mode === 'field') { this.partyChanged(); this.save(); } };
  }

  // ------------------------------------------------------------ title
  toTitle() {
    if (this.s && this.mode !== 'title' && this.mode !== 'ending') this.save();
    this.abort();
    this.net?.stop();
    this.s = null; this.cine = new Cinema(this, 'title'); this.fade(0, 0.6);
    $('ending').hidden = true; show($('invite'), false);
    this.setMode('title');
    this.music('title');
    this.store.menu?.();
    this.drawTitle();
  }
  abort() {
    this.gen++; this.waits = []; this.inScene = false; this.script = null;
    this.dlg.clear(); this.dlg.canSkip = false; this.panels.clear(); this.toasts.clear();
    if (this.arena) { this.arena.destroy(); this.arena = null; }
    this.cam = this.field.cam; this.pendingTip = null; this.requesting = false; this.epiNext = this.epiEl = this.endList = null;
    Object.assign(document.body.dataset, { fight: '', coop: '', ending: '' });
    this.remote = null; this.tint = null; this.lightK = 1; this.weather = null; this.engage = 0;
    $('b-cut').hidden = true; $('ending').hidden = true;
  }
  drawTitle() {
    if (this.mode !== 'title') return;
    const d = this.store.load();
    const items = [];
    if (d) items.push({ id: 'continue-game', key: 'c', label: 'Continue', sub: `${chapterOf(d.stage)[1]} · Lv ${S.level(d)} · ${M.clock(d.secs)}`, act: () => this.begin(S.clone(d)) });
    items.push({ id: 'new-game', key: 'n', label: 'New Game', act: async () => {
      if (d && (await ask(this.panels, 'Begin anew?', 'Starting over replaces the chronicle saved on this device. Endings you have found are remembered.', Object.assign(['Keep my chronicle', { label: 'Start a new game', id: 'confirm-new' }], { cancel: 0 }))) !== 1) return;
      const n = S.newGame(); if (d) n.ends = d.ends; this.begin(n);
    } });
    if (d?.ends) items.push({ id: 'ng-plus', key: 'p', label: 'New Game+', sub: 'Keep levels, Aeons and relics', cls: 'hot', act: () => this.begin(S.newGamePlus(d)) });
    items.push({ id: 'quick-raid', key: 'r', label: 'Echo Raid', sub: 'Jump straight into a co-op boss fight', cls: 'combo', act: () => this.quickRaid() });
    items.push({ id: 'open-help', key: 'h', label: 'How to play', act: () => M.openHelp(this) });
    items.push({ id: 'open-settings', key: 's', label: 'Settings', act: () => M.openSettings(this) });
    this.titleList ??= new List($('title-menu'));
    this.titleList.o.cols = innerHeight <= 500 ? 2 : 1;
    this.titleList.set(items);
    setText($('title-note'), this.invite ? 'You have been invited to a party. Continue or start a raid to join your friend.' : ui.touch ? 'Touch controls ready · Best with sound on' : 'WASD move · E / Enter confirm · Esc menu · Best with sound on');
  }

  // ------------------------------------------------------------ session
  async begin(save, o = {}) {
    this.abort();
    const gen = this.gen;
    this.loads = (this.loads ?? 0) + 1; document.body.dataset.loads = this.loads;
    this.s = save; this.mem = {}; this.vit = {}; this.losses = {}; this.quick = !!o.quick; this.visiting = false; this.secAcc = 0;
    this.store.hold?.();
    this.setMode('scene');
    await this.fade(1, 0.35);
    if (gen !== this.gen) return;
    await this.wait(0.02);
    this.cine = null; this.fx.clear();
    const id = S.MAPLIST[save.map] ?? 'pass';
    this.field.load(id, 'start', save.x || save.y ? [save.x, save.y] : null);
    this.syncNet();
    if (o.then) return o.then();
    this.enterMap(true);
  }
  enterMap(first) {
    const sc = onArrive[this.field.id]?.(this.s);
    this.music(this.field.music);
    if (sc) { if (!['wake', 'ruin'].includes(sc)) this.fade(0, 0.6); else { this.fadeA = 1; $('fade').style.opacity = 1; } this.runScene(sc); return; }
    this.fade(0, 0.6); this.setMode('field'); this.placeCard(); this.refreshHud();
    if (first) this.save();
  }
  placeCard() {
    const e = $('place'), f = this.field;
    e.replaceChildren(h('small', f.mood.era ?? f.map.era), h('b', f.mood.name ?? f.map.name));
    this.placeT = 0.001;
  }
  save() {
    if (!this.s || this.quick || this.capture) return;
    const s = this.s;
    if (this.checkpoint && this.inScene) { this.store.save(this.checkpoint); return; }
    if (!this.visiting && this.field.p) { s.x = clamp(Math.round(this.field.p.x), 1, 4095); s.y = clamp(Math.round(this.field.p.y), 1, 4095); }
    this.store.save(this.visiting && this.home ? { ...S.clone(s), ...this.home } : S.clone(s));
  }
  partyChanged() { if (this.field.p && !this.field.solo) this.field.syncParty(false); }
  vitals(i) { return (this.vit[i] ??= { hp: 1, mp: 1, rv: 0 }); }
  healAll() { for (const k in this.vit) Object.assign(this.vit[k], { hp: 1, mp: 1 }); }
  needs(i, it) { const v = this.vitals(i); return (it.heal && v.hp < 1) || (it.mana && v.mp < 1); }
  useItem(i, it, free) {
    if (!free && !this.needs(i, it)) { this.sfx('buzz'); return; }
    const v = this.vitals(i), st = S.statsOf(this.s, i);
    if (it.heal) v.hp = Math.min(1, v.hp + Math.max(it.heal / st.hp, it.pct ?? 0));
    if (it.mana) v.mp = Math.min(1, v.mp + it.mana / st.mp);
    if (!free) this.s.items[it.i]--;
    this.sfx('heal');
  }
  openMenu(tab) { if (this.mode !== 'field' || this.panels.open) return; this.field.stopPath(); this.sfx('open'); $('emotes').hidden = true; M.openMenu(this, tab); }
  walkToObjective() {
    if (this.mode !== 'field') return;
    const o = this.field.objectiveSpot();
    if (o.x === undefined) return;
    const e = o.gate ?? this.field.ents.find(e => e.mark === 1 && Math.hypot(e.x - o.x, e.y - o.y) < 70);
    this.sfx('move');
    this.field.goTo(e ? e.x : o.x, e ? e.y : o.y, e);
  }
  tip(id) {
    const t = TIPS[id]; if (!t || this.autoplay || this.capture) return;
    if (this.seenTips.has(id)) return;
    this.seenTips.add(id);
    const parts = (ui.touch && t[1]) || t[0];
    if (id === 'battle') { this.pendingTip = parts; return; }
    if (this.arena) { this.arena.tip(parts); return; }
    this.toasts.tip(parts, 8);
  }

  // ------------------------------------------------------------ scenes
  async run(fn, o = {}) {
    if (this.inScene) return;
    const gen = this.gen;
    this.inScene = true; this.setMode('scene'); this.field.stopPath(); this.bufT = 0;
    show($('prompt'), false); $('emotes').hidden = true;
    this.checkpoint = this.visiting ? null : { ...S.clone(this.s), x: Math.round(this.field.p.x) || 1, y: Math.round(this.field.p.y) || 1 };
    this.dlg.canSkip = !o.noSkip; this.dlg.skipping = false;
    const d = this.director(gen);
    try { await fn(d); }
    catch (e) { if (e === ABORT || gen !== this.gen) return; console.error(e); this.errors = (this.errors ?? 0) + 1; document.body.dataset.errors = this.errors; }
    if (gen !== this.gen) return;
    const f = this.field;
    this.inScene = false; this.checkpoint = null; this.dlg.skipping = false; this.dlg.canSkip = false; this.dlg.clear();
    f.cast.clear(); f.hidden.clear(); f.solo = null; f.p.pose = null; f.p.alpha = 1; f.panTo(null);
    this.tint = null; this.lightK = 1; this.weather = null;
    if (this.cine) { this.cine = null; this.fx.clear(); }
    if (this.fadeA > 0) this.fade(0, 0.4);
    f.populate(); f.syncParty(false); f.grace = Math.max(f.grace, 0.8);
    this.music(f.music);
    this.setMode('field'); this.refreshHud(); this.save();
  }
  runScene(name) { return this.run(SCENES[name]); }
  interact(e) {
    const f = this.field, s = this.s;
    if (this.mode !== 'field' || !e) return;
    f.p.dir = dirOf(e.x - f.p.x, e.y - f.p.y, f.p.dir);
    if (e.t === 'chest') {
      if (S.opened(s, e.n)) return;
      S.open(s, e.n); this.sfx('chest');
      const got = S.give(s, ...e.loot);
      this.fx.burst(e.x, e.y - 10, 20, PAL.light, { sp: 70, up: 40, k: 'spark' });
      this.toast('Found ' + got, 'loot'); this.save();
      return;
    }
    if (e.home) { this.goHome(); return; }
    if (e.t === 'gate') { this.run(async d => { this.sfx('portal'); await d.timewarp(e.to, 'gate'); const sc = onArrive[e.to]?.(s); if (sc) await SCENES[sc](d); else this.placeCard(); }); return; }
    if (e.t === 'npc') { e.dir = dirOf(f.p.x - e.x, f.p.y - e.y, e.dir); e.to = null; }
    this.run(e.talk);
  }

  director(gen) {
    const g = this, f = this.field;
    const live = async p => { const v = await p; if (gen !== g.gen) throw ABORT; return v; };
    const fast = () => g.dlg.skipping || g.autoplay;
    const who = id => {
      if (id === 'player') return f.p;
      if (f.cast.has(id)) return f.cast.get(id);
      const i = f.party.findIndex(m => m.hero === id);
      if (i === 0) return f.p; if (i > 0) return f.party[i];
      return f.ents.find(e => e.id === id || e.look === id);
    };
    const px = v => v * 16;
    // Keep the dialogue box off the actors when the camera can't scroll further.
    const place = () => { const r = g.r, goal = f.clampCam(0, f.p.y - r.vh * 0.4).y; g.dlg.top = !g.cine && (f.p.y - goal) / r.vh > 0.7; };
    const d = {
      get s() { return g.s; }, get mem() { return g.mem; },
      say: (c, t) => (g.autoplay ? live(null) : (place(), live(g.dlg.say(c ? CAST[c] ?? { name: c } : null, t)))),
      choose: (c, t, o) => (g.autoplay ? live(g.autoChoice?.(t, o) ?? 0) : (place(), live(g.dlg.choose(c ? CAST[c] : null, t, o)))),
      narrate: l => (g.autoplay ? live(null) : live(g.dlg.narrate(l))),
      card: (a, b) => (g.autoplay ? live(null) : live(g.dlg.title(a, b))),
      wait: t => live(fast() ? null : g.wait(t)),
      actor(id, look, x, y, dir = 0) { const a = { id, look, x: px(x), y: px(y), dir, alpha: 1, anim: 0, z: 0 }; f.cast.set(id, a); return a; },
      walk(id, x, y, speed = 80) { const a = who(id); if (!a) return live(null); if (fast()) { a.dir = dirOf(px(x) - a.x, px(y) - a.y, a.dir); a.x = px(x); a.y = px(y); if (a === f.p) { f.syncParty(true); f.snapCam(); } return live(null); } return live(f.tween(a, px(x), px(y), { speed })); },
      jump(id, x, y) { const a = who(id); if (!a) return live(null); if (fast()) { a.x = px(x); a.y = px(y); return live(null); } return live(f.tween(a, px(x), px(y), { dur: 0.55, arc: 40 })); },
      face(id, dir) { const a = who(id); if (a) a.dir = dir; },
      pose(id, p) { const a = who(id); if (a) a.pose = p; },
      emote(id, s) { const a = who(id); if (a) { a.emote = { s, t: 1.5 }; if (s === '!') g.sfx('alert', { vol: 0.5 }); } },
      remove(id) { f.cast.delete(id); },
      alpha(id, v) { const a = who(id); if (a) a.alpha = v; },
      scale(id, k) { const a = who(id); if (a) a.k = k; },
      lift(id, z) { const a = who(id); if (a) a.z = z; },
      vanish(id) { const a = who(id); if (!a) return live(null); if (fast()) { f.cast.delete(id); return live(null); } rise(g.fx, a.x, a.y - 10, PAL.light, 30, 14); return live(new Promise(res => { a.fade = { k: 1.2, res }; }).then(() => f.cast.delete(id))); },
      puff(id) { const a = who(id); if (a) for (let i = 0; i < 16; i++) g.fx.p({ x: a.x, y: a.y - 14, vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 70, drag: 3, life: 0.7, s: 4, s1: 9, c: '#b090d0', add: false, k: 'smoke', a: 0.6, soft: true }); },
      hideHero(id) { if (id) f.hidden.add(id); else f.hidden.clear(); },
      solo(id, x, y) { f.solo = id; if (id) { f.p.x = px(x); f.p.y = px(y); f.p.dir = 0; } f.syncParty(true); },
      cam(x, y, t) { if (x === null) { f.panTo(null); return live(null); } return live(f.panTo(px(x), px(y), fast() ? 0 : t)); },
      fade: (to, t, c) => live(g.fade(to, fast() ? 0 : t, c ?? (to ? '#000' : undefined))),
      flash(c, t) { if (fast()) return live(null); g.fx.flash(c, 0.85, t); return live(g.wait(t * 0.6)); },
      shake(a) { if (!fast()) g.fx.shake(a); },
      glow(x, y, c, t) { g.fx.glowAt(px(x), px(y), c, 70, t); g.fx.glowAt(px(x), px(y), c, 40, t); swirl(g.fx, px(x), px(y), ['#ffffff', c], 30, t, 50); },
      tint(c, a) { g.tint = c ? [c, a] : null; },
      lights(k) { g.lightK = k; },
      splash(x, y) { for (let i = 0; i < 40; i++) g.fx.p({ x: px(x) + (Math.random() - 0.5) * 50, y: px(y), vx: (Math.random() - 0.5) * 120, vy: -80 - Math.random() * 120, g: 400, life: 0.8, s: 3, s1: 1, c: i % 2 ? '#c0e8ff' : '#70b0e0', add: false }); g.fx.ring(px(x), px(y), '#c0e8ff', 10, 60, 0.7); },
      petals() { g.weather = 'petals'; for (let i = 0; i < 50; i++) g.fx.p({ x: f.p.x + (Math.random() - 0.5) * 200, y: f.p.y - 120 - Math.random() * 60, vx: 10, vy: 30 + Math.random() * 20, life: 4, s: 2, s1: 2, c: i % 2 ? '#ff7090' : '#ffc0d0', add: false, wob: Math.random() * 6 }); },
      async portal(x, y) {
        if (fast()) return live(null);
        const X = px(x), Y = px(y);
        g.fx.add(6, (c, u) => drawGate(c, X, Y, '#70d0ff', g.time, Math.min(1, u * 10) * 1.3), {});
        swirl(g.fx, X, Y - 18, PAL.time, 40, 1, 60, { inward: 1 }); g.fx.light(X, Y - 18, '#60c0ff', 120, 5);
        await live(g.wait(0.9));
      },
      async warp(id, sp) { await live(g.loadMap(id, sp)); },
      async timewarp(id, sp) {
        g.visiting = false;
        if (!fast()) {
          g.sfx('warp'); g.fx.flash('#c0e8ff', 0.8, 0.4);
          await live(g.wait(0.15));
          const order = ['sky', 'vale', 'hearth', 'opera', 'pass', 'ruin', 'ash'];
          g.cine = new Cinema(g, 'warp', { heroes: g.s.party.map(i => HEROES[i].id), back: order.indexOf(id) < order.indexOf(f.id) });
          await live(g.fade(0, 0.2));
          await live(g.wait(1.3));
          await live(g.fade(1, 0.25, '#e0f4ff'));
        }
        g.cine = null;
        await live(g.loadMap(id, sp));
        g.music(f.music);
        await live(g.fade(0, fast() ? 0 : 0.6));
      },
      async vision(kind) { g.cine = new Cinema(g, kind); g.music('tension'); g.sfx('rumble'); await live(g.fade(0, fast() ? 0 : 0.8)); if (!fast()) await live(g.wait(2.2)); },
      async endVision() { await live(g.fade(1, fast() ? 0 : 0.6, '#000')); g.cine = null; g.fx.clear(); g.music(f.music); await live(g.fade(0, fast() ? 0 : 0.6)); },
      async flight() { if (fast()) return live(null); g.cine = new Cinema(g, 'flight'); g.music('hero'); await live(g.fade(0, 0.6)); await live(g.wait(5)); },
      music(n) { g.music(n); },
      sfx(n) { if (!fast()) g.sfx(n); },
      async fight(id) { g.dlg.skipping = false; await live(g.storyFight(id, gen)); },
      raid: () => live(g.doRaid(gen)),
      join(id, quiet, force) {
        const had = S.inRoster(g.s, id);
        S.recruit(g.s, id, force || (!had && g.s.stage < ST.RUIN && id === 'isolde'));
        f.syncParty(false);
        if (!had) { g.sfx('join'); g.toast(`${HERO[id].name} joins the party!`, 'big', 3.2); }
      },
      force(id) { S.recruit(g.s, id, true); f.syncParty(false); },
      lead(id) { S.recruit(g.s, id, true); S.swapIn(g.s, 0, HERO[id].i); f.syncParty(false); },
      give(what, n = 1) { const t = S.give(g.s, what, n); const big = AEONS.some(a => a.id === what); g.sfx(big ? 'level' : 'item'); g.toast('Received ' + t, big ? 'big' : 'loot', big ? 3.5 : 3); },
      stage(n) { g.s.stage = n; },
      tip: id => g.tip(id),
      toast: t => g.toast(t),
      async refresh() { f.bakeScene(); f.populate(); },
      heal: () => g.healAll(),
      save() { g.checkpoint = { ...S.clone(g.s), x: Math.round(f.p.x), y: Math.round(f.p.y) }; g.save(); },
      shop: stock => (g.autoplay ? live(null) : live(M.openShop(g, stock))),
      drop(id) { if (id === 'catFollow') { f.pet = null; return; } f.ents = f.ents.filter(e => e.id !== id); f.solids = f.ents.filter(e => e.solid); },
      follow() { f.pet = { x: f.p.x, y: f.p.y, dir: 3, anim: 0 }; },
      async ending(e) { await live(g.ending(e, gen)); throw ABORT; },
    };
    return d;
  }
  async loadMap(id, sp, pos) {
    await this.wait(0.01); // let the fade paint before the bake
    this.fx.clear(); this.tint = null; this.lightK = 1; this.weather = null;
    this.field.load(id, sp, pos);
    const f = this.field;
    if (this.mem.cat && !S.has(this.s, 'cat') && id === 'hearth') f.pet = { x: f.p.x, y: f.p.y, dir: 3, anim: 0 };
    // A guest in someone else's chapter sees the land, not its story.
    if (this.visiting) { f.ents = []; f.ents.push({ t: 'gate', id: 'home', to: S.MAPLIST[this.home.map], x: f.p.x, y: f.p.y + 4, hx: 0, hy: 0, anim: 0, home: 1 }); f.solids = []; }
  }

  // ------------------------------------------------------------ battles
  setup(id, o = {}) {
    const s = this.s, F = FIGHT[id], lv = S.level(s);
    let party = s.party.map(i => { const v = this.vitals(i); return { h: i, lv, hp: F.boss ? 1 : v.hp, mp: F.boss ? 1 : Math.max(0.5, v.mp), rv: v.rv, aeon: S.aeonOf(s, i), relic: s.rel[i], spells: s.spells[i] }; });
    if (F.strider) party = [{ h: 0, lv, aeon: -1 }, { h: 0, lv, aeon: -1, skin: 'dunn' }, { h: 0, lv, aeon: -1, skin: 'pell' }];
    const ease = feel.adaptive ? Math.min(T.adaptiveMax, (this.losses[id] ?? 0) * T.adaptiveStep) : 0;
    const setup = { fight: id, seed: o.seed ?? ((Math.random() * 2 ** 31) | 0), party, items: s.items, gear: s.gear, assist: this.opts.assist, ease: F.final === 3 ? 0 : ease, plus: s.plus, ...o.extra };
    if (id === 'final2' && S.has(s, 'spared')) setup.hpMul = 0.85;
    return setup;
  }
  fightMusic(F) { return F.final ? 'final' : F.foes[0] === 'b_inkwell' ? 'inkwell' : F.boss ? 'boss' : 'battle'; }
  get teachTiming() { return this.timings < 4; }
  onTiming() { this.timings++; }
  onCharge() { this.tip('charge'); }
  onMenu(a) { if (a.actor.rv >= 100) this.tip('limit'); }
  onCommand(a) { this.cmds = (this.cmds ?? 0) + 1; document.body.dataset.cmds = this.cmds; if (a.tipText && ++a.tipUses > 1) a.tip(null); }
  onVictory() { if (this.arena.F.final !== 1) this.music('victory', 0.2); else this.music(null, 1); }
  onDefeat() { this.music('defeat', 0.3); }

  async encounter(e) {
    const gen = this.gen;
    this.setMode('scene');
    e.emote = { s: '!', t: 1 };
    const r = await this.battle(e.fight, { foeAt: { x: e.x, y: e.y }, canFlee: true });
    if (gen !== this.gen) return;
    if (r === 1) S.win(this.s, e.n);
    if (r === 2) { await this.defeat(gen, false); return; }
    this.field.populate(); this.field.grace = r === 3 ? 3 : T.ambushGraceSec;
    if (r === 3) { e.x = e.hx; e.y = e.hy; }
    this.music(this.field.music); this.setMode('field'); this.refreshHud(); this.save();
  }
  async storyFight(id, gen) {
    for (;;) {
      const r = await this.battle(id, { story: true });
      if (gen !== this.gen) throw ABORT;
      if (r === 1) return;
      if (r === 3) { this.retreat(); throw ABORT; }
      const c = await this.defeat(gen, true, id);
      if (gen !== this.gen) throw ABORT;
      if (c === 'retreat') { this.retreat(); throw ABORT; }
    }
  }
  async defeat(gen, story, id) {
    const early = FIGHT[id]?.final === 3;
    const opts = story ? [{ label: 'Try again', sub: early ? 'The full might of Erebon awaits.' : 'Your resolve hardens. The foe will be a little weaker.', id: 'retry' }, ...(this.opts.assist || early ? [] : [{ label: 'Retry with Story assist', sub: 'Take less damage and deal more. Change it any time in Settings.' }]), { label: early ? 'Step back from the bell' : 'Return to before this scene', id: 'retreat' }]
      : [{ label: 'Rise again', sub: 'Return to the entrance of this area, restored.', id: 'retry' }];
    const c = this.autoplay ? 0 : await ask(this.panels, 'The song falters…', 'But no ending is final while someone remembers.', opts);
    if (gen !== this.gen) return;
    this.healAll();
    if (!story) { await this.fade(1, 0.4, '#000'); await this.loadMap(this.field.id, 'gate'); this.music(this.field.music); this.setMode('field'); this.refreshHud(); this.fade(0, 0.5); return; }
    const label = opts[c].id;
    if (label === 'retreat') return 'retreat';
    if (c === 1) this.setOpt('assist', true);
    return 'retry';
  }
  retreat() {
    const cp = this.checkpoint ?? S.clone(this.s), losses = this.losses;
    return this.begin(cp, { then: () => {
      this.losses = losses;
      const f = this.field, inside = (x, y, pad) => f.ents.some(e => e.t === 'trig' && (Math.hypot(e.x - x, e.y - y) < e.r * 16 + pad || [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => e.zone?.((x + i * pad) / 16, (y + j * pad) / 16))));
      // step back out of the trigger that started the scene
      if (inside(f.p.x, f.p.y, 8)) {
        const seen = flood(f.map, f.p.x, f.p.y); let best = null, bd = 1e9;
        for (let c = 0; c < seen.length; c++) if (seen[c]) { const [x, y] = cellPos(f.map, c), d = Math.hypot(x - f.p.x, y - f.p.y); if (d < bd && !inside(x, y, 28)) { bd = d; best = [x, y]; } }
        if (best) f.load(f.id, 'start', best);
      }
      this.enterMap(true);
    } });
  }

  // Runs one battle to completion and returns 1 win, 2 loss, 3 fled.
  async battle(id, o = {}) {
    const gen = this.gen, F = FIGHT[id], f = this.field;
    this.setMode('engage');
    this.sfx('engage'); this.fx.flash('#ffffff', 0.5, 0.3);
    this.music(this.fightMusic(F), 0.2);
    this.engage = 0.001;
    if (!this.autoplay) await this.wait(T.engageFreezeSec);
    if (gen !== this.gen) throw ABORT;

    let src = o.src;
    if (!src && !F.strider && this.net?.online && this.net.mates.some(m => m.busy === BUSY.free)) {
      const ease = Math.round(Math.min(T.adaptiveMax, (this.losses[id] ?? 0) * T.adaptiveStep) * 100);
      src = await this.requestFight(OP.fight, F.i, ease);
      if (gen !== this.gen) throw ABORT;
    }
    if (!src) src = localSource(B.createBattle(this.setup(id, o)));
    const b = await this.play(src, o);
    if (gen !== this.gen) throw ABORT;
    src = src.fallback ?? src;
    const over = b.over;
    if (over === 2) this.losses[id] = (this.losses[id] ?? 0) + 1; else if (over === 1) this.losses[id] = 0;
    await this.settle(src, o);
    if (gen !== this.gen) throw ABORT;
    this.endArena();
    return over;
  }
  play(src, o = {}) {
    const f = this.field;
    return new Promise(res => {
      this.engage = 0;
      const party = f.party.map((m, i) => (i ? { x: m.x, y: m.y } : { x: f.p.x, y: f.p.y }));
      this.arena = new Arena(this, src, { x: o.x ?? f.p.x, y: o.y ?? f.p.y, at: o.at, party: o.guest ? null : party, foeAt: o.foeAt, speed: this.opts.speed, auto: this.autoplay || (this.opts.auto && !o.manual), quick: this.autoplay, story: !!o.story, from: o.from ?? 0, done: res });
      this.arenaDone = res;
      this.toasts.hideTip();
      if (this.pendingTip) { this.arena.tip(this.pendingTip); this.pendingTip = null; }
      else if (F0(src) === 'f1') this.tip('combo');
      if (this.autoplay) this.arena.speed = 8;
      this.cam = { ...f.cam };
      this.setMode('battle');
      document.body.dataset.fight = FIGHTS[src.b.f].id;
      document.body.dataset.coop = src.remote ? '1' : '';
    });
  }
  endArena() {
    if (!this.arena) return;
    this.arena.destroy(); this.arena = null; this.remote = null;
    Object.assign(this.field.cam, this.cam); this.cam = this.field.cam;
    this.fx.decals.length = 0; this.fx.nums.length = 0;
    document.body.dataset.fight = ''; document.body.dataset.coop = '';
    this.setMode('scene');
  }
  async settle(src, o) {
    const b = src.b, s = this.s, F = FIGHTS[b.f];
    if (b.stats.heaves && F.id === 'b4' && b.over === 1) S.flag(s, 'suplex');
    const mine = b.units.filter(u => u.side === 0 && (!src.remote || u.owner === this.net?.seat));
    if (!F.strider && !src.remote && !src.carried && !F.raid) for (const u of mine) Object.assign(this.vitals(u.h), { hp: clamp(Math.max(u.hp / u.mhp, 0.1) + T.postBattleHealFrac, 0.5, 1), mp: clamp(u.mp / u.mmp + T.postBattleMpFrac, 0.4, 1), rv: Math.round(u.rv) });
    const lv0 = S.level(s), frac = () => { const l = S.level(s); return l >= MAX_LEVEL ? 1 : (s.xp - xpFor(l)) / xpStep(l); }, x0 = frac();
    const rew = o.guest || F.raid ? guestReward(b, lv0) : B.rewards(b);
    const rec = src.remote || src.carried ? { ...b, used: ITEMS.map(() => 0), loot: [] } : b;
    const fought = src.remote || src.carried || F.raid ? s.party : mine.map(u => u.h);
    const out = S.settle(s, rec, rew, F.strider ? [] : fought);
    if (b.over !== 1) return out;
    this.wins = (this.wins ?? 0) + 1; document.body.dataset.wins = this.wins;
    if (out.levels) this.healAll();
    const notes = [...out.learned, ...out.loot.map(l => 'Spoils: ' + l), ...(o.notes?.(out) ?? [])];
    if (F.endAt || this.autoplay || o.silent) { for (const n of out.learned) this.toast(n, 'loot'); return out; }
    const rows = o.rows ?? [['Experience', out.xp], ['Gold', out.gold], ['Time', `${Math.floor(b.t / 60)}:${String(Math.floor(b.t % 60)).padStart(2, '0')}`]];
    if (b.stats.combos) rows.push(['Combos', b.stats.combos]);
    if (b.stats.reso) rows.push(['Resonance', b.stats.reso]);
    if (b.stats.perfects) rows.push(['Perfect strikes', b.stats.perfects]);
    if (b.stats.breaks) rows.push(['Breaks', b.stats.breaks]);
    $('battle').classList.add('done');
    await M.showResults(this, { title: o.title, rows, levels: out.levels, level: out.level, notes, xp: this.quick ? undefined : frac(), xp0: x0 });
    return out;
  }
  async pauseBattle() {
    const a = this.arena; if (!a || this.panels.open || a.phase === 'end') return;
    this.sfx('open');
    const remote = a.src.remote;
    const opts = [{ label: 'Resume', id: 'resume' }, { label: 'Settings' }, { label: 'How to play' }];
    const host = remote && a.src.hosting && !a.F.raid;
    if (host) opts.push({ label: 'Continue alone', sub: 'Leave the shared battle and finish this fight offline.' });
    else if (remote) opts.push({ label: 'Leave this battle', sub: 'Your allies fight on without you.' });
    else if (a.F.raid) opts.push({ label: 'Withdraw from the raid' });
    else opts.push({ label: 'Quit to title', sub: 'Progress up to your last save is kept.' });
    const c = await ask(this.panels, remote ? 'Battle menu' : 'Paused', remote ? 'The battle continues while this menu is open.' : '', Object.assign(opts, { cancel: 0 }));
    if (this.arena !== a) return;
    if (c === 1) M.openSettings(this);
    if (c === 2) M.openHelp(this);
    if (c === 3) {
      if (host && a.src.remote) { this.net.command(OP.quit, a.src.id); this.dropToLocal('Continuing the battle alone.'); }
      else if (remote) { this.net.command(OP.quit, a.src.id); this.leftFight = a.src.id; a.src.left = true; a.b.over = 3; this.arenaDone(a.b); }
      else if (a.F.raid) { a.b.over = 3; this.arenaDone(a.b); }
      else this.toTitle();
    }
  }

  // ------------------------------------------------------------ co-op
  syncNet() { if (!this.net) return; if (this.opts.online && this.s && !this.autoplay) this.net.start(); else this.net.stop(); this.refreshHud(); }
  netState() {
    const f = this.field, s = this.s; if (!s || !f.p) return null;
    const [a, b, c] = s.party;
    const busy = this.arena || this.mode === 'engage' ? BUSY.fight : this.mode === 'field' && !this.panels.open ? BUSY.free : BUSY.busy;
    return { p: [Math.max(0, S.MAPLIST.indexOf(f.id)), clamp(Math.round(f.p.x), 0, 2047), clamp(Math.round(f.p.y), 0, 2047), f.p.dir & 3, f.p.moving ? 1 : 0, a, S.level(s), busy],
      k: [s.eq[a], s.rel[a], s.spells[a] & 0xfff, s.gear, b === undefined ? 0 : b + 1, c === undefined ? 0 : c + 1, (s.plus ? FL.plus : 0) | (this.opts.assist ? FL.assist : 0) | (this.opts.open || this.hosting ? FL.open : 0)] };
  }
  requestFight(op, a = 0, b = 0) {
    return new Promise(res => {
      let done = false; const fin = v => { if (!done) { done = true; this.requesting = false; res(v); } };
      this.requesting = true;
      const ok = this.net.command(op, a, b, 0, 0, me => {
        if (done) { if (me?.f && !this.remote) { this.leftFight = me.f; this.net.command(OP.quit, me.f); } return; }
        const f = me?.f && this.net.fight(me.f); fin(f && !f.b.o ? (this.remote = remoteSource(this.net, f)) : null);
      });
      if (!ok) fin(null); else setTimeout(() => fin(null), 2500);
    });
  }
  onNet() { this.refreshHud(); this.panels.top?.live?.(); }
  // A brief drop (or a glance at another tab) keeps the seat; a long one carries the fight on locally.
  onNetLost() { show($('invite'), false); this.askFrom = 0; }
  onPeer(p, joined) { if (joined) this.greet(p); }
  greet(p) { if (this.time - (this.peerToast ?? -99) > 30) { this.peerToast = this.time; this.toast(`${p.name} is travelling this timeline. ${ui.touch ? 'Tap the online count' : 'Press T'} to link parties.`, 'live', 4.5); } }
  emote(i) { if (this.mode !== 'field' || !EMOTES[i]) return; this.field.p.emote = { s: EMOTES[i], t: 2.5 }; this.net?.emote(i); this.sfx('move'); }
  inviteURL() { this.hosting = true; this.net.send(true); return `${location.origin}${location.pathname}?join=${this.net.roomId.slice(0, 8)}.${this.net.seat}`; }
  onWorld(w, before, first) {
    const n = this.net, me = n.me; if (!me) return;
    if (first && n.peers.size && !this.quick && !this.invite) this.greet([...n.peers.values()][0]);
    if (this.remote) this.remote.sync();
    if (this.remote?.gone && this.arena && !this.arena.done) this.dropToLocal();
    if (this.invite && n.room) {
      const [rid, seat] = this.invite; this.invite = null;
      if (n.roomId.startsWith(rid) && w.seats[seat]) n.command(OP.ask, seat);
      else this.toast('That invitation has faded. Find your friend under Travellers.', 'live', 4);
    }
    const was = before?.seats[n.seat]?.g ?? 0;
    const sig = JSON.stringify([Object.entries(w.seats).map(([k, v]) => [k, v.g, v.f]), w.asks, n.peers.size]);
    if (sig !== this.netSig) {
      this.netSig = sig;
      if (!first && me.g && (!was || Object.keys(w.seats).some(k => w.seats[k].g === me.g && before.seats[k]?.g !== me.g))) { this.sfx('link'); this.toast(`Linked with ${n.mates.map(m => m.name).join(' & ')}. Battles are now shared.`, 'live', 4); }
      if (!first && was && !me.g) this.toast('Your party link has ended.', 'live');
      this.refreshHud(); this.panels.top?.live?.();
    }
    // incoming link request
    const q = w.asks.find(a => a[1] === n.seat);
    if ((q?.[0] ?? 0) !== (this.askFrom ?? 0)) {
      this.askFrom = q?.[0] ?? 0;
      const e = $('invite'); show(e, !!q);
      if (q) {
        this.sfx('link');
        const reply = yes => { n.command(OP.accept, q[0], yes ? 1 : 0); e.hidden = true; };
        e.replaceChildren(h('div', `${n.nameOf(q[0])} wants to link parties and fight together.`), h('div.row.end', h('button.btn', { type: 'button', on: { click: () => reply(false) } }, 'Decline'), h('button.btn.primary', { type: 'button', id: 'accept-link', on: { click: () => reply(true) } }, 'Accept')));
      }
    }
    // pulled into an ally's battle
    if (me.f && !this.remote && !this.requesting && !this.arena && me.f !== this.leftFight) {
      const f = n.fight(me.f);
      if (f && !f.b.o) {
        if (this.mode === 'field') this.guestFight(f);
        else if (this.mode !== 'engage') { this.leftFight = me.f; n.command(OP.quit, me.f); }
      }
    }
  }
  // If the link drops mid-battle, carry the same fight on locally.
  dropToLocal(msg = 'Connection lost. Continuing the battle offline.') {
    const src = this.remote, a = this.arena; if (!src || !a) return;
    this.remote = null; this.leftFight = src.id;
    if (src.b.over) return;
    const old = src.b, F = FIGHTS[old.f];
    const b = B.createBattle({ fight: old.f, lv: old.lv, seed: 7 + old.evn, party: old.units.filter(u => !u.side).map(u => ({ h: u.h, lv: u.lv, hp: u.hp / u.mhp, mp: u.mp / u.mmp, rv: u.rv, aeon: u.aeon, relic: u.relic, spells: u.spells })), items: old.items, assist: old.assist });
    b.units.forEach((u, i) => { const o = old.units[i]; Object.assign(u, { hp: o.hp, mhp: o.mhp, atb: o.atb }); if (!u.side) { Object.assign(u, { str: o.str, mag: o.mag, def: o.def, res: o.res, summoned: o.summoned, ascended: o.ascended }); if (o.owner !== this.net.seat && !src.mine(o)) { u.ally = 1; u.auto = 1; u.allyName = 'Ally'; } } });
    if (!b.units.some(u => !u.side && !u.ally)) for (const u of b.units) if (!u.side) { u.ally = 0; u.auto = 0; }
    Object.assign(b.stats, old.stats); b.t = old.t; b.hold = 1;
    const loc = localSource(b); loc.carried = true; loc.share = src.share; loc.wasRemote = true;
    if (F.raid) b.raid = { scale: 1 };
    a.src = loc; a.b = b; a.seen = 0; a.pending.clear(); a.closeMenu(); a.views.forEach((v, i) => (v.u = b.units[i]));
    if (a.auto) a.setAuto(true, true);
    show($('b-speed'), true); show($('b-raid'), false);
    src.fallback = loc;
    document.body.dataset.coop = '';
    this.toast(msg, 'live');
  }
  async guestFight(f) {
    const gen = this.gen, F = FIGHTS[f.b.f];
    this.panels.clear(); this.field.stopPath();
    const src = (this.remote = remoteSource(this.net, f));
    this.setMode('engage');
    this.toast(`Joining ${this.net.nameOf(f.host)} in battle!`, 'live');
    const back = { id: this.field.id, x: this.field.p.x, y: this.field.p.y };
    const there = F.raid ? 'spire' : S.MAPLIST[f.m];
    const moved = there && there !== this.field.id;
    try {
      if (moved) { await this.fade(1, 0.25, '#000'); if (gen !== this.gen) return; await this.loadMap(there, 'gate', F.raid ? [352, 200] : [f.x, f.y]); this.fade(0, 0.25); }
      if (F.raid) await this.raidRun(src, gen);
      else {
        this.music(this.fightMusic(F), 0.2); this.sfx('engage');
        await this.play(src, { guest: true, x: f.x, y: f.y, from: f.b.t > 3 ? f.b.n : 0 });
        if (gen !== this.gen) return;
        const end = src.fallback ?? src;
        if (src.left) end.b.over = 3;
        await this.settle(end, { guest: true });
        if (gen !== this.gen) return;
        this.endArena();
        if (end.b.over === 2) this.toast('Your allies were driven back.', 'live');
      }
      if (gen !== this.gen) return;
      if (moved) { await this.fade(1, 0.25, '#000'); await this.loadMap(back.id, 'gate', [back.x, back.y]); if (gen !== this.gen) return; this.fade(0, 0.3); }
      this.music(this.field.music); this.setMode('field'); this.refreshHud(); this.save();
    } catch (e) { if (e !== ABORT) throw e; }
  }
  async visit(q) {
    const id = S.MAPLIST[q.map]; if (!id || this.mode !== 'field') return;
    if (!this.visiting) this.home = { map: this.s.map, x: Math.round(this.field.p.x), y: Math.round(this.field.p.y) };
    const gen = this.gen; this.setMode('scene');
    await this.fade(1, 0.3, '#c0e8ff'); if (gen !== this.gen) return;
    this.visiting = S.MAPLIST[this.home.map] !== id;
    await this.loadMap(id, 'gate', [q.tx + 16, q.ty]); if (gen !== this.gen) return;
    this.music(this.field.music); this.setMode('field'); this.placeCard(); this.refreshHud(); this.fade(0, 0.4);
  }

  async goHome() {
    const gen = this.gen, hm = this.home; this.setMode('scene');
    await this.fade(1, 0.3, '#c0e8ff'); if (gen !== this.gen) return;
    this.visiting = false;
    await this.loadMap(S.MAPLIST[hm.map], 'gate', [hm.x, hm.y]); if (gen !== this.gen) return;
    this.music(this.field.music); this.setMode('field'); this.placeCard(); this.refreshHud(); this.fade(0, 0.4);
  }

  // ------------------------------------------------------------ the Echo raid
  raid() { if (this.mode === 'field') this.run(d => d.raid(), { noSkip: true }); }
  async quickRaid() {
    const saved = this.store.load();
    const pickFrom = [0, 1, 2, 3, 4];
    const c = await ask(this.panels, 'Echo Raid', 'Choose the hero you will lead against the Echo of Erebon. Other travellers join as they arrive.', Object.assign([...pickFrom.map(i => ({ label: HEROES[i].name, sub: HEROES[i].title, id: 'pick-' + HEROES[i].id })), 'Back'], { cancel: 5 }));
    if (c > 4 || this.mode !== 'title') return;
    const s = S.newGame();
    const lv = Math.max(10, saved ? S.level(saved) : 10);
    Object.assign(s, { stage: ST.DONE, xp: xpFor(lv), gear: 3, roster: 31, aeons: 63, relics: 0b11111110, items: [5, 3, 3, 3, 1, 2], map: S.MAPLIST.indexOf('still') });
    const rest = [3, 2, 0, 4, 1].filter(i => i !== c);
    s.party = [c, rest[0], rest[1]];
    s.party.forEach((i, k) => { s.eq[i] = [6, 1, 3][k]; s.rel[i] = [7, 5, 6][k]; });
    this.begin(s, { quick: true, then: async () => {
      const gen = this.gen;
      this.fade(0, 0.3);
      // give the connection a moment so friends land in the same fight
      for (let i = 0; i < 20 && this.opts.online && this.net?.client && !this.net.online; i++) await this.wait(0.1);
      if (this.net?.online) await this.wait(0.4);
      for (;;) {
        if (gen !== this.gen) return;
        if (!this.arena && this.mode !== 'engage') { this.setMode('scene'); try { await this.doRaid(gen); } catch (e) { if (e === ABORT) return; throw e; } }
        else { while (this.mode !== 'field' && gen === this.gen) await this.wait(0.2); }
        if (gen !== this.gen) return;
        this.music('still');
        const k = await ask(this.panels, 'Echo Raid', this.lastRaid ?? 'The rift hums quietly.', [{ label: 'Fight again', id: 'again' }, { label: 'Return to title', id: 'leave' }]);
        if (gen !== this.gen) return;
        if (k === 1) return this.toTitle();
      }
    } });
  }
  async doRaid(gen) {
    const back = { id: this.field.id, x: this.field.p.x, y: this.field.p.y };
    this.setMode('engage');
    await this.fade(1, 0.3, '#000'); if (gen !== this.gen) throw ABORT;
    await this.loadMap('spire', 'gate', [352, 230]); if (gen !== this.gen) throw ABORT;
    this.fade(0, 0.3);
    let src = null;
    if (this.net?.online) { this.net.send(true); src = await this.requestFight(OP.raid); if (gen !== this.gen) throw ABORT; }
    if (!src) src = this.localRaid();
    await this.raidRun(src, gen);
    if (this.quick) return;
    await this.fade(1, 0.3, '#000'); if (gen !== this.gen) throw ABORT;
    await this.loadMap(back.id, 'gate', [back.x, back.y]);
    this.fade(0, 0.3);
  }
  localRaid() {
    const setup = this.setup('raid', { extra: { hpMul: 1.3, ease: 0, items: RAID_ITEMS, gear: Math.max(RAID.minGear, this.s.gear) } });
    const taken = setup.party.map(p => p.h);
    for (const hh of [3, 2, 4, 0, 1]) if (setup.party.length < 3 && !taken.includes(hh)) { taken.push(hh); setup.party.push({ h: hh, lv: S.level(this.s), aeon: -1, auto: 1 }); }
    raidKit(setup.party);
    const b = B.createBattle(setup);
    b.units.forEach(u => { if (!u.side && u.auto) { u.ally = 1; u.allyName = 'Ally'; } });
    b.hold = 1;
    const src = localSource(b), boss = b.units.find(u => u.side);
    let acc = 0, mine = 0, theirs = 0;
    const tick = src.tick;
    src.tick = (dt, hold) => {
      const before = b.stats.dmg; tick(dt, hold); mine += b.stats.dmg - before;
      if (b.over) return;
      acc += dt;
      // wandering allies in other timelines chip in
      if (acc > 4) { acc = 0; const d = Math.round(boss.mhp * 0.025); if (boss.hp - d > boss.mhp * 0.05) { boss.hp -= d; theirs += d; src.echoes.push(BOTS[(Math.random() * BOTS.length) | 0]); } }
      src.share = mine / Math.max(1, mine + theirs);
    };
    src.echoes = []; src.share = 0.5;
    src.raidText = () => `Echo Raid · ${BOTS.length} wandering allies strike from other timelines`;
    return src;
  }
  async raidRun(src, gen) {
    this.store.start?.('raid-v1');
    this.music('final', 0.2); this.sfx('roar');
    this.setMode('engage');
    await this.play(src, { at: [352, 190], guest: true, from: src.b.t > 3 ? src.b.evn : 0 });
    if (gen !== this.gen) throw ABORT;
    const end = src.fallback ?? src, b = end.b;
    if (b.over === 1) {
      const score = raidScore(b, end.share ?? 0.5);
      this.lastRaid = `Victory! Raid score ${score.toLocaleString()}.`;
      const notes = [];
      if (!this.quick) {
        if (!S.has(this.s, 'raidWon')) { S.flag(this.s, 'raidWon'); notes.push('First clear: ' + S.give(this.s, 'elixir', 2)); const r = ['prism', 'aegis', 'ribbon', 'hourglass'].find(id => !this.hasRelic(id)); if (r) notes.push('Spoils: ' + S.give(this.s, r)); }
        else notes.push('Spoils: ' + S.give(this.s, 'hi', 2));
      }
      const rew = guestReward(b, S.level(this.s));
      await this.settle(end, { title: 'Echo Vanquished', rows: [['Raid score', score], ['Your share', Math.round((end.share ?? 0) * 100), '%'], ...(this.quick ? [] : [['Experience', rew.xp], ['Gold', rew.gold]])], notes: () => notes });
      if (gen !== this.gen) throw ABORT;
      this.store.finish?.(this.opts.assist && !src.remote ? null : score);
    } else {
      this.store.finish?.(null);
      this.lastRaid = b.over === 2 ? 'The Echo overwhelmed your party. Gather yourselves and strike again.' : 'You withdrew from the rift.';
      if (!this.quick) this.toast(this.lastRaid, 'live', 4);
    }
    this.store.hold?.();
    this.endArena();
  }
  hasRelic(id) { return !!((this.s.relics >> RELICS.findIndex(r => r.id === id)) & 1); }

  // ------------------------------------------------------------ ending
  async ending(e, gen) {
    const s = this.s;
    s.ends |= 1 << e; s.score = Math.min(9999999, s.score + [2000, 3000, 6000, 10000, 2500][e]);
    const cp = this.checkpoint ?? S.clone(s);
    // The saved chronicle returns to just before the finale, remembering the ending.
    const keep = { ...cp, ends: s.ends, score: s.score, secs: s.secs };
    if (keep.stage === ST.SPIRE) { keep.stage = ST.GATHER; keep.map = S.MAPLIST.indexOf('still'); keep.x = keep.y = 0; }
    this.store.save(keep);
    this.net?.stop();
    this.dlg.clear(); this.dlg.skipping = false;
    await this.fade(1, 0.8, e >= 2 ? '#fff' : '#000'); if (gen !== this.gen) throw ABORT;
    this.inScene = false; this.setMode('ending');
    document.body.dataset.ending = e;
    this.cine = new Cinema(this, 'ending', { heroes: S.rosterOf(s).map(i => HEROES[i].id), sad: e === 1 });
    this.music(e === 1 ? 'sorrow' : e === 0 || e === 4 ? 'jubilee' : 'ending');
    this.fade(0, 1.5);
    const root = $('ending'); root.hidden = false;
    const lines = epilogue(s, e);
    const box = h('div.epi', { role: 'button', tabIndex: -1, id: 'epi' });
    root.replaceChildren(h('div.kick', `Ending ${e + 1} of ${ENDINGS.length}`), h('h2', ENDINGS[e].title), box);
    for (const l of lines) {
      if (this.autoplay) break;
      box.textContent = l; this.epiT = 0; this.epiEl = box;
      await new Promise(res => { this.epiNext = res; root.onclick = () => { if (this.epiT > 0.5) res(); }; });
      if (gen !== this.gen) throw ABORT;
    }
    this.epiNext = null; this.epiEl = null; root.onclick = null;
    const found = ENDINGS.filter((_, i) => (s.ends >> i) & 1).length;
    const choice = await new Promise(res => {
      const list = h('div');
      this.endList = new List(list);
      this.endList.set([{ id: 'end-plus', label: 'New Game+', sub: 'Replay with your levels, Aeons and relics', cls: 'hot', act: () => res(0) }, { id: 'end-cont', label: 'Return to before the finale', act: () => res(1) }, { id: 'end-title', label: 'Title screen', act: () => res(2) }]);
      root.replaceChildren(h('div.kick', 'The End'), h('h2', 'Aeon Requiem'), h('div.win', h('div.tally', h('span.dim', 'Ending'), h('b', ENDINGS[e].title), h('span.dim', 'Endings found'), h('b', `${found} / ${ENDINGS.length}`), h('span.dim', 'Time'), h('b', M.clock(s.secs)), h('span.dim', 'Level'), h('b', S.level(s)), h('span.dim', 'Valor'), h('b', s.score.toLocaleString())), list));
      if (this.autoplay) this.onEnding?.(e);
    });
    root.hidden = true; this.endList = null; document.body.dataset.ending = '';
    this.s = null;
    if (choice === 0) this.begin(S.newGamePlus(keep)); else if (choice === 1) this.begin(keep); else this.toTitle();
  }

  // ------------------------------------------------------------ input
  key(k, raw) {
    if (this.panels.open) { this.panels.top.key(k); return; }
    if (this.mode === 'title') { this.titleList?.key(k); return; }
    if (this.mode === 'ending') { if (this.endList) this.endList.key(k); else if ((k === 'ok' || k === 'back') && this.epiT > 0.4) this.epiNext?.(); return; }
    if (this.dlg.open) { this.dlg.key(k); return; }
    if (this.arena) { this.arena.key(k, raw); return; }
    if (this.mode !== 'field') return;
    if (k === 'ok') { const e = this.field.target(); if (e) this.interact(e); else this.bufT = T.interactBufferMs / 1000; }
    else if (k === 'menu' || k === 'back') { if (!$('emotes').hidden) $('emotes').hidden = true; else if (k === 'menu') this.openMenu(); }
    else if (k === 'go') this.walkToObjective();
    else if (k === 'live') this.openMenu('live');
  }
  toWorld(cx, cy) { return [this.cam.x + cx / this.r.scale, this.cam.y + cy / this.r.scale]; }
  tap(cx, cy) {
    if (this.panels.open) return;
    if (this.dlg.open) { if (this.dlg.cur.kind === 'card') this.dlg.advance(); return; }
    const [x, y] = this.toWorld(cx, cy);
    if (this.arena) { this.arena.tap(x, y); return; }
    if (this.mode !== 'field') return;
    $('emotes').hidden = true;
    const e = this.field.pick(x, y);
    if (e && e.t !== 'foe') { if (Math.hypot(e.x - this.field.p.x, e.y - this.field.p.y) < T.interactReachPx) this.interact(e); else this.field.goTo(e.x, e.y + 6, e); }
    else this.field.goTo(x, y);
  }

  // ------------------------------------------------------------ frame
  refreshHud() {
    if (!this.s || !this.field.p) return;
    const o = this.field.objectiveSpot();
    setText($('obj-text'), this.visiting ? 'Visiting an ally’s timeline. Use the gate to return.' : o.text);
    const n = this.net, on = !!n?.online, mates = on ? n.mates.length : 0;
    $('btn-live').classList.toggle('on', on); $('btn-live').classList.toggle('linked', mates > 0);
    setText($('live-text'), !on ? 'Solo' : mates ? `Party ${mates + 1}` : n.peers.size ? `${n.peers.size + 1} online` : 'Online');
    show($('btn-emote'), on && n.peers.size > 0);
    const ds = document.body.dataset;
    ds.stage = this.s.stage; ds.map = this.field.id; ds.live = on ? '1' : ''; ds.peers = on ? n.peers.size : 0; ds.mates = mates; ds.gold = this.s.gold; ds.level = S.level(this.s); ds.party = this.s.party.length;
  }
  frame(dt) {
    this.time += dt;
    // timers
    if (this.waits.length) { for (const w of this.waits) w.t -= dt; const due = this.waits.filter(w => w.t <= 0); if (due.length) { this.waits = this.waits.filter(w => w.t > 0); for (const w of due) w.res(); } }
    if (this.fadeTw) { const w = this.fadeTw; w.t += dt; const k = clamp(w.t / w.d); this.fadeA = w.a + (w.b - w.a) * k; $('fade').style.opacity = this.fadeA; if (k >= 1) { this.fadeTw = null; w.res(); } }
    this.dlg.update(dt); this.toasts.update(dt);
    this.panels.top?.update?.(dt);
    this.net?.update(dt);
    if (this.remote && this.arena && !this.arena.done) { const r = this.remote; r.lostFor = this.net.online ? 0 : (r.lostFor ?? 0) + dt; if (r.lostFor > T.staleMs / 1000 || (r.lostFor && !this.net.room)) this.dropToLocal(); }
    if (this.epiEl) { this.epiT += dt; this.epiEl.style.opacity = clamp(this.epiT / 0.8); if (this.epiT > 4 + this.epiEl.textContent.length * 0.06) this.epiNext?.(); }

    if (this.s && !this.panels.open && ['field', 'scene', 'battle'].includes(this.mode)) { this.secAcc += dt; if (this.secAcc >= 1) { this.secAcc -= 1; this.s.secs = Math.min(359999, this.s.secs + 1); } }

    let view, fdt = dt;
    if (this.arena) {
      const a = this.arena, paused = this.panels.open && !a.src.remote && a.phase !== 'end';
      if (a.src.echoes?.length) for (const label of a.src.echoes.splice(0)) a.echo({ label });
      fdt = paused ? 0 : a.update(dt);
      if (this.arena) {
        const c = a.camTarget(), k = damp(T.camBattlePerSec * 1.5, dt);
        this.cam.x += (c.x - this.cam.x) * k; this.cam.y += (c.y - this.cam.y) * k;
        const amb = this.field.amb().map(v => Math.max(v, 0.62) * (1 - a.dim));
        view = { scene: this.scene, cam: this.cam, actors: a.actors(), fx: this.fx, mood: this.field.mood, amb, lights: a.lights(), arena: { x0: a.c[0] - 150, x1: a.c[0] + 150, y0: a.c[1] - 70, y1: a.c[1] + 70 }, under: g => a.under(g), over: g => a.over(g), noRays: a.dim > 0.1 };
      }
    }
    if (!view && this.cine) { this.cine.update(dt); view = this.cine.view(); }
    else if (!view && this.field.p && this.s) {
      const free = this.mode === 'field' && !this.panels.open;
      const f = this.field;
      if (!(this.panels.open && this.mode === 'field')) f.update(dt, [this.input.x, this.input.y, !!this.input.run !== !!this.opts.run], free);
      if (free && this.bufT > 0) { this.bufT -= dt; const e = f.target(); if (e) { this.bufT = 0; this.interact(e); } }
      if (this.engage) this.engage += dt;
      this.hud(dt, free && this.mode === 'field');
      view = f.view(free && this.mode === 'field');
      if (this.lightK < 1) {
        view.lights = [...view.lights, { x: f.p.x, y: f.p.y - 16, c: '#fff0d8', r: 90, a: 1.3, bloom: 0.5 }];
        const under = view.under, x = f.p.x, y = f.p.y;
        view.under = g => { under(g); g.fillStyle = 'rgba(255,240,200,.28)'; g.beginPath(); g.ellipse(x, y, 26, 10, 0, 0, 7); g.fill(); };
        const over = view.over;
        view.over = g => { g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createLinearGradient(0, y - 200, 0, y); gr.addColorStop(0, 'rgba(255,236,190,0)'); gr.addColorStop(1, 'rgba(255,236,190,.22)'); g.fillStyle = gr; g.beginPath(); g.moveTo(x - 8, y - 220); g.lineTo(x + 8, y - 220); g.lineTo(x + 26, y); g.lineTo(x - 26, y); g.fill(); g.restore(); over(g); };
      }
      if (this.engage) view.screen = g => this.drawEngage(g);
    }
    this.fx.update(fdt);
    if (view && !this.skipDraw) this.r.frame(view, fdt);
  }
  drawEngage(g) {
    const u = clamp(this.engage / T.engageFreezeSec), W = g.canvas.width, H = g.canvas.height, n = 12;
    g.fillStyle = '#0a0820';
    for (let i = 0; i < n; i++) { const w = W * clamp(u * 1.4 - (i % 3) * 0.12) * 0.5; g.globalAlpha = 0.55 * (1 - u * 0.3); g.fillRect(i % 2 ? W - w : 0, (i * H) / n, w, H / n + 1); }
    g.globalAlpha = 1;
  }
  hud(dt, free) {
    if (this.placeT) { this.placeT += dt; const t = this.placeT; $('place').style.opacity = clamp(Math.min(t / 0.5, (3.2 - t) / 0.8)); if (t > 3.2) { this.placeT = 0; $('place').style.opacity = 0; } }
    if (!free) return;
    const e = this.field.target(), pr = $('prompt');
    show(pr, !!e); $('btn-act').classList.toggle('can', !!e);
    if (e) {
      const label = this.field.label(e);
      if (pr._l !== label + ui.touch) { pr._l = label + ui.touch; pr.replaceChildren(...(ui.touch ? [label] : [h('kbd', 'E'), label])); }
      const up = e.t === 'gate' ? (e.to === 'still' ? 44 : 64) : e.mark ? 58 : e.t === 'npc' ? 40 : 26;
      pr.style.left = clamp((e.x - this.cam.x) * this.r.scale, 70, innerWidth - 70) + 'px';
      pr.style.top = Math.max(60, (e.y - up - this.cam.y) * this.r.scale) + 'px';
    }
    if (this.field.idle > T.hintAfterIdleSec) { this.field.idle = 0; this.toasts.tip(['Lost? ', ui.touch ? 'Tap the objective' : 'Press G', ' to walk toward your goal.'], 6); }
    const ds = document.body.dataset; ds.x = Math.round(this.field.p.x); ds.y = Math.round(this.field.p.y); ds.walking = this.field.path ? '1' : '';
  }
}
