// Measures where faces sit in framed shots across whole chapters: (facePoint - actor.eye) in metres, and how far
// the face bows below the line to the lens (radians; negative tips above it). `--off` measures the keyed animation.
// `--authored` measures hand-placed shots of medium size or tighter instead.
//   node tests/shrek-the-third/motion/framing.mjs [--off] [--authored] [--json out.json] [--hero] [chapter ...]
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CHAPTERS } from '../../../games/shrek-the-third/core/chapters.js';

const args = process.argv.slice(2);
const flag = n => { const i = args.indexOf(n); if (i < 0) return false; args.splice(i, 1); return true; };
const opt = n => { const i = args.indexOf(n); return i < 0 ? null : args.splice(i, 2)[1]; };
const off = flag('--off'), authored = flag('--authored'), hero = flag('--hero'), out = opt('--json'), one = opt('--one');
const pct = (v, p) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : NaN; };
const f2 = v => (v >= 0 ? ' ' : '') + v.toFixed(3);

if (!one) {
  const todo = args.length ? [...args] : CHAPTERS.map(c => c.id), rows = [];
  const next = () => new Promise(res => {
    const id = todo.shift(); if (!id) return res();
    const p = spawn(process.execPath, [fileURLToPath(import.meta.url), '--one', id, ...(off ? ['--off'] : []), ...(authored ? ['--authored'] : []), ...(hero ? ['--hero'] : [])]); let o = '';
    p.stdout.on('data', d => (o += d)); p.stderr.on('data', d => process.stderr.write(d));
    p.on('close', () => { for (const l of o.split('\n')) if (l[0] === '{') rows.push(JSON.parse(l)); next().then(res); });
  });
  await Promise.all([next(), next(), next(), next()]);
  if (out) writeFileSync(out, JSON.stringify(rows));
  const line = (k, r) => `${k.padEnd(34)} n=${String(r.length).padStart(5)}  dy p10 ${f2(pct(r.map(x => x.dy), 0.1))} med ${f2(pct(r.map(x => x.dy), 0.5))} p90 ${f2(pct(r.map(x => x.dy), 0.9))}  side p90 ${f2(pct(r.map(x => x.dx), 0.9))}  bow p10 ${f2(pct(r.map(x => x.bow), 0.1))} p90 ${f2(pct(r.map(x => x.bow), 0.9))}`;
  console.log(line('all', rows));
  if (!authored) console.log(line('tight (ecu close mcu)', rows.filter(r => /ecu|close|mcu/.test(r.kind))));
  const group = (name, key, min = 15) => {
    const G = {}; for (const r of rows) (G[key(r)] ||= []).push(r);
    console.log(`-- by ${name}`);
    for (const [k, r] of Object.entries(G).filter(([, r]) => r.length >= min).sort((a, b) => pct(a[1].map(x => x.dy), 0.1) - pct(b[1].map(x => x.dy), 0.1)).slice(0, 24)) console.log(line(k, r));
  };
  group('emotion', r => r.emo || '(silent)'); group('pose', r => r.base); group('clip', r => r.act || '-', 8); group('character', r => r.cast); group('character and pose', r => r.cast + ' ' + r.base);
  process.exit(0);
}

const { autoplay } = await import('../../../games/shrek-the-third/core/headless.js');
const { guessLips } = await import('../../../games/shrek-the-third/audio/lips.js');
const THREE = await import('../../../games/shrek-the-third/vendor/three.module.min.js');
const H = await import('../beasts/harness.mjs');
const K = await (hero ? H.makeHeroCast(1) : H.makeCast(0));
if (hero) await K.preload((await import('../../../games/shrek-the-third/beasts/hero/index.js')).heroLooks());
if (off) K.motion.enable(false);
const figs = new Map(), V = { figs, props: new Map() }, cam = new THREE.PerspectiveCamera(40, 16 / 9), v = new THREE.Vector3(), q = new THREE.Quaternion();
let n = 0, cuts = -1, since = 0; const buf = [];
await autoplay(one, { limit: 600, each(g) {
  if (n++ % 3) return;
  for (const [a, f] of figs) if (a.removed || g.actors.get(a.id) !== a || f.fig.costume !== a.costume) { f.fig.dispose(); figs.delete(a); }
  const c = g.cam; cam.position.fromArray(c.pos); cam.lookAt(v.fromArray(c.look)); cam.fov = c.fov; cam.updateMatrixWorld();
  const cut = c.cuts !== cuts; cuts = c.cuts; since = cut ? 0 : since + 0.1;
  const ctx = { V, g, camera: cam, cut, world: g.world, ground: (x, y, z) => g.world.ground(x, y, z)?.y ?? y, dist: 4, held: {} };
  const star = authored ? (c.kind === 'shot' && c.mode === 'shot' && g.cine ? c.star : null) : c.subject;
  for (const a of g.actors.values()) {
    if (!a.visible) continue;
    const d = Math.hypot(a.pos[0] - c.look[0], a.pos[2] - c.look[2]);
    if (d > 12 && a !== star && !a.speaking) { const f = figs.get(a); if (f) { f.fig.dispose(); figs.delete(a); } continue; }
    let f = figs.get(a);
    if (!f) { f = { fig: K.create(`${a.cast}:${a.costume}`, { seed: a.seed, hero: a === g.player, lod: 0, actor: a }), tp: a.teleported }; figs.set(a, f); }
    const fig = f.fig; fig.root.position.fromArray(a.pos); fig.root.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ');
    if (f.tp !== a.teleported) { f.tp = a.teleported; fig.teleport?.(); }
    if (a.speaking) guessLips(a.speaking);
    ctx.dist = cam.position.distanceTo(fig.root.position);
    fig.update(0.1, a, ctx);
  }
  if (!star || c.mode !== 'shot') return;
  if (authored) { const e = star.eye, d = Math.hypot(e[0] - c.pos[0], e[1] - c.pos[1], e[2] - c.pos[2]); if ((2 * d * Math.tan((c.fov * Math.PI) / 360)) / star.frame > 2.2) return; }
  else if (/wide|group|shot|full/.test(c.kind)) return;
  const fig = figs.get(star)?.fig; if (!fig?.S || fig.rig?.kind !== 'biped' || n % 2 === 0) return; // five samples a second
  fig.root.updateMatrixWorld(true);
  const p = fig.root.localToWorld(v.fromArray(fig.facePoint())), e = star.eye, hb = fig.S.i('head');
  const fw = new THREE.Vector3(0, 0, 1).applyQuaternion(fig.S.wq[hb]).applyQuaternion(fig.root.getWorldQuaternion(q));
  const to = cam.position.clone().sub(p), bow = Math.atan2(to.y, Math.hypot(to.x, to.z)) - Math.asin(Math.max(-1, Math.min(1, fw.y)));
  buf.push(JSON.stringify({ ch: one, cast: star.cast, base: fig.st.baseName, act: star.act?.clip || fig.st.fidget?.clip || '', emo: star.speaking?.emo || '', line: star.speaking?.id || '', kind: c.kind, since: +since.toFixed(1),
    dy: +(p.y - e[1]).toFixed(3), dx: +Math.hypot(p.x - e[0], p.z - e[2]).toFixed(3), bow: +bow.toFixed(3), pitch: +(-Math.asin(Math.max(-1, Math.min(1, fw.y)))).toFixed(3), look: !!star.lookAt }));
} });
process.stdout.write(buf.join('\n') + '\n', () => process.exit(0));
