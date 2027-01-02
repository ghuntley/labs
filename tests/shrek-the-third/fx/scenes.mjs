// Effect test scenes: node tests/shrek-the-third/gfx/shoot.mjs tests/shrek-the-third/fx/scenes.mjs all
const GROUND = /dust|footstep|skid|shockwave|ground_crack|crumble|splash|ripple|teleport|lightning|fireworks|explosion/;
const AIM = /roar|fire_breath|fireball|magic_bolt|zap|cannon|spell_cast|slash|burp/;
const TIME = { hit: 0.08, hit_heavy: 0.1, slash: 0.1, clang: 0.1, sparks: 0.2, zap: 0.12, lightning: 0.1, cannon: 0.35, fire_breath: 0.8, roar: 0.5, fireworks: 1.3, teleport: 0.5, fizzle: 0.5, spell_cast: 0.6, zzz: 1.5, hearts: 0.8, music_notes: 1, ko_stars: 0.6, crumble: 0.7, magic_bolt: 0.15, fireball: 0.25, high_note: 0.8, tears: 0.6, birds_burst: 0.6, confetti: 0.6, stink: 0.8 };

function yard(mat = 'cobble') {
  return ({ THREE, R, root }) => {
    const g = new THREE.PlaneGeometry(300, 300); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, R.material(mat)); m.receiveShadow = true; root.add(m);
    const w = new THREE.Mesh(new THREE.BoxGeometry(60, 8, 1), R.material('castle_stone')); w.position.set(0, 4, -14); w.receiveShadow = true; root.add(w);
  };
}
const stage = async (C, H, o) => { await H.stage(C, o); await C.step(1 / 30); };
const one = (name, look = 'day') => async (C, H) => {
  await stage(C, H, { look, build: yard(), floorMat: 'stone' });
  const aim = AIM.test(name), far = /fireworks|lightning/.test(name);
  const o = { pos: [aim ? -2.5 : 0, GROUND.test(name) ? 0 : 1.3, 0] };
  if (aim) { o.dir = [1, 0, 0]; if (/bolt|fireball|zap|spell/.test(name)) o.to = [3, 1.3, 0]; }
  const cam = far ? [0, 4, 34, 0, 12, 0] : aim ? [0.5, 2.2, 9, 0.5, 1.3, 0] : [0, 2, /explosion|shockwave|birds|high_note/.test(name) ? 9 : 5, 0, 1.1, 0];
  return [{ cam, t: TIME[name] || 0.3, run: (g, C2) => { C2.V.fx.spawn(name, o); } }];
};
const AREA = /fog|mist|motes|fireflies|pollen|falling|rain|snow|storm|butterflies|birds|confetti|god_rays|fireworks/;
const em = (name, look = 'dusk') => async (C, H) => {
  await stage(C, H, { look, build: yard(), floorMat: 'stone' });
  const area = AREA.test(name);
  const o = { pos: [0, /torch|candle|fuse|sparks|drip|fountain|waterfall|trail|flies|bubbles/.test(name) ? (name === 'waterfall' || name === 'drip' ? 3.5 : 1.2) : 0, 0] };
  if (/breath|beam/.test(name)) { o.pos = [-3, 1.3, 0]; o.to = [3, 1.2, 0]; }
  if (name === 'smoke_vision') o.shape = 'pram';
  const d = name === 'candle' ? 0.8 : /fuse|torch|drip|flies|sparks/.test(name) ? 2.5 : area ? 14 : 7;
  const y = area ? 3 : Math.max(1, o.pos[1] * 0.7 + 0.3);
  return [{ cam: [0, y + d * 0.15, d, 0, name === 'candle' ? 1.25 : name === 'smoke_vision' ? 2 : y, 0], t: 2.5, run: (g, C2) => {
    if (name === 'trail') { const p = [0, 1.2, 0]; let t = 0; C2.V.onUpdate(dt => { t += dt; p[0] = Math.cos(t * 6) * 1.5; p[1] = 1.5 + Math.sin(t * 6); }); o.pos = p; }
    C2.V.fx.emit(name, o);
  } }];
};

export const scenes = {
  visions: async (C, H) => {
    await stage(C, H, { look: 'campfire', build: yard('dirt') });
    return ['pram', 'bird', 'cage', 'father', 'waffle', 'unicorn', 'nest', 'chick'].map(shape => ({ name: shape, cam: [0, 2, 6, 0, 2, 0], t: 2.6, run: (g, C2) => { C2.V.fx.clear(); C2.V.fx.emit('fire', { pos: [0, 0, 0] }); C2.V.fx.emit('smoke_vision', { pos: [0, 0.3, 0], shape }); } }));
  },
  soft: async (C, H) => {
    await stage(C, H, { look: 'day', env: { wind: 1.5 }, build: ctx => { yard('grass')(ctx); const { fx } = ctx;
      fx.cloth({ kind: 'flag', pos: [-6, 4, 0] }); fx.cloth({ kind: 'banner', pos: [-3, 4, 0] }); fx.cloth({ kind: 'curtain', pos: [0, 4.2, 0], size: [2.5, 4] }); fx.cloth({ kind: 'sail', pos: [4.5, 5, -1], size: [4, 3.5], emblem: 'cross' }); fx.cloth({ kind: 'pennant', pos: [-6, 2.5, 0] });
      fx.rope({ from: [-6, 1.5, 2], to: [-1, 1.5, 2], kind: 'rope', slack: 0.15 }); fx.rope({ from: [0, 1.5, 2], to: [4, 1.8, 2], kind: 'chain', slack: 0.15 }); fx.rope({ from: [5, 3, 2], kind: 'hair', length: 2.5 });
    } });
    return [{ name: 'a', cam: [0, 2.5, 10, 0, 2.5, 0], t: 1 }, { name: 'b', cam: [2, 1.6, 4.5, 2, 1.2, 2], t: 0.2 }];
  },
  breaks: async (C, H) => {
    const kinds = ['wood', 'stone', 'glass', 'ceramic', 'metal', 'hay'];
    await stage(C, H, { look: 'day', build: yard(), props: Object.fromEntries(kinds.map((k, i) => [k, { kind: 'thing', pos: [(i - 2.5) * 2.4, 0, 0], size: [1, 1, 1], mat: k, breakable: true }])) });
    return [{ name: 'a', cam: [0, 3, 11, 0, 0.8, 0], t: 0.25, run: g => kinds.forEach(k => g.prop(k).destroy({ dir: [0, 0, 1], force: 2 })) }, { name: 'b', t: 1.5 }];
  },
  shots: async (C, H) => {
    await stage(C, H, { look: 'dusk', build: yard() });
    const kinds = ['arrow', 'magic', 'fire', 'rock', 'tomato', 'pie', 'apple', 'slipper'];
    return [{ cam: [0, 2.5, 9, 0, 2, 0], t: 0.6, run: g => kinds.forEach((kind, i) => g.play.shoot([-6, 0.8 + (i % 4), -2 + (i >> 2) * 3], [8, 0.8 + (i % 4), -2 + (i >> 2) * 3], { kind, speed: 8 + i })) }];
  },
  decals: async (C, H) => {
    await stage(C, H, { look: 'day', build: yard('flagstone') });
    return [{ cam: [0, 6, 5, 0, 0, 0], t: 0.5, run: (g, C2) => C2.V.fx.list.decals.forEach((kind, i) => C2.V.fx.decal({ kind, pos: [((i % 5) - 2) * 2, 0, ((i / 5) | 0) * 2 - 2], size: 1.6 })) }];
  },
  // Combat effects at the sizes brawls use, by day and at night.
  brawl: async (C, H) => {
    await stage(C, H, { look: 'day', build: yard(), floorMat: 'stone', cast: ['shrek', 'fiona'], run: g => { g.spawn('shrek', [0, 0, 0, 0.4]); g.spawn('fiona', [2.2, 0, -0.5, -1.2]); } });
    const cam = [0, 4.5, 10, 0, 0.8, 0], out = [];
    const fx = (C2, n, o) => C2.V.fx.spawn(n, o);
    const list = {
      wave: C2 => fx(C2, 'shockwave', { pos: [0, 0, 0], radius: 6, scale: 1.6 }),
      crack: C2 => fx(C2, 'ground_crack', { pos: [0, 0, 0], radius: 5, scale: 1.6 }),
      hits: C2 => { for (let i = 0; i < 4; i++) fx(C2, 'hit_heavy', { pos: [1.5 + (i % 2), 1.2, -1 + i * 0.6], dir: [1, 0, 0], scale: 0.75 }); },
      roar: C2 => fx(C2, 'roar', { pos: [-3, 1.9, 0], dir: [1, 0, 0], radius: 9, scale: 1.6 }),
      magic: C2 => fx(C2, 'magic_burst', { pos: [0, 1.2, 0], radius: 6, scale: 1.6 }),
    };
    for (const look of ['day', 'stage-night']) for (const n in list) for (const t of n === 'wave' ? [0.12, 0.3] : [n === 'roar' ? 0.5 : n === 'hits' ? 0.1 : 0.25])
      out.push({ name: `${n}-${look}-${t}`, cam, t, run: (g, C2) => { C2.V.fx.clear(); g.look(look); list[n](C2); } });
    return out;
  },
  actor: async (C, H) => {
    await stage(C, H, { look: 'day', build: yard(), cast: ['shrek', 'fiona', 'donkey'], run: g => { g.spawn('shrek', [-2.5, 0, 0, 0.5]); g.spawn('fiona', [0, 0, 0, 0]); g.spawn('donkey', [2.5, 0, 0, -0.5]); } });
    return [{ cam: [0, 2, 8, 0, 1.4, 0], t: 0.7, run: g => { g.fx('ko_stars', { actor: 'shrek' }); g.fx('hearts', { at: 'fiona' }); g.fx('idea', { actor: 'donkey' }); g.emit('magic_aura', { actor: 'fiona' }); } }];
  },
};
const { FX, EMITTERS } = await import('/games/shrek-the-third/core/vocab.js');
const { EXTRA } = await import('/games/shrek-the-third/fx/extra.js');
for (const n of [...FX, ...EXTRA.FX]) scenes['fx_' + n] = one(n, /fire|explo|magic|zap|lightning|teleport|fizzle|spell|cannon|spark/.test(n) ? 'dusk' : 'day');
for (const n of [...EMITTERS, ...EXTRA.EMITTERS]) scenes['em_' + n] = em(n, n === 'storm' || n === 'rain' ? 'storm' : /fire|candle|torch|ember|magic|vision|spotlight|fuse/.test(n) ? 'night' : 'day');
