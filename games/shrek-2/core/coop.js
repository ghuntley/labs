// What live play means inside the simulation: companions on screen, shared blows,
// Fairy Dust, cheers and rescues. `link` is app/live.js or a stand-in.
import { TUNE } from './tuning.js';
import { N, ACT, EV } from './net.js';
import { Actor } from './actor.js';
import { CHARACTERS, MOVES, who } from './ids.js';
import { chapterIndex } from './chapters.js';
import { clamp, damp, damp3, dampAngle, dist, hash } from './math.js';

// Wire indices. Append only.
export const LOOKS = Object.entries(CHARACTERS).flatMap(([id, c]) => c.looks.map(l => `${id}:${l}`));
const MOVE_LIST = ['', ...Object.keys(MOVES)];
const lookIx = new Map(LOOKS.map((l, i) => [l, i])), moveIx = new Map(MOVE_LIST.map((m, i) => [m, i]));
export const lookIndex = a => lookIx.get(`${a.char}:${a.look}`) ?? 0;
export const stageKey = g => (g.stageId ? hash(g.stageId) & 65535 : 0);
export const placeKey = (ch, scene) => ((ch & 63) << 6) | (scene & 63);
export const PEER_COLORS = ['#ffb347', '#6ec6ff', '#ff7eb6', '#b79cff', '#7ee8c0', '#ff6b5e'];
export const peerColor = id => PEER_COLORS[(id - 1 + 600) % PEER_COLORS.length];
export const EMOTES = [['wave', 'waves'], ['cheer', 'cheers'], ['laugh', 'laughs'], ['bow', 'bows'], ['flex', 'shows off'], ['celebrate', 'celebrates'], ['thumbs_up', 'approves'], ['twirl', 'twirls']];

const FRIENDS = ['donkey', 'fiona', 'puss', 'shrek', 'wolf', 'pinocchio', 'pig:horst', 'pig:dieter'];
const SMALL = ['mouse', 'gingy', 'puss', 'puppy', 'pig:horst', 'pig:dieter'];

// Nobody wants two Shreks in one scene: a companion who mirrors someone present arrives as a friend.
export function companion(ref, taken, hero, seat) {
  const w = who(ref), h = hero ? hero.height : w.height;
  const fits = c => { const x = who(c).height; return x / h < 4 && h / x < 4; };
  if (!taken.has(w.id) && fits(ref)) return ref;
  const pool = (h < 0.6 ? SMALL : FRIENDS).filter(c => !taken.has(who(c).id) && fits(c));
  return pool.length ? pool[seat % pool.length] : h < 0.6 ? 'mouse' : 'wolf';
}

export class Coop {
  constructor(link) {
    Object.assign(this, { link, g: null, dustLeft: 0, cheerAt: -99, clock: 0, order: [], down: null, rescues: 0, coins: 0, emote: 0, rumble: null, feed: [] });
    link.host = this;
  }
  get live() { return this.link.live; }
  get peers() { return [...this.link.peers.values()]; }

  bind(g, o = {}) {
    this.unbind(); this.g = g; this.rumble = o.rumble || null;
    this.ch = this.rumble ? N.rumble : o.ch ?? chapterIndex(g.chapter?.id);
    if (this.ch < 0) this.ch = N.away;
    Object.assign(this, { order: [], down: null, rescues: 0, coins: 0 });
    g.coop = this; g.rescue = p => this.rescue(p);
    if (this.rumble && this.link.live && this.link.world) this.rumble.adopt(this.link.world.r, this.link);
  }
  unbind() {
    const g = this.g; if (!g) return;
    this.endDust(); this.clearPeers(); g.rescue = null; g.coop = null; this.g = null; this.rumble = null; this.down = null;
  }
  clearPeers() { if (this.g) { for (const a of this.g.peers.values()) a.gone = true; this.g.peers.clear(); } }
  note(text) { this.feed.push({ text, t: 4 }); if (this.feed.length > 3) this.feed.shift(); }

  // ------------------------------------------------------------ outgoing
  me() {
    const g = this.g; if (!g || !g.chapter) return { ch: N.away, act: ACT.HIDDEN };
    const p = g.player, b = g.body() || p, base = { ch: this.ch, scene: g.index, stage: stageKey(g) };
    if (!p || !b) return { ...base, act: ACT.HIDDEN };
    const act = !p.visible || g.state !== 'play' ? ACT.HIDDEN : !p.alive ? ACT.DOWN : g.cine ? ACT.BUSY : p.mount ? ACT.RIDE : !g.free ? ACT.BUSY
      : !b.grounded && b.mode === 'ground' ? ACT.AIR : p.crouch ? ACT.SNEAK : g.play?.fight ? ACT.FIGHT : ACT.FREE;
    const m = p.move || b.move;
    return { ...base, look: lookIndex(p), pos: b.pos, yaw: b.yaw, speed: b.speed, pose: moveIx.get(p.mount ? 'idle' : p.pose) || 0, act,
      move: m ? moveIx.get(m.name) || 0 : 0, seq: p.moveSeq + (b !== p ? b.moveSeq : 0), hp: p.maxHp ? clamp(p.hp / p.maxHp) : 1 };
  }
  sameScene(p) { return this.g && p.ch === this.ch && p.scene === this.g.index; }
  sameStage(p) { return this.g && p.stage === stageKey(this.g) && (p.ch === N.rumble) === (this.ch === N.rumble) && p.ch !== N.away; }
  here() { let n = 0; for (const p of this.link.peers.values()) if (this.sameScene(p)) n++; return n; }

  // Every simulation event passes through here.
  tap(e) {
    const g = this.g; if (!g) return;
    switch (e.type) {
      case 'clear': this.order = []; this.rescues = 0; this.down = null; this.clearPeers(); break;
      case 'stage': this.order = []; this.clearPeers(); break;
      case 'fighter': if (e.actor?.team === 'foe' && !this.order.includes(e.actor)) this.order.push(e.actor); break;
      case 'hit': {
        const t = e.target; if (this.rumble || e.remote || !t || t.team !== 'foe' || e.src !== g.player || !this.here()) break;
        let i = this.order.indexOf(t); if (i < 0) { i = this.order.push(t) - 1; }
        this.link.share(placeKey(this.ch, g.index), i, t.hp <= 0 ? 1 : e.dmg / (t.maxHp || 100)); break;
      }
      case 'ko': if (!e.remote && e.target?.team === 'foe' && !this.rumble) this.link.deed(TUNE.deedKo); break;
      case 'score': if (e.why === 'timing' && e.n >= 150) this.link.deed(TUNE.deedPerfect); break;
      case 'secret': this.link.deed(TUNE.deedSecret); break;
      case 'pickup': if (++this.coins % TUNE.deedCoins === 0) this.link.deed(1); break;
      case 'sceneDone': if (!this.rumble) this.link.deed(TUNE.deedScene); break;
    }
  }
  get cheerReady() { return this.live && this.clock - this.cheerAt >= N.cheerGapMs / 1000; }
  cheer() {
    const g = this.g; if (!g || !this.cheerReady || !this.link.cheer()) return false;
    this.cheerAt = this.clock; const p = g.player;
    if (p?.alive) { if (!g.cine && !p.mount && p.rig !== 'custom') p.play('cheer'); g.fx('sparkle', { actor: p, color: '#ffd76a' }); }
    g.sound('crowd_cheer', { vol: 0.5 });
    if (this.link.peers.size) this.note('You cheer on your friends');
    return true;
  }
  gesture(i = this.emote++ % EMOTES.length) {
    const g = this.g, p = g?.player; if (!p?.alive || g.cine) return false;
    p.play(EMOTES[i][0]); this.link.emit(EV.EMOTE, placeKey(this.ch, g.index), i); return true;
  }

  // ------------------------------------------------------------ incoming
  status(s) { this.onStatus?.(s); }
  joined(p) { this.note(`${p.name} joined the party`); }
  lost() { this.clearPeers(); this.rumble?.detach(); }
  world(w) { if (this.rumble) this.rumble.adopt(w.r, this.link); }
  event(e, p) {
    const g = this.g; if (!g) return;
    if (e.k === EV.HIT) {
      if (this.rumble || e.s !== placeKey(this.ch, g.index) || !g.play?.fight) return;
      const t = this.order[e.i]; if (!t?.alive || t.gone) return;
      const src = g.peers.get('peer' + p.id) || null;
      g.play.damage(t, e.v >= 1000 ? t.hp + 1 : (e.v / 1000) * t.maxHp * TUNE.sharedHitMul, src, { remote: true });
    } else if (e.k === EV.EMOTE) {
      const a = g.peers.get('peer' + p.id), [mv, verb] = EMOTES[e.i % EMOTES.length];
      if (a) { a.play(mv); this.note(`${p.name} ${verb}`); }
    }
  }
  dust() {
    const g = this.g; if (!g?.play) return;
    this.dustLeft = N.dustMs / 1000; this.warned = false;
    if (g.play.boost) Object.assign(g.play.boost, { dealt: TUNE.dustDealtMul, taken: TUNE.dustTakenMul });
    if (this.down || (this.rumble && g.player && !g.player.alive)) this.lift('Fairy Dust');
    g.play.heal?.();
    const p = g.player; if (p) { p.effect('sparkle', 1); g.fx('fairy_dust', { actor: p, dur: 2 }); g.fx('magic_burst', { actor: p, color: '#ffd76a' }); }
    g.sound('magic'); g.banner('Fairy Dust!', 'Stronger hits and tougher hide for everyone', 2.5);
  }
  endDust() {
    const g = this.g; if (!this.dustLeft && !this.dusted) return;
    this.dustLeft = 0; this.dusted = false;
    if (g?.play?.boost) Object.assign(g.play.boost, { dealt: 1, taken: 1 });
    g?.player?.effect('sparkle', 0);
  }
  cheered(p) {
    const g = this.g; if (!g) return;
    const a = g.peers.get('peer' + p.id); if (a) { a.play('cheer'); g.fx('sparkle', { actor: a, color: peerColor(p.id) }); }
    if (this.down || (this.rumble && g.player && !g.player.alive)) { this.lift(p.name); return; }
    if (g.player?.alive && g.play?.fight) { g.play.heal?.(g.player.maxHp * TUNE.cheerHealFrac); g.fx('hearts', { actor: g.player }); }
    g.sound('sparkle', { vol: 0.6 }); this.note(`${p.name} cheers you on`);
  }

  // ------------------------------------------------------------ rescue
  rescue(p) {
    const g = this.g;
    if (this.rumble) return !!g?.play?.fight && !this.rumble.over;
    if (!g || !this.live || !this.link.peers.size || !g.play?.fight || this.rescues >= TUNE.rescuesPerScene || g.auto) return false;
    if (this.down) return true;
    this.rescues++; this.down = { p, left: TUNE.rescueWaitSec, text: g.play.fight.spec?.failText || 'You got knocked flat!' };
    this.link.flush?.(); return true;
  }
  lift(by) {
    const g = this.g, p = g?.player; if (!p) return;
    if (this.rumble) this.rumble.rise(by); else { g.play.revive(p, TUNE.rescueHealFrac); g.meter(null); }
    this.down = null; g.fx('magic_burst', { actor: p, color: '#8fe36a' }); g.sound('success', { vol: 0.7 }); g.toast(`${by} got you back on your feet!`);
  }

  // ------------------------------------------------------------ per frame
  update(dt) {
    this.clock += dt;
    for (const f of this.feed) f.t -= dt; if (this.feed.some(f => f.t <= 0)) this.feed = this.feed.filter(f => f.t > 0);
    const g = this.g; if (!g) return;
    if (this.dustLeft > 0) {
      this.dusted = true; this.dustLeft -= dt;
      if (g.player && !g.player.fx.sparkle) g.player.effect('sparkle', 1);
      if (!this.warned && this.dustLeft < TUNE.dustWarnSec) { this.warned = true; this.note('The Fairy Dust is wearing off'); g.sound('shimmer', { vol: 0.5 }); }
      if (this.dustLeft <= 0) this.endDust();
    }
    if (this.down) {
      const D = this.down; D.left -= dt;
      if (D.p.alive || D.p.gone) { this.down = null; g.meter(null); }
      else if (!g.play?.fight) this.lift('Luck');
      else if (D.left <= 0 || !this.link.peers.size) { this.down = null; g.meter(null); const r = g.rescue; g.rescue = null; g.fail(D.text); g.rescue = r; }
      else g.meter('Hold on! A friend’s cheer will pick you up', D.left / TUNE.rescueWaitSec, { color: '#ffd76a' });
    }
    const list = g.play?.fight?.list; if (list && !this.rumble) for (const f of list) if (f.team === 'foe' && !this.order.includes(f)) this.order.push(f);
    this.syncPeers(dt);
  }
  syncPeers(dt) {
    const g = this.g, keep = new Set();
    if (this.live && g.stageId && !g.loading) for (const p of this.link.peers.values()) {
      if (!this.sameStage(p) || p.act === ACT.HIDDEN) continue;
      const id = 'peer' + p.id; keep.add(id); let a = g.peers.get(id);
      if (a && a.data.look !== p.look) { a.gone = true; g.peers.delete(id); a = null; }
      if (!a) {
        let ref = LOOKS[p.look] || 'wolf';
        if (!this.rumble) {
          const taken = new Set(); for (const o of [...g.actors.values(), ...g.peers.values()]) if (o.visible && (o === g.player || o.data.peer || CHARACTERS[o.char].owner === 'cast')) taken.add(o.char);
          ref = companion(ref, taken, g.player, p.id);
        }
        a = new Actor(g, id, ref, { name: p.name, team: 'hero', solid: false, seed: p.id, data: { peer: p.id, look: p.look, color: peerColor(p.id) } });
        a.pos = [...p.pos]; a.yaw = p.yaw; a.data.mseq = p.mseq; a.data.src = p;
        a.driver = (b, d) => { this.steer(b, d); return true; };
        g.peers.set(id, a); if (!g.cine) g.fx('poof', { pos: a.chest, scale: 0.6 });
      }
      a.data.src = p;
      a.visible = !g.cine && (this.rumble ? true : p.act !== ACT.BUSY || this.sameScene(p));
    }
    for (const [id, a] of g.peers) if (!keep.has(id)) { a.gone = true; g.peers.delete(id); }
  }
  steer(a, dt) {
    const p = a.data.src, age = Math.min(TUNE.peerLeadSec, Math.max(0, (Date.now() - (p.at || 0)) / 1000)), lead = p.speed * age;
    const to = [p.pos[0] + Math.sin(p.yaw) * lead, p.pos[1], p.pos[2] + Math.cos(p.yaw) * lead];
    if (dist(a.pos, to) > TUNE.peerSnapM * Math.max(1, a.k)) { a.pos = to; a.warped++; } else a.pos = damp3(a.pos, to, TUNE.peerSmoothRate, dt);
    a.yaw = dampAngle(a.yaw, p.yaw, TUNE.peerSmoothRate, dt); a.speed = damp(a.speed, p.speed, 10, dt);
    a.dir = [Math.sin(a.yaw), 0, Math.cos(a.yaw)]; a.vel = [a.dir[0] * a.speed, 0, a.dir[2] * a.speed];
    a.grounded = p.act !== ACT.AIR; a.crouch = p.act === ACT.SNEAK; a.hp = p.hp * a.maxHp;
    const down = p.act === ACT.DOWN;
    if (down && a.alive) { a.alive = false; a.play('ko'); }
    else if (!down && !a.alive) { a.alive = true; a.stopMove(); }
    const pose = MOVE_LIST[p.pose]; a.pose = pose && MOVES[pose]?.loop ? pose : 'idle';
    if (p.mseq !== a.data.mseq) { a.data.mseq = p.mseq; const m = MOVE_LIST[p.move]; if (m && !down && !MOVES[m].hold) a.play(m); }
  }
}
