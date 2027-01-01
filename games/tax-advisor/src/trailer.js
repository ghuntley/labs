// ?trailer=1: silent, offline, fixed-step capture of the real simulation.
import * as S from './sim.js';
import { Office } from './office.js';
import * as firm from './firm.js';
import { RULES, CLAIMS } from './rules.js';
import { T } from './tuning.js';

export function boot({ view, pump, canvas }) {
  let g = null, office = null, log = [], clock = 0, title = true, camFn = null, auto = null, script = [];
  view.noChrome = true; view.keys = false;
  view.resize(innerWidth, innerHeight, 1);
  const STEP = 1 / T.stepHz;
  const find = (rule, truth, i = 0) => { const r = RULES.find(r => r.id === rule); const l = truth ? r.good : r.bad; return l[Math.min(i, l.length - 1)]; };
  const flush = () => pump(g, office, e => log.push({ t: clock, type: e.type, approve: e.approve, streak: e.streak, kind: e.card?.kind, n: e.n, on: e.on, tag: e.tag }),
    e => log.push({ t: clock, type: 'firm', k: e.k, mine: e.mine }));

  function advance(dt) {
    clock += dt;
    for (const s of script) if (!s.done && clock >= s.at) { s.done = true; s.fn(api); }
    if (title) { view.drawTitle(dt); return; }
    const scale = view.timeScale(dt);
    let left = dt * scale;
    while (left > 1e-6) { const h = Math.min(STEP, left); S.step(g, h); left -= h; if (g.events.length) flush(); }
    if (auto) auto(dt);
    office.update(dt * scale);
    flush();
    view.update(scale === 0 ? dt * 0.15 : dt * Math.max(scale, 0.5), g, office);
    if (camFn) Object.assign(view.cam, camFn(clock, api));
    view.draw(g, office);
  }

  const api = {
    S, firm, view, canvas, find, RULES, CLAIMS,
    get g() { return g; }, get office() { return office; }, get clock() { return clock; },
    title() { title = true; g = null; view.t = 3; view.cam = { x: 0, y: 0, z: 1, rot: 0 }; view.trauma = 0; clock = 0; script = []; camFn = null; },
    // Start a staged shift on the real rules.
    setup({ shift = 0, seed = 7, mates = [], score = 0, streak = 0, charge = 0, hearts = 5, memos, hold = false, manual = true, villain = 0, hp, intro = false } = {}) {
      title = false; clock = 0; script = []; auto = null; camFn = null;
      view.r = S.rng(seed); view.t = 2; view.cam = { x: 0, y: 0, z: 1, rot: 0 }; view.shown = score; view.coach = null; view.hint = false;
      g = S.createRun({ seed, shift });
      Object.assign(g, { score, streak, charge, hearts, hold });
      if (memos) g.memos = memos.map(id => RULES.find(r => r.id === id).index);
      if (manual) { g.dealt = 5; g.goal = 12; g.spawnT = 1e9; if (g.boss) g.boss.t = 1e9; }
      g.manual = manual;
      office = new Office(seed, mates.length);
      mates.forEach((n, i) => { office.bots[i].name = n; office.bots[i].t = 1e9; office.bots[i].passT = 1e9; office.names.set(i + 2, n); });
      const w = office.w; w.villain = villain; w.surgeAt = 1e12; if (hp) w.hp = hp;
      office.self().run = streak;
      if (mates.length) office.staged = true;
      office.bind(g);
      flush(); view.shown = score; view.cl.sayT = 0; view.rb.sayT = 0;
      if (!intro) { S.skipIntro(g); flush(); view.kick = 0; }
      log = [];
      return api.state();
    },
    deal(rule, truth, o = {}) {
      const c = S.deal(g, { claim: find(rule, truth, o.i), kind: o.kind ?? 'post', lane: o.lane, gold: !!o.gold, queue: o.queue?.map(q => find(...q)), from: o.from });
      if (o.who) c.who = o.who;
      if (o.opener) c.opener = o.opener;
      if (o.left) c.left = c.fuse * o.left;
      flush();
      if (o.now) { const v = view.vis.get(c.uid), p = view.lanePos(g, c); Object.assign(v, { x: p.x, y: p.y, s: 1, t: 1 }); c.age = 1; }
      return c.uid;
    },
    call(lane, right = true) {
      const c = lane === undefined ? S.focused(g) : g.cards.find(c => c.lane === lane);
      if (!c) return false;
      c.age = Math.max(c.age, 1);
      view.drag = null; office.self().tok = 6;
      const r = S.judge(g, CLAIMS[c.claim].truth === right, c.uid);
      if (g.manual) g.spawnT = 1e9;
      flush(); return r;
    },
    // Show a finger dragging a card before release.
    drag(lane, frac) {
      const c = g.cards.find(c => c.lane === lane); if (!c) return;
      S.focus(g, c.uid); view.drag = { uid: c.uid };
      view.vis.get(c.uid).ox = frac * view.L.cardW;
    },
    lookup() { S.lookup(g); flush(); },
    pass() { S.pass(g); if (g.manual) g.spawnT = 1e9; flush(); },
    mate(i, ok = true) {
      const job = office.w.passes.find(x => x.to === i + 2), c = job ? job.c : 0, say = firm.truthOf(c) === ok ? 1 : 0;
      office.w.players[i + 1].tok = 6;
      firm.apply(office.w, i + 2, job ? [firm.CMD.RESOLVE, job.id, say] : [firm.CMD.VERDICT, c, say], office.now);
      office.read(); flush();
    },
    surge(need = 5, secs = 12) { const w = office.w; w.surgeAt = 0; w.surgeEnd = office.now + secs * 1000; w.need = need; w.got = 0; },
    review(list) { S.startReview(g, list.map(q => find(...q))); flush(); },
    strike(i) { S.strike(g, i); flush(); },
    rebut() { g.review.age = 1; S.submitReview(g); flush(); },
    boss(attack, o = {}) { const b = g.boss; Object.assign(b, o); if (attack) { b.attack = attack; b.state = 'wind'; b.t = o.t ?? T.bossTelegraphSec; g.events.push({ type: 'wind', attack }); } flush(); },
    say(who, s, t = 2) { view.say(who === 'bot' ? view.rb : view.cl, s, t); },
    at(t, fn) { script.push({ at: t, fn }); },
    every(fn) { auto = fn; },
    camera(c) { if (typeof c === 'function') camFn = c; else { camFn = null; Object.assign(view.cam, { x: 0, y: 0, z: 1, rot: 0 }, c); } },
    dismiss() { if (g.fix) { g.fix.t = 9; S.dismiss(g); flush(); } },
    step(dt = 1 / 60) { advance(dt); return clock; },
    frames(n, dt = 1 / 60) { for (let i = 0; i < n; i++) advance(dt); return clock; },
    events() { const l = log; log = []; return l; },
    state: () => g && ({ phase: g.phase, shift: g.shift, score: g.score, hearts: g.hearts, streak: g.streak, cards: g.cards.length, boss: g.boss?.hp ?? null, clock }),
  };
  // Staged colleagues appear as live players.
  Object.defineProperty(Office.prototype, 'live', { get() { return !!this.link || !!this.staged; } });
  api.title();
  advance(0);
  window.__TRAILER__ = api;
}
