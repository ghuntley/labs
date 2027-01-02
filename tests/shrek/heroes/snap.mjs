// Renders review sheets through the viewer.
// node tests/shrek/heroes/snap.mjs turn shrek --out /tmp/a.png
// node tests/shrek/heroes/snap.mjs lips shrek | say shrek [--text ..] [--n 16 --gap 0.1]
// node tests/shrek/heroes/snap.mjs face shrek [--faces smile,angry] | visemes shrek | fx shrek | line shrek,fiona,donkey
// node tests/shrek/heroes/snap.mjs poses donkey --clips idle,sit,buck
// node tests/shrek/heroes/snap.mjs clips donkey --clips walk,sit [--n 4] [--mode face]
// node tests/shrek/heroes/snap.mjs props [ids] | held who --props sword,torch[:clip] | crowd duloc,wedding [--moods idle,cheer]
// --rider farquaad [--socket seat2] mounts someone; --held sword puts a prop in the right hand.
// --wip name shows /tmp/cast/wip/name.glb in place of the character; --gfx <light> uses the game renderer.
// node tests/shrek/heroes/snap.mjs one shrek --yaw 0.5 --pitch 0.1 --mode face --face smile --clip idle --size 800x800
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/browser.mjs';

const [kind = 'turn', who = 'shrek', ...rest] = process.argv.slice(2), A = { kind, who };
for (let i = 0; i < rest.length; i += 2) A[rest[i].slice(2)] = rest[i + 1];
let dir = resolve(import.meta.dirname);
if (A.wip) {
  // scratch models are served beside the viewer
  const { mkdtempSync, readdirSync, symlinkSync } = await import('node:fs'); const t = mkdtempSync('/tmp/snap-');
  for (const f of readdirSync(dir)) symlinkSync(resolve(dir, f), resolve(t, f));
  symlinkSync(process.env.CAST_WIP || '/tmp/cast/wip', resolve(t, 'wip')); dir = t; process.on('exit', () => rmSync(t, { recursive: true, force: true }));
}
const srv = await serve(0, dir), browser = await launch(), page = await browser.newPage({ viewport: { width: 640, height: 480 } });
let errors = 0;
page.on('pageerror', e => { errors++; console.log('[pageerror]', e.stack || e); });
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { if (m.type() === 'error') errors++; console.log(`[${m.type()}]`, m.text().slice(0, 1500)); } });
await page.goto(`http://127.0.0.1:${srv.address().port}/dev/viewer.html?shot=1&q=${A.q || 'high'}${A.gfx ? '&gfx=1&light=' + A.gfx : ''}${A.wip ? `&wip=1&model=${A.wip}` : ''}`);
await page.waitForFunction(() => window.READY, null, { timeout: 60000 }).catch(async e => { console.log('viewer failed'); process.exit(1); });
const url = await page.evaluate(async A => {
  const S = window.S, V = await import('/games/shrek/engine/vocab.js'), num = (k, d) => (A[k] !== undefined ? +A[k] : d);
  const [w, h] = (A.size || (A.kind === 'one' ? '800x800' : A.kind === 'face' || A.kind === 'visemes' ? '300x300' : '400x480')).split('x').map(Number);
  const cells = []; let cols = num('cols', 4);
  const reset = () => Object.assign(S, { yaw: num('yaw', 0.5), pitch: num('pitch', 0.08), zoom: num('zoom', 1), mode: A.mode || 'body', open: 0, vis: null, face: A.face || null, facew: 1, blink: 0, manualFace: !!A.face, target: null, tpose: !!A.tpose, gaze: null });
  reset();
  const opts = { held: A.held ? { handR: A.held } : undefined, seed: num('seed', 1), lod: num('lod', 0), data: A.data ? JSON.parse(A.data) : {}, rider: A.rider, socket: A.socket };
  const pose = async (clip, t = 0.6) => {
    const { a } = S.figs[0];
    if (A.amode) a.mode = A.amode;
    if (clip) { const m = S.g.clip(clip); if (m.loop) { a.pose(clip); if (/^(walk|run|gallop|prance|sneak|trot)$/.test(clip)) a.speed = num('speed', { walk: 1.6, run: 5, gallop: 6.5, prance: 2.5, sneak: 1.2 }[clip] || 2) * a.pace; } else { S.step(1 / 30, 10); a.play(clip, { hold: true }); } }
    if (A.speed && !clip) a.speed = +A.speed;
  };
  if (A.kind === 'line') {
    const ids = A.who.split(','); let x = 0; const sp = num('gap', 0);
    for (const [i, id] of ids.entries()) { const c = V.castInfo(id); const f = await S.add(id, x, { ...opts, seed: i + 1 }); x += sp || Math.max(0.5, c.r * 2 + 0.5 * c.h * 0.6); }
    for (const f of S.figs) f.a.pos[0] -= S.figs.at(-1).a.pos[0] / 2;
    S.step(1 / 30, 20); cells.push({ run: () => { S.yaw = num('yaw', 0.15); } }); cols = 1;
  } else if (A.kind === 'grid') {
    for (const [i, id] of A.who.split(',').entries()) cells.push({ label: id, run: async () => { await S.show(id, { ...opts, seed: num('seed', i + 1) }); await pose(A.clip); S.step(1 / 30, 15); } });
  } else if (A.kind === 'props') {
    const T = S.THREE, ids = A.who === 'all' ? V.HAND_PROPS : A.who.split(','); cols = num('cols', 10); let cur = null;
    for (const id of ids) cells.push({ label: id, run: async () => {
      cur?.removeFromParent(); cur = S.cast.prop(id); await S.cast.ready(); S.R.scene.add(cur); cur.updateMatrixWorld(true);
      const b = new T.Box3().setFromObject(cur), c = b.getCenter(new T.Vector3()), r = b.getSize(new T.Vector3()).length() / 2;
      S.target = { at: c, d: r * 4.2 }; S.yaw = num('yaw', 0.6); S.pitch = num('pitch', 0.3); S.frameSun(Math.max(0.3, r * 2));
    } });
  } else if (A.kind === 'held') {
    cols = num('cols', 6);
    for (const e of (A.props || 'sword').split(',')) cells.push({ label: e, run: async () => {
      const [id, clip, side] = e.split(':'), slot = side || (id === 'bow' || id === 'shield' ? 'handL' : 'handR');
      await S.show(A.who, { ...opts, held: { [slot]: id } }); S.step(1 / 30, 20); await pose(clip || A.clip);
      const m = (clip || A.clip) && S.g.clip(clip || A.clip); S.step(1 / 30, Math.round(30 * (m && !m.loop ? (A.t ? +A.t * m.dur : m.hold ? m.dur : Math.max(m.hit, m.dur * 0.4)) : num('t', 1))));
      if (A.mode === 'hand') { const f = S.figs[0]; f.fig.root.updateMatrixWorld(true); S.target = { at: f.fig.socket(slot).getWorldPosition(new S.THREE.Vector3()), d: f.fig.height * 0.9 }; }
    } });
  } else if (A.kind === 'crowd') {
    const T = S.THREE, kinds = A.who.split(','), moods = (A.moods || 'idle').split(','), n = num('n', 24); let cur = null, bench = null; cols = num('cols', 3);
    for (const kind of kinds) for (const mood of moods) cells.push({ label: `${kind} ${mood}`, run: async () => {
      cur?.dispose(); bench?.removeFromParent();
      cur = S.crowd = S.cast.crowd(n, { kind, mood, seed: num('seed', 3), ...(A.o ? JSON.parse(A.o) : {}) }); await S.cast.ready(); S.R.scene.add(cur.object);
      const per = num('per', 6), gap = num('gap', 0.8), rows = Math.ceil(n / per), rise = num('rise', 0.5);
      bench = new T.Group(); S.R.scene.add(bench); const bm = new T.MeshStandardMaterial({ color: 0x6a5a4a, roughness: 0.8 });
      for (let r = 0; r < rows; r++) {
        const z = -r * 1.3, y = r * rise, w = per * gap + 0.4;
        if (y > 0) { const st = new T.Mesh(new T.BoxGeometry(w, y, 1.3), bm); st.position.set(0, y / 2, z); st.receiveShadow = true; bench.add(st); }
        if (/sit/.test(mood) || A.o?.includes('seat')) { const st = new T.Mesh(new T.BoxGeometry(w, 0.06, 0.4), bm); st.position.set(0, y + 0.42, z - 0.05); st.receiveShadow = true; bench.add(st); }
      }
      for (let i = 0; i < n; i++) { const r = Math.floor(i / per); cur.set(i, [((i % per) - (per - 1) / 2) * gap + (r % 2) * gap * 0.3, r * rise, -r * 1.3], 0); }
      cur.mood(mood); S.frameSun(per * gap * 0.6);
      S.target = { at: new T.Vector3(0, 1 + rows * rise * 0.4, -rows * 0.5), d: Math.max(per * gap, rows * 1.3) * 1.5 }; S.yaw = num('yaw', 0.35); S.pitch = num('pitch', 0.18);
      S.cam(); S.step(1 / 30, Math.round(num('t', 1.5) * 30));
    } });
  } else {
    await S.show(A.who, opts); await pose(A.clip);
    const F = () => S.figs[0];
    if (A.kind === 'turn') { S.step(1 / 30, 30); for (const y of (A.yaws || '0,0.7,1.5708,3.1416').split(',').map(Number)) cells.push({ run: () => { S.yaw = y; } }); }
    if (A.kind === 'one') { if (A.fx) F().fig.setFx(A.fx, 1); if (A.vis) { S.manualFace = true; S.vis = A.vis; S.open = num('open', 0.8); } S.step(1 / 30, Math.round(num('t', 1) * 30)); cells.push({ run: () => {} }); cols = 1; }
    if (A.kind === 'face') {
      S.mode = A.mode || 'face'; S.manualFace = true; S.yaw = num('yaw', 0.3); S.step(1 / 30, 20); cols = num('cols', 6);
      for (const f of (A.faces ? A.faces.split(',') : V.FACES)) cells.push({ label: f, run: () => { S.face = f; S.step(1 / 30, 1); F().fig.face.fresh = true; F().fig.fresh = true; S.step(1 / 30, 1); F().fig.motion2?.reset(); S.step(1 / 30, 2); } });
    }
    if (A.kind === 'shapes') {
      S.mode = 'face'; S.manualFace = true; S.yaw = num('yaw', 0.3); S.step(1 / 30, 10); cols = num('cols', 8);
      for (const f of [...F().fig.face.has].filter(s => !/R$/.test(s))) cells.push({ label: f, run: () => { F().fig.face.manual = { [f]: 1, ...(f.endsWith('L') && F().fig.face.has.has(f.slice(0, -1) + 'R') ? { [f.slice(0, -1) + 'R']: 1 } : {}) }; S.step(1 / 30, 1); } });
    }
    if (A.kind === 'visemes') {
      S.mode = 'face'; S.manualFace = true; S.yaw = num('yaw', 0.3); S.step(1 / 30, 20); cols = num('cols', 5);
      for (const v of V.VISEMES) cells.push({ label: v, run: () => { S.vis = v; S.open = v === 'rest' ? 0 : 0.8; S.step(1 / 30, 1); F().fig.face.fresh = true; S.step(1 / 30, 2); } });
    }
    if (A.kind === 'lips' || A.kind === 'say') {
      const SP = await import('/games/shrek/engine/speech.js');
      S.mode = 'face'; S.manualFace = true; S.yaw = num('yaw', 0.3); S.step(1 / 30, 20);
      if (A.kind === 'lips') {
        cols = num('cols', 8);
        for (const s of ['sil', ...SP.LIP_SHAPES]) cells.push({ label: s, run: () => {
          const T = SP.makeSpeech({ text: 'x', dur: 1 }, { segs: s === 'sil' ? [] : [[0, 1, s, 1]] }); S.lips = T.at(0.5); S.open = S.lips.jaw;
          F().fig.face.fresh = true; S.step(1 / 30, 2);
        } });
      } else {
        const line = { text: A.text || 'Ogres are like onions. Onions have layers!', dur: num('dur', 3), t: 0, mood: A.mood, stress: A.stress || 'onions' };
        SP.speak(line); F().a.line = line; const n = num('n', 16), t0 = num('t0', 0), gap = num('gap', 0.1); cols = num('cols', 8);
        const go = to => { while (line.t < to - 1e-6) { line.t += 1 / 60; S.lips = SP.speak(line); S.open = S.lips.jaw; S.step(1 / 60, 1); } };
        for (let i = 0; i < n; i++) { const t = t0 + i * gap, o = line.speech.at(t); cells.push({ label: `${t.toFixed(2)} ${o.shape}`, run: () => go(Math.max(t, 1 / 60)) }); }
      }
    }
    if (A.kind === 'fx') {
      cols = num('cols', 6);
      for (const f of (A.list || 'none,mud,soot,wet,sparkle,magic,flash,blush,tears,dizzy,shadow,fade,inflate,droop,ears,nose').split(',')) cells.push({ label: f, run: async () => { await S.show(A.who, opts); if (f !== 'none') F().fig.setFx(f, f === 'fade' ? 0.5 : 1); S.step(1 / 30, 20); } });
    }
    if (A.kind === 'lods') { S.step(1 / 30, 10); cols = 3; for (const l of [0, 1, 2]) cells.push({ label: 'lod ' + l, run: () => F().fig.setDetail(l) }); }
    if (A.kind === 'poses') {
      cols = num('cols', 6);
      for (const c of A.clips.split(',')) cells.push({ label: c, run: async () => {
        const m = S.g.clip(c); await S.show(A.who, opts); S.step(1 / 30, 3); await pose(c);
        S.step(1 / 30, Math.max(1, Math.round(30 * (m.loop ? num('t', 1.1) : (A.t ? +A.t * m.dur : m.hold ? m.dur : Math.max(m.hit, m.dur * 0.4))))));
      } });
    }
    if (A.kind === 'clips') {
      const n = num('n', 4); cols = n;
      for (const c of A.clips.split(',')) {
        let t = 0; const m = S.g.clip(c);
        for (let i = 0; i < n; i++) cells.push({ label: i ? '' : c, run: async () => {
          if (i === 0) { await S.show(A.who, opts); S.step(1 / 30, 5); await pose(c); t = 0; if (m.loop) S.step(1 / 30, 30); }
          const at = m.loop ? i / n * Math.min(m.dur, 2.5) : (n === 1 ? m.hit : (0.15 + 0.8 * i / (n - 1)) * m.dur);
          const k = Math.max(1, Math.round((at - t) * 30)); S.step(1 / 30, k); t += k / 30;
        } });
      }
    }
  }
  if (A.eval) { const f = new Function('S', A.eval); for (const c of cells) { const r = c.run; c.run = async () => { await r(); f(S); }; } }
  return S.sheet(cells, Math.min(cols, cells.length), w, h);
}, A);
const out = A.out || `/tmp/${kind}.png`; mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); console.log(out);
await browser.close(); srv.close(); process.exit(errors ? 1 : 0);
