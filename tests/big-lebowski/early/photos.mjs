// Renders the in-game photographs with the engine and the cast.
//   (cd tests/big-lebowski/art && blender -b --python own/early/photostage.py)
//   node tests/big-lebowski/early/photos.mjs [names...]      (writes /tmp/early-photos/<name>.png)
// Save them as .webp in tests/big-lebowski/art/own/early/photos/, delete the temporary set early_stage,
// and run own/early/art.py photos awards posters shop.
// Needs the cast and lanes branches pulled.
import fs from 'node:fs';
import { open } from '../tools/shot.mjs';

const OUT = process.env.OUT || '/tmp/early-photos';
fs.mkdirSync(OUT, { recursive: true });

// Costumes worn only for these pictures. They borrow the slots of bodies that are not otherwise needed.
function dress() {
  return (async () => {
    const { ROSTER } = await import('/games/big-lebowski/js/cast/fig/roster.js');
    const W = (...l) => l.map(([g, ...m]) => ({ g, m }));
    const set = (id, o) => { ROSTER[id] = { aged: 0.05, lead: true, groom: { brow: 1 }, eyes: '#3a2a1c', rest: { smile: 0.5 }, ...o, id, key: id + '_photo', role: 'man', costume: 'photo' }; };
    const mk = (lip = '#8a3a3a', k = 0.5) => ({ lip, lipK: k, eye: '#1a1210', eyeK: 0.35 });
    const fshoe = c => ['f_shoes', 'leather:' + c, 'nylon:#b89a88'], shoe = ['oxfords', 'leather:#141414', 'cotton:#141414'], sneaker = ['sneakers', 'canvas:#d8d4cc', 'cotton:#d0ccc4'];
    const suit = (c, tie) => W(shoe, ['suit', 'suiting:' + c, 'suiting:' + c, 'shirt:#dcdcd8', 'silk:' + tie, 'plastic:#1c1a18']);
    // an invented dignitary in red
    set('waitress', { body: 'f_avg', head: 'civ_f2', height: 1.66, skin: { tex: 'f_old', age: 0.4 }, eyes: '#4a5a68', hairColor: '#6a4a30', hair: 'h_eighties', groom: { brow: 4 }, makeup: mk('#a01c24', 0.8),
      wear: W(fshoe('#1c1a18'), ['f_skirt', 'wool:#a8141c'], ['f_inner', 'silk:#e8e0d0'], ['f_jacket', 'wool:#a8141c', 'wool:#a8141c', 'gold']) });
    set('donnelly', { body: 'm_avg', head: 'civ_m2', height: 1.8, skin: { tex: 'm_old', age: 0.5 }, hairColor: '#9a968e', hair: 'h_swept', groom: { brow: 3 }, wear: suit('#3a3a3e', '#1c3a7a') });
    set('doctor', { body: 'm_avg', head: 'civ_m3', height: 1.82, skin: { tex: 'm_darkold', age: 0.4 }, hairColor: '#6a6660', hair: 'h_crop', groom: { brow: 2 }, glasses: 'wire', wear: suit('#2a2e3a', '#8a6a20') });
    // Fawn at the county fair
    const b = ROSTER.bunny;
    ROSTER.bunny_dress = { ...b, id: 'bunny_dress', key: 'fawn_photo', makeup: { lip: '#c06a6a', lipK: 0.4, blush: 0.5 }, rest: { smile: 0.6 },
      wear: W(['f_sneakers', 'canvas:#d8d8d4', 'cotton:#d0ccc4'], ['f_jeans', 'denim:#5a7098'], ['f_blouse', 'cotton/check:#e8e0d0:#c84a3a:#e8e0d0', 'plastic:#d8d0c0']) };
    // the scholarship class
    const kids = [
      ['man2', 'm', 'civ_m1', 'm_fair', 'h_mop', '#5a4028', '#c03030'], ['woman2', 'f', 'civ_f4', 'f_tan', 'h_pony', '#1e1612', '#3050a0'],
      ['guest', 'm', 'civ_m3', 'm_dark', 'h_coils', '#100d0c', '#e0b030'], ['guest2', 'f', 'civ_f6', 'f_fair', 'h_long', '#8a4a28', '#308060'],
      ['helper', 'm', 'civ_m5', 'm_mid2', 'h_crop', '#141210', '#e8e8e0'], ['bowler4', 'f', 'civ_f3', 'f_dark', 'h_bun', '#100d0c', '#8040a0'],
      ['cop', 'm', 'civ_m4', 'm_tan', 'h_messy', '#1c1612', '#e07030'], ['patron2', 'f', 'civ_f5', 'f_olive', 'h_bob', '#121010', '#d05a8a'],
      ['lotcop', 'm', 'larry', 'm_fair2', 'h_tousle', '#8a6a40', '#2a8aa0'], ['clerk', 'f', 'civ_f1', 'f_fair', 'h_shoulder', '#b09060', '#6a9a30'],
      ['attendant', 'm', 'cop', 'm_fair', 'h_curly', '#3a2a1e', '#40508a'], ['helga', 'f', 'civ_f3', 'f_dark2', 'h_coils', '#100d0c', '#d8c8a0'],
    ];
    kids.forEach(([id, s, head, tex, hair, hc, c], i) => {
      const top = i % 3 === 0 ? `jersey/stripe:${c}:#e8e4d8:${c}` : 'jersey:' + c, h = 1.5 + (i * 7 % 5) * 0.04;
      set(id, { body: s === 'm' ? 'm_teen' : 'f_lean', head, height: h, skin: { tex, pores: 0.2, muscle: 0.2, define: 0.6 }, hairColor: hc, hair, groom: { brow: 4 }, rest: { smile: 0.4 + (i % 3) * 0.2 },
        wear: s === 'm' ? W(sneaker, ['teen_jeans', 'denim:#3a4a66'], ['tee', top]) : W(['f_sneakers', 'canvas:#d8d8d4', 'cotton:#d0ccc4'], ['f_jeans', 'denim:#4a5a7a'], ['f_tee', top]) });
    });
    set('bowler3', { ...ROSTER.bowler3, glasses: null, hair: 'h_feathered', hairColor: '#2a2018', rest: { smile: 0.6 }, wear: W(['bowlshoes', 'leather:#7a1a1a:#c8c0a8', 'cotton:#c8c4b8'], ['slacks', 'poly:#3a3028', 'leather:#3a2618', 'metal'], ['bowlshirt', 'poly:#2a3a48:#c8a040', 'plastic:#c8a040', 'poly:#c8a040']) });
  })();
}

const KIDS = ['man2', 'woman2', 'guest', 'guest2', 'helper', 'bowler4', 'cop', 'patron2', 'lotcop', 'clerk', 'attendant', 'helga'];
const P = (model, at, anim = 'idle', o = {}) => [at, anim, { model, fixed: true, mood: 'smile', ...o }];
const PI = Math.PI;

// Each shot: scene, then a function run in the page to finish staging.
const SHOTS = {
  farm: { size: [800, 500], scene: { set: 'early_stage', look: 'overcast', opts: { look: { sat: 0.7, fog: 0.006 } }, cam: { pos: [3, 2.4, -70], at: [5, 4.5, -110], fov: 46 } } },

  fair: { size: [480, 640], scene: { set: 'early_stage', look: 'noon', opts: { look: { sun: [40, 150], smog: 0.2 } },
    cast: { f: P('bunny_dress', [0.3, 72, PI + 0.15], 'idle', { mood: 'smile' }), a: P('patron', [-3, 79, 2.5], 'talk', { mood: 'warm' }), b: P('woman', [3.5, 78.5, -2.6], 'idle'), c: P('man', [-5, 86, 1], 'idle'), d: P('bowler2', [5, 88, 3], 'idle') },
    cam: { pos: [0.2, 1.45, 70.3], at: [0.3, 1.45, 72], fov: 32, dof: 0.5 } },
    fn: async (T, g, K) => {
      g.a('f').look([0.2, 1.5, 70.3, 0]); T.skip(1);
      const { THREE, lit, mesh } = K, S = T.stage, F = S.figs.f.f, bone = F.bone('upperChest');
      F.root.updateMatrixWorld(true);
      const G = new THREE.Group(), blue = lit('#1c3cb0', { roughness: 0.5 }), gold = lit('#d8b040', { metalness: 0.5, roughness: 0.4 });
      const disc = (r, m, z, n = 16) => { const d = mesh(new THREE.CylinderGeometry(r, r, 0.008, n).rotateX(Math.PI / 2), m, 0, 0, z); G.add(d); };
      disc(0.05, blue, 0, 12); disc(0.036, lit('#3a60e0'), 0.006, 12); disc(0.02, gold, 0.012);
      for (const s of [-1, 1]) { const t = mesh(new THREE.BoxGeometry(0.028, 0.11, 0.004), blue, s * 0.02, -0.08, -0.004); t.rotation.z = s * 0.2; G.add(t); }
      F.root.add(G); G.scale.setScalar(0.75); G.position.set(0.1, 1.28, 0.15);
      bone.attach(G);
    } },

  pair: { size: [640, 480], scene: { set: 'manor', look: 'day', tags: ['library'], inside: 'warm',
    cast: { l: P('lebowski', [2.6, -3.05, -PI / 2 - 0.3], 'sitChair', { mood: 'proud' }), w: P('waitress', [2.75, -3.8, -PI / 2 + 0.35], 'clasped', { mood: 'joy' }) },
    props: { c: ['powerchair', [2.6, -3.05, -PI / 2 - 0.3]] }, vars: { key: { i: 0.5, c: '#fff0e0', dist: 2, side: 0.8, up: 0.5 } },
    cam: { pos: [0.2, 1.35, -3.45], at: [2.6, 1.15, -3.45], fov: 40, dof: 0.3 } },
    fn: async (T, g, K) => K.flag(T, [3.9, 0, -4.7], -Math.PI / 2) },

  group: { size: [640, 480], scene: { set: 'early_stage', look: 'day', opts: { look: { sun: [40, 240], smog: 0.3 } },
    cast: Object.fromEntries([['l', P('lebowski', [74, 0, -PI / 2], 'sitChair', { mood: 'proud' })],
      ...KIDS.map((k, i) => { const front = i < 5, j = front ? [-1.75, -1.2, -0.68, 0.68, 1.2][i] : (i - 5 - 3) * 0.55 + 0.2; return ['k' + i, P(k, [front ? 73.8 : 74.9, front ? 0 : 0.4, j, -PI / 2 + j * 0.08], ['idle', 'clasped', 'idle2', 'pockets'][i % 4], { mood: i % 2 ? 'joy' : 'smile' })]; })]),
    props: { c: ['powerchair', [74, 0, -PI / 2]] },
    cam: { pos: [68.3, 1.35, 0], at: [74, 1.3, 0], fov: 36 } },
    fn: async (T, g, K) => { T.stage.add(K.mesh(new K.THREE.BoxGeometry(0.8, 0.4, 4.4), K.lit('#5a4a3a'), 74.9, 0.2, 0.2)); } },

  group2: { size: [640, 480], scene: { set: 'grounds', look: 'day',
    cast: Object.fromEntries([['l', P('lebowski', [0, 18, 0], 'sitChair', { mood: 'smile' })], ['b', P('brandt', [1.0, 17.6, 0], 'clasped')],
      ...KIDS.slice(4, 10).map((k, i) => ['k' + i, P(k, [[-2.2, -1.5, -0.8, 1.7, 2.4, -0.4][i], i === 5 ? 17.2 : 18, 0], 'idle', { mood: 'joy' })])]),
    props: { c: ['powerchair', [0, 18, 0]] }, cam: { pos: [0, 1.4, 25], at: [0, 1.5, 18], fov: 36 } } },

  office: { size: [640, 480], scene: { set: 'manor', look: 'day', tags: ['library'], inside: 'warm',
    cast: { l: P('lebowski', [-3.6, -6.5, PI / 2 + 0.3], 'sitChair', { mood: 'proud' }) }, props: { c: ['powerchair', [-3.6, -6.5, PI / 2 + 0.3]] },
    vars: { key: { i: 0.5, c: '#fff0e0', dist: 1.6, side: 0.8, up: 0.5 } }, cam: { pos: [-1.6, 1.3, -6.5], at: [-3.6, 1.1, -6.5], fov: 34, dof: 0.4 } } },

  office2: { size: [640, 480], scene: { set: 'manor', look: 'day', tags: ['bright'],
    cast: { l: P('lebowski', [0.5, 16.5, 0.3], 'sitChair', { mood: 'smile' }), m: P('donnelly', [-0.5, 16.6, 0.6], 'proud', { mood: 'joy' }) }, props: { c: ['powerchair', [0.5, 16.5, 0.3]] },
    vars: { key: { i: 0.4, c: '#fff0e0', dist: 2, side: 0.8, up: 0.5 } }, cam: { pos: [0.8, 1.3, 20], at: [0, 1.1, 16.5], fov: 40, dof: 0.3 } } },

  news: { size: [600, 440], scene: { set: 'manor', look: 'day', tags: ['bright'],
    cast: { l: P('lebowski', [0.4, 6, 0.3], 'sitChair', { mood: 'joy' }), m: P('doctor', [-0.6, 6.1, 0.7], 'offer', { mood: 'smile' }) }, props: { c: ['powerchair', [0.4, 6, 0.3]] },
    vars: { key: { i: 0.5, c: '#ffffff', dist: 2, side: 0.5, up: 0.5 } }, cam: { pos: [0.6, 1.3, 9], at: [-0.1, 1.15, 6], fov: 38 } } },

  team: { size: [690, 460], scene: { set: 'alley', look: 'night',
    cast: { a: P('walter', [-2.6, -0.5, 0.1], 'arms', { mood: 'proud' }), b: P('dude_final', [-1.8, -0.6, 0], 'bowlHold', { hold: 'ball', mood: 'mellow' }), c: P('donny', [-1.0, -0.5, -0.1], 'idle', { mood: 'joy' }), d: P('smokey', [-0.3, -0.7, -0.2], 'idle') },
    vars: { key: { i: 0.4, c: '#fff0e0', dist: 2.5, side: 0.6, up: 0.6 } }, cam: { pos: [-1.45, 1.4, 3.2], at: [-1.45, 1.3, -0.5], fov: 36 } } },

  bowler: { size: [480, 640], scene: { set: 'alley', look: 'night',
    cast: { a: P('bowler3', [-1.7, -0.5, 0.5], 'bowlHold', { hold: 'ball', mood: 'smug' }) },
    vars: { key: { i: 0.5, c: '#fff0e0', dist: 2, side: 0.8, up: 0.6 } }, cam: { pos: [-1.5, 1.2, 2.6], at: [-1.7, 1.1, -0.5], fov: 40, dof: 0.5 } } },

  cowboy: { size: [480, 640], scene: { set: 'early_stage', look: 'sunset', cast: { a: P('stranger', [-60, 0, 0], 'hips', { mood: 'stern' }) } },
    fn: async (T, g) => { const a = g.a('a'), s = T.view.sunDir, ry = Math.atan2(s.x, s.z) + Math.PI + 0.5; a.place({ x: a.x, y: a.y, z: a.z, ry }); T.camera({ pos: g.up(a, 0.3, 0.9, 3.0), at: g.up(a, 0, 1.25, 0), fov: 42, dof: 0.3 }); } },
};

const only = process.argv.slice(2);
const { page, errors, close } = await open({ w: 640, h: 480, q: process.env.Q || 'high' });
await page.evaluate(`(${dress})()`);
for (const [name, sh] of Object.entries(SHOTS)) {
  if (only.length && !only.includes(name)) continue;
  await page.setViewportSize({ width: sh.size[0], height: sh.size[1] });
  await page.evaluate(async ([scene, fn]) => {
    const T = window.__TRAILER__, K = await import('/games/big-lebowski/js/app/kit.js');
    T.view.fixed = [innerWidth, innerHeight]; T.view.resize();
    await T.preview({ gfx: 'acts/early/gfx/common.js', ...scene });
    const A = await import('/games/big-lebowski/js/cast/actor.js');
    const settle = async () => { for (let i = 0; i < 3; i++) { await A.castKit()?.ready?.(); await new Promise(r => setTimeout(r, 400)); T.skip(0.3); } };
    await settle();
    const { THREE, lit, mesh, card } = K;
    const flag = (T, p, ry) => {
      const G = new THREE.Group(); G.position.set(...p); G.rotation.y = ry;
      G.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.6, 8), lit('#c8a040', { metalness: 0.7, roughness: 0.3 }), 0, 1.3, 0), mesh(new THREE.SphereGeometry(0.05, 10, 8), lit('#c8a040', { metalness: 0.7, roughness: 0.3 }), 0, 2.62, 0));
      const f = card(0.7, 1.6, (c, w, h) => {
        for (let i = 0; i < 13; i++) { c.fillStyle = i % 2 ? '#f0ece4' : '#b01c28'; c.fillRect(i * w / 13, 0, w / 13 + 1, h); }
        c.fillStyle = '#1c2a60'; c.fillRect(0, 0, w * 7 / 13, h * 0.4); c.fillStyle = '#fff';
        for (let i = 0; i < 30; i++) c.fillRect(8 + (i % 5) * (w * 0.1), 10 + Math.floor(i / 5) * (h * 0.065), 6, 6);
        for (let i = 0; i < 6; i++) { const g = c.createLinearGradient(i * w / 6, 0, (i + 1) * w / 6, 0); g.addColorStop(0, 'rgba(0,0,0,.35)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.35)'); c.fillStyle = g; c.fillRect(i * w / 6, 0, w / 6, h); }
      }, { px: 256 });
      f.position.set(0.2, 1.75, 0.05); G.add(f); T.stage.add(G);
    };
    if (fn) await (0, eval)(`(${fn})`)(T, T.game, { ...K, flag });
    await settle();
    for (let i = 0; i < 6; i++) T.step();
  }, [sh.scene, sh.fn ? String(sh.fn) : '']);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log(name);
}
await close();
if (errors.length) process.exitCode = 1;
