// One battle in progress: selection, orders, placement, targeting, guidance.
import * as THREE from 'three';
import { F, clamp, damp } from './tuning.js';
import { R } from '../core/rules.js';
import { FACTIONS, UNITS, BUILDINGS, POWERS, COUNTER, DOCTRINES, TRAINED_AT, B_HQ, B_OUTPOST, B_BARRACKS, B_FOUNDRY, UPGRADES, UPGRADE_COST } from '../core/data.js';
import { getMap, N, tideInfo } from '../core/map.js';
import { siteError, findSite, inTerritory } from '../core/sim.js';
import { F_FIGHT, F_IDLE } from '../core/wire.js';
import { unitCost, powerCost } from './session.js';
import { DS } from './fx.js';
import { bface } from './scene.js';

const OK = new THREE.Color(0.3, 1.6, 0.8), BAD = new THREE.Color(1.8, 0.3, 0.25), AIM = new THREE.Color(0.6, 1.5, 2.2), WHITE = new THREE.Color(1, 1, 1);
export const POWER_SFX = { raise: 'raise', wave: 'wave', sink: 'vortex', lance: 'lance', bloom: 'bloom', squall: 'thunder' };

export class Game {
  constructor(app, session, meta = {}) {
    this.app = app; this.s = session; this.meta = meta; this.v = session.view; this.sc = app.scene;
    this.me = this.v.me; this.f = this.v.factions[this.me]; this.ef = this.v.factions[1 - this.me];
    this.map = getMap(this.v.map);
    this.sel = new Set(); this.groups = {}; this.mode = null; this.hover = 0; this.cursor = null;
    this.alerts = []; this.lastAlert = -99; this.lastFightAlert = -99; this.idleT = 0; this.cmds = 0;
    this.heat = 0; this.streak = 0; this.streakT = 0; this.over = false; this.endT = 0; this.timeScale = 1;
    this.done = new Set(); this.flags = {};
    this.camV = { x: 0, z: 0 }; this.glide = null;
    this.sc.load(this.v.map, this.me); this.sc.started = false; this.sc.cam.free = null;
    this.sc.sync(this.v, 0.1);
    this.sc.onBoom = (x, z) => this.sfxAt('boom', x, z);
    const h = this.home();
    const c = this.sc.cam; c.x = h.x + (48 - h.x) * 0.12; c.z = h.z + (48 - h.z) * 0.12;
    c.dist = c.tdist = app.touch ? F.camTouchDist : F.camStartDist;
    if (F.on.reveal && !meta.noReveal && app.prefs.shake > 0) { this.reveal = { t: 0, x: c.x, z: c.z }; }
    this.ui = { sel: this.sel, hover: 0, draw: sc => this.drawUi(sc), pads: false };
  }
  get prefs() { return this.app.prefs; }
  home() { for (const b of this.v.blds.values()) if (b.side === this.me && b.type === B_HQ) return b; return this.map.homes[this.me]; }
  uname(role, side = this.me) { return UNITS[this.v.factions[side]][role].name; }
  bname(type, side = this.me) { return FACTIONS[this.v.factions[side]].buildings[type]; }
  mine() { const o = []; for (const u of this.v.units.values()) if (u.side === this.me) o.push(u); return o; }
  army() { return this.mine().filter(u => u.role > 0); }
  myB(type, done) { const o = []; for (const b of this.v.blds.values()) if (b.side === this.me && (type === undefined || b.type === type) && (!done || b.built >= 1)) o.push(b); return o; }
  selected() { const o = []; for (const id of this.sel) { const u = this.v.units.get(id) || this.v.blds.get(id); if (u) o.push(u); } return o; }
  selUnits() { return this.selected().filter(u => !u.b && u.side === this.me); }

  // ---------- feedback ----------
  sfx(n, o) { this.app.audio.play(n, { f: this.f, ...o }); }
  sfxAt(n, x, z, o = {}) {
    const p = this.sc.toScreen(x, 1, z, this._p ||= {});
    const w = this.sc.gfx.w, h = this.sc.gfx.h;
    const dx = (p.x - w / 2) / (w / 2), dy = (p.y - h / 2) / (h / 2), d = Math.max(Math.abs(dx), Math.abs(dy));
    if (d > 1.6 && !o.vip) return;
    this.app.audio.play(n, { ...o, pan: clamp(dx, -1, 1) * 0.7, vol: (o.vol ?? 1) * clamp(1.25 - d * 0.6, 0.15, 1) * clamp(50 / this.sc.cam.dist, 0.6, 1.2) });
  }
  buzz(ms) { if (F.on.haptics && this.prefs.haptics && this.app.touch) try { navigator.vibrate?.(ms); } catch {} }
  explain(err) {
    if (err.startsWith('need:')) return `Requires ${this.an(this.bname(+err.slice(5)))}`;
    if (err === 'Supply cap reached') return this.v.cap >= R.maxSupply ? 'Army at full strength' : `Supply full. Build ${this.an(this.bname(B_OUTPOST))} for more`;
    return err;
  }
  an(s) { return (/^[AEIOU]/i.test(s) ? 'an ' : 'a ') + s; }
  refuse(err) { this.sfx('refuse'); this.app.hud.toast(this.explain(err), 'bad'); return false; }
  send(c) {
    if (this.over) return false;
    const err = this.s.send(c);
    if (err) return this.refuse(err);
    this.cmds++; this.idleT = 0;
    return true;
  }

  // ---------- selection ----------
  select(list, add = false, quiet = false) {
    if (!add) this.sel.clear();
    for (const u of list) this.sel.add(u.id);
    if (list.length && !quiet) { this.sfx('select', { n: list[0].role ?? 0 }); this.flags.selected = true; }
    if (this.mode && this.mode.k !== 'build' && this.mode.k !== 'power') this.mode = null;
    this.app.hud.dirty = true;
  }
  selectArmy() {
    const a = this.army();
    if (!a.length) return this.refuse('No army yet. Train fighters first');
    const again = a.every(u => this.sel.has(u.id)) && this.sel.size === a.length;
    this.select(a);
    if (again) this.centerOn(a);
    return true;
  }
  centerOn(list) { if (!list.length) return; let x = 0, z = 0; for (const u of list) { x += u.x; z += u.z; } this.lookAt(x / list.length, z / list.length); }
  lookAt(x, z, now) { this.reveal = null; if (now) { this.sc.cam.x = x; this.sc.cam.z = z; this.glide = null; } else this.glide = { x, z }; }
  goHome() { const h = this.home(); this.lookAt(h.x, h.z); if (h.id) this.select([h]); }
  nextIdle() {
    const idle = this.army().filter(u => u.fl & F_IDLE);
    if (!idle.length) return this.refuse('Every fighter is busy');
    this.idleI = ((this.idleI ?? -1) + 1) % idle.length;
    this.select([idle[this.idleI]]); this.lookAt(idle[this.idleI].x, idle[this.idleI].z);
  }
  group(i, set, add) {
    // Browsers often swallow Ctrl+number, so an empty slot is claimed by a plain press.
    if (!set && !(this.groups[i] || []).some(id => this.v.units.has(id)) && this.selUnits().length) set = true;
    if (set) { const u = this.selUnits(); if (!u.length) return; this.groups[i] = u.map(x => x.id); this.sfx('queue'); this.app.hud.toast(`Group ${i} saved`, 'info'); this.app.hud.dirty = true; return; }
    const u = (this.groups[i] || []).map(id => this.v.units.get(id)).filter(Boolean);
    if (!u.length) return;
    const t = performance.now();
    if (this.lastGroup === i && t - this.lastGroupT < F.doubleClickMs * 1.3) this.centerOn(u);
    this.lastGroup = i; this.lastGroupT = t;
    this.select(u, add);
  }

  // Entity under a screen point.
  pick(sx, sy, touch = false) {
    const pad = (touch ? F.touchPickPadPx : F.pickPadPx) * (F.on.pickAssist ? 1 : 0.3);
    let best = null, bs = 1e9; const p = {}, q = {};
    for (const e of this.sc.ents.values()) {
      const h = e.b ? Math.min(e.top, 4) * 0.45 : (e.role === 5 ? 1.6 : 0.8);
      this.sc.toScreen(e.x, (e.y || 0) + h, e.z, p); if (!p.ok) continue;
      if (Math.abs(p.x - sx) > 200 || Math.abs(p.y - sy) > 200) continue;
      const yaw = this.sc.cam.yaw;
      this.sc.toScreen(e.x + Math.cos(yaw) * e.r, (e.y || 0) + h, e.z - Math.sin(yaw) * e.r, q);
      const r = Math.max(8, Math.hypot(q.x - p.x, q.y - p.y)) * (e.b ? 1 : 1.25);
      let d = Math.hypot(p.x - sx, (p.y - sy) * (e.b ? 0.8 : 1));
      if (d > r + pad) continue;
      let score = d / r + (e.b ? 1.5 : 0) + (e.role === 0 && !e.b ? 0.3 : 0);
      if (score < bs) { bs = score; best = e.u; }
    }
    return best;
  }
  inBox(x0, y0, x1, y1) {
    const [ax, bx] = x0 < x1 ? [x0, x1] : [x1, x0], [ay, by] = y0 < y1 ? [y0, y1] : [y1, y0], p = {}, out = [];
    for (const e of this.sc.ents.values()) {
      if (e.b || e.side !== this.me) continue;
      this.sc.toScreen(e.x, (e.y || 0) + 0.7, e.z, p);
      if (p.ok && p.x >= ax - 4 && p.x <= bx + 4 && p.y >= ay - 4 && p.y <= by + 4) out.push(e.u);
    }
    const army = out.filter(u => u.role > 0);
    return army.length ? army : out;
  }
  sameOnScreen(u) {
    const p = {};
    return this.mine().filter(o => { if (o.role !== u.role) return false; this.sc.toScreen(o.x, 1, o.z, p); return p.ok && p.x > 0 && p.y > 0 && p.x < this.sc.gfx.w && p.y < this.sc.gfx.h; });
  }
  lodeAt(x, z) { return this.map.lodes.findIndex(l => Math.hypot(l.x - x, l.z - z) < 2.6); }

  // ---------- orders ----------
  click(sx, sy, { add = false, dbl = false, touch = false } = {}) {
    const g = this.sc.toGround(sx, sy);
    if (this.mode) return this.modeClick(sx, sy, g, add, touch);
    const e = this.pick(sx, sy, touch);
    const units = this.selUnits();
    if (touch) {
      if (e && e.side === this.me) {
        if (!e.b && dbl) return this.select(this.sameOnScreen(e));
        // A second tap on a lone selected unit gathers its kind.
        if (!e.b && this.sel.has(e.id) && this.sel.size === 1) return this.select(this.sameOnScreen(e));
        return this.select([e]);
      }
      if (units.length) return this.command(sx, sy, g, e, false);
      return this.select(e ? [e] : []);
    }
    if (!e) { if (!add) this.select([]); return; }
    if (e.side !== this.me) return this.select([e]);
    if (dbl && !e.b) return this.select(this.sameOnScreen(e), add);
    if (add && !e.b && units.length) { if (this.sel.has(e.id)) this.sel.delete(e.id); else this.sel.add(e.id); this.sfx('select'); this.app.hud.dirty = true; return; }
    this.select([e]);
  }
  engages(units, x, z) {
    const pref = this.prefs.engage;
    if (pref === 'move') return false;
    if (pref === 'always') return true;
    // Smart: advance fighting, but a pull away from an active fight is a clean disengage.
    let cx = 0, cz = 0, fighting = 0;
    for (const u of units) { cx += u.x / units.length; cz += u.z / units.length; if (u.fl & F_FIGHT || u.tgt) fighting++; }
    if (!fighting) {
      for (const o of this.v.units.values()) if (o.side !== this.me && o.role && Math.hypot(o.x - cx, o.z - cz) < 9) { fighting = 1; break; }
      if (!fighting) return true;
    }
    let ex = 0, ez = 0, n = 0;
    for (const o of [...this.v.units.values(), ...this.v.blds.values()]) if (o.side !== this.me && !o.ghost && (o.b ? o.def.dmg : o.role) && Math.hypot(o.x - cx, o.z - cz) < 14) { ex += o.x; ez += o.z; n++; }
    if (!n) return true;
    ex /= n; ez /= n;
    const ax = ex - cx, az = ez - cz, bx = x - cx, bz = z - cz, la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1;
    return !((ax * bx + az * bz) / (la * lb) < -0.2 && lb > 4);
  }
  command(sx, sy, g, e, queue, force) {
    g ||= this.sc.toGround(sx, sy);
    if (e === undefined) e = this.pick(sx, sy);
    const units = this.selUnits();
    if (!units.length) {
      const b = this.selected().find(b => b.b && b.side === this.me && (b.type === B_BARRACKS || b.type === B_FOUNDRY));
      if (b && this.send({ t: 'rally', id: b.id, x: g.x, z: g.z })) { this.sc.marker(g.x, g.z, 'move'); this.sfx('ack'); }
      return;
    }
    const u = units.map(x => x.slot);
    if ((!e || e.side === this.me) && F.on.pickAssist && sx !== null) {
      // near miss on an enemy still counts
      let bd = F.attackSnapCells;
      if (!e) for (const o of this.v.units.values()) if (o.side !== this.me) { const d = Math.hypot(o.x - g.x, o.z - g.z) - o.r; if (d < bd) { bd = d; e = o; } }
    }
    if (e && e.side !== this.me) {
      if (e.ghost) return this.moveTo(e.x, e.z, queue, 'attack');
      if (this.send({ t: 'attack', u, id: e.id, q: queue })) { this.sc.marker(e.x, e.z, 'attack'); const en = this.sc.ents.get(e.id); if (en) en.flash = 1; this.sfx('ack', { n: 1 }); this.flags.moved = true; this.buzz(12); }
      return;
    }
    const li = this.lodeAt(g.x, g.z);
    if (li >= 0 && units.some(x => x.role === 0)) { if (this.send({ t: 'gather', u, id: li })) { this.sc.marker(g.x, g.z, 'move'); this.sfx('ack'); } return; }
    this.moveTo(g.x, g.z, queue, force);
  }
  moveTo(x, z, queue, force) {
    const units = this.selUnits(); if (!units.length) return;
    x = clamp(x, 2, N - 2); z = clamp(z, 2, N - 2);
    const a = force === 'attack' ? true : force === 'move' ? false : this.engages(units, x, z);
    if (this.send({ t: 'move', u: units.map(u => u.slot), x, z, a, q: !!queue })) {
      this.sc.marker(x, z, a && units.some(u => u.role) ? (force ? 'attack' : 'amove') : 'move');
      this.sfx('ack', { n: force === 'attack' ? 1 : 0 }); this.flags.moved = true; this.buzz(8);
      this.dest = { x, z, t: this.sc.time };
    }
  }
  order(k) {
    const units = this.selUnits();
    if (!units.length) { if (k === 'attack' && this.army().length) this.selectArmy(); else return this.refuse('Select some units first'); }
    const u = this.selUnits().map(x => x.slot);
    if (k === 'attack' || k === 'move') { this.mode = this.mode?.k === k ? null : { k }; this.sfx('click'); this.app.hud.dirty = true; return; }
    if (this.send({ t: k, u })) { this.sfx('ack', { n: 0 }); if (k === 'retreat') { const h = this.home(); this.sc.marker(h.x, h.z, 'move'); } }
    this.mode = null; this.app.hud.dirty = true;
  }

  // ---------- production ----------
  trainState(role) {
    const at = TRAINED_AT[role], c = unitCost(this.v, role), def = UNITS[this.f][role];
    let q = 0, prog = 0;
    for (const b of this.myB()) b.queue.forEach((r, i) => { if (r === role) { q++; if (i === 0) prog = Math.max(prog, b.prog); } });
    let err = '';
    if (!this.myB(at, true).length) err = 'need:' + at;
    else if (this.v.supply + this.v.queued + def.supply > this.v.cap && def.supply) err = 'Supply cap reached';
    else if (this.v.gold < c.gold) err = 'Not enough gold';
    else if (this.v.aether < c.aether) err = 'Not enough aether';
    return { ...c, q, prog, err, locked: err.startsWith('need:') };
  }
  train(role, n = 1) {
    const st = this.trainState(role);
    if (st.locked) {
      const at = TRAINED_AT[role];
      if (this.myB(at).length) return this.refuse(`${this.bname(at)} is still under construction`);
      // One tap takes you to what is missing.
      this.refuse(st.err);
      if (!this.buildState(at).err) this.startBuild(at);
      return false;
    }
    if (st.err) return this.refuse(st.err);
    const b = this.selected().find(b => b.b && b.side === this.me && b.def.trains.includes(role) && b.built >= 1 && b.queue.length < R.maxQueue);
    let ok = false;
    for (let i = 0; i < n; i++) { if (i && this.v.gold < st.gold * (i + 1)) break; if (this.send({ t: 'train', r: role, id: b ? b.id : 0 })) { ok = true; if (role) this.flags.n = (this.flags.n || 0) + 1; } }
    if (ok) { this.sfx('queue'); this.flags.trained = true; this.app.hud.dirty = true; this.buzz(10); }
    return ok;
  }
  cancelTrain(role) {
    let best = null;
    for (const b of this.myB()) { const i = b.queue.lastIndexOf(role); if (i >= 0 && (!best || i > best.i)) best = { id: b.id, i }; }
    if (best && this.send({ t: 'cancel', ...best })) this.sfx('click');
  }
  toggleAuto(role) { if (this.send({ t: 'auto', r: role, on: this.v.auto[role] ? 0 : 1 })) { this.sfx('click'); this.app.hud.toast(`${this.uname(role)}: auto-train ${this.v.auto[role] ? 'off' : 'on'}`, 'info'); } }
  buildState(type) {
    const d = BUILDINGS[type]; let err = '';
    if (d.needs !== undefined && !this.myB(d.needs, true).length) err = 'need:' + d.needs;
    else if (d.limit && this.myB(type).length >= d.limit) err = `Limit of ${d.limit} reached`;
    else if (this.v.gold < d.gold) err = 'Not enough gold';
    else if (this.v.aether < d.aether) err = 'Not enough aether';
    return { gold: d.gold, aether: d.aether, err, locked: err.startsWith('need:') };
  }
  researchState(i) {
    const lv = this.v.up[i], c = UPGRADE_COST[lv], busy = this.v.res;
    let err = '';
    if (!c) err = 'Fully upgraded';
    else if (!this.myB(B_BARRACKS, true).length) err = 'need:' + B_BARRACKS;
    else if (busy) err = 'Research already under way';
    else if (this.v.gold < c.gold) err = 'Not enough gold';
    else if (this.v.aether < c.aether) err = 'Not enough aether';
    return { gold: c?.gold || 0, aether: c?.aether || 0, lv, err, max: !c, active: busy?.i === i, prog: busy?.i === i ? busy.p : 0 };
  }
  research(i) {
    const st = this.researchState(i);
    if (st.err) return this.refuse(st.err);
    if (this.send({ t: 'research', i })) { this.sfx('queue'); this.app.hud.dirty = true; return true; }
    return false;
  }
  siteCtx() { return { map: this.map, blds: [...this.v.blds.values()], lodes: this.map.lodes, spires: this.map.spires }; }
  freePads() {
    const h = this.home();
    return this.map.lodes.map((l, i) => ({ ...l, i })).filter(l => !l.home && this.v.lodeLeft[l.i] > 0 && ![...this.v.blds.values()].some(b => Math.hypot(b.x - l.px, b.z - l.pz) < 5))
      .sort((a, b) => Math.hypot(a.px - h.x, a.pz - h.z) - Math.hypot(b.px - h.x, b.pz - h.z));
  }
  site(type, x, z) {
    const ctx = this.siteCtx();
    if (type === B_OUTPOST) {
      let best = null, bd = 1e9;
      for (const l of this.freePads()) { const d = Math.min(Math.hypot(l.px - x, l.pz - z), Math.hypot(l.x - x, l.z - z)); if (d < bd) { bd = d; best = l; } }
      if (!best) return { x, z, err: 'No free lodes left' };
      if (bd > 14) return { x, z, err: 'Choose a marked lode site' };
      for (const u of this.v.units.values()) if (u.side !== this.me && u.role && Math.hypot(u.x - best.px, u.z - best.pz) < 6) return { x: best.px, z: best.pz, err: 'Enemies hold this lode', pad: best };
      const near = this.mine().some(u => Math.hypot(u.x - best.px, u.z - best.pz) < 12) || inTerritory(ctx.blds, this.me, best.px, best.pz);
      return { x: best.px, z: best.pz, err: near ? '' : 'Send a unit there first', far: !near, pad: best };
    }
    x = Math.round(x * 2) / 2; z = Math.round(z * 2) / 2;
    let err = siteError(this.map, ctx.blds, ctx.lodes, ctx.spires, this.me, type, x, z);
    if (err && F.on.pickAssist && err !== 'Build near your Citadel or an Outpost') {
      // nudge onto the nearest legal spot
      for (let r = 0.75; r <= 2.5; r += 0.75) for (let a = 0; a < 8; a++) {
        const nx = Math.round((x + Math.cos(a * 0.785) * r) * 2) / 2, nz = Math.round((z + Math.sin(a * 0.785) * r) * 2) / 2;
        if (!siteError(this.map, ctx.blds, ctx.lodes, ctx.spires, this.me, type, nx, nz)) return { x: nx, z: nz, err: '' };
      }
    }
    return { x, z, err };
  }
  startBuild(type) {
    if (this.mode?.k === 'build' && this.mode.type === type) return this.cancelMode();
    const st = this.buildState(type);
    if (st.err) return this.refuse(st.err);
    let at;
    if (type === B_OUTPOST) {
      const pads = this.freePads(); if (!pads.length) return this.refuse('No free lodes left');
      const p = pads.find(l => !this.site(type, l.px, l.pz).err) || pads[0];
      at = { x: p.px, z: p.pz }; this.lookAt(at.x, at.z);
    } else {
      at = findSite(this.siteCtx(), this.me, type) || { x: this.home().x + 6, z: this.home().z };
      const p = this.sc.toScreen(at.x, 1, at.z);
      if (this.app.touch || p.x < 80 || p.y < 80 || p.x > this.sc.gfx.w - 80 || p.y > this.sc.gfx.h - 220) this.lookAt(at.x, at.z);
    }
    this.mode = { k: 'build', type, x: at.x, z: at.z, pinned: true };
    this.sfx('click'); this.app.hud.dirty = true;
    return true;
  }
  confirmBuild(keep) {
    const m = this.mode; if (!m || m.k !== 'build') return;
    const s = this.site(m.type, m.x, m.z);
    if (s.err) {
      if (s.far) { // walk someone over and remember the intent
        const u = this.selUnits().length ? this.selUnits() : this.army().sort((a, b) => (b.role === 2) - (a.role === 2) || Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z)).slice(0, 1);
        const who = u.length ? u : this.mine().slice(0, 1);
        if (who.length && this.send({ t: 'move', u: who.map(x => x.slot), x: s.x, z: s.z, a: true })) {
          this.pendingOutpost = { x: s.x, z: s.z, t: this.v.t };
          this.sc.marker(s.x, s.z, 'move'); this.sfx('ack');
          this.app.hud.toast(`Scout dispatched. The ${this.bname(B_OUTPOST)} will rise on arrival`, 'info');
          this.cancelMode(); return;
        }
      }
      return this.refuse(s.err);
    }
    if (this.send({ t: 'build', b: m.type, x: s.x, z: s.z })) {
      this.flags.built = true; this.buzz(15);
      if (this.s.online) this.sfx('place');
      if (!keep) this.cancelMode();
    }
  }
  cancelMode() { this.mode = null; this.app.hud.dirty = true; }

  // ---------- powers ----------
  powerState(p) {
    const c = powerCost(this.v, p), cd = this.v.cds[p];
    return { ...c, left: cd, err: cd > 0 ? `${POWERS[this.f][p].name} ready in ${Math.ceil(cd)}s` : this.v.aether < c.aether ? 'Not enough aether' : '' };
  }
  startPower(p) {
    if (this.mode?.k === 'power' && this.mode.p === p) return this.cancelMode();
    const st = this.powerState(p);
    if (st.err) return this.refuse(st.err);
    this.mode = { k: 'power', p, def: POWERS[this.f][p], a: null };
    this.sfx('click'); this.app.hud.dirty = true;
  }
  // A sensible default direction for a single click with a line power.
  autoLine(def, x, z) {
    let fx = 0, fz = 0, n = 0;
    for (const u of this.army()) if (Math.hypot(u.x - x, u.z - z) < 22) { fx += u.x; fz += u.z; n++; }
    const src = n ? { x: fx / n, z: fz / n } : this.home();
    let dx = x - src.x, dz = z - src.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    if (def.key === 'wave') return { x: x - dx * 5, z: z - dz * 5, x2: x + dx * 11, z2: z + dz * 11 };
    // causeway: span outward from the near shore through the point
    return { x: x - dx * 8, z: z - dz * 8, x2: x + dx * 14, z2: z + dz * 14 };
  }
  castAt(x, z, x2, z2) {
    const m = this.mode; if (!m || m.k !== 'power') return;
    let c = { x, z, x2: x2 ?? x, z2: z2 ?? z };
    if (m.def.shape === 'line' && (x2 === undefined || Math.hypot(x2 - x, z2 - z) < 3)) c = this.autoLine(m.def, x, z);
    const cl = v => clamp(v, 2, N - 2);
    if (m.p !== 0 && !this.sees(c.x, c.z)) {
      if (m.def.shape === 'line' && this.sees(x, z)) { c.x2 = c.x2 - c.x + x; c.z2 = c.z2 - c.z + z; c.x = x; c.z = z; }
      else return this.refuse('Target must be in sight');
    }
    if (m.p !== 0 && !this.sees(cl(c.x), cl(c.z))) return this.refuse('Target must be in sight');
    if (this.send({ t: 'power', p: m.p, x: cl(c.x), z: cl(c.z), x2: cl(c.x2), z2: cl(c.z2) })) { this.flags.power = true; this.cancelMode(); this.buzz(30); }
  }
  sees(x, z) { const n = N / R.fogCell; return this.v.vis[clamp((z / R.fogCell) | 0, 0, n - 1) * n + clamp((x / R.fogCell) | 0, 0, n - 1)] === 1; }

  modeClick(sx, sy, g, add, touch) {
    const m = this.mode;
    if (m.k === 'attack' || m.k === 'move') {
      const e = this.pick(sx, sy, touch);
      this.command(sx, sy, g, m.k === 'attack' && e && e.side !== this.me ? e : null, add, m.k);
      if (!add) this.cancelMode();
    } else if (m.k === 'build') {
      m.x = g.x; m.z = g.z; m.pinned = true;
      if (!touch) this.confirmBuild(add);
      this.app.hud.dirty = true;
    } else if (m.k === 'power') this.castAt(g.x, g.z);
    else if (m.k === 'rally') { if (this.send({ t: 'rally', id: m.id || 0, x: g.x, z: g.z })) { this.sc.marker(g.x, g.z, 'move'); this.sfx('ack'); } this.cancelMode(); }
  }
  hoverAt(sx, sy) {
    this.cursor = this.sc.toGround(sx, sy); this.cursorS = { x: sx, y: sy };
    if (this.mode?.k === 'build') { this.mode.x = this.cursor.x; this.mode.z = this.cursor.z; this.mode.pinned = false; }
    const e = this.mode?.k === 'build' || this.mode?.k === 'power' ? null : this.pick(sx, sy);
    this.hover = e ? e.id : 0;
    return e;
  }

  // ---------- per frame ----------
  update(dt) {
    let sdt = dt;
    if (this.over) {
      this.endT += dt;
      if (!this.s.online) this.timeScale = this.endT < F.slowmoSec && F.on.slowmo ? F.slowmoScale : Math.min(1, this.timeScale + dt);
      sdt = dt * this.timeScale;
      if (this.endT > (this.meta.quick ? 0.3 : 3.2) && !this.shown) { this.shown = true; this.app.finish(this); }
    }
    const gap = this.s.update(this.over && !this.s.online ? 0 : dt);
    const evs = this.s.drain();
    // Deaths must mark their entity before the snapshot removes it.
    if (gap) {
      for (const e of evs) if (e.e === 'die' || e.e === 'razed') { const en = this.sc.ents.get(e.id); if (en) en.dying = true; }
      // attackers that vanish this tick still fire from where they stood
      for (const e of evs) if (e.e === 'atk') this.sc.onEvent(e);
      this.sc.sync(this.v, gap);
      for (const e of evs) { if (e.e !== 'atk') this.sc.onEvent(e); this.react(e); }
      for (const id of this.sel) if (!this.v.units.has(id) && !this.v.blds.has(id)) { this.sel.delete(id); this.app.hud.dirty = true; }
    }
    if (this.s.errors?.length) for (const e of this.s.errors.splice(0)) this.refuse(e);
    if (this.v.winner >= 0 && !this.over) this.end();
    if (this.s.over && !this.over && !this.lost) { this.lost = true; this.app.connectionLost(this, this.s.over); }
    this.upkeep(dt);
    this.camera(dt);
    this.ui.hover = this.hover; this.ui.pads = this.mode?.k === 'build' && this.mode.type === B_OUTPOST;
    return sdt;
  }
  upkeep(dt) {
    if (this.over) return;
    this.idleT += dt; this.heat = Math.max(0, this.heat - dt * 0.04);
    this.streakT -= dt; if (this.streakT < 0) this.streak = 0;
    const po = this.pendingOutpost;
    if (po) {
      if (this.v.t - po.t > 60) this.pendingOutpost = null;
      else if (this.buildState(B_OUTPOST).err) { /* wait for the gold */ }
      else if (!this.site(B_OUTPOST, po.x, po.z).err) { this.pendingOutpost = null; if (!this.s.send({ t: 'build', b: B_OUTPOST, x: po.x, z: po.z })) this.flags.built = true; else this.refuse(this.buildState(B_OUTPOST).err || 'Cannot build there now'); }
    }
    const tide = tideInfo(this.v.t); this.tide = tide;
    if (tide.next < R.tideWarnSec && !this.warned) { this.warned = true; this.app.hud.toast(tide.high ? 'The tide turns soon. Fords will dry out' : 'High tide in 10 seconds. Fords will flood', 'tide'); this.sfx('warn'); }
    if (tide.next > R.tideWarnSec + 1) this.warned = false;
    for (const b of this.v.blds.values()) if (b.side === this.me && b.hurt && this.v.t - this.lastAlert > F.alertCooldownSec * 1.5) {
      this.lastAlert = this.v.t; this.alert(b.x, b.z, b.type === B_HQ ? 'Your Citadel is under attack!' : `${this.bname(b.type)} under attack!`); this.sfx('alarm', { vip: true }); this.buzz([40, 40, 40]);
    }
    const lead = this.v.dom[1 - this.me];
    if (lead > 450 && lead > this.v.dom[this.me] + 150 && !this.flags.domEarly) { this.flags.domEarly = true; const i = this.v.spireState.findIndex(s => s.owner === 1 - this.me); if (i >= 0) this.alert(this.map.spires[i].x, this.map.spires[i].z, 'The enemy is pulling ahead on dominion. Contest their spires'); }
    if (lead > 750 && !this.flags.domWarn) { this.flags.domWarn = true; this.app.hud.banner('The enemy nears dominion', 'Retake the spires before their hold is complete', 'bad'); this.sfx('alarm', { vip: true }); }
  }
  alert(x, z, text) { this.alerts.push({ x, z, t: this.sc.time }); if (this.alerts.length > 6) this.alerts.shift(); this.lastPing = { x, z }; if (text) this.app.hud.toast(text, 'alert', { x, z }); }
  jumpAlert() { if (this.lastPing) this.lookAt(this.lastPing.x, this.lastPing.z); else { const a = this.army(); if (a.length) this.centerOn(a); else this.goHome(); } }

  react(e) {
    const mine = e.side === this.me, hud = this.app.hud, f = e.side >= 0 ? this.v.factions[e.side] : 0;
    switch (e.e) {
      case 'atk': {
        this.heat = Math.min(1.2, this.heat + 0.012);
        const en = this.sc.ents.get(e.id); const x = en ? en.x : e.x, z = en ? en.z : e.z;
        let n;
        if (e.k >= 6) n = ['shot', 'thorn', 'zap'][f];
        else if (e.k === 4) n = 'cannon';
        else if (e.k === 5) n = ['beam', 'cannon', 'zap'][f];
        else if (e.k === 3) n = ['shot', 'thorn', 'zap'][f];
        else n = 'hit';
        this.sfxAt(n, x, z, { f, vol: e.k === 5 ? 1.4 : 0.8 });
        if (!mine && this.v.t - this.lastFightAlert > 20) {
          const p = this.sc.toScreen(e.x, 1, e.z);
          if (p.x < 0 || p.y < 0 || p.x > this.sc.gfx.w || p.y > this.sc.gfx.h) { this.lastFightAlert = this.v.t; this.alert(e.x, e.z, 'Your forces are fighting'); }
        }
        break;
      }
      case 'die':
        this.heat = Math.min(1.2, this.heat + 0.05);
        this.sfxAt(e.k >= 4 ? 'big' : 'die', e.x, e.z, { f, vol: e.k === 5 ? 1 : 0.7 });
        if (e.k === 5) hud.toast(mine ? `Your ${this.uname(5)} has fallen` : `Enemy ${this.uname(5, e.side)} destroyed!`, mine ? 'bad' : 'good');
        break;
      case 'razed': this.sfxAt('big', e.x, e.z, { vip: true }); if (e.k !== B_HQ) hud.toast(mine ? `${this.bname(e.k)} destroyed` : `Enemy ${this.bname(e.k, e.side)} razed`, mine ? 'bad' : 'good'); this.buzz(60); break;
      case 'place': if (!this.s.online) this.sfxAt('place', e.x, e.z); break;
      case 'built': this.sfx('built'); hud.dirty = true; if (e.k === B_FOUNDRY) hud.toast(`${this.uname(4)} and ${this.uname(5)} unlocked`, 'good'); break;
      case 'trained': if (e.k === 5) { this.sfx('horn', { vip: true }); hud.toast(`${this.uname(5)} takes the field`, 'good'); } else if (e.k) this.sfx('ready'); break;
      case 'cast': {
        const P = POWERS[f][e.k];
        this.sfxAt('charge', e.x, e.z, { vol: 1 });
        if (!mine && e.k !== 0) { this.sfx('warn'); hud.caption(`Enemy ${P.name} incoming`); this.alert(e.x, e.z); }
        this.heat = Math.min(1.2, this.heat + 0.2);
        break;
      }
      case 'impact': this.sfxAt(POWER_SFX[POWERS[f][e.k].key], e.x, e.z, { vip: true }); this.buzz(50); break;
      case 'sunk': this.sfxAt('splash', e.x, e.z); break;
      case 'loot': if (mine) { if (e.c) { this.sfx('chest'); this.flags.cache = true; hud.toast(`Treasure recovered: +${e.k} gold`, 'good'); } else { this.sfxAt('coin', e.x, e.z, { n: F.on.streakPitch ? this.streak++ : 0 }); this.streakT = 2; } } break;
      case 'rank': if (mine) this.sfxAt('rank', e.x, e.z); break;
      case 'capped':
        if (mine) { this.sfx('capped', { vip: true }); this.flags.capped = true; hud.toast('Spire captured. Aether flows to you', 'good'); }
        else { this.sfx('lost'); this.alert(e.x, e.z, 'The enemy captured a spire'); }
        break;
      case 'lost': if (mine) { this.sfx('lost'); this.alert(e.x, e.z, 'You lost a spire'); } break;
      case 'dry': hud.toast('A gold lode is exhausted. Expand to another', 'alert', { x: e.x, z: e.z }); break;
      case 'tide': this.sfx('tide', { n: e.k, vip: true }); hud.banner(e.k ? 'High tide' : 'Low tide', e.k ? (this.f === 1 ? 'The fords flood. Your brood swims freely while others wade' : 'Fords are flooded. Wading troops slow down and take more damage') : 'The fords are dry. Flanking routes lie open', 'tide'); break;
      case 'wind': this.sfx('wind', { vip: true }); hud.banner(mine ? 'Second Wind!' : 'Enemy Second Wind', mine ? 'Reinforcements rally and your Citadel hardens. Powers recharged' : 'Their Citadel hardens and defenders rally to it', mine ? 'good' : 'bad'); this.buzz([60, 30, 80]); break;
      case 'upgrade': this.sfx('built'); hud.toast(`${UPGRADES[e.k >> 2].name} ${['', 'I', 'II', 'III'][e.k & 3]} complete`, 'good'); break;
      case 'offer': this.sfx('card', { vip: true }); hud.dirty = true; break;
      case 'doctrine': if (mine) { this.sfx('built'); hud.toast(`Doctrine adopted: ${DOCTRINES[e.k].name}`, 'good'); } else hud.toast(`Enemy doctrine: ${DOCTRINES[e.k].name}`, 'info'); break;
    }
  }
  end() {
    this.over = true; this.mode = null; this.sel.clear();
    const won = this.v.winner === this.me;
    this.won = won;
    if (this.v.reason === 'citadel') { const h = this.map.homes[1 - this.v.winner]; this.lookAt(h.x, h.z); this.sc.cam.tdist = 34; }
    this.sfx(won ? 'win' : 'lose', { vip: true });
    this.app.hud.ended(won, this.v.reason);
  }

  camera(dt) {
    const c = this.sc.cam, inp = this.app.input;
    if (this.reveal) {
      const r = this.reveal; r.t += dt / F.revealSec;
      const k = 1 - (1 - Math.min(1, r.t)) ** 3;
      c.x = 48 + (r.x - 48) * (0.35 + 0.65 * k); c.z = 48 + (r.z - 48) * (0.35 + 0.65 * k);
      c.dist = c.tdist + (1 - k) * 25;
      if (r.t >= 1) this.reveal = null;
      return;
    }
    let [ix, iz] = this.over || this.app.menuOpen ? [0, 0] : inp.panAxis();
    const sp = F.camPanCellsPerSec * (c.dist / 45) * this.prefs.panSpeed;
    const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
    const tx = (ix * cs + iz * sn) * sp, tz = (-ix * sn + iz * cs) * sp;
    const k = damp(1 / ((ix || iz) ? F.camAccelSec : F.camStopSec) * 2.5, dt);
    if (ix || iz) { this.glide = null; this.fling = null; }
    if (this.fling) {
      c.x += this.fling.x * dt; c.z += this.fling.z * dt;
      const d = Math.exp(-F.camInertiaDecayK * dt); this.fling.x *= d; this.fling.z *= d;
      if (Math.hypot(this.fling.x, this.fling.z) < 0.5) this.fling = null;
    }
    this.camV.x += (tx - this.camV.x) * k; this.camV.z += (tz - this.camV.z) * k;
    c.x += this.camV.x * dt; c.z += this.camV.z * dt;
    if (this.glide) {
      const g = damp(F.camGlideK, dt); c.x += (this.glide.x - c.x) * g; c.z += (this.glide.z - c.z) * g;
      if (Math.hypot(this.glide.x - c.x, this.glide.z - c.z) < 0.05) this.glide = null;
    }
    c.x = clamp(c.x, 4, N - 4); c.z = clamp(c.z, 4, N - 4);
  }

  // ---------- world-space UI ----------
  drawUi(sc) {
    const fx = sc.fx, m = this.mode;
    // order lines for the selection
    let n = 0;
    for (const u of this.selected()) {
      if (u.side !== this.me) continue;
      const e = sc.ents.get(u.id); if (!e) continue;
      if (u.b) {
        if (u.rally) { fx.lit.line(DS.beamline, u.x, u.z, u.rally.x, u.rally.z, sc.surf(u.x, u.z) + 0.2, 0.18, OK, 0.6); fx.lit.add(DS.ring, u.rally.x, sc.surf(u.rally.x, u.rally.z), u.rally.z, 0.8, OK, 1, 0.2); }
        if (u.def.range) fx.dec.add(DS.dash, u.x, e.y + 0.2, u.z, u.def.range + u.r, WHITE, 0.35, 0.012);
      } else if (u.tgt && n < 12) {
        const t = sc.ents.get(u.tgt); if (t && u.order === 3) { n++; fx.beams.add(e.x, e.y + 0.5, e.z, t.x, (t.y || 0) + 0.5, t.z, 0.06, BAD, 0.5); }
      }
    }
    if (this.hint && !this.over) {
      const h = this.hint, y = sc.surf(h.x, h.z), p = (sc.time * 1.2) % 1;
      fx.lit.add(DS.ring, h.x, y + 0.1, h.z, (h.r || 3) * (0.6 + p * 0.6), OK, 1 - p, 0.1);
      fx.beams.add(h.x, y + 18, h.z, h.x, y, h.z, 0.5, OK, 0.45 + 0.15 * Math.sin(sc.time * 4), 1);
    }
    if (!m) return;
    if (m.k === 'build') {
      const s = this.site(m.type, m.x, m.z); m.site = s;
      const d = BUILDINGS[m.type], y = sc.ground(s.x, s.z), col = s.err && !s.far ? BAD : s.far ? AIM : OK;
      sc.batch(`b:${this.f}:${m.type}`).push(new THREE.Matrix4().makeRotationY(bface(this.me, m.type)).setPosition(s.x, y, s.z), s.err && !s.far ? col : sc.team[0], 0.55);
      fx.lit.add(DS.disc, s.x, sc.surf(s.x, s.z) + 0.1, s.z, d.r + 0.4, col, 0.8);
      if (d.range) fx.lit.add(DS.dash, s.x, y + 0.2, s.z, d.range + d.r, col, 0.5, 0.012);
      if (m.type !== B_OUTPOST) for (const b of this.myB()) if (b.type === B_HQ || (b.type === B_OUTPOST && b.built >= 1)) fx.lit.add(DS.ring, b.x, 1.75, b.z, b.type === B_HQ ? R.buildRadius + 3 : R.outpostRadius, AIM, 0.3, 0.006);
    } else if (m.k === 'power') {
      const c = m.cur || this.cursor; if (!c) return;
      const def = m.def;
      if (def.shape === 'area') {
        const col = this.sees(c.x, c.z) ? AIM : BAD;
        fx.lit.add(DS.tele, c.x, sc.surf(c.x, c.z) + 0.15, c.z, def.radius, col, 0.8, 0.98);
      } else {
        let l = m.a && Math.hypot(c.x - m.a.x, c.z - m.a.z) >= 3 ? { x: m.a.x, z: m.a.z, x2: c.x, z2: c.z } : this.autoLine(def, c.x, c.z);
        let dx = l.x2 - l.x, dz = l.z2 - l.z; const L = Math.hypot(dx, dz) || 1, len = def.key === 'wave' ? def.len : clamp(L, 6, def.len);
        const col = m.p === 0 || this.sees(l.x, l.z) || this.sees(c.x, c.z) ? AIM : BAD;
        fx.lit.line(DS.lane, l.x, l.z, l.x + dx / L * len, l.z + dz / L * len, Math.max(1.5, sc.surf(l.x, l.z) + 0.2), def.width, col, 0.9);
      }
    } else if (m.k === 'attack' && this.cursor && !this.app.touch) fx.lit.add(DS.bracket, this.cursor.x, sc.surf(this.cursor.x, this.cursor.z), this.cursor.z, 1.2, BAD, 1, 0, sc.time * 3);
  }

  // Which trainable role best answers what we've scouted.
  counterPick() {
    const it = this.v.intel || []; let seen = 0; for (let r = 1; r < 6; r++) seen += it[r] || 0;
    if (seen < 3) return 0;
    let best = 0, bs = 0.25;
    for (let r = 1; r <= 3; r++) { let s = 0; for (let e = 1; e < 6; e++) s += (it[e] || 0) * (COUNTER[r][e] - COUNTER[e][r]); s /= seen; if (s > bs) { bs = s; best = r; } }
    return best;
  }
}
