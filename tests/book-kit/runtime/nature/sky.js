// Sky handle: drives engine.env and the backend environment from SkyModel, and owns the dome and clouds.
import * as THREE from '../three.js';
import { SkyModel } from './skymodel.js';
import { TUNING } from './tuning.js';
import { clamp, smooth, D2R, merge, lum, rgb, dirArr, equirectTexture } from './util.js';
import * as noise from './noise.js';

const BODY = { moon: [[0.9, 0.88, 0.85], 0], saturn: [[0.85, 0.72, 0.5], 1], gas: [[0.8, 0.6, 0.45], 1], ice_giant: [[0.5, 0.7, 0.85], 1], mars: [[0.8, 0.45, 0.3], 0], earth: [[0.4, 0.55, 0.9], 0] };

export async function createSky(ctx, desc) {
  const { engine, bridge } = ctx;
  let user = { ...desc };
  const model = new SkyModel(user, ctx.tier);
  const h = ctx.handle(user, 'sky');
  const view = bridge && engine.renderer ? ctx.gfx.createSkyView(engine, bridge, noise) : null;
  if (view) h.root.add(view.dome);
  const listeners = new Set();
  let version = 0, envTex = null, envImg = null, sinceRefresh = 0, flashK = 0, lastFlash = -1;
  let cleared = false, weather = null, windOff = [0, 0], cur = 0, slice = -1, fade = 0, cycle = 0, dirty = true, shadowAge = 1e9;
  const shadowM = new THREE.Matrix4();
  const drive = k => { const d = user.drive ?? !(bridge?.host); return typeof d === 'object' ? d[k] ?? true : !!d; };

  const hasClouds = () => model.desc.clouds.coverage > 0.001 || model.desc.clouds.cirrus > 0.001;

  // Environment descriptor in render's shape.
  function envDesc() {
    const s = model.state, d = model.desc, f = s.fog, e = engine.env;
    // carry live weather across, since applying an environment rewrites engine.env
    const o = { indoor: false, wind: e.wind.toArray(), wet: e.wet || 0, snow: e.snow || 0, rain: e.rain || 0, dust: e.dust || 0, cloud: s.cloudCover };
    if (d.groundY !== undefined) o.groundY = d.groundY;
    if (drive('sun')) {
      o.sun = { dir: s.sunDir, color: s.sunColor, intensity: s.sunIntensity, shadow: d.shadows !== false, range: d.shadowRangeM ?? ctx.tier.shadowRangeM, softness: d.shadowSoftness ?? 1 + s.cloudCover,
        angularRadius: Math.max(0.0047, s.sunSizeDeg * D2R / 2) };
      o.sun2 = s.suns[1] ? { dir: s.suns[1].dir, color: s.suns[1].color, intensity: s.suns[1].intensity } : null;
    }
    if (drive('environment')) {
      o.sky = { data: { width: envImg.width, height: envImg.height, rgb: envImg.data }, sh: Array.from(s.sh), external: true, sunDisc: false, clouds: s.cloudCover, intensity: 1 };
      if (view && d.visible !== false) o.sky.object = view.dome;
      o.hdri = null; o.background = 'sky';
      o.ambient = { sky: null, ground: null, intensity: 1 };
    } else if (drive('ambient')) o.ambient = { sky: s.sky, ground: s.ground, intensity: 1 };
    if (drive('fog')) {
      const glow = f.sunColor.map((v, i) => Math.max(0, v - f.color[i]) * 0.6);
      o.fog = f.density > 0 ? { color: d.fog?.aerial > 0 && !d.fog?.color ? null : f.color, sunColor: glow, density: f.density, height: f.heightM, falloff: f.falloff, sun: f.sunScatter, aerial: d.fog?.aerial ?? 1.4, max: d.fog?.max ?? 0.96, start: d.fog?.startM ?? 0 } : { density: 0 };
    }
    if (drive('exposure')) { o.suggestedExposure = s.exposure; o.exposure = d.exposureBias || 0; }
    if (d.volumetric !== undefined) o.volumetric = d.volumetric;
    if (d.gi !== undefined) o.gi = d.gi;
    if (d.look) o.look = d.look;
    return d.env ? merge(o, d.env) : o;
  }

  function apply(first) {
    const s = model.state, d = model.desc, e = engine.env;
    version++;
    envImg = model.environment({ width: ctx.tier.envW });
    const t = equirectTexture(envImg, envTex, true); if (t !== envTex) { envTex?.dispose(); envTex = t; }
    if (bridge) { if (user.drive !== false && !(bridge.host && !user.drive)) bridge.updateEnvironment(envDesc()); }
    else {
      if (drive('sun')) { e.sunDir.fromArray(s.sunDir); e.sunColor.fromArray(s.sunColor); e.sunIntensity = s.sunIntensity; }
      if (drive('ambient')) { e.sky = s.sky.slice(); e.ground = s.ground.slice(); e.sh = Float32Array.from(s.sh); }
      if (drive('fog')) { e.fogColor.fromArray(s.fog.color); e.fogDensity = s.fog.density; }
      e.cloud = s.cloudCover;
    }
    e.timeOfDay = d.time;
    h.state = { ...s, cloudShadow: h.state?.cloudShadow || null, envMap: envTex, envIntensity: 1, version };
    h.envTexture = envTex;
    sinceRefresh = 0;
    if (view) fillView();
    dirty = true;
    for (const f of listeners) f(h.state);
  }

  function fillView() {
    const U = view.U, s = model.state, d = model.desc, C = d.clouds, A = model.atmo;
    view.dome.visible = d.visible !== false;
    view.setLut(model.lights);
    U.uNight.value.fromArray(model.nightGlow || [0, 0, 0]);
    const s0 = model.suns[0];
    U.uGlow.value.set(...s0.dir, d.atmosphere.mieBlue ? smooth(-0.15, 0.05, s0.dir[1]) * (1.4 - smooth(0.1, 0.8, s0.dir[1])) * d.atmosphere.mieBlue * lum(s0.E) * 0.25 : 0);
    for (let i = 0; i < 2; i++) {
      const sun = model.suns[i];
      if (!sun || d.sunDisc === false) { U.uSun.value[i].set(0, 1, 0, 0); continue; }
      const rad = Math.max(sun.sizeDeg, d.minDiscDeg ?? 0.7) * D2R / 2;
      U.uSun.value[i].set(...sun.dir, Math.cos(rad));
      const L = A.empty ? sun.E : A.sunlight(sun.dir[1]).map((v, c) => v * sun.E[c]);
      const m = Math.max(...L, 1e-6), k = Math.min(TUNING.sunDiscRadiance, 40 / Math.max(0.3, s.exposure)) * Math.min(1, m * 2) / m;
      U.uSunC.value[i].set(L[0] * k, L[1] * k, L[2] * k);
    }
    U.uGround.value.fromArray(model.groundRad);
    const fa = d.fog?.amount ?? 1;
    U.uFogSky.value.set(...s.fog.color, clamp((fa - 1.5) * 0.08 + (s.cloudCover > 0.8 ? 0.5 : 0), 0, 0.85));
    for (let i = 0; i < 2; i++) {
      const b = model.bodies[i];
      if (!b) { U.uBody.value[i].set(0, 1, 0, 0); continue; }
      const [c, kind] = BODY[b.preset] || BODY.moon, col = b.tint ? rgb(b.tint) : c, k = (b.brightness ?? 1) * (0.25 + 0.75 * (1 - model.night)) * (model.night > 0.5 ? 0.5 : 1.6);
      U.uBody.value[i].set(...b.dir, Math.sin(b.sizeDeg * D2R / 2)); U.uBodyC.value[i].set(col[0] * k, col[1] * k, col[2] * k, kind);
    }
    U.uBodyL.value.fromArray(s0.dir);
    U.uMisc.value.set(d.eclipse?.amount || 0, A.empty ? d.glare ?? 1 : 0, d.space ? 1 : 0, 0);
    U.uPanoMix.value.w = (A.empty ? 1 : model.night) * (d.stars ?? 1) * 0.05;

    // clouds
    U.uPanoMix.value.y = hasClouds() && !A.empty ? 1 : 0;
    if (U.uPanoMix.value.y) {
      weather = noise.weatherField(C.seed || 1);
      view.setupClouds(ctx.tier, weather);
      U.uCloud.value.set(C.coverage, C.baseM / 1000, C.thicknessM / 1000, C.density);
      U.uCloud2.value.set(C.shape, C.scale, C.cirrus, 36 * C.scale);
      U.uWind.value.w = Math.max(A.R, 2000);
      if (C.offset) { windOff = [C.offset[0] / 1000, C.offset[1] / 1000]; }
      else if (C.clearing && !cleared) { cleared = true; windOff = findGap(C, [].concat(C.clearing === true ? [0, 0] : C.clearing)); }
      U.uCSunDir.value.fromArray(model.cloudSunDir);
      U.uCSun.value.fromArray(model.cloudSun).multiplyScalar(C.light ?? 1);
      const top = model.cloudAmbientTop, bot = model.cloudBase;
      const tl = lum(top); U.uCAmbTop.value.set((top[0] * 0.7 + tl * 0.3) * 1.5, (top[1] * 0.7 + tl * 0.3) * 1.5, (top[2] * 0.7 + tl * 0.3) * 1.5);
      const g = model.groundRad;
      U.uCAmbBot.value.set(bot[0] * 0.45 + g[0] * 0.3 + top[0] * 0.3, bot[1] * 0.45 + g[1] * 0.3 + top[1] * 0.3, bot[2] * 0.45 + g[2] * 0.3 + top[2] * 0.3);
      U.uCTint.value.fromArray(C.tint);
    }
  }

  // cover of the cloud field over a ground point, mirroring the shader's weather lookup
  function fieldAt(C, x, z, ox, oz) {
    const L = model.cloudSunDir, alt = (C.baseM + C.thicknessM * 0.3) / 1000, k = alt / Math.max(L[1], 0.12), span = 36 * C.scale, n = weather.n;
    const at = (u, v) => weather.cov[(((Math.floor(v * n)) % n) + n) % n * n + (((Math.floor(u * n)) % n) + n) % n];
    const u = (x / 1000 + L[0] * k + ox) / span, v = (z / 1000 + L[2] * k + oz) / span;
    const f = at(u, v) * 0.75 + at((0.6 * u - 0.8 * v) * 2.3 + 0.37, (0.8 * u + 0.6 * v) * 2.3 + 0.37) * 0.25;
    return (f - 0.5) * 1.5 + 0.5 - (0.93 - C.coverage);
  }
  // shifts the cloud field so that the sun reaches this point
  function findGap(C, [x, z]) {
    let best = [0, 0], lo = Infinity;
    for (let i = 0; i < 400; i++) {
      const a = i * 2.39996, r = 0.25 * Math.sqrt(i), ox = Math.cos(a) * r, oz = Math.sin(a) * r; let m = -9;
      for (let j = 0; j < 9; j++) m = Math.max(m, fieldAt(C, x + ((j % 3) - 1) * 350, z + (((j / 3) | 0) - 1) * 350, ox, oz));
      if (m < lo) { lo = m; best = [ox, oz]; }
      if (m < -0.15) break;
    }
    return best;
  }

  function syncWind() { view.U.uWind.value.x = windOff[0]; view.U.uWind.value.y = windOff[1]; view.U.uWind.value.z = cycle * 0.002; }

  function updateShadow() {
    const C = model.desc.clouds;
    if (!view?.ready || !C.shadows || C.coverage < 0.02 || C.coverage > 0.9 || model.state.sunIntensity <= 0.01) { bridge?.setSunMask(null); h.state.cloudShadow = null; return; }
    const span = TUNING.cloudShadowSpanM, p = engine.camera.position;
    const x0 = Math.floor(p.x / 500) * 500 - span / 2, z0 = Math.floor(p.z / 500) * 500 - span / 2;
    const tex = view.bakeShadow(x0 / 1000, z0 / 1000, span / 1000);
    shadowM.set(1 / span, 0, 0, -x0 / span, 0, 0, 1 / span, -z0 / span, 0, 0, 0, 0, 0, 0, 0, 1);
    const strength = (typeof C.shadows === 'number' ? C.shadows : TUNING.cloudShadowStrength);
    h.state.cloudShadow = { texture: tex, matrix: shadowM, strength };
    bridge.setSunMask(h.state.cloudShadow);
    shadowAge = 0;
  }

  function rebuild(p, first = false) {
    user = merge(user, p);
    if (p.time !== undefined && !p.sun) delete user.sun;
    if (p.clouds || p.sun || p.preset) cleared = false;
    if (p.preset && p.preset !== model.desc.preset) user = { ...p, drive: user.drive, parent: user.parent };
    h.desc = user; model.set(user); apply(first);
  }

  Object.assign(h, {
    model, view,
    setTime(t) { rebuild({ time: t }); return h; },
    set(p) { rebuild(p); return h; },
    environment: (o = {}) => model.environment(o),
    radiance: d => model.radiance(dirArr(d)),
    cloudShadowAt(x, z) {
      const C = model.desc.clouds; if (!weather || C.coverage < 0.02) return 1;
      const c = clamp(fieldAt(C, x, z, windOff[0], windOff[1]) / (0.28 + 0.22 * C.coverage));
      return 1 - c * TUNING.cloudShadowStrength;
    },
    flash(k = 1) { if (engine.time - lastFlash < 0.34) return; lastFlash = engine.time; flashK = Math.max(flashK, k * (engine.comfort.flash ?? 1)); },
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },
    update(dt) {
      const d = model.desc, C = d.clouds;
      sinceRefresh += dt; shadowAge += dt;
      if (d.rate) {
        user.time = ((user.time ?? d.time) + d.rate * dt + 24) % 24; delete user.sun;
        if (sinceRefresh > TUNING.skyRefreshMinS && (d.rate * sinceRefresh * 15 > TUNING.skyRefreshDeg)) { model.set(user); apply(false); }
      }
      const w = engine.env.wind, wl = Math.hypot(w.x, w.z) || 1, sp = (C.speedMps || 0) / 1000 * dt * (engine.comfort.motion ?? 1);
      windOff[0] -= w.x / wl * sp; windOff[1] -= w.z / wl * sp; cycle += dt;
      flashK *= Math.exp(-dt * 8);
      if (view) view.U.uPanoMix.value.z = flashK;
    },
    beforeRender() {
      if (!view || !view.ready || !view.U.uPanoMix.value.y) return;
      if (dirty) { syncWind(); view.bake(cur); view.show(cur, cur, 0); dirty = false; slice = -1; fade = 0; updateShadow(); return; }
      if (engine.fixedStep || !model.desc.clouds.speedMps) return;
      // progressive refresh into the back buffer, then cross-fade
      const S = 24;
      if (slice < 0) { syncWind(); slice = 0; }
      if (slice < S) view.bake(1 - cur, slice++, S);
      else { fade += 1 / 30; view.show(cur, 1 - cur, Math.min(1, fade)); if (fade >= 1) { cur = 1 - cur; fade = 0; slice = -1; view.show(cur, cur, 0); } }
      if (shadowAge > 2) updateShadow();
    },
    setTier() { if (view) { fillView(); dirty = true; } },
    stats: () => ({ tris: view ? 2208 : 0, calls: view ? 1 : 0, texMB: view ? (ctx.tier.cloudW ** 2 / 4) * 16 / 1e6 + 1 : 0 }),
    onDispose() { if (bridge && view && engine.impl?.environment?.sky?.object === view.dome) bridge.updateEnvironment({ sky: { type: 'clear' } }); view?.dispose(); envTex?.dispose(); bridge?.setSunMask(null); if (ctx.sky === h) ctx.sky = null; },
  });
  ctx.sky = h;
  apply(true);
  return h;
}
