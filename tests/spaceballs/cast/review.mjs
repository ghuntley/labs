// Review sheets for the cast and its animation, rendered in the real engine.
//   node tests/spaceballs/cast/review.mjs turn starr,barf --out /tmp/r/a.jpg          turntable
//   node tests/spaceballs/cast/review.mjs face starr --out ...                        close-ups from four sides
//   node tests/spaceballs/cast/review.mjs line starr,barf,vespa --out ...             one view each
//   node tests/spaceballs/cast/review.mjs moods starr [--moods joy,anger] --out ...   expression sheet
//   node tests/spaceballs/cast/review.mjs shapes starr --out ...                      every facial shape
//   node tests/spaceballs/cast/review.mjs strip starr --act wave --out ...            frames across an action
//   node tests/spaceballs/cast/review.mjs loops starr --pose sit,kneel --out ...      one frame per loop
//   node tests/spaceballs/cast/review.mjs acts starr --act wave,nod --out ...         the peak of each action
//   node tests/spaceballs/cast/review.mjs props starr --held mug,rifle --out ...
//   node tests/spaceballs/cast/review.mjs jobs file.json --out ...
// A name starting with @ is a body file in assets/cast rather than a cast id.
// WEBKIT=1 renders in Playwright's WebKit.
// Options: --q medium --cell 320x400 --cols 4 --look studio --a 0.4 --view full|face|bust --st k:v --fx k:v --held x --pose x --walk 1.7 --n 6 --t 1
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { serve } from '../tools/serve.mjs';
import { launch, pw } from '../tools/browser.mjs';
import { MOODS, LOOPS, ACTS, HELD } from '../../../games/spaceballs/js/core/vocab.js';

const A = {}, pos = []; const av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true; else pos.push(av[i]);
const [mode, arg = 'starr'] = pos, who = arg.split(',');
const kv = s => Object.fromEntries((s || '').split(',').filter(Boolean).map(p => { const [k, v] = p.split(':'); return [k, v === undefined ? 1 : +v]; }));
const base = { st: kv(A.st), fx: kv(A.fx), held: A.held, heldL: A.heldL, pose: A.pose, walk: +A.walk || 0, mood: A.mood, talk: !!A.talk, t: +(A.t ?? 1), a: +(A.a ?? 0.35), view: A.view, zoom: +A.zoom || 1, tpose: !!A.tpose, lift: +A.lift || 0, with: A.with };
let cells = [];
const list = (s, d) => (s && s !== true ? s.split(',') : d);
if (mode === 'turn') for (const w of who) for (const a of [0, 0.7, 1.57, 3.14]) cells.push({ ...base, who: w, a, view: A.view || 'full', label: `${w} ${a}` });
else if (mode === 'face') for (const w of who) for (const a of [0, 0.6, 1.57, 2.6]) cells.push({ ...base, who: w, a, view: 'face', label: `${w} ${a}` });
else if (mode === 'sheet') for (const w of who) cells.push({ ...base, who: w, a: 0.3, view: 'full', label: w }, { ...base, who: w, a: 2.6, view: 'full', label: w }, { ...base, who: w, a: 0.15, view: 'face', label: w }, { ...base, who: w, a: 0.9, view: 'face', label: w });
else if (mode === 'line') for (const w of who) cells.push({ ...base, who: w, view: A.view || 'full', label: w });
else if (mode === 'moods') for (const m of list(A.moods, MOODS)) cells.push({ ...base, who: who[0], mood: m, view: A.view || 'face', label: m, t: 1.5 });
else if (mode === 'shapes') cells.push({ ...base, who: who[0], view: 'face', shapes: true });
else if (mode === 'strip') for (const act of list(A.act, [null])) for (let i = 0, n = +A.n || 8; i < n; i++) cells.push({ ...base, who: who[0], act, u: act ? (i + 0.5) / n : undefined, t: act ? 0.6 : (i / n) * (+A.span || 1.2) + 0.5, view: A.view || 'full', label: `${act || A.pose || 'walk'} ${i}`, keep: !act });
else if (mode === 'loops') for (const p of list(A.pose, LOOPS)) cells.push({ ...base, who: who[0], pose: p, view: A.view || 'full', label: p, t: +(A.t ?? 1.3) });
else if (mode === 'acts') for (const act of list(A.act, ACTS)) cells.push({ ...base, who: who[0], act, u: A.u ? +A.u : 'hit', view: A.view || 'full', label: act, t: 0.5 });
else if (mode === 'props') for (const h of list(A.held, HELD)) cells.push({ ...base, who: who[0], held: h, view: A.view || 'bust', label: h });
else if (mode === 'jobs') cells = JSON.parse(readFileSync(arg, 'utf8')).map(c => ({ ...base, who: A.who || 'starr', label: [c.who, c.pose, c.act, c.held].filter(Boolean).join(' '), ...c }));
const face = cells[0]?.view === 'face';
const [w, h] = (A.cell || (face ? '300x300' : '280x400')).split('x').map(Number);
const cols = +A.cols || Math.min(cells.length > 1 ? cells.length : 6, face ? 6 : mode === 'turn' || mode === 'face' || mode === 'sheet' ? 4 : 6);
const out = A.out || '/tmp/review.jpg'; mkdirSync(dirname(out), { recursive: true });

const srv = await serve(0), b = process.env.WEBKIT ? await pw().webkit.launch() : await launch();
let bad = 0;
try {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message, e.stack?.split('\n')[1]); });
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|WebGL/.test(m.text()))) { if (m.type() === 'error') bad++; console.log(m.type().toUpperCase(), m.text().slice(0, 1500)); } });
  await p.goto(`http://127.0.0.1:${srv.address().port}/games/spaceballs/?capture=1&q=${A.q || 'medium'}${A.args ? '&' + A.args : ''}`);
  await p.waitForFunction('window.__CAP__', null, { timeout: 90000 });
  await p.evaluate(o => window.__CAP__.open(o), { query: `set=${A.set || 'studio'}&cast=extra&look=${A.look || 'studio'}` });
  const url = await p.evaluate(run, { cells, w, h, cols, key: A.key !== undefined ? +A.key : 0.35, light: A.light === '0' ? false : A.light, settle: +(A.settle ?? 6) });
  writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); console.log(out);
} finally { await b.close(); srv.close(); }
process.exit(bad ? 1 : 0);

async function run({ cells, w, h, cols, key, light, settle }) {
  const C = window.__CAP__, V = C.V, g = C.g, THREE = V.THREE;
  const { clip } = await import('/games/spaceballs/js/core/clips.js');
  const { CAST } = await import('/games/spaceballs/js/core/vocab.js');
  await C.skip(1); g.grade.fade = 0; V.opts.focus = 0; V.opts.motion = 0;
  for (const a of [...g.actors.values()]) a.remove();
  g.cam.shot({ pos: [0, 1.5, 5], at: [0, 1, 0], fov: 40 }); g.cam.dof = 0;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const spawn = async (c, id = 'r', at = [0, 0, 0, 0]) => {
    let cast = c.who, o = { pose: c.pose || 'idle', held: c.held, heldL: c.heldL, st: { ...c.st }, fx: { ...c.fx }, seed: c.seed ?? 0.3, fixed: true, mood: c.mood };
    if (cast[0] === '@') { o.body = cast.slice(1); const k = o.body.split('_')[0]; cast = CAST[k] ? k : 'extra'; if (c.look) o.look = c.look; }
    if (c.extra) o.extra = true;
    const a = g.spawn(id, cast, at, o); if (c.mood) a.feel(c.mood, c.k || 2);
    if (c.talk) a.talk = { L: { mood: c.mood || 'calm', k: 2, text: 'Well now, that is quite something to behold, my friend.' }, text: 'Well now, that is quite something to behold, my friend.', t: 0, dur: 1e9 };
    for (let i = 0; i < 300 && !V.bodies.has(a); i++) { V.sync(0); if (!V.bodies.has(a)) await sleep(30); }
    return a;
  };
  const adv = (s, list) => { const n = Math.max(1, Math.round(s * 30)); for (let i = 0; i < n; i++) { for (const a of list) { a.step(1 / 30); if (a.talk) a.talk.t += 1 / 30; } g.t += 1 / 30; V.sync(1 / 30); } };
  let cur = null, curKey = '', others = [];
  if (cells[0]?.shapes) {
    const a = await spawn(cells[0]); const names = (V.body(a).head?.face || V.body(a).def.face)?.names || [];
    cells = ['none', ...names].map(n => ({ ...cells[0], shape: n, label: n })); a.remove(); V.sync(0);
  }
  const rows = Math.ceil(cells.length / cols), sheet = document.createElement('canvas'); sheet.width = w * cols; sheet.height = h * rows;
  const x = sheet.getContext('2d'), one = document.createElement('canvas'); one.width = w; one.height = h;
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i], k = JSON.stringify([c.who, c.pose, c.held, c.heldL, c.st, c.fx, c.mood, c.walk, c.talk, c.with, c.seed, c.look]);
    if (k !== curKey || (c.act && !c.keep)) {
      cur?.remove(); others.forEach(o => o.remove()); others = []; V.sync(0);
      cur = await spawn(c); curKey = k; cur._t = 0;
      if (c.walk) { cur.driven = true; cur.speed = c.walk; cur.vz = c.walk; }
      for (const [j, o] of (c.others || []).entries()) others.push(await spawn({ ...o, st: o.st || {} }, 'o' + j, o.at));
      if (c.walk) cur.driven = true;
    }
    const a = cur, B = V.bodies.get(a); if (!B) { console.error('no body for ' + c.who); continue; }
    const all = [a, ...others];
    const step = s => { if (c.walk) { const n = Math.max(1, Math.round(s * 30)); for (let j = 0; j < n; j++) { a.z += c.walk / 30; a.driven = true; a.speed = c.walk; g.t += 1 / 30; V.sync(1 / 30); } } else adv(s, all); };
    if (c.t > a._t) { step(c.t - a._t); a._t = c.t; }
    if (c.act) {
      const m = clip(c.act), u = c.u === undefined || c.u === 'hit' ? Math.min(0.95, (m.hit + (c.after ?? 0.05)) / m.d) : c.u;
      a.do(c.act, { hold: true, upper: c.upper }); for (const o of others) if (c.others[others.indexOf(o)].act) o.do(c.others[others.indexOf(o)].act, { hold: true });
      step(Math.max(1 / 30, u * m.d));
    }
    const body = B.body;
    if (c.tpose) { body.bones.forEach((bn, j) => { bn.quaternion.identity(); }); body.bones[0].position.fromArray(body.rest, 0); }
    if (c.shape || c.face) { const f = body.head?.W || body.u.uFace?.value; if (f) { f.fill(0); if (c.shape && c.shape !== 'none') body.setFace(c.shape, 1); for (const [n, v] of Object.entries(c.face || {})) body.setFace(n, v); } }
    if (c.js) await new Function('body', 'B', 'V', 'g', 'a', 'THREE', `return (async()=>{${c.js}})()`)(body, B, V, g, a, THREE);
    body.root.updateMatrixWorld(true);
    const H = body.height, eye = body.worldOf('eyes', new THREE.Vector3()), hip = body.worldOf('hips', new THREE.Vector3());
    const hs = (body.def.meta.hs || 1) * body.scale * (body.def.meta.faceK || 1);
    let at, d, fov = 30;
    if (c.view === 'face') { at = eye.clone(); at.y -= 0.02 * hs; const hd = body.worldOf('head', new THREE.Vector3()); at.lerp(hd, 0.25); d = 1.05 * hs * (c.fz || 1); }
    else if (c.view === 'bust') { at = eye.clone().lerp(hip, 0.4); d = H * 1.75; }
    else if (c.view === 'hand') { at = body.worldOf('handR', new THREE.Vector3()); d = 1.3; }
    else { at = new THREE.Vector3(a.x, a.y + H * 0.52, a.z); if (c.follow !== false && (c.act || c.pose)) { at.x = hip.x; at.z = hip.z; at.y = Math.max(a.y + H * 0.3, Math.min(at.y, hip.y + H * 0.05)); } d = H * (c.act || (c.pose && c.pose !== 'idle') ? 2.9 : 2.35) * (body.def.meta.wideK || 1); }
    d /= c.zoom || 1; at.y += c.lift || 0;
    const ang = (c.a ?? 0.35) + a.yaw, el = c.el ?? (c.view === 'face' ? 0.03 : 0.12);
    const cam = { x: at.x + Math.sin(ang) * Math.cos(el) * d, y: at.y + Math.sin(el) * d, z: at.z + Math.cos(ang) * Math.cos(el) * d };
    V.cine = () => ({ pos: cam, at, fov });
    const hold = B.an.update; B.an.update = () => {};
    g.cutscene = key > 0 ? 1 : 0; V.keyV = key;
    V.cineOn = a; V.cineDof = 0; if (c.light !== undefined || light !== undefined) g.cam.light = c.light ?? light;
    V.cuts = -9; V.render(0); V.render(0);
    V.settle?.(settle); if (V.R.grab) V.R.grab(one);
    B.an.update = hold;
    const cx = (i % cols) * w, cy = Math.floor(i / cols) * h;
    x.drawImage(V.R.grab ? one : V.R.canvas, cx, cy, w, h);
    if (c.label) { x.font = '13px sans-serif'; x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(cx, cy, x.measureText(c.label).width + 8, 17); x.fillStyle = '#ff0'; x.fillText(c.label, cx, cy + 13); }
    if (c.walk && Math.abs(a.z) > 4) { a.z = 0; }
  }
  return sheet.toDataURL('image/jpeg', 0.88);
}
