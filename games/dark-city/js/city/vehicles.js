// Vehicles of the period. Each faces +Z and stands on y = 0.
import * as THREE from '../vendor/three.js';
import { clamp, damp, rng, hash, wrap } from '../core/util.js';
import { Models, attach } from './models.js';
import { lookState, isBare } from './host.js';
import { TUNE } from './tuning.js';

export const VEHICLES = ['sedan', 'cab', 'police', 'bus', 'truck', 'train', 'boat', 'ferry'];
const ALIAS = { car: 'sedan', taxi: 'cab', cruiser: 'police', subway: 'train', tram: 'train', rowboat: 'boat', lorry: 'truck', ship: 'ferry', fireTruck: 'truck', firetruck: 'truck', fireEngine: 'truck' };

export const LIVERY = {
  sedan: { colors: [0x14161a, 0x1c2420, 0x3a1416, 0x1a2234, 0x2a2a28, 0x4a4034, 0x23302c], variants: ['sedan', 'sedan30', 'sedan50'] },
  cab: { colors: [0xc89a1c, 0xd0a020, 0xb88a18], variants: ['cab'] },
  police: { colors: [0x121418, 0x14201a], color2: 0xc8c8c0, variants: ['police'] },
  bus: { colors: [0x2c4a3a, 0x5a2420, 0x2a3a50], color2: 0xb8ac8c, variants: ['bus'] },
  truck: { colors: [0x5a1c18, 0x24384a, 0x34402a, 0x6a5428], color2: 0xa89c80, variants: ['truck', 'truckFlat'], extra: ['fireTruck'] },
  train: { colors: [0x2e4034, 0x4a2420, 0x3a4048], color2: 0x8a7a50, variants: ['train'] },
  boat: { colors: [0x4a5a50, 0x6a4a34, 0x3a4650], color2: 0x8a8070, variants: ['boat'] },
  ferry: { colors: [0x1c1e22], color2: 0xd8d0b8, variants: ['ferry'] },
};
const WORDS = ['HAULAGE', 'DAIRY', 'BAKERY', 'REMOVALS', 'LAUNDRY', 'ICE', 'COAL', 'FREIGHT'];
const ROUTES = { bus: ['CITY CENTRE', 'DEPOT', 'CROSSTOWN', 'TERMINAL'], train: ['LOCAL', 'EXPRESS', 'UPTOWN', 'DOWNTOWN'] };

export function livery(kind, o = {}) {
  const L = LIVERY[kind] || LIVERY.sedan, r = rng(o.seed ?? 1);
  const hex = c => (c === undefined || c === null ? undefined : new THREE.Color(c).getHex());
  const tint = hex(o.color) ?? r.pick(L.colors);
  let v = o.variant !== undefined ? (typeof o.variant === 'number' ? L.variants[o.variant % L.variants.length] : o.variant) : r.pick(L.variants);
  if (kind === 'truck') {
    if (/^fire/i.test(String(v))) v = 'fireTruck'; else if (v === 'flat') v = 'truckFlat'; else if (v === 'van') v = 'truck';
    // a fire-engine red asked for by name of colour alone is a fire engine
    else if (o.variant === undefined && hex(o.color) !== undefined) { const c = hex(o.color), R_ = c >> 16, G_ = (c >> 8) & 255, B_ = c & 255; if (R_ > 0x90 && G_ < 0x30 && B_ < 0x30) v = 'fireTruck'; }
  }
  const ok = L.variants.includes(v) || L.extra?.includes(v);
  return { model: ok ? v : L.variants[0], tint: v === 'fireTruck' && hex(o.color) === undefined ? 0xa01810 : tint, tint2: hex(o.color2) ?? L.color2 ?? tint, r };
}

export async function vehicle(R, kind = 'sedan', o = {}) {
  if (/^fire/i.test(kind) && o.variant === undefined) o = { ...o, variant: 'fireTruck' };
  kind = ALIAS[kind] || (LIVERY[kind] ? kind : 'sedan');
  const [lib, P] = await Models.open(R, 'vehicles');
  // placed by a set without a seed: let the place choose
  const seed = o.seed ?? (o.x !== undefined ? hash(`${kind}${o.x},${o.z}`) % 9973 : 1);
  const lv = livery(kind, { ...o, seed });
  const road = !['boat', 'ferry', 'train'].includes(kind), car = ['sedan', 'cab', 'police'].includes(kind);
  let name = P.models[lv.model] ? lv.model : 'sedan';
  const parked = o.t === 'car' && o.solid !== false;
  if ((o.lod ?? (lib.level === 0 || (lib.level === 1 && parked && (o.x || o.z)) ? 1 : 0)) && P.models[name + '_lo']) name += '_lo';
  const labels = { ...(o.labels || {}) };
  if (o.text === undefined) {
    if (kind === 'truck') labels.side ??= lv.r.pick(WORDS);
    if (ROUTES[kind]) labels.route ??= lv.r.pick(ROUTES[kind]);
  }
  // A car left at the kerb is drawn in one piece. Should it turn out to belong to something that moves, it is rebuilt in parts.
  let merged = parked && road && !o.dynamic && !o.door;
  const make = () => lib.object(P, name, { merged, tint: lv.tint, tint2: lv.tint2, coat: road, seed: (seed * 0.13) % 1, text: o.text, labels, clearGlass: o.clearGlass });
  let ob = make();
  const { root, meta } = ob; let { parts, u } = ob;
  root.name = 'vehicle:' + kind; root.userData.dynamic = true;
  const fire = lv.model === 'fireTruck';
  const st = { lights: o.lights === undefined ? 1 : +o.lights, door: 0, doorT: 0, t: seed % 10, speed: 0, roll: 0, pitch: 0, brake: 0, beacon: o.beacon ?? (fire ? 1 : 0), dist: 0, row: 0, ph: 0, yaw: null, steer: 0, cabin: o.cabin ?? 1 };
  st.beacon = +st.beacon;
  let wheels, doors, oars, body;
  const find = () => {
    const all = Object.values(parts), of = k => all.filter(p => p.userData.part.kind === k);
    wheels = of('wheel'); doors = [...of('door'), ...of('slide')]; oars = of('oar'); body = parts.body;
  };
  find();

  const handles = [], level = R.q?.level ?? 0, full0 = P.models[lv.model] || meta;
  const real = o.beam ?? (!isBare(R) && level >= 1);
  const add = (spec, k, what) => { try { const h = R.light({ parent: root, intensity: k, ...spec }); if (h) handles.push({ h, k, what }); } catch {} };
  let lit = false;
  const light = () => {
    if (lit || !real) return; lit = true;
    if ((road || kind === 'train') && (o.beam || level >= 2 || kind === 'train')) {
      const h = meta.heads?.[0] || [0.6, 0.8, 2.3];
      add({ type: 'spot', pos: [0, h[1], h[2] + 0.3], target: [0, 0, h[2] + 14], color: 0xffe2b0, range: 32, angle: 0.42, penumbra: 0.6, shadow: !!o.shadow }, TUNE.headK, 'head');
    }
    if (full0.cabinLight) {
      const c = full0.cabinLight;
      if (kind === 'ferry') for (const x of [-7, 7]) add({ type: 'point', pos: [x, 5, 0], color: 0xffc880, range: 45 }, TUNE.ferryK, 'cabin');
      else if (kind === 'boat') add({ type: 'point', pos: [c[0], c[1] + 0.1, c[2]], color: 0xffb060, range: 9, flicker: 'candle' }, 5, 'cabin');
      else if (car) add({ type: 'point', pos: c, color: 0xffd0a0, range: 2.6, haze: 0, bounce: false }, TUNE.cabinK, 'cabin');
      else add({ type: 'point', pos: c, color: 0xffe0b0, range: kind === 'train' ? 14 : 9 }, kind === 'train' ? 16 : 10, 'cabin');
    }
  };
  if (!merged || o.lights || o.beam) light();
  if (road && o.contact !== false) try { R.contact?.(root, { size: [meta.size[0] * 1.35, meta.size[2] * 1.2], k: 0.7 }); } catch {}

  const ud = root.userData;
  const full = full0; // the far model carries no seats
  ud.kind = kind; ud.model = lv.model; ud.seats = (full.seats || []).map(s => s.slice()); ud.seatYaw = full.seatYaw ? full.seatYaw.slice() : ud.seats.map(() => 0);
  // the same list answers to the names the story uses
  ud.seatMap = {};
  ['drive', 'pass', 'back', 'back2'].forEach((n, i) => { if (ud.seats[i]) { ud.seatMap[n] = ud.seats[i]; attach({ userData: ud.seats }, n, ud.seats[i]); } });
  ud.seat = (n, drop = 0) => { const i = typeof n === 'number' ? n : ['drive', 'pass', 'back', 'back2'].indexOf(n), s = ud.seats[i] || ud.seats[0]; return s ? [s[0], s[1] - drop, s[2]] : null; };
  ud.size = meta.size; attach(root, 'parts', parts); ud.exits = full.exits; ud.smoke = full.smoke; ud.floor = full.floor ?? full.deck;
  const e = new THREE.Euler();
  const wake = () => {
    if (!merged) return;
    merged = false; root.removeEventListener('added', placed);
    for (const p of Object.values(parts)) p.removeFromParent();
    ob.dispose(); ob = make(); ({ parts, u } = ob);
    root.add(...ob.root.children.slice()); attach(root, 'parts', parts); find(); light();
  };
  const placed = () => { for (let p = root.parent; p; p = p.parent) if (p.userData.dynamic) { wake(); ud.update(0, { snap: true }); return; } };
  if (merged) root.addEventListener('added', placed);
  ud.update = (dt = 0, s = {}) => {
    if (merged && (dt > 0 || s.speed || s.door)) wake();
    if (merged && +s.lights > 0) light();
    st.t += dt;
    const speed = s.speed ?? 0, acc = dt > 0 ? clamp((speed - st.speed) / dt, -12, 12) : 0; st.speed = speed; st.dist += speed * dt;
    if (s.lights !== undefined) st.lights = +s.lights;
    if (s.cabin !== undefined) st.cabin = +s.cabin;
    if (s.door !== undefined) st.doorT = clamp(+s.door, 0, 1);
    if (s.beacon !== undefined) st.beacon = +s.beacon;
    if (s.doorSide !== undefined) st.side = s.doorSide;
    st.door = s.snap ? st.doorT : damp(st.door, st.doorT, 8, dt);
    if (!lib.held) { const L = lookState(R); if (L) lib.sync(R.shared?.uTime?.value ?? st.t, L.night, L.wet); else lib.U.uKW.value.x = st.t; }

    // steering follows the turn of the vehicle when none is given
    let steerIn = s.steer;
    if (steerIn === undefined && dt > 0 && road) {
      const yaw = e.setFromQuaternion(root.getWorldQuaternion(st.q ||= new THREE.Quaternion()), 'YXZ').y;
      const rate = st.yaw === null ? 0 : wrap(yaw - st.yaw) / dt; st.yaw = yaw;
      steerIn = Math.abs(speed) > 0.5 && Math.abs(rate) < 5 ? clamp(Math.atan(rate * 3 / speed), -0.5, 0.5) : 0;
    }
    st.steer = s.snap ? (steerIn || 0) : damp(st.steer, steerIn || 0, 8, dt);
    for (const w of wheels) { const p = w.userData.part; w.rotation.order = 'YXZ'; w.rotation.x = st.dist / p.r; if (/F/.test(w.name)) w.rotation.y = clamp(st.steer, -0.6, 0.6); }
    for (const d of doors) {
      const p = d.userData.part, k = st.side && !d.name.includes(st.side) ? 0 : st.door;
      if (p.kind === 'door') d.rotation.y = -p.side * k * (p.open || 1.1);
      else d.position.set(p.pivot[0] + p.move[0] * k, p.pivot[1] + p.move[1] * k, p.pivot[2] + p.move[2] * k);
    }
    st.brake = damp(st.brake, acc < -1 ? 1 : 0, 8, dt);
    const mo = R.settings?.motion ?? 1;
    if (road && body) {
      st.pitch = damp(st.pitch, clamp(-acc * 0.003, -0.025, 0.025) * mo, 6, dt); st.roll = damp(st.roll, clamp(st.steer * speed * 0.006, -0.035, 0.035) * mo, 5, dt);
      body.rotation.x = st.pitch; body.rotation.z = st.roll;
    }
    if (kind === 'train' && body) { const k = clamp(Math.abs(speed) / 10, 0, 1) * mo; body.rotation.z = Math.sin(st.t * 2.3) * 0.004 * k; body.position.y = Math.sin(st.t * 9) * 0.004 * k; }
    if ((kind === 'boat' || kind === 'ferry') && body) {
      const a = (kind === 'boat' ? 1 : 0.2) * (s.swell ?? o.swell ?? 1) * mo;
      body.rotation.z = Math.sin(st.t * 1.1) * 0.02 * a; body.rotation.x = Math.sin(st.t * 0.8 + 1) * 0.01 * a; body.position.y = Math.sin(st.t * 1.3) * 0.015 * a;
      const rowing = s.row ?? (Math.abs(speed) > 0.05 ? 1 : 0); st.row = s.snap ? rowing : damp(st.row, rowing, 3, dt);
      st.ph += dt * (2.4 + Math.min(2, Math.abs(speed) * 0.4)) * st.row;
      // drive: blades in the water sweeping aft; recovery: blades lifted, sweeping forward
      const c = Math.cos(st.ph), sn = Math.sin(st.ph);
      for (const r of oars) {
        const sd = r.userData.part.side; r.rotation.order = 'YZX';
        r.rotation.y = sd * (-c * 0.6 * st.row + 0.5 * (1 - st.row));
        r.rotation.z = sd * (-0.2 - 0.13 * st.row * clamp(sn * 1.6, -0.6, 1) - 0.08 * (1 - st.row));
        r.rotation.x = (1 - clamp(sn * 2 + 0.5, 0, 1)) * 1.2 * st.row;
      }
    }
    const fl = R.settings?.flash ?? 1;
    u.kE.value.set(st.lights, st.lights * (0.6 + st.brake * 1.2), st.lights * st.cabin, st.lights);
    u.kB.value.w = kind === 'police' || fire ? (st.beacon ? (fl < 0.3 || (st.t * Math.min(2.2, TUNE.flickerMaxHz)) % 1 < 0.55 ? 1 : 0) : 0) : 7;
    for (const { h, k, what } of handles) { const v = k * st.lights * (what === 'cabin' ? st.cabin : 1); if (h._v !== v) { h._v = v; h.set({ intensity: v }); } }
  };
  ud.set = (s = {}) => ud.update(0, { ...s, ...(s.door === undefined && s.open !== undefined ? { door: s.open } : {}), ...(s.lights === undefined && s.on !== undefined ? { lights: s.on } : {}), snap: true });
  let gone = false; const forget = Models.track(R, root);
  ud.dispose = () => { if (gone) return; gone = true; forget?.(); for (const { h } of handles) h.remove(); root.removeFromParent(); ob.dispose(); Models.release(R); };
  ud.update(0, { door: o.door || 0, snap: true });
  return root;
}
