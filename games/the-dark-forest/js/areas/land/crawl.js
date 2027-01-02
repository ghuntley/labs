// The ant on the tombstone.
// Methods mixed into View.
import * as THREE from '../../gfx/three.js';
import { V3, rnd, own } from '../../gfx/props.js';
import { instance } from '../../gfx/kit.js';
import { patch } from '../../gfx/materials.js';
import { craft } from '../../gfx/space.js';
import { clamp, damp } from '../../util.js';
const GOLD = 0xffc060;

export const CRAWL = {
  makeCrawl() {
    const root = this.ant = new THREE.Group(), body = new THREE.Group(); this.root.add(root); root.add(body);
    body.rotation.x = Math.PI / 2; // back toward the camera
    const inner = new THREE.Group(); inner.rotation.y = Math.PI; body.add(inner);
    const shell = new THREE.MeshStandardMaterial({ vertexColors: true, color: new THREE.Color(2.2, 2.0, 1.8), roughness: 0.35, metalness: 0 });
    const chitin = o => { o.traverse(c => { if (c.isMesh) c.material = shell; }); return o; };
    const trunk = chitin(instance(this.K.ant)); trunk.children[0].userData.ownMat = true; inner.add(trunk); root.scale.setScalar(2.1);
    this.legs = [];
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const hip = new THREE.Group(); hip.position.set(s * 0.06, 0.2, 0.18 - i * 0.11); hip.scale.set(s * 1.6, 1, 1.6); hip.add(chitin(instance(this.K.antleg))); inner.add(hip); this.legs.push({ hip, base: (i - 1) * 0.75, ph: (i + (s > 0 ? 1 : 0)) % 2 ? Math.PI : 0 }); }
    this.antLight = new THREE.PointLight(0xffd0a0, 40, 30, 1.2); this.root.add(this.antLight);
    // polished black granite, its inscription cut in with parallax
    const face = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0 }), 'tombface', {
      uniforms: { tCut: { value: this.K.carving } }, fhead: 'uniform sampler2D tCut; float cut; vec2 cuv;',
      color: `cuv=(vW.xy-vec2(-20.,0.))/vec2(40.,64.); vec3 vd=normalize(cameraPosition-vW); vec2 par=vd.xy/max(vd.z,.3)*vec2(.012,.0075);
        float d0=texture2D(tCut,cuv).r; cuv-=par*d0; cut=texture2D(tCut,cuv).r;
        vec2 q=vW.xy; float n1=texture2D(uNoise,q*.03).r, n2=texture2D(uNoise,q*.23+n1*.4).g, n3=texture2D(uNoise,mat2(.8,.6,-.6,.8)*q*.9+n2*.3).b;
        vec2 cell=floor(mat2(.8,.6,-.6,.8)*q*7.+n3*2.5); float grain=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
        float fleck=smoothstep(.6,.8,n3)*.6+step(.86,grain)*.5+smoothstep(.62,.8,n2)*.25;
        vec3 stone=mix(vec3(.022,.022,.026),vec3(.075,.07,.072),clamp(fleck,0.,1.))*(.75+.5*n1)*(.9+.2*grain);
        float moss=smoothstep(5.,-2.,q.y+(n1-.5)*6.)*smoothstep(.5,.7,n2);
        stone=mix(stone,vec3(.04,.055,.025)*(.5+n3),moss*.5);
        diffuseColor.rgb=mix(stone,vec3(.36,.3,.22)*(.7+.5*n3),smoothstep(.3,.7,cut));`,
      rough: 'roughnessFactor=mix(.3+n1*.08+n2*.06+moss*.5,.85,cut);',
      normal: `{ vec2 e=vec2(.0025,.0016); float hx=texture2D(tCut,cuv+vec2(e.x,0.)).r-texture2D(tCut,cuv-vec2(e.x,0.)).r, hy=texture2D(tCut,cuv+vec2(0.,e.y)).r-texture2D(tCut,cuv-vec2(0.,e.y)).r;
        vec2 gr=(vec2(n3,texture2D(uNoise,vW.xy*.8+.3).r)-.5)*(.03+cut*.5+moss*.5); normal=normalize(mat3(viewMatrix)*normalize(vec3(hx*1.6+gr.x,hy*1.6+gr.y,1.))); }`,
      light: 'reflectedLight.indirectDiffuse*=1.-cut*.3;' });
    const slab = own(new THREE.PlaneGeometry(60, 80), face, this.root); slab.position.set(0, 36, 0); slab.receiveShadow = true;
    // the web, strung between stone and grass
    const P = [], c = V3(-12, 9, 2.5), R = 5.5, N = 14, at2 = (a, d) => [c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, c.z - d * 0.25];
    for (let i = 0; i < N; i++) {
      const a = i / N * 6.283, b = a + 6.283 / N; P.push(...at2(a, 0), ...at2(a, R * 1.3));
      for (let k = 1; k < 11; k++) { const d = k * 0.5; P.push(...at2(a, d), ...at2((a + b) / 2, d * 0.93), ...at2((a + b) / 2, d * 0.93), ...at2(b, d)); }
    }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    const web = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: new THREE.Color(1.4, 1.3, 1.3), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })); web.userData.own = web.userData.ownMat = true; this.root.add(web);
    this.spider = chitin(craft(this, 'spider', 1.8)); this.spider.position.set(c.x, c.y, c.z + 0.2); this.spider.rotation.x = Math.PI / 2;
    this.dew = Array.from({ length: 24 }, (_, i) => at2(i * 2.4, 1 + (i * 0.37 % 1) * 4.5));
    this.shade = own(new THREE.PlaneGeometry(120, 120), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uA: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform float uA; varying vec2 vUv; void main(){ gl_FragColor=vec4(0.,0.,.02,uA*smoothstep(.42,.62,vUv.x+(vUv.y-.5)*.2)); }' }), this.root, 4);
    this.shade.position.set(0, 30, 0.03);
  },
  crawlUpdate(dt, t) {
    const g = this.g, m = g.m, p = m.p;
    this.ant.position.set(p.x, p.y, 0.02); this.ant.rotation.z = p.a;
    this.antLight.position.set(p.x + 5, p.y + 6, 8);
    const k = clamp(p.speed / 2, 0, 1);
    for (const l of this.legs) { l.hip.rotation.y = -l.base + Math.sin(m.gait + l.ph) * 0.4 * k; l.hip.rotation.z = Math.max(0, Math.cos(m.gait + l.ph)) * 0.25 * k; }
    this.spider.position.y = 9 + Math.sin(t) * 0.3;
    this.dew.forEach((d, i) => this.glows.add(d[0], d[1], d[2], 0.25, 0xffe0c0, 1 + Math.sin(t * 2 + i) * 0.8));
    if (m.quake) { this.trauma = Math.max(this.trauma, 0.55); this.giant = Math.max(this.giant, 0.6); if (dt && Math.random() < dt * 20) this.fx.emit(p.x + rnd(8), p.y + 10, 0.5, { soft: true, color: 0x807060, a: 0.8, vy: -6, grav: 8, life: 2, s0: 0.12 }); }
    this.shade.material.uniforms.uA.value = damp(this.shade.material.uniforms.uA.value, this.giant * 0.55, 2, dt);
    for (const q of g.tasks) if (q.path && (q.done || q.k > 0)) {
      const d = q.k * q.len;
      for (let i = 1; i < q.S.length && q.S[i - 1] < d; i++) { const [ax, ay] = q.path[i - 1], [bx, by] = q.S[i] <= d ? q.path[i] : m.at(q, q.k); this.beams.add(ax, ay, 0.1, bx, by, 0.1, 0.2, GOLD, 1, 0.4); }
    }
    const n = g.next; if (n && !this.noMarks && g.phase === 'play') this.glows.add(n.x, n.y, 0.4, 1.4, GOLD, 1.5 + Math.sin(t * 4) * 0.5);
  },
};
