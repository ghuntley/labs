// Inside the machine: a plane of ferrite cores on copper wires, with the spark flying over it.
import * as THREE from './three.js';
import { U } from './materials.js';
import { procPbr, solid, solidMany, marcher, bevelBox } from './pbr.js';
import { makeSky } from './sky.js';
import { weather, holoMat, shaft } from './fx.js';
import { instance, loadModels } from './models.js';
import { Spark } from '../../core/spark.js';
import { T } from '../../core/tuning.js';
import { clamp, damp, rng, hashStr, sat } from '../../core/util.js';

export const PALETTES = {
  blue: { a: '#3a8cff', b: '#60e0ff', bg: '#030814', hor: '#0c2a5a', me: '#e8f8ff', cell: '#ffd070' },
  amber: { a: '#ff8a20', b: '#ffc860', bg: '#120802', hor: '#5a2a08', me: '#fff4e0', cell: '#80e0ff' },
  green: { a: '#20c870', b: '#80ffb0', bg: '#020c08', hor: '#0a3a24', me: '#f0fff4', cell: '#ffe080' },
  red: { a: '#c0406a', b: '#ff8a60', bg: '#10030a', hor: '#4a0c20', me: '#fff0e8', cell: '#ffe090' },
  violet: { a: '#8a50ff', b: '#e080ff', bg: '#08040f', hor: '#2e1458', me: '#f8f0ff', cell: '#70f0e0' },
  gold: { a: '#e8b040', b: '#fff0b0', bg: '#0e0a04', hor: '#4a3410', me: '#ffffff', cell: '#90d0ff' },
  ice: { a: '#60c8ff', b: '#d0f4ff', bg: '#040a12', hor: '#1a4a70', me: '#ffffff', cell: '#ffb0f0', ice: true },
};
const DANGER = '#ff3a28';

const C = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);

// The floor: ferrite cores on copper wires over a lacquered board. Light gathers around the spark and claimed blocks.
function floorMat(P, ice) {
  return procPbr(ice ? 'ice' : 'cores', `uniform vec3 uA, uB, uBg; uniform vec4 uMe, uBox; uniform vec4 uNodes[8]; uniform float uPulse;
      float line(float d, float w, float aa){ return 1.0-smoothstep(w, w+aa, d); }
      ${ice ? `vec2 hexAt(vec2 p){ vec2 q = p*0.8; vec2 hs = vec2(1.0,1.732); vec2 a = mod(q,hs)-hs*0.5; vec2 b = mod(q-hs*0.5,hs)-hs*0.5; return dot(a,a)<dot(b,b)?a:b; }
      float field(vec2 p){ vec2 g = hexAt(p); vec2 ag = abs(g); float hd = max(dot(ag, vec2(0.5,0.866)), ag.x); float r = h21(floor((p*0.8-g)*10.0+0.5));
        return smoothstep(0.5, 0.42, hd)*(0.55+0.35*r) + (0.5-hd)*0.2; }` : `
      float field(vec2 p){ vec2 id = floor(p), f = fract(p)-0.5;
        float t = (length(f)-0.2)/0.075; float core = sqrt(max(1.0-t*t, 0.0));
        float wx = sqrt(max(1.0-f.x*f.x/0.0012, 0.0)), wz = sqrt(max(1.0-f.y*f.y/0.0012, 0.0));
        float dg = (mod(id.x+id.y,2.0)<1.0 ? f.x-f.y : f.x+f.y)*0.707;
        float wd = sqrt(max(1.0-dg*dg/0.0006, 0.0));
        return max(core, max(max(wx*0.25+0.35*step(0.001,wx), wz*0.25+0.45*step(0.001,wz)), wd*0.2+0.2*step(0.001,wd))); }`}
      ${marcher()}
      Surf surf(){
        Surf s = blank(); vec2 p = vW.xz; float dist = length(cameraPosition-vW);
        float aa = max(fwidth(p.x), fwidth(p.y))*0.8+0.002; float far_ = smoothstep(0.08,0.5,aa);
        // cores and wires stand proud of the board
        const float DEP = ${ice ? '0.22' : '0.16'};
        vec3 rd = (vW-cameraPosition)/dist; float pk = 1.0-smoothstep(0.03, 0.12, aa);
        vec3 hit = march(p, rd.xz/max(-rd.y, 0.2)*DEP*pk, pk*(1.0-smoothstep(20.0, 60.0, dist))*0.8+0.05*step(0.02,pk));
        p = hit.xy;
        float sh = pk > 0.02 ? mix(1.0, shade(hit, uSunDir.xz/max(uSunDir.y,0.3)*DEP), pk) : 1.0;
        s.occ = mix(1.0, (1.0-hit.z*0.55)*mix(0.5,1.0,sh), pk);
        vec3 wr = texture2D(uWear, p*0.23).rgb;
        vec2 id = floor(p), f = fract(p)-0.5; float r = h21(id);
        float inb = step(abs(p.x),uBox.x)*step(abs(p.y),uBox.y);
        float haze = texture2D(uNoise, p*0.01+uTime*0.004).r, grain = texture2D(uNoise, p*0.05).g;
        float pat, lit; vec2 bend = vec2(0.0);
        ${ice ? `
        vec2 q = p*0.8; vec2 hs = vec2(1.0,1.732); vec2 a = mod(q,hs)-hs*0.5; vec2 b = mod(q-hs*0.5,hs)-hs*0.5; vec2 g = dot(a,a)<dot(b,b)?a:b; id = floor((q-g)*10.0+0.5); r = h21(id);
        vec2 ag = abs(g); float hd = max(dot(ag, normalize(hs)), ag.x); pat = line(abs(hd-0.5), 0.015, aa*0.8)*0.8 + (0.5-hd)*0.25*(0.5+r);
        lit = step(0.9, r)*(0.5+0.5*sin(uTime*1.5+r*90.0))*(1.0-smoothstep(0.1,0.4,hd))*0.6;
        bend = (vec2(r, h21(id+7.0))-0.5)*0.2 + g*smoothstep(0.38,0.5,hd)*1.2;
        s.alb = mix(vec3(0.03,0.06,0.1), uA*0.2, r*0.5); s.rough = 0.25+r*0.2+(wr.r-0.5)*0.2+wr.g*0.2; s.metal = 0.4; s.sss = 0.6;` : `
        float wire = max(line(abs(f.x),0.02,aa), line(abs(f.y),0.02,aa));
        float dg = mod(id.x+id.y,2.0)<1.0 ? f.x-f.y : f.x+f.y;
        float diag = line(abs(dg)*0.707, 0.012, aa)*0.5;
        float rr = length(f); float ring = line(abs(rr-0.2), 0.06, aa);
        pat = wire*0.35+diag*0.5+ring*0.9;
        float on = step(0.86, h21(id+floor(uTime*0.7+r*7.0)*0.13));
        lit = on*(1.0-smoothstep(0.05,0.2,rr))*0.5 + on*ring*0.6;
        // current running down the wires
        float row = h21(vec2(id.y,3.0)), colm = h21(vec2(id.x,9.0));
        float px = fract(p.x*0.03-uTime*(0.3+row*0.5)+row*7.0), pz = fract(p.y*0.03+uTime*(0.3+colm*0.5)+colm*7.0);
        lit += (step(0.8,row)*pow(px,12.0)*line(abs(f.y),0.03,aa) + step(0.85,colm)*pow(pz,12.0)*line(abs(f.x),0.03,aa))*2.5;
        // round cores and wires catch the light
        bend = f/max(rr,1e-3)*clamp((rr-0.2)/0.07,-1.0,1.0)*ring*1.1;
        bend += vec2(f.x*line(abs(f.x),0.02,aa), f.y*line(abs(f.y),0.02,aa))*25.0*(1.0-ring);
        float cu = max(wire, diag)*(1.0-ring);
        s.alb = mix(mix(vec3(0.03,0.035,0.04)+uA*0.04, vec3(0.95,0.6,0.4)*0.45, cu), vec3(0.12,0.12,0.14)+uA*0.08, ring);
        s.rough = mix(mix(0.45+grain*0.3, 0.35, cu), 0.45, ring); s.metal = mix(0.1, 1.0, max(cu, ring*0.5));
        // tarnish on the copper, smudges on the lacquer
        float tarnish = smoothstep(0.55, 0.9, wr.b*0.6+grain*0.6);
        s.alb = mix(s.alb, vec3(0.08,0.16,0.13), tarnish*cu*0.5); s.rough = clamp(s.rough+(wr.r-0.5)*0.25+wr.g*0.2+tarnish*cu*0.2, 0.1, 1.0);`}
        pat = mix(pat, 0.12, far_); lit = mix(lit, 0.05, far_);
        s.n = normalize(vec3(bend.x*(1.0-far_), 1.0, bend.y*(1.0-far_)));
        s.alb = mix(s.alb, vec3(0.06)+uA*0.05, far_); s.rough = mix(s.rough, 0.5, far_); pat *= mix(1.0, 0.6+0.4*sh, pk);
        vec2 big = abs(fract(p/8.0)-0.5)*8.0; float major = line(4.0-max(big.x,big.y), 0.03, aa*1.5);
        float glow = exp(-length(p-uMe.xy)/uMe.z*2.2)*uMe.w;
        float own = 0.0;
        for (int i=0;i<8;i++){ vec4 n = uNodes[i]; if (n.z>0.0){ float d = length(p-n.xy); own += n.w*(1.0-smoothstep(n.z*0.6,n.z,d)); } }
        vec3 c = uBg*(0.4+haze*0.6) + uA*pat*(0.06+glow*0.7+own*0.6+uPulse*0.4) + uB*lit*(0.25+glow*0.6+own*0.8+uPulse) + uA*major*(0.12+glow*0.4);
        c += uA*glow*0.04 + uB*own*0.03;
        c *= mix(0.25, 1.0, inb); s.alb *= mix(0.4, 1.0, inb);
        vec2 e = abs(abs(p)-uBox.xy); float edge = (abs(p.x)<uBox.x+0.1&&abs(p.y)<uBox.y+0.1) ? line(min(e.x,e.y),0.06,aa*2.0) : 0.0;
        c += uB*edge*1.2*uBox.z;
        if (p.x < uBox.w) { c = c*0.04 + vec3(1.0,0.15,0.05)*exp(-(uBox.w-p.x)*0.8)*0.8; s.alb *= 0.1; }
        float fade = smoothstep(40.0, 160.0, dist);
        s.emit = mix(c, uBg*1.5, fade); s.alb *= 1.0-fade; s.rough = mix(s.rough, 1.0, fade);
        return s;
      }`, { uA: { value: C(P.a) }, uB: { value: C(P.b) }, uBg: { value: C(P.bg) }, uTime: U.uTime, uNoise: U.uNoise, uMe: { value: new THREE.Vector4(0, 0, 8, 1) },
    uBox: { value: new THREE.Vector4(20, 14, 0, -999) }, uNodes: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uPulse: { value: 0 } });
}

// Blocks of allocated memory: brushed metal slabs with bevelled, lit edges and rows of bits.
function blockMat(P) {
  return procPbr('blocks', `uniform vec3 uA, uB, uBg; uniform float uK;
      // recessed cells for bits, set in panels divided by seams
      float field(vec2 uv){
        vec2 g = uv*vec2(3.0,5.0); vec2 f = abs(fract(g)-0.5);
        float cell = 1.0-smoothstep(0.0, 0.08, max(f.x-0.33, (f.y-0.18)*1.2));
        vec2 pn = abs(fract(uv/vec2(2.0,1.2)+0.5)-0.5)*vec2(2.0,1.2);
        float seam = 1.0-smoothstep(0.01, 0.04, min(pn.x,pn.y));
        float lift = h21(floor(uv/vec2(2.0,1.2)))*0.25;
        return clamp(1.0-lift-cell*0.6-seam, 0.0, 1.0); }
      ${marcher()}
      Surf surf(){
        Surf s = blank(); vec3 d = (0.5-abs(vL))*vS; vec3 an = abs(vN);
        float e = an.x>0.5 ? min(d.y,d.z) : an.y>0.5 ? min(d.x,d.z) : min(d.x,d.y);
        float dist = length(cameraPosition-vW); float w = 0.03+dist*0.0015;
        float edge = 1.0-smoothstep(w, w*2.5, e);
        vec3 T = an.x>0.5 ? vec3(0,0,1) : vec3(1,0,0), B = an.y>0.5 ? vec3(0,0,1) : vec3(0,1,0);
        vec2 uv = vec2(dot(vW,T), dot(vW,B));
        const float DEP = 0.08; vec3 rd = (vW-cameraPosition)/dist;
        float pk = 1.0-smoothstep(25.0, 50.0, dist);
        vec3 hit = march(uv, vec2(dot(rd,T),dot(rd,B))/max(-dot(rd,vN),0.25)*DEP*pk, pk);
        // a ray that leaves through the side of the slab shows what lies behind
        vec3 hp = vL*vS + (T*(hit.x-uv.x)+B*(hit.y-uv.y)) - vN*hit.z*DEP*pk;
        vec3 out_ = (abs(hp) - vS*0.5)*(1.0-an) - an;
        if (pk > 0.0 && max(max(out_.x,out_.y),out_.z) > 0.001) discard;
        uv = hit.xy;
        vec2 g = uv*vec2(3.0,5.0); vec2 id = floor(g), f = fract(g); float r = h21(id+floor(uTime*(0.5+h21(id)*2.0)));
        float cellm = step(0.15,f.x)*step(f.x,0.85)*step(0.3,f.y)*step(f.y,0.7)*(1.0-smoothstep(30.0,90.0,dist));
        float bit = step(0.78,r)*cellm;
        float band = smoothstep(0.9,1.0,fract(vW.y*0.15-uTime*0.2))*0.3;
        float brush = texture2D(uNoise, uv*vec2(0.02,0.6)).r;
        vec3 wr = texture2D(uWear, uv*0.4).rgb; vec3 w2 = texture2D(uWear2, uv*vec2(0.3,0.12)).rgb;
        vec2 pn = abs(fract(uv/vec2(2.0,1.2)+0.5)-0.5)*vec2(2.0,1.2); float seam = (1.0-smoothstep(0.01,0.03+dist*0.002,min(pn.x,pn.y)))*(1.0-smoothstep(40.0,90.0,dist));
        vec3 bev = (1.0-smoothstep(0.0,0.18,d))*(1.0-an)*sign(vL);
        vec2 gr = vec2(field(uv+vec2(0.02,0.0))-field(uv-vec2(0.02,0.0)), field(uv+vec2(0.0,0.02))-field(uv-vec2(0.0,0.02)));
        s.n = normalize(vN + bev*0.9 - (T*gr.x+B*gr.y)*0.8*pk);
        float worn = smoothstep(0.6,0.8,(1.0-e/0.25)*0.8+wr.b*0.6);
        float grime = (1.0-smoothstep(0.0,1.5,vW.y))*0.6 + smoothstep(0.6,0.9,w2.b)*0.4*(1.0-an.y);
        s.alb = mix(vec3(0.22,0.24,0.27)*(0.7+0.6*brush)+uA*0.12, vec3(0.02), cellm*0.8)*(1.0-seam*0.7)*(1.0-grime*0.5);
        s.alb = mix(s.alb, vec3(0.6,0.62,0.65), worn*0.6);
        s.rough = clamp(mix(0.25+brush*0.3, 0.15, cellm)+(wr.r-0.5)*0.2+wr.g*0.2+grime*0.2, 0.08, 1.0); s.metal = 1.0-cellm*0.8;
        s.occ = 1.0-hit.z*0.6*pk;
        float fade = smoothstep(50.0, 220.0, dist);
        vec3 c = uBg*1.2 + uA*(0.02+0.04*(vL.y+0.5)) + uA*bit*0.5*uK + uB*edge*1.1*uK + uA*band*uK + uA*seam*0.08*uK;
        s.emit = mix(c, uBg*1.5, fade); s.alb *= 1.0-fade;
        return s;
      }`, { uA: { value: C(P.a) }, uB: { value: C(P.b) }, uBg: { value: C(P.bg) }, uTime: U.uTime, uNoise: U.uNoise, uK: { value: 1 } });
}
function curtainMat(c) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uC: { value: C(c) }, uK: { value: 1 }, uTime: U.uTime },
    vertexShader: `varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uC; uniform float uK, uTime; varying vec2 vU; varying vec3 vW;
      void main(){ float h = 1.0-vU.y; float s = 0.6+0.4*sin((vW.x+vW.z)*6.0+uTime*8.0); float scan = step(0.5, fract(vW.y*6.0-uTime*2.0))*0.3+0.7;
        float ends = smoothstep(0.0,0.02,vU.x)*smoothstep(1.0,0.98,vU.x);
        gl_FragColor = vec4(uC*(pow(h,2.5)*1.6*s*scan + smoothstep(0.93,1.0,h)*2.0)*ends*uK,1.0); }`,
  });
}
const basic = (c, k = 2, o) => solid(c, k, o);
const add = (c, k = 1, a = 1) => new THREE.MeshBasicMaterial({ color: C(c, k), transparent: true, opacity: a, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });

// A ribbon that trails behind a moving point.
class Trail {
  constructor(c, n = 28, w = 0.35) {
    this.n = n; this.w = w; this.pts = [];
    const g = this.g = new THREE.BufferGeometry(); this.P = new Float32Array(n * 6); const col = new Float32Array(n * 6), idx = [], k = C(c, 1.4);
    for (let i = 0; i < n; i++) { const f = (1 - i / (n - 1)) ** 1.5; for (let j = 0; j < 2; j++) col.set([k.r * f, k.g * f, k.b * f], i * 6 + j * 3); if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.mesh.frustumCulled = false;
  }
  push(x, y, z) {
    const l = this.pts[0]; if (!l || Math.hypot(l[0] - x, l[2] - z) > 0.35) { this.pts.unshift([x, y, z]); if (this.pts.length > this.n) this.pts.pop(); }
    else if (this.pts.length > 2 && Math.hypot(l[0] - x, l[2] - z) < 0.01) this.pts.pop();
    for (let i = 0; i < this.n; i++) {
      const p = i === 0 ? [x, y, z] : this.pts[Math.min(i, this.pts.length - 1)], q = this.pts[Math.min(i + 1, this.pts.length - 1)], o = i ? this.pts[i - 1] || p : p;
      let dx = o[0] - q[0], dz = o[2] - q[2]; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d; const w = this.w * (1 - i / this.n);
      this.P.set([p[0] - dz * w, p[1], p[2] + dx * w, p[0] + dz * w, p[1], p[2] - dx * w], i * 6);
    }
    this.g.attributes.position.needsUpdate = true;
  }
}

export class CoreView {
  constructor(view) { this.v = view; this.R = view.R; this.fx = view.fx; this.group = new THREE.Group(); this.t = 0; this.cam = new THREE.Vector3(); this.at = new THREE.Vector3(); this.peers = new Map(); this.amb = 'core'; }

  async load(look, c = null, level = 'library') {
    await loadModels();
    const P = this.P = PALETTES[look] || PALETTES.blue, q = this.R.q, G = this.group, r = rng(hashStr(look + level));
    this.look = look; this.level = level;
    const demo = c || new Spark(level); this.hw = demo.hw; this.hh = demo.hh;
    this.look3 = { env: 'hall', envI: 0.25, bg: P.bg, fog: [P.bg, 0.006], sun: [P.b, 0.9, [-0.4, 1, -0.5]], shadowR: 26, rim: [P.a, 0.5], edgeRim: 0.6, bounce: [P.a, 0.12], aoScale: 2.5, gi: 0.5, vol: [0.012, 90, 0, 0],
      grade: { bloom: 0.09, contrast: 1.08, sat: 1.1, vig: 0.5, grain: 0.03, ca: 0.002, streak: 0.25 } };
    G.add(makeSky('void', { top: P.bg, hor: P.hor, bot: P.a, sun: P.b, k: 0.8, sunK: 0.5, p: [0.8, 0.8, 0, 0] }));
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), floorMat(P, P.ice)); G.add(this.floor);
    this.floor.material.uniforms.uBox.value.set(this.hw, this.hh, 1, -999);
    // towers of memory beyond the edge
    const bm = this.bm = blockMat(P), n = q.detail ? 160 : 60, box = new THREE.BoxGeometry(1, 1, 1), im = new THREE.InstancedMesh(box, bm, n * (q.detail ? 4 : 1)), M = new THREE.Matrix4();
    let ni = 0; const put = (x, y, z, w, h, d) => im.setMatrixAt(ni++, M.makeScale(w, h, d).setPosition(x, y + h / 2, z));
    for (let i = 0; i < n; i++) {
      let x, z; do { x = r.range(-this.hw - 110, this.hw + 110); z = r.range(-this.hh - 120, this.hh + 60); } while (Math.abs(x) < this.hw + 8 && z > -this.hh - 8);
      const w = r.range(3, 10), h = r.range(4, 40) * (z > 0 ? 0.4 : 1), d = r.range(3, 10); put(x, 0, z, w, h, d);
      if (q.detail) { // stepped crowns, collars and masts break up each outline
        const c = r.range(0.4, 0.75), ch = r.range(1, 6); put(x + r.range(-0.1, 0.1) * w, h, z, w * c, ch, d * c);
        put(x, h * r.range(0.3, 0.8), z, w * 1.12, r.range(0.4, 1.2), d * 1.12);
        if (r() < 0.5) put(x, h + ch, z, 0.3, r.range(4, 14), 0.3); else put(x + w * 0.55, 0, z + d * 0.2, w * 0.4, h * r.range(0.2, 0.5), d * 0.5);
      }
    }
    im.count = ni; im.frustumCulled = false; G.add(im);
    if (q.detail) {
      // loose components strewn beyond the edge of the board
      const m = Math.round(500 * q.dress), bits = new THREE.InstancedMesh(bevelBox(1, 1, 1, 0.12), solidMany({ rough: 0.35, metal: 0.7, glow: 0.12 }), m), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < m; i++) {
        let x, z; do { x = r.range(-this.hw - 30, this.hw + 30); z = r.range(-this.hh - 30, this.hh + 12); } while (Math.abs(x) < this.hw + 1.5 && Math.abs(z) < this.hh + 1.5);
        const s = r.range(0.3, 1.4) * (r() < 0.1 ? 2.5 : 1); S.set(s * r.range(0.6, 2), s * r.range(0.2, 1), s * r.range(0.6, 1.5));
        bits.setMatrixAt(i, M.compose(V.set(x, S.y / 2, z), Q.setFromAxisAngle(up, r.int(0, 1) * Math.PI / 2), S)); bits.setColorAt(i, r() < 0.15 ? C(P.a, 1.5) : C(r.pick(['#30343a', '#4a4038', '#20242a', '#6a5040'])));
      }
      bits.frustumCulled = false; bits.receiveShadow = true; G.add(bits);
      for (let i = 0; i < 6; i++) { const s = shaft(i % 2 ? P.a : P.b, 9, 60, 0.05, 2); s.position.set((i - 2.5) * this.hw * 0.6 + r.range(-5, 5), 60, -this.hh - r.range(10, 50)); G.add(s); }
    }
    if (P.ice) {
      const sh = instance('shard', { tint: P.a, glow: 0.8, shadow: false }); const geo = sh.children[0].geometry, mat = sh.children[0].material;
      const si = new THREE.InstancedMesh(geo, mat, 50); const Q = new THREE.Quaternion(), E = new THREE.Euler();
      for (let i = 0; i < 50; i++) { const a = Math.PI * (0.85 + r() * 1.3), d = r.range(1.3, 2.6), s = r.range(2, 6); si.setMatrixAt(i, M.compose(new THREE.Vector3(Math.cos(a) * this.hw * d, 0, Math.sin(a) * this.hh * d - 6), Q.setFromEuler(E.set(0, r() * 6, 0)), new THREE.Vector3(s, s, s))); }
      si.frustumCulled = false; G.add(si); this.keep = [geo];
    } else {
      // great rings turning in the distance
      this.rings = [];
      for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(30 + i * 12, 0.5, 6, 80), basic(i % 2 ? P.a : P.b, 1.2)); m.position.set(0, 30, -this.hh - 110); m.rotation.set(i, i * 0.7, 0); G.add(m); this.rings.push(m); }
      const heart = new THREE.Mesh(new THREE.IcosahedronGeometry(14, 2), holoMat(P.b, 0.8, { freq: 3, fill: 0.1 })); heart.position.set(0, 30, -this.hh - 110); G.add(heart); this.heart = heart;
    }
    G.add(weather('data', Math.round(500 * q.parts), P.b, 60));
    // the spark
    this.me = new THREE.Group(); G.add(this.me);
    this.meCore = instance('spark', { tint: P.me, glow: 0.8, shadow: false }); this.me.add(this.meCore);
    this.meShell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 1), holoMat(P.b, 1, { freq: 20 })); this.me.add(this.meShell);
    this.trail = new Trail(P.b, 20, 0.25); G.add(this.trail.mesh);
    this.pos = new THREE.Vector3(demo.p.x, 1, demo.p.z);
    this.light = { x: 0, y: 2, z: 0, c: C(P.b).toArray(), i: 5, r: 14, real: 30, vol: 6, soft: 2 };
    this.dyn = new THREE.Group(); G.add(this.dyn);
    this.R.scene.add(G);
    await this.R.setLook(this.look3); this.floor.receiveShadow = true; this.R.lamps = []; this.R.extra = [this.light];
    this.bind(c);
    return this;
  }

  clearDyn() { this.R.lamps = []; this.dyn.traverse(o => { if (o.userData.model) o.userData.mat?.dispose(); else if (o.isMesh && !o.parent?.userData.model) { o.geometry.dispose(); if (o.material !== this.bm) o.material.dispose(); } }); this.dyn.clear(); this.c = null; }
  bind(c) {
    this.clearDyn(); this.c = c; this.snap = true; this.trail.pts = [];
    if (!c) return;
    const P = this.P, D = this.dyn;
    for (const w of c.walls) { const h = 2.2 + ((w[0] * 7.3) % 1 + 1) % 1 * 1.5; const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.bm); m.castShadow = m.receiveShadow = true; const bw = w[2] - w[0], bd = w[3] - w[1]; m.scale.set(bw, h, bd); m.position.set((w[0] + w[2]) / 2, h / 2, (w[1] + w[3]) / 2); D.add(m);
      if (this.R.q.detail) { // a plinth and stacked modules on top
        const add_ = (x, y, z, sx, sy, sz) => { const o = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.bm); o.scale.set(sx, sy, sz); o.position.set(m.position.x + x, y + sy / 2, m.position.z + z); o.castShadow = o.receiveShadow = true; D.add(o); };
        add_(0, 0, 0, bw + 0.3, 0.3, bd + 0.3);
        const r = rng(Math.floor(w[0] * 31 + w[1] * 17) + 99), k = Math.max(1, Math.round(bw * bd / 6));
        for (let i = 0; i < Math.min(k, 6); i++) { const sx = Math.min(bw * 0.8, r.range(0.6, 2)), sz = Math.min(bd * 0.8, r.range(0.6, 2)); add_(r.range(-0.5, 0.5) * (bw - sx), h, r.range(-0.5, 0.5) * (bd - sz), sx, r.range(0.2, 0.9), sz); }
      } }
    this.nodes = c.nodes.map(n => {
      const g = new THREE.Group(); g.position.set(n.x, 0, n.z); D.add(g);
      const base = instance('node'); base.userData.mat?.userData.u.uLoc.value.set(0.08, 0.08, 0.1); g.add(base);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), basic(P.cell, 2.5, { rough: 0.1, metal: 0.3, flat: true })); gem.position.y = 1.7; gem.scale.y = 1.5; g.add(gem);
      const ring = new THREE.Mesh(new THREE.RingGeometry(T.claimM - 0.12, T.claimM, 48).rotateX(-Math.PI / 2), add(P.cell, 1.5, 0.8)); ring.position.y = 0.05; g.add(ring);
      const fill = new THREE.Mesh(new THREE.CircleGeometry(T.claimM, 40).rotateX(-Math.PI / 2), add(P.b, 0.8, 0.5)); fill.position.y = 0.04; g.add(fill);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.6, 30, 10, 1, true).translate(0, 15, 0), curtainMat(P.cell)); g.add(beam);
      return { n, g, gem, ring, fill, beam, lamp: { x: n.x, y: 3, z: n.z, c: [1, 1, 1], i: 4, r: 9, real: 25, vol: 8, soft: 2 } };
    });
    this.R.lamps = this.nodes.map(o => o.lamp);
    this.cellGeo = new THREE.OctahedronGeometry(0.45);
    this.cells = new THREE.InstancedMesh(this.cellGeo, solidMany({ rough: 0.15, metal: 0.4, glow: 1.3, flat: true }), Math.max(1, c.cells.length)); this.cells.frustumCulled = false; D.add(this.cells);
    c.cells.forEach((q, i) => this.cells.setColorAt(i, C(q.gold ? '#ffd040' : P.cell)));
    this.carriers = c.carriers.map(k => { const m = new THREE.Mesh(bevelBox(2.2, 0.8, 1.1, 0.12), basic(P.cell, 1.2, { rough: 0.25, metal: 0.8 })); m.castShadow = true; m.position.y = 1; D.add(m); const s = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.3, 1.6), holoMat(P.cell, 1, { freq: 12 })); m.add(s); return { k, m, s }; });
    this.watchers = c.watchers.map(w => { const m = instance('watcher'); m.scale.setScalar(1.1); D.add(m); return { w, m }; });
    this.sweeps = c.sweeps.map(s => { const segs = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), curtainMat(DANGER)); D.add(m); return m; }); return { s, segs }; });
    this.foes = new Map();
    if (c.exit) {
      const g = this.exit = new THREE.Group(); g.position.set(c.exit.x, 0, c.exit.z); D.add(g);
      for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(2.6 - i * 0.6, 0.12, 6, 40), basic(P.b, 2.5)); m.position.y = 2.8; m.rotation.y = Math.PI / 2; g.add(m); }
      const b = new THREE.Mesh(new THREE.CylinderGeometry(1, 2.4, 40, 16, 1, true).translate(0, 20, 0), curtainMat(P.b)); g.add(b);
    } else this.exit = null;
    if (c.flood !== null) { this.flood = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), curtainMat('#ff3010')); this.flood.scale.set(this.hh * 2 + 20, 14, 1); this.flood.rotation.y = Math.PI / 2; D.add(this.flood); } else this.flood = null;
    this.pos.set(c.p.x, 1, c.p.z);
  }

  event(e) {
    const fx = this.fx, P = this.P, v = this.v;
    switch (e.type) {
      case 'cell': fx.burst(e.x, 1, e.z, e.gold ? '#ffd040' : P.cell, { n: e.gold ? 24 : 8, sp: 5, g: 0, s: 0.12, life: 0.4 }); if (e.gold) fx.wave(e.x, 0.1, e.z, '#ffd040', 4); this.bump = 1; break;
      case 'burst': fx.wave(e.x, 0.1, e.z, P.b, 3, 0.35); fx.burst(e.x, 1, e.z, P.b, { n: 14, sp: 8, g: 0, s: 0.1, dir: [-e.dx, 0, -e.dz], spread: 0.5 }); v.kick('speed', 0.5); break;
      case 'claim': fx.wave(e.x, 0.1, e.z, P.b, 9, 0.7); fx.wave(e.x, 0.1, e.z, '#ffffff', 5, 0.4); fx.burst(e.x, 1.7, e.z, P.b, { n: 40, sp: 10, g: -4, s: 0.16, life: 0.8 }); fx.flash(e.x, 1.7, e.z, P.b, 5, 0.25, 3); v.trauma(0.25); this.pulse = 1; break;
      case 'burn': fx.wave(e.x, 0.1, e.z, '#ffa040', 6, 0.5); fx.burst(e.x, 1, e.z, '#ff8030', { n: 30, sp: 12, g: -3, s: 0.18, life: 0.7 }); fx.flash(e.x, 1, e.z, '#ffc080', 4, 0.2, 4); v.trauma(0.3); break;
      case 'hurt': fx.burst(e.x, 1, e.z, DANGER, { n: 30, sp: 10, g: 0, s: 0.15, life: 0.6 }); v.trauma(0.6); v.kick('hurt', 1); v.kick('glitch', 0.8); break;
      case 'wake': case 'alert': fx.wave(e.x, 0.1, e.z, DANGER, 4, 0.5); break;
      case 'wave': this.pulse = 0.6; break;
      case 'ready': if (this.c?.exit) fx.wave(this.c.exit.x, 0.1, this.c.exit.z, P.b, 10, 0.8); break;
      case 'win': fx.wave(this.pos.x, 0.1, this.pos.z, P.b, 30, 1.2); fx.burst(this.pos.x, 1, this.pos.z, P.b, { n: 60, sp: 16, g: 0, s: 0.2, life: 1.2 }); this.pulse = 1.5; v.flash(C(P.b).toArray(), 0.25); break;
      case 'lose': fx.burst(this.pos.x, 1, this.pos.z, DANGER, { n: 60, sp: 14, g: 0, s: 0.2, life: 1.2 }); v.kick('glitch', 1); v.trauma(0.8); break;
    }
  }
  setPeers(list) {
    const seen = new Set();
    for (const p of list) {
      seen.add(p.id); let o = this.peers.get(p.id);
      if (!o) { o = { m: new THREE.Mesh(new THREE.OctahedronGeometry(0.5), basic(p.color, 3)), tr: new Trail(p.color, 16, 0.2) }; o.m.position.set(p.x, 1, p.z); this.group.add(o.m, o.tr.mesh); this.peers.set(p.id, o); }
      o.p = p;
    }
    for (const [id, o] of this.peers) if (!seen.has(id)) { for (const m of [o.m, o.tr.mesh]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } this.peers.delete(id); }
  }

  update(dt, voice = 0) {
    this.t += dt; const t = this.t, c = this.c, P = this.P, fx = this.fx, u = this.floor.material.uniforms;
    this.bump = damp(this.bump || 0, 0, 10, dt); this.pulse = damp(this.pulse || 0, 0, 2.5, dt);
    this.rings?.forEach((m, i) => { m.rotation.x += dt * (0.05 + i * 0.03); m.rotation.y += dt * 0.07; });
    if (this.heart) { this.heart.rotation.y += dt * 0.1; this.heart.material.uniforms.uK.value = 0.7 + voice * 1.2; }
    let size = 1;
    if (c) {
      const p = c.p; this.pos.set(p.x, 1 + Math.sin(t * 4) * 0.1, p.z);
      if (c.L.grow) size = 0.8 + c.progress * 0.8;
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), V = new THREE.Vector3();
      c.cells.forEach((q, i) => {
        q.s = damp(q.s ?? 0, q.on ? 1 : 0, q.on ? 5 : 18, dt); const s = q.s * (q.gold ? 1.6 : 1);
        this.cells.setMatrixAt(i, M.compose(V.set(q.x, 0.9 + Math.sin(t * 3 + i) * 0.15, q.z), Q.setFromEuler(E.set(0.3, t * 2.5 + i, 0)), S.setScalar(Math.max(s, 1e-4))));
        if (q.on && Math.abs(q.x - p.x) < 30) { fx.shadow(q.x, 0.03, q.z, 0.7 * s, 0.5); fx.glow(q.x, 0.9, q.z, q.gold ? 1.8 : 1.1, q.gold ? '#ffd040' : P.cell, 0.6, 1); fx.disc(q.x, 0.05, q.z, 0.8, q.gold ? '#ffd040' : P.cell, 0.4, 1); }
      });
      this.cells.instanceMatrix.needsUpdate = true;
      this.nodes.forEach((o, i) => {
        const n = o.n, on = c.active(n), col = n.done ? P.b : on ? P.cell : '#404850';
        o.gem.rotation.y += dt * (n.done ? 0.8 : 2 + n.k * 8); o.gem.position.y = 1.7 + Math.sin(t * 2 + i) * 0.15 + n.k * 0.6;
        o.gem.material.set(col, n.done || on ? 2.5 : 0.3); C(col).toArray(o.lamp.c); o.lamp.real = n.done || on ? 12 : 0;
        o.ring.visible = on; o.ring.scale.setScalar(1 + Math.sin(t * 5) * 0.03);
        o.fill.visible = n.k > 0; o.fill.scale.setScalar(Math.max(0.01, n.k));
        o.beam.visible = on || n.done; o.beam.material.uniforms.uC.value.set(col); o.beam.material.uniforms.uK.value = n.done ? 0.5 : 1;
        if (on || n.done) fx.glow(n.x, o.gem.position.y, n.z, 2.2 + n.k, col, 0.6, 1.2);
        if (on && n.k > 0 && Math.random() < dt * 40) { const a = Math.random() * 6.28; fx.tracer(n.x + Math.cos(a) * 2.4, 0.1, n.z + Math.sin(a) * 2.4, n.x, 2, n.z, P.b, 0.05, 0.15); }
        if (i < 8) u.uNodes.value[i].set(n.x, n.z, n.done ? 10 : 4, n.done ? 1 : on ? 0.4 + n.k : 0);
      });
      for (const o of this.carriers) {
        const k = o.k; o.m.visible = !k.wait; if (k.wait) continue;
        o.m.position.set(k.x, 1, k.z); const col = k.done ? P.b : P.cell;
        o.m.material.set(col, k.done ? 0.6 : 1.1); o.s.material.uniforms.uC.value.set(col);
        fx.beam(k.x, 1, k.z, k.x - k.v * 0.8, 1, k.z, 0.3, col, 0.5, 1.5); if (!k.done) fx.ring(k.x, 0.08, k.z, 2.2, col, 0.6);
      }
      for (const o of this.watchers) {
        const w = o.w; o.m.visible = !w.asleep; if (w.asleep) continue;
        const wind = w.st === 'wind' ? sat(w.t / T.watchWindSec) : 0;
        o.m.position.set(w.x + (wind ? Math.sin(t * 60) * 0.08 : 0), 1.3, w.z); o.m.rotation.y = w.st === 'wind' || w.st === 'lunge' ? Math.atan2(w.dx, w.dz) : w.st === 'chase' ? Math.atan2(p.x - w.x, p.z - w.z) : o.m.rotation.y + dt * 1.5;
        o.m.scale.setScalar(1.1 + wind * 0.4);
        fx.glow(w.x, 1.3, w.z, 2 + wind * 2, DANGER, 0.6, 1.5);
        if (wind) { fx.beam(w.x, 0.3, w.z, w.x + w.dx * 6, 0.3, w.z + w.dz * 6, 0.5, DANGER, 0.3 + wind * 0.6, 2); fx.ring(w.x, 0.1, w.z, 3 - wind * 1.5, DANGER, 1); }
        if (w.st === 'roam') fx.ring(w.x, 0.08, w.z, 1.8, DANGER, 0.5, 1.5);
      }
      for (const { s, segs } of this.sweeps) {
        const k = s.live ? 1 : 0.25 + 0.2 * Math.sin(t * 10), h = s.len / 2;
        const spans = s.long ? [[-h, h]] : [[-h, s.gapAt - 2.6], [s.gapAt + 2.6, h]];
        segs.forEach((m, i) => {
          const sp = spans[i]; m.visible = !!sp; if (!sp) return; const mid = (sp[0] + sp[1]) / 2, len = Math.max(0.01, sp[1] - sp[0]);
          m.scale.set(len, 3, 1); m.material.uniforms.uK.value = k;
          if (s.axis === 'x') { m.rotation.y = Math.PI / 2; m.position.set(s.x, 0, s.z + mid); } else { m.rotation.y = 0; m.position.set(s.x + mid, 0, s.z); }
        });
        if (!s.long) for (const e of [-2.6, 2.6]) { const a = s.gapAt + e; s.axis === 'x' ? fx.glow(s.x, 1, a, 1.2, '#60ff90', 0.8, 2) : fx.glow(a, 1, s.z, 1.2, '#60ff90', 0.8, 2); }
      }
      const live = new Set(c.foes);
      for (const f of c.foes) {
        let m = this.foes.get(f); if (!m) { m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 0), basic('#ff6020', 2.5, { flat: true })); this.dyn.add(m); this.foes.set(f, m); }
        m.position.set(f.x, 1.1, f.z); m.rotation.set(t * 2, t * 3, 0); m.scale.setScalar(sat(f.t / 0.5) * (1 + Math.sin(t * 12) * 0.1));
        fx.glow(f.x, 1.1, f.z, 2.4, '#ff5020', 0.7, 1.5); fx.ring(f.x, 0.1, f.z, 1.6, '#ff5020', 0.6);
      }
      for (const [f, m] of this.foes) if (!live.has(f)) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); this.foes.delete(f); }
      if (this.exit) { this.exit.children.forEach((m, i) => { if (i < 3) { m.rotation.x = t * (0.5 + i * 0.3); m.material.set(c.ready ? P.b : '#505860', c.ready ? 3 : 0.2); } else m.visible = c.ready; }); }
      if (this.flood) { this.flood.position.x = c.flood; u.uBox.value.w = c.flood; if (Math.random() < dt * 30) fx.burst(c.flood, 0.5, p.z + (Math.random() - 0.5) * 20, '#ff4020', { n: 3, sp: 5, g: 4, s: 0.15, life: 0.8 }); }
      else u.uBox.value.w = -999;
      // point the way
      const g = c.state === 'play' && c.goal();
      if (g) { const dx = g.x - p.x, dz = g.z - p.z, d = Math.hypot(dx, dz); if (d > 9) for (let i = 0; i < 3; i++) { const k = 2.2 + ((t * 1.5 + i / 3) % 1) * 2.5; fx.glow(p.x + dx / d * k, 0.4, p.z + dz / d * k, 0.35, P.cell, 0.8 * (1 - (k - 2.2) / 2.5), 2); } }
      this.me.visible = !(c.mercy > 0 && Math.floor(t * 14) % 2) && c.state !== 'lost';
    } else {
      // between challenges the spark wanders
      const a = t * 0.25; this.pos.set(Math.sin(a) * Math.min(14, this.hw - 4), 1.5 + Math.sin(t) * 0.4, Math.cos(a * 0.7) * Math.min(8, this.hh - 4));
      this.me.visible = true; u.uBox.value.w = -999; size = 1.3 + voice * 0.8;
      for (let i = 0; i < 8; i++) u.uNodes.value[i].set(Math.cos(i * 2.4) * 14, Math.sin(i * 2.4) * 9, 5, 0.3 + 0.3 * Math.sin(t * 0.5 + i));
      for (let i = 0; i < 6; i++) { const b = t * 1.2 + i * 1.047; fx.glow(this.pos.x + Math.cos(b) * 2.2, this.pos.y + Math.sin(b * 1.3) * 0.8, this.pos.z + Math.sin(b) * 2.2, 0.5, P.cell, 0.8, 2); }
    }
    const { x, y, z } = this.pos;
    this.me.position.copy(this.pos); this.me.scale.setScalar(size * (1 + this.bump * 0.3));
    this.meCore.rotation.y += dt * 4; this.meCore.rotation.x = 0.4; this.meShell.rotation.set(t, t * 0.7, 0);
    if (this.me.visible) { const gl = c ? 1 : 0.55; fx.glow(x, y, z, 2.0 * size, P.b, 0.6 * gl, 1.0); fx.glow(x, y, z, 0.8 * size, '#ffffff', 0.8 * gl, 1.6 * gl); fx.disc(x, 0.06, z, 2.4 * size, P.b, 0.3, 0.8); }
    this.trail.w = (c?.burst > 0 ? 0.5 : 0.25) * size; this.trail.push(x, y, z); this.trail.mesh.visible = this.me.visible || !!c;
    u.uMe.value.set(x, z, 7 * size + (c?.burst > 0 ? 3 : 0), 1 + voice); u.uPulse.value = this.pulse * 0.5 + voice * 0.25;
    this.light.x = x; this.light.z = z; this.light.y = 2.5;
    for (const o of this.peers.values()) { const m = o.m.position; m.x = damp(m.x, o.p.x, 8, dt); m.z = damp(m.z, o.p.z, 8, dt); o.m.rotation.y += dt * 3; o.tr.push(m.x, 1, m.z); fx.glow(m.x, 1, m.z, 1.8, o.p.color, 0.7, 1.5); }
    this.camera(dt);
  }
  camera(dt) {
    const cam = this.R.cam, c = this.c, asp = cam.aspect, pos = new THREE.Vector3(), at = new THREE.Vector3();
    let fov = 55;
    if (c) {
      const back = asp < 1 ? clamp(1.25 / asp, 1, 2.1) : 1, lead = 0.25;
      const tx = clamp(c.p.x + c.p.vx * lead, -this.hw + 6 / back, this.hw - 6 / back), tz = clamp(c.p.z + c.p.vz * lead, -this.hh + 4, this.hh - 3);
      at.set(tx, 0, tz - 1.5); pos.set(tx, 15 * back, tz + 12.5 * back);
      if (c.burst > 0) fov += 5 * this.v.opt.motion;
    } else {
      const a = this.t * 0.06 + 0.6, r = 16;
      at.set(this.pos.x * 0.6, 3, this.pos.z * 0.6 - 6); pos.set(Math.sin(a) * r * 0.8, 5 + Math.sin(this.t * 0.1) * 1.5, 14 + Math.cos(a) * 3);
      fov = asp < 1 ? 75 : 55;
    }
    const h = this.v.camHook?.(this); if (h) { pos.fromArray(h.pos); at.fromArray(h.at); fov = h.fov || fov; }
    const F = this.R.fx; F.dof = h?.dof ?? (c ? (this.R.q.rich ? 0.25 : 0) : 0.5); F.focus = h ? h.focus || pos.distanceTo(at) : c ? pos.distanceTo(at) * 1.3 : pos.distanceTo(this.pos); F.dofNear = c ? 0 : 0.6;
    if (this.snap || this.v.camHook) { this.cam.copy(pos); this.at.copy(at); this.fov = fov; this.snap = false; }
    else { const k = 1 - Math.exp(-(c ? 6 : 2) * dt); this.cam.lerp(pos, k); this.at.lerp(at, k); this.fov = damp(this.fov, fov, 8, dt); }
    this.v.camPos.copy(this.cam); this.v.camAt.copy(this.at); this.v.place(cam, this.fov, dt);
    this.R.focus(at);
  }
  dispose() {
    this.setPeers([]); this.clearDyn(); this.group.removeFromParent(); this.R.extra = [];
    this.group.traverse(o => { if (o.userData.model) o.userData.mat?.dispose(); else if (o.isMesh && !o.parent?.userData.model) { if (!this.keep?.includes(o.geometry)) o.geometry.dispose(); o.material.dispose(); } });
  }
}
