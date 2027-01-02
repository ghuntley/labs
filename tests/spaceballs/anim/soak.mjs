// Runs the animator for every actor through whole chapters, in node, and reports bad poses.
//   node tests/spaceballs/anim/soak.mjs [chapter|act|all] [--every 3]
import '../tools/fresh.mjs';
import { autoplay } from '../../../games/spaceballs/js/core/run.js';
import { content, loadChapter, CHAPTERS } from '../../../games/spaceballs/js/core/content.js';
import { wrap } from '../../../games/spaceballs/js/core/util.js';
import { Animator } from '../../../games/spaceballs/js/anim/animator.js';
import { ROSTER, LOCAL, pick } from '../../../games/spaceballs/js/cast/roster.js';
import { init, load } from './harness.mjs';

await init();
const av = process.argv.slice(2), which = av[0] || 'all', every = +(av[av.indexOf('--every') + 1]) || 3;
const defs = new Map(), live = new Map();
async function def(b) {
  if (!defs.has(b)) {
    const m = (await load(`cast/${b}.bin`)).meta;
    const face = m.shapes ? { names: m.shapes, K: m.shapes.length, at: Object.fromEntries(m.shapes.map((s, i) => [s, i])) } : null;
    defs.set(b, { J: Float32Array.from(m.J), eye: m.eye, h: m.h, female: !!m.f, meta: m, sock: m.sock || {}, face, extra: m.extra || [] });
  }
  return defs.get(b);
}
for (const r of [...Object.values(ROSTER), ...Object.values(LOCAL)]) for (const e of Object.values(r)) for (const x of e.mix || [e]) await def(x.b);

let bad = 0, frames = 0, bodies = 0;
for (const c of CHAPTERS.filter(c => which === 'all' || c.id === which || c.act === which)) {
  const { ch, lines } = await loadChapter(c.id); let n = 0, errs = 0;
  const g = await autoplay(ch, { ...content, plays: { ...content.plays, ...(ch.plays || {}) }, lines, quick: false, input: g => {
    if (++n % every) return {};
    for (const a of g.actors.values()) {
      if (!a.visible) continue;
      let L = live.get(a);
      if (!L || L.c !== a.costume) {
        const e = pick(a.kind, a.costume, a.seed, g.setId), d = defs.get(e.b), h = a.h * (e.h || 1);
        const body = { def: d, height: h, scale: h / d.h, style: e.style || d.meta.style || a.kind, drive: {}, u: d.face ? { uFace: { value: new Float32Array(d.face.K) } } : {}, extra: {} };
        live.set(a, L = { c: a.costume, body, an: new Animator(body, a), ctx: { g, look: 0, lookPitch: 0, dist: 4, cam: g.cam.pos } }); bodies++;
      }
      const t = a.lookAt === 'cam' ? g.cam.pos : a.lookAt;
      L.ctx.look = t && t.x !== undefined ? wrap(Math.atan2(t.x - a.x, t.z - a.z) - a.yaw) : 0;
      L.ctx.snap = L.cut !== a.cut; L.cut = a.cut;
      try {
        const P = L.an.update(every / 30, a, L.ctx); frames++;
        if (!P.q.every(Number.isFinite) || !P.h.every(Number.isFinite) || (L.body.u.uFace && !L.body.u.uFace.value.every(Number.isFinite))) throw new Error('pose is not finite');
      } catch (e) { if (errs++ < 3) console.log(`  ${g.scene?.id} ${a.kind} ${a.loop}/${a.act?.name || '-'}: ${e.stack}`); bad++; }
    }
    return {};
  } });
  live.clear();
  console.log(`${errs || g.errors.length ? 'FAIL' : 'ok  '} ${c.id} ${g.time.toFixed(0)}s`);
  for (const e of g.errors) { bad++; console.log('  ', e); }
}
console.log(`${bodies} bodies, ${frames} poses, ${bad} problems`);
process.exit(bad ? 1 : 0);
