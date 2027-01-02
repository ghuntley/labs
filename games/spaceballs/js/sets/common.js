// Behaviour shared by several set views.
import { THREE, ON, bank, mood, alarmOf, emitting } from './stage.js';
import { threads, free } from './fx.js';
import { fill, text, scan, vignette, mirror, disc, ringc, rnd, crest } from './art.js';

const SEATED = new Set(['sit', 'drive', 'ride', 'type', 'eat', 'drums', 'organ', 'tied']);

// The first visible actor within r of a point.
export function near(g, x, z, r = 0.5, test) {
  for (const a of g.actors.values()) if (a.visible && !a.feed && Math.hypot(a.x - x, a.z - z) < r && (!test || test(a))) return a;
  return null;
}
export const seated = a => SEATED.has(a.loop);

// Room lighting driven by the `fx` prop. Call with (dt, g).
export function ambience(S, o) {
  const st = bank({ lights: 0.5, alarm: 0.6 }), light = mood(S, o);
  const f = (dt, g) => { const fx = S.st(g, 'fx'); st.step({ lights: fx.lights ?? 1, alarm: alarmOf(S, g) }, dt); light(st.lights, st.alarm); return st; };
  f.reset = () => st.reset(); f.st = st;
  return f;
}

// A transporter pad: lit by its prop, or whenever someone on it is dissolving.
export function transporter(S, at, { r = 0.6, h = 2.9, ch = 5, color = 0xffb040, id = 'pod' } = {}) {
  const col = threads(r * 0.8, h, color); col.position.set(at[0], at[1], at[2]); S.R.root.add(col); S.own(free(col));
  const st = bank({ on: 0.5 });
  const f = (dt, g) => {
    let on = S.st(g, id).on || 0;
    for (const a of g.actors.values()) if (!a.feed && a.fx?.dissolve > 0 && Math.hypot(a.x - at[0], a.z - at[2]) < 1.5) on = 1;
    const e = emitting(g, 'electric'); if (e && Math.hypot(e.x - at[0], e.z - at[2]) < 1.5) on = Math.max(on, 0.6);
    st.step({ on }, dt);
    const fl = ON.flicker ? 0.85 + 0.15 * Math.sin(S.t * 30) : 1;
    S.chan[ch] = 0.5 + st.on * 0.6 * fl; S.dim(l => l.ch === ch, 0.15 + st.on * 0.7 * fl);
    col.visible = st.on > 0.02; col.userData.u.uA.value.x = st.on * 0.9;
    return st.on;
  };
  f.reset = () => st.reset();
  return f;
}

// The main monitor: feeds win, then mirrored inset screens, then an animated idle picture.
export function viewer(S, idle, kinds = ['radar', 'shield', 'readout', 'card', 'xray', 'news', 'photo', 'tape'], { every = 0.25, animate = true } = {}) {
  const draw = (c, w, h) => idle(c, w, h, S.t);
  const me = S.monitor('main', draw); if (!me) return Object.assign(() => false, { mesh: null });
  const out = { draw: fn => me.userData.redraw(fn) }; let acc = 0, last;
  const f = (dt, g, power = 1, key) => {
    const live = g.feeds.has('main');
    me.material.color.setScalar(live ? 1.3 : 1.3 * power + 0.02);
    if (!live && !mirror(S.B.V, g, out, kinds, draw)) {
      acc += dt;
      if (key !== last || (animate && acc > every && S.B.q.detail)) { acc = 0; last = key; out.draw(draw); }
    }
    return live;
  };
  f.mesh = me;
  return f;
}

// Slide a pair of door leaves apart along a world axis.
export function slide(S, name, k, dist, ax = 1, az = 0) { S.move(name + 'L', ax * dist * k, 0, az * dist * k); S.move(name + 'R', -ax * dist * k, 0, -az * dist * k); }
export function swingDoors(S, name, k, ang = 1.7) { if (S.P[name + 'L']) S.P[name + 'L'].rotation.y = -ang * k; if (S.P[name + 'R']) S.P[name + 'R'].rotation.y = ang * k; }

// A chair that rolls out of the way when someone stands where it is.
export function roller(S, name, at, back) {
  const st = bank({ k: 0.4 });
  const f = (dt, g) => { const a = near(g, at[0], at[2], 0.45); st.step({ k: a && !seated(a) ? 1 : 0 }, dt); S.move(name, -Math.sin(at[3]) * back * st.k, 0, -Math.cos(at[3]) * back * st.k); };
  f.reset = () => st.reset();
  return f;
}

// Add a temporary effect mesh to the set.
export function addFx(S, mesh, x = 0, y = 0, z = 0, parent = S.R.root) { mesh.position.set(x, y, z); parent.add(mesh); S.own(free(mesh)); return mesh; }

// A star chart with labelled worlds.
export function starChart(c, w, h, t, { title = 'KNOWN SPACE', worlds = [], col = '#60c0ff', bg = '#040a14' } = {}) {
  fill(c, w, h, bg); const r = rnd(11);
  c.strokeStyle = col + '22'; c.lineWidth = 1;
  for (let i = 1; i < 12; i++) { c.beginPath(); c.moveTo(i * w / 12, 0); c.lineTo(i * w / 12, h); c.stroke(); }
  for (let i = 1; i < 8; i++) { c.beginPath(); c.moveTo(0, i * h / 8); c.lineTo(w, i * h / 8); c.stroke(); }
  for (let i = 0; i < 120; i++) disc(c, r() * w, r() * h, r() * 1.4 + 0.3, 'rgba(200,220,255,.6)');
  c.setLineDash([6, 6]); c.strokeStyle = col + '88'; c.lineWidth = 2; c.beginPath();
  worlds.forEach(([, x, y], i) => (i ? c.lineTo(x * w, y * h) : c.moveTo(x * w, y * h))); c.stroke(); c.setLineDash([]);
  worlds.forEach(([n, x, y, k, s = 1], i) => {
    disc(c, x * w, y * h, h * 0.035 * s, k); ringc(c, x * w, y * h, h * (0.06 + 0.01 * Math.sin(t * 3 + i)) * s, k, 2);
    text(c, n, x * w - w * 0.15, y * h + h * 0.08 * s, w * 0.3, h * 0.07, { f: 'term', fill: col, size: 1.1 });
  });
  text(c, title, w * 0.04, h * 0.03, w * 0.7, h * 0.09, { f: 'term', fill: col, align: 'left', size: 1.1 });
  scan(c, w, h); vignette(c, w, h, 0.5);
}

export function standby(c, w, h, t, title, sub, col = '#4a8ad0') {
  fill(c, w, h, '#04080e');
  for (let i = 0; i < 6; i++) { c.fillStyle = col; c.globalAlpha = 0.12 + 0.1 * Math.sin(t * 2 + i); c.fillRect(0, h * (0.1 + i * 0.16), w, h * 0.025); }
  c.globalAlpha = 1; crest(c, w / 2, h * 0.4, h * 0.24, col);
  text(c, title, w * 0.1, h * 0.7, w * 0.8, h * 0.1, { f: 'wide', fill: col, size: 1 });
  if (sub) text(c, sub, w * 0.15, h * 0.83, w * 0.7, h * 0.08, { f: 'term', fill: col, size: 1.1 });
  scan(c, w, h); vignette(c, w, h, 0.5);
}
export { THREE };
