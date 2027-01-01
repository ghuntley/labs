// Staged scenes for the attract demo (?demo) and deterministic capture (?trailer=1).
// Everything here runs the real simulation; the director only places actors,
// hands input to the autopilot and moves the camera.
import * as R from './realm.js';
import * as H from './hero.js';
import { QUESTS, NPCS } from './data.js';
import { Game } from './game.js';
import { Pilot } from './pilot.js';
import { height } from './world.js';
import { Synth, Score, soundFor } from './audio.js';

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

export function veteran(cls, lvl, upto, rarity = 2) {
  const h = H.newHero(cls, [11, 22, 37, 44][cls]);
  h.lvl = lvl; h.seen = 31; h.ichor = 240;
  h.gear = [0, 1, 2, 3, 4].map((s) => H.makeItem(s, s === 0 ? Math.min(4, rarity + 1) : rarity, lvl, s * 13 + cls));
  if (lvl >= 5) { h.gear[0].inf = 2; h.gear[0].rank = 2; }
  const stop = upto === 'all' ? QUESTS.length : QUESTS.findIndex((q) => q.id === upto);
  for (let i = 0; i < stop; i++) if (!QUESTS[i].side) h.quests[i] = H.DONE;
  return h;
}

export async function direct(app, { capture, demo, params }) {
  const v = app.view;
  let seed = 99; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  function scene(o = {}) {
    if (capture) { Math.random = rnd; seed = o.seed || 99; }
    const h = o.hero || veteran(o.cls ?? 0, o.lvl ?? 1, o.upto ?? 'draw', o.rarity ?? 1);
    if (o.accept) for (const id of [].concat(o.accept)) h.quests[QUESTS.findIndex((q) => q.id === id)] = 1;
    app.pilot = null; app.game = null;
    const g = new Game(h, (t, d) => { if (!g.mute) app.onEvent(t, d); }, { seed: o.seed || 11, realm: { roamers: o.roamers ?? 4 } });
    g.god = o.god ?? false;
    const dmg = g.damage.bind(g); g.damage = (n, s, k) => dmg(g.god ? Math.min(n, Math.max(0, g.p.hp - g.st.maxHp * 0.35)) : n, s, k);
    if (o.at) g.place(o.at[0], o.at[1], o.at[2] ?? Math.PI);
    if (o.party) { g.muster(); }
    g.area = R.areaAt(g.p.x, g.p.z);
    app.begin(g); app.hud.bT = 0; v.cine = null; v.autoCam = false; v.camDist = o.dist || 9.5; v.camPitch = o.pitch ?? 0.27; v.snapCam(); v.trauma = 0; v.hurt = 0; v.desat = 0; v.cheer = 0; v.fade = 0;
    if (o.ess) g.p.ess = o.ess;
    return g;
  }
  const mob = (g, kind, n = 0) => g.mobs.filter((m) => m.kind === kind)[n];
  const hunt = (g, m, o = {}) => (app.pilot = new Pilot(g, { quests: false, hunt: () => (g.valid(m) ? m : g.mobs.find((x) => x.state === 'fight' && g.engagedByMe(x))), ...o }));
  const skip = (g, sec, until) => { g.mute = true; for (let t = 0; t < sec; t += 1 / 30) { app.pilot?.update(1 / 30); g.update(1 / 30); if (until?.(g)) break; } g.mute = false; v.snap = true; };
  const skipUntil = (g, fn, max = 60) => skip(g, max, fn);

  if (demo && !capture) {
    // A compressed tour used by automated checks: real rules, brisk pace.
    const mode = params.get('demo');
    let g;
    if (mode === 'path') {
      // Manual control from a prepared checkpoint: a finished hunt to hand in.
      const h = veteran(1, 3, 'stag', 1); h.quests[3] = 2; h.xp = H.xpNeed(3) - 100; h.ichor = 60;
      scene({ hero: h, at: [8, 95, Math.PI] });
      return;
    }
    if (mode === 'boss') {
      g = scene({ cls: 0, lvl: 10, upto: 'king', accept: 'king', at: [14, -104], party: true, god: true, rarity: 3 });
      hunt(g, g.mobs[R.BOSS]); skipUntil(g, () => g.mobs[R.BOSS].hp < g.mobs[R.BOSS].max * 0.12 && g.view.boss.phase === 3, 200);
    } else {
      const h = veteran(+(params.get('cls') || 1) & 3, 3, 'rite', 1); h.xp = H.xpNeed(3) - 50;
      g = scene({ hero: h, at: [8, 92] });
      app.pilot = new Pilot(g, { talkSec: 0.8 });
    }
    v.autoCam = true; app.timeScale = R.clamp(+params.get('speed') || 2, 0.25, 4);
    return;
  }

  // ------------------------------------------------------------ capture API
  document.body.classList.add('capture');
  await Promise.all([document.fonts.load('900 40px Cinzel'), document.fonts.load('800 20px Alegreya'), document.fonts.load('500 20px Alegreya')]).catch(() => {});
  const log = []; let clock = 0;
  app.tap = (type, d) => {
    const g = app.game;
    if (type === 'ichor') log.push({ t: clock, n: 'coin', o: { n: 3 } });
    soundFor(type, d, g, (n, o) => log.push({ t: clock, n, o: o || {} }));
  };
  // CSS animations follow the capture clock.
  const born = new WeakMap();
  const syncCss = () => { for (const a of document.getAnimations()) { if (!born.has(a)) { born.set(a, clock); a.pause(); } a.currentTime = (clock - born.get(a)) * 1000; } };

  let shot = null, st = 0;
  const orbitCam = (c, ang, dist, hgt, look = 1.5, fov = 50) => { const y = c.y ?? height(c.x, c.z); let px = c.x + Math.sin(ang) * dist, pz = c.z + Math.cos(ang) * dist; v.cine = { px, pz, py: Math.max(y + hgt, height(px, pz) + 0.6), x: c.x, y: y + look, z: c.z, fov }; };
  const follow = { x: 0, y: 0, z: 0 };
  const track = (pts, k, dt, w) => { let x = 0, y = 0, z = 0, tw = 0; pts.forEach((p, i) => { const q = w ? w[i] : 1; x += p.x * q; y += p.y * q; z += p.z * q; tw += q; }); x /= tw; y /= tw; z /= tw; const e = k >= 1 ? 1 : 1 - Math.exp(-k * dt); follow.x += (x - follow.x) * e; follow.y += (y - follow.y) * e; follow.z += (z - follow.z) * e; return follow; };
  const run = (g, x, z) => { app.pilot = { update: () => { const a = Math.atan2(x - g.p.x, z - g.p.z); g.input.camYaw = a; g.input.x = 0; g.input.z = 1; } }; };

  const SHOTS = {
    // Establishing: sweep down over Providence toward the hero, cathedral far beyond.
    vista: { dur: 3.2, setup() { const g = scene({ cls: 0, lvl: 6, upto: 'orphans', at: [6, 76, Math.PI], party: true, rarity: 3 }); run(g, 9, 40); g.p.runT = 3; skip(g, 0.6); return { g }; },
      cam(s, u, dt) { const e = ease(u), f = track([s.g.p], u ? 6 : 1, dt); v.cine = { px: f.x + lerp(16, 3.5, e), py: f.y + lerp(20, 2.6, e), pz: f.z + lerp(26, 8, e), x: f.x + lerp(4, 0, e), y: f.y + lerp(4, 3.2, e), z: f.z - lerp(40, 20, e), fov: lerp(58, 52, e) }; }, clean: true },
    town: { dur: 2.4, setup() { const g = scene({ cls: 3, lvl: 4, upto: 'rite', at: [12, 104, Math.PI + 0.3], rarity: 2 }); const n = NPCS[0]; run(g, n.x + 1.5, n.z + 3); return { g }; },
      cam(s, u, dt) { const f = track([s.g.p], u ? 5 : 1, dt); orbitCam(f, lerp(2.2, 2.9, u), lerp(7, 5.5, u), lerp(1.2, 2.0, u), 1.8, 50); }, clean: true },
    charge: { dur: 2.6, setup() { const g = scene({ cls: 0, lvl: 4, upto: 'stag', accept: 'stag', at: [-76, 44, -Math.PI / 2 + 0.2], god: true, ess: 60, rarity: 2 }); const m = mob(g, 'stag'); g.setTarget(m.i, true);
        return { g, m, fired: 0 }; },
      tick(s, t) { const { g, m } = s; if (t > 0.35 && !s.fired) { s.fired = 1; g.use(1); } if (t > 0.9 && s.fired === 1) { s.fired = 2; hunt(g, m); } if (t > 1.5 && s.fired === 2) { s.fired = 3; g.p.gcd = 0; g.p.ess = 100; g.use(2); } },
      cam(s, u, dt) { const f = track([s.g.p, s.m], u ? 5 : 1, dt, [1.5, 1]); orbitCam(f, lerp(0.5, 1.25, ease(u)), lerp(11, 8.5, u), lerp(1.6, 2.6, u), 2.2, 52); } },
    duel: { dur: 2.6, setup() { const g = scene({ cls: 2, lvl: 6, upto: 'orphans', at: [-40, 44, 0], god: true, ess: 100, rarity: 3, party: false });
        const r = g.link.r, ids = [1, 2, 3, 8].map((i) => r.mobs[i]); const c = { x: -46, z: 58 }; g.place(c.x, c.z, 0.6);
        ids.forEach((m, i) => { const a = i * 1.7 + 0.3; m.x = m.hx = c.x + Math.sin(a) * 5; m.z = m.hz = c.z + Math.cos(a) * 5; m.hp = m.max = m.max * 3; R.hitMob(r, r.heroes.get(1), m, 1); });
        g.mobs.forEach((m) => (m.fresh = true)); g.adopt(g.link.view()); hunt(g, g.mobs[1]); skip(g, 0.5); g.use(4); return { g, n: 0 }; },
      tick(s, t) { if (t > 0.5 && s.n === 0) { s.n = 1; s.g.p.gcd = 0; s.g.p.cds[3] = 0; s.g.use(3); } if (t > 1.7 && s.n === 1) { s.n = 2; s.g.p.gcd = 0; s.g.p.ess = 100; s.g.use(1); } },
      cam(s, u, dt) { const f = track([s.g.p], u ? 4 : 1, dt); orbitCam(f, lerp(0.4, 1.6, u), 7.5, lerp(3.4, 2.2, u), 1.2, 55); } },
    caster: { dur: 2.8, setup() { const g = scene({ cls: 1, lvl: 7, upto: 'maw', accept: 'maw', at: [76, 12, 1.9], god: true, ess: 100, rarity: 3, party: true }); const m = mob(g, 'maw'); hunt(g, m); skip(g, 2.2); g.p.cds.fill(0); g.p.ess = 100; g.p.gcd = 0; g.p.cast = null; return { g, m, n: 0 }; },
      tick(s, t) { const g = s.g; if (t > 0.1 && s.n === 0) { s.n = 1; g.p.gcd = 0; g.p.cast = null; g.use(3); } if (t > 1.0 && s.n === 1) { s.n = 2; g.p.gcd = 0; g.p.cast = null; g.p.ess = 100; g.p.cds[4] = 0; g.use(4); } },
      cam(s, u, dt) { const g = s.g, a = Math.atan2(g.p.x - s.m.x, g.p.z - s.m.z), f = track([g.p, s.m], u ? 4 : 1, dt, [1.3, 1]); orbitCam(f, a + lerp(0.75, 0.45, u), lerp(17, 14, u), lerp(3, 4.5, u), 2.2, 52); } },
    reach: { dur: 2.4, setup() { const g = scene({ cls: 3, lvl: 8, upto: 'deadlock', accept: 'deadlock', at: [-40, -50, -2], god: true, party: true, ess: 100, rarity: 3 }); const m = mob(g, 'golem'); hunt(g, m); skip(g, 3); for (const b of g.link.r.heroes.values()) if (b.bot && b.party) b.hp = 450; g.p.cds.fill(0); return { g, m, n: 0 }; },
      tick(s, t) { if (t > 0.4 && !s.n) { s.n = 1; s.g.p.gcd = 0; s.g.p.cast = null; s.g.p.cds[3] = 0; s.g.use(3); } },
      cam(s, u, dt) { const f = track([s.g.p, s.m], u ? 3 : 1, dt); orbitCam(f, lerp(-1.0, -0.4, u), 14, lerp(6, 3.5, u), 2.5, 55); } },
    levelup: { dur: 2.2, setup() { const g = scene({ cls: 1, lvl: 4, upto: 'leeches', at: [-30, 66, 0.8], rarity: 2 }); g.hero.xp = H.xpNeed(4) - 10; return { g, n: 0 }; },
      tick(s, t) { if (t > 0.3 && !s.n) { s.n = 1; s.g.gainXp(50); s.g.dropLoot({ x: s.g.p.x + 3, z: s.g.p.z + 2 }, H.makeItem(1, 3, 6, 5)); } },
      cam(s, u) { orbitCam(s.g.p, lerp(0.5, 1.2, u), lerp(6, 8, u), lerp(1.0, 2.2, u), 1.9, 50); } },
    pact: { dur: 2.4, setup() { const g = scene({ cls: 0, lvl: 9, upto: 'king', accept: 'king', at: [12, -99, Math.PI], party: true, rarity: 3 }); let i = 0; for (const b of g.link.r.heroes.values()) if (b.bot && b.party) { const a = [2.2, -2.2, 3.14][i++ % 3]; b.x = g.p.x + Math.sin(a) * 3; b.z = g.p.z - Math.cos(a) * 3 + 1; } skip(g, 0.1); return { g, n: 0 }; },
      tick(s, t) { if (t > 0.45 && !s.n) { s.n = 1; s.g.sealPact(); } },
      cam(s, u) { orbitCam(s.g.p, Math.PI + lerp(-0.5, 0.3, u), lerp(8, 6.5, ease(u)), lerp(1.0, 1.8, u), 1.7, 52); } },
    bossIn: { dur: 2.6, setup() { const g = scene({ cls: 0, lvl: 10, upto: 'king', accept: 'king', at: [14, -108, Math.PI], party: true, god: true, rarity: 3 }); run(g, 14, -125); return { g, m: g.mobs[R.BOSS] }; },
      cam(s, u) { const e = ease(u); v.cine = { px: lerp(17, 19, e), py: 12 + lerp(1.2, 3.5, e), pz: lerp(-100, -116, e), x: 14, y: 12 + lerp(4, 6.5, e), z: -134, fov: 55 }; } },
    bossFight: { dur: 3.2, setup() { const g = bossScene(0.9, 'cleave'); return { g, m: g.mobs[R.BOSS] }; },
      cam(s, u, dt) { const f = track([s.g.p, s.m], u ? 3 : 1, dt, [1, 1.2]); const a = (s.a ??= Math.atan2(s.g.p.x - s.m.x, s.g.p.z - s.m.z)); orbitCam(f, a + lerp(0.9, 0.3, u), lerp(19, 16, u), lerp(5, 8, u), 3.5, 55); } },
    bossRain: { dur: 2.6, setup() { const g = bossScene(0.55, 'rain', 1); return { g, m: g.mobs[R.BOSS] }; },
      cam(s, u, dt) { const f = track([s.g.p, s.m], u ? 3 : 1, dt, [1, 1]); orbitCam(f, lerp(-0.6, 0.1, u), 24, lerp(17, 13, u), 1, 55); } },
    bossHud: { dur: 3, setup() { const g = bossScene(0.8, 'soak', 2); v.camDist = 11; v.autoCam = true; skip(g, 1.2); v.camYaw = Math.atan2(g.mobs[R.BOSS].x - g.p.x, g.mobs[R.BOSS].z - g.p.z) + 0.4; return { g }; }, hud: true },
    bossSlow: { dur: 3, speed: (u) => (u < 0.25 ? 1 : u < 0.7 ? 0.25 : lerp(0.25, 1.2, (u - 0.7) / 0.3)), setup() { const g = bossScene(0.28, 'collapse', 0); skipUntil(g, () => g.teles.some((t) => t.shape === 'ring' && g.t - t.start > t.dur - 0.75), 8); g.p.ess = 100; return { g, m: g.mobs[R.BOSS], n: 0 }; },
      tick(s, t) { if (t > 0.5 && !s.n) { s.n = 1; const g = s.g; g.p.gcd = 0; g.p.cds[2] = 0; g.p.ess = 100; g.use(2); } },
      cam(s, u, dt) { const f = track([s.g.p, s.m], u ? 3 : 1, dt, [1.4, 1]); const a = (s.a ??= Math.atan2(s.g.p.x - s.m.x, s.g.p.z - s.m.z)); orbitCam(f, a + lerp(1.3, -0.2, ease(u)), lerp(13, 17, u), lerp(2, 6, ease(u)), 3.6, 55); } },
    slay: { dur: 3, speed: (u) => (u > 0.2 && u < 0.55 ? 0.35 : 1), setup() { const g = bossScene(0.02, null, 1); const b = g.link.r.mobs[R.BOSS]; b.hp = Math.min(b.hp, g.st.power * 5); g.link.r.teles = []; g.link.r.boss.next = 1e9; b.cast = null; g.adopt(g.link.view()); app.pilot = null; g.input.x = g.input.z = 0; g.setTarget(R.BOSS, true); g.p.cast = null; return { g, m: g.mobs[R.BOSS], n: 0, at: { x: b.x, y: 12, z: b.z } }; },
      tick(s, t) { const g = s.g; if (t > 0.55 && !s.n) { s.n = 1; g.p.gcd = 0; g.p.cds[1] = 0; g.p.ess = 100; const b = g.link.r.mobs[R.BOSS]; b.hp = Math.min(b.hp, 50); g.fire(1, s.m); } },
      cam(s, u) { orbitCam(s.at, (s.a ??= Math.atan2(s.g.p.x - s.at.x, s.g.p.z - s.at.z)) + lerp(0.5, 1.0, u), lerp(16, 24, ease(u)), lerp(3, 8, ease(u)), 4.5, 55); } },
    quest: { dur: 3, setup() { const g = scene({ cls: 2, lvl: 3, upto: 'stag', at: [-25, 72, -1.9], rarity: 1 }); v.camYaw = -1.6; v.camDist = 8; return { g, n: 0 }; },
      tick(s, t) { if (t > 0.3 && !s.n) { s.n = 1; s.g.talk(NPCS[2]); } if (t > 2.3 && s.n === 1) { s.n = 2; s.g.confirmDialog(); } }, hud: true },
    forge: { dur: 3, setup() { const g = scene({ cls: 0, lvl: 8, upto: 'king', at: [2, 95, -1.4], rarity: 2 }); g.hero.gear[1] = H.makeItem(1, 3, 9, 21); g.hero.gear[4] = H.makeItem(4, 4, 11, 3); g.hero.bag = [0, 1, 2, 3, 4, 2, 0, 3].map((s, i) => H.makeItem(s, [3, 1, 2, 4, 1, 0, 2, 3][i], 9, i * 7)); g.refresh(); app.hud.selItem = g.hero.gear[1]; return { g, n: 0 }; },
      tick(s, t) { if (t > 0.1 && !s.n) { s.n = 1; app.hud.open('char'); } if (t > 1.2 && s.n === 1) { s.n = 2; s.g.infuse(s.g.hero.gear[1], 1); app.hud.render(); } if (t > 2.0 && s.n === 2) { s.n = 3; app.hud.selItem = s.g.hero.bag[3]; app.hud.render(); } }, hud: true },
    field: { dur: 3, setup() { const g = scene({ cls: 0, lvl: 3, upto: 'husks', accept: ['husks'], at: [-60, 36, -2.2], god: true, ess: 50, rarity: 1, party: true }); const m = mob(g, 'husk'); hunt(g, m); skip(g, 2.5); v.autoCam = true; v.camYaw = Math.atan2(m.x - g.p.x, m.z - g.p.z) + 0.5; return { g, m }; }, hud: true },
    hollow: { dur: 2.4, setup() { const g = scene({ cls: 2, lvl: 8, upto: 'king', at: [92, -76, Math.PI], rarity: 3 }); run(g, 93, -83); return { g }; },
      cam(s, u) { orbitCam({ x: 93, z: -86 }, lerp(-0.5, 0.25, u), lerp(17, 13, u), lerp(2, 4, u), 5.5, 52); }, clean: true },
    party: { dur: 2.6, setup() { const g = scene({ cls: 1, lvl: 9, upto: 'king', at: [-6, -78, 2.6], party: true, rarity: 3 }); run(g, 10, -96); g.p.runT = 3; skip(g, 1.0); return { g }; },
      cam(s, u, dt) { const f = track([s.g.p], u ? 8 : 1, dt); orbitCam(f, s.g.p.yaw + lerp(0.9, 0.35, u), 7, 1.3, 1.6, 55); }, clean: true },
  };
  function bossScene(frac, want, cls = 0, o = {}) {
    const g = scene({ cls, lvl: 10, upto: 'king', accept: 'king', at: [14, -116, Math.PI], party: true, god: true, rarity: 3, ess: 80, roamers: 0, ...o });
    const r = g.link.r, b = r.mobs[R.BOSS];
    hunt(g, g.mobs[R.BOSS]); skip(g, 3);
    const setF = (f) => { b.hp = b.max * f; };
    if (frac < 0.65) { setF(0.64); skip(g, 0.5); if (want !== 'adds') { for (const i of R.ADDS) { r.mobs[i].hp = 0; r.mobs[i].state = 'gone'; } skip(g, 2.5); } }
    if (frac < 0.3) { setF(0.29); skip(g, 3); }
    setF(frac); if (!g.party?.cd) g.sealPact(); skip(g, 0.2);
    if (want) {
      const rot = R.ROTATION[r.boss.phase];
      skipUntil(g, () => !b.cast, 5); r.teles = []; r.boss.step = Math.max(0, rot.indexOf(want === 'soak' ? 'burden' : want)); r.boss.next = r.t + 0.3; b.lock = 0;
    }
    for (const h of r.heroes.values()) if (h.bot) { h.hp = 900; h.alive = true; }
    g.adopt(g.link.view());
    return g;
  }

  function advance(dt, draw = true) {
    const g = app.game, u = shot ? Math.min(1, st / shot.dur) : 0, sp = shot?.speed ? shot.speed(u) : 1, sdt = dt * sp;
    shot?.tick?.(shot.s, st);
    if (!app.pilot) g.input.x = g.input.z = 0;
    app.simulate(sdt);
    shot?.cam?.(shot.s, u, dt);
    if (draw) { v.draw(sdt, dt); app.hud.update(sdt); }
    st += dt; clock += dt;
    if (draw) syncCss();
  }
  const api = window.__BLOODCRAFT__ = {
    app, shots: Object.fromEntries(Object.entries(SHOTS).map(([k, s]) => [k, s.dur])), log,
    get game() { return app.game; }, get clock() { return clock; },
    scene, mob, hunt, skip, skipUntil, veteran, bossScene, orbitCam, track, run, height,
    define(name, def) { SHOTS[name] = def; api.shots[name] = def.dur; },
    get cur() { return shot; },
    shot(name, o = {}) {
      const def = SHOTS[name]; shot = null; api.slate(null);
      const s = def.setup(o); shot = { ...def, ...o, s }; st = 0; v.time = 20;
      document.body.classList.toggle('clean', !!(o.clean ?? def.clean ?? !def.hud));
      v.snap = true; v.cine = null; shot.cam?.(s, 0, 0.016);
      app.hud.slowT = 0; v.frame = 0;
      if (o.pre) for (let t = 0; t < o.pre; t += 1 / 30) { shot.tick?.(s, st); app.simulate(1 / 30); st += 1 / 30; }
      return def.dur;
    },
    step(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) advance(dt, i === n - 1); return st; },
    // Advance without drawing pixels, keeping effects and interface in step.
    ff(sec, dt = 1 / 30) { v.noDraw = true; for (let t = 0; t < sec - 1e-6; t += dt) advance(dt, true); v.noDraw = false; return st; },
    warm(n = 10) { for (let i = 0; i < n; i++) { v.draw(1 / 30, 1 / 30); } },
    fade(a) { v.fade = a; },
    slate(o) {
      const e = document.getElementById('slate'); e.hidden = !o; if (!o) return;
      e.querySelector('.tag').textContent = o.tag || ''; e.querySelector('.url').textContent = o.url || '';
      for (const k of ['o', 's', 'o2', 'o3', 'ls']) if (o[k] !== undefined) e.style.setProperty('--' + k, o[k]);
    },
    // Render the soundtrack offline: score sections plus every logged effect.
    Synth, Score, soundFor,
    async audio(dur, sections = [], extra = []) {
      const ctx = new OfflineAudioContext(2, Math.ceil(dur * 48000), 48000), syn = new Synth(ctx, ctx.destination), sc = new Score(syn);
      syn.mus.gain.value = 0.8; syn.sfx.gain.value = 0.55;
      Math.random = rnd; syn.rand = rnd;
      const evs = [...log, ...extra].filter((e) => e.t < dur).sort((a, b) => a.t - b.t), lastT = {};
      // schedule in slices so that node count stays manageable
      const jobs = [];
      for (let i = 0; i < sections.length; i++) { const s = sections[i], end = sections[i + 1]?.t ?? dur; jobs.push({ t: s.t, f: () => { sc.song = sc.want = s.song; if (s.step !== undefined) sc.step = s.step; sc.level = -1; sc.set(s.song, s.mode, s.t); for (const k in syn.layers) { const val = { pad: 0.8, mel: [0.8, 0.5, 0.9][s.mode], perc: [0, 0.9, 1][s.mode], choir: [0.4, 0.4, 0.9][s.mode], drive: [0, 0.7, 1][s.mode] }[k]; syn.layers[k].gain.cancelScheduledValues(s.t); syn.layers[k].gain.setValueAtTime(val, s.t); } sc.want = s.song; sc.next = s.t; sc.advance(end - 0.01, s.t); } }); }
      for (const e of evs) { if (e.t - (lastT[e.n] ?? -1) < 0.07) continue; lastT[e.n] = e.t; jobs.push({ t: e.t, f: () => syn.play(e.n, e.t, { ...e.o, force: true }) }); }
      jobs.sort((a, b) => a.t - b.t);
      let j = 0; const pump = (until) => { while (j < jobs.length && jobs[j].t < until) jobs[j++].f(); };
      pump(1);
      for (let t = 0.5; t < dur; t += 0.5) ctx.suspend(t).then(() => { pump(t + 1); ctx.resume(); });
      const buf = await ctx.startRendering();
      const L = buf.getChannelData(0), Rr = buf.getChannelData(1), out = new DataView(new ArrayBuffer(44 + L.length * 4));
      const w = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
      w(0, 'RIFF'); out.setUint32(4, 36 + L.length * 4, true); w(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true); out.setUint32(24, 48000, true); out.setUint32(28, 192000, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, L.length * 4, true);
      for (let i = 0; i < L.length; i++) { out.setInt16(44 + i * 4, R.clamp(L[i], -1, 1) * 32767, true); out.setInt16(46 + i * 4, R.clamp(Rr[i], -1, 1) * 32767, true); }
      let bin = ''; const u8 = new Uint8Array(out.buffer); for (let i = 0; i < u8.length; i += 32768) bin += String.fromCharCode(...u8.subarray(i, i + 32768));
      return btoa(bin);
    },
    state: () => ({ ...document.getElementById('hud').dataset, shotT: st }),
  };
  api.shot(params.get('shot') || 'field');
  if (!params.has('manual')) { let last = performance.now(); const loop = (now) => { requestAnimationFrame(loop); if (api.paused) return; advance(Math.min(0.05, (now - last) / 1000)); last = now; if (st > shot.dur + 1 && !params.get('shot')) { const k = Object.keys(SHOTS); api.idx = ((api.idx ?? 0) + 1) % k.length; api.shot(k[api.idx]); } }; requestAnimationFrame(loop); }
}
