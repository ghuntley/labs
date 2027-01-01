// Maps simulation events to sounds: [name, variant, gain, pan, duck].
import { T } from '../core/tuning.js';

const BY_KIND = { plate: 'clink', dirty: 'clink', ware: 'clank', ext: 'clank' };

export class Cues {
  constructor() { this.n = 0; this.lastTick = -1; this.warnAt = 0; this.sprayAt = 0; this.stepAt = 0; this.coinN = 0; this.coinAt = 0; this.seen = new Set(); }
  map(e, K, mine = [0]) {
    const v = this.n++;
    const t = e.t >= 0 ? K.tiles[e.t] : null, c = K.chefs[e.c];
    const x = t ? t.x + 0.5 : c ? c.x : e.x ?? K.w / 2;
    const pan = Math.max(-0.7, Math.min(0.7, (x / K.w - 0.5) * 1.4));
    const g = e.c === undefined || e.c < 0 || mine.includes(e.c) ? 1 : 0.55;
    const one = (n, vr = 0, gg = 1, duck = false) => [[n, vr, g * gg, pan, duck]];
    switch (e.type) {
      case 'take': case 'put': { const k = BY_KIND[e.k]; return k ? one(k, v % (k === 'clink' ? 3 : 2), 0.8) : one(e.type, v % 3); }
      case 'plate': case 'merge': return one('plate');
      case 'stack': return one('clink', 1);
      case 'cook': return t?.item?.w > 0 || c?.held?.w > 0 ? one('sizzle') : one('plop');
      case 'pour': return one('pour');
      case 'bin': return one('bin');
      case 'soak': return one('splash');
      case 'chop': return one('chop', (v * 7) % 4, 0.8);
      case 'chopped': return one('chopped', 0, 0.8);
      case 'scrub': return one('scrub', v % 3, 0.8);
      case 'washed': return one('washed', 0, 0.7);
      case 'cooked': return one('ding', 0, 0.8);
      case 'fire': return [['fire', 0, 1, pan, true]];
      case 'spread': return one('fire', 0, 0.35);
      case 'doused': return one('doused');
      case 'serve': return [['serve', Math.max(0, Math.min(3, e.combo - 1)), 1, pan * 0.5, true]];
      case 'fail': return [['fail', 0, 1, 0, true]];
      case 'order': return [['order', 0, 0.8, -0.3, false]];
      case 'returned': return one('clink', 2, 0.6);
      case 'dash': return one('dash', e.c, 0.9);
      case 'bump': return one('bump');
      case 'throw': return one('throw');
      case 'catch': return one('catch');
      case 'land': return one('put', v % 3, 0.5);
      case 'lost': return K.L.theme === 'barge' ? one('splash', 0, 0.6) : [];
      case 'nope': return mine.includes(e.c) ? one('nope', 0, e.a === 2 ? 0.5 : 1) : [];
      case 'honk': return [['honk', 0, 0.8, 0, false]];
      case 'bonk': return [['bonk', 0, 1, pan, true]];
      case 'fall': return [['fall', 0, 1, pan, false], ...(K.L.theme === 'barge' ? [['bigsplash', 0, 0.9, pan, false, 0.4]] : [])];
      case 'respawn': return one('respawn');
      case 'portal': return one('portal', 0, 0.8);
      case 'gateWarn': return [['gate', 0, 0.8, 0, false]];
      case 'gateShut': case 'gateOpen': return [['clunk', 0, 0.5, 0, false]];
      case 'gustWarn': return [['wind', 0, 1, 0, false]];
      case 'gust': return [['wind', 0, 1, 0, false]];
      case 'count': return [['count', 0, 1, 0, false]];
      case 'go': return [['go', 0, 1, 0, true]];
      case 'rush': return [['rush', 0, 1, 0, true]];
      case 'end': return [['end', 0, 1, 0, true]];
      case 'join': return [['join', 0, 1, 0, false]];
      default: return [];
    }
  }
  // Continuous sounds that follow state.
  poll(K, now, mine = [0]) {
    const out = [];
    if (K.over || K.t < 0) return out;
    const s = Math.ceil(K.left);
    if (s <= 10 && s !== this.lastTick) { this.lastTick = s; out.push(['tick', s % 2, 1, 0, false]); }
    let worst = 0, wx = 0;
    for (const t of K.stoves) { const w = t.item; if (w?.k === 'ware' && !w.bn && w.ck - 1 > worst) { worst = w.ck - 1; wx = t.x; } }
    if (worst > T.warnAt && now >= this.warnAt) { this.warnAt = now + 0.9 - (worst - T.warnAt) * 1.1; out.push(['warn', 0, 0.9, (wx / K.w - 0.5), false]); }
    for (const c of K.chefs) {
      if (c.spray && now >= this.sprayAt) { this.sprayAt = now + 0.33; out.push(['spray', 0, 1, c.x / K.w - 0.5, false]); }
      if (mine.includes(c.i) && Math.hypot(c.vx, c.vz) > 3 && now >= this.stepAt) { this.stepAt = now + 0.19; out.push(['step', this.n++ % 3, 1, 0, false]); }
    }
    for (const car of K.cars) if (car.warn <= 0 && !this.seen.has(car.id)) { this.seen.add(car.id); out.push(['vroom', 0, 0.8, 0, false]); }
    return out;
  }
  coin(now) {
    if (now - this.coinAt > 0.8) this.coinN = 0;
    if (now - this.coinAt < 0.05) return null;
    this.coinAt = now;
    return ['coin', Math.min(5, this.coinN++), 0.8, -0.4, false];
  }
}
