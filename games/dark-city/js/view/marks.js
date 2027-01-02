// Things drawn for play itself: the outline of where a building should go,
// hurled masonry, bolts of will and waves of force.

const VERT = `varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec2 vU;
void main(){ vP=position; vU=uv; vN=normal; vec4 w=modelMatrix*vec4(position,1.); vV=cameraPosition-w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;

// A volume of faint light, brightest along its edges and at the roof.
export function goalMark(THREE) {
  const u = { uSize: { value: new THREE.Vector3(1, 1, 1) }, uT: { value: 0 }, uK: { value: 1 }, uDir: { value: 1 }, uC: { value: new THREE.Color(1, 0.72, 0.32) }, uFrom: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, vertexShader: VERT, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    fragmentShader: `uniform vec3 uSize; uniform float uT,uK,uDir,uFrom; uniform vec3 uC; varying vec3 vP; varying vec3 vN; varying vec3 vV;
    void main(){
      vec3 p=vec3(vP.x,vP.y,vP.z)*uSize; vec3 n=abs(vN);
      vec2 q, h;
      if(n.y>.5){ q=p.xz; h=uSize.xz*.5; } else if(n.x>.5){ q=vec2(p.z,p.y-uSize.y*.5); h=vec2(uSize.z,uSize.y)*.5; } else { q=vec2(p.x,p.y-uSize.y*.5); h=uSize.xy*.5; }
      vec2 e=h-abs(q); float d=min(e.x,e.y), far=length(vV), w=.035+far*.0016;
      float edge=1.-smoothstep(w*.5,w*1.6,d), halo=exp(-d/(w*7.));
      float corner=1.-smoothstep(min(h.x,h.y)*.25,min(h.x,h.y)*.6,max(e.x,e.y));
      float a=(edge*(.12+.6*corner)+halo*.04);
      if(n.y>.5){ if(vN.y<0.) discard; float r=length(q/h); a+=.012+.04*smoothstep(.85,1.,fract(r*2.5-uT*.5)); }
      else {
        float y=p.y, top=uSize.y-y;
        a+=exp(-top*2.)*.06;
        float band=uDir>0.?step(uFrom,y):step(y,uFrom);
        float ch=abs(q.x); float c=fract((y*uDir+ch*.7)/3.2-uT*.8);
        a+=band*smoothstep(.0,.08,c)*(1.-smoothstep(.08,.3,c))*(1.-smoothstep(1.2,1.8,ch))*.12;
        a*=min(1.,mix(.12,1.,smoothstep(uSize.y-10.,uSize.y,y))+band*.5);
      }
      gl_FragColor=vec4(uC*min(a,1.6)*uK,1.);
    }`,
  });
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat);
  m.renderOrder = 10; m.frustumCulled = false; m.userData.own = true;
  m.userData.show = (h, t, held) => {
    const b = h.b, B = { x: b.x, y: b.y, z: b.z, w: b.w, h: b.h, d: b.d, yaw: b.yaw, [h.key]: h.spec.to };
    const H = Math.max(0.3, B.h);
    m.position.set(B.x, B.y, B.z); m.scale.set(B.w + 0.3, H, B.d + 0.3); m.rotation.y = B.yaw;
    u.uSize.value.set(B.w + 0.3, H, B.d + 0.3); u.uT.value = t;
    const up = h.spec.to > h.get();
    u.uDir.value = up ? 1 : -1; u.uFrom.value = h.key === 'h' ? (up ? b.h : -1) : -1;
    if (h.ok) u.uC.value.setRGB(0.55, 1, 0.6); else u.uC.value.setRGB(1, 0.55, 0.16);
    u.uK.value = h.ok ? 1.3 : (held ? 0.65 : 0.55) + 0.12 * Math.sin(t * 4);
  };
  return m;
}

function additive(THREE, frag, uniforms, side = THREE.FrontSide) {
  return new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: frag, transparent: true, depthWrite: false, side, blending: THREE.AdditiveBlending });
}

export class Missiles {
  constructor(R) { this.R = R; this.T = R.THREE; this.geos = []; }

  rockGeo(i) {
    if (this.geos[i]) return this.geos[i];
    const T = this.T; let g = new T.SphereGeometry(1, 28, 18);
    // a broken slab: a box with chipped corners and a rough face
    const p = g.attributes.position, v = new T.Vector3(), s = [1, 0.55 + i * 0.12, 0.8 - i * 0.07];
    const n = (x, y, z) => Math.sin(x * 3.1 + i) * Math.sin(y * 2.7 + i * 2) * Math.sin(z * 3.3 + i * 3);
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k);
      const m = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z));
      const r = 1 / m * 0.75 + 0.25 + n(v.x, v.y, v.z) * 0.35 + n(v.x * 3, v.y * 3, v.z * 3) * 0.1;
      const cut = v.x * 0.6 + v.y * 0.7 - 0.55 - i * 0.05;
      v.multiplyScalar(r * (cut > 0 ? 1 - cut * 0.6 : 1));
      p.setXYZ(k, v.x * s[0], v.y * s[1], v.z * s[2]);
    }
    g.deleteAttribute('uv'); g.computeVertexNormals();
    (this.skins ||= [])[i] = g;
    return (this.geos[i] = this.R.geo?.prepare ? this.R.geo.prepare(g.clone(), { uv: 'box' }) : g);
  }

  halo(color, k = 1) {
    const T = this.T;
    this.ballG ||= new T.SphereGeometry(1, 16, 12);
    const m = new T.Mesh(this.ballG, additive(T, `uniform vec3 uC; uniform float uK; varying vec3 vP; varying vec3 vV;
      void main(){ gl_FragColor=vec4(uC*uK,1.); }`, { uC: { value: new T.Color(color) }, uK: { value: k } }));
    m.material.vertexShader = `varying float vF; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vF=max(dot(normalize(normalMatrix*normal),normalize(-mv.xyz)),0.); gl_Position=projectionMatrix*mv; }`;
    m.material.fragmentShader = `uniform vec3 uC; uniform float uK; varying float vF; void main(){ float f=vF*vF; gl_FragColor=vec4((uC*f*f+vec3(1.)*pow(f,12.)*.6)*uK,1.); }`;
    return m;
  }

  rock(o) {
    const T = this.T, g = new T.Group(), i = (o.id || 0) % 4;
    const m = new T.Mesh(this.rockGeo(i), this.R.material(i % 2 ? 'concrete' : i ? 'stone' : 'brick'));
    m.castShadow = this.R.q.shadows > 0; g.add(m);
    // the will that holds it shows as a rim of light over the stone, so the stone itself stays readable
    const u = { uC: { value: new T.Color(o.foe ? 0x4a90ff : 0xffb060) }, uK: { value: 0.5 }, uT: { value: 0 } };
    const skin = new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vP=position; vN=normalMatrix*normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform vec3 uC; uniform float uK,uT; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); f=f*f*f; float w=.5+.5*sin(vP.y*9.+vP.x*5.-uT*7.); gl_FragColor=vec4(uC*(.04+(.9+.6*w)*f)*uK,1.); }` });
    m.add(new T.Mesh(this.skins[i], skin));
    const h = this.halo(0xffffff, 0.1); h.material.uniforms.uC = u.uC; h.scale.setScalar(1.9); g.add(h);
    g.scale.setScalar(o.size); g.userData = { body: m, halo: h, u };
    return g;
  }
  moveRock(g, o, dt, t) {
    const { body, halo, u } = g.userData; body.rotation.x += dt * 2.6; body.rotation.y += dt * 1.9;
    if (o.foe && !o.held) u.uC.value.setHex(0x4a90ff); else u.uC.value.setHex(0xffb060);
    const k = (o.held ? 1.3 : o.wait > 0 ? 1.1 : 0.6) * (0.85 + 0.15 * Math.sin(t * 20 + o.id));
    u.uK.value = k; u.uT.value = t; halo.material.uniforms.uK.value = k * (o.held ? 0.1 : 0.3);
  }
  mote() {
    const T = this.T, g = new T.Group(), h = this.halo(0xffc060, 1.2); h.scale.setScalar(0.9); g.add(h);
    this.moteG ||= new T.TorusGeometry(0.4, 0.02, 6, 40);
    const r = new T.Mesh(this.moteG, this.R.glow(0xffd890, 3)); r.rotation.x = 1.2; g.add(r); return g;
  }
  bolt() { const g = this.halo(0x6aa8ff, 2.2); g.scale.setScalar(0.45); return g; }

  ring() {
    const T = this.T;
    this.ringG ||= new T.CylinderGeometry(1, 1, 1, 72, 1, true);
    const m = new T.Mesh(this.ringG, additive(T, `uniform float uK; uniform float uT; varying vec2 vU;
      void main(){ float y=1.-abs(vU.y*2.-1.); float s=.6+.4*sin(vU.x*180.+uT*9.)*sin(vU.x*57.-uT*5.); gl_FragColor=vec4(vec3(.45,.7,1.)*pow(y,3.)*s*uK,1.); }`,
    { uK: { value: 1 }, uT: { value: 0 } }, T.DoubleSide));
    m.frustumCulled = false; return m;
  }
  moveRing(m, o, t, big) {
    const r = o.warn > 0 ? (1 + o.warn * 2) * (big ? 3 : 1) : Math.max(0.5, o.r);
    m.scale.set(r, big ? 5 : 1.8, r);
    m.material.uniforms.uT.value = t; m.material.uniforms.uK.value = o.warn > 0 ? 1.5 : 2.2 * Math.max(0, 1 - o.r / (big ? 90 : 30));
  }
  drop(g) { g.removeFromParent(); g.traverse(o => { if (o.material?.isShaderMaterial) o.material.dispose(); }); }
}
