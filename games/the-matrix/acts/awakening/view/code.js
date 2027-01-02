import { THREE, view, canvasTex, halo, rng, damp, byTier } from './kit.js';

// 8x8 atlas of invented glyphs built from strokes, so no font is needed. Red holds the stroke, green its glow.
function glyphs() {
  const t = canvasTex(1024, 1024, (c) => {
    const r = rng(64); c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 1024); c.lineCap = 'round'; c.lineJoin = 'round';
    const paths = [];
    for (let i = 0; i < 64; i++) {
      const ox = (i % 8) * 128 + 30, oy = ((i / 8) | 0) * 128 + 20, P = () => [ox + ((r() * 3) | 0) * 34, oy + ((r() * 5) | 0) * 22];
      const p = new Path2D();
      if (i >= 10) {
        // A spine, a few bars and hooks, like brush-built characters.
        const kind = i % 4, [x0, y0] = P();
        if (kind === 0) { p.moveTo(ox, oy + 22); p.lineTo(ox + 68, oy + 22); p.quadraticCurveTo(ox + 60, oy + 70, ox + 10, oy + 88); }
        else if (kind === 1) { p.moveTo(ox + 34, oy); p.lineTo(ox + 34, oy + 88); p.moveTo(ox, oy + 30); p.lineTo(ox + 68, oy + 30); p.lineTo(ox + 68, oy + 60); }
        else if (kind === 2) { p.moveTo(ox + 8, oy); p.lineTo(ox + 8, oy + 70); p.quadraticCurveTo(ox + 10, oy + 90, ox + 66, oy + 80); p.moveTo(ox + 50, oy + 6); p.lineTo(ox + 50, oy + 50); }
        else { p.moveTo(x0, y0); for (let k = 0; k < 4; k++) { const [a, b] = P(); if (r() < 0.5) p.lineTo(a, b); else { p.moveTo(a, b); p.lineTo(a + (a > ox + 30 ? -20 : 20), b + 16); } } }
        for (let k = 0; k < 2; k++) { const [a, b] = P(); p.moveTo(a, b); if (r() < 0.6) p.lineTo(Math.min(ox + 70, a + 30), b); else p.lineTo(a - 8, Math.min(oy + 90, b + 24)); }
      }
      paths.push([p, ox, oy]);
    }
    c.globalCompositeOperation = 'lighter'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 104px monospace';
    const draw = (style, w, blur) => {
      c.strokeStyle = c.fillStyle = style; c.lineWidth = w; c.shadowColor = blur ? style : 'transparent'; c.shadowBlur = blur;
      paths.forEach(([p, ox, oy], i) => { if (i < 10) c.fillText(String(i), ox + 34, oy + 46); else c.stroke(p); });
    };
    draw('#0f0', 16, 14); draw('#f00', 9, 0);
  }, 'glyphs2');
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; return t;
}

const HASH = 'float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }';
const QUAD = 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';

// Curtains of falling code. Each quad is one ribbon of a few columns. a: seed, columns, rows, brightness.
const VS = `attribute vec4 a; varying vec4 vA; varying vec2 v; varying vec3 vW; varying float d;
void main(){ vA=a; v=uv; vW=position; vec4 mv=modelViewMatrix*vec4(position,1.); d=-mv.z; gl_Position=projectionMatrix*mv; }`;
const FS = `uniform sampler2D map; uniform float t,k,rush; varying vec4 vA; varying vec2 v; varying vec3 vW; varying float d;
${HASH}
void main(){
  vec2 g=v*vA.yz, id=floor(g), f=fract(g); float col=id.x+vA.x*31.;
  float sp=5.+h(vec2(col,1.))*14., len=10.+h(vec2(col,2.))*24., per=len+10.+h(vec2(col,4.))*34.;
  float dist=mod(t*sp+h(vec2(col,3.))*200.-(vA.z-id.y),per);
  float b=max(0.,1.-dist/len); b=pow(b,.8)*smoothstep(0.,.3,b);
  float head=1.-smoothstep(.5,2.,dist);
  float n=floor(h(vec2(col,id.y)+floor(t*(1.+5.*h(id+col))))*64.);
  vec2 o=vec2(mod(n,8.),7.-floor(n/8.));
  vec2 m=texture2D(map,(o+f)/8.).rg;
  // At speed the strokes smear along the flight into horizontal striations.
  float smear=clamp(.35+rush*1.3,0.,1.)*(1.-smoothstep(8.,30.,d));
  float ry=g.y*2.5+(f.x-.5)*(f.x-.5)*1.2*(h(vec2(col,5.))-.3), ri=floor(ry), rf=fract(ry);
  float aa=clamp(fwidth(ry),.05,.5); float stri=mix(smoothstep(.2-aa,.38+aa,rf)*smoothstep(.8+aa,.62-aa,rf)*(.3+1.3*h(vec2(col,ri))),.35,smoothstep(.25,.6,fwidth(ry)));
  float across=smoothstep(.08,.3,f.x)*smoothstep(.92,.7,f.x);
  float body=mix(m.r*1.5+m.g*.35,stri*across*2.2,smear);
  float e=body*b*vA.w;
  // Emerald bodies, cyan where the light runs hot, white at the leading glyph.
  vec3 c=mix(vec3(.0,.9,.16),vec3(.0,1.,.45),smoothstep(.8,2.2,e));
  c=mix(c,vec3(.6,1.,.9),min(1.,head*.7*(1.-smear*.6)+smoothstep(2.5,6.,e)*.4));
  // Depth: far curtains sink into black, and an oval void stays open ahead.
  vec3 rel=vW-cameraPosition; vec2 q=vec2(rel.x/2.8,rel.y/5.2);
  float open=smoothstep(.8,1.6,length(q)+max(0.,1.-d/24.)*.9);
  float fog=exp(-max(d-5.,0.)*.055)*smoothstep(.5,3.,d);
  float ends=smoothstep(0.,.1,v.y)*smoothstep(1.,.9,v.y);
  gl_FragColor=vec4(c*(e+head*m.r*1.5*vA.w*(1.-smear))*fog*open*ends*k,1.);
}`;

function curtains(len, cy, count, seed = 7) {
  const r = rng(seed), P = [], U = [], A = [], I = [];
  for (let i = 0; i < count; i++) {
    const z = -1 + (i + r()) / count * len;
    // Weighted toward the two walls, with looser curtains above and below.
    const side = i % 2 ? 1 : -1, cap = r() < 0.3, layer = r() ** 0.9;
    let x, y, hgt, cols, cell, yaw;
    if (cap) {
      x = (r() - 0.5) * 6; y = cy + (r() < 0.5 ? -1 : 1) * (6 + layer * 5); hgt = 3 + r() * 4; cols = 2 + ((r() * 5) | 0); cell = 0.3 + r() * 0.2; yaw = (r() - 0.5) * 1.2;
    } else {
      x = side * (2.4 + layer * 6); hgt = 12 + r() * 10; y = cy + (r() - 0.5) * 5; cols = 1 + ((r() * (layer < 0.6 ? 2 : 4)) | 0); cell = 0.5 + r() * 0.4 + layer * 0.2;
      // Turned partway toward the oncoming camera, so columns read as upright bars.
      yaw = -side * (0.7 + r() * 0.7);
    }
    const w = cols * cell * 1.3, dx = Math.cos(yaw) * w / 2, dz = Math.sin(yaw) * w / 2, rows = Math.round(hgt / cell);
    const k = (0.6 + r() * 1.0) * (r() < 0.15 ? 2 : 1) * (1 - layer * 0.35), s = Math.floor(r() * 100), o = P.length / 3;
    P.push(x - dx, y - hgt / 2, z - dz, x + dx, y - hgt / 2, z + dz, x + dx, y + hgt / 2, z + dz, x - dx, y + hgt / 2, z - dz);
    U.push(0, 0, 1, 0, 1, 1, 0, 1);
    for (let j = 0; j < 4; j++) A.push(s, cols, rows, k);
    I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('a', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I);
  return g;
}

// The face of the screen: a field of digits with the zero cut out of it.
function faceMat() {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: glyphs() }, t: { value: 0 }, k: { value: 1 } }, vertexShader: QUAD,
    fragmentShader: `uniform sampler2D map; uniform float t,k; varying vec2 v; ${HASH}
    void main(){ vec2 p=(v-.5)*vec2(40.,24.); float r=length(p/vec2(2.3,4.3)); if(r<1.) discard;
      vec2 g=p/.42, id=floor(g), f=fract(g); float n=floor(h(id+floor(t*12.*(h(id)+.2)))*10.);
      vec2 m=texture2D(map,(vec2(mod(n,8.),7.-floor(n/8.))+f)/8.).rg;
      float ring=exp(-(r-1.)*2.2); float e=(m.r*1.4+m.g*.5)*(.25+.5*h(id*1.7)+ring*3.);
      gl_FragColor=vec4(mix(vec3(.03,.9,.35),vec3(.6,1.,.9),ring*.7)*e*k,1.); }` });
}

export async function build(ctx) {
  const { root, def, q } = ctx, { len } = def.layout.tunnel, cy = 4.5;
  const U = { map: { value: glyphs() }, t: { value: 0 }, k: { value: 1 }, rush: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const field = new THREE.Mesh(curtains(len + 130, cy, byTier(q, [300, 450, 600, 820, 960])), mat); field.frustumCulled = false; field.userData.noAO = true; root.add(field);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(40, 24), faceMat()); face.position.set(0, cy, -2); face.userData.noAO = true; root.add(face);
  const end = halo(0xd8fff0, 10, 1, [0, cy, len + 40]); root.add(end);
  const streak = halo(0x9fffe0, 1, 1, [0, cy, len + 40]); root.add(streak);
  for (const s of [end, streak]) { s.material.depthTest = false; s.renderOrder = 20; }
  const black = new THREE.Mesh(new THREE.SphereGeometry(600, 12, 8), new THREE.MeshBasicMaterial({ color: 0, side: THREE.BackSide, fog: false, depthWrite: false })); black.renderOrder = -10; root.add(black);
  let k = 1, z0 = null, rush = 0;
  return view(ctx, { tick(dt, rdt, g, s, t) {
    k = damp(k, s.mode === 'tunnel' || !s.mode ? 1 : 0.2, 5, rdt || 1);
    const z = g.cam.pos[2];
    if (z0 !== null && rdt > 0) rush = damp(rush, Math.min(1, Math.abs(z - z0) / rdt / 60), 8, rdt);
    z0 = z;
    U.t.value = t * 1.5; U.k.value = k * 0.42; U.rush.value = rush;
    face.material.uniforms.t.value = t; face.material.uniforms.k.value = k; face.visible = z < -2;
    // The pinprick that becomes a torch only shows at the very end.
    const near = Math.max(0, z - 120);
    end.scale.setScalar(3 + near * near * 0.03); end.material.opacity = k * Math.min(1, near / 30);
    streak.scale.set(20 + near * 2, 1 + near * 0.06, 1); streak.material.opacity = k * Math.min(1, near / 40);
  } });
}
