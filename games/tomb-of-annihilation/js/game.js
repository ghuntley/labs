// One session of play: walking, conversation, battles and challenges. No rendering or DOM.
import { T, FEEL, DIFFICULTY } from './tuning.js';
import * as R from './rules.js';
import { Battle } from './battle.js';
import { makeTrial, autoplay } from './trials.js';
import { buildLayout } from './world.js';
import { pickChoice, nextMove, campPick } from './bot.js';
import { ABIL, COMPANIONS, PARTY, GODS, GUIDES, FOES, PAIRS } from './data.js';
import { SITES, CHAPTERS, load } from '../story/index.js';
import { NAMES } from '../story/cast.js';
import { clamp, damp, turn, approach, rng } from './util.js';

// x right, y forward or up.
export const NO_INPUT = { x: 0, y: 0, act: false, actP: false, dx: 0, dy: 0, run: false };
const books = {};
export async function loadSite(id) {
  const ch = SITES[id].ch;
  books[ch] ||= load[ch]().then(m => m.default).catch(e => { delete books[ch]; throw e; });
  return (await books[ch]).sites.find(s => s.id === id);
}
export const chapterOf = id => CHAPTERS.find(c => c.id === SITES[id].ch);
export const nameOf = l => (l.w === 'n' ? '' : l.as || NAMES[l.w] || '');
const walk = (b, f) => { for (const n of b || []) { f(n); walk(n.ok, f); walk(n.no, f); for (const c of n.c || []) { walk(c.ok, f); walk(c.no, f); } } };
// Everyone who may appear or be fought in a place.
export function castOf(site, only) {
  const out = new Set();
  for (const s of site.spots) if (!only || s.id === only) walk(s.body, n => { if (n.w && n.w !== 'n') out.add(n.w); if (n.fight) n.fight.split(' ').forEach(f => out.add(f)); });
  return [...out];
}

const WILD_THEME = { e_croc: 'swamp', e_embers: 'volcanic', e_waterfall: 'garden', e_ghouls: 'blight', e_zrex: 'blight', e_snake: 'ruins', e_statue: 'ruins', e_grung: 'swamp', e_red: 'ruins', ambush: 'shrine', robbed: 'shrine', e_tribe: 'jungle' };
const WILD_CAST = { e_zombies: 'zombie zombie zombie', e_raptors: 'raptor raptor raptor', e_chwinga: 'chwinga', e_goblins: 'goblin goblin goblin', e_fist: 'soldier soldier soldier', e_rex: 'rex',
  e_explorers: 'folk1 folk2', e_ghouls: 'ghoul ghoul zombie', e_croc: 'croc croc', e_red: 'thug redwizard thug', e_grung: 'grung grung grung', e_spider: 'spider spider', e_zrex: 'zrex',
  e_embers: 'mephit mephit mephit', e_snake: 'pureblood malison pureblood', e_tribe: 'river folk3', ambush: 'malison pureblood malison', e_flies: 'swarm' };
const WILD_PROP = { e_cache: 'chest', e_statue: 'statue', e_plants: 'hedge', robbed: 'pedestal', e_embers: 'vent' };
const WILD_ENV = { e_storm: 'storm', e_frost: 'frost', e_mist: 'mist', e_tribe: 'dusk', ambush: 'dusk' };
const FRIENDS = new Set(['artus', 'orvex', 'undril', 'lukanu']);
const isFriend = (S, w) => !!COMPANIONS[w] || w === S.guide || FRIENDS.has(w);
const OUTCOME = new Set(['hurt', 'miss', 'heal', 'status', 'die', 'down', 'rise', 'shove']);
const ALIAS = { hag: 'pupu', frostgiant: 'drufi', bagnails: 'bag', hag2: 'groat' };

export class Game {
  // o: { diff, auto, quick, bot, voiceLen(line), aid(), followers }
  constructor(S, o = {}) {
    this.S = S; this.o = o; this.events = []; this.mode = 'load'; this.t = 0; this.actors = []; this.open = []; this.auto = o.auto ?? true;
    this.p = { x: 0, z: 0, yaw: Math.PI, speed: 0, vx: 0, vz: 0 };
    this.route = null; this.goalSpot = null; this.near = null; this.buf = 0; this.idle = 0; this.heard = []; this.r = rng(S.seed + 99 + S.rolls);
    this.fast = false; this.want = null; this.tried = new Set(); this.camYaw = 0; this.saved = JSON.stringify(S); this.n = 0;
  }
  emit(type, o = {}) { this.events.push({ type, ...o }); }
  get diff() { return DIFFICULTY[this.o.diff] ? this.o.diff : 'normal'; }
  notes(list) { for (const n of list || []) this.emit('note', n); }
  // The state to keep. Mid-conversation it is the moment before the conversation began.
  snapshot() {
    if (this.mode === 'walk' || (this.mode === 'menu' && !this.talk)) {
      const S = this.S;
      if (this.kind === 'site') S.at = { x: +this.p.x.toFixed(2), z: +this.p.z.toFixed(2), yaw: +this.p.yaw.toFixed(2) }; else delete S.at;
      this.saved = JSON.stringify(this.kind === 'camp' ? { ...S, next: { id: 'camp', camp: true } } : S);
    }
    return this.saved;
  }

  // ------------------------------------------------------------ places
  // Ask the host to load a place; it answers with enter().
  go(id, o = {}) {
    if (this.want) return;
    if (!o.course) {
      this.S.next = o.enc ? { id, enc: o.enc, next: o.next } : o.camp ? { id, camp: true } : { id };
      delete this.S.at; this.saved = JSON.stringify(this.S);
      this.emit('save', { raw: true });
    }
    this.want = { id, ...o }; this.mode = 'load'; this.clearInput(); this.hush(); this.emit('go', { req: this.want });
  }
  start() { const n = this.S.next; if (n && SITES[n.id]) this.go(n.id, n); else this.go(this.S.site, { at: this.S.at }); }
  clearInput() { this.route = null; this.goalSpot = null; this.buf = 0; this.p.vx = this.p.vz = this.p.speed = 0; }

  prepare(req, site) {
    let L;
    if (req.course) return buildLayout({ id: 'course-' + req.course, theme: 'course:' + req.course });
    if (req.enc) {
      const theme = WILD_THEME[req.enc] || 'jungle', prop = WILD_PROP[req.enc], cast = (WILD_CAST[req.enc] || '').split(' ').filter(Boolean);
      L = buildLayout({ id: 'w-' + req.enc, theme, spots: prop ? [{ id: 'p', look: prop, main: 1 }] : [] });
      if (L.spots.p && req.enc === 'robbed') { L.items = L.items.filter(i => !i.tag); L.emitters = L.emitters.filter(e => e.kind !== 'sparkle'); }
      L.start = { x: 0, z: 5, yaw: Math.PI };
      cast.forEach((c, i) => {
        const big = FOES[c]?.big;
        L.person(c, (i - (cast.length - 1) / 2) * 2.6, big ? -5 : -2 - (i % 2) * 1.2, (i - (cast.length - 1) / 2) * -0.3, { foe: true });
      });
      if (WILD_ENV[req.enc]) L.env = WILD_ENV[req.enc];
      if (req.enc === 'e_tribe') L.put('firepit', 0, 1.5, { solid: false });
      if (req.enc === 'e_frost') for (let i = 0; i < 7; i++) L.put('crystal', Math.sin(i * 0.9) * (3 + i * 0.5), -3 + Math.cos(i * 1.7) * 2, { s: 0.3 + (i % 3) * 0.2, ry: i, solid: false, tint: [0.6, 0.7, 0.8] });
      if (req.enc === 'e_mist') { L.emit('mist', 0, 0.4, 0, 2, 0x5070c0); L.emit('mist', 4, 0.4, -5, 2, 0x5070c0); }
      if (req.enc === 'e_spider') for (let i = 0; i < 5; i++) L.decal('web', -8 + i * 4, 3, -12, 4, { wall: true, ry: 0 });
      if (req.enc === 'e_faerie') for (let i = 0; i < 5; i++) L.emit('sparkle', Math.sin(i * 1.3) * 3, 1.5 + (i % 2), -2 - (i % 3), 0.8, [0xff80e0, 0x80e0ff, 0xffe080][i % 3]);
      if (req.enc === 'robbed' || req.enc === 'ambush') L.music = 'fane';
      if (req.enc === 'e_waterfall') L.music = 'love';
    } else if (req.camp) {
      if (R.underground(this.S.site)) {
        L = buildLayout({ id: 'camp-' + this.S.site, theme: SITES[this.S.site].th });
        L.music = 'camp'; L.start = { x: 0, z: 4.5, yaw: Math.PI }; L.crowd = []; L.spots = {};
        L.put('firepit', 0, 0, { s: 1.2 }); L.light(0, 2.5, 0, 0xff9040, 18, 16, true);
        PARTY.forEach((c, i) => { const a = Math.PI + (i - 2) * 0.85, x = Math.sin(a) * 3.2, z = Math.cos(a) * 3.2, yaw = Math.atan2(-x, -z); L.put('stool', x, z, { ry: yaw, solid: false }); L.solid(x, z, 0.5); L.spots[c] = { id: c, x, z, y: 0, yaw, r: 0.5, h: 1.9, look: c, fig: c, pose: 'sit', seat: 0.44 }; });
      } else L = buildLayout({ id: 'camp', theme: 'camp' });
    } else {
      L = buildLayout(site);
      if (site.id === 'epilogue') L.start = { x: 0, z: 1, yaw: Math.PI };
    }
    return L;
  }

  // Who stands where when a place opens.
  populate(req, L) {
    const S = this.S, p = { x: L.start.x, z: L.start.z, yaw: L.start.yaw, speed: 0, vx: 0, vz: 0 };
    if (req.at && Number.isFinite(req.at.x) && !L.blocked(req.at.x, req.at.z, 0.3)) Object.assign(p, { x: req.at.x, z: req.at.z, yaw: req.at.yaw ?? p.yaw });
    const kind = req.course ? 'course' : req.enc ? 'enc' : req.camp ? 'camp' : 'site';
    const actors = kind === 'course' ? [] : [{ key: 'hero', id: 'hero', look: 'hero', x: p.x, z: p.z, yaw: p.yaw, speed: 0, lead: true }];
    if (kind === 'site' || kind === 'enc') {
      const full = ['manor', 'epilogue', 'nursery'].includes(req.id) || (req.id === 'harbor' && !S.done['harbor.enter']);
      const team = [...S.active, ...PARTY.filter(c => !S.active.includes(c))].slice(0, full ? 5 : this.o.followers ?? 3);
      if (S.guide && GUIDES[S.guide] && (kind === 'enc' || SITES[req.id].x !== undefined) && !Object.values(L.spots).some(s => s.fig === S.guide)) team.push(S.guide);
      team.forEach((c, i) => {
        const s = i % 2 ? 1 : -1, k = i >> 1, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), side = s * (1.2 + k * 0.9), back = 0.5 + k * 0.9;
        const a = { key: c, id: c, look: c, x: p.x - fx * back + fz * side, z: p.z - fz * back - fx * side, yaw: p.yaw, speed: 0, follow: i };
        L.confine(a); actors.push(a);
      });
    }
    for (const sp of Object.values(L.spots)) if (sp.fig) {
      actors.push({ key: 'spot:' + sp.id, id: sp.fig, look: sp.fig, x: sp.ax ?? sp.x, z: sp.az ?? sp.z, y: sp.ay, k: sp.k, cam: sp.cam, yaw: sp.yaw, home: sp.yaw, speed: 0, spot: sp.id, pose: sp.pose, seat: sp.seat });
      if (sp.with) actors.push({ key: 'with:' + sp.id, id: sp.with, look: sp.with, x: sp.x + Math.cos(sp.yaw) * 1.1, z: sp.z - Math.sin(sp.yaw) * 1.1 - 0.3, yaw: sp.yaw, home: sp.yaw, speed: 0, spot: sp.id });
    }
    L.crowd.forEach((c, i) => actors.push({ key: 'crowd' + i, i, id: c.who || c.look, look: c.look, x: c.x, z: c.z, y: c.y, yaw: c.yaw, home: c.yaw, speed: 0, pose: c.pose, seat: c.seat, crowd: c, x0: c.x, z0: c.z }));
    return { p, kind, actors };
  }

  enter(req, site, L, cast = this.populate(req, L)) {
    this.want = null; this.req = req; this.site = site; this.L = L; this.clearInput(); this.near = null; this.idle = 0; this.talk = null; this.fight = null; this.menuOpen = null; this.camYaw = 0;
    const S = this.S; delete S.next;
    Object.assign(this.p, cast.p); this.kind = cast.kind; this.actors = cast.actors; this.me = this.actors[0];
    this.mode = 'walk';
    this.refresh();
    this.emit('enter', { req });
    if (this.kind === 'enc') {
      const f = L.spots.p || this.actors.find(a => a.crowd?.foe);
      this.converse(site, this.spotDef(req.enc), { loose: true, spot: f && { x: L.spots.p ? f.x : 0, z: f.z, r: f.r ?? (FOES[f.look]?.big ? 2.5 : 1.2), h: f.h ?? (FOES[f.look]?.big ? 4 : 2), fig: f.look }, then: () => this.go(req.next, { bark: req.bark, notes: req.notes }) });
      return;
    }
    if (this.kind === 'camp') {
      S.camp ||= { left: T.campActions, did: [] };
      const first = !S.flags.camped; S.flags.camped = 1;
      const after = () => {
        const pr = R.pairScene(S);
        if (pr) this.converse(site, this.spotDef(pr), { loose: true, spot: L.spots[PAIRS[pr.slice(5)][0]] });
        else if (S.day > 12 && !S.flags.hagmark && !R.underground(S.site) && this.wilds) this.converse(this.wilds, this.wilds.spots.find(s => s.id === 'night'), { loose: true });
        else { this.campBark(this.r.pick(PARTY) + '_idle'); this.emit('save'); }
      };
      if (first) this.converse(site, this.spotDef('enter'), { loose: true, then: after }); else after();
      return;
    }
    this.notes(R.arrive(S, site.id));
    this.notes(req.notes);
    this.refresh();
    const e = this.spotDef('enter');
    if (e && !R.spotDone(S, site.id, 'enter') && !req.skipEnter) this.converse(site, e, { arrival: true });
    else this.emit('save');
    if (req.bark) this.bark(req.bark);
  }
  spotDef(id) { return this.site.spots.find(s => s.id === id); }
  refresh() {
    const S = this.S;
    if (this.kind === 'camp') this.open = PARTY.map(c => ({ ...this.L.spots[c], label: COMPANIONS[c].name, main: !!R.talkFor(S, c) }));
    else if (this.kind === 'site') this.open = R.spotsAt(S, this.site).filter(s => this.L.spots[s.id]).map(s => ({ ...this.L.spots[s.id], label: s.label, main: s.id === 'shrines' ? S.cubes.length < 8 : s.id === 'obelisk' && S.site === 'omu' ? S.cubes.length >= 9 : !!s.main, exit: R.isExit(s), def: s }));
    else this.open = [];
    const ids = new Set(this.open.map(s => s.id));
    for (const a of this.actors) {
      if (a.spot) a.hidden = !ids.has(a.spot);
      if (a.crowd?.who === 'atropal') a.hidden = !!S.flags.cured;
      if (a.crowd?.under) a.hidden = ids.has(a.crowd.under) || R.spotDone(S, S.site, a.crowd.under);
    }
    this.near = this.open.find(s => s.id === this.near?.id) || null;
    this.emit('spots');
  }
  get objective() {
    const o = this.open || [], d = s => Math.hypot(s.x - this.p.x, s.z - this.p.z);
    const near = l => l.slice().sort((a, b) => d(a) - d(b))[0] || null;
    if (this.S.site === 'harbor' && this.kind === 'site' && !this.S.guide && !this.S.stats.miles) return o.find(s => s.id === 'to_market') || null;
    if (this.S.site === 'market' && this.kind === 'site' && !this.S.guide) return o.find(s => s.id === 'azaka') || near(o.filter(s => s.main));
    return near(o.filter(s => s.main)) || (this.kind === 'site' && !R.inCity(this.S.site) && this.S.site !== 'omu' ? near(o.filter(s => !s.exit && !s.def.again)) : null);
  }

  // ------------------------------------------------------------ walking
  walkTo(x, z, spot) {
    if (this.mode !== 'walk') return;
    if (spot && this.inReach(spot, -0.3)) { this.visit(spot); return; }
    const to = spot ? this.L.approach(spot, this.p) : { x, z };
    this.route = this.L.route(this.p.x, this.p.z, to.x, to.z); this.goalSpot = spot || null; this.stuck = 0;
    this.emit('walk', { x: to.x, z: to.z, spot });
  }
  visit(sp) {
    if (this.mode !== 'walk' || !sp) return;
    this.clearInput();
    this.p.yaw = Math.atan2(sp.x - this.p.x, sp.z - this.p.z);
    this.emit('visit', { spot: sp });
    if (this.kind === 'camp') { this.menu('companion', { who: sp.id }); return; }
    this.converse(this.site, sp.def, { spot: sp });
  }
  interact() { if (this.near) this.visit(this.near); else if (FEEL.buffer) this.buf = T.inputBufferMs / 1000; }
  inReach(sp, slack = 0) { return Math.hypot(sp.x - this.p.x, sp.z - this.p.z) - sp.r < T.reachM * 0.75 + slack; }

  stepWalk(dt, inp) {
    const p = this.p, c = Math.cos(this.camYaw), s = Math.sin(this.camYaw);
    let mx = inp.x * c - inp.y * s, mz = -inp.x * s - inp.y * c, run = inp.run;
    const len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
    if (len > 0.05) { this.route = null; this.goalSpot = null; }
    else if (this.route) {
      const w = this.route[0], dx = w.x - p.x, dz = w.z - p.z, d = Math.hypot(dx, dz);
      if (this.goalSpot && this.route.length === 1 && this.inReach(this.goalSpot, -0.6)) { this.visit(this.goalSpot); return; }
      if (d < 0.25) { this.route.shift(); if (!this.route.length) { const g = this.goalSpot; this.route = null; this.goalSpot = null; if (g) { this.visit(g); return; } } }
      else { mx = dx / d; mz = dz / d; run = run || d > 5 || this.route.length > 1; }
    }
    const m = Math.min(1, Math.hypot(mx, mz)), top = (run ? T.runMps : T.walkMps) * (this.kind === 'camp' ? 0.7 : 1);
    const acc = top / (m > 0.05 ? T.accelS : T.stopS) * dt;
    p.vx = approach(p.vx, mx * top, acc); p.vz = approach(p.vz, mz * top, acc);
    const ox = p.x, oz = p.z; p.x += p.vx * dt; p.z += p.vz * dt; this.L.confine(p);
    const moved = Math.hypot(p.x - ox, p.z - oz); p.speed = dt ? moved / dt : 0;
    if (m > 0.05) { p.yaw = turn(p.yaw, Math.atan2(mx, mz), T.turnPerS, dt); this.idle = 0; } else { this.idle += dt; if (this.idle > T.idleHintS && !this.hinted) { this.hinted = true; this.emit('idle'); } }
    if (this.idle === 0) this.hinted = false;
    if (this.route) { this.stuck = p.speed < 0.4 ? this.stuck + dt : 0; if (this.stuck > 0.5) { const g = this.goalSpot; this.clearInput(); if (g) { this.visit(g); return; } } }
    let best = null, bd = 1e9;
    for (const sp of this.open) { const d = Math.hypot(sp.x - p.x, sp.z - p.z) - sp.r; if (d < T.reachM * 0.75 + (sp.id === this.near?.id ? T.reachSlackM : 0) && d < bd) { bd = d; best = sp; } }
    if (best?.id !== this.near?.id) { this.near = best; this.emit('near', { spot: best }); }
    if (this.buf > 0) { this.buf -= dt; if (this.near) { this.visit(this.near); return; } }
    if (inp.actP) this.interact();
  }
  stepActors(dt) {
    const p = this.p; Object.assign(this.me, { x: p.x, z: p.z, yaw: p.yaw, speed: p.speed });
    for (const a of this.actors) {
      if (a.follow !== undefined) {
        const i = a.follow, side = (i % 2 ? 1 : -1) * (1.15 + (i >> 1) * 0.5), back = T.followGapM * (0.7 + (i >> 1) * 0.7);
        const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), tx = p.x - fx * back + fz * side, tz = p.z - fz * back - fx * side;
        const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
        if (d > T.followCatchUpM) { a.x = tx; a.z = tz; this.L.confine(a); continue; }
        if (this.mode !== 'walk') a.going = d > 3;
        else if (d > 1.3) a.going = true; else if (d < 0.35) a.going = false;
        a.speed = damp(a.speed, a.going ? Math.min(T.runMps * 1.15, 1.5 + d * 1.8) : 0, 8, dt);
        if (a.going && d > 0.01) {
          const st = Math.min(d, a.speed * dt); a.x += dx / d * st; a.z += dz / d * st; this.L.confine(a, 0.25); a.yaw = turn(a.yaw, Math.atan2(dx, dz), 10, dt);
        } else {
          const f = this.talk ? this.talk.focus || { x: p.x + fx * 5, z: p.z + fz * 5 } : null;
          if (f) a.yaw = turn(a.yaw, Math.atan2(f.x - a.x, f.z - a.z), 5, dt);
        }
      } else if (a.crowd?.roam) {
        if (this.mode !== 'walk') { a.speed = 0; continue; }
        a.wait = (a.wait ?? this.r() * 4) - dt;
        if (!a.to && a.wait <= 0) { const to = this.L.confine({ x: a.x0 + this.r.range(-a.crowd.roam, a.crowd.roam), z: a.z0 + this.r.range(-a.crowd.roam, a.crowd.roam) }, 0.5); if (this.L.clear(a.x, a.z, to.x, to.z)) a.to = to; a.wait = 3 + this.r() * 6; }
        if (a.to) { const dx = a.to.x - a.x, dz = a.to.z - a.z, d = Math.hypot(dx, dz); if (d < 0.1) { a.to = null; a.speed = 0; } else { a.speed = 1.3; a.x += dx / d * 1.3 * dt; a.z += dz / d * 1.3 * dt; a.yaw = turn(a.yaw, Math.atan2(dx, dz), 6, dt); } }
      } else if (a.spot && !a.pose && !a.hidden) {
        const d = Math.hypot(p.x - a.x, p.z - a.z);
        a.yaw = turn(a.yaw, d < 6 ? Math.atan2(p.x - a.x, p.z - a.z) : a.home, 4, dt);
      }
    }
  }

  // ------------------------------------------------------------ conversation
  converse(site, def, o = {}) {
    if (!def) { o.then?.({}); return; }
    if (!o.inner) this.saved = this.snapshot();
    // leaving mid-encounter resumes at its start
    if (!o.inner && this.kind === 'enc') this.saved = JSON.stringify({ ...this.S, next: { id: 'wilds', enc: this.req.enc, next: this.req.next } });
    this.clearInput(); this.near = null; this.emit('near', { spot: null });
    this.talk = { T: new R.Talk(this.S, site, def, { diff: this.diff, loose: o.loose }), o, def, site, before: o.inner ? o.before : this.saved, line: null, t: 0, dur: 0, opts: null, focus: o.spot || null, speaker: null, seen: 0, n: 0, };
    this.mode = 'talk'; this.hush();
    // gather the company beside the hero
    for (const a of this.actors) if (a.follow !== undefined && Math.hypot(a.x - this.p.x, a.z - this.p.z) > 3.5) {
      const i = a.follow, fx = Math.sin(this.p.yaw), fz = Math.cos(this.p.yaw), side = (i % 2 ? 1 : -1) * (1.1 + (i >> 1) * 0.6), back = 0.4 + (i >> 1) * 0.9;
      a.x = this.p.x - fx * back + fz * side; a.z = this.p.z - fz * back - fx * side; a.speed = 0; a.going = false; this.L.confine(a);
    }
    this.emit('talkStart');
    this.advance(true);
  }
  lineTime(l) { const v = this.o.voiceLen?.(l) || 0; return v ? v + T.lineGapS : Math.max(T.minLineS, l.t.length / T.readCharsPerS + 0.6); }
  actorFor(w) {
    const f = this.talk?.focus;
    return this.actors.find(a => a.id === w && !a.hidden && f?.id && a.spot === f.id) || this.actors.find(a => a.id === w && !a.hidden && !a.crowd?.fly) || null;
  }
  advance(force) {
    const k = this.talk; if (!k || this.mode !== 'talk') return;
    if (!force && (k.opts || k.wait || k.t < T.skipGuardS)) return;
    for (let guard = 0; guard < 400; guard++) {
      const n = k.T.step();
      this.flushNotes();
      if (n.k === 'line') {
        this.heard.push(n.line); if (this.heard.length > 80) this.heard.shift();
        if (k.skipping) continue;
        k.line = n.line; k.t = 0; k.dur = this.lineTime(n.line); k.opts = null; k.seen++; k.n = ++this.n;
        k.speaker = n.line.w === 'n' ? null : this.actorFor(n.line.w) || this.summon(n.line.w);
        if (k.speaker && !isFriend(this.S, n.line.w)) k.other = k.speaker;
        this.emit('line', { line: n.line, speaker: k.speaker, ahead: k.T.ahead() });
        return;
      }
      if (n.k === 'choice') { k.skipping = false; k.opts = n.opts; k.t = 0; this.emit('choice', { opts: n.opts }); return; }
      k.line = null; k.speaker = null;
      if (n.k === 'vfx') {
        this.emit('vfx', { id: n.id }); k.T.resolve();
        if (n.id === 'shatter') { for (const a of this.actors) if (a.id === 'soulmonger' || a.id === 'atropal') a.hidden = true; k.other = null; }
        if (n.id === 'teleport' && this.S.site === 'nursery') { this.actors = this.actors.filter(a => a.id !== 'acererak'); k.other = null; }
        if (!this.o.quick && !k.skipping) { k.wait = { t: n.id === 'shake' ? 0.7 : 1.3 }; this.emit('hush'); return; }
        continue;
      }
      k.skipping = false; k.opts = null;
      if (n.k === 'fight') { this.emit('hush'); this.startFight(n.foes); return; }
      if (n.k === 'play') { this.emit('hush'); this.startTrial(n.id, !!n.no); return; }
      if (n.k === 'ui') { this.emit('hush'); this.storyUi(n.id); return; }
      if (n.k === 'end') { this.endTalk(n); return; }
    }
  }
  // Speakers who were not standing here step into view.
  summon(w) {
    const k = this.talk, S = this.S, p = this.p;
    if (!NAMES[w] || w === 'herald' || (w === 'acererak' && S.site !== 'nursery')) return null;
    const friend = isFriend(S, w) || (GODS[w] && S.site === 'nursery');
    const n = this.actors.filter(a => a.temp && a.friend === friend).length;
    const f = k.focus || { x: p.x + Math.sin(p.yaw) * 2.8, z: p.z + Math.cos(p.yaw) * 2.8, r: 0 };
    const ang = Math.atan2(p.x - f.x, p.z - f.z), s = n % 2 ? 1 : -1, row = n >> 1;
    let x, z;
    if (friend) { const side = s * (1.3 + row * 0.8), back = 0.9 + row * 0.6; x = p.x + Math.cos(ang) * side + Math.sin(ang) * back; z = p.z - Math.sin(ang) * side + Math.cos(ang) * back; }
    else if (!k.focus) { x = f.x + Math.cos(ang) * s * Math.ceil(n / 2) * 1.6; z = f.z - Math.sin(ang) * s * Math.ceil(n / 2) * 1.6; }
    else { const d = (k.focus.fig ? (f.r || 0.5) + 0.9 : (f.r || 0) + 0.5), a = ang + (k.focus.fig || !n ? 1 : s) * (k.focus.fig ? 1.1 : 0.7 + row * 0.5); x = f.x + Math.sin(a) * d; z = f.z + Math.cos(a) * d; }
    const a = { key: 'temp:' + w, id: w, look: w, x, z, yaw: 0, speed: 0, temp: true, friend };
    this.L.confine(a);
    const look = friend ? f : p; a.yaw = Math.atan2(look.x - a.x, look.z - a.z);
    this.actors.push(a); this.emit('actor', { a });
    return a;
  }
  flushNotes() {
    const out = this.talk.T.out.splice(0);
    for (const n of out) if (n.k === 'level') this.pendingBark = 'lvlup';
    this.notes(out);
  }
  choose(i) {
    const k = this.talk; if (!k?.opts || k.wait || this.mode !== 'talk') return;
    const res = k.T.choose(i); if (!res) { this.emit('deny'); return; }
    k.opts = null; this.emit('chose', { i });
    if (res.die) { k.wait = { t: this.o.quick ? 0.05 : T.rollS + 0.7, res }; this.emit('roll', { res }); return; }
    this.flushNotes(); this.advance(true);
  }
  skipTalk() { const k = this.talk; if (!k || k.opts || k.wait || this.mode !== 'talk') return; k.skipping = true; this.emit('hush'); this.advance(true); }
  endTalk(n) {
    const k = this.talk; this.talk = null; this.mode = 'walk';
    if (!k.o.inner) this.actors = this.actors.filter(a => !a.temp);
    this.emit('talkEnd', { keep: n.keep, inner: !!k.o.inner });
    if (n.go) { this.travelDirect(n.go); return; }
    if (k.o.inner) { k.o.then(n); return; }
    this.refresh();
    if (k.o.then) { k.o.then(n); if (this.mode !== 'walk') return; this.refresh(); }
    const god = SITES[this.S.site].god;
    if (this.kind === 'site' && god && this.S.cubes.includes(god) && !n.keep) {
      this.pendingBark = null;
      // the serpents strike once on the way out
      if (this.S.cubes.length === 5 && !this.S.flags.ambushed) { this.S.flags.ambushed = 1; this.go('wilds', { enc: 'ambush', next: 'omu' }); }
      else this.go('omu', { bark: 'cubefound' });
      return;
    }
    if (this.pendingBark) { this.bark(this.pendingBark); this.pendingBark = null; }
    this.emit('save');
  }
  storyUi(id) {
    const k = this.talk, done = () => { this.talk = k; this.mode = 'talk'; k.T.resolve(true); this.advance(true); };
    if (id === 'eve' || id === 'moment') {
      const c = this.S.romance, sid = id === 'eve' ? 'eve' : c + '_stars';
      if (id === 'moment') { R.addBond(this.S, c, 3); this.emit('note', { k: 'love', t: `${COMPANIONS[c].name} draws closer`, who: c }); }
      this.converse(this.bonds, this.bonds.spots.find(s => s.id === sid), { loose: true, inner: true, before: k.before, spot: null, then: done, tender: true });
      return;
    }
    if (id === 'credits') { this.mode = 'end'; this.emit('credits'); return; }
    this.menu(id === 'arcane' ? 'shop' : id, { arcane: id === 'arcane', then: done });
  }
  menu(id, o = {}) { if (!this.talk) this.snapshot(); this.clearInput(); this.mode = 'menu'; this.menuOpen = { id, ...o }; this.emit('menu', { m: this.menuOpen }); }
  closeMenu() {
    const m = this.menuOpen; if (!m) return; this.menuOpen = null; this.mode = 'walk'; this.emit('menuClose');
    if (m.then) m.then(); else { this.regroup(); this.refresh(); this.emit('save'); }
  }
  // Keep the followers in step with the chosen company.
  regroup() {
    if (this.kind !== 'site') return;
    const fol = this.actors.filter(a => a.follow !== undefined && COMPANIONS[a.id]);
    if (fol.length >= 5) return;
    const want = this.S.active.slice(0, fol.length), spare = fol.filter(a => !want.includes(a.id));
    for (const c of want) if (!fol.some(a => a.id === c)) { const a = spare.pop(); if (a) Object.assign(a, { key: c, id: c, look: c }); }
  }

  // Short spoken asides that do not stop play.
  bark(id, site = this.wilds) {
    const l = site?.spots.find(s => s.id === id)?.body.find(n => n.w);
    if (!l || this.mode === 'talk') return;
    this.barkT = this.lineTime(l) + T.barkHoldS * 0.5; this.barkLine = l;
    this.barkBy = this.fight ? this.fight.units.find(v => v.id === l.w) : this.actorFor(l.w);
    this.emit('bark', { line: l });
  }
  campBark(id) { this.bark(id, this.bonds); }
  hush() { if (this.barkLine) { this.barkLine = null; this.barkBy = null; this.emit('bark', { line: null }); } }

  // ------------------------------------------------------------ travel and camp
  travelDirect(id) {
    if (this.menuOpen) { this.menuOpen = null; this.emit('menuClose'); }
    if (R.robbed(this.S, id)) this.go('wilds', { enc: 'robbed', next: 'omu' }); else this.go(id);
  }
  travel(id) {
    if (this.kind !== 'site' || !R.canTravel(this.S.site) || !R.canTravel(id) || id === this.S.site) return false;
    if (this.menuOpen) { this.menuOpen = null; this.emit('menuClose'); }
    if (R.inCity(this.S.site) && R.inCity(id)) { this.go(id); return true; }
    const from = this.S.site, j = R.travel(this.S, id);
    this.emit('journey', { ...j, from, to: id });
    const bark = j.lost ? 'lost' : this.S.sup <= 2 ? 'lowsup' : null;
    if (j.enc) this.go('wilds', { enc: j.enc, next: id, bark, notes: j.out }); else this.go(id, { bark, notes: j.out });
    return true;
  }
  forage() { const n = R.forage(this.S); this.emit('note', { k: 'item', t: `Foraged ${n} supplies` }); this.saved = JSON.stringify(this.S); this.emit('save', { raw: true }); return n; }
  canCamp() { return this.mode === 'walk' && this.kind === 'site' && !['manor', 'bay', 'epilogue', 'nursery'].includes(this.S.site); }
  camp() {
    if (!this.canCamp()) return false;
    this.S.campFrom = { x: this.p.x, z: this.p.z, yaw: this.p.yaw };
    this.notes(R.rest(this.S)); this.go('camp', { camp: true }); return true;
  }
  leaveCamp() { if (this.kind === 'camp' && this.mode === 'walk') { delete this.S.camp; const at = this.S.campFrom; delete this.S.campFrom; this.go(this.S.site, { at, bark: 'rest' }); } }
  campTalk(c) {
    const id = R.talkFor(this.S, c); if (!id) return;
    this.menuOpen = null; this.mode = 'walk'; this.emit('menuClose');
    this.converse(this.site, this.spotDef(id), { loose: true, spot: this.L.spots[c], then: () => R.talked(this.S, c, id) });
  }
  campAct(c, act, gift) {
    const r = R.campAct(this.S, c, act, gift); if (!r) { this.emit('deny'); return null; }
    this.menuOpen = null; this.mode = 'walk'; this.emit('menuClose');
    this.emit('note', { k: 'bond', t: `${COMPANIONS[c].name} +${r.gain}`, who: c });
    this.campBark(r.id); this.refresh(); this.emit('save');
    return r;
  }
  // An honest answer when affection cannot be returned.
  canAsk(c) { const S = this.S; return !S.romance && !S.friend[c] && !S.asked?.[c] && (!R.canLove(S, c) || (S.pair && PAIRS[S.pair].includes(c))); }
  ask(c) {
    if (!this.canAsk(c)) return;
    (this.S.asked ||= {})[c] = 1; R.addBond(this.S, c, 2);
    this.menuOpen = null; this.mode = 'walk'; this.emit('menuClose');
    this.campBark(c + '_no'); this.emit('save');
  }
  leave() { const b = R.backFrom(this.S.site); if (b && this.mode === 'walk' && this.kind === 'site') this.go(b); }

  // ------------------------------------------------------------ battles
  startFight(foes, losses = 0) {
    const aid = this.o.aid?.() || null;
    const B = new Battle(this.S, foes, { lvl: R.fightLevel(this.S), diff: this.diff, losses, aid, seed: (this.S.seed + this.S.rolls * 31 + losses * 977 + this.S.stats.fights * 7) >>> 0 });
    this.mode = 'fight';
    const F = this.fight = { B, foes, losses, aid, queue: [], wait: this.o.quick ? 0 : 1.3, sel: null, hover: null, units: [], over: null, endT: 0, auto: !!(this.o.bot || this.o.quick), dooms: [], stop: 0, slow: 0, undo: null };
    for (const u of B.units) {
      const c = this.L.cellPos(u.x, u.y);
      F.units.push({ u, key: 'u' + u.uid, id: u.id, look: u.id, x: c.x, z: c.z, yaw: u.side ? -Math.PI / 2 : Math.PI / 2, speed: 0, hp: u.hp, max: u.max, pose: 'guard', path: null, kx: 0, kz: 0, st: { ...u.st } });
    }
    F.boss = B.units.find(u => u.boss) || null;
    F.queue = B.events.splice(0);
    this.emit('fightStart', { F });
  }
  get myTurn() { const F = this.fight; return !!F && this.mode === 'fight' && !F.queue.length && F.wait <= 0 && !F.B.over && !!F.B.cur?.ctl && !F.auto && !F.units.some(v => v.path); }
  pull(keepUndo) { const F = this.fight; F.queue.push(...F.B.events.splice(0)); F.sel = null; if (!keepUndo) F.undo = null; this.emit('fightUi'); }
  // The default attack against a foe, walking into reach if needed.
  plan(target) {
    const F = this.fight, B = F.B, u = B.cur;
    const hits = u.kit.filter(id => ABIL[id].k === 'hit' && B.ready(u, id));
    const ids = F.sel ? [F.sel] : [...hits.filter(id => !ABIL[id].cd), ...hits.filter(id => ABIL[id].cd)];
    for (const id of ids) if (B.ready(u, id) && B.can(u, id, target.x, target.y)) return { id, cell: null };
    if (F.sel && !['hit', 'hex'].includes(ABIL[F.sel].k)) return null;
    let best = null;
    for (const c of B.reach(u).values()) {
      if (!c.c || (best && c.c >= best.cell.c)) continue;
      for (const id of ids) if (!ABIL[id].leap && B.can(u, id, target.x, target.y, c)) { best = { id, cell: c }; break; }
    }
    return best;
  }
  select(id) {
    if (!this.myTurn) return;
    const F = this.fight, B = F.B, u = B.cur, a = ABIL[id];
    if (!B.ready(u, id)) { this.emit('deny', { why: u.cd[id] > 0 ? 'Not ready yet' : a.k === 'potion' && !B.pot ? 'No potions left' : a.b ? 'Bonus action spent' : 'Action spent' }); return; }
    if (a.r === 0) { if (B.use(id)) this.pull(); else this.emit('deny', { why: a.k === 'heal' ? 'Already at full health' : '' }); return; }
    if (['heal', 'potion', 'buff'].includes(a.k)) {
      const ts = B.targets(u, id);
      if (!ts.length) { this.emit('deny', { why: a.k === 'buff' ? 'No one in reach' : 'No one hurt within reach' }); return; }
      if (ts.length === 1 && ts[0] === u && a.k === 'potion') { B.use(id, u.x, u.y); this.pull(); return; }
    }
    F.sel = F.sel === id ? null : id; this.emit('fightUi'); this.emit('sfx', { n: 'click' });
  }
  cancel() { const F = this.fight; if (F?.sel) { F.sel = null; this.emit('fightUi'); return true; } return false; }
  tapCell(x, y) {
    if (!this.myTurn) return false;
    const F = this.fight, B = F.B, u = B.cur, t = B.at(x, y);
    if (F.sel) {
      if (B.can(u, F.sel, x, y)) { B.use(F.sel, x, y); this.pull(); return true; }
      const pl = t && t.side !== u.side && this.plan(t);
      if (pl) { B.move(pl.cell.x, pl.cell.y); B.use(pl.id, x, y); this.pull(); return true; }
      this.emit('deny', { why: 'Out of reach' }); return false;
    }
    if (t && t.side !== u.side) {
      const pl = this.plan(t);
      if (!pl) { this.emit('deny', { why: u.act ? 'Out of reach' : 'No action left this turn' }); return false; }
      if (pl.cell) B.move(pl.cell.x, pl.cell.y);
      B.use(pl.id, x, y); this.pull(); return true;
    }
    if (t && t.side === u.side && t.hp < t.max) {
      const id = B.kit(u).find(k => (ABIL[k].k === 'heal' || (k === 'potion' && t.hp <= 0)) && ABIL[k].r > 0 && B.ready(u, k) && B.can(u, k, x, y));
      if (id) { B.use(id, x, y); this.pull(); return true; }
    }
    const was = { x: u.x, y: u.y, left: u.left, moved: u.moved };
    if (B.move(x, y)) { F.undo ||= was; this.pull(true); return true; }
    if (t !== u) this.emit('deny', { why: t ? '' : u.left ? 'Too far' : 'No movement left' });
    return false;
  }
  // A move can be taken back until an action is spent.
  undoMove() {
    const F = this.fight; if (!this.myTurn || !F.undo) return;
    const u = F.B.cur, v = F.units[u.uid]; Object.assign(u, F.undo); F.undo = null;
    v.path = [this.L.cellPos(u.x, u.y)]; v.dash = 12; this.emit('fightUi'); this.emit('sfx', { n: 'close' });
  }
  endTurn() { if (!this.myTurn) return; this.fight.B.end(); this.pull(); }
  aid() {
    const F = this.fight;
    if (F && !F.B.over) { F.B.aid(0.2); F.queue.push(...F.B.events.splice(0)); return true; }
    if (Object.keys(this.S.hp).length && !this.talk) { R.healAll(this.S, 0.2); return true; }
    return false;
  }

  stepFight(dt) {
    const F = this.fight, B = F.B;
    if (F.stop > 0) { F.stop -= dt; return; }
    if (F.slow > 0) { F.slow -= dt; dt *= T.killSlowScale; }
    const raw = dt; dt *= this.o.quick ? 12 : this.fast ? T.fastScale : 1;
    for (const v of F.units) {
      v.kx = damp(v.kx, 0, 10, dt); v.kz = damp(v.kz, 0, 10, dt);
      if (v.path) {
        const w = v.path[0], dx = w.x - v.x, dz = w.z - v.z, d = Math.hypot(dx, dz), sp = v.dash || T.battleMoveMps, s = sp * dt;
        v.speed = sp; if (d > 0.01 && !v.shoved) v.yaw = turn(v.yaw, Math.atan2(dx, dz), 18, dt);
        if (d <= s) { v.x = w.x; v.z = w.z; v.path.shift(); if (!v.path.length) { v.path = null; v.speed = 0; v.dash = 0; v.shoved = false; if (!F.queue.length) this.emit('fightUi'); } }
        else { v.x += dx / d * s; v.z += dz / d * s; }
      } else if (v.face !== undefined) v.yaw = turn(v.yaw, v.face, 14, dt);
    }
    if (F.over) {
      F.endT += raw;
      if (F.endT > (this.o.quick ? 0.1 : 1.8) && !F.shown) { F.shown = true; if (this.o.bot || this.o.quick) this.finishFight(F.over === 'won' ? 'done' : F.losses < 3 ? 'retry' : 'skip'); else this.emit('fightEnd', { won: F.over === 'won', F }); }
      return;
    }
    if (F.units.some(v => v.path)) return;
    if (F.wait > 0) { F.wait -= dt; if (F.wait > 0) return; if (!F.queue.length) this.settleTurn(); }
    while (F.queue.length && F.wait <= 0) {
      const e = F.queue.shift(); this.play(e);
      // everything one blow does lands together
      if (e.type === 'act' || e.type === 'land') F.struck = true;
      else if (!OUTCOME.has(e.type)) F.struck = false;
      else while (F.struck && OUTCOME.has(F.queue[0]?.type)) { const w = F.wait; this.play(F.queue.shift()); F.wait = Math.max(w, F.wait); }
      if (F.units.some(v => v.path)) return;
      if (!F.queue.length && F.wait <= 0) this.settleTurn();
    }
    if (F.queue.length || F.wait > 0 || F.over) return;
    const u = B.cur;
    if (!u.ctl || F.auto) { B.auto(); F.queue.push(...B.events.splice(0)); F.wait = T.enemyThinkS * 0.4; return; }
    // nothing left worth doing ends the turn
    if (!u.act && !u.left && !B.kit(u).some(id => ABIL[id].b && id !== 'potion' && B.ready(u, id))) { B.end(); this.pull(); }
  }
  settleTurn() { for (const v of this.fight.units) v.st = { ...v.u.st }; this.emit('fightUi'); }
  play(e) {
    const F = this.fight, V = u => F.units[u.uid], v = e.u && V(e.u);
    const face = (a, x, z) => { if (Math.hypot(x - a.x, z - a.z) > 0.1) a.face = Math.atan2(x - a.x, z - a.z); };
    const rest = () => { F.wait = Math.max(F.wait, F.after || 0.25); };
    switch (e.type) {
      case 'turn': F.cur = v; for (const o of F.units) o.face = undefined; delete v.st.guard; F.undo = null; if (!v.u.ctl) F.wait = T.enemyThinkS; break;
      case 'move': v.path = e.path.map(c => this.L.cellPos(c.x, c.y)); break;
      case 'leap': v.path = [this.L.cellPos(e.x, e.y)]; v.dash = e.blink ? 40 : 16; break;
      case 'shove': v.path = [this.L.cellPos(e.x, e.y)]; v.dash = 10; v.shoved = true; break;
      case 'act': {
        const a = ABIL[e.id], c = this.L.cellPos(e.x, e.y); face(v, c.x, c.z);
        const far = Math.hypot(c.x - v.x, c.z - v.z), shot = a.r > 1 && !a.leap && far > 2.5 && ['hit', 'blast', 'hex'].includes(a.k);
        e.fly = shot ? clamp(far / T.shotMps, 0.18, 0.45) : 0; e.at = c;
        F.wait = a.k === 'guard' || a.k === 'dash' || a.k === 'wait' ? 0.1 : a.k === 'doom' ? 0.2 : T.windupS + e.fly;
        F.after = T.afterActS + (a.b ? 0 : 0.2);
        if (COMPANIONS[v.u.id] && a.cd >= 3 && this.r() < 0.3 && !this.barkLine) this.campBark(v.u.id + '_hit');
        break;
      }
      case 'hurt': {
        v.hp = e.hp; rest();
        if (e.by) {
          const b = V(e.by), d = Math.hypot(v.x - b.x, v.z - b.z) || 1, s = T.knockM * (e.crit ? 1.8 : 1) * (v.u.big ? 0.3 : 1);
          v.kx = (v.x - b.x) / d * s; v.kz = (v.z - b.z) / d * s;
          if (FEEL.hitStop && !this.o.quick) F.stop = Math.max(F.stop, (e.crit ? T.critStopMs : T.hitStopMs) / 1000);
          if (b.u.side === 0) this.emit('dealt', { n: e.n / v.max * 100 / Math.max(1, F.B.units.filter(q => q.side).length) });
        }
        if (COMPANIONS[v.u.id] && e.hp > 0 && e.hp < v.max * 0.4 && !v.cried && !this.barkLine) { v.cried = true; this.campBark(v.u.id + '_hurt'); }
        break;
      }
      case 'miss': rest(); break;
      case 'heal': v.hp = e.hp; F.wait = Math.max(F.wait, 0.3); break;
      case 'status': v.st[e.st] = 1; F.wait = Math.max(F.wait, 0.12); break;
      case 'die': case 'down':
        v.pose = 'dead'; v.hp = 0; v.st = {}; F.wait = Math.max(F.wait, 0.55); F.dooms = F.dooms.filter(d => d.u !== e.u);
        if (e.type === 'die' && FEEL.slowMo && !this.o.quick && (v.u.boss || F.queue.some(q => q.type === 'over'))) F.slow = T.killSlowS;
        break;
      case 'rise': v.pose = 'guard'; break;
      case 'doom': F.wait = 0.8; F.dooms.push({ ...e, cells: F.B.area(e.id, e.x, e.y) }); break;
      case 'land': F.wait = 0.25; F.after = 0.6; F.dooms = F.dooms.filter(d => d.u !== e.u); e.at = this.L.cellPos(e.x, e.y); break;
      case 'skip': F.wait = 0.5; delete v.st.stun; break;
      case 'over': {
        F.over = e.won ? 'won' : 'lost'; F.dooms = []; F.cur = null;
        F.loot = F.B.settle();
        if (e.won) {
          for (const o of F.units) if (o.u.side === 0 && o.hp > 0) o.pose = o.u.ctl ? 'cheer' : 'idle';
          const c = F.units.filter(o => COMPANIONS[o.u.id] && o.hp > 0); if (c.length) this.campBark(this.r.pick(c).u.id + '_win');
        } else this.bark('defeat');
        break;
      }
    }
    this.emit('fx', { e, v, by: e.by && V(e.by), t: e.t && V(e.t) });
  }
  // After the result card.
  finishFight(how) {
    const F = this.fight; if (!F) return;
    this.emit('fightClose');
    if (F.over === 'won' || how === 'skip') {
      if (F.over !== 'won') this.S.hp = {};
      this.fight = null; this.mode = 'talk'; this.notes(F.loot);
      if (F.loot.some(n => n.k === 'level')) this.pendingBark = 'lvlup';
      // the beaten no longer stand over the scene, unless they have more to say
      const beaten = new Set(F.foes.map(f => ALIAS[f] || f));
      for (const a of this.actors) if (beaten.has(a.id) && a.follow === undefined && !a.friend && a.id !== 'acererak' && a.id !== 'soulmonger' && a.id !== 'atropal') a.hidden = true;
      if (this.talk.other?.hidden) this.talk.other = null;
      this.talk.T.resolve(true); this.advance(true); return;
    }
    if (how === 'retry') { this.startFight(F.foes, F.losses + 1); return; }
    // fall back to before the conversation
    const k = this.talk, losses = this.S.stats.losses; this.fight = null; this.talk = null;
    const back = JSON.parse(k.before); back.stats.losses = losses; back.rolls++; delete back.next;
    for (const key of Object.keys(this.S)) delete this.S[key];
    Object.assign(this.S, back);
    this.actors = this.actors.filter(a => !a.temp); this.mode = 'walk'; this.emit('talkEnd', { keep: true });
    if (this.kind === 'enc') this.go(this.req.next);
    else if (k.o.arrival) this.go(R.backFrom(this.S.site) || (R.canTravel(this.S.from) && this.S.from !== this.S.site ? this.S.from : 'harbor'));
    else { this.refresh(); this.emit('save'); }
  }

  // ------------------------------------------------------------ challenges
  startTrial(id, canFail, tries = 0) {
    const read = this.S.flags.decree && (SITES[this.S.site].god || R.TOMB.includes(this.S.site)) ? 0.25 : 0;
    const ease = (DIFFICULTY[this.diff].ease || 0) + read + (FEEL.assist ? Math.min(T.maxEase, tries * T.retryEase) : 0);
    const tr = makeTrial(id, { ease, canFail, seed: this.S.seed + this.S.stats.trials * 13 + tries });
    if (read && !tries) this.emit('note', { k: 'charm', t: 'Queen Napaka’s decree helps you read the old script' });
    this.trial = { tr, id, canFail, tries, intro: !this.o.quick && !tr.board, endT: 0 };
    this.mode = 'trial';
    const course = ['race', 'run', 'cart', 'flight'].includes(tr.kind) ? tr.kind : null;
    if (course && this.L.course !== course) {
      this.stash = { req: this.req, site: this.site, L: this.L, actors: this.actors, me: this.me, kind: this.kind, open: this.open, p: { ...this.p } };
      this.go(this.S.site, { course }); return;
    }
    this.emit('trialStart', { tr });
  }
  enterCourse(req, L) { this.want = null; this.L = L; this.kind = 'course'; this.actors = []; this.me = { key: 'hero', x: 0, z: 0, yaw: 0, speed: 0 }; this.open = []; this.mode = 'trial'; this.emit('enter', { req }); this.emit('trialStart', { tr: this.trial.tr }); }
  beginTrial() { if (this.trial?.intro) { this.trial.intro = false; this.emit('sfx', { n: 'turn' }); this.emit('trialGo'); } }
  stepTrial(dt, inp) {
    const Q = this.trial, tr = Q.tr;
    if (Q.intro) { Q.wait = (Q.wait || 0) + dt; if ((inp.actP && Q.wait > 0.3) || (this.o.bot && Q.wait > 1)) this.beginTrial(); return; }
    if (!tr.over) {
      if (this.o.bot || this.o.quick) for (let i = 0; i < (this.o.quick ? 12 : 1) && !tr.over; i++) autoplay(tr, dt);
      else tr.step(dt * (tr.board ? 1 : this.o.pace || 1), inp);
      for (const e of tr.events.splice(0)) this.emit('tfx', { e, tr });
      return;
    }
    Q.endT += dt;
    if (Q.endT > (this.o.quick ? 3 : 1.4) && !Q.shown) { Q.shown = true; if (tr.over === 'won' || this.o.quick || this.o.bot) this.finishTrial('done'); else this.emit('trialEnd', { tr }); }
  }
  finishTrial(how) {
    const Q = this.trial; if (!Q) return;
    this.emit('trialClose');
    if (how === 'retry') { this.startTrial(Q.id, Q.canFail, Q.tries + 1); return; }
    const ok = how === 'skip' || Q.tr.over === 'won' || !Q.canFail;
    this.trial = null;
    const resume = () => { this.mode = 'talk'; this.talk.T.resolve(ok); this.advance(true); };
    if (this.stash) {
      const s = this.stash; this.stash = null; this.mode = 'load';
      this.emit('restore', { s, then: () => { const { p, ...rest } = s; Object.assign(this, rest); Object.assign(this.p, p); this.emit('enter', { req: s.req, back: true }); resume(); } });
      return;
    }
    resume();
  }

  // ------------------------------------------------------------ autopilot
  pilot(dt) {
    this.pt = (this.pt || 0) + dt;
    const wait = this.o.quick ? 0.05 : 1.2;
    if (this.mode === 'talk') { if (this.talk.opts && this.talk.t > wait) this.choose(pickChoice(this.talk.T)); return; }
    if (this.mode === 'menu') {
      if (this.pt < wait) return; this.pt = 0;
      if (this.menuOpen.id === 'shrines') { const s = R.SHRINES.find(k => !this.S.cubes.includes(SITES[k].god)); if (s && this.S.cubes.length < 9) { this.talk = null; this.travelDirect(s); return; } }
      if (this.menuOpen.id === 'companion') { const c = this.menuOpen.who; if (R.talkFor(this.S, c)) { this.campTalk(c); return; } if (this.campAct(c, COMPANIONS[c].fav)) return; }
      this.closeMenu(); return;
    }
    if (this.mode !== 'walk' || this.route || this.pt < wait) return;
    this.pt = 0;
    if (this.kind === 'camp') { const c = campPick(this.S); if (c && !this.tried.has(c[1])) { this.tried.add(c[1]); this.walkTo(0, 0, this.open.find(s => s.id === c[0])); } else this.leaveCamp(); return; }
    const m = nextMove(this.S, this.site, this.tried); if (!m) return;
    if (m.spot) { this.tried.add(this.S.site + '.' + m.spot.id); const sp = this.open.find(s => s.id === m.spot.id); if (sp) { if (this.o.quick) this.visit(sp); else this.walkTo(0, 0, sp); } return; }
    if (m.shrine) { this.travelDirect(m.shrine); return; }
    if (this.S.sup < 4) R.forage(this.S);
    if (!this.camped && this.canCamp() && this.S.stats.miles) { this.camped = true; this.camp(); return; }
    this.camped = false;
    if (!this.travel(m.travel)) this.go(m.travel);
  }

  // ------------------------------------------------------------ frame
  step(dt, inp = NO_INPUT) {
    this.t += dt;
    if (this.barkLine && (this.barkT -= dt) <= 0) this.hush();
    if (this.o.bot || this.o.quick) this.pilot(dt);
    if (this.mode === 'walk') this.stepWalk(dt, inp);
    else if (this.mode === 'talk') {
      const k = this.talk; k.t += dt;
      if (k.wait) { if ((k.wait.t -= dt) <= 0) { const r = k.wait.res; k.wait = null; if (r) this.emit('rolled'); this.flushNotes(); this.advance(true); } }
      else if (k.line && !k.opts && (this.auto || this.o.quick || this.o.bot) && k.t >= (this.o.quick ? 0.03 : k.dur)) this.advance(true);
    } else if (this.mode === 'fight') this.stepFight(dt);
    else if (this.mode === 'trial') this.stepTrial(dt, inp);
    if (this.L && this.me && this.kind !== 'course' && (this.mode === 'walk' || this.mode === 'talk' || this.mode === 'menu')) { if (this.mode !== 'walk') this.p.speed = 0; this.stepActors(dt); }
  }
}
