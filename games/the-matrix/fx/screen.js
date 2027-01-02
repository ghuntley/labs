// Full-screen overlay drawn at the end of the scene: flashes, glitch tearing, whiteout and the jack tunnel.
import * as THREE from '../vendor/three.module.min.js';
import { PREMUL, fxFlags, shared } from './batch.js';
import { GRAB_GLSL, OUT_GLSL, COMBINE_GLSL } from './grab.js';
import { CODE_GLSL } from './code.js';
import { TUNE } from './tuning.js';

const FS = /* glsl */`
uniform vec4 uFlash; uniform vec4 uFx; uniform vec4 uFx2; uniform vec3 uTint; uniform float uT; uniform float uAspect; uniform float uExposure; uniform sampler2D uNoise;
varying vec2 vUv;
${GRAB_GLSL}
${OUT_GLSL}
${COMBINE_GLSL}
${CODE_GLSL}
void main() {
  // uFx: glitch, tunnel, tunnelDir, warp     uFx2: whiteout, vignette, speedLines, desat-green
  // Effects are laid out for a 16:9 frame. fit rescales them so the same share of any frame is
  // covered: 1 in 16:9, larger in portrait. c stays round; e follows the frame's shape.
  vec2 uv = vUv; float fit = sqrt((16.0 / 9.0) / max(uAspect, 0.2));
  vec2 c = (uv - 0.5) * vec2(uAspect, 1.0) * fit; float r = length(c);
  float e = length((uv - 0.5) * vec2(16.0 / 9.0, 1.0));
  float tall = clamp(1.0 - uAspect, 0.0, 1.0);
  float rim = mix(r, e, 0.35 + 0.5 * tall);
  // horizontal offsets were tuned as a share of a wide frame
  float kx = mix(1.0, fit, 0.6);
  vec3 add = vec3(0.0); float cover = 0.0; vec3 col = vec3(0.0);
  bool grab = uGrab.z > 0.5;
  vec2 off = vec2(0.0); float split = 0.0, use = 0.0;
  if (uFx.x > 0.001) {
    float t = mod(floor(uT * 20.0), 512.0); float row = floor(uv.y * 24.0 * fit); float row2 = floor(uv.y * 90.0 * fit);
    float g = step(1.0 - uFx.x * 0.5, crH(row + t * 7.0));
    off.x += ((crH(row * 3.1 + t) - 0.5) * 0.12 * g * uFx.x + (crH(row2 + t) - 0.5) * 0.01 * uFx.x) * kx;
    split += 0.008 * uFx.x * kx; use = max(use, 1.0);
    vec2 gc = vec2(uv.x * uAspect * 40.0, (1.0 - uv.y) * 30.0) * fit;
    vec2 cell = floor(gc); vec2 f = fract(gc);
    float blk = step(1.0 - uFx.x * 0.05, crH2(floor(cell / vec2(6.0, 2.0)) + t));
    add += uTint * crGlyphL(floor(crH2(cell + t) * 64.0), f, 1.0).r * blk * 0.9;
  }
  if (uFx.w > 0.001) { off += (uv - 0.5) * -uFx.w * 0.25 * min(rim * rim, 1.2) * 2.0; off += vec2(sin(uv.y * 30.0 * fit + uT * 20.0), 0.0) * 0.004 * uFx.w * kx; split += 0.01 * uFx.w * kx; use = 1.0; }
  if (grab && use > 0.0) {
    vec2 s = clamp(uv + off, 0.001, 0.999);
    col = vec3(textureLod(uSceneColor, s + vec2(split, 0.0), 0.0).r, textureLod(uSceneColor, s, 0.0).g, textureLod(uSceneColor, s - vec2(split, 0.0), 0.0).b);
    cover = 1.0;
  } else if (uFx.x > 0.001) { // without a copy of the frame, tearing shows as faint bands
    float t = mod(floor(uT * 20.0), 512.0); float row = floor(uv.y * 24.0 * fit);
    add += uTint * step(1.0 - uFx.x * 0.3, crH(row + t * 7.0)) * 0.12 * uFx.x;
  }
  if (uFx.y > 0.001) { // rushing down a tunnel lined with code
    float k = uFx.y; float ang = atan(c.y, c.x + 1e-5) / 6.2831853 + 0.5; float depth = 0.35 / max(r, 0.02);
    vec2 tc = vec2(ang * 72.0, depth * 9.0 + uT * 26.0 * uFx.z);
    vec2 cell = floor(tc), f = fract(tc);
    float lod = clamp(log2(max(depth * depth * 0.6, 1.0)), 0.0, 5.0);
    vec3 cc = crCell(vec2(cell.x, cell.y), f, uT * 1.5, vec4(30.0, 18.0, 0.9, 40.0), 3.0, 0.0, lod);
    float streak = crH(cell.x) ; float lines = pow(crH(floor(ang * 240.0)), 6.0) * (0.5 + 0.5 * sin(depth * 3.0 + uT * 30.0 * uFx.z + streak * 40.0));
    vec3 tun = crShade(cc, uTint, vec3(0.8, 1.0, 0.9)) * 1.4 + uTint * lines * 0.8;
    tun *= smoothstep(0.02, 0.35, r);
    tun += mix(uTint, vec3(1.0), 0.5) * exp(-r * 9.0) * 2.5 * k + uTint * exp(-r * 4.0) * 0.15;
    float m = smoothstep(0.0, 1.0, k * 1.6 - (1.0 - smoothstep(0.0, 0.9, rim)) * 0.6 * (1.0 - k));
    m = clamp(m * min(1.0, k * 3.0), 0.0, 1.0);
    col *= 1.0 - m; cover = max(cover, m); add = add * (1.0 - m) + tun * m;
  }
  if (uFx2.z > 0.001) { // radial speed lines
    float ang = atan(c.y, c.x + 1e-5) / 6.2831853 + 0.5; float id = floor(ang * 180.0); float h = crH(id + mod(floor(uT * 12.0), 256.0) * 13.0);
    float l = step(0.86, h) * smoothstep(0.35, 0.9, mix(r, e, 0.5 + 0.5 * tall)) * (1.0 - abs(fract(ang * 180.0) - 0.5) * 2.0);
    add += vec3(0.8, 0.9, 1.0) * l * uFx2.z * 0.6;
  }
  if (uFx2.y > 0.001) { float v = smoothstep(0.3, 1.1, mix(r, e, 0.5 + 0.5 * tall)) * uFx2.y; col *= 1.0 - v; cover = cover + v * (1.0 - cover); }
  add += uFlash.rgb * uFlash.a;
  if (uFx2.x > 0.001) { col = mix(col, vec3(0.0), uFx2.x); add = add * (1.0 - uFx2.x) + vec3(1.0, 1.0, 1.0) * 4.0 * uFx2.x; cover = max(cover, uFx2.x); }
  add *= uExposure;
  // Over grabbed colour add in linear light; over black encode normally; elsewhere add.
  vec3 o = use > 0.0 && grab ? fxAddOver(col, add) : col + mix(fxAdd(add), fxOut(add), cover);
  gl_FragColor = vec4(o, cover);
}`;

export class Screen {
  constructor(ctx) {
    this.ctx = ctx; this.items = [];
    this.U = { ...shared(ctx), uGlyph: { value: ctx.tex.glyphs }, uFlash: { value: new THREE.Vector4() }, uFx: { value: new THREE.Vector4() }, uFx2: { value: new THREE.Vector4() }, uTint: { value: new THREE.Vector3(...TUNE.codeColor) }, uT: { value: 0 }, uAspect: ctx.uAspect };
    const m = new THREE.ShaderMaterial({ ...PREMUL, depthTest: false, uniforms: this.U, vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FS });
    ctx.exposure?.bind(m);
    this.mesh = fxFlags(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 999; this.mesh.visible = false; this.mesh.name = 'fx:screen';
    // Re-capture so particles drawn since the first grab survive the overlay.
    this.mesh.onBeforeRender = (r, s, cam) => { const f = this.U.uFx.value; ctx.grab.grab(r, cam, f.x > 0.001 || f.w > 0.001, false, true); m.uniformsNeedUpdate = true; m.colorWrite = ctx.grab.isMain(cam); };
    ctx.group.add(this.mesh);
    this.lastFlash = -1; this.hold = {};
  }
  // ch: flash | glitch | tunnel | warp | whiteout | vignette | speed. env(u) -> 0..1
  push(ch, amt, dur, o = {}) {
    if (!this.ctx.on('screen')) return null;
    const it = { ch, amt, dur, t: -(o.delay || 0), env: o.env || (u => (1 - u) * (1 - u)), color: o.color || [1, 1, 1], dir: o.dir || 1, real: o.real ?? true };
    if (ch === 'flash') { // never strobe the whole screen
      const now = this.ctx.realTime + (o.delay || 0); if (now - this.lastFlash < 1 / TUNE.strobeMaxHz && now >= this.lastFlash) it.amt *= 0.3; this.lastFlash = now;
    }
    this.items.push(it); return it;
  }
  update(dt, rdt) {
    const v = { flash: 0, glitch: 0, tunnel: 0, warp: 0, whiteout: 0, vignette: 0, speed: 0, ...this.hold }; let fc = [1, 1, 1], dir = 1;
    this.items = this.items.filter(it => {
      it.t += it.real ? rdt : dt; if (it.t >= it.dur) return false; if (it.t < 0) return true;
      const a = it.amt * it.env(it.t / it.dur);
      if (a > v[it.ch]) { v[it.ch] = a; if (it.ch === 'flash') fc = it.color; if (it.ch === 'tunnel') dir = it.dir; }
      return true;
    });
    const S = this.ctx.R.settings || {}, fl = S.flash ?? 1, mo = S.motion ?? 1;
    const flash = Math.min(v.flash, 1.5) * TUNE.screenFlashMax * fl;
    const white = Math.min(1, v.whiteout) * (0.35 + 0.65 * fl);
    this.U.uFlash.value.set(fc[0], fc[1], fc[2], flash * 1.8);
    this.U.uFx.value.set(v.glitch * (0.3 + 0.7 * Math.min(fl, mo) ), v.tunnel, dir, v.warp * mo);
    this.U.uFx2.value.set(white, v.vignette, v.speed * mo, 0);
    this.U.uT.value = this.ctx.realTime % 600;
    const f = this.U.uFx.value, g = this.U.uFx2.value;
    this.mesh.visible = flash + f.x + f.y + f.w + g.x + g.y + g.z > 0.002;
    this.state = v;
  }
  clear() { this.items.length = 0; this.hold = {}; this.mesh.visible = false; }
}
