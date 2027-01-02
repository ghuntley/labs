// Games of direction: swimming the deep, sighting through a scope, and pub pool.
import { Play, P, clamp, damp, dampAngle, wrap, lerp, dist2, halo, freeAll, Person, spec } from './base.js';

const d3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// swim: { targets, surface, air, currents: [{ at, r, push: [x,y,z] }], exit, prop, bubbles, dress }
export class Swim extends Play {
  start() {
    const g = this.g, o = this.o, me = this.mine(), b = me.b, w = g.w;
    this.controls = { move: true, moveLabel: 'Steer', act: 'Kick', look: true };
    this.help = 'Steer toward the glow. Kick to swim faster. Bubbles give you air.';
    this.top = o.surface ?? Math.max(30, b.y + 4); this.floor = (x, z) => w.height(x, z) + 0.8;
    const raw = o.targets || ['pearl1', 'pearl2'].filter(k => g.has(k));
    const list = raw.length ? raw : [0, 1].map(i => { const q = g.near(me, 18 + i * 6, i ? 8 : -8); return [q.x, Math.max(q.y + 1.5, this.top - 20), q.z, 0]; });
    this.list = list.map(t => { const it = spec(t); const p = g.pos(it.at); p.x = clamp(p.x, w.b[0] + 1.5, w.b[2] - 1.5); p.z = clamp(p.z, w.b[1] + 1.5, w.b[3] - 1.5); p.y = Math.min(Math.max(p.y, this.floor(p.x, p.z) + 0.8), this.top - 1); it.p = p; it.obj = this.prop(it.prop || o.prop || 'g_pearl', p, { s: 2.2 }); return it; });
    this.exit = o.exit === false ? null : o.exit ? g.pos(o.exit) : { x: b.x, y: this.top - 0.6, z: b.z };
    if (this.exit) this.exit = { ...this.exit, y: Math.min(this.exit.y, this.top - 0.6) };
    if (b.y < this.floor(b.x, b.z) + 2 && !o.from) b.y = this.top - 3;
    if (o.from) b.place(g.pos(o.from));
    b.free = true; me.lockPose = true; me.pose('swim');
    this.pos = { x: b.x, y: b.y, z: b.z }; this.vel = { x: 0, y: 0, z: 0 };
    const f = this.list[0].p; this.yaw = Math.atan2(f.x - b.x, f.z - b.z); this.pitch = Math.atan2(f.y - b.y, dist2(f, b)) * 0.6;
    let len = 0, a = this.pos; for (const t of this.list) { len += d3(a, t.p); a = t.p; } if (this.exit) len += d3(a, this.exit);
    this.airMax = this.easier(o.air || Math.max(P.swimAirSec * 0.6, len / P.swimMps * 2.6 + 15)); this.air = 1; this.got = 0; this.kick = 0; this.puff = 0;
    // a trail of air between the stops
    this.bubbles = []; a = this.pos;
    if (o.bubbles !== false) for (const t of [...this.list.map(t => t.p), ...(this.exit ? [this.exit] : [])]) { for (const u of [0.35, 0.7]) this.bubbles.push({ x: lerp(a.x, t.x, u) + this.r(-2, 2), y: lerp(a.y, t.y, u), z: lerp(a.z, t.z, u) + this.r(-2, 2) }); a = t; }
    this.currents = (Array.isArray(o.currents) ? o.currents : o.currents ? [{ at: this.list[0].p, r: 14, push: [1.6, 0, 0.8] }] : []).map(c => ({ ...c, p: g.pos(c.at) }));
    if (o.grade !== false) g.grade({ underwater: 1 }, 3);
    this.view((dt, S) => {
      const d = this.dir(), c = this.pos, cp = this.pitch * 0.75, cy = this.yaw - 0.35, R = P.swimCamM, A = P.swimCamAheadM;
      const x = c.x - Math.sin(cy) * Math.cos(cp) * R, z = c.z - Math.cos(cy) * Math.cos(cp) * R, y = Math.max(Math.max(this.floor(c.x, c.z), this.floor(x, z)) - 0.4, c.y - Math.sin(cp) * R + 0.7);
      let pos = [x, y, z];
      if (S?.clear) { // rise over shells and rocks that crowd the lens, or come in closer
        const sx = Math.cos(cy) * 0.8, sz = -Math.sin(cy) * 0.8, from = { x: c.x, y: c.y + 0.3, z: c.z };
        const room = up => Math.min(S.clear(from, { x, y: y + up, z }), S.clear(from, { x, y: y + up - 1.3, z }), S.clear(from, { x: x + sx, y: y + up - 0.5, z: z + sz }), S.clear(from, { x: x - sx, y: y + up - 0.5, z: z - sz }));
        let lift = this.wantUp || 0, k = this.wantK || 1;
        if ((this.probeT = (this.probeT || 0) - dt) <= 0) { this.probeT = 0.12; lift = 0; k = 1; if (y - this.floor(x, z) < 12) for (const up of [0, 1.5, 3]) { lift = up; if (room(up) > 0.97) break; if (up === 3) { lift = 1.5; k = Math.max(0.4, S.clear(from, { x, y: y + lift, z }) - 0.12); } } this.wantUp = lift; this.wantK = k; }
        this.camUp = this.camUp === undefined ? lift : damp(this.camUp, lift, lift > this.camUp ? 6 : 1.5, dt); this.camK = this.camK === undefined ? k : damp(this.camK, k, k < this.camK ? 12 : 2, dt);
        pos = [lerp(c.x, x, this.camK), lerp(c.y, y + this.camUp, this.camK), lerp(c.z, z, this.camK)];
      }
      return { pos, at: [c.x + d.x * A, c.y + d.y * A, c.z + d.z * A], fov: 62 + this.kick * 8, k: 8, roll: (this.bank || 0) * 0.08 };
    });
    this.place(0); this.show();
  }
  dir() { const c = Math.cos(this.pitch); return { x: Math.sin(this.yaw) * c, y: Math.sin(this.pitch), z: Math.cos(this.yaw) * c }; }
  goalT() { let best = null, bd = 1e9; for (const t of this.list) if (!t.done) { const d = d3(t.p, this.pos); if (d < bd) { bd = d; best = t.p; } } return best || this.exit; }
  show() { const t = this.goalT(); this.g.mark(t ? [{ p: { x: t.x, y: t.y - 1, z: t.z }, small: true, h: 2 }] : []); this.g.count(this.got, this.list.length, this.o.unit || ''); }
  place(dt) {
    // The swim clip stands upright; the body is tipped forward about the hips.
    const me = this.me, b = me.b; b.ry = dt ? dampAngle(b.ry, this.yaw, 8, dt) : this.yaw;
    b.speed = Math.hypot(this.vel.x, this.vel.y, this.vel.z); const want = Math.PI / 2 - this.pitch; me.tilt = dt ? damp(me.tilt, want, 6, dt) : want; me.roll = 0;
    const up = Math.cos(me.tilt) * 0.95, fw = Math.sin(me.tilt) * 0.95;
    b.x = this.pos.x - Math.sin(b.ry) * fw; b.y = this.pos.y - up; b.z = this.pos.z - Math.cos(b.ry) * fw;
  }
  tick(dt, inp) {
    const g = this.g, w = g.w, T = this.goalT();
    let tx = inp.x || 0, ty = inp.y || 0;
    this.yaw -= (inp.dx || 0) + tx * P.swimTurnRadPerSec * dt; this.pitch = clamp(this.pitch - (inp.dy || 0) + ty * P.swimTurnRadPerSec * 0.7 * dt, -1.35, 1.35);
    this.bank = damp(this.bank || 0, tx, 4, dt);
    if (inp.yaw !== undefined) { this.yaw = dampAngle(this.yaw, inp.yaw, 4, dt); this.pitch = damp(this.pitch, inp.pitch, 4, dt); }
    else if (T) { // a gentle pull toward the goal when roughly facing it
      const wy = Math.atan2(T.x - this.pos.x, T.z - this.pos.z), wp = Math.atan2(T.y - this.pos.y, dist2(T, this.pos));
      if (Math.abs(wrap(wy - this.yaw)) < 0.6 && Math.abs(wp - this.pitch) < 0.7) { const k = P.swimAssist * (1 + this.ease * 2) * (inp.touch ? 1.8 : 1); if (!tx) this.yaw = dampAngle(this.yaw, wy, k, dt); if (!ty) this.pitch = damp(this.pitch, wp, k * 1.5, dt); }
    }
    if (inp.act) { this.kick = 1; g.sfx('bubbles', 0.6); g.burst('bubbles', { ...this.pos }, 8); }
    this.kick = damp(this.kick, inp.held ? 0.7 : 0, inp.held ? 3 : 1.5, dt);
    const sp = lerp(P.swimMps * 0.75, P.swimKickMps, this.kick), d = this.dir();
    let px = 0, py = 0, pz = 0; for (const c of this.currents) { const k = clamp(1 - d3(c.p, this.pos) / (c.r || 10), 0, 1); px += c.push[0] * k; py += c.push[1] * k; pz += c.push[2] * k; }
    this.vel.x = damp(this.vel.x, d.x * sp + px, P.swimAccel, dt); this.vel.y = damp(this.vel.y, d.y * sp + py, P.swimAccel, dt); this.vel.z = damp(this.vel.z, d.z * sp + pz, P.swimAccel, dt);
    const p = this.pos; p.x = clamp(p.x + this.vel.x * dt, w.b[0] + 1, w.b[2] - 1); p.z = clamp(p.z + this.vel.z * dt, w.b[1] + 1, w.b[3] - 1); p.y = clamp(p.y + this.vel.y * dt, this.floor(p.x, p.z), this.top - 0.4);
    this.place(dt);
    if ((this.puff -= dt) <= 0) { this.puff = 1.2; g.burst('bubbles', { x: p.x + d.x, y: p.y + 0.2, z: p.z + d.z }, 5); }
    this.air -= dt / this.airMax * (1 + this.kick * 0.4);
    if (p.y > this.top - 1.2) this.air = Math.min(1, this.air + dt * 0.5);
    for (const q of this.bubbles) if (!q.done && d3(q, p) < P.swimGrabM * 1.2) { q.done = true; this.air = Math.min(1, this.air + P.swimBubbleAir); g.sfx('bubbles'); g.sfx('gasp', 0.3); g.burst('bubbles', { ...q }, 16); }
    for (const t of this.list) {
      if (t.done) continue; t.obj.y = t.p.y + Math.sin(this.t * 2) * 0.15;
      if (d3(t.p, p) < this.easier(P.swimGrabM)) { t.done = true; t.obj.remove(); this.got++; g.sfx('perfect'); g.burst('glint', { ...t.p }, 24); g.flash(0.15); this.say(t.over); this.show(); if (this.got === this.list.length && this.exit) g.goal(this.o.exitGoal || 'Back to the surface'); this.call(t.fn || this.o.onGet, t, this.got); }
    }
    g.meter('air', this.air < 0.25 ? 'Air: find bubbles!' : 'Air', this.air, { kind: this.air < 0.25 ? 'bad' : 'good' });
    g.grade({ hurt: this.air < 0.25 ? 0.3 : 0 }, 3);
    if (this.got === this.list.length && (!this.exit || d3(this.exit, p) < 3.5 || (!this.o.exit && p.y > this.top - 1.5))) { g.sfx('splash'); return this.finish(clamp(0.4 + this.air, 0.4, 1), {}, 0.3); }
    if (this.air <= 0) this.fail('You ran out of air');
  }
  stop() { const keep = this.result && this.o.stay, p = { ...this.pos }; super.stop(); if (keep) { this.me.b.free = true; this.me.b.place(p); } }
  auto() { const T = this.goalT(); if (!T) return {}; return { yaw: Math.atan2(T.x - this.pos.x, T.z - this.pos.z), pitch: clamp(Math.atan2(T.y - this.pos.y, dist2(T, this.pos)), -1.35, 1.35), held: true }; }
  draw(kit) {
    const { THREE, view } = kit, glows = this.list.map(t => ({ t, h: halo(kit, [1.1, 0.85, 0.5], 3) }));
    const bubGeo = new THREE.SphereGeometry(1, 16, 12), bubMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec3 n = normalize(vN); float f = pow(1.0 - abs(dot(n, normalize(vV))), 2.5); float s = smoothstep(0.93, 0.97, dot(n, normalize(vec3(-0.5, 0.6, 0.6)))); gl_FragColor = vec4(vec3(0.6, 1.0, 1.2) * (0.05 + f * 1.1 + s * 1.2), 1.0); }' });
    const bubs = this.bubbles.map(q => { const grp = kit.add(new THREE.Group()); grp.position.set(q.x, q.y, q.z); for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(bubGeo, bubMat); m.scale.setScalar(0.08 + Math.random() * 0.22); m.position.set((Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 1.2); grp.add(m); } return { q, grp }; });
    const ex = this.exit ? halo(kit, [0.8, 1.2, 1.4], 10) : null; if (ex) ex.position.set(this.exit.x, this.exit.y + 1, this.exit.z);
    // water of our own when the set brings none
    let undo = null, motes = null;
    if ((this.o.dress ?? !!view.set?.d?.bare) && view.dive && !view.indoor) { if (!view.sea) { view.dive({ top: this.top, own: true }); undo = () => view.surface(); } }
    else if (this.o.dress ?? !!view.set?.d?.bare) {
      const fog = view.scene.fog, was = { c: fog.color.clone(), d: fog.density, sky: view.sky.mesh.visible, bg: view.scene.background };
      const dome = kit.add(new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uT: kit.G.uTime },
        vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
        fragmentShader: 'uniform float uT; varying vec3 vD; void main(){ float h = vD.y; vec3 c = mix(vec3(0.0,0.03,0.08), vec3(0.02,0.22,0.36), smoothstep(-0.4,0.3,h)); c = mix(c, vec3(0.35,0.8,0.95), smoothstep(0.4,1.0,h)); float r = sin(atan(vD.x,vD.z)*23.0+uT*0.3)*sin(atan(vD.x,vD.z)*37.0-uT*0.2); c += vec3(0.1,0.25,0.3)*max(r,0.0)*smoothstep(0.0,0.8,h); gl_FragColor = vec4(c,1.); }' })));
      dome.renderOrder = -1; dome.frustumCulled = false; this.dome = dome;
      fog.color.setRGB(0.02, 0.2, 0.32); fog.density = 0.035; view.sky.mesh.visible = false;
      const n = 500, a = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) a[i] = (Math.random() - 0.5) * 30;
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(a, 3));
      motes = kit.add(new THREE.Points(pg, new THREE.PointsMaterial({ color: 0x9fd8e8, size: 0.05, transparent: true, opacity: 0.6, depthWrite: false })));
      undo = () => { fog.color.copy(was.c); fog.density = was.d; view.sky.mesh.visible = was.sky; pg.dispose(); motes.material.dispose(); };
    }
    return { update: () => {
      for (const { t, h } of glows) { h.visible = !t.done; h.position.set(t.obj.x, t.obj.y, t.obj.z); h.material.uniforms.uS.value = (2.6 + Math.sin(this.t * 3) * 0.5) * clamp(h.position.distanceTo(kit.camera.position) / 10, 0.4, 1.3); }
      for (const { q, grp } of bubs) { grp.visible = !q.done; grp.rotation.y = this.t * 0.8; grp.position.y = q.y + Math.sin(this.t * 2 + q.x) * 0.2; }
      if (ex) ex.visible = this.got === this.list.length;
      if (this.dome) { this.dome.position.copy(kit.camera.position); motes.position.set(Math.round(this.pos.x / 15) * 15, Math.round(this.pos.y / 15) * 15, Math.round(this.pos.z / 15) * 15); }
    }, dispose: () => { undo?.(); this.dome = null; freeAll(kit); } };
  }
}

// aim: { from, targets: [{ at | id | obj, prop, h, off, move, r, avoid, fn, label }], n, zoom, sway, sfx, onHit, onMiss, misses, sec }
// Only things are targets. Anyone given as `id` without an offset is treated as someone not to hit.
export class Aim extends Play {
  static seated = true;
  start() {
    const g = this.g, o = this.o, me = this.mine();
    this.controls = { move: true, moveLabel: 'Aim', act: o.verb || 'Fire', alt: 'Steady', look: true, aim: true, click: true };
    this.help = 'Line up the target and fire. Hold Steady to calm your hands.';
    const f = o.from ? g.pos(o.from) : !o.targets && g.has('hide') ? g.pos('hide') : g.pos(me); this.eye = { x: f.x, y: f.y + (o.h ?? 1.5), z: f.z };
    let src = o.targets;
    if (!src) { const c = g.has('lawn') ? g.pos('lawn') : g.near(me, g.w.indoor ? 4 : 25); src = [-4, 0, 4].map((s, i) => ({ at: g.near({ ...c, ry: Math.atan2(c.x - f.x, c.z - f.z) }, i * 3, s), post: true })); }
    this.list = src.map(raw => {
      const t = spec(raw);
      t.who = t.id ? g.who(t.id) : t.at instanceof Person ? t.at : null;
      if (t.who && !t.off && !t.prop) t.avoid = true;
      if (t.obj) t.thing = typeof t.obj === 'string' ? g.props[t.obj] : t.obj;
      t.base = t.who ? g.pos(t.who) : t.thing ? { x: t.thing.x, y: t.thing.y, z: t.thing.z, ry: 0 } : g.pos(t.at);
      const dist = dist2(t.base, this.eye); t.dist = dist;
      if (!t.who && !t.thing && !t.avoid) {
        if (t.post || (!t.prop && t.h === undefined)) { this.prop('g_target', t.base); t.h = 1.03; }
        t.thing = this.prop(t.prop || 'g_can', t.base, { dy: t.h || 0, s: t.s || clamp(dist / 12, 1, 3) }); t.mineProp = true;
      }
      t.r = (t.r || (t.avoid ? 0.6 : P.aimR * clamp(dist / 30, 0.5, 1.6))); t.ph = this.r(0, 6); t.c = { x: 0, y: 0, z: 0 }; this.locate(t, 0); return t;
    });
    const live = this.list.filter(t => !t.avoid); this.need = Math.min(o.n || live.length, live.length); this.hits = 0; this.miss = 0; this.max = (o.misses || P.aimMisses) + Math.round(this.ease * 6);
    const first = live[0] || this.list[0], far = first ? first.dist : 30;
    this.fov = o.zoom ? 55 / o.zoom : clamp(P.aimFovDeg * 30 / Math.max(far, 8), 6, 40); if (!o.zoom && far < 30) this.fov = clamp(2 * Math.atan(3.2 / far) * 57.3, 8, 45);
    const [y, p] = this.angles(first ? first.c : g.near(me, 10)); this.yaw = y + 0.06; this.pitch = p + 0.02; this.y0 = y; this.p0 = p;
    this.breath = 1; this.cool = 0.4; this.recoil = 0; this.steady = 0; this.left = o.sec ? this.easier(o.sec) : 0;
    me.hidden = true; if (o.scope !== false) g.grade({ scope: 1 }, 0);
    this.sy = this.yaw; this.sp = this.pitch;
    this.view(() => { const c = Math.cos(this.sp), d = [Math.sin(this.sy) * c, Math.sin(this.sp + this.recoil), Math.cos(this.sy) * c]; return { pos: [this.eye.x, this.eye.y, this.eye.z], at: [this.eye.x + d[0] * 20, this.eye.y + d[1] * 20, this.eye.z + d[2] * 20], fov: this.fov }; });
    g.count(0, this.need, o.unit || 'hit');
  }
  angles(c) { return [Math.atan2(c.x - this.eye.x, c.z - this.eye.z), Math.atan2(c.y - this.eye.y, dist2(c, this.eye))]; }
  locate(t, dt) {
    let x = t.base.x, y = t.base.y, z = t.base.z, ry = t.base.ry || 0;
    if (t.who) { x = t.who.x; y = t.who.y; z = t.who.z; ry = t.who.ry; }
    else if (t.move && !t.done) { const m = typeof t.move === 'number' ? { x: t.move } : t.move; t.ph += dt * (m.speed || 0.6); const a = Math.atan2(this.eye.x - x, this.eye.z - z) + Math.PI / 2, s = Math.sin(t.ph) * (m.x || m.r || 2); x += Math.sin(a) * s; z += Math.cos(a) * s; y += Math.abs(Math.sin(t.ph * 2)) * (m.y || 0); if (t.thing) { t.thing.x = x; t.thing.z = z; t.thing.y = y + (t.h || 0); } }
    else if (t.thing && !t.mineProp) { x = t.thing.x; y = t.thing.y; z = t.thing.z; }
    if (t.who) {
      if (t.off) { const [l, u, f] = t.off, s = Math.sin(ry), c = Math.cos(ry); x += c * l + s * f; z += -s * l + c * f; y += u; if (t.prop && !t.thing) { t.thing = this.prop(t.prop, { x, y, z }); t.mineProp = true; } if (t.thing && !t.done) Object.assign(t.thing, { x, y, z }); }
      else y += t.who.animal ? 0.4 : 1.1;
    } else y += (t.mineProp ? t.h || 0 : 0) + (t.lift ?? 0.08 * (t.thing?.s || 1));
    t.c.x = x; t.c.y = y; t.c.z = z;
  }
  err(t) { const [y, p] = this.angles(t.c); return Math.hypot(wrap(y - this.sy) * Math.cos(p), p - this.sp) * d3(t.c, this.eye); }
  tick(dt, inp) {
    const g = this.g, o = this.o; this.cool -= dt; this.recoil = damp(this.recoil, 0, 8, dt);
    for (const t of this.list) this.locate(t, dt);
    const k = this.fov / 55, live = this.list.filter(t => !t.done && !t.avoid);
    const near = live.map(t => ({ t, e: this.err(t) })).sort((a, b) => a.e - b.e)[0];
    const slow = near && near.e < near.t.r * 2.5 ? P.aimAssist : 1;
    if (inp.yaw !== undefined) { this.yaw = dampAngle(this.yaw, inp.yaw, 5, dt); this.pitch = damp(this.pitch, inp.pitch, 5, dt); }
    else {
      this.yaw -= ((inp.dx || 0) * k * 1.2 + (inp.x || 0) * P.aimTurn * k * 1.6 * dt) * slow; this.pitch -= ((inp.dy || 0) * k * 1.2 - (inp.y || 0) * P.aimTurn * k * 1.6 * dt) * slow;
      if (near && near.e < near.t.r * 3 && (inp.touch || this.ease > 0)) { const [y, p] = this.angles(near.t.c); this.yaw = dampAngle(this.yaw, y, 1.5, dt); this.pitch = damp(this.pitch, p, 1.5, dt); }
    }
    this.yaw = this.y0 + clamp(wrap(this.yaw - this.y0), -1.3, 1.3); this.pitch = clamp(this.pitch, -0.8, 0.8);
    const hold = inp.altHeld && this.breath > 0.02; this.breath = clamp(this.breath + (hold ? -dt / this.easier(P.aimSteadySec) : dt * 0.3), 0, 1); this.steady = damp(this.steady, hold ? 1 : 0, 6, dt);
    const sw = this.harder(o.sway ?? P.aimSwayRad) * (this.fov / P.aimFovDeg) * (1 - this.steady * 0.85);
    this.sy = this.yaw + (Math.sin(this.t * 1.3) + Math.sin(this.t * 2.1) * 0.5) * sw; this.sp = this.pitch + (Math.sin(this.t * 1.7 + 1) + Math.sin(this.t * 0.9) * 0.5) * sw;
    g.meter('breath', 'Steady', this.breath);
    const on = live.find(t => this.err(t) < this.easier(t.r) * P.aimMagnet * 0.8), bad = this.list.find(t => t.avoid && this.err(t) < t.r);
    this.lock = !!on; this.prompt = bad && !on ? 'Hold fire' : '';
    if (this.cool <= 0 && this.pressed()) {
      if (bad && !on) { g.sfx('deny'); g.toast(bad.label || 'Not at them. Wait for a clear shot.', 'bad'); this.cool = 0.4; }
      else {
        this.cool = P.aimCoolSec; this.recoil = 0.02 * k * 4; g.sfx(o.sfx || 'pellet'); g.shake(0.15);
        const hit = live.map(t => ({ t, e: this.err(t) / (this.easier(t.r) * 1.25) })).filter(h => h.e < 1).sort((a, b) => a.e - b.e)[0]?.t;
        if (hit) {
          hit.done = true; this.hits++; g.count(this.hits, this.need, o.unit || 'hit'); g.sfx(hit.sfx || 'clink'); g.sfx('perfect', 0.5); g.burst(hit.fx || 'spark', { ...hit.c }, 14); if (!hit.fx) g.burst('beer', { ...hit.c }, 10);
          if (hit.thing && hit.keep !== true) { const a = this.sy; this.toss(hit.thing, Math.sin(a) * 4 + this.r(-1, 1), 4, Math.cos(a) * 4 + this.r(-1, 1), { floor: g.w.height(hit.c.x, hit.c.z) }); }
          this.say(hit.over);
          if (this.hits >= this.need) { this.call(hit.fn, hit); this.call(o.onHit, hit, this.hits); this.finish(clamp(1 - this.miss * 0.12, 0.3, 1), { hits: this.hits, misses: this.miss }, 1.2); return; }
          if (!this.call(hit.fn, hit)) this.call(o.onHit, hit, this.hits);
        } else {
          this.miss++; const c = Math.cos(this.sp), d = near ? d3(near.t.c, this.eye) : 30; g.burst('dust', { x: this.eye.x + Math.sin(this.sy) * c * d, y: this.eye.y + Math.sin(this.sp) * d, z: this.eye.z + Math.cos(this.sy) * c * d }, 6, 0.6); g.sfx('tick', 0.6, 0.6);
          this.bark(o.barks); this.call(o.onMiss, this.miss);
          if (this.miss >= this.max) return this.fail('Out of shots');
          g.toast(`Missed · ${this.max - this.miss} left`);
        }
      }
    }
    if (o.sec) { this.left -= dt; g.timer(this.left); if (this.left <= 0) this.fail('The moment passed'); }
  }
  stop() { super.stop(); this.me.hidden = this.lent.get(this.me)?.hidden || false; this.g.grade({ scope: this.g0.scope || 0 }, 0); }
  auto() {
    const t = this.list.find(t => !t.done && !t.avoid); if (!t) return {};
    const [yaw, pitch] = this.angles(t.c); return { yaw, pitch, altHeld: this.breath > 0.2, act: this.cool <= 0 && this.t > 1 && this.err(t) < t.r * 0.7 };
  }
  draw(kit) {
    const { THREE } = kit, marks = this.list.filter(t => !t.avoid).map(t => { const m = kit.add(new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1, 0.3), transparent: true, opacity: 0.7, depthTest: false, depthWrite: false }))); m.renderOrder = 9; return { t, m }; });
    let cross = null;
    if (!kit.view.post || this.o.scope === false) { // no post-processing: draw the sight ourselves
      cross = kit.add(new THREE.Group()); const mat = new THREE.MeshBasicMaterial({ color: 0x000000, depthTest: false, transparent: true });
      for (const [w, h] of [[0.2, 0.0012], [0.0012, 0.2]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.renderOrder = 10; cross.add(m); }
      if (this.o.scope !== false) { const m = new THREE.Mesh(new THREE.RingGeometry(0.11, 1, 48), mat); m.renderOrder = 10; cross.add(m); }
    }
    return { update: () => {
      for (const { t, m } of marks) { m.visible = !t.done && this.o.marks !== false; m.position.set(t.c.x, t.c.y, t.c.z); m.lookAt(kit.camera.position); m.scale.setScalar(t.r * (1 + Math.sin(this.t * 4) * 0.08)); }
      if (cross) { const cam = kit.camera, s = Math.tan(cam.fov * Math.PI / 360) * 0.5 / 0.25; cam.getWorldDirection(cross.position).multiplyScalar(0.5).add(cam.position); cross.quaternion.copy(cam.quaternion); cross.scale.setScalar(s); }
    }, dispose: () => freeAll(kit) };
  }
}

// ---------------------------------------------------------------- pool
const HW = 0.5, HL = 1.0, TOP = 0.8;
const POCKETS = [[-HW, -HL], [HW, -HL], [-HW - 0.02, 0], [HW + 0.02, 0], [-HW, HL], [HW, HL]];

export class Table {
  constructor() { this.balls = []; this.ev = []; }
  add(c, x, z) { const b = { c, x, z, vx: 0, vz: 0, in: false, i: this.balls.length }; this.balls.push(b); return b; }
  get moving() { return this.balls.some(b => !b.in && (b.vx || b.vz)); }
  step(dt, pocket = P.poolPocketM) {
    const n = Math.ceil(dt / (1 / 240)), h = dt / n, R = P.poolR;
    for (let s = 0; s < n; s++) {
      for (const b of this.balls) {
        if (b.in || !(b.vx || b.vz)) continue;
        if (b.guide) { const q = b.guide, dx = q[0] - b.x, dz = q[1] - b.z, d = Math.hypot(dx, dz) || 1, sp = Math.max(0.8, Math.hypot(b.vx, b.vz)); b.vx = lerp(b.vx, dx / d * sp, 0.08); b.vz = lerp(b.vz, dz / d * sp, 0.08); }
        b.x += b.vx * h; b.z += b.vz * h;
        const sp = Math.hypot(b.vx, b.vz), ns = sp - (P.poolDrag * 0.5 + sp * 0.35) * h * (b.guide ? 0.2 : 1); if (ns <= 0.01) b.vx = b.vz = 0; else { b.vx *= ns / sp; b.vz *= ns / sp; }
        for (const q of POCKETS) if (!b.safe && Math.hypot(b.x - q[0], b.z - q[1]) < pocket) { b.in = true; b.vx = b.vz = 0; b.at = q; this.ev.push({ k: 'pot', b }); break; }
        if (b.in || b.guide) continue;
        if (Math.abs(b.x) > HW - R) { b.x = Math.sign(b.x) * (HW - R); b.vx *= -0.75; this.ev.push({ k: 'cush', v: sp }); }
        if (Math.abs(b.z) > HL - R) { b.z = Math.sign(b.z) * (HL - R); b.vz *= -0.75; this.ev.push({ k: 'cush', v: sp }); }
      }
      for (let i = 0; i < this.balls.length; i++) for (let j = i + 1; j < this.balls.length; j++) {
        const a = this.balls[i], b = this.balls[j]; if (a.in || b.in) continue;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d >= R * 2 || d === 0) continue;
        const nx = dx / d, nz = dz / d, o = (R * 2 - d) / 2; a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o;
        const v = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (v <= 0) continue;
        a.vx -= v * nx * 0.97; a.vz -= v * nz * 0.97; b.vx += v * nx * 0.97; b.vz += v * nz * 0.97; this.ev.push({ k: 'clack', v, a, b });
        this.onHit?.(a, b);
      }
    }
    const e = this.ev; this.ev = []; return e;
  }
  // First ball along a ray from the cue ball.
  cast(a) {
    const c = this.balls[0], dx = Math.sin(a), dz = Math.cos(a), R = P.poolR * 2; let best = null, bt = 9;
    for (const b of this.balls) { if (b === c || b.in) continue; const ox = b.x - c.x, oz = b.z - c.z, t = ox * dx + oz * dz; if (t <= 0) continue; const p = ox * dz - oz * dx; if (Math.abs(p) < R) { const tt = t - Math.sqrt(R * R - p * p); if (tt < bt) { bt = tt; best = b; } } }
    const tw = Math.min(dx > 0 ? (HW - c.x) / dx : dx < 0 ? (-HW - c.x) / dx : 9, dz > 0 ? (HL - c.z) / dz : dz < 0 ? (-HL - c.z) / dz : 9);
    if (!best || tw < bt) return { t: tw, x: c.x + dx * tw, z: c.z + dz * tw };
    const x = c.x + dx * bt, z = c.z + dz * bt, l = Math.hypot(best.x - x, best.z - z) || 1; return { t: bt, x, z, b: best, nx: (best.x - x) / l, nz: (best.z - z) / l };
  }
  clearPath(ax, az, bx, bz, skip) { const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1; return !this.balls.some(b => { if (b.in || skip.includes(b)) return false; const t = ((b.x - ax) * dx + (b.z - az) * dz) / l; if (t < 0 || t > l) return false; return Math.abs((b.x - ax) * dz - (b.z - az) * dx) / l < P.poolR * 2; }); }
  // Every makeable pot, easiest first.
  pots() {
    const c = this.balls[0], out = [];
    for (const b of this.balls) { if (b === c || b.in) continue; for (const q of POCKETS) {
      const px = q[0] - b.x, pz = q[1] - b.z, pl = Math.hypot(px, pz) || 1, gx = b.x - px / pl * P.poolR * 2, gz = b.z - pz / pl * P.poolR * 2, cx = gx - c.x, cz = gz - c.z, cl = Math.hypot(cx, cz) || 1, cut = (px * cx + pz * cz) / (pl * cl);
      if (cut < 0.35 || Math.abs(gx) > HW || Math.abs(gz) > HL || !this.clearPath(c.x, c.z, gx, gz, [c, b]) || !this.clearPath(b.x, b.z, q[0], q[1], [c, b])) continue;
      out.push({ a: Math.atan2(cx, cz), b, q, score: cut * 2 - pl - cl * 0.5, len: pl + cl });
    } }
    return out.sort((m, n) => n.score - m.score);
  }
}

// pool: { table, mode: 'pot'|'miss'|'fluke', shots, rival, onShot, limit, bare }
export class Pool extends Play {
  start() {
    const g = this.g, o = this.o, me = this.mine(); this.mode = o.mode || 'pot';
    this.controls = { move: 'x', moveLabel: 'Aim', act: 'Shoot', alt: 'Next shot', look: true }; this.help = { pot: 'Aim, then hold and release to shoot.', miss: 'Lose on purpose: shoot without potting anything.', fluke: 'Take the shot. Trust to luck.' }[this.mode] || '';
    this.c = g.pos(o.table ?? (g.has('pool') ? 'pool' : g.near(me, 2.5, 0, 0))); this.cs = Math.cos(this.c.ry); this.sn = Math.sin(this.c.ry);
    if (o.bare || !g.w.blocked(this.c.x, this.c.z, 0.1)) this.prop('g_pooltable', this.c);
    this.need = o.shots || P.poolShots; this.T = new Table(); this.cue = this.T.add('white', 0.05, 0.55);
    const n = clamp(this.need + 3, 5, 9);
    for (let i = 0; i < n; i++) { let x, z, k = 0; do { x = this.r(-0.38, 0.38); z = this.r(-0.85, 0.3); } while (k++ < 50 && this.T.balls.some(b => Math.hypot(b.x - x, b.z - z) < 0.16)); this.T.add(i === n - 1 ? 'black' : i % 2 ? 'yellow' : 'red', x, z); }
    for (const b of this.T.balls) b.p = this.prop('g_pool_' + b.c, this.W(b.x, b.z), { s: P.poolR / 0.0254 });
    this.stick = this.prop('g_cue', this.W(0, 0));
    if (o.rival) { this.rival = this.cast(o.rival, g.who(o.rival) && dist2(g.who(o.rival), this.c) < 3.5 ? null : this.spot(this.W(1.4, -0.6))); this.rival.face(this.c); }
    this.done = 0; this.taken = 0; this.limit = (o.limit || this.need + 4) + Math.round(this.ease * 5); this.state = 'aim'; this.pow = 0; this.a = Math.PI; this.camA = this.a;
    this.T.onHit = (a, b) => this.contact(a, b);
    this.next(true); this.sync();
    this.view(dt => { this.camA = dampAngle(this.camA, this.a, 6, dt); const top = this.state === 'roll' && this.rollT > 0.5; const f = this.W(this.cue.x * 0.6, this.cue.z * 0.6), wa = this.camA + this.c.ry;
      const back = top ? 1.3 : 1.5, up = Math.min(top ? 1.9 : 0.85, (g.w.indoor ? g.w.ceil : 9) - f.y - 0.2), cx = top ? this.c.x : f.x, cz = top ? this.c.z : f.z;
      return { pos: [cx - Math.sin(wa) * back, f.y + up, cz - Math.cos(wa) * back], at: [cx + Math.sin(wa) * (top ? 0 : 0.5), f.y, cz + Math.cos(wa) * (top ? 0 : 0.5)], fov: 55, k: 5 }; });
    this.hud();
  }
  W(x, z, y = TOP + P.poolR) { return { x: this.c.x + x * this.cs + z * this.sn, y: this.c.y + y, z: this.c.z - x * this.sn + z * this.cs }; }
  hud() { this.g.count(this.done, this.need, { pot: 'potted', miss: 'fluffed', fluke: 'fluked' }[this.mode]); }
  options() {
    if (this.mode === 'pot') { const p = this.T.pots(); if (p.length) return p; }
    const c = this.cue; return this.T.balls.filter(b => b !== c && !b.in).map(b => ({ a: Math.atan2(b.x - c.x, b.z - c.z) + (this.mode === 'miss' ? 0.12 : 0), b, len: 1 }));
  }
  next(first) {
    if (this.cue.in) { Object.assign(this.cue, { in: false, x: 0, z: 0.55, vx: 0, vz: 0 }); while (this.T.balls.some(b => b !== this.cue && !b.in && Math.hypot(b.x - this.cue.x, b.z - this.cue.z) < 0.1)) this.cue.x += 0.08; }
    for (const b of this.T.balls) { b.guide = null; b.safe = false; }
    if (this.T.balls.filter(b => !b.in).length < 3) for (const b of this.T.balls.slice(1, 4)) Object.assign(b, { in: false, x: this.r(-0.3, 0.3), z: this.r(-0.8, -0.2) });
    this.opts = this.options(); this.oi = 0; this.a = this.opts[0].a + (first || this.mode !== 'pot' ? 0.05 : 0.04); this.state = 'aim'; this.pow = 0; this.charging = false; this.potted = []; this.plan = null;
    // stand behind the cue ball, outside the rails
    const dx = Math.sin(this.a), dz = Math.cos(this.a); let t = 0; while (t < 3 && Math.abs(this.cue.x - dx * t) < HW + 0.45 && Math.abs(this.cue.z - dz * t) < HL + 0.45) t += 0.05;
    const s = this.W(this.cue.x - dx * t, this.cue.z - dz * t, 0); this.me.place({ ...s, ry: this.a + this.c.ry }, 'cue'); this.me.hidden = true;
  }
  contact(a, b) {
    const obj = a === this.cue ? b : b === this.cue ? a : null; if (!obj || this.touched) return; this.touched = obj;
    if (this.plan && this.plan.b === obj) obj.guide = this.plan.q;
    if (this.mode === 'fluke') { obj.guide = POCKETS.slice().sort((p, q) => Math.hypot(p[0] - obj.x, p[1] - obj.z) - Math.hypot(q[0] - obj.x, q[1] - obj.z))[1]; }
  }
  shoot(pow) {
    const c = this.cue; let a = this.a;
    if (this.mode === 'pot') { const tol = this.easier(P.poolAssistRad, 1.5) * (this.o.assist ?? 1); const best = this.T.pots().filter(p => Math.abs(wrap(p.a - a)) < tol).sort((m, n) => Math.abs(wrap(m.a - a)) - Math.abs(wrap(n.a - a)))[0]; if (best) { a = best.a; if (pow > 0.25) this.plan = best; } }
    if (this.mode === 'fluke') { const hit = this.T.cast(a); if (!hit.b) { const o = this.options().sort((m, n) => Math.abs(wrap(m.a - a)) - Math.abs(wrap(n.a - a)))[0]; a = o.a + 0.01; } }
    const sp = lerp(0.8, P.poolMaxMps, pow); c.vx = Math.sin(a) * sp; c.vz = Math.cos(a) * sp; c.safe = this.mode !== 'pot' || !!this.plan;
    this.state = 'roll'; this.rollT = 0; this.touched = null; this.taken++; this.g.sfx('cue', 0.5 + pow * 0.5);
  }
  tick(dt, inp) {
    const g = this.g, T = this.T;
    if (this.state === 'aim') {
      const x = inp.x || 0; this.held = x ? (this.held || 0) + dt : 0;
      this.a -= x * P.poolTurnRadPerSec * (0.25 + Math.min(1, this.held) * 0.9) * dt + (inp.dx || 0) * 0.5;
      if (inp.aim !== undefined) this.a = inp.aim;
      if (this.pressed2()) { this.opts = this.options(); this.oi = (this.oi + 1) % this.opts.length; this.a = this.opts[this.oi].a; g.sfx('tick'); }
      if (!this.charging && this.pressed()) { this.charging = true; this.pow = 0; this.chT = 0; }
      if (this.charging) { this.chT += dt; const u = this.chT / P.poolChargeSec; this.pow = inp.pow ?? (u < 1 ? u : Math.max(0, 2 - u)); if (u >= 2) this.chT = 0;
        g.show({ k: 'power', v: this.pow, lo: 0.45, hi: 0.85, label: 'Power' });
        if (!inp.held) { g.show(null); this.shoot(Math.max(0.3, this.pow)); } }
    } else if (this.state === 'roll') {
      this.rollT += dt;
      for (const e of T.step(dt, this.mode === 'pot' ? this.easier(P.poolPocketM, 0.5) : P.poolPocketM)) {
        if (e.k === 'clack') g.sfx('clack', clamp(e.v / 2, 0.2, 1)); else if (e.k === 'cush' && e.v > 0.4) g.sfx('thud', clamp(e.v / 5, 0.1, 0.4));
        else if (e.k === 'pot') { g.sfx('pot'); if (e.b !== this.cue) this.potted.push(e.b); }
      }
      if (this.rollT > 7) for (const b of T.balls) b.vx = b.vz = 0;
      if (!T.moving && this.rollT > 0.4) this.judge();
    } else if (this.state === 'wait' && (this.waitT -= dt) <= 0) this.next();
    this.sync();
  }
  judge() {
    const g = this.g, n = this.potted.length, foul = this.cue.in; let good;
    if (this.mode === 'miss') { good = n === 0; if (good) this.done++; else { this.fouls = (this.fouls || 0) + 1; } }
    else { good = n > 0 && !foul; if (good) this.done = Math.min(this.need, this.done + n); }
    this.hud(); g.sfx(good ? 'good' : 'bad', 0.6);
    g.toast(this.mode === 'miss' ? (good ? 'Missed. Perfect.' : 'You potted it, you idiot') : this.mode === 'fluke' ? (good ? 'Meant that.' : 'Rattled out') : foul ? 'In-off' : good ? (n > 1 ? 'Two at once!' : 'Potted') : 'Missed', good ? 'good' : 'bad');
    if (this.rival) this.rival.act(good === (this.mode !== 'miss') ? 'shrug' : 'no', 1);
    this.bark(good ? this.o.barks?.good : this.o.barks?.bad);
    this.state = 'wait'; this.waitT = 0.8;
    const res = { good, potted: n, foul, n: this.taken, done: this.done };
    if (this.done >= this.need) { this.finish(clamp(1.2 - (this.taken - this.need) * 0.12 - (this.fouls || 0) * 0.1, 0.3, 1), res, 0.9); this.call(this.o.onShot, res); return; }
    if (this.mode === 'miss' ? this.fouls >= 3 + Math.round(this.ease * 3) : this.taken >= this.limit) { this.call(this.o.onShot, res); return this.fail(this.mode === 'miss' ? 'You were far too good' : 'You lost the frame'); }
    this.call(this.o.onShot, res);
  }
  sync() {
    for (const b of this.T.balls) { const w = this.W(b.x, b.z); b.p.hidden = b.in; b.p.rx += (b.vz) * 0.5; b.p.rz -= b.vx * 0.5; Object.assign(b.p, w); }
    const s = this.stick; s.hidden = this.state === 'wait' || this.state === 'roll' && this.rollT > 0.25;
    const back = this.state === 'roll' ? 0.02 : 0.06 + this.pow * 0.22, w = this.W(this.cue.x - Math.sin(this.a) * back, this.cue.z - Math.cos(this.a) * back, TOP + P.poolR + 0.01);
    if (this.state !== 'roll' || this.rollT < 0.05) Object.assign(s, w, { ry: this.a + this.c.ry, rx: 0.1 });
  }
  stop() { super.stop(); this.me.hidden = false; const s = this.lent.get(this.me); if (this.result && s) { const q = this.g.w.free(this.g.pos(this.me)); this.me.place(q); } }
  auto() {
    if (this.state !== 'aim') return {};
    if (!this.charging) {
      if ((this.think = (this.think || 0) + 1) < 20) return {};
      this.think = 0; let a, pow = 0.65;
      if (this.mode === 'miss') { let best = 0, bs = -1; for (let i = 0; i < 72; i++) { const t = i / 72 * 6.283, h = this.T.cast(t); const s = h.b ? -1 : h.t; if (s > bs) { bs = s; best = t; } } a = best; pow = 0.3; }
      else { const o = this.options()[0]; a = o.a; pow = clamp(0.4 + o.len * 0.25, 0.5, 0.9); }
      this.autoShot = { aim: a, pow }; return { aim: a, act: true, held: true, pow };
    }
    return { ...this.autoShot, held: false };
  }
  draw(kit) {
    const { THREE } = kit, mk = (c, o) => { const m = kit.add(new THREE.Mesh(new THREE.PlaneGeometry(0.012, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), transparent: true, opacity: o, depthWrite: false }))); m.renderOrder = 6; return m; };
    const l1 = mk([1.5, 1.5, 1.5], 0.7), l2 = mk([2, 1.1, 0.3], 0.8), ghost = kit.add(new THREE.Mesh(new THREE.RingGeometry(P.poolR * 0.8, P.poolR, 20).rotateX(-Math.PI / 2), l1.material));
    const set = (m, x, z, a, len) => { const w = this.W(x, z, TOP + 0.006); m.position.set(w.x, w.y, w.z); m.rotation.y = a + this.c.ry; m.scale.z = Math.max(0.01, len); };
    return { update: () => {
      const on = this.state === 'aim'; l1.visible = ghost.visible = on; l2.visible = false; if (!on) return;
      let a = this.a, plan = null; if (this.mode === 'pot') { const tol = this.easier(P.poolAssistRad, 1.5) * (this.o.assist ?? 1); plan = this.T.pots().filter(p => Math.abs(wrap(p.a - a)) < tol).sort((m, n) => Math.abs(wrap(m.a - a)) - Math.abs(wrap(n.a - a)))[0]; if (plan) a = plan.a; }
      const h = this.T.cast(a); set(l1, this.cue.x, this.cue.z, a, h.t); const w = this.W(h.x, h.z, TOP + 0.006); ghost.position.set(w.x, w.y, w.z);
      if (h.b) { l2.visible = true; set(l2, h.b.x, h.b.z, Math.atan2(h.nx, h.nz), plan ? Math.hypot(plan.q[0] - h.b.x, plan.q[1] - h.b.z) : 0.3); }
    }, dispose: () => freeAll(kit) };
  }
}
