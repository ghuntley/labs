// Photographs staged in the game itself, so that the people in them are the people on screen.
//   Q=high node tests/dark-city/pictures/shoot.mjs [out_dir] [names...]
// develop.py then turns the raw frames into prints and slides.
import fs from 'node:fs';
import { launch, serve, open } from '../tools/browser.mjs';

const out = process.argv[2] || `${process.env.PROPS_SRC || '/tmp/dcprops'}/pictures/raw`; fs.mkdirSync(out, { recursive: true });
const only = process.argv.slice(3);

// Runs in the page. Each shot: set, opts, look, size, cast, cam, lights, dress, setup.
function studio() {
  const E = Math.PI / 2, W = -Math.PI / 2;
  const P = (is, x, z, yaw = 0, o = {}) => [is, [x, o.y || 0, z, yaw], o];
  // A camera `d` metres from a point, `a` radians round from +z.
  const C = (at, d, a = 0, up = 0, fov = 35, ap = 0.5) => ({ pos: [at[0] + Math.sin(a) * d, at[1] + up, at[2] + Math.cos(a) * d], at, fov, ap });
  const head = id => { const A = window.__TRAILER__, f = A.stage.figs.get(id)?.fig; return f ? f.bone('head').toArray() : A.game.actors.get(id).head(); };
  // Framed on the heads of whoever is named, `drop` metres below their eyes.
  const on = (ids, d, a = 0, o = {}) => () => {
    const H = [].concat(ids).map(head), m = [0, 1, 2].map(i => H.reduce((s, h) => s + h[i], 0) / H.length);
    return C([m[0] + (o.dx || 0), m[1] - (o.drop ?? 0.12), m[2]], d, a, o.up ?? 0.03, o.fov ?? 28, o.ap ?? 0.5);
  };
  const key = (at, a = 0.7, k = 14, color = 0xffe0c0) => [
    { pos: [at[0] + Math.sin(a) * 2.2, at[1] + 1, at[2] + Math.cos(a) * 2.2], target: at, color, intensity: k, range: 8, angle: 0.6, shadow: true, cast: false, priority: 10 },
    { pos: [at[0] - Math.sin(a) * 2, at[1] + 0.2, at[2] + Math.cos(a) * 2], color: 0xc0d0ff, intensity: k * 0.25, range: 6, cast: false, priority: 9 },
    { pos: [at[0] - Math.sin(a) * 1.2, at[1] + 1, at[2] - Math.cos(a) * 1.6], color: 0xfff0e0, intensity: k * 0.5, range: 5, cast: false, priority: 9 }];
  const backdrop = (color = 0x6a6258) => k => {
    k.floor(-6, -6, 6, 6, 'floorboards'); k.box(0, 0, -1.6, 12, 6, 0.2, 'fabric', { color, m: { wear: 0, grime: 0.3 } });
    k.box(-6, 0, 0, 0.2, 6, 12, 'plaster'); k.box(6, 0, 0, 0.2, 6, 12, 'plaster'); k.box(0, 0, 6, 12, 6, 0.2, 'plaster'); k.grow(-6, 0, -6, 6, 6, 6);
  };
  const TALL = [720, 900], WIDE = [1200, 800], SLIDE = [1100, 760];
  const lens = [0, 1.6, 3];
  const bust = (is, o = {}) => ({ set: { id: 'studio', look: 'interior', build: backdrop(o.bg) }, size: TALL, cast: { a: P(is, 0, 0, o.yaw ?? 0.3, { mood: o.mood || 'smile', pose: o.pose || 'still', look: lens }) }, cam: on('a', 1.3, 0, { drop: 0.08, fov: 26, ap: 0.6 }), lights: key([0, 1.55, 0], o.a ?? 0.8) });
  const pair = (a, b, o = {}) => ({ set: { id: 'studio', look: 'interior', build: backdrop(o.bg) }, size: o.size || TALL, cast: { a: P(a, -0.2, -0.14, 0.45, { mood: 'smile', pose: 'still', look: lens }), b: P(b, 0.18, 0.06, -0.4, { mood: 'tender', pose: 'still', look: lens }) }, cam: on(['a', 'b'], o.size ? 2.0 : 2.1, 0, { drop: o.size ? 0.08 : 0.13, dx: 0.05, fov: o.size ? 22 : 27 }), lights: key([0, 1.6, 0]) });
  const beach = o => ({ set: 'shore', size: SLIDE, hide: ['toy0', 'toy1', 'toy2', 'toy3'], ...o });
  const deck = z => { const u = Math.min(1, Math.max(0, (-20 - z) / 14)); return 0.4 + u * u * (3 - 2 * u); };
  const S = {
    emma: bust('emma', { mood: 'tender' }),
    couple: pair('john', 'emma'),
    couplew: pair('john', 'emma', { size: WIDE }),
    may: bust('may', { mood: 'wry', bg: 0x4a4440 }),
    p0: bust('woman', { mood: 'calm' }), p1: bust('woman2', { mood: 'smile', yaw: -0.3, a: -0.8 }), p2: bust('woman3', { mood: 'wistful' }),
    p3: bust('folk4', { mood: 'stern', yaw: -0.25 }), p4: bust('victim', { mood: 'amused' }), p5: bust('folk3', { mood: 'calm', yaw: -0.2, a: -0.7 }),
    p6: bust('folk2', { mood: 'stern' }), p7: bust('folk8', { mood: 'warm', yaw: 0.4 }),

    beach: beach({ size: WIDE, cam: { pos: [-14, 2.2, -12], at: [16, 2, -42], fov: 52, ap: 0 } }),
    beach2: beach({ size: WIDE, cam: { pos: [8, 1.3, -15], at: [-50, 4, -40], fov: 52, ap: 0 } }),
    slideSign: beach({ cam: { pos: [3, 1.7, -1.5], at: [1, 3.1, 9], fov: 48, ap: 0 } }),
    slideBoy: beach({ cast: { a: P('john_boy', -4, -15, 1.9, { mood: 'joy' }) }, go: { a: [[8, 0, -13], 4.5] }, wait: 1.1, cam: on('a', 2.8, 1.0, { drop: 0.4, fov: 38, ap: 0.3 }) }),
    slideBook: beach({ cast: { a: P('john_boy', -5, -9, 0.3, { mood: 'calm', pose: 'sitGround', overlay: 'read', hold: 'book' }) }, cam: on('a', 2.0, 0.6, { drop: 0.2, up: 0.25, fov: 36, ap: 0.4 }) }),
    slideBoat: beach({ cast: { a: P('father', 17.55, -30, 0.3, { y: deck(-30), mood: 'joy', pose: 'handsHips' }), b: P('karl_young', 18.45, -30.1, -0.2, { y: deck(-30.1), mood: 'amused', pose: 'armsCrossed' }) }, cam: on(['a', 'b'], 3.0, 0.15, { drop: 0.3, fov: 36, ap: 0.3 }) }),
    slideFamily: beach({ cast: { a: P('father', -3.55, -12, 0.25, { mood: 'smile' }), b: P('mother', -2.65, -12.05, -0.25, { mood: 'smile' }), c: P('john_boy', -3.1, -11.5, 0, { mood: 'joy' }) }, cam: on(['a', 'b', 'c'], 3.1, 0.1, { drop: 0.25, fov: 38, ap: 0.3 }) }),
    slideMother: beach({ cast: { a: P('mother', -10, -14, 0.4, { mood: 'tender', look: [-9, 1.55, -11] }) }, cam: on('a', 1.5, 0.3, { drop: 0.1, fov: 28, ap: 0.7 }) }),
    slideScar: beach({ cast: { a: P('john_boy', 2, -12, 0.2, { mood: 'smile', pose: 'handsHips' }) }, cam: on('a', 1.25, 0.8, { drop: 0.22, dx: 0.1, fov: 32, ap: 0.5 }), scar: 'a' }),
    fire: { set: 'shore', opts: { fire: true }, size: WIDE, wait: 3, cam: { pos: [-12, 2.0, 9], at: [-14, 3.6, 24], fov: 50, ap: 0 } },

    ferry: { set: 'river', size: WIDE, show: { ferry: [-15, -2.4, -75] }, cam: { pos: [4, 3, 3], at: [-15, 4, -75], fov: 34, ap: 0 } },
    kiss: { set: 'river', size: WIDE, cast: { a: P('john', 3.8, 2.6, E, { pose: 'kiss', mood: 'tender' }), b: P('emma_young', 4.2, 2.6, W, { pose: 'kiss', mood: 'tender' }) }, cam: on(['a', 'b'], 2.2, 0.35, { drop: 0.12, fov: 32, ap: 0.6 }), lights: [{ pos: [4, 3, -1], color: 0xffc890, intensity: 30, range: 10, cast: false, priority: 10 }, ...key([4, 1.6, 2.6], 0.9, 6)] },
    meet: { set: 'river', size: WIDE, cast: { a: P('john', 4.25, 2.95, -1.8, { mood: 'smile', look: 'b' }), b: P('emma_young', 3.5, 2.78, 1.35, { mood: 'smile', look: 'a' }) }, cam: on(['a', 'b'], 2.5, -0.1, { drop: 0.15, fov: 32, ap: 0.5 }), lights: key([3.8, 1.6, 2.8], -0.9, 8) },
    knife: { set: { id: 'studio', look: 'dim', build: backdrop(0x3a0c0a) }, size: WIDE, cast: { a: P('hand_bare', 0, 0, 0.5, { mood: 'menace', hold: 'knife', pose: 'holdUp' }) }, cam: on('a', 1.5, 0.2, { drop: 0.1, fov: 34, ap: 0.6 }), lights: key([0, 1.6, 0], 1.2, 16, 0xff6040) },

    window0: { set: 'street', opts: { crowd: false }, size: [640, 900], cam: { pos: [6, 9, 20], at: [-8, 8, -10], fov: 55, ap: 0 } },
    window1: { set: 'street', opts: { crowd: false }, size: [640, 900], cam: { pos: [-6, 7, -20], at: [8, 8, 10], fov: 55, ap: 0 } },
    window2: { set: 'street', opts: { crowd: false }, size: [900, 640], cam: { pos: [7, 8, 0], at: [-10, 8, -8], fov: 55, ap: 0 } },
    news0: { set: 'street', opts: { crowd: false }, size: [700, 520], cast: { a: P('cop', -3, 10, 0.5), b: P('cop2', -1.5, 9, -0.6), c: P('bumstead', -2.2, 11, 0.2, { pose: 'think' }) }, cam: { pos: [1, 1.7, 17], at: [-2.5, 1.5, 10], fov: 45, ap: 0 }, lights: key([-2.2, 1.5, 10], 0.6, 30) },
    news1: { set: 'street', opts: { crowd: false, car: 'police' }, size: [700, 520], cam: { pos: [3, 2, 30], at: [-4, 6, -20], fov: 55, ap: 0 } },
    news2: { set: 'river', size: [700, 520], cam: { pos: [10, 3, 8], at: [0, 3, -20], fov: 55, ap: 0 } },
    news3: { set: 'street', opts: { crowd: false }, size: [700, 520], cast: { a: P('john', 0, 0, 0.2) }, cam: on('a', 2.4, 0, { fov: 30 }), lights: key([0, 1.6, 0], 0.7, 20) },
  };

  // A pale healed burn, painted over the forearm where it falls in the frame.
  function scar(f, R, src) {
    return new Promise(ok => { const im = new Image(); im.onload = () => {
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
      const at = n => { const v = f.bones[f.B[n]].getWorldPosition(new R.THREE.Vector3()).project(R.camera); return [(v.x + 1) / 2 * c.width, (1 - v.y) / 2 * c.height]; };
      const [ax, ay] = at('foreArmL'), [bx, by] = at('handL'), L = Math.hypot(bx - ax, by - ay);
      x.translate(ax, ay); x.rotate(Math.atan2(by - ay, bx - ax)); x.globalCompositeOperation = 'multiply';
      for (let i = 0; i < 70; i++) {
        const a = i * 2.4, q = Math.sqrt(i / 70), u = L * (0.42 + Math.cos(a) * 0.28 * q), v = L * Math.sin(a) * 0.1 * q, r = L * (0.06 + (i % 5) * 0.015), g = x.createRadialGradient(u, v, 0, u, v, r);
        g.addColorStop(0, 'rgba(170,70,70,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(u - r, v - r, r * 2, r * 2);
      }
      x.globalCompositeOperation = 'screen';
      for (let i = 0; i < 24; i++) { const a = i * 2.4, q = Math.sqrt(i / 24); x.fillStyle = 'rgba(120,80,70,.18)'; x.beginPath(); x.ellipse(L * (0.45 + Math.cos(a) * 0.18 * q), L * Math.sin(a) * 0.05 * q, L * 0.04, L * 0.012, i, 0, 7); x.fill(); }
      ok(c.toDataURL('image/jpeg', 0.95));
    }; im.src = src; });
  }

  window.STUDIO = {
    names: Object.keys(S), size: n => S[n].size,
    async take(n) {
      const s = S[n], A = window.__TRAILER__, R = A.R;
      R.resize(s.size[0], s.size[1]);
      const scene = { id: 'shot', set: s.set, opts: s.opts, look: s.look, cast: s.cast || {}, post: s.post, beats: [{ k: 'custom', update: () => false }] };
      await A.scene({ id: 'studio', scenes: [scene] }, 0, { mute: true, idle: true, setup: async g => {
        for (const [id, c] of Object.entries(s.cast || {})) if (c[1][1]) { const a = g.actors.get(id); a.fixed = true; a.p[1] = c[1][1]; a.warped++; }
        for (const id of s.hide || []) if (g.things[id]) g.things[id].show = false;
        for (const [id, p] of Object.entries(s.show || {})) { const t = g.things[id]; if (t) { t.show = true; t.pos = p.slice(); } }
        for (const l of s.lights || []) R.light({ type: l.target ? 'spot' : 'point', ...l });
        for (const [id, [to, speed]] of Object.entries(s.go || {})) g.moveTo(g.actors.get(id), to, { speed, direct: true, gait: 'run' });
        for (const r of A.stage.figs.values()) if (r.fig?.cast) r.fig.cast.lodK = 100;
      } });
      const g = A.game;
      A.cam(() => (typeof s.cam === 'function' ? s.cam(g) : s.cam));
      const wait = s.wait ?? 1.2;
      for (let i = 0; i < wait * 10; i++) { A.skip(0.1); if (i % 3 === 0) A.step(0.1); }
      await new Promise(r => setTimeout(r, 300)); // held things arrive
      for (let i = 0; i < 10; i++) A.step(1 / 30);
      const shot = A.frame('image/jpeg', 0.95), f = s.scar && A.stage.figs.get(s.scar)?.fig;
      return f ? scar(f, R, shot) : shot;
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
