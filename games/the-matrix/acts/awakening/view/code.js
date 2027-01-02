import { THREE, view, canvasTex, halo, rng, damp } from './kit.js';

// 8x8 atlas of invented glyphs built from strokes, so no font is needed.
function glyphs() {
  const t = canvasTex(512, 512, (c) => {
    const r = rng(64); c.fillStyle = '#000'; c.fillRect(0, 0, 512, 512); c.strokeStyle = '#fff'; c.lineWidth = 4.5; c.lineCap = 'round'; c.lineJoin = 'round';
    for (let i = 0; i < 64; i++) {
      const ox = (i % 8) * 64 + 14, oy = ((i / 8) | 0) * 64 + 10, P = () => [ox + ((r() * 3) | 0) * 18, oy + ((r() * 4) | 0) * 14.5];
      c.beginPath();
      if (i < 10) { c.font = 'bold 54px monospace'; c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(i), ox + 18, oy + 24); continue; }
      let [x, y] = P(); c.moveTo(x, y);
      for (let k = 0; k < 4; k++) { const [a, b] = P(); if (r() < 0.3) c.moveTo(a, b); else if (r() < 0.5) { c.lineTo(a, y); c.lineTo(a, b); } else c.lineTo(a, b); x = a; y = b; }
      c.stroke();
    }
  }, 'glyphs');
  t.colorSpace = THREE.NoColorSpace; return t;
}

const VS = 'varying vec2 v; varying float d; void main(){ v=uv; vec4 mv=modelViewMatrix*vec4(position,1.); d=-mv.z; gl_Position=projectionMatrix*mv; }';
const COMMON = `uniform sampler2D map; uniform float t,k,digits,seed; uniform vec2 grid; varying vec2 v; varying float d;
  float h(vec2 p){ p=fract(p*vec2(.1031,.1030)+seed*.137); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
  float glyph(vec2 id, vec2 f, float rate){ float n=floor(h(id+floor(t*rate*(.5+h(id))))*(digits>.5?10.:64.)); return texture2D(map,(vec2(mod(n,8.),7.-floor(n/8.))+f)/8.).r; }
  vec3 rain(vec2 g, float base){ vec2 id=floor(g), f=fract(g); float sp=7.+h(vec2(id.x,1.))*13.; float len=8.+h(vec2(id.x,2.))*20.; float per=len+3.+h(vec2(id.x,4.))*12.;
    float dist=mod(t*sp+h(vec2(id.x,3.))*100.-(grid.y-id.y), per); float b=max(0.,1.-dist/len); b=max(b*b*1.4, base*(.4+h(id)));
    float m=glyph(id,f,3.); vec3 col=mix(vec3(.06,1.,.42)*b, vec3(.75,1.,.88)*2., step(dist,1.)); return col*m+vec3(.02,.3,.14)*b*.12; }`;
function codeMat(cols, rows, o = {}) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: !!o.add, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !o.add,
    uniforms: { map: { value: glyphs() }, t: { value: 0 }, grid: { value: new THREE.Vector2(cols, rows) }, k: { value: o.k ?? 1 }, digits: { value: o.digits ? 1 : 0 }, seed: { value: o.seed || 0 } },
    vertexShader: VS,
    fragmentShader: COMMON + `void main(){ vec2 g=v*grid; ${o.hole ? 'vec2 q=(v-.5)*vec2(40.,24.)/vec2(2.6,4.); if(dot(q,q)<1.) discard;' : ''}
      float edge=${o.add ? 'smoothstep(0.,.12,v.x)*smoothstep(1.,.88,v.x)*smoothstep(0.,.15,v.y)*smoothstep(1.,.85,v.y)' : '1.'};
      gl_FragColor=vec4(rain(g, ${o.base ?? '.16'})*k*edge*exp(-max(d,0.)*.${o.fog || '022'}),1.); }` });
}
// A ring of code streaming inward around a dark oval: the throat of the zero.
function throatMat(seed) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    uniforms: { map: { value: glyphs() }, t: { value: 0 }, grid: { value: new THREE.Vector2(72, 14) }, k: { value: 1 }, digits: { value: 0 }, seed: { value: seed } },
    vertexShader: VS,
    fragmentShader: COMMON + `void main(){ vec2 q=(v-.5)*2.*vec2(1.,.8); float r=length(q); float a=atan(q.y,q.x+1e-5)/6.2832+.5;
      if(r<.42) discard; vec2 g=vec2(a*grid.x,(r-.42)/.6*grid.y); float m=smoothstep(.42,.5,r)*smoothstep(1.,.6,r);
      vec3 c=rain(g,.3)*m; gl_FragColor=vec4(c*k*exp(-max(d,0.)*.02),1.); }` });
}

export async function build(ctx) {
  const { root, def, q } = ctx, { w, len } = def.layout.tunnel, cy = 4.5, mats = [];
  const add = (W, H, m) => { mats.push(m); const p = new THREE.Mesh(new THREE.PlaneGeometry(W, H), m); p.userData.noAO = true; root.add(p); return p; };
  const L = len + 90, H = w * 1.25, cell = 0.3;
  // Corridor walls of falling code, in panels with dark gaps between them.
  const seg = 12;
  for (let i = 0; i * seg < L; i++) for (const s of [-1, 1]) {
    const p = add(seg * 0.86, H, codeMat(Math.round(seg * 0.86 / cell), Math.round(H / cell), { seed: i * 2 + s, k: 1.5, base: '.3' }));
    p.position.set(s * (w / 2 + (i % 2) * 0.8), cy, seg * (i + 0.5)); p.rotation.y = -s * Math.PI / 2;
    if (q.detail > 0 && i % 2 === 0) { // inner veil
      const v = add(seg * 0.5, H * 0.8, codeMat(14, 14, { seed: i + 40 + s, k: 0.7, add: true })); v.position.set(s * (w / 2 - 0.9), cy, seg * (i + 0.5)); v.rotation.y = -s * (Math.PI / 2 - 0.25);
    }
  }
  for (const s of [-1, 1]) {
    const p = add(w + 2, L, codeMat(18, Math.round(L / 0.6), { seed: 90 + s, k: 0.55, base: '.1' })); p.position.set(0, cy + s * H / 2, L / 2); p.rotation.x = s * Math.PI / 2;
  }
  // Successive throats to fly through.
  const throats = [];
  for (let i = 0; i < 4; i++) { const p = add(10, 12, throatMat(i * 3.3)); p.position.set(0, cy, 4 + i * 42); throats.push(p); }
  const face = add(40, 24, codeMat(80, 48, { digits: true, k: 0.8, seed: 2, hole: true, base: '.3' })); face.position.set(0, cy, 0);
  const end = halo(0xd8fff0, 10, 1, [0, cy, len + 40]); root.add(end);
  const streak = halo(0x9fffe0, 1, 1, [0, cy, len + 40]); root.add(streak);
  for (const s of [end, streak]) { s.material.depthTest = false; s.renderOrder = 20; }
  const black = new THREE.Mesh(new THREE.SphereGeometry(600, 12, 8), new THREE.MeshBasicMaterial({ color: 0, side: THREE.BackSide, fog: false, depthWrite: false })); black.renderOrder = -10; root.add(black);
  let k = 1;
  return view(ctx, { tick(dt, rdt, g, s, t) {
    k = damp(k, s.mode === 'tunnel' || !s.mode ? 1 : 0.2, 5, rdt || 1);
    for (const m of mats) m.uniforms.t.value = t * 1.6;
    const z = ctx.V.camera.position.z, near = Math.max(0, z - 60);
    end.scale.setScalar(4 + near * near * 0.02); end.material.opacity = k * Math.min(1, 0.3 + near / 40);
    streak.scale.set(20 + near * 1.5, 1 + near * 0.05, 1); streak.material.opacity = k * Math.min(1, near / 50);
  } });
}
