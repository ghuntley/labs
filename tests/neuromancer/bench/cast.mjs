// Portraits of the cast in a studio or inside a set.
//   node tests/neuromancer/bench/cast.mjs <outdir> case,molly+mirrors
// MODE=face|bust|body|both|turn|expr|anim  ARG=...  SET=chat: AT=x,y,z  W=640 H=640 Q=high
import fs from 'node:fs';
import { host } from './host.mjs';
const [O, WHO] = process.argv.slice(2); fs.mkdirSync(O, { recursive: true });
const HS = await host(), p = await HS.open(+(process.env.W || 640), +(process.env.H || 640));
{
  const mode = process.env.MODE || 'both', set = process.env.SET || '';
  await p.evaluate(async ([set, at]) => {
    const A = __TRAILER__, V = A.view, T = A.THREE, base = '/games/neuromancer/js/gfx/';
    const P = await import(base + 'people.js'), S = await import(base + 'cast/shade.js'), F = await import(base + 'cast/face.js'), Ac = await import(base + 'actors.js');
    await F.loadLips();
    const H = window.H = { P, S, F, Ac, at: at ? at.split(',').map(Number) : [0, 0, 0], set };
    if (set) { const [id, v = ''] = set.split(':'); await A.vista({ set: id, variant: v, warm: 0.1 }); V.clearCrowd(); V.fade = 0; V.fadeTo = 0; A.camera({ from: [0, 1, 3], at: [0, 1, 0], fov: 40 }); A.step(1 / 60, 1, false); }
    else {
      await V.R.setLook({ bg: '#2a2c30', grade: { vig: 0.2, grain: 0, ca: 0 } });
      const fl = new T.Mesh(new T.CircleGeometry(6, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#18191c' })); V.R.scene.add(fl);
    }
    V.R.fx.fade = 0; V.R.fx.dof = 0;
    H.L = { sh: Float32Array.from([0.55, 0.57, 0.62, 0, 0, 0, 0.25, 0.27, 0.32, 0, 0, 0]), keys: [{ dir: new T.Vector3(0.7, 0.6, 0.8).normalize().toArray(), col: [3.2, 3.0, 2.8] }, { dir: new T.Vector3(-0.8, 0.5, -0.7).normalize().toArray(), col: [1.6, 1.9, 2.4] }], spec: 1, rim: [0.08, 0.09, 0.11] };
    H.make = async spec => {
      if (H.f) H.P.dropPerson(H.f);
      const [id, ...wear] = spec.split('+'); const [CAST] = [(await import('/games/neuromancer/core/cast.js')).CAST];
      const ex = { still: true }; if (wear.length || !CAST[id] || window.RAW) { ex.body = id; ex.wear = wear; }
      const f = H.f = await H.P.person(id, ex); f.t = 1.3; V.R.scene.add(f.root); H.st = { x: H.at[0], y: H.at[1], z: H.at[2], yaw: 0, dist: 1 };
      f.update(0.016, H.st); f.update(0.5, H.st);
      if (set) V.shade({}, f, H.at[0], H.at[1] + 1.3, H.at[2], { talk: true, toward: [0.5, 0.45, 0.74] }); else H.P.lightPerson(f, [1, 1, 1], H.L);
      if (f.face) { f.face.pose({}); f.face.gx = f.face.gy = 0; f.extras(0.016, H.st); }
    };
    H.shot = (kind, a = 0.35, zoom = 1) => {
      const cam = V.R.cam, f = H.f, h = f.bone('head').getWorldPosition(new T.Vector3());
      let d, c, fov;
      if (kind === 'face') { d = 1.0; c = h.clone().add(new T.Vector3(0, 0.07, 0.02)); fov = 20 / zoom; }
      else if (kind === 'bust') { d = 1.6; c = h.clone().add(new T.Vector3(0, -0.12, 0)); fov = 26 / zoom; }
      else { d = 5; c = new T.Vector3(H.at[0], H.at[1] + 0.95, H.at[2]); fov = 25 / zoom; }
      cam.position.set(c.x + Math.sin(a) * d, c.y + 0.03, c.z + Math.cos(a) * d); cam.up.set(0, 1, 0); cam.lookAt(c); cam.fov = fov; cam.near = 0.05; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      V.R.focus(c); V.R.render(1 / 60); return document.getElementById('scene').toDataURL('image/jpeg', 0.88).slice(23);
    };
  }, [set, process.env.AT || '']);
  if (process.env.RAW) await p.evaluate(() => { window.RAW = 1; });
  const save = (n, d) => fs.writeFileSync(`${O}/${n}.jpg`, Buffer.from(d, 'base64'));
  for (const who of WHO.split(',')) {
    try {
      const out = await p.evaluate(async ([who, mode, arg]) => {
        const H = window.H, o = {}; await H.make(who); const f = H.f;
        if (mode === 'both' || mode === 'face') o.a = H.shot('face');
        if (mode === 'bust') o.u = H.shot('bust');
        if (mode === 'both' || mode === 'body') o.b = H.shot('body', 0.4);
        if (mode === 'turn') for (const [i, a] of [0, 0.8, 1.57, 3.14].entries()) o['t' + i] = H.shot(arg || 'bust', a);
        if (mode === 'expr') {
          const E = { n: {}, aa: { aa: 0.85 }, ee: { ee: 1, aa: 0.15 }, oh: { oh: 1 }, oo: { oo: 1.6, oh: 0.25 }, mm: { mm: 1.3 }, ff: { ff: 1.1 }, ch: { ch: 1.2 }, blink: { blink: 1 }, ...H.F.MOODS };
          for (const k of (arg ? arg.split(',') : Object.keys(E))) { f.face.pose(E[k]); o[k] = H.shot('face', 0.25); }
        }
        if (mode === 'anim') {
          for (const c of arg.split(',')) {
            const [clip, t = '0.5', kind = 'body'] = c.split('@'); f.init = false;
            const st = { ...H.st }; if (clip[0] === ':') st.pose = clip.slice(1); else if (clip[0] === '!') Object.assign(st, JSON.parse(clip.slice(1))); else { st.clip = clip; st.clipT = +t; }
            for (let i = 0; i < 20; i++) f.update(0.05, { ...st });
            o[c.replace(/[^a-z0-9.]/gi, '_')] = H.shot(kind, 0.6);
          }
        }
        return o;
      }, [who, mode, process.env.ARG || '']);
      for (const k in out) save(`${who}_${k}`, out[k]);
    } catch (e) { HS.bad++; console.log('FAIL', who, e.message.slice(0, 500)); }
  }
}
await HS.close();
