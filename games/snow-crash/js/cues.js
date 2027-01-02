// Maps simulation events to sounds. Pure, so the trailer can log the same cues.
const META = new Set(['street', 'door', 'blacksun', 'office', 'babel', 'delta', 'ngoffice', 'void', 'rifeland', 'arena', 'flatland']);
const WET = new Set(['sea', 'canals', 'liferaft', 'raft', 'core', 'deck', 'carrier', 'pier', 'harbor']);
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
const step = n => 2 ** (SCALE[Math.min(SCALE.length - 1, n || 0)] / 12);

export function scoreFor(g) {
  if (!g) return 'theme';
  const m = g.mode;
  if (m === 'duel' || m === 'shoot' || m === 'hound' || g.p.chase || g.p.joust || g.p.shells || g.p.fire || g.p.raid || g.craft === 'fido') return 'fight';
  if (g.track) return META.has(g.set) ? 'meta' : m === 'boat' ? 'sea' : 'drive';
  if (g.foes?.length || g.kind === 'resist' || g.kind === 'polygraph' || g.kind === 'snowscan' || g.goal === 'tail' || g.goal === 'stalk') return 'tense';
  if (META.has(g.set)) return 'meta';
  return WET.has(g.set) ? 'sea' : 'calm';
}

export class Cues {
  constructor() { this.n = 0; this.t = 0; this.last = {}; }
  frame(g, events, dt) {
    const out = []; this.t += dt;
    const j = () => 0.94 + ((this.n = (this.n * 7 + 13) % 101) / 101) * 0.12;
    const play = (name, gain = 1, rate = 1, pan = 0, duck = 0, gap = 0.03) => { if (this.t - (this.last[name] ?? -9) < gap) return; this.last[name] = this.t; out.push({ name, gain, rate, pan, duck }); };
    const meta = META.has(g.set), blade = g.mode === 'duel' || (g.pov === 'hiro' && g.foes?.length) || g.track;
    for (const e of events) switch (e.type) {
      case 'line': if (e.late) break; if (e.line.title) play('card', e.voiced ? 0.4 : 0.8); else if (e.talk) play('next', e.voiced ? 0.25 : 0.8, j()); break;
      case 'deny': play('deny', 0.8, 1, 0, 0, 0.25); break;
      case 'move': case 'turn': play('ui', 0.6, j()); break;
      case 'open': play('good', 0.6); break;
      case 'good': play('good', 0.8, step(e.n % 5)); break;
      case 'bad': play('bad', 0.8); break;
      case 'key': play('key', 0.8, j()); break;
      case 'jolt': play('glitch', 0.6); break;
      case 'warn': play('warn', 0.9, 1, (e.side || 0) * 0.6, 0, 0.5); break;
      case 'telegraph': play(e.red ? 'teleRed' : 'tele', 0.8, 1, 0, 0, 0.15); break;
      case 'spotted': play('warn', 0.7, 1.2, 0, 0, 1); break;
      case 'swing': play(e.heavy ? 'swish2' : (e.n || 0) % 2 ? 'swish1' : 'swish0', blade ? 0.9 : 0.5, j()); break;
      case 'charge': play('tele', 0.6, 0.7); break;
      case 'guard': play('swish0', 0.3, 1.4); break;
      case 'foeSwing': play('swish1', 0.6, 0.8 * j()); break;
      case 'throw': play('near', 0.8, 1.2); break;
      case 'hit': play(e.heavy ? 'heavy' : !blade ? 'punch' : this.n % 2 ? 'cut0' : 'cut1', 0.9, j(), 0, e.heavy ? 0.5 : 0); if (e.riposte) play('good', 0.5, 1.5); break;
      case 'assist': play('cut1', 0.3, 1.2, 0, 0, 0.2); break;
      case 'blocked': case 'block': play('block', 0.8, j()); break;
      case 'parry': play('parry', 1, j(), 0, 0.8); break;
      case 'perfect': play('fling', 0.7, 0.7); break;
      case 'down': play(meta ? 'glitch' : 'down', 0.9, j(), 0, 0.6); if (e.last) play('heavy', 1, 0.7); break;
      case 'hurt': if (e.n > 0 && g.mode !== 'puzzle') play('hurt', 0.8, j(), 0, 0.5); break;
      case 'dash': play('dash', 0.8, g.hound ? 0.7 : j()); break;
      case 'step': play(this.n++ % 2 ? 'step0' : 'step1', 0.8, j()); break;
      case 'shock': play('shock', 0.9, 1, 0, 0.6); break;
      case 'cloak': case 'gaze': play('glitch', 0.8); break;
      case 'bark': play('bark', 0.9, j()); break;
      case 'fury': case 'phase': play('power', 0.9, e.type === 'phase' ? 0.6 : 1, 0, 0.6); break;
      case 'wave': play('alarm', 0.5, 0.8); break;
      case 'item': case 'grab': play('item', 0.8); break;
      case 'mark': play('pick', 0.7, 0.75); break;
      case 'roam': play('win', 0.5); break;
      case 'shot': case 'foeShot': play('shot', 0.7, j()); break;
      case 'fire': play(this.n++ % 2 ? 'gun0' : 'gun1', 0.5, j(), 0.2, 0, 0.07); break;
      case 'boom': play(e.f.kind === 'trawler' || e.f.kind === 'hull' ? 'bigboom' : e.n % 2 ? 'boom0' : 'boom1', 1, j(), 0, 1); break;
      case 'blast': play('bigboom', 1, 1, 0, 1); break;
      case 'overheat': play('overheat', 0.8); break;
      case 'duck': play('dash', 0.6, 0.8); break;
      // rides
      case 'boost': play('boost', 0.8, j(), 0, 0.4); break;
      case 'near': play('near', 0.9, j(), (e.side || 0) * 0.7); play('pick', 0.4, step(e.n)); break;
      case 'crash': play(g.kind === 'boat' ? 'splash' : 'crash', 0.6 + (e.k || 0.5) * 0.4, j(), 0, 0.7); break;
      case 'scrape': play('scrape', 0.7, j(), (e.side || 0) * 0.6, 0, 0.3); break;
      case 'smash': play('smash', 0.8, j()); break;
      case 'wreck': play('crash', 0.7, 0.8); break;
      case 'flash': play(e.verb === 'Siren' ? 'siren' : e.verb === 'Pulse' || e.verb === 'Flash' || e.verb === 'Flare' ? 'shock' : 'horn', 0.6, e.verb === 'Flash' ? 1.5 : g.kind === 'boat' ? 0.5 : 1); break;
      case 'pick': play('pick', 0.6, step(e.n)); break;
      case 'drop': play('item', 0.9); break;
      case 'ring': play('good', 0.8, step(e.n)); break;
      case 'miss': play('deny', 0.6); break;
      case 'poon': case 'pooned': play('poon', 0.9, j()); break;
      case 'fling': play('fling', 0.8, j()); break;
      case 'unpoon': play('back', 0.8); break;
      case 'push': play('step0', 2, 0.8); break;
      case 'jump': play('jump', 0.8, j()); break;
      case 'ramp': play('fling', 0.8, 0.8); break;
      case 'land': play('land', Math.min(1, 0.3 + e.hard / 20), j()); break;
      case 'bounce': play('heavy', 0.8, 0.8); break;
      case 'trick': play('good', 0.7, step(e.n)); break;
      case 'draft': play('near', 0.7, 0.6); break;
      case 'incoming': play(e.h.kind === 'shell' ? 'whistle' : 'warn', 0.7); break;
      case 'impact': play(g.kind === 'boat' ? 'splash' : 'boom0', 0.6, j()); break;
      case 'clash': play('parry', 1, 0.9, 0, 0.8); break;
      case 'rivalDown': case 'grounded': play('bigboom', 0.9, 1, 0, 1); break;
      case 'go': play('go', 0.9); break;
      case 'win': if (!g.manualLines && !g.roam) play('win', 0.8, 1, 0, 1); break;
      case 'lose': play('lose', 0.9, 1, 0, 1); break;
    }
    return out;
  }
}

// Continuous beds: name -> [gain, rate].
export function beds(g) {
  const o = {}; if (!g) return o;
  if (g.track) {
    const v = g.me.v, k = Math.min(1.3, v / g.top);
    if (g.kind === 'skate') { if (!g.me.air) o.roll = [0.25 * Math.min(1, v / 15), 0.6 + v / 25]; }
    else if (g.kind === 'fly') o.rotor = [0.35, 0.9 + k * 0.2];
    else if (g.craft === 'metabike' || g.craft === 'fido' || g.craft === 'pizza') o.hum = [0.12 + k * 0.1, 0.5 + k * 1.1];
    else if (g.craft !== 'liferaft') o.engine = [0.16 + k * 0.12, (g.craft === 'bike' ? 1.1 : 0.6) + ((k * 3) % 1) * 0.5 + k * 0.6];
    o.wind = [Math.max(0, k - 0.4) * 0.25 + (g.boosting ? 0.12 : 0), 0.8 + k * 0.4];
  }
  if (WET.has(g.set)) o.sea = [0.3, 1];
  else if (!META.has(g.set) && !g.track) o.city = [0.18, 1];
  if (g.set === 'gunship' || g.p.chopper) o.rotor = [0.18, 1];
  return o;
}
