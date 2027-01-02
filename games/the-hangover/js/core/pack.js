// Brings friends online into the running scene.
// A friend playing one of your companions takes that companion over while you
// both roam; anyone else walks beside you as a guest.
import { Actor } from './body.js';
import { TUNE } from './tuning.js';
import { CHAPTERS } from './chapters.js';
import { PACK } from './catalog.js';
import { ACT, GESTURES, NET, actOf, roaming, findId, placeId, sceneId, sceneOf } from './wire.js';

export class Pack {
  constructor(makeLink, sides = [], say = () => {}) {
    this.sides = sides; this.say = say; this.g = null; this.bodies = new Map(); this.shared = new Set(); this.boost = 0; this.known = new Set();
    this.link = makeLink({
      status: s => { if (s !== 'live') this.release(); this.say('status', s); },
      join: p => this.say('note', `${p.name} joined the pack`),
      part: p => this.say('note', `${p.name} left the pack`),
      back: p => { this.boost = TUNE.backBoostSec; if (this.g) { this.g.sound('cheer'); this.g.stats.helped++; } this.say('note', `${p?.name || 'A friend'} has your back`); },
      streak: () => { this.g?.sound('jackpot'); this.say('note', 'Hot streak! The whole pack is on a roll'); },
      bet: b => { this.g?.sound('chips_clack'); this.say('note', `Side bet: ${b.need} good moves together`); },
      betEnd: (won, mine) => { if (won && this.g) { this.g.sound('chips_win'); if (mine) this.g.points(TUNE.pointsBet, 'bet'); } this.say('note', won ? 'Side bet won' : 'Side bet lost'); },
      gesture: (k, p) => { const b = this.bodies.get(p.id); if (b && GESTURES[k]) b.actor.play(GESTURES[k], { upper: true }); },
      finds: list => { this.finds = list; this.adopt(); },
    });
  }
  get scene() { return this.g ? sceneId(this.g.chapter.id, this.g.index, this.sides) : NET.maxScene; }
  get place() { return this.g?.placeId ? placeId(this.g.placeId, this.g.variant) : 0; }
  pose() {
    const g = this.g; if (!g) return null;
    const a = g.me, body = a?.ride?.host || a;
    return { scene: this.scene, place: this.place, who: a?.who || 'phil', pos: body ? body.pos : [0, 0, 0], heading: body ? body.heading : 0, act: actOf(g) };
  }
  // Leave while paused, remembering where friends were.
  rest() { this.seen = [...this.link.peers.values()].map(p => ({ id: p.id, name: p.name, scene: p.scene })); this.detach(); }
  attach(g) {
    this.seen = []; this.at = this.scene;
    this.release(); this.g = g; this.shared = new Set(); this.known = new Set(); this.boost = 0;
    g.shared = this.shared; g.sharedHas = key => this.known.has(findId(key));
    this.link.moved(); this.link.attach(() => this.pose());
  }
  detach() { this.release(); this.link.leave(); if (this.g) { this.g.shared = null; this.g.sharedHas = null; this.g.assist = 0; } this.g = null; this.finds = null; }
  adopt() {
    if (!this.g || !this.finds) return;
    const s = this.scene;
    for (const f of this.finds) if (f[0] === s && !this.known.has(f[1])) this.known.add(f[1]);
  }
  event(e) {
    const L = this.link; if (!this.g || !L.want) return;
    switch (e.type) {
      case 'scene': this.bodies.clear(); this.g.guests.clear(); this.known = new Set(); this.at = sceneId(this.g.chapter.id, e.index, this.sides); L.moved(); this.adopt(); break;
      case 'shared': L.found(findId(e.key), this.at); break;
      case 'feat': L.deed(1); if (e.kind !== 'perfect') L.gesture(1, this.pose().pos); break;
      case 'clue': case 'photo': L.deed(1); break;
      case 'piece': if (!e.on && e.result?.won && e.result.grade >= 0.6) L.deed(2); break;
      case 'used': if (e.key === 'only') L.deed(1); break;
      case 'sceneDone': L.cleared(); break;
      case 'knack': L.gesture(3, this.pose().pos); break;
    }
  }
  // Back up the others.
  back() {
    if (!this.link.live || !this.link.peers.size) return false;
    if (!this.link.back(NET.backMs)) { this.g?.sound('ui_no'); return false; }
    this.g?.sound('cheer'); this.g?.me?.play('fist_pump', { upper: true }); this.link.gesture(1, this.pose().pos);
    this.say('note', 'You backed up the pack'); return true;
  }
  where(p) { const s = sceneOf(p.scene, this.sides); return s && { ...s, title: CHAPTERS.find(c => c.id === s.chapter)?.title || '' }; }
  here() { const pl = this.place, s = this.scene; return [...this.link.peers.values()].filter(p => p.place === pl && (p.scene >> 4) === (s >> 4)); }

  free(id) {
    const b = this.bodies.get(id); if (!b) return; this.bodies.delete(id);
    if (b.own) { b.actor.gone = true; this.g?.guests.delete(b.actor.id); }
    else { b.actor.guest = null; if (b.actor.drive === b.drive) { b.actor.drive = null; b.actor.speed = 0; if (this.g?.me) this.g.regroup(); } }
  }
  release() { for (const id of [...this.bodies.keys()]) this.free(id); if (this.g) this.g.assist = 0; }

  update(dt) {
    const g = this.g, L = this.link; if (!g) return;
    L.update(dt);
    if (!L.live) return;
    this.boost = Math.max(0, this.boost - dt);
    g.assist = L.streak ? 1 : this.boost > 0 ? TUNE.backBoost : L.peers.size ? TUNE.packAssist : 0;
    const mine = roaming(actOf(g)) && !g.ui.game, keep = new Set();
    if (mine) for (const p of this.here()) {
      if (!roaming(p.act)) continue;
      keep.add(p.id);
      let b = this.bodies.get(p.id);
      const pal = g.party.find(a => a.who === p.who && a !== g.me && !a.fixed && !a.stay && a.visible && (!a.guest || a.guest === p.id) && (!a.trip || a.trip.soft));
      if (b && (b.who !== p.who || b.actor.gone || (b.own ? !!pal : b.actor !== pal || b.actor.drive !== b.drive))) { this.free(p.id); b = null; }
      if (!b) {
        const drive = (a, dt) => {
          if ((a.trip && !a.trip.soft) || a.fixed || a.stay) { this.free(p.id); return false; }
          a.pos = [p.pos[0], p.pos[1], p.pos[2]]; a.heading = p.heading; a.speed = p.speed; a.settle(); return true;
        };
        let actor = pal;
        if (actor) { actor.stop(); actor.guest = p.id; }
        else {
          // Two players on the same friend: the guest borrows another of the pack.
          const taken = new Set([...g.actors.values()].map(a => a.who).concat([...g.guests.values()].map(a => a.who)));
          const who = taken.has(p.who) ? PACK.find(w => !taken.has(w) && w !== 'doug') || 'man' : p.who;
          const look = g.me.look && PACK.includes(g.me.who) && PACK.includes(who) ? g.me.look : '';
          actor = new Actor(g, 'guest' + p.id, who, { solid: false, seed: p.id });
          if (look && ['day', 'night', 'rough', 'tux'].includes(look) && !(who === 'doug' && look === 'rough')) actor.look = look;
          actor.place(p.pos, p.heading); g.guests.set(actor.id, actor);
        }
        actor.drive = drive; b = { actor, drive, own: !pal, who: p.who, peer: p }; this.bodies.set(p.id, b);
      }
    }
    for (const id of [...this.bodies.keys()]) if (!keep.has(id)) this.free(id);
  }
}
