// Getting from here to there: balancing a load, and running for it. See README.md.
import { clamp, damp, lerp, wrap, approach, turn, v3 } from '../core/util.js';
import { FEEL, hpBar, activity, done, lose, isSoft, use, temp, dressed, sweep, say, has, cue, hold, win, ease, stop, refuse, toast, quip, crowd, hint, flub, bonus, mood, strike, gate, streakRate, keep, seated, motion, isTouch, dragStick, lookOf, clock, slowmo } from './util.js';

// ------------------------------------------------------------ balance
const B = FEEL.balance;
const LOADS = {
  luggage: { label: 'Luggage', pose: 'carryHeavy', load: 'stack', sfx: 'crash', btn: 'Steady', icon: 'stack', gust: 'creak', quips: ['That one had the china in it.', 'The hatbox! Not the hatbox!', 'Matched luggage. Formerly.'] },
  trunk: { label: 'Trunk', pose: 'push', load: 'trunk', sfx: 'thud', btn: 'Heave', icon: 'stack', gust: 'creak', quips: ['What is in there, an anvil?', 'Easy! That trunk is imported.'] },
  tray: { label: 'Tray', pose: 'carry', load: 'tray', sfx: 'dishes', btn: 'Steady', icon: 'tray', gust: 'dishes', quips: ['Somebody order the floor special?', 'Five second rule. Probably.'] },
  grip: { label: 'Grip', sfx: 'thud', btn: 'Brace', icon: 'grip', gust: 'whoosh', loop: 'rumble', quips: ['Seat belts: they work.', 'Dignity is sliding aft.'] },
  march: { label: 'Footing', pose: 'stagger', sfx: 'thud', btn: 'Dig in', icon: 'body', gust: 'wind', fx: 'sand', loop: 'wind', quips: ['The horizon keeps moving. Rude.', 'One foot. Then the other foot.'] },
  cup: { label: 'Coffee', pose: 'carry', sfx: 'splash', btn: 'Steady', icon: 'cup', gust: 'creak', fx: 'steam', quips: ['Hot! Hot! Hot!', 'That was a fresh uniform.', 'Extra foam, mostly on the floor.'] },
  strut: { label: 'Composure', pose: 'swagger', sfx: 'gasp', btn: 'Chin up', icon: 'body', gust: 'whoosh', fx: 'sweat', quips: ['Meant to do that. Very regal.', 'The carpet moved.', 'Nobody curtsy. Just look away.'] },
  carry: { label: 'Balance', pose: 'carryPerson', sfx: 'thud', btn: 'Steady', icon: 'body', gust: 'creak', quips: ['Stop wriggling!', 'You are heavier than you look.'] },
};
const PLAIN = { label: 'Balance', sfx: 'thud', btn: 'Steady', icon: 'body', gust: 'creak', quips: ['Graceful. In a way.', 'The floor came up to meet you.'] };
const SAVES = ['Whoa, whoa, whoa!', 'Saved it! Nobody saw that.', 'Totally under control.'];

// Which way is screen right, in the actor's own frame (+1 is the actor's right).
function sideOf(g, a) { const d = Math.cos(g.camYaw() - a.yaw); return d < 0 ? -1 : 1; }

export const balance = activity({
  id: 'balance', buttons: { a: 'Steady' }, stick: true, hint: 'Lean against the tilt to stay upright.',
  init(g, s, o) {
    const words = `${o.label || ''} ${o.text || ''}`, named = o.style || o.preset;
    s.named = !!LOADS[named];
    s.style = s.named ? named : /trunk/i.test(words) ? 'trunk' : /luggage|bag|suitcase/i.test(words) ? 'luggage' : /grip|hang on|hold on|seat ?belt/i.test(words) ? 'grip' : /tray|drink|coffee/i.test(words) ? 'tray' : /dune|march|thirst|stagger/i.test(words) ? 'march' : 'plain';
    s.L = LOADS[s.style] || PLAIN;
    // borrowed styles dress for the occasion
    if (s.style === 'march' && g.set.room && !/desert/.test(lookOf(g))) { s.style = 'strut'; s.L = LOADS.strut; }
    else if (s.style === 'tray' && o.load === null && /coffee|mug|cup|tea\b/i.test(words)) s.L = LOADS.cup;
    Object.assign(s, { v: 0.1, vel: 0, drops: 0, gust: 0, gustNow: 0, gt: B.firstGustS, next: 0, warn: 0, edge: 0, steady: 0, steadyCd: 0, calm: 0, saves: 0, danger: false, k: 0, stumble: 0, input: 0, jolt: 0, dragX: 0 });
    s.who = o.who ? g.thing(o.who, true) : g.player;
    s.panel = { kind: 'meter', look: 'balance', v: 0.55, lo: 0.3, hi: 0.7, label: o.label || s.L.label, s, size: [300, 92] };
    s.canSteady = o.steady !== false;
    g.activity.buttons = s.canSteady ? { a: o.button || s.L.btn } : {};
    const a = s.who;
    if (o.path && a) {
      s.path = o.path.map(p => g.spot(p)); s.i = 0;
      let L = 0, prev = a; for (const q of s.path) { L += Math.hypot(q.x - prev.x, q.z - prev.z); prev = q; } s.len = Math.max(0.01, L); s.gone = 0;
      a.stop();
    }
    s.kept = keep(a);
    const pose = o.pose !== undefined ? o.pose : s.named ? s.L.pose : null;
    if (pose && a && !seated(a)) { a.pose(pose); s.posed = true; }
    const load = o.load !== undefined ? o.load : s.named ? s.L.load : null;
    if (load && a) {
      const own = typeof load === 'string' ? g.thing(load, true) : load.isProp || load.isActor ? load : null;
      if (own) { s.load = own; s.borrowed = { roll: own.roll, fixed: own.fixed, driven: own.driven }; if (own.isActor) { own.driven = true; own.stop(); } }
      else if (['stack', 'tray'].includes(load)) s.load = dressed(g, s, load, { at: a, size: [0.8, 1, 0.5] });
      else s.load = temp(g, s, 'load', typeof load === 'string' ? { model: load, at: a } : { at: a, ...load });
      this.carry(g, s);
    }
    // a passenger on the hero's back
    if (o.rider && a) { const r = g.thing(o.rider, true); if (r) { s.rider = { a: r, k: keep(r), fixed: r.fixed, solid: r.solid, lead: r.leader }; r.leader = null; r.pose('carried'); r.solid = false; r.ride(a, 0, a.h * 0.62, -0.15, Math.PI / 2); } }
    s.crew = [].concat(o.crew || []).map(c => g.thing(c, true)).filter(Boolean).map((c, i) => ({ a: c, k: keep(c), lead: c.leader, i }));
    for (const c of s.crew) { if (s.path) c.a.follow(a, 1.6 + c.i * 1.1, c.i % 2 ? 0.8 : -0.8); if (pose) c.a.pose(o.crewPose || pose); }
    if (s.named && s.L.loop) s.hum = hold(g, s, s.L.loop, 0.3);
    if (o.cam && o.cam !== true && a) g.cam.follow({ ...(g.heroCam || {}), ...o.cam, target: a === g.player ? undefined : a, blend: 0.5 });
    else if (a && s.path && !o.keepCam && o.cam !== false && (o.cam || (s.named && g.cam.mode === 'follow'))) {
      // walk backward ahead of the carrier, so the load and the face both read
      const q0 = s.path.find(q => a.dist(q) > 0.3) || s.path[0]; let yaw = Math.atan2(q0.x - a.x, q0.z - a.z);
      const off = 1.05, dist = (g.aspect < 1 ? 6.2 : 5.2) * (s.crew.length ? 1.2 : 1);
      const spot = (sd, y) => v3(a.x + Math.sin(y + sd * off) * dist, a.y + 2.1, a.z + Math.cos(y + sd * off) * dist), piv = () => v3(a.x, a.y + 1.3, a.z);
      const sd = g.world.cast(piv(), spot(1, yaw), 'cam', 0.2) >= g.world.cast(piv(), spot(-1, yaw), 'cam', 0.2) - 0.05 ? 1 : -1;
      g.cam.drive((c, dt) => {
        const q = s.path[Math.min(s.i, s.path.length - 1)]; if (a.dist(q) > 0.3) yaw = turn(yaw, Math.atan2(q.x - a.x, q.z - a.z), 2, dt);
        c.at = v3(a.x, a.y + (s.load?.o?.dress === 'stack' ? 1.5 : 1.25), a.z); c.pos = g.cam.pull(piv(), spot(sd, yaw)); c.fov = 48;
      }, 0.6);
    }
  },
  carry(g, s) {
    const a = s.who, L = s.load, kind = L.o?.dress, sd = s.sideK || 1;
    const off = s.o.loadAt || (kind === 'tray' ? [0.1, a.h * 0.58, 0.4] : kind === 'stack' ? [0, a.h * 0.45, 0.5] : L.isActor ? [0, a.h * 0.6, -0.2] : [0, 0, 0.5 + (L.size?.[2] || 0.5) / 2]);
    const q = a.rel(off[0] + s.v * sd * 0.1, off[1], off[2]);
    L.x = q.x; L.y = off[1] ? q.y : g.world.ground(q.x, q.z, a.y + 0.5); L.z = q.z; L.yaw = a.yaw + (s.o.loadYaw || 0); L.roll = s.v * sd * (kind ? 0.4 : 0.2);
  },
  update(g, s, dt, I) {
    const o = s.o, a = s.who;
    const ramp = lerp(0.75, 1.15, s.k);
    const tip = (o.tip || 1) * g.diff.foe * (g.assist ? 0.6 : 1) * ramp * (1 - Math.min(0.3, s.drops * 0.08)) * ease(g);
    // gusts announce themselves
    s.gt -= dt;
    if (s.gt <= B.warnS && !s.next) {
      const dir = Math.abs(s.v) > 0.5 ? (g.rand() < 0.5 ? -1 : 1) * Math.sign(s.v) : g.rand() < 0.5 ? -1 : 1;
      s.big = (s.gusts = (s.gusts || 0) + 1) % 3 === 0;
      s.next = dir * (s.big ? 1.3 : g.rand.range(0.6, 1.05));
      if (s.big) { g.sfx(s.L.gust, { vol: 0.3 }); cue(s, 'gust', { dir }); }
    }
    s.warn = s.next ? 1 - s.gt / B.warnS : 0;
    if (s.gt <= 0) {
      s.gt = g.rand.range(B.gustMinS, B.gustMaxS) + B.warnS; s.gust = s.next * tip; s.jolt = s.next; s.next = 0; s.warn = 0;
      if (s.big) { g.shake(0.15); s.vel += s.gust * 0.25; say(g, s, 'gust'); o.onGust?.(g, s, Math.sign(s.gust)); }
    }
    s.gustNow = damp(s.gustNow, s.gust, 5, dt); s.jolt = damp(s.jolt, 0, 3, dt);

    s.steady -= dt; s.steadyCd -= dt;
    if (s.canSteady && I.take('a', 0.1)) {
      if (s.steadyCd <= 0) { s.steady = B.steadyS; s.steadyCd = B.steadyCoolS; g.sfx('whoosh', { vol: 0.4, rate: 0.8 }); g.sfx('thump', { vol: 0.3 }); cue(s, 'steady'); say(g, s, 'steady'); }
      else refuse(g, s);
    }
    const drag = dragStick(s, I, dt); const ix = I.x || drag;
    s.input = damp(s.input, ix, 20, dt);
    const brace = s.steady > 0 ? 0.25 : 1;
    if (s.stumble > 0) { s.stumble -= dt; s.v = damp(s.v, 0, 6, dt); s.vel = 0; }
    else {
      s.vel += ((s.gustNow * B.gustK + s.v * B.tipK * tip) * brace + ix * B.leanK) * dt;
      if (s.steady > 0) s.vel -= s.v * 7 * dt;
      if (g.assist) s.vel -= s.v * 1.2 * dt;
      s.vel *= Math.exp(-B.dragPerS * dt); s.v += s.vel * dt;
    }
    const m = Math.abs(s.v);
    if (m > B.edgeK) {
      if (!s.danger) { s.danger = true; g.sfx('slideUp', { vol: 0.22 }); if (a) { g.fx('sweat', { at: a.head, scale: 0.7 }); if (!a.talk) mood(a, 'panic', 1.2); } say(g, s, 'wobble'); }
      if (gate(s, 'creak', 0.6)) g.sfx('creak', { vol: 0.3, rate: 1 + m * 0.4 });
    } else if (s.danger && m < 0.35) {
      s.danger = false; s.saves++; bonus(g, s, 100, 'save', 'good'); g.sfx('good', { vol: 0.35 }); cue(s, 'save'); say(g, s, 'save');
      if (a && !a.talk) mood(a, 'relief', 1);
      if (s.saves % 2 === 0 && !has(s, 'save')) quip(g, s, SAVES);
    }
    if (m < 0.4) s.calm += dt;
    // a moment's grace at the very edge
    if (m >= 1) { s.edge += dt; s.v = Math.sign(s.v); s.vel *= 0.9; } else s.edge = Math.max(0, s.edge - dt);
    if (m >= 1 && s.edge >= B.graceS * win(g)) {
      const side = Math.sign(s.v);
      s.drops++; s.v = 0; s.vel = 0; s.edge = 0; s.danger = false; s.stumble = 0.7; s.gust *= 0.3; s.side = side;
      g.sfx(o.sfx || s.L.sfx, { vol: 0.8 }); g.shake(0.35); stop(g, FEEL.stopLightS);
      if (a) {
        g.fx(o.fx || s.L.fx || 'dust', { at: a, feet: true });
        if (!o.onDrop && !o.onLean) a.do('bump', { speed: 1.2 });
        if (!a.talk) mood(a, 'pain', 1.2);
      }
      cue(s, 'drop', { side }); crowd(g, s, 'laugh', 0.3);
      say(g, s, 'drop'); o.onDrop?.(g, s);
      if (!has(s, 'drop') && !o.onDrop) quip(g, s, o.quips || s.L.quips);
      flub(g, s, s.canSteady ? `Lean early. ${g.activity.buttons.a} buys you a moment.` : 'Lean early and gently.');
      if (o.drops && s.drops >= o.drops) {
        if (isSoft(g, s)) { s.drops = o.drops - 1; s.spared = true; say(g, s, 'fail'); toast(g, s, 'One more chance. The director insists.', true); }
        else return lose(g, s, 'Cut! You dropped it.', 0.3, a && !o.onLean && !seated(a) ? undefined : () => {});
      }
    }
    s.panel.v = 0.5 + s.v / 2; o.onLean?.(g, s, s.v);
    if (a) s.sideK = sideOf(g, a);
    let k = s.t / (o.dur || 10);
    if (s.path) {
      const p = a, q = s.path[s.i], d = p.dist(q), sp = (o.speed || B.speedMps) * (s.stumble > 0 ? 0.3 : m > B.edgeK ? 0.8 : 1), st = sp * dt;
      if (d <= st) { p.x = q.x; p.z = q.z; s.i++; s.gone += d; o.onLeg?.(g, s, s.i); }
      else { p.x += (q.x - p.x) / d * st; p.z += (q.z - p.z) / d * st; s.gone += st; p.yaw = turn(p.yaw, Math.atan2(q.x - p.x, q.z - p.z), 10, dt); }
      p.driven = true; p.speed = sp; if (!p.fixed) p.y = g.world.ground(p.x, p.z, p.y + 0.5); p.roll = s.v * s.sideK * 0.16;
      k = s.i >= s.path.length ? 1 : Math.min(0.999, s.gone / s.len);
      if (gate(s, 'stepSnd', clamp(0.8 / Math.max(0.5, sp), 0.3, 0.8))) g.sfx(g.set.terrain ? 'sandstep' : 'step', { vol: 0.8 });
    } else if (a && s.named && !o.onLean && !seated(a)) a.roll = s.v * s.sideK * 0.2;
    if (s.load) this.carry(g, s);
    for (const c of s.crew) if (!seated(c.a)) c.a.roll = Math.sin(s.t * 2 + c.i * 1.7) * 0.06 + s.v * 0.06;
    s.hum?.set(0.25 + Math.min(1, m) * 0.35);
    s.k = clamp(k, 0, 1); o.onK?.(g, s, s.k);
    s.bars = [hpBar(o.goalLabel || 'Progress', k, '#60b0ff')];
    if (o.drops) { const n = Math.max(0, o.drops - s.drops); s.count = `${n} ${n === 1 ? 'chance' : 'chances'}`; }
    if (k >= 1) {
      s.panel = null; if (a && (s.path || (s.named && !o.onLean))) a.roll = 0; if (s.path) a.speed = 0;
      return done(g, s, s.spared ? 0.4 : 1 - s.drops * 0.25 + (s.drops ? Math.min(0.1, s.saves * 0.04) : 0), { t: 0.4 });
    }
  },
  bot(g, s, I) { I.x = clamp(-s.v * 4 - s.vel * 2.2, -1, 1); },
  end(g, s) {
    const a = s.who;
    if (s.path && a) { a.driven = false; a.roll = 0; a.speed = 0; }
    else if (a && s.named && !s.o.onLean) a.roll = 0;
    if (s.posed && a) a.pose(s.kept.loop);
    if (s.borrowed) { const L = s.load; L.roll = s.borrowed.roll; if (L.isActor) { L.driven = !!s.borrowed.driven; L.y = g.world.ground(L.x, L.z, L.y); } else if (!s.o.keepLoad) L.y = g.world.ground(L.x, L.z, L.y + 0.5); }
    if (s.rider) { const R = s.rider, r = R.a; r.ride(null); r.fixed = R.fixed; r.solid = R.solid; r.pose(R.k.loop); const q = g.free(a.rel(0.8, 0, 0)); r.place(q); if (R.lead) r.follow(R.lead); }
    for (const c of s.crew) { c.a.roll = 0; c.a.pose(c.k.loop); if (s.path) { c.a.leader = null; c.a.stop(); if (c.lead) c.a.follow(c.lead); } }
    if (s.o.keepLoad && s.load) s.temps = (s.temps || []).filter(t => t !== s.load);
    sweep(s);
  },
});

// ------------------------------------------------------------ run
const R = FEEL.run;
const RUNS = {
  wedding: { low: ['cake', 'urn', 'gifts'], hurdle: 'rope', high: 'banner', tall: 'urn', sfx: { cake: 'splat', urn: 'glass', gifts: 'thud' } },
  palace: { low: ['urn', 'gifts'], hurdle: 'rope', high: 'banner', sfx: { urn: 'glass' } },
  base: { low: ['cargo', 'barrier', 'trash'], hurdle: 'barrier', high: 'overhead', sfx: { trash: 'clang', cargo: 'clang' } },
  escape: { low: ['cargo', 'rubble', 'trash'], hurdle: 'barrier', high: 'overhead', blasts: true, sfx: { trash: 'clang', cargo: 'clang' } },
  desert: { low: ['boulder'], hurdle: 'log', high: null, sfx: {} },
  street: { low: ['crate', 'barrier', 'trash'], hurdle: 'barrier', high: 'overhead', sfx: { trash: 'clang' } },
};
const guessRun = g => { const l = lookOf(g); return /alarm/.test(l) ? 'escape' : /chapel|grounds/.test(l) ? 'wedding' : /palace|throne/.test(l) ? 'palace' : /desert/.test(l) || g.set.terrain ? 'desert' : g.set.room ? 'base' : 'street'; };
const TRIPS = ['Nailed the landing. Of the fall.', 'Who put that there?', 'Meant to do that.', 'The stunt double is on break.'];

export const run = activity({
  id: 'run', buttons: { a: 'Jump', b: 'Slide' }, stick: true, hint: 'Steer around trouble, or jump it.',
  presets: {
    wedding: { style: 'wedding' }, escape: { style: 'escape', blasts: true }, chase: { style: 'base', slide: 'Dive' }, desert: { style: 'desert' },
  },
  init(g, s, o) {
    const p = g.player;
    s.pts = (o.path || [[p.x, p.y, p.z], g.by(p, 0, 40)]).map(q => g.spot(q));
    if (s.pts.length === 1) s.pts.unshift({ x: p.x, y: p.y, z: p.z });
    s.seg = []; s.len = 0;
    for (let i = 0; i < s.pts.length - 1; i++) { const a = s.pts[i], b = s.pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z); s.seg.push({ a, b, l, d: s.len, yaw: l > 0.01 ? Math.atan2(b.x - a.x, b.z - a.z) : s.seg.at(-1)?.yaw ?? p.yaw }); s.len += l; }
    const named = o.style || o.preset;
    s.style = RUNS[named] ? named : guessRun(g); const S = s.S = RUNS[s.style];
    s.speed = o.speed || 6;
    Object.assign(s, { d: 0, x: 0, vx: 0, w: o.width || R.widthM, air: 0, h: 0, vy: 0, slide: 0, slow: 0, boost: 0, hits: 0, got: 0, hp: 100, streak: 0, cleared: 0, vel: s.speed * 0.7, fk: 0, dragX: 0 });
    s.maxHp = 100; s.kept = keep(p);
    const n = o.obstacles ?? 6, list = Array.isArray(n) ? n : Array.from({ length: n }, (_, i) => 0.15 + 0.75 * i / Math.max(1, n));
    const custom = !!(o.model || o.shape), variety = o.variety ?? !custom;
    const ground = q => { q.y = g.world.ground(q.x, q.z, q.y + 0.5); return q; };
    const specs = list.map(e => (typeof e === 'object' ? { ...e } : { at: e }));
    if (o.door) specs.push({ at: typeof o.door === 'number' ? o.door : 0.93, kind: 'high', look: 'door', finale: true, ...(typeof o.door === 'object' ? o.door : {}) });
    s.obs = specs.map((spec, i) => {
      const d = spec.at * s.len, gap = (i ? spec.at - specs[i - 1].at : spec.at) * s.len / s.speed;
      let kind = spec.kind || 'low';
      if (!spec.kind && variety && i > 0 && gap > 0.7) kind = i % 4 === 2 && S.high ? 'high' : i % 4 === 1 ? 'hurdle' : 'low';
      const wide = kind === 'high' || kind === 'hurdle';
      const x = spec.x !== undefined ? spec.x * s.w : wide ? 0 : [-0.6, 0.6, 0][i % 3] * s.w;
      const q = ground(this.at(s, d, x));
      const size = spec.size || o.size || [1.2, 0.7, 0.6];
      const ob = { d, x, kind, i, spec, half: wide ? s.w + 1 : (o.size || spec.size ? clamp(size[0] / 2 + 0.25, 0.6, 1.4) : R.hitHalfM + 0.1) };
      const model = spec.model || o.model;
      if ((custom || spec.model || spec.shape) && !spec.look && !(wide && !spec.model && !spec.shape && !o.model)) ob.p = temp(g, s, 'obs', { at: q, yaw: q.yaw, shape: model ? undefined : spec.shape || o.shape || 'box', model, size, color: spec.color ?? o.color ?? 0x806040 });
      else {
        ob.look = spec.look || (kind === 'high' ? S.high || 'overhead' : kind === 'hurdle' ? S.hurdle : S.low[i % S.low.length]);
        ob.span = wide ? this.span(g, s, d) : 0;
        ob.p = dressed(g, s, 'obs', { at: q, yaw: q.yaw, size, color: spec.color ?? o.color, blob: !wide });
      }
      ob.p.data.ob = ob; return ob;
    }).sort((a, b) => a.d - b.d);
    s.hasHigh = s.obs.some(b => b.kind === 'high');
    g.activity.buttons = { a: o.jump || 'Jump', b: o.slide || (s.hasHigh ? 'Slide' : 'Hop') };
    if (s.hasHigh && !o.hint) g.hint('Jump the low stuff. Slide under the high.', 5);
    const np = o.pickups ?? 5;
    s.pick = Array.from({ length: np }, (_, i) => {
      let d = (0.1 + 0.8 * (i + 0.5) / np) * s.len, x = g.rand.range(-0.7, 0.7) * s.w, up = 1;
      const near = s.obs.find(b => Math.abs(b.d - d) < 2.5);
      if (near) { if (near.kind === 'hurdle') { d = near.d; up = 2.1; } else if (near.kind === 'high') { d = near.d; up = 0.5; } else x = (near.x > 0 ? -0.75 : 0.75) * s.w; }
      const q = ground(this.at(s, d, x));
      return { d, x, up, p: dressed(g, s, 'coin', { at: [q.x, q.y + up, q.z], size: [0.4, 0.4, 0.4] }) };
    });
    const tag = (list, back) => [].concat(list || []).map((c, i) => ({ a: g.thing(c, true), i, gap: back + i * 1.1, gap0: back + i * 1.1 })).filter(c => c.a).map(c => { Object.assign(c, { lead: c.a.leader, was: c.a.driven, k: keep(c.a) }); c.a.stop(); c.a.leader = null; c.a.driven = true; return c; });
    s.chasers = tag(o.chasers, 4.5); s.crew = tag(o.crew, 1.6);
    s.events = (o.onAt || []).map(e => ({ ...e }));
    p.stop(); p.driven = true; this.place(g, s);
    if (!o.keepCam) g.cam.drive((c, dt) => {
      const ahead = this.at(s, Math.min(s.len, s.d + 5), s.x * 0.5), here = this.at(s, s.d, s.x * 0.65);
      const far = Math.hypot(ahead.x - here.x, ahead.z - here.z) > 1;
      const want = far ? Math.atan2(ahead.x - here.x, ahead.z - here.z) : s.seg.at(-1).yaw;
      const snap = !dt || s.cy === undefined;
      s.cy = snap ? want : s.cy + wrap(want - s.cy) * (1 - Math.exp(-4 * dt));
      s.cgy = snap ? s.gy : damp(s.cgy, s.gy, 6, dt);
      const tall = g.aspect < 1 ? 1.2 : 1, back = (o.camDist || R.camBackM) * tall;
      s.fk = damp(s.fk, s.boost > 0 ? 1 : 0, 5, dt);
      const piv = v3(p.x, s.cgy + 1.4, p.z);
      c.at = v3(here.x + Math.sin(s.cy) * 1.6, s.cgy + 1.25, here.z + Math.cos(s.cy) * 1.6);
      c.pos = g.cam.pull(piv, v3(here.x - Math.sin(s.cy) * back, s.cgy + R.camUpM, here.z - Math.cos(s.cy) * back));
      c.fov = R.fovDeg + 7 * s.fk * motion(g);
    }, 0.4);
  },
  // How far a full-width obstacle may reach before it meets a wall.
  span(g, s, d) {
    let r = s.w + 0.6;
    for (const sd of [-1, 1]) for (let x = 0.6; x < r; x += 0.2) { const q = this.at(s, d, x * sd); if (g.world.blocked(q.x, q.z, 0.1, q.y)) { r = Math.max(0.8, x); break; } }
    return r;
  },
  at(s, d, x) { const q = s.seg.find(q => q.l > 0 && d <= q.d + q.l) || s.seg[s.seg.length - 1], u = clamp((d - q.d) / (q.l || 1), 0, 1); return { x: lerp(q.a.x, q.b.x, u) - Math.cos(q.yaw) * x, y: lerp(q.a.y, q.b.y, u), z: lerp(q.a.z, q.b.z, u) + Math.sin(q.yaw) * x, yaw: q.yaw }; },
  place(g, s, dt = 0) {
    const p = g.player; let q = this.at(s, s.d, s.x);
    // never steer into a wall
    if (Math.abs(s.x) > 0.05 && g.world.cols.length && g.world.blocked(q.x, q.z, 0.25, q.y)) {
      const c = this.at(s, s.d, 0);
      if (!g.world.blocked(c.x, c.z, 0.25, c.y)) { for (let i = 0; i < 8 && g.world.blocked(q.x, q.z, 0.25, q.y); i++) { s.x *= 0.8; q = this.at(s, s.d, s.x); } }
    }
    s.gy = g.world.ground(q.x, q.z, q.y + 0.5); p.x = q.x; p.z = q.z; p.yaw = dt ? turn(p.yaw, q.yaw - s.vx * 0.04, 12, dt) : q.yaw; p.y = s.gy + s.h;
    p.roll = dt ? damp(p.roll, s.vx * 0.025, 10, dt) : 0;
  },
  update(g, s, dt, I) {
    const p = g.player, o = s.o;
    s.slow -= dt; s.boost -= dt;
    const target = s.speed * (s.slow > 0 ? R.slowK : s.boost > 0 ? R.boostK : 1);
    s.vel = damp(s.vel, target, s.slow > 0 ? 10 : 4, dt); const sp = s.vel;
    const d0 = s.d; s.d = Math.min(s.len, s.d + sp * dt);
    const drag = dragStick(s, I, dt), ix = I.x || drag;
    s.vx = approach(s.vx, ix * R.steerMps, R.steerMps / (ix ? R.accelS : R.accelS * 0.7) * dt); s.x = clamp(s.x + s.vx * dt, -s.w, s.w);

    // jump and slide
    const grounded = s.h <= 0 && s.vy <= 0;
    const ky = Math.abs(I.y) > 0.7 && Math.abs(I.y) > Math.abs(I.x);
    if (ky && !s.ky && !g.auto) I.press(I.y > 0 ? 'a' : 'b');
    s.ky = ky || (s.ky && Math.abs(I.y) > 0.4);
    if (isTouch(I) && I.tap) I.press('a');
    if (!s.hasHigh && I.take('b')) I.press('a');
    if (use(I, 'a', grounded, R.bufferS)) {
      s.vy = 2 * R.jumpM / R.jumpUpS; s.h = 0.001; s.slide = 0; s.slam = false; s.held = !!I.down.a;
      strike(p, 'jump', 0.1, { len: 0.8 }); g.sfx('whoosh', { vol: 0.4 }); g.fx('dust', { at: p, feet: true, scale: 0.5 }); cue(s, 'jump'); say(g, s, 'jump');
    }
    if (s.hasHigh && use(I, 'b', s.slide <= 0.1, R.bufferS)) {
      if (!grounded) { s.vy = Math.min(s.vy, -9); s.slam = true; } else this.slide(g, s);
    }
    if (s.h > 0 || s.vy > 0) {
      const grav = 2 * R.jumpM / (R.jumpUpS * R.jumpUpS), v0 = 2 * R.jumpM / R.jumpUpS;
      // a tap still clears anything; holding floats a little
      const hang = I.down.a && Math.abs(s.vy) < v0 * 0.3 ? 0.55 : 1;
      s.vy -= grav * (s.vy < 0 ? R.fallK : 1) * hang * dt; s.h += s.vy * dt;
      if (s.h <= 0) { s.h = 0; s.vy = 0; g.fx('dust', { at: p, feet: true, scale: 0.6 }); g.sfx('thump', { vol: 0.3 }); if (p.act?.name === 'jump') p.act = null; cue(s, 'land'); if (s.slam) { s.slam = false; this.slide(g, s); } }
    }
    s.air = s.h > 0 ? Math.max(0.01, 0.35 + s.vy * 0.04) : 0;
    if (s.slide > 0) { s.slide -= dt; if (s.slide <= 0 && p.act?.name === 'dive') p.act = null; }
    p.speed = s.h > 0 || s.slide > 0 ? 0 : sp;

    for (const b of s.obs) {
      if (b.done) continue;
      const t = (b.d - s.d) / Math.max(2, sp);
      if (!b.told && t < 1.4) {
        b.told = true;
        if (b.kind === 'high') { g.sfx(b.look === 'door' ? 'gears' : 'beep', { vol: 0.35, rate: 0.8 }); if (!s.toldHigh) { s.toldHigh = 1; hint(g, s, `${g.activity.buttons.b} under that!`, 2); } }
        if (b.kind === 'hurdle') { g.sfx('beep', { vol: 0.25, rate: 1.3 }); if (!s.toldLow) { s.toldLow = 1; hint(g, s, 'Jump!', 1.5); } }
        if (b.spec.finale) say(g, s, 'door');
      }
      if (b.d > s.d + 0.2) continue;
      const inLane = Math.abs(b.x - s.x) < b.half * (g.assist ? 0.85 : 1);
      const safe = !inLane || (b.kind === 'high' ? s.slide > 0 || s.slam : b.kind === 'tall' ? false : s.h > 0.3 || s.vy > 0);
      // forgive a move that starts a hair late
      if (!safe && b.kind !== 'tall') { b.late ??= s.t; if (s.t - b.late < R.coyoteS) continue; }
      b.done = true; s.last = b.p;
      if (!safe) {
        s.hits++; s.slow = R.slowS; s.boost = 0; s.streak = 0; b.hit = true; s.slide = 0;
        p.do(b.kind === 'high' ? 'bonk' : 'bump', { speed: 1.4 }); mood(p, 'pain', 1);
        g.sfx(b.spec.sfx || s.S.sfx[b.look] || 'bonk', { vol: 0.8 }); if (s.S.sfx[b.look]) g.sfx('bonk', { vol: 0.5 });
        g.fx(b.look === 'cake' ? 'foam' : b.look === 'urn' ? 'debris' : 'bonk', { at: b.look === 'cake' || b.look === 'urn' ? v3(b.p.x, b.p.y + 1, b.p.z) : p.head, scale: 0.8 });
        g.hurt(0.3); stop(g, FEEL.stopLightS);
        cue(s, 'crash', { b }); say(g, s, 'hit'); o.onHit?.(g, s, b);
        if (!has(s, 'hit') && s.hits % 2 === 0) quip(g, s, TRIPS);
        if (s.hits % 3 === 0) crowd(g, s, 'laugh', 0.35);
        for (const c of s.chasers) c.gap = Math.max(1.8, c.gap - 1.5);
        if (o.lives && s.hits >= o.lives && !isSoft(g, s)) { p.speed = 0; return lose(g, s, 'Cut! Watch where you are running.'); }
      } else if (inLane) {
        s.cleared++; b.cleared = true; bonus(g, s, 75, 'clear'); g.sfx('whoosh', { vol: 0.3, rate: 1.3 }); cue(s, 'clear', { b }); say(g, s, 'clear');
        if (b.spec.finale) { slowmo(g, s, 0.4, 0.6); g.emit('rate', { r: 'perfect', streak: g.streak }); g.sfx('doorSlam', { vol: 0.6 }); }
        else if (s.cleared % 3 === 0) { s.boost = R.boostS; g.emit('rate', { r: 'perfect', streak: g.streak }); }
      } else if (Math.abs(b.x - s.x) < b.half + 0.5) { bonus(g, s, 50, 'near'); g.sfx('whoosh', { vol: 0.25, rate: 1.5 }); say(g, s, 'near'); }
    }
    for (const c of s.pick) {
      if (c.done) continue;
      const near = c.d - s.d;
      if (near < 1.2 && Math.abs(c.x - s.x) < R.pickHalfM * (isTouch(I) ? 1.2 : 1) && (c.up < 1.5 || s.h > 0.2)) {
        c.done = true; c.got = true; s.got++; s.streak++;
        cue(s, 'coin', { at: v3(c.p.x, c.p.y, c.p.z) }); c.p.remove();
        g.sfx('coin', { vol: 0.45, rate: streakRate(s.streak - 1) }); g.award(100, 'coin'); say(g, s, 'coin');
        if (s.streak % 5 === 0) s.boost = R.boostS;
      } else if (near < -0.6) { c.done = true; s.streak = 0; }
    }
    this.place(g, s, dt);
    if (s.h <= 0 && s.slide <= 0 && gate(s, 'runStep', 1.8 / Math.max(2, sp))) g.sfx(g.set.terrain ? 'sandstep' : 'step', { vol: 0.25 });
    this.follow(g, s, dt, sp);
    if ((o.blasts ?? (!!o.style && s.S.blasts)) && gate(s, 'rblast', 1.1)) { const q = this.at(s, Math.min(s.len, s.d + 12), (g.rand() < 0.5 ? -1 : 1) * (s.w + 1.2)); g.fx('explode', { at: [q.x, q.y + g.rand.range(1, 2.5), q.z], scale: 0.5 }); g.sfx('explode', { vol: 0.25 }); g.shake(0.15); }
    const k = s.len ? s.d / s.len : 1;
    for (const [i, sg] of s.seg.entries()) if (i && d0 < sg.d && s.d >= sg.d) o.onLeg?.(g, s, i);
    for (const e of s.events) if (!e.done && k >= e.at) { e.done = true; e.fn?.(g, s); }
    o.onK?.(g, s, k);
    s.bars = [hpBar(o.label || 'Escape', k, '#60b0ff')];
    s.count = s.pick.length ? `${s.got}/${s.pick.length}` : '';
    if (o.time && !s.overtime) {
      const left = clock(g, s, o.time * g.diff.time);
      if (left <= 0 && s.d < s.len) { if (isSoft(g, s)) { s.overtime = true; say(g, s, 'fail'); toast(g, s, 'Overtime! Keep running.', true); } else { p.speed = 0; return lose(g, s, 'Cut! Too slow.'); } }
    }
    if (s.d >= s.len) { say(g, s, 'end'); return done(g, s, s.overtime ? 0.4 : 1 - s.hits * 0.15 + (s.hits && s.pick.length && s.got === s.pick.length ? 0.1 : 0), { t: 0 }); }
  },
  follow(g, s, dt, sp) {
    for (const c of [...s.crew, ...s.chasers]) {
      c.gap = damp(c.gap, c.gap0, 0.3, dt);
      const side = ((c.i % 2 ? 1 : -1) * 0.55) * s.w + (s.crew.includes(c) ? s.x * 0.8 + (c.i % 2 ? 0.6 : -0.6) : 0), d = s.d - c.gap, q = this.at(s, Math.max(0, d), side);
      if (d < 0) { q.x += Math.sin(q.yaw) * d; q.z += Math.cos(q.yaw) * d; }
      c.a.x = damp(c.a.x, q.x, 10, dt); c.a.z = damp(c.a.z, q.z, 10, dt); c.a.y = g.world.ground(c.a.x, c.a.z, q.y + 0.5); c.a.yaw = turn(c.a.yaw, q.yaw, 8, dt); c.a.speed = sp;
      for (const b of s.obs) if (Math.abs(b.d - d) < 1.2 && (b.kind === 'hurdle' || b.kind === 'high') && c.ob !== b) { c.ob = b; c.a.do(b.kind === 'high' ? 'dive' : 'jump', { speed: 1.4 }); }
    }
  },
  slide(g, s) { const p = g.player; s.slide = R.slideS * (g.assist ? 1.3 : 1); p.do('dive', { speed: 1.3 }); if (p.act) p.act.t = 0.12; g.sfx('skid', { vol: 0.3 }); cue(s, 'slide'); say(g, s, 'slide'); },
  bot(g, s, I) {
    const sp = Math.max(3, s.vel), b = s.obs.find(b => !b.done && b.d - s.d < sp * 1.3), c = s.pick.find(c => !c.done && c.d - s.d < 12);
    let tx = c ? c.x : 0;
    if (b) {
      const t = (b.d - s.d) / sp;
      if (b.kind === 'high') { if (t < 0.3 && s.slide <= 0.05) I.press('b'); }
      else if (b.kind === 'hurdle') { if (t < 0.25 && s.h <= 0) I.press('a'); }
      else {
        const aim = c && c.d < b.d + 4 ? c.x : s.x;
        const opts = [-0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9].map(k => k * s.w).filter(x => Math.abs(x - b.x) > b.half + 0.15);
        if (opts.length) tx = opts.sort((m, n) => Math.abs(m - aim) - Math.abs(n - aim))[0];
        if (t < 0.25 && Math.abs(b.x - s.x) < b.half + 0.1 && s.h <= 0 && b.kind !== 'tall') I.press('a');
      }
    }
    I.x = clamp((tx - s.x) * 3, -1, 1);
  },
  end(g, s) {
    const p = g.player; if (p) { p.driven = false; p.speed = 0; p.y = s.gy; p.roll = 0; if (['jump', 'dive'].includes(p.act?.name)) p.act = null; }
    for (const c of [...s.chasers, ...s.crew]) { c.a.driven = !!c.was; c.a.speed = 0; if (c.lead) c.a.follow(c.lead); }
    sweep(s);
  },
});
