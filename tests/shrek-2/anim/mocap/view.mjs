// Stick-figure strips for choosing cuts. Needs Python with Pillow.
//   node view.mjs out.jpg src[@from-to] ... [--n 10] [--yaw 30]
//   node view.mjs out.jpg --bank file.bin regex [--ref shrek]
import { writeFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { take } from './process.mjs';
import { bodyHeading, meanAngle } from './extract.mjs';

const av = process.argv.slice(2), opt = (k, d) => { const i = av.indexOf('--' + k); return i < 0 ? d : av.splice(i, 2)[1]; };
const n = +opt('n', 10), yaw = +opt('yaw', 30), bank = opt('bank'), ref = opt('ref', 'shrek:human'), size = +opt('size', 130);
const [out, ...list] = av, rows = [];
const r3 = p => [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)];

if (bank) {
  const G = '../../../../games/shrek-2/anim/';
  const Mo = await import(G + 'motion.js'), { Pose } = await import(G + 'pose.js'), { nodeStage } = await import('../node.mjs');
  const b = readFileSync(bank); Mo.BANK.clips = {}; Mo.decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const { S } = await nodeStage([ref]); const B = S.driver(S.add(ref)).B, P = new Pose(B), m = Mo.frameBuf();
  const re = new RegExp(list[0] || '.');
  for (const c of Object.values(Mo.BANK.clips)) {
    if (!re.test(c.name) || c.gait) continue;
    const cells = [];
    for (let i = 0; i < n; i++) {
      const t = (c.dur * i) / (c.loop ? n : n - 1); P.rest(); Mo.fit(P, c, Mo.at(c, t, m), c.upper ? { upper: true } : {}); B.solve(P.v);
      cells.push({ ...figure(B), h: B.H, yaw, label: i ? t.toFixed(2) : `${c.name} ${c.dur.toFixed(1)}` });
    }
    rows.push({ cells });
  }
} else for (const item of list) {
  const [src, sp] = item.split('@'); const mo = await take(src), dur = (mo.frames.length - 1) / mo.fps;
  const [a, b] = sp ? sp.split('-').map(Number) : [0, dur];
  const fr = mo.frames.slice(Math.round(a * mo.fps), Math.round(b * mo.fps) + 1), hd = (meanAngle(fr.map(bodyHeading)) * 180) / Math.PI;
  const floor = Math.min(...fr.map(F => Math.min(F.p.toeL.y, F.p.toeR.y)));
  const cells = [];
  for (let i = 0; i < n; i++) {
    const F = fr[Math.round(((fr.length - 1) * i) / (n - 1))], p = k => { const q = r3(F.p[k]); q[1] -= floor; return q; };
    const bones = [[p('mid'), p('sh'), 0], [p('sh'), p('head'), 0], [p('armL'), p('armR'), 0], [p('thighL'), p('thighR'), 0]];
    for (const [s, k] of [['L', 1], ['R', 2]]) for (const [x, y] of [['arm', 'fore'], ['fore', 'hand'], ['thigh', 'shin'], ['shin', 'foot'], ['foot', 'toe']]) bones.push([p(x + s), p(y + s), k]);
    const h = F.p.head.clone(); h.y += 0.08 - floor; const f = h.clone(); f.x += 0; const fw = F.p.head.clone().set(0, 0, 0.18).applyQuaternion(F.q.head).add(h);
    bones.push([r3(h), r3(fw), 3]);
    cells.push({ bones, head: r3(h), h: 1.9, c: [F.p.mid.x, F.p.mid.z], yaw: yaw + hd, label: (i ? '' : src + ' ') + (a + ((b - a) * i) / (n - 1)).toFixed(1) });
  }
  rows.push({ cells });
}
export function figure(B) {
  const J = B.S.j, p = k => r3(J[k].p), bones = [[p('hips'), p('spine'), 0], [p('spine'), p('chest'), 0], [p('chest'), p('upperchest'), 0], [p('upperchest'), p('neck'), 0], [p('neck'), p('head'), 0]];
  for (const [s, k] of [['_l', 1], ['_r', 2]]) {
    bones.push([p('neck'), p('upperarm' + s), 0], [p('hips'), p('thigh' + s), 0]);
    for (const [x, y] of [['upperarm', 'forearm'], ['forearm', 'hand'], ['thigh', 'shin'], ['shin', 'foot']]) bones.push([p(x + s), p(y + s), k]);
    const h = J['hand' + s], t = h.p.clone().set((k === 1 ? 1 : -1) * B.palm * 1.8, 0, 0).applyQuaternion(h.q).add(h.p); bones.push([p('hand' + s), r3(t), k]);
    const f = J['foot' + s], q = B.toe.clone().applyQuaternion(f.q).add(f.p); bones.push([p('foot' + s), r3(q), k]);
  }
  const e = B.eyes.clone(), fw = e.clone().set(0, 0, B.headR * 1.5).applyQuaternion(J.head.q).add(e); bones.push([r3(e), r3(fw), 3]);
  return { bones, head: r3(e), hr: B.headR };
}
writeFileSync('/tmp/sticks.json', JSON.stringify({ cols: n, size, rows }));
execFileSync('python3', [join(import.meta.dirname, 'sticks.py'), '/tmp/sticks.json', out], { stdio: 'inherit' });
console.log(out);
