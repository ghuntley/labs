// Plays a scene on autopilot and keeps a still of every camera set-up it passes through.
//   node tests/dark-city/act1/reel.mjs out_dir chapter:scene[:beat] [max]
// Env: Q=medium SIZE=640x360 PICK=0 AFTER=0.7 (seconds into each set-up) ONLY=text (only lines containing it) FREE=1 (also free play)
import fs from 'node:fs';
import { launch, serve, open } from '../tools/browser.mjs';

const [out, spec, max = 40] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const [w, h] = (process.env.SIZE || '640x360').split('x').map(Number);
const [ch, sc, beat] = spec.split(':');
const s = await serve(), b = await launch();
const p = await open(b, `${s.base}/games/dark-city/?trailer=1&q=${process.env.Q || 'medium'}`, { w, h });
p.setDefaultTimeout(600000);
await p.waitForFunction(() => window.__TRAILER__);
await p.evaluate(async ([ch, sc, beat, pick]) => {
  const A = window.__TRAILER__;
  await A.scene(ch, /^\d+$/.test(sc) ? +sc : sc, { ...(/^\d+$/.test(beat || '') ? { beat: +beat } : { to: beat || undefined }), mute: true, pick });
  const { botInput } = await import('/games/dark-city/js/core/game.js');
  const g = A.game; g.botThorough = true;
  // let lines run their natural length
  g.o.voice.dur = l => Math.min(6, 1 + l.text.length / 16);
  A.script = g => { const i = botInput(g); i.next = false; i.skip = false; if (g.choice && g.beatT < 1.2) i.pick = -1; return i; };
  window.__seen = '';
}, [ch, sc, beat, +(process.env.PICK || 0)]);
for (let i = 0; i < +max;) {
  const r = await p.evaluate(async ([after, only, free]) => {
    const A = window.__TRAILER__, g = A.game, rig = A.stage.rig;
    for (let n = 0; n < 30 * 240; n++) {
      if (g.leaving) return null;
      A.skip(1 / 30);
      const sh = g.cam.shot, key = rig.mode === 'follow' ? 'f' + g.bi : rig.key + (sh?.cuts ? ':' + sh.cuts.filter(c => sh.t > c).length : '');
      if (key === window.__seen) continue;
      if (rig.mode === 'follow' && !free) { window.__seen = key; continue; }
      if (only && !g.line?.l.text.includes(only)) continue;
      window.__seen = key;
      for (let m = 0; m < after * 30 && !g.leaving && (!g.cam.shot || g.cam.shot === sh); m++) A.skip(1 / 30);
      const k0 = rig.key; rig.key = ''; A.step(1 / 30); await new Promise(r => setTimeout(r, 60)); for (let m = 0; m < 3; m++) A.step(1 / 30);
      if (rig.mode !== 'follow' && !g.cam.shot) window.__seen = rig.key; else if (k0 !== rig.key && !sh?.cuts) window.__seen = rig.key;
      return { d: A.frame('image/jpeg', 0.85), tag: `${g.bi}_${g.line ? g.line.l.group : g.task?.b.k}`, text: g.line?.l.text || g.goal || '', cam: rig.pos.map(v => v.toFixed(2)).join(',') };
    }
    return null;
  }, [+(process.env.AFTER || 0.7), process.env.ONLY || '', !!process.env.FREE]);
  if (!r) break;
  const f = `${String(i++).padStart(2, '0')}_${r.tag}`;
  fs.writeFileSync(`${out}/${f}.jpg`, Buffer.from(r.d.split(',')[1], 'base64'));
  console.log(f, r.cam, r.text.slice(0, 60));
}
await b.close(); s.stop();
