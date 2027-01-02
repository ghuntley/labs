// Directs a conversation across everyone in the scene: who attends to whom, and where their eyes rest.
import * as THREE from '../vendor/three.js';
import { clamp, dist2 } from '../core/util.js';
import { TUNE as T } from './tuning.js';

const v3 = new THREE.Vector3();
const AUTO_TALK = /^(talk|talk2|talkAngry|talkSad|talkNervous)$/;

export class Director {
  constructor(R) { this.R = R; this.cheap = (R.q?.level ?? 2) === 0 && !R.speech; this.reset(); }
  reset() { this.line = null; this.cast = new Set(); this.pair = new Map(); this.mem = new WeakMap(); }

  // Once per line: who takes part in this exchange.
  hear(g) {
    const ln = g.line || null;
    if (ln === this.line) return;
    this.line = ln; this.pair.clear();
    if (!ln) return;
    const T_ = g.cam?.talk;
    if (!T_ || ln.over) { this.cast = new Set(); if (ln.a) this.cast.add(ln.a); if (g.me) this.cast.add(g.me); return; }
    if (this.lines !== T_.lines) {
      this.lines = T_.lines; this.cast = new Set();
      for (const l of T_.lines) { const o = g.speakerOf?.(l); if (o) this.cast.add(o); }
      if (g.me) this.cast.add(g.me);
    }
  }
  partner(g, a) {
    if (!this.pair.has(a)) this.pair.set(a, g.partner?.(a) || null);
    return this.pair.get(a);
  }

  // How much a listener is part of what is said, 0..1.
  attention(g, a, s) {
    const h = s.heard; if (!h) return 0;
    if (s.asleep || a.asleep) return 0;
    const o = h.a;
    if (!o) return a === g.me ? (h.fx === 'phone' ? 1 : 0.5) : this.cast.has(a) ? 0.6 : 0; // a voice from elsewhere
    const d = dist2(a.p, o.p);
    if (Math.abs(a.p[1] - o.p[1]) > 4) return 0;
    if (this.partner(g, o) === a) return 1;
    const near = clamp(1 - (d - T.hearNearM) / (T.hearFarM - T.hearNearM), 0, 1);
    if (this.cast.has(a)) return Math.max(0.5, near) * 0.85;
    return near * (h.over ? 0.3 : 0.5);
  }

  // The real eyes of whoever `look` points at.
  eyes(o, stage, out) {
    const f = stage?.figs?.get(o.id)?.fig;
    if (f?.bone && f.root.visible && !f.fresh) { f.bone('head', v3); out[0] = v3.x; out[1] = v3.y; out[2] = v3.z; return out; }
    const p = o.face(); out[0] = p[0]; out[1] = p[1]; out[2] = p[2]; return out;
  }
  whom(g, a, look) {
    if (a.lookAt) { const o = a.lookAt === 'me' ? g.me : a.lookAt.p ? a.lookAt : g.actors?.get?.(a.lookAt); return o || null; }
    const near = o => { if (!o || o === a || !o.p) return false; return Math.abs(o.p[0] - look[0]) < 1.2 && Math.abs(o.p[2] - look[2]) < 1.2 && (o.p[0] === look[0] && o.p[2] === look[2] || near2(o, look)); };
    const ln = g.line;
    if (ln?.a && near(ln.a)) return ln.a;
    if (ln?.a === a) { const o = this.partner(g, a); if (near(o)) return o; }
    if (near(g.me)) return g.me;
    const o = this.partner(g, a); return near(o) ? o : null;
  }

  drive(dt, s, { a, g, fig, stage }) {
    if (!a || !g) return;
    this.hear(g);
    let m = this.mem.get(fig); if (!m) this.mem.set(fig, (m = { look: [0, 0, 0], on: null, hold: 0, talk: 0 }));
    s.attend = this.cheap ? 0 : this.attention(g, a, s);
    // the body keeps its own stance while speaking; gestures are laid over it
    if (s.pose && s.pose !== a.pose) {
      if (!a.pose && AUTO_TALK.test(s.pose)) s.pose = null;
      else if (s.pose === 'sitTalk' && a.pose === 'sit') s.pose = 'sit';
    } else if (a.pose && AUTO_TALK.test(a.pose)) s.pose = null;
    fig.directed = !this.cheap;
    if (this.cheap) { if (s.heard) s.heard = null; return; }
    const inTalk = !!(s.line && !s.line.inner) || s.attend > 0.4;
    m.talk = inTalk ? T.talkHoldSec : Math.max(0, m.talk - dt);
    s.talking = m.talk > 0 || (!!g.cam?.talk && this.cast.has(a));
    s.scene = g.line ? g.line : m.key; if (g.line) m.key = g.line;
    // how closely the camera holds this figure
    const rig = stage?.rig, cine = s.cine || !!(g.cam?.shot || g.cam?.talk);
    let fr = 0;
    if (cine) {
      fr = s.subject ? 0.7 : 0.4;
      if (rig?.pos && rig.fov) {
        const d = Math.hypot(rig.pos[0] - a.p[0], rig.pos[1] - a.p[1] - 1.5, rig.pos[2] - a.p[2]), h = 2 * d * Math.tan((rig.fov * Math.PI) / 360);
        fr = clamp((T.frameWideM - h) / (T.frameWideM - T.frameCloseM), 0.25, 1);
        if (!s.subject && h > 3) fr = 0.2;
      }
    }
    s.frame = fr;

    // eyes meet the other's real eyes, and stay there through the pause between lines
    const ln = g.line, talking = !!g.cam?.talk;
    if (fig.fresh) m.hold = 0;
    if (!a.lookAt && !s.asleep && !ln && m.on && m.hold > 0 && m.on.show !== false && (a.speed || 0) < 0.5) {
      m.hold -= dt; s.look = this.eyes(m.on, stage, m.look);
    } else if (s.look && Array.isArray(s.look)) {
      const o = this.whom(g, a, s.look);
      if (o) {
        s.look = this.eyes(o, stage, m.look);
        if (ln && (talking || !ln.over)) { m.on = o; m.hold = T.lookHoldSec; } else if (o !== m.on) m.hold = 0;
      } else m.hold = 0;
    } else m.hold = 0;
  }
}
function near2(o, look) { const p = o.face(); return Math.abs(p[0] - look[0]) < 0.05 && Math.abs(p[2] - look[2]) < 0.05; }
