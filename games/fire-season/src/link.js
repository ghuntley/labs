// Pure translation between a local Game and the shared valley on the hub.
import { T } from './tuning.js';
import { W, H, X0, X1 } from './map.js';
import { S } from './fire.js';
import { NEIGHBOURS, RATINGS } from './content.js';
import { clamp } from './rng.js';

export const MODE = 'front-v1';
export const BOARD = 'summer-v1';
const PHASE = { prep: 0, fire: 1, report: 2, over: 3 };
const int = (v, lo, hi) => clamp(Math.round(Number.isFinite(v) ? v : lo), lo, hi);

// 12 x 8 overview of the district, one bit per block, as 24 hex digits.
export function overview(game) {
  const bits = new Uint8Array(96), f = game.fire;
  if (game.phase === 'fire') for (const i of f.burning) {
    if (f.state[i] !== S.BURN) continue;
    const x = i % W, y = (i / W) | 0;
    if (x < X0 || x >= X1) continue;
    bits[Math.floor((y / H) * 8) * 12 + Math.floor(((x - X0) / (X1 - X0)) * 12)] = 1;
  }
  let out = '';
  for (let k = 0; k < 24; k++) out += ((bits[k * 4] << 3) | (bits[k * 4 + 1] << 2) | (bits[k * 4 + 2] << 1) | bits[k * 4 + 3]).toString(16);
  return out;
}
export function readOverview(m) {
  const out = [];
  for (const ch of m) { const v = parseInt(ch, 16); out.push((v >> 3) & 1, (v >> 2) & 1, (v >> 1) & 1, v & 1); }
  return out;
}

export function statusText(s) {
  if (!s) return 'Arriving\u2026';
  if (s.p === 0) return s.d === 0 ? 'Preparing for summer' : `Planning day ${s.d + 1}`;
  if (s.p === 2) return `Day ${s.d + 1} done`;
  if (s.p === 3) return 'Summer finished';
  if (s.p === 4) return 'Chasing a suspect';
  return s.f ? `Day ${s.d + 1} \u00b7 ${RATINGS[s.r].name} \u00b7 ${s.f} burning` : `Day ${s.d + 1} \u00b7 all quiet`;
}

export function shortStatus(s) {
  if (!s) return 'Arriving\u2026';
  return ['Planning', s.f ? `${s.f} alight` : 'On patrol', 'Shift done', 'Summer over', 'In pursuit'][s.p] || '';
}

export class Link {
  constructor(game, run = Math.floor(Math.random() * 1e9)) {
    this.game = game;
    this.run = run;
    this.slot = run % 4;
    this.n = 0; this.t = 0; this.k = 0;
    this.outbox = [];
    this.inflight = false;
    this.banked = [];
    this.joint = null;
    this.peers = 0;
    this.reset();
  }
  reset() {
    this.me = 0; this.seenAid = -1; this.inflight = false; this.outbox = [];
    this.done = new Set();
  }
  get linked() { return this.me > 0; }

  detach() {
    for (const s of this.game.sides) if (s.live) this.release(s.k);
    this.joint = null;
    this.peers = 0;
    this.me = 0; this.seenAid = -1; this.inflight = false; this.outbox = [];
  }
  release(k) {
    const g = this.game, old = g.sides[k];
    const used = g.sides[1 - k].n;
    let n = old.home ?? k;
    if (n === used) n = (n + 1) % 4;
    const s = g.makeSide(k, n);
    Object.assign(s, { aiNext: 20, aiHelp: 30, asked: true, crossCool: 10, cool: old.cool });
    g.sides[k] = s;
    if (this.joint?.k === k) this.joint = null;
    g.emit('peerLeft', { side: s, name: old.name });
  }

  sendAid(k, kind) {
    const s = this.game.sides[k];
    if (!s.live || !this.me) return false;
    if (this.outbox.length < 3) this.outbox.push({ t: s.seat, k: kind });
    return true;
  }

  packet() {
    const g = this.game;
    if (!this.inflight && this.outbox.length && this.primed) {
      const o = this.outbox.shift();
      this.n++; this.t = o.t; this.k = o.k; this.inflight = true;
    }
    const fire = g.phase === 'fire';
    const burning = fire ? g.liveIncidents().reduce((a, i) => a + i.mine, 0) : 0;
    const e = fire ? [...g.edgeProfile(0), ...g.edgeProfile(1)].join('') : '000000000000';
    let j = 0, l = 0;
    if (this.joint && fire) {
      j = this.joint.id;
      const inc = g.sides[this.joint.k].joint?.inc;
      l = inc && inc.mine === undefined ? int(inc.alive, 1, 99) : int(g.jointLoad(this.joint.k), 0, 99);
    }
    return {
      g: int(this.run, 0, 1e9), o: this.slot,
      p: fire && g.alert?.active ? 4 : PHASE[g.phase] ?? 0,
      d: int(g.day, 0, 9), r: int(g.fire.rating, 0, 3),
      w: ((Math.round(g.fire.wind.angle / (Math.PI / 4)) % 8) + 8) % 8,
      h: int((g.standing / g.mine.length) * 100, 0, 100),
      f: int(burning, 0, 999), s: int(g.score, 0, T.maxScore),
      e, m: overview(g), q: g.askT > 0 && fire ? 1 : 0,
      n: this.n, t: int(this.t, 0, 1e9), k: this.k ? 1 : 0, j, l, c: fire ? int(T.daySec - g.time, 0, 300) : 0,
    };
  }

  // Fold a hub view into the local game.
  apply(view, playerId) {
    const w = view.shared, g = this.game;
    const mine = view.members.find(m => m.playerId === playerId);
    if (!w || !mine) return;
    if (this.me !== mine.seatId) { this.me = mine.seatId; this.seenAid = w.aidN; this.primed = false; this.inflight = false; }
    if (mine.state) {
      this.primed = true;
      if (mine.state.n >= this.n) this.inflight = false;
      else if (!this.inflight) this.n = mine.state.n;
    }
    const mySeat = w.seats.find(s => s.id === this.me);
    if (mySeat && mySeat.slot >= 0) this.slot = mySeat.slot;
    this.won = w.won;

    // Share one forecast if we haven't started yet.
    if (g.phase === 'prep' && g.day === 0 && g.weatherSeed !== w.seed && !this.adopted) {
      this.adopted = true;
      g.setWeather(w.seed);
      g.ban = g.plan.rating >= 2;
      g.emit('forecast');
    }

    const want = [0, 0];
    for (const [a, b] of w.links) { if (a === this.me) want[1] = b; if (b === this.me) want[0] = a; }
    this.peers = view.members.filter(m => m.online && m.seatId !== this.me).length;
    for (const k of [0, 1]) {
      let s = g.sides[k];
      const seat = want[k];
      if (s.live && s.seat !== seat) { this.release(k); s = g.sides[k]; }
      if (!seat) continue;
      const m = view.members.find(q => q.seatId === seat), info = w.seats.find(q => q.id === seat);
      if (!m || !info) continue;
      if (!s.live) {
        const nb = NEIGHBOURS[info.slot] || NEIGHBOURS[0];
        const home = s.n;
        s = g.sides[k] = Object.assign(g.makeSide(k, info.slot), { live: true, seat, home, boss: m.name, name: nb.name, crossCool: 6, gave: 0 });
        g.emit('peerJoin', { side: s });
      }
      const st = m.state;
      s.gave = info.gave;
      s.status = statusText(st);
      s.short = shortStatus(st);
      if (!st) continue;
      const wasAsking = s.remote?.q;
      s.remote = { ...st, burning: st.f, busy: st.f > 60 || st.p === 4 };
      s.homesPct = st.h;
      if (st.q && !wasAsking) { s.ask = 20; g.emit('ask', { side: s }); }
      if (!st.q && wasAsking) s.ask = 0;
      // Their facing edge: my west neighbour's east edge touches me.
      if (g.phase === 'fire' && st.p === 1 && g.time < T.daySec - 15) {
        const edge = st.e.slice(k === 0 ? 6 : 0, k === 0 ? 12 : 6);
        let band = -1, top = 1;
        for (let b = 0; b < 6; b++) if (+edge[b] > top) { top = +edge[b]; band = b; }
        if (band >= 0) g.crossIn(k, band);
      }
    }

    for (const a of w.aid) {
      if (a.i <= this.seenAid) continue;
      this.seenAid = a.i;
      if (a.to !== this.me) continue;
      const k = g.sides.findIndex(s => s.live && s.seat === a.from);
      this.deliver({ k: k < 0 ? 0 : k, kind: a.k, name: (NEIGHBOURS[a.fs] || NEIGHBOURS[0]).name });
    }
    this.seenAid = Math.max(this.seenAid, w.aidN);

    for (const f of w.fronts) {
      if (f.a !== this.me && f.b !== this.me) continue;
      const k = f.a === this.me ? 1 : 0;
      if (f.st === 0 && !this.done.has(f.id) && this.joint?.id !== f.id && g.phase === 'fire' && g.sides[k].live) {
        this.done.add(f.id);
        this.joint = { id: f.id, k };
        g.startJoint(k, f.y / 100, f.id);
      } else if (f.st !== 0 && this.joint?.id === f.id) {
        this.joint = null;
        if (f.st === 1) g.jointWon(k);
        else if (g.sides[k].joint) { g.sides[k].joint = null; g.emit('jointEnd', { side: g.sides[k] }); }
      }
    }
  }

  deliver(a) {
    const g = this.game;
    if (g.phase === 'fire' && !g.alert?.active) { g.askT = 0; g.reply = null; g.receiveAid(a.k, a.kind); return; }
    if (g.phase === 'over') return;
    if (this.banked.length < 2) { this.banked.push(a); g.emit('aidBanked', a); }
  }

  update(dt) {
    const g = this.game;
    if (g.phase !== 'fire') { this.joint = null; return; }
    if (this.banked.length && g.time > 6 && g.liveIncidents().length && !g.alert?.active) {
      const a = this.banked.shift();
      g.receiveAid(a.k, a.kind);
    }
  }
}

// Career record kept between summers.
export const RECORD = {
  initial: { best: 0, summers: 0, wins: 0, busts: 0, medals: 0 },
  valid: d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 5 &&
    ['best', 'summers', 'wins', 'busts', 'medals'].every(k => Object.hasOwn(d, k) && Number.isSafeInteger(d[k]) && d[k] >= 0) &&
    d.best <= T.maxScore && d.summers <= 1e6 && d.wins <= d.summers && d.busts <= 1e7 && d.medals <= 63,
  legacy: () => null,
  describe: d => `Best ${d.best.toLocaleString()} \u00b7 ${d.wins}/${d.summers} summers survived \u00b7 ${d.busts} busts`,
};
export function addResult(rec, game) {
  const r = game.result;
  return {
    best: Math.max(rec.best, int(r.score, 0, T.maxScore)),
    summers: Math.min(1e6, rec.summers + 1),
    wins: Math.min(1e6, rec.wins + (r.won ? 1 : 0)),
    busts: Math.min(1e7, rec.busts + game.stats.busts),
    medals: (rec.medals | r.medals) & 63,
  };
}
