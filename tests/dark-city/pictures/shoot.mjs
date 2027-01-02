// Photographs staged in the game itself, so that the people in them are the people on screen.
//   Q=high node tests/dark-city/pictures/shoot.mjs [out_dir] [names...]
// develop.py then turns the raw frames into prints and slides.
import fs from 'node:fs';
import { launch, serve, open } from '../tools/browser.mjs';

const out = process.argv[2] || `${process.env.PROPS_SRC || '/tmp/dcprops'}/pictures/raw`; fs.mkdirSync(out, { recursive: true });
const only = process.argv.slice(3);

// Runs in the page. Each shot: set, opts, look, size, cast, cam, lights, dress, setup.
function studio() {
  const N = Math.PI, E = Math.PI / 2, W = -Math.PI / 2;
  const P = (is, x, z, yaw = 0, o = {}) => [is, [x, o.y || 0, z, yaw], o];
  // A camera `d` metres from a point, `a` radians round from +z.
  const C = (at, d, a = 0, up = 0, fov = 35, ap = 0.5) => ({ pos: [at[0] + Math.sin(a) * d, at[1] + up, at[2] + Math.cos(a) * d], at, fov, ap });
  const key = (at, a = 0.7, k = 14, color = 0xffe0c0) => [
    { pos: [at[0] + Math.sin(a) * 2.2, at[1] + 1, at[2] + Math.cos(a) * 2.2], target: at, color, intensity: k, range: 8, angle: 0.6, shadow: true, cast: false, priority: 10 },
    { pos: [at[0] - Math.sin(a) * 2, at[1] + 0.2, at[2] + Math.cos(a) * 2], color: 0xc0d0ff, intensity: k * 0.25, range: 6, cast: false, priority: 9 },
    { pos: [at[0] - Math.sin(a) * 1.2, at[1] + 1, at[2] - Math.cos(a) * 1.6], color: 0xfff0e0, intensity: k * 0.5, range: 5, cast: false, priority: 9 }];
  const backdrop = (color = 0x6a6258) => k => {
    k.floor(-6, -6, 6, 6, 'floorboards'); k.box(0, 0, -1.6, 12, 6, 0.2, 'fabric', { color, m: { wear: 0, grime: 0.3 } });
    k.box(-6, 0, 0, 0.2, 6, 12, 'plaster'); k.box(6, 0, 0, 0.2, 6, 12, 'plaster'); k.box(0, 0, 6, 12, 6, 0.2, 'plaster'); k.grow(-6, 0, -6, 6, 6, 6);
  };
  const TALL = [720, 900], WIDE = [1200, 800], SLIDE = [1100, 760];
  const bust = (is, h, o = {}) => ({ set: { id: 'studio', look: 'interior', build: backdrop(o.bg) }, size: TALL, cast: { a: P(is, 0, 0, o.yaw ?? 0.25, { mood: o.mood || 'smile', pose: o.pose, look: [0, h - 0.12, 3] }) }, cam: C([0, h - 0.2, 0], 1.5, 0, 0.02, 26, 0.6), lights: key([0, h - 0.15, 0], o.a ?? 0.8) });
  const pair = (a, b, o = {}) => ({ set: { id: 'studio', look: 'interior', build: backdrop(o.bg) }, size: o.size || TALL, cast: { a: P(a, -0.22, -0.15, 0.45, { mood: 'smile', look: [0, 1.6, 3] }), b: P(b, 0.2, 0.05, -0.4, { mood: 'tender', look: [0, 1.6, 3] }) }, cam: C([0, 1.52, 0], o.size ? 2.3 : 2.4, 0, 0.05, o.size ? 24 : 30, 0.5), lights: key([0, 1.6, 0]) });
  const beach = (o) => ({ set: 'shore', look: 'day', size: SLIDE, hide: ['toy0', 'toy1', 'toy2', 'toy3'], ...o });
  // Looks along a street of the grid from an upper floor.
  const gap = (g, i) => {
    const xs = [...new Set(g.city.list.map(b => Math.round(b.x)))].sort((a, b) => a - b), j = Math.floor(xs.length / 2) + i - 1, x = (xs[j] + xs[j + 1]) / 2;
    return i === 1 ? { pos: [150, 24, x], at: [0, 30, x + 8], fov: 50, ap: 0 } : { pos: [x, 18 + i * 6, 150], at: [x - 6, 28, 0], fov: 50, ap: 0 };
  };
  const S = {
    emma: bust('emma', 1.68, { mood: 'tender' }),
    couple: pair('john', 'emma'),
    couplew: pair('john', 'emma', { size: WIDE }),
    may: bust('may', 1.68, { mood: 'wry', bg: 0x4a4440 }),
    p0: bust('woman', 1.66, { mood: 'calm' }), p1: bust('woman2', 1.64, { mood: 'smile', yaw: -0.3, a: -0.8 }), p2: bust('woman3', 1.68, { mood: 'wistful' }),
    p3: bust('man', 1.78, { mood: 'calm', yaw: -0.25 }), p4: bust('sylvia', 1.65, { mood: 'amused' }), p5: bust('kate', 1.64, { mood: 'calm', yaw: -0.2, a: -0.7 }),
    p6: bust('man2', 1.8, { mood: 'stern' }), p7: bust('waitress', 1.66, { mood: 'joy', yaw: 0.4 }),

    beach: beach({ size: WIDE, cam: { pos: [-4, 3, -14], at: [14, 0, -50], fov: 55, ap: 0 } }),
    beach2: beach({ size: WIDE, cam: { pos: [10, 1.2, -14], at: [-60, 8, -70], fov: 50, ap: 0 } }),
    slideSign: beach({ cam: { pos: [2.5, 1.6, -1], at: [1, 3.2, 9], fov: 45, ap: 0 } }),
    slideBoy: beach({ cast: { a: P('john_boy', -2, -15, 1.9, { mood: 'joy' }) }, go: { a: [[8, 0, -13], 4.5] }, wait: 1.1, cam: (g) => { const p = g.actors.get('a').p; return C([p[0], 0.8, p[2]], 4.2, 0.9, 0.1, 40, 0.3); } }),
    slideBook: beach({ cast: { a: P('john_boy', -6, -8, 0.3, { mood: 'calm', pose: 'sitGround', hold: 'book' }) }, cam: C([-6, 0.5, -8], 2.6, 0.5, 0.5, 38, 0.4) }),
    slideBoat: beach({ cast: { a: P('father', 17.5, -30, 0.3, { y: 0.4, mood: 'joy', pose: 'handsHips' }), b: P('karl_young', 18.5, -30.2, -0.2, { y: 0.4, mood: 'amused', pose: 'armsCrossed' }) }, cam: C([18, 1.75, -30], 4.2, 0.15, 0.1, 38, 0.3) }),
    slideFamily: beach({ cast: { a: P('father', -3.6, -12, 0.2, { mood: 'smile' }), b: P('mother', -2.6, -12.1, -0.2, { mood: 'smile' }), c: P('john_boy', -3.1, -11.5, 0, { mood: 'joy' }) }, cam: C([-3.1, 1.1, -12], 4.6, 0.1, 0.2, 38, 0.3) }),
    slideMother: beach({ cast: { a: P('mother', -10, -14, 0.4, { mood: 'tender', look: [-9, 1.55, -11] }) }, cam: C([-10, 1.45, -14], 1.9, 0.3, 0, 30, 0.7) }),
    slideScar: beach({ cast: { a: P('john_boy', 2, -12, 0.2, { mood: 'calm' }) }, cam: C([2, 0.95, -12], 2.2, 0.5, 0.05, 34, 0.5), scar: 'a' }),
    fire: { set: 'shore', opts: { fire: true }, look: 'night', size: WIDE, wait: 3, cam: { pos: [-11, 2.5, 9], at: [-14, 3.5, 24], fov: 55, ap: 0 } },

    ferry: { set: 'river', size: WIDE, show: { ferry: [-10, -3.5, -75] }, cam: { pos: [8, 2.5, 3], at: [-10, 4, -75], fov: 40, ap: 0 } },
    kiss: { set: 'river', size: WIDE, cast: { a: P('john', 5.8, 2.4, E, { pose: 'kiss', mood: 'tender' }), b: P('emma_young', 6.2, 2.4, W, { pose: 'kiss', mood: 'tender' }) }, cam: C([6, 1.55, 2.4], 3.2, 0.25, 0, 34, 0.6), lights: [{ pos: [6, 3, -1], color: 0xffc890, intensity: 30, range: 10, cast: false, priority: 10 }, ...key([6, 1.6, 2.4], 0.9, 6)] },
    meet: { set: 'river', size: WIDE, cast: { a: P('john', 7, 2.4, W, { mood: 'smile', look: 'b' }), b: P('emma_young', 5.8, 2.4, E, { mood: 'smile', look: 'a' }) }, cam: C([6.4, 1.5, 2.4], 3.6, -0.3, 0.1, 34, 0.5), lights: key([6.4, 1.6, 2.4], -0.9, 8) },
    knife: { set: { id: 'studio', look: 'dim', build: k => { backdrop(0x3a0c0a)(k); } }, size: WIDE, cast: { a: P('hand_bare', 0, 0, 0.5, { mood: 'menace', hold: 'knife', pose: 'holdUp' }) }, cam: C([0.1, 1.6, 0.2], 1.8, 0.2, 0, 36, 0.6), lights: key([0, 1.6, 0], 1.2, 16, 0xff6040) },

    window0: { set: 'title', look: 'night', size: [640, 900], cam: g => gap(g, 0) },
    window1: { set: 'title', look: 'night', size: [640, 900], cam: g => gap(g, 1) },
    window2: { set: 'title', look: 'night', size: [900, 640], cam: g => gap(g, 2) },
    news0: { set: 'street', opts: { crowd: false }, size: [700, 520], cast: { a: P('cop', -3, 10, 0.5), b: P('cop2', -1.5, 9, -0.6), c: P('bumstead', -2.2, 11, 0.2, { pose: 'think' }) }, cam: { pos: [1, 1.7, 17], at: [-2.5, 1.5, 10], fov: 45, ap: 0 }, lights: key([-2.2, 1.5, 10], 0.6, 30) },
    news1: { set: 'street', opts: { crowd: false, car: 'police' }, size: [700, 520], cam: { pos: [3, 2, 30], at: [-4, 6, -20], fov: 55, ap: 0 } },
    news2: { set: 'river', size: [700, 520], cam: { pos: [10, 3, 10], at: [0, 3, -20], fov: 55, ap: 0 } },
    news3: { set: 'street', opts: { crowd: false }, size: [700, 520], cast: { a: P('john', 0, 0, 0.2) }, cam: C([0, 1.6, 0], 2.4, 0, 0, 30, 0.5), lights: key([0, 1.6, 0], 0.7, 20) },
  };

  window.STUDIO = {
    names: Object.keys(S), size: n => S[n].size,
    async take(n) {
      const s = S[n], A = window.__TRAILER__, R = A.R;
      R.resize(s.size[0], s.size[1]);
      const scene = { id: 'shot', set: s.set, opts: s.opts, look: s.look, cast: s.cast || {}, post: s.post, beats: [{ k: 'custom', update: () => false }] };
      await A.scene({ id: 'studio', scenes: [scene] }, 0, { mute: true, idle: true, setup: async g => {
        for (const id of s.hide || []) if (g.things[id]) g.things[id].show = false;
        for (const [id, p] of Object.entries(s.show || {})) { const t = g.things[id]; if (t) { t.show = true; t.pos = p.slice(); } }
        for (const l of s.lights || []) R.light({ type: l.target ? 'spot' : 'point', ...l });
        for (const [id, [to, speed]] of Object.entries(s.go || {})) g.moveTo(g.actors.get(id), to, { speed, direct: true, gait: 'run' });
        if (s.scar) { // a pale healed burn on the forearm
          const f = A.stage.figs.get(s.scar)?.fig, T = R.THREE;
          const fa = f?.bones?.[f.B.foreArmL], ha = f?.bones?.[f.B.handL];
          if (fa && ha) { const L = ha.position.length(), m = new T.Mesh(new T.CylinderGeometry(L * 0.17, L * 0.14, L * 0.4, 14, 1, true), new T.MeshStandardMaterial({ color: 0xa8604e, roughness: 0.45, side: T.DoubleSide })); m.position.copy(ha.position).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), ha.position.clone().normalize()); fa.add(m); }
        }
      } });
      const g = A.game;
      A.cam(() => (typeof s.cam === 'function' ? s.cam(g) : s.cam));
      const wait = s.wait ?? 1;
      for (let i = 0; i < wait * 10; i++) { A.skip(0.1); if (i % 3 === 0) A.step(0.1); }
      for (let i = 0; i < 8; i++) A.step(1 / 30);
      return A.frame('image/jpeg', 0.95);
    },
  };
}

const s = await serve(), b = await launch();
const p = await open(b, `${s.base}/games/dark-city/?trailer=1&q=${process.env.Q || 'high'}`, { w: 1200, h: 800 });
p.setDefaultTimeout(600000);
await p.waitForFunction(() => window.__TRAILER__);
await p.evaluate(studio);
for (const n of only.length ? only : await p.evaluate(() => STUDIO.names)) {
  try { const d = await p.evaluate(n => STUDIO.take(n), n); fs.writeFileSync(`${out}/${n}.jpg`, Buffer.from(d.split(',')[1], 'base64')); console.log(n); }
  catch (e) { console.log('FAILED', n, e.message.split('\n')[0]); }
}
await b.close(); s.stop();
