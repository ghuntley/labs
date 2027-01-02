// Surveys the follow camera across the campaign: the first view of each goal and a few moments along the way.
//   node tests/neuromancer/bench/walk.mjs <outdir> [scene prefix,...]    PER=2 goals per scene   SHOTS=1 saves frames (SHOTS=bad only flawed ones)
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
    await A.scene({ id, until: () => true, warm: 0 });
    const g = A.game, K = V.K, sight = K.sight();
    const ready = async () => { for (let i = 0; i < 2; i++) { V.update(0); await Promise.all([...V.people.values()].map(e => e.job)); } for (const e of V.people.values()) e.alpha = 1; };
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    const measure = (n, t) => {
      const c = V.R.cam, cp = c.position, e = V.people.get('me'), gy = K.floorAt(g.p.x, g.p.z) + (K.L.zeroG ? K.floatY || 0.3 : 0);
      const h = new T.Vector3(g.p.x, gy + 1.5, g.p.z), d = h.distanceTo(cp);
      let hid = 0;
      for (const y of [0.5, 1.0, 1.5]) { const q = new T.Vector3(g.p.x, gy + y, g.p.z), dir = q.clone().sub(cp).normalize(); q.addScaledVector(dir, -0.3); if (sight.cast(cp.x, cp.y, cp.z, q.x, q.y, q.z) < 1) hid++; }
      let near = 0, tot = 0, depth = 0;
      for (let y = -0.8; y <= 0.81; y += 0.4) for (let x = -0.8; x <= 0.81; x += 0.4) {
        const dir = new T.Vector3(x, y, 0.5).unproject(c).sub(cp).normalize(), q = dir.clone().multiplyScalar(12).add(cp); tot++;
        const s = sight.cast(cp.x, cp.y, cp.z, q.x, q.y, q.z) * 12; depth += s; if (s < Math.min(1.2, d * 0.7)) near++;
      }
      const tg = g.targets()[0] || g.foes[0];
      const off = tg && Math.hypot(tg.x - g.p.x, tg.z - g.p.z) > 2 ? Math.abs(wrap(Math.atan2(tg.x - cp.x, tg.z - cp.z) - V.yaw)) * 57.3 : 0;
      let body = 0;
      for (const o of [...g.actors.values(), ...V.crowd]) { const lx = h.x - cp.x, lz = h.z - cp.z, ll = Math.hypot(lx, lz) || 1, a = ((o.x - cp.x) * lx + (o.z - cp.z) * lz) / ll, b = Math.abs((o.x - cp.x) * lz - (o.z - cp.z) * lx) / ll; if (a > -0.2 && a < ll - 0.3 && b < 0.45) { const oe = o.f ? o : V.people.get(o.id); if (oe?.f?.root.visible && oe.f.u.uAlpha.value > 0.5) body++; } }
      const s = V.project(h.x, h.y, h.z);
      const o = { id, n, t, k: g.goal?.t, set: g.sc.set + (g.sc.variant ? '-' + g.sc.variant : ''), d: +d.toFixed(2), hid, near: +(near / tot).toFixed(2), depth: +(depth / tot).toFixed(1), off: Math.round(off), body, a: +(e?.alpha ?? 0).toFixed(2), sx: +s.x.toFixed(2), sy: +s.y.toFixed(2) };
      o.bad = [d < 1.5 && !K.L.tight && 'cramped', hid >= 2 && 'hidden', near / tot > 0.2 && 'crowded', depth / tot < 2.2 && !K.L.tight && 'wall', t === 0 && off > 70 && 'away', body && 'body'].filter(Boolean).join(',');
      if (shots && (shots === '1' || (shots === 'first' && t === 0) || (shots === 'bad' && o.bad))) { V.fade = 0; A.step(1 / 60); o.img = document.getElementById('scene').toDataURL('image/jpeg', 0.8).slice(23); }
      res.push(o);
    };
    let n = 0, fresh = true;
    for (let i = 0; i < 40000 && n < per; i++) {
      const k = g.mode === 'play' ? g.goal.t : g.mode;
      if (k === 'say') { for (let j = 0; j < 45; j++) g.idle(1 / 30); if (!fresh) { V.update(1 / 30); V.update(1 / 30); } g.mode = 'next'; }
      else if (k === 'choose') g.choose(0);
      else if (k === 'run') { g.skipGoal(); if (!fresh) V.snap = true; }
      else if (k === 'leave' || k === 'chapterEnd') break;
      else if (g.mode === 'play') {
        n++; V.stage.settle();
        if (fresh) { V.yaw = g.camYaw; V.snap = true; fresh = false; }
        else if (g.mode === 'play') V.update(0);
        await ready(); if (n === 1) V.snap = true;
        A.script = () => ({ mx: 0, my: 0 });
        for (let j = 0; j < 20; j++) { A.tick(1 / 30); V.update(1 / 30); }
        measure(n, 0); A.script = null;
        for (let j = 1; j <= 90 && g.mode === 'play'; j++) { A.tick(1 / 30); V.update(1 / 30); if (j % 75 === 0 && g.mode === 'play') measure(n, j / 30); }
        if (g.mode === 'play') g.skipGoal();
      } else if (k === 'task') g.skipGoal();
      else g.update(1 / 30);
      for (const e of g.events.splice(0)) if (e.type === 'fx' || e.type === 'cut') V.event(e);
    }
    return res;
  }, [id, +(process.env.PER || 2), process.env.SHOTS || '']).catch(e => { console.log('FAIL', id, e.message); return []; });
  for (const o of r) {
    o.name = `${o.id.split('.').map(v => v.padStart(2, '0')).join('.')}_${o.n}_${o.t}_${o.set}`;
    if (o.img) { fs.writeFileSync(`${out}/${o.name}.jpg`, Buffer.from(o.img, 'base64')); delete o.img; }
    all.push(o); if (o.bad) console.log(JSON.stringify(o));
  }
}
fs.writeFileSync(`${out}/walk.json`, JSON.stringify(all));
const cnt = {};
for (const o of all) for (const b of o.bad.split(',').filter(Boolean)) cnt[b] = (cnt[b] || 0) + 1;
const mean = k => (all.reduce((s, o) => s + o[k], 0) / all.length).toFixed(2);
console.log(`${all.length} views, ${all.filter(o => o.bad).length} flawed`, JSON.stringify(cnt), 'dist', mean('d'), 'near', mean('near'), 'depth', mean('depth'));
await H.close();
