// Recurring blocking on the shared sets.
import { fitHeads, headOf } from './camera.js';
import { v3, vadd, vsub, vnorm, vmix, lerp, clamp, wrap, spline } from './util.js';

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

// Coverage for cramped cabins: the pair together from the windscreen, and singles across from each other.
export function cabin(g, wide = 'cab') {
  let n = 0;
  const seated = a => a && a.isActor && ['sit', 'drive'].includes(a.loop);
  return (a, L, pre) => {
    if (!a || a.feed) return false;
    const W = g.set.shots?.[wide];
    if (!W) return false;
    // someone on their way aft is better covered from where they are going
    if (a.isActor && !seated(a) && (a.path || Math.cos(a.faceTo ?? a.yaw) < -0.3)) return false;
    n++;
    const w = g.pos(W.pos), e = a.eye, S = g.cam.s, beat = pre || L.beat, dur = g.durOf(L);
    // whoever shares the row
    let mate = null; for (const b of g.actors.values()) if (b !== a && b.visible && !b.feed && seated(b) && Math.abs(b.z - a.z) < 0.5 && b.dist(a) < 1.8) mate = b;
    const front = seated(a) && Math.hypot(w.x - a.x, w.z - a.z) < 2.2;
    const room = g.set.room, inside = p => (room ? v3(clamp(p.x, room[0] + 0.1, room[3] - 0.1), clamp(p.y, room[1] + 0.5, room[4] - 0.15), clamp(p.z, room[2], Math.max(room[5], w.z))) : p);
    const lens = (span, d) => clamp(2 * Math.atan(span / 2 / d) * 180 / Math.PI / (g.cam.shown(40) / 40), 18, 64);
    const take = (pos, at, fov, kind, push = 0.04) => { g.cam.shot({ pos, at, fov, dof: 0.6, hand: 0.25, to: { pos: vmix(pos, at, push) }, dur: Math.max(5, dur), ease: 'out' }); Object.assign(g.cam.s, { auto: true, kind, on: a, with: mate }); };
    if (!beat && S?.auto && S.on === a && S.kind !== 'two' && S.t < 5 && g.cam.mode === 'shot') return true;
    if (!beat && (front || g.setId !== 'rv') && (n % 4 === 1 || (dur < 1.3 && S?.kind === 'two' && S.t < 8))) {
      if (S?.kind === 'two' && S.auto && (S.on === a || S.with === a)) return true;
      if (!front || !mate || g.aspect < 1) { if (g.cam.s?.name !== wide) { g.cam.shot(wide); Object.assign(g.cam.s, { auto: true, kind: 'two', on: a, with: mate }); } return true; }
      // favour the speaker a little from the far side of the dash
      const m = vmix(e, mate.eye, 0.5), sx = Math.sign(mate.x - a.x) || 1, pos = inside(v3(m.x + sx * 0.25, m.y + 0.06, w.z));
      const r = fitHeads(pos, [headOf(a), headOf(mate)], g.aspect, { side: 0.4, above: 0.34, below: 0.6, min: 1 });
      take(pos, r.at, lens(2 * r.t, 1), 'two', 0.03);
      return true;
    }
    const k = (a.def?.wide > 1.2 ? 1.15 : 1), span = (beat ? 0.62 : n % 3 === 0 && front ? 0.95 : 0.78) * k * (g.aspect < 1 ? 1.2 : 1);
    // passengers standing behind the seats
    const aft = []; if (g.setId === 'rv') for (const b of g.actors.values()) if (b !== a && b.visible && !b.feed && !seated(b) && b.z > 0.8 && b.z < 2.9) aft.push(b);
    const sx = mate ? Math.sign(mate.x - a.x) || 1 : -Math.sign(a.x) || 1;
    const compose = (pos, sp, lean) => {
      const d = Math.hypot(pos.x - e.x, pos.z - e.z), dx = (e.x - pos.x) / d, dz = (e.z - pos.z) / d;
      // leave room on the side they look toward
      const toward = mate ? Math.sign((mate.x - a.x) * -dz + (mate.z - a.z) * dx) : 0, sh = g.aspect < 1 ? 0 : (toward * 0.05 + lean) * sp * g.aspect;
      const at = v3(e.x - dz * sh, e.y - sp * 0.12, e.z + dx * sh);
      // nobody half cut by the edge of the frame, nobody hidden behind the speaker
      let cost = 0; const fx = at.x - pos.x, fz = at.z - pos.z, fl = Math.hypot(fx, fz), th = sp / 2 / d * g.aspect;
      for (const b of aft) {
        const qx = b.x - pos.x, qz = b.z - pos.z, z = (qx * fx + qz * fz) / fl; if (z < 0.3) continue;
        const x = (qx * -fz + qz * fx) / fl / (z * th), hw = 0.3 / (z * th), me = -sh / (sp / 2 * g.aspect);
        if (z < d - 0.2) { if (Math.abs(x) < 1 + hw) cost += 3; }
        else if (Math.abs(Math.abs(x) - 1) < hw * 0.9) cost += 1;
        else if (Math.abs(x - me) < hw + 0.15 / (d * th)) cost += 0.4;
      }
      return { pos, at, d, sp, cost };
    };
    let best;
    if (front) {
      const P = o => inside(v3(a.x + sx * o, e.y + 0.02, Math.min(w.z, a.z + 1.5)));
      best = compose(P(n % 2 ? 0.6 : 0.45), span, 0);
      if (best.cost) for (const o of [0.45, 0.6, 0.3, 0.75, 0.2]) for (const [s, l] of [[1, 0], [1, 0.06], [1, -0.06], [0.88, 0], [1.12, 0]]) { const c = compose(P(o), span * s, l); c.cost += Math.abs(o - 0.5) * 0.3 + Math.abs(l) * 2 + Math.abs(s - 1); if (c.cost < best.cost) best = c; }
    } else {
      // standing behind the seats: look back over and between them
      const P = x => inside(v3(x, e.y + 0.12, Math.min(w.z, Math.max(a.z + 1.5, g.setId === 'rv' ? 3.5 : 0))));
      best = compose(P(a.x * -0.2), span, 0);
      if (best.cost) for (const x of [a.x * -0.2, 0.15, -0.15, 0.25, -0.25]) for (const [s, l] of [[1, 0], [1, 0.08], [1, -0.08], [0.85, 0], [0.85, 0.08], [0.85, -0.08]]) { const c = compose(P(x), span * s, l); c.cost += Math.abs(x) * 0.4 + Math.abs(l) * 1.5 + Math.abs(s - 1); if (c.cost < best.cost) best = c; }
    }
    take(best.pos, best.at, lens(best.sp, best.d), beat ? 'close' : 'mcu', beat ? 0.08 : 0.04);
    g.cam.s.fit = { a, ea: e, k: 1 };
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

// Coverage at the altar: the minister from between the couple, the couple from beside him, as the film has it.
export function pulpit(g) {
  let n = 0;
  return (a, L, pre) => {
    const M = g.actor('minister'); if (!a || a.feed || !M || a.path || a.z < 8 || a.loop !== 'idle') return false;
    const to = g.listener(L, a, {}), S = g.cam.s, beat = pre || L.beat;
    if (!beat && S?.auto && S.on === a && S.pulpit && S.t < 5) return true;
    n++;
    let kind = beat ? 'close' : n % 4 === 1 && a !== M ? 'medium' : n % 3 === 0 ? 'close' : 'mcu';
    const toward = to?.isActor ? Math.atan2(to.x - a.x, to.z - a.z) : a.yaw;
    let yaw, dist, x;
    if (a === M) {
      // stand in front of the couple, so neither crowds the frame
      a.face(Math.PI + clamp(wrap(toward - Math.PI), -0.35, 0.35), true);
      yaw = Math.PI + (to?.isActor && to.x > 0.2 ? -0.3 : 0.3) * (n % 2 ? 1 : 0.6); dist = 1.45;
    } else if (a.z > 11.5) {
      // from beside the altar, on the speaker's own side, with the nave behind them
      const out = a.x > 0 ? 1 : -1, wing = Math.abs(a.x) > 1.5, home = -out * (wing ? 0.25 : 0.45);
      a.face(home + clamp(wrap(toward - home), -0.6, 0.6) * 0.5, true);
      yaw = out * 0.12; x = out * 0.12;
      if (wing) { a.face(toward, true); yaw = toward + out * 0.75; x = undefined; dist = 1.5; }
      if (kind === 'medium') {
        let mate = null; for (const b of g.actors.values()) if (b !== a && b !== M && b.visible && !b.o.extra && b.loop === 'idle' && Math.abs(b.x) < 1.2 && Math.abs(a.x) < 1.2 && Math.abs(b.z - a.z) < 0.5) mate = b;
        if (mate) { mate.face(out * 0.45, true); g.cam.frame(a, 'two', { from: mate, yaw: out * 0.5, size: 1.05 }); g.cam.s.pulpit = true; return true; }
        kind = 'mcu';
      }
    } else {
      a.face(toward, true);
      yaw = toward - 0.4;
    }
    g.cam.frame(a, kind, { from: to?.isActor ? to : undefined, yaw, dist, x, push: beat ? 0.1 : 0.05 });
    g.cam.s.pulpit = true;
    return true;
  };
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
  const move = g.shipShot(s, { a: 0.8, a2: 2.2, d: 1.6, d2: 1.3, h: 0.2, dur: o.dur || 4, linear: true, ...o.shot });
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
  const m = g.prop('flymerch', { model: 'merch', name: merch, at: p, scale: 5 * k });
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
// Drive one of a set's own effects (warp, plaid, alarm, lights) when the set has them. Returns false otherwise.
export function setFx(g, k, v = 1) { const p = g.props.get('fx'); if (!p || p.temp || !(k in p.st)) return false; p.set(k, v); return true; }
// A named shot of the set when it has one, else a fallback.
export const shotOf = (g, name, alt) => (g.set.shots?.[name] ? name : alt);

// Steer a ground vehicle across open country while its passengers hang on.
// o: { car, riders, path, speed, rocks, label, goalLabel, onBump }
export const drive = {
  id: 'drive', buttons: { a: 'Floor it' }, stick: true, hint: 'Steer around the rocks. Hold to floor it.',
  init(g, s, o) {
    s.car = g.thing(o.car); s.riders = (o.riders || []).map(r => g.thing(r));
    s.path = spline([g.pos(s.car), ...o.path.map(p => g.pos(p))].map(p => [p.x, 0, p.z]));
    Object.assign(s, { d: 0, x: 0, vx: 0, v: 4, bumps: 0, w: o.width || 7, top: o.speed || 16, jolt: 0 });
    const n = o.rocks ?? 9; s.rocks = [];
    for (let i = 0; i < n; i++) {
      const d = s.path.len * (0.14 + 0.8 * i / n), x = [-0.5, 0.45, 0, -0.2, 0.6, -0.6, 0.2][i % 7] * s.w, p = this.at(g, s, d, x);
      s.rocks.push({ d, x, p: g.prop('rock' + i, { model: o.rock || 'play/boulder', at: p, yaw: i * 1.7, scale: o.rockScale || 1.6, size: [2, 1.5, 2] }) });
    }
    s.car.set('thrust', 1); s.dust = g.emitter('sandBlow', s.car, { off: [0, 0.3, -3], scale: 1.2 }); s.hum = g.loop('engine', 0.4, 0.8);
    g.cam.drive((c, dt) => { const q = s.car; c.at = q.rel(0, 1.5, 5); const want = q.rel(0, 3.4, -8.5); want.y = Math.max(want.y, g.world.ground(want.x, want.z) + 1.5); c.pos = s.cp ? vmix(s.cp, want, Math.min(1, (dt || 1) * 6)) : want; s.cp = c.pos; c.fov = 55 + (s.v - s.top) * 0.8; });
  },
  at(g, s, d, x) { const F = s.path.frame(clamp(d, 0, s.path.len)), px = F.p.x + F.r.x * x, pz = F.p.z + F.r.z * x; return v3(px, g.world.ground(px, pz), pz); },
  update(g, s, dt, I) {
    const o = s.o, c = s.car, boost = I.down.a || I.y > 0.5;
    s.v += ((s.top * (boost ? 1.45 : 1)) - s.v) * Math.min(1, dt * 1.5);
    s.d = Math.min(s.path.len, s.d + s.v * dt);
    s.vx += (I.x * 9 - s.vx) * Math.min(1, dt * 8); s.x = clamp(s.x + s.vx * dt, -s.w, s.w);
    const F = s.path.frame(s.d), p = this.at(g, s, s.d, s.x), q = this.at(g, s, s.d + 2.5, s.x);
    s.jolt = Math.max(0, s.jolt - dt * 2);
    c.x = p.x; c.z = p.z; c.y = p.y + 0.15 + Math.sin(s.t * 9) * 0.05 + Math.sin(s.jolt * 9) * 0.3 * s.jolt;
    c.yaw = Math.atan2(F.f.x, F.f.z) - s.vx * 0.025; c.pitch = Math.atan2(q.y - p.y, 2.5) * 0.8; c.roll = -s.vx * 0.015;
    for (const r of s.rocks) if (!r.hit && Math.abs(r.d - s.d) < 2.2 && Math.abs(r.x - s.x) < 2) {
      r.hit = true; s.bumps++; s.v *= 0.4; s.jolt = 1; g.sfx('crash', { vol: 0.6 }); g.fx('sand', { at: r.p, scale: 2 }); g.shake(0.5); g.rate('miss');
      for (const a of s.riders) a.do('bump', { upper: true }); o.onBump?.(g, s);
    }
    s.hum.set(0.4, 0.6 + s.v / s.top * 0.4);
    s.bars = [{ label: o.goalLabel || 'Distance', v: s.d / s.path.len, color: '#ffc93c' }];
    if (s.d >= s.path.len) return g.rate(s.bumps === 0 ? 'perfect' : s.bumps < 3 ? 'good' : 'ok', 2);
  },
  bot(g, s, I) {
    const r = s.rocks.find(r => !r.hit && r.d > s.d - 1 && r.d < s.d + 30);
    let want = r ? (r.x > 0 ? r.x - 4.5 : r.x + 4.5) : 0; want = clamp(want, -s.w, s.w);
    I.x = clamp((want - s.x) * 0.8, -1, 1); I.down.a = true;
  },
  end(g, s) { for (const r of s.rocks) r.p.remove(); s.dust.stop(); s.hum.stop(); s.car.set('thrust', 0); s.car.pitch = s.car.roll = 0; s.car.y = g.world.ground(s.car.x, s.car.z); },
};
