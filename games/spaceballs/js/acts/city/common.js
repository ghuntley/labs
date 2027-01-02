// Shared blocking for the third act.
import { park, hull } from '../../core/blocking.js';

export const FOUR = ['starr', 'barf', 'vespa', 'dot'];
export const DISGUISE = { starr: 'starr:guard', barf: 'barf:guard' };

// The escape party around a point.
export function party(g, at, o = {}) {
  const offs = [[0, 0], [1.2, -0.9], [-1.1, -1.1], [0, -2.2]], out = {};
  FOUR.forEach((k, i) => {
    const cast = o.stunt ? k + ':stunt' : o.plain ? k : DISGUISE[k] || k;
    out[k] = g.spawn(k, cast, g.free(g.by(at, offs[i][0] * (o.spread ?? 1), offs[i][1])), { pose: o.pose, st: DISGUISE[k] && !o.stunt && !o.plain ? { hatless: 1 } : {}, held: i < 2 && o.armed ? 'rifle' : undefined });
  });
  return out;
}
export function tag(g, list, leader = g.player, gap = 1.8) { list.forEach((a, i) => a && a !== leader && a.follow(leader, gap + i * 0.7, [-0.8, 0.8, 0][i % 3])); }
export function halt(list) { for (const a of list) if (a) a.follow(null).stop(); }

// Eagle 5 in the no parking zone.
export function camper(g, o = {}) {
  const s = park(g, 'eagle', 'eagle5', 'park', o);
  s.hull = hull(g, s);
  return s;
}

// Stray blaster fire crossing a space.
export function crossfire(g, from, to, every = 0.5, o = {}) {
  let t = 0;
  return g.every(dt => {
    if ((t -= dt) > 0) return; t = every * g.rand.range(0.5, 1.5);
    const a = g.pos(g.rand.pick([].concat(from))), b = g.pos(to), j = (p, r) => ({ x: p.x + g.rand.range(-r, r), y: p.y + g.rand.range(0.6, 2.2), z: p.z + g.rand.range(-r, r) });
    const q = j(b, o.r || 2.5); g.fx('laser', { at: j(a, 1), to: q, color: o.color ?? 0xff3020 }); g.fx('sparks', { at: q, scale: 0.7 }); g.sfx('laser', { vol: 0.3 });
  }, true);
}

// Walk a corridor in disguise. When a patrol comes by, stop and stand to attention, or tuck into an alcove.
export const blendIn = {
  id: 'blendIn', control: 'walk', buttons: { a: 'Act natural' }, stick: true, hint: 'Hold to stand at attention while a guard walks past.',
  init(g, s, o) { s.to = g.spot(o.to); s.seen = 0; s.worst = 0; s.passed = 0; s.z0 = g.player.z; s.G = o.patrols.map((z, i) => ({ z, i, a: null, done: false })); g.speedK = 1.3; },
  update(g, s, dt, I) {
    const p = g.player, o = s.o, still = I.down.a, hidden = Math.abs(p.x) > 2.9;
    if (still !== s.still) { s.still = still; g.speedK = still ? 0 : 1.3; p.pose(still ? 'attention' : 'idle'); o.pal?.pose(still ? 'attention' : 'idle'); if (still) { g.sfx('step'); p.do('saluteOnce', { upper: true }); } }
    let seen = false, near = false;
    for (const q of s.G) {
      if (q.done) continue;
      if (!q.a && p.z > q.z - 6) { q.a = g.spawn('patrol' + q.i, 'trooper:black', [1.2, 0, p.z + 11, Math.PI], { held: 'rifle', extra: true, solid: false }); q.a.go([1.2, p.z - 12], { speed: 2.6, direct: true }); g.sfx('beep', { vol: 0.4 }); }
      if (!q.a) continue;
      const dz = q.a.z - p.z;
      if (dz < 7 && dz > -1) { near = true; if (!still && !hidden && p.speed > 0.4) { seen = true; q.a.look(p); } else q.a.look(null); }
      if (dz < -1.5 && !q.ok) { q.ok = true; s.passed++; g.rate(s.seen < 0.2 ? 'perfect' : 'good', 0.6); g.sfx('good', { vol: 0.5 }); }
      if (dz < -8) { q.done = true; q.a.remove(); }
    }
    s.seen = Math.max(0, Math.min(1, s.seen + (seen ? dt * 0.9 * g.diff.foe * (g.assist ? 0.6 : 1) : -dt * 0.4)));
    s.worst = Math.max(s.worst, s.seen);
    g.prompt = near && !still ? { label: 'Act natural' } : null;
    if (s.seen >= 1) { g.bark('spotted', { force: true }); s.seen = 0.3; s.busts = (s.busts || 0) + 1; g.rate('miss'); p.place([p.x, 0, Math.max(s.z0, p.z - 6), 0]); for (const q of s.G) if (q.a && !q.done) { q.a.remove(); q.a = null; q.ok = false; } }
    s.near = near;
    s.marks = s.G.filter(q => q.a && !q.done && !q.ok).map(q => ({ at: q.a.head, kind: seen ? 'warn' : 'foe' }));
    s.bars = [{ label: 'Suspicion', v: s.seen, color: '#ff5040' }, { label: 'Cell block', v: Math.min(1, (p.z - s.z0) / (s.to.z - s.z0)), color: '#60b0ff' }];
    if (p.dist(s.to) < 2.5) return g.rate(s.busts ? 'ok' : s.worst > 0.4 ? 'good' : 'perfect', 2);
  },
  bot(g, s, I) { if (s.near) I.down.a = true; else g.steer(s.to); },
  end(g, s) { g.speedK = 1; g.prompt = null; g.player.pose('idle'); s.o.pal?.pose('idle'); for (const q of s.G) if (q.a && !q.a.gone) q.a.remove(); },
};
