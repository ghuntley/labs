// Picks and voices combat barks without ever talking over scripted dialogue.
import LINES from './lines/barks.js';
import { EMOTION_FACE, speakerName } from '../core/vocab.js';
import { TUNE } from './tuning.js';

const GROUPS = {};
for (const id of Object.keys(LINES)) { const k = id.split('.').slice(0, 2).join('.'); (GROUPS[k] ||= []).push(id); }
GROUPS['cop.alert'].push('cop.freeze');
const dur = text => Math.max(1.2, text.length / 15 + 0.3);

export function barkGroup(a) {
  if (a.f?.def?.bark !== undefined) return a.f.def.bark;
  if (GROUPS[a.cast + '.alert'] || GROUPS[a.cast + '.kill'] || GROUPS[a.cast + '.warn'] || GROUPS[a.cast + '.attack']) {
    if (a.cast === 'cop' && a.f?.arch?.bark === 'swat') return 'swat';
    return a.cast;
  }
  if (a.f?.hero) return null;
  return a.f?.arch?.bark || (a.f?.arch?.role === 'agent' ? 'jones' : null);
}

export class Barks {
  constructor(c) { this.c = c; this.g = c.g; this.used = {}; this.reset(); }
  reset() { this.used = {}; this.cur = null; this.cool = 1.0; this.said = new Set(); }
  get enabled() { return TUNE.on.barks && this.c.enc?.spec.barks !== false && !this.c.noBarks && !this.g.quick; }

  pick(group, trig, a) {
    let ids = GROUPS[`${group}.${trig}`]; if (!ids) return null;
    if (group === 'civ') { const fem = a?.cast === 'civilianf'; const m = ids.filter(i => /woman/.test(LINES[i].who) === fem); if (m.length) ids = m; }
    const k = group + trig, n = this.used[k] ?? Math.floor(this.g.rand() * ids.length); this.used[k] = n + 1;
    return ids[n % ids.length];
  }
  say(a, trig, force = false) {
    if (!this.enabled || !a) return false;
    if (!force && (this.cool > 0 || this.cur || this.g.rand() > TUNE.flow.barkChance)) return false;
    const grp = barkGroup(a); if (!grp) return false;
    const id = this.pick(grp, trig, a); if (!id) return false;
    if (trig === 'one' || trig === 'alert' && a.f?.hero) { if (this.said.has(id)) return false; this.said.add(id); }
    return this.play(id, a, force);
  }
  // Play one bark by id. Returns false when dialogue has the floor.
  play(id, a = null, force = false) {
    const g = this.g, l = LINES[id]; if (!l || g.line || g.cine || g.skipping || g.state !== 'play') return false;
    if (this.cur) { if (!force) return false; this.stop(); }
    const d = g.env.voice?.('barks', id) || dur(l.text);
    const L = this.cur = { ...l, id, name: l.name || speakerName(l.who), t: 0, dur: d, actorRef: l.vo ? null : a, radio: !!l.radio, bark: true, chapter: 'barks' };
    this.sub = g.ui.sub = { who: L.name, id: l.who, text: l.text, radio: !!l.vo, bark: true };
    if (L.actorRef) { L.actorRef.speaking = L; }
    g.event('line', { line: L, chapter: 'barks' }); g.event('bark', { id, actor: a, text: l.text });
    this.cool = TUNE.flow.barkGapSec + d;
    return true;
  }
  update(rdt) {
    this.cool -= rdt; const L = this.cur; if (!L) return;
    if (this.g.line || this.g.cine) return this.stop(true);
    L.t += rdt; if (L.t >= L.dur) this.stop();
  }
  stop(silent) {
    const L = this.cur; if (!L) return; this.cur = null;
    if (L.actorRef && L.actorRef.speaking === L) L.actorRef.speaking = null;
    if (this.g.ui.sub === this.sub) this.g.ui.sub = null;
    if (!silent || !this.g.line) this.g.event('lineEnd', { line: L });
  }
}
