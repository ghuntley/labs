// Goto's mountain as a cut-away diorama.
import { THREE, PK } from './world.js';
import { h, btn, text } from './dom.js';
import { CELL } from '../core/games/tunnel.js';
import { settled, finish, plain, patch, quality } from './gfx/materials.js';
import { light } from './gfx/lighting.js';
import { grove, terrain } from './gfx/nature.js';
import { rng, noise2, smooth } from '../core/util.js';
import { model, block, Batch } from './gfx/build.js';
import { grade } from './gfx/looks.js';

const LOOK = {
  [CELL.SOFT]: ['dirt', [0.5, 0.3, 0.16]], [CELL.ROCK]: ['cliff', [0.42, 0.42, 0.42]], [CELL.HARD]: ['cliff', [0.07, 0.08, 0.12]], [CELL.WATER]: [null, 0x1e5aa8],
  [CELL.LAKE]: [null, 0x1e6a80], [CELL.FLOOD]: [null, 0x3a5a6a], [CELL.DAM]: ['mossrock', [0.9, 0.8, 0.7]], [CELL.GOLD]: [null, 0xffa020],
};
const OPEN = { [CELL.DUG]: 0x3a2614, [CELL.VAULT]: 0x6a4a14, [CELL.SECRET]: 0x1e4a34, [CELL.PLAN]: 0x7a1a14, [CELL.FLOOD]: 0x1a3a50, [CELL.GOAL]: 0x2a6a3a };

// water seen in section, with light moving through it
function waterMat() {
  const lite = !!quality().lite, m = new THREE.MeshStandardMaterial({ roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.82 });
  return patch(m, 'sectionwater' + lite, sh => {
    sh.vertexShader = 'varying vec3 vSw;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 sw = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
      sw = instanceMatrix * sw;
      #endif
      vSw = (modelMatrix * sw).xyz;`);
    sh.fragmentShader = 'uniform sampler2D uNoise; uniform float uTime; varying vec3 vSw;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec2 q = vSw.xy + vSw.z * 0.7; float a = texture2D(uNoise, q * 0.35 + vec2(uTime * 0.03, uTime * 0.05)).g, b = texture2D(uNoise, q * 0.5 - vec2(uTime * 0.04, -uTime * 0.02)).r;
        float c = 1.0 - abs(a - b) * 4.0; totalEmissiveRadiance += diffuseColor.rgb * (0.15 + 0.5 * max(c, 0.0) * max(c, 0.0)); }`);
    light(sh, { lean: lite });
  });
}

export class TunnelView {
  constructor(world, root, m) { this.w = world; this.root = root; this.m = m; this.rev = -1; this.cur = -1; this.pops = []; }
  async init() {
    const w = this.w, m = this.m; w.clearStage();
    await w.R.setLook(grade('golden', 40, { sunDir: [0.45, 0.6, 0.8], sunEl: null, sun: 2.6, light: 0.7, sky: 0.4, fog: 0.009, fogCol: [0.1, 0.1, 0.08], scatter: 0, fogH: 0.001, haze: 0.9, shadowR: 14, exposure: 0.95, hemi: 0.2, rays: 0, contrast: 1.15, vol: 0.002 }));
    const G = this.G = w.add(new THREE.Group());
    const geo = new THREE.BoxGeometry(0.97, 0.97, 1.6, 1, 1, 1);
    this.layers = {};
    const layer = (k, mat, g = geo) => { const im = new THREE.InstancedMesh(g, mat, m.W * m.H); im.count = 0; im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.userData.shared = true; im.setColorAt(0, new THREE.Color(1, 1, 1)); G.add(im); this.layers[k] = im; return im; };
    for (const k of ['dirt', 'cliff', 'mossrock', 'grass']) { const b = block(0.97, 0.97, 1.6, [k, { desat: 0.9, alb: 0.45, macro: 0.2, relief: k === 'grass' ? 0.01 : 0.06, age: 0.3 }]); layer(k, b.material, b.geometry); }
    this.mats = [];
    const own = (o) => { const mt = finish(new THREE.MeshStandardMaterial(o)); this.mats.push(mt); return mt; };
    const part = (k, w, h, d, c, r, mt = 0, cls) => { const b = block(w, h, d, plain(c, r, mt), { cls, age: 0.3 }); return layer(k, b.material, b.geometry); };
    const wm = waterMat(); this.mats.push(wm); layer('flat', wm);
    layer('glow', own({ color: 0xffb030, emissive: 0xff7a10, emissiveIntensity: 2.5, metalness: 1, roughness: 0.3 }));
    part('back', 1, 1, 0.2, 0xffffff, 1, 0, 5);
    part('beam', 1, 0.12, 0.14, 0x7a5430, 0.9, 0, 2);
    part('post', 0.1, 1, 0.12, 0x6a4628, 0.9, 0, 2);
    const ring = new THREE.Shape([[-0.46, -0.46], [0.46, -0.46], [0.46, 0.46], [-0.46, 0.46]].map(p => new THREE.Vector2(...p))); ring.holes.push(new THREE.Path([[-0.38, -0.38], [-0.38, 0.38], [0.38, 0.38], [0.38, -0.38]].map(p => new THREE.Vector2(...p))));
    const mk = layer('mark', new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }), new THREE.ShapeGeometry(ring)); this.mats.push(mk.material); mk.castShadow = false;
    const goal = layer('goal', new THREE.MeshBasicMaterial({ color: 0xffffff }), new THREE.OctahedronGeometry(0.28)); this.mats.push(goal.material); goal.castShadow = false;
    // backing slab and frame
    const base = new Batch(); base.box(['planks', { desat: 0.5, alb: 0.05 }], m.W + 0.6, 0.6, 2.4, 0, -m.H / 2 - 0.6, 0); G.add(base.build());
    // a dark backing behind the whole section, and jungle beyond it
    layer('core', own({ color: 0x0c0906, roughness: 1 }), new THREE.BoxGeometry(1, 1, 1.2));
    const y0 = -m.H / 2 - 0.6, n = noise2(8), r = rng(4), hgt = (x, z) => y0 + smooth((-z - 30) / 120) * (n.fbm(x * 0.012 + 9, z * 0.012, 4) * 70 - 8) * 1.0 + smooth((Math.abs(x) - 60) / 80) * 10;
    G.add(terrain({ size: 700, seg: 64, inner: 40, height: hgt, layers: ['forest', 'grass', 'mossrock'], albedo: { forest: [0.05, 0.06, 0.03], grass: [0.06, 0.08, 0.03] }, splat: (x, z) => [smooth((n(x * 0.05, z * 0.05) - 0.5) * 4), 0] }));
    const trees = []; for (let i = 0; i < 110; i++) { const a = Math.PI + (i * 2.399) % Math.PI, d = 55 + (i * 7.3) % 110, x = Math.cos(a) * d * 1.3, z = Math.sin(a) * d - 6; trees.push({ x, y: hgt(x, z) - 0.5, z, s: 1 + (i % 5) * 0.2 + d / 80, ry: i }); }
    G.add(grove('jungle', trees.slice(0, 16), { shadow: false, variants: 2 }), grove('far', trees.slice(16), { shadow: false }));
    // growth along the ridge
    if (m.mode !== 'dam') {
      const tufts = [], shrubs = [];
      for (let c = 0; c < m.W; c++) for (let row = 1; row < m.H; row++) {
        const i = row * m.W + c, v = m.g[i]; if (v === CELL.AIR) continue;
        if (LOOK[v]?.[0] && v !== CELL.DAM && !(m.budget !== undefined && m.canDig(i))) { const [x, y] = this.xy(i); tufts.push({ x, y: y + 0.5, z: r.range(-0.5, 0.4), s: r.range(0.6, 0.9), ry: r() * 6 }); if (r() < 0.35) shrubs.push({ x, y: y + 0.45, z: -0.4, s: r.range(0.4, 0.7), ry: r() * 6 }); }
        break;
      }
      G.add(grove('grass', tufts, { shadow: false }), grove('bush', shrubs, { shadow: false, variants: 1 }));
    }
    const pm = waterMat(); pm.color.set(0x3a8aa0); pm.opacity = 0.6; this.mats.push(pm);
    this.pool = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), pm); this.pool.visible = false; G.add(this.pool);
    this.diver = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), own({ color: 0xffe0b0, emissive: 0xff9040, emissiveIntensity: 1.5 })); this.diver.visible = m.mode === 'escape'; G.add(this.diver);
    // gold in the vault
    const vi = [...m.g.keys()].filter(i => m.g[i] === CELL.VAULT);
    this.gold = vi.filter(i => m.g[i + m.W] !== CELL.VAULT).map(i => { const g = model('goldstack'); const [x, y] = this.xy(i); g.position.set(x, y - 0.5, 0.55); g.scale.setScalar(1.3); G.add(g); return g; });
    if (m.mode === 'melt') for (const r of m.rigs) { const [x, y] = this.xy(r), t = model('huffduff'); t.scale.setScalar(0.3); t.position.set(x, y + 0.5, 0); G.add(t); }
    w.R.setLamps([{ x: 0, y: -2, z: 5, color: 0xffc080, power: 30, range: 20, quiet: true }]); w.R.lens.play = 0.6;
    await settled();
    this.ui(); this.frameCam(true); this.sync();
  }
  xy(i) { return [(i % this.m.W) - this.m.W / 2 + 0.5, this.m.H / 2 - ((i / this.m.W) | 0) - 0.5]; }
  frameCam(cut) {
    // fit the section into the gap between the header and the controls
    const a = this.w.cam.aspect, t = Math.tan((a < 1 ? 68 : 55) * Math.PI / 360), H = this.w.H || 720;
    const head = this.root.previousElementSibling, W = this.w.W || 1280, side = H <= 520 && a >= 1, m = this.m;
    const top = side ? 0 : head?.offsetHeight || 110, bot = side ? 0 : (this.root.offsetHeight || 90) + (this.root.nextElementSibling?.offsetHeight || 64);
    if (!side && bot !== this.bot) { this.bot = bot; document.getElementById('hud')?.style.setProperty('--both', bot + 'px'); }
    const left = side ? head?.offsetWidth || 0 : 0, right = side ? this.root.offsetWidth : 0;
    const gap = Math.max(0.3, (H - top - bot) / H), span = Math.max(0.3, (W - left - right) / W);
    const d = Math.max((m.H / 2 + 0.9) / (t * gap), (m.W / 2 + 0.5) / (t * a * span)) + 0.8, cy = (top - bot) / H * t * d, cx = -(left - right) / W * t * a * d;
    if (cut) this.w.cut = true;
    const s = Math.sin(this.w.time * 0.2) * 0.6 * this.w.motion;
    this.w.place(new THREE.Vector3(cx + s, cy + 0.6, d), new THREE.Vector3(cx, cy, 0), 0.016); this.w.R.focus.set(0, 0, 0);
  }
  ui() {
    const m = this.m; this.info = h('div.tinfo'); this.tools = h('div.row.wrap.tools');
    if (m.mode === 'survey') this.tools.append(btn('Probe', () => m.act('tool', 'probe'), '', { 'data-t': 'probe' }), btn('Site the vault', () => m.act('tool', 'site'), '', { 'data-t': 'site' }));
    if (m.mode === 'escape') this.tools.append(btn('Swim on ▶', () => m.act('swim', 'go'), 'primary'), this.restB = btn('Breathe in pocket', () => m.act('swim', 'rest')));
    if (m.mode === 'dam') this.tools.append(...m.cols.map((c, k) => btn(String(k + 1), () => m.act('drop', k), 'sm', { 'aria-label': `Drop boulder in column ${k + 1}` })));
    const soil = ['#a86a3a', 'Soil 1'], rock = ['#8a8a8a', 'Rock 2'], hard = ['#262a36', 'Hard rock 4'], water = ['#2a6ad0', 'Water −5'], goal = ['#40c0ff', '◆ Target'];
    const legend = { dig: [soil, rock, hard, water, ['#e0a020', 'Vault']], traps: [soil, rock, hard, water, goal], secret: [soil, rock, hard, ['#b02a20', 'Official workings'], goal], melt: [soil, rock, hard, water, ['#e0a020', 'Vault'], ['#40c0ff', '◆ Outflow']],
      survey: [['#ffc040', '◆ Candidate site'], ['#8a8a8a', 'Sound rock'], ['#2a6ad0', 'Water'], ['#262a36', 'Fault']], dam: [['#8a8a70', 'No column may stand more than two above its neighbour']], escape: [['#40c0ff', '◆ Air pocket']] }[m.mode];
    this.meter = h('i'); this.root.className = 'desk-tunnel';
    this.root.replaceChildren(this.info, ...(m.mode === 'escape' ? [h('div.bar.good', this.meter)] : []), this.tools, h('div.legend', legend.map(([c, l]) => h('span', { style: `--c:${c}` }, l))));
  }
  sync() {
    const m = this.m, L = this.layers, M = new THREE.Matrix4(), col = new THREE.Color(); this.rev = m.rev;
    for (const k in L) L[k].count = 0;
    const put = (k, x, y, z, c, s = 1) => { const im = L[k], i = im.count++; M.makeScale(s, s, s).setPosition(x, y, z); im.setMatrixAt(i, M); im.setColorAt(i, Array.isArray(c) ? col.setRGB(...c) : col.set(c)); };
    for (let i = 0; i < m.g.length; i++) {
      const v = m.g[i], [x, y] = this.xy(i), j = 0.85 + ((i * 7919) % 13) / 13 * 0.3, seen = m.seen[i];
      if (v === CELL.AIR) continue;
      if (v !== CELL.LAKE && v !== CELL.WATER && v !== CELL.FLOOD) put('core', x, y, -0.35, 0xffffff);
      if (!seen) { put('dirt', x, y, 0, [0.16 * j, 0.15 * j, 0.15 * j]); if (m.g[i - m.W] === CELL.AIR) this.turf(x, y, M, col); }
      else if (v === CELL.GOAL && m.mode !== 'escape' || (LOOK[v] && v !== CELL.FLOOD)) {
        const [mat, c] = LOOK[v] || LOOK[CELL.ROCK];
        if (v === CELL.GOLD) put('glow', x, y, 0, 0xffffff, 0.96);
        else if (!mat) put('flat', x, y, 0, c);
        else { put(mat, x, y, ((i * 31) % 7) * 0.02, c.map(q => q * j)); if (m.g[i - m.W] === CELL.AIR && v !== CELL.DAM) this.turf(x, y, M, col); }
      } else {
        put('back', x, y, 0.2, OPEN[v] ?? 0x333333);
        if (v === CELL.FLOOD) put('flat', x, y, 0, 0x2a5a80);
        else if (v !== CELL.GOAL) { put('beam', x, y + 0.42, 0.6, 0xffffff); put('post', x - 0.42, y, 0.6, 0xffffff); }
      }
      if (v === CELL.GOAL) put('goal', x, y, 1.1, m.reached.has(i) ? [0.3, 2, 0.5] : [0.3, 1.4, 3], 1.2);
      if (m.sites?.includes(i)) put('goal', x, y, 1.1, m.mark === i ? [0.3, 3, 0.5] : [3, 2, 0.4], 1.3);
      if (m.budget !== undefined && !m.over && m.canDig(i)) put('mark', x, y, 0.96, m.mark === i ? [0.2, 3, 0.4] : v === CELL.WATER ? [2, 0.3, 0.2] : [1.6, 1.2, 0.5]);
      if (i === this.cur) put('mark', x, y, 1.0, [3, 3, 3], 1.15);
    }
    for (const k in L) { L[k].instanceMatrix.needsUpdate = true; if (L[k].instanceColor) L[k].instanceColor.needsUpdate = true; }
    if (m.mode === 'melt' && m.over) this.gold.forEach(g => g.visible = false);
    const s = { survey: `Probes left: ${m.probes}`, dam: `Boulders left: ${m.stones} · Height ${Math.min(...(m.hgt || [0]))} / ${m.need}`, escape: `Breath ${Math.round(m.air * 100)}%${m.rest ? ' · resting' : [...(m.pockets?.values() || [])].includes(m.k) ? ' · air pocket here!' : ''}` }[m.mode]
      ?? `Labour left: ${Math.max(0, m.budget)} / ${m.total}` + (m.mode === 'melt' ? ` · Bores ${m.stage ? 3 : m.linked().length} / 3` : m.goals.length ? ` · ${m.reached.size} / ${m.goals.length}` : '');
    text(this.info, s);
    if (m.mode === 'escape') { this.meter.style.width = m.air * 100 + '%'; this.restB.disabled = ![...m.pockets.values()].includes(m.k); text(this.restB, m.rest ? 'Leave pocket' : 'Breathe in pocket'); }
    for (const b of this.tools.children) if (b.dataset.t) b.classList.toggle('on', b.dataset.t === m.tool);
  }
  turf(x, y, M, col) { const im = this.layers.grass, n = im.count++; M.makeScale(1.03, 0.18, 1.04).setPosition(x, y + 0.45, 0.02); im.setMatrixAt(n, M); im.setColorAt(n, col.setRGB(0.2, 0.42, 0.1)); }
  pick(px, py) {
    const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(px / this.w.W * 2 - 1, -(py / this.w.H) * 2 + 1), this.w.cam);
    const p = r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.8), new THREE.Vector3()); if (!p) return -1;
    const x = Math.floor(p.x + this.m.W / 2), y = Math.floor(this.m.H / 2 - p.y); return this.m.at(x, y) < 0 ? -1 : y * this.m.W + x;
  }
  tap(px, py) { const i = this.pick(px, py); if (i < 0) return; if (this.m.mode === 'escape') this.m.act(this.m.pockets.has(i) ? 'tap' : 'swim', this.m.pockets.has(i) ? i : 'go'); else this.m.act('tap', i); }
  key(e) {
    const m = this.m, c = e.code;
    if (m.mode === 'escape') { if (['Space', 'ArrowRight', 'ArrowLeft', 'KeyD', 'KeyW', 'Enter'].includes(c)) return m.act('swim', 'go'), true; if (['ArrowUp', 'KeyE', 'KeyR'].includes(c)) return m.act('swim', 'rest'), true; return false; }
    if (m.mode === 'dam') { const d = /^Digit([1-6])$/.exec(c); if (d) return m.act('drop', d[1] - 1), true; }
    if (m.mode === 'survey' && c === 'KeyT') return m.act('tool', m.tool === 'probe' ? 'site' : 'probe'), true;
    const d = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1, ArrowUp: -m.W, KeyW: -m.W, ArrowDown: m.W, KeyS: m.W }[c];
    if (d) { if (this.cur < 0) this.cur = m.sites?.[0] ?? [...m.g.keys()].find(i => m.budget !== undefined && m.canDig(i)) ?? (m.mode === 'dam' ? m.I(7, 6) : 0); else if (m.g[this.cur + d] !== undefined) this.cur += d; this.sync(); return true; }
    if ((c === 'Enter' || c === 'Space') && this.cur >= 0) return m.act('tap', this.cur), true;
    return false;
  }
  event(e) {
    if (e.i === undefined) return; const [x, y] = this.xy(e.i);
    if (e.type === 'dig') { this.w.dust(x, y, 1, 8); this.w.sparks(x, y, 1, [3, 2, 1], e.hard ? 12 : 4); this.w.kick(0.12); }
    if (e.type === 'flood') this.w.fx.burst(x, y, 1, 30, { speed: 4, s: 0.12, life: 0.8, c: [0.5, 1.2, 2], g: 8 });
    if (e.type === 'good' || e.type === 'ping') this.w.glint(x, y + 0.8, 1.2, [1, 3, 2]);
    if (e.type === 'swim') this.w.fx.burst(x, y, 1, 6, { k: PK.ring, add: true, speed: 1, vy: 1, s: 0.08, life: 0.8, c: [0.6, 0.9, 1] });
  }
  frame(dt) {
    const m = this.m; if (this.rev !== m.rev) this.sync(); this.frameCam();
    if (m.mode === 'dam') { const hgt = Math.max(0.05, m.water); this.pool.visible = true; this.pool.scale.set(6, hgt, 0.6); this.pool.position.set(0, -m.H / 2 + 2 + hgt / 2, -1.2); }
    if (m.mode === 'escape') { const [x, y] = this.xy(m.pos); this.diver.position.lerp(new THREE.Vector3(x, y, 1.2), this.diver.position.z ? 1 - Math.exp(-(dt || 0.016) * 16) : 1); }
  }
  destroy() { this.root.replaceChildren(); this.root.className = ''; this.w.clearDyn(); for (const k in this.layers || {}) this.layers[k].geometry.dispose(); (this.mats || []).forEach(m => m.dispose()); this.w.R.setLamps([]); }
}
