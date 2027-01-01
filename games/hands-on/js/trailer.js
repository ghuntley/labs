// Deterministic capture hook for ?trailer=1. No wall clock, audio or network.
// The same simulation and commands as live play, stepped by the caller.
import { Bot } from './bot.js';
import { Session } from './goals.js';
import { LocalTable } from './wire.js';
import { toWorld, toSeat } from './table.js';
import { rng } from './motion.js';
import { T } from './tuning.js';
import { Station } from './station.js';
import { Avatar, LOOKS } from './avatar.js';

export function installTrailer(ctx) {
  const { THREE, G, me, table, cam, fx, star, hud, stage, stations, audio, step, draw, drawHud, STEP } = ctx;
  const events = [];
  let t = 0, clockT = 0, recording = true, rand = rng(1), double = null;
  const hero = stations[0];
  const showBody = on => {
    if (on && !double) {
      const look = LOOKS[3];
      double = new Station(ctx.assets, { palette: 0, avatar: new Avatar(look), skin: ctx.skins[look.tone], light: false });
      double.actor = me; double.gaze.set(0, 1.1, -1.5);
      double.group.position.copy(hero.group.position); double.group.quaternion.copy(hero.group.quaternion);
      stage.scene.add(double.group); stations.push(double);
    }
    if (double) double.group.visible = on;
    hero.group.visible = !on;
    me.pov = !on; me.mouth = on ? double.avatar.mouth(new THREE.Vector3()) : undefined;
  };

  audio.log = (type, e = {}, opts = {}) => { if (recording) events.push({ t: clockT, type, ...e, ...opts }); };
  const seat = i => (i ? table.seats[i - 1].actor : me);
  const tickSim = dt => { step(dt); t += dt; };
  const settle = () => { for (const s of stations) { s.ringVis = s.actor.drone.state === 'flying' ? 1 : 0; for (let i = 0; i < 20; i++) s.sync(0.1); } };

  const api = {
    ctx, events, T,
    get time() { return t; },
    get clock() { return clockT; },

    /** Stage a fresh table. `goals` starts a scored evening; otherwise free play. `body` seats a visible person in the first chair for outside views. */
    reset({ seed = 1, goals = false, round = 0, companions = true, hud: showHud = false, guides = false, tone = 'a', stars = false, body = false } = {}) {
      rand = rng(seed * 977 + 3);
      events.length = 0; t = clockT = 0; recording = true;
      G.bot = null; G.override = null; G.slow = false; G.timeScale = 1; G.finale = 0; G.flash = 0; G.glowK = 0; G.sparkN = 0; G.sparkT = 0; G.misses = 0; G.endT = 0;
      me.opts = { ...me.opts, seed: seed + 10 }; me.resetAll(); me.noFidget = true; me.pov = true;
      table.rand = rng(seed * 31 + 7);
      table.local = new LocalTable(table.rand); if (!stars) table.local.next = 1e9;
      Object.assign(table, { time: 0, mine: {}, theirs: {}, cool: {}, seenStar: 0, seenRounds: 0, claimed: 0 });
      table.seats.forEach((s, i) => { s.actor.opts = { ...s.actor.opts, seed: seed + 20 + i }; table.reset(s); table.emit('seat', s); });
      table.setCompanions(companions);
      for (const s of table.seats) s.actor.noFidget = true;
      G.session = new Session({ free: !goals, round, rand });
      fx.clear(); fx.rand = rng(seed + 5); fx.next = fx.ri = 0;
      star.vis = 0; star.t = 0; stage.time = 0;
      Object.assign(cam, { lookYaw: 0, lookPitch: 0, trauma: 0, t: 0, snap: true, recentering: false });
      hud.clear();
      hero.guides = guides; hero.body.visible = true; showBody(body);
      if (ctx.skins[tone]) hero.setSkin(ctx.skins[tone]);
      document.body.classList.toggle('showhud', showHud);
      stage.camera.clearViewOffset();
      return api;
    },

    /** Hand a seat to the autopilot. Seat 0 is the first-person player. */
    auto(i = 0, opts = {}) {
      const o = { rand, delay: 0, gap: [0.3, 0.6], ...opts };
      if (o.follow === true) o.follow = G.session;
      const b = new Bot(seat(i), o);
      if (i) table.seats[i - 1].bot = b; else G.bot = b;
      return b;
    },
    /** Stop a companion's autopilot so it can be directed by hand. */
    hold(i) { const b = i ? table.seats[i - 1].bot : G.bot; b?.stop(); if (!i) G.bot = null; },

    use: (o, i = 0) => seat(i).use(o),
    act: (i = 0) => seat(i).primary(),
    down: (i = 0) => seat(i).putDown(),
    press: (id, i = 0) => seat(i).press(id),
    input: (axes, i = 0) => Object.assign(seat(i).input, axes),
    seat,

    /** Put a golden star over the table (cm from the centre). */
    spawnStar(x = 0, y = 30, z = 0) { const L = table.local; L.star = { n: L.star.n + 1, live: true, x, y, z, by: 0 }; L.next = 30; table.watch(); },
    glow() { table.credit(T.glowGoal); },

    /** Camera in world space, or in a seat's space when `seat` is given. Accepts a function of the clock. Pass nothing for first person. */
    view(v) {
      if (!v) { G.override = null; cam.snap = true; return; }
      const P = new THREE.Vector3(), A = new THREE.Vector3();
      G.override = (dt, c) => {
        const s = typeof v === 'function' ? v(clockT) : v;
        const put = (p, o) => (s.seat === undefined ? o.set(...p) : toWorld(s.seat, o.set(...p), o));
        c.clearViewOffset(); put(s.pos, P); put(s.at, A);
        c.position.copy(P); c.fov = s.fov || 40; c.updateProjectionMatrix(); c.lookAt(A);
        if (s.roll) c.rotateZ(s.roll);
        c.updateMatrixWorld();
      };
    },
    world: (i, p) => toWorld(i, p).toArray(),
    local: (i, p) => toSeat(i, p).toArray(),

    /** Advance the simulation by `sec` without drawing or logging. */
    skip(sec, cond = null) {
      recording = false; G.skipDraw = true;
      const n = Math.round(sec / STEP); let i = 0;
      for (; i < n && !(cond && cond()); i++) { tickSim(STEP); if (i % 4 === 3) draw(STEP * 4, STEP * 4); }
      G.skipDraw = false; G.syncDt = G.drawDt = 0;
      recording = true; settle();
      return i * STEP;
    },
    /** Skip until `cond()` holds (or `max` seconds pass). */
    until(cond, max = 20) { return api.skip(max, cond); },

    /** Advance and draw one frame. `scale` < 1 gives slow motion. */
    step(dt = 1 / 60, scale = 1) {
      const sim = dt * scale, n = Math.ceil(sim / STEP - 1e-6);
      for (let i = 0; i < n; i++) tickSim(sim / n);
      clockT += dt;
      draw(dt, sim);
      if (document.body.classList.contains('showhud')) drawHud(dt);
      return t;
    },
    state: () => ({ t, holding: me.holding, phase: me.phase, ready: me.ready, score: G.session.score, goals: G.session.done,
      hand: me.R.out.pos.toArray(), drone: me.drone.pos.toArray() }),
  };
  window.__TRAILER__ = api;
  api.reset({ guides: true });
  api.step();
}
