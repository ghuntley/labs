// Flight on rails: rings, hazards, dogfights, chases and escorts. See README.md.
import { clamp, damp, lerp, approach, spline, vadd, vsub, vnorm, vcross, vdot, v3, smooth } from '../core/util.js';
import { FEEL, SWITCH, K, hpBar, healthBar, activity, damage, health, done, lose, fire, use, temp, dressed, sweep, say, cue, hold, post, win, isTouch, shapeStick, streakRate, bonus, toast, quip, refuse, hint, flub, motion, gate, stop } from './util.js';

const F = FEEL.fly;

// Looks and defaults for each kind of flight.
export const THEMES = {
  space: { ring: 0xffc040, hazard: 'rock', bolt: 0x60ff80, loop: 'engine' },
  sky: { ring: 0xffd060, hazard: 'balloon', bolt: 0x60ff80, loop: 'engine', fire: false },
  hyper: { ring: 0x80d0ff, hazard: 'mine', bolt: 0x80d0ff, loop: 'warp', speed: 110, fire: false, hazards: 8 },
  plaid: { ring: 0xffe060, hazard: 'mine', bolt: 0x80d0ff, loop: 'warp', speed: 140, fire: false, hazards: 6 },
  gold: { ring: 0xffc040, hazard: 'rock', bolt: 0xffc040, loop: 'warp', speed: 100, fire: false, hazards: 0 },
  descent: { ring: 0xffe0a0, hazard: 'spire', loop: 'sputter', fire: false, ground: true, shake: 0.22, drop: 0.25 },
  city: { ring: 0x60c0ff, hazard: 'pylon', bolt: 0x60ff80, loop: 'engine', fire: false },
  canal: { ring: 0xff6040, hazard: 'girder', bolt: 0x60ff80, loop: 'engine', fire: false, tunnel: true, speed: 45 },
  escape: { ring: 0xffa040, hazard: 'girder', bolt: 0x60ff80, loop: 'engine', fire: false, tunnel: true, speed: 75, shake: 0.18, blasts: true },
};

const PRESETS = {
  getaway: { theme: 'sky', model: 'mercedes', fire: false, len: 1400, speed: 70, rings: 12, hazards: 8 },
  approach: { theme: 'space', fire: false, len: 1600, rings: 10, hazards: 6 },
  hyper: { theme: 'hyper', len: 2600, rings: 14 },
  plaid: { theme: 'plaid', len: 3000, rings: 14 },
  descent: { theme: 'descent', len: 1500, speed: 65, rings: 10, hazards: 12 },
  city: { theme: 'city', len: 1500, speed: 55, rings: 12, hazards: 10 },
  canal: { theme: 'canal', len: 1300, rings: 12, hazards: 14 },
  escape: { theme: 'escape', len: 2000, rings: 12, hazards: 16 },
  uturn: { theme: 'gold', len: 2200, rings: 14, curve: 'uturn' },
  dogfight: { theme: 'space', len: 2000, foes: 8, hazards: 8, rings: 8 },
  hull: { theme: 'space', fire: false, len: 1800, rings: 12, hazards: 10, hazardKind: 'debris' },
};

const NEAR = ['Close shave!', 'Mind the paintwork!', 'That was the scenic route.', 'Inches to spare. Mostly.', 'The insurance man fainted.'];
const KILLS = ['Return to sender!', 'Scratch one extra.', 'Somebody radio for a tow.', 'That pilot skipped training.'];
const BUMPS = ['That’ll buff out.', 'Who parked that there?', 'Dented. Again.'];

function course(o, L) {
  if (o.path) return o.path.map(p => (Array.isArray(p) ? (p.length === 2 ? [p[0], 0, p[1]] : p.slice(0, 3)) : [p.x, p.y, p.z]));
  const c = o.curve, y0 = o.alt || 0;
  if (c === 'uturn') { const r = L * 0.12, a = L * 0.3; return [[0, y0, 0], [0, y0, a * 0.6], [0, y0, a], [r * 0.3, y0, a + r * 0.7], [r, y0, a + r], [r * 1.7, y0, a + r * 0.7], [r * 2, y0, a], [r * 2, y0, a * 0.4], [r * 2, y0, -a * 0.1]]; }
  if (c === 'weave' || c === true) return Array.from({ length: 9 }, (_, i) => [Math.sin(i * 1.3) * L * 0.035 * (i ? 1 : 0), y0 + Math.sin(i * 0.9) * L * 0.01, L * i / 8]);
  if (c === 'climb') return Array.from({ length: 6 }, (_, i) => [0, y0 + L * 0.25 * (i / 5) ** 1.5, L * i / 5]);
  if (c === 'dive') return Array.from({ length: 6 }, (_, i) => [0, y0 + L * 0.2 * (1 - i / 5) ** 1.6, L * i / 5]);
  return [[0, y0, 0], [0, y0, L / 2], [0, y0, L]];
}

// A spline whose frame carries on straight past either end.
function track(pts) {
  const P = spline(pts), len = P.len;
  const f0 = P.frame(0), f1 = P.frame(len);
  const fix = f => (Math.hypot(f.r.x, f.r.z) < 0.5 ? { ...f, r: v3(-1, 0, 0), u: vcross(v3(-1, 0, 0), f.f) } : f);
  const frame = d => {
    if (d < 0) return fix({ ...f0, p: vadd(f0.p, f0.f, d) });
    if (d > len) return fix({ ...f1, p: vadd(f1.p, f1.f, d - len) });
    return fix(P.frame(d));
  };
  return { len, at: d => (d < 0 || d > len ? frame(d).p : P.at(d)), frame };
}

const guessTheme = (g, o) => {
  if (o.theme) return THEMES[o.theme] ? o.theme : 'space';
  const look = typeof g.look === 'string' ? g.look : g.look?.base || '';
  if (look === 'canal' || g.set.variant === 'canal' || /canal|tunnel/.test(g.setId)) return 'canal';
  const ems = [...g.emitters.values()].map(e => e.name);
  if (ems.includes('plaid')) return 'plaid';
  if (ems.includes('warp') || /hyper/i.test(o.text || '')) return 'hyper';
  if (g.set.floor === null || g.set.room) return 'space';
  if (/desert/.test(look) || g.set.terrain) return 'desert';
  return /day|golden|dusk|palace/.test(look) ? 'sky' : 'space';
};
THEMES.desert = { ring: 0xffe0a0, hazard: 'spire', bolt: 0x60ff80, loop: 'engine', ground: true };

// Lay rings along a flowing line and hazards around it.
function layout(g, s, o) {
  const L = s.path.len, R = g.rand, sp = s.speed, k = s.k;
  const nr = o.rings ?? 10, nh = o.hazards ?? s.T.hazards ?? 14, nf = o.foes ?? 0;
  const ringR = (o.ringR || F.ringRM) * k;
  const d0 = L * 0.1, d1 = L * 0.92;
  const line = [{ d: 0, x: 0, y: 0 }];
  let x = 0, y = 0, motif = 0, side = R() < 0.5 ? -1 : 1, left = 0;
  const motifs = ['slalom', 'sweep', 'climb', 'spiral', 'slalom', 'dive'];
  let mi = R.int(0, motifs.length - 1), ph = 0;
  const gap = (d1 - d0) / Math.max(1, nr), reach = Math.min(1.3 * s.bw, sp > 0 ? (gap / sp) * s.bw * F.steerK * 0.55 : s.bw);
  for (let i = 0; i < nr; i++) {
    if (left-- <= 0) { motif = motifs[mi++ % motifs.length]; left = R.int(2, 4); ph = 0; side = x > 0 ? -1 : 1; }
    let tx = x, ty = y; ph++;
    if (motif === 'slalom') { side = -side; tx = side * R.range(0.35, 0.65) * s.bw; ty = R.range(-0.3, 0.3) * s.bh; }
    else if (motif === 'sweep') { tx = lerp(-side, side, ph / 4) * 0.7 * s.bw; ty = Math.sin(ph) * 0.3 * s.bh; }
    else if (motif === 'climb') { tx = x * 0.8; ty = lerp(-0.5, 0.6, ph / 4) * s.bh; }
    else if (motif === 'dive') { tx = side * 0.3 * s.bw; ty = lerp(0.6, -0.5, ph / 4) * s.bh; }
    else { tx = Math.cos(ph * 1.4) * 0.6 * s.bw * side; ty = Math.sin(ph * 1.4) * 0.6 * s.bh; }
    if (i === 0) { tx *= 0.4; ty *= 0.4; }
    const m = Math.hypot(tx - x, ty - y); if (m > reach) { tx = x + (tx - x) * reach / m; ty = y + (ty - y) * reach / m; }
    x = clamp(tx, -0.75 * s.bw, 0.75 * s.bw); y = clamp(ty, -0.65 * s.bh, 0.65 * s.bh);
    const d = d0 + gap * i;
    add(s, 'ring', d, x, y, { r: ringR, i }); line.push({ d, x, y });
  }
  for (const q of o.ringAt || []) { const d = q.at <= 1 ? q.at * L : q.at; add(s, 'ring', d, (q.x || 0) * s.bw, (q.y || 0) * s.bh, { r: (q.r || o.ringR || F.ringRM) * k }); line.push({ d, x: (q.x || 0) * s.bw, y: (q.y || 0) * s.bh }); }
  line.sort((a, b) => a.d - b.d); line.push({ d: L + 1, x: 0, y: 0 });
  s.line = d => { for (let i = 1; i < line.length; i++) if (d <= line[i].d) { const a = line[i - 1], b = line[i], u = smooth((d - a.d) / ((b.d - a.d) || 1)); return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u) }; } return { x: 0, y: 0 }; };

  const kind = o.hazardKind || (s.crowded && s.T.guessed && s.T.hazard === 'rock' ? 'debris' : s.T.hazard), tall = kind === 'spire' || kind === 'pylon';
  const rings = s.items.slice();
  for (let i = 0; i < nh; i++) {
    // hazards thicken toward the middle and thin out for the finish
    const u = (i + 0.2 + R() * 0.6) / nh, d = L * (0.14 + 0.76 * u);
    const r = (o.hazardR || F.rockRM * R.range(0.85, 1.2) * (kind === 'spire' ? 1.3 : 1)) * k, c = s.line(d);
    const nearRing = rings.find(q => Math.abs(q.d - d) < sp * 0.45);
    let hx, hy, tries = 0;
    const dare = !nearRing && i > 0 && R() < 0.45 * g.diff.foe, mid = !nearRing && !dare && i % 3 === 1;
    do {
      if (mid && tries < 2) { hx = R.range(-0.15, 0.15) * s.bw; hy = R.range(-0.15, 0.15) * s.bh; }
      else if (dare && tries < 3) { const a = R() * 6.28; hx = c.x + Math.cos(a) * (r + 2.6 * k); hy = c.y + Math.sin(a) * (r + 2.4 * k) * 0.7; }
      else { hx = R.range(-1, 1) * s.bw; hy = R.range(-1, 1) * s.bh; }
      hx = clamp(hx, -s.bw * 1.1, s.bw * 1.1); hy = clamp(hy, -s.bh * 1.1, s.bh * 1.1);
      tries++;
    } while (tries < 14 && (clearance(hx, hy, c, tall) < r + (nearRing ? ringR + 1 * k : (dare ? 2.2 : 3.5) * k) || s.items.some(q => q.kind === 'rock' && Math.abs(q.d - d) < sp * 0.5 && Math.hypot(q.x - hx, q.y - hy) < r + q.r + 5 * k)));
    if (tries >= 14) { hx = c.x > 0 ? c.x - r - ringR - 3 * k : c.x + r + ringR + 3 * k; }
    if (tall) hy = 0;
    // leave the way to hidden merch open
    if (s.prize && Math.abs(d - s.prize.d) < sp * 0.8 && clearance(hx, hy, s.prize, tall) < r + 8 * k) hx = s.prize.x - r - 10 * k;
    add(s, 'rock', d, hx, hy, { r, look: kind, tall, seed: R(), spin: R.range(-1, 1) });
  }
  for (const q of o.hazardAt || []) add(s, 'rock', q.at <= 1 ? q.at * L : q.at, (q.x || 0) * s.bw, (q.y || 0) * s.bh, { r: (q.r || o.hazardR || F.rockRM) * k, look: q.kind || kind, tall: q.tall ?? tall, seed: R(), spin: 0.5, spec: q.spec });

  // foes arrive in small flights
  let i = 0, wave = 0;
  while (i < nf) {
    const n = Math.min(nf - i, nf > 3 ? [1, 2, 2, 3][Math.min(3, wave)] : 1), d = L * (0.12 + 0.68 * (i / nf));
    for (let j = 0; j < n; j++, i++) {
      const off = (j - (n - 1) / 2) * 0.7;
      add(s, 'foe', d + j * sp * 0.3, clamp(off + R.range(-0.3, 0.3), -0.8, 0.8) * s.bw, R.range(-0.4, 0.5) * s.bh, { r: F.foeRM * k, hp: o.foeHp || F.foeHp, ph: R() * 6, side: (i % 2 ? 1 : -1), state: 'wait', cd: 1.5 + j * 0.8, wind: 0, age: 0 });
    }
    wave++;
  }
  // breadcrumbs between rings
  if (SWITCH.pickups && o.coins !== false && nr > 1) {
    const every = o.coins || 3;
    for (let j = 0; j < rings.length - 1; j++) {
      if (j % every !== 1 % every) continue;
      const a = rings[j], b = rings[j + 1]; if (b.d - a.d < sp * 1.2) continue;
      for (let c = 1; c <= 4; c++) { const d = lerp(a.d, b.d, 0.25 + c * 0.1), q = s.line(d); if (!s.items.some(h => h.kind === 'rock' && Math.abs(h.d - d) < 12 * k && clearance(h.x, h.y, q, h.tall) < h.r + 3 * k)) add(s, 'coin', d, q.x, q.y, { r: 2.6 * k }); }
    }
  }
  if (SWITCH.pickups && o.repair !== false && (nh || nf) && L / sp > 12) { const d = L * 0.6, q = s.line(d); add(s, 'fix', d, clamp(q.x + (q.x > 0 ? -0.5 : 0.5) * s.bw, -s.bw * 0.8, s.bw * 0.8), q.y, { r: 3 * k }); }
  s.items.sort((a, b) => a.d - b.d);
  s.total = s.items.filter(q => q.kind === 'ring' || (q.kind === 'foe' && s.canFire)).length;
}
const clearance = (x, y, c, tall) => (tall ? Math.abs(x - c.x) : Math.hypot(x - c.x, y - c.y));
// A bare tint for rock keeps the sculpted boulders.
const plainRock = h => h.mat === 'rock' && Object.keys(h).every(k => k === 'mat' || k === 'color');
function add(s, kind, d, x, y, extra) { const it = { kind, d, x, y, r: 4, ...extra }; s.items.push(it); return it; }

function craft(g, s, spec, model, at) {
  if (spec && (spec.isProp || (typeof spec === 'string' && g.props.has(spec)))) return g.thing(spec);
  const m = (typeof spec === 'string' ? spec : spec?.model) || model;
  return temp(g, s, 'craft', { model: m, at, scale: spec?.scale, st: spec?.st });
}

export const fly = activity({
  id: 'fly', buttons: { a: 'Fire', b: 'Roll', c: 'Boost' }, stick: true, hint: 'Steer through the rings and dodge trouble.', presets: PRESETS,
  init(g, s, o) {
    s.theme = guessTheme(g, o);
    // a guessed theme only dresses the flight; the numbers stay as the author expects
    const T = THEMES[s.theme];
    s.T = o.theme ? T : { ring: T.ring, hazard: s.theme === 'desert' ? 'rock' : T.hazard, bolt: T.bolt, loop: T.loop, guessed: true };
    const cabin = o.cockpit === 'cabin' || (o.cockpit === undefined && !!g.set.room && g.set.floor !== null && !o.path && !o.ship);
    s.cabin = cabin; s.cockpit = !!o.cockpit || cabin;
    s.speed = o.speed || s.T.speed || F.speedMps;
    const L = o.len || (o.dur ? o.dur * s.speed : F.lenM);
    // core/blocking.js lays merch along a straight course when no path is given
    const straight = !o.path && g.props.has('flymerch');
    let pts = course(straight ? {} : o, L);
    s.ground = o.ground ?? (s.T.ground && !cabin && !straight && g.set.floor !== null ? true : false);
    if (s.ground !== false && !o.path && !cabin) {
      // skim the land
      const gy = (x, z) => (typeof s.ground === 'number' ? s.ground : g.world.ground(x, z));
      const n = 12, drop = o.drop ?? s.T.drop ?? 0, x0 = o.from ? g.pos(o.from).x : 0, z0 = o.from ? g.pos(o.from).z : -L / 2;
      pts = Array.from({ length: n + 1 }, (_, i) => { const u = i / n, z = z0 + L * u; let h = -1e9; for (let j = -2; j <= 2; j++) h = Math.max(h, gy(x0, z + j * 20)); return [x0, h + (o.alt || 16) + drop * 400 * (1 - u) ** 1.5, z]; });
    }
    s.path = track(pts);
    if (cabin) {
      const sh = o.cam && typeof o.cam !== 'number' ? o.cam : g.set.shots?.wind || g.set.shots?.window;
      if (sh) g.cam.shot(sh);
      s.eye = { ...g.cam.pos }; s.eye0 = { ...g.cam.pos }; const f = vnorm(vsub(g.cam.at, g.cam.pos)); s.cf = f; s.cr = vnorm(vcross(f, v3(0, 1, 0))); s.cu = vcross(s.cr, f);
      s.ship = o.ship ? g.thing(o.ship) : temp(g, s, 'ship', { shape: 'none', at: s.eye, size: [9, 3.6, 9] });
      s.crew = [].concat(o.crew || (g.player ? [g.player] : [])).map(a => g.thing(a, true)).filter(a => a?.isActor);
      s.fov0 = g.cam.fov; s.at0 = { ...g.cam.at };
      // sit just ahead of the pilots' heads so the windscreen is clear
      if (!o.cam && s.crew.length && o.overShoulder !== true) { const ahead = Math.max(...s.crew.map(a => vdot(vsub(a, s.eye), f))); if (ahead > -0.5 && ahead < 4) { const sh = ahead + 0.35; s.eye = vadd(vadd(s.eye, f, sh), s.cu, 0.05); s.look0 = vadd(s.at0, f, sh); } }
      s.look0 ||= s.at0;
    } else {
      s.ship = o.ship ? g.thing(o.ship) : temp(g, s, 'ship', { model: o.model || 'eagle5', at: s.path.at(0), st: o.st });
    }
    const size = Math.max(s.ship.size[0], s.ship.size[2]) * (s.ship.scale || 1);
    s.k = o.scale || size / 9;
    const bk = o.preset ? clamp(s.k, 0.6, 3) : 1;
    [s.bw, s.bh] = o.box || [F.boxW * bk, F.boxH * bk];
    // something big alongside: keep generated scenery out of its way
    s.crowded = [...g.props.values()].some(p => p !== s.ship && p.model && !p.def?.ground && Math.max(...p.size) * p.scale > 150 && !/druidia|vega|World/.test(p.model));
    Object.assign(s, { d: 0, x: 0, y: 0, vx: 0, vy: 0, hp: o.hp || K.heroHp, cool: 0, roll: -1, rollDir: 1, got: 0, hits: 0, bank: 0, boost: 0.5, surge: 0, vel: s.speed, streak: 0, coins: 0, nears: 0, kills: 0, wob: 0, gun: 0, camX: 0, camY: 0, kick: 0, shots: 0, dragX: 0, dragY: 0 });
    s.canFire = o.fire ?? s.T.fire ?? true; s.canBoost = o.boost ?? true;
    s.items = []; s.bolts = []; s.wrecks = [];
    s.mode = o.mode || (o.quarry ? 'chase' : o.ally ? 'escort' : 'run');
    if (s.mode === 'escort' && o.foes === undefined) o = { ...o, foes: 8 };
    if (s.mode === 'escort' && o.fire === undefined) s.canFire = true;
    if (s.mode === 'chase' && o.foes === undefined) o = { ...o, foes: 0 };
    // merch that core/blocking.js tucks beside the course
    const prize = g.props.get('flymerch');
    if (prize && !cabin) {
      const [w, h] = o.box || [14, 8]; s.prize = { d: s.path.len * 0.62, x: w * 0.85, y: h * 0.6 };
    }
    layout(g, s, o);
    s.events = (o.onAt || []).map(e => ({ ...e }));
    const b = {}; if (s.canFire) b.a = 'Fire'; b.b = 'Roll'; if (s.canBoost) b.c = o.boostLabel || 'Boost';
    g.activity.buttons = b;
    if (!o.hint && !s.canFire) g.hint(s.mode === 'chase' ? 'Stay on their tail. Rings and boost close the gap.' : 'Steer through the rings. Roll past trouble.', 6);
    if (!o.hint && s.mode === 'escort') g.hint('Shoot down anything that goes for your wingmate.', 6);

    if (s.mode === 'chase') {
      const q = o.quarry || 'mercedes';
      s.quarry = { p: craft(g, s, q, 'mercedes', s.path.at(80)), gap: 1, x: 0, y: 0, on: 0, t: 0, close: 0 };
      if (typeof q === 'string' || q === true) s.quarry.p.scale = o.quarryScale || Math.max(1, 0.8 * size / Math.max(...s.quarry.p.size));
    }
    if (s.mode === 'escort') {
      const q = o.ally || 'mercedes';
      s.ally = { p: craft(g, s, q, 'mercedes', s.path.at(50)), hp: o.allyHp || F.escortHp, max: o.allyHp || F.escortHp, x: 0, y: 0, d: 0 };
      if (typeof q === 'string' || q === true) s.ally.p.scale = o.allyScale || Math.max(1, 0.8 * size / Math.max(...s.ally.p.size));
    }
    if (o.chaser) { const c = o.chaser === true ? 'fighter' : o.chaser; s.chaser = { p: craft(g, s, c, 'fighter', s.path.at(-60)), gap: 0.6, cd: 3, wind: 0 }; }
    if ((s.theme === 'hyper' || s.theme === 'gold') && !s.T.guessed) { if ('hyper' in s.ship.st) { s.hyper0 = s.ship.st.hyper; s.ship.set('hyper', 1); } }
    if (o.ir) post(g, s, { ir: 1 }, 0.5);
    s.hum = hold(g, s, o.loop || s.T.loop || 'engine', 0.35, 1);
    this.place(g, s);
    if (cabin) {
      if (o.sway !== false) g.cam.drive((c, dt) => {
        const m = motion(g) * 0.5, e = s.eye;
        s.camX = damp(s.camX, s.vx / (s.bw * F.steerK), 5, dt || 1); s.camY = damp(s.camY, s.vy / (s.bw * F.steerK), 5, dt || 1);
        c.pos = vadd(vadd(e, s.cr, s.camX * 0.06 * m), s.cu, s.camY * 0.04 * m);
        c.at = vadd(vadd(s.look0, s.cr, s.camX * 0.5 * m), s.cu, s.camY * 0.3 * m);
        c.fov = s.fov0 + (SWITCH.lensKick ? s.kick * 6 * m : 0); c.roll = -s.camX * 0.06 * m;
      });
    } else if (s.cockpit) {
      s.hid = s.ship.visible; s.ship.hide();
      g.cam.drive((c, dt) => this.cockpitCam(g, s, c, dt));
    } else g.cam.drive((c, dt) => this.chaseCam(g, s, c, dt), o.blend || 0);
  },

  // Course coordinates to world coordinates.
  world(s, d, x, y) {
    if (s.cabin) {
      const A = s.here || s.path.frame(s.d), B = s.path.frame(d), w = vsub(vadd(vadd(B.p, B.r, x), B.u, y), A.p);
      const lx = vdot(w, A.r) - s.x, ly = vdot(w, A.u) - s.y, lz = vdot(w, A.f);
      return vadd(vadd(vadd(s.eye, s.cr, lx), s.cu, ly), s.cf, lz);
    }
    const B = s.path.frame(d); return vadd(vadd(B.p, B.r, x), B.u, y);
  },
  // Orientation of the course at d, in the world.
  heading(s, d) {
    const B = s.path.frame(d); let f = B.f;
    if (s.cabin) { const A = s.here || s.path.frame(s.d); f = vadd(vadd(vadd(v3(), s.cr, vdot(f, A.r)), s.cu, vdot(f, A.u)), s.cf, vdot(f, A.f)); }
    return { yaw: Math.atan2(f.x, f.z), pitch: Math.asin(clamp(f.y, -1, 1)) };
  },
  put(s, p, d, x, y, flip) { const w = this.world(s, d, x, y), h = this.heading(s, d); p.x = w.x; p.y = w.y; p.z = w.z; p.yaw = h.yaw + (flip ? Math.PI : 0); p.pitch = flip ? -h.pitch : h.pitch; return p; },

  place(g, s) {
    s.here = s.path.frame(s.d);
    const sh = s.ship, top = s.bw * F.steerK;
    const spin = s.roll > 0 ? smooth(1 - s.roll / F.rollS) * Math.PI * 2 * s.rollDir : 0;
    const wob = s.wob > 0 ? Math.sin(s.t * 30) * s.wob * 0.3 : 0;
    if (s.cabin) { for (const a of s.crew) a.roll = clamp(-s.bank * 0.25, -0.15, 0.15) + wob * 0.3; return; }
    const p = this.world(s, s.d, s.x, s.y), h = this.heading(s, s.d);
    sh.x = p.x; sh.y = p.y; sh.z = p.z;
    sh.yaw = h.yaw - (s.vx / top) * F.yawRad; sh.pitch = h.pitch + (s.vy / top) * F.pitchRad * 1.3; sh.roll = s.bank + spin + wob;
  },

  chaseCam(g, s, c, dt) {
    const o = s.o, k = s.k, m = motion(g), tall = g.aspect < 1 ? 1.35 : 1;
    const back = (typeof o.cam === 'number' ? o.cam : F.camBackM) * k * tall * (1 + s.kick * 0.12 * m);
    const fk = g.aspect < 1 ? 0.85 : F.camFollowK;
    if (!dt) { s.camX = s.x; s.camY = s.y; } else { s.camX = damp(s.camX, s.x, F.camLagPerS, dt); s.camY = damp(s.camY, s.y, F.camLagPerS, dt); }
    const A = s.path.frame(s.d), B = s.path.frame(s.d + F.camAheadM * k);
    const base = vadd(vadd(A.p, A.r, s.camX * fk), A.u, s.camY * fk);
    // sit behind along a blend of here and ahead so bends read early
    const f = vnorm(vadd(A.f, B.f, 0.6));
    let pos = vadd(vadd(base, f, -back), A.u, F.camUpM * k * (g.aspect < 1 ? 1.5 : 1));
    if (s.ground !== false) { const gy = typeof s.ground === 'number' ? s.ground : g.world.ground(pos.x, pos.z); if (pos.y < gy + 2 * k) pos = v3(pos.x, gy + 2 * k, pos.z); }
    c.pos = pos; c.at = vadd(vadd(B.p, B.r, s.camX * 0.9), B.u, s.camY * 0.9 + 1.2 * k);
    c.fov = (o.fov || F.fovDeg) + (SWITCH.lensKick ? s.kick * F.fovBoostDeg * m : 0);
    c.roll = -s.bank * F.camRollRad * 1.6 * m;
  },
  cockpitCam(g, s, c, dt) {
    const k = s.k, m = motion(g), A = s.path.frame(s.d), B = s.path.frame(s.d + 60 * k);
    c.pos = vadd(vadd(vadd(A.p, A.r, s.x), A.u, s.y + 0.6 * k), A.f, 2 * k);
    c.at = vadd(vadd(B.p, B.r, s.x + s.vx * 0.25), B.u, s.y + s.vy * 0.25);
    c.fov = (s.o.fov || 68) + (SWITCH.lensKick ? s.kick * F.fovBoostDeg * m : 0);
    c.roll = -s.bank * 0.35 * m;
  },

  steer(g, s, dt, I) {
    const top = s.bw * F.steerK;
    let [ix, iy] = I.device === 'keys' || g.auto ? [I.x, I.y] : shapeStick(I.x, I.y, F.stickCurve);
    // dragging with a mouse or a spare finger steers too
    if (I.lx || I.ly) { s.dragX = clamp(s.dragX + I.lx * F.dragK, -1, 1); s.dragY = clamp(s.dragY - I.ly * F.dragK, -1, 1); s.dragT = 0.25; }
    else if ((s.dragT -= dt) < 0) { s.dragX = damp(s.dragX, 0, 8, dt); s.dragY = damp(s.dragY, 0, 8, dt); }
    if (!ix && !iy) { ix = s.dragX; iy = s.dragY; }
    let tx = ix * top, ty = iy * top * F.climbK;
    if (s.roll > 0) { tx += s.rollDir * (F.rollShiftK * s.bw) / F.rollS * (s.rollPush ? 0.8 : 0); }
    // a gentle pull into the next ring
    if (SWITCH.magnetism && !g.auto) {
      const r = s.next;
      if (r && r.kind === 'ring') {
        const ahead = (r.d - s.d) / s.vel, dx = r.x - s.x, dy = r.y - s.y, m = Math.hypot(dx, dy);
        const pull = F.ringMagnetK * (g.assist ? 3 : isTouch(I) ? 1.8 : 1) * (ix || iy ? 0.5 : 1);
        if (ahead < 0.9 && ahead > 0 && m < r.r * (g.assist ? 3 : 1.8)) { tx += dx / Math.max(0.25, ahead) * pull; ty += dy / Math.max(0.25, ahead) * pull; }
      }
    }
    const acc = (v, t) => top / (Math.abs(t) < 0.01 ? F.stopS : v * t < 0 ? F.accelS / F.turnK : F.accelS) * dt;
    s.vx = approach(s.vx, tx, acc(s.vx, tx)); s.vy = approach(s.vy, ty, acc(s.vy, ty));
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (Math.abs(s.x) > s.bw) { if (Math.abs(s.vx) > top * 0.6 && s.T.tunnel && gate(s, 'scrape', 0.8)) { g.sfx('clang', { vol: 0.3, rate: 1.3 }); cue(s, 'scrape', { side: Math.sign(s.x) }); } s.x = clamp(s.x, -s.bw, s.bw); s.vx *= 0.5; }
    if (Math.abs(s.y) > s.bh) { s.y = clamp(s.y, -s.bh, s.bh); s.vy *= 0.5; }
    s.bank = damp(s.bank, (s.vx / top) * F.bankRad, F.bankPerS, dt);
  },

  spawn(g, s, it) {
    const o = s.o, w = this.world(s, it.d, it.x, it.y), h = this.heading(s, it.d);
    if (it.kind === 'foe') it.p = temp(g, s, 'foe', { at: w, yaw: h.yaw, model: o.foe || 'fighter', scale: o.foeScale || 0.8 * Math.max(0.6, s.k) });
    else if (it.kind === 'rock' && (it.spec || (o.hazard && !plainRock(o.hazard)))) it.p = temp(g, s, 'rock', { at: w, yaw: h.yaw, shape: 'ball', mid: true, size: [it.r * 2, it.r * 2, it.r * 2], color: 0x6a6058, mat: 'rock', ...(it.spec || o.hazard) });
    else if (it.kind === 'ring' && o.ringModel) it.p = temp(g, s, 'ring', { at: w, yaw: h.yaw, model: o.ringModel, scale: it.r });
    else it.p = dressed(g, s, it.kind, { at: w, yaw: h.yaw, pitch: h.pitch, size: [it.r * 2, it.r * 2, it.r * 2], color: o.ringColor || s.T.ring });
    it.p.data.it = it;
  },

  bump(g, s, n, it) {
    if (s.mercy > 0) return false;
    s.hits++; s.wob = 1; s.streak = 0; s.vel *= 0.8;
    g.shake(FEEL.shakeHeavyK); stop(g, FEEL.stopMidS);
    cue(s, 'bump', { at: this.world(s, s.d, s.x, s.y) });
    if (s.chaser) s.chaser.gap = Math.max(0, s.chaser.gap - 0.25);
    if (s.quarry) s.quarry.gap = Math.min(1.3, s.quarry.gap + 0.12);
    for (const a of s.crew || []) a.do('bump', { upper: true });
    say(g, s, 'hit');
    if (!s.o.barks?.hit && s.hits % 2 === 0) quip(g, s, BUMPS);
    if (s.hits === 2) hint(g, s, 'Roll just before impact to slip through unharmed.');
    return damage(g, s, n, { sfx: it ? 'crash' : 'thud', why: 'Cut! That was our only spaceship.', fn: () => { g.fx('explode', { at: s.cabin ? this.world(s, s.d + 20, s.x, s.y) : s.ship, scale: 2 * s.k }); g.sfx('explode'); } });
  },

  update(g, s, dt, I) {
    const o = s.o, k = s.k, L = s.path.len;
    s.cool -= dt; s.roll -= dt; s.surge -= dt; s.wob = Math.max(0, s.wob - dt * 1.8);
    // roll
    if (use(I, 'b', s.roll < -F.rollCoolS) || (!s.canFire && use(I, 'a', s.roll < -F.rollCoolS))) {
      s.roll = F.rollS; s.rollDir = I.x ? Math.sign(I.x) : (s.x > 0 ? -1 : 1); s.rollPush = Math.abs(I.x) > 0.2;
      g.sfx('whoosh', { vol: 0.7 }); cue(s, 'roll'); say(g, s, 'roll');
    }
    // boost
    const wantB = s.canBoost && (I.down.c || I.hit.c);
    if (wantB && !s.boosting && s.boost > 0.15) { s.boosting = true; g.sfx('ignite', { vol: 0.5 }); say(g, s, 'boost'); }
    else if (I.hit.c && !s.boosting && s.canBoost) refuse(g, s);
    if (s.boosting && (!I.down.c || s.boost <= 0)) s.boosting = false;
    s.boost = clamp(s.boost + (s.boosting ? -F.boostDrainPerS : F.boostFillPerS) * dt, 0, 1);
    const target = s.speed * (s.boosting ? F.boostK : s.surge > 0 ? F.surgeK : 1);
    s.vel = damp(s.vel, target, 4, dt);
    s.kick = damp(s.kick, s.boosting ? 1 : s.surge > 0 ? 0.45 : 0, 5, dt);
    s.hum.set(0.3 + s.kick * 0.2, 0.9 + s.kick * 0.35);
    if (s.T.shake && o.shake !== false) g.trauma = Math.max(g.trauma, (o.shake ?? s.T.shake));

    s.next = null; for (const it of s.items) if (!it.done && it.kind === 'ring' && it.d > s.d) { s.next = it; break; }
    this.steer(g, s, dt, I);
    s.d += s.vel * dt;
    this.place(g, s);
    for (const e of s.events) if (!e.done && s.d / L >= e.at) { e.done = true; e.fn(g, s); }
    o.onK?.(g, s, Math.min(1, s.d / L));

    let lock = null, lockScore = 1e9;
    const see = Math.max(s.speed * F.seeS, 250 * k), catchK = F.ringCatchK * (g.assist ? 1.3 : 1) * (isTouch(I) ? 1.1 : 1);
    for (const it of s.items) {
      if (it.done) { if (it.p && !it.p.gone && it.gone !== undefined) { if (s.cabin) this.put(s, it.p, it.d, it.x, it.y); if (s.t > it.gone) it.p.remove(); } continue; }
      const ahead = it.d - s.d;
      if (it.kind === 'foe') {
        if (it.state === 'wait') { if (ahead > 0) continue; it.state = 'in'; it.d = s.d + (it.side > 0 ? -10 * k : s.speed * 4); it.hx = it.x; it.hy = it.y; it.from = it.side > 0 ? 'back' : 'front'; it.x = it.side * s.bw * 2.2; it.y = it.hy + s.bh; this.spawn(g, s, it); g.sfx('flyby', { vol: 0.4 }); }
        this.foe(g, s, it, dt);
        if (it.done) continue;
        const a = it.d - s.d, m = Math.hypot(it.x - s.x, it.y - s.y), lr = F.lockRM * k * (g.assist || I.device !== 'keys' ? 1.4 : 1);
        if (a > 5 * k && a < s.speed * F.lockRangeS && m < lr && m + a * 0.02 < lockScore) { lockScore = m + a * 0.02; lock = it; }
        continue;
      }
      if (!it.p) { if (ahead > see) continue; this.spawn(g, s, it); }
      else if (s.cabin) this.put(s, it.p, it.d, it.x, it.y);
      if (it.kind === 'rock' && it.d - s.d < s.vel * 1.2 && !it.warned && clearance(it.x, it.y, s, it.tall) < it.r + F.hurtRM * k) { it.warned = true; if (gate(s, 'warn', 1)) g.sfx('beep', { vol: 0.25, rate: 0.7 }); }
      if (ahead > 0) continue;
      it.done = true;
      const m = clearance(it.x, it.y, s, it.tall);
      if (it.kind === 'ring') {
        if (m < it.r * catchK) {
          const perfect = m < it.r * F.ringPerfectK * win(g);
          s.got++; s.streak++; it.hit = true; s.boost = clamp(s.boost + F.boostPerRingK, 0, 1);
          g.sfx('pickup', { vol: 0.6, rate: streakRate(s.streak - 1) });
          g.award(perfect ? 150 : 100, 'ring');
          if (perfect) { s.surge = F.surgeS; s.perfects = (s.perfects || 0) + 1; g.sfx('whoosh', { vol: 0.35, rate: 1.3 }); say(g, s, 'perfect'); }
          if (s.streak % 5 === 0) { bonus(g, s, 250, 'streak', 'perfect'); g.sfx('chime', { vol: 0.4 }); }
          if (s.quarry) s.quarry.gap -= 0.3 / Math.max(4, s.total);
          if (s.chaser) s.chaser.gap = Math.min(1, s.chaser.gap + 0.08);
          cue(s, 'ring', { it, perfect }); say(g, s, 'ring');
          it.gone = s.t + 0.6;
        } else { s.streak = 0; it.gone = s.t + 1; cue(s, 'ringMiss', { it }); say(g, s, 'miss'); flub(g, s, 'Follow the glowing trail into each ring.'); }
      } else if (it.kind === 'coin') {
        if (m < it.r * 1.5) { s.coins++; it.hit = true; g.award(25, 'coin'); g.sfx('coins', { vol: 0.3, rate: streakRate(s.coins % 8) }); cue(s, 'coin', { it }); it.p.remove(); say(g, s, 'coin'); }
        else it.gone = s.t + 0.8;
      } else if (it.kind === 'fix') {
        if (m < it.r * 1.4) { s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.35); g.sfx('powerUp', { vol: 0.5 }); toast(g, s, 'Duct tape! Hull patched.'); cue(s, 'fix', { it }); it.p.remove(); say(g, s, 'repair'); }
        else it.gone = s.t + 0.8;
      } else {
        const hitR = it.r * 0.85 + F.hurtRM * k;
        if (m < hitR && s.roll <= -0.1) {
          g.fx('explode', { at: this.world(s, it.d, it.x, it.tall ? s.y : it.y), scale: 1.2 * k }); cue(s, 'smash', { it });
          if (!it.tall) it.p.remove(); else it.gone = s.t + 1;
          if (this.bump(g, s, o.dmg || F.rockDmg, it)) return;
        } else {
          it.gone = s.t + 1.2;
          if (m < hitR + F.nearMissM * k) {
            s.nears++; g.sfx('flyby', { vol: 0.5, rate: 1.2 }); bonus(g, s, 75, 'near');
            if (s.roll > -0.1) { g.emit('rate', { r: 'good', streak: g.streak }); s.boost = clamp(s.boost + 0.2, 0, 1); }
            else if (s.nears % 3 === 1) quip(g, s, NEAR);
            cue(s, 'near', { it, side: Math.sign(it.x - s.x) }); say(g, s, 'near');
          }
        }
      }
    }

    // guns
    s.lock = lock;
    if (s.canFire && fire(I) && s.cool <= 0) {
      s.cool = o.gap || F.fireGapS; s.gun ^= 1; s.shots++;
      const side = (s.gun ? 1 : -1) * 1.6 * k;
      const b = { d: s.d + 3 * k, x: s.x + side, y: s.y - 0.5 * k, t: 0, tgt: lock, mine: true, v: s.vel + F.boltMps * Math.max(0.7, k) };
      b.p = this.world(s, b.d, b.x, b.y); s.bolts.push(b);
      g.sfx(o.sfx || 'laser', { vol: 0.35, rate: s.gun ? 1.05 : 0.97 });
      cue(s, 'fire', { side: s.gun });
    }
    if (this.bolts(g, s, dt)) return;
    this.wreck(g, s, dt);
    if (s.quarry && this.chase(g, s, dt)) return;
    if (s.ally) { const r = this.escort(g, s, dt); if (r !== undefined || s.cutT !== null || s.out) return r; }
    if (s.chaser) this.chased(g, s, dt);
    if (s.T.blasts && gate(s, 'blast', 0.7 + ((s.fxn * 7) % 5) * 0.15)) { const a = (s.fxn * 2.4) % 6.28; cue(s, 'blast', { d: s.d + s.speed * 2.5, x: Math.cos(a) * s.bw * 1.5, y: Math.sin(a) * s.bh * 1.5 }); if (s.fxn % 3 === 0) { g.sfx('explode', { vol: 0.3, rate: 0.8 }); g.shake(0.2); } }

    const c = g.cam.project(lock ? lock.p : this.world(s, s.d + 120 * Math.max(0.6, k), s.x, s.y));
    s.reticle = s.canFire ? { x: c.x, y: c.y, lock: !!lock } : null;
    s.marks = [];
    for (const it of s.items) if (it.kind === 'foe' && !it.done && it.p && it.wind > 0) s.marks.push({ at: it.p, kind: 'warn', edge: true });
    if (s.quarry) s.marks.push({ at: s.quarry.p, kind: 'target', edge: true });
    if (s.ally) s.marks.push({ at: s.ally.p, kind: 'ally', edge: true });
    this.hud(g, s);
    if (s.d >= L) {
      let score = (s.total ? (s.got / s.total) * 0.8 + 0.2 * health(s) : health(s)) + Math.min(0.08, s.nears * 0.02 + s.coins * 0.004);
      if (s.quarry) score = s.quarry.caught ? 0.6 + 0.4 * health(s) : clamp(1.2 - s.quarry.gap, 0.2, 0.8);
      if (s.ally) score = 0.5 * (s.ally.hp / s.ally.max) + 0.3 * (s.total ? s.got / s.total : 1) + 0.2 * health(s) + 0.1;
      if (s.quarry && !s.quarry.caught) { say(g, s, 'escaped'); if (o.mustCatch) return lose(g, s, 'Cut! They got away.', 0.3, () => {}); }
      say(g, s, 'end');
      if (o.ship) { s.d = Math.min(s.d, L); s.roll = -1; s.bank = s.wob = s.vx = s.vy = 0; this.place(g, s); return done(g, s, score, { t: 0 }); }
      return done(g, s, score, { t: 0.8, fn: () => { if (!s.cockpit && score > 0.55) { s.roll = F.rollS; s.rollDir = 1; g.sfx('whoosh'); } } });
    }
  },
  hud(g, s) {
    const o = s.o;
    s.bars = [healthBar(o.hpLabel || 'Hull', s.hp / s.maxHp), hpBar(o.distLabel || 'Distance', s.d / s.path.len, '#60b0ff')];
    if (s.quarry) s.bars[1] = hpBar(o.chaseLabel || 'Closing in', 1 - s.quarry.gap, '#ffc040');
    if (s.ally) s.bars.push(hpBar(o.allyLabel || 'Wingmate', s.ally.hp / s.ally.max, '#6dd0ff'));
    if (s.chaser) s.bars.push(hpBar(o.chaserLabel || 'Lead', s.chaser.gap, '#ff9040'));
    if (s.canBoost && s.bars.length < 3) s.bars.push(hpBar(o.boostLabel || 'Boost', s.boost, '#c890ff'));
    s.count = s.total ? `${s.got}/${s.total}` : '';
  },
  coast(g, s, dt) {
    s.roll -= dt; s.wob = Math.max(0, s.wob - dt); s.vx = damp(s.vx, 0, 4, dt); s.vy = damp(s.vy, 0, 4, dt); s.bank = damp(s.bank, 0, 4, dt);
    if (s.cutT !== null) { s.vel = damp(s.vel, s.speed * 0.3, 3, dt); s.wob = 1; }
    s.kick = damp(s.kick, 0, 3, dt); s.d += s.vel * dt; this.place(g, s); this.wreck(g, s, dt);
    s.bolts.length = 0;
    for (const it of s.items) if (it.p && !it.p.gone) { if (it.kind === 'foe' && !it.done) { it.d += s.vel * 1.3 * dt; this.put(s, it.p, it.d, it.x, it.y); } else if (s.cabin) this.put(s, it.p, it.d, it.x, it.y); }
    if (s.quarry) this.put(s, s.quarry.p, s.d + s.quarry.ahead, s.quarry.x, s.quarry.y);
    if (s.ally) this.put(s, s.ally.p, s.d + s.ally.ahead, s.ally.x, s.ally.y);
    if (s.chaser) this.put(s, s.chaser.p, s.d - s.chaser.back, s.x, s.y);
  },

  foe(g, s, it, dt) {
    const k = s.k, o = s.o; it.age += dt;
    const holdD = clamp(s.speed * F.foeHoldS, 60 * k, 160 * k) * (0.85 + (it.ph % 0.3));
    const stay = o.foeStay || F.foeStayS;
    let want = s.d + holdD, tx = it.hx + Math.sin(it.age * 0.9 + it.ph) * s.bw * 0.35, ty = it.hy + Math.cos(it.age * 0.7 + it.ph) * s.bh * 0.35;
    if (s.ally) { tx = lerp(tx, s.ally.x + it.side * 5 * k, 0.5); ty = lerp(ty, s.ally.y + 2 * k, 0.5); want = s.d + holdD * 0.8; }
    if (it.age > stay || s.d > s.path.len - s.speed) {
      if (it.state !== 'out') { it.state = 'out'; it.wind = 0; say(g, s, 'escaped'); }
      tx = it.side * s.bw * 4; ty = s.bh * 3; want = s.d + holdD * 2.5;
      if (it.age > stay + 1.6 || Math.abs(it.x) > s.bw * 3) { it.done = true; it.p.remove(); return false; }
    } else if (it.age > 1.2) it.state = 'fight';
    const px = it.x;
    it.d = damp(it.d + s.vel * dt, want, it.state === 'in' ? 1.8 : 1.2, dt);
    it.x = damp(it.x, tx, it.state === 'in' ? 2.2 : 1.6, dt); it.y = damp(it.y, ty, 1.6, dt);
    this.put(s, it.p, it.d, it.x, it.y);
    it.p.roll = damp(it.p.roll, clamp((it.x - px) / dt * 0.05 / k, -0.9, 0.9), 6, dt);
    if (it.flinch > 0) { it.flinch -= dt; it.p.roll += Math.sin(it.flinch * 50) * 0.3; }
    if (it.state !== 'fight' || o.foeFire === false) return false;
    if (it.wind > 0) {
      it.wind -= dt;
      if (it.wind <= 0) {
        const atAlly = s.ally && (it.n = (it.n || 0) + 1) % 3 !== 0;
        const T = F.foeBoltS * Math.max(0.85, win(g));
        const miss = (s.shotsAt = (s.shotsAt || 0) + 1) <= 1 && SWITCH.firstMiss;
        const b = { d: it.d, x: it.x, y: it.y, t: 0, T, d0: it.d - s.d, x0: it.x, y0: it.y, tx: s.x + (miss ? 5 * k * it.side : 0), ty: s.y, ally: atAlly, mine: false };
        b.p = this.world(s, b.d, b.x, b.y); s.bolts.push(b);
        g.sfx('laser', { vol: 0.3, rate: 0.7 });
      }
    } else if ((it.cd -= dt * g.diff.foe) <= 0) {
      const busy = s.items.filter(q => q.kind === 'foe' && q.wind > 0).length;
      if (busy < (SWITCH.tokens ? 1 + (g.diffI > 1 ? 1 : 0) : 9)) { it.wind = it.wind0 = F.foeWindS * Math.max(0.8, win(g)); it.cd = F.foeGapS * g.rand.range(0.8, 1.4); g.sfx('beep', { vol: 0.25, rate: 1.4 }); }
      else it.cd = 0.4;
    }
    return false;
  },

  bolts(g, s, dt) {
    const k = s.k;
    for (const b of s.bolts) {
      b.t += dt;
      if (b.mine) {
        const step = b.v * dt; b.d += step;
        if (b.tgt && !b.tgt.done) {
          const left = b.tgt.d - b.d, u = clamp(step / Math.max(step, left + step), 0, 1);
          b.x = lerp(b.x, b.tgt.x, u); b.y = lerp(b.y, b.tgt.y, u);
          if (left <= 0) { b.dead = true; this.hitFoe(g, s, b.tgt); }
        } else {
          for (const it of s.items) if (!it.done && Math.abs(it.d - b.d) < step && ((it.kind === 'foe' && it.p) || (it.kind === 'rock' && !it.tall)) && Math.hypot(it.x - b.x, it.y - b.y) < it.r * 1.3) {
            b.dead = true;
            if (it.kind === 'foe') this.hitFoe(g, s, it);
            else { cue(s, 'spark', { at: b.p }); if ((it.hp = (it.hp ?? 4) - 1) <= 0 && s.o.breakable !== false) { it.done = true; g.fx('explode', { at: it.p, scale: k }); g.sfx('explode', { vol: 0.4 }); g.award(50, 'rock'); cue(s, 'smash', { it }); it.p.remove(); } }
            break;
          }
        }
        if (b.t > 0.9) b.dead = true;
      } else {
        const u = b.t / b.T;
        if (b.ally) { b.tx = s.ally.x; b.ty = s.ally.y; }
        const end = b.ally ? s.ally.ahead : 0;
        b.d = s.d + lerp(b.d0, end, u); b.x = lerp(b.x0, b.tx, Math.min(1, u)); b.y = lerp(b.y0, b.ty, Math.min(1, u));
        if (u >= 1 && !b.passed) {
          b.passed = true;
          if (b.ally) { b.dead = true; s.ally.hp -= F.escortDmg * g.diff.hurt * (g.assist ? 0.6 : 1); s.ally.hurtT = 0.5; g.fx('sparks', { at: s.ally.p, scale: 3 * k }); g.sfx('thud', { vol: 0.4 }); say(g, s, 'allyHit'); }
          else if (Math.hypot(b.tx - s.x, b.ty - s.y) < F.foeBoltRM * k + F.hurtRM * k) {
            b.dead = true;
            if (s.roll > -0.1) { g.sfx('ricochet', { vol: 0.6 }); bonus(g, s, 100, 'deflect', 'good'); cue(s, 'deflect', { at: b.p }); say(g, s, 'deflect'); }
            else if (this.bump(g, s, s.o.foeDmg || F.boltDmg)) return true;
          }
        }
        if (u > 1.3) b.dead = true;
      }
      b.p = this.world(s, b.d, b.x, b.y);
    }
    s.bolts = s.bolts.filter(b => !b.dead);
    return false;
  },
  hitFoe(g, s, it) {
    it.hp--; it.flinch = 0.2; cue(s, 'spark', { at: { x: it.p.x, y: it.p.y, z: it.p.z } });
    if (it.hp > 0) { g.sfx('ricochet', { vol: 0.25, rate: 1.3 }); return; }
    it.done = true; it.wind = 0; s.kills++; if (s.canFire) s.got++;
    g.fx('explode', { at: it.p, scale: 1.6 * s.k }); g.sfx('explode', { vol: 0.7 }); g.award(200, 'foe'); g.shake(FEEL.shakeLightK);
    s.boost = clamp(s.boost + 0.2, 0, 1);
    // the wreck corkscrews away, trailing smoke
    s.wrecks.push({ p: it.p, d: it.d, x: it.x, y: it.y, vx: it.side * 14 * s.k, vy: -6 * s.k, t: 0, spin: it.side * 9 });
    if (g.rand() < 0.5) g.sfx('slideDown', { vol: 0.3 });
    if (s.kills % 3 === 0 && !s.o.barks?.kill) quip(g, s, KILLS);
    cue(s, 'kill', { at: { x: it.p.x, y: it.p.y, z: it.p.z } });
    s.last = it; say(g, s, 'kill');
  },
  wreck(g, s, dt) {
    if (!s.wrecks.length) return;
    s.wrecks = s.wrecks.filter(w => {
      w.t += dt; w.d += s.vel * 0.7 * dt; w.x += w.vx * dt; w.y += w.vy * dt; w.vy -= 10 * s.k * dt;
      this.put(s, w.p, w.d, w.x, w.y); w.p.roll += w.spin * dt; w.p.pitch -= w.t * 0.6;
      if (w.t > 0.9) { g.fx('explode', { at: w.p, scale: 2 * s.k }); g.sfx('pop', { vol: 0.4 }); cue(s, 'kill', { at: { x: w.p.x, y: w.p.y, z: w.p.z } }); w.p.remove(); return false; }
      return true;
    });
  },

  chase(g, s, dt) {
    const q = s.quarry, k = s.k, c = s.line(s.d + s.speed); q.t += dt;
    const tx = clamp(c.x * 0.6 + Math.sin(q.t * 0.8) * s.bw * 0.45, -s.bw * 0.8, s.bw * 0.8), ty = clamp(c.y * 0.6 + Math.sin(q.t * 1.1 + 1) * s.bh * 0.4, -s.bh * 0.8, s.bh * 0.8);
    const px = q.x; q.x = damp(q.x, tx, 1.5, dt); q.y = damp(q.y, ty, 1.5, dt);
    const m = Math.hypot(q.x - s.x, q.y - s.y); q.on = m < 6 * k * win(g) * (isTouch(s.I) ? 1.2 : 1);
    const pace = 25 / Math.max(10, s.path.len / s.speed);
    q.gap += ((q.on ? -F.chaseGainPerS : F.chaseLosePerS * g.diff.foe) - (s.boosting ? 0.04 : 0)) * pace * dt;
    q.gap = clamp(q.gap, 0, 1.3);
    if (q.on) { q.close += dt; if (q.close > 2) { q.close = 0; g.award(50, 'tail'); } }
    q.ahead = damp(q.ahead ?? 100 * k, (28 + q.gap * 110) * k, 2, dt);
    this.put(s, q.p, s.d + q.ahead, q.x, q.y); q.p.roll = damp(q.p.roll, clamp((q.x - px) / dt * 0.06, -0.7, 0.7), 5, dt);
    if (q.gap <= 0.02 && !q.caught) { q.caught = true; g.sfx('kaching', { vol: 0.6 }); g.award(500, 'caught'); say(g, s, 'caught'); if (s.o.endOnCatch !== false) s.d = Math.max(s.d, s.path.len); for (const e of s.events) if (!e.done) { e.done = true; e.fn(g, s); } }
    if (q.caught) q.gap = 0;
    return false;
  },
  escort(g, s, dt) {
    const a = s.ally, k = s.k; a.ahead = 55 * k;
    const c = s.line(s.d + a.ahead), px = a.x;
    a.x = damp(a.x, c.x * 0.7, 1.5, dt); a.y = damp(a.y, c.y * 0.7 - 1.5 * k, 1.5, dt); a.hurtT = (a.hurtT || 0) - dt;
    this.put(s, a.p, s.d + a.ahead, a.x, a.y); a.p.roll = damp(a.p.roll, clamp((a.x - px) / dt * 0.06, -0.6, 0.6), 5, dt) + (a.hurtT > 0 ? Math.sin(s.t * 40) * 0.2 : 0);
    if (a.hp <= 0) {
      if (s.o.soft || g.assist) { a.hp = a.max * 0.3; s.winds = (s.winds || 0) + 1; return; }
      a.hp = 0; return lose(g, s, 'Cut! The wingmate was supposed to survive.', 0.3, () => g.fx('bigExplode', { at: a.p, scale: s.k }));
    }
  },
  chased(g, s, dt) {
    const c = s.chaser, k = s.k;
    c.gap = clamp(c.gap + (s.boosting ? 0.1 : -0.025 * g.diff.foe) * dt, 0.05, 1);
    c.back = (14 + c.gap * 60) * k;
    this.put(s, c.p, s.d - c.back, s.x * 0.8 + 6 * k, s.y * 0.8 + 3 * k);
    if ((c.cd -= dt * g.diff.foe) <= 0 && c.gap < 0.8) {
      c.cd = 2.6; const b = { d: s.d - c.back, x: s.x, y: s.y, t: 0, T: 1.2 * Math.max(0.85, win(g)), d0: -c.back, x0: s.x + 6 * k, y0: s.y + 3 * k, tx: s.x, ty: s.y, mine: false, rear: true };
      b.p = this.world(s, b.d, b.x, b.y); s.bolts.push(b); g.sfx('alarm', { vol: 0.2 }); g.sfx('laser', { vol: 0.3, rate: 0.7 });
    }
  },

  bot(g, s, I, dt) {
    const k = s.k, look = s.vel * 1.3;
    let goal = null; const threats = [];
    for (const it of s.items) {
      if (it.done) continue;
      const a = it.d - s.d;
      if (it.kind === 'foe') { if (it.p && it.state !== 'out' && s.canFire && (!goal || goal.kind !== 'foe')) { if (!goal || goal.d - s.d > s.vel * 0.8) goal = it; } continue; }
      if (a < 0) continue;
      if (it.kind === 'rock') { if (a < look) threats.push(it); continue; }
      if (it.kind === 'fix' && s.hp > s.maxHp * 0.7) continue;
      if (it.kind === 'coin' && goal) continue;
      if (!goal || (goal.kind === 'foe' && a < s.vel * 0.8)) goal = it;
    }
    let tx = goal ? goal.x : 0, ty = goal ? goal.y : 0;
    if (s.quarry && (!goal || goal.d - s.d > s.vel)) { tx = s.quarry.x; ty = s.quarry.y; }
    for (const b of s.bolts) if (!b.mine && !b.ally && !b.passed) threats.push({ x: b.tx, y: b.ty, r: F.foeBoltRM * k, d: s.d + (1 - b.t / b.T) * b.T * s.vel });
    const danger = (x, y) => { let v = 0; for (const t of threats) { const m = clearance(t.x, t.y, { x, y }, t.tall) - (t.r + F.hurtRM * k + 1.5 * k); if (m < 0) v += (1 - m) * (1.5 - (t.d - s.d) / look); } return v; };
    if (threats.length && danger(tx, ty) > 0) {
      let best = 1e9, bx = tx, by = ty;
      for (let i = -4; i <= 4; i++) for (let j = -3; j <= 3; j++) {
        const x = i / 4 * s.bw, y = j / 3 * s.bh, c = danger(x, y) * 20 + Math.hypot(x - tx, y - ty) / k + Math.hypot(x - s.x, y - s.y) / k * 0.5;
        if (c < best) { best = c; bx = x; by = y; }
      }
      tx = bx; ty = by;
    }
    const g1 = 4 * k;
    I.x = clamp((tx - s.x) / g1, -1, 1); I.y = clamp((ty - s.y) / g1, -1, 1);
    if (s.canFire && s.lock) I.down.a = true;
    if (threats.some(t => t.d - s.d < s.vel * 0.25 && clearance(t.x, t.y, s, t.tall) < t.r + F.hurtRM * k) && s.roll < -F.rollCoolS) I.press('b');
    if (s.quarry && s.boost > 0.3 && s.quarry.on) I.down.c = true;
  },
  end(g, s) {
    sweep(s); s.ship.roll = 0;
    if (s.hid) s.ship.show();
    if (s.hyper0 !== undefined) s.ship.set('hyper', s.hyper0);
    for (const a of s.crew || []) a.roll = 0;
    if (s.cabin && g.cam.mode === 'drive') { g.cam.shot({ pos: s.eye0, at: s.at0, fov: s.fov0 }); }
    else if (!s.cabin && s.o.ship && g.cam.mode === 'drive' && !s.o.keepCam) {
      // stay with the ship rather than staring at empty space
      const sh = s.ship, off = vsub(g.cam.pos, sh), at = vsub(g.cam.at, sh), fov = g.cam.fov;
      if (!s.cockpit) g.cam.drive(c => { c.pos = vadd(sh, off); c.at = vadd(sh, at); c.fov = fov; c.roll = 0; });
    }
  },
});

const variant = (mode, extra) => ({ ...fly, init(g, s, o) { return fly.init.call(this, g, s, { mode, ...extra, ...o }); } });
// Same id underneath, so inverted flight and the shared dressing apply.
export const chase = variant('chase', { rings: 8, hazards: 8, fire: false, len: 1800 });
export const escort = variant('escort', { rings: 6, hazards: 6, len: 2000 });
export const cockpit = variant('run', { cockpit: true });
