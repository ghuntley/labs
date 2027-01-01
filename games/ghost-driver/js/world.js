// Streams the coast around the camera: road, terrain, sea, sky and props.
import { THREE, Kit, mix3, mul3 } from './kit.js';
import { COMMON, surface } from './shade.js';
import { centre, slopeX, curvature, blendAt, chapterAt, chapterStart, EDGE, HALF_ROAD, bridgeAt, BRIDGES, CHAPTERS } from './road.js';
import { hash, hashf, rng } from './rules.js';
import * as S from './scenery.js';

export const CHUNK = 160;
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// value noise matching nothing in particular; only needs to be smooth
function vn(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = hashf(i, j, 7), b = hashf(i + 1, j, 7), c = hashf(i, j + 1, 7), d = hashf(i + 1, j + 1, 7);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, o = 4) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * vn(x, y); x = x * 2.03 + 11.3; y = y * 2.03 + 7.1; a *= 0.5; } return s; };

const _c = [0, 0];
function shapeAt(s) {
  const m = blendAt(s, 600), A = S.SHAPES[m.a], B = S.SHAPES[m.b], o = {};
  for (const k in A) o[k] = A[k] + (B[k] - A[k]) * m.t;
  return o;
}

// Landmarks sit at fixed places in each chapter.
export function landmarks(n) {
  const a = chapterStart(n), i = ((n % 5) + 5) % 5, out = [];
  if (i === 0) out.push({ kind: 'pier', s: a + 900 }, { kind: 'pier', s: a + 3700 });
  if (i === 1) out.push({ kind: 'light', s: a + 1800, x: -150 }, { kind: 'light', s: a + 4600, x: -170 });
  if (i === 3) out.push({ kind: 'light', s: a + 2600, x: -120 });
  if (i === 4) out.push({ kind: 'light', s: a + 1500, x: -160 });
  return out;
}

// height of ground at lateral offset x (absolute y)
function ctxAt(s) {
  const c = centre(s, [0, 0]);
  const n = chapterAt(s);
  let pier = 0;
  for (const l of landmarks(n)) if (l.kind === 'pier') pier = Math.max(pier, 1 - sm(14, 60, Math.abs(l.s - s)));
  return { s, cx: c[0], cy: c[1], sh: shapeAt(s), br: bridgeAt(s), pier, cove: fbm(s / 400, 3.3, 2) };
}
export function groundY(x, C) {
  const { s, cy, sh, br } = C, d = Math.abs(x) - EDGE;
  if (d <= 0) return cy - 0.05 - (br > 0 ? (cy + 6) * br : 0);
  let y;
  if (x < 0) {
    const shore = sh.shore * (0.45 + 1.1 * C.cove) * (1 - C.pier * 0.5);
    const lip = 1.5;
    const t = Math.max(0, d - lip) / shore;
    const lin = Math.min(1.3, t), cliff = sm(0, 0.55, t) * 0.92 + t * 0.15;
    const f = lin + (cliff - lin) * sh.drop;
    y = cy - 0.15 - (cy + 1.5) * f;
    y += (fbm(x / 18, s / 18, 3) - 0.5) * 7 * sh.rough * sm(0, 8, d) * (1 - sm(0.9, 1.4, t)) * Math.min(1, cy / 10);
    if (t > 1) y -= (t - 1) * 12;
    y = Math.min(y, cy - 0.1 - d * 0.03);
  } else {
    const e = Math.max(0, d - sh.flat);
    const t = e / sh.run;
    const ridge = fbm(s / 500, x / 500, 4);
    const g = (1 - Math.exp(-t * 1.6)) * sh.hill * (0.45 + 1.1 * ridge);
    const rn = 1 - Math.abs(fbm(x / 60, s / 45, 4) * 2 - 1);
    const rough = ((fbm(x / 40, s / 40, 4) - 0.45) * 22 + (rn - 0.6) * 30) * sh.rough * sm(0, 30, e);
    const gully = Math.abs(fbm(s / 160, x / 300, 2) - 0.5) * 2;
    y = cy - 0.15 + Math.max(g * (0.55 + 0.6 * gully) + rough, -e * 0.1) + Math.min(d, sh.flat) * 0.03;
    y += Math.max(0, e - sh.run) * 0.25;
  }
  if (br > 0) {
    const floor = x < 0 ? -6 : -6 + Math.max(0, x - 60) * 0.5 + fbm(x / 30, s / 30, 2) * 6;
    y = y + (Math.min(y, floor) - y) * br;
  }
  return y;
}

const SKY_F = /* glsl */`
${COMMON}
varying vec3 vD;
uniform vec3 uDisc; uniform vec4 uSkyP; uniform float uBolt; uniform vec3 uBoltDir;
void main(){
  vec3 d = normalize(vD);
  float y = max(d.y, 0.);
  vec3 c = mix(uHorizon, uZenith, pow(smoothstep(0., .75, y), .6));
  c = mix(c, uFogCol, exp(-y*9.)*.85);
  float m = max(dot(d, uMoonDir), 0.);
  c += uFogGlow * (pow(m, 8.)*.5 + pow(m, 64.)*.6);
  // stars
  vec2 sp = d.xz/(d.y+.6)*220.;
  vec2 id = floor(sp); float st = h21(id);
  float sd = length(fract(sp)-.5-(vec2(h21(id+3.),h21(id+7.))-.5)*.6);
  c += vec3(.8,.9,1.) * step(.965, st) * smoothstep(.22,.0,sd) * uSkyP.z * (.5+.5*sin(uTime*2.+st*90.)) * smoothstep(.05,.3,y) * 1.5;
  // moon
  float ang = acos(clamp(m, -1., 1.));
  float R = uSkyP.x;
  vec3 mt = normalize(cross(uMoonDir, vec3(0,1,0))), mb = cross(mt, uMoonDir);
  vec2 mp = vec2(dot(d,mt), dot(d,mb))/R;
  float disc = smoothstep(R, R*.97, ang);
  float mar = fbm(mp*2.2+4.);
  vec3 moon = uDisc * mix(.55, 1.1, smoothstep(.3,.7,mar)) * (1.-.35*dot(mp,mp));
  if (uOther > 0.) { // eclipse: black disc, burning corona
    moon = mix(moon, vec3(0.), uOther);
    c += uFogGlow*uOther*exp(-max(ang-R,0.)*14.)*2.5*step(R,ang);
  }
  c += uDisc*.06*exp(-max(ang-R,0.)*10.);
  c = mix(c, moon, disc);
  // clouds: long ink-edged bands
  if (d.y > 0.) {
    vec2 cp = d.xz/(d.y+.12);
    float n = fbm(cp*vec2(.7,1.6) + vec2(uTime*.01, 0.));
    float n2 = fbm(cp*vec2(.7,1.6) + vec2(uTime*.01,0.) + uMoonDir.xz*.25);
    float cov = smoothstep(.95-uSkyP.y*.6, 1.08-uSkyP.y*.6, n+.25) * smoothstep(0., .12, d.y);
    float edge = clamp((n-n2)*6.+.3, 0., 1.);
    vec3 cc = mix(uZenith*.6 + uFogCol*.25, uFogGlow*1.3 + uHorizon*.6, edge*(.2+pow(m,4.)*1.5)) + uHorizon*.5*edge;
    
    c = mix(c, cc, cov*.88);
  }
  c += vec3(.6,.7,1.)*uBolt*(.25+pow(max(dot(d,uBoltDir),0.),6.)*2.)*smoothstep(-.05,.3,d.y);
  // far headlands
  float az = atan(d.x, -d.z);
  for (int i=0;i<2;i++){
    float fi = float(i);
    float hgt = (fbm(vec2(az*3.+fi*7., fi))-.25) * (.16-fi*.05);
    hgt *= smoothstep(-1.9+fi*.5, -.2, az) ; // land lies to the right and ahead
    hgt *= 1.-uSkyP.w;
    float msk = smoothstep(hgt+.002, hgt-.002, d.y);
    vec3 hc = mix(uFogCol, uZenith*.5+uFogCol*.4, .35+fi*.35);
    c = mix(c, hc, msk*step(-.2,d.y));
  }
  if (d.y < 0.) c = mix(c, uFogCol, smoothstep(0.,-.05,d.y));
  gl_FragColor = vec4(c, 1.);
}`;

const SEA_F = /* glsl */`
${COMMON}
varying vec3 vW; uniform vec3 uSea, uDisc;
void main(){
  vec2 p = vW.xz + uOrigin.xz;
  vec3 V = cameraPosition - vW; float L = length(V); V/=L;
  float t = uTime;
  float fade = 1./(1.+L*.012);
  vec2 w = vec2(0);
  w += vec2(vnoise(p*.08+vec2(t*.3,t*.1)), vnoise(p*.08+vec2(5.,-t*.25)))-.5;
  w += (vec2(vnoise(p*.35+t*.6), vnoise(p*.31-t*.5+9.))-.5)*.8*fade;
  w += (vec2(vnoise(p*1.3+t), vnoise(p*1.1-t*1.2))-.5)*.5*fade*fade;
  vec3 n = normalize(vec3(w.x*.35, 1., w.y*.35));
  vec3 r = reflect(-V, n); r.y = abs(r.y);
  float f = .04+.96*pow(1.-max(dot(n,V),0.),5.);
  vec3 sky = mix(uHorizon*1.2, uZenith, pow(clamp(r.y,0.,1.),.5));
  vec3 c = mix(uSea, sky, f*.8);
  float m = max(dot(r,uMoonDir),0.);
  float glit = smoothstep(.6,.8, pow(m, 300.)*1.1 + (vnoise(p*vec2(.5,1.4)+t*1.5)-.5)*.6*pow(m,40.));
  c += uDisc*(glit*.6 + pow(m,40.)*.08);
  c += uFogGlow*pow(m,6.)*.15;
  gl_FragColor = vec4(applyFog(c, vW),1.);
}`;

const ROAD_F = /* glsl */`
${COMMON}
varying vec3 vW; varying vec3 vR; // x across, s along, lamp
uniform vec3 uLampCol; uniform float uWet; uniform float uLampGap;
float band(float x, float c, float w, float aa){ return smoothstep(w+aa, w-aa, abs(x-c)); }
void main(){
  float x = vR.x, s = vR.y;
  vec3 V = cameraPosition-vW; float L=length(V); V/=L;
  float aa = max(fwidth(x), .004), aas = max(fwidth(s), .01);
  vec2 p = vec2(x, s);
  float n1 = vnoise(p*vec2(1.2,.12)), n2 = vnoise(p*vec2(14.,5.)), n3 = vnoise(p*vec2(.35,.04));
  float nearF = 1.-smoothstep(20.,90.,L);
  vec3 alb = vec3(.04,.042,.048)*(.85+.3*n1) ;
  alb *= 1.+(n2-.5)*.35*nearF;
  float lane = fract((x+8.)/4.);
  alb *= 1.-.25*smoothstep(.18,.0,abs(abs(lane-.5)-.22))*step(abs(x),8.); // tyre polish
  float shoulder = step(8., abs(x));
  alb = mix(alb, vec3(.05,.052,.058)*(.85+.3*n2), shoulder);
  // markings
  float dash = smoothstep(.0, aas/12., fract(s/12.)) * (1.-smoothstep(.4, .4+aas/12., fract(s/12.)));
  dash = mix(dash, .4, smoothstep(1.,4.,aas));
  float paint = max(max(band(x,-4.,.08,aa), band(x,4.,.08,aa)), band(x,0.,.08,aa))*dash;
  float edge = band(abs(x), 8., .1, aa);
  vec3 pc = vec3(.42)*paint; pc = max(pc, (x<0.? vec3(.6,.42,.1): vec3(.42))*edge);
  float pm = max(paint, edge)*(.65+.35*n1);
  alb = mix(alb, pc*.8, pm);
  // cat's eyes
  float stud = band(abs(x)-4.*floor(abs(x)/4.+.5), 0., .09, aa) * (1.-smoothstep(.1,.1+aas,abs(fract(s/12.+.3)*12.-6.))) * step(abs(x),5.);
  vec3 n = vec3(0,1,0);
  vec3 col = alb*(uSkyCol*1.1 + uMoonCol*(.25+max(uMoonDir.y,0.))*.7);
  vec3 li = lights(vW, n, .6);
  col += alb*li*1.5 + pc*min(li,vec3(2.))*.12;
  // street lamps repeat along the right edge
  float lampK = vR.z;
  if (lampK > .01) {
    float ls = mod(s, uLampGap) - uLampGap*.5;
    float d = length(vec2((x-8.)*.8, ls*.55));
    float pool = smoothstep(16., 0., d);
    col += (alb*5. + pc*.25) * uLampCol * pool*pool * lampK;
  }
  // wet sheen
  float wet = uWet*(.35+.65*smoothstep(.3,.7,n3*.7+n1*.3))*(1.-shoulder*.7);
  vec3 pn = normalize(vec3((n2-.5)*.03*nearF+(n1-.5)*.03, 1., (n1-.5)*.015));
  vec3 r = reflect(-V, pn);
  float f = .03+.97*pow(1.-max(dot(pn,V),0.),5.);
  col += mix(uFogCol, uZenith, .3)*f*(.25+.6*wet)*1.4 + uFogGlow*pow(max(dot(r,uMoonDir),0.),8.)*f*wet;
  col += uMoonCol*pow(max(dot(r,uMoonDir),0.),120.)*(.1+wet)*.25;
  // stretched reflections of nearby lights
  for (int i=0;i<NL;i++){
    vec3 d = uLP[i].xyz - vW; float rr = uLP[i].w*2.2; float dl = length(d);
    if (dl > rr) continue;
    vec3 l = d/dl; vec3 hv = normalize(l+V);
    vec3 fw = normalize(vec3(V.x,0.,V.z)); vec3 sd = vec3(-fw.z,0.,fw.x);
    float a = dot(hv,sd), b = dot(hv,fw);
    float spec = exp(-a*a*1400.)*exp(-b*b*10.)*(.6+.8*n2);
    float att = 1.-dl/rr;
    col += uLC[i]*spec*att*(.3+wet)*.45*smoothstep(1.,3.,dl);
  }
  col += vec3(1.,.8,.5)*stud*(.4+length(li)*2.)*nearF;
  if (uOther > 0.) {
    float grid = max(band(fract(x/2.)*2., 1., .03, aa), band(fract(s/8.)*8., 4., .08, aas));
    col = mix(col, vec3(.01,0.,0.) + vec3(1.,.08,.1)*(grid*.8+pm*3.+edge*3.), uOther);
  }
  gl_FragColor = vec4(applyFog(col, vW), 1.);
}`;

export class World {
  constructor(scene, shared, q) {
    this.scene = scene; this.S = shared; this.q = q;
    this.chunks = new Map(); this.marks = new Map();
    this.origin = 0; // world z offset: render z = -s + origin
    this.root = new THREE.Group(); scene.add(this.root);
    const nl = q.lights;
    this.terrainMat = surface(shared, { nl: Math.min(nl, 4), hatch: false, defines: { TERRAIN: 1 }, side: THREE.DoubleSide });
    this.propMat = surface(shared, { nl: Math.min(nl, 4), hatch: false, side: THREE.DoubleSide, defines: { SWAY: 1 } });
    this.propMat.uniforms.uSway.value = 0.25;
    this.hardMat = surface(shared, { nl: Math.min(nl, 6), hatch: false, side: THREE.DoubleSide });
    this.look = S.mixLook(S.LOOKS[0], S.LOOKS[0], 0);

    this.roadMat = new THREE.ShaderMaterial({
      defines: { NL: nl }, extensions: {},
      uniforms: { ...shared, uWet: { value: 0.6 }, uLampGap: { value: 64 } },
      vertexShader: `attribute vec3 rd; varying vec3 vW; varying vec3 vR; void main(){ vR=rd; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: ROAD_F,
    });
    this.skyU = { ...shared, uDisc: { value: new THREE.Vector3() }, uSkyP: { value: new THREE.Vector4() }, uBolt: { value: 0 }, uBoltDir: { value: new THREE.Vector3(0, 0.3, -1).normalize() } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), new THREE.ShaderMaterial({
      defines: { NL: 0 }, uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, depthTest: true,
      vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position=p.xyww; }`, fragmentShader: SKY_F,
    }));
    this.sky.frustumCulled = false; this.sky.renderOrder = 10; scene.add(this.sky);
    this.seaU = { ...shared, uSea: { value: new THREE.Vector3() }, uDisc: this.skyU.uDisc };
    const sg = new THREE.RingGeometry(1, 5000, 32, 24); sg.rotateX(-Math.PI / 2);
    { const a = sg.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i), r = Math.hypot(x, z), t = (r - 1) / 4999, nr = t < 1e-6 ? 0 : 4 * Math.pow(1250, t); a.setXYZ(i, x / r * nr, 0, z / r * nr); } }
    this.sea = new THREE.Mesh(sg, new THREE.ShaderMaterial({ defines: { NL: 0 }, uniforms: this.seaU,
      vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: SEA_F }));
    this.sea.frustumCulled = false; this.sea.renderOrder = 5; scene.add(this.sea);

    const lod = q.detail;
    this.geo = {
      palm: [S.palmGeo(1, lod), S.palmGeo(8, lod)], cypress: [S.cypressGeo(2, lod), S.cypressGeo(5, lod)], pine: [S.pineGeo(3, lod), S.pineGeo(9, lod)],
      bush: [S.bushGeo(4)], rock: [S.rockGeo(5, 1, 7), S.rockGeo(6, 1.3, 7)], stack: [S.rockGeo(7, 2.0, 11), S.rockGeo(12, 1.5, 11)],
      lamp: [S.lampGeo()], pole: [S.poleGeo()], post: [S.postGeo()], chevron: [S.chevronGeo()],
      house: [S.houseGeo(6, true), S.houseGeo(16, true)], villa: [S.houseGeo(21, false), S.houseGeo(22, false)], tower: [S.towerGeo()],
    };
    this.signTex = S.signAtlas(); this.roadTex = S.roadSignAtlas();
    const signMat = (tex, k) => new THREE.ShaderMaterial({ defines: { NL: 0 }, uniforms: { ...shared, map: { value: tex }, uK: { value: k } }, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `${COMMON} uniform sampler2D map; uniform float uK; varying vec2 vUv; varying vec3 vW; void main(){ gl_FragColor=vec4(applyFog(texture2D(map,vUv).rgb*uK, vW),1.); }` });
    this.neonMat = signMat(this.signTex, 2.6); this.hwyMat = signMat(this.roadTex, 0.55);
    this.view = q.view;
  }

  // road space -> render space
  toWorld(s, x, y, out) {
    centre(s, _c);
    const sl = slopeX(s), inv = 1 / Math.sqrt(1 + sl * sl);
    return out.set(_c[0] + x * inv, _c[1] + y, -s + this.origin + x * sl * inv);
  }
  yaw(s) { return -Math.atan(slopeX(s)); }

  setLook(L, other) {
    const S_ = this.S, set = (u, a) => u.value.set(a[0], a[1], a[2]);
    set(S_.uMoonCol, L.moon); set(S_.uSkyCol, L.sky); set(S_.uGroundCol, L.ground); set(S_.uFogCol, L.fog); set(S_.uFogGlow, L.fogGlow);
    set(S_.uZenith, L.zenith); set(S_.uHorizon, L.horizon); set(S_.uLampCol, L.lamp);
    S_.uMoonDir.value.set(...L.moonDir).normalize();
    S_.uFog.value.set(L.fogD * (this.q.fogK || 1), L.mist);
    S_.uOther.value = other;
    set(this.skyU.uDisc, L.moonDisc); set(this.seaU.uSea, L.sea);
    this.skyU.uSkyP.value.set(L.moonSize, L.cloud, L.stars, other);
    this.terrainMat.uniforms.uRim.value.set(L.fogGlow[0] * 0.15, L.fogGlow[1] * 0.15, L.fogGlow[2] * 0.15);
  }

  rebase(s) {
    const o = Math.round(s / 2048) * 2048;
    if (o === this.origin && this.based) return false;
    this.origin = o; this.based = true;
    this.S.uOrigin.value.set(0, 0, -o);
    for (const c of this.chunks.values()) c.g.position.z = -c.s0 + o;
    for (const m of this.marks.values()) m.g.position.z = -m.s + o;
    return true;
  }

  update(s, cam, budget = 1) {
    this.rebase(s);
    const k0 = Math.floor((s - 200) / CHUNK), k1 = Math.floor((s + this.view) / CHUNK);
    for (const [k, c] of this.chunks) if (k < k0 - 1 || k > k1 + 1) { this.drop(c); this.chunks.delete(k); }
    let built = 0;
    const kc = Math.floor(s / CHUNK);
    const order = [];
    for (let k = k0; k <= k1; k++) if (!this.chunks.has(k)) order.push(k);
    order.sort((a, b) => Math.abs(a - kc) - Math.abs(b - kc));
    for (const k of order) {
      if (built >= budget && Math.abs(k - kc) > 1) break;
      this.chunks.set(k, this.build(k)); built++;
    }
    // landmarks
    const n = chapterAt(s), want = new Set();
    for (let i = Math.max(0, n - 1); i <= n + 1; i++) for (const l of landmarks(i)) {
      if (l.s < s - 500 || l.s > s + 2600) continue;
      const key = l.kind + l.s; want.add(key);
      if (!this.marks.has(key)) this.marks.set(key, this.mark(l));
    }
    for (const [key, m] of this.marks) if (!want.has(key)) { this.root.remove(m.g); this.marks.delete(key); }
    const t = this.S.uTime.value;
    for (const m of this.marks.values()) { if (m.spin) m.spin.rotation.z = t * 0.12; if (m.beam) m.beam.rotation.y = t * 0.7; }
    this.sea.position.set(cam.position.x, 0, cam.position.z);
    return order.length - built;
  }
  clear() { for (const c of this.chunks.values()) this.drop(c); this.chunks.clear(); }
  drop(c) { this.root.remove(c.g); for (const g of c.own) g.dispose(); for (const m of c.inst) m.dispose(); }

  mark(l) {
    const g = new THREE.Group(), m = { g, s: l.s };
    centre(l.s, _c);
    if (l.kind === 'pier') {
      this.pierG ||= S.pierGeo(); this.wheelG ||= S.ferrisGeo();
      const p = new THREE.Mesh(this.pierG, this.hardMat); g.add(p);
      m.spin = new THREE.Mesh(this.wheelG, this.hardMat); m.spin.position.set(...S.WHEEL_AT); g.add(m.spin);
      g.position.set(_c[0] - EDGE - 1, _c[1] - 0.3, -l.s + this.origin);
    } else {
      this.lightG ||= S.lighthouseGeo();
      g.add(new THREE.Mesh(this.lightG, this.hardMat));
      if (!this.beamG) {
        const bg = new THREE.CylinderGeometry(1.5, 26, 420, 16, 1, true); bg.translate(0, -210, 0); bg.rotateZ(Math.PI / 2);
        this.beamG = bg;
        this.beamM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uFog: this.S.uFog },
          vertexShader: `varying float vT; varying vec3 vN; varying vec3 vV; void main(){ vT=position.x/420.; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
          fragmentShader: `varying float vT; varying vec3 vN; varying vec3 vV; void main(){ float e=pow(abs(dot(normalize(vN),normalize(vV))),2.); gl_FragColor=vec4(vec3(1.,.92,.8)*e*(1.-vT)*(1.-vT)*.22,1.); }` });
      }
      m.beam = new THREE.Group(); m.beam.position.y = 38.8;
      const b1 = new THREE.Mesh(this.beamG, this.beamM), b2 = new THREE.Mesh(this.beamG, this.beamM); b2.rotation.y = Math.PI;
      m.beam.add(b1, b2); g.add(m.beam);
      g.position.set(_c[0] + l.x, 0, -l.s + this.origin);
    }
    this.root.add(g);
    return m;
  }

  build(k) {
    const s0 = k * CHUNK, g = new THREE.Group(), own = [], inst = [];
    g.position.z = -s0 + this.origin;
    const n = chapterAt(s0 + CHUNK / 2), ci = ((n % 5) + 5) % 5;
    const r = rng(hash(k, 1234));
    const step = this.q.detail ? 8 : 16;
    const rowsN = CHUNK / step;
    const ctxs = [];
    for (let i = 0; i <= rowsN; i++) { const C = ctxAt(s0 + i * step); const sl = slopeX(C.s); C.inv = 1 / Math.sqrt(1 + sl * sl); C.sl = sl; ctxs.push(C); }
    const P = (C, x, y) => [C.cx + x * C.inv, y, -(C.s - s0) + x * C.sl * C.inv];
    const lookA = S.LOOKS[ci];
    const lampOn = c => S.LOOKS[c].lamps;

    // ---- road
    {
      const xs = [-EDGE, -HALF_ROAD, 0, HALF_ROAD, EDGE], pos = [], rd = [], idx = [];
      const fine = 4, N = CHUNK / fine;
      for (let i = 0; i <= N; i++) {
        const s = s0 + i * fine; centre(s, _c); const sl = slopeX(s), C = { cx: _c[0], cy: _c[1], s, sl, inv: 1 / Math.sqrt(1 + sl * sl) };
        const b = blendAt(s, 200), lk = lampOn(b.a) + (lampOn(b.b) - lampOn(b.a)) * b.t;
        for (const x of xs) { pos.push(...P(C, x, C.cy)); rd.push(x, s - Math.floor(s0 / 1920) * 1920, lk > 0.4 ? 1 : 0); }
      }
      for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) { const a = i * 5 + j, b = a + 5; idx.push(a, a + 1, b + 1, a, b + 1, b); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('rd', new THREE.Float32BufferAttribute(rd, 3));
      geo.setIndex(idx); geo.computeBoundingSphere(); own.push(geo);
      g.add(new THREE.Mesh(geo, this.roadMat));
    }
    // ---- terrain, one strip each side
    const cols = this.q.detail ? [-260, -180, -130, -100, -80, -64, -52, -42, -34, -27, -21, -16, -12, -8, -5, -2.5, 0] : [-220, -120, -70, -45, -28, -16, -8, -3, 0];
    const rcols = this.q.detail ? [0, 3, 6, 10, 15, 21, 28, 37, 48, 62, 80, 100, 125, 155, 195, 245, 310, 400, 520, 700] : [0, 6, 14, 26, 45, 75, 120, 190, 300, 480, 700];
    for (const side of [-1, 1]) {
      const kit = new Kit(); const cs = side < 0 ? cols : rcols;
      const grid = [], colors = [];
      for (let i = 0; i <= rowsN; i++) {
        const C = ctxs[i], row = [], cr = [];
        const b = blendAt(C.s, 400), A = S.LOOKS[b.a], B = S.LOOKS[b.b];
        const land = mix3(A.land, B.land, b.t), rock = mix3(A.rock, B.rock, b.t), sand = mix3(A.sand, B.sand, b.t);
        for (const d0 of cs) {
          const x = side * EDGE + d0, y = groundY(x, C) - (d0 === 0 ? 0.02 : 0);
          // far columns ignore road twist so strips never fold
          const tw = 1 - sm(30, 200, Math.abs(d0));
          row.push([C.cx + x * (1 + (C.inv - 1) * tw), y, -(C.s - s0) + x * C.sl * C.inv * tw]);
          const y2 = groundY(x + side * 4, C), steep = sm(0.5, 1.3, Math.abs(y2 - y) / 4);
          let col = mix3(land, rock, steep);
          if (side < 0) col = mix3(col, sand, (1 - sm(1, 5, y)) * (1 - steep * 0.6));
          cr.push(mul3(col, 0.75 + 0.3 * vn(x / 9, C.s / 9)));
        }
        grid.push(row); colors.push(cr);
      }
      kit.grid(grid, { colorAt: (j, i) => colors[j][i] });
      const geo = kit.geometry(); own.push(geo);
      const mesh = new THREE.Mesh(geo, this.terrainMat); g.add(mesh);
    }

    // ---- built structures merged into one mesh
    const kit = new Kit();
    const signs = { neon: [], hwy: [] };
    const anyBridge = ctxs.some(C => C.br > 0);
    // guardrail on the ocean side, and both sides on bridges
    const rail = (x, h = 0.75) => {
      for (let i = 0; i < rowsN; i++) {
        const A = ctxs[i], B = ctxs[i + 1];
        
        kit.mat([0.22, 0.24, 0.28], 0.6);
        kit.quad(P(A, x, A.cy + h - 0.3), P(B, x, B.cy + h - 0.3), P(B, x, B.cy + h), P(A, x, A.cy + h));
        if (i % 1 === 0) { const q = P(A, x + Math.sign(x) * 0.1, A.cy); kit.mat([0.12, 0.12, 0.14], 0.3); kit.box(q[0], q[1] + h / 2 - 0.1, q[2], 0.14, h + 0.2, 0.14); }
      }
    };
    if (anyBridge) this.bridge(kit, ctxs, P, s0);
    else {
      rail(-EDGE - 0.4);
      if (ci === 4 || ci === 0) rail(EDGE + 0.4);
    }
    // retaining edge under the road
    kit.mat([0.08, 0.085, 0.1], 0.1);
    for (let i = 0; i < rowsN; i++) for (const sd of [-1, 1]) {
      const A = ctxs[i], B = ctxs[i + 1], dpt = anyBridge ? 1.6 : 0.5;
      kit.quad(P(A, sd * EDGE, A.cy - dpt), P(B, sd * EDGE, B.cy - dpt), P(B, sd * EDGE, B.cy), P(A, sd * EDGE, A.cy));
    }

    // ---- instanced props
    const bag = new Map();
    const put = (kind, s, x, { y = null, sc = 1, ry = r() * 6.28, sy = 1, v = null, sink = 0 } = {}) => {
      const C = ctxAt(s), sl = slopeX(s); C.sl = sl; C.inv = 1 / Math.sqrt(1 + sl * sl);
      const gy = y ?? groundY(x, C);
      const list = this.geo[kind], vi = v ?? Math.floor(r() * list.length);
      const key = kind + vi; if (!bag.has(key)) bag.set(key, { geo: list[vi], kind, m: [] });
      const tw = 1 - sm(30, 200, Math.max(0, Math.abs(x) - EDGE));
      const px = C.cx + x * (1 + (C.inv - 1) * tw), pz = -(s - s0) + x * sl * C.inv * tw;
      bag.get(key).m.push(new THREE.Matrix4().compose(new THREE.Vector3(px, gy - sink, pz), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(sc, sc * sy, sc)));
      return [px, gy, pz];
    };
    const dens = this.q.props;
    const cnt = n0 => Math.round(n0 * dens);
    const rs = () => s0 + r() * CHUNK;
    const face = s => this.yaw(s);

    if (!anyBridge) {
      // lamps and poles give the eye its metronome
      const lampsHere = lookA.lamps > 0.4;
      if (lampsHere) for (let s = Math.ceil((s0 - 32) / 64) * 64 + 32; s < s0 + CHUNK; s += 64) put('lamp', s, EDGE + 1.2, { ry: face(s), y: centre(s, _c)[1] - 0.2 });
      if (ci === 1 || ci === 2 || ci === 3) {
        let prev = null;
        for (let s = Math.ceil(s0 / 40) * 40 - 40; s < s0 + CHUNK; s += 40) {
          const x = EDGE + 4, C = ctxAt(s), y = groundY(x, C);
          if (bridgeAt(s) > 0) { prev = null; continue; }
          let q;
          if (s >= s0) q = put('pole', s, x, { ry: face(s), y }); else { const sl = slopeX(s), inv = 1 / Math.sqrt(1 + sl * sl); q = [C.cx + x * inv, y, -(s - s0) + x * sl * inv]; }
          if (prev) { kit.mat([0.01, 0.01, 0.012]); for (const o of [-1.1, 1.1]) for (let j = 0; j < 4; j++) {
            const f = t => [prev[0] + (q[0] - prev[0]) * t + o, prev[1] + (q[1] - prev[1]) * t + 9.3 - Math.sin(t * Math.PI) * 1.1, prev[2] + (q[2] - prev[2]) * t];
            const a = f(j / 4), b = f(j / 4 + 0.25); kit.quad(a, b, [b[0], b[1] + 0.06, b[2]], [a[0], a[1] + 0.06, a[2]]);
          } }
          prev = q;
        }
      }
      for (let s = s0; s < s0 + CHUNK; s += 16) {
        const cv = curvature(s);
        if (Math.abs(cv) > 0.0011 && this.q.detail >= 0) { if ((s / 16) % 2 === 0) put('chevron', s, (cv > 0 ? -1 : 1) * (EDGE + 1.0), { ry: face(s) + (cv > 0 ? 0 : 0), y: centre(s, _c)[1], v: 0 }); }
        else put('post', s, EDGE + 0.8, { ry: face(s), y: centre(s, _c)[1] - 0.1 });
      }
    }
    const clearL = s => ctxs[Math.min(rowsN, Math.max(0, Math.round((s - s0) / step)))].pier < 0.05;

    if (!anyBridge) switch (ci) {
      case 0: {
        for (let s = s0 + 5; s < s0 + CHUNK; s += 20 / Math.max(0.5, dens)) { put('palm', s + r() * 4, EDGE + 4 + r() * 2, { sc: 0.8 + r() * 0.4 }); if (r() < 0.6 && clearL(s)) put('palm', s + 10, -EDGE - 3.5 - r() * 2, { sc: 0.8 + r() * 0.4 }); }
        const town = hashf(Math.floor(k / 3), 5) < 0.6;
        for (let s = s0 + 10; s < s0 + CHUNK; s += 26) {
          if (town && r() < 0.8) put('villa', s, EDGE + 16 + r() * 6, { ry: face(s), sc: 1 });
          if (!town && r() < 0.55 && clearL(s)) put('house', s, -EDGE - 16, { ry: face(s), y: centre(s, _c)[1] - 3.5 });
        }
        if (r() < 0.5 && clearL(s0 + 80)) put('tower', s0 + 80, -EDGE - 26, { ry: 0.3 });
        for (let i = 0; i < cnt(14); i++) put(r() < 0.5 ? 'bush' : 'palm', rs(), EDGE + 30 + r() * 120, { sc: 1 + r() });
        for (let i = 0; i < cnt(5); i++) put('villa', rs(), EDGE + 60 + r() * 150, { ry: r() * 3, sc: 1.2 });
        if (k % 2 === 0) this.neon(kit, signs, put, s0 + 60 + r() * 40, EDGE + 6, Math.floor(r() * 8), P);
        break;
      }
      case 1: {
        for (let i = 0; i < cnt(5); i++) { const s = rs(); put('stack', s, -EDGE - 60 - r() * 160, { y: -4, sc: 8 + r() * 16, sy: 0.8 + r() * 0.8 }); }
        for (let i = 0; i < cnt(10); i++) put('rock', rs(), -EDGE - 8 - r() * 40, { sc: 2 + r() * 5, sink: 1 });
        for (let i = 0; i < cnt(8); i++) { const sc = 1.2 + r() * 2.5; put('rock', rs(), EDGE + 5 + r() * 14, { sc, sink: sc * 0.5 }); }
        for (let i = 0; i < cnt(22); i++) put('bush', rs(), EDGE + 4 + r() * 50, { sc: 0.8 + r() * 1.0, sink: 0.5 });
        for (let i = 0; i < cnt(6); i++) put('bush', rs(), -EDGE - 3 - r() * 6, { sc: 0.7 + r() * 0.6 });
        break;
      }
      case 2: {
        for (let i = 0; i < cnt(4); i++) put('stack', rs(), -EDGE - 70 - r() * 200, { y: -5, sc: 10 + r() * 22, sy: 1 + r() });
        for (let i = 0; i < cnt(30); i++) put(r() < 0.6 ? 'pine' : 'cypress', rs(), EDGE + 10 + r() * 160, { sc: 0.9 + r() * 0.9, sink: 0.5 });
        for (let i = 0; i < cnt(10); i++) put('bush', rs(), EDGE + 3 + r() * 10, { sc: 0.7 + r() * 0.7, sink: 0.5 });
        break;
      }
      case 3: {
        for (let i = 0; i < cnt(14); i++) { const left = r() < 0.3; put('cypress', rs(), left ? -EDGE - 7 - r() * 8 : EDGE + 9 + r() * 30, { sc: left ? 0.8 + r() * 0.3 : 1 + r() * 0.6, ry: left ? 2.6 + r() : (r() - 0.5) * 1.2, sink: 0.5 }); }
        for (let i = 0; i < cnt(40); i++) put('pine', rs(), EDGE + 25 + r() * 150, { sc: 1.1 + r() * 1.0, sink: 1 });
        for (let i = 0; i < cnt(14); i++) put('bush', rs(), EDGE + 4 + r() * 30, { sc: 1 + r() });
        break;
      }
      default: {
        for (let s = s0; s < s0 + CHUNK; s += 32 / Math.max(0.5, dens)) put('palm', s + r() * 6, (r() < 0.5 ? -1 : 1) * (EDGE + 5 + r() * 8), { sc: 0.9 + r() * 0.5 });
        for (let i = 0; i < cnt(16); i++) put(r() < 0.5 ? 'pine' : 'cypress', rs(), EDGE + 25 + r() * 140, { sc: 1 + r() });
        for (let i = 0; i < cnt(10); i++) put('rock', rs(), -EDGE - 10 - r() * 50, { sc: 2 + r() * 6, sink: 1 });
        for (let i = 0; i < cnt(3); i++) put('stack', rs(), -EDGE - 90 - r() * 150, { y: -4, sc: 10 + r() * 14 });
        if (k % 3 === 0) this.neon(kit, signs, put, s0 + 80, EDGE + 7, [5, 6, 0][Math.abs(k / 3) % 3 | 0], P);
        if (r() < 0.5) put('villa', rs(), EDGE + 22, { ry: 0 });
      }
    }
    // overhead gantries and roadside route signs
    if (!anyBridge && ((k % 5) + 5) % 5 === 2) {
      const into = s0 - chapterStart(n);
      const idx = ci === 4 ? (into > CHAPTERS[4].len - 1500 ? 7 : 4) : (k % 2 ? ci : [5, 1, 2, 6][ci]);
      this.gantry(kit, signs, s0 + 80, idx, ci === 0 || ci === 4 || ci === 3);
    }

    for (const b of bag.values()) {
      const soft = ['palm', 'cypress', 'pine', 'bush'].includes(b.kind);
      const im = new THREE.InstancedMesh(b.geo, soft ? this.propMat : this.hardMat, b.m.length);
      b.m.forEach((m, i) => im.setMatrixAt(i, m));
      im.computeBoundingSphere(); g.add(im); inst.push(im);
    }
    if (kit.count) { const geo = kit.geometry(); own.push(geo); g.add(new THREE.Mesh(geo, this.hardMat)); }
    for (const [key, mat] of [['neon', this.neonMat], ['hwy', this.hwyMat]]) if (signs[key].length) {
      const pos = [], uv = [];
      for (const q of signs[key]) for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...q.p[i]); uv.push(...q.uv[i]); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.computeBoundingSphere(); own.push(geo); g.add(new THREE.Mesh(geo, mat));
    }
    this.root.add(g);
    return { g, s0, own, inst };
  }

  local(s, x, y, s0) { centre(s, _c); const sl = slopeX(s), inv = 1 / Math.sqrt(1 + sl * sl); return [(_c[0] + x * inv), _c[1] + y, -(s - s0) + x * sl * inv]; }
  signQuad(list, c, w, h, ry, i) {
    const dx = Math.cos(ry) * w / 2, dz = -Math.sin(ry) * w / 2;
    const u0 = (i % 2) * 0.5, v1 = 1 - Math.floor(i / 2) * 0.25, v0 = v1 - 0.25;
    list.push({ p: [[c[0] - dx, c[1] - h / 2, c[2] - dz], [c[0] + dx, c[1] + -h / 2, c[2] + dz], [c[0] + dx, c[1] + h / 2, c[2] + dz], [c[0] - dx, c[1] + h / 2, c[2] - dz]], uv: [[u0, v0], [u0 + 0.5, v0], [u0 + 0.5, v1], [u0, v1]] });
  }
  neon(kit, signs, put, s, x, i) {
    const s0 = Math.floor(s / CHUNK) * CHUNK, c = this.local(s, x, 0, s0), ry = this.yaw(s) - 0.45;
    kit.mat([0.1, 0.1, 0.12], 0.4); kit.cyl(c[0], c[1] - 3, c[2], 0.25, 0.2, 11, 6, false);
    kit.push(c[0], c[1] + 9, c[2], ry); kit.mat([0.03, 0.03, 0.04], 0.3); kit.box(0, 0, -0.2, 7.4, 3.9, 0.3); kit.pop();
    this.signQuad(signs.neon, [c[0], c[1] + 9, c[2]], 7, 3.5, ry, i);
  }
  gantry(kit, signs, s, i, over) {
    const s0 = Math.floor(s / CHUNK) * CHUNK, ry = this.yaw(s);
    kit.mat([0.2, 0.22, 0.25], 0.5);
    if (over) {
      const a = this.local(s, -EDGE - 1, 0, s0), b = this.local(s, EDGE + 1, 0, s0), m = this.local(s, 0, 0, s0);
      for (const q of [a, b]) kit.box(q[0], q[1] + 4, q[2], 0.5, 10, 0.5);
      kit.push(m[0], m[1] + 8.6, m[2], ry); kit.box(0, 0, -0.4, EDGE * 2 + 2.5, 0.7, 0.6); kit.box(0, -1.2, -0.4, EDGE * 2 + 2, 0.25, 0.3); kit.pop();
      for (const [x, j] of [[-4.5, i], [4.5, i === 4 || i === 7 ? i : (i + 5) % 8 === 7 ? 5 : [6, 5, 3, 5][i % 4]]]) {
        const c = this.local(s, x, 8.2, s0); this.signQuad(signs.hwy, c, 7, 3.5, ry, j);
      }
    } else {
      const c = this.local(s, EDGE + 4.5, 0, s0);
      kit.push(c[0], c[1], c[2], ry - 0.15); kit.box(-2, 1.5, -0.1, 0.2, 6, 0.2); kit.box(2, 1.5, -0.1, 0.2, 6, 0.2); kit.pop();
      this.signQuad(signs.hwy, [c[0], c[1] + 4.2, c[2]], 6, 3, ry - 0.15, i);
    }
  }

  // Concrete open-spandrel arch in the manner of the Big Sur bridges.
  bridge(kit, ctxs, P, s0) {
    const n = chapterAt(s0 + 1), base = chapterStart(n);
    const CON = [0.2, 0.2, 0.24];
    for (let i = 0; i < ctxs.length - 1; i++) {
      const A = ctxs[i], B = ctxs[i + 1];
      if (A.br <= 0 && B.br <= 0) continue;
      for (const sd of [-1, 1]) {
        const x = sd * (EDGE + 0.2);
        kit.mat(CON, 0.1);
        kit.quad(P(A, x, A.cy - 1.8), P(B, x, B.cy - 1.8), P(B, x, B.cy + 0.5), P(A, x, A.cy + 0.5));
        kit.quad(P(A, x, A.cy + 1.0), P(B, x, B.cy + 1.0), P(B, x, B.cy + 1.25), P(A, x, A.cy + 1.25));
        kit.quad(P(A, x, A.cy + 1.25), P(B, x, B.cy + 1.25), P(B, x + sd * 0.4, B.cy + 1.25), P(A, x + sd * 0.4, A.cy + 1.25));
        for (let j = 0; j < 4; j++) { const t = j / 4, q = P(A, x, A.cy), q2 = P(B, x, B.cy); kit.box(q[0] + (q2[0] - q[0]) * t, q[1] + (q2[1] - q[1]) * t + 0.75, q[2] + (q2[2] - q[2]) * t, 0.25, 0.5, 0.25); }
      }
      kit.mat(mul3(CON, 0.5)); kit.quad(P(A, -EDGE, A.cy - 1.8), P(B, -EDGE, B.cy - 1.8), P(B, EDGE, B.cy - 1.8), P(A, EDGE, A.cy - 1.8));
    }
    for (const bc of BRIDGES) {
      const c = base + bc, span = 120;
      if (c + 200 < s0 || c - 200 > s0 + CHUNK) continue;
      const at = (s, x, y) => this.local(s, x, y, s0);
      const archY = u => -4 - 46 * u * u;
      for (let s = c - 192; s < c + 192; s += 8) {
        if (s < s0 || s >= s0 + CHUNK) continue;
        const u0 = (s - c) / span, u1 = (s + 8 - c) / span;
        kit.mat(CON, 0.1);
        for (const sd of [-1, 1]) {
          const x = sd * 7;
          if (Math.abs(u0) <= 1.001 && Math.abs(u1) <= 1.001) {
            const a = at(s, x, archY(u0)), b = at(s + 8, x, archY(u1));
            for (const o of [-1, 1]) kit.quad([a[0] + o, a[1] - 3, a[2]], [b[0] + o, b[1] - 3, b[2]], [b[0] + o, b[1] + 0.5, b[2]], [a[0] + o, a[1] + 0.5, a[2]]);
            kit.quad([a[0] - 1, a[1] + 0.5, a[2]], [b[0] - 1, b[1] + 0.5, b[2]], [b[0] + 1, b[1] + 0.5, b[2]], [a[0] + 1, a[1] + 0.5, a[2]]);
            const top = at(s, x, -1.8); kit.box(a[0], (a[1] + top[1]) / 2, a[2], 1.1, top[1] - a[1], 1.1);
          } else if (Math.abs(u0) > 1 && (s - c) % 24 === 0 && bridgeAt(s) > 0.3) {
            const top = at(s, x, -1.8); kit.box(top[0], top[1] / 2 - 4, top[2], 1.8, top[1] + 8, 1.8);
          }
        }
        if (Math.abs(Math.abs(s - c) - span) < 4) for (const sd of [-1, 1]) { const top = at(s, sd * (EDGE + 1.6), 0); kit.push(top[0], 0, top[2], this.yaw(s)); kit.box(0, top[1] / 2 - 4, 0, 3, top[1] + 8, 4.5); kit.box(0, top[1] + 1.2, 0, 1.6, 2.4, 2.4, { tx: 0.8, tz: 0.8 }); kit.mat([1, 0.85, 0.7], 0, 4); kit.box(0, top[1] + 2.7, 0, 0.6, 0.6, 0.6); kit.mat(CON, 0.1); kit.pop(); }
      }
    }
  }
}
const UP = new THREE.Vector3(0, 1, 0);
