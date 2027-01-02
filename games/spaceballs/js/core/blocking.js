// Recurring blocking on the shared sets.
import { v3, vadd, vsub, vnorm, vmix, lerp, clamp, spline } from './util.js';

export const scene = (id, title, src, film, set, run, o = {}) => ({ id, title, src, film, set, run, ...o });

// The bridge of Spaceball One, crewed.
export function bridge(g, o = {}) {
  const crew = o.crew === 0 ? [] : g.crowd('trooper:crew', 'crew', { n: o.crew ?? 8, pose: o.crewPose || 'sit', id: 'crew' });
  g.mill(crew, ['press', 'nod', 'scratch'], 1.5);
  const out = { crew };
  if (o.helmet !== false) out.helmet = g.spawn('helmet', 'helmet', o.helmet || 'helmet', { st: { visor: o.visor ?? 0 } });
  if (o.sandurz !== false) out.sandurz = g.spawn('sandurz', 'sandurz', o.sandurz || 'sandurz');
  if (o.skroob) out.skroob = g.spawn('skroob', o.cap ? 'skroob:cap' : 'skroob', o.skroob === true ? 'skroob' : o.skroob);
  return out;
}

// The cab of Eagle 5.
export function cab(g, o = {}) {
  const out = {};
  out.starr = g.spawn('starr', o.starr || 'starr', 'pilot', { pose: 'drive', solid: false });
  if (o.barf !== false) out.barf = g.spawn('barf', o.barf || 'barf', 'copilot', { pose: 'sit', solid: false });
  if (o.back) { out.vespa = g.spawn('vespa', 'vespa', 'back1', { solid: false }); out.dot = g.spawn('dot', 'dot', 'back2', { solid: false }); }
  g.cam.shot('cab');
  return out;
}

// Vespa's car.
export function car(g) {
  const dot = g.spawn('dot', 'dot', 'driver', { pose: 'drive', solid: false }), vespa = g.spawn('vespa', 'vespa', 'passenger', { pose: 'sit', solid: false });
  g.cam.shot('est');
  return { vespa, dot };
}

// Coverage for cramped cabins: alternate the set's own two-shot with singles.
export function cabin(g, wide = 'cab') {
  let n = 0;
  return (a, L, pre) => {
    if (!a || a.feed) return false;
    n++;
    if (!pre && !L.beat && n % 3 === 1 && g.set.shots?.[wide]) { if (g.cam.s?.name !== wide) { g.cam.shot(wide); Object.assign(g.cam.s, { auto: true, kind: 'two', on: a }); } return true; }
    const W = g.set.shots?.[wide];
    if (!W) return false;
    // look from the same side as the wide shot, so the lens stays out of the seats
    const e = a.eye, w = g.pos(W.pos), d = vsub(w, e), l = Math.hypot(d.x, d.z) || 1, k = (pre || L.beat ? 1.05 : 1.45) * (g.aspect < 1 ? 1.3 : 1);
    const pos = v3(e.x + d.x / l * k + (w.x - e.x) * 0.25, e.y + 0.03, e.z + d.z / l * k + (w.z - e.z) * 0.25), at = v3(e.x, e.y - 0.1, e.z);
    g.cam.shot({ pos, at, fov: pre || L.beat ? 34 : 40, dof: 0.5, hand: 0.3, to: { pos: vmix(pos, at, 0.06) }, dur: 5, ease: 'out' });
    Object.assign(g.cam.s, { auto: true, kind: 'close', on: a });
    return true;
  };
}

// A chapel full of guests.
export function wedding(g, o = {}) {
  const guests = g.crowd(['guest', 'guestf', 'guest:b', 'guestf:b'], 'pew', { n: o.n ?? 14, pose: 'sit', id: 'guest' });
  const out = { guests };
  out.minister = g.spawn('minister', 'minister', 'minister', { held: 'book' });
  out.valium = g.spawn('valium', 'valium', 'groom', { mood: 'sleepy', face: 'minister' });
  out.organist = g.spawn('organist', 'organist', 'organ', { pose: 'organ', extra: true, solid: false });
  return out;
}

// A planet hanging in the distance.
export const planet = (g, model = 'druidia', at = [-1800, -700, 4500], o = {}) => g.prop('planet_' + model, { model, at, ...o });

// An establishing pass of a ship in open space.
export async function pass(g, model, o = {}) {
  await g.stage('space', { cut: o.cut, variant: o.variant });
  if (o.planet) planet(g, o.planet, o.planetAt);
  const s = g.ship('hero_ship', model, [0, 0, 0], { st: o.st });
  const r = Math.max(...s.size);
  g.drift(s, o.speed ?? r * 2);
  if (o.setup) o.setup(s);
  g.sfx(o.sfx || 'flyby', { vol: 0.7 });
  const move = g.shipShot(s, { a: 0.8, a2: 2.2, d: 2.2, d2: 1.8, h: 0.3, dur: o.dur || 4, linear: true, ...o.shot });
  if (o.say) { await g.wait(0.6); await g.talk(o.say, { nocam: true }); }
  await move;
  if (o.then) await o.then(s);
  return s;
}

// Shake a cabin and rattle its passengers.
export function jolt(g, k = 0.5) { g.shake(k); g.sfx('thud'); for (const a of g.actors.values()) if (!a.feed && !a.o.extra) a.do('bump', { upper: true }); }

// Flak bursting outside the windows.
export function flak(g, every = 1.2) {
  let t = 0.3;
  return g.every(dt => {
    if ((t -= dt) > 0) return; t = every * g.rand.range(0.6, 1.4);
    const w = g.set.shots?.window || g.set.shots?.wind; if (!w) return;
    const p = g.pos(w.pos), d = vnorm(vsub(g.pos(w.at), p)), q = vadd(vadd(p, d, g.rand.range(25, 50)), v3(g.rand.range(-14, 14), g.rand.range(-3, 8), 0));
    g.fx('laser', { at: vadd(q, v3(g.rand.range(-30, 30), 10, -40)), to: q, scale: 6 }); g.fx('explode', { at: q, scale: 2.5 }); g.sfx('explode', { vol: 0.35 }); g.shake(0.25);
  }, true);
}

// A gentle custom activity: hold the button to go, let go to stop. Used for walks that keep halting.
export const holdWalk = {
  id: 'holdWalk', buttons: { a: 'Walk' }, stick: false, hint: 'Hold to keep walking.',
  init(g, s, o) { s.a = g.thing(o.who || 'player'); s.to = g.spot(o.to); s.d0 = s.a.dist(s.to) || 1; s.idle = 0; s.on = false; g.activity.buttons = { a: o.label || 'Walk' }; },
  update(g, s, dt, I) {
    const a = s.a, o = s.o, d = a.dist(s.to), go = I.down.a || I.y > 0.4;
    if (go !== s.on) { s.on = go; o.onToggle?.(g, s, go); }
    a.driven = true;
    if (go) {
      s.idle = 0; const st = Math.min(d, (o.speed || 1.6) * dt), ux = (s.to.x - a.x) / (d || 1), uz = (s.to.z - a.z) / (d || 1);
      a.x += ux * st; a.z += uz * st; a.yaw = Math.atan2(ux, uz); a.speed = o.speed || 1.6; a.y = g.world.ground(a.x, a.z, a.y + 0.5);
      for (const [w, r, f] of o.escort || []) { const e = g.thing(w), q = a.rel(r, 0, f); e.driven = true; e.x = lerp(e.x, q.x, Math.min(1, dt * 6)); e.z = lerp(e.z, q.z, Math.min(1, dt * 6)); e.y = g.world.ground(e.x, e.z, e.y + 0.5); e.yaw = a.yaw; e.speed = a.speed; }
    } else { a.speed = 0; for (const [w] of o.escort || []) g.thing(w).speed = 0; s.idle += dt; if (s.idle > (o.nag || 3)) { s.idle = 0; if (o.barks?.idle) g.bark(o.barks.idle); } }
    s.bars = [{ label: o.goalLabel || 'Progress', v: clamp(1 - d / s.d0, 0, 1), color: '#ffc93c' }];
    if (d < 0.05) return 'good';
  },
  bot(g, s, I) { I.down.a = true; },
  end(g, s) { for (const w of [s.a, ...(s.o.escort || []).map(e => g.thing(e[0]))]) { w.driven = false; w.speed = 0; } },
};

// Watch for the right moment and press. o: { n, gap:[a,b], window, onGo(g,s,i), onHit, onEarly, onLate, label }
export const timing = {
  id: 'timing', buttons: { a: 'Now' }, stick: false, hint: 'Wait for the moment, then press.',
  init(g, s, o) { s.i = 0; s.miss = 0; s.state = 'wait'; s.wait = g.rand.range(...(o.gap || [0.8, 1.8])); s.need = o.n || 4; s.win = (o.window || 0.9) * g.diff.window * (g.assist ? 1.6 : 1); g.activity.buttons = { a: o.label || 'Now' }; },
  update(g, s, dt, I) {
    const o = s.o, hit = I.take('a'); s.wait -= dt;
    const reset = () => { s.state = 'wait'; s.wait = g.rand.range(...(o.gap || [0.8, 1.8])); s.marks = []; g.prompt = null; };
    if (s.state === 'wait') {
      if (hit) { s.miss++; g.rate('miss'); g.sfx('miss'); o.onEarly?.(g, s, s.i); if (o.barks?.early) g.bark(o.barks.early); reset(); }
      else if (s.wait <= 0) { s.state = 'go'; s.wait = s.win; g.sfx(o.cue || 'tick'); g.prompt = { label: o.label || 'Now!' }; if (o.at) s.marks = [{ at: o.at, kind: 'warn' }]; o.onGo?.(g, s, s.i); }
    } else if (hit || (s.wait <= 0 && (g.assist || o.soft))) {
      const r = hit ? (s.win - s.wait < s.win * 0.5 ? 'perfect' : 'good') : 'ok'; g.rate(r, 0.6); g.sfx(o.sfx || 'good'); o.onHit?.(g, s, s.i, r); s.i++; reset();
    } else if (s.wait <= 0) { s.miss++; g.rate('miss'); g.sfx('miss'); o.onLate?.(g, s, s.i); if (o.barks?.late) g.bark(o.barks.late); reset(); }
    s.count = `${s.i}/${s.need}`;
    if (s.i >= s.need) return g.rate(s.miss === 0 ? 'perfect' : s.miss < 3 ? 'good' : 'ok', 2);
  },
  bot(g, s, I) { if (s.state === 'go' && s.win - s.wait > 0.2) I.press('a'); },
  end(g) { g.prompt = null; },
};

// Mash to fill a meter while something happens on screen. o: { label, need, decay, onK(g,s,k), onPress(g,s), goalLabel }
export const pump = {
  id: 'pump', buttons: { a: 'Go' }, stick: false, hint: 'Keep pressing!',
  init(g, s, o) { s.k = 0; s.n = 0; g.activity.buttons = { a: o.label || 'Go' }; },
  update(g, s, dt, I) {
    const o = s.o, per = 1 / (o.need || 14) * (g.assist ? 1.6 : 1) * Math.sqrt(g.diff.window);
    if (I.take('a')) { s.k += per; s.n++; if (o.sfx) g.sfx(o.sfx, { vol: 0.5, rate: 0.9 + s.k * 0.4 }); o.onPress?.(g, s, s.n); }
    else if ((g.o.holdToMash || o.hold) && I.down.a) s.k += dt / (o.holdS || 3);
    else s.k -= dt * (o.decay ?? 0.08);
    s.k = clamp(s.k, 0, 1); o.onK?.(g, s, s.k, dt);
    s.bars = [{ label: o.goalLabel || 'Effort', v: s.k, color: o.color || '#ffc93c' }];
    if (s.k >= 1 || (o.max && s.t > o.max)) { o.onK?.(g, s, 1, dt); return g.rate(s.t < (o.par || 5) ? 'perfect' : s.t < (o.par || 5) * 2 ? 'good' : 'ok', 2); }
  },
  bot(g, s, I, dt) { if ((s.bt = (s.bt || 0) - dt) <= 0) { s.bt = 0.12; I.press('a'); } },
};

// Look around the sky or a wall and pick out the right spot. o: { from, yaw, pitch, spots:[{yaw,pitch,ok,fn}], fov, range }
export const scan = {
  id: 'scan', buttons: { a: 'Look' }, stick: true, hint: 'Look around and pick the right one.',
  init(g, s, o) {
    s.from = g.pos(o.from); s.yaw0 = s.yaw = o.yaw || 0; s.pitch0 = s.pitch = o.pitch || 0; s.miss = 0; s.cool = 0.4; s.fov = o.fov || 30;
    g.activity.buttons = { a: o.label || 'Look' };
    s.spots = o.spots.map(q => ({ ...q, p: vadd(s.from, dirOf(s.yaw0 + q.yaw, s.pitch0 + q.pitch), o.dist || 100) }));
    for (const q of s.spots) if (q.prop) q.th = g.prop('spot' + Math.round(q.yaw * 1000) + '_' + Math.round(q.pitch * 1000), { at: q.p, ...q.prop });
    g.cam.drive(c => { c.pos = { ...s.from }; c.at = vadd(s.from, dirOf(s.yaw, s.pitch), 10); c.fov = s.fov; }, 0.4);
  },
  update(g, s, dt, I) {
    const o = s.o, [rx, ry] = o.range || [0.8, 0.4], sp = (o.speed || 0.6) * dt; s.cool -= dt;
    s.yaw = clamp(s.yaw - I.x * sp - I.lx, s.yaw0 - rx, s.yaw0 + rx); s.pitch = clamp(s.pitch + I.y * sp - I.ly, s.pitch0 - ry, s.pitch0 + ry);
    let best = null, bd = o.tol || 0.07, heat = 9;
    for (const q of s.spots) { const d = Math.hypot(q.yaw + s.yaw0 - s.yaw, q.pitch + s.pitch0 - s.pitch); if (q.ok) heat = Math.min(heat, d); if (d < bd * (g.assist ? 1.5 : 1)) { bd = d; best = q; } }
    s.reticle = { x: 0, y: 0, lock: !!best };
    s.marks = s.spots.filter(q => !q.hidden || q === best || s.t > 25).map(q => ({ at: q.p, kind: q.seen ? 'foe' : 'target' }));
    if (o.meter) s.bars = [{ label: o.meter, v: clamp(1 - heat / 0.6, 0, 1), color: '#60b0ff' }];
    if (I.take('a') && s.cool <= 0) {
      s.cool = 0.5;
      if (best?.ok) { g.sfx('accept'); best.fn?.(g, s); return g.rate(s.miss ? (s.miss < 3 ? 'good' : 'ok') : 'perfect', 2); }
      s.miss++; g.sfx('deny'); if (best) { best.seen = true; best.fn?.(g, s); }
      if (o.barks?.miss) g.bark(o.barks.miss); o.onMiss?.(g, s, best);
    }
  },
  bot(g, s, I) { const q = s.spots.find(q => q.ok), dy = q.yaw + s.yaw0 - s.yaw, dp = q.pitch + s.pitch0 - s.pitch; I.x = clamp(-dy * 8, -1, 1); I.y = clamp(dp * 8, -1, 1); if (Math.hypot(dy, dp) < 0.02) I.press('a'); },
  end(g, s) { if (!s.o.keep) for (const q of s.spots) q.th?.remove(); },
};
export const dirOf = (yaw, pitch) => v3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));

// Carry things from several places to one. o: { items:[{at,label,model,item}], to, hold, onPick, onDrop }
export async function ferry(g, o) {
  const left = {}; o.items.forEach((it, i) => { const th = it.prop ? g.thing(it.prop) : g.prop('ferry' + i, it.item ? { item: it.item, at: it.at } : { at: it.at, model: it.model, shape: it.model ? undefined : 'box', size: it.size || [0.5, 0.4, 0.4], color: it.color ?? 0x8a6a4a }); left['f' + i] = { at: th, label: it.label || o.label || 'Pick up', act: 'pickup', r: o.r || 2, th, it, i }; });
  let n = 0; const N = o.items.length;
  while (n < N) {
    g.ui.count = `${n}/${N}`; g.marks = Object.values(left).map(s => ({ at: s.th, kind: 'goal', edge: true }));
    const k = await g.useAny(left, { text: o.text }); g.marks = [];
    const s = left[k]; delete left[k]; s.th.remove(); g.sfx('pickup', { vol: 0.6 });
    g.player.hold(s.it.hold || o.hold || 'suitcase'); if (o.pose) g.player.pose(o.pose); g.speedK = o.speedK || 0.8;
    await o.onPick?.(s.it, n);
    await g.use(o.to, o.drop || 'Set down', { text: o.toText || o.text, r: o.toR || 2.2 });
    g.player.hold(null); g.player.pose('idle'); g.speedK = 1; g.sfx('thud', { vol: 0.5 }); g.award(150, 'carry');
    await o.onDrop?.(s.it, n); n++;
  }
  g.ui.count = null;
}

// Fly with a piece of merch tucked off the racing line. Passes everything else through to `fly`.
export async function flight(g, o) {
  const { merch, ...rest } = o;
  if (!merch || !g.merchHere()) return g.play('fly', rest);
  const path = spline(rest.path || [[0, 0, 0], [0, 0, (rest.len || 1500) / 2], [0, 0, rest.len || 1500]]), [bw, bh] = rest.box || [14, 8];
  const F = path.frame(path.len * 0.62), p = vadd(vadd(F.p, F.r, bw * 0.85), F.u, bh * 0.6);
  const k = Math.max(0.6, Math.max(...(g.models[rest.model || 'eagle5']?.size || [9])) / 9);
  const m = g.prop('flymerch', { model: 'merch', at: p, scale: 5 * k });
  const glow = g.emitter('glitter', p, { scale: 3 * k });
  const stop = g.every(() => { const s = g.activity?.s?.ship; if (s && Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z) < 7 * k) { stop(); m.remove(); glow.stop(); g.grabMerch(merch, p); } }, true);
  const r = await g.play('fly', rest);
  stop(); if (!m.gone) m.remove(); glow.stop();
  return r;
}

// Height of a craft's origin above the floor when parked.
export const rideOf = (g, model = 'eagle5') => { const M = g.models[model] || { size: [0, 0, 0] }; return M.ground ? 0 : M.ride ?? M.size[1] / 2; };
// A craft resting on the ground.
export function park(g, name, model, at, o = {}) {
  const m = g.spot(at), { st, ...rest } = o;
  return g.prop(name, { model, at: [m.x, m.y + rideOf(g, model), m.z], yaw: m.yaw || 0, ...rest, st: { thrust: 0, gear: 1, ...st } });
}
// A spot on the ground beside a parked craft's door. out: metres away from the hull; along: toward the nose.
export function beside(g, ship, out = 1, along = 0, o = {}) {
  const d = ship.def?.marks?.door || [-1.3, 0, 0], side = (d[0] < 0 ? 1 : -1) * (o.other ? -1 : 1);
  return g.by(ship, side * (Math.abs(d[0]) + out), d[2] + along, (o.turn ?? 0) + (side > 0 ? -Math.PI / 2 : Math.PI / 2));
}
// Keep walkers out of a parked craft's hull.
export function hull(g, ship) { const d = ship.def?.marks?.door || [-1.3, 0, 0]; return g.world.add({ box: [ship.x, ship.z, Math.abs(d[0]) * 2, ship.size[2] * 0.95], yaw: ship.yaw, y0: -1, y1: 3 }); }
