// Frame compositor: parallax sky, baked ground, y-sorted sprites, light map,
// additive glow, weather and grading.
import { bake } from './scenery.js';
import { glowSprite, silhouette, misc } from './art.js';
import { skyGradient, cloudBand, mountains, floatIsle } from './skies.js';
import { textCanvas } from './font.js';
import { C, Pix, fbm } from './pix.js';
import { T, feel, clamp } from './tuning.js';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };
const R = Math.random;

export class Renderer {
  constructor(canvas) {
    this.cv = canvas; this.g = canvas.getContext('2d', { alpha: false });
    this.vw = 480; this.vh = 270; this.k = 1;
    this.buf = mk(480, 270); this.b = this.buf.getContext('2d');
    this.lm = mk(240, 135); this.l = this.lm.getContext('2d');
    this.scenes = new Map(); this.skies = {}; this.weather = []; this.t = 0; this.quality = 1;
  }
  resize(w, h, dpr = 1, fit) {
    // Choose a logical resolution near 270px on the short side in landscape.
    this.size = [w, h, dpr]; this.fit = fit;
    const short = Math.min(w, h), portrait = h > w;
    const target = portrait ? T.viewShortPortraitPx : T.viewShortPx;
    let scale = short / target;
    // prefer whole-number device scaling when it is close
    let dev = scale * dpr; const snapped = Math.max(1, Math.round(dev));
    if (Math.abs(snapped - dev) / dev < 0.18) scale = snapped / dpr;
    if (fit) { scale = Math.min(scale, w / fit[0], h / fit[1]); dev = scale * dpr; }
    this.scale = scale;
    this.vw = Math.ceil(w / scale); this.vh = Math.ceil(h / scale);
    // Output at an integer multiple so the camera can glide between world pixels.
    this.k = clamp(Math.ceil(dev - 0.05), 1, this.quality ? 4 : 2);
    while (this.k > 1 && this.vw * this.vh * this.k * this.k > 2.6e6) this.k--;
    this.cv.width = this.vw * this.k; this.cv.height = this.vh * this.k;
    this.buf.width = this.vw + 2; this.buf.height = this.vh + 2;
    this.lm.width = Math.ceil(this.buf.width / 2); this.lm.height = Math.ceil(this.buf.height / 2);
    this.vig = null; this.skyCache = {};
  }

  // ------------------------------------------------------------ scenes
  scene(map, mood = {}) {
    const key = map.key + JSON.stringify([mood.extra, mood.hide]);
    let s = this.scenes.get(key);
    if (s) { this.scenes.delete(key); this.scenes.set(key, s); return s; }
    const b = bake(map, mood.extra ?? [], mood.hide ?? []);
    for (const p of b.props) if (!p.a.c) p.a.c = p.a.p.canvas();
    s = { ...b, ground: b.pix.canvas(), map, W: b.pix.w, H: b.pix.h };
    s.pix = null;
    this.scenes.set(key, s);
    if (this.scenes.size > 3) this.scenes.delete(this.scenes.keys().next().value);
    return s;
  }
  sky(kind) {
    const key = kind + this.vw + 'x' + this.vh;
    this.skyCache ??= {};
    if (this.skyCache[key]) return this.skyCache[key];
    const w = this.vw + 2, h = this.vh + 2, o = { bg: skyGradient(kind, w, h).canvas(), layers: [] };
    const shared = this.skies[kind] ??= (() => {
      const L = {};
      if (kind === 'dawn' || kind === 'dusk' || kind === 'doom' || kind === 'title' || kind === 'ending') { L.c1 = cloudBand(kind, 640, 90, 3, 0.5).canvas(); L.c2 = cloudBand(kind, 640, 120, 8, 0.8).canvas(); }
      if (kind === 'dawn' || kind === 'dusk') L.isles = [0, 1, 2, 3].map(i => floatIsle(i + 3, 0.6 + i * 0.25, kind === 'dawn' ? '#8a80b8' : '#4a2a48', kind === 'dawn' ? '#a8d0c0' : '#7a4a50').canvas());
      if (kind === 'title' || kind === 'night' || kind === 'ending') { const night = kind !== 'ending'; L.m1 = mountains(640, 130, 2, night ? ['#1c1a40', '#2a2654', '#3c3468', '#6a4a80'] : ['#6a80b8', '#8098c8', '#a0b4d8', '#d0dcf0'], 1.2, night ? ['#8a80b8', '#d8c0e0'] : ['#e0e8ff', '#ffffff']).canvas(); L.m2 = mountains(640, 90, 7, night ? ['#0c0c22', '#14142e', '#1e1c3c', '#2e2850'] : ['#3a6a6a', '#4a806a', '#6a9a70', '#a0c0a0'], 0.8).canvas(); }
      return L;
    })();
    Object.assign(o, shared);
    return (this.skyCache[key] = o);
  }
  tileX(g, img, x, y, alpha = 1) { const w = img.width; let sx = -(((Math.round(x) % w) + w) % w); g.globalAlpha = alpha; for (; sx < this.vw + 2; sx += w) g.drawImage(img, sx, Math.round(y)); g.globalAlpha = 1; }
  drawSky(g, kind, cx, cy) {
    const s = this.sky(kind), t = this.t, H = this.vh;
    g.drawImage(s.bg, 0, 0);
    if (kind === 'void') {
      // slow clockwork turning in the dark
      const gears = [['gear3', 0.15, 0.3, 0.05], ['gear', 0.3, 0.62, -0.09], ['gear2', 0.82, 0.25, 0.14], ['gear3', 0.9, 0.8, -0.04], ['gear', 0.62, 0.9, 0.08]];
      for (const [k, x, y, sp] of gears) { const m = misc(k); g.save(); g.globalAlpha = 0.35; g.translate(Math.round(x * this.vw - cx * 0.08), Math.round(y * H - cy * 0.08)); g.rotate(t * sp); g.drawImage(m.c, -m.w / 2, -m.h / 2); g.restore(); }
      for (let i = 0; i < 24; i++) { const x = (i * 97.3 - cx * 0.05 + 2000) % this.vw, y = (i * 57.7) % H; g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2 + i); g.fillStyle = '#cfe0ff'; g.fillRect(x | 0, y | 0, 1, 1); }
      g.globalAlpha = 1;
    }
    if (s.m1) { this.tileX(g, s.m1, cx * 0.1 + t * 2, H - 150); this.tileX(g, s.m2, cx * 0.2 + t * 5, H - 88); }
    if (s.isles) s.isles.forEach((im, i) => { const span = this.vw + 200; const x = ((((i * 173 - cx * (0.1 + i * 0.04) - t * (2 + i)) % span) + span) % span) - 100; g.globalAlpha = 0.55 + i * 0.12; g.drawImage(im, Math.round(x), Math.round(H * (0.15 + ((i * 0.37) % 0.5)) + Math.sin(t * 0.5 + i) * 3 - (cy * 0.03) % 40)); g.globalAlpha = 1; });
    if (s.c1) {
      const low = kind === 'title' || kind === 'ending';
      this.tileX(g, s.c1, cx * 0.15 + t * 4, low ? H * 0.42 : H * 0.3, low ? 0.5 : 0.75);
      if (!low) this.tileX(g, s.c2, cx * 0.3 + t * 9, H - 118);
      else this.tileX(g, s.c2, cx * 0.3 + t * 8, H - 70, 0.9);
    }
  }

  // ------------------------------------------------------------ weather
  stepWeather(kind, dt, cam) {
    const W = this.vw, H = this.vh, want = { snow: 110, ash: 70, leaves: 16, dust: 40, motes: 36, embers: 60, sparkle: 36, petals: 40 }[kind] ?? 0;
    const n = Math.round(want * (this.quality ? 1 : 0.5) * clamp((W * H) / 130000, 0.6, 1.5));
    if (this.wkind !== kind) { this.weather = []; this.wkind = kind; }
    while (this.weather.length < n) this.weather.push({ x: R() * W, y: R() * H, z: 0.4 + R() * 0.8, p: R() * 6.28 });
    const dx = this.pc ? cam.x - this.pc.x : 0, dy = this.pc ? cam.y - this.pc.y : 0; this.pc = { x: cam.x, y: cam.y };
    const jump = Math.abs(dx) > 50 || Math.abs(dy) > 50;
    for (const f of this.weather) {
      f.p += dt;
      let vx = 0, vy = 0;
      switch (kind) {
        case 'snow': vx = -8 + Math.sin(f.p) * 8; vy = 22 * f.z + 6; break;
        case 'ash': vx = -14 + Math.sin(f.p * 0.7) * 6; vy = 12 * f.z; break;
        case 'leaves': case 'petals': vx = 16 + Math.sin(f.p * 1.3) * 14; vy = 14 + Math.sin(f.p * 2) * 6; break;
        case 'dust': vx = 40 * f.z; vy = Math.sin(f.p) * 4; break;
        case 'motes': case 'sparkle': vx = Math.sin(f.p * 0.5) * 5; vy = -5 * f.z; break;
        case 'embers': vx = Math.sin(f.p * 1.5) * 10 + 6; vy = -26 * f.z; break;
      }
      f.x += vx * dt - (jump ? 0 : dx * f.z); f.y += vy * dt - (jump ? 0 : dy * f.z);
      f.x = ((f.x % W) + W) % W; f.y = ((f.y % H) + H) % H;
    }
  }
  drawWeather(g, kind) {
    for (const f of this.weather) {
      const x = Math.round(f.x), y = Math.round(f.y), big = f.z > 0.95;
      switch (kind) {
        case 'snow': g.globalAlpha = 0.5 + f.z * 0.4; g.fillStyle = '#ffffff'; g.fillRect(x, y, big ? 2 : 1, big ? 2 : 1); break;
        case 'ash': g.globalAlpha = 0.6; g.fillStyle = f.z > 1.1 ? '#ffa060' : '#c8b8b0'; g.fillRect(x, y, big ? 2 : 1, 1); break;
        case 'dust': g.globalAlpha = 0.25; g.fillStyle = '#d8c8b8'; g.fillRect(x, y, 2, 1); break;
        case 'leaves': case 'petals': g.globalAlpha = 0.9; g.fillStyle = kind === 'petals' ? (f.z > 0.8 ? '#ffb0c8' : '#ff7090') : f.z > 0.8 ? '#e8a040' : '#a8c850'; g.fillRect(x, y, Math.sin(f.p * 6) > 0 ? 2 : 1, Math.sin(f.p * 6) > 0 ? 1 : 2); break;
        case 'embers': g.globalAlpha = 0.5 + Math.sin(f.p * 8) * 0.4; g.fillStyle = f.z > 0.8 ? '#ffb050' : '#ff6030'; g.fillRect(x, y, 1, big ? 2 : 1); break;
        default: { const a = Math.max(0, Math.sin(f.p * 1.5)); g.globalAlpha = a * 0.8; g.fillStyle = kind === 'sparkle' ? '#fff8ff' : '#ffe8b0'; g.fillRect(x, y, 1, 1); if (a > 0.9 && big) { g.globalAlpha = 0.4; g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); } }
      }
    }
    g.globalAlpha = 1;
  }

  // ------------------------------------------------------------ frame
  // view: { scene, cam:{x,y} (top-left, float), actors:[], fx, mood, amb, overlay fns }
  frame(v, dt) {
    this.t += dt;
    const g = this.b, W = this.buf.width, H = this.buf.height, sc = v.scene, map = sc.map, fx = v.fx;
    const [ox, oy] = fx.offset(this.t);
    const camX = v.cam.x + ox, camY = v.cam.y + oy;
    const ix = Math.floor(camX), iy = Math.floor(camY), fxr = camX - ix, fyr = camY - iy;
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.imageSmoothingEnabled = false;
    const skyKind = v.mood.sky ?? map.sky;
    if (skyKind) this.drawSky(g, skyKind, camX, camY); else { g.fillStyle = map.indoor ? '#0e080c' : '#0b0a14'; g.fillRect(0, 0, W, H); }
    if (v.behind) { g.save(); g.translate(-ix, -iy); v.behind(g); g.restore(); }

    // ground
    const sx = Math.max(0, ix), sy = Math.max(0, iy), sw = Math.min(sc.W, ix + W) - sx, sh = Math.min(sc.H, iy + H) - sy;
    if (sw > 0 && sh > 0) g.drawImage(sc.ground, sx, sy, sw, sh, sx - ix, sy - iy, sw, sh);
    g.save(); g.translate(-ix, -iy);

    // water glints
    const wt = sc.water, th = sc.th;
    if (wt.length) {
      g.fillStyle = th.water[4];
      for (let i = 0; i < wt.length; i += 2) {
        const x = wt[i], y = wt[i + 1];
        if (x < ix - 8 || y < iy || x > ix + W || y > iy + H) continue;
        const ph = Math.sin(this.t * 1.7 + i * 12.9898), len = Math.round(2 + ph * 2.5);
        if (ph < -0.3) continue;
        g.globalAlpha = (ph + 0.3) * 0.55;
        g.fillRect(x + Math.round(Math.sin(this.t * 0.6 + i) * 3), y, len + 1, 1);
      }
      g.globalAlpha = 1;
    }
    for (const d of fx.decals) { g.globalAlpha = 0.28 * Math.min(1, (20 - d.t) / 5); g.fillStyle = '#120a10'; g.beginPath(); g.ellipse(d.x, d.y, d.r, d.r * 0.45, 0, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    v.under?.(g);
    fx.drawLayer(g, true);

    // shadows then y-sorted bodies
    const vis = v.actors.filter(a => a.x > ix - 120 && a.x < ix + W + 120 && a.y > iy - 20 && a.y < iy + H + 180 && !a.hidden);
    g.fillStyle = '#0a0618';
    for (const a of vis) { if (a.noShadow) continue; const r = (a.shadow ?? 7) * (a.z ? Math.max(0.5, 1 - a.z / 80) : 1); g.globalAlpha = 0.32 * (a.alpha ?? 1); g.beginPath(); g.ellipse(Math.round(a.x), Math.round(a.y), r, Math.max(1.5, r * 0.38), 0, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    vis.sort((a, b) => a.y - b.y);
    const props = sc.props; let pi = 0;
    const hero = v.focus;
    const drawProp = p => {
      const a = p.a, x = p.x - a.ax, y = p.y - a.ay;
      if (x > ix + W || x + a.p.w < ix || y > iy + H || y + a.p.h < iy) return;
      let alpha = 1;
      if (hero && a.p.h > 44 && p.y > hero.y + 4 && hero.x > x + 6 && hero.x < x + a.p.w - 6 && hero.y - 14 > y + 8 && hero.y - 10 < p.y - 12 && !p.s.ghost) {
        if (a.p.get(Math.round(hero.x - x), Math.round(hero.y - 16 - y))) alpha = 0.55;
      }
      const A = v.arena;
      if (A && a.p.h > 30 && p.y > A.y0 + 10 && p.y - a.p.h < A.y1 && x < A.x1 && x + a.p.w > A.x0) alpha = 0.18;
      p.al = (p.al ?? 1) + (alpha - (p.al ?? 1)) * Math.min(1, dt * 10);
      g.globalAlpha = p.al;
      if (p.s.k === 'tuft' || p.s.k === 'reeds') { const sway = Math.round(Math.sin(this.t * 2 + p.x * 0.1) * 0.8 + (hero && Math.abs(hero.x - p.x) < 8 && Math.abs(hero.y - p.y) < 6 ? (hero.x < p.x ? 1 : -1) : 0)); const hh = a.p.h >> 1; g.drawImage(a.c, 0, 0, a.p.w, hh, x + sway, y, a.p.w, hh); g.drawImage(a.c, 0, hh, a.p.w, a.p.h - hh, x, y + hh, a.p.w, a.p.h - hh); }
      else if (p.s.k === 'ship') g.drawImage(a.c, x, y + Math.round(Math.sin(this.t * 1.2) * 2));
      else g.drawImage(a.c, x, y);
      g.globalAlpha = 1;
    };
    for (const a of vis) {
      while (pi < props.length && props[pi].y <= a.y) drawProp(props[pi++]);
      this.drawActor(g, a);
    }
    while (pi < props.length) { const p = props[pi++]; if (p.y - p.a.ay < iy + H) drawProp(p); }

    // bunting
    if (map.bunting) for (const [x0, y0, x1, y1] of map.bunting) this.bunting(g, x0 * 16, y0 * 16 - 34, x1 * 16, y1 * 16 - 34);

    // ambient emitters
    if (dt > 0) for (const e of sc.emitters) {
      if (e.x < ix - 40 || e.x > ix + W + 40 || e.y < iy - 60 || e.y > iy + H + 60) continue;
      if (e.k === 'smoke' && R() < dt * 5) fx.p({ x: e.x, y: e.y, vx: 6 + R() * 4, vy: -12 - R() * 6, life: 3.5, s: 2, s1: 7, c: '#c8c8d8', add: false, k: 'smoke', a: 0.22, soft: true, wob: R() * 6 });
      if (e.k === 'fire' && R() < dt * 40) { fx.p({ x: e.x + (R() - 0.5) * 8, y: e.y, vx: (R() - 0.5) * 8, vy: -25 - R() * 25, life: 0.3 + R() * 0.35, s: 3.5, s1: 0.5, c: ['#ff6020', '#ff9030', '#ffc040'][(R() * 3) | 0] }); if (R() < 0.08) fx.p({ x: e.x, y: e.y - 6, vx: (R() - 0.5) * 20, vy: -50, life: 1.2, s: 1, s1: 1, c: '#ffb050', wob: 3 }); }
    }
    v.mid?.(g);
    fx.drawParts(g);
    fx.drawLayer(g, false);
    g.restore();

    // ---- lighting
    const amb = v.amb ?? map.amb ?? [1, 1, 1];
    const lit = feel.lighting && (amb[0] < 0.97 || amb[1] < 0.97 || amb[2] < 0.97);
    const lights = [];
    if (feel.lighting) {
      for (const l of sc.lights) if (l.x > ix - l.r && l.x < ix + W + l.r && l.y > iy - l.r && l.y < iy + H + l.r) lights.push(l);
      if (v.lights) for (const l of v.lights) lights.push(l);
      for (const l of fx.lights) lights.push({ x: l.x, y: l.y, c: l.c, r: l.r, a: l.a * (1 - l.t / l.life) });
    }
    const fl = l => (l.fl ? 1 + (Math.sin(this.t * 11 + l.x) * 0.5 + Math.sin(this.t * 23 + l.y) * 0.5) * 0.08 * l.fl * 2 : 1);
    if (lit) {
      const L = this.l;
      L.globalCompositeOperation = 'source-over'; L.globalAlpha = 1;
      L.fillStyle = `rgb(${amb[0] * 255 | 0},${amb[1] * 255 | 0},${amb[2] * 255 | 0})`; L.fillRect(0, 0, this.lm.width, this.lm.height);
      L.globalCompositeOperation = 'lighter';
      for (const l of lights) { const r = l.r * fl(l) * 0.5 * 1.25; L.globalAlpha = Math.min(1, (l.a ?? 1) * 0.8); L.drawImage(glowSprite(l.c), (l.x - ix) / 2 - r, (l.y - iy) / 2 - r, r * 2, r * 2); }
      g.globalCompositeOperation = 'multiply'; g.imageSmoothingEnabled = true; g.drawImage(this.lm, 0, 0, this.lm.width * 2, this.lm.height * 2); g.imageSmoothingEnabled = false;
    }
    if (feel.lighting) {
      g.globalCompositeOperation = 'lighter';
      for (const l of lights) { const r = l.r * fl(l) * 0.6; g.globalAlpha = (lit ? 0.22 : 0.14) * Math.min(1, l.a ?? 1) * (l.bloom ?? 1); g.drawImage(glowSprite(l.c), l.x - ix - r, l.y - iy - r, r * 2, r * 2); }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }

    // ---- atmosphere
    if (this.quality && feel.lighting) {
      if ((v.mood.rays ?? map.rays) && !v.noRays) this.rays(g, camX);
      if (map.clouds) this.clouds(g, camX, camY);
      if (map.fog) this.fog(g, camX, camY, map.fog);
    }
    const wk = v.mood.weather ?? map.weather;
    if (wk) { this.stepWeather(wk, dt, v.cam); this.drawWeather(g, wk); }
    if (v.tint) { g.globalAlpha = v.tint[1]; g.fillStyle = v.tint[0]; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }

    // unlit overlay (markers, bars, numbers)
    g.save(); g.translate(-ix, -iy);
    v.over?.(g);
    this.drawNums(g, fx);
    g.restore();

    // ---- present
    const o = this.g, k = this.k;
    o.imageSmoothingEnabled = false;
    o.globalCompositeOperation = 'source-over'; o.globalAlpha = 1;
    o.drawImage(this.buf, 0, 0, W, H, -Math.round(fxr * k), -Math.round(fyr * k), W * k, H * k);
    this.post(v, fx);
  }
  post(v, fx) {
    const o = this.g, cw = this.cv.width, ch = this.cv.height;
    if (this.quality && !v.noVig) {
      if (!this.vig) { const c = mk(256, 256), q = c.getContext('2d'), gr = q.createRadialGradient(128, 128, 90, 128, 128, 185); gr.addColorStop(0, 'rgba(8,4,20,0)'); gr.addColorStop(0.5, 'rgba(8,4,20,0.08)'); gr.addColorStop(1, 'rgba(8,4,20,0.5)'); q.fillStyle = gr; q.fillRect(0, 0, 256, 256); this.vig = c; }
      o.imageSmoothingEnabled = true; o.drawImage(this.vig, 0, 0, cw, ch); o.imageSmoothingEnabled = false;
    }
    if (fx.flashA > 0.01) { o.globalAlpha = fx.flashA; o.fillStyle = fx.flashC; o.fillRect(0, 0, cw, ch); o.globalAlpha = 1; }
    v.screen?.(o, this.k);
  }
  drawActor(g, a) {
    if (a.draw) { a.draw(g, this); return; }
    const s = a.spr; if (!s) return;
    const x = Math.round(a.x + (a.ox ?? 0)), y = Math.round(a.y + (a.oy ?? 0) - (a.z ?? 0));
    g.globalAlpha = a.alpha ?? 1;
    if (a.aura) { g.globalCompositeOperation = 'lighter'; const r = Math.max(s.w, s.h) * 0.75 * (a.sx ?? 1); g.globalAlpha = 0.35 + Math.sin(this.t * 6) * 0.12; g.drawImage(glowSprite(a.aura), x - r, y - s.h / 2 - r, r * 2, r * 2); g.globalCompositeOperation = 'source-over'; g.globalAlpha = a.alpha ?? 1; }
    if (a.rot || a.sx || a.sy) {
      g.save(); g.translate(x, y - (a.rot ? s.h / 2 : 0)); if (a.rot) g.rotate(a.rot); g.scale(a.sx ?? 1, a.sy ?? 1);
      const dy = a.rot ? s.h / 2 : 0;
      g.drawImage(s.c, -s.ax, -s.ay + dy);
      if (a.flash > 0) { g.globalAlpha = a.flash; g.drawImage(silhouette(s, a.flashC ?? '#ffffff'), -s.ax, -s.ay + dy); }
      g.restore();
    } else if (a.dissolve > 0) {
      // classic sliced dissolve
      const n = s.h, d = a.dissolve;
      for (let j = 0; j < n; j += 1) { const q = ((j * 7919) % 31) / 31; if (q < d) continue; g.drawImage(s.c, 0, j, s.w, 1, x - s.ax + Math.round((d - q + 0.3) * 10 * (j % 2 ? 1 : -1) * (d > q - 0.3 ? 1 : 0)), y - s.ay + j, s.w, 1); }
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5 * (1 - d); g.drawImage(silhouette(s, a.flashC ?? '#c080ff'), x - s.ax, y - s.ay); g.globalCompositeOperation = 'source-over';
    } else {
      if (a.outline) { const sil = silhouette(s, a.outline); g.globalAlpha = (a.alpha ?? 1) * (0.55 + Math.sin(this.t * 8) * 0.3); for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.drawImage(sil, x - s.ax + i, y - s.ay + j); g.globalAlpha = a.alpha ?? 1; }
      g.drawImage(s.c, x - s.ax, y - s.ay);
      if (a.tintA > 0) { g.globalAlpha = a.tintA; g.globalCompositeOperation = 'lighter'; g.drawImage(silhouette(s, a.tintC), x - s.ax, y - s.ay); g.globalCompositeOperation = 'source-over'; }
      if (a.flash > 0 && this.flashOn !== false) { g.globalAlpha = Math.min(1, a.flash); g.drawImage(silhouette(s, a.flashC ?? '#ffffff'), x - s.ax, y - s.ay); }
    }
    g.globalAlpha = 1;
  }
  drawNums(g, fx) {
    for (const n of fx.nums) {
      if (n.t < 0) continue;
      const c = textCanvas(n.text, n.color), u = n.t / n.life;
      let y;
      if (n.float) y = n.y - u * 14;
      else { const b = n.t < 0.25 ? Math.sin(n.t / 0.25 * Math.PI) * 10 : n.t < 0.4 ? Math.sin((n.t - 0.25) / 0.15 * Math.PI) * 3 : 0; y = n.y - b - 6; }
      g.globalAlpha = u > 0.75 ? (1 - u) * 4 : 1;
      const s = n.big ? (n.t < 0.08 ? 3 : 2) : 1;
      if (s > 1 && n.text.length > 5) { g.drawImage(c, Math.round(n.x - c.width / 2), Math.round(y - 6)); }
      else g.drawImage(c, Math.round(n.x - c.width * s / 2), Math.round(y - c.height * s / 2), c.width * s, c.height * s);
    }
    g.globalAlpha = 1;
  }
  bunting(g, x0, y0, x1, y1) {
    const n = Math.floor(Math.hypot(x1 - x0, y1 - y0) / 9), cols = ['#e84a5a', '#f0c040', '#4ab0e0', '#70d080', '#f08ad0'];
    g.strokeStyle = 'rgba(40,20,30,0.7)'; g.lineWidth = 1; g.beginPath();
    const at = t => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 12];
    for (let i = 0; i <= n; i++) { const [x, y] = at(i / n); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    for (let i = 1; i < n; i++) { const [x, y] = at(i / n), sw = Math.sin(this.t * 3 + i) * 1; g.fillStyle = cols[i % 5]; g.beginPath(); g.moveTo(x - 3, y); g.lineTo(x + 3, y); g.lineTo(x + sw, y + 6); g.fill(); }
  }
  rays(g, cx) {
    if (!this.rayC) { const c = mk(64, 256), q = c.getContext('2d'), gr = q.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,240,200,0.5)'); gr.addColorStop(1, 'rgba(255,240,200,0)'); q.fillStyle = gr; for (let i = 0; i < 64; i++) { q.globalAlpha = Math.sin(i / 64 * Math.PI) ** 2; q.fillRect(i, 0, 1, 256); } this.rayC = c; }
    g.save(); g.globalCompositeOperation = 'lighter';
    const span = this.vw + 300;
    for (let i = 0; i < 5; i++) { const x = ((((i * 157 - cx * 0.6) % span) + span) % span) - 100; g.globalAlpha = 0.16 + 0.1 * Math.sin(this.t * 0.4 + i * 2); g.setTransform(1, 0, -0.45, 1, x + 80, -10); g.drawImage(this.rayC, 0, 0, 30 + (i % 3) * 26, this.vh * 1.1); }
    g.restore();
  }
  noiseTex(key, col, lo, hi) {
    if (this[key]) return this[key];
    const S = 128, p = new Pix(S, S), c = C(col) & 0xffffff;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      // tileable by blending four shifted samples
      const f = (a, b) => fbm(a / 32, b / 32, 4, 3), u = x / S, v = y / S;
      const n = f(x, y) * (1 - u) * (1 - v) + f(x - S, y) * u * (1 - v) + f(x, y - S) * (1 - u) * v + f(x - S, y - S) * u * v;
      const a = clamp((n - lo) / (hi - lo));
      p.d[y * S + x] = (c | (Math.round(a * 255) << 24)) >>> 0;
    }
    return (this[key] = p.canvas());
  }
  clouds(g, cx, cy) {
    const t = this.noiseTex('cloudT', '#0a1030', 0.5, 0.68), S = 512;
    g.globalAlpha = 0.2; g.imageSmoothingEnabled = true;
    const ox = -((((cx + this.t * 8) % S) + S) % S), oy = -(((cy % S) + S) % S);
    for (let x = ox; x < this.vw; x += S) for (let y = oy; y < this.vh; y += S) g.drawImage(t, x, y, S, S);
    g.globalAlpha = 1; g.imageSmoothingEnabled = false;
  }
  fog(g, cx, cy, col) {
    const t = this.noiseTex('fogT' + col, col, 0.35, 0.75), S = 400;
    g.globalAlpha = 0.22; g.imageSmoothingEnabled = true;
    const ox = -(((((cx * 1.2) + this.t * 14) % S) + S) % S), oy = -((((cy * 1.2) % S) + S) % S);
    for (let x = ox; x < this.vw; x += S) for (let y = oy; y < this.vh; y += S) g.drawImage(t, x, y, S, S);
    g.globalAlpha = 1; g.imageSmoothingEnabled = false;
  }
}
