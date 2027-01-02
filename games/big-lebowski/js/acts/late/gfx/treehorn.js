// Nails in the brace, the tossed blanket, and Treehorn's glowing pool.
import { bag, rnd, instances, keyLight, pinHead, puff } from './common.js';
import { loadPoses } from './poses.js';
import { K } from '../tuning.js';

const POOL_V = `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const POOL_F = `uniform float uT; uniform vec4 uR; varying vec3 vW;
float caustic(vec2 p, float t){
  vec2 i = p; float c = 1.; float k = .005;
  for (int n = 0; n < 4; n++) { float tt = t * (1. - 3.5 / float(n + 1)); i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x)); c += 1. / length(vec2(p.x / (sin(i.x + tt) / k), p.y / (cos(i.y + tt) / k))); }
  c /= 4.; c = 1.17 - pow(c, 1.4); return pow(abs(c), 8.);
}
void main(){
  vec3 V = normalize(cameraPosition - vW);
  vec2 p = vW.xz;
  vec3 N = normalize(vec3(sin(p.x * 3.1 + uT * 1.3) * .03 + sin(p.y * 5.3 - uT) * .02, 1., cos(p.y * 2.7 + uT * 1.1) * .03 + sin(p.x * 6.1 + uT * 1.7) * .02));
  float F = .04 + .96 * pow(1. - max(dot(N, V), 0.), 5.);
  vec2 q = p - V.xz / max(V.y, .25) * 1.2;
  float c = clamp(caustic(mod(q * 2.2, 6.283) - 250., uT * .5), 0., 2.);
  float e = min(min(p.x - uR.x, uR.z - p.x), min(p.y - uR.y, uR.w - p.y));
  vec3 body = mix(vec3(.01, .16, .26), vec3(.02, .34, .46), smoothstep(0., 2., e)) * (.85 + .15 * sin(p.x * 1.05)) + vec3(.25, .65, .75) * c * .4;
  vec3 R = reflect(-V, N);
  vec2 cell = abs(fract((p + R.xz / max(R.y, .1) * 5.) / 3.2) - .5);
  vec3 refl = vec3(.16, .09, .04) + vec3(2., 1.4, .8) * smoothstep(.06, 0., length(cell));
  gl_FragColor = vec4(mix(body, refl, clamp(F, 0., .7)), .92);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export default function (S, g) {
  const { THREE, lit, canvasTex } = S.kit, B = bag(S), id = g.sc.id;
  let nails, blanket, pool, phone = null; const M = new THREE.Matrix4();
  return {
    async load() {
      await loadPoses(S);
      if (id === 'door') { nails = B.add(instances(S, 'late_nail', K.nails)); }
      if (id === 'beach') {
        const t = canvasTex(256, 256, (c) => { c.fillStyle = '#e8dcc0'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 8; i++) { c.fillStyle = 'rgba(170,40,40,.5)'; c.fillRect(i * 32, 0, 16, 256); c.fillRect(0, i * 32, 256, 16); } c.fillStyle = 'rgba(40,60,120,.35)'; c.fillRect(0, 120, 256, 16); });
        const geo = new THREE.PlaneGeometry(2.8, 2.8, 12, 12).rotateX(-Math.PI / 2);
        blanket = B.add(new THREE.Mesh(geo, lit('#ffffff', { map: t, side: THREE.DoubleSide, roughness: 0.9, emissive: new THREE.Color(0.12, 0.06, 0.03), emissiveMap: t })));
        blanket.frustumCulled = false; blanket.castShadow = true;
      }
      if (id === 'house' && g.x.pool) {
        const [x0, z0, x1, z1, y] = g.x.pool;
        pool = B.add(new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ vertexShader: POOL_V, fragmentShader: POOL_F, transparent: true, uniforms: { uT: { value: 0 }, uR: { value: new THREE.Vector4(x0, z0, x1, z1) } } })));
        pool.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
      }
    },
    update(dt) {
      if (nails) {
        const D = g.vars.brace, p = (g.vars.nails || 0) * K.nails;
        for (let i = 0; i < K.nails; i++) {
          const u = Math.min(1, Math.max(0, p - i)), [x, y, z] = g.up(D, -0.4 + i * 0.18, D.top + (1 - u) * 0.07, D.pz);
          nails.userData.set(i, M.makeScale(1.8, 1.5, 1.8).setPosition(x, y, z));
        }
        nails.userData.flush();
        const f = S.fig('me');
        if (f && !!g.me.v.phone !== !!phone) {
          if (phone) { f.hold('late_phone', null); phone = null; }
          else { phone = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.06), lit('#c8b898')); f.hold('late_phone', phone, 'handL', [0.08, -0.05, 0], [0, 0, 0]); }
        }
      }
      if (blanket && g.vars.toss) {
        const [x, y, z] = g.vars.tossAt, T = g.vars.toss, a = blanket.geometry.attributes.position, t = g.time;
        const lift = 0.95 + T.k * 0.7, sag = 0.35 * (1 - Math.min(1, T.h * 3)) - T.k * 0.2;
        for (let i = 0; i < a.count; i++) { const u = a.getX(i) / 1.4, v = a.getZ(i) / 1.4, m = (1 - u * u) * (1 - v * v); a.setY(i, -sag * m - 0.25 * Math.max(Math.abs(u), Math.abs(v)) ** 4 * (1 - Math.min(Math.abs(u), Math.abs(v))) * 0.5 + Math.sin(u * 5 + t * 3) * 0.03 * m); }
        a.needsUpdate = true; blanket.geometry.computeVertexNormals(); blanket.position.set(x, y + lift, z);
        if (Math.random() < dt * 25) puff(S, [-6 + rnd(1), 2.5, 8 + rnd(1)], [rnd(1), 1.5 + Math.random() * 2, rnd(1)], { add: true, c: [6, 2.2, 0.5], s: 0.06, s2: 0.02, a: 1, life: 3, drag: 0.3 });
      }
      if (pool) pool.material.uniforms.uT.value = g.time;
      if (g.vars.fallen && g.x.table) { const [tx, ty, tz] = g.x.table; pinHead(S, 'me', [tx - 0.3, ty + 0.16, tz - 0.02]); }
    },
    after() {
      keyLight(S, g);
      // the drink takes hold
      const k = (g.vars.woozy || 0) * S.opts.motion, u = S.v.post?.u;
      if (u && k > 0) { u.uCon.value = 1.05 + Math.sin(g.time * 1.3) * 0.12 * k; S.v.grade.exp = 1 + Math.sin(g.time * 0.9) * 0.12 * Math.min(1, k); }
    },
    dispose() { if (phone) { phone.removeFromParent(); phone.geometry.dispose(); phone.material.dispose(); } B.free(); },
  };
}
