// The running order of the opening. One clock drives the cameras, the doctor, the sound and everything drawn,
// so that any moment of it can be worked out from its time alone. Nothing here touches a renderer.
import { clamp, lerp, smooth, EASE } from '../../core/util.js';
import { T } from './tuning.js';

// Where each place stands in the one set. Only the place in shot is drawn.
export const PLACES = { sky: [0, 0, 1600], roofs: [-900, 0, 0], gate: [0, 0, 0], watch: [0, 0, -600], spirals: [0, 0, -1200], hotel: [900, 0, 0] };

// Measurements shared by the builders and the cameras, each in its own place's frame.
export const L = {
  skyHalf: 1500,                                   // half the width of the lit ground
  railY: 17, railZ: -6,                           // the elevated railway
  trainPassSec: 3.6,                               // when its engine crosses in front of the camera
  stand: [0, 0, 0], doorX: 24, doorZ: -10, doorW: 4.2, doorH: 5.6,
  dialR: 1, subY: -0.5, subR: 0.3,                // the watch is built large; its dial has radius 1
  winY: 30, winR: 0.62,                            // the round window of the hotel
};

// What the view tells the cameras. Without a view these stay as they are.
export const live = { aspect: 16 / 9, motion: 1, shake: 1, flash: 1, head: null };

const V = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const seg = (t, a, b) => smooth((t - a) / (b - a));
const calm = () => T.calmMotion + (1 - T.calmMotion) * live.motion;
const tilt = r => (T.on.roll ? r * calm() : 0);
const held = (p, t, k = 1) => {
  if (!T.on.handheld || !k) return p;
  const a = T.handheldM * k * live.motion, f = t * T.handheldHz * 6.283;
  return [p[0] + Math.sin(f) * a + Math.sin(f * 2.3) * a * 0.3, p[1] + Math.sin(f * 1.37 + 1) * a, p[2] + Math.cos(f * 0.83) * a * 0.5];
};
// 0 on a wide screen, 1 on a phone held upright.
export const upright = (aspect = live.aspect) => clamp((1.3 - aspect) / 0.8, 0, 1);
// The vertical field of view the rig will really use for a requested one.
export const shown = (fov, aspect = live.aspect) => (aspect < 1.3 ? Math.min(95, fov * (1 + (1.3 - aspect) * 0.75)) : fov);
// Distance at which a box w wide and h high fills the frame.
export function fitDist(w, h, fov, aspect = live.aspect) {
  const k = Math.tan(shown(fov, aspect) * Math.PI / 360);
  return Math.max(h / 2 / k, w / 2 / (k * aspect));
}

// A smooth path through keys [[t, [x, y, z]], ...], keeping its speed through each.
export function path(keys) {
  const n = keys.length;
  const tan = keys.map((k, i) => {
    const a = keys[Math.max(0, i - 1)], b = keys[Math.min(n - 1, i + 1)], d = b[0] - a[0] || 1;
    return k[1].map((_, j) => (b[1][j] - a[1][j]) / d);
  });
  return t => {
    if (t <= keys[0][0]) return keys[0][1].slice();
    if (t >= keys[n - 1][0]) return keys[n - 1][1].slice();
    let i = 0; while (t > keys[i + 1][0]) i++;
    const [t0, p] = keys[i], [t1, q] = keys[i + 1], d = t1 - t0, u = (t - t0) / d, u2 = u * u, u3 = u2 * u;
    const h0 = 2 * u3 - 3 * u2 + 1, h1 = (u3 - 2 * u2 + u) * d, h2 = 3 * u2 - 2 * u3, h3 = (u3 - u2) * d;
    return p.map((v, j) => h0 * v + h1 * tan[i][j] + h2 * q[j] + h3 * tan[i + 1][j]);
  };
}

// ---------------------------------------------------------------- the doctor
// Where he is and what his body is doing at time t of the reel.
export function doctor(t) {
  const s = shotAt(t), u = t - s.at;
  const o = { show: s.place === 'gate', p: L.stand.slice(), yaw: 0, speed: 0, gait: 'limp', stoop: 0, hold: 0, watch: false, look: null, mood: 'anxious', breath: 0.5 };
  const ahead = (yaw, pitch, d = 3) => [o.p[0] + Math.sin(yaw) * Math.cos(pitch) * d, 1.55 + Math.sin(pitch) * d, o.p[2] + Math.cos(yaw) * Math.cos(pitch) * d];
  const inHand = () => [o.p[0] + 0.02, 1.25, o.p[2] + 0.9];
  if (s.id === 'rise') {
    // he comes on hunched, slows, and straightens
    const T1 = T.riseAtSec + 0.4, v = 1.5 * T.approachM / T1, q = clamp(u / T1, 0, 1);
    o.p[2] = -T.approachM * (1 - q) ** 1.5; o.p[0] = -0.25 * (1 - q);
    o.speed = q < 1 ? v * Math.sqrt(1 - q) : 0; if (o.speed < 0.2) o.speed = 0;
    const up = seg(u, T.riseAtSec, T.riseAtSec + T.riseDurSec), draw = seg(u, T.drawAtSec, T.drawAtSec + T.drawDurSec);
    o.stoop = 1 - up; o.yaw = lerp(0.12, -0.15, up);
    o.breath = 1 - up * 0.5; o.hold = draw; o.watch = u > T.drawAtSec + 0.2;
    o.mood = u < T.riseAtSec ? 'weary' : 'anxious';
    if (up > 0.5) o.look = draw > 0.25 ? inHand() : u < T.riseAtSec + 1.2 ? ahead(-0.4, 0.02) : ahead(0.1, 0.08);
  } else if (s.id === 'glance') {
    const go = seg(u, 2.3, 3.2);
    o.hold = 1 - seg(u, 0.05, 0.6); o.watch = u < 0.45; o.mood = 'fear'; o.breath = 0.8;
    o.yaw = -0.15 - 0.2 * seg(u, 0.4, 1.0) + 0.7 * seg(u, 1.5, 2.2) + 2.2 * go;
    o.look = u < 0.3 ? inHand() : u < 1.5 ? ahead(-0.95, 0.03) : u < 2.5 ? ahead(0.9, -0.05) : null;
    o.stoop = 0.3 * go;
    if (go > 0) { o.p[2] -= 0.5 * go * go; o.p[0] += 0.15 * go; o.speed = 1.6 * go; }
  } else if (s.id === 'doors') {
    o.yaw = Math.PI; o.speed = T.hurryMps; o.gait = 'walkFast'; o.mood = 'urgent'; o.stoop = 0.4;
    o.p = [L.doorX + 0.06 * Math.sin(u * 2), 0, L.doorZ + 1.8 - T.hurryMps * u];
  }
  return o;
}
// How far the iron doors stand open.
export const doorsOpen = t => { const s = SHOT.doors, u = t - s.at; return u < 0 ? 0 : lerp(T.doorsAjar, 1, EASE.out(clamp((u - 0.3) / T.doorsOpenSec, 0, 1))); };

// ---------------------------------------------------------------- the watch
// Seconds past 11:59 shown by the watch, and the same with the jump of each tick.
export const watchTime = t => T.watchStartSec + (t - SHOT.watch.at) - 0.4;
export function tickAngle(sec) {
  const n = Math.floor(sec), u = (sec - n) / T.tickSec;
  if (u >= 8) return n;
  const k = u < 1 ? u * (1 + T.tickOvershoot) : 1 + T.tickOvershoot * Math.exp(-(u - 1) * 1.1) * Math.cos((u - 1) * 2.4);
  return n - 1 + k;
}

// ---------------------------------------------------------------- cameras
const down = path([[0, [0.4, 80, 34]], [0.14, [0.3, 68, 31]], [0.3, [0.2, 52, 27]], [0.45, [0, 34, 20]], [0.6, [0, 19.4, 10]], [0.7, [0, 13.6, 2]], [0.85, [-0.2, 11.4, -5]], [1, [-0.3, 10.6, -10]]]);
const downAt = path([[0, [0, 76, -30]], [0.14, [0, 66, -30]], [0.3, [0, 53, -40]], [0.45, [0, 36, -40]], [0.6, [0, 19.8, -40]], [0.7, [0, 14, -40]], [0.85, [0, 12.2, -40]], [1, [0, 11.8, -40]]]);
const crane = path([[0, [0, L.winY + 13, 78]], [0.5, [0, L.winY + 4, 44]], [0.72, [0, L.winY + 1, 20]], [0.85, [0.2, L.winY + 0.15, 9.5]], [1, [0, L.winY, 1.4]]]);
const craneAt = path([[0, [0, L.winY + 3, 0]], [0.5, [0, L.winY - 0.5, 0]], [0.72, [0, L.winY - 0.3, 0]], [0.85, [0.2, L.winY, 0]], [1, [0, L.winY, -2]]]);

const headOr = (d, guess) => (live.head ? live.head.slice() : [d.p[0] + guess[0], guess[1], d.p[2] + guess[2]]);

const CAMS = {
  stars(u, k) {
    const e = u * 0.6 + smooth(u) * 0.4, h = lerp(T.starsHighM, T.starsLowM, e), z = lerp(-T.starsDriftM / 2, T.starsDriftM / 2, e);
    return { pos: [0, h, z + 0.01], at: [0, 0, z], fov: 40, ap: 0, roll: tilt(lerp(-0.06, 0.04, e)) };
  },
  descent(u, k) {
    const p = down(u), a = downAt(u);
    return { pos: p, at: a, fov: 40, ap: 0, roll: tilt(Math.sin(u * 3.1) * 0.02) };
  },
  rise(u, k, t) {
    // a long lens that hardly moves while he comes up into it
    const d = doctor(t), w = upright(), e = smooth(u);
    const p = [0.05, lerp(1.42, 1.5, e), lerp(2.3, 1.95, e) + w * 0.4];
    return { pos: held(p, t, 0.5), at: [0, lerp(1.42, 1.53, e) - 0.1 * seg(k, T.drawAtSec, T.drawAtSec + 1.2), 0], fov: lerp(23, 28, seg(k, T.drawAtSec, T.drawAtSec + 1.2)), ap: 0.5, focus: p[2] - d.p[2] };
  },
  watch(u, k, t) {
    const w = upright(), fov = 28, d = fitDist(lerp(3.6, 2.9, w), 2.6, fov) * lerp(1.05, 0.97, u);
    const c = [lerp(0.05, 0.1, w), -0.05, 0], a = lerp(0.12, 0.04, u);
    return { pos: held([c[0] + Math.sin(a) * d, 0.08 * d, Math.cos(a) * d], t, 3), at: c, fov, ap: 0.5, roll: tilt(0.08) };
  },
  dial(u, k, t) {
    const w = upright(), fov = 26, d = fitDist(lerp(0.95, 0.7, w), 0.52, fov) * lerp(1.05, 0.96, u), c = [lerp(-0.17, -0.04, w), L.subY + 0.14, 0];
    return { pos: held([c[0] - 0.08 * d, c[1] - 0.04 * d, d], t, 1.2), at: c, fov, ap: 0.5, roll: tilt(0.1) };
  },
  palm(u, k, t) {
    const w = upright(), fov = 28, d = fitDist(lerp(4.8, 3.4, w), 3.3, fov) * lerp(1, 1.05, u), a = lerp(-0.12, -0.06, u), c = [lerp(-0.3, 0.2, w), 0.0, 0];
    return { pos: held([c[0] + Math.sin(a) * d, c[1] - 0.06 * d, Math.cos(a) * d], t, 3), at: c, fov, ap: 0.6, roll: tilt(0.12) };
  },
  glance(u, k, t) {
    const d = doctor(t), h = headOr(d, [0, 1.6, 0.08]), w = upright();
    const at = [lerp(0, h[0], 0.5), lerp(1.54, h[1] - 0.05, 0.6), lerp(0.05, h[2], 0.5)];
    const dist = lerp(1.9, 1.75, smooth(u)) + w * 0.4;
    return { pos: held([0.12, 1.5, dist], t, 0.6), at, fov: 23, ap: 0.6 };
  },
  doors(u, k, t) {
    const d = doctor(t), z = Math.max(d.p[2], L.doorZ - 4), cz = L.doorZ + lerp(2.8, 1.5, u);
    return { pos: held([L.doorX + 0.1, 0.35, cz], t, 1.5), at: [L.doorX, lerp(1.4, 1.6, u), L.doorZ - 1], fov: 62, ap: 0.15, focus: Math.max(1, cz - z) };
  },
  spirals() { return { pos: [0, 0, 10], at: [0, 0, 0], fov: 40, ap: 0 }; },
  hotel(u, k) {
    return { pos: crane(u), at: craneAt(u), fov: lerp(30, 40, seg(u, 0.6, 1)), ap: 0 };
  },
};

export const ORDER = [['stars', 'sky'], ['descent', 'roofs'], ['rise', 'gate'], ['watch', 'watch'], ['dial', 'watch'], ['palm', 'watch'], ['glance', 'gate'], ['doors', 'gate'], ['spirals', 'spirals'], ['hotel', 'hotel']];
export const SHOTS = [];
export const SHOT = {};
let total = 0;
ORDER.forEach(([id, place], i) => { const s = { id, place, i, at: total, dur: T[id + 'Sec'] }; s.end = total += s.dur; SHOTS.push(s); SHOT[id] = s; });
export const LENGTH = total;

export function shotAt(t) { for (const s of SHOTS) if (t < s.end) return s; return SHOTS[SHOTS.length - 1]; }
export const world = (place, p) => { const o = PLACES[place]; return [o[0] + p[0], o[1] + p[1], o[2] + p[2]]; };

// The view at time t, in the frame of its place.
export function viewAt(t, s = shotAt(t)) {
  const k = clamp(t - s.at, 0, s.dur);
  return CAMS[s.id](k / s.dur, k, s.at + Math.min(k, s.dur - 1e-4));
}
export function cameraAt(t, s = shotAt(t)) {
  const v = viewAt(t, s);
  return { ...v, pos: world(s.place, v.pos), at: world(s.place, v.at) };
}

// How dark the picture is.
export function fadeAt(t) {
  const s = shotAt(t), u = t - s.at, left = s.end - t;
  if (t >= LENGTH) return 1;
  if (s.id === 'stars') return 1 - smooth(u / T.fadeInSec);
  if (s.id === 'doors') return 1 - smooth(left / T.doorsFadeSec);
  if (s.id === 'spirals') return 1 - smooth(left / T.spiralsFadeSec);
  if (s.id === 'hotel') return Math.max(1 - smooth(u / T.hotelFadeInSec), 1 - smooth(left / T.fadeOutSec));
  return 0;
}

// Where the engine of the train is along the railway.
export const trainX = t => (t - SHOT.descent.at - L.trainPassSec) * T.trainMps;

// ---------------------------------------------------------------- sound
// [shot, seconds in, what, ...]. Loops are listed apart and follow the clock.
function cues() {
  const C = [];
  const sfx = (s, k, id, vol = 1, rate) => C.push({ t: SHOT[s].at + k, sfx: id, vol, rate });
  const set = (s, k, o) => C.push({ t: SHOT[s].at + k, ...o });
  set('stars', 0, { music: 'dread', amb: 'space', heat: 0 });
  sfx('stars', 0.6, 'clockTickBig', 0.5);
  sfx('stars', 3.4, 'clockTickBig', 0.4);
  sfx('stars', T.starsSec - 1.2, 'wind', 0.7);
  set('descent', 0, { amb: 'rooftop', heat: 0.3 });
  sfx('descent', L.trainPassSec - 2.4, 'trainPass', 0.8);
  sfx('descent', L.trainPassSec - 1.6, 'trainHorn', 0.3);
  set('descent', L.trainPassSec, { shake: T.trainShake });
  sfx('descent', T.descentSec - 0.5, 'hiss', 0.5);
  set('rise', 0, { amb: 'alley', heat: 0.45 });
  sfx('rise', 0.6, 'breath', 0.6);
  sfx('rise', T.riseAtSec + 0.2, 'cloth', 0.8);
  sfx('rise', T.drawAtSec + 0.1, 'keys', 0.35);
  sfx('rise', T.drawAtSec + 0.7, 'click', 0.9);
  // each tick falls where the hand jumps
  const first = Math.ceil(watchTime(SHOT.watch.at)), last = Math.floor(watchTime(SHOT.palm.end));
  for (let n = first; n <= last; n++) {
    const t = SHOT.watch.at + (n - T.watchStartSec) + 0.4;
    if (t >= SHOT.palm.end - 0.05) break;
    const close = shotAt(t).id === 'dial';
    C.push({ t, sfx: 'clockTick', vol: T.tickVol * (close ? 1.4 : 1.1), rate: n % 2 ? 1.06 : 1 });
    if (close) C.push({ t, sfx: 'clockTickBig', vol: T.bigTickVol });
  }
  set('glance', 0, { heat: 0.7 });
  sfx('glance', 0.45, 'click', 0.8, 0.9);
  sfx('glance', 2.4, 'cloth', 0.8);
  for (let k = 0.1; k < T.doorsSec - 0.3; k += 0.36) sfx('doors', k, 'stepMetal', 0.8);
  sfx('doors', 0.3, 'door', 1);
  sfx('doors', 0.35, 'creak', 0.7, 0.8);
  sfx('spirals', 0.05, 'doorClose', 1, 0.85);
  set('spirals', 0, { amb: 'silence', heat: 0.8 });
  sfx('spirals', 0.5, 'bellToll', 0.8);
  sfx('spirals', 2.9, 'bellToll', 0.7);
  set('hotel', 0, { amb: 'rooftop', heat: 0.5 });
  sfx('hotel', 0.4, 'clockChime', 0.6);
  sfx('hotel', T.hotelSec - 3.2, 'riser', 0.5);
  sfx('hotel', T.hotelSec - 0.35, 'clockStop', 0.7);
  return C.sort((a, b) => a.t - b.t);
}
export const CUES = cues();

// Held sounds and how loud each is at time t.
export function loopsAt(t) {
  const o = {}, s = shotAt(t);
  if (!T.on.loops || t >= LENGTH) return o;
  if (s.id === 'stars') { const k = seg(t, T.starsSec - 3, T.starsSec); if (k > 0.02) o.wind = [T.windVol * k, 0.5]; }
  if (s.id === 'descent') { o.wind = [T.windVol, 0.6]; const d = Math.abs(t - s.at - L.trainPassSec - 1); const k = 1 - seg(d, 1, 3.5); if (k > 0.02) o.train = [T.trainVol * k, 0.7]; }
  if (s.id === 'rise' || s.id === 'glance' || s.id === 'doors') o.steam = [T.steamVol, 0.4];
  if (s.place === 'watch') o.steam = [T.steamVol * 0.3, 0.2];
  if (s.id === 'glance' || s.id === 'doors') o.clock = [T.clockVol, 0.5];
  if (s.id === 'hotel') o.wind = [T.windVol * 0.6, 0.3];
  return o;
}

// ---------------------------------------------------------------- running it
function apply(g, c) {
  if (c.sfx) g.emit('sfx', { id: c.sfx, vol: c.vol, rate: c.rate });
  if (c.music) g.music = c.music;
  if (c.amb) g.amb = c.amb;
  if (c.heat !== undefined) g.intensity = c.heat;
  if (c.shake && T.on.shake && !g.fast) g.shake(c.shake);
}

export function seek(g, t) {
  const r = g.reel ||= { t: 0, i: 0, shot: null, done: false };
  if (t < r.t) { r.i = 0; while (r.i < CUES.length && CUES[r.i].t < t) { const c = CUES[r.i++]; if (!c.sfx && !c.shake) apply(g, c); } }
  r.t = Math.min(t, LENGTH);
  while (r.i < CUES.length && CUES[r.i].t <= t) apply(g, CUES[r.i++]);
  const s = shotAt(r.t);
  if (s !== r.shot || (!g.cam.shot && !g.fast)) {
    r.shot = s;
    g.exec({ cam: { reel: s.id, dur: s.dur, light: false, fn: g2 => cameraAt(g2.reel ? g2.reel.t : 0, s) } });
  }
  g.fade = fadeAt(r.t);
  const a = g.actors.get('schreber');
  if (a) {
    const d = doctor(r.t), was = a.show;
    a.driven = true; a.fixed = true; a.show = d.show;
    a.p[0] = d.p[0]; a.p[1] = d.p[1]; a.p[2] = d.p[2]; a.yaw = d.yaw; a.speed = d.speed; a.walkGait = d.gait; a.gait = d.gait;
    a.lookAt = d.look; a.mood = a.baseMood = d.mood;
    if (d.show && (!was || a.reelShot !== s.id)) a.warped++;
    a.reelShot = s.id;
  }
  return r;
}

// The one command of the cut.
export const play = g => {
  g.reel = null;
  if (g.fast) { finish(g); return null; }
  seek(g, 0);
  return dt => {
    if (g.fast) { finish(g); return true; }
    seek(g, g.reel.t + dt);
    if (g.reel.t >= LENGTH) { g.reel.done = true; g.fade = 1; return true; }
    return false;
  };
};
function finish(g) {
  const r = g.reel ||= { t: 0, i: 0, shot: null, done: false };
  r.t = LENGTH; r.i = CUES.length; r.done = true; g.fade = 1; g.intensity = 0;
}
