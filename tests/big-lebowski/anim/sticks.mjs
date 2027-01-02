// Quick stick-figure strips of moves or clips, without a browser.
//   node tests/big-lebowski/anim/sticks.mjs OUT.jpg 'who:move[@secs][{json params}]' 'clip:m.sit.calm.0' ... [--n 8] [--yaw 0.6] [--say mood]
// With --say the figure speaks a line in that mood throughout.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { cast, mod } from '../cast/harness.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args.splice(i, 2)[1]; };
const n = +opt('n', 8), yaw = +opt('yaw', 0.6), say = opt('say', ''), seed = opt('seed', '');
const [out, ...items] = args;
const { A, make } = await cast(1);
await A.loadMoves('m'); await A.loadMoves('f');
const C = await mod('cast/anim/clips.js'), K = await mod('cast/anim/skeleton.js'), Sp = await mod('core/speech.js');

const grab = S => {
  const pt = (b, x, y, z) => Array.from(S.point([0, 0, 0], 0, b, x, y, z));
  return { p: Array.from(S.wp), x: [pt(9, 0.1, 0, 0), pt(13, -0.1, 0, 0), pt(5, 0, 0.09, 0.02), pt(5, 0, 0.09, 0.18)] };
};
const rows = [], figs = {};
for (const it of items) {
  const m = it.match(/^([^:]+):([^@{]+)(?:@([\d.]+))?(\{.*\})?$/), [, who, name, secs, js] = m;
  if (who === 'clip') {
    const S = new K.Skel(), P = new K.Pose();
    for (const k of Object.keys(C.LIB.clips).filter(k => new RegExp('^' + name + '$').test(k))) {
      const c = C.LIB.clips[k], fr = [];
      for (let i = 0; i < n; i++) { C.sample(c, c.dur * i / (n - 1 || 1), P, S.off[1]); S.fk(P); fr.push(grab(S)); }
      rows.push({ label: k, fr });
    }
    continue;
  }
  const f = figs[who] ||= await make(who);
  f.params = js ? JSON.parse(js) : {};
  f.perf = Sp.blankPerf(); f.talking = false;
  if (seed && f.an.reseed) f.an.reseed(seed + it);
  const dur = +(secs || 4);
  if (say) {
    const line = { key: it, text: 'Well, I think this whole business has gone on long enough, and somebody ought to do something about it before tonight.', mood: say, note: '' };
    const mn = Sp.manner(line), tr = Sp.perform(Sp.textTrack(line.text, dur + 1, mn));
    Object.assign(f.perf, { state: 'speak', mood: say, n: 1, t: 0, energy: tr.energy, line: { ...line, ...mn, dur: dur + 1, beats: tr.beats, phrases: tr.phrases } });
    f.talking = true;
  }
  f.play(name, 0, { restart: true });
  const fr = []; let t = 0;
  const step = d => { f.perf.t = t; f.update(d); t += d; };
  step(1 / 30);
  for (let i = 0; i < n; i++) {
    const to = 0.3 + dur * i / n; while (t < to) step(1 / 30);
    f.an.P.dirty = true; fr.push(grab(f.an.P.fk()));
  }
  rows.push({ label: it + (f.an.seat?.style ? ' ' + f.an.seat.style : ''), fr });
}
const tmp = path.join(os.tmpdir(), `sticks-${process.pid}.json`);
fs.writeFileSync(tmp, JSON.stringify({ rows, par: Array.from(K.PAR), body: K.BODY, yaw }));
const py = ['/tmp/bl/env/bin/python', 'python3'].find(p => !p.includes('/') || fs.existsSync(p));
execFileSync(py, ['-c', `
import sys, json, math
from PIL import Image, ImageDraw
D = json.load(open(sys.argv[1])); rows = D['rows']; par = D['par']; body = D['body']
cw, ch, s = 130, 190, 85; n = max(len(r['fr']) for r in rows)
im = Image.new('RGB', (cw * n, ch * len(rows)), (25, 25, 30)); d = ImageDraw.Draw(im)
c, sn = math.cos(D['yaw']), math.sin(D['yaw'])
for j, r in enumerate(rows):
    for i, f in enumerate(r['fr']):
        ox, oy = i * cw + cw / 2, j * ch + ch - 10
        pr = lambda p: (ox + (p[0] * c - p[2] * sn) * s, oy - p[1] * s)
        P = [f['p'][k * 3:k * 3 + 3] for k in range(len(par))]
        d.line([(ox - 55, oy), (ox + 55, oy)], fill=(90, 90, 90))
        for k in range(1, len(par)):
            b = body[k]; col = (90, 200, 255) if b.endswith('L') else (255, 140, 90) if b.endswith('R') else (230, 230, 230)
            d.line([pr(P[par[k]]), pr(P[k])], fill=col, width=3)
        x = f['x']
        d.line([pr(P[9]), pr(x[0])], fill=(255, 255, 0), width=2); d.line([pr(P[13]), pr(x[1])], fill=(255, 255, 0), width=2)
        hx, hy = pr(x[2]); R = 0.1 * s
        d.ellipse([hx - R, hy - R, hx + R, hy + R], outline=(230, 230, 230), width=2); d.line([pr(x[2]), pr(x[3])], fill=(0, 255, 0), width=2)
    d.text((3, j * ch + 1), r['label'], fill=(255, 255, 255))
im.save(sys.argv[2], quality=88)`, tmp, out]);
fs.rmSync(tmp);
console.log(out);
