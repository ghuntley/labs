// One staged example per effect. Each returns the time (s) worth looking at.
let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const lamp = (S, x, z, i = 60, shadow = false) => {
  S.box(0.14, 4.4, 0.14, x, 2.2, z, 'iron'); S.box(0.5, 0.12, 0.5, x, 4.6, z, 'iron'); S.box(0.26, 0.3, 0.26, x, 4.4, z, S.R.glow(0xffc080, 10));
  S.R.light({ type: 'spot', pos: [x, 4.2, z], target: [x, 0, z], color: 0xffb468, intensity: i, range: 16, angle: 1.1, penumbra: 0.7, shadow });
  S.R.light({ pos: [x, 4.2, z], color: 0xffb468, intensity: 6, range: 9 });
};
// a facade of brick with framed windows, its face toward +Z (or turned by `side`)
const facade = (S, cx, cz, len, h, mat = 'brick', side = 0, lit = 0.3) => {
  const at = (u, y, o) => (side ? [cx - side * o, y, cz + u] : [cx + u, y, cz + o]);
  const put = (w, hh, d, u, y, o, m, opt) => S.box(side ? d : w, hh, side ? w : d, ...at(u, y, o), m, opt);
  put(len, h, 6, 0, h / 2, -3, mat);
  put(len + 0.3, 0.4, 0.5, 0, 4, 0.1, 'stone'); put(len + 0.4, 0.5, 0.7, 0, h, 0.15, 'stone');
  const n = Math.floor(len / 2.8);
  for (let f = 0; 5.8 + f * 3.3 < h - 1; f++) for (let i = 0; i < n; i++) {
    const u = -len / 2 + (i + 0.5) * (len / n), y = 5.8 + f * 3.3;
    put(1.1, 1.8, 0.06, u, y, 0.02, rnd() < lit ? S.R.glow(rnd() < 0.7 ? 0xffb060 : 0xc8d8a0, 0.6 + rnd()) : 'iron');
    put(1.4, 0.12, 0.25, u, y - 0.95, 0.1, 'stone');
    if (f < 2) { put(0.05, 1.8, 0.1, u, y, 0.05, 'iron'); put(1.1, 0.05, 0.1, u, y + 0.2, 0.05, 'iron'); }
  }
};
const street = S => {
  seed = 5; S.reset('night');
  S.box(80, 0.2, 80, 0, -0.1, 0, 'cobble');
  facade(S, 0, -7.5, 34, 16);
  S.box(80, 0.15, 2.5, 0, 0.075, -6.25, 'paving');
  for (const x of [-9, -3, 3, 9]) {
    S.box(3.4, 2.4, 0.05, x, 1.9, -7.47, S.R.glow(x === -3 ? 0xc8d098 : 0xffb870, x === 3 ? 0.15 : 0.55));
    for (let k = -1; k <= 1; k++) S.box(0.07, 2.4, 0.1, x + k * 1.1, 1.9, -7.42, 'woodDark');
    S.box(3.4, 0.07, 0.1, x, 2.5, -7.42, 'woodDark'); S.box(3.8, 0.6, 0.3, x, 0.4, -7.4, 'woodPainted', { color: 0x24382c });
    if (x !== 3) S.R.light({ pos: [x, 2.2, -6.3], color: x === -3 ? 0xd8e8b0 : 0xffb060, intensity: 8, range: 8 });
  }
  S.box(3, 0.6, 0.1, -3, 3.5, -7.4, S.R.glow(0xff4020, 2.5)); S.R.light({ pos: [-3, 3.5, -6.5], color: 0xff4020, intensity: 8, range: 8 });
  lamp(S, -5.5, -5.2, 70, true); lamp(S, 5.5, -5.2, 70); lamp(S, -7, 4, 50); S.R.light({ pos: [2, 5, 5], color: 0xffc890, intensity: 25, range: 16, haze: 0 });
  S.box(1, 1, 1, -2.5, 0.5, -1, 'wood'); S.box(0.5, 3, 0.5, 3.2, 1.5, -4, 'stone');
  S.cam([0, 1.8, 6], [0, 1.4, 0]);
};
const room = (S, look = 'interior') => {
  S.reset(look, true, { bounds: [-5, 0, -4, 5, 4, 5] });
  S.box(10, 0.2, 9, 0, -0.1, 0.5, look === 'bath' ? 'tile' : 'floorboards'); S.box(10, 4, 0.2, 0, 2, -4, look === 'bath' ? 'tileGreen' : 'wallpaper');
  S.box(0.2, 4, 9, -5, 2, 0.5, 'plaster'); S.box(0.2, 4, 9, 5, 2, 0.5, 'plaster'); S.box(10, 0.2, 9, 0, 4, 0.5, 'plaster'); S.box(10, 4, 0.2, 0, 2, 5, 'plaster');
  S.box(10, 1, 0.06, 0, 0.5, -3.88, 'paneling');
  S.box(1.3, 1.7, 0.05, 1.6, 2.1, -3.88, S.R.glow(0x90a8c0, 1.2));
  for (let i = 0; i < 9; i++) S.box(1.3, 0.06, 0.08, 1.6, 1.35 + i * 0.19, -3.84, 'woodDark');
  S.box(1, 2.2, 0.1, -2, 1.1, -3.86, 'woodDark');
  S.box(0.2, 0.2, 0.2, 0, 3.3, 0.5, S.R.glow(0xffd090, 8));
  S.R.light({ pos: [0, 3.1, 0.5], color: 0xffc890, intensity: 16, range: 12, shadow: true });
  S.R.light({ type: 'spot', pos: [2.4, 3.4, -3.7], target: [0.5, 0, 0], color: 0x90a8d0, intensity: 14, range: 10, angle: 0.6 });
  S.cam([0.5, 1.6, 3.5], [0, 1.2, 0]);
};
const figure = (S, x, z, c = 0x2a2622, yaw = 0) => {
  const { T, R } = S, g = new T.Group(), m = new T.MeshStandardMaterial({ color: c, roughness: 0.7 }), sk = new T.MeshStandardMaterial({ color: c < 0x101010 ? 0xd8d8d0 : 0xb08a70, roughness: 0.5 });
  const add = (geo, mm, px, py, pz) => { const o = new T.Mesh(geo, mm); o.position.set(px, py, pz); g.add(o); return o; };
  add(new T.CylinderGeometry(0.2, 0.28, 1.1, 20), m, 0, 0.95, 0).scale.z = 0.7;
  add(new T.SphereGeometry(0.21, 20, 12), m, 0, 1.45, 0).scale.set(1.1, 0.5, 0.7);
  for (const s of [-1, 1]) { add(new T.CapsuleGeometry(0.07, 0.4, 4, 10), m, s * 0.1, 0.27, 0); add(new T.CapsuleGeometry(0.055, 0.5, 4, 10), m, s * 0.27, 1.15, 0); }
  add(new T.SphereGeometry(0.11, 20, 14), sk, 0, 1.68, 0).scale.set(0.9, 1.15, 1);
  if (c < 0x101010) { add(new T.CylinderGeometry(0.2, 0.2, 0.015, 20), m, 0, 1.77, 0); add(new T.CylinderGeometry(0.1, 0.115, 0.12, 16), m, 0, 1.83, 0); }
  g.position.set(x, 0, z); g.rotation.y = yaw; R.world.add(g); R.adopt(g, { actor: true }); return g;
};

const B = (name, t, o = {}, set = street) => [S => { set(S); S.after(() => S.fx.burst(name, { pos: [0, 1.3, 0], ...o })); return t; }];
const E = (name, o = {}, set = street, t = 2) => [S => { set(S); S.fx.emit(name, { pos: [0, 0, 0], ...o }); return t; }];

export const SCENES = {
  ripple: B('ripple', 0.45), pulse: B('pulse', 0.25), shockwave: B('shockwave', 0.35, { pos: [0, 0.5, 0] }), spiral: B('spiral', 0.9),
  burst: B('burst', 0.25), explosion: B('explosion', 0.4, { pos: [0, 0.5, 0] }), sparks: B('sparks', 0.25, { dir: [1, 0.5, 0] }),
  dust: B('dust', 0.5, { pos: [0, 0, 0], scale: 1.5 }), debris: B('debris', 0.4, { dir: [0, 0.5, 1] }), rubble: B('rubble', 0.8, { pos: [0, 1, 0] }),
  splinters: B('splinters', 0.3, { dir: [0.5, 0.3, 1] }, room), glassShatter: B('glassShatter', 0.25, { dir: [0.3, 0.2, 1] }, room),
  glassDust: B('glassDust', 0.55, { pos: [0, 1.4, 0] }, room), splash: B('splash', 0.3, { pos: [0, 0, 0] }), droplets: B('droplets', 0.25, {}, room),
  steamPuff: B('steamPuff', 0.6, { pos: [0, 0.5, 0] }), muzzle: B('muzzle', 0.02, { dir: [1, 0, 0] }), smokePuff: B('smokePuff', 0.8),
  embers: B('embers', 0.6), flash: B('flash', 0.05), memoryFlash: B('memoryFlash', 0.5), imprint: B('imprint', 0.7, { scale: 1.5 }, room),
  alienGlimpsed: [S => { room(S); S.cam([0, 1.5, 1.6], [0, 1.4, 0]); S.after(() => S.fx.burst('alienGlimpsed', { pos: [0, 1.4, 0] })); return 0.55; }],
  alienDeath: [S => { room(S); S.cam([0, 1.2, 2.2], [0, 0.5, 0]); S.after(() => S.fx.burst('alienDeath', { pos: [0, 0.4, 0] })); return 1.0; }],
  crumble: B('crumble', 0.9, { pos: [0, 3.6, -7.4], normal: [0, 0, 1] }), riseDust: B('riseDust', 1.2, { pos: [0, 0, -2] }),
  impact: B('impact', 0.12, { pos: [0, 1.5, -7.45], normal: [0, 0, 1], scale: 2 }), tuneHit: B('tuneHit', 0.15, { dir: [1, 0, 0] }),
  tuneShieldHit: B('tuneShieldHit', 0.2, { normal: [0.5, 0, 1] }), arc: B('arc', 0.05, { pos: [-1.5, 1.5, 0], to: [1.5, 1.2, 0] }),
  travel: B('tuneHit', 0.1, { pos: [-3, 1.4, 0], to: [3, 1.2, 0] }),

  steam: E('steam'), smoke: E('smoke', {}, street, 3), mist: E('mist', { size: 14 }), motes: E('motes', { pos: [0, 0.5, 0] }, room), rainE: E('rain'),
  drips: E('drips', { pos: [0, 2.5, 0], size: [2, 0, 1], rate: 4 }, room), fire: E('fire'), embersRise: E('embersRise'),
  bubbles: [S => { SCENES.pool[0](S); S.fx.emit('bubbles', { pos: [0, -1.2, 0], size: 0.6 }); return 2; }],
  caustics: E('caustics', { pos: [0, 2, -3.9], dir: [0, 0, 1], size: 4 }, S => room(S, 'bath')),
  causticsVol: E('caustics', { pos: [0, 1.5, -3], size: [6, 4, 4] }, S => room(S, 'bath')),
  sparksLoop: E('sparksLoop', { pos: [0, 2.5, 0], rate: 3 }, street, 1.1), spiralAura: E('spiralAura'), tuneAura: E('tuneAura'), haze: E('haze', { size: 10 }),
  ashE: E('ash'), seaSpray: E('seaSpray', {}, street, 1.3), dustFall: E('dustFall', { pos: [0, 3, 0] }, room), pour: E('pour', { pos: [0, 2, -7], dir: [0, 0, 1], size: 0.4 }),

  beam: [S => { street(S); figure(S, -3, 0); S.fx.beam({ from: [-2.7, 1.5, 0], to: [2.5, 1.2, -1], kind: 'tune' }); return 1; }],
  beamAlien: [S => { street(S); figure(S, -3, 0); S.fx.beam({ from: [-2.7, 1.5, 0], to: [2.5, 1.2, -1], kind: 'alien' }); return 1; }],
  clash: [S => { street(S); figure(S, -3.5, 0); figure(S, 3.5, 0, 0x050505); S.cam([0, 2, 8], [0, 1.5, 0]); const b = S.fx.beam({ from: [-3.2, 1.5, 0], to: [3.2, 1.5, 0], kind: 'clash', clash: 0.5 }); S.hooks.push((dt, t) => b.set({ clash: 0.5 + Math.sin(t) * 0.15 })); return 1.2; }],

  aura: [S => { room(S); const c = S.loose(0.5, 0.9, 0.5, -0.8, 0.45, 0, 'wood'); const { T } = S; const v = new T.Mesh(new T.TorusKnotGeometry(0.25, 0.08, 96, 16), new T.MeshStandardMaterial({ color: 0x553322, roughness: 0.5 })); v.position.set(0.8, 1.1, 0); S.R.world.add(v);
    const k = S.loose(0.12, 0.08, 0.1, 0, 0.6, 0.5, 'brass'); for (const o of [c, v, k]) S.fx.aura(o, { kind: 'tunable' }); return 1.3; }],
  held: [S => { room(S); const c = S.loose(0.6, 0.6, 0.6, 0, 1.2, 0, 'wood'); c.rotation.set(0.3, 0.5, 0.2); S.fx.aura(c, { kind: 'held' }); return 1.5; }],
  shield: [S => { street(S); const f = figure(S, 0, 0); const a = S.fx.aura(f, { kind: 'shield' }); S.cam([1, 1.6, 4.5], [0, 1.1, 0]); S.after(() => { S.step(20, 1 / 30, false); a.hit([0.6, 1.3, 0.6]); }); return 0.25; }],
  auraAlien: [S => { street(S); const f = figure(S, 0, 0, 0x080808); S.fx.aura(f, { kind: 'alien' }); S.cam([1, 1.6, 4], [0, 1.1, 0]); return 1.2; }],

  wall: [S => { street(S); const w = S.loose(4, 2.6, 0.24, 0, 1.3, 0, 'brick'); S.cam([3, 1.8, 5], [0, 1, 0]); S.after(() => S.fx.shatter(w, { point: [0, 1.3, 0.1], dir: [0, 0.1, -1], kind: 'brick' })); return 0.5; }],
  breach: [S => { street(S); const w = S.loose(4, 2.6, 0.24, 0, 1.3, 0, 'brick'); S.cam([2, 1.8, 5], [0, 1.2, 0]); S.after(() => S.fx.shatter(w, { point: [0, 1.3, 0.1], dir: [0, 0, 1], kind: 'brick', radius: 0.9 })); return 2.5; }],
  boards: [S => { street(S); const w = S.loose(2.4, 1.6, 0.05, 0, 1.2, 0, 'wood'); S.cam([2.5, 1.8, 4], [0, 1, 0]); S.after(() => S.fx.shatter(w, { point: [0, 1.2, 0], dir: [0, 0.2, 1], kind: 'wood' })); return 0.35; }],
  pane: [S => { room(S); const w = S.loose(1.6, 1.8, 0.01, 0, 1.4, 0, 'glass'); S.cam([2.2, 1.6, 3], [0, 1.1, 0]); S.after(() => S.fx.shatter(w, { point: [0.2, 1.5, 0], dir: [0, 0, 1], kind: 'glass' })); return 0.3; }],
  pillar: [S => { street(S); const w = S.loose(1, 3, 1, 0, 1.5, 0, 'stone'); S.after(() => S.fx.shatter(w, { point: [0, 1.5, 0.5], dir: [1, 0, 0.3], kind: 'stone' })); return 0.6; }],
  bowl: [S => { room(S); const { T } = S; const m = new T.Mesh(new T.SphereGeometry(0.3, 24, 16, 0, 6.28, 0.6, 2.5), S.R.material('glass')); m.position.set(0, 1, 0); S.R.world.add(m); S.cam([0, 1.3, 2], [0, 0.8, 0]); S.after(() => S.fx.shatter(m, { force: 0.5 })); return 0.25; }],
  vase: [S => { room(S); const { T } = S; const m = new T.Mesh(new T.TorusKnotGeometry(0.3, 0.12, 64, 10), new T.MeshStandardMaterial({ color: 0x886644 })); m.position.set(0, 1, 0); S.R.world.add(m); S.after(() => S.fx.shatter(m, { kind: 'stone', force: 0.6 })); return 0.4; }],
  pile: [S => { street(S); S.cam([2, 1.5, 3.5], [0, 0.3, 0]); ['brick', 'stone', 'wood', 'metal', 'glass'].forEach((kind, i) => S.fx.debris({ pos: [i - 2, 1.5, 0], count: 10, kind })); return 3; }],

  bath: [S => { room(S, 'interior'); S.box(0.8, 0.1, 1.7, 0, 0.1, 0, 'porcelain', { color: 0xd8d4c0 });
    for (const [w, d, x, z] of [[0.08, 1.7, -0.36, 0], [0.08, 1.7, 0.36, 0], [0.8, 0.08, 0, -0.81], [0.8, 0.08, 0, 0.81]]) S.box(w, 0.6, d, x, 0.3, z, 'porcelain', { color: 0xd8d4c0 });
    const w = S.fx.water({ kind: 'bath', pos: [0, 0.48, 0], size: [0.66, 1.56] }); S.cam([1.1, 1.7, 1.3], [0, 0.4, 0]); let a = 0; S.hooks.push(dt => { if ((a -= dt) < 0) { a = 0.7; w.ripple([0.05, 0.5, 0.2], 1); } }); return 1.6; }],
  pool: [S => { S.reset('bath', true, { bounds: [-12, -2, -12, 12, 8, 12] }); S.box(24, 0.2, 24, 0, -1.7, 0, 'tileGreen');
    for (const [w, d, x, z] of [[24, 7, 0, -8.5], [24, 7, 0, 8.5], [7, 10, -8.5, 0], [7, 10, 8.5, 0]]) S.box(w, 1.8, d, x, -0.7, z, 'tile');
    S.box(24, 8, 0.5, 0, 4, -12, 'tileWhite'); S.box(24, 8, 0.5, 0, 4, 12, 'tileWhite'); S.box(0.5, 8, 24, -12, 4, 0, 'tileWhite'); S.box(0.5, 8, 24, 12, 4, 0, 'tileWhite'); S.box(24, 0.5, 24, 0, 8, 0, 'plaster');
    for (let i = -3; i <= 3; i++) { S.box(0.8, 8, 0.8, i * 3.4, 4, -9, 'marble'); S.box(1.5, 1.2, 0.2, i * 3.4 + 1.7, 6, -11.7, S.R.glow(0xfff0d0, 2.5)); }
    for (const x of [-5, 5]) S.R.light({ pos: [x, 6, -2], color: 0xfff0e0, intensity: 60, range: 25 });
    for (const x of [-3, 3]) S.R.light({ pos: [x, -0.8, -4.5], color: 0x60ffd0, intensity: 6, range: 8 });
    const w = S.fx.water({ kind: 'pool', pos: [0, 0, 0], size: [10, 10] }); S.cam([0, 2.6, 7.5], [0, -0.5, 0]); let a = 0; S.hooks.push(dt => { if ((a -= dt) < 0) { a = 0.5; w.ripple([0.5, 0, 0], 1.2); } }); return 2; }],
  canal: [S => { seed = 3; S.reset('night', false, { env: { ground: 1 } }); S.box(10, 0.2, 120, 0, -3, -40, 'concrete');
    for (const s of [-1, 1]) { S.box(6, 4, 120, s * 8, -1, -40, 'stone'); facade(S, s * 10, -40, 110, 14, s < 0 ? 'brickDark' : 'brick', s, 0.25);
      for (let i = 0; i < 8; i++) { const z = -i * 12; S.box(0.3, 0.4, 0.3, s * 5.6, 4, z, S.R.glow(0xffb060, 10)); S.box(0.1, 3, 0.1, s * 5.6, 2.5, z, 'iron'); S.R.light({ pos: [s * 5.2, 4, z], color: 0xffa850, intensity: 40, range: 18 }); } }
    S.box(1.4, 0.5, 3.6, 0.5, 0.1, -6, 'woodDark');
    const w = S.fx.water({ kind: 'canal', pos: [0, 0, -40], size: [10, 120] }); S.cam([-1.5, 2.2, 4], [0, 0.5, -10]); let a = 0; S.hooks.push(dt => { if ((a -= dt) < 0) { a = 0.6; w.ripple([-0.6, 0, -6], 1); w.ripple([1.6, 0, -6], 1); } }); return 2.5; }],
  river: [S => { seed = 9; S.reset('night'); S.box(300, 10, 20, 0, 0, -70, 'concrete');
    for (let i = -10; i <= 10; i++) { S.box(0.6, 0.6, 0.6, i * 8, 8, -60, S.R.glow(0xffb060, 12)); S.R.light({ pos: [i * 8, 8, -59], color: 0xffb060, intensity: 60, range: 20 }); const h = 14 + rnd() * 30; S.box(10, h, 8, i * 12, 5 + h / 2, -72, 'brickDark');
      for (let k = 0; k < 8; k++) S.box(1.2, 1.8, 0.2, i * 12 - 3.5 + Math.floor(rnd() * 4) * 2.3, 8 + Math.floor(rnd() * (h / 3.4 - 1)) * 3.4, -67.9, S.R.glow(0xffc070, 1.5)); }
    S.fx.water({ kind: 'river', pos: [0, 0, -20], size: [300, 80] }); S.cam([0, 4, 22], [0, 2, -30]); return 1; }],
  ocean: [S => ocean(S, 'dawn')], oceanDay: [S => ocean(S, 'day')], oceanNight: [S => ocean(S, 'night')],
  surf: [S => { ocean(S, 'dawn'); S.cam([14, 3.2, 14], [4, 0, -14], 55); return 3; }],
  flood: [S => { seed = 4; S.reset('midnight'); S.box(60, 0.2, 140, 0, -0.1, -30, 'asphalt'); for (const s of [-1, 1]) { facade(S, s * 7, -35, 110, 20, s < 0 ? 'brick' : 'stone', s); for (let i = 0; i < 7; i++) lamp(S, s * 6.3, 8 - i * 14, 80); }
    S.R.light({ pos: [0, 12, 0], color: 0x90b0ff, intensity: 150, range: 40 });
    S.fx.water({ kind: 'flood', pos: [0, 1.2, -40], size: [14, 100], start: 0.62 }); S.cam([3, 4.5, 16], [0, 1, -10]); return 1.5; }],

  rain: [S => { street(S); S.fx.weather('rain', 1); return 1; }], fog: [S => { street(S); S.cam([0, 2, 14], [0, 2, 0]); S.fx.weather('mist', 1); return 1; }], ash: [S => { street(S); S.fx.weather('ash', 1); return 1; }],
};

function ocean(S, look) {
  S.reset(look, false, { lookOver: look === 'night' ? {} : { sun: [look === 'dawn' ? 8 : 30, 165], wet: 0.2 } });
  const { T, R } = S;
  const g = new T.PlaneGeometry(600, 200, 60, 80).rotateX(-Math.PI / 2), p = g.attributes.position;
  const h = (x, z) => Math.max(-30, (z - 12) * 0.07);
  for (let i = 0; i < p.count; i++) p.setY(i, h(p.getX(i), p.getZ(i) + 20));
  g.computeVertexNormals();
  const sand = new T.Mesh(g, R.material('sand')); sand.position.z = 20; sand.receiveShadow = true; R.world.add(sand);
  S.fx.setGround(h);
  S.box(3, 0.2, 60, 0, 2.5, -10, 'wood'); for (let i = 0; i < 12; i++) for (const s of [-1.4, 1.4]) { S.box(0.25, 8, 0.25, s, -1, 18 - i * 5, 'woodDark'); S.box(0.08, 1, 0.08, s, 3.1, 18 - i * 5, 'woodPainted', { color: 0xdddddd }); }
  for (const s of [-1.4, 1.4]) S.box(0.1, 0.08, 60, s, 3.6, -10, 'woodPainted', { color: 0xdddddd });
  S.fx.water({ kind: 'ocean', pos: [0, 0, 0] });
  S.cam([0.5, 4.2, 0], [0, 2.5, -40], 55);
  return 2;
}
