// Dressing lent by the other acts: act 2's trees, rocks, clutter, light volume and air, and act 1's kingdom.
// Builders place pieces with scans.put('clutter/barrel', ...); the view places them here.
import { THREE, meshes } from './base.js';

const ARRIVAL = new Set(['kingdom', 'wilds']);
let pot = null, arr = null;
const loadPot = () => (pot ||= Promise.all(['kit', 'mats', 'land', 'field', 'fx', 'matdefs'].map(n => import(`../../potion/view/${n}.js`)))
  .then(([kit, mats, land, field, fx, defs]) => ({ ...kit, ...mats, ...land, ...field, ...fx, ...defs })));
const loadArr = () => (arr ||= Promise.all(['geo', 'mat', 'flora', 'land'].map(n => import(`../../arrival/art/${n}.js`))).then(([geo, mat, flora, land]) => ({ ...geo, ...mat, ...flora, ...land })));

// o: { kits: ['nature', 'clutter', 'kingdom'], lit: 0..1 for windows, pane: window gain, glow }
export async function borrow(S, o = {}) {
  const { R } = S, list = S.x.inst || [];
  const names = [...new Set([...(o.kits || []), ...list.map(i => i[0].split('/')[0])])];
  const lent = S.models.flatMap(m => meshes(m.root)).filter(m => m.userData.fam);
  const [P, A] = await Promise.all([loadPot(), names.some(n => ARRIVAL.has(n)) || o.arrival || lent.length ? loadArr() : null]);
  P.initShade(R); A?.bind(R);
  const gains = () => { P.G.potG.value.set(o.glow ?? 1, o.lamp ?? 1, o.wind ?? 1, 0); if (A) A.shared.glow.value = o.glow ?? 1; };
  gains();
  S.tick((dt, t) => { P.G.potT.value = t % 3600; if (A) A.shared.time.value = t; });
  S.resumes.push(gains);
  // The shape both acts' helpers expect of a stage.
  const host = { R, root: S.root, level: S.level, q: S.q, def: S.def, rand: S.rand, mats: {}, add: S.add, tick: S.tick, vol: S.vol, volume: S.vol, onEnd: f => S.cleanups.push(f), onDispose: f => S.cleanups.push(f) };
  const kits = {};
  await Promise.all(names.map(async n => { kits[n] = await (ARRIVAL.has(n) ? A.loadKit(n) : P.loadKit(R, n)); }));
  for (const [k, v] of Object.entries(o.mats || {})) host.mats[k] = await P.material(k, v);
  let pane = null;
  const glaze = async obj => {
    const ms = meshes(obj).filter(m => m.userData.fam === 'pane'); if (!ms.length) return obj;
    pane ||= await A.paneMat(o.lit ?? 1, o.pane ?? 1.3).then(m => { S.cleanups.push(() => m.dispose()); return m; });
    for (const m of ms) m.material = pane; return obj;
  };
  for (const m of lent) if (m.userData.fam !== 'pane') m.material = await A.family(m.userData.fam);
  for (const m of S.models) await glaze(m.root);
  const split = id => { const [k, n] = id.split('/'); return [k, kits[k], n]; };
  const mine = obj => { for (const m of meshes(obj)) if (m.userData.ownMat) m.userData.own = true; return obj; };

  const L = {
    P, A, host, kits,
    // Size of a piece in metres.
    size(id) { const [k, K, n] = split(id); const b = ARRIVAL.has(k) ? K.parts[n]?.meshes.reduce((b, q) => b.union(q.geo.boundingBox), new THREE.Box3()) : K.nodes[n]?.box; return b ? b.getSize(new THREE.Vector3()) : new THREE.Vector3(1, 1, 1); },
    async one(id, x, y, z, yaw = 0, s = 1, opt = {}) {
      const [k, K, n] = split(id);
      const obj = ARRIVAL.has(k) ? await glaze(A.part(K, n, { placed: false, ...opt })) : P.model(K, n, { mats: host.mats, ...opt });
      obj.position.set(x, y, z); obj.rotation.y = yaw; if (Array.isArray(s)) obj.scale.fromArray(s); else obj.scale.setScalar(s);
      return (opt.parent || S.root).add(obj), obj;
    },
    // Many copies. items: [[id, x, y, z, yaw, s, rx, rz]]
    async many(items, opt = {}) {
      const g = new THREE.Group(), merged = [], loose = [], batch = A && new A.Batch(), by = new Map();
      for (const [id, x, y, z, yaw = 0, s = 1, rx = 0, rz = 0] of items) {
        const [k, K, n] = split(id);
        if (ARRIVAL.has(k)) { batch.put(K, n, A.xf(x, y, z, yaw, s, rx, rz)); continue; }
        const node = K?.nodes[n]; if (!node) { console.warn('bal: no piece ' + id); continue; }
        const it = { node, m: P.xform(x, y, z, yaw, s, rx, rz) };
        if (opt.instanced) { if (!by.has(id)) by.set(id, []); by.get(id).push(it); } else (opt.shadow === false || (S.level < 3 && !opt.shadow) ? loose : merged).push(it);
      }
      if (merged.length) g.add(P.mergeStatic(merged, { mats: host.mats }));
      if (loose.length) g.add(P.mergeStatic(loose, { mats: host.mats, shadow: false }));
      for (const l of by.values()) g.add(P.instances(l[0].node, l, { mats: host.mats, shadow: opt.shadow ?? false, noEdges: true }));
      if (batch?.by.size) { const b = await glaze(batch.build({ shadow: !!opt.shadow })); for (const m of meshes(b)) m.userData.own = false; g.add(b); }
      return S.add(g);
    },
    scatter(seed = 1, kit = 'nature') { return new P.Scatter(host, kits[kit], seed); },
    // A volume of spill light over the set; see acts/potion/view/field.js. Sources noted by the builder come first.
    field(opt) {
      const noted = (S.x.spill || []).map(([x, y, z, color, power, range]) => ({ pos: [x, y, z], color, power, range }));
      const F = P.lightField({ ...host, root: new THREE.Group() }, { ...opt, sources: [...noted, ...(opt.sources || [])] });
      if (!F) return null;
      const apply = F.apply;
      F.apply = (root, skip = () => false) => {
        // Materials that already carry an extension keep it alone.
        const list = meshes(root).filter(m => { const s = m.material; return s?.s2 && !s.transparent && !(s.alphaTest > 0) && !s.s2.ext && !skip(s, m) && !/pane|lamp|glow/.test(m.userData.fam || s.name); });
        for (const m of list) m.userData.part ||= 'bal';
        return apply({ traverse: f => list.forEach(f) });
      };
      return F;
    },
    air(items, opt) { const a = P.air(R, items, opt); if (a) { S.add(mine(a)); S.cleanups.push(() => R.fx.unlayer?.(a)); } return a; },
    plumes(items, opt) { if (S.level < 1 || !items.length) return null; return S.add(mine(P.plumes(R, items, opt))); },
  };
  if (list.length) L.placed = await L.many(S.level < 2 ? list.filter((it, i) => i % 2 === 0 || it[8]) : list, o.place);
  await P.touch();
  return L;
}
