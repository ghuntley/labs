// Checkpoints inside a scene, so a returning player picks up at the same step.
// A checkpoint is [step, misses, bonus, reserve%]. reserve is air or charge left.
import { clamp } from './util.js';
import { pushOut } from './world.js';
import { T } from './tuning.js';

const STEPPED = new Set(['field', 'drive', 'talk', 'build', 'scan', 'code']);
const pct = (v) => clamp(Math.round(v * 100), 0, 100);

export function checkpointOf(s) {
  const b = s.beat;
  if (!STEPPED.has(b.kind) || s.over) return null;
  let i = s.i;
  if (b.kind === 'talk' && s.reply?.q) i++;
  if (b.kind === 'code' && s.waiting) i++;
  if (!(i > 0 && i < b.items.length)) return null;
  const reserve = b.kind === 'field' && s.o2Max ? pct(s.o2 / s.o2Max) : b.kind === 'drive' ? pct(s.swapping ? 1 : s.battery) : 100;
  return [i, clamp(s.misses, 0, 99), clamp(Math.round(s.bonus), 0, 200), reserve];
}

// Advances a fresh simulation to a checkpoint. Returns the events that describe
// what has already happened, for the view and panels to replay.
export function restore(s, cp) {
  const b = s.beat, [i, misses, bonus, reserve] = cp || [];
  if (!STEPPED.has(b.kind) || !(i > 0 && i < b.items.length)) return null;
  const ev = [];
  const take = () => ev.push(...s.events.splice(0));
  take();
  switch (b.kind) {
    case 'field': {
      let at = null; ev.length = 0;
      for (let k = 0; k < i; k++) {
        const it = s.item, a = s.S.anchors[it.to || it.at];
        if (a && (!s.remote || it.to)) at = a;
        if (it.to) for (let n = 1; n <= it.n; n++) { s.emit('lift', { i: k, item: it }); s.emit('drop', { i: k, item: it, n, of: it.n }); }
        s.emit('taskDone', { i: k, item: it, x: s.p.x, z: s.p.z, at: s.S.anchors[it.at], remote: false, replay: true });
        s.next(); ev.push(...s.events.splice(0).filter((e) => e.type !== 'task'));
      }
      if (at) {
        const p = s.p; p.x = at.x; p.z = at.z; pushOut(p, T.bodyRadiusM, s.S.shapes); p.y = s.S.ground(p.x, p.z);
        const g = s.target(); if (g && Math.hypot(g.lx - p.x, g.lz - p.z) > 0.1) p.yaw = Math.atan2(g.lx - p.x, g.lz - p.z);
      }
      ev.push({ type: 'task', i, item: s.item });
      if (s.o2Max) s.o2 = s.o2Max * Math.max(reserve / 100, 0.8 * (1 - i / b.items.length), 0.3);
      break;
    }
    case 'drive': {
      s.i = i; const from = s.route.pts[i - 1], g = s.gate, v = s.v;
      v.x = from.x; v.z = from.z; v.yaw = Math.atan2(g.x - from.x, g.z - from.z);
      pushOut(v, 3, s.S.shapes); s.settle(1);
      if (s.trailer) { s.trailer.x = v.x - Math.sin(v.yaw) * 7; s.trailer.z = v.z - Math.cos(v.yaw) * 7; s.settleTrailer(1); }
      const done = s.legs.slice(0, i).reduce((a, c) => a + c, 0);
      s.progress = done / s.length;
      if (s.swapAt >= 0 && i > s.swapAt) s.cell = 1;
      const end = s.swapAt >= 0 && !s.cell ? s.swapAt + 1 : s.legs.length;
      const left = s.legs.slice(i, end).reduce((a, c) => a + c, 0);
      s.battery = Math.min(1, Math.max(reserve / 100, (left * 1.4) / s.cap[s.cell]));
      if (b.cold) s.warmth = clamp(1 - 0.6 * s.progress, 0.5, 1);
      break;
    }
    case 'talk':
      for (let k = 0; k < i; k++) {
        if (s.asking) s.act('choose', s.opts.findIndex((o) => o.q === Math.max(...s.opts.map((q) => q.q))));
        s.act('next');
      }
      ev.length = 0; s.events.length = 0; s.emit('line', { line: s.line }); take();
      break;
    case 'build':
      for (let k = 0; k < i; k++) s.act('pick', s.opts.findIndex((o) => o.label === s.item.pick));
      take(); break;
    case 'scan':
      for (let k = 0; k < i; k++) s.act('pick', s.item.x, s.item.y);
      take(); break;
    case 'code':
      for (let k = 0; k < i; k++) s.next();
      ev.length = 0; s.events.length = 0; s.progress = i / b.items.length; s.emit('message', { item: s.item }); take();
      break;
  }
  s.misses = misses; s.bonus = bonus; s.resumed = i;
  return ev;
}
