// Photographs props where they stand in the game's sets, loading each set once.
//   node tests/dark-city/props/inset.mjs out_dir [--list inset.json] [--only regex] [--q high] [--size 960x540] [--old] [--keep]
// A shot: { id, ch, scene, beat, at, prop, near, yaw, pitch, zoom, fov, cam, give, who, ref }.
// `prop` frames a prop of that id (the one nearest `near` [x, z]) from its front; `give` puts a held item in the hand of `who` and frames it;
// `cam` is a fixed camera. `--old` shows the first generation. Compare with ../bench/sheet.py --list inset.json.
import fs from 'node:fs';
import { launch, serve, open } from '../tools/browser.mjs';

const [out, ...av] = process.argv.slice(2), O = {};
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) O[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
let list = JSON.parse(fs.readFileSync(O.list || new URL('./inset.json', import.meta.url), 'utf8'));
if (O.only) list = list.filter(s => new RegExp(O.only).test(s.id));
if (O.keep) list = list.filter(s => !fs.existsSync(`${out}/${s.id}.jpg`));
const [w, h] = (O.size || '960x540').split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
const key = s => [s.ch, s.scene, s.beat || 0, s.at || 0].join('/');
const groups = new Map(); for (const s of list) (groups.get(key(s)) || groups.set(key(s), []).get(key(s))).push(s);

const srv = await serve(), b = await launch(); let bad = 0;
const page = await open(b, `${srv.base}/games/dark-city/?trailer=1&q=${O.q || 'high'}${O.old ? '&props=old' : ''}`, { w, h });
page.setDefaultTimeout(600000);
await page.waitForFunction(() => window.__TRAILER__);
for (const G of groups.values()) {
  try {
    await page.evaluate(async s => {
      const A = window.__TRAILER__; await A.scene(s.ch, s.scene, { beat: s.beat || 0, mute: true, idle: !s.at });
      if (s.at > 1) A.skip(s.at - 1);
      A.advance(Math.min(1, s.at || 0.5)); A.idle = true;
    }, G[0]);
  } catch (e) { console.log('FAIL', key(G[0]), e.message.slice(0, 300)); bad++; continue; }
  for (const s of G) {
    const t0 = Date.now();
    try {
      const r = await page.evaluate(async s => {
        const A = window.__TRAILER__, R = A.R, T = R.THREE, g = A.game, st = A.stage;
        for (const a of g.actors.values()) { a._was ??= a.show; a.show = a._was && !!(s.give || s.people || s.cam); }
        let cam = s.cam, obj = null, who = null;
        if (s.give) {
          who = (s.who && g.actor(s.who)) || g.me || [...g.actors.values()].find(a => a.show);
          who.held = s.give; who.pose = s.pose || null; A.advance(0.2);
          for (let i = 0; i < 100; i++) {
            const f = st.figs.get(who.id)?.fig; obj = f?.slots?.handR?.obj || f?.motion?.slots?.handR?.obj;
            if (!obj) st.root.traverse(o => { if (!obj && o.userData.held && o.userData.id === s.give) obj = o; });
            if (obj) break; await new Promise(r => setTimeout(r, 50));
          }
          A.advance(1.2);
        } else if (s.prop) {
          const L = []; st.root.traverse(o => { if (o.userData.id === s.prop && o.userData.bounds && o.userData.set) L.push(o); });
          const far = o => { const p = o.getWorldPosition(new T.Vector3()); return Math.hypot(p.x - s.near[0], p.z - s.near[1]); };
          obj = s.near ? L.sort((a, b) => far(a) - far(b))[0] : L[0];
        }
        if ((s.prop || s.give) && !obj) throw new Error('not found');
        if (obj && !cam) {
          st.root.updateMatrixWorld(true);
          const bb = obj.userData.bounds, box = new T.Box3(new T.Vector3(bb[0], bb[1], bb[2]), new T.Vector3(bb[3], bb[4], bb[5])).applyMatrix4(obj.matrixWorld);
          const c = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3()), fov = s.fov || 35;
          const e = obj.matrixWorld.elements, base = who ? who.yaw : Math.atan2(e[8], e[10]);
          const ext = Math.max(size.y, Math.max(size.x, size.z) * 0.62, s.give ? 0.3 : 0.15);
          let d = ext / 2 / Math.tan(fov * Math.PI / 360) * (s.zoom || 1.5);
          c.y += (s.dy || 0) * size.y;
          let best = null;
          for (const k of [0, -1, 0.6, -0.6, 1.3, -1.3, 2, -2, 3]) {
            const a = base + (s.yaw ?? 0.5) * (k === -1 ? -1 : 1) + (k === -1 ? 0 : k), p = s.pitch ?? 0.25;
            const dir = [Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)];
            const free = g.world.ray(c.toArray(), dir, d + 0.2, 'see') - 0.2;
            if (!best || free > best.free + 0.05) best = { dir, free };
            if (free >= d) break;
          }
          const dd = Math.max(0.3, Math.min(d, best.free));
          cam = { pos: best.dir.map((v, i) => c.getComponent(i) + v * dd), at: c.toArray(), fov: dd < d ? Math.min(75, fov * d / dd) : fov, ap: 0.1 };
        }
        if (s.state && obj) obj.userData.set({ ...s.state });
        A.cam(cam || null); A.advance(0.1); await R.ready?.(); A.settle(s.settle);
        const S = R.stats?.() || {};
        return { d: A.frame('image/jpeg', 0.9), calls: S.calls, tris: S.tris, props: st.props.stats?.(), v: obj?.userData.variant, baked: !!obj?.userData.baked };
      }, s);
      fs.writeFileSync(`${out}/${s.id}.jpg`, Buffer.from(r.d.split(',')[1], 'base64')); delete r.d;
      const row = { id: s.id, ms: Date.now() - t0, ...r }; fs.appendFileSync(`${out}/log.jsonl`, JSON.stringify(row) + '\n'); console.log(JSON.stringify(row));
    } catch (e) { console.log('FAIL', s.id, e.message.slice(0, 300)); bad++; }
  }
}
await b.close(); srv.stop(); process.exit(bad ? 1 : 0);
