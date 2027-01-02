// Light traced ahead of time for the built sets. See README.md.
// The stage creates one baker and hands it to the renderer as R.baker.
import { TUNE, TIERS } from './tuning.js';
import { PARS } from './glsl.js';
import { decodeState, compose, candidates, matchLamps, groupWeights, lum } from './codec.js';
import { Field, loadSurface } from './field.js';
import { signature, agree, solidMeshes } from './signature.js';

const idle = { async load() {}, async prepare() {}, supply() { return null; }, update() {}, clear() {}, dispose() {}, sample() { return null; }, visible() { return 1; }, active: false };

export async function createBaker(R) {
  const tier = TIERS[R.q?.level ?? 0];
  const Q = new URLSearchParams(globalThis.location?.search || '');
  if (!tier || !R.lights?.list || Q.get('bake') === '0') return { ...idle };
  const THREE = R.THREE, assets = R.assets || await import('../core/assets.js');
  const tune = { ...TUNE, ...(R.bakeTune || {}) };
  if (Q.get('bakeDebug')) tune.debug = +Q.get('bakeDebug');
  const useSurf = tier.surf && Q.get('bake') !== 'vol';

  let index = null;
  const manifest = assets.json('bake/index.json').then(j => (index = j), () => (index = { sets: {} }));

  // ------------------------------------------------------------ seam
  const U = v => ({ value: v }), V4 = (x = 0, y = 0, z = 0, w = 0) => U(new THREE.Vector4(x, y, z, w));
  const blank3 = new THREE.Data3DTexture(new Uint8Array(4).fill(255), 1, 1, 1); blank3.needsUpdate = true;
  const blank2 = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank2.needsUpdate = true;
  const u = { tBkVol: U(blank3), uBkLo: V4(), uBkK: V4(1, 1, 1, 6), uBkN: V4(1, 1, 1, 1), uBkG: V4(), uBkE: V4(), uBkA: V4(), uBkB: V4(), uBkC: V4(), uBkD: V4() };
  if (useSurf) Object.assign(u, { tBkSurf: U(blank2), uBkS0: V4(0, 0, 0, 1), uBkS1: V4(1, 1, 1, 8), uBkS2: V4(1, 1, 0, 1), uBkS3: V4() });
  const seam = { version: 2, key: useSurf ? 'bk2s' : 'bk2v', units: useSurf ? 2 : 1, uniforms: u, pars: PARS({ surf: useSurf }), parsLite: PARS({ surf: false }) };

  let info = null, pending = null, got = null, F = null, cur = null, why = '';
  const cache = new Map(); // the last few decoded bakes

  function fetchBake(e) {
    if (cache.has(e.file)) { const p = cache.get(e.file); cache.delete(e.file); cache.set(e.file, p); return p; }
    const p = (async () => {
      const pk = await assets.unpack(await assets.bytes('bake/' + e.file));
      if (pk.fmt !== 2) throw new Error('unknown bake format');
      const states = pk.states.map((_, i) => decodeState(pk, i));
      const rich = (R.bakeSeam || 0) >= 2;
      const surfs = rich && useSurf ? await Promise.all(states.map((S, i) => (S.surf ? loadSurface(pk, i).catch(() => null) : null))) : [];
      return { e, pk, states, surfs };
    })();
    p.catch(() => cache.delete(e.file));
    cache.set(e.file, p);
    while (cache.size > (R.q.level >= 3 ? 3 : 1)) cache.delete(cache.keys().next().value);
    return p;
  }

  // ------------------------------------------------------------ lamps
  const shown = o => { for (; o; o = o.parent) { if (!o.visible) return false; if (o === R.scene) return true; } return false; };
  const usable = L => !L.flash && !L.rig && !L.fill && L.bounce !== false && !L.dead && !L.obj.userData.fxOwn && !L.obj.userData.rig && L.obj.userData.bake !== false;
  const tmpC = [0, 0, 0];
  function lampColor(L, out) {
    if (!L || L.dead || !(L.obj.intensity > 0) || !shown(L.obj)) { out[0] = out[1] = out[2] = 0; return out; }
    const k = L.obj.intensity;
    if (L.dynamic) { const c = L.obj.color; tmpC[0] = c.r; tmpC[1] = c.g; tmpC[2] = c.b; } else R.lights.colour(L, tmpC);
    out[0] = tmpC[0] * k; out[1] = tmpC[1] * k; out[2] = tmpC[2] * k; return out;
  }
  const inWorld = o => { for (; o; o = o.parent) { if (o === R.world) return true; if (o.userData?.fx || o.userData?.figure) return false; } return false; };
  function pair(S) {
    const live = R.lights.list.filter(L => usable(L) && inWorld(L.obj));
    const desc = live.map(L => { R.lights.world(L); return { p: L.wp.toArray(), spot: !!L.spot, r: L.obj.distance }; });
    const tol = Math.max(tune.lampTolM, got.pk.grid.cell), of = matchLamps(S.lamps, desc, tol);
    if (got.states.length > 1) { // lamps carried along by a changing room are found further off
      const used = new Set(of), rest = desc.map((d, j) => (used.has(j) ? { p: [1e9, 0, 0] } : d));
      matchLamps(S.lamps.map((l, i) => (of[i] >= 0 ? { p: [-1e9, 0, 0] } : { ...l, tol: 4 })), rest, 4).forEach((j, i) => { if (j >= 0) of[i] = j; });
    }
    // Lamps missing from the live set may be ones a lower tier leaves out, so count both ways.
    let all = 0, hit = 0;
    S.lamps.forEach((l, i) => { const w = (l.w ?? 0.05) + 1e-3; if (l.opt && of[i] < 0) return; all += w; if (of[i] >= 0) hit += w; });
    const taken = new Set(of), others = live.filter((L, j) => !taken.has(j) && !L.dynamic && L.obj.intensity > 0);
    const found = all ? hit / all : 1, known = of.filter(j => j >= 0).length, cover = known + others.length ? known / (known + others.length) : 1;
    return { lamps: of.map(j => (j >= 0 ? live[j] : null)), score: Math.max(found, Math.min(cover, found * 2.5)), now: of.map(j => (j >= 0 ? [0, 0, 0] : null)), w: [], goal: [] };
  }
  function weigh(i) {
    const S = F.states[i], M = cur.m[i];
    M.lamps.forEach((L, k) => { if (L) lampColor(L, M.now[k]); });
    return groupWeights(S, M.now, M.goal);
  }
  function tag() {
    for (const L of cur.tagged) L.bake = 0;
    cur.tagged = [];
    if (!cur.rich) return;
    if (tune.debug) { for (const L of R.lights.list) { L.bake = 9; cur.tagged.push(L); } return; }
    const i = F.cur, S = F.states[i], M = cur.m[i];
    S.lamps.forEach((l, k) => {
      const L = M.lamps[k]; if (!L || l.x) return;
      const own = l.ch >= 0 && l.ch < tier.slabs * 4;
      if (!own && !S.pool) return;
      L.bake = own ? l.ch + 1 : 9; cur.tagged.push(L); cur.home.set(L, l);
    });
  }

  // ------------------------------------------------------------ gain
  // Files hold delivered irradiance. The volume handed to the renderer is scaled so that its mean is the one
  // recorded at bake time; the renderer's own gain then moves baked light along with every later change.
  const envOf = () => (typeof R.set?.env === 'object' && R.set.env ? R.set.env : {});
  const rel = () => tune.bounce * (envOf().bakeGain ?? 1) * (got.pk.trim?.bounce ?? 1);
  function legacyGain(avg) {
    const look = R.lookDef || {}, t = R.tune || {};
    let g = (look.bounce ?? 1) * (t.bounceGain ?? 0.6);
    if (got.pk.interior && (look.night ?? 1) > 0.5) g /= 1 + avg * g / (t.bounceCap ?? 0.22);
    return g * (envOf().bounce ?? 1);
  }

  function uniforms() {
    if (!F) { u.uBkLo.value.w = 0; return; }
    const env = envOf(), g = F.pk.grid, [nx, ny, nz] = F.n, L0 = cur.legacy;
    const now = (cur.gpuGain ? (R.shared.uVolP.value.w || L0.g1) : legacyGain(L0.avg)) / L0.g0;
    cur.k = now * rel();
    const k = cur.gpuGain ? rel() : cur.k * (R.tune?.on?.bounce === false ? 0 : 1);
    u.uBkE.value.set(cur.gpuGain ? 1 / L0.g0 : 0, 0, 0, 0);
    u.tBkVol.value = F.vol;
    u.uBkLo.value.set(g.lo[0], g.lo[1], g.lo[2], cur.on);
    u.uBkK.value.set(1 / (nx * g.cell), 1 / (ny * g.cell), 1 / (nz * g.cell), 6);
    u.uBkN.value.set(nx, ny, nz, g.cell);
    u.uBkG.value.set(F.max * k, (F.lay?.max || 1) * k, F.corrMax * k, F.corr ? 1 : 0);
    const out = !F.pk.interior, tr = F.pk.trim || {};
    u.uBkA.value.set((out ? tune.outdoorAmbient : tune.ambient) * (tr.ambient ?? 1) * (env.bakeAmbient ?? 1), out ? tune.outdoorShape : tune.ambientShape, tune.volumeAO, tune.directionality);
    const sk = (tr.shadow ?? 1) * cur.shadowK * (env.bakeShadow ?? 1);
    u.uBkB.value.set(tune.shadow * sk, tune.figureShadow * sk, tune.specular, tune.debug);
    u.uBkC.value.set(Math.min(F.slabs, tier.slabs), out ? 1 : 0, tune.figureBounce, out ? 1 : tune.figureAmbient);
    const pooled = F.states[F.cur].pool ? 1 : 0, pk = pooled * (tr.pool ?? 1) * (env.bakePool ?? 1) * (R.tune?.bakePool ?? 1);
    u.uBkD.value.set(tune.pool * pk, tune.figurePool * pk, pooled, tune.specAO);
    if (useSurf) {
      const L = F.atlas && F.lay;
      u.tBkSurf.value = F.atlas || blank2;
      if (L) { u.uBkS0.value.set(L.lo[0], L.lo[1], L.lo[2], L.cell); u.uBkS1.value.set(L.dims[0], L.dims[1], L.dims[2], L.R); u.uBkS2.value.set(L.W, L.AH, L.top, L.per); u.uBkS3.value.set(L.H, Math.max(0.06, L.cell * 0.12), 1, 0); }
      else u.uBkS3.value.z = 0;
    }
  }

  // ------------------------------------------------------------ states
  function drive(g) {
    const d = got?.pk.blend; if (!d || F.states.length < 2) return 0;
    if (cur.force != null) return cur.force;
    let v = 0;
    if (d.thing) { const th = g?.things?.[d.thing]; if (!th) return 0; v = d.show ? (th.show ? 1 : 0) : th.v; }
    else if (d.things) { for (const n of d.things) v += (g?.things?.[n]?.v || 0) / d.things.length; }
    else if (d.vista) v = g?.vista?.[d.vista] || 0;
    const a = d.from ?? 0, b = d.to ?? 1;
    return Math.min(1, Math.max(0, (v - a) / (b - a || 1)));
  }
  function refresh(force) {
    const two = F.states.length > 1, f = cur.f;
    const w0 = cur.m[0].w, w1 = two ? cur.m[1].w : w0;
    if (force || Math.abs(f - cur.bound) > 0.04 || ((f === 0 || f === 1) && f !== cur.bound)) {
      const was = F.cur; F.bind(0, two ? 1 : 0, two ? f : 0); cur.bound = f;
      cur.shadowK = two ? Math.min(1, Math.abs(f - 0.5) * 4) : 1; // shadows thin out midway through a change
      if (was !== F.cur || force) tag();
    }
    F.light(0, w0, two ? 1 : 0, w1, two ? f : 0);
    legacyFill();
    uniforms();
  }

  // The coarse volume other systems read.
  function legacyFill() {
    const L = cur.legacy; if (!L) return;
    const E = L.res.E, s = L.scale;
    for (let k = 0; k < E.length; k++) E[k] = F.E[k] * s;
    const t = R.shared?.tVol?.value, d = t?.image?.data;
    if (L.bound && d && d.length === F.N * 4) {
      for (let k = 0, o = 0; k < E.length; k += 3, o += 4) for (let c = 0; c < 3; c++) d[o + c] = Math.round(255 * Math.sqrt(Math.min(1, E[k + c] / L.max)));
      t.needsUpdate = true;
    }
  }

  function release() {
    if (cur) for (const L of cur.tagged) L.bake = 0;
    F?.dispose(); F = null; cur = null;
    u.tBkVol.value = blank3; u.uBkLo.value.w = 0;
    if (useSurf) { u.tBkSurf.value = blank2; u.uBkS3.value.z = 0; }
  }

  const api = {
    seam, tune,
    get active() { return !!F; },
    get status() { return { file: got?.e.file || null, active: !!F, rich: !!cur?.rich, why, lamps: cur?.m[0].score, geo: cur?.geo, tagged: cur?.tagged.length || 0, blend: cur?.f || 0, patches: F?.atlas ? F.lay.n : 0, weights: cur?.m[F.cur]?.w }; },

    // Called by the stage before a set is built. info: { id, opts, chapter, scene, look, game }
    async load(i) {
      info = i; got = null; why = '';
      const env = i.game?.kit?.def?.env;
      if (env && env.bake === false) { why = 'off'; return; }
      await manifest;
      const list = candidates(index, i);
      if (!list.length) { why = 'none'; pending = null; return; }
      pending = fetchBake(list[0]).catch(e => { console.warn('bake:', e.message); return null; });
      pending.list = list;
      if (R.capture) await pending;
    },
    // Called by R.endSet() once the set stands and its textures are in.
    async prepare(def) {
      if (!info || info.id !== def.id) await api.load({ id: def.id, opts: def.opts, chapter: def.chapter, scene: def.scene, look: def.look });
      if (!pending) return;
      const p = pending; got = await p;
      if (p !== pending) { got = null; return; }
      if (got && def.bounds) {
        const sig = signature(solidMeshes(R.world), got.pk.bounds);
        const fit = b => Math.max(...b.states.map(S => agree(S.sig, sig)));
        got.fit = fit(got);
        if (got.fit < 0.8) for (const e of (p.list || []).slice(1, 3)) { // another variant may suit better
          const o = await fetchBake(e).catch(() => null); if (!o) continue;
          o.fit = Math.max(...o.states.map(S => agree(S.sig, signature(solidMeshes(R.world), o.pk.bounds))));
          if (o.fit > got.fit + 0.05) got = o;
        }
      }
    },
    // True when supply() is expected to answer, so the renderer may skip voxelising.
    ready() { return !!got && (got.fit ?? 1) >= tune.minGeoMatch; },

    supply(input) {
      release();
      if (!got) return null;
      try {
        if ((got.fit ?? 1) < tune.minGeoMatch) { why = `geometry changed (${got.fit.toFixed(2)})`; return null; }
        const m = got.states.map(pair);
        if (Math.max(...m.map(x => x.score)) < tune.minLampMatch) { why = `lamps changed (${m[0].score.toFixed(2)})`; return null; }
        F = new Field(THREE, got.pk, got.states, got.surfs);
        if (!Number.isFinite(F.max) || !Number.isFinite(F.E[0])) throw new Error('bad bake data');
        cur = { m, count: R.lights.list.length, rich: (R.bakeSeam || 0) >= 2, tagged: [], home: new Map(), f: 0, bound: -1, on: 1, shadowK: 1, clock: 0, geo: got.fit ?? 1, g: info?.game, force: null };
        for (let i = 0; i < m.length; i++) m[i].w = weigh(i).map(w => w.slice());
        cur.f = drive(cur.g);
        const [nx, ny, nz] = F.n, g = { lo: got.pk.grid.lo.slice(), cell: got.pk.grid.cell, nx, ny, nz, N: F.N };
        const ao = new Float32Array(F.N), S = got.states[0];
        for (let k = 0; k < F.N; k++) ao[k] = Math.min(1, 0.25 + (S.sky ? S.sky[k] : S.O[k]) * 1.0);
        const cal = got.pk.cal || { g0: 0.5, avg: 0.2 };
        cur.rich = (input?.seam ?? R.bakeSeam ?? 0) >= 2;
        cur.gpuGain = cur.rich && typeof input?.gain === 'function' && !!R.shared?.uVolP;
        // scale the handed-over volume to the recorded mean
        const E0 = compose(S, S.ref.map(r => [r, r, r])); let mean = 0;
        for (let k = 0; k < E0.length; k += 3) mean += lum(E0[k], E0[k + 1], E0[k + 2]);
        mean /= F.N;
        const scale = (mean > 1e-6 ? cal.avg / mean : 1 / cal.g0) * (cur.rich ? 1 : rel());
        cur.legacy = { res: { E: new Float32Array(F.N * 3), ao }, scale, g0: cal.g0, avg: cal.avg, g1: cal.g0, max: 1, bound: false };
        refresh(true);
        const avg = [0, 0, 0], LE = cur.legacy.res.E;
        for (let k = 0; k < LE.length; k += 3) { avg[0] += LE[k] / F.N; avg[1] += LE[k + 1] / F.N; avg[2] += LE[k + 2] / F.N; }
        cur.legacy.avg = lum(avg[0], avg[1], avg[2]);
        cur.legacy.g1 = cur.gpuGain ? input.gain(avg) : legacyGain(cur.legacy.avg);
        uniforms();
        // the same ceiling the renderer's encoder will choose
        const l = []; const E = cur.legacy.res.E;
        for (let k = 0; k < E.length; k += 3) { const v = Math.max(E[k], E[k + 1], E[k + 2]); if (v > 1e-4) l.push(v); }
        l.sort((a, b) => a - b); cur.legacy.max = l.length ? Math.max(0.05, l[Math.floor(l.length * 0.98)] * 1.2) : 1e-3;
        why = 'ok';
        return { g, res: cur.legacy.res, gain: null, ao: got.pk.interior ? 0.8 : 0.6 };
      } catch (e) { console.warn('bake: supply failed', e); release(); why = 'error'; return null; }
    },

    update(dt, g) {
      if (!F) return;
      cur.legacy.bound = true; cur.g = g || cur.g;
      const snap = dt <= 0 || cur.first !== false; cur.first = false;
      let dirty = false;
      const goal = drive(cur.g);
      if (goal !== cur.f) { const s = snap || R.capture ? 1 : dt * tune.blendPerS; cur.f += Math.max(-s, Math.min(s, goal - cur.f)); dirty = true; }
      cur.clock += dt;
      if (cur.clock >= tune.followStepS || snap || cur.lag) {
        const step = cur.clock; cur.clock = 0; cur.lag = false;
        if (R.lights.list.length !== cur.count) { // lamps added in play
          cur.count = R.lights.list.length;
          if (cur.m.some(M => M.lamps.includes(null))) {
            cur.m = cur.m.map((M, i) => { const N = pair(F.states[i]); N.w = M.w; N.score = M.score; return N; }); tag();
          }
        }
        // lamps that wander off lose their baked shadow
        for (const L of cur.tagged) {
          if (!L.bake || L.bake > 8) continue; const h = cur.home.get(L); if (!h) continue; R.lights.world(L);
          if (Math.hypot(L.wp.x - h.p[0], L.wp.y - h.p[1], L.wp.z - h.p[2]) > Math.max(h.tol || 0, tune.lampMoveM, F.pk.grid.cell)) L.bake = F.states[F.cur].pool ? 9 : 0;
        }
        const a = snap ? 1 : 1 - Math.exp(-Math.max(step, dt) * tune.followPerS * (R.capture ? 3 : 1));
        cur.m.forEach((M, i) => {
          const w = weigh(i);
          for (let j = 0; j < w.length; j++) for (let c = 0; c < 3; c++) {
            const d = w[j][c] - M.w[j][c];
            if (Math.abs(d) > tune.followEps * Math.max(0.2, w[j][c])) { M.w[j][c] += d * a; dirty = true; cur.lag = true; }
          }
        });
      }
      if (dirty) refresh(false); else uniforms();
    },
    // Forces the blend between two baked states (0..1), or null to follow the game again.
    blend(f) { if (cur) { cur.force = f; if (f != null) { cur.f = f; refresh(true); } } },
    // Shows or hides baked light, for comparison.
    show(on) { if (cur) { cur.on = on ? 1 : 0; uniforms(); } },
    sync() { if (cur) { cur.first = true; tag(); api.update(0, cur.g); } },

    // Light arriving at a point: { E, dir, ao, key }.
    sample(pos, n) {
      if (!F) return null;
      const [x, y, z] = pos.isVector3 ? [pos.x, pos.y, pos.z] : pos, s = F.sample(x, y, z);
      const l = Math.hypot(...s.d), dir = l > 1e-4 ? s.d.map(v => v / l) : [0, 1, 0];
      const k = cur.k * (n ? Math.max(0, 1 + s.d[0] * n[0] + s.d[1] * n[1] + s.d[2] * n[2]) : 1);
      let key = null, best = 0; const c = [0, 0, 0];
      for (const L of R.lights.list) {
        if (!usable(L)) continue; lampColor(L, c); if (!(c[0] + c[1] + c[2] > 0)) continue;
        const dx = L.wp.x - x, dy = L.wp.y - y, dz = L.wp.z - z, d = Math.hypot(dx, dy, dz); if (d > L.obj.distance) continue;
        const w = lum(c[0], c[1], c[2]) / (d * d + 0.16) * api.visible(L, [x, y, z]);
        if (w > best) { best = w; key = { dir: [dx / d, dy / d, dz / d], color: c.map(v => v / (d * d + 0.16)), lamp: L }; }
      }
      return { E: s.E.map(v => v * k), dir, strength: Math.min(1, l / 2), ao: s.open, key };
    },
    visible(L, pos) {
      L = L?.light || L; if (!F || !L?.bake || L.bake > 8) return 1;
      const p = pos.isVector3 ? [pos.x, pos.y, pos.z] : pos; return F.vis(L.bake - 1, p[0], p[1], p[2]);
    },
    clear() { release(); got = null; pending = null; info = null; },
    dispose() { api.clear(); cache.clear(); blank3.dispose(); blank2.dispose(); },
  };
  return api;
}
