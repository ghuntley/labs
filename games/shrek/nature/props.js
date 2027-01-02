// Shared set props and clutter models, built by tests/shrek/nature/build_props.py.
import * as THREE from '../vendor/three.module.min.js';
import { readPack, decodePart } from './pack.js';
import { random, hash, clamp } from '../engine/math.js';
import { HAND_PROPS } from '../engine/vocab.js';

const ALIAS = { keg: 'barrel', box: 'crate', desk: 'table', wagon: 'cart', cage_cart: 'cage_wagon', fire: 'campfire', bonfire: 'campfire', torch: 'torch_post', signpost: 'sign', hay: 'haybale', bale: 'haybale', pot_big: 'cauldron', treasure: 'chest', flag: 'banner', rock: 'rock_big', boulder: 'rock_big', log: 'log_bench', tankard: 'mug', cup: 'mug', chains: 'chain_pile', chain: 'chain_pile', skeleton: 'bones', armor: 'armor_empty', armour: 'armor_empty', suit_of_armor: 'armor_empty', golden_onion: 'keepsake' };
const SMALL = new Set(['mug', 'plate', 'bottle', 'candle', 'lantern']);
const HELD = new Set(HAND_PROPS);

// How each movable part answers prop.state 0..1.
const MOVES = { lid: ['x', -1.9], door: ['y', -1.9] };
// flame light per effect: [colour, intensity, range]
const GLOW = { campfire: [0xff8a3a, 30, 16], torch: [0xff9040, 12, 12], candle: [0xffa850, 2, 6] };

export function createProps(R, { flora } = {}) {
  const packs = {}, loading = {}, geos = new Map(), mats = new Map(), lit = new Set();
  let clock = 0;

  const load = (n = 'props') => (loading[n] ||= R.assets.bytes(`assets/nature/${n}.bin`).then(readPack).then(p => (packs[n] = p)));

  function material(id, o = {}) {
    const key = id + '|' + (o.color ?? '');
    if (mats.has(key)) return mats.get(key);
    let m;
    const std = (p, kind) => { const s = new THREE.MeshStandardMaterial({ vertexColors: true, ...p }); if (kind) R.surface(s, { finish: { kind, weather: .1, macro: .1 } }); return s; };
    if (id === 'paint') m = std({ roughness: .7 }, 'plain');
    else if (id === 'gloss') m = std({ roughness: .22 }, 'polish');
    else if (id === 'glow') m = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(4, 3.2, 2.4) });
    else if (id === 'glass') m = new THREE.MeshStandardMaterial({ color: 0xffe8c0, roughness: .08, metalness: 0, transparent: true, opacity: .22, depthWrite: false, side: THREE.DoubleSide });
    else if (id === 'ember') {
      m = new THREE.MeshStandardMaterial({ color: 0x1a0c08, roughness: .9 });
      R.shade(m, 'ember', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `{
        float e = texture2D(gNoise, gWP.xz * 2.3 + gWP.y).g * .6 + texture2D(gNoise, gWP.zy * 5. + gSun.w * .03).r * .4;
        float pulse = .75 + .25 * sin(gSun.w * 2.3 + e * 9.);
        totalEmissiveRadiance = mix(vec3(1., .12, .01), vec3(1., .5, .1), smoothstep(.5, .7, e)) * smoothstep(.35, .65, e) * 4. * pulse; }`); });
    } else if (id === 'gilt') {
      m = new THREE.MeshStandardMaterial({ color: 0xffc040, vertexColors: true, metalness: 1, roughness: .28, envMapIntensity: 1.6 });
      R.shade(m, 'gilt', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `{
        float fr = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.5);
        float sweep = smoothstep(.9, 1., sin(gWP.y * 9. + gWP.x * 5. - gSun.w * 3.));
        totalEmissiveRadiance = diffuseColor.rgb * (.12 + fr * .9 + sweep * .8) + vec3(.25, .12, .02) * (.5 + .5 * normal.y); }`); });
    } else if (id === 'banner') {
      m = R.material('cloth', { color: '#ffffff', vertexColors: true, side: 'double', weather: 0, _p: 'banner' + (o.color ?? '') });
      const tex = bannerTexture(o.color);
      R.shade(m, 'banner', sh => { sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform sampler2D bTex;\nvoid main() {').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= texture2D(bTex, vSUv).rgb;'); }, { bTex: { value: tex } });
    } else {
      const tint = ['cloth', 'linen', 'velvet', 'silk', 'canvas'].includes(id);
      const lib = id === 'canvas' ? 'linen' : id;
      const opt = { vertexColors: true, weather: .15, _p: 1 };
      if (tint) opt.color = o.color ?? '#ffffff';
      if (id === 'canvas') opt.side = 'double';
      if (/wood|iron|stone|bark|rock/.test(id)) opt.pom = .5;
      if (id === 'wood_beam') { opt.scale = .7; opt.color = [1.45, 1.3, 1.15]; }
      if (id === 'wood_rough') { opt.scale = .7; opt.color = [1.2, 1.15, 1.1]; }
      m = R.material(lib, opt);
    }
    if (m.isMeshStandardMaterial && id !== 'glass') R.shade(m, 'propao', sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aWind; varying vec2 vPW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPW = aWind.xw;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPW;')
        .replace('#include <lights_fragment_begin>', `gOcc = vPW.y; gSelf *= mix(.55, 1., vPW.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + .02, vPW.x * .5);
          #include <lights_fragment_begin>`);
    });
    mats.set(key, m); return m;
  }

  function geometry(pack, id) {
    const key = pack + '/' + id; if (geos.has(key)) return geos.get(key);
    const P = packs[pack], meta = P?.meta[id]; if (!meta) return null;
    const parts = meta.parts.map(pp => {
      const d = decodePart(P.body, pp), [grp, mat] = d.mat.includes(':') ? d.mat.split(':') : ['', d.mat];
      const piv = grp && meta.pivots?.[grp];
      if (piv) for (let i = 0; i < d.pos.length; i += 3) { d.pos[i] -= piv[0]; d.pos[i + 1] -= piv[1]; d.pos[i + 2] -= piv[2]; }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
      g.setAttribute('color', new THREE.BufferAttribute(d.col, 3)); g.setAttribute('aWind', new THREE.BufferAttribute(d.wind, 4, true)); g.setIndex(new THREE.BufferAttribute(d.index, 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      return { grp, mat, g, d };
    });
    const size = meta.size || [meta.hi[0] - meta.lo[0], meta.hi[1] - Math.max(0, meta.lo[1]), meta.hi[2] - meta.lo[2]];
    const e = { parts, meta, size }; geos.set(key, e); return e;
  }

  async function make(name, p = {}) {
    if (!name) return null;
    const data = p.data || {};
    let id = name;
    if (p.held && HELD.has(name)) return null;
    if (id === 'rock_big' || ALIAS[id] === 'rock_big') return rock(p);
    await load();
    let pack = 'props';
    if (!packs.props.meta[id]) {
      if (ALIAS[id] && !HELD.has(id)) id = ALIAS[id];
      else if (id.startsWith('c_') || data.clutter) { await load('clutter'); id = id.replace(/^c_/, ''); pack = 'clutter'; }
      else return null;
    }
    const G = geometry(pack, id); if (!G) return null;
    const { meta } = G, root = new THREE.Group(), body = new THREE.Group(); root.name = id; root.add(body);
    const groups = {}, color = data.color ?? p.color;
    const small = Math.max(...G.size) < .5;
    for (const part of G.parts) {
      const m = new THREE.Mesh(part.g, material(part.mat, color !== undefined && /cloth|velvet|canvas|banner/.test(part.mat) ? { color } : {}));
      m.castShadow = !/glass|glow/.test(part.mat) && R.q.level >= 1 && !(small && R.q.level < 3); m.receiveShadow = true;
      if (part.grp) { let g = groups[part.grp]; if (!g) { g = groups[part.grp] = new THREE.Group(); g.name = part.grp; g.position.fromArray(meta.pivots[part.grp]); body.add(g); } g.add(m); } else body.add(m);
    }
    const k = fit(id, G.size, p);
    if (meta.tile && p.size && !isDefault(p.size) && p.size[0] > G.size[0] * 1.5) {
      // fences repeat instead of stretching
      const n = Math.round(p.size[0] / meta.tile), sx = p.size[0] / (n * meta.tile);
      const proto = body.clone(); body.clear();
      for (let i = 0; i < n; i++) { const c = proto.clone(); c.position.x = (i - (n - 1) / 2) * meta.tile; body.add(c); }
      k.set(sx, clamp(p.size[1] / G.size[1], .6, 1.8), 1);
    }
    if (data.scale) k.multiplyScalar(data.scale);
    body.scale.copy(k);
    const U = root.userData;
    Object.assign(U, { prop: id, size: G.size.map((v, i) => v * k.getComponent(i)), surface: meta.surface, parts: groups });
    if (meta.seat) U.seat = meta.seat * k.y;

    const movers = Object.entries(groups).filter(([g]) => MOVES[g]);
    if (movers.length) U.set = st => { const v = typeof st === 'number' ? st : st ? 1 : 0; for (const [g, o] of movers) o.rotation[MOVES[g][0]] = MOVES[g][1] * v; };

    if (meta.flame) flame(root, body, meta, data, k);
    if (meta.face && (data.text || p.text)) sign(body, meta.face, data.text || p.text, data);
    if (meta.cloth) cloth(root, body, groups.cloth, meta.cloth, data, color, k);

    if (id === 'keepsake') {
      const s = p.size && !isDefault(p.size) ? clamp(p.size[1] / .4, .7, 2.5) : 1; body.scale.setScalar(s);
      let t = (hash(p.id || 'k') % 100) / 10; const halo = haloSprite(); halo.scale.setScalar(.9 * s); root.add(halo);
      U.update = dt => { t += dt; body.position.y = .6 + Math.sin(t * 2.2) * .06; body.rotation.y = t * 1.6; body.rotation.z = Math.sin(t * 1.3) * .12; halo.position.y = body.position.y; halo.material.opacity = .5 + Math.sin(t * 3) * .12; };
      U.update(0);
    } else if (id === 'ball') {
      const s = p.size && !isDefault(p.size) ? p.size[0] / .25 : 1; body.scale.setScalar(s);
      U.update = dt => { body.rotation.x += dt * 9; body.rotation.z += dt * 4; };
    } else if (data.glow) {
      const halo = haloSprite(); const h = U.size[1]; halo.position.y = h / 2; halo.scale.setScalar(Math.max(.6, Math.max(...U.size) * 1.8)); root.add(halo);
      let t = 0; const prev = U.update; U.update = (dt, pr) => { prev?.(dt, pr); t += dt; halo.material.opacity = .35 + Math.sin(t * 3) * .1; };
    }
    return root;
  }

  async function rock(p) {
    await flora.need(['boulder']);
    const v = (p.data?.variant ?? hash(p.id || 'rock')) % 4, o = flora.single('boulder', { variant: v, moss: p.data?.moss, mat: p.data?.mat });
    const M = flora.variants('boulder')[v][0], size = [M.hi[0] - M.lo[0], M.hi[1], M.hi[2] - M.lo[2]];
    const root = new THREE.Group(); root.name = 'rock_big'; root.add(o);
    const k = p.size && !isDefault(p.size) ? new THREE.Vector3(p.size[0] / size[0], p.size[1] / size[1], p.size[2] / size[2]) : new THREE.Vector3(1, 1, 1);
    o.scale.copy(k); o.position.set(-(M.hi[0] + M.lo[0]) / 2 * k.x, 0, -(M.hi[2] + M.lo[2]) / 2 * k.z);
    Object.assign(root.userData, { prop: 'rock_big', size: size.map((s, i) => s * k.getComponent(i)), surface: 'stone' });
    return root;
  }

  // Flames ride on the prop through fx emitters, started on the first update.
  function flame(root, body, meta, data, k) {
    const U = root.userData, at = new THREE.Vector3().fromArray(meta.flame).multiply(k);
    U.flame = at.toArray();
    const spots = (meta.flames || [meta.flame]).map(f => new THREE.Vector3().fromArray(f));
    if (data.lit === false || data.fire === false) { U.lit = false; }
    const F = { root, hs: [], light: null, seen: clock, on: data.lit !== false && data.fire !== false };
    const w = new THREE.Vector3();
    const stop = () => { F.hs.forEach(h => h.stop()); F.hs = []; F.light?.remove(); F.light = null; lit.delete(F); };
    F.stop = stop;
    const prev = U.set;
    U.set = (st, pr) => { prev?.(st, pr); if (st === 'off' || st === 'out' || pr?.data?.lit === false) { F.on = false; stop(); } else if (st === 'on' || st === 'lit' || pr?.data?.lit === true) F.on = true; U.lit = F.on; };
    U.lit = F.on; U.light = on => U.set(on ? 'on' : 'off');
    U.update = () => {
      F.seen = clock;
      if (!F.on) return;
      if (!root.visible) { if (F.hs.length || F.light) stop(); return; }
      root.updateWorldMatrix(true, false); body.updateMatrixWorld(true);
      const s = k.y * root.scale.y;
      if (!F.hs.length && !F.light) {
        lit.add(F);
        const many = spots.length > 1;
        if (R.fx) spots.forEach((sp, i) => { if (many && R.q.level < 2 && i % 2) return; F.hs.push(R.fx.emit(meta.fx, { pos: body.localToWorld(w.copy(sp)).toArray(), scale: s * (data.flame || 1) * (root.name === 'lantern' ? 1.3 : 1), keep: true, light: many || data.light === false ? false : undefined, color: data.flameColor })); F.hs[F.hs.length - 1].spot = sp; });
        if ((many || !R.fx) && data.light !== false) { const [c, i, r] = GLOW[meta.fx] || GLOW.torch; F.light = R.addLight({ pos: body.localToWorld(w.fromArray(meta.flame)).toArray(), color: c, intensity: many ? 18 : i, range: many ? 16 : r, flicker: .6 }); }
      } else {
        for (const h of F.hs) h.set({ pos: body.localToWorld(w.copy(h.spot)).toArray() });
        if (F.light) F.light.position.copy(body.localToWorld(w.fromArray(meta.flame)));
      }
    };
  }

  function sign(body, [x, y, z, w, h], text, data) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    const lines = String(text).split('\n'); let s = Math.min(150, 200 / lines.length);
    const font = n => `900 ${n}px Georgia, "Times New Roman", serif`;
    g.font = font(s); const wide = Math.max(...lines.map(l => g.measureText(l).width)); if (wide > 470) { s *= 470 / wide; g.font = font(s); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => { const yy = 128 + (i - (lines.length - 1) / 2) * s * 1.1; g.fillStyle = 'rgba(30,18,8,.6)'; g.fillText(l, 259, yy + 3); g.fillStyle = data.ink || '#f0e4c8'; g.fillText(l, 256, yy); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(x, y, z + .012); m.rotation.z = .03; m.receiveShadow = true; body.add(m);
  }

  function cloth(root, body, still, [x, y, z, w, h], data, color, k) {
    if (!R.fx?.cloth || !R.q.cloth || data.still) return;
    let hd = null; const F = { root, seen: clock, stop() { hd?.remove(); hd = null; lit.delete(F); if (still) still.visible = true; } };
    const v = new THREE.Vector3();
    root.userData.update = () => {
      F.seen = clock;
      if (hd || !root.visible) { if (hd && !root.visible) F.stop(); return; }
      root.updateMatrixWorld(true);
      const pos = body.localToWorld(v.set(x, y, z + .04)).toArray(), e = new THREE.Euler().setFromRotationMatrix(root.matrixWorld, 'YXZ');
      hd = R.fx.cloth({ kind: 'banner', w: w * k.x, h: h * k.y, pos, yaw: e.y, map: bannerTexture(color), keep: true, tail: true });
      if (hd) { lit.add(F); if (still) still.visible = false; }
    };
  }

  return {
    make, load, material, geometry,
    has: async id => { await load('clutter'); return !!packs.clutter.meta[id]; },
    update() { clock++; for (const F of [...lit]) if (clock - F.seen > 20 || !attached(F.root)) F.stop(); },
    clear() { for (const F of [...lit]) F.stop(); },
    trim() { for (const e of geos.values()) for (const p of e.parts) p.g.dispose(); },
  };
}
const attached = o => { for (; o; o = o.parent) if (o.isScene) return true; return false; };
const isDefault = s => !s || (s[0] === 1 && s[1] === 1 && s[2] === 1);

// Scale that honours p.size without wrecking proportions.
export function fit(id, nat, p = {}) {
  const s = p.size, d = p.data || {}, one = new THREE.Vector3(1, 1, 1);
  if (!s || d.fit === false || (isDefault(s) && !d.fit)) return one;
  const r = [s[0] / nat[0], s[1] / nat[1], s[2] / nat[2]];
  if (d.fit === 'exact' || d.stretch) return one.set(...r);
  const cube = s[0] === s[1] && s[1] === s[2];
  if (cube && !d.fit) {
    if (SMALL.has(id) && !d.glow) return one;
    return one.setScalar(s[0] / Math.max(...nat));
  }
  const u = Math.cbrt(r[0] * r[1] * r[2]), lim = d.fit ? 3 : 1.35;
  return one.set(...r.map(v => clamp(v, u / lim, u * lim)));
}

let haloTex = null;
function haloSprite() {
  if (!haloTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,220,140,1)'); gr.addColorStop(.3, 'rgba(255,180,70,.35)'); gr.addColorStop(1, 'rgba(255,150,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    haloTex = new THREE.CanvasTexture(c); haloTex.colorSpace = THREE.SRGBColorSpace;
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: new THREE.Color(2, 1.6, 1), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .5 }));
  s.userData.noGi = true; return s;
}

// Heraldic banner cloth, drawn once per colour. Top of the image is the top of the banner.
const banners = new Map();
export function bannerTexture(color = '#8a1c24') {
  const key = String(color); if (banners.has(key)) return banners.get(key);
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d'), r = random(hash(key));
  const base = '#' + new THREE.Color(color).getHexString(), gold = '#d8a840';
  g.fillStyle = base; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 900; i++) { g.fillStyle = r() < .5 ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.04)'; g.fillRect(r() * 256, r() * 512, 2 + r() * 10, 1); }
  g.strokeStyle = gold; g.fillStyle = gold; g.lineWidth = 10; g.strokeRect(18, 14, 220, 520); g.lineWidth = 3; g.strokeRect(32, 28, 192, 520);
  // crown over a chevron and three stars
  g.beginPath(); g.moveTo(78, 170); g.lineTo(68, 100); g.lineTo(103, 132); g.lineTo(128, 88); g.lineTo(153, 132); g.lineTo(188, 100); g.lineTo(178, 170); g.closePath(); g.fill();
  g.fillRect(78, 178, 100, 12);
  for (const [x, y] of [[68, 96], [128, 84], [188, 96]]) { g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); }
  g.beginPath(); g.moveTo(60, 290); g.lineTo(128, 225); g.lineTo(196, 290); g.lineTo(196, 322); g.lineTo(128, 258); g.lineTo(60, 322); g.closePath(); g.fill();
  for (const [x, y, s] of [[128, 330, 20], [92, 372, 13], [164, 372, 13]]) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? s * .45 : s; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4;
  banners.set(key, t); return t;
}
