// Deterministic capture hook for ?trailer=1. No clock, audio or network:
// the caller advances the real simulation one frame at a time.
import * as sim from './sim.js';
import * as H from './hero.js';
import * as ai from './ai.js';
import * as skills from './skills.js';
import * as level from './level.js';
import * as loot from './loot.js';
import { STEP, T } from './tuning.js';
import { createBot, drive } from './bot.js';
import { CLASSES } from './classes.js';
import { floorLevel } from './bestiary.js';
import { rng, lerp, smooth, damp } from './util.js';
import { Sheet } from './sheet.js';

export function director({ view, hud, camp }) {
  let g = null, hero = null, bot, auto = true, acc = 0, cam = null, camT = 0, log = [], o = {}, scene = 'run', sm = null, sheet = null;
  const D = Math.PI / 180;

  function makeHero(c) {
    const h = H.createHero({ cls: c.cls ?? 0, seed: c.look ?? 4, pet: c.pet ?? 0, name: c.name });
    h.look = { ...h.look, ...CLASSES[h.cls].look, back: 0, ...(c.wear || {}) };
    h.lv = c.lv ?? floorLevel(c.floor ?? 1) + 3; h.autoMods = true;
    if (c.bar) { c.bar.forEach((id, i) => { h.talents[id] = 3; if (c.mods?.[i] !== undefined && c.mods[i] >= 0) h.mods[id] = c.mods[i]; }); h.bar = [...c.bar, null, null, null, null].slice(0, 4); }
    else H.autoBuild(h, c.branch ?? 0);
    if (c.gear) { const R = rng(c.gear); for (const s of loot.SLOTS) h.gear[s] = loot.makeItem(R, h.lv, { slot: s.replace('2', ''), r: R.int(2, 4) }); if (c.keepWeapon) h.gear.weapon = H.starterKit(h.cls).weapon; }
    if (c.bag) { const R = rng(5); for (let i = 0; i < c.bag; i++) h.bag.push(loot.makeItem(R, h.lv, { min: 1, boost: 3 })); }
    return h;
  }

  function camera(c, v, dt) {
    let tx, tz;
    const f = cam.follow === 'boss' && g?.boss ? g.boss : cam.at ? { x: cam.at[0], z: cam.at[1] } : g && scene === 'run' ? g.p : { x: 0, z: 0 };
    tx = f.x; tz = f.z;
    if (cam.mid && g?.boss) { tx = lerp(g.p.x, g.boss.x, cam.mid); tz = lerp(g.p.z, g.boss.z, cam.mid); }
    if (!sm) sm = { x: tx, z: tz };
    const k = damp(cam.k ?? 5, dt); sm.x += (tx - sm.x) * k; sm.z += (tz - sm.z) * k;
    const u = cam.dur ? Math.min(1, camT / cam.dur) : 0, e = cam.linear ? u : smooth(u);
    const L = (n, d) => lerp(cam[n] ?? d, cam[n + '2'] ?? cam[n] ?? d, e);
    const yaw = L('yaw', 45) * D, pitch = L('pitch', 50) * D, d = L('d', 16), sh = v.trauma ** 2 * T.feel.shakeMaxM * (cam.shake ?? 0.6);
    const t = v.time * 38;
    c.at = [sm.x + L('ox', 0) + Math.sin(t) * sh, L('y', 1), sm.z + L('oz', 0) + Math.sin(t * 1.3) * sh];
    c.eye = [c.at[0] + Math.sin(yaw) * Math.cos(pitch) * d, c.at[1] + Math.sin(pitch) * d, c.at[2] + Math.cos(yaw) * Math.cos(pitch) * d];
    c.fov = L('fov', 36) * D; c.near = Math.min(2, d * 0.2); c.far = scene === 'camp' ? 420 : d + 60; c.shift = cam.shift || null; c.shadowR = Math.max(10, d * 0.9);
    if (scene === 'run') v.r.env.fogP[0] = d + 6;
  }

  function reset(c = {}) {
    Math.random = rng(c.fx ?? 99); view.fx.rand = Math.random;
    o = c; log = []; acc = 0; auto = c.auto ?? true; scene = c.scene || 'run';
    hero = makeHero(c);
    view.time = c.time ?? 10; view.pulseA = 0; view.zoomK = c.zoom ?? 1; view.heroLight = c.light;
    Object.assign(view.comfort, { shake: 1, flash: 1, motion: 1 });
    document.getElementById('sheet').hidden = true;
    document.body.dataset.hud = c.hud || 'none';
    setCam(c.cam);
    if (scene === 'camp') {
      g = null; hero.camp = c.camp || hero.camp.map(() => 3);
      view.stage = null; camp.load(hero.camp); camp.shot = c.shot || 'title'; camp.spin = c.spin ?? 0.35; camp.spinV = 0;
      camp.folk.forEach((f, i) => (f.t = 1 + i * 1.3));
      for (let i = 0; i < 30; i++) camp.draw(hero, 0.1, { noRender: true, camera: cam && camera, hideHero: c.hideHero });
      sm = null; draw(0); return api.state();
    }
    g = sim.createGame(hero, { floor: c.floor ?? 1, seed: c.seed ?? 5, god: c.god ?? true });
    for (let i = 0; i < (c.allies || 0); i++) ai.addAlly(g, i);
    view.revealAll = true; view.setGame(g);
    bot = createBot({ loot: !!c.loot, noExit: true, skill: c.skill ?? 0.8 });
    if (c.near !== undefined) {
      const f = c.near === 'boss' ? g.boss : g.roster[c.near] || g.roster[0], [dx, dz] = c.off || [4, 5];
      place(f.x + dx, f.z + dz); g.p.face = Math.atan2(f.x - g.p.x, f.z - g.p.z);
    }
    if (c.hpK) for (const f of g.foes) { f.hp *= c.hpK; f.maxHp *= c.hpK; }
    hud.reset(g); Object.assign(hud.opts, { numbers: true, chatter: !!c.chatter, captions: false, hints: false, guide: false, scale: 1.15 });
    draw(0, 0, true);
    return api.state();
  }
  function place(x, z) {
    const q = level.nearestOpen(g.lv, x, z); g.p.x = q.x; g.p.z = q.z; g.flow = null; view.camS.init = false; sm = null;
    [...g.minions, ...g.allies].forEach((m, i) => { const r = level.nearestOpen(g.lv, q.x + Math.cos(i * 2.4 + 1) * 2, q.z + Math.sin(i * 2.4 + 1) * 2); m.x = r.x; m.z = r.z; });
  }
  // Bring in a pack around a point.
  function pack(ids, x, z, r = 4, c = {}) {
    return ids.map((id, i) => {
      const a = (c.a ?? 0) + (i / ids.length) * (c.arc ?? Math.PI * 2), rr = r * (0.7 + 0.3 * ((i * 7) % 3) / 2);
      const q = level.nearestOpen(g.lv, x + Math.sin(a) * rr, z + Math.cos(a) * rr);
      const e = sim.spawnFoe(g, id, q.x, q.z, { weak: c.hp, elite: c.elite === i, mods: c.elite === i ? [1] : [] });
      if (c.wake !== false) { e.awake = true; e.state = 'chase'; e.seenT = 1; }
      return e;
    });
  }
  function setCam(c) { cam = c ? { ...c } : null; camT = 0; sm = null; }

  function advance(dt) {
    if (scene !== 'run' || o.hold) return;
    acc += dt;
    // Slow motion advances in partial steps so movement stays smooth.
    const h = dt > 0 && dt < STEP - 1e-9 ? dt : STEP;
    while (acc >= h - 1e-9) {
      if (auto) drive(bot, g, h);
      sim.step(g, h); acc -= h;
      for (const e of g.events.splice(0)) {
        if (o.mute?.includes(e.type)) continue;
        log.push({ type: e.type, at: +g.t.toFixed(3), el: e.el, kind: e.kind, id: e.id, basic: e.basic, heavy: e.heavy, crit: e.crit, mine: e.mine, big: e.big, small: e.small, fx: e.fx, r: e.r, k: e.k, mech: e.mech, elite: e.elite, combo: e.combo, ally: e.ally, dot: e.dot, x: e.x, z: e.z, n: e.n, tier: e.tier, boss: e.boss });
        view.event(e, g);
        if (o.hud && o.hud !== 'none') hud.event(e, g);
      }
    }
  }
  function draw(dt, real = dt, skip) {
    camT += real;
    const opt = { camera: cam ? camera : null, clean: !o.hud || o.hud === 'none', noRender: !!skip, hideHero: o.hideHero, range: o.range };
    if (scene === 'camp') return camp.draw(hero, dt, opt);
    view.draw(g, dt, opt);
    if (o.hud && o.hud !== 'none') hud.update(g, view, dt);
  }
  const api = {
    reset, place, pack, sim, ai, skills, level, loot, H, T, view, hud, camp,
    get g() { return g; }, get hero() { return hero; }, get opts() { return o; },
    camera(c) { setCam(c); return api; },
    auto(on) { auto = on; if (!on) sim.clearInput(g); },
    press(a, aim) { return sim.press(g, a, aim); },
    move(x, z) { g.input.mx = x; g.input.mz = z; },
    // `real` advances the camera independently for slow motion.
    step(dt = 1 / 60, real = dt) { advance(dt); draw(dt, real); return api.state(); },
    skip(sec, until) { for (let t = 0; t < sec; t += 1 / 30) { advance(1 / 30); draw(1 / 30, 0, true); if (until?.(g, log)) break; } return api.state(); },
    sheet(tab, sel) {
      const root = document.getElementById('sheet');
      sheet ||= new Sheet(root, { get hero() { return hero; }, inCamp: true, sound() {}, changed() {}, toast() {}, closeSheet() {}, built() {}, shop: () => ({ stock: [] }) });
      root.hidden = false; sheet.open(tab); if (sel !== undefined) { if (tab === 'skills') { sheet.node = sel; sheet.branch = 0; } else sheet.sel = sel; sheet.render(); }
    },
    events: () => log.splice(0),
    state: () => (g ? { t: +g.t.toFixed(4), x: +g.p.x.toFixed(4), z: +g.p.z.toFixed(4), kills: g.stats.kills, foes: g.foes.filter(f => f.hp > 0).length, awake: g.foes.filter(f => f.awake && f.hp > 0).length } : { t: view.time, scene }),
  };
  reset();
  return api;
}
