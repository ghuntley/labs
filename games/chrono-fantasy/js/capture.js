// ?trailer=1: a silent, offline, manually stepped game for deterministic capture.
import { reseed } from './seed.js';
import * as S from './state.js';
import * as B from './battle.js';
import { SK, xpFor, FIGHT } from './data.js';
import { Cinema } from './cinema.js';
import { localSource } from './arena.js';
import { Net } from './net.js';

const flush = async () => { for (let i = 0; i < 12; i++) await null; };

export function install(game, sound) {
  const g = game, log = [];
  let clock = 0;
  sound.log = e => log.push({ t: +clock.toFixed(3), ...e });
  document.body.classList.add('capture');
  g.opts.timing = false;
  const step = async (dt = 1 / 60, n = 1) => { for (let i = 0; i < n; i++) { clock += dt; g.frame(dt); await flush(); } };
  const api = {
    game, log, step,
    async load(o = {}) {
      reseed(o.seed ?? 99);
      g.net = null; api.frozen = false;
      g.abort(); g.cine = null; g.fx.clear(); g.r.t = o.t ?? 3; g.r.weather = []; g.r.wkind = null;
      const s = S.newGame();
      Object.assign(s, { stage: o.stage ?? 11, xp: xpFor(o.lv ?? 12), gear: o.gear ?? 3, roster: o.roster ?? 31, party: o.party ?? [0, 1, 2], aeons: 63, gold: 2400, items: [5, 3, 3, 3, 1, 2] });
      s.party.forEach((h, i) => { s.eq[h] = (o.aeons ?? [1, 3, 6])[i] ?? 0; });
      for (const f of ['met', 'lore3', 'wickGift', ...(o.flags ?? [])]) S.flag(s, f);
      g.s = s; g.mem = {}; g.vit = {}; g.losses = {}; g.secAcc = 0; g.quick = false; g.visiting = false;
      g.input = { x: 0, y: 0, run: false };
      g.field.load(o.map ?? 'vale', 'start', o.x !== undefined ? [o.x * 16, o.y * 16] : null);
      if (o.dir !== undefined) { g.field.p.dir = o.dir; g.field.syncParty(true); }
      if (o.clear) { g.field.ents = g.field.ents.filter(e => e.t !== 'foe' && e.t !== 'trig'); }
      g.fade(0, 0); g.setMode('field'); g.refreshHud(); g.placeT = 0; document.getElementById('place').style.opacity = 0;
      document.body.classList.toggle('nohud', !!o.nohud);
      g.dlg.auto = o.read ?? 0; g.dlg.autoRead = !!o.read;
      await step(1 / 60, 2);
    },
    move(x, y, run = false) { Object.assign(g.input, { x, y, run }); },
    walk(x, y) { return g.field.goTo(x * 16, y * 16); },
    scene(name) { g.runScene(name); return flush(); },
    direct(fn) { g.run(fn); return flush(); },
    next() { g.dlg.finish(0); return flush(); },
    card() { g.placeCard(); },
    cinema(kind, o) { reseed(o?.seed ?? 5); g.abort(); g.fade(0, 0); g.cine = new Cinema(g, kind, o); g.setMode('scene'); document.body.classList.add('nohud'); },
    title(o) { g.toTitle(); if (o) Object.assign(g.cine.o, o); document.body.classList.remove('nohud'); },
    // Stand-in travellers for footage of the shared world.
    peers(list) {
      const seats = { 99: { g: 1 } }, peers = new Map();
      list.forEach((q, i) => { seats[i + 1] = { g: q.mate === false ? 0 : 1 }; peers.set(i + 1, { seat: i + 1, map: S.MAPLIST.indexOf(g.field.id), x: q.x * 16, y: q.y * 16, dir: q.dir ?? 0, hero: q.hero ?? i, name: q.name ?? 'Traveller', anim: 0, vx: q.vx ?? 0, vy: q.vy ?? 0, emote: q.emote ? { s: q.emote, t: 9 } : null }); });
      g.net = { g, online: true, peers, world: { seats }, me: seats[99], mates: [...peers.values()].filter(p => seats[p.seat].g), bodies: Net.prototype.bodies, stop() {}, update(dt) { for (const p of peers.values()) { p.moving = !!(p.vx || p.vy); p.x += p.vx * dt; p.y += p.vy * dt; if (p.moving) p.anim += dt * 9; } } };
      g.refreshHud();
    },
    async fight(id, o = {}) {
      const setup = g.setup(id, { seed: o.seed ?? 11, extra: o.extra });
      if (o.coop) setup.party.forEach((p, i) => { p.owner = i + 1; p.human = 1; });
      const b = B.createBattle(setup);
      const src = localSource(b);
      if (o.coop) { const names = o.coop; src.name = u => names[u.id]; src.tag = u => names[u.id]; src.mine = u => u.side === 0; }
      if (o.raid) { src.echoes = []; src.raidText = () => o.raid; }
      const f = g.field;
      g.play(src, { x: f.p.x, y: f.p.y, at: o.at && o.at.map(v => v * 16), manual: true, guest: true });
      Object.assign(g.cam, g.arena.camTarget());
      if (o.hp) for (const u of b.units) if (u.side) { u.hp = Math.round(u.mhp * o.hp); const v = g.arena.views[u.id]; v.hp = v.lag = u.hp; }
      await step(1 / 60, 50);
      return FIGHT[id].id;
    },
    // stage a specific action
    act(uid, skill, target) {
      const b = g.arena.b, s = SK[skill];
      for (const u of b.units) if (!u.side) { u.atb = 100; if (s.limit) u.rv = 100; u.mp = u.mmp; }
      b.cd = 0;
      return B.command(b, uid, B.K.skill, s.i, target ?? b.units.find(u => u.side && u.hp > 0).id);
    },
    foe(skill, target = 0, charge = false) {
      const b = g.arena.b, u = b.units.find(v => v.side && v.hp > 0), s = SK[skill];
      if (charge) { u.charge = u.cmax = 4; u.cs = s.i; u.ct = target; u.brkHp = 3; b.ev.push({ n: ++b.evn, a: u.id, k: 9, i: s.i, w: [], r: [[target, 0, 0]], d: 0 }); }
      else b.q.push({ u: u.id, k: 0, i: s.i, t: target });
    },
    hold(on = true) { api.frozen = on; },
    ready(on = true) { for (const u of g.arena.b.units) if (!u.side) u.atb = on ? 100 : 20; },
    auto(on = true) { g.arena.setAuto(on, true); },
    key(k) { g.key(k); },
    hud(on) { document.body.classList.toggle('nohud', !on); },
    state: () => ({ mode: g.mode, map: g.field.id, stage: g.s?.stage, fight: g.arena?.F.id ?? null, over: g.arena?.b.over ?? 0, t: clock }),
  };
  const inner = g.frame.bind(g);
  g.frame = dt => { if (api.frozen && g.arena) for (const u of g.arena.b.units) if (u.side && !u.charge) u.atb = 0; inner(dt); };
  g.toTitle();
  window.__AEON__ = api;
}
