// Deterministic capture hook for ?trailer=1. No network, storage, audio or wall clock:
// the page only advances when window.__TRAILER__.step() is called.
import { T } from './tuning.js';
import * as D from './data.js';
import { Game, bestSliders } from './sim.js';
import { autoplay, bestFormat } from './bot.js';
import { compose } from './compose.js';
import { beatMap } from './mixer.js';
import { rng } from './rng.js';
import * as Scene from './scene.js';
import { NEWS } from './content.js';
import { cover } from './ui.js';
import { icon } from './icons.js';

export async function direct(app) {
  await Promise.all([document.fonts.load('20px Shrikhand'), document.fonts.load('700 20px Outfit'), document.fonts.load('500 20px Outfit')]).catch(() => {});
  document.body.classList.add('trailer');
  const style = document.createElement('style');
  style.textContent = 'body.trailer *,body.trailer *::before,body.trailer *::after{transition:none!important} body.trailer kbd{display:none}';
  document.head.append(style);
  Math.random = rng(2027);
  const V = app.view, log = [];
  let clock = 0, music = null;
  const born = new WeakMap();
  const seek = () => { for (const a of document.getAnimations()) { if (!born.has(a)) { born.set(a, clock); a.pause(); } a.currentTime = Math.max(0, (clock - born.get(a)) * 1000); } };
  app.onSfx = n => log.push({ t: clock, sfx: n });
  app.onEvent = e => { if (e.type !== 'tick' && e.type !== 'orb') log.push({ t: clock, ev: e.type }); };
  app.fakeMusic = () => music && { map: music.map, pos: (((clock - music.t0) * (music.rate ?? 1) + music.off) % music.map.dur + music.map.dur) % music.map.dur, g: music.g, listen: true };
  V.cut = true; V.bakeMax = 2.5; V.maxDpr = 2; V.resize();
  Object.assign(app.prefs, { hints: false, shake: 0.6, flash: 0.6, calm: false });

  const api = {
    app, view: V, T, D, log, Scene,
    get game() { return app.game; },
    get time() { return clock; },
    // Build a career at a given year by letting the bot play up to it.
    career({ seed = 7, year = 1966, tier, act = 1, roles, looks, cash, skill = 1 } = {}) {
      Math.random = rng(seed); V.rand = rng(seed + 1);
      app.close(true); app.timers = []; app.queue = []; app.auto = false; app.hold = false; app.rate = 1;
      Object.assign(V, { free: null, forceScene: null, forceStage: null, forceTier: null, stageCol: null, guest: null, showTags: false, hover: -1, forcePlay: false });
      app.holdSim = false; T.feel.orbs = !document.body.classList.contains('clean');
      app.inset = null; document.getElementById('toasts').innerHTML = ''; document.getElementById('banner').innerHTML = ''; document.getElementById('hint').hidden = true;
      const g = new Game({ seed, act, role: roles?.[0] ?? 1, look: looks?.[0] });
      const ticks = Math.round((year - T.startYear) * T.ticksPerYear);
      if (ticks > 0) autoplay(g, ticks, skill);
      const s = g.s; s.job = null; s.pending = null; s.lab = null; s.offer = null; s.deal = null; s.eventAt = s.tick + 500; s.offerAt = s.tick + 500; s.cands = [];
      if (tier !== undefined) s.tier = tier;
      if (roles) { s.crew = s.crew.slice(0, 1); s.crew[0].role = roles[0]; roles.slice(1).forEach((r, i) => { const m = g.makeMember(r, g.crewLevel); if (looks?.[i + 1] !== undefined) m.look = looks[i + 1]; s.crew.push(m); }); }
      s.crew = s.crew.slice(0, D.STUDIOS[s.tier].seats);
      for (const m of s.crew) { m.en = 100; m.away = 0; m.xp = 0; }
      for (let i = 0; i < D.GENRES.length; i++) if (D.GENRES[i].year <= g.year && year > 1966 && !s.genres.includes(i)) s.genres.push(i);
      if (year > 1966) for (let i = 0; i < 16; i++) if (!s.themes.includes(i)) s.themes.push(i);
      s.par = Math.round(g.refPar());
      if (cash !== undefined) s.cash = cash; else s.cash = Math.max(s.cash, T.baseCost[s.tier] * 12);
      s.news = NEWS.filter(n => n[0] <= g.year).length;
      g.rollGigs();
      app.startGame(g, false);
      app.timers = []; document.getElementById('toasts').innerHTML = '';
      g.manual = true; V.scene = 'room'; V.fadeA = 0;
      // Warm the local scene so its chart and feed have some life.
      for (let i = 0; i < 90; i++) app.link.update(1);
      app.link.events.length = 0; g.events.length = 0; log.length = 0;
      if (cash !== undefined) s.cash = cash;
      app.shown = { cash: s.cash, fans: s.fans };
      app.refreshHud(true); app.renderSide(true); app.layout();
      return g;
    },
    record({ g = 0, t = 0, g2 = -1, seed = 1, n = 0, size = 0, stage = 1, at = 0.3, feat = null, wait = false, gear } = {}) {
      const G = app.game, s = G.s;
      for (const k of [g, g2]) if (k >= 0 && !s.genres.includes(k)) s.genres.push(k);
      if (!s.themes.includes(t)) s.themes.push(t);
      s.job = null;
      const own = gear ?? s.tech.filter(i => D.RESEARCH[i].kind === 'gear');
      const r = G.startRelease({ g, g2, t, seed, n, size, f: bestFormat(G), gear: own, sl: bestSliders(g, g2), feat });
      if (!r.ok) throw new Error(r.why);
      const j = s.job; j.wait = false; G.manual = false;
      const total = Math.floor((Math.min(stage, 3) + (stage < 3 ? at : 0)) * j.len);
      for (let i = 0; i < total; i++) G.recPulse(j);
      G.manual = true; G.events.length = 0;
      if (wait) j.wait = true;
      app.shown.cash = s.cash; app.refreshHud(true); app.layout();
      if (wait) app.open('stage');
      return j;
    },
    // Finish the current release now. `boost` scales its points to steer the verdict.
    release(boost = 1.3) { const G = app.game, j = G.s.job; j.wait = false; G.manual = false; let k = 0; while (j.stage < 3 && k++ < 999) { j.wait = false; G.recPulse(j); } G.manual = true; j.soul *= boost; j.craft *= boost; j.flub = 0; G.events.length = 0; G.release(); app.pump(); return app.review; },
    music(desc, { off = 0, chorus = false, rate = 1, opts } = {}) {
      if (!desc) { music = null; return null; }
      const map = opts?.map ?? beatMap(compose(desc, opts));
      music = { map, t0: clock, off: off + (chorus ? map.chorus : 0), rate, g: desc.g };
      return map;
    },
    player(desc, title, sub) { // show the now-playing strip
      const el = document.getElementById('player'); el.hidden = !desc; if (!desc) return;
      document.getElementById('pl-cover').src = cover(desc, 104);
      document.getElementById('pl-title').textContent = title; document.getElementById('pl-sub').textContent = sub;
      document.getElementById('pl-stop').innerHTML = icon('stop');
    },
    stage(tier = 3, cols = null) { V.forceScene = tier === null ? null : 'stage'; V.forceStage = tier; V.stageCol = cols; V.scene = tier === null ? 'room' : 'stage'; V.bgKey = ''; },
    cam(x, y, z) { V.free = x === null || x === undefined ? null : { x, y, z }; },
    hud(on, inset) { document.body.classList.toggle('clean', !on); T.feel.orbs = !!on; if (!on) V.orbs = []; app.inset = on ? inset ?? null : { l: 0, r: 0, t: 0, b: 0 }; app.layout(); },
    hold(on = true) { app.holdSim = on; },
    peers(list) { // stage extra "live" acts in the local scene: [{a, l, song:[...]}]
      const L = app.link, w = L.world;
      list.forEach((p, i) => {
        const id = 50 + i; w.acts = w.acts.filter(a => a.id !== id);
        const bots = w.acts.filter(a => a.bot); if (bots.length > 1) { const b = bots[0]; w.acts.splice(w.acts.indexOf(b), 1); w.chart = w.chart.filter(e => e.by !== b.id); }
        w.acts.push({ id, bot: 0, on: true, a: p.a, l: p.l ?? id * 37, e: app.game.era, t: app.game.s.tier, w: 1 + (i % 3), g: 1 + (p.song?.[0] ?? 0), o: 1, ack: 0, relAt: 0, hypeAt: 0, featAt: 0, crowns: p.crowns ?? 0, next: 0, hn: 0, entered: 1 });
        if (p.song) { const st = { a: p.a, l: p.l ?? id * 37, e: app.game.era, t: app.game.s.tier, w: 2, g: p.song[0] + 1, o: 1, n: 1, c: [1, ...p.song, p.feat ?? 0] }; Scene.reduce(w, st, { ...st, n: 0, c: [0] }, { seatId: id, now: L.clock }); }
      });
      L.names = Object.fromEntries(list.map((p, i) => [50 + i, p.name ?? 'Guest-' + (4096 + i * 2731).toString(16).toUpperCase()]));
      L.live = true; L.since = 0; L.events.length = 0; L.seen = w.seq; app.game.events.length = 0;
      app.shown = { cash: app.game.s.cash, fans: app.game.s.fans };
      app.renderSide(true); app.refreshHud(true);
    },
    spark(i = 0, x = 0.7, y = 0.5) { const g = app.game; const sp = { id: ++g.sparkId, i, age: 0, x, y }; g.sparks.push(sp); g.sparkClock = 99; return sp.id; },
    skip(sec) { app.skipDraw = true; for (let i = 0; i < Math.round(sec * 60); i++) api.tick(1 / 60); app.skipDraw = false; V.draw(); seek(); },
    tick(dt) { clock += dt; seek(); const sp = app.speed; if (app.holdSim) app.speed = 0; app.step(dt); if (app.holdSim) { app.speed = sp; for (let i = 0; i < 4; i++) document.getElementById('sp-' + i).setAttribute('aria-pressed', String(i === sp)); } },
    step(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) { app.skipDraw = i < n - 1; api.tick(dt); } app.skipDraw = false; seek(); return clock; },
    state() { const g = app.game; return g && { screen: app.screen, modal: app.modal, tick: g.s.tick, cash: g.s.cash, releases: g.s.stats.releases, job: g.s.job?.kind ?? null, progress: g.progress, time: clock }; },
  };
  api.career({ seed: 7 });
  api.step();
  window.__TRAILER__ = api;
  document.body.dataset.ready = '1';
}
