// The demo gallery. Live demos redraw ::/Demo/Graphics on a 320x240 device context;
// code demos run through the HolyC interpreter; the index notes the rest.
import { DC, font, COLOR_NAMES } from './dc.js';
import { rng, clamp, TAU } from './util.js';
import { HolyC, F64 } from './holyc.js';

const W = 320, H = 240;
const rot = (p, a, b, c = 0) => { let [x, y, z] = p, t; t = y * Math.cos(a) - z * Math.sin(a); z = y * Math.sin(a) + z * Math.cos(a); y = t; t = x * Math.cos(b) + z * Math.sin(b); z = -x * Math.sin(b) + z * Math.cos(b); x = t; t = x * Math.cos(c) - y * Math.sin(c); y = x * Math.sin(c) + y * Math.cos(c); return [t, y, z]; };
const CUBE = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
const FACES = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [4, 5, 1, 0], [3, 2, 6, 7]];
const proj = (p, s = 50, cx = W / 2, cy = H / 2) => { const k = 4 / (4 + p[2]); return [cx + p[0] * s * k, cy + p[1] * s * k]; };
function solid(dc, V, F, a, b, col, s, cx, cy, light = [.5, -.6, -.6]) {
  const R = V.map(v => rot(v, a, b));
  F.map(f => ({ f, z: f.reduce((q, i) => q + R[i][2], 0) / f.length })).sort((p, q) => q.z - p.z).forEach(({ f }) => {
    const [A, B, C] = f.map(i => R[i]), u = B.map((v, i) => v - A[i]), w = C.map((v, i) => v - A[i]);
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n) || 1;
    if (n[0] * A[0] + n[1] * A[1] + n[2] * A[2] < 0) n = n.map(v => -v); // outward
    const d = (n[0] * light[0] + n[1] * light[1] + n[2] * light[2]) / l;
    if (n[2] > 0) return;
    dc.color = d > .6 ? col + 8 : d > .1 ? col : 8; dc.poly(f.map(i => proj(R[i], s, cx, cy)));
    dc.color = 0; f.forEach((i, k) => { const p = proj(R[i], s, cx, cy), q = proj(R[f[(k + 1) % f.length]], s, cx, cy); dc.line(...p, ...q); });
  });
}
const dither = (dc, cx, cy, r, c1, c2, p, test = () => true) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r && test(x, y)) dc.dot(cx + x, cy + y, (((x * 7 + y * 13) * 2654435761 >>> 0) % 1000) / 1000 < p ? c1 : c2); };
const glyph = (dc, bits, x, y, k = 1) => { for (let r = 0; r < 8; r++) for (let i = 0; i < 8; i++) if (bits[r] >> i & 1) dc.rect(x + i * k, y + r * k, k, k); };
const BALLOON = [0, 127, 0, 1, 255, 192, 3, 255, 224, 3, 231, 224, 7, 217, 240, 7, 223, 240, 7, 217, 240, 3, 231, 224, 3, 255, 224, 3, 255, 224, 2, 255, 160, 1, 127, 64, 1, 62, 64, 0, 156, 128, 0, 156, 128, 0, 73, 0, 0, 73, 0, 0, 62, 0, 0, 62, 0, 0, 28, 0];
const axes = dc => { dc.color = 7; dc.line(0, H / 2, W, H / 2); dc.line(W / 2, 0, W / 2, H); };
const plot = (dc, f, c, sx = 30, sy = 40) => { dc.color = c; let py; for (let i = 0; i <= W; i++) { const y = clamp(H / 2 - f((i - W / 2) / sx) * sy, -500, 700); if (i && isFinite(y) && isFinite(py)) dc.line(i - 1, py, i, y); py = y; } };

// make(dc, r) returns step(t, dt, ptr) where ptr = {x, y, down, click}
const live = (id, src, title, about, make, extra = {}) => ({ id, src: src.split(' '), title, about, kind: 'live', make, ...extra });

export const DEMOS = [
  live('net', 'Graphics/NetOfDots', 'Net of Dots', 'Three lines of HolyC: for (i=0;i<480;i+=20) GrLine(dc,i,0,0,480-i);', (dc) => t => {
    dc.fill(15); const n = Math.min(24, (t * 12) | 0), o = (t * 4) % 10;
    for (let i = 0; i < n; i++) { const k = i * 10 + o; dc.color = 4; dc.line(k, 0, 0, 240 - k); dc.color = 1; dc.line(W - k, H, W, k); }
  }),
  live('lines', 'Graphics/Lines RandDemo', 'Lines', 'Two wandering endpoints paint a thousand lines in each colour.', (dc, r) => {
    let p = [80, 60, 240, 180], v = [1, 2, -2, 1], c = 0, n = 0; dc.fill(0);
    return () => { for (let i = 0; i < 12; i++) { if (n++ % 300 === 0) dc.color = (c++ * 5 + 9) & 15; for (let k = 0; k < 4; k++) { v[k] = clamp(v[k] + r.int(-1, 1), -4, 4); p[k] = clamp(p[k] + v[k], 0, k % 2 ? H - 1 : W - 1); } dc.line(...p); } };
  }),
  live('box', 'Graphics/Box Graphics/Transform', 'Box', 'A wireframe cube turned by a 4x4 fixed-point matrix in Fs->draw_it.', dc => t => {
    dc.fill(15); dc.color = 4; dc.thick = 2; const P = CUBE.map(v => proj(rot(v, t * .7, t, t * .3)));
    for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) dc.line(...P[i], ...P[i | b]); dc.thick = 1;
  }),
  live('shading', 'Graphics/Shading Graphics/3DPoly Graphics/Shadow Graphics/SpritePlot3D Graphics/RotateTank', 'Shading & 3D', 'Lit polygons with a depth buffer. Move the pointer to move the light.', dc => (t, dt, m) => {
    dc.fill(11); dc.color = 2; dc.rect(0, 170, W, 70);
    const L = m.x !== undefined && m.on ? [(m.x - 160) / 100, (m.y - 120) / 100, -.6] : [Math.cos(t) * .7, -.6, -.6];
    dc.color = 8; dc.poly(CUBE.slice(0, 8).filter((_, i) => [0, 1, 5, 4].includes(i)).map((_, i, a) => a[[0, 1, 3, 2][i]]).map(v => { const q = rot(v, 0, t); return [160 + q[0] * 45 - L[0] * 40, 195 + q[2] * 12]; }));
    solid(dc, CUBE, FACES, .5, t, 4, 42, 160, 110, L);
    const oct = [[1, 0, 0], [-1, 0, 0], [0, 1.4, 0], [0, -1.4, 0], [0, 0, 1], [0, 0, -1]], of = [[0, 3, 4], [4, 3, 1], [1, 3, 5], [5, 3, 0], [4, 2, 0], [1, 2, 4], [5, 2, 1], [0, 2, 5]].map(f => f.reverse());
    solid(dc, oct, of, .3, -t * 1.3, 1, 26, 55, 110, L); solid(dc, oct, of, t, t, 5, 26, 265, 110, L);
  }),
  live('sunmoon', 'Graphics/SunMoon', 'Sun & Moon', 'Dithered fills: a red and yellow sun and a moon that brightens as it crosses.', dc => t => {
    dc.fill(0); const k = (t / 6) % 1;
    for (let y = -60; y <= 60; y++) for (let x = -60; x <= 60; x++) if (x * x + y * y < 3600) dc.dot(70 + x, 120 + y, (x + y) & 1 ? 4 : 14);
    const mx = 270 - k * 60; dither(dc, mx, 120, 38, 7, 0, k, (x, y) => (x - 19) ** 2 + y * y > 1500); dither(dc, mx, 120, 38, 7, 0, k / 2, (x, y) => (x - 19) ** 2 + y * y <= 1500);
    dc.color = 8; dc.circle(mx, 120, 38);
  }),
  live('life', 'Graphics/Life', "Conway's Life", 'Double-buffered cellular automata. Click to sow new cells.', (dc, r) => {
    const w = 80, h = 60; let a = new Uint8Array(w * h).map(() => +(r() < .3)), age = new Uint8Array(w * h), acc = 0;
    return (t, dt, m) => {
      if (m.down) for (let i = 0; i < 30; i++) a[(clamp((m.y >> 2) + r.int(-4, 4), 0, h - 1)) * w + clamp((m.x >> 2) + r.int(-4, 4), 0, w - 1)] = 1;
      if ((acc += dt) < .08) return; acc = 0; const b = new Uint8Array(w * h); let n = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let c = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) c += a[((y + j + h) % h) * w + (x + i + w) % w]; const k = y * w + x; b[k] = c === 3 || (c === 2 && a[k]) ? 1 : 0; age[k] = b[k] ? Math.min(200, age[k] + 1) : 0; n += b[k]; }
      a = b; if (n < 60) a = a.map(() => +(r() < .3));
      dc.fill(0); for (let k = 0; k < w * h; k++) if (a[k]) { dc.color = age[k] < 2 ? 14 : age[k] < 8 ? 10 : age[k] < 30 ? 11 : 9; dc.rect((k % w) * 4, ((k / w) | 0) * 4, 3, 3); }
    };
  }),
  live('hanoi', 'Graphics/Hanoi', 'Towers of Hanoi', 'Six disks moved recursively between three poles.', dc => {
    const N = 6, mv = []; const go = (n, a, b, c) => { if (!n) return; go(n - 1, a, c, b); mv.push([a, b]); go(n - 1, c, b, a); }; go(N, 0, 2, 1); go(N, 2, 0, 1);
    let st = [[5, 4, 3, 2, 1, 0], [], []], i = 0, k = 0; const X = p => 60 + p * 100, Y = n => 200 - n * 12;
    return (t, dt) => {
      k += dt * 2.2; if (k >= 1) { k = 0; const [a, b] = mv[i++ % mv.length]; st[b].push(st[a].pop()); }
      dc.fill(15); dc.color = 8; dc.rect(10, 212, 300, 12); for (let p = 0; p < 3; p++) { dc.color = 14; dc.rect(X(p) - 3, 110, 6, 102); }
      const [a, b] = mv[i % mv.length], disk = (d, x, y) => { dc.color = [4, 12, 14, 2, 1, 5][d]; dc.rect(x - 10 - d * 6, y, 20 + d * 12, 10); };
      st.forEach((s, p) => s.forEach((d, n) => { if (p === a && n === s.length - 1) { const y0 = Y(n), y1 = Y(st[b].length); const x = X(a) + (X(b) - X(a)) * clamp(k * 3 - 1, 0, 1), y = k < 1 / 3 ? y0 + (80 - y0) * k * 3 : k < 2 / 3 ? 80 : 80 + (y1 - 80) * (k * 3 - 2); disk(d, x, y); } else disk(d, X(p), Y(n)); }));
      dc.color = 0; dc.print(8, 8, `Move ${i % 63}/63`);
    };
  }),
  live('bounce', 'Graphics/Bounce Lectures/FixedPoint Lectures/FixedPointAdvanced', 'Bounce', 'Sixteen balls in fixed-point arithmetic, the trick behind most TempleOS games.', (dc, r) => {
    const B = Array.from({ length: 16 }, (_, i) => { const a = r() * TAU; return { x: 160, y: 120, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, c: i }; });
    return (t, dt) => { dc.fill(7); for (const b of B) { b.x += b.vx * dt; b.y += b.vy * dt; if (b.x < 8 || b.x > W - 8) b.vx *= -1; if (b.y < 8 || b.y > H - 8) b.vy *= -1; b.x = clamp(b.x, 8, W - 8); b.y = clamp(b.y, 8, H - 8); dc.color = b.c; dc.disc(b.x, b.y, 8); dc.color = 0; dc.circle(b.x, b.y, 8); } };
  }),
  live('predprey', 'Graphics/PredatorPrey', 'Predator & Prey', 'Lotka-Volterra: rabbits in green, hawks in red, from random starting populations.', (dc, r) => {
    let S = []; const reset = () => { dc.fill(15); axes(dc); S = Array.from({ length: 6 }, () => ({ w: 60 + r() * 100, h: 4 + r() * 8, n: 0 })); }; reset();
    return (t, dt, m) => { if (m.click || S[0].n > 700) reset(); for (const s of S) for (let q = 0; q < 6; q++) { let dw, dh; for (let i = 0; i < 10; i++) { dw = s.w * (1 - .1 * s.h); dh = -s.h * (1 - .01 * s.w); s.h += dh * .001; s.w += dw * .001; } s.n++; dc.dot(20 + s.w * 1.1, 120 - dw * .6, 2); dc.dot(20 + s.h * 11, 120 - dh * 6, 12); } };
  }),
  live('waves', 'Graphics/MathAudioDemo', 'Waveforms', 'Sin, Saw, Caw, Tri and their full-swing cousins from Adam/ASnd.HC.', dc => t => {
    dc.fill(15); const saw = x => ((x % 1) + 1) % 1, tri = x => { const v = saw(x) * 2; return v <= 1 ? v : 2 - v; };
    const F = [['Sin', x => Math.sin(x * TAU), 4], ['Saw', saw, 1], ['Caw', x => 1 - saw(x), 2], ['Tri', tri, 5], ['FullSaw', x => saw(x) * 2 - 1, 6], ['FullTri', x => tri(x) * 2 - 1, 3]];
    F.forEach(([n, f, c], i) => { const y0 = 22 + i * 39; dc.color = 7; dc.line(70, y0, W, y0); dc.color = c; dc.print(4, y0 - 4, n); let py; for (let x = 70; x < W; x++) { const y = y0 - f((x - 70) / 80 + t * .5) * 14; if (x > 70) dc.line(x - 1, py, x, y); py = y; } });
  }),
  live('cartesian', 'Graphics/Cartesian CompileDemo', 'Cartesian', 'Type an equation in x. It is compiled and plotted, as Cartesian.HC does with ExePrint.', dc => {
    let f = x => Math.sin(x) * 1.5, err = '';
    const step = () => { dc.fill(15); axes(dc); dc.thick = 2; plot(dc, f, 4); dc.thick = 1; dc.color = 1; dc.print(4, 4, err || 'y=' + step.expr); };
    step.expr = '1.5*Sin(x)';
    step.input = s => { try { const h = new HolyC({ limit: 2e5 }); h.exec(`F64 x; F64 Y(){return ${s.replace(/^y\s*=/, '')};}`); const g = x => { h.g.get('x').v = new F64(x); return h.exec('Y();').val.f; }; g(1); f = g; step.expr = s; err = ''; } catch (e) { err = e.message.slice(0, 38); } };
    return step;
  }, { input: '1.5*Sin(x)' }),
  live('lowpass', 'Graphics/LowPassFilter Graphics/PoleZeros', 'Low-pass filter', 'A step input and its filtered response. Move the pointer sideways to change the time constant.', dc => (t, dt, m) => {
    dc.fill(15); const a = m.on ? .005 + m.x / W * .1 : .02 + .015 * Math.sin(t); let y = 0, py = 200;
    dc.color = 1; dc.line(0, 200, 40, 200); dc.line(40, 200, 40, 40); dc.line(40, 40, 180, 40); dc.line(180, 40, 180, 200); dc.line(180, 200, W, 200);
    for (const [k, c] of [[a, 4], [a * 3, 2]]) { y = 0; py = 200; dc.color = c; for (let x = 0; x < W; x++) { y += (1 - Math.exp(-k)) * ((x > 40 && x < 180 ? 160 : 0) - y); dc.line(x, py, x + 1, 200 - y); py = 200 - y; } }
    dc.color = 0; dc.print(4, 4, `LowPass1(${a.toFixed(3)})`);
  }),
  live('spline', 'Graphics/BSpline', 'B-Spline', 'Click to place up to sixteen control points.', (dc, r) => {
    let P = Array.from({ length: 7 }, (_, i) => [30 + i * 43, 60 + r() * 120]), fresh = true;
    return (t, dt, m) => {
      if (m.click) { if (fresh || P.length > 15) { P = []; fresh = false; } P.push([m.x, m.y]); }
      dc.fill(15); dc.color = 7; for (let i = 1; i < P.length; i++) dc.line(...P[i - 1], ...P[i]);
      if (P.length > 2) { const Q = [P[0], P[0], ...P, P[P.length - 1], P[P.length - 1]]; let l = null; dc.color = 4; dc.thick = 2;
        for (let i = 0; i + 3 < Q.length; i++) for (let s = 0; s <= 1; s += .05) { const b = [(1 - s) ** 3 / 6, (3 * s ** 3 - 6 * s * s + 4) / 6, (-3 * s ** 3 + 3 * s * s + 3 * s + 1) / 6, s ** 3 / 6], p = [0, 1].map(k => b.reduce((a, w, j) => a + w * Q[i + j][k], 0)); if (l) dc.line(...l, ...p); l = p; } dc.thick = 1; }
      dc.color = 1; for (const p of P) dc.rect(p[0] - 2, p[1] - 2, 5, 5);
    };
  }),
  live('doodle', 'Graphics/Doodle Graphics/Speedline Graphics/Symmetry Graphics/MouseDemo', 'Doodle & symmetry', 'Draw with the pointer. Speed thickens the pen and every stroke is mirrored.', (dc, r) => {
    dc.fill(15); let l = null, c = 1; const seg = (a, b, w) => { dc.thick = w; dc.color = c; dc.line(a[0], a[1], b[0], b[1]); dc.line(W - a[0], a[1], W - b[0], b[1]); dc.thick = 1; };
    let auto = true;
    return (t, dt, m) => {
      if (m.click) { if (auto) { dc.fill(15); auto = false; } l = [m.x, m.y]; c = [1, 2, 4, 5, 6, 0, 3][r.int(0, 6)]; }
      if (auto) { const p = [160 + Math.sin(t * 1.3) * 120 * Math.cos(t * .3), 120 + Math.cos(t * 1.7) * 90]; if (l) seg(l, p, 2); l = p; c = 1 + ((t / 2) | 0) % 6; if (t % 12 < dt) { dc.fill(15); l = null; } }
      else if (m.down && l) { const d = Math.hypot(m.x - l[0], m.y - l[1]); if (d > 0) { seg(l, [m.x, m.y], clamp(d * .5, 2, 10)); l = [m.x, m.y]; } }
      dc.color = 7; for (let y = 0; y < H; y += 6) dc.dot(W / 2, y);
    };
  }),
  live('lattice', 'Graphics/Lattice', 'Lattice', 'A turtle draws a ribbon, turning by a chosen fraction of a circle.', (dc, r) => {
    let x, y, a, w, n, c; const reset = () => { dc.fill(15); x = 160; y = 120; a = 0; w = TAU / r.pick([3, 4, 5, 6, 8, 9, 12]); n = 0; c = r.int(1, 6); }; reset();
    return () => { for (let i = 0; i < 8; i++) { x += Math.cos(a) * 3; y += Math.sin(a) * 3; a += w / 20; n++; const len = 1 + n / 400; x += Math.cos(a) * len; y += Math.sin(a) * len; dc.color = c + 8; dc.line(x - Math.sin(a) * 5, y + Math.cos(a) * 5, x + Math.sin(a) * 5, y - Math.cos(a) * 5); dc.dot(x - Math.sin(a) * 6, y + Math.cos(a) * 6, c); dc.dot(x + Math.sin(a) * 6, y - Math.cos(a) * 6, c); } if (n > 2400 || x < -50 || x > 370 || y < -50 || y > 290) reset(); };
  }),
  live('light', 'Graphics/LightTable', 'Light table', 'Photons refract through a glass lens by Snell\'s law. Move the pointer to steer the beam.', dc => (t, dt, m) => {
    dc.fill(0); const cx = 160, cy = 120, R = 60, sy = m.on ? m.y : 120 + Math.sin(t * .8) * 50; dc.color = 8; dc.circle(cx, cy, R);
    for (let i = -8; i <= 8; i++) {
      let x = 0, y = sy + i * 6, dx = 1, dy = 0; dc.color = 14;
      for (let s = 0; s < 2; s++) {
        const fx = x - cx, fy = y - cy, b = fx * dx + fy * dy, q = b * b - (fx * fx + fy * fy - R * R); if (q < 0) break;
        const d = s ? -b + Math.sqrt(q) : -b - Math.sqrt(q), nx = x + dx * d, ny = y + dy * d; dc.line(x, y, nx, ny); x = nx; y = ny;
        let ux = (x - cx) / R, uy = (y - cy) / R, eta = 1 / 1.5; if (s) { ux = -ux; uy = -uy; eta = 1.5; }
        const ci = -(ux * dx + uy * dy), k = 1 - eta * eta * (1 - ci * ci); if (k < 0) { dx += 2 * ci * ux; dy += 2 * ci * uy; break; }
        const j = eta * ci - Math.sqrt(k); dx = eta * dx + j * ux; dy = eta * dy + j * uy;
      }
      dc.line(x, y, x + dx * 400, y + dy * 400);
    }
  }),
  live('pick', 'Graphics/Pick Graphics/Pick3D Graphics/Collision', 'Pick', 'The apple nearest the pointer is highlighted. Click to pick it.', (dc, r) => {
    let A = Array.from({ length: 64 }, () => [r.range(10, 310), r.range(20, 230)]), got = 0;
    return (t, dt, m) => { const mx = m.on ? m.x : 160 + Math.cos(t) * 100, my = m.on ? m.y : 120 + Math.sin(t * 1.3) * 80; let b = 0; A.forEach((a, i) => { if (Math.hypot(a[0] - mx, a[1] - my) < Math.hypot(A[b][0] - mx, A[b][1] - my)) b = i; });
      if (m.click && A.length) { A.splice(b, 1); got++; if (!A.length) A = Array.from({ length: 64 }, () => [r.range(10, 310), r.range(20, 230)]); b = 0; }
      dc.fill(15); A.forEach((a, i) => { dc.color = i === b ? 14 : 4; dc.disc(a[0], a[1], i === b ? 7 : 5); dc.color = 2; dc.rect(a[0], a[1] - 8, 3, 3); }); dc.color = 0; dc.print(4, 4, `Picked:${got}`); dc.line(mx - 4, my, mx + 4, my); dc.line(mx, my - 4, mx, my + 4); };
  }),
  live('ancestor', 'Graphics/CommonAncestor', 'Common ancestor', 'Finds the lowest common ancestor of two leaves in a binary tree. Click to choose again.', (dc, r) => {
    let a = 3, b = 11, k = 0; const pos = (d, i) => [(i + .5) * W / 2 ** d, 30 + d * 45];
    return (t, dt, m) => { if (m.click || (k += dt) > 4) { k = 0; a = r.int(0, 15); do b = r.int(0, 15); while (a === b); }
      let d = 4, i = a, j = b; while (i !== j) { i >>= 1; j >>= 1; d--; }
      dc.fill(15); const on = (D, I, leaf) => D >= d && leaf >> (4 - D) === I;
      for (let D = 1; D <= 4; D++) for (let I = 0; I < 2 ** D; I++) { const hot = on(D, I, a) || on(D, I, b); dc.color = hot ? 4 : 7; dc.thick = hot ? 3 : 1; dc.line(...pos(D - 1, I >> 1), ...pos(D, I)); }
      dc.thick = 1; for (let D = 0; D <= 4; D++) for (let I = 0; I < 2 ** D; I++) { dc.color = D === d && I === i ? 14 : on(D, I, a) || on(D, I, b) ? 4 : 1; dc.disc(...pos(D, I), D === d && I === i ? 7 : 4); } };
  }),
  live('balloon', 'Graphics/Balloon Lectures/ScrnMemory Lectures/MiniGrLib Lectures/GraphicsCPULoad', 'C64 balloon', 'The classic Commodore 64 sprite, written straight into VGA memory.', dc => t => {
    dc.fill(0); dc.color = 14; for (let n = 0; n < 5; n++) { const x0 = 20 + n * 60 + Math.sin(t + n) * 10, y0 = H - ((t * 30 + n * 60) % (H + 60)); for (let i = 0; i < 20; i++) for (let j = 0; j < 24; j++) if (BALLOON[i * 3 + (j >> 3)] & (128 >> (j & 7))) dc.rect(x0 + j * 2, y0 + i * 2, 2, 2); }
  }),
  live('font', 'Graphics/FontEd Graphics/CharAnimation ExtChars ScrnCodes Graphics/PanText', 'The 8x8 font', 'All 256 glyphs of FontStd, animated water characters and a custom smiley.', dc => (t, dt, m) => {
    dc.fill(1); dc.color = 15; for (let c = 0; c < 256; c++) glyph(dc, font.subarray(c * 8, c * 8 + 8), 8 + (c % 16) * 11, 30 + (c >> 4) * 11);
    const c = m.on && m.x < 184 && m.y > 30 ? clamp(((m.y - 30) / 11 | 0) * 16 + ((m.x - 8) / 11 | 0), 0, 255) : 65 + ((t * 2) | 0) % 26;
    dc.color = 14; glyph(dc, font.subarray(c * 8, c * 8 + 8), 210, 40, 10); dc.color = 15; dc.print(210, 128, `Char ${c}`);
    const wv = [[0x44, 0xAA, 0x11, 0], [0x88, 0x55, 0x22, 0], [0x11, 0xAA, 0x44, 0], [0x22, 0x55, 0x88, 0]][(t * 8 | 0) & 3]; dc.color = 11; for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) glyph(dc, [...wv, ...wv], 200 + i * 16, 150 + j * 16, 2);
    dc.color = 10; glyph(dc, [0x3c, 0x42, 0xa5, 0x81, 0xc3, 0xbd, 0x42, 0x3c], 236, 192, 4); dc.color = 15; dc.print(8 + Math.sin(t * 3) * 6, 10, 'text.font');
  }),
  live('palette', 'Graphics/Palette', 'Palette', 'The sixteen colours every TempleOS program shares.', dc => t => { for (let i = 0; i < 16; i++) { const x = (i % 4) * 80, y = (i >> 2) * 60; dc.color = i; dc.rect(x, y, 80, 60); dc.color = [0, 1, 2, 4, 5, 6, 8, 9].includes(i) ? 15 : 0; dc.print(x + 6, y + 20, String(i)); dc.print(x + 6, y + 32, COLOR_NAMES[i]); } }),
  live('fish', 'Graphics/WallPaperFish Graphics/WallPaperCtrl Progress', 'Wallpaper', 'The desktop wallpaper shows memory, frame rate and progress bars. Adam-included code can draw fish on it.', (dc, r) => {
    const F = Array.from({ length: 9 }, () => ({ x: r() * W, y: r.range(90, 220), v: r.range(15, 45) * r.sign(), c: r.pick([1, 3, 5, 9]) }));
    return (t, dt) => { dc.fill(15); dc.color = 9; for (let y = 0; y < H; y += 2) for (let x = (y >> 1) & 1; x < W; x += 4) dc.dot(x, y);
      dc.color = 15; dc.rect(0, 0, W, 80); dc.color = 1; dc.print(4, 4, `${new Date().toLocaleDateString('en-US')} ${new Date().toLocaleTimeString('en-GB')}`); dc.print(4, 16, 'FPS:30.0  Mem:2A3F0000');
      for (let i = 0; i < 4; i++) { const p = (t * (.1 + i * .07)) % 1; dc.color = 0; dc.border(4, 32 + i * 11, 204, 40 + i * 11); dc.color = [2, 4, 1, 5][i]; dc.rect(5, 33 + i * 11, 198 * p, 7); dc.color = 1; dc.print(212, 32 + i * 11, `CPU${i} ${Math.round(p * 100)}%`); }
      for (const f of F) { f.x += f.v * dt; if (f.x > W + 20) f.x = -20; if (f.x < -20) f.x = W + 20; const s = Math.sign(f.v), y = f.y + Math.sin(t * 2 + f.v) * 4; dc.color = f.c; dc.poly([[f.x + s * 12, y], [f.x, y - 6], [f.x - s * 8, y], [f.x, y + 6]]); dc.poly([[f.x - s * 7, y], [f.x - s * 15, y - 6], [f.x - s * 15, y + 6]]); dc.dot(f.x + s * 5, y - 1, 15); } };
  }),
  live('scroll', 'Graphics/ScrollBars Graphics/Slider Graphics/Grid Graphics/Blot Graphics/WinZBuf', 'Scrolling map', 'A 2048-pixel world of trees seen through a scrolled window. Move the pointer to pan.', (dc, r) => {
    const T = Array.from({ length: 256 }, () => [r() * 1000, r() * 1000]).sort((a, b) => a[1] - b[1]);
    return (t, dt, m) => { const ox = m.on ? m.x / W * 680 : 340 + Math.sin(t * .4) * 340, oy = m.on ? m.y / H * 760 : 380 + Math.cos(t * .3) * 380; dc.fill(10);
      for (const [x, y] of T) { const X = x - ox, Y = y - oy; if (X < -20 || X > W + 20 || Y < -10 || Y > H + 40) continue; dc.color = 6; dc.rect(X - 2, Y - 8, 4, 8); dc.color = 2; dc.poly([[X, Y - 34], [X - 11, Y - 8], [X + 11, Y - 8]]); }
      dc.color = 7; dc.rect(0, H - 6, W, 6); dc.rect(W - 6, 0, 6, H); dc.color = 1; dc.rect(ox / 1000 * W, H - 6, W * .32, 6); dc.rect(W - 6, oy / 1000 * H, 6, H * .24); };
  }),
  live('primes', 'MultiCore/Primes MultiCore/MPAdd MultiCore/MPPrint MultiCore/MPRadix Templates/MultiCore1', 'Multicore primes', 'Four cores each sieve a quarter of the range. Every core has its own colour.', dc => {
    const N = 4800, comp = new Uint8Array(N); for (let i = 2; i * i < N; i++) if (!comp[i]) for (let j = i * i; j < N; j += i) comp[j] = 1;
    return t => { dc.fill(15); const k = Math.min(1, (t % 10) / 7); let n = 0;
      for (let c = 0; c < 4; c++) for (let i = 0; i < 1200 * k; i++) { const v = c * 1200 + i; if (v > 1 && !comp[v]) { n++; dc.color = [4, 1, 2, 5][c]; dc.rect((v % 80) * 4, 0 + ((v / 80) | 0) * 4, 3, 3); } }
      dc.color = 15; dc.rect(0, 228, 150, 12); dc.color = 0; dc.print(2, 230, `${n} primes found`); };
  }),
  live('sort', 'RadixSort SortFileDemo/F64FileGen SortFileDemo/F64FileSort', 'Sorting', 'Sorting made visible, after the radix and file sort demos.', (dc, r) => {
    let a, i, j; const reset = () => { a = Array.from({ length: 64 }, (_, k) => k); for (let k = 63; k; k--) { const q = r.int(0, k); [a[k], a[q]] = [a[q], a[k]]; } i = 1; j = 1; }; reset(); let hold = 0;
    return (t, dt) => { for (let s = 0; s < 12 && i < 64; s++) { if (j > 0 && a[j - 1] > a[j]) { [a[j - 1], a[j]] = [a[j], a[j - 1]]; j--; } else j = ++i; } if (i >= 64 && (hold += dt) > 1.5) { hold = 0; reset(); }
      dc.fill(0); a.forEach((v, k) => { dc.color = k === j ? 15 : 9 + (v >> 4) % 6; dc.rect(k * 5, H - v * 3.6 - 4, 4, v * 3.6 + 4); }); };
  }),
  live('wordsearch', 'WordSearch PhoneNumWords SuggestSpelling', 'Word search', 'Words hidden in a 20 by 20 grid, then found again.', (dc, r) => {
    const words = ['TEMPLE', 'HOLYC', 'ORACLE', 'KERNEL', 'SPRITE', 'HYMN', 'ADAM', 'DOLDOC'], g = Array(400).fill(''); const hits = [];
    for (const w of words) for (let n = 0; n < 200; n++) { const [dx, dy] = r.pick([[1, 0], [0, 1], [1, 1], [-1, 0], [0, -1]]), x = r.int(0, 19), y = r.int(0, 19), cells = [...w].map((c, i) => [x + dx * i, y + dy * i, c]); if (cells.every(([a, b, c]) => a >= 0 && b >= 0 && a < 20 && b < 20 && (!g[b * 20 + a] || g[b * 20 + a] === c))) { cells.forEach(([a, b, c]) => g[b * 20 + a] = c); hits.push(cells); break; } }
    for (let i = 0; i < 400; i++) g[i] ||= String.fromCharCode(65 + r.int(0, 25));
    return t => { dc.fill(15); const n = Math.min(hits.length, (t / 1.2) | 0); for (let i = 0; i < n; i++) { dc.color = 9 + i % 6; for (const [a, b] of hits[i]) dc.rect(8 + a * 11, 10 + b * 11, 11, 11); }
      dc.color = 0; for (let i = 0; i < 400; i++) dc.print(10 + (i % 20) * 11, 12 + ((i / 20) | 0) * 11, g[i]); words.forEach((w, i) => { dc.color = i < n ? 2 : 8; dc.print(240, 20 + i * 14, w); }); };
  }),
];

const code = (id, src, title, about, prog) => ({ id, src: src.split(' '), title, about, kind: 'code', prog: prog.trim() });
DEMOS.push(
  code('hello', '', 'Hello World', 'From ::/Doc/HelloWorld.DD. One line is a whole program.', `"Hello World\\n";\n\nU0 Greet(U8 *name="pilgrim")\n{\n  "Welcome, %s!\\n",name;\n}\nGreet;\nGreet("Terry");`),
  code('nullcase', 'NullCase', 'Null cases', 'A case with no number takes the next one up.', `I64 i;\nfor (i=0;i<12;i++)\n  switch (i) {\n    case:\t"Zero\\n";\tbreak;\n    case:\t"One\\n";\tbreak;\n    case:\t"Two\\n";\tbreak;\n    case 10:\t"Ten\\n";\tbreak;\n    case:\t"Eleven\\n";\tbreak;\n  }`),
  code('subswitch', 'SubSwitch', 'Sub switch', 'start: and end: share a front and back porch between cases.', `I64 i;\nfor (i=0;i<6;i++)\n  switch (i) {\n    case 0: "Zero "; break;\n    case 2: "Two "; break;\n    case 4: "Four "; break;\n    start:\n      "[";\n      case 1: "One"; break;\n      case 3: "Three"; break;\n      case 5: "Five"; break;\n    end:\n      "] ";\n      break;\n  }\n"\\n";`),
  code('except', 'Exceptions', 'Exceptions', 'throw takes up to eight characters packed in an integer.', `U0 Risky(I64 n)\n{\n  if (n>2) throw('TooBig');\n  "%d is fine\\n",n;\n}\nI64 i;\nfor (i=1;i<5;i++) {\n  try Risky(i);\n  catch {\n    "Caught '%c' at %d\\n",Fs->except_ch,i;\n    Fs->catch_except=TRUE;\n  }\n}`),
  code('printf', 'Print DateTime Directives Define', 'Print formats', 'Standard and extended format codes.', `"%d  %,d  %05d  %-6d|\\n",42,1234567,42,42;\n"Hex %X  Char %c  Chars %c\\n",255,'A','Holy';\n"Float %.3f  %8.2f|\\n",pi,2.5;\n"%10h*c\\n",'=';\n"$$RED$$Red$$FG$$ and $$GREEN$$green$$FG$$\\n";`),
  code('fizz', 'Asm/BuzzFizz', 'BuzzFizz', 'The assembly original counts to 100 with spans of 6 and 7. Here it is in HolyC.', `#define FIZZ_SPAN 6\n#define BUZZ_SPAN 7\nI64 i;\nfor (i=1;i<=42;i++) {\n  if (!(i%FIZZ_SPAN)) "Fizz";\n  if (!(i%BUZZ_SPAN)) "Buzz";\n  if (i%FIZZ_SPAN && i%BUZZ_SPAN) "%d",i;\n  ' ';\n}\n'\\n';`),
  code('pairs', 'MagicPairs', 'Magic pairs', 'Pairs of numbers where each is the sum of the other\'s proper divisors.', `I64 SumFact(I64 n)\n{\n  I64 i,s=0;\n  for (i=2;i*i<=n;i++)\n    if (!(n%i)) {\n      s+=i;\n      if (i*i!=n) s+=n/i;\n    }\n  return s;\n}\nI64 a,b;\nfor (a=2;a<3000;a++) {\n  b=SumFact(a);\n  if (b>a && SumFact(b)==a)\n    "%d and %d\\n",a,b;\n}`),
  code('mulhand', 'Asm/MulByHand Asm/DivByHand Carry SubIntAccess', 'Multiply by hand', 'Shift and add, the way it was done on a 6502.', `I64 Mul(I64 a,I64 b)\n{\n  I64 r=0;\n  while (b) {\n    if (b&1) r+=a;\n    a<<=1; b>>=1;\n  }\n  return r;\n}\n"12*34=%d\\n",Mul(12,34);\n"255*255=%,d\\n",Mul(255,255);`),
  code('classes', 'ClassMeta GlblVars LastClass StkGrow', 'Classes & varargs', 'Classes, default arguments, varargs and recursion.', `class CD3x { I64 x,y; };\nI64 Sum(...)\n{\n  I64 i,r=0;\n  for (i=0;i<argc;i++) r+=argv[i];\n  return r;\n}\nI64 Fact(I64 n) { if (n<2) return 1; return n*Fact(n-1); }\nCD3x p; p.x=Sum(1,2,3,4); p.y=Fact(10);\n"p.x=%d p.y=%,d\\n",p.x,p.y;`),
  code('prompt', 'Prompt MsgLoop', 'Prompt', 'Programs can ask questions at the command line.', `U8 *name=GetStr("What is your name? ");\nI64 age=GetI64("How old are you? ");\nif (13<=age<20) "Hello, teenager %s.\\n",name;\nelse "Hello, %s.\\n",name;`),
  code('textdemo', 'DolDoc/TextDemo DolDoc/TreeDemo DolDoc/DemoDoc DolDoc/MenuBttn DolDoc/CallBack DolDoc/ClickCallBack', 'DolDoc text', 'Markup printed from a program becomes live document content.', `"Color  : $$RED$$Test$$FG$$\\n";\n"Blink  : $$BK,1$$Test$$BK,0$$\\n";\n"Invert : $$IV,1$$Test$$IV,0$$\\n";\n"Under  : $$UL,1$$Test$$UL,0$$\\n";\n"Link   : $$LK,\\"Welcome\\",A=\\"D:welcome\\"$$\\n";\n"$$TR,\\"A tree\\"$$$$ID,2$$\\nHidden leaf\\n$$ID,-2$$";`),
  code('graph', 'Graphics/SpriteRaw Graphics/Extents', 'Drawing from code', 'DCAlias gives a pen on the screen.', `CDC *dc=DCAlias;\nI64 i;\nfor (i=0;i<16;i++) {\n  dc->color=i;\n  dc->thick=3;\n  GrCircle(dc,320,240,20+i*13);\n}\ndc->color=BLACK;\nGrPrint(dc,8,8,"Drawn from HolyC");\nDCDel(dc);`),
  code('morse', 'Snd/MorseCode', 'Morse code', 'The original decodes key taps. This one sends them.', `U8 *code[26]={"${'A.- B-... C-.-. D-.. E. F..-. G--. H.... I.. J.--- K-.- L.-.. M-- N-. O--- P.--. Q--.- R.-. S... T- U..- V...- W.-- X-..- Y-.-- Z--..'.split(' ').map(s => s.slice(1)).join('","')}"};
U8 *msg="HOLY C";
I64 i,j,c;
for (i=0;msg[i];i++) {
  c=msg[i];
  if (c==' ') { ' '; Sleep(300); }
  else {
    for (j=0;code[c-'A'][j];j++) {
      '' code[c-'A'][j];
      Snd(62);
      if (code[c-'A'][j]=='.') Sleep(80); else Sleep(240);
      Snd; Sleep(80);
    }
    ' '; Sleep(160);
  }
}
'\\n';`.replace(/ {4}/g, '  ')),
  code('song', 'Snd/OhGreat Snd/ASCIIOrgan', 'Play a tune', 'Snd() holds one tone; Play() reads a melody string.', `I64 i;\nfor (i=51;i<63;i+=2) { Snd(i); Sleep(120); }\nSnd;\nPlay("4qG5EEetEGqE4eG5C");`),
);

// The remaining demos, described in a line each.
export const INDEX = [
  ['Asm/AsmAndC1 Asm/AsmAndC2 Asm/AsmAndC3 Asm/AsmHelloWorld Asm/PutDec', 'Calling between HolyC and assembly, sharing globals, printing in machine code.'],
  ['DbgDemo Spy TimeIns ParenWarn', 'Stepping in the debugger, watching another task\'s stack, timing instructions, finding needless parentheses.'],
  ['KeyBitMap PullDownMenu OnceDemo RegistryDemo Templates/Registry1', 'Polling held keys, pull-down menus, code for the next boot, saved settings.'],
  ['MemDemo', 'How heap pages and free lists are laid out.'],
  ['DolDoc/CursorMove DolDoc/Data DolDoc/DefineStr DolDoc/Form DolDoc/MenuSprite DolDoc/FileRead DolDoc/NumBible DolDoc/UnusedDefine', 'Cursor motion, editable fields, forms generated from classes, clickable sprites, document statistics.'],
  ['Dsk/BlkDevRep Dsk/DataBase Dsk/DskRaw Dsk/FPrintF Dsk/SerializeTree Dsk/UnusedSpaceRep', 'Drive reports, a tiny fixed-record database, raw sectors, building files in memory.'],
  ['Graphics/Elephant', 'A parade of elephants with its own tune. Hear it in the JukeBox and meet one in Elephant Walk.'],
  ['Graphics/EdSprite Graphics/SpritePlot Graphics/SpritePut Graphics/SpritePutExt Graphics/SpriteText Graphics/ScrnCapture', 'Drawing, sharing, outlining and inspecting sprites; capturing the screen.'],
  ['InFile/InDir InFile/InEd InFile/InPopUp InFile/InPopUpWait InFile/InProfile InFile/InSetIP Templates/InEdUtil', 'Scripts that type and click on the user\'s behalf.'],
  ['Lectures/64BitAsmQuiz Lectures/AndNotMod Lectures/Optimization Lectures/NegDisp', 'Short lessons on x86-64, why & beats %, and what optimisation is worth.'],
  ['Lectures/MiniCompiler Templates/Lex1', 'A teaching compiler and a tour of the lexer.'],
  ['Lectures/InterruptDemo Lectures/PCIInterrupts Lectures/Ring3 MultiCore/Interrupts MultiCore/Lock MultiCore/LoadTest', 'Interrupts, a venture into ring 3, locks and a multicore stress test.'],
  ['MultiCore/Palindrome', 'Searches a text for palindromes on every core.'],
  ['RevFileDemo/Rev RevFileDemo/DemoPoemBwd', 'Reverses the lines of a file.'],
  ['Snd/WaterFowl', 'Bryant\'s poem "To a Waterfowl" set to music. The tune is in the JukeBox.'],
  ['Templates/Game1 Templates/ODE1 Templates/Util1 Templates/Util2', 'Skeletons for a game, a physics scene and file utilities.'],
  ['ToHtmlToTXTDemo/HtmlGen ToHtmlToTXTDemo/ToHtml ToHtmlToTXTDemo/TXTGen', 'Exporting DolDoc to HTML and plain text.'],
  ['WebLogDemo/WebLogRep WebLogDemo/WebLogScramble', 'Parsing and anonymising web server logs.'],
  ['AcctExample', 'Terry\'s personal home directory: start-up scripts, hot keys and the TOSTheme song.'],
];

export function startDemo(d, seed = 1) { const dc = new DC(W, H); const step = d.make(dc, rng(seed)); return { dc, step, t: 0, ptr: { x: 0, y: 0, down: false, click: false, on: false } }; }
