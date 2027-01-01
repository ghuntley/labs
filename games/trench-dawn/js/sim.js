// The watch, simulated in fixed steps. No DOM, no rendering, no wall clock.
import { T } from './tuning.js';
import { rng, clamp, lerp, smooth } from './rng.js';
import { L, FACINGS, STUMPS, groundY, craterAt, routeTo, alongRoute, fieldHalf } from './layout.js';
import { planNight, rainAt } from './night.js';
import { CALLS, CLUES, observe, phrase } from './voice.js';
import { LINES, CAST, HOME } from './story.js';

export const EYE = { x: 0, y: L.stepY + 1.68, z: -1.0 };
const SIDE_OF = { pike: 'left', finch: 'right' };
const homeOf = n => HOME[n];
const norm = v => { const d = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / d, y: v.y / d, z: v.z / d }; };
function jitter(d, a, b) {
  // Offset a direction sideways and upward by small angles.
  const sx = -d.z, sz = d.x, sl = Math.hypot(sx, sz) || 1;
  return norm({ x: d.x + sx / sl * a, y: d.y + b, z: d.z + sz / sl * a });
}

export function clockAt(t) {
  const mins = Math.floor(clamp(t / T.nightSec) * (T.endHour - T.startHour) * 60 + 1e-6);
  const h = T.startHour + Math.floor(mins / 60), m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export class Watch {
  constructor({ seed = 1, kind, gasFirst, assist = false, calm = false, neighbours = true } = {}) {
    this.seed = seed >>> 0;
    this.plan = planNight(this.seed, { kind, gasFirst });
    this.r = rng(this.seed ^ 0x51ed270b);
    this.assist = assist;
    this.t = 0;
    this.events = [];
    this.queue = calm ? [] : this.plan.ev.slice();
    this.later = [];
    this.over = null;
    this.nextId = 1;

    this.p = {
      facing: 'front', up: !calm, stance: calm ? 0 : 1, turnT: 0, dropAt: -9,
      health: T.healthMax, mercy: 0, daze: 0, sliver: true,
      loaded: T.startLoaded, spare: T.startSpare, bolt: 0, reload: 0, misfire: false,
      flares: T.startFlares, flareCd: 0, dressings: T.startDressings,
      mask: false, maskT: 0, gassed: 0, cough: 0,
      expose: 0, sniper: 0, warned: false,
      act: null, buffer: null, refusedAt: -9, still: 0,
      aimYaw: 0, aimPitch: 0,
    };
    this.morale = T.moraleStart;
    this.trust = T.trustStart;
    this.low = 0;
    this.water = T.waterStart;
    this.soak = 0;
    this.rain = rainAt(this.plan, 0);
    this.breach = null;
    this.stores = { left: T.storesRounds, searched: 0 };
    this.officer = { hp: T.officerStart, alive: true, bleeding: false, press: 0, mask: false, talkCd: 0, told: 0, lucid: true, lucidT: 30, called: false, idleT: 40 };
    this.men = {
      pike: this.man('pike', 0.8), finch: this.man('finch', 1.15),
    };
    this.know = { word: false, patrol: false };
    this.gas = { level: 0, phase: 'none', t: 0, smell: 0, real: false, warnedBy: null, gonged: false, src: 0 };
    this.shells = [];
    this.flares = [];
    this.raiders = [];
    this.raids = [];
    this.bombs = [];
    this.phantoms = [];
    this.struggle = null;
    this.overrun = 0;
    this.voice = { state: 'none', c: this.plan.caller, t: 0, life: T.voiceLifeSec, callT: 0, listen: 0, heard: [], evidence: [], log: [], asked: {}, askCd: 0, glimpsed: 0, fate: null, x: 0, z: 0, comeT: 0, helped: false, seenShape: null, calls: 0 };
    this.route = routeTo(this.voice.c.spot);
    this.voice.x = this.route.man.x; this.voice.z = this.route.man.z;
    this.out = null; // { s, dir, drag, phase, ... }
    this.rescued = null;
    this.stats = { shots: 0, hits: 0, wasted: 0, repelled: 0, flaresUsed: 0, steadied: 0, pumped: 0, dressed: 0, aided: 0, covered: 0, warnedLine: 0, gasTaken: 0, minMorale: 100, breaches: 0, phantomsShot: 0, closeCalls: 0, wet: 0, wentOut: false };
    this.flags = {};
    this.line = { left: null, right: null, aidCd: 0, wordCd: 0, coverCd: 0, outbox: [] };
    this.neighbours = neighbours;
    this.ambientT = 20;
    this.phantomT = 15;
    this.dawn = 0;
  }

  man(id, grit) {
    return { id, side: SIDE_OF[id], grit, state: 'ok', nerve: 70, steadyCd: 0, steadied: 0, fireT: 4, mask: false, maskT: 0, boltT: 0, shakeT: 0, hurt: false, talkT: 25 + (id === 'pike' ? 0 : 17) };
  }

  // ---------- output ----------
  emit(type, o = {}) {
    this.events.push({ type, t: this.t, ...o });
    if (type === 'voiceEnd') { this.flags.griefUntil = this.t + (o.fate === 'saved' ? 12 : 30); this.flags.voiceClock = clockAt(this.t); }
    if (type === 'officerDied') this.flags.officerClock = clockAt(this.t);
  }
  say(who, text, o = {}) {
    if ((who === 'pike' || who === 'finch') && !this.present(who)) {
      const alt = who === 'pike' ? 'finch' : 'pike';
      if (o.only || !this.present(alt)) return;
      who = alt;
    }
    if (who === 'officer' && !this.officer.alive) return;
    this.emit('say', { who, text, ...o });
  }
  sayOne(list, o) { const [w, t] = this.r.pick(list); this.say(w, t, o); }
  note(text, o = {}) { this.emit('note', { text, ...o }); }
  cue(sound, o = {}) { this.emit('cue', { sound, ...o }); }
  after(sec, fn) { this.later.push({ t: this.t + sec, fn }); }
  present(id) { const m = this.men[id]; return m.state !== 'gone' && m.state !== 'down'; }
  able(id) { const m = this.men[id]; return m.state === 'ok' || m.state === 'shaken'; }
  get clock() { return clockAt(this.t); }
  get frac() { return clamp(this.t / T.nightSec); }
  get fear() { return clamp(1 - this.morale / 70) * 0.85 + (this.p.health < T.windedBelow ? 0.15 : 0) + (this.p.daze > 0 ? 0.2 : 0); }
  get ammo() { return this.p.loaded + this.p.spare; }

  addMorale(d, why) {
    if (this.over) return;
    const notable = Math.abs(d) >= 3;
    if (d < 0 && this.assist) d *= 0.65;
    // Heart is harder to raise the more of it there is.
    if (d > 0) d *= clamp(1.25 - this.morale / 100, 0.3, 1.1);
    this.morale = clamp(this.morale + d, 0, 100);
    if (why && notable) this.emit('morale', { d, why });
  }
  deed(n = 1) { this.trust = clamp(this.trust + T.trustPerDeed * n, 0, 1.2); }

  hurt(d, why, dir = 0) {
    const p = this.p;
    if (this.over || d <= 0) return;
    if (T.feel.mercy && p.mercy > 0 && why !== 'gas') return;
    if (this.assist) d *= 0.6;
    if (T.feel.lastSliver && why !== 'gas') {
      if (p.health < T.lastSliverBelow) d *= T.lastSliverScale;
      // One blow never fells a man who was still firmly on his feet.
      if (p.health - d <= 0 && p.health > 30 && p.sliver) { d = p.health - 6; p.sliver = false; }
    }
    p.health = Math.max(0, p.health - d);
    if (why !== 'gas') { p.mercy = T.mercySec; this.emit('hurt', { d, why, dir }); this.addMorale(-d * 0.15); }
    if (p.health <= 0) this.finish(false, why);
  }

  // ---------- commands ----------
  cmd(name, arg) {
    if (this.over) return false;
    const p = this.p;
    switch (name) {
      case 'face': return this.face(arg);
      case 'turn': {
        if (this.out) return false;
        const i = FACINGS.indexOf(p.facing);
        return this.face(FACINGS[(i + (arg > 0 ? 1 : 3)) % 4]);
      }
      case 'up': return this.setUp(true);
      case 'down': return this.setUp(false);
      case 'toggleUp': return this.setUp(!p.up);
      case 'fire': return this.fire(arg);
      case 'reload': return this.reload();
      case 'flare': return this.fireFlare(arg);
      case 'mask': return this.setMask(!p.mask);
      case 'act': return this.startAct(arg);
      case 'release': return this.releaseAct(arg);
      case 'move': if (this.out) this.out.move = clamp(arg, -1, 1); return true;
      case 'aim': p.aimYaw = arg.yaw; p.aimPitch = arg.pitch; return true;
    }
    return false;
  }

  refuse(why) {
    if (this.t - this.p.refusedAt > T.refusalGapSec) { this.p.refusedAt = this.t; this.emit('refuse', { why }); }
    return false;
  }

  face(f) {
    const p = this.p;
    if (this.out || !FACINGS.includes(f)) return false;
    // Turning to the front means stepping up to look over it.
    if (f === 'front' && !this.struggle) return p.up ? false : this.setUp(true);
    if (f === p.facing) return false;
    this.cancelAct();
    if (p.up) this.setUp(false);
    p.facing = f; p.turnT = T.turnSec * (1 + this.water * 0.5); p.still = 0;
    this.emit('turn', { f });
    return true;
  }

  setUp(up) {
    const p = this.p;
    if (this.out) return false;
    if (up === p.up) return false;
    if (up) {
      if (this.struggle && this.struggle.side !== 'front') return this.refuse('He’s in the trench beside you');
      this.cancelAct();
      if (p.facing !== 'front') { p.facing = 'front'; p.turnT = T.turnSec; this.emit('turn', { f: 'front' }); }
    } else { p.dropAt = this.t; if (p.act?.id === 'listen') this.cancelAct(); }
    p.up = up; p.still = 0;
    this.emit(up ? 'up' : 'down');
    return true;
  }

  // ---------- rifle ----------
  spread() {
    const p = this.p;
    return T.spreadBaseRad + T.spreadFearRad * this.fear + (p.mask ? T.spreadMaskRad : 0) + T.spreadRainRad * this.rain;
  }
  targets() {
    const list = [];
    for (const e of this.raiders) if (e.alive && e.state !== 'in') list.push({ kind: 'raider', ref: e, x: e.x, y: groundY(e.x, e.z) + (e.state === 'rush' || e.state === 'climb' ? 1.0 : e.state === 'crawl' ? 0.45 : 0.4), z: e.z });
    for (const f of this.phantoms) list.push({ kind: 'phantom', ref: f, x: f.x, y: groundY(f.x, f.z) + 1.0, z: f.z });
    const v = this.voice;
    if ((v.state === 'calling' || v.state === 'coming') ) list.push({ kind: 'voice', ref: v, x: v.x, y: groundY(v.x, v.z) + 0.5, z: v.z });
    return list;
  }
  static dirTo(x, y, z, from = EYE) {
    const dx = x - from.x, dy = y - from.y, dz = z - from.z, d = Math.hypot(dx, dy, dz);
    return { x: dx / d, y: dy / d, z: dz / d, d };
  }
  static dirFrom(yaw, pitch) { // yaw 0 → -z, positive yaw → toward -x (three.js convention)
    return { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
  }

  fire(arg = {}) {
    const p = this.p;
    if (this.struggle && (this.struggle.side === p.facing)) return this.strike();
    if (this.out) return this.refuse('You left the rifle at the parapet');
    if (!p.up) {
      if (p.facing === 'front' || arg.mount) { this.setUp(true); }
      return this.refuse(p.up ? null : 'Stand to before you fire');
    }
    if (p.reload > 0) {
      if (p.loaded > 0) { p.reload = 0; } else return this.refuse('Still loading');
    }
    if (p.stance < 0.7 || p.bolt > 0) {
      if (T.feel.inputBuffer && (p.bolt <= T.inputBufferSec || p.stance < 0.7)) p.buffer = { name: 'fire', arg, t: T.inputBufferSec + (p.stance < 0.7 ? T.mountSec : 0) };
      return false;
    }
    if (p.misfire) { p.misfire = false; p.bolt = T.misfireClearSec; this.emit('bolt'); return true; }
    if (p.loaded <= 0) {
      this.emit('dry');
      if (p.spare > 0) this.reload(); else this.refuse('No rounds left');
      return false;
    }
    p.loaded--;
    p.bolt = T.boltSec + T.boltShakySec * this.fear;
    if (this.soak > 0.05 && this.r.chance(this.soak * T.soakMisfireMax)) {
      p.misfire = true; p.bolt = 0.25; this.stats.wet++;
      this.emit('misfire');
      return true;
    }
    this.stats.shots++;
    let dir = arg.dir ?? Watch.dirFrom(arg.yaw ?? p.aimYaw, arg.pitch ?? p.aimPitch);

    // Covering fire for a neighbour: a shot sent wide toward their flank.
    const flank = dir.x < -0.62 ? 'left' : dir.x > 0.62 ? 'right' : null;

    const list = this.targets().map(t => {
      const d = Watch.dirTo(t.x, t.y, t.z);
      const cos = clamp(d.x * dir.x + d.y * dir.y + d.z * dir.z, -1, 1);
      return { ...t, d, ang: Math.acos(cos) };
    }).sort((a, b) => a.ang - b.ang);

    if (arg.assist && T.feel.aimAssist) {
      const t = list.find(t => t.kind === 'raider' && t.ang < T.assistConeRad && this.visibility(t.ref) > 0.15);
      if (t) { dir = norm({ x: lerp(dir.x, t.d.x, T.assistPull), y: lerp(dir.y, t.d.y, T.assistPull), z: lerp(dir.z, t.d.z, T.assistPull) }); }
    }
    const s = this.spread() * (arg.steady ? 0.5 : 1);
    const a = this.r() * Math.PI * 2, m = s * Math.sqrt(this.r());
    dir = jitter(dir, Math.cos(a) * m, Math.sin(a) * m);

    let hit = null, best = 1e9;
    for (const t of list) {
      const cos = clamp(t.d.x * dir.x + t.d.y * dir.y + t.d.z * dir.z, -1, 1);
      const along = t.d.d * cos;
      // Vertical tolerance is a little larger than horizontal: men are tall.
      const px = EYE.x + dir.x * along - t.x, py = EYE.y + dir.y * along - t.y, pz = EYE.z + dir.z * along - t.z;
      const miss = Math.hypot(px, py * 0.7, pz);
      t.miss = cos > 0 ? miss : 1e9;
      const rad = (T.hitRadiusM + T.hitRadiusPerM * t.d.d) * (t.kind === 'voice' ? 1.8 : 1);
      if (t.miss < rad && t.miss / rad < best) { best = t.miss / rad; hit = t; }
    }
    // Where the round lands if it hits nothing.
    let end = null;
    for (let d = 4; d < 140; d += 1.5) {
      const x = EYE.x + dir.x * d, y = EYE.y + dir.y * d, z = EYE.z + dir.z * d;
      if (y < groundY(x, z)) { end = { x, y: groundY(x, z), z }; break; }
    }
    end ??= { x: EYE.x + dir.x * 140, y: EYE.y + dir.y * 140, z: EYE.z + dir.z * 140 };
    if (hit) end = { x: hit.x, y: hit.y, z: hit.z };
    this.emit('shot', { who: 'you', end, hit: hit?.kind ?? null });
    this.line.outbox.push({ k: 'shot' });
    p.expose += T.exposeShotSec;
    p.still = 0;

    let useful = false;
    if (hit?.kind === 'raider') { this.dropRaider(hit.ref, 'you'); this.stats.hits++; useful = true; }
    else if (hit?.kind === 'phantom') { this.phantoms = this.phantoms.filter(f => f !== hit.ref); this.stats.phantomsShot++; this.after(1.2, () => this.note('Only a stump. Only the dark moving.')); this.addMorale(-2); }
    else if (hit?.kind === 'voice') { this.shootVoice(); useful = true; }
    for (const t of list) if (t.kind === 'raider' && t !== hit && t.ref.alive && t.miss < T.nearMissM) { this.suppress(t.ref, T.resolveNear); useful = true; }
    if (!useful && flank && this.line[flank]?.pressed) { this.coverFlank(flank); useful = true; }
    if (!useful) { this.stats.wasted++; if (this.stats.wasted === 2 || this.ammo === 3) this.after(1, () => this.say('finch', this.ammo <= 3 ? 'Go easy! That’s nearly all we have.' : 'Don’t waste rounds on shadows, lad.')); }
    if (this.voice.state === 'calling') this.voice.listen = 0;
    return true;
  }

  reload() {
    const p = this.p;
    if (this.out) return false;
    if (p.reload > 0) return false;
    if (p.loaded >= T.magSize) return this.refuse('The magazine is full');
    if (p.spare <= 0) return this.refuse('No spare rounds');
    p.reload = T.reloadSec * (p.mask ? 1.2 : 1) * (0.5 + 0.5 * Math.min(1, (T.magSize - p.loaded) / 3 + 0.4));
    p.reloadMax = p.reload;
    this.emit('reload', { dur: p.reload });
    return true;
  }

  fireFlare(arg = {}) {
    const p = this.p;
    if (this.out) return this.refuse('Not out here');
    if (p.flareCd > 0) return false;
    if (p.flares <= 0) return this.refuse('No flares left');
    p.flares--; p.flareCd = T.flareCooldownSec; this.stats.flaresUsed++;
    let x = clamp(arg.x ?? (-Math.sin(p.aimYaw) * 35), -25, 25);
    if (arg.dir) x = clamp(arg.dir.x / Math.max(0.2, -arg.dir.z) * 32, -25, 25);
    this.addFlare(x, -32, 'you');
    return true;
  }
  addFlare(x, z, by, o = {}) {
    const f = { id: this.nextId++, x, z, y0: groundY(x, z), t: 0, by, burn: o.burn ?? T.flareBurnSec, power: o.power ?? 1, drift: this.plan.wind * 0.6 };
    this.flares.push(f);
    this.emit('flare', { x, z, by, id: f.id });
    if (by === 'you') this.line.outbox.push({ k: 'flare', x });
    return f;
  }
  flareLevel(f) {
    if (f.t < T.flareRiseSec) return 0.15 * (f.t / T.flareRiseSec);
    const a = f.t - T.flareRiseSec;
    return f.power * Math.min(1, a / 0.15) * clamp((f.burn - a) / 2.5);
  }
  flareY(f) {
    if (f.t < T.flareRiseSec) { const k = f.t / T.flareRiseSec; return f.y0 + 26 * (1 - (1 - k) * (1 - k)); }
    return f.y0 + 26 - (f.t - T.flareRiseSec) * 1.3;
  }
  lightAt(x, z) {
    let l = this.dawn * 0.9;
    for (const f of this.flares) {
      const d = Math.hypot(f.x - x, f.z - z);
      l = Math.max(l, this.flareLevel(f) * clamp(1.25 - d / T.flareRadiusM));
    }
    return clamp(l);
  }
  // 0..1, how plainly a figure in the field can be seen from the parapet.
  visibility(e) {
    const d = Math.hypot(e.x - EYE.x, e.z - EYE.z);
    const moving = e.state === 'rush' || e.state === 'climb' || e.state === 'back';
    let reach = T.sightDarkM - T.sightRainLossM * this.rain + (moving ? T.sightMoveBonusM : e.state === 'crawl' ? 3 : -4);
    if (this.p.mask) reach *= 0.75;
    const dark = clamp(1 - (d - reach * 0.5) / (reach * 0.7));
    const lit = this.lightAt(e.x, e.z) * clamp(1.3 - d / T.sightLitM) * (e.state === 'hide' ? 0.55 : 1);
    return clamp(Math.max(dark, lit * 1.3) * (1 - this.gas.level * 0.5));
  }

  // ---------- mask ----------
  setMask(on) {
    const p = this.p;
    if (p.mask === on || p.maskT > 0) return false;
    p.mask = on; p.maskT = on ? T.maskOnSec : T.maskOffSec;
    this.emit('mask', { on });
    return true;
  }

  // ---------- contextual actions ----------
  actions() {
    const p = this.p, A = [];
    if (this.over) return A;
    const add = (id, label, o = {}) => A.push({ id, label, hold: o.hold ?? 0, ok: o.ok ?? true, why: o.why ?? '', pri: o.pri ?? 5, kind: o.kind ?? 'do' });
    if (this.struggle) {
      if (this.struggle.side === p.facing) add('strike', this.struggle.kind === 'bomb' ? 'Throw it back!' : 'Fight him off', { pri: 0, kind: 'urgent' });
      return A;
    }
    if (this.out) {
      const o = this.out;
      if (o.phase === 'reach') add('reach', this.voice.c.kind === 'none' ? 'Search the crater' : 'Take hold of him', { hold: T.reachSec, pri: 0 });
      return A;
    }
    const v = this.voice;
    if (p.facing === 'front') {
      if (v.state === 'calling') {
        const q = this.nextQuestion();
        if (q) add('ask', { who: 'Call: “Who’s there?”', word: 'Call: “Password?”', home: `Call: “Where are you from?”` }[q], { ok: v.askCd <= 0, why: 'Wait for an answer', pri: 1, kind: 'voice' });
        if (v.calls >= 1 || v.evidence.length) {
          add('goout', 'Go out to him', { hold: 1.0, pri: 3, kind: 'voice', ok: !this.raidActive(), why: 'Not with them coming in' });
          if (!v.calledIn && v.evidence.length >= 1) add('comein', 'Call him in to you', { pri: 2, kind: 'voice', ok: v.askCd <= 0, why: 'Wait for an answer' });
        }
      } else if (v.state === 'coming') {
        add('goout', 'Go out and meet him', { hold: 1.0, pri: 3, kind: 'voice', ok: !this.raidActive(), why: 'Not with them coming in' });
      }
      for (const s of ['left', 'right']) if (this.line[s]?.pressed && p.up)
        add('cover:' + s, `Covering fire for ${this.line[s].name}`, { pri: 4, kind: 'line', ok: this.ammo > 0 && this.line.coverCd <= 0, why: this.ammo > 0 ? 'They have just had your help' : 'No rounds left' });
      if (p.health < 50 && p.dressings > 0 && !p.up) add('self', 'Dress your own wound', { hold: T.dressSec, pri: 2 });
      return A.sort((a, b) => a.pri - b.pri).slice(0, 4);
    }
    if (p.facing === 'dugout') {
      const o = this.officer;
      if (o.alive) {
        if (this.gasThreat() && !o.mask) add('fit:officer', 'Fit his respirator', { hold: T.fitMaskSec, pri: 0, kind: 'urgent' });
        if (o.bleeding) {
          add('dress', `Field dressing (${p.dressings})`, { hold: T.dressSec, pri: 1, ok: p.dressings > 0, why: 'No dressings left', kind: 'urgent' });
          if (o.press <= 0) add('press', 'Press on the wound', { hold: T.pressSec, pri: 2 });
        } else if (o.hp < 45 && p.dressings > 0) add('dress', `Field dressing (${p.dressings})`, { hold: T.dressSec, pri: 3 });
        add('talk', o.lucid ? 'Speak with him' : 'Try to rouse him', { hold: T.listenSec, pri: o.called || !this.know.patrol && o.talkCd <= 0 ? 1.5 : 4, ok: o.talkCd <= 0, why: 'Let him rest a moment' });
      }
      if (this.rescued && !this.rescued.tended && this.rescued.kind !== 'lure') add('tend', `See to ${this.rescued.name}`, { hold: 2, pri: 3 });
      if (p.health < 60 && p.dressings > 0) add('self', 'Dress your own wound', { hold: T.dressSec, pri: 3.5 });
      return A.sort((a, b) => a.pri - b.pri).slice(0, 4);
    }
    // The two arms of the trench.
    const side = p.facing, m = side === 'left' ? this.men.pike : this.men.finch, nm = CAST[m.id].short;
    if (this.breach?.side === side) add('fix', 'Block the breach', { hold: T.breachFixSec, pri: 1, kind: 'urgent' });
    if (this.present(m.id)) {
      if (this.gasThreat() && !m.mask && m.state !== 'ok') add('fit:' + m.id, `Get ${nm}’s mask on`, { hold: T.fitMaskSec, pri: 0, kind: 'urgent' });
      if (m.state === 'bolting') add('steady', `Stop ${nm}!`, { hold: 1.2, pri: 0, kind: 'urgent' });
      else if (m.state === 'panic') add('steady', `Calm ${nm}`, { hold: T.steadySec, pri: 0.5, kind: 'urgent' });
      else add('steady', m.state === 'shaken' ? `Steady ${nm}` : `Talk with ${nm}`, { hold: T.steadySec * (m.state === 'shaken' ? 1 : 0.7), pri: m.state === 'shaken' ? 1.5 : 6, ok: m.steadyCd <= 0, why: `${nm} needs a moment` });
    }
    if (side === 'left') add('pump', 'Work the pump', { hold: Infinity, pri: this.water > 0.55 ? 1.2 : 3 });
    else {
      if (this.gasThreat() && !this.gas.gonged) add('gong', 'Sound the gas gong', { pri: 0.8, kind: 'urgent' });
      if (this.stores.left > 0) add('search', 'Search stores for rounds', { hold: T.storesSearchSec, pri: this.ammo <= 5 ? 1.4 : 4 });
    }
    const n = this.line[side];
    if (n && n.here) {
      if (v.state === 'calling' && !v.helped && !n.asked) add('seek', `Ask ${n.name} what they hear`, { pri: 2.5, kind: 'line' });
      else if (n.seeking) add('answer', `Listen out for ${n.name}`, { hold: 2.5, pri: 1.6, kind: 'line' });
      if (n.need && this.line.aidCd <= 0) {
        if (n.need === 'dressing' && p.dressings > 0) add('aid:dressing', `Send ${n.name} a dressing`, { hold: 0.8, pri: 3.2, kind: 'line' });
        else if (p.spare + p.loaded >= T.aidRounds + 2) add('aid:rounds', `Send ${n.name} ${T.aidRounds} rounds`, { hold: 0.8, pri: 3.2, kind: 'line' });
      }
      // A living neighbour can always be spared a few rounds.
      if (!n.need && n.live && this.line.aidCd <= 0 && this.ammo >= T.aidRounds + 4) add('aid:rounds', `Send ${n.name} ${T.aidRounds} rounds`, { hold: 0.8, pri: 5, kind: 'line' });
      if (!A.some(a => a.id === 'seek' || a.id === 'answer') && this.line.wordCd <= 0 && (this.t > 20 || n.live))
        add('word', `Pass word to ${n.name}`, { pri: 7, kind: 'line' });
    }
    return A.sort((a, b) => a.pri - b.pri).slice(0, 4);
  }

  startAct(id) {
    const p = this.p;
    const list = this.actions();
    const a = id ? list.find(a => a.id === id) : list.find(a => a.ok);
    if (!a) return id ? false : this.refuse(null);
    if (!a.ok) return this.refuse(a.why);
    if (a.id === 'strike') return this.strike();
    if (p.act?.id === a.id) return true;
    this.cancelAct();
    if (!a.hold) { this.complete(a.id); return true; }
    p.act = { id: a.id, t: 0, dur: a.hold, label: a.label, stroke: 0 };
    if (p.reload > 0) p.reload = 0;
    this.emit('actStart', { id: a.id, dur: a.dur });
    return true;
  }
  releaseAct(id) { if (this.p.act && (!id || this.p.act.id === id)) this.cancelAct(); return true; }
  cancelAct() { if (this.p.act) { this.emit('actStop', { id: this.p.act.id }); this.p.act = null; } }

  stepAct(dt) {
    const p = this.p, a = p.act;
    if (!a) return;
    if (!this.actions().some(x => x.id === a.id && x.ok)) { this.cancelAct(); return; }
    const rate = (p.mask ? T.maskWorkScale : 1) * (this.water > T.waterDeep ? 0.85 : 1);
    a.t += dt * rate;
    if (a.id === 'pump') {
      const before = this.water;
      this.water = Math.max(0.08, this.water - T.pumpPerSec * dt * rate);
      this.stats.pumped += before - this.water;
      a.stroke -= dt;
      if (a.stroke <= 0) { a.stroke += T.pumpStrokeSec; this.emit('stroke'); }
      return;
    }
    if (a.t >= a.dur) { p.act = null; this.emit('actDone', { id: a.id }); this.complete(a.id); }
  }

  complete(id) {
    const p = this.p, o = this.officer, side = p.facing;
    const m = side === 'left' ? this.men.pike : this.men.finch;
    const [k, arg] = id.split(':');
    switch (k) {
      case 'ask': return this.challenge();
      case 'comein': return this.callIn();
      case 'goout': return this.goOut();
      case 'reach': return this.reachCaller();
      case 'cover': {
        if (p.loaded <= 0) { p.spare--; } else { p.loaded--; p.bolt = T.boltSec; }
        this.stats.shots++;
        const sx = arg === 'left' ? -1 : 1;
        this.emit('shot', { who: 'you', end: { x: sx * 45, y: 1, z: -25 }, hit: null });
        p.expose += T.exposeShotSec * 0.6;
        return this.coverFlank(arg);
      }
      case 'self':
        p.dressings--; p.health = Math.min(100, p.health + T.selfDressGain); this.emit('dressed', { who: 'you' });
        return this.note('You bind your own wound tight.');
      case 'fit':
        if (arg === 'officer') { o.mask = true; this.emit('fitted', { who: 'officer' }); this.deed(0.5); return this.say('you', 'Hold still, sir. There.'); }
        this.men[arg].mask = true; this.emit('fitted', { who: arg }); this.deed(0.5); this.addMorale(2);
        return;
      case 'dress':
        p.dressings--; o.bleeding = false; o.press = 0; o.hp = Math.min(100, o.hp + T.dressGain); this.stats.dressed++;
        this.emit('dressed', { who: 'officer' }); this.addMorale(3, 'The officer is patched up'); this.deed(0.5);
        return this.say('officer', this.r.pick(['Good lad. Tight as you can.', 'Thank you, Ward. Thank you.', 'That’s better. I can breathe.']));
      case 'press':
        o.presses = (o.presses ?? 0) + 1;
        o.press = T.pressHoldSec * Math.max(0.35, 1 - (o.presses - 1) * 0.22); this.emit('pressed');
        return this.note('The bleeding slows under your hands. It will not hold for long.');
      case 'talk': return this.talk();
      case 'tend':
        this.rescued.tended = true; this.addMorale(4, 'He is out of the rain');
        return this.say('rescued', this.rescued.kind === 'own' ? 'I thought nobody heard me. I thought I’d die in that hole.' : 'Danke… thank you. Listen — more come. Before light. Many.');
      case 'fix':
        this.breach = null; this.stats.breaches++; this.deed(0.5); this.addMorale(2); this.emit('fixed', { side });
        return this.note('Sandbags rammed into the gap. The inflow stops.');
      case 'steady': return this.steady(m);
      case 'gong': return this.gong();
      case 'search': {
        const n = Math.min(this.stores.left, 3);
        const wet = this.water > T.waterStores || this.soak > 0.3;
        const got = Math.max(1, n - (wet ? 1 : 0));
        this.stores.left -= n; this.stores.searched++;
        p.spare += got; this.emit('ammo', { n: got });
        const what = got > 1 ? `${got} rounds` : 'One round';
        return this.note(wet ? `${what} worth keeping from a soaked bandolier.` : `${what} at the bottom of an ammunition tin.`);
      }
      case 'seek': {
        const n = this.line[side]; n.asked = true; this.voice.seekT = this.t;
        this.line.outbox.push({ k: 'seek', side });
        this.emit('signal', { side, k: 'seek' });
        return this.say('you', `${n.name}! Do you hear him too?`);
      }
      case 'answer': {
        const n = this.line[side]; n.seeking = false;
        this.line.outbox.push({ k: 'heard', side }); this.stats.aided++;
        this.emit('signal', { side, k: 'heard' }); this.addMorale(2);
        return this.note(`You pass along what you could hear.`);
      }
      case 'aid': {
        if (arg === 'dressing') p.dressings--;
        else { let n = T.aidRounds; const s = Math.min(n, p.spare); p.spare -= s; p.loaded -= n - s; }
        this.line.aidCd = T.aidGapSec; this.line[side].need = null; this.stats.aided++;
        this.line.outbox.push({ k: arg === 'dressing' ? 'giveDressing' : 'giveRounds', side });
        this.emit('signal', { side, k: 'aid' }); this.addMorale(3, 'Help sent along the line'); this.deed(0.5);
        return;
      }
      case 'word':
        this.line.wordCd = T.wordGapSec;
        this.line.outbox.push({ k: 'word', side });
        this.emit('signal', { side, k: 'word' }); this.addMorale(1.5);
        return this.say('you', this.r.pick([`Hold on, ${this.line[side].name}! Not long now!`, `${this.line[side].name}! We’re still here!`, 'Stick it out! Dawn’s coming!']));
    }
  }

  // ---------- officer ----------
  talk() {
    const o = this.officer, c = this.voice.c;
    o.called = false; o.talkCd = T.talkCooldownSec;
    if (!o.lucid) {
      o.talkCd = 10;
      if (this.r.chance(0.5)) { o.lucid = true; o.lucidT = 20; }
      else { this.say('officer', this.r.pick(LINES.officerWeak)); return; }
    }
    this.emit('talk');
    const tell = (lines) => lines.forEach((l, i) => i ? this.after(i * 3.6, () => this.say(l[0], l[1], { story: true })) : this.say(l[0], l[1], { story: true }));
    if (!this.know.word) {
      this.know.word = true; o.talkCd = 12;
      tell([['officer', `The company fell back at midnight. We hold this sap till first light.`], ['officer', `Tonight’s password is “${c.word}”. Remember it. I may not.`]]);
      this.emit('learn', { what: 'word' });
    } else if (!this.know.patrol) {
      this.know.patrol = true;
      tell([['officer', `${c.patrol[0]} and ${c.patrol[1]} went out wiring at eleven. Neither came back.`], ['officer', c.kind === 'lure' || this.r.chance(0.5) ? `${c.man}’s a ${homeOf(c.man)} man. And Ward… they’ve been known to call out in English.` : `${c.man} talked of nothing but ${homeOf(c.man)}. If he’s lying out there…`]]);
      this.emit('learn', { what: 'patrol' });
    } else if (this.voice.state === 'calling' && !this.flags.advice) {
      this.flags.advice = true;
      // His judgement is experienced, not infallible.
      const guess = this.r.chance(0.7) ? c.kind : this.r.pick(['own', 'foe', 'lure', 'none']);
      this.say('officer', { own: 'That could be one of ours. I won’t order you out. I won’t forbid it.', foe: 'Listen to the vowels, Ward. I don’t think that boy is English. He’s still a boy.', lure: 'They called like that at Loos. We lost three men going out. Be sure.', none: 'I hear nothing, lad. Only the wire. You’re worn out.' }[guess], { story: true });
      this.voice.log.push({ note: `Lt. Hale thinks: ${{ own: 'one of ours', foe: 'one of theirs, hurt', lure: 'a trap', none: 'only the wind' }[guess]}.`, ch: 'advice' });
    } else {
      const extra = !this.flags.pistol && o.told >= 2;
      if (extra) {
        this.flags.pistol = true; this.p.flares += 1;
        this.say('officer', 'Take my last Very cartridge. Left pocket. Use it well.', { story: true });
        this.emit('ammo', { n: 1, flare: true });
      } else this.say('officer', this.r.pick(['You’re doing better than you know.', 'How old are you, Ward? …Never mind. Don’t tell me.', 'If I sleep, promise you’ll wake me at stand-to.', 'Keep talking to the men. Silence frightens them.']), { story: true });
    }
    o.told++;
    if (o.told <= 5) this.addMorale(o.told <= 3 ? T.talkMorale : T.talkMorale * 0.5, 'Lt. Hale is still with us');
  }

  // ---------- the men ----------
  steady(m) {
    const was = m.state;
    m.steadied++; this.stats.steadied++;
    m.steadyCd = T.steadyCooldownSec;
    const lines = LINES.soothe[m.id];
    this.say('you', lines[(m.steadied - 1) % lines.length]);
    this.emit('steadied', { who: m.id, was });
    if (m.id === 'finch' && was !== 'bolting' && was !== 'panic' && this.r() > this.trust + 0.25) {
      this.after(2.2, () => this.say('finch', this.r.pick(LINES.finchDoubt), { only: true }));
      this.addMorale(2); m.steadyCd = 12; this.deed(0.5);
      return;
    }
    const gain = (was === 'ok' ? 0.45 : 1) * T.steadyGain * Math.pow(T.steadyRepeatScale, m.steadied - 1) * (0.7 + this.trust * 0.5) + (was === 'bolting' || was === 'panic' ? 8 : 0);
    m.state = 'ok'; m.nerve = Math.max(m.nerve, 65); m.boltT = 0; m.shakeT = 0;
    this.addMorale(Math.max(3, gain), `${CAST[m.id].short} is steadier`);
    if (was !== 'ok') this.deed(0.5);
    this.after(2.4, () => this.say(m.id, this.r.pick(LINES[m.id + 'Steadied']), { only: true }));
  }
  shake(id, sev = 1) {
    const m = this.men[id];
    if (!this.able(id)) return;
    m.nerve -= 30 * sev / m.grit;
    if (m.state === 'ok') { m.state = 'shaken'; m.shakeT = 0; this.emit('manState', { who: id, state: m.state }); this.say(id, this.r.pick(LINES[id + 'Shaken']), { only: true, pri: 1 }); }
  }
  panic(id) {
    const m = this.men[id];
    if (!this.able(id)) return;
    m.state = 'panic'; m.shakeT = 0; m.steadyCd = 0;
    this.emit('manState', { who: id, state: 'panic' });
    this.say(id, this.r.pick(LINES[id + 'Panic']), { only: true, pri: 2 });
  }

  stepMen(dt) {
    for (const id of ['pike', 'finch']) {
      const m = this.men[id];
      if (!this.present(id)) continue;
      m.steadyCd -= dt; m.shakeT += dt; m.talkT -= dt;
      const target = this.morale * (0.6 + m.grit * 0.45) + 5;
      m.nerve = lerp(m.nerve, target, 1 - Math.exp(-dt / 25));
      if (m.state === 'ok' && m.nerve < T.shakenBelow && m.steadyCd < 10) this.shake(id, 0.2);
      else if (m.state === 'shaken') {
        if (m.nerve > T.shakenBelow + 18 && m.shakeT > 20) { m.state = 'ok'; this.emit('manState', { who: id, state: 'ok' }); }
        else if ((this.morale < T.breakBelow + 8 && m.shakeT > 8) || m.shakeT > 55 / (this.assist ? 1.5 : 1) && this.morale < 45) this.panic(id);
      } else if (m.state === 'panic') {
        this.addMorale(-0.25 * dt);
        m.fireT -= dt;
        if (id === 'pike' && m.fireT <= 0) { // fires blindly into the dark
          m.fireT = this.r.range(2.5, 4.5);
          this.emit('shot', { who: id, end: { x: this.r.range(-20, 5), y: 0, z: -this.r.range(20, 50) }, hit: null, wild: true });
          this.p.expose += 0.5;
        }
        if (m.shakeT > T.boltAfterSec * (this.assist ? 1.6 : 1) + 4) {
          m.state = 'bolting'; m.boltT = T.boltWindowSec; m.shakeT = 0;
          this.emit('manState', { who: id, state: 'bolting' });
          this.say(id, id === 'pike' ? 'I’m going back! I won’t die here!' : 'Every man for himself. I’m off.', { only: true, pri: 2 });
        }
      } else if (m.state === 'bolting') {
        if (!(this.p.act?.id === 'steady' && this.p.facing === m.side)) m.boltT -= dt;
        if (m.boltT <= 0) {
          m.state = 'gone'; this.emit('manState', { who: id, state: 'gone' });
          this.addMorale(-10, `${CAST[id].short} has run`);
          this.note(`${CAST[id].name} is gone down the communication trench.`);
        }
      }
      // Masks
      if (this.gas.real && (this.gas.phase === 'warn' && this.gas.t > 3 || this.gas.level > 0.05) || this.gas.gonged && this.gasThreat()) {
        if (!m.mask && m.state === 'ok') { m.maskT += dt; if (m.maskT > 2) { m.mask = true; this.emit('fitted', { who: id }); } }
      } else if (!this.gasThreat() && m.mask) { m.maskT -= dt; if (m.maskT < -3) { m.mask = false; m.maskT = 0; } }
      if (m.mask && this.gasThreat()) m.maskT = 0;
      if (this.gas.level > 0.3 && !m.mask) {
        m.gasT = (m.gasT ?? 0) + dt; this.addMorale(-0.3 * dt);
        if (m.gasT > 14) this.fell(id, 'gas');
      }
      // Idle talk
      if (m.talkT <= 0) {
        m.talkT = this.r.range(35, 60);
        if (!this.raidActive() && this.voice.state !== 'calling' && !this.gasThreat() && this.t > 40 && !this.shells.length) {
          if (m.state === 'ok') this.say(id, this.r.pick(LINES[id + 'Calm']), { only: true, idle: true });
          else if (m.state === 'shaken') this.say(id, this.r.pick(LINES[id + 'Shaken']), { only: true, idle: true });
        }
      }
      // Shooting
      if (this.able(id) && !(this.gas.level > 0.3 && !m.mask)) {
        m.fireT -= dt;
        if (m.fireT <= 0) {
          const e = this.raiders.filter(e => e.alive && e.state !== 'back' && e.state !== 'in' && e.z > -38 && (this.visibility(e) > 0.3 || e.z > -16))
            .sort((a, b) => b.z - a.z)[0];
          if (e) {
            m.fireT = T.comradeFireSec * this.r.range(0.7, 1.4) * (m.state === 'shaken' ? 1.6 : 1);
            const hit = this.r.chance(T.comradeHitChance * (m.state === 'shaken' ? 0.5 : 1) * (e.z > -16 ? 1.3 : 1));
            this.emit('shot', { who: id, end: { x: e.x + (hit ? 0 : this.r.range(-2, 2)), y: groundY(e.x, e.z) + 0.5, z: e.z }, hit: hit ? 'raider' : null });
            if (hit) this.dropRaider(e, id); else this.suppress(e, T.resolveNear * 0.6);
          } else m.fireT = 1;
        }
      }
    }
  }
  fell(id, why) {
    const m = this.men[id];
    if (!this.present(id)) return;
    m.state = 'down'; m.why = why;
    this.emit('manState', { who: id, state: 'down', why });
    this.addMorale(-14, `${CAST[id].short} is hit`);
    this.note(why === 'gas' ? `${CAST[id].name} has collapsed in the gas.` : `${CAST[id].name} is down and badly hurt.`);
  }

  // ---------- raids ----------
  raidActive() { return this.raids.some(r => !r.done); }
  spawnRaid({ n = 3, resolve = 1, side = 0, teach = false, assault = false, near = false, joint = 0, ambush = false }) {
    const raid = { id: this.nextId++, n, resolve, max: resolve, done: false, teach, assault, joint, seen: false, t: 0, ammoDrop: false };
    this.raids.push(raid);
    const cx = side * 16;
    for (let i = 0; i < n; i++) {
      const z = ambush ? this.voice.z - this.r.range(4, 9) : near ? -this.r.range(24, 30) : L.farZ - this.r.range(0, 8) + (assault ? 6 : 0);
      const x = ambush ? this.voice.x + this.r.range(-6, 6) : clamp(cx + (i - (n - 1) / 2) * 5 + this.r.range(-2, 2), -fieldHalf(z), fieldHalf(z));
      const tx = clamp(x * 0.35 + this.r.range(-3, 3), -8, 8);
      this.raiders.push({ id: this.nextId++, raid, x, z, tx, state: 'hide', t: this.r.range(0.2, 2.5) + i * 0.6, alive: true, hp: 1, speed: this.r.range(0.85, 1.15), bomber: !teach && i === n - 1 && n >= 3, deadT: 0, pin: 0, moving: 0, seed: this.r() });
    }
    this.emit('raid', { n, assault, id: raid.id });
    return raid;
  }
  suppress(e, amt) {
    e.pin = 2.5;
    if (e.state === 'rush' || e.state === 'crawl') { e.state = 'hide'; e.t = 2.5; }
    this.shakeRaid(e.raid, amt);
  }
  shakeRaid(raid, amt) {
    if (raid.done || raid.broken) return;
    raid.resolve -= amt;
    if (raid.resolve <= 0) {
      raid.broken = true;
      for (const e of this.raiders) if (e.raid === raid && e.alive && e.state !== 'in') { e.state = 'back'; e.t = 0; }
    }
  }
  dropRaider(e, by) {
    if (!e.alive) return;
    e.alive = false; e.state = 'dead'; e.deadT = 0;
    this.emit('drop', { id: e.id, x: e.x, z: e.z, by });
    this.shakeRaid(e.raid, T.resolveHit * (by === 'you' ? 1 : 0.8));
  }
  stepRaids(dt) {
    for (const raid of this.raids) {
      if (raid.done) continue;
      raid.t += dt;
      const mine = this.raiders.filter(e => e.raid === raid);
      const live = mine.filter(e => e.alive);
      if (!raid.flared && live.some(e => this.lightAt(e.x, e.z) > 0.55 && this.dawn < 0.5)) {
        raid.flared = true;
        for (const e of live) if (e.state === 'rush' || e.state === 'crawl') { e.state = 'hide'; e.t = this.r.range(2.5, 4); }
        this.emit('caught', { id: raid.id });
        this.shakeRaid(raid, T.resolveFlare * (raid.assault ? 0.6 : 1.2));
      }
      if (!raid.seen && live.some(e => e.z > -40 || this.visibility(e) > 0.35)) {
        raid.seen = true;
        const who = this.able('finch') ? 'finch' : 'pike';
        if (!(this.men[who].state === 'shaken' && this.r.chance(0.3))) this.say(who, raid.assault ? (who === 'finch' ? 'Here they come! Stand to! STAND TO!' : 'Whistles! They’re coming over!') : this.r.pick(LINES.contact[who]), { pri: 2 });
        this.emit('contact', { x: live[0]?.x ?? 0, assault: raid.assault });
      }
      if (raid.assault && !raid.whistled) { raid.whistled = true; this.cue('whistle', { x: 0, z: -60 }); this.after(0.8, () => this.cue('whistle', { x: 15, z: -60 })); }
      if (!live.length || live.every(e => e.state === 'back' && e.z < -45 || e.gone)) {
        if (live.some(e => e.state === 'in')) continue;
        raid.done = true;
        for (const e of live) e.gone = true;
        if (!raid.leaked || raid.broken || !live.length) {
          this.stats.repelled++;
          this.addMorale(raid.assault ? 8 : 4, 'The attack is beaten off'); this.deed(1);
          this.emit('repelled', { id: raid.id, joint: raid.joint });
          if (raid.joint) this.line.outbox.push({ k: 'held', joint: raid.joint });
          this.after(1, () => this.sayOne(LINES.repelled));
        }
      }
    }
    for (const e of this.raiders) {
      if (!e.alive) { e.deadT += dt; continue; }
      if (e.gone) continue;
      e.t -= dt; e.pin -= dt;
      const slow = (e.raid.teach ? 0.8 : 1) * (this.assist ? 0.85 : 1) * e.speed;
      switch (e.state) {
        case 'hide':
          if (e.t <= 0 && e.pin <= 0) {
            const rush = e.z > -30 || this.r.chance(0.35) || e.raid.assault;
            e.state = rush ? 'rush' : 'crawl'; e.t = rush ? T.raidRushSec * this.r.range(0.7, 1.3) : this.r.range(3, 5);
            if (rush && e.z > -40) this.cue(this.r.chance(0.5) ? 'clink' : 'splashFar', { x: e.x, z: e.z });
          }
          break;
        case 'crawl': case 'rush': {
          const sp = (e.state === 'rush' ? T.raidRushMps : T.raidCrawlMps) * slow;
          const gx = e.tx - e.x, gz = -2.2 - e.z, d = Math.hypot(gx, gz);
          const wasWire = e.z < L.wireZ;
          e.x += gx / d * sp * dt; e.z += gz / d * sp * dt;
          if (wasWire && e.z >= L.wireZ - 1 && !e.wired) { e.wired = true; this.cue('wire', { x: e.x, z: e.z }); this.emit('wire', { x: e.x }); }
          if (e.bomber && e.z > -17 && !e.threw) {
            e.threw = true; e.state = 'throw'; e.t = 1.0; this.emit('throw', { id: e.id, x: e.x, z: e.z });
            break;
          }
          if (d < 0.6) { e.state = 'climb'; e.t = T.raidClimbSec * (this.assist ? 1.3 : 1); this.emit('climb', { id: e.id, x: e.x }); this.cue('scramble', { x: e.x, z: 0 }); break; }
          if (e.t <= 0 && e.z < -8) { e.state = 'hide'; e.t = T.raidPauseSec * this.r.range(0.6, 1.4) * (craterAt(e.x, e.z) ? 1.3 : 0.8) * (e.raid.assault ? 0.6 : 1); }
          break;
        }
        case 'throw':
          if (e.t <= 0) {
            const side = e.x < -2.5 ? 'left' : e.x > 2.5 ? 'right' : 'front';
            this.bombs.push({ id: this.nextId++, side, t: T.bombFuseSec + 0.8, x: side === 'left' ? -2.5 : side === 'right' ? 2.5 : 0.6, from: { x: e.x, z: e.z } });
            this.emit('bomb', { side, from: { x: e.x, z: e.z } });
            e.state = 'hide'; e.t = 3;
          }
          break;
        case 'climb':
          if (e.t <= 0) {
            if (this.struggle || this.out) {
              if (this.out) { e.state = 'in'; this.leak(e); }
              else e.t = 1;
              break;
            }
            e.state = 'in';
            const side = e.x < -3 ? 'left' : e.x > 3 ? 'right' : 'front';
            this.startStruggle({ kind: 'man', side, ref: e, t: T.struggleWindowSec * (this.assist ? 1.4 : 1), hits: 0, need: T.struggleHits });
          }
          break;
        case 'back':
          e.z -= T.raidRushMps * 0.9 * dt; e.x += Math.sign(e.x || 1) * 0.4 * dt;
          break;
      }
    }
    if (this.raiders.length > 24) this.raiders = this.raiders.filter(e => !e.gone && (e.alive || e.deadT < 60));
    else this.raiders = this.raiders.filter(e => !e.gone);

    for (const b of this.bombs) {
      b.t -= dt;
      if (!b.landed && b.t <= T.bombFuseSec) {
        b.landed = true; this.emit('bombLand', { side: b.side, x: b.x });
        if (!this.struggle && !this.out) this.startStruggle({ kind: 'bomb', side: b.side, ref: b, t: b.t, hits: 0, need: 1 });
        else this.sayOne([['finch', 'Bomb! Look out!']]);
      }
      if (b.t <= 0 && !b.done) {
        b.done = true;
        if (this.struggle?.ref === b) this.struggle = null;
        this.emit('burst', { x: b.x, y: L.floorY + 0.5, z: 0, big: 0.6, inTrench: true });
        const here = this.p.facing === b.side || b.side === 'front' || this.p.facing === 'front';
        if (!this.out) this.hurt(T.bombDamage * (this.p.facing === 'dugout' ? 0.3 : here ? 1 : 0.5), 'bomb');
        this.addMorale(-5);
        const m = b.side === 'left' ? 'pike' : b.side === 'right' ? 'finch' : null;
        if (m && this.present(m)) { if (this.r.chance(0.35)) this.fell(m, 'bomb'); else this.shake(m); }
      }
    }
    this.bombs = this.bombs.filter(b => !b.done);

    const s = this.struggle;
    if (s) {
      if (s.kind === 'man') {
        s.t -= dt;
        // A steady comrade on that side fights too.
        const helper = s.side === 'left' ? 'pike' : s.side === 'right' ? 'finch' : null;
        if (helper && this.men[helper].state === 'ok') { s.help = (s.help ?? 0) + dt; if (s.help > 2.4) { s.help = 0; s.hits++; this.emit('strike', { by: helper }); if (s.hits >= s.need) return this.winStruggle(helper); } }
        if (s.t <= 0) {
          this.struggle = null;
          this.hurt(T.struggleFailDamage, 'raider');
          this.leak(s.ref);
        }
      }
    }
  }
  leak(e) {
    e.raid.leaked = true; e.alive = false; e.gone = true; e.state = 'dead';
    this.overrun++;
    this.emit('leak', { n: this.overrun });
    this.addMorale(-10, 'They got into the trench');
    const m = e.x < 0 ? 'pike' : 'finch';
    if (this.present(m) && this.r.chance(0.5)) this.fell(m, 'raider');
    if (this.overrun >= T.overrunCount) this.finish(false, 'overrun');
    else this.note('One of them is through and loose in the trench behind. The post is slipping.');
  }
  startStruggle(s) {
    this.struggle = s; this.cancelAct(); this.p.reload = 0;
    this.emit('struggle', { kind: s.kind, side: s.side });
    if (s.kind === 'man') this.say(s.side === 'right' ? 'finch' : 'pike', 'He’s over the top! Ward!', { pri: 3 });
    else this.say(this.r.chance(0.5) ? 'finch' : 'pike', 'Bomb! Throw it out!', { pri: 3 });
  }
  strike() {
    const s = this.struggle;
    if (!s) return false;
    if (s.cd > this.t) return false;
    s.cd = this.t + 0.18;
    s.hits++;
    this.emit('strike', { by: 'you', kind: s.kind, n: s.hits });
    if (s.hits >= s.need) this.winStruggle('you');
    return true;
  }
  winStruggle(by) {
    const s = this.struggle; this.struggle = null;
    this.stats.closeCalls++;
    if (s.kind === 'bomb') {
      s.ref.done = true; this.bombs = this.bombs.filter(b => b !== s.ref);
      this.emit('bombBack', { side: s.side });
      this.after(0.9, () => { this.emit('burst', { x: s.ref.x, y: 0.3, z: -9, big: 0.6 }); for (const e of this.raiders) if (e.alive && Math.hypot(e.x - s.ref.x, e.z + 9) < 6) this.suppress(e, 0.12); });
      this.deed(1); this.addMorale(3);
      return;
    }
    if (by === 'you') { this.p.mercy = 0; this.hurt(T.struggleDamage * (this.men.finch.state === 'ok' ? 0.75 : 1), 'struggle'); this.addMorale(-3); }
    this.emit('struggleWon', { by, side: s.side });
    s.ref.x = clamp(s.ref.x, -8, 8); s.ref.z = -3;
    this.dropRaider(s.ref, by);
    this.deed(1);
  }

  // ---------- shells ----------
  shell(x, z, o = {}) {
    const s = { id: this.nextId++, x, z, t: o.warn ?? T.shellWarnSec, warn: o.warn ?? T.shellWarnSec, big: o.big ?? 1, gas: !!o.gas };
    s.near = Math.hypot(x, z) < T.shellNearM + 3;
    this.shells.push(s);
    this.emit('incoming', { x, z, dur: s.t, near: s.near, gas: s.gas, id: s.id });
    return s;
  }
  barrage(n, gap) {
    this.sayOne(LINES.shell, { pri: 2 });
    for (let i = 0; i < n; i++) this.after(1 + i * gap + this.r() * 0.8, () => {
      if (this.out) { const q = alongRoute(this.route, this.out.s); this.shell(q.x + this.r.range(8, 16) * this.r.pick([-1, 1]), q.z - this.r.range(5, 15)); return; }
      const close = i === 1 || this.r.chance(0.3);
      if (close) this.shell(this.r.range(-6, 6), this.r.range(-7, -3.5));
      else this.shell(this.r.range(-30, 30), this.r.chance(0.7) ? -this.r.range(14, 45) : this.r.range(10, 25), { big: 1.2 });
    });
  }
  stepShells(dt) {
    for (const s of this.shells) {
      s.t -= dt;
      if (s.t > 0) continue;
      s.done = true;
      if (s.gas) { this.emit('plop', { x: s.x, z: s.z }); continue; }
      this.emit('burst', { x: s.x, y: Math.max(groundY(s.x, s.z), s.z > -2 ? 0 : -5), z: s.z, big: s.big });
      const p = this.p;
      if (this.out) {
        const q = alongRoute(this.route, this.out.s), d = Math.hypot(q.x - s.x, q.z - s.z);
        if (d < 14) { this.hurt(10, 'shell'); p.daze = T.dazeSec; }
        continue;
      }
      const d = Math.hypot(s.x, s.z);
      if (s.near) {
        const shelter = p.facing === 'dugout' ? 0.4 : 1;
        const land = up => { this.flags.wasUp = up; this.hurt(up ? T.shellHitUp : T.shellHitDown * shelter, 'shell', Math.sign(s.x)); p.daze = T.dazeSec * (up ? 1.4 : 0.8); };
        // Dropping a moment late still counts as having got down.
        if (p.up && p.stance > 0.4) { if (T.feel.coyote) this.after(T.coverCoyoteSec, () => land(p.up)); else land(true); }
        else land(false);
        this.addMorale(-T.shellMorale, 'Shelling');
        if (this.r.chance(0.5)) this.shake(this.r.pick(['pike', 'finch']), 0.7);
        if (!this.breach && this.r.chance(0.55) && this.frac < 0.85) this.makeBreach(s.x < 0 ? 'left' : 'right');
        if (this.officer.alive && !this.officer.bleeding && this.r.chance(0.12)) this.bleed();
      } else if (d < 30) this.addMorale(-T.shellMorale * 0.35);
    }
    this.shells = this.shells.filter(s => !s.done);
  }
  makeBreach(side) {
    this.breach = { side, t: 0 };
    this.emit('breach', { side });
    this.after(1.5, () => this.breach && this.sayOne(LINES.breach, { pri: 1 }));
  }

  // ---------- gas ----------
  gasThreat() { const g = this.gas; return g.phase !== 'none' && g.phase !== 'clear' || g.level > 0.08; }
  startGas(real, o = {}) {
    const g = this.gas;
    if (g.phase !== 'none') { if (real && !g.real) this.endGas(); else return; }
    Object.assign(g, { phase: 'warn', t: 0, real, gonged: false, src: o.src ?? 0, alarm: !!o.alarm, told: false });
    this.emit('smell', { real: undefined });
    if (o.by) { g.warnedBy = o.by; }
    if (real) {
      for (let i = 0; i < 4; i++) this.after(0.5 + i * 1.1 + this.r() * 0.5, () => this.shell(this.r.range(-20, 20), -this.r.range(15, 35), { gas: true, warn: 1.2 }));
      this.after(4.5, () => { if (this.able('finch') && this.men.finch.state === 'ok' || this.r.chance(0.4)) this.sayOne(LINES.gasTrue, { pri: 2 }); });
      this.after(1.5, () => this.sayOne(LINES.smell));
    } else {
      // A dud or a distant plop sometimes muddies it.
      if (this.r.chance(0.4)) this.after(1, () => this.shell(this.r.range(-20, 20), -30, { gas: true, warn: 1.2 }));
      this.after(1.2, () => this.sayOne(o.alarm ? LINES.falseAlarm : LINES.smell, { pri: o.alarm ? 2 : 0 }));
      if (o.alarm) { this.addMorale(-3, 'Cry of “Gas!”'); g.cried = true; }
    }
  }
  endGas() { Object.assign(this.gas, { phase: 'none', t: 0, real: false, level: 0, smell: 0, gonged: false, cried: false, warnedBy: null }); }
  gong() {
    const g = this.gas; g.gonged = true;
    this.emit('gong');
    for (const id of ['pike', 'finch']) if (this.men[id].state === 'shaken' && !this.men[id].mask) this.after(1.5, () => { if (this.gasThreat() && this.able(id)) { this.men[id].mask = true; this.emit('fitted', { who: id }); } });
    if (g.real) {
      this.stats.warnedLine++; this.line.outbox.push({ k: 'gaswarn' }); this.deed(0.7);
      this.addMorale(2, 'The line is warned');
    } else {
      this.line.outbox.push({ k: 'falseAlarm' });
      this.after(T.whiffSec * 0.6, () => { this.addMorale(-3, 'A false alarm'); this.say('finch', 'False alarm. Now the whole line thinks we’re windy.'); });
    }
  }
  stepGas(dt) {
    const g = this.gas, p = this.p;
    if (g.phase === 'none') { g.smell = Math.max(0, g.smell - dt * 0.2); return; }
    g.t += dt;
    if (g.phase === 'warn') {
      g.smell = Math.min(1, g.smell + dt * 0.4);
      if (g.real && g.t >= T.gasWarnSec) { g.phase = 'on'; g.t = 0; this.emit('gasIn'); this.addMorale(-4, 'Gas in the trench'); }
      if (!g.real && g.t >= T.whiffSec) {
        this.emit('smellFades');
        if (!g.gonged) this.sayOne(LINES.noGas);
        this.endGas(); g.smell = 0.6;
        this.unmaskOfficer();
        return;
      }
    } else if (g.phase === 'on') {
      g.level = Math.min(1, g.level + dt / T.gasRiseSec);
      if (g.t > T.gasHoldSec * (g.src ? 0.7 : 1)) { g.phase = 'clear'; g.t = 0; this.emit('gasClearing'); }
    } else if (g.phase === 'clear') {
      g.level = Math.max(0, g.level - dt / T.gasClearSec); g.smell = g.level;
      if (g.level <= 0.05 && !g.told) { g.told = true; this.sayOne(LINES.allClear); this.emit('allClear'); }
      if (g.level <= 0) { this.endGas(); this.unmaskOfficer(); this.addMorale(3); }
    }
    if (g.level > 0.1) {
      const prot = p.mask && p.maskT <= 0.2;
      const k = this.out ? 0.6 : 1;
      if (!prot) {
        p.gassed += dt * g.level;
        if (p.gassed > 1.5) { this.hurt(T.gasDamagePerSec * g.level * dt * k, 'gas'); this.stats.gasTaken += dt; }
        p.cough -= dt;
        if (p.cough <= 0) { p.cough = this.r.range(1.2, 2.2); this.emit('cough', { who: 'you' }); }
      }
      const o = this.officer;
      if (o.alive && !o.mask) { o.hp -= T.officerGasPerSec * g.level * dt; if (this.r() < dt * 0.5) this.emit('cough', { who: 'officer' }); }
    } else p.gassed = Math.max(0, p.gassed - dt * 0.5);
  }
  unmaskOfficer() { if (this.officer.mask) this.after(3, () => { if (!this.gasThreat()) this.officer.mask = false; }); }

  // ---------- officer state ----------
  bleed() {
    const o = this.officer;
    if (!o.alive || o.bleeding) return;
    o.bleeding = true; o.press = 0; o.presses = 0;
    this.emit('bleed');
    this.say('officer', this.r.pick(LINES.officerBleed), { pri: 2 });
  }
  stepOfficer(dt) {
    const o = this.officer;
    if (!o.alive) return;
    o.talkCd -= dt; o.lucidT -= dt; o.idleT -= dt;
    let drain = T.officerDrainPerSec;
    if (o.bleeding) { drain += T.officerBleedPerSec * (o.press > 0 ? T.pressScale : 1) * (this.p.act?.id === 'press' || this.p.act?.id === 'dress' ? 0.2 : 1); }
    if (o.press > 0) { o.press -= dt; if (o.press <= 0 && o.bleeding) { this.emit('bleed'); this.say('officer', 'Ward… it’s coming through again…', { pri: 2 }); } }
    if (this.water > T.waterOfficer) {
      drain += T.officerWaterPerSec * (1 + (this.water - T.waterOfficer) * 4);
      if (!this.flags.waterWarn || this.t - this.flags.waterWarn > 60) { this.flags.waterWarn = this.t; this.say('officer', this.r.pick(LINES.officerWater), { pri: 1 }); }
    }
    o.hp -= drain * dt * (this.assist ? 0.7 : 1);
    if (o.lucidT <= 0) {
      o.lucid = o.lucid ? !(o.hp < 40 || this.r.chance(0.3)) : true;
      if (!this.know.patrol) o.lucid = true;
      o.lucidT = o.lucid ? this.r.range(25, 40) : this.r.range(10, 18);
    }
    if (o.idleT <= 0) {
      o.idleT = this.r.range(40, 60);
      if (!this.raidActive() && !this.gasThreat()) this.say('officer', o.hp < 30 ? this.r.pick(LINES.officerWeak) : this.r.pick(LINES.officerIdle), { idle: true });
    }
    if (o.hp <= 0) {
      o.hp = 0; o.alive = false; o.bleeding = false; this.flags.officerDiedAt = this.t;
      this.emit('say', { who: 'officer', text: LINES.officerLast, pri: 3, story: true });
      this.emit('officerDied');
      this.addMorale(-22, 'Lt. Hale is dead');
      this.after(5, () => this.sayOne(LINES.officerDead));
      // What he knew is in his pocket book.
      if (!this.know.word || !this.know.patrol) this.after(9, () => {
        this.know.word = this.know.patrol = true; this.emit('learn', { what: 'patrol' });
        this.note(`In his pocket book: password “${this.voice.c.word}”. Missing: ${this.voice.c.patrol.join(', ')}. ${this.voice.c.man} of ${homeOf(this.voice.c.man)}.`);
      });
    }
  }

  // ---------- the voice ----------
  startVoice() {
    const v = this.voice;
    if (v.state !== 'none') return;
    v.state = 'calling'; v.t = 0; v.callT = 0;
    this.emit('voiceStart', { x: v.x, z: v.z });
  }
  voiceSay(ph, o = {}) {
    const v = this.voice;
    const muffled = this.p.mask;
    this.emit('voice', { clip: ph.voice, sfx: ph.sfx, text: ph.text, x: v.x, z: v.z, muffled, kind: v.c.kind, ...o });
  }
  learn(ch, out, extra = {}) {
    const v = this.voice;
    const ph = phrase(v.c, ch, out, this.r);
    v.evidence.push([ch, out]);
    let note = ph.note;
    if (ch === 'who' && out === 'name') {
      if (this.know.patrol) note += v.c.patrol.includes(ph.claim) ? ` ${ph.claim} is one of the missing.` : ` No ${ph.claim} went out on patrol.`;
      else note += ' You don’t know who is missing.';
    }
    v.log.push({ ch, out, note, ...extra });
    this.emit('clue', { ch, out, note });
    return ph;
  }
  nextQuestion() {
    const v = this.voice;
    if (!v.asked.who) return 'who';
    if (this.know.word && !v.asked.word) return 'word';
    if (this.know.patrol && !v.asked.home) return 'home';
    return null;
  }
  challenge() {
    const v = this.voice, q = this.nextQuestion();
    if (!q) return;
    v.asked[q] = true; v.askCd = T.challengeGapSec + 1; v.callT = Math.max(v.callT, 7);
    this.say('you', { who: 'Who’s out there? Name yourself!', word: 'Stand fast! Give the password!', home: `If you’re ${v.c.man}, where’s home? Where are you from?` }[q], { shout: true });
    this.p.expose += 1.5;
    // Shouting in the dark can draw a shot.
    if (this.r.chance(0.25)) this.after(2.5, () => this.p.up && this.emit('crack', { x: this.r.range(-3, 3) }));
    this.after(2.4, () => {
      if (v.state !== 'calling') return;
      let out = observe(this.r, v.c, q);
      const ph = this.learn(q, out);
      this.voiceSay(ph, { answer: true });
      v.life = Math.max(v.life, 40);
    });
  }
  callIn() {
    const v = this.voice;
    v.calledIn = true; v.askCd = 4; v.callT = 8;
    this.say('you', 'Come toward my voice! Crawl to us! We’ll bring you in!', { shout: true });
    this.after(2.5, () => {
      if (v.state !== 'calling') return;
      if (v.c.canCrawl) {
        v.state = 'coming'; v.comeT = 0;
        this.voiceSay(v.c.kind === 'foe' ? { voice: 'icome', text: 'I come… friend… I come…' } : { voice: 'coming', text: 'I’m coming… don’t shoot… I’m coming…' }, { answer: true });
        v.log.push({ ch: 'come', out: 'comes', note: 'He is crawling in toward you.' });
        this.emit('clue', {}); this.emit('coming');
      } else {
        const silent = v.c.kind === 'none';
        this.voiceSay(silent ? { voice: null, text: '(only the rain)' } : v.c.kind === 'foe' ? { voice: 'cannot', text: 'No! My leg! I cannot come!' } : { voice: 'cant', text: 'I can’t… I can’t move… please…' }, { answer: true });
        v.log.push({ ch: 'come', out: silent ? 'silent' : 'cant', note: silent ? 'Nothing came, and nothing answered.' : 'He says he cannot move.' });
        this.emit('clue', {});
      }
    });
  }
  shootVoice() {
    const v = this.voice;
    v.state = 'done'; v.fate = 'shot';
    this.emit('voiceEnd', { fate: 'shot' });
    if (v.c.kind === 'lure') {
      this.after(0.6, () => { this.voiceSay({ voice: 'alarm', text: '“Schnell! Raus hier!” Boots scrambling away.' }); });
      this.after(2.5, () => { this.say('finch', 'Hear them? That was a patrol, trying to draw us out.'); });
      this.flags.lureShot = true;
      this.after(3, () => this.addMorale(6, 'It was a trap'));
      this.spawnRaid({ n: 2, resolve: 0.4, side: v.x / 16, near: true });
    } else if (v.c.kind === 'none') {
      this.after(2, () => this.note('The sound stops. Or the wind has dropped.'));
    } else {
      this.after(0.5, () => this.voiceSay({ voice: v.c.kind === 'foe' ? 'mutter' : 'why', text: v.c.kind === 'foe' ? 'Mutter… hilf mir…' : 'Oh… why… mates, why…' }));
      this.after(4, () => { this.addMorale(-12, 'The crying has stopped'); this.say('pike', 'What have you done? He was calling for help…', { only: true }); });
      this.after(7, () => this.say('finch', '…Keep your eyes front. Don’t think on it now.', { only: true }));
    }
  }
  stepVoice(dt) {
    const v = this.voice, p = this.p;
    if (v.state === 'coming') {
      v.comeT += dt;
      if (this.out) return;
      const sp = v.c.kind === 'lure' ? 1.6 : T.comeInMps;
      const d = Math.hypot(v.x, v.z + 3);
      v.x -= v.x / d * sp * dt; v.z -= (v.z + 3) / d * sp * dt;
      v.callT -= dt;
      if (v.callT <= 0) { v.callT = 7; this.voiceSay(v.c.kind === 'foe' ? { voice: 'icome', text: 'I come, friend… I come…' } : { voice: 'nearly', text: 'Nearly there… I’m nearly there…' }); }
      // A light brings fire down on a man in the open.
      if (v.c.kind !== 'lure' && !v.firedOn && v.comeT > 6 && (this.lightAt(v.x, v.z) > 0.5 || this.r() < dt * 0.035)) {
        v.firedOn = true; this.emit('mg', { x: v.x, z: v.z, dur: 1.5 });
        if (this.r.chance(0.55)) { this.after(1, () => { if (v.state !== 'coming' || this.out) return; v.state = 'done'; v.fate = 'killedComing'; this.emit('voiceEnd', { fate: v.fate }); this.addMorale(-10, 'Cut down in the open'); this.after(2, () => this.say('finch', 'They got him. Poor devil nearly made it.')); }); return; }
      }
      if (v.c.kind === 'lure' && d < 13) {
        v.state = 'done'; v.fate = 'lured'; this.emit('voiceEnd', { fate: 'lured' });
        this.springTrap(false);
        return;
      }
      if (d < 1.5) this.bringIn(false);
      return;
    }
    if (v.state !== 'calling') return;
    v.t += dt; v.askCd -= dt; v.callT -= dt;
    if (!this.out) v.life -= dt * (this.gas.level > 0.3 ? 2 : 1);
    if (v.callT <= 0 && !this.out) {
      v.callT = T.voiceCallGapSec * this.r.range(0.8, 1.3);
      const weak = v.life < 35;
      let call = v.c.kind === 'lure' && v.calls > 1 && this.r.chance(0.5) ? CALLS[0] : CALLS[(v.calls + (this.seed % 3)) % CALLS.length];
      if (v.calls === 0) call = CALLS[0];
      if (v.c.kind === 'none' && v.calls > 0 && this.r.chance(0.4)) call = { id: 'moan', text: '(a cry, half swallowed by the wind)' };
      this.voiceSay({ voice: call.id, text: weak ? call.text.replace(/[!?]/g, '…') : call.text }, { weak });
      v.calls++;
      if (v.calls === 1) this.after(3, () => this.say('pike', 'Did you hear that? There’s someone out there!', { pri: 2 }));
      if (v.calls === 2) this.after(3, () => this.say('finch', this.know.patrol ? `Could be ${v.c.man}. Could be a Jerry trick. Listen before you do anything soft.` : 'Careful. Could be one of ours, could be bait. The lieutenant would know who’s missing.', { pri: 1 }));
      if (v.calls === 4 && !this.flags.haleVoice && this.officer.alive) { this.flags.haleVoice = true; this.officer.talkCd = 0; this.officer.lucid = true; this.after(3, () => this.say('officer', 'Ward… that voice. Come here.')); }
    }
    // Keeping still and listening.
    const quiet = !this.out && p.facing === 'front' && !p.act && p.bolt <= 0 && !this.struggle;
    if (quiet && v.heard.length < 5 && v.calls >= 1) {
      const rate = (p.up ? 1 : 0.6) * (p.mask ? 0.45 : 1) * (1.15 - this.rain * 0.4);
      v.listen += dt * rate * (p.still > 1 ? 1 : 0.3);
      if (v.listen >= T.listenSecPerClue) {
        v.listen = 0;
        const out = observe(this.r, v.c, 'heard', v.heard.slice(-2));
        v.heard.push(out);
        const ph = this.learn('heard', out);
        this.voiceSay(ph, { clue: true });
        if (ph.sfx) this.cue(ph.sfx, { x: v.x, z: v.z });
        v.callT = Math.max(v.callT, 5);
      }
    }
    // Light over the crater.
    const lit = this.lightAt(v.x, v.z);
    if (lit > 0.5 && p.up && p.stance > 0.8 && !this.out && v.glimpsed < 2 && this.t - (v.glimpseAt ?? -99) > 8) {
      v.glimpseT = (v.glimpseT ?? 0) + dt;
      if (v.glimpseT > 1.0) {
        v.glimpseT = 0; v.glimpsed++; v.glimpseAt = this.t;
        const out = observe(this.r, v.c, 'seen', v.seenShape ? [v.seenShape] : null);
        v.seenShape = out;
        const ph = this.learn('seen', out);
        this.emit('glimpse', { text: ph.text, shape: out, x: v.x, z: v.z });
        if ((v.c.kind === 'own' || v.c.kind === 'foe') && this.flares.some(f => f.by === 'you')) {
          v.life -= 15;
          this.after(2, () => { if (v.state === 'calling') { this.emit('mg', { x: v.x, z: v.z, dur: 1.2 }); this.voiceSay(v.c.kind === 'foe' ? { voice: 'licht', text: 'No! The light! No light!' } : { voice: 'light', text: 'The light! Put it out! They can see me!' }); } });
          if (!v.lightNote) { v.lightNote = true; v.log.push({ ch: 'react', out: 'fear', note: 'Your light drew their machine gun onto him.' }); }
        }
      }
    }
    if (v.life <= 0 && !this.out) {
      v.state = 'done'; v.fate = 'left';
      this.emit('voiceEnd', { fate: 'left' });
      this.note('The calling has stopped.');
      if (v.calls) this.after(3, () => { this.addMorale(-5, 'Silence out front'); this.say('pike', 'He’s stopped. …Why’s he stopped?', { only: true }); });
    }
  }
  springTrap(outside) {
    const v = this.voice;
    this.emit('trap', { x: v.x, z: v.z });
    this.voiceSay({ voice: 'alarm', text: '“Schnell! Vorwärts!” Shapes rising out of the mud.' });
    this.addMorale(-8, 'It was a trap');
    this.spawnRaid({ n: 3, resolve: 0.9, ambush: true });
    for (const e of this.raiders) if (e.alive && e.raid === this.raids[this.raids.length - 1]) { e.state = 'rush'; e.t = 3; }
    this.after(1.5, () => this.say('finch', outside ? 'It’s a trap! Ward, get back! GET BACK!' : 'It’s a trap! Stand to!', { pri: 3 }));
  }

  // ---------- out in the open ----------
  goOut() {
    const v = this.voice, p = this.p;
    if (this.out || !(v.state === 'calling' || v.state === 'coming')) return;
    if (v.state === 'coming') { // meet him partway: shorten by starting the route where he is
      v.meet = true;
    }
    this.cancelAct();
    p.up = false; p.reload = 0; p.buffer = null;
    this.out = { s: 0, move: 0, phase: 'go', drag: false, t: 0, flareT: 5, warn: 0, burn: 0, seen: 0, speed: 0, fired: 0, turnBack: false };
    // Where along the route he is now.
    this.out.goal = 1;
    if (v.meet) {
      let best = 1, bd = 1e9;
      for (let s = 0; s <= 1; s += 0.02) { const q = alongRoute(this.route, s), d = Math.hypot(q.x - v.x, q.z - v.z); if (d < bd) { bd = d; best = s; } }
      this.out.goal = Math.max(0.15, best);
      const q = alongRoute(this.route, this.out.goal); v.x = q.x + q.dx * 1.5; v.z = q.z + q.dz * 1.5;
    }
    this.stats.wentOut = true;
    this.emit('goOut');
    this.say(this.able('finch') ? 'finch' : 'pike', this.able('finch') ? 'Keep low. When a light goes up, freeze. Freeze like the dead.' : 'Ellis… come back, won’t you?', { pri: 2 });
  }
  get outPos() { return this.out ? alongRoute(this.route, this.out.s) : null; }
  stepOut(dt) {
    const o = this.out, v = this.voice;
    if (!o) return;
    o.t += dt;
    // Their flares.
    if (o.burn > 0) { o.burn -= dt; }
    else if (o.warn > 0) {
      o.warn -= dt;
      if (o.warn <= 0) { o.burn = T.outFlareBurnSec; o.seen = 0; }
    } else {
      o.flareT -= dt * (o.s < 0.08 ? 0 : 1);
      if (o.flareT <= 0) {
        o.flareT = T.outFlareGapSec * this.r.range(0.75, 1.25);
        o.warn = T.outFlareWarnSec + T.flareRiseSec * 0.5;
        const q = this.outPos;
        const f = this.addFlare(q.x + this.r.range(-8, 8), q.z - 14, 'foe', { burn: T.outFlareBurnSec + 1 });
        f.t = -0.2;
        this.emit('freeze', {});
      }
    }
    let mv = o.t < 1.2 ? 0 : o.move;
    if (o.phase === 'reach') { if (mv < 0) { o.phase = 'go'; } else mv = 0; }
    if (o.phase === 'back') mv = mv ? -1 : 0; // either way leads home once done
    const inMud = 1 - this.rain * 0.15;
    const sp = (o.drag ? T.dragMps : T.crawlMps) * inMud * (this.p.health < T.windedBelow ? 0.85 : 1);
    o.speed = lerp(o.speed, mv * sp, 1 - Math.exp(-(mv ? 6 : 14) * dt));
    if (Math.abs(o.speed) < 0.02 && !mv) o.speed = 0;
    o.s = clamp(o.s + o.speed * dt / this.route.len, 0, o.goal);
    o.step = (o.step ?? 0) + Math.abs(o.speed) * dt;
    if (o.step > 0.9) { o.step = 0; this.emit('crawl'); }

    const q = this.outPos;
    const lit = o.burn > 0;
    const cover = craterAt(q.x, q.z, 0.75) ? 0.5 : 1;
    if (lit && Math.abs(o.speed) > 0.5) o.seen += dt * cover; else o.seen = Math.max(0, o.seen - dt * 0.5);
    o.fired -= dt;
    if (o.seen > T.outSeenSec && o.fired <= 0) {
      o.fired = 1.6; o.seen = 0.2;
      this.emit('mg', { x: q.x, z: q.z, dur: 1.0, atYou: true });
      if (T.feel.firstShotMisses && !o.warnedShot) { o.warnedShot = true; this.note('Bullets in the mud beside you. Keep still in the light!'); }
      else this.after(0.35, () => { if (this.out) this.hurt(T.outFireDamage * (craterAt(q.x, q.z, 0.75) ? 0.5 : 1), 'open'); });
    }
    if (this.over || !this.out) return;

    // The lure springs before you arrive.
    if (v.c.kind === 'lure' && o.phase === 'go' && !o.sprung && o.s > o.goal - 7 / this.route.len) {
      o.sprung = true; o.phase = 'back'; v.state = 'done'; v.fate = 'lured';
      this.emit('voiceEnd', { fate: 'lured' });
      this.springTrap(true);
      o.burn = 0; o.warn = 0; o.flareT = 99;
      for (const f of this.flares) if (f.by === 'foe') f.burn = Math.min(f.burn, f.t);
      this.after(1.2, () => this.out && this.hurt(12, 'open'));
      return;
    }
    if (o.phase === 'go' && o.s >= o.goal - 1e-4) { o.phase = 'reach'; o.speed = 0; this.discover(); }
    if (o.phase === 'go' && v.c.kind !== 'lure' && v.c.kind !== 'none') {
      o.talkT = (o.talkT ?? 4) - dt;
      if (o.talkT <= 0) { o.talkT = 7; this.voiceSay(v.c.kind === 'foe' ? { voice: 'wasser', text: 'Wasser… bitte, Wasser…' } : { voice: 'here', text: 'Here… I’m here, mate…' }, { near: true }); }
    }
    if (o.sprung) {
      // Harassing fire on the way back; keep moving.
      o.chase = (o.chase ?? 2) - dt;
      if (o.chase <= 0) { o.chase = 2.6; this.emit('mg', { x: q.x, z: q.z, dur: 0.7, atYou: true }); if (Math.abs(o.speed) < 0.5 || this.r.chance(0.3)) this.hurt(7, 'open'); }
      for (const e of this.raiders) if (e.alive && e.state !== 'back' && e.z > q.z - 4) e.z = Math.min(e.z, q.z - 4);
    }
    if (this.out && o.s <= 0 && o.speed < 0 || this.out && o.s <= 0 && mv < 0) this.comeBack();
  }
  discover() {
    const v = this.voice, c = v.c;
    this.emit('discover', { kind: c.kind });
    if (c.kind === 'own') this.voiceSay({ voice: 'thanks', text: 'Thank God… thank God you came…' }, { near: true, who: c.man });
    else if (c.kind === 'foe') this.voiceSay({ voice: 'nicht', text: 'Nicht schießen! Bitte nicht schießen!' }, { near: true });
    else this.note('An empty greatcoat on the wire, and a ration tin knocking against a helmet. Nobody. There was never anybody.');
  }
  reachCaller() {
    const o = this.out, v = this.voice;
    if (!o) return;
    o.phase = 'back';
    if (v.c.kind === 'none') {
      v.state = 'done'; v.fate = 'empty'; this.emit('voiceEnd', { fate: 'empty' });
      this.addMorale(-4, 'Nobody there');
      // Something was snagged out here after all.
      this.p.spare += 3; this.flags.coatRounds = true;
      this.after(2.5, () => { this.emit('ammo', { n: 3 }); this.note('Three rounds in the coat pocket. You take them and turn for home.'); });
      return;
    }
    o.drag = true; v.state = 'carried';
    this.emit('lift', { kind: v.c.kind });
  }
  comeBack() {
    const o = this.out, v = this.voice;
    this.out = null;
    this.p.facing = 'front'; this.p.up = false; this.p.stance = 0; this.p.expose = 0;
    for (const f of this.flares) if (f.by === 'foe') f.burn = Math.min(f.burn, Math.max(0, f.t - T.flareRiseSec) + 1);
    this.emit('comeBack', { drag: o.drag });
    if (o.drag) this.bringIn(true);
    else if (v.state === 'calling' || v.state === 'coming') { this.note('You slide back into the trench alone.'); if (v.state === 'coming') v.meet = false; }
  }
  bringIn(carried) {
    const v = this.voice, c = v.c;
    v.state = 'done'; v.fate = 'saved';
    const own = c.kind === 'own';
    this.rescued = { kind: c.kind, name: own ? c.man : c.foeName, tended: false, carried };
    this.emit('voiceEnd', { fate: 'saved' });
    this.emit('rescued', { kind: c.kind });
    this.deed(own ? 2 : 1);
    if (own) {
      this.addMorale(carried ? 22 : 15, `${c.man} is back`);
      this.after(1.5, () => this.say('pike', `It’s ${c.man}! He’s alive!`, { pri: 2 }));
      this.after(5, () => { this.p.spare += 4; this.emit('ammo', { n: 4 }); this.say('rescued', 'Take my rounds… I’ve no use for them now. Four left.'); });
    } else {
      this.addMorale(carried ? 4 : 2);
      this.after(1.5, () => this.say('finch', 'That’s a German you’ve dragged in. …He’s no older than you.', { pri: 2 }));
      this.after(6, () => this.say('rescued', `Wasser… ${c.foeName}. I am ${c.foeName}.`));
      this.after(11, () => this.say('pike', 'My mum would want someone to do the same for me.', { only: true }));
    }
  }

  // ---------- neighbours ----------
  setNeighbour(side, n) {
    if (!n) { this.line[side] = null; return; }
    const cur = this.line[side];
    if (cur && cur.id === n.id) Object.assign(cur, n);
    else this.line[side] = { here: true, ...n };
  }
  coverFlank(side) {
    const n = this.line[side];
    if (!n || this.line.coverCd > 0) return;
    this.line.coverCd = 6; this.stats.covered++;
    this.line.outbox.push({ k: 'cover', side });
    this.emit('signal', { side, k: 'cover' });
    this.note(`You put fire across ${n.name}’s front.`);
  }
  // Something arrives from along the line.
  receive(side, k, arg) {
    const n = this.line[side];
    if (!n || this.over) return;
    const from = n.name;
    switch (k) {
      case 'flare': if (this.flares.length < 4) this.addFlare((side === 'left' ? -1 : 1) * 34, -34, side, { power: 0.7, burn: 8 }); break;
      case 'shot': this.emit('farShot', { side }); break;
      case 'giveRounds': this.p.spare += T.aidRounds; this.emit('ammo', { n: T.aidRounds }); this.emit('recv', { side, k }); this.say('line:' + side, `Runner here! ${T.aidRounds} rounds from ${from}.`, { pri: 1 }); this.addMorale(3, `Help from ${from}`); break;
      case 'giveDressing': this.p.dressings += 1; this.emit('recv', { side, k }); this.say('line:' + side, `A field dressing, with ${from}’s compliments.`, { pri: 1 }); this.addMorale(3, `Help from ${from}`); break;
      case 'cover': {
        const raid = this.raids.find(r => !r.done && !r.broken);
        this.emit('recv', { side, k }); this.emit('farShot', { side, many: true });
        if (raid) { for (const e of this.raiders) if (e.raid === raid && e.alive) this.suppress(e, 0.01); this.shakeRaid(raid, T.coverResolve); this.say('line:' + side, `${from} is firing across your front!`); }
        break;
      }
      case 'word': this.emit('recv', { side, k }); this.addMorale(T.wordMorale, `Word from ${from}`); this.say('line:' + side, this.r.pick(['Hold on over there! We’re with you!', 'Still here! Still holding!', 'Not long till light, mates!'])); break;
      case 'gaswarn':
        this.emit('recv', { side, k }); this.cue('gongFar', { side });
        this.say('line:' + side, `Gas alarm from ${from}! Gas coming down the wind!`, { pri: 2 });
        this.flags.gasWarned = this.t;
        break;
      case 'seek': n.seeking = true; this.emit('recv', { side, k }); this.say('line:' + side, `${from} asks: can you hear a man calling?`); this.after(25, () => { if (this.line[side] === n) n.seeking = false; }); break;
      case 'heard': {
        const v = this.voice;
        this.emit('recv', { side, k });
        if (v.state !== 'calling' || v.helped) break;
        v.helped = true;
        // A second pair of ears, from another angle: two observations, the clearer one passed on.
        const ch = this.r.chance(0.5) ? 'seen' : 'heard';
        let out = observe(this.r, v.c, ch);
        const alt = observe(this.r, v.c, ch);
        const tab = CLUES[ch][v.c.kind];
        if ((tab[alt] ?? 0) > (tab[out] ?? 0)) out = alt;
        const ph = phrase(v.c, ch, out, this.r);
        v.evidence.push([ch, out]);
        v.log.push({ ch, out, note: `${from}: ${ph.note}` });
        this.emit('clue', { ch, out, note: ph.note });
        this.say('line:' + side, `${from} heard this — ${ph.note}`, { pri: 2, story: true });
        break;
      }
      case 'need': n.need = arg === 1 || arg === 'dressing' ? 'dressing' : 'rounds'; this.emit('recv', { side, k }); this.say('line:' + side, n.need === 'dressing' ? `${from} has wounded. Any dressings to spare?` : `${from} is nearly out of rounds!`); this.after(30, () => { if (this.line[side] === n) n.need = null; }); break;
      case 'fell': this.addMorale(-8, `${from} has gone silent`); this.say('finch', `${from}’s gone quiet. Watch that flank.`, { pri: 2 }); this.emit('recv', { side, k }); break;
      case 'thanks': this.addMorale(3, `${from} held`); this.say('line:' + side, this.r.pick(['Much obliged. We owe you.', 'That did it. Thank you!'])); break;
    }
  }
  // A gas cloud or raid sent along the shared front.
  frontGas(warned) {
    if (this.over || this.gas.phase !== 'none' || this.out || this.frac > 0.85 || this.frac < 0.15) return false;
    // The shared cloud takes the place of one of the night's own.
    let i = this.queue.findIndex(e => e.type === 'gas');
    if (i < 0) i = this.queue.findIndex(e => e.type === 'whiff');
    if (i < 0 || this.raidActive()) return false;
    this.queue.splice(i, 1);
    this.startGas(true, { src: 1 });
    if (warned) this.gas.t = -5;
    return true;
  }
  frontRaid(joint, side) {
    if (this.over || this.raidActive() || this.out || this.frac > 0.86 || this.frac < 0.12 || this.gas.phase !== 'none') return false;
    if (this.voice.state === 'coming' || (this.voice.state === 'calling' && this.voice.t < 60) || (this.voice.state === 'none' && this.frac > 0.36)) return false;
    this.spawnRaid({ n: 3, resolve: 0.8, side: side === 'left' ? -0.9 : 0.9, joint });
    // Borrowed from the night's own budget: drop the next ordinary raid.
    const i = this.queue.findIndex(e => e.type === 'raid' && !e.assault && !e.teach);
    if (i >= 0) this.queue.splice(i, 1);
    return true;
  }

  // ---------- director ----------
  run(e) {
    switch (e.type) {
      case 'officerCall':
        this.officer.called = true;
        this.say('officer', LINES.open[0][1], { pri: 2, story: true });
        this.after(3.5, () => this.officer.called && this.say('officer', LINES.open[1][1], { story: true }));
        this.after(16, () => { if (this.officer.called && !this.know.word) this.say('officer', 'Ward… come here, I need you.', { pri: 1 }); });
        break;
      case 'raid':
        if (this.out || (this.voice.state === 'coming')) { this.queue.push({ ...e, t: this.t + 10 }); this.queue.sort((a, b) => a.t - b.t); break; }
        if (e.assault && this.rescued?.kind === 'foe' && !this.flags.foeWarned) {
          this.flags.foeWarned = true;
          this.say('rescued', 'Now! They come now! First the whistle, then many. Be ready!', { pri: 3, story: true });
          if (!this.flags.foeGift) { this.flags.foeGift = true; this.p.flares++; this.after(4, () => { this.emit('ammo', { n: 1, flare: true }); this.note(`${this.rescued.name} presses a flare cartridge into your hand.`); }); }
          this.after(6, () => this.spawnRaid(e));
          break;
        }
        this.spawnRaid(e);
        break;
      case 'barrage': this.barrage(e.n, e.gap); break;
      case 'stray': if (!this.out) this.shell(this.r.range(-45, 45), this.r.chance(0.75) ? -this.r.range(25, 70) : this.r.range(15, 40), { big: this.r.range(0.8, 1.4) }); break;
      case 'bleed': this.bleed(); break;
      case 'gas': case 'whiff':
        if (this.out || this.gas.phase !== 'none') { if (e.type === 'gas' && this.frac < 0.85) { this.queue.push({ ...e, t: this.t + 12 }); this.queue.sort((a, b) => a.t - b.t); } break; }
        this.startGas(e.type === 'gas', e);
        break;
      case 'shake': this.shake(e.who); break;
      case 'voice':
        if (this.raidActive() && this.frac < 0.55 || this.gas.phase === 'on' || this.gas.phase === 'warn' && this.gas.real) { this.queue.push({ ...e, t: this.t + 4 }); this.queue.sort((a, b) => a.t - b.t); break; }
        this.startVoice();
        break;
      case 'quiet':
        for (const r of this.raids) if (!r.done) this.shakeRaid(r, 99);
        this.emit('quiet');
        this.after(4, () => this.say(this.able('finch') ? 'finch' : 'pike', 'Listen… the rain’s easing.', { pri: 1 }));
        this.after(12, () => this.say(this.able('pike') ? 'pike' : 'finch', 'I can see the wire. Ward, I can see!', { pri: 1 }));
        break;
    }
  }

  // ---------- step ----------
  step(dt = T.stepSec) {
    if (this.over) { this.overT = (this.overT ?? 0) + dt; this.stepFlareOnly(dt); return; }
    this.t += dt;
    const p = this.p;
    while (this.queue.length && this.queue[0].t <= this.t) this.run(this.queue.shift());
    if (this.later.length) {
      const due = this.later.filter(l => l.t <= this.t);
      if (due.length) { this.later = this.later.filter(l => l.t > this.t); for (const l of due) { l.fn(); if (this.over) return; } }
    }
    this.rain = rainAt(this.plan, this.t);
    // The guns fall oddly quiet just before the voice and before the assault.
    this.flags.hush = this.queue.some(e => (e.type === 'voice' || (e.assault && e.n > 5)) && e.t - this.t < 6) && !this.raidActive();
    this.dawn = smooth(0.86, 1.0, this.frac);

    // Body
    p.turnT = Math.max(0, p.turnT - dt);
    p.stance = clamp(p.stance + (p.up ? dt / (T.mountSec * (1 + this.water * 0.4)) : -dt / T.dropSec));
    p.bolt = Math.max(0, p.bolt - dt); p.flareCd -= dt; p.mercy -= dt; p.daze = Math.max(0, p.daze - dt);
    p.maskT = Math.max(0, p.maskT - dt); p.still += dt;
    if (p.reload > 0) { p.reload -= dt; if (p.reload <= 0) { p.reload = 0; const n = Math.min(p.spare, T.magSize - p.loaded); p.loaded += n; p.spare -= n; p.misfire = false; this.emit('loaded', { n }); } }
    if (p.buffer) { p.buffer.t -= dt; const b = p.buffer; if (b.t < 0) p.buffer = null; else if (p.bolt <= 0 && p.stance >= 0.7) { p.buffer = null; this.fire(b.arg); } }
    if (p.health < T.healthRegenCap && this.gas.level < 0.1) p.health = Math.min(T.healthRegenCap, p.health + T.healthRegenPerSec * dt);
    this.line.aidCd -= dt; this.line.wordCd -= dt; this.line.coverCd -= dt;

    this.stepAct(dt);
    if (this.over) return;

    // Water
    const inflow = T.waterRainPerSec * this.rain * (this.assist ? 0.75 : 1) + (this.breach ? T.waterBreachPerSec : 0);
    this.water = clamp(this.water + inflow * dt);
    if (this.breach) this.breach.t += dt;
    if (this.water > T.waterStores) {
      if (!this.flags.storesWet) { this.flags.storesWet = true; this.say('finch', 'Water’s into the stores! The bandoliers are soaking.', { pri: 1 }); this.emit('storesWet'); }
      this.soak = clamp(this.soak + dt * 0.02);
    }
    if (this.water > 0.5 && !this.flags.pumpHint) { this.flags.pumpHint = true; this.say('pike', 'It’s over my knees. Someone ought to pump.', { pri: 1 }); this.emit('hint', { id: 'pump' }); }

    // Morale
    let d = -T.moraleFloorDrainPerSec - T.moraleRainPerSec * this.rain;
    if (this.water > 0.5) d -= T.moraleWaterPerSec * (this.water - 0.5) * 2.5;
    if (p.mask && this.gas.level < 0.1) d -= T.moraleMaskPerSec;
    else if (p.mask) d -= T.moraleMaskPerSec * 0.3;
    if (this.voice.state === 'calling') d -= T.moraleVoicePerSec;
    if (!this.officer.alive) d -= T.moraleOfficerDeadPerSec;
    if (this.out) d -= 0.1;
    for (const s of ['left', 'right']) { const n = this.line[s]; if (n && n.fallen) d -= 0.06; }
    if (this.dawn > 0.2) d += 0.3 * this.dawn;
    if (this.raidActive() && this.raids.some(r => !r.done && r.seen && !r.broken)) d -= 0.12;
    if (d < 0 && this.assist) d *= 0.65;
    // The higher it is the harder to lift; very low ebbs a little slower.
    this.morale = clamp(this.morale + d * dt, 0, 100);
    this.stats.minMorale = Math.min(this.stats.minMorale, this.morale);
    if (this.morale <= 0.5) { this.low += dt; if (this.low > T.collapseSec * (this.assist ? 2 : 1)) return this.finish(false, 'broken'); }
    else this.low = Math.max(0, this.low - dt);
    if (this.morale < T.breakBelow && !this.flags.breakWarn) { this.flags.breakWarn = true; this.emit('breaking'); const id = this.able('pike') ? 'pike' : 'finch'; this.panic(id); }
    if (this.morale > T.breakBelow + 15) this.flags.breakWarn = false;

    this.stepFlareOnly(dt);
    this.stepExposure(dt);
    this.stepShells(dt); if (this.over) return;
    this.stepGas(dt); if (this.over) return;
    this.stepOfficer(dt);
    this.stepMen(dt);
    this.stepRaids(dt); if (this.over) return;
    this.stepVoice(dt);
    this.stepOut(dt); if (this.over) return;
    this.stepAmbient(dt);

    if (this.t >= T.nightSec) {
      if (this.out) { if (this.out.drag) this.bringIn(true); this.out = null; }
      this.finish(true, 'dawn');
    }
  }
  stepFlareOnly(dt) {
    for (const f of this.flares) { f.t += dt; f.x += f.drift * dt; }
    this.flares = this.flares.filter(f => f.t < T.flareRiseSec + f.burn);
  }
  stepExposure(dt) {
    const p = this.p;
    if (this.out) return;
    if (p.up && p.stance > 0.6) {
      const lit = this.lightAt(0, -3);
      // Searching eyes find a helmet that stays up. During an assault everyone is busy.
      const k = ((this.frac < 0.06 ? 0.3 : 1) + lit * T.exposeLitScale * (this.dawn > 0.3 ? 0.2 : 1)) * (this.raidActive() ? 0.45 : this.voice.state === 'calling' ? 0.55 : 1) * (1.2 - this.rain * 0.5) * (this.dawn > 0.5 ? 0.2 : 1);
      p.expose += dt * k * (this.assist ? 0.7 : 1);
    } else p.expose = Math.max(0, p.expose - dt * T.exposeCoolPerSec * 2);
    if (p.sniper > 0) {
      p.sniper -= dt;
      if (p.sniper <= 0) {
        const late = this.t - p.dropAt;
        if (p.up && p.stance > 0.5) { this.emit('crack', { x: 0, hit: true }); this.hurt(T.sniperDamage, 'sniper'); p.expose = T.exposeSafeSec * 0.5; }
        else if (!p.up && T.feel.coyote && late <= T.coverCoyoteSec + 0.25) { this.emit('crack', { x: 0.3, close: true }); this.stats.closeCalls++; p.expose = 2; }
        else { this.emit('crack', { x: 0.5 }); p.expose = 2; }
      }
    } else if (p.expose > T.exposeSafeSec * (this.flags.sniperWarned ? 1.6 : 1.2) && p.up) {
      // First a ranging shot that cracks past; the next one is aimed.
      if (!p.warned) {
        p.warned = true; this.flags.sniperWarned = true;
        this.emit('crack', { x: 0.6, warn: true });
        this.emit('sniperWarn');
        if (!this.flags.sniperLine || this.t - this.flags.sniperLine > 50) { this.flags.sniperLine = this.t; this.after(0.4, () => this.say('finch', 'Sniper! Keep your head down!', { pri: 3 })); }
        p.expose = T.exposeSafeSec * 1.6 - 2.2;
        p.warnT = this.t;
      } else { p.sniper = T.sniperWarnSec; p.warned = false; this.emit('glint', { dur: T.sniperWarnSec }); }
    }
    if (p.warned && !p.up && this.t - p.warnT > 1) { p.warned = false; p.expose = Math.min(p.expose, 3); }
  }
  stepAmbient(dt) {
    // Shapes that fear puts in the dark.
    this.phantomT -= dt;
    for (const f of this.phantoms) f.t -= dt;
    this.phantoms = this.phantoms.filter(f => f.t > 0 && this.lightAt(f.x, f.z) < 0.4);
    if (this.phantomT <= 0) {
      this.phantomT = this.r.range(14, 26) * (1.3 - this.fear);
      if (this.frac > 0.12 && this.frac < 0.85 && !this.raidActive() && (this.fear > 0.3 || this.r.chance(0.3))) {
        const s = this.r.pick(STUMPS.filter(s => s.z > -45));
        const f = { id: this.nextId++, x: s.x + this.r.range(-1.5, 1.5), z: s.z + 2, t: 9, state: 'hide' };
        if (Math.hypot(f.x - this.voice.x, f.z - this.voice.z) > 8 || this.voice.state !== 'calling') {
          this.phantoms.push(f);
          this.emit('phantom', { x: f.x, z: f.z });
          if (this.men.pike.state !== 'ok' || this.r.chance(0.4)) this.say('pike', this.r.pick(['There! Someone standing there!', 'I see one… I think I see one.']), { only: true });
          else this.cue('clink', { x: f.x, z: f.z });
        }
      }
    }
  }

  finish(won, why) {
    if (this.over) return;
    this.cancelAct();
    this.struggle = null;
    const v = this.voice;
    if (v.state === 'calling' || v.state === 'coming' || v.state === 'carried') { v.fate = won ? 'left' : 'unknown'; v.state = 'done'; }
    if (v.state === 'none') v.fate = 'never';
    this.over = { won, why, t: this.t, clock: clockAt(this.t) };
    this.over.score = this.score();
    this.over.parts = this.parts;
    this.line.outbox.push({ k: won ? 'dawn' : 'fell' });
    this.emit('over', this.over);
  }
  score() {
    const s = this.stats, v = this.voice, won = this.over?.won;
    const parts = [];
    const add = (label, n) => { n = Math.round(n); if (n) parts.push({ label, n }); };
    add('Hours held', this.frac * 2000);
    if (won) add('Relieved at first light', 1000);
    if (this.officer.alive) add(won ? 'Lt. Hale lived' : 'Lt. Hale still breathing', won ? 1200 : 300 + this.officer.hp * 3);
    const men = ['pike', 'finch'].filter(id => this.present(id)).length;
    if (men) add(`${men === 2 ? 'Both men' : 'One man'} still at the post`, men * (won ? 500 : 150));
    if (won) add('Spirit of the post', this.morale * 10);
    add('Attacks turned back', Math.min(8, s.repelled) * 120);
    const k = v.c.kind;
    if (v.fate === 'saved') add(k === 'own' ? `Brought ${v.c.man} in` : `Spared and saved ${v.c.foeName}`, 1000);
    if (k === 'lure' && (v.fate === 'shot' || v.fate === 'left') && v.evidence.length >= 2) add('Saw through the trap', 600);
    if (k === 'none' && v.fate === 'left' && v.evidence.length >= 2) add('Kept your head at a phantom', 400);
    if (k === 'none' && v.fate === 'empty') add('Went out for a voice', 150);
    add('Help given along the line', Math.min(6, s.aided + s.covered + s.warnedLine) * 100);
    if (won) add('Rounds husbanded', Math.min(15, this.ammo) * 20);
    this.parts = parts;
    return Math.min(MAX_SCORE, parts.reduce((a, b) => a + b.n, 0));
  }
}
export const MAX_SCORE = 12000;
