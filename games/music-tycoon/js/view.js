// Draws the diorama, the band and every floating bit of feedback.
import { T } from './tuning.js';
import { W, H, ROOMS, TALL_SEATS, TALL_GUEST, paintRoom, animateRoom } from './rooms.js';
import { STAGE_SEATS, DUO_SEATS, paintStage, stageLights, drawCrowd, pyro } from './stage.js';
import { lookOf, drawPerson } from './people.js';
import { canvas, circ, glow, lg, rg, star, text, note, alpha, dark, ease, box, poly } from './art.js';
import { drawIcon } from './icons.js';
import { ROLES, GENRES, ACT_NAMES, ERAS, RESEARCH } from './data.js';
import { clamp, rng } from './rng.js';

export const ORB = [{ col: '#ff5fa2', icon: 'heart' }, { col: '#35c6e8', icon: 'gear' }, { col: '#ffc928', icon: 'bulb' }, { col: '#ff4b3e', icon: 'bug' }];
const BACK = [['#2a1420', '#5a2a2a'], ['#1e0f2e', '#5a1f4a'], ['#0c0a2a', '#3a1a6a'], ['#101a24', '#2c4250'], ['#0e1626', '#23406a'], ['#140c2a', '#4a2470']];

function lastHit(list, ms) { // seconds since the latest event in a sorted ms list
  if (!list?.length) return 9;
  let lo = 0, hi = list.length - 1;
  if (list[0] > ms) return 9;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (list[m] <= ms) lo = m; else hi = m - 1; }
  return (ms - list[lo]) / 1000;
}

export class View {
  constructor(cv) {
    this.cv = cv; this.c = cv.getContext('2d');
    this.t = 0; this.orbs = []; this.parts = []; this.floats = [];
    this.free = null;
    this.inset = { l: 0, r: 0, t: 0, b: 0 };
    this.trauma = 0; this.flashA = 0; this.flashC = '#ffffff';
    this.prefs = { shake: 1, flash: 1, motion: 1 };
    this.targets = {}; this.rand = rng(99);
    this.actors = []; this.cheerT = 0; this.sadT = 0; this.beatN = 0; this.reveal = 0;
    this.scene = 'room'; this.fadeA = 0; this.pyroT = [];
    this.motes = Array.from({ length: 40 }, () => ({ x: this.rand() * W, y: this.rand() * H, s: this.rand() * 3 + 1, p: this.rand() * 6 }));
    this.quality = 1;
    this.resize();
  }
  resize() {
    const w = this.cv.clientWidth || innerWidth, h = this.cv.clientHeight || innerHeight;
    this.dpr = Math.min(this.maxDpr ?? 2, (window.devicePixelRatio || 1)) * this.quality;
    this.w = w; this.h = h;
    this.cv.width = Math.round(w * this.dpr); this.cv.height = Math.round(h * this.dpr);
    this.bg = null;
  }
  // Fit the room inside the area left free by the HUD.
  fit(tier = this.tier ?? 0) {
    const R = ROOMS[tier], [fx, fy, fw, fh] = R.front, I = this.inset;
    const aw = Math.max(100, this.w - I.l - I.r), ah = Math.max(100, this.h - I.t - I.b);
    const portrait = ah > aw * 1.05;
    // On tall screens crop the side walls so the band stays large.
    if (portrait) {
      // Frame the band rather than the whole building.
      const seats = this.scene === 'stage' ? STAGE_SEATS : TALL_SEATS[tier] ?? R.seats, used = seats.slice(0, Math.max(1, Math.min(seats.length, this.g?.s.crew.length ?? 1)));
      const xs = (this.scene === 'stage' ? used : seats).map(s => s[0]), lo = Math.min(...xs), hi = Math.max(...xs);
      const span = this.scene === 'stage' ? clamp(hi - lo + 300, 620, 900) : Math.max(tier === 1 ? 600 : 540, hi - lo + 250);
      const z = Math.min(aw / span, ah / (this.scene === 'stage' ? 760 : 640));
      const half = aw / z / 2, x = this.scene === 'stage' ? W / 2 : clamp((lo + hi) / 2, Math.min(W / 2, fx + half), Math.max(W / 2, fx + fw - half));
      const visH = ah / z, y = this.scene === 'stage' ? 560 : visH > fh - fy + 80 ? (fy + fh) / 2 + 20 : fh + 50 - visH / 2;
      return { z, cx: I.l + aw / 2, cy: I.t + ah / 2, x, y, tall: true };
    }
    const needW = this.scene === 'stage' ? 1500 : fw * 1.04, needH = (fh - fy) + 110;
    const z = Math.min(aw / needW, ah / needH);
    return { z, cx: I.l + aw / 2, cy: I.t + ah / 2, x: W / 2, y: this.scene === 'stage' ? 500 : (fy + fh) / 2 + 6 };
  }
  toScreen(x, y) { const f = this.frame; return [(x - f.x) * f.z + f.cx, (y - f.y) * f.z + f.cy]; }
  toWorld(x, y) { const f = this.frame; return [(x - f.cx) / f.z + f.x, (y - f.cy) / f.z + f.y]; }

  setGame(g) { this.g = g; this.orbs = []; this.parts = []; this.floats = []; this.actors = []; this.bgKey = ''; this.cheerT = this.sadT = 0; this.pyroT = []; }

  roomState() {
    const g = this.g, s = g.s;
    const certs = s.songs.filter(x => x.cert).map(x => x.cert).sort((a, b) => b - a);
    const total = Math.min(8, s.stats.gold);
    while (certs.length < total) certs.push(1);
    return { era: g.era, certs, awards: s.stats.awards, gear: new Set(s.tech.map(i => RESEARCH[i].id)), name: ACT_NAMES[s.act] };
  }
  bake() {
    const g = this.g, S = this.roomState(), tier = this.forceTier ?? g.s.tier;
    const scale = clamp(this.fit(tier).z * this.dpr * (this.free ? 1.6 : 1.15), 0.6, this.bakeMax ?? 2);
    const key = [this.scene, tier, S.era, S.certs.join(''), Math.min(8, S.awards), S.gear.size > 2, S.gear.has('acoustic'), S.name, this.stageCol, Math.round(scale * 4)].join('|');
    this.S = S; this.tier = tier;
    if (key === this.bgKey && this.bg) return;
    this.bgKey = key;
    if (this.scene === 'stage') {
      const m = 500, k = canvas((W + m * 2) * scale * 0.75, (H + m * 2) * scale * 0.75), c = k.getContext('2d');
      c.scale(scale * 0.75, scale * 0.75); c.translate(m, m);
      paintStage(c, this.stageTier ?? tier, S.name, this.stageCol?.[0], this.stageCol?.[1]);
      this.bg = k; this.bgBox = [-m, -m, W + m * 2, H + m * 2];
    } else {
      const k = canvas(W * scale, (H + 100) * scale), c = k.getContext('2d');
      c.scale(scale, scale); paintRoom(c, tier, S);
      this.bg = k; this.bgBox = [0, 0, W, H + 100];
    }
  }

  // ------------------------------------------------------------ seating
  seats() {
    const crew = this.g.s.crew, tier = this.tier ?? this.g.s.tier, base = this.scene === 'stage' ? (crew.length <= 2 ? DUO_SEATS[crew.length - 1] : STAGE_SEATS) : (this.tall && TALL_SEATS[tier]) || ROOMS[tier].seats;
    const order = crew.map((m, i) => i), out = [];
    // Drummers take the rear-most riser when there is one.
    const free = base.map((s, i) => i);
    if (base.length >= 4) {
      const d = order.find(i => ROLES[crew[i].role].inst === 'drums');
      if (d !== undefined) { out[d] = base[1]; free.splice(1, 1); }
      const v = order.find(i => ROLES[crew[i].role].inst === 'mic' && !out[i]);
      if (v !== undefined) { out[v] = base[0]; free.splice(free.indexOf(0), 1); }
    }
    for (const i of order) if (!out[i]) out[i] = base[free.shift() ?? 0];
    return out;
  }
  instFor(m, genre) {
    let inst = ROLES[m.role].inst;
    const gid = GENRES[genre]?.id;
    if (inst === 'guitar' && (gid === 'folk' || gid === 'country' || (ROLES[m.role].name === 'Songwriter' && !['rock', 'metal', 'punk'].includes(gid)))) inst = 'acoustic';
    if (this.g.s.crew.length === 1 && ['house', 'hiphop', 'synth'].includes(gid) && inst !== 'mic') inst = gid === 'synth' ? 'keys' : 'deck';
    return inst;
  }
  headOf(i) { const s = (this.seatCache ?? this.seats())[i] ?? [800, 800, 1]; return [s[0], s[1] - 250 * s[2]]; }

  // ------------------------------------------------------------ effects
  orb(i, k) {
    if (!T.feel.orbs || this.orbs.length > T.orbMax) { this.onOrb?.(k, true); return; }
    const [x, y] = this.headOf(i), r = this.rand;
    this.orbs.push({ x: x + r.range(-30, 30), y: y + 20, vx: r.range(-70, 70), vy: r.range(-190, -120), k, t: 0, sx: 0, sy: 0 });
  }
  burst(x, y, col, n = 14, sp = 300, kind = 'dot') {
    if (!this.prefs.motion) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) { const a = this.rand() * 6.283, v = sp * this.rand.range(0.3, 1); this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, t: 0, life: this.rand.range(0.4, 0.9), col, s: this.rand.range(4, 9), kind, rot: a }); }
  }
  confetti(level) {
    if (!T.feel.confetti) return;
    const n = Math.round(T.confetti[level] * (this.prefs.motion ? 1 : 0.2)), r = this.rand, cols = ['#ff5fa2', '#ffc928', '#35c6e8', '#7be07b', '#b48cff', '#ff7a2f'];
    for (let i = 0; i < n; i++) { const left = i % 2; this.parts.push({ screen: 1, x: left ? -10 : this.w + 10, y: this.h * r.range(0.5, 0.9), vx: (left ? 1 : -1) * r.range(200, 900) * this.w / 1400 + (left ? 150 : -150), vy: r.range(-1100, -400) * Math.max(0.6, this.h / 900), t: 0, life: r.range(1.8, 3.2), col: r.pick(cols), s: r.range(5, 10), kind: 'conf', rot: r() * 6, vr: r.range(-10, 10) }); }
  }
  float(x, y, str, col = '#fff', size = 34) { this.floats.push({ x, y, str, col, size, t: 0 }); }
  shake(a) { if (T.feel.shake) this.trauma = Math.min(1, this.trauma + a); }
  flash(col = '#ffffff', a = 0.35) { if (this.t - (this.lastFlash ?? -9) < 0.4) return; this.lastFlash = this.t; this.flashC = col; this.flashA = a; }
  cheer(sec = 2.5) { this.cheerT = sec; this.sadT = 0; }
  slump(sec = 2) { this.sadT = sec; }
  poke(i) { const a = this.actor(i); a.sq = 0.18; a.wave = 1.2; }
  actor(i) { return this.actors[i] ??= { sq: 0, v: 0, wave: 0, enter: 0 }; }
  pyro() { this.pyroT.push(this.t); }

  sparkPos(sp) {
    const [x, y] = this.headOf(sp.i), R = ROOMS[this.tier ?? 0];
    const u = sp.age / T.sparkLifeSec;
    let px = clamp(x + (sp.x - 0.5) * 420, R.back[0] + 60, R.back[0] + R.back[2] - 60), py = Math.max(R.back[1] + 70, y - 40 - sp.y * 130 - u * 60);
    if (this.frame && !this.free) { // keep sparks inside the visible play area
      const I = this.inset, m = 50, [x0, y0] = this.toWorld(Math.max(0, I.l) * 0.5 + m, I.t + m), [x1] = this.toWorld(this.w - Math.max(0, I.r) - m, 0);
      px = clamp(px, x0 + 20, Math.max(x0 + 20, x1 - 20)); py = Math.max(py, y0 + 20);
    }
    return [px + Math.sin(sp.age * 2.2 + sp.id) * 26, py];
  }
  sparkAt(sx, sy) {
    let best = null, bd = 1e9;
    for (const sp of this.g.sparks) {
      const [x, y] = this.toScreen(...this.sparkPos(sp)), rad = Math.max(34, 34 * this.frame.z) * T.sparkHitScale, d = Math.hypot(sx - x, sy - y);
      if (d < rad && d < bd) { bd = d; best = sp; }
    }
    return best;
  }
  memberAt(sx, sy) {
    const [x, y] = this.toWorld(sx, sy), seats = this.seatCache ?? [];
    let hit = -1, hy = -1;
    seats.forEach((s, i) => { if (s && Math.abs(x - s[0]) < 55 * s[2] && y < s[1] + 10 && y > s[1] - 240 * s[2] && s[1] > hy && !this.g.s.crew[i]?.away) { hit = i; hy = s[1]; } });
    return hit;
  }

  // ------------------------------------------------------------ frame
  update(dt, music) {
    this.t += dt;
    const g = this.g; if (!g) return;
    const j = g.s.job;
    const want = this.forceScene ?? (j && (j.kind === 'tour' || j.kind === 'gig') ? 'stage' : 'room');
    if (want !== this.scene) {
      this.fadeA = Math.min(1, this.fadeA + dt * 5);
      if (this.fadeA >= 1 || this.cut) { this.scene = want; this.bgKey = ''; this.orbs = []; }
    } else this.fadeA = Math.max(0, this.fadeA - dt * 3.5);
    if (j || this.forceStage != null || this.stageTier === undefined) this.stageTier = this.forceStage ?? (j?.kind === 'gig' ? Math.max(0, g.s.tier - (j.need ? 0 : 1)) : Math.min(3, g.s.tier + (j?.kind === 'tour' ? 1 : 0)));
    if (this.stageTier !== this.lastStageTier) { this.lastStageTier = this.stageTier; this.bgKey = ''; }

    // beat clock follows the audio when there is any
    if (music?.map) { this.beatN = music.pos / (60 / music.map.bpm); this.music = music; }
    else { this.beatN += dt * 1.9; this.music = null; }
    this.cheerT = Math.max(0, this.cheerT - dt); this.sadT = Math.max(0, this.sadT - dt);
    this.trauma = Math.max(0, this.trauma - T.shakeDecayPerSec * dt);
    this.flashA = Math.max(0, this.flashA - dt * 1.8);
    this.reveal = Math.max(0, this.reveal - dt / 1.6);
    for (const a of this.actors) if (a) { a.v += (-a.sq * 300 - a.v * 14) * dt; a.sq += a.v * dt; a.wave = Math.max(0, a.wave - dt); a.enter = Math.max(0, a.enter - dt * 2.5); }

    for (const o of this.orbs) {
      o.t += dt;
      if (o.t < T.orbRiseSec) { o.x += o.vx * dt; o.y += o.vy * dt; o.vx *= Math.exp(-3 * dt); o.vy *= Math.exp(-3 * dt); if (this.frame) [o.sx, o.sy] = this.toScreen(o.x, o.y); }
      else if (o.t >= T.orbRiseSec + T.orbFlySec && !o.done) { o.done = true; this.onOrb?.(o.k); }
    }
    this.orbs = this.orbs.filter(o => !o.done);
    for (const p of this.parts) {
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === 'conf') { p.vx *= Math.exp(-1.8 * dt); p.vy = p.vy * Math.exp(-1.8 * dt) + 420 * dt; p.rot += p.vr * dt; }
      else if (p.kind === 'note') { p.vx *= Math.exp(-1 * dt); p.vy *= Math.exp(-0.8 * dt); p.x += Math.sin(p.t * 4 + p.rot) * 30 * dt; }
      else { p.vx *= Math.exp(-4 * dt); p.vy = p.vy * Math.exp(-4 * dt) + 200 * dt; }
    }
    this.parts = this.parts.filter(p => p.t < p.life);
    for (const f of this.floats) f.t += dt;
    this.floats = this.floats.filter(f => f.t < 1.4);
    // ambient notes while music plays
    this.noteClock = (this.noteClock ?? 0) - dt;
    if (this.performing && this.noteClock <= 0 && this.prefs.motion && this.seatCache?.length) {
      this.noteClock = g.flowLeft > 0 ? 0.12 : 0.45;
      const i = Math.floor(this.rand() * this.seatCache.length), [x, y] = this.headOf(i);
      this.parts.push({ x: x + this.rand.range(-50, 50), y, vx: this.rand.range(-40, 40), vy: -110, t: 0, life: 1.8, col: this.rand.pick(['#ffe08a', '#ff9ac8', '#9ae8ff', '#ffffff']), s: this.rand.range(16, 26), kind: 'note', rot: this.rand() * 6 });
    }
  }

  draw() {
    const c = this.c, g = this.g;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (!g) { c.fillStyle = '#140c20'; c.fillRect(0, 0, this.w, this.h); return; }
    this.bake();
    const f = this.fit(this.tier), j = g.s.job, s = g.s;
    this.tall = !!f.tall;
    let cam = { x: f.x, y: f.y, z: f.z, cx: f.cx, cy: f.cy };
    if (this.free) cam = { x: this.free.x, y: this.free.y, z: f.z * this.free.z, cx: f.cx, cy: f.cy };
    else {
      // Slow push-in while recording, pull back out on a reveal.
      const tz = (j?.kind === 'rec' && !j.wait ? 1.04 : 1) * (g.flowLeft > 0 ? 1.03 : 1) * (1 + ease.out(this.reveal) * 0.25) * (this.zoom ?? 1);
      const k = 1 - Math.exp(-T.camEase * 0.5 * (this.dt || 0.016));
      this.zk = this.zk ? this.zk + (tz - this.zk) * (this.reveal > 0.95 ? 1 : k) : tz;
      if (!this.prefs.motion) this.zk = 1;
      cam.z *= this.zk;
      if (this.pan) { cam.x += this.pan.x; cam.y += this.pan.y; }
    }
    const sh = this.trauma * this.trauma * T.shakeMaxPx * this.prefs.shake;
    if (sh > 0.05) { cam.cx += (Math.sin(this.t * 61) + Math.sin(this.t * 37)) * 0.5 * sh; cam.cy += (Math.cos(this.t * 53) + Math.sin(this.t * 29)) * 0.5 * sh; }
    this.frame = cam;

    // backdrop
    const era = g.era, B = BACK[era];
    c.fillStyle = lg(c, 0, 0, 0, this.h, B[0], B[1]); c.fillRect(0, 0, this.w, this.h);
    if (this.scene === 'room') {
      const col = j?.kind === 'rec' ? GENRES[j.g].color : ERAS[era].color;
      c.fillStyle = rg(c, cam.cx, cam.cy, 10, Math.max(this.w, this.h) * 0.7, alpha(col, 0.35), alpha(col, 0)); c.fillRect(0, 0, this.w, this.h);
      // giant slow record behind the room
      c.save(); c.translate(cam.cx, cam.cy); c.rotate(this.t * 0.05 * this.prefs.motion);
      const R0 = Math.max(this.w, this.h) * 0.62; c.strokeStyle = 'rgba(255,255,255,0.035)'; c.lineWidth = 2;
      for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(0, 0, R0 * (0.45 + i * 0.07), 0, 6.283); c.stroke(); }
      c.fillStyle = 'rgba(255,255,255,0.03)'; for (let i = 0; i < 12; i++) { c.rotate(Math.PI / 6); c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R0 * 1.3, 0, 0.2); c.fill(); }
      c.restore();
    }

    c.save(); c.translate(cam.cx, cam.cy); c.scale(cam.z, cam.z); c.translate(-cam.x, -cam.y);
    if (this.scene === 'stage') { c.fillStyle = '#0a0710'; c.fillRect(-3000, 600, 7600, 3000); }
    c.drawImage(this.bg, ...this.bgBox);

    const ms = this.music ? this.music.pos * 1000 : 0, map = this.music?.map;
    const ph = this.beatN % 1, bar = Math.floor(this.beatN);
    const env = (list, per = 1, off = 0) => { if (map) return Math.exp(-lastHit(list, ms) * 9); const q = ((this.beatN + off) / per) % 1; return Math.exp(-q * per * 5); };
    const kick = env(map?.kick, 1), snare = env(map?.snare, 2, 1), leadH = env(map?.lead, 0.75), compH = env(map?.comp, 0.5), bassH = env(map?.bass, 0.5);
    const rec = j?.kind === 'rec', working = rec && !j.wait && j.stage < 3;
    const listening = !!this.music?.listen;
    this.performing = this.scene === 'stage' || (working && j.stage >= 1) || (listening && !j) || !!this.forcePlay;

    if (this.scene === 'stage') stageLights(c, this.stageTier, this.t, kick, this.stageCol?.[0], this.stageCol?.[1]);
    else animateRoom(c, this.tier, this.S, { t: this.t, on: this.performing || working, beat: kick, rec: working });

    if (g.flowLeft > 0) { c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = rg(c, 800, 700, 50, 800, alpha('#ffb02e', 0.25 + kick * 0.15), alpha('#ff5fa2', 0)); c.fillRect(0, 0, W, H); c.restore(); }

    // the band
    const seats = this.seatCache = this.seats();
    const genre = rec ? j.g : this.music?.g ?? s.songs[s.songs.length - 1]?.g ?? 0;
    const list = s.crew.map((m, i) => ({ m, i, seat: seats[i] })).filter(o => !o.m.away);
    const guest = this.guest ?? (rec && j.feat ? j.feat : null);
    if (guest && this.scene === 'room') list.push({ guest, i: 9, seat: this.tall ? TALL_GUEST[this.tier] : ROOMS[this.tier].spots.guest });
    list.sort((a, b) => a.seat[1] - b.seat[1]);
    for (const o of list) {
      const [x, y, sc] = o.seat;
      if (o.guest) {
        const L = lookOf(o.guest.look ?? o.guest.name * 131, era);
        glow(c, x, y - 110 * sc, 170 * sc, '#7ad7c1', 0.25);
        drawPerson(c, x, y, sc, L, { t: this.t, inst: 'mic', mode: this.cheerT > 0 ? 'cheer' : working || this.forcePlay ? 'play' : 'hold', play: 1, hit: leadH, sing: leadH * 0.9, beat: ph, bar, seed: 9, flip: x > 800 });
        this.tag(c, x, y - 275 * sc, ACT_NAMES[o.guest.name], '#7ad7c1', 'GUEST');
        continue;
      }
      const { m, i } = o, a = this.actor(i), L = this.look(m.look, era), inst = this.instFor(m, genre);
      let mode = 'idle', hit = compH, sing = 0;
      if (inst === 'drums') hit = Math.max(snare, kick * 0.6); else if (inst === 'bass') hit = bassH; else if (inst === 'mic' || inst === 'sax') hit = leadH;
      if (this.cheerT > 0) mode = inst === 'drums' && this.performing ? 'play' : 'cheer';
      else if (this.sadT > 0) mode = 'sad';
      else if (this.performing) { mode = 'play'; if (inst === 'mic') sing = 0.25 + leadH * 0.75; else if ((inst === 'guitar' || inst === 'acoustic') && (i === 0 || s.crew.length === 1)) sing = leadH * 0.6; }
      else if (rec && j.stage === 0) mode = j.wait ? 'idle' : 'write';
      else if (rec) mode = 'hold';
      else if (j?.kind === 'rest') mode = 'rest';
      else if (a.wave > 0) mode = 'wave';
      if (mode === 'hold' && inst === 'drums') mode = 'idle';
      const tired = m.en < T.tiredBelow;
      const drop = a.enter > 0 ? ease.out(a.enter) * 300 : 0;
      const bob = T.feel.beatBob && this.prefs.motion ? 1 : 0.2;
      drawPerson(c, x, y - drop, sc, L, { t: this.t, inst, mode, play: bob, hit: hit * bob, kick, beat: ph, bar, sing, seed: i * 1.37 + 0.5, color: GENRES[(m.look + i * 3) % GENRES.length].color,
        phones: rec && j.stage >= 1 && inst !== 'sax', squash: a.sq, slump: tired ? 1 : 0, mood: tired ? -0.5 : 0, kit: inst === 'drums' && mode !== 'play' && this.scene === 'stage', lookX: this.lookAt ? clamp((this.lookAt - x) / 400, -1, 1) : Math.sin(this.t * 0.4 + i) * 0.6 });
      if (this.hover === i || this.showTags) this.tag(c, x, y - (mode === 'write' || (mode === 'play' && inst === 'drums') ? 225 : 262) * sc, '', '#fff8ee', ROLES[m.role].name, m);
      if (tired && mode !== 'rest' && !this.clean) text(c, 'z z', x + 40 * sc, y - 250 * sc - (this.t * 20 % 20), 24, '#cfe0ff', { stroke: '#1c1030', sw: 5 });
    }
    if (this.scene === 'stage') {
      for (const t0 of this.pyroT) { const k = (this.t - t0) / 1.5; if (this.stageTier) [150, 420, 1180, 1450].forEach((x, i) => pyro(c, x, 700, k - (i % 3 ? 0.12 : 0))); }
      this.pyroT = this.pyroT.filter(t0 => this.t - t0 < 2);
      drawCrowd(c, this.stageTier, this.t, this.beatN, 0.5 + (this.cheerT > 0 ? 0.5 : 0.2), this.stageCol?.[0]);
    } else if (this.prefs.motion) {
      for (const m of this.motes) { const x = (m.x + this.t * 8 * m.s) % W, y = m.y + Math.sin(this.t * 0.5 + m.p) * 20; circ(c, x, y, m.s, `rgba(255,240,210,${0.12 + 0.1 * Math.sin(this.t + m.p)})`); }
    }

    // world particles
    for (const p of this.parts) if (!p.screen) {
      const u = p.t / p.life; c.globalAlpha = 1 - u * u;
      if (p.kind === 'note') note(c, p.x, p.y, p.s, p.col, p.rot > 3); else if (p.kind === 'star') star(c, p.x, p.y, p.s * 1.6 * (1 - u * 0.5), 4, 0.4, p.rot + p.t * 5, p.col); else circ(c, p.x, p.y, p.s * (1 - u), p.col);
    }
    c.globalAlpha = 1;
    // sparks
    for (const sp of g.sparks) {
      const [x, y] = this.sparkPos(sp), u = sp.age / T.sparkLifeSec, inK = ease.back(Math.min(1, sp.age / 0.3));
      const rad = Math.max(30, 24 / cam.z) * inK * (1 + Math.sin(this.t * 10) * 0.08);
      c.globalAlpha = u > 0.75 ? 0.45 + 0.55 * Math.abs(Math.sin(this.t * 14)) : 1;
      glow(c, x, y, rad * 3.2, '#ffc928', 0.7);
      star(c, x, y, rad * 1.5, 8, 0.5, this.t * 1.5, 'rgba(255,220,120,0.5)');
      circ(c, x, y, rad, lg(c, x, y - rad, x, y + rad, '#fff6c0', '#ffb02e'));
      note(c, x + rad * 0.05, y, rad * 1.05, '#7a3a00');
      c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.arc(x, y, rad + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, 1 - u)); c.stroke();
      c.globalAlpha = 1;
    }
    for (const fl of this.floats) {
      const u = fl.t / 1.4, k = ease.back(Math.min(1, fl.t / 0.25));
      c.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1;
      text(c, fl.str, fl.x, fl.y - ease.out(u) * 80, Math.max(fl.size, 15 / cam.z) * k, fl.col, { weight: 800, stroke: '#1c1030', sw: 7 });
      c.globalAlpha = 1;
    }
    c.restore();

    // vignette + grade
    c.fillStyle = rg(c, this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.45, Math.max(this.w, this.h) * 0.8, 'rgba(10,5,20,0)', 'rgba(10,5,20,0.55)'); c.fillRect(0, 0, this.w, this.h);

    // orbs fly in screen space to their counters
    for (const o of this.orbs) {
      const O = ORB[o.k], tg = this.targets[o.k] ?? [this.w / 2, 40];
      let x = o.sx, y = o.sy, r = clamp(15 * cam.z, 9, 20) * ease.back(Math.min(1, o.t / 0.2));
      if (o.t < T.orbRiseSec) [x, y] = this.toScreen(o.x, o.y);
      else { const u = (o.t - T.orbRiseSec) / T.orbFlySec, e = u * u * (1.6 - 0.6 * u), mx = (o.sx + tg[0]) / 2 + (o.k % 2 ? 80 : -80), my = Math.min(o.sy, tg[1]) - 60; x = (1 - e) ** 2 * o.sx + 2 * (1 - e) * e * mx + e * e * tg[0]; y = (1 - e) ** 2 * o.sy + 2 * (1 - e) * e * my + e * e * tg[1]; r *= 1 - u * 0.35; }
      glow(c, x, y, r * 2.4, O.col, 0.5);
      if (o.k === 3) { star(c, x, y, r * 1.35, 8, 0.72, o.t * 6, O.col); } else if (o.k === 1) { c.save(); c.translate(x, y); c.rotate(0.785); box(c, -r * 0.85, -r * 0.85, r * 1.7, r * 1.7, r * 0.3, O.col); c.restore(); } else circ(c, x, y, r, O.col);
      circ(c, x - r * 0.3, y - r * 0.35, r * 0.3, 'rgba(255,255,255,0.55)');
      drawIcon(c, O.icon, x, y, r * 1.15, dark(O.col, 0.6));
    }
    for (const p of this.parts) if (p.screen) { c.save(); c.globalAlpha = Math.min(1, (p.life - p.t) * 2); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, Math.cos(p.rot * 1.3)); c.fillStyle = p.col; c.fillRect(-p.s, -p.s / 2, p.s * 2, p.s); c.restore(); }
    const fa = this.flashA * this.prefs.flash;
    if (fa > 0.01) { c.fillStyle = alpha(this.flashC, fa); c.fillRect(0, 0, this.w, this.h); }
    if (this.fadeA > 0) { c.fillStyle = `rgba(14,8,22,${this.fadeA})`; c.fillRect(0, 0, this.w, this.h); }
  }
  look(id, era) { const k = id * 8 + era; this.looks ??= new Map(); let L = this.looks.get(k); if (!L) this.looks.set(k, L = lookOf(id, era)); return L; }
  tag(c, x, y, name, col, sub, m) {
    if (m) name = this.nameOf?.(m) ?? '';
    const k = clamp(0.9 / this.frame.z, 1, 1.8);
    c.save(); c.translate(x, y); c.scale(k, k);
    c.font = '700 20px Outfit, sans-serif'; const w = Math.max(c.measureText(name).width, 70) + 28;
    box(c, -w / 2, -44, w, 50, 12, 'rgba(20,12,32,0.88)'); poly(c, [-8, 5, 8, 5, 0, 14], 'rgba(20,12,32,0.88)');
    text(c, name, 0, -27, 20, col); text(c, sub.toUpperCase(), 0, -7, 13, alpha(col, 0.7), { weight: 700 });
    if (m) { box(c, -w / 2 + 10, 0, w - 20, 3, 1.5, 'rgba(255,255,255,0.15)'); box(c, -w / 2 + 10, 0, (w - 20) * m.en / 100, 3, 1.5, m.en < T.tiredBelow ? '#ff5a5f' : '#7be07b'); }
    c.restore();
  }
}
