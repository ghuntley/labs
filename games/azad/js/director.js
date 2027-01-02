// Stages spoken scenes in the halls, and the coming of the fire.
import * as THREE from './gfx/three.js';
import { lines } from './lines.js';
import { clearRun } from './rig.js';
import * as E from '../core/engine.js';
import { FIRE, WATER, MARSH } from '../core/data.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const BEAR = { g: ['chat', 'smile', 'nod'], h: ['insist', 'frown', 'point'], s: ['quiet', 'frown', null], c: ['quiet', 'frown', null], q: ['talk', '', 'flinch'], t: ['explain', '', null], '': ['talk', '', null] };
// Per-scene dressing: who appears only from a given line, and special business.
const CUES = {
  'arrival.intro': { from: { za: 4, nicosar: 6 }, until: { za: 6, pequil: 6 }, back: { pequil: 9 }, look: { gurgeh: 'gurgehRobe' }, extras: ['impguard', 'impguard'], at: { 7: d => d.pose('gurgeh', 'kneel'), 8: d => d.gesture('nicosar', 'offer'), 9: d => d.cast.gurgeh?.unpose() } },
  'arrival.trinev': { look: { gurgeh: 'gurgehRobe' }, from: { flere: 6 } },
  'judge.won': { at: { 0: d => d.approach('bermoiya') } },
  'judge.island': { at: { 1: d => d.gesture('gurgeh', 'shake') } },
  'three.hamin': { look: { hamin: 'haminOld' } },
  'pact.won': { from: { hamin: 3 }, look: { hamin: 'haminOld' } },
  'krowo.intro': { from: { krowo: 3 } },
  'judge.intro': { from: { bermoiya: 2 } },
  'ram.won': { from: { ram: 2 }, at: { 0: d => { d.app.sound.play('shot', 0.7); setTimeout(() => d.app.sound.play('shot', 0.5), 350); d.st.flash(0.2); } } },
  'emperor.intro': { at: { 3: d => d.gesture('gurgeh', 'bow') } },
  'emperor.tower': { from: { nicosar: 1 } },
  'emperor.won': { look: { flere: 'flereTrue' } },
  'learn.intro': { look: { gurgeh: 'gurgeh' } },
};
const ease = u => u * u * (3 - 2 * u);

export class Director {
  constructor(app) { this.app = app; this.st = app.stage; this.cast = {}; }

  look(who, ref) {
    const c = CUES[ref]?.look?.[who]; if (c) return c;
    if (who === 'gurgeh') return 'gurgehPlay';
    if (who === 'nicosar' && /^emperor\.fire/.test(ref)) return 'nicosarWar';
    return who;
  }
  /** Where a conversation stands: on the floor before the board, looking across it. */
  mark() {
    const v = this.st.venue;
    if (v.noBoard) return { x: 0, z: -2.5, y: 0 };
    return { x: 0, z: this.st.R + 3.2, y: 0 };
  }
  clear() { this.st.director = null; this.st.clearActors(); this.cast = {}; this.st.dof = 0; this.st.rig.cut(null, true); for (const o of this.props || []) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } this.props = []; }
  put(who, x, z, ref, key = who) {
    const a = this.st.actor('d:' + key, this.look(who, ref), { hero: true, role: who }); if (!a) return null;
    a.place(x, this.st.ground(x, z), z); this.cast[key] = a; return a;
  }
  pose(who, clip) { this.cast[who]?.pose(clip); }
  gesture(who, clip) { this.cast[who]?.act(clip); }
  approach(who) { const a = this.cast[who], g = this.cast.gurgeh; if (a && g) a.go(g.pos.x + (a.pos.x - g.pos.x) * 0.45, g.pos.z + (a.pos.z - g.pos.z) * 0.45, 1.6); }

  /** Camera that drifts from a to b over `dur` seconds. */
  shot(a, b, dur = 8, cut = true) {
    const cam = { ...a }; let t = 0; this.st.rig.cut(cam, cut); this.st.rig.cine = cam;
    this.st.director = dt => { t += dt; const u = ease(Math.min(1, t / dur)); for (const k in a) cam[k] = a[k] + ((b[k] ?? a[k]) - a[k]) * u; this.extra?.(dt); };
  }
  wide(i = 0) {
    const R = this.st.venue.noBoard ? 6 : this.st.R, a0 = 0.5 + i * 1.3, ceil = Math.min(this.st.venue.ceil, 11);
    const at = (a, d, y) => { const x = Math.sin(a) * d, z = Math.cos(a) * d, k = clearRun(this.st.venue.inside, 0, 0.5, 0, x, y, z); return { x: x * k, y: 0.5 + (y - 0.5) * k, z: z * k, tx: 0, ty: 0.5, tz: 0, fov: 55 }; };
    if (this.st.venue.noBoard) return this.shot({ x: -3, y: 2.4, z: 5, tx: 0, ty: 2.5, tz: -10, fov: 55 }, { x: 2, y: 2.2, z: 4 }, 12);
    this.st.dof = 0; this.shot(at(a0, R + 7, ceil * 0.7), at(a0 + 0.35, R + 5, ceil * 0.55), 12);
  }
  /** Frames a speaker from beside the listener. */
  frame(a, b, i) {
    const tall = this.st.rig.aspect < 1, hgt = a.drone ? 1.75 : a.height * (a.still && a.idle.startsWith('kneel') ? 0.68 : 0.9);
    const head = V3(a.pos.x, a.pos.y + hgt, a.pos.z);
    let dir = b ? V3(b.pos.x - a.pos.x, 0, b.pos.z - a.pos.z).normalize() : V3(0, 0, 1);
    const side = V3(-dir.z, 0, dir.x); if (side.z < 0) side.negate(); // keep to the open side
    const close = i % 3 !== 2, dist = (close ? 2.1 : 3.8) * (tall ? 1.5 : 1) * (a.drone ? 0.85 : 1);
    const off = dir.clone().multiplyScalar(a.drone ? 0.25 : close ? 0.8 : 0.35).addScaledVector(side, a.drone ? 1.3 : close ? 0.85 : 1.2).normalize();
    const p = head.clone().addScaledVector(off, dist); p.y = head.y + (close ? 0.02 : 0.25);
    const look = head.clone(); look.y -= (close ? 0.25 : 0.45) * (tall ? 1.3 : 1); if (!close && b) look.lerp(V3(b.pos.x, look.y, b.pos.z), 0.4);
    const q = p.clone().addScaledVector(off, -0.35).addScaledVector(side, 0.15);
    this.st.dof = close ? 0.6 : 0.3;
    this.shot({ x: p.x, y: p.y, z: p.z, tx: look.x, ty: look.y, tz: look.z, fov: tall ? 50 : 38 }, { x: q.x, y: q.y, z: q.z }, 9);
  }
  bear(a, l) {
    for (const o of Object.values(this.cast)) o.talk(o === a);
    if (!a || !a.p) return;
    const [clip, face, g] = BEAR[l.mood] || BEAR[''];
    a.talkClip = clip; a.p.mood = face; if (g && !a.still && Math.random() < 0.6) a.act(g);
  }

  async scene(ref, caption) {
    const list = lines(ref), cue = CUES[ref.split('#')[0]] || {}, base = ref.split('#')[0];
    this.clear();
    const who = [...new Set(list.map(l => l.who))].filter(w => w !== 'narr' && w !== 'gurgeh');
    const m = this.mark(), g = this.put('gurgeh', m.x - 1.3, m.z + 0.3, base);
    const people = who.filter(w => w !== 'flere' && w !== 'ship');
    let slot = 0; const slots = [[1.3, -0.2], [2.3, 0.9], [0.2, -1.3], [3.2, -0.8]];
    for (const w of people) { const [x, z] = slots[slot++ % 4]; const a = this.put(w, m.x + x, m.z + z, base); if (a && g) a.faceTo(g.pos.x, g.pos.z, true); }
    for (const w of who) if (w === 'flere' || w === 'ship') { const a = this.put(w, m.x + (w === 'ship' ? 0.1 : -0.5), m.z - (w === 'ship' ? 1.6 : 1.0), base); if (a && people.length > 2) a.place(m.x - 2.6, 0, m.z - 0.2); a?.faceTo(m.x, m.z, true); }
    (cue.extras || []).forEach((w, i) => { const a = this.put(w, m.x + 3 + i * 0.4, m.z - 1.6 + i * 2.6, base, 'x' + i); if (a) { a.faceTo(m.x - 1, m.z, true); a.pose('attention'); } });
    if (g) g.faceTo(m.x + 1.3, m.z - 0.2, true);
    let last = null;
    const show = i => { for (const [k, a] of Object.entries(this.cast)) { const f = /^x\d/.test(k) ? cue.from?.nicosar : cue.from?.[k]; let vis = f === undefined || i >= f; if (cue.until?.[k] !== undefined && i >= cue.until[k]) vis = cue.back?.[k] !== undefined && i >= cue.back[k]; a.hidden = !vis; } };
    show(list[0]?.i || 0);
    return this.app.talk.play(list, { caption, onLine: (l, n) => {
      show(l.i);
      // latecomers take the free place
      const a = this.cast[l.who];
      if (a && a !== g && !a.drone && cue.until) { const vis = Object.values(this.cast).filter(o => o !== g && !o.drone && !o.hidden && o.role !== 'impguard'); vis.forEach((o, k) => { o.place(m.x + slots[k][0], 0, m.z + slots[k][1]); if (g) o.faceTo(g.pos.x, g.pos.z, true); }); }
      cue.at?.[l.i]?.(this);
      this.bear(a, l);
      const other = a === g ? (last && !last.hidden ? last : Object.values(this.cast).find(o => o !== g && !o.hidden)) : g;
      if (a && other) { if (!a.still) a.faceTo(other.pos.x, other.pos.z, true); if (!other.still) other.faceTo(a.pos.x, a.pos.z); a.look(V3(other.pos.x, other.pos.y + 1.6, other.pos.z)); other.look(V3(a.pos.x, a.pos.y + 1.6, a.pos.z)); }
      if (a) { this.frame(a, other, n); if (a !== g) last = a; }
      else if (n % 2 === 0 || !this.st.rig.cine || l.i === 0) this.wide(n + base.length);
      else if (g) this.frame(g, Object.values(this.cast).find(o => o !== g && !o.hidden), 2);
    }, onEnd: () => { for (const o of Object.values(this.cast)) o.talk(false); } });
  }

  // ------------------------------------------------------------ the fire
  /** The last morning in the prow-hall. Resolves when it is over. */
  async fire(alive) {
    const st = this.st, S = this.app.sound, talk = this.app.talk, s = st.shown, g = E.geo(s), L = lines('emperor.fire');
    this.clear(); this.props = [];
    const ref = 'emperor.fire', R = st.R, B = st.board;
    const ax = 3.2, gx = ax + 0.4, gz = 7, nx = ax, nz = 0.5;
    // clear a way down the middle of the board, so that the two can face each other
    s.pcs = s.pcs.filter(p => Math.abs(B.X(p.c) - ax) > 3.4 || B.Z(p.c) < nz - 3);
    for (let c = 0; c < g.n; c++) if (Math.abs(B.X(c) - ax) < 3.6 && B.Z(c) > nz - 3 && !s.crux[c]) { s.hgt[c] = 0; s.ter[c] = 0; }
    st.sync(s, true);
    const G = this.put('gurgeh', gx, gz, ref), N = this.put('nicosar', ax - 2, -7, ref), F = this.put('flere', gx + 1.5, gz - 0.8, ref);
    const guards = [-1, 1].map((k, i) => this.put('impguard', k * 5, -R * 0.5, ref, 'x' + i));
    if (G && N) { G.faceTo(N.pos.x, N.pos.z, true); N.faceTo(G.pos.x, G.pos.z, true); }
    guards.forEach(a => { if (a) { a.faceTo(0, R, true); a.pose('attention'); } });
    const say = (a, b, on) => talk.play(L.slice(a, b + 1), { onLine: l => { const who = this.cast[l.who]; this.bear(who, l); on?.(l, who); } });
    const aisle = c => Math.abs(B.X(c) - ax) < 3 && B.Z(c) > nz - 2;
    const burn = (pred, n = 1) => {
      for (let c = 0; c < g.n; c++) if (!aisle(c) && pred(c) && Math.random() < n) { s.ter[c] = FIRE; s.own[c] = -1; }
      for (const p of s.pcs.slice()) if (s.ter[p.c] === FIRE && Math.random() < 0.6) { s.pcs.splice(s.pcs.indexOf(p), 1); st.pieces.kill(p.id, 'burn'); }
      st.sync(s);
    };
    const blast = (x, z) => { const p = V3(x, st.ground(x, z), z); st.fx.ring(p, 0xff6020, 0.5, 10, 1.2, 2); st.fx.spark(p.clone().setY(p.y + 1), 0xff8030, { n: 70, speed: 9, life: 1.2, size: 0.25, g: -1 }); st.fx.pillar(p, 0xff6020, 1.6, 16, 1.5, 1.6); st.kick(0.6); st.flash(0.15, 0xff7030); S.play('boom', 0.8); S.play('fire'); };
    const y0 = st.ground(nx, nz);
    // close on one of the three, from inside the cleared way
    const close = (a, k = 0) => {
      const h = a.drone ? 1.75 : a.height * 0.92, tall = st.rig.aspect < 1, d = (a.drone ? 1.7 : 2.3) * (tall ? 1.5 : 1) * (k === 2 ? 1.9 : k ? 1.4 : 1);
      const to = a === N ? 1 : -1, sx = a === N ? -0.45 : a === F ? -0.5 : 0.5;
      const cam = (m, o) => ({ x: a.pos.x + sx * d * m + o, y: a.pos.y + h + 0.05, z: a.pos.z + to * d * m });
      st.dof = 0.5; this.shot({ ...cam(1, 0), tx: a.pos.x, ty: a.pos.y + h - (a.drone ? 0.1 : k === 2 ? 0.1 : 0.28), tz: a.pos.z, fov: tall ? 50 : 38 }, cam(0.88, 0.15), 8);
    };
    const two = (l, who) => { if (who) close(who, l.i === 8 ? 1 : 0); else this.wide(l.i); };
    let skipped = false;
    const run = async p => { if (skipped || !alive()) return; if ((await p()) === false) skipped = true; };

    st.warm = 0.2; this.wide(0);
    await run(() => say(0, 1, two));
    await run(() => say(2, 2, () => { N?.go(nx, nz, 2.4); st.dof = 0; this.shot({ x: ax + 6, y: 4.5, z: 9, tx: ax - 1, ty: 1.6, tz: -3, fov: 45 }, { x: ax + 4, y: 3.4, z: 6 }, 7); }));
    if (N && alive()) { N.place(nx, y0, nz); if (G) N.faceTo(G.pos.x, G.pos.z, true); }
    const cards = [];
    const play = k => {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.6), fireCard());
      const a = [-1.3, 1.3, -0.75, 0.75][k]; c.position.set(nx + Math.sin(a) * 1.4, y0 + 1.5 + (k > 1 ? 0.75 : 0), nz + Math.cos(a) * 0.9); c.userData.y = c.position.y;
      st.r.scene.add(c); this.props.push(c); cards.push(c); N?.act('offer');
    };
    let mirror = null, mt = 0;
    this.extra = dt => {
      for (const c of cards) { c.rotation.y = Math.sin(st.time * 1.3 + c.position.x) * 0.5; c.position.y = c.userData.y + Math.sin(st.time * 2 + c.position.x) * 0.06; c.material.uniforms.uT.value = st.time + c.position.x; }
      if (mirror) { mt += dt; mirror.scale.setScalar(Math.max(0.01, 1 - (1 - Math.min(1, mt * 4)) ** 3)); mirror.material.uniforms.uT.value = mt; }
    };
    await run(() => say(3, 5, (l, who) => {
      st.dof = 0;
      if (l.i === 3) { play(0); burn(c => s.ter[c] === WATER || s.ter[c] === MARSH || g.y(c) < -3.5); blast(0, -8); this.shot({ x: nx - 1.8, y: y0 + 1.6, z: nz + 4.5, tx: nx, ty: y0 + 1.6, tz: nz, fov: 50 }, { x: nx - 1.2, y: y0 + 2.4, z: nz + 5.5 }, 5); }
      if (l.i === 4) { play(1); play(2); burn(c => s.hgt[c] > 0 || g.x(c) < -2, 0.7); blast(-6, 0); blast(8, -5); S.play('glass'); this.shot({ x: -9, y: 7, z: 9, tx: 0, ty: 1, tz: 0, fov: 55 }, { x: -4, y: 9, z: 12 }, 6); }
      if (l.i === 5) { play(3); burn(() => true, 0.6); blast(-5, -6); blast(5, -6); st.warm = 0.35; if (who) close(who, 2); else this.wide(5); }
    }));
    await run(() => say(6, 8, (l, who) => { if (l.i === 7 && N) { N.pose('aim'); if (G) N.faceTo(G.pos.x, G.pos.z, true); } two(l, who); }));
    if (alive() && !skipped) {
      if (G && N) this.shot({ x: G.pos.x + 1.3, y: G.pos.y + 2.1, z: G.pos.z + 3, tx: N.pos.x, ty: N.pos.y + 1.4, tz: N.pos.z, fov: 45 }, { x: G.pos.x + 1.1, z: G.pos.z + 2.4 }, 6);
      st.dof = 0;
      await talk.ask('', 'Get down');
    }
    if (!alive()) { this.extra = null; return; }
    G?.pose('kneel2');
    if (!skipped) {
      S.play('shot'); st.flash(0.35); st.kick(0.8);
      mirror = new THREE.Mesh(new THREE.CircleGeometry(1.2, 48), mirrorField()); mirror.scale.setScalar(0.01);
      if (G && N) { mirror.position.lerpVectors(G.pos, N.pos, 0.35); mirror.position.y += 1.4; mirror.lookAt(N.pos.x, mirror.position.y, N.pos.z); }
      st.r.scene.add(mirror); this.props.push(mirror); F?.go(mirror.position.x + 1.6, mirror.position.z, 8);
      if (G && N) this.shot({ x: ax + 6, y: y0 + 3.4, z: gz + 1, tx: ax, ty: y0 + 1.2, tz: (gz + nz) / 2, fov: 50 }, { x: ax + 5.5, z: gz + 0.4 }, 3);
      await new Promise(r => setTimeout(r, this.app.quick ? 5 : 800)); if (!alive()) { this.extra = null; return; }
      S.play('shot', 0.8, 1.3); st.flash(0.3, 0xc0d8ff); N?.pose('die');
      st.fx.spark(mirror.position, 0xc0d8ff, { n: 50, speed: 6 });
      for (const c of cards) c.visible = false;
      await new Promise(r => setTimeout(r, this.app.quick ? 5 : 1000)); if (!alive()) { this.extra = null; return; }
      mirror.visible = false;
      await say(9, 9, () => { st.dof = 0; this.shot({ x: nx + 4, y: 3.6, z: nz + 4.5, tx: nx, ty: 1, tz: nz, fov: 45 }, { x: 9, y: 8, z: 11 }, 12); });
    }
    this.extra = null; st.warm = 0;
  }
}

const CARD_VS = 'varying vec2 vU; void main(){ vU=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
// One of the Emperor's four fire cards.
const fireCard = () => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uT: { value: 0 } }, vertexShader: CARD_VS,
  fragmentShader: `uniform float uT; varying vec2 vU;
    void main(){ vec2 p=vU*vec2(.7,1.); float e=min(.7-abs(p.x),1.-abs(p.y));
      float frame=(1.-smoothstep(.03,.05,e))+ (1.-smoothstep(.0,.025,abs(e-.12)));
      vec2 q=p*vec2(1.6,1.); q.y+=.15; float fl=1.-smoothstep(.3,.36,length(q*vec2(1.+max(q.y,0.)*3.,.8))+sin(q.y*12.-uT*9.)*.02);
      float ring=1.-smoothstep(0.,.03,abs(length(p)-.5));
      vec3 c=vec3(.06,.01,.005)+vec3(3.,.8,.12)*(frame*.7+ring*.5)+vec3(4.,1.3,.2)*fl*(.8+.2*sin(uT*13.));
      gl_FragColor=vec4(c,1.); }` });
// The drone's mirror field.
const mirrorField = () => new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uT: { value: 0 } }, vertexShader: CARD_VS,
  fragmentShader: `uniform float uT; varying vec2 vU;
    void main(){ float d=length(vU), a=atan(vU.y,vU.x);
      float rip=.5+.5*sin(d*26.-uT*14.); float sheen=smoothstep(.3,0.,abs(vU.x*.7+vU.y*.7-.2+sin(uT*3.)*.2));
      vec3 sky=mix(vec3(.9,.35,.12),vec3(.25,.35,.6),vU.y*.5+.5);
      float rim=smoothstep(.8,.98,d)*(1.-smoothstep(.98,1.,d));
      vec3 c=sky*(.6+.25*rip)+vec3(1.)*sheen*.8+vec3(.6,.8,1.2)*rim*4.*(0.8+.2*sin(a*12.+uT*5.));
      gl_FragColor=vec4(c,(1.-smoothstep(.97,1.,d))*.92); }` });
