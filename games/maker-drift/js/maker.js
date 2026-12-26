import * as T from '../../skyspine/vendor/three.module.min.js';
import { clamp, mix, random, TAU } from './desert.js';
import { PITCH, point, RADIUS, SAMPLE } from './arena.js';
import { atmosphere } from './landscape.js';

// One draw for the entire field's armour. Local -Z is the mouth. A flared
// lip overlaps the next segment even on the outside of a power carve.
function carapace(far = false) {
  const xyz = [], uv = [], indices = [];
  const section = [[-.7,.816],[-.44,.878],[-.35,.914],[-.30,.95],[-.26,.947],[-.23,.955],
    [-.17,.959],[.08,.994],[.19,1.016],[.255,1.043],[.296,1.034],[.32,.986],[.415,.913],[.62,.828]];
  if (far) section.splice(5, 4);
  const n = far ? 24 : 84;
  for (let j = 0; j < section.length; j++) {
    const [z, r] = section[j];
    for (let i = 0; i <= n; i++) {
      const a = TAU * i / n, t = i % n;
      const dorsal = Math.pow(Math.max(0, Math.cos(a)), 26);
      const peak = Math.max(0, z + .19) * dorsal * .34;
      const v = Math.sin(9*a+.4) * .012 + Math.cos(19*a) * .008 + Math.cos(a*33.0+z*7.0)*.006;
      const rad = r + peak + v + (t % 4 === 2 ? -.013 : .004);
      xyz.push(Math.sin(a)*rad, Math.cos(a)*rad, z + peak*.82 + v*1.8);
      uv.push(i / n, Math.max(-.5,z));
      const k = j * (n + 1) + i;
      if (i && j) indices.push(k-n-2,k-1,k,k-n-2,k,k-n-1);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices); geo.computeVertexNormals();
  return geo;
}

// A deep, ribbed throat recedes behind four staggered fans of crystal teeth.
function maw() {
  const geo = new T.BufferGeometry(), xyz = [], uv = [], idx = [], rand = random(883);
  const polar = (a,r,z) => xyz.push(Math.sin(a)*r, Math.cos(a)*r,z);
  const profile = [[.819,.79],[.901,.51],[.949,.217],[.989,-.21],[.962,-.411],[.886,-.516],
    [.83,-.48],[.80,-.429],[.786,-.37],[.76,-.326],[.715,-.30],[.674,-.265],
    [.625,-.19],[.57,-.152],[.475,-.103],[.375,-.02],[.28,.094],[.19,.2],[0,.32]];
  const n = 144;
  for (let j = 0; j < profile.length; j++) for (let i = 0; i <= n; i++) {
    const a = i / n * TAU, [r,z] = profile[j];
    const w = .027 * Math.sin(a*3) + .011*Math.sin(a*19) + .009*Math.sin(a*43);
    polar(a, r*(1+w), z + w*1.83 + .02*(rand()-.5));
    uv.push(i/n, j < 5 ? .28-j*.106 : -.52 - (1-r));
    const k = xyz.length/3-1;
    if (i && j) idx.push(k-n-1,k,k-n-2,k,k-1,k-n-2);
  }
  for (let j = 0; j < 4; j++) {
    const count = 123 - j * 12;
    for (let i = 0; i < count; i++) {
      const k = xyz.length / 3, a = (i + rand()*.52)/count*TAU;
      const radius = .889 - j*.119, z = -.463 + j*.121, length = (.158 + rand()*.14) * (1-j*.12);
      const delta = (1.1+rand()*1.9)/count;
      polar(a-delta,radius,z); polar(a+delta,radius,z); polar(a,radius+.014,z+.092);
      polar(a+(rand()-.5)*.071,radius-length,z-.08-rand()*.078);
      const value = 1.1 - j*.175 - rand()*.25;
      uv.push(value,2, value*.72,2, value*.85,2, value,3);
      idx.push(k,k+1,k+3, k+2,k,k+3, k+1,k+2,k+3);
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

const shellVertex = `
varying vec3 pos, norm, accent;
varying vec2 st;
void main(){
  pos=(instanceMatrix*vec4(position,1.)).xyz;
  norm=mat3(instanceMatrix)*normal;accent=instanceColor;
  st=uv;
  gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
}`;
const shellFragment = `${atmosphere}
varying vec3 pos, norm, accent;
varying vec2 st;
void main(){
  vec3 V=normalize(cameraPosition-pos);
  vec2 p=vec2(st.x*4.,st.y*.36);
  vec4 scales=texture2D(grit,p+accent.g*9.);
  vec4 flakes=texture2D(grit,p*vec2(2.52,.76)+scales.a*.027);
  float seam=abs(fract(st.x*42.+.25*scales.b+.085*flakes.g+.26*scales.a)-.5);
  float fissure=smoothstep(.41,.495,seam);
  float groove=sin(99.*st.y+scales.a*5.+scales.b*2.+flakes.b);
  float bump=fbm(scales)+.5*fbm(flakes)+.17*groove-.3*fissure;
  vec3 n=normalize(norm);
  vec3 N=normalize(n+.33*(flakes.rgb-.5)+.29*(scales.bgr-.5)+vec3(.0,.0,.13*groove));
  float lighting=smoothstep(-.38,.81,dot(N,sun));
  float rim=pow(1.-sat(dot(V,n)),3.4);
  float edge=smoothstep(.12,.29,st.y);
  float shadow=smoothstep(-.33,-.12,st.y);
  vec3 base=mix(vec3(.108,.063,.055),vec3(.656,.439,.263),lighting);
  base+=vec3(.115,.069,.037)*(edge+sat(N.y));
  vec3 c=base*(.384+.729*bump)*(.35+.65*shadow);
  c-=.102*smoothstep(.435,.893,flakes.b)*fissure;
  c+=.082*(flakes.g-.5)+.051*sin(st.x*784.+scales.b*4.)*(1.-smoothstep(.02,.11,fwidth(st.x)*9.));
  c+=vec3(1.,.646,.282)*rim*(.25+.56*lighting);
  c+=vec3(1.,.776,.46)*pow(max(0.,dot(normalize(V+sun),N)),20.)*.41;
  float ember=1.-smoothstep(.0,.038,abs(st.y+.305));
  c+=accent*(.18+.89*ember)*(1.-shadow);
  if(st.y<-.52){
    float ribs=.5+.5*sin(st.x*620.+st.y*2.);
    c=vec3(.012,.006,.009)+vec3(.28,.073,.018)*ribs*smoothstep(-1.36,-.79,st.y);
  }else if(st.y>1.){
    c=mix(vec3(.29,.098,.038),vec3(1.22,.911,.575),st.y-2.)*st.x*(.63+lighting*.53);
    c+=.19*rim;
  }
  gl_FragColor=vec4(mist(c,pos),1.);
}`;

// Batch the rider, tackle and fabric across the whole field, including
// the pull on each hook. The scarf is a rippling, tapered strip with a hem.
function cloth() {
  const xyz = [], idx = [], uv = [];
  for (let j = 0; j <= 24; j++) for (let i = 0; i <= 6; i++) {
    const t = j / 24, x = i/6 - .5;
    xyz.push(x*(.49 + .23*Math.sin(t*3)-.36*t), -t*(.82-.3*t)+Math.cos(i*2)*.028,
      t*(1.93+x*.26) - (j === 24 && i%2 ? .11 : 0));
    uv.push(i/6, t);
    const k = j*7+i;
    if (i && j) idx.push(k,k-7,k-8,k,k-8,k-1);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv,2));
  geo.setIndex(idx); geo.computeVertexNormals(); return geo;
}
function kit(uniforms, cloak = false) {
  return new T.ShaderMaterial({ uniforms, side: T.DoubleSide, vertexShader: `
    varying vec3 pos,N,base;
    varying vec2 st;
    uniform float time;
    void main(){
      vec3 p=position;
      ${cloak ? `p.x+=uv.y*(.68+.23*sin(uv.y*7.-time*4.7));
        p.y+=.2*sin(uv.y*11.+uv.x*.66-time*7.8)*uv.y;` : ''}
      pos=(instanceMatrix*vec4(p,1.)).xyz;N=normalize(mat3(instanceMatrix)*normal);
      base=instanceColor;st=uv;
      gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
    }`,
    fragmentShader: `${atmosphere}
      varying vec3 pos,N,base;
      varying vec2 st;
      void main(){
        vec3 n=${cloak ? 'normalize(cross(dFdx(pos),dFdy(pos)))' : 'normalize(N)'};
        vec3 c=base*(.42+.33*max(n.y,0.)+.95*max(dot(n,sun),0.));
        c+=vec3(1.,.615,.293)*pow(1.-sat(dot(n,normalize(cameraPosition-pos))),3.)*.41;
        ${cloak ? 'c+=vec3(.66,.3,.062)*step(.47,abs(st.x-.5));c+=.09*sin(st.x*19.);' : ''}
        gl_FragColor=vec4(mist(c,pos),1.);
      }` });
}

const up = new T.Vector3(0,1,0), local = new T.Matrix4(), world = new T.Matrix4();
const v = new T.Vector3(), size = new T.Vector3(), q = new T.Quaternion(), rot = new T.Euler();
const tint = new T.Color();
function add(mesh, matrix, color) {
  mesh.setMatrixAt(mesh.count, matrix);
  mesh.setColorAt(mesh.count++, color);
}
const ink = new T.Color(.109,.081,.079), suit = new T.Color(.245,.175,.137), wrap = new T.Color(.498,.291,.155);
const gold = new T.Color(.99,.58,.19), scarf = new T.Color(.934,.164,.037), metal = new T.Color(.38,.347,.279);
const eyes = new T.Color(.11,.82,1.36);
const gear = new T.Matrix4(), mount = new T.Matrix4();
function fremen(parts, lean, wind) {
  const [ball, bar, cape] = parts;
  const body = lean * .42;
  function oval(x,y,z,rx,ry,rz,col,tilt=0) {
    q.setFromEuler(rot.set(0,0,tilt));
    local.compose(v.set(x,y,z),q,size.set(rx,ry,rz));
    add(ball,world.multiplyMatrices(gear,local),col);
  }
  function rod(x,y,z,X,Y,Z,r,col) {
    v.set(X-x,Y-y,Z-z);
    size.set(r,v.length(),r);
    q.setFromUnitVectors(up,v.normalize());
    local.compose(v.set((x+X)/2,(y+Y)/2,(z+Z)/2),q,size);
    add(bar,world.multiplyMatrices(gear,local),col);
  }
  const h = 1.39 - Math.abs(lean)*.16;
  oval(body*.46,.84,.02,.27,.24,.175,ink);
  oval(body*.73,h-.18,0,.285,.405,.191,suit,-lean*.34);
  oval(body*.53,.985,.025,.291,.069,.207,ink);
  oval(body*.74,h-.11,.154,.187,.26,.083,metal);
  oval(body,h+.054,0,.307,.112,.229,scarf);
  oval(body,h+.26,-.046,.198,.241,.205,wrap);
  oval(body,h+.175,-.054,.202,.067,.197,suit,.17);
  oval(body,h+.205,-.068,.203,.041,.194,wrap,-.08);
  oval(body,h+.31,-.041,.199,.113,.199,suit,lean*.19);
  oval(body,h+.277,-.174,.154,.098,.099,ink);
  oval(body,h+.197,-.145,.17,.09,.134,suit);
  oval(body,h+.364,-.063,.195,.045,.197,wrap,-.18);
  for (let s=-1;s<=1;s+=2) {
    const hand = body+s*.57, elbow = body*.88+s*.536, wrist = h+.074+s*.25*lean;
    const knee = s*.43 + body*.56, foot = s*.53;
    oval(body+s*.059,h+.294,-.265,.027,.012,.013,eyes);
    rod(body*.39+s*.129,.84,.014,knee,.5,-.188,.136,suit);
    oval(knee,.5,-.185,.125,.139,.127,ink);
    rod(knee,.49,-.168,foot,.105,.068,.103,suit);
    rod(foot,.316,-.044,foot,.036,.086,.11,ink);
    oval(foot,.04,-.021,.122,.083,.219,ink);
    oval(body+s*.26,h-.038,.0,.124,.121,.131,suit);
    rod(body+s*.25,h,.0,elbow,h-.245,.017,.091,suit);
    rod(elbow,h-.245,.017,hand,wrist,-.22,.076,ink);
    oval(hand,wrist,-.22,.079,.091,.083,suit);
    rod(body*.56+s*.152,.94,.194,body+s*.17,h,.125,.027,ink);
    rod(hand,wrist-.114,-.22,hand,wrist+.211,-.22,.026,metal);
    oval(hand,wrist+.191,-.22,.055,.055,.047,gold);
    rod(hand,wrist+.177,-.217,s*1.92,-.37,-1.22,.015,ink);
    rod(s*1.92,-.37,-1.22,s*2.06,-.393,-1.41,.034,gold);
    rod(s*2.06,-.393,-1.41,s*1.993,-.67,-1.49,.03,metal);
  }
  q.setFromEuler(rot.set(wind,-lean*.54,.14));
  local.compose(v.set(body,h+.034,.218),q,size.setScalar(1));
  add(cape,world.multiplyMatrices(gear,local),scarf);
}

// Interpolate by distance, not animation frame. Reading from the ring
// buffer is linear in the number of samples, even for the longest worm.
const path = Array.from({length:41}, () => new T.Vector3());
const back = new T.Vector3(), across = new T.Vector3(), top = new T.Vector3();
const accents = [[1,.61,.084],[.058,.8,.99],[.96,.26,.14],[.84,.54,1],[.18,1,.65],[1,.82,.22],[.93,.22,.38],[.32,.48,1]];
export class Makers {
  constructor(scene, uniforms) {
    this.pool = [];
    const instances = (geo, mat, n) => {
      const mesh = new T.InstancedMesh(geo,mat,n);
      mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.setColorAt(0,ink); mesh.instanceColor.setUsage(T.DynamicDrawUsage);
      scene.add(mesh); this.pool.push(mesh); return mesh;
    };
    const shell = new T.ShaderMaterial({ uniforms, vertexShader: shellVertex, fragmentShader: shellFragment, side: T.DoubleSide });
    this.frustum = new T.Frustum(); this.bounds = new T.Sphere();
    this.rings = instances(carapace(), shell, 320);
    this.distant = instances(carapace(true), shell, 320);
    this.mouths = instances(maw(), shell, 8);
    const mat = kit(uniforms);
    this.parts = [instances(new T.SphereGeometry(1,11,8),mat,288),instances(new T.CylinderGeometry(.89,1,1,8),mat,256),
      instances(cloth(),kit(uniforms,true),8)];
    this.anchor = new T.Vector3();
  }
  begin() { this.camera = null; for (const m of this.pool) m.count = 0; }
  clip(camera) {
    this.camera = camera;
    this.frustum.setFromProjectionMatrix(world.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    this.bounds.radius = 9;
  }
  end() { for (const m of this.pool) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
  assemble(n, radius, bank, color, surge, hero, poster) {
    const accent = accents[color % 8];
    for (let i=0; i<n; i++) {
      if (this.camera && !this.frustum.intersectsSphere(this.bounds.set(path[i],9))) continue;
      const far = this.camera ? path[i].distanceToSquared(this.camera.position)>48**2 : i>10;
      const t = i / (n - 1), r = radius * (1 - .81 * t**3.7);
      back.subVectors(path[i+1],path[Math.max(0,i-1)]).normalize();
      across.crossVectors(up,back).normalize().applyAxisAngle(back,-bank*.36*Math.exp(-t*3));
      top.crossVectors(back,across);
      mount.makeBasis(across,top,back); mount.setPosition(path[i]);
      const step = path[i].distanceTo(path[i+1]);
      size.set(r,r,Math.max(r*.94,step*1.52));
      local.copy(mount).scale(size);
      const glow = (surge ? 2.7 : poster ? .42 : 1.25) * (1+.067*Math.cos(i));
      tint.setRGB(accent[0]*glow,accent[1]*glow,accent[2]*glow);
      if (!i) add(this.mouths,local,tint);
      else add(far ? this.distant : this.rings,local,tint);
      if (i === 1) {
        const scale = r * (poster ? .277 : .318);
        gear.copy(mount).setPosition(v.copy(path[1]).addScaledVector(top,r*1.082)).scale(size.setScalar(scale));
        if (hero) this.anchor.setFromMatrixPosition(gear);
        fremen(this.parts,bank,poster ? -.31 : surge ? -.165 : .06);
      }
    }
  }
  ride(w, hero) {
    let j = 0, prev = point(w,0), dist = w.offset;
    path[0].set(w.x,w.y+.45-w.depth,w.z);
    for (let i=1; i<=w.length; i++) {
      while (dist < PITCH*i && j < w.count - 1) {
        prev = point(w,j++);
        dist += SAMPLE;
      }
      const p = point(w,j), f = clamp(1-(dist-PITCH*i)/SAMPLE);
      path[i].set(mix(prev.x,p.x,f),mix(prev.y,p.y,f)+.45,mix(prev.z,p.z,f));
    }
    this.assemble(w.length,RADIUS,w.bank,hero ? 0 : (Math.abs(w.seat)-1)%7+1,w.boost,hero,false);
  }
  poster(x, y, z, r, a, time, narrow, aspect) {
    // A single breaking wave: first lift the lip, then coil the tail back
    // across the basin. The title and gameplay use the same armour and rig.
    path[0].set(x,y,z);
    for (let i=1; i<=29; i++) {
      const pitch = .028 + .49 * Math.sin(i*.264) + .03*Math.sin(.4*i+time*.42);
      const theta = a + Math.sin(i*.276)*.48;
      const step = r*.52;
      path[i].copy(path[i-1]);
      path[i].x += step*Math.sin(theta)*Math.cos(pitch);
      path[i].y -= step*Math.sin(pitch);
      path[i].z -= step*Math.cos(theta)*Math.cos(pitch);
    }
    this.assemble(29,r,.34,0,false,false,true);
    const d = mix(8.34,10.55,narrow);
    const offset = 1.12*aspect*.72*(1-narrow)+.27*narrow;
    for(let i=0;i<=6;i++) {
      const s=i-1;
      path[i].set(offset-.62*s,10.42-.46*s-.089*s*s,-d+2.7*s);
    }
    this.assemble(6,RADIUS,-.18,0,false,true,false);
  }
}
