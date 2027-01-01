import { GL } from './gl.js';
import { ENV } from './common.js';
import { m4, mul, perspective, invertVP, viewFrom, lookBasis, dot } from './math.js';
import { makeTextures, makeVolume } from './textures.js';
import { buildSky, SKY_FS } from './sky.js';
import { terrainGrid, terrainProgram, bakeTerrain } from './world.js';
import { bakeClouds, CLOUD_FS, CLOUD_MARCH, CTILE } from './clouds.js';
import { Post } from './post.js';
import { ENVS } from './envs.js';
import { inflate, decodeTerrain } from './terrain.js';

export const QUALITY = {
  min: { name: 'min', scale: 0.5, maxPx: 0.16e6, terrain: 256, grid: 96, detail: false, reflect: 0, cloudRes: 0.25, cloudSteps: 12, cloudVol: 48, tex: 256, vol: 32, bloom: 3, shafts: 0, blur: 0, haze: false, fxaa: false, shadow: 0, particles: 0.3 },
  low: { name: 'low', scale: 0.6, maxPx: 0.6e6, terrain: 256, grid: 128, detail: false, reflect: 0, cloudRes: 0.25, cloudSteps: 20, cloudVol: 64, tex: 256, vol: 32, bloom: 4, shafts: 0, blur: 0, haze: false, fxaa: false, shadow: 0, particles: 0.4 },
  medium: { name: 'medium', scale: 0.8, maxPx: 1.1e6, terrain: 512, grid: 192, detail: true, reflect: 0, cloudRes: 0.35, cloudSteps: 32, cloudVol: 96, tex: 512, vol: 64, bloom: 5, shafts: 12, blur: 6, haze: true, fxaa: true, shadow: 1024, particles: 0.7 },
  high: { name: 'high', scale: 1, maxPx: 2.1e6, terrain: 1024, grid: 256, detail: true, reflect: 14, cloudRes: 0.5, cloudSteps: 48, cloudVol: 128, tex: 512, vol: 64, bloom: 6, shafts: 20, blur: 8, haze: true, fxaa: true, shadow: 2048, particles: 1 },
  ultra: { name: 'ultra', scale: 1, maxPx: 4.2e6, terrain: 1024, grid: 384, detail: true, reflect: 20, cloudRes: 0.6, cloudSteps: 72, cloudVol: 160, tex: 1024, vol: 64, bloom: 6, shafts: 28, blur: 12, haze: true, fxaa: true, shadow: 2048, particles: 1.3 },
};

const SKY_VS = `out vec2 vUv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;

// Environment probe: sky plus clouds seen from the flight altitude.
const ENV_FS = ENV + CLOUD_MARCH + `
uniform float uHasClouds;
void main(){
  float az=(vUv.x-.5)*6.28318531; float e=vUv.y*2.-1.; float el=sign(e)*e*e*1.5707963;
  vec3 d=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el));
  vec3 c=skyCol(d);
  if(uHasClouds>0.&&d.y>-.2){ float th; vec4 cl=marchClouds(uCam,d,1e9,.5,40,40000.,th); c=c*cl.a+cl.rgb; }
  o=vec4(c,1.);
}`;

const CLOUD_COMP = `
uniform sampler2D uClouds; uniform vec2 uTx;
void main(){
  vec4 c=texture(uClouds,vUv)*.4;
  c+=(texture(uClouds,vUv+vec2(1.,.5)*uTx)+texture(uClouds,vUv+vec2(-1.,-.5)*uTx)+texture(uClouds,vUv+vec2(-.5,1.)*uTx)+texture(uClouds,vUv+vec2(.5,-1.)*uTx))*.15;
  o=c;
}`;

const ZERO12 = new Float32Array(12);

export class Renderer {
  constructor(canvas, quality = 'high', opts = {}) {
    this.G = new GL(canvas, opts);
    this.gl = this.G.gl;
    this.canvas = canvas;
    this.q = typeof quality === 'string' ? { ...QUALITY[quality] } : quality;
    this.dyn = 1;
    const G = this.G;
    this.tex = makeTextures(G, this.q.tex);
    this.vol = makeVolume(G, this.q.vol);
    this.grid = terrainGrid(G, this.q.grid, 36000, 1600 / this.q.grid);
    this.q.growth = this.grid.growth;
    this.skyProg = G.program(SKY_VS, 'in vec2 vUv;\nout vec4 o;\n' + SKY_FS, '', 'sky');
    this.envProg = G.pass(ENV_FS, '', 'env');
    this.cloudProg = G.pass(CLOUD_FS, `#define STEPS ${this.q.cloudSteps}`, 'clouds');
    this.cloudComp = G.pass(CLOUD_COMP, '', 'cloudcomp');
    this.post = new Post(G, this.q);
    this.view = m4(); this.proj = m4(); this.vp = m4(); this.invVP = m4();
    this.near = 1; this.far = 60000;
    this.worlds = new Map();
    this.frame = 0;
    this.white = G.texture(1, 1, this.gl.RGBA8, { data: new Uint8Array([255, 255, 255, 255]) });
  }

  resize(w, h) {
    const q = this.q;
    let s = q.scale * this.dyn;
    const px = w * h * s * s;
    if (px > q.maxPx) s *= Math.sqrt(q.maxPx / px);
    const W = Math.max(16, Math.round(w * s)), H = Math.max(16, Math.round(h * s));
    if (W === this.W && H === this.H) return;
    this.W = W; this.H = H;
    this.canvas.width = W; this.canvas.height = H;
    const G = this.G;
    [this.scene, this.cloudRT].forEach(t => G.free(t));
    this.scene = G.target(W, H, G.hdr, { depth: G.float ? 32 : true });
    this.cloudRT = G.target(W * q.cloudRes, H * q.cloudRes, G.hdr);
    this.post.resize(W, H);
  }

  fetchTerrain(i) {
    const kind = ENVS[i].kind;
    this.pending ??= new Map();
    if (!this.pending.has(i)) {
      this.pending.set(i, !kind ? Promise.resolve({ nx: 4, nz: 8, h: new Float32Array(32).fill(-100), max: 0, mask: new Uint8Array(8) })
        : fetch(new URL(`../../assets/${kind}.bin`, import.meta.url)).then(r => {
          if (!r.ok) throw new Error('Could not load terrain');
          return r.arrayBuffer();
        }).then(inflate).then(decodeTerrain));
      this.pending.get(i).catch(() => this.pending.delete(i));
    }
    return this.pending.get(i);
  }

  async loadWorld(i) {
    if (this.worlds.has(i)) return this.worlds.get(i);
    const data = await this.fetchTerrain(i);
    return this.worlds.get(i) || this.buildWorld(i, data);
  }

  buildWorld(i, data) {
    const G = this.G, gl = this.gl, env = ENVS[i];
    const sky = buildSky(G, env);
    const terrain = env.kind ? bakeTerrain(G, env, data, sky.sunDir, this.q.terrain)
      : bakeTerrain(G, { ...env, kind: 'islands' }, data, sky.sunDir, 32);
    const clouds = env.clouds ? bakeClouds(G, env.clouds, this.vol, sky.sunDir, this.q.cloudVol) : null;
    const u = {
      uSunDir: sky.sunDir, uSunCol: sky.sunCol, uSkyAmb: sky.skyAmb, uGndAmb: sky.gndAmb,
      uFog: env.fog, uFogCol: env.fogCol, uFogSun: sky.sunCol.map(v => v * env.fogSun * 0.3),
      uSky: sky.tex, uEnv: sky.tex, uCam: [0, 300, 0], uTime: 0,
    };
    if (clouds) {
      const c = env.clouds;
      Object.assign(u, clouds.u, {
        uCloudLit: c.lit, uWind: [0, 0], uFlash: [0, 0, 0, 0], uFlashCol: [0.7, 0.8, 1.2],
        uCloudAmbTop: sky.skyAmb.map((v, k) => v * 1.1 * (c.ambTop?.[k] ?? 1)),
        uCloudAmbBot: sky.skyAmb.map((v, k) => (v * 0.45 + sky.gndAmb[k] * 0.6) * (c.ambBot?.[k] ?? 1)),
      });
    }
    const probe = G.target(256, 128, gl.RGBA16F, { mips: true });
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    G.bind(probe);
    this.envProg.use().all(u).set('uHasClouds', clouds ? 1 : 0).set('uCam', [0, env.probeH || 400, 0]);
    G.fullscreen();
    G.mip(probe.color);
    u.uEnv = probe;
    const world = {
      i, env, sky, terrain, clouds, u, probe, prog: terrainProgram(G, env, this.q),
      tu: {
        uHeight: terrain.height, uLight: terrain.light, uAlbedo: terrain.albedo,
        uNoise: this.tex.noise, uRock: this.tex.rock, uWater: this.tex.water, uCanopy: this.tex.canopy, uTexelM: terrain.texel,
        uCloudShadow: clouds ? clouds.shadow : this.white,
        uWaterA: env.waterA, uWaterB: env.waterB, uWaterC: env.waterC, uMat: env.mat,
        uCS: [1 / CTILE, clouds ? env.clouds.shadow : 0, 0, clouds ? env.clouds.layer[0] + 300 : 0],
      },
    };
    this.worlds.set(i, world);
    return world;
  }
  dropWorld(i) {
    const w = this.worlds.get(i); if (!w) return;
    w.terrain.free(); w.clouds?.free(); this.G.free(w.probe); this.G.free(w.sky.tex); this.gl.deleteProgram(w.prog.p);
    this.worlds.delete(i);
  }

  setCamera(cam) {
    const b = cam.basis || lookBasis(cam.fwd, cam.up);
    this.cam = { ...cam, ...b };
    viewFrom(this.view, b.r, b.u, [-b.f[0], -b.f[1], -b.f[2]], [0, 0, 0]);
    perspective(this.proj, cam.fov, this.W / this.H, this.near, this.far, cam.shiftX || 0, cam.shiftY || 0);
    mul(this.vp, this.proj, this.view);
    invertVP(this.invVP, this.proj, this.view);
  }

  // world-relative -> screen [x 0..1, y 0..1 (down), depth]
  project(rel, out = [0, 0, 0]) {
    const m = this.vp;
    const w = m[3] * rel[0] + m[7] * rel[1] + m[11] * rel[2];
    const x = m[0] * rel[0] + m[4] * rel[1] + m[8] * rel[2], y = m[1] * rel[0] + m[5] * rel[1] + m[9] * rel[2];
    const iw = 1 / (Math.abs(w) < 1e-6 ? 1e-6 : w);
    out[0] = x * iw * 0.5 + 0.5; out[1] = 0.5 - y * iw * 0.5; out[2] = w;
    return out;
  }

  render(world, cam, f = {}) {
    const G = this.G, gl = this.gl;
    this.frame++;
    this.setCamera(cam);
    const u = world.u, env = world.env;
    u.uCam = cam.pos; u.uTime = f.time || 0;
    u.uFlash = f.flash || [0, 0, 0, 0];

    if (this.drawShadow) this.drawShadow(world, f);

    G.bind(this.scene);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND);

    // sky
    gl.depthMask(false); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    const sc = world.sky.sunCol;
    const disc = env.moon ? [2, 2.2, 2.6, 0.012] : [...sc.map(v => v * 40), 0.009];
    this.skyProg.use().all(u).all({ uInvVP: this.invVP, uSunDisc: disc, uCirrus: env.cirrus, uNoise: this.tex.noise });
    G.fullscreen();

    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);

    if (this.drawOpaque) this.drawOpaque(world, f);

    gl.disable(gl.CULL_FACE);
    const snap = 32;
    world.prog.use().all(u).all(world.tu).set('uVP', this.vp)
      .set('uLamps', f.lamps || ZERO12).set('uLampCol', f.lampCol || ZERO12)
      .set('uGrid', [Math.round(cam.pos[0] / snap) * snap, Math.round(cam.pos[2] / snap) * snap, this.grid.inner]);
    this.grid.draw();
    gl.depthMask(false);

    if (world.clouds && !f.noClouds) {
      gl.disable(gl.DEPTH_TEST);
      G.bind(this.cloudRT);
      this.cloudProg.use().all(u).all({ uInvVP: this.invVP, uDepth: this.scene.depth, uJit: f.jit ?? 0, uMaxDist: env.clouds.maxDist || 30000 });
      G.fullscreen();
      G.bind(this.scene);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.SRC_ALPHA);
      this.cloudComp.use().set('uClouds', this.cloudRT).set('uTx', [1 / this.cloudRT.w, 1 / this.cloudRT.h]);
      G.fullscreen();
      gl.disable(gl.BLEND);
    }

    if (this.drawFx) this.drawFx(world, f);

    // sun on screen
    const sp = this.project(world.sky.sunDir.map(v => v * 1000));
    let vis = 0;
    if (sp[2] > 0 && !env.moon) {
      const e = Math.max(Math.abs(sp[0] - 0.5), Math.abs(sp[1] - 0.5));
      vis = Math.max(0, Math.min(1, (0.75 - e) * 4));
    }
    const exposure = env.exposure * (f.exposure || 1);
    const g = env.grade;
    const occl = f.sunVis ?? 1;
    this.post.render(this.scene, this.scene.depth, this.hazeRT, {
      exposure, bloom: env.bloom ?? 0.07, time: f.time || 0,
      grade: [g.sat, g.contrast, 0.35, 0.018], tint: g.tint,
      speed: f.speed || [0.5, 0.5, 0, 0],
      sunUv: [sp[0], 1 - sp[1], vis * occl, env.flare ?? 1],
      sunCol: sc.map(v => v * exposure * 0.25),
      shaft: vis * (env.shafts ?? 0.25),
      fx: f.fx || [0, 0, 0, 0], fadeCol: f.fadeCol || [1, 1, 1], flashCol: f.flashCol || [1, 0.9, 0.8],
      nf: [this.near, this.far],
    });
  }
}
