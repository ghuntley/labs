#!/usr/bin/env node
// Imports existing motion into a kit anim pack.
//   node tools/anim/import.mjs red-rising --out clips.bin [--clips 'slash*,roll'] [--prefix rr_] [--list]
//   node tools/anim/import.mjs take.bvh --out clips.bin [--loop] [--root]      (.bvh .glb .gltf .fbx)
//   node tools/anim/import.mjs recorded.json --out clips.bin                   (bridge.record() output)
// Games with an adapter: see harness/anim-hosts.js. For any other game, call bridge.record() in the page.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { Writer } from './pack.mjs';
import { NB, NCH, B, Pose, Skel } from '../../runtime/anim/skeleton.js';
import { qnlerp } from '../../runtime/anim/math.js';

const argv = process.argv.slice(2), pos = [], opt = {};
for (let i = 0; i < argv.length; i++) { if (argv[i].startsWith('--')) { const k = argv[i].slice(2); opt[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; } else pos.push(argv[i]); }
const src = pos[0], out = opt.out || 'clips.bin';
if (!src) { console.error('usage: import.mjs <game-slug|file> --out clips.bin [--clips glob,glob] [--prefix p_] [--list]'); process.exit(1); }
const kit = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

if (/\.(bvh|glb|gltf|fbx|blend|npz)$/i.test(src)) {
  const py = [process.env.KIT_PYTHON, '/tmp/kit/venv/bin/python'].find(p => p && fs.existsSync(p)) || 'python3';
  const args = [path.join(kit, 'py/anim/convert.py'), out, ...pos];
  for (const k of ['clips', 'name', 'src', 'cat']) if (opt[k]) args.push('--' + k, opt[k]);
  for (const k of ['loop', 'root']) if (opt[k]) args.push('--' + k);
  execFileSync(py, args, { stdio: 'inherit' }); process.exit(0);
}

const r3 = v => Math.round(v * 1000) / 1000;
const CATS = [[/walk|jog|run|sprint|march|sneak|limp|strut|shamble/i, 'loco'], [/talk|say|listen|chat|angry|nervous/i, 'talk'], [/idle|stand/i, 'idle'], [/sit|kneel|crouch|lie|getup/i, 'seat'],
  [/hit|knock|die|death|stagger|stun/i, 'react'], [/slash|cut|jab|cross|hook|kick|guard|block|shield|shoot|aim|cast|thrust|punch|heavy|lunge|sword|gun/i, 'fight'], [/jump|fall|land|roll|dash|slide|leap/i, 'move']];

// Derive contacts, steps, hits and gait phase for a recorded clip.
function finish(def, info = {}) {
  const n = def.p.length / 3; const rate = (n - 1) / def.dur, sk = new Skel(), P = new Pose();
  const q = Float32Array.from(def.q), p = Float32Array.from(def.p), c = Float32Array.from(def.c);
  const S = NB * 4;
  if (def.loop) {
    // spread any seam over the last third
    const a = Math.floor(n * 0.66), fix = new Float32Array(4), inv = [0, 0, 0, 1];
    for (let b = 0; b < NB; b++) {
      const o = b * 4, e = (n - 1) * S + o; inv[0] = -q[e]; inv[1] = -q[e + 1]; inv[2] = -q[e + 2]; inv[3] = q[e + 3];
      mul(fix, q.subarray(o, o + 4), inv);
      for (let i = a; i < n; i++) { const u = (i - a) / (n - 1 - a), d = qnlerp([0, 0, 0, 1], 0, [0, 0, 0, 1], 0, fix, 0, u * u * (3 - 2 * u)), k = i * S + o; mul(q.subarray(k, k + 4), d, q.slice(k, k + 4)); }
    }
    for (let d = 0; d < 3; d++) { const e = p[d] - p[(n - 1) * 3 + d]; for (let i = a; i < n; i++) p[i * 3 + d] += (e * (i - a)) / (n - 1 - a); }
  }
  const W = new Float32Array(n * NB * 3);
  const fk = () => { for (let i = 0; i < n; i++) { P.q.set(q.subarray(i * S, i * S + S)); P.p.set(p.subarray(i * 3, i * 3 + 3)); sk.fk(P); W.set(sk.wp, i * NB * 3); } };
  fk();
  const at = (i, b, d) => W[(i * NB + b) * 3 + d];
  const m = { name: def.name, dur: r3(def.dur), loop: !!def.loop, cat: def.cat && def.cat !== 'host' ? def.cat : (CATS.find(([re]) => re.test(def.name))?.[1] || 'custom'), src: def.src || 'host' };
  for (const k in def) if (!['q', 'p', 'c', 'name', 'dur', 'loop', 'cat', 'src'].includes(k)) m[k] = def[k];
  let speed = info.speed || def.speed || 0;
  if (m.loop && speed > 0.2) {
    m.cat = 'loco'; m.speed = r3(speed);
    // cycles start with the left foot furthest forward
    let best = 0, bz = -1e9; for (let i = 0; i < n - 1; i++) { const z = at(i, B.ftL, 2) - at(i, B.ftR, 2); if (z > bz) { bz = z; best = i; } }
    const roll = (arr, s) => { const t = arr.slice(); for (let i = 0; i < n; i++) { const j = (i + best) % (n - 1); arr.set(t.subarray(j * s, j * s + s), i * s); } };
    roll(q, S); roll(p, 3); roll(c, NCH); roll(W, NB * 3);
  } else speed = 0;
  const ev = [], con = {};
  ['L', 'R'].forEach((s, k) => {
    const b = B['ft' + s]; let lo = 1e9; for (let i = 0; i < n; i++) lo = Math.min(lo, at(i, b, 1));
    const on = []; for (let i = 0; i < n; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1), vx = ((at(i1, b, 0) - at(i0, b, 0)) * rate) / (i1 - i0), vz = ((at(i1, b, 2) - at(i0, b, 2)) * rate) / (i1 - i0) + speed;
      on.push(at(i, b, 1) < Math.min(lo, 0.14) + 0.05 && Math.hypot(vx, vz) < Math.max(0.4, speed * 0.45));
    }
    if (m.loop) on[n - 1] = on[0];
    for (let i = 0; i < n; i++) c[i * NCH + 14 + k] = on[i] ? 1 : 0;
    const spans = []; for (let i = 0; i < n; i++) if (on[i] && !on[i - 1]) { let j = i; while (on[j + 1]) j++; if (j - i >= 2) { spans.push([r3(i / rate), r3(j / rate)]); if (i > 0 || (m.loop && !on[n - 2])) ev.push([r3(i / rate), 'step_' + s.toLowerCase()]); } i = j; }
    if (spans.length) con[s] = spans;
  });
  if (con.L || con.R) m.contacts = con;
  if (info.hit > 0 && info.hit < def.dur) {
    const i = Math.round(info.hit * rate); let limb = 'handR', bz = -1e9;
    for (const l of ['handR', 'handL', 'ftR', 'ftL']) { const z = at(i, B[l], 2) - (l[0] === 'f' ? 0.25 : 0) + (l === 'handR' ? 0.1 : 0); if (z > bz) { bz = z; limb = l; } }
    const h = [0, 1, 2].map(d => r3(at(i, B[limb], d))); m.hits = [{ t: r3(info.hit), limb, at: h, reach: h[2] }]; m.cat = 'fight'; m.cancel = r3(Math.min(def.dur, info.hit + 0.25)); ev.push([r3(info.hit), 'hit']);
  }
  if (ev.length && !m.events) m.events = ev.sort((a, b) => a[0] - b[0]);
  if (!m.loop && /^(die|death)/i.test(def.name.replace(opt.prefix || '', ''))) { m.hold = true; m.from = 'stand'; m.to = 'lie'; }
  if (m.loop && /(^|_)sit/i.test(def.name) && at(0, 0, 1) < 0.8) m.posture = 'sit';
  return { ...m, q, p, c };
}
function mul(o, a, b) { const [x, y, z, w] = a, [X, Y, Z, W] = b; o[0] = w * X + x * W + y * Z - z * Y; o[1] = w * Y - x * Z + y * W + z * X; o[2] = w * Z + x * Y - y * X + z * W; o[3] = w * W - x * X - y * Y - z * Z; }

const w = new Writer();
if (src.endsWith('.json')) {
  for (const d of [].concat(JSON.parse(fs.readFileSync(src, 'utf8')))) w.add(finish({ ...d, name: (opt.prefix || '') + d.name }, d));
} else {
  const { open } = await import('./browser.mjs');
  const b = await open({ width: 64, height: 64 });
  try {
    await b.page.goto(b.base + '/blank.html');
    const list = await b.page.evaluate(async ({ src, who }) => {
      const { HOSTS } = await import('/tests/book-kit/harness/anim-hosts.js');
      if (!HOSTS[src]) throw new Error(`no adapter for '${src}'. Known: ${Object.keys(HOSTS).join(', ')}. Otherwise record in the page with bridge.record().`);
      const { Figure, mannequin } = await import('/tests/book-kit/runtime/core/figure.js');
      const { Bridge } = await import('/tests/book-kit/runtime/anim/bridge.js');
      const H = await HOSTS[src](who || undefined);
      const f = new Figure({ joints: mannequin(1.75).joints });
      const br = new Bridge({}, f, H.actor, { preset: src });
      window.IMP = { H, br };
      for (const k in H.clips) H.clips[k].speed *= br.k / br.sk.k;   // host metres -> reference metres
      return H.clips;
    }, { src, who: opt.who });
    if (opt.list) { for (const k in list) console.log(k, list[k].dur.toFixed(2) + 's', list[k].loop ? 'loop' : '', list[k].speed ? list[k].speed.toFixed(2) + 'm/s' : '', list[k].hit ? 'hit@' + list[k].hit : ''); await b.close(); process.exit(0); }
    const res = opt.clips ? String(opt.clips).split(',').map(g => new RegExp('^' + g.replace(/\*/g, '.*') + '$')) : [/./];
    for (const k of Object.keys(list).filter(k => res.some(r => r.test(k)))) {
      const d = await b.page.evaluate(({ k, fps }) => {
        const { H, br } = window.IMP, c = H.clips[k], d = br.record(k, Math.min(c.dur, 30), t => H.pose(k, t), { fps, loop: c.loop });
        return { ...d, q: Array.from(d.q), p: Array.from(d.p), c: Array.from(d.c) };
      }, { k, fps: +(opt.fps || 30) });
      w.add(finish({ ...d, name: (opt.prefix || '') + k, src: 'game:' + src }, list[k]));
    }
  } finally { await b.close(); }
}
const size = w.save(out);
console.log(`${w.parts.size} clips, ${(size / 1024).toFixed(0)} KB -> ${out}`);
