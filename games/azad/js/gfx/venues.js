// The halls in which Azad is played, each built to fit around a board of radius R.
import * as THREE from './three.js';
import { Arch, lamp, dressed, maps } from './arch.js';
import { instances, mesh, shared, patch, info, has } from './models.js';
import { normalXY, light } from './shade.js';
import { Decals, blobs } from './decals.js';
import { dress } from './dress.js';
import { rng } from '../../core/board.js';

export const VENUES = ['ship', 'palace', 'hall', 'marquee', 'complex', 'conference', 'castle', 'prow', 'tower', 'ashes', 'inferno'];
export const VENUE_NAMES = { ship: 'The Limiting Factor', palace: 'Great Palace of Groasnachek', hall: 'Public hall, Groasnachek', marquee: 'The park marquee', complex: 'Entertainment complex', conference: 'Conference centre', castle: 'Castle Klaff', prow: 'The prow-hall', tower: 'Tower of Klaff', ashes: 'After the fire', inferno: 'The Incandescence' };

// Glazing and screens: reflective PBR glass with light coming through from behind.
function glazed(key, uniforms, decl, body, side = THREE.DoubleSide) {
  const m = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.12, metalness: 0, side });
  return patch(m, 'glaze' + key, sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = 'varying vec2 vU;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = uv;');
    sh.fragmentShader = 'varying vec2 vU;\n' + decl + '\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `{ ${body} totalEmissiveRadiance = c; }`);
  });
}
// Painted plaster or woven hangings: a picture over a scanned surface.
async function painted(map, name, o = {}) {
  const [, normalMap, orm] = await maps(name);
  return patch(new THREE.MeshStandardMaterial({ map, normalMap, aoMap: orm, roughnessMap: orm, roughness: 1, metalness: 0, ...o }), 'painted' + name, sh => {
    light(sh, { scatter: name === 'linen' });
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', 'vec3 pomTex = texture2D(normalMap, vNormalMapUv * 3.).rgb; ' + normalXY())
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 wa = wearA(vMapUv * 1.3); diffuseColor.rgb *= .85 + .3 * wa.r; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uGrime, smoothstep(.5, .9, wa.g) * uAge.x);
        azScatter = vec3(.6, .5, .4); azThin = .3;`);
  });
}

// ---------------------------------------------------------------- sky and backdrops
function skyDome(o) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: new THREE.Color(o.top) }, uHor: { value: new THREE.Color(o.hor) }, uLow: { value: new THREE.Color(o.low ?? o.hor) }, uSun: { value: new THREE.Vector3(...(o.sunDir || [0.3, 0.3, -1])).normalize() }, uSunC: { value: new THREE.Color(o.sun ?? 0x000000) }, uFire: { value: o.fire || 0 }, uStars: { value: o.stars || 0 }, uCloud: { value: o.cloud ?? 0.5 }, uTime: shared.uTime, uGain: { value: o.gain ?? 1 } },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position=p.xyww; }',
    fragmentShader: `uniform vec3 uTop,uHor,uLow,uSun,uSunC; uniform float uFire,uStars,uCloud,uTime,uGain; varying vec3 vD;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
      float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.1; a*=.5; } return s; }
      void main(){ vec3 d=normalize(vD); float y=d.y;
        vec3 c=mix(uHor,uTop,pow(clamp(y,0.,1.),.5)); c=mix(c,uLow,(1.-smoothstep(-.2,0.,y)));
        float sd=max(dot(d,uSun),0.); c+=uSunC*(pow(sd,8.)*.35+pow(sd,200.)*2.+smoothstep(.9993,.9996,sd)*20.);
        vec2 uv=d.xz/(max(y,.02)+.12);
        float cl=fbm(uv*1.2+vec2(uTime*.01,0.)); float cov=smoothstep(.62-uCloud*.3,.9,cl)*smoothstep(0.,.15,y);
        if(uStars>0.){ vec2 g=floor(d.xz/(y+.3)*220.); c+=vec3(step(.997,h(g)))*uStars*smoothstep(.05,.4,y)*(1.-cov); }
        vec3 cc=mix(uHor*1.1,uTop*.8+uHor*.4,.4)+uSunC*pow(sd,4.)*.4;
        c=mix(c,cc,cov*.8);
        if(uFire>0.){ float az=atan(d.x,-d.z); float front=exp(-az*az*mix(5.,1.2,uFire));
          float sp=uTime*(.15+.35*uFire); vec2 q=vec2(az*9.,y*9.-sp);
          float warp=fbm(q*.7+vec2(3.,-sp*.4)); float fl=fbm(q*vec2(1.3,.8)+warp*1.8);
          float top=(.05+.3*fbm(vec2(az*3.+7.,sp*.15)))*uFire*uFire+.015;
          float wall=(1.-smoothstep(top*.3,top+.03+.04*uFire,y+(fl-.5)*.35*uFire*uFire))*front;
          float heat=clamp((fl-.35)*2.4+(1.-y/(top+.05))*.35,0.,1.);
          c+=vec3(1.,.25,.04)*front*exp(-max(y,0.)*5.)*uFire*.7;
          c=mix(c,c+vec3(.5,.12,.02)*front*uFire*(.4+cl),cov*.7);
          c+=mix(vec3(.5,.06,.01),vec3(2.4,.75,.12),heat*heat)*wall*uFire*(.35+.9*heat); }
        gl_FragColor=vec4(c*uGain,1.); }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), m); s.frustumCulled = false; s.renderOrder = -10; s.userData.own = true; return s;
}
// A painted skyline wrapped round the horizon.
function skyline(r, { color = 0x303848, lit = 0xffc880, h = 60, seed = 3, y = -5, density = 1, arc = Math.PI * 2, a0 = 0 } = {}) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 256; const x = c.getContext('2d'), R = rng(seed);
  const col = '#' + new THREE.Color(color).getHexString(), lc = '#' + new THREE.Color(lit).getHexString();
  for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 2048;) {
    const w = 14 + R() * 50, bh = (30 + R() ** 2 * 190) * (layer ? 0.7 : 1) * density; x.globalAlpha = layer ? 1 : 0.55; x.fillStyle = col;
    x.fillRect(i, 256 - bh, w, bh);
    const k = R(); if (k < 0.25) { x.beginPath(); x.arc(i + w / 2, 256 - bh, w / 2, Math.PI, 0); x.fill(); } else if (k < 0.5) { x.beginPath(); x.moveTo(i, 256 - bh); x.lineTo(i + w / 2, 256 - bh - w); x.lineTo(i + w, 256 - bh); x.fill(); }
    if (layer) { x.fillStyle = lc; for (let wy = 256 - bh + 6; wy < 250; wy += 9) for (let wx = i + 4; wx < i + w - 4; wx += 7) if (R() < 0.22) { x.globalAlpha = 0.4 + R() * 0.6; x.fillRect(wx, wy, 3, 4); } }
    i += w * (0.7 + R() * 0.6);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.x = 2;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 48, 1, true, a0, arc), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: t, map: t, roughness: 1, transparent: true, side: THREE.BackSide, depthWrite: false }));
  m.position.y = y + h / 2; m.userData.own = true; m.renderOrder = -5; return m;
}
function hills(r, color, h = 30, y = -10, seed = 1) {
  const g = new THREE.CylinderGeometry(r, r, 1, 96, 1, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, p.getY(i) > 0 ? h * (0.5 + 0.3 * Math.sin(a * 3 + seed) + 0.2 * Math.sin(a * 7 + seed * 2) + 0.08 * Math.sin(a * 17)) : -40); }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 1, side: THREE.BackSide })); m.position.y = y; m.userData.own = true; return m;
}
// Glowing window panes and the shafts they throw.
function pane(w, h, color, gain = 2, kind = 'grid') {
  const m = glazed(kind, { uC: { value: new THREE.Color(color).multiplyScalar(gain) }, uS: { value: new THREE.Vector2(w, h) } },
    'uniform vec3 uC; uniform vec2 uS; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }',
    `vec2 p=vU*uS; vec3 c=uC*(.65+.5*vU.y);
      ${kind === 'stained' ? `vec2 q=vec2(p.x+p.y,p.x-p.y)*1.6; vec2 i=floor(q),f=fract(q); float r=h(i); vec3 t=.55+.45*cos(6.283*(r+vec3(0.,.33,.67))); c*=mix(vec3(1.),t*1.4,.75)*(.6+.6*h(i+3.)); c*=smoothstep(.02,.08,min(min(f.x,f.y),min(1.-f.x,1.-f.y)));`
        : kind === 'arch' ? `vec2 f=fract(p/vec2(uS.x/3.,1.4)); c*=.25+.75*smoothstep(.0,.06,min(f.x,f.y));` : `vec2 f=fract(p/vec2(1.2,1.6)); c*=.3+.7*smoothstep(.0,.05,min(f.x,f.y));`}`);
  const me = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); me.userData.own = true; return me;
}
function shaft(S, from, to, w0, w1, color, a = 0.08, tall = 1.6) {
  { // marched through as a true volume in the post chain, or drawn as a cone on lighter settings
    const d = new THREE.Vector3().subVectors(to, from), len = d.length(); d.normalize();
    const u = new THREE.Vector3(0, 1, 0).cross(d); if (u.lengthSq() < 1e-4) u.set(1, 0, 0); u.normalize();
    const w = (w0 + w1) / 2;
    S.shafts.push({ o: from.clone(), d, u, len: len * 1.15, w, h: w * tall, c: new THREE.Color(color), k: a * 0.22, mid: from.clone().lerp(to, 0.5) });
  }
  S.cones.add(cone(from, to, w0, w1, color, a));
}
function cone(from, to, w0, w1, color, a = 0.08) {
  const d = new THREE.Vector3().subVectors(to, from), L = d.length();
  const g = new THREE.CylinderGeometry(w1, w0, L, 16, 1, true).translate(0, L / 2, 0);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(color).multiplyScalar(a) }, uTime: shared.uTime },
    vertexShader: 'varying float vY; varying float vF; varying vec3 vP; void main(){ vY=uv.y; vP=position; vec4 mv=modelViewMatrix*vec4(position,1.); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 uC; uniform float uTime; varying float vY; varying float vF; varying vec3 vP; void main(){ float a=pow(vF,2.5)*smoothstep(0.,.08,vY)*pow(1.-vY,1.2); a*=.8+.2*sin(vP.x*3.+vP.z*2.+uTime*.3); gl_FragColor=vec4(uC*a,1.); }' });
  const me = new THREE.Mesh(g, m); me.position.copy(from); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); me.userData.own = true; me.renderOrder = 3; return me;
}
function mural(seed, hues) { // an abstract painted ceiling or tapestry
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), R = rng(seed);
  const g = x.createRadialGradient(256, 256, 20, 256, 256, 360); g.addColorStop(0, hues[0]); g.addColorStop(1, hues[1]); x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) { x.fillStyle = hues[2 + (i % (hues.length - 2))]; x.globalAlpha = 0.08 + R() * 0.14; x.beginPath(); x.ellipse(R() * 512, R() * 512, 20 + R() * 90, 10 + R() * 40, R() * 3, 0, 7); x.fill(); }
  x.globalAlpha = 0.8; x.strokeStyle = '#c8a050';
  for (let i = 1; i < 6; i++) { x.lineWidth = i === 5 ? 10 : 2; x.beginPath(); x.arc(256, 256, i * 48, 0, 7); x.stroke(); }
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; x.lineWidth = 2; x.beginPath(); x.moveTo(256 + Math.cos(a) * 48, 256 + Math.sin(a) * 48); x.lineTo(256 + Math.cos(a) * 240, 256 + Math.sin(a) * 240); x.stroke(); }
  x.strokeRect(6, 6, 500, 500);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------------------------------------------------------------- builder context
class Site {
  constructor(R, q, seed = 1) { this.R = R; this.q = q; this.root = new THREE.Group(); this.A = new Arch(); this.sets = {}; this.lamps = []; this.emit = []; this.r = rng(seed); this.tick = []; this.shafts = []; this.cones = new THREE.Group(); this.cones.visible = !q.vol; this.root.add(this.cones); this.D = new Decals(); this.rooms = []; this.bowls = []; this.cr = rng(seed * 7 + 3); }
  put(k, x, y, z, ry = 0, s = 1, tint) { (this.sets[k] ||= []).push({ x, y, z, ry, s, tint }); }
  shaft(...a) { if (this.q.vol || this.q.detail) shaft(this, ...a); }
  face(x, z) { return Math.atan2(-x, -z); } // rotation that looks at the centre
  ring(k, n, r, y = 0, o = {}) { for (let i = 0; i < n; i++) { const a = (o.a0 || 0) + ((o.arc ?? Math.PI * 2) * (i + (o.arc ? 0.5 : 0))) / n; if (o.skip && o.skip(a, i)) continue; const x = Math.cos(a) * r, z = Math.sin(a) * r; this.put(k, x, y, z, this.face(x, z) + (o.ry || 0), o.s || 1, o.tint); } }
  lamp(x, y, z, color = 0xffc890, power = 40, range = 30, flicker = false) { this.lamps.push({ pos: new THREE.Vector3(x, y, z), color, power, range, flicker }); }
  add(o, x = 0, y = 0, z = 0, ry = 0) { o.position.set(x, y, z); o.rotation.y = ry; this.root.add(o); return o; }
  crowdTint() { return [0x6a2a2a, 0x2a4a6a, 0x5a5a2a, 0x3a5a4a, 0x6a4a6a, 0x8a7a60, 0x40404a, 0x7a4a2a][this.r.int(8)]; }
  // Straight bank of tiered seats centred at (x,z), facing the origin.
  bank(x, z, len, rows, { mat = 'walnut', seat = 0x7a2020, fill = 0.7, y = 0 } = {}) {
    const ry = this.face(x, z), A = this.A; A.push(x, y, z, ry);
    const cs = Math.cos(ry), sn = Math.sin(ry), W = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
    for (let j = 0; j < rows; j++) {
      const h = 0.5 + j * 0.55, lz = -j * 1.1;
      A.box(mat, 0, 0, lz, len, h, 1.1);
      const nb = Math.floor(len / 4);
      for (let i = 0; i < nb; i++) {
        const lx = (i - (nb - 1) / 2) * 4, [wx, wz] = W(lx, lz); this.put('bench', wx, y + h, wz, ry, 1, seat);
        for (let k = 0; k < 5; k++) if (this.r() < fill * this.q.crowd) { const [px, pz] = W(lx - 1.6 + k * 0.8 + (this.r() - 0.5) * 0.1, lz); this.put('spectator', px, y + h, pz, ry + (this.r() - 0.5) * 0.4, 0.92 + this.r() * 0.15, this.crowdTint()); }
      }
    }
    A.pop();
  }
  // Curved tiers around an arc.
  bowl(r0, rows, a0, a1, { mat = 'blocks', seat = 0x6a1a1a, fill = 0.6 } = {}) {
    const A = this.A, seg = Math.max(6, Math.round(((a1 - a0) * r0) / 3));
    for (let j = 0; j < rows; j++) {
      const r = r0 + j * 1.2, h = 0.6 + j * 0.6;
      A.shell(mat, [[r, j ? h - 0.6 : 0], [r, h], [r + 1.2, h]], { seg, a0, a1 });
      const n = Math.floor(((a1 - a0) * r) / 0.85);
      for (let i = 0; i < n; i++) {
        if (i % 12 === 0) continue;
        const a = a0 + ((a1 - a0) * (i + 0.5)) / n, x = Math.cos(a) * (r + 0.6), z = Math.sin(a) * (r + 0.6);
        if (this.r() < fill * this.q.crowd) this.put('spectator', x, h - 0.05, z, this.face(x, z) + (this.r() - 0.5) * 0.3, 0.92 + this.r() * 0.15, this.crowdTint());
      }
      A.shell(['velvet', seat], [[r + 0.75, h], [r + 0.75, h + 0.42], [r + 1.15, h + 0.42]], { seg, a0, a1 });
    }
    const b = { r: r0 + rows * 1.2, h: 0.6 + rows * 0.6, r0, a0, a1, mat, seg }; this.bowls.push(b); return b;
  }
  onlookers(n, r, a0 = 0, arc = Math.PI * 2) { for (let i = 0; i < n * this.q.crowd; i++) { const a = a0 + this.r() * arc, d = r + this.r() * 2.5, x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x) < 6 && z > 0 && z < this.R + 11) continue; this.put('stander', x, 0, z, this.face(x, z) + (this.r() - 0.5) * 0.6, 0.9 + this.r() * 0.15, this.crowdTint()); } }
  /** Is the floor at (x, z) clear of furniture and masonry? */
  clear(x, z, pad = 0.5) {
    for (const f of this.A.feet) {
      const dx = x - f.c[0], dz = z - f.c[2], c = Math.cos(f.ry), s = Math.sin(f.ry);
      if (Math.abs(dx * c - dz * s) < f.w / 2 + pad && Math.abs(dx * s + dz * c) < f.d / 2 + pad) return false;
    }
    for (const k in this.sets) {
      const md = info(k); if (!md || md.geo.boundingBox.min.y < -0.3) continue;
      const bb = md.geo.boundingBox, r = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2;
      for (const it of this.sets[k]) { if (it.y > 1.5) continue; const sc = Array.isArray(it.s) ? it.s[0] : it.s, rr = r * sc + pad; if ((it.x - x) ** 2 + (it.z - z) ** 2 < rr * rr) return false; }
    }
    return true;
  }
  async done(look, extra = {}) {
    look = { ...look, ...dress(this, this.id) };
    await this.A.build(this.root);
    const dec = this.D.build(); if (dec) this.root.add(dec);
    // contact shadows beneath everything standing on the floor
    const sh = [];
    for (const [k, list] of Object.entries(this.sets)) {
      const md = info(k); if (!md || /^(cinderbud|tree|cards|tuft|chandelier|horn|banner|arch|sconce|lantern|corbel|finial)$/.test(k)) continue;
      const bb = md.geo.boundingBox, w = (bb.max.x - bb.min.x) / 2, d = (bb.max.z - bb.min.z) / 2;
      for (const it of list) { const sc = Array.isArray(it.s) ? it.s[0] : it.s; sh.push({ x: it.x, y: it.y, z: it.z, rx: w * sc * 1.5 + 0.15, rz: d * sc * 1.5 + 0.15, ry: it.ry, a: k === 'spectator' ? 0.6 : 1 }); }
    }
    for (const f of this.A.feet) if (f.w < 30 && f.d < 30 && Math.min(f.w, f.d) > 0.3) sh.push({ x: f.c[0], y: f.c[1], z: f.c[2], rx: f.w / 2 + 0.7, rz: f.d / 2 + 0.7, ry: f.ry, a: 0.8 });
    if (sh.length) this.root.add(blobs(sh, this.q.ao > 1 ? 0.4 : 0.55));
    for (const [k, list] of Object.entries(this.sets)) {
      if (!has(k)) continue;
      const big = ['column', 'pillar', 'stool', 'lectern', 'table', 'throne', 'brazier', 'planter', 'console', 'statue', 'standard', 'rack', 'barrel', 'chest', 'broken', 'crate', 'kiosk', 'pod'].includes(k);
      this.root.add(instances(k, list, { shadow: big && this.q.shadow > 0, sway: k === 'tree' ? 0.004 : k === 'cinderbud' ? (extra.wind ? 0.004 : 0.0008) : 0 }));
    }
    return { root: this.root, look, lamps: this.lamps, shafts: this.shafts, cones: this.cones, emit: this.emit, tick: this.tick, roam: this.R + 5, ceil: 14, inside: null, ...extra };
  }
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// The free air of a hall, so that the eye stays inside its walls and under its roof.
const profile = (pts, r) => { for (let i = 1; i < pts.length; i++) if (r <= pts[i][0]) { const [r0, y0] = pts[i - 1], [r1, y1] = pts[i]; return y0 + ((y1 - y0) * (r - r0)) / Math.max(1e-6, r1 - r0); } return -1; };
const round = (R, roof) => (x, y, z) => { const r = Math.hypot(x, z); return r <= R && y <= roof(r); };
const rect = (W, D, H) => (x, y, z) => Math.abs(x) <= W && Math.abs(z) <= D && y <= H;
const dome = (R, y0, h, pad = 1.2) => round(R - pad, r => y0 + h * Math.sqrt(Math.max(0, 1 - ((r + pad) / R) ** 2)) - pad);

// Four walls of a rectangular hall. holes(side, width) -> openings; side 0 north (-z), 1 east, 2 south, 3 west.
function room(S, W, D, H, mat, holes = () => [], glass) {
  const sides = [[0, -D, 0, W * 2], [W, 0, -Math.PI / 2, D * 2], [0, D, Math.PI, W * 2], [-W, 0, Math.PI / 2, D * 2]];
  sides.forEach(([x, z, ry, w], i) => {
    const hs = holes(i, w); S.A.push(x, 0, z, ry); S.A.wall(mat, w, H, hs, 0.8); S.A.pop(); S.rooms.push({ i, x, z, ry, w, H, holes: hs, mat });
    if (glass) for (const [c, y, hw, hh] of hs) {
      const g = glass(i, hw, hh); if (!g) continue;
      const cs = Math.cos(ry), sn = Math.sin(ry), lz = -0.7;
      S.add(g, x + c * cs + lz * sn, y + hh / 2, z - c * sn + lz * cs, ry);
    }
  });
  return sides;
}
const bays = (w, step, y, hw, hh, margin = 4) => { const n = Math.max(1, Math.floor((w - margin * 2) / step)); return Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * step, y, hw, hh]); };

// ---------------------------------------------------------------- the venues
const BUILD = {
  async ship(S) {
    const R = S.R + 11, H = Math.max(16, R * 0.75), A = S.A;
    A.disc(['metal', 0xc0c8d4, { m: 0.45 }], R, 0, 64);
    A.disc(['metal', 0x4a5058], S.R + 3.2, 0.01, 64, false, S.R + 2.6);
    const prof = [[R, 0], [R, 3]]; for (let i = 1; i <= 10; i++) { const t = (i / 10) * Math.PI / 2; prof.push([Math.max(0.01, R * Math.cos(t)), 3 + (H - 3) * Math.sin(t)]); }
    A.shell(['metal', 0xd0d8e4, { m: 0.35 }], prof, { seg: 48 });
    // ribs and light strips
    const stripM = lamp(new THREE.Color(0.75, 0.88, 1), 3);
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * Math.PI * 2, pts = prof.slice(0, -1).map(([r, y]) => V3(Math.cos(a) * (r - 0.25), y - 0.1, Math.sin(a) * (r - 0.25)));
      S.root.add(await dressed(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.28, S.q.detail ? 10 : 6), 'metal', 0x8a9098, 12, 1));
      if (i % 2 === 0) { const b = a + Math.PI / 16, p2 = prof.slice(2, 8).map(([r, y]) => V3(Math.cos(b) * (r - 0.3), y - 0.2, Math.sin(b) * (r - 0.3))); const st = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p2), 16, 0.09, 4), stripM); st.userData.own = true; S.root.add(st); }
    }
    const halo = new THREE.Mesh(new THREE.TorusGeometry(R * 0.45, 0.18, 8, 64).rotateX(Math.PI / 2), stripM); halo.position.y = H - (H - 3) * 0.14; halo.userData.own = true; S.root.add(halo);
    const band = new THREE.Mesh(new THREE.TorusGeometry(R - 0.1, 0.06, 4, 96).rotateX(Math.PI / 2), lamp(new THREE.Color(0.3, 0.7, 1), 2.5)); band.position.y = 2.9; band.userData.own = true; S.root.add(band);
    // a long port onto hyperspace
    const port = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.35, R - 0.35, 1.8, 48, 1, true, Math.PI * 0.75, Math.PI * 0.5), glazed('port', { uTime: shared.uTime }, 'uniform float uTime; float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}',
      'vec2 p=vec2(vU.x*60.,vU.y*24.); float row=floor(p.y); float x=p.x*.15+uTime*(.5+h(vec2(row,1.))*2.); float s=step(.93,h(vec2(floor(x),row)))*smoothstep(0.,1.,fract(x)); vec3 c=vec3(.02,.03,.08)+vec3(.3,.5,1.)*s*2.+vec3(.25,.1,.4)*(.5+.5*sin(vU.x*9.+uTime*.2))*.4; c*=step(.03,fract(vU.x*8.));', THREE.BackSide));
    port.position.y = 1.7; port.userData.own = true; S.root.add(port);
    for (let i = 0; i < 7; i++) { const a = 0.4 + i * 0.33 + (i > 3 ? 1.2 : 0), x = Math.cos(a) * (R - 2), z = Math.sin(a) * (R - 2); S.put('crate', x, 0, z, S.face(x, z) + S.r() * 0.4); if (i % 3 === 0) S.put('crate', x, 1, z, S.face(x, z), 0.8); }
    S.put('table', S.R + 4.5, 0, 3); S.put('chair', S.R + 5.6, 0, 3, -Math.PI / 2, 1, 0x3a4a6a);
    for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.78; S.lamp(Math.cos(a) * S.R * 0.8, 8, Math.sin(a) * S.R * 0.8, 0xcfe0ff, 60, 40); }
    S.emit.push({ kind: 'mote', p: V3(0, 0.5, 0), r: S.R, h: 8, rate: 6, color: 0x9fc8ff });
    return S.done({ env: 'studio', envTint: 0xc8d8ff, amb: 1.5, sun: 0xe8f0ff, power: 2.6, dir: [0.3, 1, 0.25], sky: 0x90a8d0, ground: 0x505a68, hemi: 1.1, fog: 0x141a26, dens: 0.008, fogStart: 15, exp: 1.1 }, { ceil: H * 0.72, inside: dome(R, 3, H - 3) });
  },

  async palace(S) {
    const W = S.R + 14, D = S.R + 18, H = 16, A = S.A;
    A.floor(['tiles', 0xe8e0d0], -W, -D, W, D);
    A.floor(['carpet', 0x8a1a24], -3, S.R + 2, 3, D, 0.015); A.floor(['carpet', 0x8a1a24], -3, -D, 3, -S.R - 2, 0.015);
    room(S, W, D, H, ['marble', 0xd8ccb8], (i, w) => (i % 2 ? bays(w, 8, 4, 3.4, 9) : []), (i, w, h) => pane(w, h, 0xffd9a0, 1.6, 'stained'));
    A.ceil(['panel', 0x806040], -W, -D, W, D, H);
    const ceil = new THREE.Mesh(new THREE.CircleGeometry(Math.min(W, D) * 0.8, 48).rotateX(Math.PI / 2), await painted(mural(4, ['#e8c890', '#3a4a78', '#f0e0c0', '#a04030', '#406090']), 'plaster', { emissive: 0xffffff, emissiveIntensity: 0.25 }));
    ceil.material.emissiveMap = ceil.material.map; ceil.position.y = H - 0.05; ceil.userData.own = true; S.root.add(ceil);
    for (let z = -D + 6; z <= D - 6; z += 8) for (const sx of [-1, 1]) {
      S.put('column', sx * (W - 5), 0, z, 0, [1.2, H / 9, 1.2]);
      S.put('banner', sx * (W - 5.9), 12, z + 4, -sx * Math.PI / 2, 1.3, (z / 8) & 1 ? 0x8a1a24 : 0x1f3a6a);
    }
    for (let i = -1; i <= 1; i++) { S.put('chandelier', i * W * 0.5, H - 5.5, i ? 0 : -S.R * 0.2, 0, 1.6); S.lamp(i * W * 0.5, H - 8, 0, 0xffc888, 120, 50); }
    S.put('throne', 0, 0, -D + 5, 0, 1.4, 0x7a1020);
    for (const sx of [-1, 1]) { S.put('candles', sx * 11, 0, -D + 4, 0, 1.5); S.put('candles', sx * (W - 9), 0, D - 6, Math.PI + sx * 0.6, 1.3); S.lamp(sx * 11, 4, -D + 7, 0xffb060, 60, 25, true); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.39; S.put('planter', Math.cos(a) * (S.R + 8), 0, Math.sin(a) * (S.R + 8), a, 1.3); }
    // dado and cornice
    for (const sx of [-1, 1]) { A.box(['marble', 0x6a5a50], sx * (W - 0.2), 0, 0, 0.4, 1.4, D * 2); A.box(['walnut'], sx * (W - 0.4), H - 1, 0, 0.8, 1, D * 2, 'B'); }
    for (const sz of [-1, 1]) { A.box(['marble', 0x6a5a50], 0, 0, sz * (D - 0.2), W * 2, 1.4, 0.4); A.box(['walnut'], 0, H - 1, sz * (D - 0.4), W * 2, 1, 0.8, 'B'); }
    for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.PlaneGeometry(7, 9), await painted(mural(10 + i, ['#7a3020', '#1a2038', '#e0b060', '#305080', '#e8e0d0']), 'linen')); t.userData.own = true; S.add(t, (i < 2 ? -1 : 1) * (W * 0.62), 8.5, i % 2 ? D - 0.1 : -D + 0.1, i % 2 ? Math.PI : 0); }
    S.onlookers(40, S.R + 9);
    return S.done({ env: 'hall', amb: 0.9, sun: 0xffe2b8, power: 2.4, dir: [-0.5, 1, 0.3], sky: 0xffe0c0, ground: 0x40302a, hemi: 0.5, fog: 0x2a1c14, dens: 0.008, fogStart: 20, exp: 1.05, bloom: 0.1 }, { ceil: H - 3, inside: rect(W - 6.5, D - 1.5, H - 1.5) });
  },

  async hall(S) {
    const W = S.R + 11, D = S.R + 13, H = 13, A = S.A;
    A.floor('planks', -W, -D, W, D);
    room(S, W, D, H, 'plaster', (i, w) => bays(w, 7, 6.5, 3, 4.5), (i, w, h) => pane(w, h, i === 3 ? 0xfff0d8 : 0xcfe0ff, i === 3 ? 3 : 1.6));
    A.ceil(['plaster', 0xc8c8c8], -W, -D, W, D, H);
    for (let z = -D + 3.5; z < D; z += 7) { A.box('walnut', 0, H - 0.8, z, W * 2, 0.8, 0.5, 'B'); for (const sx of [-1, 1]) A.box(['plaster', 0xd0ccc4], sx * (W - 0.3), 0, z, 0.6, H, 0.9); }
    for (const sx of [-1, 1]) A.box('panel', sx * (W - 0.1), 0, 0, 0.2, 2.4, D * 2);
    for (const sz of [-1, 1]) A.box('panel', 0, 0, sz * (D - 0.1), W * 2, 2.4, 0.2);
    for (const [c] of bays(D * 2, 7, 6.5, 3, 4.5)) if (S.q.detail || Math.round(c) % 2) shaft(S, V3(-W + 0.5, 8.7, -c), V3(-W + 16, 0, -c + 3), 1.6, 3.2, 0xffe8c8, 0.10);
    S.bank(W - 5.5, 0, 16, 4, { fill: 0.55, seat: 0x4a5a6a }); S.bank(-W + 5.5, 0, 16, 4, { fill: 0.55, seat: 0x4a5a6a });
    for (let i = 0; i < 6; i++) { const x = (i % 2 ? 1 : -1) * W * 0.45, z = (Math.floor(i / 2) - 1) * D * 0.55; S.put('chandelier', x, H - 4, z, 0, 0.8); }
    S.lamp(-8, 9, 0, 0xfff0e0, 60, 40); S.lamp(8, 9, 0, 0xfff0e0, 60, 40);
    for (const sx of [-1, 1]) { S.put('table', sx * 9, 0, -D + 4); S.put('chair', sx * 9 - 1.1, 0, -D + 4, Math.PI / 2, 1, 0x4a5a6a); S.put('chair', sx * 9 + 1.1, 0, -D + 4, -Math.PI / 2, 1, 0x4a5a6a); S.put('banner', sx * 5, 11, -D + 0.3, 0, 1.2, 0x2a4a7a); }
    S.put('console', 0, 0, -D + 1.5, 0, 1.6);
    S.onlookers(18, S.R + 6.5, 0.9, 1.3);
    S.emit.push({ kind: 'mote', p: V3(-6, 0.5, 0), r: S.R, h: 8, rate: 10 });
    return S.done({ env: 'church', envTint: 0xfff4e8, amb: 0.9, sun: 0xfff0dc, power: 2.8, dir: [-0.8, 0.75, 0.2], sky: 0xd0d8e8, ground: 0x504030, hemi: 0.6, fog: 0x8a8478, dens: 0.006, fogStart: 20, fogMax: 0.5, exp: 1.0 }, { ceil: H - 1.5, inside: rect(W - 1.5, D - 1.5, H - 1.5) });
  },

  async marquee(S) {
    const R = S.R + 14, H = 20, A = S.A;
    S.root.add(skyDome({ top: 0x3a6ab0, hor: 0xd8e0e0, low: 0x4a5a3a, sun: 0xfff0d0, sunDir: [0.5, 0.6, 0.4], cloud: 0.5, gain: 1.3 }));
    S.root.add(skyline(260, { color: 0x8090a8, lit: 0xc0c8d0, h: 70, y: -4 }));
    A.disc('grass', 300, -0.05, 32); A.disc(['planks', 0xd8c0a0], R + 1, 0, 48);
    // striped canopy on poles, open at the sides
    const n = 16, can = [['linen', 0xf0e6d0, { side: THREE.DoubleSide, e: 0xffe8c0, ei: 0.35 }], ['linen', 0xc8a070, { side: THREE.DoubleSide, e: 0xffc890, ei: 0.2 }]];
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      A.shell(can[i % 2], [[R + 1, 6], [R * 0.8, 9], [R * 0.5, 13], [R * 0.2, 17.5], [0.3, H]], { seg: 4, a0, a1 });
      A.shell(['linen', i % 2 ? 0x8a2a2a : 0xf0e6d0, { side: THREE.DoubleSide }], [[R + 1, 5.2], [R + 1, 6]], { seg: 4, a0, a1 });
      const x = Math.cos(a0) * R, z = Math.sin(a0) * R; A.box(['planks', 0xffffff], x, 0, z, 0.35, 6.2, 0.35);
      S.put('banner', x * 0.985, 5.6, z * 0.985, S.face(x, z), 0.6, i % 2 ? 0xd8b040 : 0x2a5a8a);
    }
    for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785, x = Math.cos(a) * (S.R + 4), z = Math.sin(a) * (S.R + 4); A.box(['planks', 0xffffff], x, 0, z, 0.5, 13.5, 0.5); S.put('lamp', x * 1.04, 0, z * 1.04); }
    S.bank(0, -S.R - 7, 20, 5, { mat: 'planks', seat: 0x8a2a2a, fill: 0.85 });
    S.bank(S.R + 7, 0, 16, 4, { mat: 'planks', seat: 0x2a5a8a, fill: 0.85 }); S.bank(-S.R - 7, 0, 16, 4, { mat: 'planks', seat: 0x2a5a8a, fill: 0.85 });
    S.onlookers(50, S.R + 6.5, 0.7, 1.75);
    for (let i = 0; i < 46 * Math.max(0.5, S.q.crowd); i++) { const a = S.r() * 6.283, d = R + 12 + S.r() * 90; S.put('tree', Math.cos(a) * d, 0, Math.sin(a) * d, S.r() * 6, 1 + S.r() * 0.9); }
    S.put('chandelier', 0, H - 6, 0, 0, 1.5);
    return S.done({ env: 'day', amb: 1.0, sun: 0xfff0d8, power: 3.0, dir: [0.5, 0.8, 0.4], sky: 0xc0d0ff, ground: 0x4a4030, hemi: 0.6, fog: 0xc8d0d8, dens: 0.004, fogStart: 40, fogMax: 0.7, fogSky: 0, exp: 0.95 }, { ceil: 11, inside: round(R - 1.5, r => profile([[0, H], [R * 0.2, 17.5], [R * 0.5, 13], [R * 0.8, 9], [R + 1, 6]], r) - 1.2) });
  },

  async complex(S) {
    const R = S.R + 8, A = S.A;
    A.disc(['concrete', 0x55585e, { r: 0.6 }], R + 30, 0, 64);
    const b = S.bowl(R, 9, 0, Math.PI * 2, { mat: ['concrete', 0x707480], seat: 0x2a3a6a, fill: 0.75 });
    const H = 22;
    A.shell(['panel', 0x6a6a78], [[b.r, b.h - 0.6], [b.r, H]], { seg: 48 });
    A.shell(['metal', 0x40444c], [[b.r, H], [b.r * 0.6, H + 4], [0.01, H + 6]], { seg: 48 });
    const neon = [0x40c0ff, 0xff4080, 0xffb040];
    neon.forEach((c, i) => { const t = new THREE.Mesh(new THREE.TorusGeometry(i === 2 ? S.R * 0.9 : b.r - 0.3, 0.12, 6, 96).rotateX(Math.PI / 2), lamp(c, 3)); t.position.y = i === 2 ? 15 : b.h + 2 + i * 9; t.userData.own = true; S.root.add(t); });
    // great diagram screens
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283 + 0.5, c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
      x.fillStyle = '#081018'; x.fillRect(0, 0, 512, 256);
      for (let k = 0; k < 260; k++) { const q = S.r.int(24), r = S.r.int(12), px = 20 + q * 20 + (r % 2) * 10, py = 16 + r * 19; if (Math.hypot(px - 256, (py - 128) * 1.8) > 230) continue; x.fillStyle = `hsl(${(Math.floor(q / 6) * 70 + i * 50 + (r > 6 ? 30 : 0)) % 360},70%,${35 + S.r() * 25}%)`; x.beginPath(); x.arc(px, py, 9, 0, 7); x.fill(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(14, 7), new THREE.MeshStandardMaterial({ color: 0x080808, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.6, roughness: 0.15 })); sc.userData.own = true;
      const px = Math.cos(a) * (b.r - 0.6), pz = Math.sin(a) * (b.r - 0.6); S.add(sc, px, b.h + 6.5, pz, S.face(px, pz));
      if (S.q.detail) shaft(S, V3(Math.cos(a) * S.R * 0.9, 15, Math.sin(a) * S.R * 0.9), V3(Math.cos(a + 1) * 4, 0, Math.sin(a + 1) * 4), 0.4, 4, neon[i % 3], 0.07);
    }
    S.lamp(10, 10, 6, 0x80c0ff, 80, 45); S.lamp(-10, 10, -6, 0xff80b0, 80, 45);
    return S.done({ env: 'studio', envTint: 0xb0b8ff, amb: 0.6, sun: 0xf0f0ff, power: 2.8, dir: [0.2, 1, -0.3], sky: 0x6070c0, ground: 0x201828, hemi: 0.5, fog: 0x0a0c18, dens: 0.012, fogStart: 20, exp: 1.1, bloom: 0.11 }, { ceil: 14, inside: round(b.r - 2, () => H - 1.5) });
  },

  async conference(S) {
    const W = S.R + 12, D = S.R + 12, H = 14, A = S.A;
    A.floor(['carpet', 0x5a6270], -W, -D, W, D);
    S.root.add(skyDome({ top: 0x1a2440, hor: 0xc87a50, low: 0x201818, sun: 0xff9050, sunDir: [-0.3, 0.08, -1], cloud: 0.6, stars: 0.5 }));
    S.root.add(skyline(220, { color: 0x1c2030, lit: 0xffc070, h: 80, y: -20, seed: 8 }));
    room(S, W, D, H, ['concrete', 0xb0aca8], (i, w) => (i === 0 ? bays(w, 6, 1.5, 5.2, 10, 2) : i === 2 ? [] : bays(w, 9, 7, 5, 4)), (i, w, h) => (i === 0 ? null : pane(w, h, 0xffc8a0, 1.2)));
    A.ceil(['panel', 0x9a8a80], -W, -D, W, D, H);
    const stripM = lamp(new THREE.Color(1, 0.92, 0.8), 2.5);
    for (let x = -W + 6; x < W - 3; x += 6) { A.box(['concrete', 0x888480], x, H - 1.2, 0, 0.6, 1.2, D * 2, 'B'); const s = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.05, D * 1.6), stripM); s.position.set(x + 3, H - 0.05, 0); s.userData.own = true; S.root.add(s); }
    // public galleries
    for (const sx of [-1, 1]) {
      A.box(['concrete', 0x8a8680], sx * (W - 3), 4, 0, 6, 0.5, D * 2, 'B');
      for (let z = -D + 2; z < D; z += 4) { S.put('rail', sx * (W - 6), 4.5, z, Math.PI / 2); for (let k = 0; k < 4; k++) if (S.r() < 0.7 * S.q.crowd) S.put('stander', sx * (W - 5.2 + S.r() * 2 - 1) , 4.5, z - 1.5 + k, -sx * Math.PI / 2, 1, S.crowdTint()); }
      for (let z = -D + 6; z < D; z += 12) A.box(['concrete', 0x9a9690], sx * (W - 5.6), 0, z, 0.7, 4, 0.7);
    }
    S.bank(0, D - 6, 24, 4, { mat: ['walnut'], seat: 0x3a4a5a, fill: 0.8 });
    S.put('console', -W + 9, 0, -D + 5, 0.6, 1.5);
    for (const sx of [-1, 1]) S.put('planter', sx * (S.R * 0.7), 0, -D + 2.5, 0, 1.4);
    // a shuttle climbing out
    const ship = new THREE.Group(), body = await dressed(new THREE.ConeGeometry(3, 22, 10), 'metal', 0xffffff, 3, 4);
    const fl = new THREE.Mesh(new THREE.SphereGeometry(2.5, 8, 8), lamp(new THREE.Color(1, 0.5, 0.2), 6)); fl.position.y = -12; fl.scale.y = 3; ship.add(body, fl); body.userData.own = fl.userData.own = true; S.root.add(ship);
    S.tick.push(t => { const u = (t * 0.02) % 1; ship.position.set(60 - u * 40, -20 + u * 220, -180); });
    S.lamp(0, 10, 8, 0xffe8d0, 70, 40); S.lamp(0, 8, -S.R, 0xffa070, 60, 40);
    return S.done({ env: 'dusk', amb: 0.8, sun: 0xffd8b8, power: 2.5, dir: [-0.3, 0.8, -0.6], sky: 0x8090c0, ground: 0x302828, hemi: 0.6, fog: 0x1a1820, dens: 0.006, fogStart: 25, fogMax: 0.6, fogSky: 0, exp: 1.1 }, { ceil: H * 0.72, inside: rect(W - 6.8, D - 1.5, H - 2) });
  },

  async castle(S) {
    const W = S.R + 11, D = S.R + 14, H = 15, A = S.A;
    A.floor('flag', -W, -D, W, D);
    room(S, W, D, H, 'castle', (i, w) => (i % 2 ? bays(w, 8, 5, 2.2, 7) : [[0, 6, 5, 7]]), (i, w, h) => pane(w, h, i === 0 ? 0xffc070 : 0xffd890, 2.2, i % 2 ? 'arch' : 'stained'));
    // timber roof
    A.quad('walnut', [W, H, D], [W, H, -D], [0, H + 7, -D], [0, H + 7, D]);
    A.quad('walnut', [-W, H, -D], [-W, H, D], [0, H + 7, D], [0, H + 7, -D]);
    for (const sz of [-1, 1]) { A.push(0, 0, sz * D, sz > 0 ? Math.PI : 0); A.quad('castle', [-W, H, 0], [W, H, 0], [0.01, H + 7, 0], [-0.01, H + 7, 0]); A.pop(); }
    for (let z = -D + 4; z < D; z += 8) {
      for (const sx of [-1, 1]) { S.put('pillar', sx * (W - 4), 0, z, 0, [1, 1.05, 1]); if (z + 8 < D) S.put('arch', sx * (W - 4), 10, z + 4, Math.PI / 2, [1, 0.9, 1]); S.put('sconce', sx * (W - 5.1), 4, z, -sx * Math.PI / 2, 1.6); }
      A.box('walnut', 0, H - 0.3, z, W * 2, 0.6, 0.6, 'B');
    }
    for (const [c] of bays(D * 2, 8, 5, 2.2, 7)) if (S.q.detail) shaft(S, V3(W - 0.5, 8.5, c), V3(W - 18, 0, c - 2), 1.2, 3, 0xffc880, 0.09);
    for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785, x = Math.cos(a) * (S.R + 5), z = Math.sin(a) * (S.R + 5); S.put('brazier', x, 0, z, 0, 1.2); S.emit.push({ kind: 'fire', p: V3(x, 1.6, z), r: 0.35, rate: 16 }); S.lamp(x, 3, z, 0xff9040, 50, 26, true); }
    for (let i = -2; i <= 2; i++) if (i) S.put('banner', i * 7, 13, -D + 0.4, 0, 1.5, i % 2 ? 0x7a1a1a : 0x1a1a20);
    S.bank(-S.R * 0.55, -D + 3.5, 8, 3, { mat: 'blocks', fill: 0.5 }); S.bank(S.R * 0.55, -D + 3.5, 8, 3, { mat: 'blocks', fill: 0.5 });
    S.bank(0, D - 5, 20, 3, { mat: 'blocks', fill: 0.5 });
    S.put('chandelier', 0, H - 3, -6, 0, 1.4); S.put('chandelier', 0, H - 3, 8, 0, 1.4);
    S.emit.push({ kind: 'mote', p: V3(4, 0.5, 0), r: S.R, h: 9, rate: 10 });
    return S.done({ env: 'church', envTint: 0xffd8b0, amb: 1.0, sun: 0xffd8a8, power: 3.0, dir: [0.7, 0.8, -0.15], sky: 0xb0a090, ground: 0x403428, hemi: 0.9, fog: 0x1c1612, dens: 0.01, fogStart: 15, exp: 1.3, bloom: 0.1 }, { ceil: H - 1, inside: rect(W - 5.8, D - 1.5, H - 1.2) });
  },

  prow: S => prow(S, 0), inferno: S => prow(S, 1), ashes: S => prow(S, 2),

  async tower(S) {
    const A = S.A, R = 9;
    S.root.add(skyDome({ top: 0x05070f, hor: 0x2a1a20, low: 0x0a0808, fire: 0.4, stars: 0.8, cloud: 0.5, gain: 1.2 }));
    A.disc('flag', R + 0.5, 0, 40);
    A.shell('castle', [[R + 0.5, -40], [R + 0.5, 0]], { seg: 40, out: true });
    A.shell('blocks', [[R, 0], [R, 1.1], [R + 0.6, 1.1]], { seg: 40 });
    for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283; A.push(Math.cos(a) * (R + 0.3), 1.1, Math.sin(a) * (R + 0.3), -a); A.box('blocks', 0, 0, 0, 0.6, 0.9, 1.5); A.pop(); }
    A.push(5, 0, 6); A.shell('castle', [[3, 0], [3, 9], [3.6, 10], [3.6, 11]], { seg: S.q.detail ? 40 : 20, out: true }); A.pop();
    A.box(['walnut'], 0, 0, -5.5, 3, 0.5, 0.7);
    await forest(S, 70, 340, -52, 160);
    S.put('brazier', -5, 0, 3); S.emit.push({ kind: 'fire', p: V3(-5, 1.35, 3), r: 0.3, rate: 14 }); S.lamp(-5, 2.6, 3, 0xff9040, 30, 20, true);
    S.lamp(-2, 6, 4, 0x8098ff, 25, 25);
    return S.done({ env: 'dusk', envTint: 0x8090c0, amb: 0.5, sun: 0xff8050, power: 1.3, dir: [0.3, 0.5, -1], sky: 0x6070b0, ground: 0x302020, hemi: 1.1, fog: 0x1a1014, dens: 0.004, fogStart: 30, fogMax: 0.7, fogSky: 0, exp: 1.3 }, { ceil: 30, roam: 8, noBoard: true, stage: V3(0, 0, -3) });
  },
};

async function forest(S, r0, r1, y, n, burnt) {
  const cnt = Math.round(n * Math.max(0.4, Math.min(1, S.q.crowd)));
  for (let i = 0; i < cnt; i++) { const a = S.r() * 6.283, d = r0 + (r1 - r0) * Math.sqrt(S.r()); S.put('cinderbud', Math.cos(a) * d, y - S.r() * 6, Math.sin(a) * d, S.r() * 6, 0.9 + S.r() * 0.5); }
  const g = await dressed(new THREE.CircleGeometry(600, 32).rotateX(-Math.PI / 2), burnt ? 'ash' : 'grass', burnt ? 0x808080 : 0xffc860, 40, 40); g.position.y = y + (burnt ? 0 : 22); S.root.add(g);
}

// The prow-hall: a ribbed bowl of grey stone whose tall windows face the fire (north, -z).
async function prow(S, mode) {
  const A = S.A, r0 = S.R + 7, H = 24;
  const N0 = -Math.PI / 2, open = 0.95; // half-angle of the window front
  const stone = mode === 2 ? ['castle', 0x4a4644] : ['castle', 0xb8b8bc], blocks = mode === 2 ? ['blocks', 0x403c3a] : ['blocks', 0xa8a8ac];
  if (mode === 0) S.root.add(skyDome({ top: 0x4a6a98, hor: 0xf0d0a0, low: 0x806030, sun: 0xffd8a0, sunDir: [-0.4, 0.35, -1], cloud: 0.45, gain: 1.4 }));
  else if (mode === 1) S.root.add(skyDome({ top: 0x0c0605, hor: 0x4a1606, low: 0x300c04, fire: 1, cloud: 0.9, gain: 1.0 }));
  else S.root.add(skyDome({ top: 0x55585c, hor: 0x9a948c, low: 0x302c2a, sun: 0x806040, sunDir: [0.3, 0.5, -1], cloud: 1, gain: 1 }));
  if (mode < 2) await forest(S, r0 + 40, 380, -33, 190); else await forest(S, 0, 1, -30, 0, true);
  S.root.add(hills(420, mode === 0 ? 0x8a8070 : mode === 1 ? 0x200a04 : 0x4a4644, 50, -30));
  A.disc(mode === 2 ? ['ash'] : ['flag', 0xb0aca8], r0 + 16, 0, 64);
  const b = S.bowl(r0, 10, N0 + open, N0 - open + Math.PI * 2, { mat: blocks, seat: mode === 2 ? 0x151515 : 0x5a1418, fill: mode === 2 ? 0 : mode === 1 ? 0.8 : 0.6 });
  const RW = b.r, seg = 40, inside = mode < 2 ? dome(RW, H, RW * 0.45, 2.5) : round(RW - 2.5, () => 60);
  // outer wall; the northern bays are open windows between piers
  const inWin = i => { const a = ((i + 0.5) / seg) * Math.PI * 2 - Math.PI * 2; const d = Math.atan2(Math.sin(a - N0), Math.cos(a - N0)); return Math.abs(d) < open; };
  A.shell(stone, [[RW, 0], [RW, 1.5], [RW, b.h], [RW, H - 3], [RW, H]], { seg, skip: (i, j) => (inWin(i) && (j === 1 || j === 2)) || (mode === 2 && j >= 2 && (i * 7) % 5 < 2) });
  for (let i = 0; i <= seg; i++) {
    if (!(inWin(i % seg) || inWin((i + seg - 1) % seg))) continue;
    const a = (i / seg) * Math.PI * 2, x = Math.cos(a) * RW, z = Math.sin(a) * RW;
    A.push(x, 0, z, -a); A.box(blocks, 0, 0, 0, 2.2, H, 1.1); A.pop();
    if (inWin(i % seg) && mode < 2) { const am = a + Math.PI / seg, w = (2 * Math.PI * RW) / seg; for (const y of [12]) { A.push(Math.cos(am) * RW, y, Math.sin(am) * RW, -am); A.box(['metal', 0x303030], 0, 0, 0, 0.25, 0.25, w, 'B'); A.pop(); } }
  }
  // end walls of the seating
  for (const a of [N0 + open, N0 - open]) { A.push(Math.cos(a) * (r0 + 6), 0, Math.sin(a) * (r0 + 6), -a); A.box(blocks, 0, 0, 0, 12.4, 3.5, 0.8); A.pop(); }
  // gallery and dome ribs
  if (mode < 2) {
    const prof = [[RW, H]]; for (let i = 1; i <= 8; i++) { const t = (i / 8) * 1.35; prof.push([RW * Math.cos(t), H + RW * 0.45 * Math.sin(t)]); }
    A.shell(['blocks', 0x8a8a90], [...prof, [0.01, prof[8][1] + 0.5]], { seg });
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; const pts = [V3(Math.cos(a) * (RW - 0.4), inWin((i * 2) % seg) ? H - 3 : b.h, Math.sin(a) * (RW - 0.4)), ...prof.map(([r, y]) => V3(Math.cos(a) * (r - 0.5), y - 0.4, Math.sin(a) * (r - 0.5)))]; S.root.add(await dressed(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.55, S.q.detail ? 12 : 6), 'blocks', 0xb0b0b8, 14, 1)); }
    const top = prof[8][1];
    for (let i = 1; i < 5; i++) { const a = (i / 5) * 6.283, d = S.R * 0.55; S.put('horn', Math.cos(a) * d, 17, Math.sin(a) * d, a, 1.3); A.box(['metal', 0x202020], Math.cos(a) * d, 24, Math.sin(a) * d, 0.15, top - 22, 0.15); }
    S.put('horn', 0, 19, 0, 0, 1.8); A.box(['metal', 0x202020], 0, 29, 0, 0.2, Math.max(1, top - 28), 0.2);
    // observation galleries
    for (let i = 0; i < 6; i++) { const a = N0 + open + 0.4 + (i / 5) * (Math.PI * 2 - 2 * open - 0.8), x = Math.cos(a) * (RW - 2), z = Math.sin(a) * (RW - 2); A.push(x, 13, z, S.face(x, z)); A.box(blocks, 0, 0, 0, 8, 0.6, 4, 'B'); A.box(['walnut'], 0, 0.6, 1.9, 8, 1, 0.2); A.pop(); S.put('banner', Math.cos(a) * (RW - 4.2), 12.8, Math.sin(a) * (RW - 4.2), S.face(x, z), 1, i % 2 ? 0x6a1418 : 0x18181c); }
  } else {
    for (let i = 0; i < 26; i++) { const a = S.r() * 6.283, d = S.R * (0.9 + S.r() * 0.9); S.put('rubble', Math.cos(a) * d, 0, Math.sin(a) * d, S.r() * 6, 0.8 + S.r() * 1.8); }
    const fallen = mesh('horn'); fallen.position.set(3, 1.5, -2); fallen.rotation.set(1.2, 0.4, 0.3); fallen.scale.setScalar(1.8); S.root.add(fallen);
  }
  for (let i = 0; i < 6; i++) { const a = N0 + open + 0.3 + (i / 5) * (Math.PI * 2 - 2 * open - 0.6), x = Math.cos(a) * (r0 - 2.2), z = Math.sin(a) * (r0 - 2.2); if (mode === 2) break; S.put('brazier', x, 0, z, 0, 1.3); S.emit.push({ kind: 'fire', p: V3(x, 1.75, z), r: 0.35, rate: 12 }); if (i % 2 === 0) S.lamp(x, 3.2, z, 0xff9040, 45, 26, true); }
  if (mode === 0) {
    if (S.q.detail) for (let i = -2; i <= 2; i++) { const a = N0 + i * 0.33; shaft(S, V3(Math.cos(a) * RW, 16, Math.sin(a) * RW), V3(Math.cos(a) * RW * 0.3 + 8, 0, 6), 2.5, 5, 0xffd8a0, 0.06); }
    S.emit.push({ kind: 'mote', p: V3(0, 0.5, -4), r: S.R, h: 10, rate: 12 });
    S.lamp(0, 12, 6, 0xffe0c0, 90, 50);
    return S.done({ env: 'church', envTint: 0xfff0e0, amb: 0.85, sun: 0xffe0b8, power: 3.0, dir: [-0.35, 0.75, -0.6], sky: 0xa0a8c0, ground: 0x383028, hemi: 0.7, fog: 0x2a2622, dens: 0.006, fogStart: 25, fogMax: 0.55, fogSky: 0, exp: 1.1 }, { ceil: 12.5, inside });
  }
  if (mode === 1) {
        S.emit.push({ kind: 'mote', p: V3(0, 0, -6), r: S.R + 6, h: 12, rate: 60, color: 0xff8030, gain: 4, size: 0.09, wind: 1.5, vy: 0.8 });
    S.lamp(0, 8, -S.R - 6, 0xff6020, 120, 60, true); S.lamp(-12, 6, -S.R, 0xff8030, 60, 45, true); S.lamp(12, 6, -S.R, 0xff8030, 60, 45, true); S.lamp(1, 5, 6, 0xffc090, 45, 24, true);
    return S.done({ env: 'dusk', envTint: 0xff9060, amb: 0.7, sun: 0xff9050, power: 2.6, dir: [0.1, 0.6, -1], sky: 0xff8050, ground: 0x200c08, hemi: 0.7, fog: 0x2a0e06, dens: 0.01, fogStart: 15, fogMax: 0.6, fogSky: 0, fogSun: 0.1, exp: 1.0, bloom: 0.07 }, { ceil: 12.5, wind: true, inside });
  }
  S.emit.push({ kind: 'mote', p: V3(0, 0, 0), r: S.R + 5, h: 10, rate: 25, color: 0x8a8480, gain: 0.6, size: 0.07, wind: 0.5, vy: -0.2 });
  return S.done({ env: 'day', envSat: 0.1, amb: 0.9, sun: 0xd8d0c8, power: 1.8, dir: [0.3, 0.8, -0.5], sky: 0x909090, ground: 0x201c1a, hemi: 0.6, fog: 0x6a6662, dens: 0.012, fogStart: 15, fogMax: 0.85, fogSky: 300, exp: 1.1, sat: 0.6 }, { ceil: 30, ash: true, inside });
}

export async function buildVenue(id, R, q) {
  const S = new Site(R, q, id.length * 31 + 7); S.id = BUILD[id] ? id : 'hall';
  const v = await (BUILD[id] || BUILD.hall)(S);
  v.id = id; v.R = R;
  v.dispose = () => { v.root.traverse(o => { if (o.userData.own) { o.geometry.dispose(); if (!o.material.userData.shared) { if (!o.userData.keepMap) o.material.map?.dispose(); o.material.emissiveMap?.dispose(); o.material.dispose(); } } else if (o.isInstancedMesh) { o.material.dispose(); o.dispose(); } }); v.root.removeFromParent(); };
  return v;
}
