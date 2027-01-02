// Street furniture as single objects. The same models fill the city in batches (furniture.js).
// Origin on the ground at centre, front toward +Z. The subway stair is entered from -Z;
// a fire escape hangs on the wall plane z = 0 with its lowest landing at y = 0.
import * as THREE from '../vendor/three.js';
import { clamp, rng, hash } from '../core/util.js';
import { Models, attach } from './models.js';
import { posterCard, POSTERS } from './posters.js';
import { lookState, isBare } from './host.js';
import { TUNE } from './tuning.js';

export const STREET_PROPS = ['lamp', 'hydrant', 'mailbox', 'phoneBooth', 'newsstand', 'bench', 'trash', 'subwayEntrance', 'signal', 'fence', 'waterTower', 'fireEscape', 'billboard',
  'ashcan', 'bollard', 'callbox', 'hoarding', 'crates', 'barrel', 'cart', 'clock'];
const ALIAS = { streetlamp: 'lamp', streetLamp: 'lamp', streetlight: 'lamp', lamppost: 'lamp', lampPost: 'lamp', fireHydrant: 'hydrant', postbox: 'mailbox', bin: 'trash', trashcan: 'ashcan', trashCan: 'ashcan',
  phone: 'phoneBooth', phonebox: 'phoneBooth', kiosk: 'newsstand', subway: 'subwayEntrance', subwayStairs: 'subwayEntrance', railing: 'fence',
  trafficLight: 'signal', trafficSignal: 'signal', crate: 'crates', watertower: 'waterTower', streetClock: 'clock', drum: 'barrel' };

// [paint, second paint] pairs and alternative models.
export const PAINT = {
  lamp: { c: [[0x1e2a24]], v: ['lamp', 'lamp2', 'lamp3'] },
  hydrant: { c: [[0x7a1c14, 0x8a8a84], [0x7a1c14, 0x7a1c14], [0x8a701c, 0x2a2a2a], [0x2a2c2e, 0x8a8a84]] },
  mailbox: { c: [[0x3c4430], [0x22344e]] },
  phoneBooth: { c: [[0x5a1a16], [0x24382c], [0x6a6e70]] },
  newsstand: { c: [[0x24382c, 0xb8ac8c], [0x4a201c, 0xc0b090], [0x2a3040, 0xb0a888]] },
  bench: { c: [[0x1c2420]] },
  trash: { c: [[0x2c3a2c], [0x5a3a1c]] },
  subwayEntrance: { c: [[0x1e2e26]] },
  signal: { c: [[0x1e2a24, 0x7a6420], [0x1e2a24, 0x24302a]] },
  fence: { c: [[0x16181a]] },
  fireEscape: { c: [[0x1c1a18], [0x2e1e18]], v: ['fireEscape', 'fireEscape1'] },
  billboard: { c: [[0x2a3a30], [0x4a2420], [0x3a3a3a]] },
  bollard: { c: [[0x1c1e20]] },
  callbox: { c: [[0x7a1c14], [0x24382c]] },
  barrel: { c: [[0x5a2a1c], [0x2a3a4a], [0x3a4030]] },
  cart: { c: [[0x6a6e70, 0x8a2a20], [0x3a4a5a, 0xa08020]] },
  clock: { c: [[0x1e2a24]] },
};
const SIGNAL = { red: 1, stop: 1, amber: 2, yellow: 2, green: 3, go: 3, off: 0, all: 7 };
const SIGCOL = [0, 0xff2010, 0xffa010, 0x20ff90];
export const signalState = s => (typeof s === 'string' ? SIGNAL[s] ?? 1 : s ?? 1);

const hex = c => (c === undefined || c === null ? undefined : new THREE.Color(c).getHex());
export function paintFor(kind, o = {}, seed = 1) {
  const P = PAINT[kind] || { c: [[0x808080]] }, r = rng(seed), [a, b] = r.pick(P.c);
  let model = kind;
  if (P.v && o.variant !== undefined) model = typeof o.variant === 'number' ? P.v[Math.abs(o.variant) % P.v.length] : P.v.includes(o.variant) ? o.variant : kind;
  return { model, tint: hex(o.color) ?? a, tint2: hex(o.color2) ?? b ?? hex(o.color) ?? a, r };
}
export const propKind = k => (STREET_PROPS.includes(k) ? k : ALIAS[k] || null);

// streetProp(R, kind, { variant, color, color2, seed, text, on, light, state, open, length, well, ad, title, sub, image, lod, dynamic })
export async function streetProp(R, kind = 'lamp', o = {}) {
  const [lib, P] = await Models.open(R, 'streetprops');
  let k = propKind(kind);
  if (!k && P.models[kind]) { o = { ...o, variant: kind }; k = Object.keys(PAINT).find(q => PAINT[q].v?.includes(kind)) || kind; }
  k ||= 'bollard';
  const placed = o.t === 'street';
  const seed = typeof o.seed === 'string' ? hash(o.seed) % 9973 : o.seed ?? (placed ? hash(`${k}${o.x},${o.z}`) % 9973 : 1);
  const pt = paintFor(k, o, seed);
  let name = pt.model;
  if (k === 'subwayEntrance' && o.well === true) name = 'subwayWell';
  const full = P.models[name];
  if ((o.lod ?? (lib.level === 0 ? 1 : 0)) && P.models[name + '_lo']) name += '_lo';
  const M = { ...full, ...P.models[name] };
  const moving = P.models[name].parts.some(p => p.kind === 'door' || p.kind === 'slide');
  let on = +(o.on ?? o.lit ?? 1), state = k === 'signal' ? signalState(o.state ?? o.signal) : 7;
  let live = !!(o.dynamic || (moving && (!placed || o.open !== undefined)) || (k === 'signal' && !placed));
  const opts = { tint: pt.tint, tint2: pt.tint2, seed: (seed * 0.137) % 1, text: o.text, labels: o.labels, still: !live, on, state, clearGlass: o.clearGlass };
  const ob = lib.object(P, name, opts);
  const { root, parts } = ob; let u = ob.u, mine = null;
  root.name = 'prop:' + k;
  const extra = [];

  // a run of railing
  if (M.span && o.length > M.span * 1.25) {
    const n = Math.max(1, Math.round(o.length / M.span)), sx = o.length / (n * M.span);
    const first = new THREE.Group(); first.add(...root.children.slice()); root.add(first);
    for (let i = 0; i < n; i++) {
      const g = i ? lib.object(P, name, { ...opts, still: true }).root : first;
      g.position.x = (i - (n - 1) / 2) * M.span * sx; g.scale.x = sx; root.add(g);
    }
  }
  let card = null;
  if (M.face && o.image !== false && o.ad !== false && (typeof document !== 'undefined' || o.image?.isTexture)) {
    card = posterCard(lib, M.face, o.ad ?? Math.floor(pt.r() * (POSTERS - 1)), { title: o.title ?? o.text, sub: o.sub, image: o.image, lit: on });
    root.add(card);
  }

  // Sets lay their own light beside every street lamp; other lit pieces bring theirs.
  const handles = [], level = R.q?.level ?? 0;
  const want = o.light ?? o.beam ?? (!isBare(R) && level >= 1 && !(placed && (k === 'lamp' || k === 'billboard')));
  if (want && M.light) {
    const L = { ...M.light, ...(typeof want === 'object' ? want : {}) };
    const spec = { type: 'point', pos: L.pos, color: k === 'signal' ? SIGCOL[state] || L.color : L.color, range: L.range, shadow: !!o.shadow, parent: root, flicker: o.flicker };
    if (k === 'billboard') Object.assign(spec, { type: 'spot', target: [0, M.face[1] - 1, 0], angle: 1.1, penumbra: 0.7 });
    const i = L.intensity * TUNE.propLightK;
    try { const h = R.light({ ...spec, intensity: i * on }); if (h) handles.push({ h, i }); } catch {}
  }
  if (o.contact) try { const c = R.contact?.(root, { size: [Math.min(M.size[0], 3) * 1.5 + 0.3, Math.min(M.size[2], 3) * 1.5 + 0.3], k: 0.5 }); if (c?.remove) extra.push(c); } catch {}

  const L0 = lookState(R); if (L0 && !lib.held) lib.sync(R.shared?.uTime?.value ?? 0, L0.night, L0.wet);
  const ud = root.userData;
  Object.assign(ud, { kind: k, model: pt.model, size: M.size, light: M.light ? { ...M.light } : null, seats: M.seats, entry: M.entry, span: M.span, face: M.face });
  attach(root, 'parts', parts); attach(root, 'card', card);
  let open = 0;
  const apply = () => {
    if (live) { u.kE.value.set(on, on * 0.6, on, on); u.kC.value.w = on; u.kB.value.w = state; }
    for (const { h, i } of handles) h.set(k === 'signal' ? { intensity: state ? i * on : 0, color: SIGCOL[state] || 0xff2010 } : { intensity: i * on });
    for (const n in parts) {
      const q = parts[n], p = q.userData.part;
      if (p.kind === 'door') q.rotation.y = -p.side * open * (p.open || 1.1);
      else if (p.kind === 'slide') q.position.set(p.pivot[0] + p.move[0] * open, p.pivot[1] + p.move[1] * open, p.pivot[2] + p.move[2] * open);
    }
  };
  // set({ on, open, state }) — the same call the shared props answer to.
  ud.set = (s = {}) => {
    // { open, t } from a driven thing means whatever this piece can do
    const v = s.on ?? s.lit ?? s.lights ?? (s.t !== undefined && !moving ? s.t : undefined), was = on, wasS = state;
    if (v !== undefined) on = clamp(+v, 0, 4);
    if (s.open !== undefined) open = clamp(+s.open, 0, 1);
    if ((s.state ?? s.signal) !== undefined && k === 'signal') state = signalState(s.state ?? s.signal);
    if (!live && (on !== was || state !== wasS)) { // leave the shared material
      mine = lib.single({ glow: M.glow, ...opts }); u = mine.u; live = true;
      root.traverse(c => { if (c.material === ob.mat) c.material = mine.mat; });
    }
    apply(); return root;
  };
  ud.update = (dt, s) => { if (s) ud.set(s); };
  let gone = false; const forget = Models.track(R, root);
  ud.dispose = () => { if (gone) return; gone = true; forget?.(); for (const { h } of handles) h.remove(); for (const c of extra) c.remove(); card?.userData.free(); mine?.mat.dispose(); root.removeFromParent(); ob.dispose(); Models.release(R); };
  ud.set({ open: o.open ?? 0 });
  return root;
}
