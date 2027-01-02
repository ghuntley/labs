// One staged example per effect. Each returns the time (s) worth looking at.
const street = S => {
  S.reset('night');
  S.box(80, 0.2, 80, 0, -0.1, 0, 'cobble');
  S.box(30, 12, 1, 0, 6, -8, 'brick');
  for (let i = -3; i <= 3; i++) { S.box(1.4, 2.2, 0.2, i * 4, 3, -7.45, S.R.glow(i % 2 ? 0xffb060 : 0x80a0b0, i % 3 ? 1.5 : 0.2)); S.box(1.4, 2.2, 0.2, i * 4, 7.5, -7.45, S.R.glow(0xffa050, i % 2 ? 0.1 : 1.2)); }
  for (const x of [-5, 5]) { S.box(0.15, 4, 0.15, x, 2, -3, 'iron'); S.box(0.4, 0.4, 0.4, x, 4.1, -3, S.R.glow(0xffc080, 6)); S.R.light({ pos: [x, 3.8, -2.6], color: 0xffb070, intensity: 25, range: 16 }); }
  S.box(1, 1, 1, -2.5, 0.5, -1, 'wood'); S.box(0.5, 3, 0.5, 3, 1.5, -5, 'stone');
  S.cam([0, 1.8, 6], [0, 1.4, 0]);
};
const room = (S, look = 'interior') => {
  S.reset(look, true);
  S.box(12, 0.2, 12, 0, -0.1, 0, 'floorboards'); S.box(12, 5, 0.2, 0, 2.5, -4, 'wallpaper'); S.box(0.2, 5, 12, -5, 2.5, 0, 'plaster');
  S.box(1.2, 1.6, 0.1, 1.5, 2.2, -3.85, S.R.glow(0x8090a0, 0.8)); S.box(1, 2.2, 0.1, -2, 1.1, -3.88, 'woodDark');
  S.R.light({ pos: [0, 3.2, 0], color: 0xffc890, intensity: 18, range: 12 });
  S.cam([0.5, 1.6, 3.5], [0, 1.2, 0]);
};
const figure = (S, x, z, c = 0x222222) => {
  const { T, R } = S, g = new T.Group(), m = new T.MeshStandardMaterial({ color: c, roughness: 0.6 });
  const b = new T.Mesh(new T.CapsuleGeometry(0.25, 1.0, 6, 16), m); b.position.y = 0.8; const h = new T.Mesh(new T.SphereGeometry(0.13, 20, 14), new T.MeshStandardMaterial({ color: 0xb09080 })); h.position.y = 1.68;
  g.add(b, h); b.castShadow = h.castShadow = true; g.position.set(x, 0, z); R.world.add(g); return g;
};

const B = (name, t, o = {}, set = street) => [S => { set(S); S.step(1); S.fx.burst(name, { pos: [0, 1.3, 0], ...o }); return t; }];
const E = (name, o = {}, set = street, t = 2) => [S => { set(S); S.fx.emit(name, { pos: [0, 0, 0], ...o }); return t; }];

export const SCENES = {
  ripple: B('ripple', 0.45), pulse: B('pulse', 0.25), shockwave: B('shockwave', 0.35, { pos: [0, 0.5, 0] }), spiral: B('spiral', 0.9),
  burst: B('burst', 0.25), explosion: B('explosion', 0.4, { pos: [0, 0.5, 0] }), sparks: B('sparks', 0.25, { dir: [1, 0.5, 0] }),
  dust: B('dust', 0.5, { pos: [0, 0, 0], scale: 1.5 }), debris: B('debris', 0.4, { dir: [0, 0.5, 1] }), rubble: B('rubble', 0.8, { pos: [0, 1, 0] }),
  splinters: B('splinters', 0.3, { dir: [0.5, 0.3, 1] }, room), glassShatter: B('glassShatter', 0.25, { dir: [0.3, 0.2, 1] }, room),
  glassDust: B('glassDust', 0.55, { pos: [0, 1.4, 0] }, room), splash: B('splash', 0.3, { pos: [0, 0, 0] }), droplets: B('droplets', 0.25, {}, room),
  steamPuff: B('steamPuff', 0.6, { pos: [0, 0.5, 0] }), muzzle: B('muzzle', 0.02, { dir: [1, 0, 0] }), smokePuff: B('smokePuff', 0.8),
  embers: B('embers', 0.6), flash: B('flash', 0.05), memoryFlash: B('memoryFlash', 0.5), imprint: B('imprint', 0.7, { scale: 1.5 }, room),
  alienGlimpsed: [S => { room(S); S.cam([0, 1.5, 1.6], [0, 1.4, 0]); S.step(1); S.fx.burst('alienGlimpsed', { pos: [0, 1.4, 0] }); return 0.55; }],
  alienDeath: [S => { room(S); S.cam([0, 1.2, 2.2], [0, 0.5, 0]); S.step(1); S.fx.burst('alienDeath', { pos: [0, 0.4, 0] }); return 1.0; }],
  crumble: B('crumble', 0.9, { pos: [0, 3, -7.4], normal: [0, 0, 1] }), riseDust: B('riseDust', 1.2, { pos: [0, 0, -2] }),
  impact: B('impact', 0.12, { pos: [0, 1.5, -7.5], normal: [0, 0, 1], scale: 2 }), tuneHit: B('tuneHit', 0.15, { dir: [1, 0, 0] }),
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

  aura: [S => { room(S); const c = S.box(0.5, 0.9, 0.5, -0.8, 0.45, 0, 'wood'); const { T } = S; const v = new T.Mesh(new T.TorusKnotGeometry(0.25, 0.08, 96, 16), new T.MeshStandardMaterial({ color: 0x553322, roughness: 0.5 })); v.position.set(0.8, 1.1, 0); S.R.world.add(v);
    const k = S.box(0.12, 0.08, 0.1, 0, 0.6, 0.5, 'brass'); for (const o of [c, v, k]) S.fx.aura(o, { kind: 'tunable' }); return 1.3; }],
  held: [S => { room(S); const c = S.box(0.6, 0.6, 0.6, 0, 1.2, 0, 'wood'); c.rotation.set(0.3, 0.5, 0.2); S.fx.aura(c, { kind: 'held' }); return 1.5; }],
  shield: [S => { street(S); const f = figure(S, 0, 0); const a = S.fx.aura(f, { kind: 'shield' }); S.cam([1, 1.6, 4.5], [0, 1.1, 0]); S.step(20); a.hit([0.6, 1.3, 0.6]); return 0.25; }],
  auraAlien: [S => { street(S); const f = figure(S, 0, 0, 0x080808); S.fx.aura(f, { kind: 'alien' }); S.cam([1, 1.6, 4], [0, 1.1, 0]); return 1.2; }],

  wall: [S => { street(S); const w = S.box(4, 2.6, 0.24, 0, 1.3, 0, 'brick'); S.cam([3, 1.8, 5], [0, 1, 0]); S.step(1); S.fx.shatter(w, { point: [0, 1.3, 0.1], dir: [0, 0.1, -1], kind: 'brick' }); return 0.5; }],
  breach: [S => { street(S); const w = S.box(4, 2.6, 0.24, 0, 1.3, 0, 'brick'); S.cam([2, 1.8, 5], [0, 1.2, 0]); S.step(1); S.fx.shatter(w, { point: [0, 1.3, 0.1], dir: [0, 0, 1], kind: 'brick', radius: 0.9 }); return 2.5; }],
  boards: [S => { street(S); const w = S.box(2.4, 1.6, 0.05, 0, 1.2, 0, 'wood'); S.cam([2.5, 1.8, 4], [0, 1, 0]); S.step(1); S.fx.shatter(w, { point: [0, 1.2, 0], dir: [0, 0.2, 1], kind: 'wood' }); return 0.35; }],
  pane: [S => { room(S); const w = S.box(1.6, 1.8, 0.01, 0, 1.4, 0, 'glass'); S.cam([2.2, 1.6, 3], [0, 1.1, 0]); S.step(1); S.fx.shatter(w, { point: [0.2, 1.5, 0], dir: [0, 0, 1], kind: 'glass' }); return 0.3; }],
  pillar: [S => { street(S); const w = S.box(1, 3, 1, 0, 1.5, 0, 'stone'); S.step(1); S.fx.shatter(w, { point: [0, 1.5, 0.5], dir: [1, 0, 0.3], kind: 'stone' }); return 0.6; }],
  bowl: [S => { room(S); const { T } = S; const m = new T.Mesh(new T.SphereGeometry(0.3, 24, 16, 0, 6.28, 0.6, 2.5), S.R.material('glass')); m.position.set(0, 1, 0); S.R.world.add(m); S.cam([0, 1.3, 2], [0, 0.8, 0]); S.step(1); S.fx.shatter(m, { force: 0.5 }); return 0.25; }],
  vase: [S => { room(S); const { T } = S; const m = new T.Mesh(new T.TorusKnotGeometry(0.3, 0.12, 64, 10), new T.MeshStandardMaterial({ color: 0x886644 })); m.position.set(0, 1, 0); S.R.world.add(m); S.step(1); S.fx.shatter(m, { kind: 'stone', force: 0.6 }); return 0.4; }],
  pile: [S => { street(S); S.cam([2, 1.5, 3.5], [0, 0.3, 0]); ['brick', 'stone', 'wood', 'metal', 'glass'].forEach((kind, i) => S.fx.debris({ pos: [i - 2, 1.5, 0], count: 10, kind })); return 3; }],

  bath: [S => { room(S, 'interior'); S.box(0.8, 0.1, 1.7, 0, 0.1, 0, 'porcelain', { color: 0xd8d4c0 });
    for (const [w, d, x, z] of [[0.08, 1.7, -0.36, 0], [0.08, 1.7, 0.36, 0], [0.8, 0.08, 0, -0.81], [0.8, 0.08, 0, 0.81]]) S.box(w, 0.6, d, x, 0.3, z, 'porcelain', { color: 0xd8d4c0 });
    const w = S.fx.water({ kind: 'bath', pos: [0, 0.48, 0], size: [0.66, 1.56] }); S.cam([1.1, 1.7, 1.3], [0, 0.4, 0]); let a = 0; S.hooks.push(dt => { if ((a -= dt) < 0) { a = 0.7; w.ripple([0.05, 0.5, 0.2], 1); } }); return 1.6; }],
  pool: [S => { S.reset('bath', true); S.box(30, 0.2, 30, 0, -1.7, 0, 'tileGreen');
    for (const [w, d, x, z] of [[30, 10, 0, -10], [30, 10, 0, 10], [10, 10, -10, 0], [10, 10, 10, 0]]) S.box(w, 1.8, d, x, -0.7, z, 'tileWhite');
    S.box(30, 8, 0.5, 0, 4, -12, 'tile'); for (let i = -3; i <= 3; i++) { S.box(0.8, 8, 0.8, i * 4, 4, -9, 'marble'); S.box(1.5, 1, 0.2, i * 4 + 2, 6, -11.7, S.R.glow(0xfff0d0, 3)); }
    S.R.light({ pos: [0, 6, 0], color: 0xfff0e0, intensity: 40, range: 30 });
    const w = S.fx.water({ kind: 'pool', pos: [0, 0, 0], size: [10, 10] }); S.cam([0, 2.6, 7.5], [0, -0.5, 0]); let a = 0; S.hooks.push(dt => { if ((a -= dt) < 0) { a = 0.5; w.ripple([0.5, 0, 0], 1.2); } }); return 2; }],
  canal: [S => { S.reset('night'); S.box(10, 0.2, 120, 0, -3, -40, 'concrete');
    for (const s of [-1, 1]) { S.box(6, 4, 120, s * 8, -1, -40, 'stone'); S.box(8, 14, 120, s * 14, 7, -40, 'brickDark');
      for (let i = 0; i < 8; i++) { S.box(0.3, 0.4, 0.3, s * 5.6, 4, -i * 12, S.R.glow(0xffb060, 8)); S.box(0.1, 3, 0.1, s * 5.6, 2.5, -i * 12, 'iron'); if (i < 4) S.R.light({ pos: [s * 5, 4, -i * 12], color: 0xffa850, intensity: 50, range: 20 }); S.box(0.2, 1.6, 1.2, s * 9.95, 6 + (i % 3) * 2, -i * 12 - 5, S.R.glow(0xffa040, 1.5)); } }
    S.box(1.4, 0.5, 3.6, 0.5, 0.1, -6, 'woodDark');
    const w = S.fx.water({ kind: 'canal', pos: [0, 0, -40], size: [10, 120] }); S.cam([-1.5, 2.2, 4], [0, 0.5, -10]); let a = 0; S.hooks.push(dt => { if ((a -= dt) < 0) { a = 0.6; w.ripple([-0.6, 0, -6], 1); w.ripple([1.6, 0, -6], 1); } }); return 2.5; }],
  river: [S => { S.reset('night'); S.box(200, 10, 20, 0, 5, -70, 'concrete'); for (let i = -10; i <= 10; i++) { S.box(0.6, 0.6, 0.6, i * 8, 12, -60, S.R.glow(0xffb060, 10)); S.box(6, 10 + ((i * 7) & 15), 6, i * 9, 12, -75, 'brickDark'); S.box(2, 2, 0.2, i * 9, 14, -71.9, S.R.glow(0xffc070, 2)); }
    S.fx.water({ kind: 'river', pos: [0, 0, -20], size: [300, 80] }); S.cam([0, 4, 22], [0, 2, -30]); return 1; }],
  ocean: [S => ocean(S, 'dawn')], oceanDay: [S => ocean(S, 'day')],
  surf: [S => { ocean(S, 'dawn'); S.cam([10, 3.5, 16], [0, 0, -10], 55); return 3; }],
  flood: [S => { S.reset('night'); S.box(60, 0.2, 140, 0, -0.1, -30, 'asphalt'); for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { S.box(10, 20, 12, s * 12, 10, 10 - i * 13, i % 2 ? 'brick' : 'stone'); S.box(0.4, 0.4, 0.4, s * 6.5, 5, 10 - i * 13, S.R.glow(0xffc080, 8)); if (i < 3) S.R.light({ pos: [s * 5, 6, 6 - i * 13], color: 0xc0d0ff, intensity: 120, range: 30 }); }
    S.fx.water({ kind: 'flood', pos: [0, 1.2, -40], size: [14, 100], start: 0.45 }); S.cam([3, 4, 14], [0, 1, -10]); return 1.5; }],

  rain: [S => { street(S); S.fx.weather('rain', 1); return 1; }], fog: [S => { street(S); S.cam([0, 2, 14], [0, 2, 0]); S.fx.weather('mist', 1); return 1; }], ash: [S => { street(S); S.fx.weather('ash', 1); return 1; }],
};

function ocean(S, look) {
  S.reset(look);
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
