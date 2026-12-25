import { T, TAU, group, mesh, bake, box, cyl, beam, panel, grid, rng, surface } from './art.js';
import { DECK, mix } from './flight.js';

// Sky and fields share one small, seamless, filtered noise table. Coordinates
// are periodic; the camera and geometry never travel to large world values.
function noiseTable() {
  const rand = rng(73), bytes = new Uint8Array(256 * 256);
  for (let i = 0; i < bytes.length; i++) bytes[i] = rand() * 256;
  const tex = new T.DataTexture(bytes, 256, 256, T.RedFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter; tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = tex.needsUpdate = true;
  return tex;
}
const noise = `uniform sampler2D grain;
float n(vec2 p) {return texture2D(grain,p/256.).r;}
float fbm(vec2 p) {
  return .45*n(p)+.25*n(2.*p)+.16*n(4.*p)+.09*n(8.*p)+.05*n(16.*p);
}`;
function atmosphere(scene, grain) {
  const sky = mesh(scene, new T.SphereGeometry(1300, 32, 16), new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, uniforms:{ grain:{value:grain} },
    vertexShader:`varying vec3 dir;
      void main() {dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 dir;
    ${noise}
    void main(){
      vec3 d=normalize(dir);
      float h=max(d.y,0.);
      float sun=max(0.,dot(d,normalize(vec3(-.69, .85, .34))));
      vec3 air=mix(vec3(.93,.96,.985),vec3(.28,.73,1.),smoothstep(-.025,.19,h));
      air=mix(air,vec3(.018,.35,.841),smoothstep(.09,.53,h));
      vec2 p=d.xz*vec2(2.35,3.45)/(h+.048);
      float f=fbm(p+.26*vec2(n(p*5.),n(p*9.)))+.038*n(p*32.);
      float coverage=smoothstep(.568,.71,f)*smoothstep(.02,.16,h);
      vec3 white=mix(vec3(1.,1.,.997),vec3(.772,.867,.965),smoothstep(.59,.72,f)*.78+.22*n(p*12.));
      float streak=fbm(p*vec2(.63,2.7)+68.);
      air=mix(air,vec3(.995),smoothstep(.54,.73,streak)*.32);
      air=mix(air,white,coverage);
      gl_FragColor=vec4(air+vec3(.55,.46,.35)*pow(sun,9.),1.);
    }`,
  }));
  sky.renderOrder = -10;
  const rand = rng(118);
  for (let layer = 0; layer < 3; layer++) {
    const radius = 880 - layer * 192, colors = [], base = new T.Color();
    const geo = grid(384, 8, (i,j,u,v) => {
      const a = u * TAU, t = layer * 4;
      const shape = 1.05 + .36*Math.cos(5*a+t) + .23*Math.sin(13*a+t) + .084*Math.cos(32*a-t) + rand()*.065;
      const r = radius + v*106 + 30*Math.sin(18*a + t + v*.75) + rand()*9;
      const slope = layer === 0 ? 77 : layer === 1 ? 48 : 31;
      base.set([0x8faad2,0x627fa0,0x739396][layer]).multiplyScalar(.64 + v*.48 + rand()*.065);
      if (!layer && shape*v > 1.2) base.lerp(new T.Color(0xe0ebfc),.52);
      colors.push(base.r,base.g,base.b);
      return [Math.sin(a)*r, v*shape*slope - 16, Math.cos(a)*r, u, v];
    });
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    mesh(scene, geo, new T.MeshLambertMaterial({ vertexColors:true, side:T.DoubleSide, fog:false, flatShading:true,
      emissive:[0x7495bc,0x5479a5,0x34557d][layer] }));
  }
  return sky;
}
function fields(scene, grain) {
  const offset = { value:0 };
  const mat = new T.ShaderMaterial({ uniforms:{ grain:{value:grain}, offset },
    vertexShader:`varying vec3 pos; void main(){
      pos=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
    fragmentShader:`varying vec3 pos; uniform float offset;
    ${noise}
    void main(){
      vec2 p=vec2(pos.x, pos.z-offset);
      float dist=length(cameraPosition.xz-pos.xz);
      float a=abs(p.x);
      float wide=fbm(p/32.);
      float brush=fbm(p*.57);
      float fine=n(p*16.);
      float f=n(p*3.);
      vec2 plot=floor(p/vec2(64.,128.));
      float crop=n(plot*16.+.5);
      float line=abs(fract(p.y*.24+.018*p.x)-.5);
      vec3 grass=mix(vec3(.4,.57,.184),vec3(.811,.753,.345),smoothstep(.27,.76,wide*.74+brush*.26));
      vec3 wheat=mix(vec3(.648,.62,.216),vec3(.928,.723,.294),smoothstep(.35,.7,crop));
      float planted=smoothstep(21.,24.,a)*smoothstep(.25,.75,crop);
      grass=mix(grass,wheat+.17*(line-.5)*(1.-smoothstep(85.,290.,dist)),planted);
      grass+=.19*(wide-.5)+.16*(brush-.5)+.14*(f-.5)+.22*(fine-.5);
      grass*=.82+.27*smoothstep(.24,.54,n(p/64.+.5));
      float road=abs(p.x-10.-.8*sin(p.y*.049087385));
      grass=mix(grass,vec3(.82,.69,.495)+.142*(f-.5)-.075*step(.4,abs(road-.86)),1.-smoothstep(1.84,2.46,road+brush*.6));
      grass=mix(grass,vec3(.57,.503,.438)+.24*(fine-.5)+.26*(n(p*6.)-.5),1.-smoothstep(2.,3.8,a+brush*.8));
      float haze=1.-exp(-.0000068*dist*dist);
      gl_FragColor=vec4(mix(grass,vec3(.768,.84,.879),haze),1.);
    }`,
  });
  panel(scene, mat, 0, -DECK, 0, 1740,1740).rotation.x = -Math.PI / 2;
  return offset;
}
const tile = 512;
function landscape(scene) {
  const sector = group(scene), stuff = group(sector), rand = rng(541);
  const rock = new T.DodecahedronGeometry(1,0), leaf = new T.IcosahedronGeometry(1,0);
  function blob(p, shape, color, x,y,z,w,h,l) {
    const m = mesh(p, shape, color, x,y,z);
    m.rotation.y = rand()*6.28; m.scale.set(w,h,l);
  }
  function shadow(x,z,w,d) { blob(stuff,rock,0x556526,x,.019,z,w,.018,d); }
  function tree(x,z,size) {
    const h = size, golden = rand() < .16;
    shadow(x+h*.47,z-h*.28,h*.64,h*.44);
    cyl(stuff,0x67472e,x,h*.31,z,h*.057,h*.62,'y',5);
    for (let i = 0; i < 5; i++) {
      const a = i*2.4, r = i*h*.071;
      const shade = (golden ? [0xe6b334,0xdb8529,0xe08f1f,0xc7721a,0x9e5b1c] : [0x9caf36,0x75972d,0x5b8428,0x598430,0x3e702f])[i];
      blob(stuff,leaf,shade,x+Math.cos(a)*r,h*(.88-i*.077),z+Math.sin(a)*r,h*.31,h*mix(.28,.46,rand()),h*.29);
    }
  }
  function barn(x,z,scale) {
    const p = group(stuff,x,0,z); p.scale.setScalar(scale); p.rotation.y = rand()*.7;
    box(p,0xffe7b3,0,2.4,0,12,4.8,17);
    box(p,0x5c2520,0,1.98,8.57,5,4,.15);
    for (const s of [-1,1]) {
      box(p,0xb0392c,3.1*s,5.7,0,7,.32,18).rotation.z = -.34*s;
      for (let i = -6; i < 8; i+=4) box(p,0x45525a,6.02*s,3.26,i,.15,1.6,1.9);
    }
    for (const k of [-1,1]) {
      cyl(p,0xb4c4ca,10,5,3*k,2.43,10,'y',16);
      for (let i=0;i<4;i++) cyl(p,0x89959b,10,1+i*2.55,3*k,2.5,.2);
      mesh(p,new T.ConeGeometry(2.65,2.15,16),0x925047,10,10.98,3*k);
    }
    shadow(x+5,z,13*scale,10*scale);
  }
  for (const s of [-1,1]) {
    for (let j=0;j<56;j++) {
      const x = s * (47+rand()**1.2*335), z = rand()*tile;
      if (j%11 === 0) barn(x,z,.73+rand()*.78);
      for (let i=0;i<4;i++) tree(x+rand()*18-9,z+rand()*16-8,3+rand()*7.5);
    }
    for (let j=0;j<42;j++) {
      const x = s*(29+rand()*83), z = rand()*tile;
      shadow(x+.6,z,1.6,1.15);
      cyl(stuff,0xe9b658,x,1,z,1.03,1.54,'x',11);
      for (const k of [-1,1]) cyl(stuff,0xb4823a,x+.48*k,1,z,1.051,.054,'x',11);
    }
    for (let j=0;j<1350;j++) {
      const x = s*(3.4+rand()**1.7*49), z = rand()*tile;
      if (x < 13 && x > 7) continue;
      const h = rand()**2*.4+.05, amber = rand()<.23;
      blob(stuff,leaf,amber ? 0xc19131 : rand()<.5 ? 0x70832d : 0x69782b,x,.02,z,h*1.32,h,h*1.46);
      if (h>.44) blob(stuff,leaf,amber ? 0xdfb045 : 0x97a435,x+h*.6,h*.35,z,h,h*.72,h);
    }
  }
  // Trestle fences and telegraph line. Keep the inner corridor open to wings.
  for (let i=0;i<tile;i+=4) {
    box(stuff,0x70533a,6.16,.63,i,.12,1.26,.14);
    for (const y of [.58,1]) box(stuff,0x9e7c52,6.16,y,i+2,.084,.105,4);
    if (i%16===0) box(stuff,0xe1ddbe,6.16,1.22,i,.133,.18,.152);
    if (i%64) continue;
    box(stuff,0x593d29,28,3.25,i,.25,6.5,.25);
    box(stuff,0x725439,28,5.99,i,3.4,.18,.18);
    for (const dx of [-1.4,0,1.4]) {
      const x = 28+dx;
      cyl(stuff,0x778287,x,6.26,i,.095,.4);
      for (let j=0;j<8;j++) {
        const y = j => 6.45-1.26*Math.sin(j*Math.PI/8);
        beam(stuff,0x392d2a,[x,y(j),i+j*8],[x,y(j+1),i+j*8+8],.04);
      }
    }
  }
  // Batch by longitudinal cell. A single 1.5 km batch would submit every
  // blade of scrub behind the camera for every pass, even at ground level.
  const cells = Array.from({length:8},()=>group(sector));
  for (const object of [...stuff.children]) {
    const cell=Math.floor(object.position.z/64);
    cells[Math.max(0,Math.min(7,cell))].add(object);
  }
  for (const cell of cells) bake(cell);
  sector.remove(stuff);
  const sets = [sector, sector.clone(), sector.clone()];
  const windmills = [];
  const rotor = group(scene);
  for (let i=0;i<3;i++) {
    const p = group(rotor); p.rotation.z = i*TAU/3;
    box(p,0xfdfcf1,0,8,0,1.12,15,.34).rotation.z = -.06;
    box(p,0xff6537,-.5,15,0,1.17,1,.375);
  }
  bake(rotor); rotor.visible = false;
  for (const set of sets) {
    if (set !== sector) scene.add(set);
    for (let i = 0; i < 7; i++) {
      const p = group(set, (i%2?-1:1)*(140+rand()*95),0,i*71);
      p.rotation.y = rand()*.8-.42;
      mesh(p,new T.CylinderGeometry(.69,1.5,31,9),0xfffbef,0,15.5,0);
      cyl(p,0xeeeadd,0,31,.4,1.06,4,'z');
      const fan = rotor.clone(); fan.visible=true; fan.position.set(0,31,2.64); p.add(fan);
      windmills.push(fan);
    }
  }
  return (dist, time) => {
    for (let i=0;i<sets.length;i++) {
      const z=(dist+tile*i)%(3*tile)-tile*2;
      sets[i].position.set(0,-DECK,z);
      // Recycle only beyond the haze in either viewing direction.
      sets[i].visible=z+tile>-620 && z<620;
      for (let j=0;j<cells.length;j++) sets[i].children[j].visible=Math.abs(z+j*64+32)<570;
    }
    for (let i=0;i<windmills.length;i++) windmills[i].rotation.z = time*.59 + i;
  };
}
function track(scene) {
  const bed = group(scene,0,-DECK,0), rand=rng(35);
  const gravel = surface(256,512, c=>{
    c.fillStyle='#837970'; c.fillRect(0,0,256,512);
    for(let i=0;i<24000;i++) {
      const v = rand()*100+64 | 0;
      c.fillStyle=`rgb(${v+7},${v},${v-6})`; c.fillRect(rand()*256,rand()*512,rand()*4+1,rand()*4+1);
    }
  });
  gravel.wrapT=T.RepeatWrapping; gravel.repeat.y=132;
  panel(bed,new T.MeshLambertMaterial({ map:gravel }),0,.042,0,4.65,1200).rotation.x=-Math.PI/2;
  for (const x of [-.82,.82]) {
    box(bed,0x5e4035,x,.235,0,.124,.164,1200);
    box(bed,0xc3bcb3,x,.324,0,.122,.041,1200);
  }
  for(let i=-420;i<420;i++) box(bed,0x584439,0,.117,i*.68,2.64,.139,.27);
  bake(bed); return bed;
}
export function prairie(scene) {
  const grain = noiseTable(), sky = atmosphere(scene,grain), ground = fields(scene,grain);
  const move = landscape(scene), bed = track(scene);
  return (distance, camera, time) => {
    const dist = distance + 8192;
    sky.position.copy(camera.position);
    ground.value = dist % 8192;
    bed.position.z = dist % 8.16;
    move(dist,time);
  };
}
