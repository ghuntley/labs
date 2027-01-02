// Measures how well scenes are staged: speakers out of frame or hidden, bodies inside one another,
// walks that stop short, stretched activities and repeated errands.
// node tests/shrek/tools/staging.mjs [chapter|realm|all]
import { autoplay } from '../../../games/shrek/engine/autoplay.js';
import { CHAPTERS } from '../../../games/shrek/engine/chapters.js';
import { loadChapter } from '../../../games/shrek/engine/registry.js';
import { Actor } from '../../../games/shrek/engine/actor.js';
import { flat, dist, sub, unit, toSegment } from '../../../games/shrek/engine/math.js';
import { project, viewFov } from '../../../games/shrek/engine/layout.js';

const onScreen = (g, p, m = 0) => { const [x, y, z] = project(g, p, 160, 90); return z > 0.05 && x > -m * 1.6 && x < 160 + m * 1.6 && y > -m * 0.9 && y < 90 + m * 0.9; };
// Who stands between the lens and a point.
function blocker(g, a, p) {
  const c = g.cam.pos;
  for (const o of g.actors.values()) {
    if (o === a || !o.visible || o.mount?.on === a || a.mount?.on === o || o.h * o.size < 0.5) continue;
    const s = toSegment(o.pos[0], o.pos[2], c, p); if (s.t <= 0.02 || s.t >= 0.95) continue;
    const y = c[1] + (p[1] - c[1]) * s.t, top = Math.max(o.eye[1] + o.headSize * 0.5, o.pos[1] + 0.3);
    if (s.d < Math.min(o.r * o.size, 3) * 0.8 && y > o.pos[1] && y < top) return o;
  }
  return null;
}

export async function staging(id) {
  const ch = await loadChapter(id), out = [], T = { talk: 0, seen: 0, face: 0, big: 0, games: [], jobs: {} };
  const note = (g, m) => { const s = `${id}/${g.scene?.id}: ${m}`; if (!out.includes(s)) out.push(s); };
  const go = Actor.prototype.go;
  Actor.prototype.go = function (t, o = {}) {
    const r = go.call(this, t, o);
    const short = this.goal?.short || 0;
    if (short > 1.5) { const many = Array.isArray(t) && (Array.isArray(t[0]) || typeof t[0] === 'string' || t[0] instanceof Actor), want = this.g.spot(many ? t.at(-1) : t).pos; note(this.g, `${this.id} has no path to ${want.map(Math.round)} (${short.toFixed(0)} m short)`); }
    return r;
  };
  const dt = 1 / 20; let n = 0, cuts = 0, game = null, lastUse = null, pile = new Map();
  try {
    await autoplay(ch, { dt, limit: 600, each(g) {
      n++;
      const G = g.ui.game;
      if (G !== game) { if (game) T.games.push({ at: game._at, kind: game.kind, sec: game.t }); game = G; if (G) G._at = `${id}/${g.scene.id}`; }
      const U = g.ui.use?.label; if (U && U !== lastUse) { T.jobs[U] = (T.jobs[U] || 0) + 1; } if (U || n % 40 === 0) lastUse = U;
      const L = g.line, a = L?.by;
      if (g.cam.stroll?.active) T.stroll = (T.stroll || 0) + dt;
      if (g.cam.cuts !== cuts) { cuts = g.cam.cuts; T.cuts = (T.cuts || 0) + 1; }
      if (a && a.visible && L.t > 0.5 && !g.cam.blendNow && g.post.fade < 0.5) {
        const e = a.eye, vis = onScreen(g, e, 0), d = dist(e, g.cam.pos);
        const size = a.headSize / (2 * d * Math.tan(viewFov(g.cam.fov, g.aspect) / 114.6));
        if (g.cine) {
          if (!L._chk && L.t > 0.8) {
            L._chk = 1; const who = blocker(g, a, e);
            if (!vis) note(g, `${L.id}: ${a.id} speaks out of frame`);
            else if (!g.world.clear(e, g.cam.pos, true)) note(g, `${L.id}: ${a.id} is behind a wall`);
            else if (who) note(g, `${L.id}: ${who.id} blocks ${a.id}`);
            else if (size < 0.03) note(g, `${L.id}: ${a.id} is tiny in frame`);
          }
        } else {
          T.talk += dt;
          if (vis && !blocker(g, a, e)) { T.seen += dt; const to = unit(sub(g.cam.pos, e)); if (Math.sin(a.yaw) * to[0] + Math.cos(a.yaw) * to[2] > -0.2) T.face += dt; if (size > 0.07) T.big += dt; }
        }
      }
      if (n % 5) return;
      const S = g.cam.shotNow;
      if (S?.on && [].concat(S.on).length <= 3 && !g.cam.blendNow && S.t > 1 && g.post.fade < 0.5) for (const s of [].concat(S.on)) if (s.eye && !s.gone && s.visible && !onScreen(g, s.eye, -3)) note(g, `${s.id} drifts out of its shot${G ? ' during ' + G.kind : ''}`);
      const A = [...g.actors.values()].filter(o => o.visible && !o.mount && o.mode === 'walk' && o.up && o.solid);
      for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
        const p = A[i], q = A[j]; if (g.sys?.fight || Math.abs(p.pos[1] - q.pos[1]) > 1) continue;
        const k = p.uid + ':' + q.uid;
        if (flat(p.pos, q.pos) < (p.r + q.r) * 0.6 && onScreen(g, p.chest)) { const t = (pile.get(k) || 0) + 0.25; pile.set(k, t); if (t > 1.5) note(g, `${p.id} and ${q.id} stand inside each other`); } else pile.delete(k);
      }
    } });
  } finally { Actor.prototype.go = go; }
  for (const m of T.games) if (m.sec > 25 && m.kind !== 'rhythm') out.push(`${m.at}: ${m.kind} lasts ${m.sec.toFixed(0)} s`);
  for (const [k, v] of Object.entries(T.jobs)) if (v >= 5) out.push(`${id}: "${k}" ${v} times`);
  return { id, out, T };
}
if (process.argv[1] === import.meta.filename) {
  const sel = process.argv[2] || 'all', sum = { talk: 0, seen: 0, face: 0, big: 0 };
  const pc = (v, t) => (t ? Math.round(v / t * 100) : 0) + '%';
  for (const c of CHAPTERS.filter(c => sel === 'all' || c.realm === sel || sel.split(',').includes(c.id))) {
    const { out, T } = await staging(c.id); for (const k in sum) sum[k] += T[k];
    console.log(`${c.id}: ${T.talk.toFixed(0)} s of talk in play; speaker in view ${pc(T.seen, T.talk)}, facing camera ${pc(T.face, T.talk)}, close ${pc(T.big, T.talk)}; ${T.cuts || 0} cuts`);
    for (const m of out) console.log('  ' + m);
  }
  console.log(`all: ${sum.talk.toFixed(0)} s; in view ${pc(sum.seen, sum.talk)}, facing ${pc(sum.face, sum.talk)}, close ${pc(sum.big, sum.talk)}`);
}
