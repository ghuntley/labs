// Captures the fixed comparison shots.
//   node tests/neuromancer/bench/shoot.mjs <outdir> [filter,filter|all|more] 
// W=1280 SCALE=1 Q=high ROOT=<repo root to serve> BASE=<url> EV=<js run before each frame is taken> EXTRA=<json of extra shots>
// VARIANTS=<json {name: js}> also draws each shot once per variant into <outdir>/<name>/
// Needs playwright-core on NODE_PATH and CHROME.
import fs from 'node:fs';
import { host } from './host.mjs';
import { SHOTS, MORE } from './shots.mjs';
const [out, filter = ''] = process.argv.slice(2);
if (!out) { console.error('usage: shoot.mjs outdir [filter]'); process.exit(1); }
const W = +(process.env.W || 1280), H = +(process.env.H || Math.round(W * 9 / 16));
const extra = process.env.EXTRA ? JSON.parse(fs.existsSync(process.env.EXTRA) ? fs.readFileSync(process.env.EXTRA, 'utf8') : process.env.EXTRA) : null;
let list = Object.entries(extra || (filter === 'all' ? { ...SHOTS, ...MORE } : filter === 'more' ? MORE : filter ? { ...SHOTS, ...MORE } : SHOTS));
if (filter && !extra && filter !== 'all' && filter !== 'more') list = list.filter(([n]) => filter.split(',').some(f => n.includes(f)));
fs.mkdirSync(out, { recursive: true });
const HS = await host(), open = HS.open;

async function take([s, ev, vars]) {
  const A = __TRAILER__, V = A.view, wait = ms => new Promise(r => setTimeout(r, ms));
  const ready = async () => { for (let i = 0; i < 3; i++) { V.update(0); await Promise.all([...V.people.values()].map(e => e.job)); await wait(30); } for (const e of V.people.values()) e.alpha = 1; };
  let note = '';
  if (s.run) {
    const [id, at] = s.run;
    if (id === 'raid') await A.coop({ at, warm: 0.5, hud: !!s.hud }); else await A.run({ id, at, warm: 0.5, hud: !!s.hud });
    note = id;
  } else if (s.vista) {
    const [set, variant, from, at, fov] = s.vista; await A.vista({ set, variant, warm: 0.2 });
    A.camera({ from: from || V.K.vista.pos, at: at || V.K.vista.at, fov: fov || 60 }); A.step(1 / 60, 1, false); V.R.focus(new A.THREE.Vector3(...(at || V.K.vista.at))); note = set;
  } else {
    const [id, what, arg] = s.say || s.narr || s.play;
    await A.scene({ id, until: () => true, warm: 0, hud: !!s.hud });
    const g = A.game; let n = s.say ? arg || 1 : s.narr ? what || 1 : 1, hit = false;
    const want = k => s.say ? k === 'say' && g.line.who === what : s.narr ? k === 'say' && !g.line.who : g.mode === 'play' && (!what || k === what);
    for (let i = 0; i < 30000; i++) {
      const k = g.mode === 'play' ? g.goal.t : g.mode;
      if (want(k) && --n <= 0) { hit = true; break; }
      if (k === 'say') { for (let j = 0; j < 90; j++) g.idle(1 / 30); g.mode = 'next'; }
      else if (k === 'choose') g.choose(0);
      else if (k === 'run') g.skipGoal();
      else if (k === 'leave' || k === 'chapterEnd') break;
      else if (g.mode === 'play' && ['fight', 'sneak', 'flee', 'chase'].includes(k)) g.skipGoal();
      else g.update(1 / 30);
      for (const e of g.events.splice(0)) if (e.type === 'fx') V.event(e);
    }
    if (!hit) throw new Error('moment not found');
    g.events.length = 0; V.stage.settle(); V.yaw = g.camYaw; V.snap = true;
    await ready(); V.snap = true;
    // loading order varies, so start the figures afresh from a fixed seed
    let sd = 12345; Math.random = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296);
    V.clearPeople(); await ready(); V.snap = true;
    if (s.play) { A.skip(arg ?? 1); await ready(); }
    else { A.skip(1.2); A.hud.finishLine(); }
    note = `${g.sc.set}${g.sc.variant ? ':' + g.sc.variant : ''} ${g.line && s.say ? g.line.text.slice(0, 40) : g.goal?.t || ''}`;
  }
  if (s.cam) { A.camera({ from: s.cam[0], at: s.cam[1], fov: s.cam[2] || 50 }); A.step(1 / 60, 1, false); }
  if (ev) await (new Function('A', 'V', 'return (async()=>{' + ev + '})()'))(A, V);
  V.fade = 0; V.fadeTo = 0;
  // a few drawn frames let anything temporal settle
  for (let i = 0; i < (s.frames ?? 1); i++) A.step(1 / 60);
  const i = V.R.r.info.render, c = document.getElementById('scene'), calls = i.calls, tris = Math.round(i.triangles / 1000);
  const more = {};
  if (vars) { const img = c.toDataURL('image/jpeg', 0.9).slice(23); for (const [k, js] of Object.entries(vars)) { await (new Function('A', 'V', 'return (async()=>{' + js + '})()'))(A, V); for (let j = 0; j < (s.frames ?? 1); j++) A.step(0); more[k] = c.toDataURL('image/jpeg', 0.9).slice(23); } return { note, calls, tris, tex: V.report().tex, img, more }; }
  return { note, calls: i.calls, tris: Math.round(i.triangles / 1000), tex: V.report().tex, img: s.hud ? null : c.toDataURL('image/jpeg', 0.9).slice(23) };
}

const stats = {}, vars = process.env.VARIANTS ? JSON.parse(fs.existsSync(process.env.VARIANTS) ? fs.readFileSync(process.env.VARIANTS, 'utf8') : process.env.VARIANTS) : null;
for (const [name, s] of list) {
  const t = Date.now();
  try {
    const p = await open(...(s.size || [W, H]));
    if (process.env.SCALE && !s.size) await p.evaluate(k => { const R = __TRAILER__.view.R; if (R.fixed !== k) { R.fixed = k; R.resize(innerWidth, innerHeight, 1); } }, +process.env.SCALE);
    const r = await p.evaluate(take, [{ frames: +(process.env.FRAMES || 1), ...s }, process.env.EV || '', vars]);
    for (const [k, img] of Object.entries(r.more || {})) { fs.mkdirSync(`${out}/${k}`, { recursive: true }); fs.writeFileSync(`${out}/${k}/${name}.jpg`, Buffer.from(img, 'base64')); } delete r.more;
    if (r.img) fs.writeFileSync(`${out}/${name}.jpg`, Buffer.from(r.img, 'base64')); else await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 90, timeout: 300000 });
    delete r.img; stats[name] = r;
    console.log(`${name} ${r.calls} calls ${r.tris}k ${r.tex}MB ${Date.now() - t}ms | ${r.note}`);
  } catch (e) { HS.bad++; console.log('FAIL', name, e.message.slice(0, 500)); }
}
fs.writeFileSync(`${out}/stats.json`, JSON.stringify(stats, null, 1));
await HS.close();
