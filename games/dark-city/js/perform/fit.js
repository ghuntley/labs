// Fitting bodies to the set without being told: sitters meet their seats, hands rest on the tables and benches
// before them, feet find the floor, and the lying lie on what is under them.
// What surrounds a body is measured once when it settles, in metres in the frame of its root, and kept while it stays.
// Mixed into Figure.
import * as THREE from '../vendor/three.js';
import { clamp, smooth, hash } from '../core/util.js';
import { TUNE as T } from './tuning.js';
import { handFrame } from './limbs.js';
import { TOUCH_HANDS } from './contact.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const M4 = new THREE.Matrix4();
const a3 = V(), b3 = V(), c3 = V(), p3 = V(), f3 = V(), n3 = V(), e3 = V(), g3 = V(), q1 = Q(), q2 = Q(), qh = Q(), UP = new THREE.Vector3(0, 1, 0);
const median = a => { if (!a.length) return null; a.sort((x, y) => x - y); return a[a.length >> 1]; };

// How each pose meets its surroundings.
const KIND = {
  sit: 'seat', sit2: 'seat', sitTalk: 'seat', sitTable: 'table', sitSlump: 'slump', sleepSlump: 'doze', sitAccordion: 'chair',
  playPiano: 'keys', playDrums: 'chair',
  work: 'work', leanRail: 'rail', leanWall: 'wall', sleepWall: 'wall', sitBath: 'bath',
  lie: 'lie', lieSide: 'lie', sitGround: 'ground', recline: 'ground', kneel: 'kneel', kneel2: 'kneel', crouch: 'kneel',
};
// Cars, boats and buses seat their riders by hand (ride.js); chairs from the prop library are left to this.
const vehicle = r => !!r && (r.floor != null || r.closed || r.car.userData.seatMap != null || /^(bus|train|truck|tram)$/.test(r.kind));

// Queries in the frame of a root, in metres.
class Look {
  constructor(patch, m) { const e = m.elements; this.P = patch; this.x = e[12]; this.y = e[13]; this.z = e[14]; const yaw = Math.atan2(e[8], e[10]); this.c = Math.cos(yaw); this.s = Math.sin(yaw); }
  // highest surface under (x, z)
  down(x, z, top, bot) { const y = this.P.down(this.x + x * this.c + z * this.s, this.z - x * this.s + z * this.c, this.y + top, this.y + bot); return y == null ? null : y - this.y; }
  up(x, z, bot, top) { const h = this.P.ray(this.x + x * this.c + z * this.s, this.y + bot, this.z - x * this.s + z * this.c, 0, 1, 0, top - bot); return h ? h.y - this.y : null; }
  // distance along a level ray
  along(x, y, z, dx, dz, max) { const h = this.P.ray(this.x + x * this.c + z * this.s, this.y + y, this.z - x * this.s + z * this.c, dx * this.c + dz * this.s, 0, -dx * this.s + dz * this.c, max); return h ? h.t : null; }
  // a surface under (x, z) that is broad enough to rest on
  broad(x, z, top, bot, r = 0.06) {
    const hs = [];
    for (const [i, j] of RING) { const y = this.down(x + i * r, z + j * r, top, bot); if (y != null) hs.push(y); }
    return hs.length >= 3 ? median(hs) : null;
  }
}
const RING = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
export const lookFrom = (patch, m) => new Look(patch, m);

// The seat under the hips: { h, edge, back }.
export function readSeat(L, z0 = 0) {
  const hs = [];
  // close enough together to find the slats of a bench
  for (let j = -3; j <= 3; j++) for (const x of [-0.09, 0.01, 0.1]) { const y = L.down(x, z0 + j * 0.035 - 0.02, 0.82, 0.22); if (y != null) hs.push(y); }
  if (hs.length < 5) return null;
  hs.sort((a, b) => a - b);
  const h = hs[Math.floor(hs.length * 0.6)];
  // the front edge, where the cushion ends
  let edge = null, last = z0 - 0.06;
  for (let z = z0 - 0.04; z < 0.85; z += 0.025) {
    let on = false;
    for (const x of [-0.08, 0.08]) if (L.down(x, z, h + 0.1, h - 0.12) != null) { on = true; break; }
    if (on) last = z; else if (z - last > 0.08) { edge = last + 0.012; break; }
  }
  // the backrest
  const bs = [];
  for (const dy of [0.2, 0.27, 0.34, 0.41]) for (const x of [-0.1, 0.1]) { const d = L.along(x, h + dy, 0.1, 0, -1, 0.8); if (d != null) bs.push(0.1 - d); }
  return { h, edge, back: bs.length >= 2 ? median(bs) : null };
}

// A top before the body between heights lo and hi: { h, edge, far, under }.
export function readTop(L, lo, hi, from = 0.12, to = 0.85, half = 0.14, thin = false) {
  let edge = null;
  for (let z = from; z <= to; z += 0.025) {
    let n = 0; for (const x of [-half, 0, half]) if (L.down(x, z, hi, lo) != null) n++;
    if (n >= 2) { edge = z; break; }
  }
  if (edge == null) return null;
  const hs = [];
  for (const dz of [0.01, 0.04, 0.1, 0.16, 0.24]) for (const x of [-half * 1.4, -half * 0.5, half * 0.5, half * 1.4]) { const y = L.down(x, edge + dz, hi, lo); if (y != null) hs.push(y); }
  if (hs.length < (thin ? 4 : 6)) return null;
  hs.sort((a, b) => a - b);
  const h = hs[Math.floor(hs.length * 0.3)]; // things standing on a table do not raise it
  let far = edge + 0.05;
  for (let z = edge + 0.05; z < edge + 0.6; z += 0.04) { const y = L.down(0, z, h + 0.15, h - 0.06) ?? L.down(half, z, h + 0.15, h - 0.06); if (y == null) break; far = z; }
  const under = L.up(half, edge + 0.12, Math.max(0.3, h - 0.4), h - 0.005);
  return { h, edge, far, under: under ?? h - 0.04 };
}

// Runs fn with the skeleton in clip c alone, whatever blend it is passing through.
function posed(f, c, fn) {
  const bn = f.bones, e = f.nt * 4, keep = f._keep ||= f.anims.buffer(), buf = f._buf ||= f.anims.buffer(), pos = (f._kpos ||= V()).copy(bn[0].position);
  for (let i = 0; i < f.nt; i++) bn[i].quaternion.toArray(keep, i * 4);
  const set = t => {
    f.anims.sample(c, t, buf, 1);
    for (let i = 0; i < f.nt; i++) bn[i].quaternion.fromArray(buf, i * 4);
    let y = buf[e + 1] * f.hip;
    if (c.seat) y = (buf[e + 1] * f.anims.hip - 0.105) / f.scale + 0.105 * (f.hip / f.anims.hip);
    bn[0].position.set(buf[e] * f.hip + f.rest[0].x, y, buf[e + 2] * f.hip + f.rest[0].z);
  };
  try { set(0); return fn(set); } finally { for (let i = 0; i < f.nt; i++) bn[i].quaternion.fromArray(keep, i * 4); bn[0].position.copy(pos); }
}
// Where a clip holds its hands over its length, in body space.
function handsOf(f, c) {
  const M = (f.asset.handsOf ||= new Map()); let r = M.get(c); if (r) return r;
  r = { L: V(), R: V(), lo: [9, 9], hi: [-9, -9] };
  posed(f, c, set => {
    const N = 16;
    for (let k = 0; k < N; k++) {
      set((k / N) * c.dur);
      for (let i = 0; i < 2; i++) { const sd = i ? 'R' : 'L'; f.palmAt(sd, a3); r[sd].addScaledVector(a3, 1 / N); r.lo[i] = Math.min(r.lo[i], a3.y); r.hi[i] = Math.max(r.hi[i], a3.y); }
    }
  });
  M.set(c, r); return r;
}

// Measures of this body, in metres.
function girth(f) {
  if (f._girth) return f._girth;
  const k = f.height / 1.8, G = { k, back: 0.14 * k, belly: 0.13 * k, thigh: 0.09 * k, shin: 0.06 * k, seat: 0.105 * (f.hip / f.anims.hip) * f.scale, proxy: null };
  let P = null; if (!f.asset.shared) try { P = f.proxy; } catch { P = null; } // extras in the crowd make do with the usual build
  if (P?.by?.chest) {
    const s = f.scale, by = P.by;
    G.proxy = P;
    G.back = clamp((by.chest.rz - by.chest.a.z) * s, 0.08 * k, 0.2 * k);
    G.belly = clamp((by.belly.rz + by.belly.a.z) * s, 0.08 * k, 0.24 * k);
    G.thigh = clamp(by.thighL.rz2 * s, 0.05 * k, 0.12 * k);
    G.shin = clamp(by.shinL.rz * s, 0.04 * k, 0.09 * k);
  }
  return (f._girth = G);
}
// Lowest point of parts of the body, in metres above the root.
function lowestOf(f, G, parts, fallback) {
  const P = G.proxy; if (!P) return fallback;
  const was = P.space; P.space = 'body';
  const l = P.lowest(parts, UP); P.space = was;
  return l ? l.point.y * f.scale : fallback;
}

export class Fit {
  // ------------------------------------------------------------ before the limbs are placed
  fitBody(dt, s, fresh) {
    const W = this.world, c = this.cur, kind = c && KIND[this.curName];
    let S = this.seatfit;
    const off = !W || !T.autoFit || this.fit?.t?.auto === false || s.actor?.fit === false;
    if (!S && W && !kind) this.fitLate = true; // came to this pose while watched
    if (!S) { if (off || !kind) return; fresh = this.fitLate !== true; S = this.seatfit = { plan: null, clip: null, at: V(), yaw: 0, off: V(), to: V(), w: 0, lean: 0, leanTo: 0, age: 0, ride: null, still: 0, shape: [null, null] }; }
    const e = this.root.matrixWorld.elements, yaw = Math.atan2(e[8], e[10]);
    a3.set(e[12], e[13], e[14]);
    (S.posed ||= V()).copy(this.root.position);
    if (fresh && !S.redraw) S.drawn = null;
    if (S.drawn) a3.add(S.drawn);
    const ride = s.actor?.ride || null;
    const moved = ride ? ride !== S.ride : S.at.distanceToSquared(a3) > 0.0025 || Math.abs(Math.atan2(Math.sin(yaw - S.yaw), Math.cos(yaw - S.yaw))) > 0.08;
    S.age += dt;
    if (S.redraw) fresh = true;
    if (fresh) { S.clip = undefined; S.w = 0; S.off.set(0, 0, 0); S.lean = 0; S.plan = S.was = null; S.tried = null; }
    const leave = () => { if (S.plan?.feet) { S.was = S.plan; S.wasW = S.w; } };
    if (S.was && (S.wasW -= dt / 0.3) <= 0) S.was = null;
    const told = this.fit?.on ? this.fit.t : null;
    if (off || !kind) { if (S.plan || S.clip) { leave(); S.plan = null; S.clip = null; S.to.set(0, 0, 0); S.leanTo = 0; } }
    else if (c !== S.clip || moved || told !== S.told || (S.again && S.age > S.again)) {
      // wait for a body that is still sliding into place
      S.still = moved && S.last && S.last.distanceToSquared(a3) > 1e-6 ? 0 : S.still + dt;
      const due = fresh || c !== S.clip || told !== S.told || S.still > 0.15 || (S.again && S.age > S.again);
      if (due && (fresh || this.R.capture || W.budget > 0 || S.age > 1)) {
        if (c !== S.clip) { leave(); S.w = 0; }
        W.budget--; S.told = told;
        S.clip = c; S.at.copy(a3); S.yaw = yaw; S.ride = ride; S.age = 0; S.again = 0;
        handsOf(this, c); S.plan = posed(this, c, () => this.fitPlan(kind, s));
        // a seat that was not there may be on its way
        if (S.plan?.none && S.tried !== c) { S.again = 1.5; S.tried = c; }
        else if (S.plan?.live) S.again = T.rescanSec; // among things that may move or change
        S.to.set(S.plan?.dx || 0, S.plan?.dy || 0, S.plan?.dz || 0); S.leanTo = S.plan?.lean || 0;
        if (fresh) { S.off.copy(S.to); S.lean = S.leanTo; S.w = 1; }
      } else if (moved && S.plan && !ride && S.at.distanceToSquared(a3) > 0.09) { leave(); S.plan = null; S.clip = undefined; S.to.set(0, 0, 0); S.leanTo = 0; }
    }
    (S.last ||= V()).copy(a3);
    const dur = Math.max(0.3, this.fadeDur || 0.4);
    S.w = Math.min(1, S.w + dt / dur);
    const k = fresh ? 1 : 1 - Math.exp(-(T.fitPerSec * 0.6) * dt);
    S.off.lerp(S.to, k); S.lean += (S.leanTo - S.lean) * k;
    // a fall or a rise takes the body off its seat
    const a = this.acting, gone = a && a.into && !a.mask ? a.w : 0, u = (1 - gone) / this.scale;
    const h = this.bones[0].position; h.x += S.off.x * u; h.y += S.off.y * u; h.z += S.off.z * u;
    if (Math.abs(S.lean) > 1e-3) {
      const l = S.lean * (1 - gone), back = S.plan?.nod ? S.plan.nod / Math.max(0.01, -S.leanTo) : 0.6; // a sleeper's head stays down on the arms
      this.bend(l, 0, 0); this.rot(this.B.neck, -l * back * 0.6, 0, 0); this.rot(this.B.head, -l * back * 0.4, 0, 0);
    }
  }

  // Called once the set's own code has run for the frame. A set that draws a body somewhere other than where it
  // was posed (up onto a tall stool, say) has it fitted there.
  fitDrawn() {
    const S = this.seatfit; if (!S?.posed || !this.world || !KIND[this.curName] || this.ride && vehicle(this.ride)) return;
    const r = this.root.rotation, d = b3.subVectors(this.root.position, S.posed);
    if (Math.abs(r.x) > 0.01 || Math.abs(r.z) > 0.01 || d.lengthSq() > 1) return; // turned over or carried off
    if (d.lengthSq() < 1e-4) d.set(0, 0, 0);
    if (d.distanceToSquared(S.drawn || c3.set(0, 0, 0)) < 0.0004) return;
    S.drawn = d.lengthSq() ? d.clone() : null;
    const p = this.root.position, x = p.x, y = p.y, z = p.z;
    p.copy(S.posed); S.redraw = true;
    try { this.apply(0, this.state, false); } finally { S.redraw = false; p.set(x, y, z); this.root.updateMatrixWorld(true); }
  }

  // Works out how this body should meet what is around it.
  fitPlan(kind, s) {
    const W = this.world, m = this.root.matrixWorld, sc = this.scale, G = girth(this), K = G.k, D = this.seatfit?.drawn;
    let fm = m; if (D) { fm = M4.copy(m); fm.elements[12] += D.x; fm.elements[13] += D.y; fm.elements[14] += D.z; }
    const e = fm.elements;
    const told = this.fit?.on ? this.fit.t : null;
    if (vehicle(this.ride)) return { kind };
    const patch = W.patch(e[12], e[13] + 0.8, e[14], 1.15, 1.25, 1.15, null, kind === 'wall' ? 'panes' : null);
    if (!patch.n) return { kind, none: true };
    const L = new Look(patch, fm), plan = { kind, live: patch.moving, dx: 0, dy: 0, dz: 0, lean: 0, hands: [null, null], feet: [null, null] };
    const J = n => this.joint(n, V()).multiplyScalar(sc);
    const hip = J('hips');
    const floorAt = (x, z, top = 0.3) => { const y = L.down(x, z, top, -0.5); return y; };

    if (this.cur.seat) {
      let seat = readSeat(L), perch = 0;
      // perched before the edge of a bench: sit back onto it
      if ((!seat || (seat.edge != null && seat.edge < 0.1)) && (kind === 'seat' || kind === 'doze') && !told?.shift && !s.actor?.ride) {
        const b = readSeat(L, -0.18);
        if (b && b.edge != null && b.edge > -0.12 && b.edge < 0.12 && b.h > 0.35 && b.h < 0.6) { seat = b; perch = clamp(b.edge - 0.2, -0.28, 0); }
      }
      if (!seat) { plan.none = true; if (kind !== 'table' && kind !== 'slump') return plan; }
      // in the middle of a bed or platform the staging decides
      if (seat && seat.edge == null && seat.back == null) return { kind, odd: 'no edge to the seat' };
      const h = seat ? seat.h : T.seatM;
      plan.seat = seat;
      if (seat && told?.seat == null) {
        // every seated clip meets a seat of the usual height; thicker bodies sit a touch higher
        const under = clamp(hip.y - lowestOf(this, G, ['pelvis'], hip.y - G.seat), 0.08, 0.14);
        const own = clamp((hip.y - under) - T.seatM, -0.03, 0.03) * 0.5;
        let dy = h - T.seatM - own - T.seatSinkM;
        if (kind === 'chair') dy = clamp(dy, -0.08, 0.08);
        plan.dy = Math.abs(dy) < 0.012 ? 0 : clamp(dy, -0.2, 0.3);
      }
      const kL = J('shinL'), kR = J('shinR'), knee = (kL.z + kR.z) / 2, fL = J('footL'), fR = J('footR');
      const sh = J('upperArmL').add(J('upperArmR')).multiplyScalar(0.5), arm = this.armLen() * sc;
      let top = null;
      if (kind !== 'chair' && !s.actor?.ride) top = readTop(L, h + 0.14, h + 0.62, 0.1, 0.8, 0.12 * Math.max(0.8, K));
      if (top && top.edge <= 0.11 && top.h > h + 0.5) top = null;
      plan.top = top;

      if (seat && kind !== 'chair' && !told?.shift) {
        let dz = perch;
        // shins hang clear of the cushion's edge
        if (!perch && seat.edge != null && seat.edge < 0.7) {
          const need = seat.edge + G.shin * 0.6 - knee;
          if (need > 0.03) dz = Math.min(need, T.seatShiftM);
        }
        // and the back stays out of the backrest
        if (seat.back != null && !perch) {
          const back = J('upperChest').z - G.back * 0.85, into = seat.back - back;
          if (into > 0.05) dz = Math.max(dz, Math.min(into - 0.04, 0.1));
          else if (kind === 'seat' && !top && into < -0.1 && into > -0.3 && dz <= 0 && seat.edge != null) dz = -Math.min(-into - 0.06, 0.08, Math.max(0, knee - seat.edge - 0.05));
        }
        // draw up to a table that is just out of reach
        if (top && (kind === 'table' || (kind === 'seat' && top.edge - hip.z < T.tableNearM))) {
          const gap = top.edge - (hip.z + dz);
          if (gap > 0.36 * K) dz += Math.min(gap - 0.36 * K, kind === 'table' ? 0.12 : 0.06);
          if (seat.edge != null) dz = Math.min(dz, Math.max(0, seat.edge - 0.12 - hip.z));
        }
        if (top && top.edge - (hip.z + dz) < G.belly + 0.06) dz = Math.max(-0.12, top.edge - G.belly - 0.06 - hip.z);
        plan.dz = Math.abs(dz) < 0.015 ? 0 : dz;
      }
      const dz = plan.dz;

      // feet on the floor
      if (kind !== 'chair' && told?.feet !== false) {
        [fL, fR].forEach((f, i) => {
          let z = f.z + dz;
          if (seat?.edge != null && seat.edge < 0.7 && kind !== 'keys') if (seat.edge > knee + dz - 0.08) z = Math.max(z, Math.min(seat.edge + G.shin + 0.02, knee + dz + 0.25));
          const g = floorAt(f.x, z, Math.min(0.32, h - 0.15));
          plan.feet[i] = { y: g == null ? 0 : clamp(g, -0.3, 0.3), z: z - (f.z + dz) };
        });
        if (top) plan.kneeMax = top.under - G.thigh * 0.8;
      }

      // hands on the top
      if (top && !told?.hands) {
        const reach = top.edge - (sh.z + dz), rise = top.h - (sh.y + plan.dy);
        const can = Math.hypot(Math.max(0, reach + 0.06), rise) < arm * (kind === 'table' ? 1.3 : 1.2) && rise < -0.02;
        const seed = hash(String(s.actor?.id ?? this.id) + this.curName);
        const put = (i, inset, x, style) => {
          const sg = i ? -1 : 1;
          let z = clamp(top.edge + inset, top.edge + 0.05, Math.max(top.edge + 0.05, top.far - 0.06));
          // keep within the arm's reach
          const lim = sh.z + dz + 0.08 + Math.sqrt(Math.max(0.01, (arm * 1.02) ** 2 - rise * rise));
          if (z > lim) z = Math.max(top.edge + 0.05, lim);
          // find a clear patch of table
          let px = x * sg, py = top.h;
          for (const [ox, oz] of [[0, 0], [0.06, 0], [-0.05, 0], [0, -0.05], [0.1, -0.03], [0, 0.06], [0.14, 0]]) {
            const qx = (x + ox) * sg, qz = Math.max(top.edge + 0.04, z + oz), y = L.down(qx, qz, top.h + 0.3, top.h - 0.05);
            if (y != null && y < top.h + 0.025) { px = qx; py = y; z = qz; break; }
          }
          plan.hands[i] = { x: px, y: py + T.palmM, z, style };
        };
        if (kind === 'table' && can) {
          const style = (seed >>> 4) % 3, inset = clamp(0.42 * K - (top.edge - hip.z - dz), 0.08, 0.2);
          if (style === 0) { put(0, inset, 0.07 * K, 'clasp'); put(1, inset + 0.01, 0.07 * K, 'clasp'); }
          else { put(0, inset, 0.15 * K, 'rest'); put(1, inset + 0.03, 0.16 * K, 'rest'); }
          plan.lean = clamp((reach - 0.3 * K) * 1.1 + (rise + 0.25) * 0.3, 0, 0.3);
        } else if (kind === 'seat' && can && top.edge - hip.z < T.tableNearM && !this.def.alien && T.tableRest) {
          const style = (seed >>> 4) % 3;
          if (style !== 2 || top.edge - hip.z < 0.34) { put(0, 0.12, 0.14 * K, 'rest'); put(1, 0.14, 0.15 * K, 'rest'); }
          else put(1, 0.12, 0.17 * K, 'rest');
          plan.lean = clamp((reach - 0.28 * K) * 1.1, 0.04, 0.28);
        } else if (kind === 'slump') {
          // the folded arms and the head over them meet the top
          const H = handsOf(this, this.cur), hy = ((H.L.y + H.R.y) / 2) * sc + plan.dy, hz = ((H.L.z + H.R.z) / 2) * sc + dz;
          const d = top.h + 0.035 - hy;
          plan.lean = clamp(-d / 0.42, -0.4, 0.3); plan.nod = Math.max(0, -plan.lean) * 0.6;
          const z0 = clamp(hz, top.edge + 0.1, Math.max(top.edge + 0.1, top.far - 0.08)); let z = z0, x0 = 0;
          // beside whatever stands on the table
          const busy = (x, zz) => { let n = 0; for (const i of [-0.16, -0.1, -0.04, 0, 0.04, 0.1, 0.16]) for (const j of [-0.03, 0, 0.03, 0.07]) { const y = L.down(x + i, zz + j, top.h + 0.3, top.h - 0.05); if (y == null || y > top.h + 0.05) n++; } return n; };
          let least = busy(0, z);
          if (least) for (const [ox, oz] of [[0, -0.04], [0.1, 0], [-0.1, 0], [0.16, -0.03], [-0.16, -0.03], [0.22, 0], [-0.22, 0]]) {
            const zz = Math.max(top.edge + 0.07, z0 + oz), n = busy(ox, zz); if (n < least) { least = n; x0 = ox; z = zz; if (!n) break; }
          }
          plan.hands[0] = { x: x0 + 0.04, y: top.h + 0.03, z, style: 'fold' }; plan.hands[1] = { x: x0 - 0.04, y: top.h + 0.06, z: z + 0.03, style: 'fold' };
        } else if (kind === 'keys') {
          this.keysY = Math.abs(top.h - 0.745) < 0.15 ? top.h + 0.015 : null; this.keysZ = this.keysY ? clamp(top.edge + 0.04, 0.3, 0.55) : null;
        }
      } else if (kind === 'keys') { this.keysY = this.keysZ = null; }
      if (kind === 'doze') {
        // a dangling arm that would hang through an armrest or the cushion comes to the lap
        const H = handsOf(this, this.cur);
        for (let i = 0; i < 2; i++) {
          const q = (i ? H.R : H.L).clone().multiplyScalar(sc); if (Math.abs(q.x) < 0.24 * K) continue;
          const y0 = q.y + plan.dy;
          for (const [ox, oz] of [[0, 0], [-0.03, 0.04], [0, -0.04], [0.03, 0.04], [0, 0.05]]) if (L.down(q.x + ox * Math.sign(q.x), q.z + dz + oz, y0 + 0.3, y0 - 0.12) != null) { plan.hands[i] = { style: 'lap' }; break; }
        }
      }
      if (kind === 'doze' && seat?.back != null) {
        // a sleeper who leans back rests against the backrest
        const back = J('upperChest').z + dz - G.back;
        if (this.cur.name === 'sleepSlump_2' && back - seat.back > 0.05) plan.lean = -clamp((back - seat.back) * 1.5, 0, 0.2);
      }
      return plan;
    }

    // ---- on foot, kneeling or lying
    const H = kind === 'work' || kind === 'rail' || kind === 'bath' ? handsOf(this, this.cur) : null;
    if (kind === 'work') {
      const top = readTop(L, 0.68 * K, 1.25 * K, 0.1, 0.7, 0.13);
      if (!top || told?.hands || top.edge > 0.5) return plan;
      plan.top = top;
      const mz = ((H.L.z + H.R.z) / 2) * sc;
      plan.lean = clamp((((H.L.y + H.R.y) / 2) * sc - top.h - 0.1) * 0.8 + Math.max(0, top.edge - 0.35) * 0.8, 0, 0.25);
      const l0 = this.palmAt('L', V()), r0 = this.palmAt('R', V()); this.bend(plan.lean, 0, 0);
      const dl = this.palmAt('L', V()).sub(l0), dr = this.palmAt('R', V()).sub(r0), mL = H.L.clone().add(dl).multiplyScalar(sc), mR = H.R.clone().add(dr).multiplyScalar(sc);
      plan.work = { mid: [mL.y, mR.y], mz: [mL.z, mR.z], z: clamp(Math.max(mz, top.edge + 0.16), top.edge + 0.1, Math.max(top.edge + 0.1, 0.6 * K)), top: top.h, edge: top.edge };
    } else if (kind === 'rail') {
      const top = readTop(L, 0.7, 1.4, 0.1, 0.8, 0.2, true);
      if (!top) return plan;
      plan.top = top;
      // the clip rests its forearms on a rail 1 m high and 0.38 m ahead; follow any other
      const dz = top.edge - 0.38, d = top.h - 1.0;
      plan.dz = Math.abs(dz) < 0.04 ? 0 : clamp(dz, -0.25, 0.25);
      plan.lean = Math.abs(d) < 0.03 ? 0 : clamp(-d / 0.45, -0.3, 0.3);
      plan.rail = { y: top.h + 0.03 };
    } else if (kind === 'wall') {
      const ch = J('upperChest'), ds = [];
      for (const y of [ch.y, ch.y - 0.15, hip.y]) for (const x of [-0.12, 0.12]) { const d = L.along(x, y, 0.1, 0, -1, 0.9); if (d != null) ds.push(0.1 - d); }
      if (ds.length < 3) return plan;
      const wall = median(ds), back = Math.min(ch.z - G.back, hip.z - G.back);
      plan.wall = wall; plan.dz = clamp(wall - back + 0.01, -0.3, 0.25);
      // a sill or plinth below a recessed window stops the legs short
      if (plan.dz < 0) for (const y of [0.25, 0.45, 0.65]) { const d = L.along(0, y, 0.1, 0, -1, 0.9); if (d != null) plan.dz = Math.max(plan.dz, Math.min(0, 0.1 - d - (back - 0.1 * K))); }
    } else if (kind === 'bath') {
      for (let i = 0; i < 2; i++) {
        const sg = i ? -1 : 1, p = (i ? H.R : H.L).clone().multiplyScalar(sc); let best = null;
        for (let x = 0.2; x < 0.46; x += 0.02) { const y = L.down(x * sg, p.z, p.y + 0.15, p.y - 0.15); if (y != null && (!best || y > best.y + 0.01)) best = { x: (x + 0.02) * sg, y, z: p.z, style: 'rim' }; }
        if (best) { best.y += T.palmM; plan.hands[i] = best; }
      }
    } else if (kind === 'lie' || kind === 'ground') {
      const hs = [];
      for (const z of kind === 'lie' ? [-0.4, -0.15, 0.1, 0.35] : [-0.15, -0.05, 0.05]) { const y = L.down(hip.x, hip.z + z * K, hip.y + 0.35, -0.5); if (y != null) hs.push(y); }
      if (hs.length < 2) return plan;
      const g = median(hs); plan.ground = g;
      // heavy backs sink further in than the clip allows for
      const low = kind === 'lie' ? clamp(lowestOf(this, G, ['pelvis', 'belly', 'chest'], 0) + 0.03, -0.04, 0) : 0;
      const d = g - low;
      plan.dy = Math.abs(d) < 0.015 ? 0 : clamp(d, -0.3, 0.4);
    } else if (kind === 'kneel') {
      const g = L.broad(0, 0, 0.3, -0.4, 0.12);
      if (g != null && Math.abs(g) > 0.02) plan.dy = clamp(g, -0.3, 0.3);
      // something solid where the forward knee would be: kneel a little further back
      let back = 0;
      ['L', 'R'].forEach((sd, i) => {
        const f = J('foot' + sd), kn = J('shin' + sd); if (f.z < 0.15) return;
        const ds = [];
        for (const y of [0.2, 0.35, kn.y]) for (const x of [-0.15, 0.15]) { const d = L.along(x, y, -0.1, 0, 1, f.z + 0.3); if (d != null) ds.push(d - 0.1); }
        if (ds.length >= 4) { back = Math.max(back, Math.max(f.z + 0.14, kn.z + 0.08) - median(ds)); return; }
        // or a small thing underfoot
        if (L.down(f.x, f.z, 0.6, 0.12) == null) return;
        for (let z = f.z - 0.04; z > 0.05; z -= 0.04) if (L.down(f.x, z + 0.12, 0.6, 0.12) == null) { plan.feet[i] = { y: 0, z: z - f.z }; break; }
      });
      if (back > 0.03) plan.dz = -Math.min(back, 0.3);
    }
    return plan;
  }

  // ------------------------------------------------------------ once the body is posed
  fitLimbs(dt, s, fresh) {
    const S = this.seatfit; if (!S) return;
    S.shape[0] = S.shape[1] = null;
    if (S.was) this.fitWith(S, S.was, S.wasW, s, true);
    if (S.plan) this.fitWith(S, S.plan, S.w, s, false);
  }
  fitWith(S, P, weight, s, leaving) {
    if (!P.feet || P.none && !P.top) return;
    const a = this.acting, w = smooth(weight) * (a && a.into && !a.mask ? 1 - a.w : 1);
    if (w < 0.01) return;
    const sc = this.scale, u = 1 / sc, B = this.B, G = girth(this);
    const told = this.fit?.on ? this.fit.t : null;

    // legs
    for (let i = 0; i < 2; i++) {
      const F = P.feet[i]; if (!F || leaving) continue;
      const sd = i ? 'R' : 'L', fb = B['foot' + sd];
      this.chain(fb, q1, a3);
      const lift = S.off.y * u;
      g3.copy(a3); g3.y += (F.y * u - lift) * w; g3.z += F.z * u * w;
      if (P.kneeMax != null) { // knees stay under the table
        this.joint('shin' + sd, b3); const over = b3.y - P.kneeMax * u;
        if (over > 0) { g3.z += Math.min(over * 1.5, 0.15 * u) * w; }
      }
      if (g3.distanceToSquared(a3) < 1e-6) continue;
      this.joint('thigh' + sd, b3); this.joint('shin' + sd, c3);
      e3.lerpVectors(b3, a3, 0.5).negate().add(c3); e3.z += 0.05; e3.y += 0.05;
      this.legTo(sd, g3, q1, e3);
    }

    // hands
    const free = (a && a.mask !== 'head' && !a.add ? 1 - a.w : 1);
    let busyL = false, busyR = false;
    for (const k in this.slots) { const sl = this.slots[k]; if (!sl.base) continue; if (sl.mode === 'chest' || sl.mode === 'staff') busyL = busyR = true; else if (sl.bone === 'handL') busyL = true; else busyR = true; }
    let overK = 1;
    if (this.overW > 0.01 && this.overName !== this.curName) { if (/^(holdPhone|holdUp|smoke|drink)$/.test(this.overName || '')) busyR = true; else overK = 1 - this.overW; }
    const staged = s.actor?.hands;
    for (let i = 0; i < 2; i++) {
      const sd = i ? 'R' : 'L', sg = i ? -1 : 1;
      if (told && (told[sd] !== undefined || told.hands)) continue;
      if (staged?.[sd] && !staged[sd].off) continue;
      const busy = i ? busyR : busyL, gest = this.bd?.H[i].w || 0;
      const H = P.hands[i];
      this.palmAt(sd, c3, q2);
      let k = w * free * overK * (1 - smooth(gest * 1.5));
      if (H && !busy) {
        if (k < 0.01) continue;
        if (H.style === 'lap') { this.joint('thigh' + sd, a3); this.joint('shin' + sd, b3); p3.lerpVectors(a3, b3, 0.55); p3.y += (G.thigh + 0.02) * u; }
        else p3.set(H.x * u, H.y * u, H.z * u);
        // a little of the clip's own life stays in the hand
        const drift = Math.sin(this.time * 0.4 + i * 2) * 0.006 * u; p3.z += drift;
        let grip = 'rest';
        switch (H.style) {
          case 'clasp': f3.set(-sg * 0.75, -0.05, 0.65); n3.set(-sg * 0.5, -0.85, 0); e3.set(sg * 0.8, -0.7, -0.2); grip = 'hold'; p3.y += 0.012 * u; break;
          case 'fold': f3.set(-sg, 0, 0.15); n3.set(0, -1, 0); e3.set(sg, -0.3, 0); break;
          case 'rim': f3.set(sg * 0.3, -0.1, 1); n3.set(sg * 0.2, -1, 0); e3.set(sg * 0.6, -0.2, -1); grip = 'rest'; break;
          default: f3.set(-sg * 0.35, -0.08, 1); n3.set(-sg * 0.15, -1, 0); e3.set(sg * 0.55, -1, -0.25);
        }
        this.armTo(sd, p3, k, handFrame(sd, f3.normalize(), n3.normalize(), qh), e3);
        if (k > 0.5) S.shape[i] = TOUCH_HANDS[grip];
      } else if (P.work) {
        const Wk = P.work; k = w * free * overK; if (k < 0.01) continue;
        // the captured motion of the hands, carried down onto the bench
        p3.copy(c3);
        p3.y = (Wk.top + 0.09 + clamp((c3.y * sc - Wk.mid[i]) * 0.6, -0.06, 0.2)) * u;
        p3.z = Math.max(Wk.edge + 0.06, Wk.z + clamp((c3.z * sc - Wk.mz[i]) * 0.7, -0.12, 0.12)) * u;
        this.armTo(sd, p3, k, q2, e3.set(sg * 0.6, -1, -0.3));
      } else if (P.rail) {
        if (k < 0.01) continue;
        if (c3.y < P.rail.y * u) { p3.copy(c3); p3.y = P.rail.y * u; this.armTo(sd, p3, k, q2, null); }
      } else if (P.top && P.seat !== undefined && P.kind !== 'keys') {
        // keep hands out of the table top
        const t = P.top, y = c3.y * sc, z = c3.z * sc;
        if (z > t.edge - 0.04 && y > t.h - 0.14 && y < t.h + T.palmM) {
          p3.copy(c3);
          if (y > t.h - 0.1 || gest > 0.1) p3.y = (t.h + T.palmM) * u; else p3.z = (t.edge - 0.06) * u;
          this.armTo(sd, p3, w, q2, null);
        }
      }
    }
  }

  // What was found and done, for tests and tools.
  fitReport() {
    const P = this.seatfit?.plan; if (!P) return null;
    const r = v => (v == null ? null : Math.round(v * 100) / 100);
    return { kind: P.kind, none: P.none || undefined, odd: P.odd, dy: r(P.dy), dz: r(P.dz), lean: r(P.lean), seat: P.seat && [r(P.seat.h), r(P.seat.edge), r(P.seat.back)], top: P.top && [r(P.top.h), r(P.top.edge)],
      hands: P.hands ? P.hands.map(h => h?.style || '-').join('/') : undefined, work: P.work ? r(P.work.z) : undefined, wall: P.wall != null ? r(P.wall) : undefined };
  }
}
