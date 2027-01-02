// Stages conversations, research sessions and puzzles.
import * as THREE from '../gfx/three.js';
import { model } from '../gfx/models.js';
import { loadTex } from '../gfx/assets.js';
import { TEX, U } from '../gfx/mats.js';
import { BRDF } from '../gfx/glsl.js';
import { FootView, bodyOf } from './common.js';
import { who, speakerBody, wield, Hound, META_SETS } from '../world/cast.js';
import { damp, dampAngle, wrap, lerp } from '../../core/util.js';
import { T } from '../../core/tuning.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const MOOD = { raven: 'crossed', enzo: 'idle2', fisheye: 'crossed', rife: 'idle2', brawler: 'angry', swordsman: 'crossed', jason: 'nervous', metacop: 'crossed', ukod: 'angry', squeaky: 'crossed' };

function castOf(g) {
  const ids = [];
  if (g.pov && g.p.kind !== 'earth') ids.push(g.pov);
  const c = g.p.cast;
  if (c && c !== 'none') ids.push(...c.split(','));
  else if (!c && g.mode === 'puzzle') {
    for (const l of g.lines) { const w = l.who && speakerBody(l.who, g.set); if (w && !ids.includes(w.id) && ids.length < 3) ids.push(w.id); }
  }
  if (g.p.daemons) ids.push('swordsman');
  return ids;
}

// ---------------------------------------------------------------- the globe
let earthTex = null;
export const loadEarth = () => loadTex('mat/earth.webp', { repeat: false, max: 1280 }).then(t => { earthTex = t; });
function globe(r) {
  const grp = new THREE.Group(), tilt = new THREE.Group(), spinG = new THREE.Group(); grp.add(tilt); tilt.add(spinG);
  const mat = new THREE.ShaderMaterial({
    uniforms: { tE: { value: earthTex }, tC: { value: TEX.clouds }, uTime: U.uTime },
    vertexShader: 'varying vec3 vN; varying vec3 vO; varying vec3 vV; void main(){ vO = normalize(position); vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: BRDF + `uniform sampler2D tE, tC; uniform float uTime; varying vec3 vN; varying vec3 vO; varying vec3 vV;
      void main(){ vec3 o = normalize(vO); float lon = atan(o.x, o.z), lat = asin(clamp(o.y, -1., 1.));
        vec2 uv = vec2(lon / 6.2831853 + .5, .5 - lat / 3.14159265);
        vec3 c = texture2D(tE, uv).rgb;
        float sea = smoothstep(.02, .12, c.b - c.r);
        vec3 L = normalize(vec3(-.5, .4, .8)); float d = max(dot(vN, L), 0.);
        float cl = smoothstep(.55, .8, texture2D(tC, uv * vec2(4., 2.) + vec2(uTime * .004, 0.)).r) * .55;
        vec3 col = c * (.2 + d * 1.3) * 1.3 + vec3(.01, .03, .08) * sea;
        // smooth seas, rough land
        col += vec3(1., .9, .8) * min(ggx(normalize(vN), normalize(vV), L, mix(.85, .32, sea), vec3(.04)), vec3(4.)) * 2.2;
        col = mix(col, vec3(.3 + d * 1.2), cl);
        vec2 gd = abs(fract(vec2(lon, lat) / .2618 + .5) - .5); col += vec3(.1, .5, 1.) * smoothstep(.03, 0., min(gd.x, gd.y)) * .12;
        float fr = pow(1. - max(dot(vN, vV), 0.), 3.); col += vec3(.2, .5, 1.2) * fr * 1.5;
        gl_FragColor = vec4(col, 1.); }`,
  });
  spinG.add(new THREE.Mesh(new THREE.SphereGeometry(r, 64, 40), mat));
  const halo = new THREE.Mesh(new THREE.SphereGeometry(r * 1.12, 48, 32), new THREE.ShaderMaterial({ transparent: true, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec3 vN; varying vec3 vV; void main(){ float a = pow(clamp(-dot(vN, vV) * 2.2, 0., 1.), 2.5); gl_FragColor = vec4(vec3(.2, .5, 1.3) * a, 1.); }' }));
  grp.add(halo);
  return { grp, tilt, spinG, r };
}
const onGlobe = (lat, lon, r, o = new THREE.Vector3()) => { const a = lat * Math.PI / 180, b = lon * Math.PI / 180; return o.set(Math.sin(b) * Math.cos(a) * r, Math.sin(a) * r, Math.cos(b) * Math.cos(a) * r); };

export class SceneView extends FootView {
  static needs(g) {
    const ids = castOf(g), cast = ids.filter(i => i !== 'fido').map(i => bodyOf(i, g.set)), models = ['props', 'street'];
    if (ids.includes('fido')) models.push('rathing');
    if (g.p.daemons) cast.push('guard');
    return { cast, models, wait: g.set === 'office' ? [loadEarth()] : [] };
  }

  constructor(V, g, S) {
    super(V, g, S);
    this.meta = META_SETS.has(g.set);
    this.people = []; this.shot = 0; this.shotT = 0; this.cut = true;
    const [cx, cz] = S.mark || [0, 0]; this.c = new THREE.Vector3(cx, 0, cz);
    this.stage(castOf(g));
    if (S.globe) {
      this.earth = g.kind === 'earth';
      this.globe = globe(this.earth ? 0.75 : 0.28); this.globe.grp.position.set(...S.globe); this.root.add(this.globe.grp);
      this.glat = g.lat ?? 20; this.glon = g.lon ?? -100;
      if (this.earth) this.pins = g.topics.map(t => ({ t, p: onGlobe(t.lat, t.lon, 0.77) }));
    }
    if (g.p.glitch) { const m = this.card = model('card'); m.scale.setScalar(3); m.position.set(cx, 1.3, cz); this.root.add(m); }
    if (g.kind === 'tablet' || g.kind === 'snowscan') { this.relic = model(g.kind === 'tablet' ? 'tablet' : 'egg'); this.relic.scale.setScalar(g.kind === 'tablet' ? 3 : 1); this.relic.position.set(0, 2.6, -1.5); this.root.add(this.relic); }
    if (g.kind === 'hack') for (const p of this.people) p.a.root.visible = false;
    if (this.fill.p) this.fill.p = 8;
    this.onLine(g.cur, true);
  }

  stage(ids) {
    const g = this.g, S = this.S, c = this.c, n = ids.length;
    ids.forEach((id, i) => {
      let x = 0, z = 0, y = 0, a = 0, clip = null;
      if (id === 'fido') { this.dog = new Hound(1.2); this.root.add(this.dog.root); return; }
      if (S.car) { // back seat, facing the camera through the windscreen
        x = i === 0 ? 0 : i === 1 ? -0.5 : 0.5; z = i === 0 ? 0.6 : -1.3; y = -0.55; a = Math.PI; clip = i === 1 ? 'drive' : 'sit';
      } else if (S.cabin) {
        [x, z] = [[-1.1, 1.2], [-1.1, -2.4], [-1.1, -0.9], [1.1, 2.6], [-1.1, 2.6]][i % 5]; a = x < 0 ? Math.PI / 2 : -Math.PI / 2; clip = 'sit';
        if (g.kind === 'push') { x = 0.35; z = 0; a = Math.PI / 2; clip = 'push'; }
      } else if (S.seated) {
        const r = S.ringR || 1.3, ang = (n === 2 ? (i ? 1 : -1) * 1.35 : Math.PI * 0.5 + i / n * Math.PI * 2 * (n > 3 ? 1 : 0.8) - (n === 3 ? 0.3 : 0));
        x = Math.sin(ang) * r; z = Math.cos(ang) * r; a = ang + Math.PI; clip = 'sit';
        if (g.set === 'liferaft') y = -0.3;
        else { const ch = model('chair'); ch.position.set(x - Math.sin(a) * 0.25, 0, z - Math.cos(a) * 0.25); ch.rotation.y = a; this.root.add(ch); }
      } else if (S.desk !== undefined) {
        x = i === 0 ? -0.7 : 0.7 + (i - 1) * 1.1; z = S.desk + (i === 0 ? 1.15 : -1.05);
      } else if (S.axis === 'z') {
        x = i === 0 ? -0.5 : i === 1 ? 0.5 : -0.4; z = i === 0 ? 1.1 : i === 1 ? -0.6 : -1.9;
      } else if (S.bed && id === 'da5id') {
        [x, y, z] = S.bed; clip = 'lie';
      } else if (g.kind === 'polygraph') { z = -0.25; clip = 'sit'; }
      else if (g.p.daemons && i === 1) { x = 1.5; z = -1.5; a = 1; clip = 'lie'; }
      else if (n === 1) { a = 0.3; }
      else {
        // the lead on one side, everyone else fanned opposite
        const gap = n > 2 ? 1.5 : 1.15;
        if (i === 0) x = -gap; else { const k = n - 1, ang = (i - 1 - (k - 1) / 2) * 0.75; x = Math.cos(ang) * gap; z = Math.sin(ang) * gap * 1.3 - (k > 1 ? 0.2 : 0); }
        this.front = true;
      }
      const w = who(id, g.set);
      const act = i === 0 ? this.hero(id, { seed: 1 }) : this.add(w, { seed: i * 2.1 });
      act.root.position.set(c.x + x, y, c.z + z);
      const p = { id: w.id, a: act, names: w.names, i, clip };
      p.idle = clip === 'sit' || clip === 'drive' || clip === 'push' ? clip : MOOD[w.id] || (act.def.female ? 'idleF' : i % 2 ? 'idle2' : 'idle');
      p.talk = clip === 'sit' ? 'sitTalk' : clip ? p.idle : ['brawler', 'ukod', 'raven'].includes(w.id) ? 'angry' : act.def.female ? 'talkF' : i % 2 ? 'talk' : 'talk2';
      if (clip === 'lie') { act.play('death', { from: 2.39, hold: true, fade: 0 }); }
      else act.set(p.idle, 0);
      if (g.ch === 4 && w.id === 'yt') wield(act, 'pizzabox');
      if (g.ch === 25 && w.id === 'yt') wield(act, 'case');
      if (g.ch === 10 && g.mode === 'talk') { p.idle = p.talk = 'phone'; act.set('phone', 0); }
      act.root.rotation.y = a; p.fixed = !!clip || n === 1;
      this.people.push(p);
    });
    // face the group
    const lead = this.people[0];
    for (const p of this.people) if (!p.fixed) {
      const o = p === lead ? this.people[1] : lead, A = p.a.root.position, B = o.a.root.position;
      p.a.root.rotation.y = Math.atan2(B.x - A.x, B.z - A.z);
    }
    if (this.people.length) { this.mid = new THREE.Vector3(); for (const p of this.people) this.mid.add(p.a.root.position); this.mid.divideScalar(this.people.length); this.mid.y = 0; } else this.mid = c.clone();
    if (g.p.daemons) this.daemons = [0, 1].map(i => { const a = this.add({ id: 'guard', body: 'guard', names: [], o: {} }, { tint: [0.15, 0.15, 0.2], idle: 'crouch', seed: i }); a.root.position.set(0.6 + i * 1.8, 0, -1.2 - i * 0.6); a.root.rotation.y = i ? -1.6 : 1.6; return a; });
    if (lead && this.people[1]) { const A = lead.a.root.position, B = this.people[1].a.root.position; this.axis = Math.atan2(B.x - A.x, B.z - A.z); } else this.axis = Math.PI / 2;
  }

  onLine(l, first) {
    const g = this.g;
    this.speaker = l?.who ? this.people.find(p => p.names.includes(l.who)) || null : null;
    this.line = l;
    // cut every line or two, but hold a shot that has only just started
    if (first || this.shotT > 2.2 || (this.speaker && this.speaker !== this.framed && this.shotT > 1)) {
      this.shot++; this.shotT = 0; this.cut = true; this.framed = this.speaker;
      this.kindShot = !this.speaker || this.speaker.clip === 'lie' ? 'wide' : this.people.length < 2 ? (this.shot % 2 ? 'close' : 'wide') : this.shot % 4 === 0 ? 'wide' : this.shot % 3 === 0 ? 'close' : 'ots';
    }
    if (this.S.blast && !this.blasted && g.i >= 1) { this.blasted = true; this.S.blast(this.fx); this.V.shake(0.8); this.V.flashV = 0.4; this.lookT = 6; this.cut = true; g.emit('blast'); }
    if (g.p.glitch && !first) this.V.glitch = 0.5;
  }
  handle(e) {
    const V = this.V, g = this.g;
    if (e.type === 'line' && e.talk) this.onLine(e.line);
    else if (e.type === 'line' && !e.late) this.speaker = this.people.find(p => p.names.includes(e.line.who)) || null;
    else if (e.type === 'choose') { this.speaker = null; this.framed = null; this.kindShot = 'wide'; this.cut = true; this.shotT = 0; this.shot++; }
    else if (e.type === 'good') { const p = this.people[0]; if (g.kind === 'push') { V.shake(0.4); } if (g.kind === 'snowscan') { V.glitch = 0.6; this.fx.pixels(0, 2.6, -1.5, 40, 0x40ff80, 5); } if (p && g.kind === 'galley') p.a.play('chop', { dur: 0.5, upper: true }); }
    else if (e.type === 'bad') { V.shake(0.2); if (g.kind === 'snowscan' || g.kind === 'hack' || g.kind === 'resist') V.glitch = 0.7; }
    else if (e.type === 'jolt') V.glitch = 0.3;
    else if (e.type === 'open' && this.earth) { this.fx.ring(this.globe.grp.position.x, this.globe.grp.position.y, this.globe.grp.position.z + 0.8, 0.5, 0xffc040, 0.5); }
  }

  update(dt) {
    const g = this.g, V = this.V, fx = this.fx, S = this.S; this.t += dt; this.shotT += dt;
    const N = g.narr;
    const talking = this.speaker && (N ? N.speaking : g.mode === "puzzle" ? g.sayT > 0.5 : g.cur && g.age < Math.min(g.dur, 1 + g.cur.text.length * 0.05));
    for (const p of this.people) {
      const a = p.a, on = p === this.speaker;
      if (p.clip !== 'lie') a.set(on && talking ? p.talk : p.idle, 0.4);
      a.talkT = on && talking ? 1 : 0; a.mouth = N ? g.mouth || 0 : null;
      const tgt = on ? this.people.find(q => q !== p) : this.speaker;
      if (tgt && p.clip !== 'lie') { const A = a.root.position, B = tgt.a.root.position, want = Math.atan2(B.x - A.x, B.z - A.z); if (!p.fixed) a.root.rotation.y = dampAngle(a.root.rotation.y, want, 3, dt); a.lookT = wrap(want - a.root.rotation.y); }
      else a.lookT = 0;
      if (a.root.visible) a.update(dt);
    }
    if (this.dog) { this.dog.root.rotation.y = Math.sin(this.t * 0.4) * 0.6; this.dog.update(dt, 0); }
    if (this.daemons) { for (const d of this.daemons) d.update(dt); if (Math.random() < 0.3) fx.pixels(1.5, 0.4, -1.5, 2, 0x8060ff, 1); }
    if (this.card) { this.card.rotation.y += dt * 2; this.card.position.y = 1.3 + Math.sin(this.t * 2) * 0.05; fx.sprite(this.card.position.x, 1.55, this.card.position.z, 0.5, 0x80c0ff, 1); }
    if (this.relic) { this.relic.rotation.y += dt * 0.6; fx.sprite(0, 2.6, -1.5, 2.5, g.kind === 'tablet' ? 0xffb060 : 0x3060ff, 0.5); }
    if (g.kind === 'resist') V.glitch = Math.max(V.glitch, 0.08 + (1 - g.hp / 100) * 0.3);
    if (g.kind === 'snowscan') V.glitch = Math.max(V.glitch, 0.15 * (1 - g.n / g.goal));
    if (this.globe) {
      const G = this.globe;
      if (this.earth) {
        const t = g.open; const tl = t ? t.lat : g.lat, tn = t ? t.lon : g.lon;
        if (t) { g.lat = damp(g.lat, tl, 2, dt); g.lon = wrap((g.lon + wrap((tn - g.lon) * Math.PI / 180) * 57.3 * Math.min(1, dt * 2)) * Math.PI / 180) * 57.2958; }
        this.glat = damp(this.glat, g.lat, 10, dt); this.glon += wrap((g.lon - this.glon) * Math.PI / 180) * 57.2958 * (1 - Math.exp(-10 * dt));
        G.tilt.rotation.x = this.glat * Math.PI / 180; G.spinG.rotation.y = -this.glon * Math.PI / 180; G.grp.updateMatrixWorld(true);
        const next = g.choices[0];
        for (const { t: q, p } of this.pins) {
          if (!q.done && q !== next) continue;
          _v.copy(p).applyMatrix4(G.spinG.matrixWorld); if (_v.z < G.grp.position.z) continue;
          const live = q === next || q === g.open;
          fx.sprite(_v.x, _v.y, _v.z, live ? 0.06 : 0.03, live ? (g.near || g.open ? 0x50ff90 : 0xff5030) : 0x60c0ff, 3);
          if (live) fx.sprite(_v.x, _v.y, _v.z, 0.06 + (this.t % 1) * 0.15, 0xffa040, 2 * (1 - this.t % 1), 2);
        }
      } else { G.spinG.rotation.y += dt * 0.15; G.tilt.rotation.x = 0.3; G.grp.position.y = S.globe[1] + Math.sin(this.t) * 0.03; }
    }
    this.camera(dt);
    this.updateCrowd(dt);
    this.snap = false; this.cut = false;
  }

  head(p, o) { const a = p.a; o.copy(a.root.position); o.y += p.clip === 'lie' ? 0.3 : a.def.eye[1] - (p.clip === 'sit' || p.clip === 'drive' ? a.def.leg * 0.42 : 0); if (p.clip === 'sit' || p.clip === 'drive') { o.x -= Math.sin(a.root.rotation.y) * 0.25; o.z -= Math.cos(a.root.rotation.y) * 0.25; } return o; }

  camera(dt) {
    const g = this.g, V = this.V, S = this.S, m = this.mid, tall = V.R.cam.aspect < 1, drift = this.shotT * V.opts.motion;
    let fov = 40, clear = null, tight = null;
    const pos = _v, look = _w;
    if (this.earth) {
      const G = this.globe.grp.position, d = tall ? 4 : 3;
      pos.set(G.x, G.y + 0.05, G.z + d); look.set(G.x, G.y - (g.open ? 0.25 : 0.08), G.z); fov = 45;
    } else if (S.car) {
      const sp = this.framed;
      if (sp && sp.i === 0) { pos.set(0.8, 0.75, -0.4); look.set(0, 0.5, 0.85); }
      else { const sx = sp ? sp.a.root.position.x : 0; pos.set(-sx * 0.5, 0.95, -2.05 + drift * 0.01); look.set(sx, 0.55, -1.05); }
      fov = 65;
    } else if (this.lookT > 0 && S.look) {
      this.lookT -= dt; if (this.lookT <= 0) this.cut = true;
      pos.set(m.x + 3, 2.2, m.z + 4); look.set(S.look[0], S.look[1], S.look[2]); fov = 50;
    } else if (g.mode === 'puzzle' || !this.people.length) {
      const a = (S.axis || S.cabin ? 0.25 : 0.5) + Math.sin(this.t * 0.08) * (S.axis || S.cabin ? 0.15 : 0.6) * V.opts.motion, d = (S.indoors ? 3.4 : 5.5) + (tall ? 1.5 : 0);
      pos.set(m.x + Math.sin(a) * d, S.indoors ? 1.9 : 2.4, m.z + Math.cos(a) * d); look.set(m.x, g.kind === 'hack' ? 3 : 1.1, m.z - (g.kind === 'hack' ? 5 : 0)); fov = 50;
      if (g.kind === 'push') V.roll = Math.sin(this.t * 1.7) * 0.06 * V.opts.motion;
    } else {
      const sp = this.framed, other = sp && (sp.i === 0 ? this.people.find(p => p.i && p.clip !== 'lie') : this.people[0]);
      const cramped = S.axis || S.cabin;
      if (this.kindShot !== 'wide' && sp && other && other.clip !== 'lie' && !cramped) {
        const H = this.head(sp, new THREE.Vector3()), O = this.head(other, new THREE.Vector3()); clear = tight = H;
        const dx = O.x - H.x, dz = O.z - H.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
        // stay on one side of the line between the two
        let nx = -uz, nz = ux; if (this.front ? nz < 0 : Math.cos(this.axis) * nx - Math.sin(this.axis) * nz < 0) { nx = -nx; nz = -nz; }
        if (this.kindShot === 'ots' && !tall) {
          // from beside the listener, so only a sliver of shoulder stays in frame
          const back = Math.min(d, 2.6) + 0.5, off = 1.25 + Math.min(0.3, drift * 0.03);
          pos.set(H.x + ux * back + nx * off, lerp(H.y, O.y, 0.4) + 0.1, H.z + uz * back + nz * off); fov = 36;
          look.set(H.x - nx * 0.15, H.y - 0.3, H.z - nz * 0.15);
        } else {
          const dd = 2.3 - Math.min(0.4, drift * 0.05); pos.set(H.x + ux * dd * 0.75 + nx * dd * 0.66, H.y + 0.02, H.z + uz * dd * 0.75 + nz * dd * 0.66); fov = 34;
          look.set(H.x, H.y - 0.3, H.z);
        }
      } else if (this.kindShot !== 'wide' && sp) {
        const H = this.head(sp, new THREE.Vector3()), a = sp.a.root.rotation.y + (cramped ? 0.5 * (sp.i % 2 ? 1 : -1) : 0.35), d = cramped ? 1.7 : 2.6;
        tight = H; pos.set(H.x + Math.sin(a) * d, H.y + 0.1, H.z + Math.cos(a) * d); look.set(H.x, H.y - 0.2, H.z); fov = cramped ? 50 : 38;
      } else {
        const n = this.people.length, spread = Math.max(1.5, ...this.people.map(p => p.a.root.position.distanceTo(m)));
        const base = cramped ? 0 : n === 1 ? this.people[0].a.root.rotation.y + 0.5 : S.desk !== undefined ? 0.75 : this.front ? (tall ? 0.9 : 0) : this.axis + (tall ? 0.6 : Math.PI / 2);
        const a = base + ((this.shot % 3) - 1) * (cramped ? 0.15 : 0.4) + drift * 0.015;
        const d = (cramped ? 3.2 : 3 + spread * 1.5) + (tall ? 1.5 : 0);
        const low = this.people[0].clip === 'sit';
        pos.set(m.x + Math.sin(a) * d, (low ? 1.7 : cramped ? 2.2 : 1.75) + (this.shot % 2) * 0.3, m.z + Math.cos(a) * d);
        look.set(m.x, low ? 0.85 : 1.15, m.z); fov = cramped ? 58 : 42;
      }
      if (S.cabin) V.roll = Math.sin(this.t * 1.3) * 0.02 * V.opts.motion;
    }
    if (!S.car) this.clampCam(pos, 0.3);
    // keep bystanders from filling the lens in group scenes
    if (this.front && this.people.length > 2) for (const p of this.people) {
      const q = p.a.root.position; let hide = false;
      if (clear && p !== this.framed) {
        const dx = clear.x - pos.x, dz = clear.z - pos.z, L = Math.hypot(dx, dz) || 1, along = ((q.x - pos.x) * dx + (q.z - pos.z) * dz) / L, off = Math.abs((q.x - pos.x) * dz - (q.z - pos.z) * dx) / L;
        hide = along > -0.3 && along < L * 0.6 && off < 0.5 + along * 0.45;
      }
      p.a.root.visible = !hide;
    }
    V.lensAt = tight; V.lensK = tight ? T.lensTalkGain : T.lensWideGain * (this.earth || S.car ? 0.5 : 1); V.lensD = tight ? T.lensTalkDepthM : T.lensWideDepthM; V.lensCut = this.cut || this.snap;
    if (this.cut || this.snap) { V.camPos.copy(pos); V.camLook.copy(look); V.fov = fov; }
    else { const k = 1 - Math.exp(-6 * dt); V.camPos.lerp(pos, k); V.camLook.lerp(look, k); V.fov = damp(V.fov, fov, 6, dt); }
    V.R.focus.set(m.x, 0, m.z);
  }
}
