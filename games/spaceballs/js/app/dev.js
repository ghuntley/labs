// Inspection stages for building the game, and the backdrop behind the menu.
//   ?play=<activity>   ?set=<id>&variant=&cast=a,b&shot=   ?cast=a,b:c&pose=&act=&held=&mood=   ?model=<id>&st=k:v   ?fx=<name>
import { demoChapter } from '../play/demo.js';
import { content } from '../core/content.js';

const one = (set, run, o = {}) => ({ id: 'dev', title: 'Dev', ...o.ch, scenes: [{ id: 'dev', set, stage: o.stage, noPay: true, run: async g => { await run(g); await new Promise(() => {}); } }] });
const kv = s => Object.fromEntries((s || '').split(',').filter(Boolean).map(p => { const [k, v] = p.split(':'); return [k, +v]; }));

export function devChapter(Q) {
  if (Q.get('play')) return demoChapter(Q.get('play'));
  const cast = (Q.get('cast') || '').split(',').filter(Boolean), set = Q.get('set') || 'studio', stage = { variant: Q.get('variant') || undefined, look: Q.get('look') || undefined };
  if (Q.get('model')) {
    const id = Q.get('model'), M = content.models[id] || { size: [2, 2, 2], ground: 1 }, r = Math.max(...M.size);
    return one(Q.get('set') || (M.ground ? 'arena' : 'space'), async g => {
      const p = g.prop('m', { model: id, at: [0, 0, 0], st: kv(Q.get('st')) }); g.devProp = p;
      const a = +(Q.get('a') ?? 0.7), spin = Q.has('spin') ? 0.3 : 0, y = M.ground ? M.size[1] / 2 : 0; let t = 0;
      g.cam.drive((c, dt) => { t += dt; const q = a + t * spin, d = r * (+Q.get('d') || 1.5); c.pos = { x: Math.sin(q) * d, y: y + r * 0.35, z: Math.cos(q) * d }; c.at = { x: 0, y, z: 0 }; c.fov = 45; });
    }, { stage, ch: { models: [id] } });
  }
  if (Q.get('fx')) {
    const n = Q.get('fx');
    return one(Q.get('set') || 'studio', async g => {
      g.cam.shot({ pos: [0, 2, -6], at: [0, 1.2, 0], fov: 55 });
      const { EMITTERS } = await import('../core/vocab.js');
      if (EMITTERS.includes(n) && !Q.has('once')) g.emitter(n, [-1.5, 1.2, 0], { to: [1.5, 1.2, 0] });
      else for (;;) { g.fx(n, { at: [-1, 1.2, 0], to: [1.5, 1.2, 0] }); await g.wait(+Q.get('every') || 1.5); }
    }, { stage });
  }
  return one(set, async g => {
    const def = g.set, marks = Object.keys(def.marks || {}), c = def.marks?.mid ? g.mark('mid') : marks[0] && !Q.get('cast') ? g.mark(marks[0]) : g.pos(def.marks?.[marks[0]] && set !== 'studio' ? marks[0] : [0, 0]);
    const list = cast.map((k, i) => {
      const at = Q.get('at')?.split(',')[i] || (set !== 'studio' && !Q.has('line') && marks[i]) || [c.x + (i - (cast.length - 1) / 2) * 1.3, c.y, c.z, 0];
      const a = g.spawn(i ? `${k.split(':')[0]}${i}` : k.split(':')[0], k, at, { pose: Q.get('pose') || 'idle', held: Q.get('held'), mood: Q.get('mood'), st: kv(Q.get('st')), fixed: !!Q.get('fixed') });
      if (Q.get('mood')) a.o.mood = Q.get('mood');
      if (Q.has('talk')) a.talk = { L: { mood: Q.get('mood') || 'calm', k: 2 }, t: 0, dur: 1e9 };
      return a;
    });
    if (Q.get('act')) g.every(dt => { g._t = (g._t || 0) - dt; if (g._t <= 0) { g._t = 2; list.forEach(a => { a.pose(Q.get('pose') || 'idle'); a.do(Q.get('act')); }); } });
    if (Q.get('walk')) g.every(() => list.forEach((a, i) => { const t = g.t * +Q.get('walk') / 3 + i; a.driven = true; a.speed = +Q.get('walk'); a.x = c.x + Math.sin(t) * 3; a.z = c.z + Math.cos(t) * 3; a.yaw = t + Math.PI / 2; }));
    if (Q.get('shot')) g.cam.shot(Q.get('shot'));
    else if (Q.has('walkable') || (!list.length && !def.shots?.est)) g.hero('starr', marks[0] || [0, 0]);
    else if (list.length && (set === 'studio' || Q.get('frame'))) { if (list.length === 1) g.cam.frame(list[0], Q.get('frame') || 'full', { angle: +(Q.get('a') ?? 0.3), push: 0 }); else g.cam.shot({ pos: [c.x, c.y + 1.4, c.z + 3 + list.length * 1.2], at: [c.x, c.y + 1, c.z], fov: 45 }); }
    else if (def.shots?.est) g.cam.shot('est');
  }, { stage, ch: { cast } });
}

// Behind the menu: the long ship slides past.
export function backdrop() {
  return { id: 'menu', title: '', models: ['spaceball1', 'druidia'], scenes: [{ id: 'menu', set: 'space', noPay: true, async run(g) {
    g.prop('planet', { model: 'druidia', at: [-2600, -900, 4200] });
    const s = g.prop('ship', { model: 'spaceball1', at: [260, -40, 600], yaw: 0.25 });
    let t = 0; g.every(dt => { t += dt; s.z = 900 - ((t * 25) % 1400); });
    g.cam.drive(c => { c.pos = { x: -60, y: 60, z: -200 }; c.at = { x: 200, y: 0, z: 500 }; c.fov = 55; });
    await new Promise(() => {});
  } }] };
}
