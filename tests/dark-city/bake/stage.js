// Builds the game's sets without their cast, watches what changes while each scene plays, and
// exports geometry, surface colour, emission, lamps, sun and sky for the offline tracer.
import { Sampler, soup, isLit } from './sample.js';
import { signature, solidMeshes } from '/games/dark-city/js/bake/signature.js';

const G = '/games/dark-city/js/', Q = new URLSearchParams(location.search);
const [{ createRenderer }, { createFx }, { createProps }, { createAudio }, { Stage }, { Game, botInput }, { sets, story }, { lines }, { rng }, { solve }] =
  await Promise.all(['gfx/index.js', 'fx/index.js', 'props/index.js', 'audio/index.js', 'view/stage.js', 'core/game.js', 'story/content.js', 'story/index.js', 'core/util.js', 'gfx/bake.js'].map(m => import(G + m)));
let META = { env: {} }; try { ({ META } = await import(G + 'gfx/meta.js')); } catch { /* sky falls back to ambient */ }

const R = await createRenderer(document.querySelector('canvas'), { quality: Q.get('q') || 'high', capture: true, settings: { shake: 0, flash: 1, motion: 1 } });
const T = R.THREE;
R.resize(320, 180);
const [fx, props] = await Promise.all([createFx(R), createProps(R)]);
const nobody = { preload: async () => {}, create: async () => null, crowd: async () => null, crowdCap: 0, trim() {}, dispose() {} };
let input = null, live = null;
const baker = {
  async load() {}, async prepare() {}, update() {}, clear() {},
  supply(i) {
    input = i;
    // what the live solve would have given, to calibrate against
    const t0 = performance.now();
    const res = solve(i.grid, i.lights.slice(0, R.q.level >= 3 ? 48 : 20), i.opts);
    const g = i.grid, avg = [0, 0, 0]; let ao = 0; const l = [];
    for (let k = 0; k < g.N; k++) { for (let c = 0; c < 3; c++) avg[c] += res.E[k * 3 + c] / g.N; ao += res.ao[k] / g.N; l.push(res.E[k * 3] * 0.2126 + res.E[k * 3 + 1] * 0.7152 + res.E[k * 3 + 2] * 0.0722); }
    l.sort((a, b) => a - b);
    live = { avg, ao, p50: l[l.length >> 1], p90: l[Math.floor(l.length * 0.9)], ms: performance.now() - t0, grid: { lo: g.lo, cell: g.cell, n: [g.nx, g.ny, g.nz] }, res };
    return { g, res };
  },
};
R.baker = baker;
const stage = new Stage(R, { cast: nobody, fx, props, audio: createAudio({ capture: true }), baker });
const sampler = new Sampler(R);
const draw = R.render; let lastFrame = null; R.render = o => { lastFrame = o; };

let g = null;
const r4 = v => +(+v).toFixed(4), r3 = a => Array.from(a, r4);

async function load(ch, sc, beat = 0) {
  Math.random = rng(7); input = live = null;
  g = new Game({ sets, lines, voice: { dur: () => 2.5, say() {}, stop() {} }, seed: 7, deft: true });
  const si = typeof sc === 'number' ? sc : story[ch].scenes.findIndex(s => s.id === sc);
  g.start(story[ch], { scene: si, beat });
  stage.time = 0; stage.rig.override = null; stage.rig.mode = 'follow';
  await stage.load(g);
  stage.fadeIn = 0;
  return g;
}
function tick(dt, play = true) {
  if (play && !g.leaving) { g.update(dt, botInput(g)); for (const e of g.events.splice(0)) if (e.type === 'shatter' || e.type === 'resync') stage.handle(e); }
  stage.frame(dt, null, 16 / 9);
}
const shown = o => { for (; o; o = o.parent) { if (!o.visible) return false; if (o === R.scene) return true; } return false; };
const attached = o => { for (; o; o = o.parent) if (o === R.scene) return true; return false; };

// ---------------------------------------------------------------- what belongs to the set
function excluded(o) {
  const u = o.userData || {};
  return u.fx || u.fxOwn || u.figure || u.cast || u.gfx === false || u.contact || u.bake === false || /^(fx|figure:|crowd|contacts)/.test(o.name || '') || o === stage.cityView?.root;
}
function kindOf(o) {
  if (!o.isMesh || o.isSkinnedMesh || o.isBatchedMesh || !o.geometry?.attributes?.position) return null;
  const m = [].concat(o.material)[0]; if (!m || m.visible === false) return null;
  const u = m.userData || {}, ou = o.userData || {};
  if (u.decal || u.gfx === false || ou.contact) return null;
  if (m.blending === T.AdditiveBlending || (m.transparent && m.blending !== T.NormalBlending)) return null;
  if (!(isLit(m) || m.isMeshBasicMaterial)) return null;
  if (/crowd|worker|people/i.test(String(u.ext || '')) || u.city) return null;
  if (m.transparent) {
    if (u.lib === 'glass' || u.props || m.transmission > 0) return null;
    if (!(m.opacity > 0.5) || m.polygonOffset) return null;
    return 'clear';
  }
  if (m.isMeshBasicMaterial) return 'glow';
  if (ou.noBake && !ou.noShadow && !u.props && !m.polygonOffset) return null;
  return 'solid';
}
function collect() {
  const out = [], things = new Map(), keys = new Map(); for (const [n, r] of stage.things) things.set(r.g, n);
  const visit = (o, ctx) => {
    if (excluded(o)) return;
    let c = ctx;
    if (things.has(o)) c = { ...c, thing: things.get(o) };
    if (o.userData?.dynamic && !c.dyn) c = { ...c, dyn: true };
    if (o.userData?.id && o.userData.parts) c = { ...c, prop: o.userData.id };
    if (/^clutter_/.test(o.name)) c = { ...c, clutter: true };
    if (/^vehicle:/.test(o.name)) c = { ...c, vehicle: true };
    const k = kindOf(o);
    if (k) { const base = `${c.thing || ''}|${o.name}|${o.geometry.attributes.position.count}|${o.parent?.name || ''}`, n = keys.get(base) || 0; keys.set(base, n + 1); out.push({ o, k, ...c, key: `${base}#${n}` }); }
    for (const ch of o.children) visit(ch, c);
  };
  visit(R.world, {});
  return out;
}
function lampOk(L) {
  if (L.flash || L.bounce === false || L.rig || L.fill || L.obj.userData.rig || L.obj.userData.fxOwn || L.obj.userData.bake === false || L.bake === false) return false;
  for (let p = L.obj.parent; p && p !== R.world; p = p.parent) { if (p === R.scene || p.userData.fx || p.userData.figure || p === stage.cityView?.root) return false; }
  return attached(L.obj);
}
const lampCol = L => (L.dynamic ? L.obj.color.toArray() : R.lights.colour(L, []).slice());
function lampNow(L) {
  R.lights.world(L);
  const on = shown(L.obj) && L.obj.intensity > 0;
  return { i: on ? L.obj.intensity : 0, p: L.wp.toArray(), d: L.wd.toArray(), c: lampCol(L) };
}
function thingOf(o) { for (const [n, r] of stage.things) for (let p = o; p; p = p.parent) if (p === r.g) return n; return null; }
const box = new T.Box3(), ctr = new T.Vector3();
function centre(o) {
  const gm = o.geometry; if (!gm.boundingBox) gm.computeBoundingBox();
  box.copy(gm.boundingBox).applyMatrix4(o.matrixWorld); box.getCenter(ctr);
  const e = o.matrixWorld.elements;
  return [ctr.x, ctr.y, ctr.z, e[0], e[1], e[2], e[4], e[5], e[6], Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z)];
}

// ---------------------------------------------------------------- watching a scene
async function observe(ch, sc, o = {}) {
  await load(ch, sc, 0);
  R.world.updateMatrixWorld(true);
  const b = (R.set.bounds || g.kit.bounds).map(v => +v.toFixed(3));
  const sig = Array.from(signature(solidMeshes(R.world), b));
  tick(1 / 30);
  const lamps = new Map(), meshes = new Map(), frames = [];
  const dt = 1 / 15, every = o.every || 1, limit = o.limit || 300;
  let t = 0, next = 0;
  const snap = () => {
    R.world.updateMatrixWorld(true);
    const f = frames.length;
    for (const L of R.lights.list) {
      if (!lampOk(L)) continue;
      let r = lamps.get(L); if (!r) lamps.set(L, r = { s: new Array(f).fill(null), thing: thingOf(L.obj), d: describe(L) });
      const n = lampNow(L); if (n.i > 0 && !r.lit) { r.lit = true; r.d = describe(L); }
      r.s.push(n);
    }
    for (const r of lamps.values()) while (r.s.length <= f) r.s.push(null);
    for (const m of collect()) {
      let r = meshes.get(m.o); if (!r) meshes.set(m.o, r = { ...m, s: new Array(f).fill(null) });
      r.s.push(shown(m.o) ? centre(m.o) : null);
    }
    for (const r of meshes.values()) while (r.s.length <= f) r.s.push(null);
    const th = {}; for (const n in g.things) th[n] = [r4(g.things[n].v), g.things[n].show ? 1 : 0];
    const vista = {}; for (const k in g.vista || {}) if (typeof g.vista[k] === 'number') vista[k] = r4(g.vista[k]);
    frames.push({ t: r4(t), beat: g.bi, look: g.look, th, cam: r3(stage.rig.pos), at: r3(stage.rig.at), who: [...g.actors.values()].filter(a => a.show).slice(0, 12).map(a => r3(a.p)), vista });
  };
  snap(); next = every;
  while (!g.leaving && t < limit) { tick(dt); t += dt; if (t >= next) { snap(); next += every; } }
  snap();
  const L = [...lamps].map(([l, r]) => ({ ...r.d, thing: r.thing, s: r.s.map(s => s && [r4(s.i), ...r3(s.p), ...r3(s.c), ...(l.spot ? r3(s.d) : [])]) }));
  // per mesh: how far it travels and when it shows
  const M = []; let still = 0;
  for (const r of meshes.values()) {
    const seen = r.s.filter(Boolean); if (!seen.length) continue;
    const a = seen[0]; let mv = 0, rot = 0;
    const track = r.s.map(s => {
      if (!s) return null;
      const d = Math.hypot(s[0] - a[0], s[1] - a[1], s[2] - a[2]), q = Math.hypot(s[3] - a[3], s[4] - a[4], s[5] - a[5], s[6] - a[6], s[7] - a[7], s[8] - a[8]) + Math.abs(s[9] - a[9]) / Math.max(a[9], 0.1);
      mv = Math.max(mv, d); rot = Math.max(rot, q);
      return +(d + q * a[9] * 0.5).toFixed(2);
    });
    if (mv < 0.05 && rot < 0.08 && seen.length === r.s.length) { still++; continue; }
    M.push({ key: r.key, thing: r.thing || null, kind: r.k, size: r4(Math.max(...seen.map(s => s[9]))), at: r3(a.slice(0, 3)), mv: r4(mv), rot: r4(rot), vis: r4(seen.length / r.s.length), dyn: !!r.dyn, track });
  }
  return { v: 4, set: g.setId, opts: g.scene.opts || {}, interior: !!R.set.interior, bounds: b, look: frames[0].look, sig, frames, lamps: L, meshes: M, still, ended: !!g.leaving, live: !!input };
}
function describe(L) {
  const Ls = R.lights, d = { spot: !!L.spot, range: r4(Math.max(0.1, L.obj.distance || 50)), shadow: !!L.shadow, flicker: L.flicker || 0, priority: L.priority || 0,
    bounce: typeof L.bounce === 'number' ? L.bounce : 1, dyn: !!L.dynamic, near: L.near ?? null, haze: L.haze ?? 1, raw: r3(L.obj.color.toArray()) };
  if (L.spot) {
    const co = Ls.coneCos(L), a = Math.acos(co);
    d.cos = r4(co); d.cosIn = r4(Math.cos(a * (1 - Math.max(0.01, L.obj.penumbra))));
    if (L.gobo) { d.gobo = r3(Ls.gobo(L, new T.Vector4()).toArray()); if (L.size && (L.through || L.at)) d.through = r4(L.gd); }
  }
  return d;
}

// ---------------------------------------------------------------- exporting one state
async function sky() {
  const L = R.lookDef || {}, e = R.set?.env, name = (typeof e === 'string' ? e : e?.map || e?.hdri || e?.env) || L.env, info = META.env?.[name];
  if (!info) return null;
  try {
    const img = new Image(); img.src = `/games/dark-city/assets/gfx/env/${name}.webp`; await img.decode();
    const W = 64, H = 32, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(img, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H).data, out = [], sd = R.shared.uSunDir.value;
    const rot = info.sky ? info.u - (Math.atan2(sd.z, sd.x) / (Math.PI * 2) + 0.5) : 0, tint = L.envTint || [1, 1, 1], sat = L.envSat ?? 1;
    const lum = a => a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722, l0 = lum(info.avg), avg = info.avg.map((v, i) => (l0 + (v - l0) * sat) * tint[i]);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const u = (((i + 0.5) / W + rot) % 1 + 1) % 1, p = (j * W + Math.min(W - 1, Math.floor(u * W))) * 4;
      let c3 = [0, 1, 2].map(k => (d[p + k] / 255) ** 2 * info.range); const l = lum(c3);
      c3 = c3.map((v, k) => Math.max(0, (l + (v - l) * sat) * tint[k]));
      const y = Math.cos((j + 0.5) / H * Math.PI);
      if (info.sky && y < 0) { const w = Math.min(1, -y / 0.1); c3 = c3.map((v, k) => v + (avg[k] * [0.3, 0.28, 0.25][k] - v) * w); }
      out.push(...c3.map(v => +(v * (L.envI ?? 1)).toFixed(5)));
    }
    return { name, w: W, h: H, data: out, avg: r3(avg), envI: L.envI ?? 1 };
  } catch { return null; }
}

// o: { ch, sc, beat, t, set: {thing: v}, show: {thing: bool}, moving: [keys], edge }
async function capture(o) {
  await load(o.ch, o.sc, o.beat || 0);
  tick(1 / 30);
  for (let t = 0; t < (o.t || 0) && !g.leaving; t += 1 / 15) tick(1 / 15);
  for (const n in o.set || {}) if (g.things[n]) g.things[n].v = o.set[n];
  for (const n in o.show || {}) if (g.things[n]) g.things[n].show = o.show[n];
  for (let i = 0; i < (o.settle ?? 20); i++) tick(1 / 10, false);
  await R.ready?.();
  R.world.updateMatrixWorld(true);
  const b = (R.set.bounds || g.kit.bounds).slice(), ins = !!R.set.interior;
  const size = Math.max(b[3] - b[0], b[5] - b[2]), edge = o.edge || Math.min(4, Math.max(0.5, size / 16));
  const moving = new Set(o.moving || []), skip = new Set(o.skip || []);
  const eye = Array.isArray(R.set.env?.probe) ? R.set.env.probe : [(b[0] + b[3]) / 2, b[1] + 1.6, (b[2] + b[5]) / 2];
  const pad = ins ? Math.max(6, size * 0.3) : 30, items = [], meshes = [];
  const list = collect();
  for (const m of list) {
    const ob = m.o; if (!shown(ob)) continue;
    const key = m.key; if (skip.has(key) || (m.thing && skip.has('thing:' + m.thing))) continue;
    const gm = ob.geometry; if (!gm.boundingBox) gm.computeBoundingBox();
    if (!ob.isInstancedMesh) {
      box.copy(gm.boundingBox).applyMatrix4(ob.matrixWorld);
      if (box.max.x < b[0] - pad || box.min.x > b[3] + pad || box.max.z < b[2] - pad || box.min.z > b[5] + pad || box.max.y < b[1] - pad || box.min.y > b[4] + pad * 2) continue;
    }
    const mats = [].concat(ob.material), groups = Array.isArray(ob.material) && gm.groups.length ? gm.groups : [null];
    for (const grp of groups) {
      const mat = mats[grp ? grp.materialIndex : 0]; if (!mat || !(isLit(mat) || mat.isMeshBasicMaterial)) continue;
      const inst = ob.isInstancedMesh ? Math.min(ob.count, 400) : 0;
      if (ob.isInstancedMesh && !inst) continue;
      const S = soup(gm, ob.matrixWorld, inst ? edge * 3 : m.clutter ? 1e9 : edge, 40000, grp);
      if (!S.nv) continue;
      const ext = String(mat.userData.ext || '');
      const id = meshes.length;
      meshes.push({ name: ob.name || mat.name || '', mat: mat.userData.lib || mat.name || '', ext, kind: m.k, thing: m.thing || null, prop: m.prop || null, key,
        dyn: !!m.dyn, moving: moving.has(key) || (!!m.thing && moving.has('thing:' + m.thing)), clutter: !!m.clutter, vehicle: !!m.vehicle, two: mat.side === T.DoubleSide, back: mat.side === T.BackSide,
        cast: !!ob.castShadow, noshadow: !!(ob.userData.noShadow || mat.userData.noShadow), cut: mat.alphaTest > 0 || m.k === 'clear' || /cutout/.test(mat.name),
        mirror: !!ob.userData.mirror || mat.userData.lib === 'mirror', tris: S.nv / 3 * (inst || 1), inst });
      items.push({ id, obj: ob, mat, S, inst, cut: meshes[id].cut, wantPos: !!ext && !mat.userData.props });
    }
  }
  // small triangles need fewer samples
  const big = [], small = [];
  for (const it of items) {
    const W = it.S.W; let a = 0;
    for (let i = 0; i < W.length; i += 9) { const ux = W[i + 3] - W[i], uy = W[i + 4] - W[i + 1], uz = W[i + 5] - W[i + 2], vx = W[i + 6] - W[i], vy = W[i + 7] - W[i + 1], vz = W[i + 8] - W[i + 2]; a += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; }
    meshes[it.id].area = r4(a * (it.inst || 1));
    (a / (W.length / 9) > 0.01 || meshes[it.id].cut || it.wantPos ? big : small).push(it);
  }
  sampler.run(big, 6, eye); sampler.run(small, 3, eye);

  const N = items.reduce((s, it) => s + it.out.length / 8, 0);
  const P = new Float32Array(N * 9), A = new Float32Array(N * 8), I = new Uint32Array(N);
  const M4 = new T.Matrix4(), IM = new T.Matrix4(), v = new T.Vector3();
  let n = 0;
  for (const it of items) {
    const me = meshes[it.id], nt = it.S.nv / 3, inst = it.inst || 1;
    if (it.ok && !it.cut && !it.wantPos && !me.ext) { // a plain solid that drew nothing was not read
      let c = 0; for (let i = 3; i < it.out.length; i += 8) c += it.out[i];
      if (c <= 0) it.ok = false;
    }
    if (!it.ok) { me.guess = true; const c = R.albedoOf ? R.albedoOf(it.mat) : [0.3, 0.3, 0.3]; const em = it.mat.emissive ? it.mat.emissive.toArray().map(x => x * it.mat.emissiveIntensity) : [0, 0, 0];
      for (let i = 0; i < nt * inst; i++) it.out.set([...c, 1, ...em, it.mat.metalness || 0], i * 8); }
    const flip = (it.obj.matrixWorld.determinant() < 0) !== me.back;
    for (let k = 0; k < inst; k++) {
      let src = it.S.W, off = 0;
      if (it.wantPos && it.ok) { src = it.P; off = k * nt * 9; }
      else if (it.inst) {
        it.obj.getMatrixAt(k, IM); M4.multiplyMatrices(it.obj.matrixWorld, IM); src = new Float32Array(nt * 9);
        for (let i = 0; i < nt * 3; i++) { const q = i * it.S.stride + it.S.po; v.set(it.S.buf[q], it.S.buf[q + 1], it.S.buf[q + 2]).applyMatrix4(M4).toArray(src, i * 3); }
      }
      for (let t = 0; t < nt; t++, n++) {
        const s = off + t * 9, d = n * 9;
        for (let c = 0; c < 3; c++) { P[d + c] = src[s + c]; P[d + 3 + c] = src[s + (flip ? 6 : 3) + c]; P[d + 6 + c] = src[s + (flip ? 3 : 6) + c]; }
        const q = (k * nt + t) * 8; for (let c = 0; c < 8; c++) A[n * 8 + c] = it.out[q + c];
        I[n] = it.id;
      }
    }
  }
  const lamps = [];
  for (const L of R.lights.list) { if (!lampOk(L)) continue; const s = lampNow(L); lamps.push({ ...describe(L), thing: thingOf(L.obj), i: r4(s.i), i0: r4(L.h?.i ?? L.h?.base ?? L.obj.intensity), p: r3(s.p), d: r3(s.d), c: r3(s.c) }); }
  const S = R.shared, look = R.lookDef || {}, col = u => (u ? r3(u.value.toArray()) : [0, 0, 0]);
  const th = {}; for (const k in g.things) th[k] = [r4(g.things[k].v), g.things[k].show ? 1 : 0];
  const meta = {
    set: g.setId, opts: g.scene.opts || {}, ch: o.ch, sc: g.scene.id, beat: g.bi, interior: ins, bounds: b, liveBounds: input?.bounds || b, env: typeof R.set.env === 'object' ? R.set.env : { map: R.set.env },
    look: { id: g.look || R.look, lamps: look.lamps, bounce: look.bounce, night: look.night, exp: look.exp, envI: look.envI, inFill: look.inFill, meter: look.meter, amb: look.amb, gnd: look.gnd },
    gain: (R.lights.gain ?? 1) * (R.tune?.lightGain ?? 1), bounceGain: R.tune?.bounceGain ?? 0.6, bounceCap: R.tune?.bounceCap ?? 0.22, amb: col(S.uSkyAmb), gnd: col(S.uGndAmb), fall: [R.tune?.lightDecay ?? 2, R.tune?.lightNearM ?? 0.4],
    sun: R.key && R.key.intensity > 0.01 ? { dir: r3(S.uSunDir.value.toArray()), c: col(S.uSunCol) } : null,
    sky: await sky(), probe: eye, things: th, meshes, lamps, tris: N,
    marks: Object.values(g.kit.marks).filter(m => !m.b).map(m => r3(m.p)),
    shots: Object.entries(g.kit.shots).filter(([, s]) => s.pos && s.at).map(([k, s]) => ({ k, pos: r3(s.pos), at: r3(s.at), fov: s.fov || 50 })),
    walk: g.world.bounds || null,
    city: g.city ? g.city.list.filter(c => c.h > 0.5).map(c => [c.x, c.y, c.z, c.w, c.h, c.d, c.yaw || 0, c.tunable ? 1 : 0].map(r4)) : [],
    live: live && { avg: r3(live.avg), ao: r4(live.ao), p50: r4(live.p50), p90: r4(live.p90), ms: Math.round(live.ms), grid: live.grid, volP: r3(S.uVolP.value.toArray()) },
  };
  const post = (name, body) => fetch(`${o.sink}/${name}`, { method: 'POST', body });
  await post('scene.json', JSON.stringify(meta)); await post('pos.f32', P); await post('attr.f32', A); await post('mesh.u32', I);
  return { tris: N, meshes: meshes.length, lamps: lamps.length, guessed: meshes.filter(m => m.guess).map(m => m.name + ':' + m.ext) };
}

window.cap = { R, stage, observe, capture, load, tick, get g() { return g; }, draw: () => draw({ ...lastFrame, cut: true }) };
window.ready = true;
