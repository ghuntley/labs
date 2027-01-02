// Surveys how conversations are framed across the campaign.
//   node tests/neuromancer/bench/talk.mjs <outdir> [scene prefix,...]    PER=3 shots per scene   SHOTS=1 saves frames
import fs from 'node:fs';
import { host } from './host.mjs';
const [out, only = ''] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const H = await host(), p = await H.open(+(process.env.W || 960), +(process.env.H || 540));
await p.evaluate(s => { const R = __TRAILER__.view.R; R.fixed = s; R.resize(innerWidth, innerHeight, 1); }, +(process.env.SCALE || 0.4));
let ids = await p.evaluate(() => __TRAILER__.CHAPTERS.flatMap(c => c.scenes.map(s => s.id)));
if (only) ids = ids.filter(i => only.split(',').some(o => i === o || (o.endsWith('.') && i.startsWith(o))));
const all = [];
for (const id of ids) {
  const r = await p.evaluate(async ([id, per, shots]) => {
    const A = __TRAILER__, V = A.view, T = A.THREE, res = [];
    const { Sight } = await import('/games/neuromancer/js/gfx/world/sight.js').catch(() => import('/games/neuromancer/sight.js'));
    await A.scene({ id, until: () => true, warm: 0 });
    const g = A.game, sight = new Sight(V.K.W.static.children), seen = new Set();
    const ready = async () => { for (let i = 0; i < 2; i++) { V.update(0); await Promise.all([...V.people.values()].map(e => e.job)); } for (const e of V.people.values()) e.alpha = 1; };
    let n = 0;
    for (let i = 0; i < 40000 && res.length < per; i++) {
      const k = g.mode === 'play' ? g.goal.t : g.mode;
      if (k === 'say') {
        const who = g.line.who;
        if (who) {
          n++;
          const key = who + ':' + (g.stepI > 0 ? Math.floor(n / 6) : 0);
          if (!seen.has(key)) {
            seen.add(key); V.stage.settle(); await ready();
            for (let j = 0; j < 36; j++) { A.tick(1 / 30); V.update(1 / 30); }
            const c = V.R.cam, a = g.actor(who), me = !a && (who === g.p.look.replace(/\d+$/, '') || V.solo);
            const subj = a || (me ? g.p : null), e = subj && V.people.get(a ? a.id : 'me');
            const o = { id, n, who, set: g.sc.set, shot: V.shotOf, talking: V.talking, fov: Math.round(c.fov), rep: V.report().shot };
            if (e?.f && V.talking && !['screen', 'thing'].includes(V.shotOf)) {
              const h = e.f.bone('head').getWorldPosition(new T.Vector3()); h.y += 0.07;
              const d = h.distanceTo(c.position), to = Math.atan2(c.position.x - h.x, c.position.z - h.z);
              const fwd = new T.Vector3(0, 0, 1).applyQuaternion(e.f.bone('head').getWorldQuaternion(new T.Quaternion()));
              const face = Math.atan2(fwd.x, fwd.z), ang = Math.abs(Math.atan2(Math.sin(to - face), Math.cos(to - face)));
              const s = V.project(h.x, h.y, h.z);
              const dir = h.clone().sub(c.position).normalize(), end = h.clone().addScaledVector(dir, -0.25);
              const hit = sight.cast(c.position.x, c.position.y, c.position.z, end.x, end.y, end.z);
              // how much of the frame is filled by something nearer than the subject
              let near = 0, tot = 0;
              for (let y = -0.8; y <= 0.8; y += 0.4) for (let x = -0.8; x <= 0.8; x += 0.4) {
                const q = new T.Vector3(x, y, 0.5).unproject(c).sub(c.position).normalize().multiplyScalar(Math.min(d * 0.8, 1.2)).add(c.position); tot++;
                if (sight.cast(c.position.x, c.position.y, c.position.z, q.x, q.y, q.z) < 1) near++;
              }
              const vz = -h.clone().applyMatrix4(c.matrixWorldInverse).z;
              Object.assign(o, { d: +d.toFixed(2), ang: Math.round(ang * 57.3), sx: +s.x.toFixed(2), sy: +s.y.toFixed(2), hit: hit < 1 ? 1 : 0, near: +(near / tot).toFixed(2), blur: +Math.abs(vz - V.R.fx.focus).toFixed(2), pose: subj.pose, moving: subj.speed > 0.3 ? 1 : 0, vis: e.f.root.visible ? 1 : 0, tall: +(2 * d * Math.tan(c.fov / 114.6)).toFixed(2) });
            }
            if (shots) { V.fade = 0; A.step(1 / 60); o.img = document.getElementById('scene').toDataURL('image/jpeg', 0.8).slice(23); }
            res.push(o);
          }
        }
        for (let j = 0; j < 60; j++) g.idle(1 / 30);
        g.mode = 'next';
      } else if (k === 'choose') g.choose(0);
      else if (k === 'run') g.skipGoal();
      else if (k === 'leave' || k === 'chapterEnd') break;
      else if (g.mode === 'play' && ['fight', 'sneak', 'flee', 'chase'].includes(k)) { g.skipGoal(); }
      else g.update(1 / 30);
      for (const e of g.events.splice(0)) if (e.type === 'fx' || e.type === 'cut') V.event(e);
    }
    return res;
  }, [id, +(process.env.PER || 3), !!process.env.SHOTS]).catch(e => { console.log('FAIL', id, e.message); return []; });
  for (const o of r) {
    o.name = `${o.id.split('.').map(v => v.padStart(2, '0')).join('.')}_${String(o.n).padStart(2, '0')}_${o.who}`;
    if (o.img) { fs.writeFileSync(`${out}/${o.name}.jpg`, Buffer.from(o.img, 'base64')); delete o.img; }
    o.bad = o.rep < 0 ? 'report' : o.d === undefined ? '' : [o.hit && 'blocked', o.near > 0.3 && 'crowded', o.ang > 70 && !['lie', 'dead'].includes(o.pose) && 'profile', o.blur > 0.3 && 'blur', (o.sx < 0.15 || o.sx > 0.85 || o.sy < 0.08 || o.sy > 0.6) && 'offframe', !o.vis && 'hidden', o.d < 0.7 && 'close'].filter(Boolean).join(',');
    all.push(o); if (o.bad) console.log(JSON.stringify(o));
  }
}
fs.writeFileSync(`${out}/talk.json`, JSON.stringify(all));
const f = all.filter(o => o.d !== undefined || o.rep < 0), cnt = {};
for (const o of f) for (const b of o.bad.split(',').filter(Boolean)) cnt[b] = (cnt[b] || 0) + 1;
console.log(`${all.length} lines, ${f.length} framed, ${f.filter(o => o.bad).length} flawed`, JSON.stringify(cnt), 'mean angle', Math.round(f.reduce((s, o) => s + (o.ang || 0), 0) / f.length));
await H.close();
