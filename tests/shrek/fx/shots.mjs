// Effect captures. node tests/shrek/gfx/look.mjs tests/shrek/fx/shots.mjs --out /tmp/fx [--only fire,b-]
import { span } from '../../../games/shrek/fx/span.js';

const yard = (id, light, surface = 'stone', extra = {}) => ({ id, grey: 1, light, bounds: [-60, -5, -60, 60, 40, 60], floor: 0, surface, marks: { start: [0, 0], a: [2, 0], b: [-2, 0] }, nature: false, colliders: [{ box: [0, 4, -14, 60, 8, 1], mat: 'stone_wall' }], ...extra });
const day = yard('fx-day', 'meadow_day'), night = yard('fx-night', 'moonlit');
const fn = body => new Function('g', 'V', 'T', `return (async () => { const F = V.fx, THREE = V.THREE; for (const h of window.__h || []) (h.remove || h.stop).call(h); window.__h = []; F.clear(); F.particles.clear(true); const keep = h => (window.__h.push(h), h); const run = s => T.skip(s, s); ${body} })()`);
const S = (name, def, cam, body, o = {}) => ({ name, def, cam, cast: '', setup: fn(body), ...o });

const near = [0, 1.6, 5, 0, 1, 0, 50];
const burst = (n, t = .25, y = 1, def = day, o = '{}') => S('b-' + n, def, near, `F.spawn('${n}', { pos: [0, ${y}, 0], ...${o} }); await run(${t});`);
const emit = (n, t = 2, y = 0, def = day, o = '{}', cam = near) => S('e-' + n, def, cam, `keep(F.emit('${n}', { pos: [0, ${y}, 0], ...${o} })); await run(${t});`);

const br = { from: [-16, 0, 0], to: [16, 2, 0], width: 2.6, sag: 2.2 };
const pit = { id: 'fx-pit', grey: 1, light: 'lava', bounds: [-80, -30, -80, 80, 40, 80], floor: null, killY: -60, marks: { start: [-18, 0, 0] }, nature: {},
  colliders: [{ box: [-26, -15, 0, 20, 30, 30], mat: 'basalt' }, { box: [26, -14, 0, 20, 32, 30], mat: 'basalt' }, ...span(br).colliders(undefined, { ghost: true })],
  water: [{ kind: 'lava', y: -18, area: [-150, -150, 150, 150] }] };
const B = `const b = keep(F.bridge(${JSON.stringify(br)}));`;

export default [
  S('fire', night, [0, 1.8, 6, 0, 1, 0, 50], `keep(F.emit('campfire', { pos: [-2, 0, 0] })); keep(F.emit('fire', { pos: [.5, 0, 0] })); keep(F.emit('torch', { pos: [2.2, 1.2, 0] })); keep(F.emit('hearth', { pos: [3.5, 0, 0] })); await run(3);`),
  S('fire-day', day, [0, 1.8, 6, 0, 1, 0, 50], `keep(F.emit('campfire', { pos: [-1, 0, 0] })); keep(F.emit('smoke', { pos: [1.5, 0, 0] })); await run(4);`),
  emit('candle', 1, 1, night, '{}', [0, 1.1, .6, 0, 1.05, 0, 40]),
  S('dragon', yard('fx-keep', 'keep_dark'), [4, 5, 20, 0, 3, 0, 55], `keep(F.emit('dragon_fire', { pos: [-10, 7, 0], to: [6, 0, 0] })); await run(1.5);`),
  S('dragon2', yard('fx-keep', 'keep_dark'), [14, 3, 8, -4, 4, 0, 55], `keep(F.emit('dragon_fire', { pos: [-10, 7, 0], to: [6, 0, 0] })); await run(1.5);`),
  S('swirl', night, [0, 1.8, 6, 0, 1.4, 0, 50], `keep(F.emit('magic_swirl', { actor: g.player })); await run(1.3);`, { cast: 'fiona' }),
  S('swirl-day', day, [0, 1.8, 6, 0, 1.4, 0, 50], `keep(F.emit('magic_swirl', { actor: g.player })); await run(1.3);`, { cast: 'fiona' }),
  S('grand', night, [2, 2.5, 13, 0, 4.5, 0, 55], `keep(F.emit('magic_swirl', { actor: g.player, kind: 'grand' })); await run(2.5);`, { cast: 'fiona' }),
  S('wave', night, [0, 7, 20, 0, 0, 0, 60], `F.spawn('magic_burst', { pos: [0, 0, 0], kind: 'wave', radius: 16 }); await run(.9);`),
  S('lava', pit, [-14, 6, 14, 4, -12, 0, 60], `${B} await run(3);`),
  S('bridge', pit, [-12, 1.5, 3, 0, -1, 0, 60], `${B} await run(1);`),
  S('bridge-burn', pit, [-6, 3, 12, 0, -1, 0, 55], `${B} b.burn(.5); await run(3);`),
  S('bridge-drop', pit, [-4, 2, 22, 0, -6, 0, 60], `${B} b.burn(.5); await run(2); b.drop(); await run(1.2);`),
  S('lava-near', pit, [0, -12, 10, 0, -18, 0, 60], `await run(3);`),
  S('cloth', day, [0, 2.2, 9, 0, 1.8, 0, 55], `keep(F.cloth({ kind: 'flag', pos: [-6, 3.5, 0] })); keep(F.cloth({ kind: 'banner', pos: [-3, 3.5, 0] })); keep(F.cloth({ kind: 'curtain', pos: [-.5, 3.5, 0] })); keep(F.cloth({ kind: 'cape', pos: [1.8, 2.5, 0], yaw: 3.14 })); keep(F.cloth({ kind: 'awning', pos: [4.5, 3, -1] }));
    const t = new THREE.Mesh(new THREE.BoxGeometry(1.54, .8, 1.04), V.R.material('wood_plank')); t.position.set(3, .4, 2); V.root.add(t); keep({ remove: () => t.removeFromParent() }); keep(F.cloth({ kind: 'tablecloth', pos: [3, .82, 2] }));
    keep(F.cloth({ kind: 'bunting', pos: [0, 4.6, 1] })); await run(2);`),
  S('rope', day, [0, 2.5, 8, 0, 2.2, 0, 55], `keep(F.rope({ from: [-4, 4, 0], to: [0, 4, 0], sag: .8, width: .06 })); keep(F.rope({ from: [0, 4.5, -1], to: [5, 4.5, -1], sag: 1, kind: 'chain' }));
    const c = await V.model('chandelier'); keep(F.rope({ from: [2.5, 6, 1], length: 3, kind: 'chain', load: c })).push([2, 0, 0]); keep(F.rope({ from: [-2, 5, 1], length: 4, kind: 'vine' })); await run(.6);`),
  S('shatter', day, [0, 2, 7, 0, .8, 0, 55], `const L = [['barrel', -3], ['crate', -1], ['chair', 1], ['rock_big', 3.2]]; for (const [m, x] of L) { const o = await V.model(m, { size: m === 'rock_big' ? [1.5, 1.5, 1.5] : undefined }); o.position.x = x; V.root.add(o); keep({ remove: () => o.removeFromParent() }); F.shatter(o, { dir: [0, 0, .5] }); } await run(.35);`),
  S('shatter2', day, [0, 2, 7, 0, .8, 0, 55], `const L = [['barrel', -3], ['crate', -1], ['chair', 1], ['rock_big', 3.2]]; for (const [m, x] of L) { const o = await V.model(m, { size: m === 'rock_big' ? [1.5, 1.5, 1.5] : undefined }); o.position.x = x; V.root.add(o); keep({ remove: () => o.removeFromParent() }); F.shatter(o, { dir: [0, 0, .5] }); } await run(2.5);`),
  S('torch', night, [0, 1.8, 4, 0, 1.4, 0, 50], `g.player.hold('torch'); await run(.3); await T.settle(); await run(1);`, { cast: 'villager' }),
  burst('explosion', .3, 0), burst('fire_burst', .3, 0), burst('hit', .06), burst('hit_big', .1), burst('bonk', .15), burst('stars', .6, 1.2), burst('splash', .25, 0), burst('mud_splash', .25, 0),
  burst('dust', .3, 0, day, "{surface:'dirt'}"), burst('land', .3, 0, day, "{surface:'dirt',scale:1.5}"), burst('poof', .2), burst('magic_burst', .25), burst('fairy_dust', .6, 1.5, night), burst('feathers', .5), burst('confetti', .6, .5),
  burst('heart_smoke', 1.2, 1, day, '{dir:[0,.1,1]}'), burst('notes', 1), burst('stink', .8), burst('shockwave', .25, 0), burst('zap', .1, 0), burst('roar_wave', .3, 1.2, day, '{dir:[1,0,.3]}'), burst('sparks', .15, 1, night), burst('ale_splash', .25, .5), burst('glass_break', .2), burst('splinters', .25), burst('debris', .3, .5), burst('leaves', .5),
  emit('fireflies', 2, 0, night), emit('steam'), emit('chimney', 5, 0, day, '{}', [0, 3, 14, 0, 4, 0, 50]), emit('fountain', 2, 0, day, '{}', [0, 2, 7, 0, 1.2, 0, 50]), emit('ale_gush', 1.5, 1, day, '{dir:[1,.1,0]}'),
  emit('will_o_wisp', 2, 0, night), emit('magic_motes', 3, 0, night), emit('stink_cloud'), emit('rain', 1, 0, day), emit('butterflies', 2), emit('mist', 2, 0, night, '{follow:true}'), emit('sparkles', 1, 1), emit('mirror_shimmer', 2, .3, night), emit('falling_leaves', 3), emit('lava_spatter', 1, 0, night, '{rate:4}'), emit('bubbles', 2, 0), emit('confetti_fall', 3),
];
