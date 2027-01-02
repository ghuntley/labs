// Look at crowds in the game's renderer, on an empty lit stage.
//   node tests/the-matrix/crowd/view.mjs lineup [--kind business] [--people a,b] [--clip idle] [--out /tmp/cv]
//   node tests/the-matrix/crowd/view.mjs clips [--sex m] [--clips walk,talk] [--frames 4]
//   node tests/the-matrix/crowd/view.mjs takes --clips flee,idle:5-9 [--sex f]
//   node tests/the-matrix/crowd/view.mjs street [--kind city] [--n 300]
//   node tests/the-matrix/crowd/view.mjs props
//   node tests/the-matrix/crowd/view.mjs lods
//   node tests/the-matrix/crowd/view.mjs faces [--heads a,b | --kind business] [--body suit1,fsuit1] [--per 5] [--mood lid,smile,brow,jaw]
// Common: --q high --size 1280x720 --yaw 0.4 --dist 6 --args 'gfx=handheld' --eval 'js'
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { launch, args } from '../dress/harness.mjs';

const A = args(), mode = A._[0] || 'lineup', out = resolve(A.out || '/tmp/cv'); mkdirSync(out, { recursive: true });
const size = (A.size || '1280x720').split('x').map(Number);
const H = await launch({ q: A.q || 'high', size, args: A.args || '' });
await H.page.evaluate(async ([look]) => {
  const T = window.__TRAILER__; await T.sandbox('greybox', { cast: '' });
  const { SETS } = await import('./core/registry.js'), g = T.app.g;
  const def = { id: 'stage', look, bounds: [-150, -2, -150, 150, 30, 150], floor: 0, colliders: [], anchors: { start: [0, 0, 0, 0] },
    env: { interior: false, sky: 'overcast', sun: { dir: [0.5, 0.75, 0.6], intensity: 3 }, fog: false, dress: { auto: false }, dof: 0, grain: 0, vignette: 0 },
    view: async () => ({ build({ R, THREE, root }) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(300, 0.2, 300), R.material('concrete', { tint: '#7a7874' })); f.position.y = -0.1; f.receiveShadow = true; root.add(f); return {};
    } }) };
  g.env.sets.stage = def; SETS.stage = def; await g.stage('stage'); await T.skip(0.3, 0.1);
  window.cv = {
    async make(n, o) { window.cv.C?.dispose(); const C = window.cv.C = T.V.crowds.create(n, { lens: 0, glance: false, ...o }); T.V.root.add(C.object); await C.ready; await T.V.crowds.settle(); return C; },
    async shot(pos, look, fov = 40, n = 4) { T.camera(pos, look, fov, { aperture: 0 }); await T.step(1 / 30, n); const c = document.createElement('canvas'); const s = document.getElementById('scene'); c.width = s.width; c.height = s.height; await T.grab(c); return c.toDataURL('image/jpeg', 0.9); },
  };
}, [A.look || 'neutral']);
const save = (name, d) => { const f = `${out}/${name}.jpg`; writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); console.log(f); };
const run = (fn, a) => H.page.evaluate(fn, a);

if (mode === 'lineup') {
  const ids = await run(async A => { const { roster } = await import('./crowd/kinds.js'); return A.people ? A.people.split(',') : A.all ? Object.keys(window.__TRAILER__.V.crowds.people) : roster(A.kind || 'business', 99).map(c => c[0]); }, A);
  const per = +(A.per || 6);
  for (let i = 0; i < ids.length; i += per) {
    const part = ids.slice(i, i + per);
    save(`${A.name || 'lineup'}${i / per}`, await run(async ([part, A]) => {
      const C = await cv.make(part.length, { kind: A.kind || 'business', list: part.map(body => ({ body, scale: 1, build: 1 })), anim: A.clip || 'idle', props: A.props ? undefined : false, vary: false, colors: A.colors?.split(',') });
      part.forEach((_, k) => { C.set(k, [(k - (part.length - 1) / 2) * 0.95, 0, 0], +(A.yaw ?? 0.35)); C.anim(k, A.clip || 'idle', { variant: 0, phase: +(A.phase ?? 0.1) }); C.edit(k, { lod: +(A.lod || 0), frozen: true }); });
      const d = +(A.dist || Math.max(4, part.length * 1.25)), y = +(A.y || 1.0);
      return cv.shot([0, y + 0.2, d], [0, y, 0], +(A.fov || 30));
    }, [part, A]));
    console.log(part.join(' '));
  }
} else if (mode === 'clips') {
  const clips = (A.clips || 'walk,hurry,run,flee,idle,talk,phone,text,browse,dance,dance2,lookup,cower,sit,dine,drink,read,umbrella').split(',');
  const F = +(A.frames || 6);
  for (const clip of clips) save('clip-' + clip, await run(async ([clip, F, A]) => {
    const body = A.body || (A.sex === 'f' ? 'fsuit1' : 'suit1');
    const C = await cv.make(F, { list: Array.from({ length: F }, () => ({ body, scale: 1, build: 1 })), props: false, vary: false });
    for (let k = 0; k < F; k++) { C.set(k, [(k - (F - 1) / 2) * 1.3, 0, 0], +(A.yaw ?? 0.9)); C.anim(k, clip, { variant: +(A.v || 0), exact: true }); }
    await window.__TRAILER__.step(1 / 30, 1, true);
    for (let k = 0; k < F; k++) C.edit(k, { phase: k / F, frozen: true, lod: 0 });
    return cv.shot([0, 1.3, F * 1.75], [0, 0.95, 0], 30, 2);
  }, [clip, F, A]));
} else if (mode === 'takes') {
  // every take of the listed clips, one figure each: --clips flee,idle:5-9
  const takes = await run(async A => {
    const C = await cv.make(1, { list: [{ body: A.sex === 'f' ? 'fsuit1' : 'suit1' }] }), R = C.people[0].anim.rig;
    return (A.clips || 'flee').split(',').flatMap(s => { const [g, r] = s.split(':'), n = R.group(g).length, [a, b] = r ? r.split('-').map(Number) : [0, n - 1]; return Array.from({ length: Math.min(b, n - 1) - a + 1 }, (_, i) => [g, a + i]); });
  }, A);
  for (let i = 0; i < takes.length; i += 8) {
    const part = takes.slice(i, i + 8);
    save(`${A.name || 'takes'}${i / 8}`, await run(async ([part, A]) => {
      const body = A.body || (A.sex === 'f' ? 'fsuit1' : 'suit1');
      const C = await cv.make(part.length, { list: part.map(() => ({ body, scale: 1, build: 1 })), props: false, vary: false });
      part.forEach(([g, v], k) => { C.set(k, [(k - (part.length - 1) / 2) * 1.2, 0, 0], +(A.yaw ?? 0.6)); C.anim(k, g, { variant: v, exact: true }); });
      await window.__TRAILER__.step(1 / 30, 1, true);
      part.forEach((_, k) => C.edit(k, { phase: +(A.phase ?? 0.3), frozen: true, lod: 0 }));
      return cv.shot([0, 1.3, Math.max(6, part.length * 1.5)], [0, 0.95, 0], 30, 2);
    }, [part, A]));
    console.log(part.map(t => t.join(':')).join(' '));
  }
} else if (mode === 'street') {
  const r = await run(async A => {
    const n = +(A.n || 300);
    const C = await cv.make(n, { kind: A.kind || 'business', seed: 3, ...(A.area ? { area: [-8, -30, 8, 10], wander: !!A.wander, anim: A.clip } : { lanes: [-5, -2.5, 0, 2.5, 5].map((x, i) => ({ a: [x, 0, -90], b: [x, 0, 20], w: 2.4, dir: i % 2 ? 0.8 : 0.2 })), rain: A.rain ? 0.8 : undefined }) });
    const T = window.__TRAILER__; await T.step(1 / 15, 30, true);
    if (A.panic) { C.panic([0, 0, 0]); await T.step(1 / 15, 20, true); }
    if (A.gaze) { C.gaze([0, 8, 0]); await T.step(1 / 15, 30, true); }
    const img = await cv.shot((A.cam || '1,1.7,8').split(',').map(Number), (A.at || '0,1.3,-10').split(',').map(Number), +(A.fov || 50), 6);
    return { img, st: T.V.crowds.stats(), r: T.V.R.stats() };
  }, A);
  save(A.name || 'street', r.img); console.log(JSON.stringify(r.st), r.r.calls, r.r.tris);
} else if (mode === 'props') {
  // [body, prop, clip, look, hold]
  const ALL = [['suit1', 'briefcase', 'walk', 'briefcase'], ['suit3', 'briefcase', 'walk', 'satchel'], ['fsuit1', 'handbag', 'walk', 'handbag', 'carry'], ['fsuit4', 'handbag', 'walk', 'hobo', 'crook'], ['tee3', 'shopping', 'walk', 'shopping'], ['fshirt2', 'shopping', 'walk', 'shopping2'],
    ['knit3', 'shopping', 'walk', 'shopping3'], ['fvest1', 'tote', 'walk', 'tote2'], ['jacket1', 'shopping', 'walk', 'paperbag'], ['fjacket1', 'shopping', 'walk', 'basket'], ['suit2', 'folder', 'walk', 'folder', 'clutch'], ['shirt1', 'newspaper', 'walk', 'newspaper'],
    ['plaid1', 'parcel', 'walk', 'crate', 'cradle'], ['coat1', 'parcel', 'walk', 'grocer', 'cradle'], ['fshirt1', 'parcel', 'walk', 'bouquet', 'crook'], ['jacket2', 'backpack', 'walk', 'backpack', 'straps'], ['fshirt2', 'shoulder', 'walk', 'shoulder', 'strap'], ['jacket4', null, 'walk', null, 'behind'],
    ['knit2', 'cap', 'walk', 'cap'], ['coat1', 'hat', 'idle'], ['knit1', 'cap', 'idle', 'beanie'], ['suit4', 'shades', 'idle'], ['suit2', 'phone', 'walk'], ['suit3', 'cup', 'walk'],
    ['fsuit4', 'umbrella', 'walk'], ['suit1', null, 'phone'], ['fsuit2', null, 'drink'], ['shirt1', null, 'read'], ['fsuit3', null, 'text'], ['suit1', 'briefcase', 'idle', 'briefcase']];
  const per = +(A.per || 6), from = +(A.from || 0), to = +(A.to || ALL.length);
  for (let i = from; i < to; i += per) save(`${A.name || 'props'}${(i - from) / per}`, await run(async ([part, A]) => {
    const C = await cv.make(part.length, { kind: 'city', list: part.map(([body, prop]) => ({ body, prop: prop || null, scale: 1, build: 1 })), vary: false });
    part.forEach(([, , c, look, hold], k) => {
      const p = C.people[k]; C.set(k, [(k - (part.length - 1) / 2) * +(A.gap || 1.0), 0, 0], +(A.yaw ?? 0.7)); C.anim(k, c, { variant: 0 }); C.edit(k, { lod: 0 });
      if (p.prop) { p.prop.look = look || p.prop.look; p.prop.hand = 'R'; if (hold) { p.prop.hold = hold === 'carry' ? null : hold; p.carry = p.anim.carry = hold; } else if (p.carry === 'carryL' || p.carry === 'crook') { p.prop.hold = null; p.carry = p.anim.carry = 'carry'; } if (p.prop.hold === 'clutch' && hold === undefined) p.prop.look = 'folder'; }
      else if (hold) p.carry = p.anim.carry = hold;
      if (p.wear && look) p.wear[0].look = look;
    });
    await window.__TRAILER__.step(1 / 30, 20, true);
    return cv.shot([0, 1.4, +(A.dist || Math.max(4.6, part.length * 1.15))], [0, +(A.y || 1.0), 0], 30);
  }, [ALL.slice(i, Math.min(to, i + per)), A]));
} else if (mode === 'lods') {
  save(A.name || 'lods', await run(async A => {
    const body = A.body || 'fsuit1', C = await cv.make(8, { list: Array.from({ length: 8 }, (_, i) => ({ body: i < 4 ? body : 'suit2', scale: 1, build: 1, top: '#30384a' })), props: false, vary: false });
    for (let k = 0; k < 8; k++) { C.set(k, [(k - 3.5) * 1.1, 0, 0], +(A.yaw ?? 0.6)); C.anim(k, 'walk', { variant: 0, exact: true }); }
    const T = window.__TRAILER__; await T.step(1 / 30, 1, true);
    const cr = T.V.crowds.debug.cr; for (const p of C.people) cr.impostors.ready(p); cr.impostors.bake();
    for (let k = 0; k < 8; k++) C.edit(k, { lod: k % 4, phase: 0.25, frozen: true });
    return cv.shot([0, 1.2, 12], [0, 0.95, 0], 30);
  }, A));
} else if (mode === 'faces') {
  // close portraits, one tile each. `body:head` pairs are accepted in --heads.
  const ids = await run(async A => { const { FACES } = await import('./crowd/kinds.js'); return A.heads ? A.heads.split(',') : A.all ? Object.keys(window.__TRAILER__.V.crowds.heads) : FACES[A.kind || 'business']; }, A);
  const per = +(A.per || 6), tile = +(A.tile || 320);
  for (let i = 0; i < ids.length; i += per) {
    const part = ids.slice(i, i + per);
    save(`${A.name || 'faces'}${i / per}`, await run(async ([part, A, tile]) => {
      const V = window.__TRAILER__.V, T = window.__TRAILER__, H = V.crowds.heads, bodies = (A.body || 'suit3,fsuit4').split(',');
      const list = part.map(s => { let [b, h] = s.includes(':') ? s.split(':') : [null, s]; b ||= H[h].fixed ? h : bodies.find(x => V.crowds.people[x].sex === H[h].sex); return { body: b, head: h, scale: 1, build: 1 }; });
      const C = await cv.make(list.length, { kind: A.kind || 'business', list, props: false, vary: false, heads: list.map(l => l.head) });
      list.forEach((_, k) => { C.set(k, [k * 3, 0, 0], +(A.yaw ?? 0.35)); C.anim(k, A.clip || 'idle', { variant: 0, phase: 0.1 }); C.edit(k, { lod: +(A.lod || 0), frozen: true }); if (A.look) C.look(k, [k * 3 + 3, 1.6, 1]); });
      if (A.mood) { const m = A.mood.split(',').map(Number); for (const p of C.people) { Object.assign(p.mood, { lid: m[0], smile: m[1], brow: m[2], now: [0, 0, 0, m[3] || 0, 1] }); p.moodT = p.anim.clock; } }
      await T.step(1 / 30, 2, true);
      const out = document.createElement('canvas'); out.width = tile * list.length; out.height = tile; const g = out.getContext('2d');
      const src = document.getElementById('scene'), c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
      const { Skeleton, newPose } = await import('./crowd/rig.js');
      for (let k = 0; k < list.length; k++) {
        const p = C.people[k], S = new Skeleton(p.anim.rig), pose = newPose(); p.anim.pose(pose); S.solve(pose, p.anim.look);
        const e = p.anim.rig.eye, q = S.point(5, 0, e[1] - 0.04 - +(A.drop || 0), e[2] - 0.06, [0, 0, 0]), cs = Math.cos(p.yaw), sn = Math.sin(p.yaw);
        const at = [p.x + cs * q[0] + sn * q[2], q[1], p.z - sn * q[0] + cs * q[2]], d = +(A.dist || 1.6);
        T.camera([at[0], at[1] + 0.03, at[2] + d], at, 14, { aperture: 0 }); await T.step(1 / 30, 2); await T.grab(c);
        g.drawImage(c, (c.width - c.height) / 2, 0, c.height, c.height, k * tile, 0, tile, tile);
      }
      return out.toDataURL('image/jpeg', 0.92);
    }, [part, A, tile]));
    console.log(part.join(' '));
  }
} else if (mode === 'eval') save(A.name || 'eval', await run(`(async()=>{const T=window.__TRAILER__,V=T.V;${A.eval}})()`));
await H.close(); process.exit(H.errors.some(e => /crowd|Shader|ERROR/.test(e)) ? 1 : 0);
