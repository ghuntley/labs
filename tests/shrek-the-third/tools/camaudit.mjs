// Finds framed shots of speakers that go wrong: seen from behind, hidden by a bystander or a wall, or out of frame.
//   node tools/camaudit.mjs [chapter|owner|all] [--aspect 1.78] [--all] [--json]
import { Game, flush } from '../../../games/shrek-the-third/core/game.js';
import { makeEnv } from '../../../games/shrek-the-third/core/headless.js';
import { CHAPTERS } from '../../../games/shrek-the-third/core/chapters.js';
import { loadChapter } from '../../../games/shrek-the-third/core/registry.js';
import { viewFov } from '../../../games/shrek-the-third/core/layout.js';
import { sub, norm, dot, cross, dist, wrap, yawTo, lerp, clamp } from '../../../games/shrek-the-third/core/math.js';
import { args } from './lib.mjs';

const a = args(), want = a._[0] || 'all', aspect = +a.aspect || 16 / 9, out = [];
const FRAMED = /^(ecu|close|mcu|medium|low|high|ots|full)$/;

export function judge(g, s) {
  const c = g.cam, e = s.eye, f = norm(sub(c.look, c.pos)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), v = sub(e, c.pos), z = dot(v, f);
  const th = Math.tan(viewFov(c.fov, aspect) * Math.PI / 360), x = dot(v, r) / (z * th * aspect), y = dot(v, u) / (z * th);
  const bad = [];
  const off = Math.abs(wrap(yawTo(s.pos, c.pos) - s.yaw));
  if (off > 1.75 && !/^(lie|down|swoon)/.test(s.base)) bad.push('behind'); else if (off > 1.3 && !/^(lie|down|swoon)/.test(s.base)) bad.push('profile');
  if (z < 0.1 || Math.abs(x) > 0.95 || Math.abs(y) > 0.85) bad.push('outside');
  if (!g.world.clear(e, c.pos, 'cam')) bad.push('wall');
  const dx = e[0] - c.pos[0], dz = e[2] - c.pos[2], l2 = dx * dx + dz * dz || 1;
  for (const o of g.actors.values()) {
    if (o === s || !o.visible || o.removed || s.mount?.on === o || o.mount?.on === s) continue;
    const t = ((o.pos[0] - c.pos[0]) * dx + (o.pos[2] - c.pos[2]) * dz) / l2; if (t < -0.05 || t > 0.9) continue;
    const yy = lerp(c.pos[1], e[1], clamp(t)); if (yy > o.eye[1] + 0.12 * o.height || yy < o.pos[1]) continue;
    if (Math.hypot(o.pos[0] - c.pos[0] - dx * t, o.pos[2] - c.pos[2] - dz * t) < o.radius * 0.8) { bad.push('blocked:' + o.id); break; }
  }
  return { bad, off: +off.toFixed(2), size: +(2 * z * th / s.frame).toFixed(2), x: +x.toFixed(2), y: +y.toFixed(2), d: +dist(c.pos, e).toFixed(2) };
}

for (const ch of CHAPTERS) {
  if (want !== 'all' && ch.id !== want && ch.owner !== want) continue;
  const def = await loadChapter(ch.id);
  for (let b = 0; b < def.beats.length; b++) {
    const g = new Game(makeEnv({ voice: () => 0 }), { headless: true, auto: true, quiet: true, seed: 1, aspect, hints: false });
    await g.start(def, b); await flush();
    let t = 0; const seen = new Set();
    while (g.state === 'play' && g.beat === b && t < 240) {
      g.step(1 / 30); t += 1 / 30; await flush();
      const L = g.line; if (!L || seen.has(L) || L.t < Math.min(0.6, L.dur * 0.5)) continue; seen.add(L);
      if (!g.cine || g.cam.mode !== 'shot' || g.cam.blend) continue;
      const s = g.cam.subject || L.actorRef; if (!s || !s.visible) continue;
      if (!FRAMED.test(g.cam.kind) && !a.all) continue;
      const j = judge(g, s);
      out.push({ ch: ch.id, owner: ch.owner, beat: b, line: L.id, who: s.cast, kind: g.cam.kind, base: s.base, ...j });
    }
  }
}
if (a.json) console.log(JSON.stringify(out));
else {
  const n = {};
  for (const o of out) { for (const k of o.bad) { const q = k.split(':')[0]; n[q] = (n[q] || 0) + 1; } if (o.bad.length) console.log(`${o.ch}:${o.beat} ${o.line.padEnd(16)} ${o.who.padEnd(11)} ${o.kind.padEnd(7)} ${o.base.padEnd(12)} off ${o.off} size ${o.size}  ${o.bad.join(' ')}`); }
  console.log(out.length, 'shots', JSON.stringify(n));
}
