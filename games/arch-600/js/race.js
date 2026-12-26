import { tuning } from './tuning.js';

export const STEP = 1 / 120;
export const IMPACT_TIME = .75;
export const ROPE_BARS = 30;
export const ROPE_DROP = 2.5;
export const isRoped = bar => bar <= ROPE_BARS;
export const laneX = lane => lane * 1.05;
export const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => (t = clamp(t), t * t * (3 - 2 * t));
export const GAP = .52;
const G = 9.81, START_ANGLE = -.42;
export const zAt = bar => (300 - bar) * GAP;
export const height = bar => 216 - 66 * ((bar - 300) / 300) ** 2;
export const slope = bar => Math.atan(132 * (300 - bar) / (300 * 156));
export const exposure = bar => 1 - ((bar - 300) / 300) ** 2;
export const clock = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(Math.floor(ms / 10) % 100).padStart(2, '0')}`;
export const limbs = ['q', 'w', 'o', 'p'];
const spacing = bar => GAP / Math.cos(slope(bar));
const joint = angle => ({ angle, velocity: 0 });
function body() {
  return { angle: START_ANGLE, omega: 0, pitch: -.16, spin: 0, strain: 0,
    arms: [joint(-1.25), joint(-1.25)], legs: [joint(-.45), joint(-.45)],
    keys: { q: false, w: false, o: false, p: false }, handoff: null, lastPushSec: 0 };
}
export function race() {
  return { bar: 0, elapsed: 0, time: 0, held: 0, started: false, finished: false,
    ...body(), sway: 0, wind: 0, move: null, contact: null, next: 0,
    grip: [100, 100], tape: [100, 100], chalk: null, fall: null,
    combo: 0, chain: 0, best: 0, dynos: 0, events: [] };
}

export function clearInput(r) {
  for (const k of limbs) r.keys[k] = false;
  r.handoff = null;
  r.lastPushSec = r.time;
  if (r.move) delete r.move.chalkUntilSec;
}

// Only a switch from an extended cross-body stroke can bridge a catch.
// The pads always report real fingers; the outgoing wrist finishes its sweep
// only while the incoming arm is held. No extra reach or snap to the bar.
const pulling = (r, h) => r.keys[limbs[h]] || (h === r.next && !!r.handoff);
function switchArm(r, hand, pressed) {
  if (!pressed) {
    // Only the outgoing hand can lift early. After contact either lift ends the overlap.
    if (hand === r.handoff?.to || hand !== r.next) r.handoff = null;
    return;
  }
  const { enabled, graceSec, minReachRad, minKickRad } = tuning.handoff;
  if (!enabled || r.handoff || r.move || r.chalk || r.strain || r.omega <= 0) return;
  if (hand === r.next && !r.keys[limbs[1 - hand]]) return;
  if (r.arms[1 - hand].angle > minReachRad && r.legs[hand].angle > minKickRad) {
    r.handoff = { to: hand, untilSec: r.time + graceSec };
  }
}

function chalk(r) {
  r.started = true;
  r.handoff = null;
  r.chalk = { hand: r.next, t: 0 };
  r.events.push('chalk');
}

// Chalk is a tap, not a hold. A queued tap belongs only to this flight.
export const chalkQueued = r => r.move?.chalkUntilSec != null && r.time <= r.move.chalkUntilSec;

export function input(r, key, pressed = true) {
  if (r.finished || r.fall) return;
  if (key === 'chalk' && pressed && !r.chalk) {
    if (!r.move) chalk(r);
    else if (tuning.chalkBuffer.enabled) r.move.chalkUntilSec = r.time + tuning.chalkBuffer.windowSec;
    return;
  }
  const i = limbs.indexOf(key);
  if (i < 0 || r.keys[key] === pressed) return;
  r.keys[key] = pressed;
  if (i < 2) switchArm(r, i, pressed);
  if (!pressed) return;
  r.started = true;
  r.lastPushSec = r.time;
  // A fresh reach or re-kick brakes the returning limb immediately. Keep
  // positive momentum and leave the spring (not the press) to set the pose.
  const j = i < 2 ? r.arms[i] : r.legs[i - 2], response = tuning.reversal;
  const impulse = i < 2 ? response.armImpulseRadPerSec : response.legImpulseRadPerSec;
  j.velocity = Math.min(response.maxImpulseRadPerSec, j.velocity + impulse);
  if (response.enabled) j.velocity = Math.max(response.minForwardRadPerSec, j.velocity);
  r.events.push(i < 2 ? 'reach' : 'kick');
}

export const flightProgress = m => clamp(m.age / m.duration);
export function timing(r) {
  if (r.move) {
    const pos = flightProgress(r.move);
    return { pos, low: 0, high: pos, ready: false, perfect: false };
  }
  // The meter describes the moving shoulder, not a button-press deadline.
  const center = .32 - .11 * exposure(r.bar), half = mix(.26, .16, r.bar / 600);
  const error = Math.abs(r.angle - center);
  const ready = !r.finished && !r.fall && !r.chalk && r.omega > 0 && error <= half;
  return { pos: .5 + r.angle * .5, low: .5 + (center - half) * .5, high: .5 + (center + half) * .5,
    sweetLow: .5 + (center - half / 3) * .5, sweetHigh: .5 + (center + half / 3) * .5,
    ready, perfect: ready && error <= half / 3 };
}

// Sagittal plane, metres along and normal to the arch. The renderer, catch
// sweep and remote seats all use these same shoulder and fingertip positions.
export function joints(p) {
  const x = p.length * Math.sin(p.a), y = -p.length * Math.cos(p.a) + p.lift;
  const hands = [p.armL, p.armR].map((angle, h) => {
    const free = h ? p.right : p.left;
    if (!free) return { x: 0, y: 0 };
    // The opposite hip opens the chest; a limp lower body leaves the elbow bent.
    const arch = ease(((h ? p.legL : p.legR) + .45) / 1.6);
    const extension = .47 + (.13 + .24 * arch) * ease((angle + 1.2) / 1.52);
    const reach = angle - .13 * p.pitch;
    return { x: free * (x + extension * Math.sin(reach)), y: free * (y + extension * Math.cos(reach)) };
  });
  return { x, y, hands };
}
export function pose(r) {
  const m = r.move, f = r.fall, support = r.arms[1 - r.next];
  const length = .78 - .16 * ease((support.angle + 1.25) / 2.25);
  return { bar: r.bar, p: f?.at ?? (r.bar + (m ? m.x / spacing(r.bar) : 0)),
    a: r.angle, pitch: r.pitch, sway: r.sway, drop: f?.drop ?? 0, drift: f?.drift ?? 0,
    length: m?.length ?? length, lift: m?.y ?? 0,
    armL: r.arms[0].angle, armR: r.arms[1].angle, legL: r.legs[0].angle, legR: r.legs[1].angle,
    left: +(!!f || !!m || r.next === 0), right: +(!!f || !!m || r.next === 1) };
}
function tip(r) {
  const hand = joints(pose(r)).hands[r.next];
  hand.x += r.move?.x ?? 0;
  return hand;
}
// Shortest distance from the bar to the swept segment, including fast flicks.
export function miss(a, b, barX) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = clamp(((barX - a.x) * dx - a.y * dy) / (dx * dx + dy * dy || 1));
  return Math.hypot(a.x + t * dx - barX, a.y + t * dy);
}

function plunge(r, reason) {
  // Only a secure catch moves the clip, even on a dyno past the last anchor.
  const p = pose(r), roped = isRoped(r.bar);
  r.fall = { reason, roped, at: p.p, depth: roped ? ROPE_DROP : height(p.p), drop: 0, drift: 0, speed: 0,
    forward: r.move?.speed ?? p.length * r.omega * Math.cos(r.angle), age: 0, impact: false, after: 0 };
  r.combo = r.chain = 0;
  r.move = r.chalk = r.contact = null;
  clearInput(r);
  r.events.push('slip');
}

function launch(r) {
  const p = pose(r), { hands } = joints(p), hand = hands[r.next];
  const carry = r.omega * p.length * Math.cos(r.angle);
  const speed = 1.35 + carry + .065 * (r.legs[0].velocity + r.legs[1].velocity);
  const gap = spacing(r.bar);
  const count = Math.min(600 - r.bar, speed > 3.7 ? 3 : 2);
  // A two-foot impulse throws the whole rig. Aim the vertical impulse for
  // the rung, but leave the wrist live: retracting it mid-flight can miss.
  const duration = clamp((count * gap - hand.x) / speed, .17, .46);
  r.move = { hand: r.next, count, speed, length: p.length, x: 0, y: 0,
    vy: .5 * G * duration - hand.y / duration, duration, age: 0, perfect: timing(r).perfect };
  r.arms[1 - r.next].angle = -r.angle;
  r.events.push('launch');
}

function grab(r, count, perfect) {
  const hand = r.next, previous = r.bar, p = pose(r), { x, y } = joints(p);
  const grip = r.grip[hand] - (perfect ? .45 : 1.1) * count;
  if (grip <= 0) return plunge(r, 'Grip lost');
  r.grip[hand] = grip;
  // Unloading a hand lets the fingers recover, especially on a clean swing.
  r.grip[1 - hand] = Math.min(100, r.grip[1 - hand] + (perfect ? 3 : 1.45));
  // Constrain the newly caught wrist. Project the old shoulder velocity onto
  // the new tangent instead of starting a canned swing at every transfer.
  const angle = Math.atan2(x + (r.move?.x ?? 0) - spacing(previous) * count, -y);
  const carry = r.move ? r.move.speed / p.length : r.omega * Math.cos(angle - r.angle);
  r.omega = clamp(.68 * carry + (perfect ? .65 : .39), -.8, 2.35);
  const trail = r.arms[1 - hand];
  trail.angle = -r.angle; trail.velocity = -3 - r.omega;
  // The next arm may already be requested; don't send it backwards at contact.
  if (r.handoff?.to === 1 - hand && tuning.reversal.enabled) trail.velocity = tuning.reversal.minForwardRadPerSec;
  if (!r.keys[limbs[hand]]) r.handoff = null;
  // Local camera reference, before the wrist changes pivot. A dyno may
  // already have travelled most of the way to its new secure bar.
  r.contact = { fromBar: p.p, angleRad: r.angle, timeSec: r.time };
  const queued = chalkQueued(r);
  r.angle = angle;
  r.move = null;
  r.next = 1 - hand;
  r.bar += count;
  r.held = 0;
  r.combo += count;
  r.chain = perfect ? 2.75 : 1.75;
  r.best = Math.max(r.best, r.combo);
  r.dynos += +(count > 1);
  r.tape[hand] = Math.max(0, r.tape[hand] - 1.2 * count);
  r.events.push('grab');
  if (perfect) r.events.push('perfect');
  if (count > 1) r.events.push(`dyno${count}`);
  for (let n = r.combo - count + 1; n <= r.combo; n++) {
    if (n === 5 || n === 10 || n % 25 === 0) r.events.push('streak');
  }
  if (isRoped(previous) && !isRoped(r.bar)) r.events.push('ropeOff');
  for (const b of [100, 300, 500, 600]) if (previous < b && r.bar >= b) r.events.push(b);
  r.finished = r.bar === 600;
  if (r.finished) clearInput(r);
  else if (queued) chalk(r);
}

function fallStep(r) {
  const f = r.fall;
  if (f.caught) {
    f.after += STEP;
    const t = ease(f.after / .72);
    f.drop = f.depth * (1 - t);
    f.drift = f.caught.drift * (1 - t);
    f.at = mix(f.caught.at, r.bar, t);
    r.angle = mix(f.caught.angle, START_ANGLE, t);
    r.pitch = mix(f.caught.pitch, -.16, t);
    if (t < 1) return;
    Object.assign(r, body());
    r.fall = null;
    r.held = 0;
    r.grip = r.grip.map(g => Math.max(g, 65));
    return;
  }
  // Start at real speed, then compress the long descent. Both peers see
  // the same integrated drop and the same frantic windmill at impact.
  const dt = STEP * Math.min(3, 1 + 1.8 * f.age);
  f.age += STEP;
  f.speed += G * dt;
  f.drop = Math.min(f.depth, f.drop + f.speed * dt);
  f.drift += f.forward * dt;
  f.forward *= Math.exp(-(f.roped ? 5 : .8) * dt);
  if (f.drop < f.depth) return;
  if (f.roped) {
    f.speed = f.forward = 0;
    f.caught = { drift: f.drift, at: f.at, angle: r.angle, pitch: r.pitch };
    r.events.push('ropeCatch');
  } else {
    f.impact = true;
    r.events.push('impact');
  }
}

// Damped rotary actuators. The free shoulder swings overhead, the planted
// one curls under load. Hip extension and recovery have different leverage.
function drive(j, target, spring, damping) {
  const torque = spring * (target - j.angle) - damping * j.velocity;
  j.velocity = clamp(j.velocity + torque * STEP, -17, 17);
  j.angle = clamp(j.angle + j.velocity * STEP, -2.6, 2.6);
  return torque;
}
function articulate(r) {
  const { keys, next, arms, legs, fall } = r;
  if (r.handoff && (r.time > r.handoff.untilSec || r.omega <= 0)) r.handoff = null;
  const fighting = keys.q && keys.w && !r.handoff;
  const oldStrain = r.strain;
  r.strain = clamp(oldStrain + STEP * (fighting ? (keys.o && keys.p ? 1.75 : 1) : -3.2));
  if (oldStrain < .44 && r.strain >= .44) r.events.push('flail');
  const panic = fall ? 1 - ease(fall.after / .65) : ease((r.strain - .12) * 2);
  let hipTorque = 0;
  for (let h = 0; h < 2; h++) {
    const phase = r.time * 13 + Math.PI * h;
    const arm = r.chalk?.hand === h ? -1.6 + .48 * Math.sin(r.time * 33) :
      pulling(r, h) ? (next === h ? .46 : 1.1) : -1.25;
    const leg = keys[limbs[h + 2]] ? 1.55 : -.45;
    drive(arms[h], mix(arm, 2 * Math.sin(phase), panic), 108, 16);
    hipTorque += drive(legs[h], mix(leg, 2.3 * Math.cos(phase), panic), 86, 9.5);
  }
  if (fall) return;
  // Torso reacts to the hip motors. Opposed pulls fold it over the bar.
  const lean = .42 * r.angle + .17 * (legs[0].angle + legs[1].angle) - 3.1 * panic;
  r.spin += STEP * (35 * (lean - r.pitch) - 6.8 * r.spin - .13 * hipTorque);
  r.pitch = clamp(r.pitch + STEP * r.spin, -3.5, 2.5);
}
function swing(r) {
  const { legs, arms, next, angle, omega } = r;
  // Gravity acts on the displaced centre of mass. Cross-body kicks have a
  // longer moment arm about the gripping shoulder than same-side kicks.
  let com = .16 * Math.sin(r.pitch), pump = 0;
  for (const [h, leg] of legs.entries()) {
    com += .077 * Math.sin(r.pitch + leg.angle);
    pump += leg.velocity * (leg.velocity < 0 ? .14 : h === next ? .5 : 1.08);
  }
  const pull = .23 * arms[next].velocity + .18 * arms[1 - next].velocity;
  const gravity = 9.6 + ease(r.bar / 600) * (4 + 2 * Math.sin(r.bar * .49));
  r.omega += STEP * (pump + pull - gravity * (Math.sin(angle) + com) - .81 * omega + 1.5 * r.wind);
  r.omega = clamp(r.omega, -5.5, 5.5);
  r.angle += STEP * r.omega;
}
function fatigue(r) {
  const level = r.bar / 600, support = 1 - r.next;
  const wear = .5 + .5 * ease(r.bar / 340);
  const load = (r.chalk ? 1.8 : 1) + Math.abs(r.wind) * .42 + 3 * r.strain + .12 * r.omega ** 2;
  const burn = Math.max(0, r.held - mix(1.65, 1, level)) ** 2 * (4.5 + 5 * level);
  r.tape[support] = Math.max(0, r.tape[support] - load * wear * 3 * STEP);
  r.grip[support] = Math.max(0, r.grip[support] - (load * wear * (4 + (100 - r.tape[support]) * .024) + burn) * STEP);
  const rest = r.chalk ? 125 : pulling(r, r.next) ? 0 : 11;
  r.grip[r.next] = Math.min(100, r.grip[r.next] + rest * STEP);
  if (r.chalk) {
    r.tape[r.next] = Math.min(100, r.tape[r.next] + 130 * STEP);
    if ((r.chalk.t += STEP / .68) >= 1) { r.chalk = null; r.events.push('fresh'); }
  }
}

export function tick(r, windTime) {
  if (r.finished) return;
  if (r.fall?.impact) { r.fall.after = Math.min(IMPACT_TIME, r.fall.after + STEP); return; }
  r.time += STEP;
  if (r.started && (!r.fall || r.fall.roped)) r.elapsed += STEP;
  if (r.fall) { articulate(r); return fallStep(r); }
  const t = windTime ?? r.time, level = r.bar / 600;
  const gust = .03 + .87 * ease(level) + .55 * exposure(r.bar) ** 5;
  r.wind = gust * (.64 * Math.sin(t * 1.74) + .36 * Math.sin(t * 4.1));
  const twist = r.legs[0].angle - r.legs[1].angle + r.arms[1].angle - r.arms[0].angle;
  r.sway += (r.wind * .17 + twist * .041 - r.sway) * STEP * 4;
  r.chain = Math.max(0, r.chain - STEP);
  if (!r.chain) r.combo = 0;
  const before = tip(r);
  articulate(r);
  if (r.strain >= 1 || r.pitch < -2.75) return plunge(r, 'Tangled up');
  const m = r.move;
  if (m) {
    m.age += STEP;
    m.x += m.speed * STEP;
    m.y = m.vy * m.age - .5 * G * m.age ** 2;
  } else {
    swing(r);
    if (!r.started) return;
    r.held += STEP;
    fatigue(r);
    if (!r.grip[1 - r.next]) return plunge(r, 'Grip lost');
    if (Math.abs(r.angle) > 1.45) return plunge(r, 'Overbalanced');
    if (r.chalk || r.strain) return;
    if (!r.handoff && r.keys.o && r.keys.p && r.legs.every(j => j.angle > .45) && r.arms[r.next].angle > .18) {
      if (r.omega < -.9) return plunge(r, 'Backwards dyno');
      if (r.angle > .18 && r.angle < .68 && r.omega > 1.1) return launch(r);
    }
  }
  const count = m?.count ?? 1, target = count * spacing(r.bar);
  const after = tip(r), radius = mix(.176, .125, level);
  if (r.arms[r.next].angle > .1 && miss(before, after, target) <= radius) {
    return grab(r, count, m ? m.perfect : timing(r).perfect);
  }
  if (m && (m.y < -.55 || m.age > m.duration + .13 || m.x > target + radius)) plunge(r, 'Missed dyno');
}

export function result(r) {
  const ms = Math.round(1000 * r.elapsed);
  const scores = r.bar ? [{ board: 'bars-v3', score: r.bar, stats: {} }] : [];
  if (r.finished && ms > 0 && ms <= 86400000) scores.push({ board: 'time-v3', score: 86400000 - ms, stats: { ms } });
  return scores;
}
