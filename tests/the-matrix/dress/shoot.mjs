// Before-and-after captures of dressed sets.
//   node tests/the-matrix/dress/shoot.mjs btr-alley,hotel:day --out /tmp/dress [--views 2] [--q high] [--size 960x540]
//   node tests/the-matrix/dress/shoot.mjs --ch back-in:2,ambush:1 --at 4,12 --out /tmp/dress
//   --cam 'x,y,z,lx,ly,lz[,fov];...'  fixed cameras   --after   skip the "before" frame
//   --state 'p*=1'               set the state of matching props first
//   --cams file.json             {set: [[x,y,z,lx,ly,lz,fov], ...]} per set
//   --sheet file.jpg             compose pairs into one sheet (needs python3 with Pillow)
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { launch, args } from './harness.mjs';

const A = args(), out = resolve(A.out || '/tmp/dress'); mkdirSync(out, { recursive: true });
const size = (A.size || '960x540').split('x').map(Number);
const H = await launch({ q: A.q || 'high', size, args: ['dress=debug', A.args].filter(Boolean).join(','), quiet: true });
const pairs = [];

const grab = async file => { await H.page.screenshot({ path: file, type: 'jpeg', quality: 88 }); };
async function pair(name, label) {
  const a = `${out}/${name}_a.jpg`, b = `${out}/${name}_b.jpg`;
  const has = await H.page.evaluate(() => !!window.__TRAILER__.V.dressed);
  if (!A.after && has) {
    await H.page.evaluate(async () => { const T = window.__TRAILER__; T.V.dressed.show(false); T.app.g.cam.cuts++; await T.step(1 / 30, 3); });
    await grab(a);
    await H.page.evaluate(async () => { const T = window.__TRAILER__; T.V.dressed.show(true); T.app.g.cam.cuts++; await T.step(1 / 30, 3); });
  }
  await grab(b);
  pairs.push({ a: !A.after && has ? a : null, b, label });
  console.log(b);
}

// Choose viewpoints that look at clusters of placed items from reachable floor.
function views([n, fixed]) {
  const T = window.__TRAILER__, V = T.V, g = T.app.g, D = V.dressed;
  if (fixed) return fixed;
  const anchors = Object.values(g.setDef.anchors || {});
  const dbg = D?.debug;
  if (!dbg || !D.items.length) { const a = anchors[0] || [0, 0, 0, 0]; return [[a[0], a[1] + 1.6, a[2], a[0] + Math.sin(a[3] || 0) * 5, a[1] + 1.2, a[2] + Math.cos(a[3] || 0) * 5, 60]]; }
  const { L } = dbg, soup = L.soup;
  const items = D.items.filter(i => !i.owner).map(i => {
    const loud = i.isDecal && (i.d.hard >= 0.7 || /tag|graffiti|poster|bills|peel|exposed/.test(i.d.group));
    const w = i.isDecal ? (loud ? 1 : 0.25) : i.gen ? 0.5 : i.flat ? 0.35 : i.on === 'ceil' ? 0.4 : 0.8 + Math.min(1.5, i.size);
    return { c: i.c, w, n: i.n, floor: i.isDecal ? (Math.abs(i.n[1]) > 0.7 ? i.c[1] : i.c[1] - 1.2) : i.on === 'floor' ? i.box[1] : i.c[1] - 1.2 };
  });
  const score = c => items.reduce((s, i) => s + (Math.hypot(i.c[0] - c[0], i.c[1] - c[1], i.c[2] - c[2]) < 3.5 ? i.w : 0), 0);
  const step = Math.max(1, Math.floor(items.length / 200));
  // stay near where play happens; far corners are often unlit
  const away = c => (anchors.length ? Math.min(...anchors.map(a => Math.hypot(a[0] - c[0], (a[1] - c[1]) * 2, a[2] - c[2]))) : 0);
  // and on the storey where most of it happens
  const ys = anchors.map(a => a[1]).sort((a, b) => a - b), mid = ys[ys.length >> 1] ?? 0;
  const cands = items.filter((_, i) => i % step === 0).map(i => ({ c: i.c, s: score(i.c) / (1 + away(i.c) / 10) / (Math.abs(i.floor - mid) > 15 ? 8 : 1) })).sort((a, b) => b.s - a.s);
  const res = [], used = [];
  const stride = Math.max(1, Math.floor(L.nodes.length / 2500));
  let tries = 0;
  for (const k of cands) {
    if (res.length >= n || tries > 30) break;
    if (used.some(u => Math.hypot(u[0] - k.c[0], u[2] - k.c[2]) < 7 && Math.abs(u[1] - k.c[1]) < 3)) continue;
    tries++;
    const near = items.filter(i => Math.hypot(i.c[0] - k.c[0], i.c[1] - k.c[1], i.c[2] - k.c[2]) < 3.5).sort((a, b) => b.w - a.w);
    const W = near.reduce((s, i) => s + i.w, 0); let c = [0, 1, 2].map(j => near.reduce((s, i) => s + i.c[j] * i.w, 0) / W);
    const fy = near.reduce((s, i) => s + i.floor * i.w, 0) / W;
    const look = near.slice(0, 14);
    // aim at a real item when the centroid falls inside something
    if (!L.near(c[0], fy, c[2], 0.6, 1.5)) c = near[0].c.slice();
    let best = null;
    for (let q = 0; q < L.nodes.length; q += stride) {
      const nd = L.nodes[q], d = Math.hypot(nd.x - c[0], nd.z - c[2]);
      const indoor = nd.ceil - nd.y < 10, want = indoor ? 3.4 : 5.5;
      if (d < want * 0.55 || d > want * 1.6 || Math.abs(nd.y - fy) > 1.5 || nd.clear < 0.5) continue;
      const e = [nd.x, nd.y + 1.6, nd.z], dir = [c[0] - e[0], c[1] - e[1], c[2] - e[2]], l = Math.hypot(...dir);
      const dn = dir.map(v => v / l);
      let s = -Math.abs(d - want) * 0.7 + Math.min(nd.clear, 2) * 0.6 + (nd.k & 7 ? 0.8 : 0);
      if (best && s + 8 < best.s) continue;
      if (soup.cast(e, dn, l - 0.8)) continue;
      // nothing looming in the foreground
      const side = [-dn[2], 0, dn[0]];
      let open = 0; for (const o of [-0.5, 0.5]) { const v = [dn[0] + side[0] * o, 0, dn[2] + side[2] * o], m = Math.hypot(...v); if (!soup.cast(e, v.map(x => x / m), 1.8)) open++; }
      s += open * 0.8;
      let vis = 0;
      for (const i of look) {
        const p = i.n ? i.c.map((v, j) => v + i.n[j] * 0.1) : [i.c[0], i.c[1] + 0.1, i.c[2]];
        const v = [p[0] - e[0], p[1] - e[1], p[2] - e[2]], m = Math.hypot(...v), u = v.map(x => x / m);
        if (u[0] * dn[0] + u[1] * dn[1] + u[2] * dn[2] < 0.8) continue;
        if (i.n && -(u[0] * i.n[0] + u[1] * i.n[1] + u[2] * i.n[2]) < 0.25) continue;
        if (!soup.cast(e, u, m - 0.3)) vis += i.w;
      }
      s += vis * 1.5;
      if (!best || s > best.s) best = { s, e, indoor, vis };
    }
    if (!best || best.vis < 0.8) { used.push(k.c); continue; }
    used.push(k.c);
    res.push([...best.e, c[0], Math.min(best.e[1] + 0.3, Math.max(c[1], best.e[1] - 1.1)) + 0.1, c[2], best.indoor ? 68 : 62]);
  }
  if (!res.length) { const a = anchors[0] || [0, 0, 0, 0]; res.push([a[0], a[1] + 1.6, a[2], a[0] + Math.sin(a[3] || 0) * 5, a[1] + 1.2, a[2] + Math.cos(a[3] || 0) * 5, 60]); }
  return res;
}

const fixed = A.cam ? String(A.cam).split(';').map(c => c.split(',').map(Number)) : null;
const cams = A.cams ? JSON.parse(readFileSync(A.cams, 'utf8')) : {};
let count = 0;
for (const key of A._.flatMap(s => s.split(','))) {
  if (++count % 8 === 0) await H.open();
  const [id, variant = ''] = key.split(':');
  await H.page.evaluate(async ([id, variant, look, state]) => {
    const T = window.__TRAILER__; await T.sandbox(id, { cast: '', variant });
    if (look) T.app.g.look(look, {}, 0);
    for (const s of (state || '').split(',').filter(Boolean)) { const [k, v] = s.split('='), re = new RegExp('^' + k.replace('*', '.*') + '$'); for (const p of T.app.g.props.values()) if (re.test(p.id)) p.set({ state: +v }); }
    // background people only get in the way of a comparison
    const { crowds } = await import('./dress/collect.js');
    for (const m of crowds(T.V.root)) m.layers.disableAll();
    await T.skip(1.0, 0.1);
  }, [id, variant, A.look || null, A.state || null]);
  const st = await H.page.evaluate(() => { const s = window.__TRAILER__.V.dressed?.stats; return s && `${s.theme} props=${s.props} decals=${s.decals} tris=${s.tris} calls=${s.batches} ${s.totalMs}ms`; });
  console.log(key, st || 'undressed');
  const vs = await H.page.evaluate(views, [+(A.views || 1), fixed || cams[key] || null]);
  for (let i = 0; i < vs.length; i++) {
    const v = vs[i];
    await H.page.evaluate(async v => { const T = window.__TRAILER__; T.camera(v.slice(0, 3), v.slice(3, 6), v[6] || 60, { aperture: 0 }); await T.step(1 / 30, 6); }, v);
    await pair(`${key.replace(':', '-')}_${i}`, `${key}  [${v.map(x => x.toFixed(1)).join(',')}]`);
  }
}
if (A.ch) for (const key of String(A.ch).split(',')) {
  if (++count % 8 === 0) await H.open();
  const [ch, beat = 0] = key.split(':');
  await H.page.evaluate(async ([ch, beat]) => { await window.__TRAILER__.load(ch, +beat, { bars: false }); }, [ch, beat]);
  let t = 0;
  for (const at of String(A.at || '3').split(',').map(Number)) {
    await H.page.evaluate(async s => { const T = window.__TRAILER__; await T.skip(s, 0.2); await T.step(1 / 30, 4); }, Math.max(0.05, at - t)); t = at;
    const st = await H.page.evaluate(() => window.__TRAILER__.state());
    await pair(`${ch}_${beat}_${at}`, `${ch}:${beat} @${at}s ${st.set}`);
  }
}
writeFileSync(`${out}/pairs.json`, JSON.stringify(pairs));
await H.close();
if (A.sheet) {
  const py = `
import json,sys
from PIL import Image, ImageDraw
P=json.load(open(sys.argv[1])); W=int(sys.argv[3]); cols=int(sys.argv[4])
ims=[]
for p in P:
    b=Image.open(p['b']); h=int(W*b.height/b.width); b=b.resize((W,h),Image.LANCZOS)
    if p['a']:
        a=Image.open(p['a']).resize((W,h),Image.LANCZOS); im=Image.new('RGB',(W*2+4,h),(255,255,255)); im.paste(a,(0,0)); im.paste(b,(W+4,0))
        d=ImageDraw.Draw(im); lab='before  '+p['label'].split('  [')[0]; d.rectangle((0,0,10+6*len(lab),16),fill=(0,0,0)); d.text((4,2),lab,fill=(255,255,255)); d.rectangle((W+4,0,W+50,16),fill=(0,0,0)); d.text((W+8,2),'after',fill=(255,255,0))
    else:
        im=b; d=ImageDraw.Draw(im); d.rectangle((0,0,300,16),fill=(0,0,0)); d.text((4,2),p['label'][:48],fill=(255,255,255))
    ims.append(im)
w,h=ims[0].size; rows=(len(ims)+cols-1)//cols
S=Image.new('RGB',(cols*w+(cols-1)*6,rows*h+(rows-1)*6),(20,20,20))
for i,im in enumerate(ims): S.paste(im,((i%cols)*(w+6),(i//cols)*(h+6)))
S.save(sys.argv[2],quality=86); print(sys.argv[2])
`;
  const r = spawnSync('python3', ['-c', py, `${out}/pairs.json`, resolve(A.sheet), String(A.w || 640), String(A.cols || 1)], { stdio: 'inherit' });
  if (r.status) console.log('sheet failed');
}
process.exit(0);
