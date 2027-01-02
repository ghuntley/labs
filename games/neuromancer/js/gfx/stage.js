// Scripted effects: the `! fx` directions in the story.
import * as THREE from './three.js';
import { instance, geometry } from './models.js';
import { holoMat, shaft, sprite } from './fx.js';
import { canvasTex } from './assets.js';
import { starsU } from './sky.js';
import { person, dropPerson, headPos, lightPerson } from './people.js';
import { damp, rng, sat } from '../../core/util.js';
import { CAST } from '../../core/cast.js';

// Render a character's face to a canvas, for video calls and the portrait in stars.
// `mouths` asks for one canvas per jaw opening.
export async function portrait(R, id, size = 256, bg = '#0a1420', mouths = null) {
  const f = await person(id); if (!f) return null;
  const sc = new THREE.Scene(); sc.background = new THREE.Color(bg);
  f.update(0.016, { x: 0, y: 0, z: 0, yaw: 0.25 }); sc.add(f.root); f.root.updateMatrixWorld(true);
  lightPerson(f, [1, 1, 1], { sh: [0.7, 0.72, 0.78, 0, 0, 0, 0.3, 0.3, 0.35, 0, 0, 0], keys: [{ dir: [0.5, 0.5, 0.707], col: [3, 2.9, 2.8] }, { dir: [-0.696, 0.398, -0.597], col: [1.5, 1.8, 2.4] }], rim: [0.1, 0.12, 0.15] });
  const h = headPos(f), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 10); cam.position.set(h.x + 0.05, h.y + 0.08, h.z + 0.85); cam.lookAt(h.x, h.y + 0.05, h.z);
  const rt = new THREE.WebGLRenderTarget(size, size), px = new Uint8Array(size * size * 4), prev = R.r.getRenderTarget();
  const lut = Uint8Array.from({ length: 256 }, (_, v) => Math.min(255, 255 * Math.pow(v / 255, 1 / 2.2)));
  const out = (mouths || [0]).map(o => {
    f.portrait(o);
    R.r.setRenderTarget(rt); R.r.clear(); R.r.render(sc, cam); R.r.readRenderTargetPixels(rt, 0, 0, size, size, px); R.r.setRenderTarget(prev);
    const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), im = x.createImageData(size, size);
    for (let j = 0; j < size; j++) for (let i = 0; i < size * 4; i++) im.data[j * size * 4 + i] = i % 4 === 3 ? 255 : lut[px[(size - 1 - j) * size * 4 + i]];
    x.putImageData(im, 0, 0); return c;
  });
  rt.dispose(); dropPerson(f);
  return mouths ? out : out[0];
}

// Voices that come out of the deck.
export const DECK_VOICES = { dixie: ['FLATLINE', 'PAULEY / ROM'], hosaka: ['HOSAKA', ''], tv: ['', ''], rambali: ['', 'MODERNS / PRECIS'] };

export class Stage {
  constructor(view) { this.v = view; this.reset(); }
  reset() {
    for (const o of this.objs || []) {
      o.removeFromParent();
      o.traverse(c => { if (c.userData.kind) return; for (const m of [c.material].flat()) if (m) { if (m.map?.isCanvasTexture) m.map.dispose(); m.dispose(); } if (c.geometry && !c.isSprite) c.geometry.dispose(); });
    }
    for (const t of this.texs || []) t.dispose();
    this.texs = [];
    for (const f of this.figs || []) dropPerson(f);
    this.objs = []; this.figs = []; this.ticks = []; this.gen = (this.gen || 0) + 1;
    this.s = { dark: 0, dim: 0, fade: 0, white: 0, alarm: 0, rush: 0, night: 0, desat: 0, freeze: 0, stars: 0, duel: false, cabaret: 0, glyphs: 0, slow: 0, look: null };
    this.cur = { dark: 0, dim: 0, fade: 0, white: 0, rush: 0, night: 0, desat: 0, stars: 0 };
    this.screen = null; this.wave = null; this.chair = null; this.spot = null; this.drone = null; this.cab = null; this.jarre = null;
    starsU.value = 0;
  }
  prop(name, old = name, o) { return this.K?.prop?.(name) || instance(old, o); }
  add(o, x = 0, y = 0, z = 0) { o.position.set(x, y, z); (this.v.K?.group || this.v.R.scene).add(o); this.objs.push(o); return o; }
  during(sec, f, end) { let t = 0; const k = dt => { t += dt; f(Math.min(1, t / sec), t, dt); if (t >= sec) { this.ticks.splice(this.ticks.indexOf(k), 1); end?.(); } }; this.ticks.push(k); }
  get K() { return this.v.K; }

  // How far the current speaker's mouth is open.
  voice() {
    const g = this.v.g; if (!g || g.mode !== 'say' || !g.line) return 0;
    if (!(g.speaking ?? g.lineT < 4)) return 0;
    if (g.mouth) return g.mouth.open;
    const t = this.v.t; return sat(0.45 + 0.5 * Math.sin(t * 13) * Math.sin(t * 5.3 + 1) + 0.2 * Math.sin(t * 21));
  }
  async showScreen(id) {
    if (this.screen) { this.screen.removeFromParent(); this.screen = null; }
    this.call = id === 'off' ? null : id;
    if (id === 'off' || !id) return;
    const gen = this.gen, faces = await portrait(this.v.R, id, 256, '#102030', [0, 0.35, 0.7, 1]); if (!faces || gen !== this.gen || this.call !== id) return;
    const frames = faces.map(face => canvasTex(384, 256, (x, w, h) => {
      x.fillStyle = '#061018'; x.fillRect(0, 0, w, h); x.drawImage(face, 64, 0, 256, 256);
      x.globalCompositeOperation = 'multiply'; x.fillStyle = '#a0d8ff'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-over';
      x.fillStyle = 'rgba(0,0,0,0.3)'; for (let y = 0; y < h; y += 4) x.fillRect(0, y, w, 1.5);
      x.strokeStyle = '#60c0ff'; x.lineWidth = 3; x.strokeRect(6, 6, w - 12, h - 12);
    }));
    this.texs.push(...frames);
    const sp = this.K.spots.screen || this.ahead(2.2, 1.7, 1.2, 0.8);
    const [x, y, z, ry, w, h] = sp;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: frames[0], color: new THREE.Color(1.6, 1.6, 1.6), side: THREE.DoubleSide }));
    m.rotation.y = ry; this.screen = this.add(m, x, y, z); this.v.kick('glitch', 0.6);
    let open = 0;
    this.ticks.push(dt => {
      if (this.screen !== m) return;
      m.material.color.setScalar(1.5 + Math.sin(this.v.t * 30) * 0.08);
      const g = this.v.g, who = g?.line?.who, o = who && (who === id || who === 'matrix') ? this.voice() : 0;
      open = damp(open, o, 25, dt); m.material.map = frames[Math.min(3, Math.round(open * 3.2))];
    });
  }
  // A voice print on the deck's monitor while a construct or the deck itself speaks.
  voicePrint(who, dt) {
    const sp = this.K?.spots.screen;
    if (!who || !sp || this.screen) { if (this.wave) this.wave.visible = false; return null; }
    if (!this.wave) {
      const tex = canvasTex(384, 256, () => {}), [x, y, z, ry, w, h] = sp;
      this.wave = this.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.5, 1.5, 1.5), side: THREE.DoubleSide })), x, y, z);
      this.wave.rotation.y = ry; this.wave.userData = { bars: new Float32Array(32), t: 0, open: 0 };
    }
    const m = this.wave, u = m.userData; m.visible = true;
    u.open = damp(u.open, this.voice(), 20, dt); u.t -= dt;
    if (u.t > 0 && u.who === who) return m;
    u.t = 1 / 30; u.who = who;
    const tex = m.material.map, c = tex.image.getContext('2d'), W = 384, H = 256, col = CAST[who]?.color || '#60e0ff', t = this.v.t, [name, sub] = DECK_VOICES[who];
    c.globalAlpha = 1; c.fillStyle = '#05080c'; c.fillRect(0, 0, W, H);
    c.fillStyle = col; c.globalAlpha = 0.08; for (let i = 0; i < W; i += 32) c.fillRect(i, 0, 1, H); for (let i = 0; i < H; i += 32) c.fillRect(0, i, W, 1);
    c.globalAlpha = 0.9; c.font = '700 26px Saira, monospace'; c.fillText(name, 22, 44); c.globalAlpha = 0.55; c.font = '500 16px Saira, monospace'; c.fillText(sub, 22, 66);
    c.globalAlpha = 0.95;
    for (let i = 0; i < 32; i++) {
      const k = 1 - Math.abs(i - 15.5) / 18, n = 0.5 + 0.5 * Math.sin(t * 17 + i * 1.7) * Math.sin(t * 9.1 + i * 0.6);
      u.bars[i] = Math.max(u.bars[i] * 0.82, u.open * (0.25 + n) * (0.3 + k));
      const bh = 3 + Math.min(1, u.bars[i]) * 120; c.fillRect(32 + i * 10, 140 - bh / 2, 6, bh);
    }
    c.globalAlpha = 0.5; c.fillRect(22, 222, W - 44, 2); c.globalAlpha = 1; c.fillRect(22 + ((t * 90) % (W - 84)), 220, 40, 6);
    c.fillStyle = '#000'; c.globalAlpha = 0.25; for (let y = 0; y < H; y += 4) c.fillRect(0, y, W, 1.5);
    c.globalAlpha = 1; c.strokeStyle = col; c.lineWidth = 3; c.strokeRect(6, 6, W - 12, H - 12);
    tex.needsUpdate = true; return m;
  }
  ahead(d, y, w, h) { const p = this.v.g.p; return [p.x + Math.sin(p.yaw) * d, y, p.z + Math.cos(p.yaw) * d, p.yaw + Math.PI, w, h]; }

  run(name, val) {
    const v = this.v, K = this.K, fx = v.fx, C = v.cues, g = v.g, p = g?.p, s = this.s, on = val !== 0 && val !== 'off';
    if (!K && !['emp', 'figures', 'flash'].includes(name)) return;
    const at = (id) => { const a = g.actor(id); return a ? [a.x, 1.4, a.z] : [p.x, 1.4, p.z]; };
    switch (name) {
      case 'flash': v.flash([1, 0.8, 0.6], 0.8); break;
      case 'whiteout': s.white = 1; v.flash([1, 1, 1], 1); break;
      case 'void': s.fade = 1; v.kick('glitch', 1); break;
      case 'fadeout': s.fade = 1; break;
      case 'fadein': s.fade = 0; break;
      case 'dark': s.dark = 1; this.setSpot(false); break;
      case 'light': s.dark = 0; break;
      case 'dim': s.dim = 1; break;
      case 'day': s.day = 1; { const [x, y, z] = K.spots.day || [0, 2, 0]; v.R.extra = [{ x, y, z, c: [0.7, 0.8, 1], i: 3, r: 8, real: 14 }]; K.W.show('day', true); } break;
      case 'alarm': s.alarm = 1; break;
      case 'rush': s.rush = on ? 1 : 0; break;
      case 'amps': s.night = 1; v.kick('glitch', 0.5); break;
      case 'hurt': v.kick('hurt', 1); v.trauma(0.6); break;
      case 'jolt': v.trauma(1); v.flash([1, 0.6, 0.3], 0.4); break;
      case 'slowmo': s.slow = 2.5; break;
      case 'freeze': s.freeze = 3; s.desat = 0.8; v.kick('glitch', 1); this.during(3, () => {}, () => { s.desat = 0; }); break;
      case 'emp': v.flash([0.6, 0.8, 1], 1); v.kick('glitch', 1.5); s.dark = 0.7; this.during(2.5, () => {}, () => { s.dark = 0; }); break;
      case 'fold': v.kick('warp', 3); v.kick('glitch', 0.8); s.fold = 1; break;
      case 'screen': this.showScreen(val); break;
      case 'duel': s.duel = true; break;
      case 'duelend': s.duel = false; s.duelEnd = v.t; C.bits(0, 5, 0, '#ff4060', { n: 120, sp: 10, life: 1.4, s: 0.4, box: [3, 3, 3] }); C.sparks(0, 5, 0, '#ff2020', { n: 50, sp: 14, life: 1.2, s: 0.06, floor: 0 }); C.ripple(0, 0.9, 0, '#ff4060', 9, 0.9); C.lamp(0, 5, 0, '#ff2020', 80, 0.8, 20); v.flash([1, 0.1, 0.1], 0.4); break;
      case 'laser': { const a = g.actor('riviera') || { x: p.x + 8, z: p.z - 6 }; for (let i = 0; i < 3; i++) { C.beam(a.x, 1.5, a.z, p.x + (i - 1) * 0.6, 1.3 + i * 0.2, p.z, '#ff1010', 0.015, 0.8 + i * 0.3, 8); C.sparks(p.x + (i - 1) * 0.6, 1.3 + i * 0.2, p.z, '#ff6030', { n: 8, sp: 3, floor: 0 }); } C.lamp(a.x, 1.5, a.z, '#ff1010', 15, 0.8); v.kick('hurt', 0.4); break; }
      case 'vanish': { const [x, y, z] = at('yonderboy'); C.bits(x, y - 0.5, z, '#c080ff', { n: 90, sp: 1.5, d: [0, 1, 0], life: 1.2, s: 0.07 }); C.glow(x, y - 0.4, z, '#c080ff', 1.2, 0.3, 2); C.ripple(x, 0, z, '#c080ff', 2, 0.6); C.lamp(x, y, z, '#c080ff', 12, 0.5); v.kick('glitch', 0.4); break; }
      case 'burst': { const [x, , z] = K.spots.spot || at('riviera'); C.bits(x, 1.2, z, '#ff5080', { n: 140, sp: 6, life: 1.2, s: 0.12, box: [0.4, 0.8, 0.4] }); C.sparks(x, 1.2, z, '#ff80a0', { n: 40, sp: 9, life: 0.8, s: 0.02, g: -3 }); C.glow(x, 1.2, z, '#ff5080', 3, 0.4, 3); C.ripple(x, 0, z, '#ff5080', 6, 0.8); C.lamp(x, 1.5, z, '#ff5080', 50, 0.8, 12); v.trauma(0.5); v.kick('warp', 1.5); break; }
      case 'shatter': { const sc = K.spots.screen && K.id === 'suite' ? K.spots.screen : [p.x, 1.5, p.z]; if (K.id === 'suite' && sc.length > 3) { const d = [Math.sin(sc[3]), 0.3, Math.cos(sc[3])], w = (sc[4] || 1.5) / 2, h = (sc[5] || 1) / 2; C.shards(sc[0] + d[0] * 0.05, sc[1], sc[2] + d[2] * 0.05, '#c0e0ff', { n: 70, sp: 3, d, box: [Math.abs(d[2]) * w, h, Math.abs(d[0]) * w], s: 0.05 }); C.sparks(sc[0], sc[1], sc[2], '#a0d0ff', { n: 25, sp: 5, d, floor: 0, life: 0.6 }); C.glow(sc[0] + d[0] * 0.2, sc[1], sc[2] + d[2] * 0.2, '#c0e0ff', 1.2, 0.2, 3); C.lamp(sc[0] + d[0], sc[1], sc[2] + d[2], '#a0c0ff', 20, 0.4); } else { C.shards(sc[0], sc[1], sc[2], '#c0e0ff', { n: 40, sp: 3, box: [0.2, 0.2, 0.2], s: 0.03 }); C.flare(sc[0], sc[1], sc[2], '#e0f0ff', 0.5, 0.12); } v.flash([1, 1, 1], 0.3); v.trauma(0.4); if (K.id !== 'suite') v.kick('hurt', 0.8); else { const st = this.prop('shuriken'); st.scale.setScalar(2); st.rotation.y = sc[3]; this.add(st, sc[0] + 0.02, sc[1], sc[2]); } break; }
      case 'spot': s.dark = 0; this.setSpot(true); break;
      case 'kickcrab': { const c = K.spots.crab; if (c) this.during(1.6, (k) => { c.rotation.z = Math.sin(Math.min(1, k * 1.2) * Math.PI) * 3; c.position.y = Math.sin(Math.min(1, k * 2) * Math.PI) * 0.5; }, () => { c.rotation.z = 0; c.position.y = 0; }); break; }
      case 'headshow': { const [x, y, z] = K.spots.head || [0, 0.8, -6]; const h = this.add(this.prop('head', 'head', { wear: 0.2 }), x, y, z); h.scale.setScalar(1.3); h.userData.mat.userData.u.uLoc.value.set(1, 1, 1); this.ticks.push(dt => { h.rotation.y += dt * 0.5; }); C.sparks(x, y + 0.3, z, '#ffe0a0', { n: 30, sp: 1.5, g: 0.3, life: 1.2, s: 0.01, e: 3 }); C.glow(x, y + 0.3, z, '#ffe0a0', 0.8, 0.6, 1.5); break; }
      case 'phones': { const L = K.spots.phones || []; this.during(6, (k, t) => { const i = Math.floor(t / 0.6); if (L[i]) { fx.glow(L[i][0], L[i][1], L[i][2], 0.5 + Math.sin(t * 40) * 0.1, '#ffe0a0', 1, 3); if (i !== this.ph) { this.ph = i; v.onCue?.('ring1'); } } }); break; }
      case 'trout': {
        const [x, y, z] = at('riviera'), f = this.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), holoMat('#80e0ff', 2)), x, y + 0.2, z); f.scale.set(0.5, 0.7, 2);
        this.during(5, (k, t) => { f.position.set(x + Math.sin(t * 1.5) * 1.2 * k * 2, y + 0.2 + k, z + k * 3); f.rotation.y = Math.cos(t * 1.5) * 0.8; if (Math.random() < 0.3) fx.burst(f.position.x, f.position.y, f.position.z, '#a0e0ff', { n: 1, sp: 0.3, s: 0.04, g: 0.8, life: 1 }); }, () => f.removeFromParent()); break;
      }
      case 'holo': {
        const [x, y, z] = K.spots.holo || [0, 2, 0], grp = new THREE.Group(), mat = holoMat('#40c0ff', 1.2, { freq: 120 });
        for (const gm of geometry('freeside')) grp.add(new THREE.Mesh(gm.g, mat));
        grp.add(new THREE.Mesh(new THREE.CylinderGeometry(26, 26, 160, 16, 6, true).rotateX(Math.PI / 2), holoMat('#ffc040', 0.5, { wire: true })));
        grp.scale.setScalar(0.009); this.add(grp, x, y - 0.3, z); this.ticks.push(dt => { grp.rotation.y += dt * 0.3; grp.rotation.z += dt * 0.2; }); break;
      }
      case 'cabaret': {
        // kept abstract: moonlight, an empty iron bed, drifting motes
        if (this.cab) { this.cab.removeFromParent(); this.cab = null; }
        s.cabaret = on ? 1 : 0; if (!on) { s.dim = 0; break; }
        const [x, y, z] = K.spots.stage || [0, 0, 0], grp = this.cab = this.add(new THREE.Group(), x, y, z), mat = holoMat('#8090ff', 1.2, { freq: 90 });
        const bar = (w, h, d, px, py, pz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(px, py, pz); grp.add(m); };
        bar(1.2, 0.08, 2, -2, 0.5, 0); bar(1.2, 1, 0.05, -2, 0.5, -1); bar(1.2, 0.7, 0.05, -2, 0.35, 1); bar(5, 3, 0.02, 0, 1.5, -1.3);
        const bulb = sprite('#c0c8ff', 0.8, 2); bulb.position.set(0, 3, 0); grp.add(bulb);
        const form = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 2), holoMat('#ff4080', 1, { wire: true })); form.position.set(1.8, 1.3, 0); form.scale.set(0.6, 1.6, 0.6); grp.add(form);
        this.ticks.push((dt) => { form.rotation.y += dt; if (this.cab === grp && Math.random() < 0.2) fx.burst(x + 1.8, y + 1.3, z, '#ff4080', { n: 1, sp: 0.6, s: 0.04, g: 0.3, life: 1.5 }); });
        break;
      }
      case 'jarre': {
        if (this.jarre) { this.jarre.removeFromParent(); this.jarre = null; }
        v.kick('glitch', 1); if (!on) break;
        const [x, y, z, ry, w, h] = K.spots.window || this.ahead(3, 1.6, 4, 2);
        const tex = canvasTex(512, 160, (c, W, H) => { c.fillStyle = '#080406'; c.fillRect(0, 0, W, H); c.shadowColor = '#f00'; c.shadowBlur = 8; for (let i = 0; i < 16; i++) { const k = 0.82 ** i; c.strokeStyle = `rgba(255,30,30,${1 - i / 17})`; c.lineWidth = 4 * k + 1; c.strokeRect(W / 2 - W / 2 * k + 4, H / 2 - H / 2 * k + 4, W * k - 8, H * k - 8); } });
        this.jarre = this.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(2, 2, 2) })), x, y, z - 0.6); this.jarre.rotation.y = ry; break;
      }
      case 'stars': {
        s.stars = 1; s.look = 1;
        this.during(9, () => {}, () => { s.look = null; });
        break;
      }
      case 'strike': case 'crash': {
        const gl = this.add(this.prop('glider'), 0, 30, -24); gl.scale.setScalar(1.3); const tx = p.x + (name === 'crash' ? 2 : -1), tz = p.z - 2;
        this.during(name === 'crash' ? 0.9 : 0.6, k => { gl.position.set(tx + (1 - k) * 20, (1 - k) * 25 + 1, tz - (1 - k) * 15); gl.rotation.set(0.8, 2.2, 0.3); }, () => {
          v.trauma(0.8); C.sparks(tx, 1, tz, '#ffb040', { n: 50, sp: 9, life: 0.9, s: 0.025, floor: 0 }); C.shards(tx, 1, tz, '#a0a0a0', { n: 20, sp: 6, d: [0, 1, 0], s: 0.08, e: 0.6 }); C.glow(tx, 1, tz, '#ffb040', 2.5, 0.3, 3); C.lamp(tx, 1.5, tz, '#ffb040', 40, 0.5, 12); C.dust(tx, 1, tz, { n: 12, s: 0.5, s1: 2.2, sp: 3, life: 2.5, a: 0.35, tint: [0.6, 0.6, 0.6], g: 0.5 }); v.thud(tx, tz, 2);
          this.during(2, k => { gl.position.y = 1 - k * k * 60; gl.position.x = tx + k * 8; gl.rotation.z += 0.1; }, () => gl.removeFromParent());
        }); break;
      }
      case 'crabdrop': { const [x, , z] = at('roland'); const c = this.add(this.prop('crab', 'crab2'), x, 15, z); c.scale.setScalar(1.6); this.during(0.5, k => { c.position.y = 15 * (1 - k * k); }, () => { v.trauma(0.6); v.thud(x, z, 1.8); this.during(3, (k, t) => { c.rotation.y = t * 2; }); }); break; }
      case 'drone': {
        if (this.drone) break; const d = this.drone = this.add(this.prop('drone'), p.x, 0, p.z - 2); d.scale.setScalar(2.2); d.userData.mat.userData.u.uLoc.value.set(0.8, 0.8, 0.8);
        const led = sprite('#ff2020', 0.25, 2); led.position.y = 0.2; d.add(led);
        this.ticks.push(dt => { const t = g.targets()[0] || { x: p.x, z: p.z - 3 }; let dx = t.x - p.x, dz = t.z - p.z; const l = Math.hypot(dx, dz) || 1, k = Math.min(3, l); d.position.x = damp(d.position.x, p.x + dx / l * k, 3, dt); d.position.z = damp(d.position.z, p.z + dz / l * k, 3, dt); d.rotation.y = Math.atan2(dx, dz); d.position.y = Math.abs(Math.sin(v.t * 14)) * 0.03; led.visible = Math.sin(v.t * 8) > 0; });
        break;
      }
      case 'cart': { const c = this.add(this.prop('cart'), 0, 0, p.z - 30); c.userData.mat.userData.u.uLoc.value.set(0.8, 0.7, 0.6); const z1 = p.z - 3; this.during(2.5, k => { c.position.z = z1 - 30 * (1 - k) ** 2; }); break; }
      case 'bathchair': { const m = g.actor('molly'), [x, y, z, ry] = m ? [m.x, 0, m.z, m.yaw] : [p.x, 0, p.z, 0]; const c = this.chair = this.add(this.prop('bathchair'), x, y, z); c.rotation.y = ry; c.userData.mat.userData.u.uLoc.value.set(0.3, 0.6, 0.7); break; }
      case 'glyphs': s.glyphs = 1; this.glyphs(); break;
      case 'figures': this.figures(); break;
    }
  }
  setSpot(on) {
    if (this.spot) { this.spot.removeFromParent(); this.spot = null; this.v.R.extra = []; }
    if (!on) return; const [x, , z] = this.K.spots.spot || [0, 0, 0];
    this.spot = this.add(shaft('#ffffff', 1.6, 9, 0.5, 0.2), x, 9, z);
    this.v.R.extra = [{ x, y: 4, z: z + 0.5, c: [1, 1, 1], i: 10, r: 10, real: 60 }];
  }
  glyphs() {
    const r = rng(3), tex = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#60ffc0'; c.font = 'bold 16px monospace'; for (let x = 0; x < w; x += 16) { const n = r.int(3, 14), y0 = r() * h; for (let i = 0; i < n; i++) { c.globalAlpha = i / n; c.fillText(String.fromCharCode(0x30a0 + r.int(1, 80)), x, (y0 + i * 16) % h); } } }, { repeat: true });
    const out = this.K.id === 'beach', mat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.5, 1.5, 1.5), transparent: true, opacity: out ? 0.22 : 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide, fog: false });
    const m = this.add(new THREE.Mesh(out ? new THREE.CylinderGeometry(30, 30, 30, 24, 1, true) : new THREE.BoxGeometry(7.5, 2.6, 7.5), mat), 0, out ? 10 : 1.3, 0);
    if (out) tex.repeat.set(8, 1.5); else tex.repeat.set(2, 1);
    this.ticks.push(dt => { tex.offset.y += dt * 0.15; if (out && this.v.g) { m.position.x = this.v.g.p.x; m.position.z = this.v.g.p.z; } });
  }
  async figures() {
    const cv = this.v.cv; if (!cv) return; const gen = this.gen;
    const grp = cv.ledge(); if (!grp) return;
    for (const [i, id] of ['boy', 'linda2', 'case'].entries()) {
      const f = await person(id, { prop: null }); if (gen !== this.gen || this.v.cv !== cv) { dropPerson(f); return; }
      f.u.uKey.value.set(0.5, 0.5, 0.7); lightPerson(f, [3.2, 2.8, 2.8]); f.root.scale.setScalar(6); grp.add(f.root); this.figs.push(f);
      this.ticks.push(dt => f.update(dt, { x: (i - 1) * 7.5, y: 0, z: i === 2 ? 0 : 8, yaw: 0.6, pose: i === 1 ? 'cheer' : undefined }));
    }
  }

  update(dt) {
    for (const k of [...this.ticks]) k(dt);
    const s = this.s, c = this.cur;
    for (const k in c) c[k] = damp(c[k], s[k], k === 'fade' ? 2.5 : k === 'stars' ? 0.8 : 4, dt);
    if (s.freeze > 0) s.freeze -= dt; if (s.slow > 0) s.slow -= dt;
    starsU.value = c.stars;
  }
  // Jump straight to the settled state after replaying earlier effects.
  settle() { for (const k in this.cur) this.cur[k] = this.s[k]; this.s.look = null; if (this.s.duelEnd) this.s.duelEnd = this.v.t - 10; this.v.k = {}; this.v.fl = 0; this.v.fx.clear(); this.v.cues.clear(); }
  get exposure() { const c = this.cur; return (1 - c.dark * 0.8) * (1 - c.dim * 0.55) * (this.s.day ? 1.6 : 1); }
}
