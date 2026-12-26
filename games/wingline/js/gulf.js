import { T, TAU, Parts, V, canvasMap, mesh, random } from './art.js';
import { GATES, clamp } from './flight.js';

const vertexShader = `varying vec3 world;
void main(){
  vec4 p=modelMatrix*vec4(position,1.); world=p.xyz;
  gl_Position=projectionMatrix*viewMatrix*p;
}`;
const haze = `uniform vec3 sun;
uniform sampler2D grain;
uniform float time;
varying vec3 world;
float noise2d(vec2 p){return texture2D(grain,p).r;}
float fbm(vec2 p){return .52*noise2d(p)+.27*noise2d(2.13*p)+.14*noise2d(4.35*p)+.07*noise2d(p*8.5);}
vec3 mist(vec3 ray){
  return mix(vec3(.74,.865,.92),vec3(1.,.826,.634),pow(max(0.,dot(sun,ray)),7.));
}
vec3 aerial(vec3 c,vec3 pos){
  vec3 v=pos-cameraPosition;
  float d=length(v);
  return mix(c,mist(v/d),1.-exp(-d*(.00014+d*.000000024)));
}`;
const sky = haze + `
void main(){
  vec3 ray=normalize(world-cameraPosition);
  float elev=max(0.,ray.y), alignment=max(0.,dot(sun,ray));
  float hot=pow(alignment,8.);
  vec3 c=mix(mist(ray),vec3(.095,.54,.834),smoothstep(-.045,.32,elev));
  c=mix(c,vec3(.018,.205,.52),smoothstep(.18,.81,elev));
  c+=vec3(.174,.087,.035)*hot;
  vec2 p=ray.xz/(.24+elev)*vec2(.069,.052)+vec2(time*.00032,0.);
  float wisps=smoothstep(.51,.78,fbm(p*vec2(.65,2.3)))*smoothstep(0.,.28,elev);
  c=mix(c,vec3(1.,.989,.958),wisps*.62);
  float bank=fbm(p*1.2+fbm(p*.8)*.045)-abs(elev-.123)*.75;
  c=mix(c,mix(vec3(.78,.865,.932),vec3(1.,.99,.967),smoothstep(.37,.64,bank+elev*.7)),smoothstep(.46,.64,bank)*smoothstep(.0,.1,elev));
  float d=distance(ray,sun);
  c+=vec3(1.,.71,.34)*(.28*exp(-d*6.)+.53*exp(-d*26.)+.58*exp(-d*65.));
  c=mix(c,vec3(1.,1.,.988),1.-smoothstep(.034,.037,d));
  c+=vec3(1.,.86,.63)*.25*exp(-abs(ray.y-sun.y)*630.-d*6.);
  gl_FragColor=vec4(mix(mist(ray),c,smoothstep(-.058,.042,ray.y)),1.);
}`;
const sea = haze + `uniform sampler2D coast;
void main(){
  vec3 ray=normalize(world-cameraPosition);
  vec2 uv=(world.xz*vec2(1.,-1.)+vec2(4096.,1024.))/8192.;
  vec3 c=texture2D(coast,clamp(uv,.001,.999)).rgb;
  float edge=max(abs(uv.x-.5),abs(uv.y-.5));
  c=mix(c,vec3(.16,.59,.72),smoothstep(.46,.5,edge));
  vec2 p=world.xz;
  if(c.b>c.r+.1){
    float depth=fbm(p*.00079);
    vec2 u=p*vec2(.035,.118);
    float waves=noise2d(u*.22+time*.005)*.56+noise2d(u+time*.01)*.32+.12*noise2d(u*3.);
    c+=vec3(-.05,.18,.148)*(depth-.48)*2.+vec3(.28,.22,.16)*(waves-.44);
    vec3 ref=reflect(ray,vec3(0.,1.,0.));
    float streak=exp(-abs(ref.x-sun.x)*10.-abs(ref.y-sun.y)*3.6);
    float glint=smoothstep(.51,.85,waves+streak*.215);
    c=mix(c,vec3(.58,.83,1.),.18*pow(1.-abs(ray.y),4.));
    c+=vec3(1.,.89,.69)*(streak*(.36+glint*1.94)+glint*.16);
  }
  gl_FragColor=vec4(aerial(c,world),1.);
}`;
function shore(s) { return 555 - .27 * s + 106 * Math.sin(.0034 * s) + 37 * Math.sin(.008 * s); }

// One aerial chart feeds the water shader. Draw roads, sand, breakwaters,
// reclaimed fronds, small lots and the marina at different real-world widths.
function chart() {
  const rand = random(1745);
  const map = canvasMap(Math.min(innerWidth,innerHeight)<640 ? 2048 : 3072, (c, size) => {
    c.scale(size / 8192, size / 8192); c.translate(4096, 1024);
    const water = c.createLinearGradient(-600, 0, 2700, 5000);
    water.addColorStop(0, '#00acb7'); water.addColorStop(.56, '#008eb0'); water.addColorStop(1, '#025683');
    c.fillStyle = water; c.fillRect(-4096, -1024, 8192, 8192);
    c.lineJoin = c.lineCap = 'round';
    const line = (color, width) => { c.strokeStyle = color; c.lineWidth = width; c.stroke(); };
    c.beginPath(); c.moveTo(-5000, -1160);
    for (let s = -1160; s < 7400; s += 8) c.lineTo(shore(s), s);
    c.lineTo(-5000, 7400); c.closePath();
    for (let w = 260; w > 55; w -= 10) line('#4cfff814', w);
    line('#b9faf4', 57); line('#ffe2ae', 48); line('#f8ca8c', 21);
    c.save(); c.clip(); c.fillStyle = '#deb793'; c.fill();
    // Blocks and irrigated gardens between the dual carriageways.
    c.save(); c.rotate(.222);
    for (let x = -4070; x < 1300; x += 106) for (let s = -1800; s < 8300; s += 144) {
      c.fillStyle = '#a28773'; c.fillRect(x, s, 103, 140);
      c.fillStyle = rand() > .1 ? '#e2c29d' : '#739170'; c.fillRect(x + 6, s + 6, 91, 128);
      for (let j = 0; j < 9; j++) {
        c.fillStyle = ['#b69a84','#faf0d5','#c5ab93','#9d826a','#dbbb84','#fce4be'][Math.floor(rand() * 6)];
        c.fillRect(x + 10 + j % 3 * 29, s + 9 + Math.floor(j / 3) * 42, 13 + rand() * 13, 18 + rand() * 21);
      }
    }
    c.restore();
    for (const offset of [62, 305, 660, 1340]) {
      c.beginPath();
      for (let s = -1200; s < 7400; s += 18) c.lineTo(shore(s) - offset, s);
      line('#eedcc3', 31); line('#877f78', 23); line('#d9c9b9', 4);
    }
    c.beginPath(); c.moveTo(80, 660); c.bezierCurveTo(-810, 1550, -65, 2010, -510, 2490);
    c.quadraticCurveTo(-718, 2700, 170, 3130); line('#fae6c7', 152); line('#0097a9', 129);
    c.restore();
    for (const g of GATES) if (g.kind === 'tower' && g.s > 2000) {
      c.beginPath(); c.rect(g.x-105,g.s-50,210,100); c.fillStyle='#e5cda4'; c.fill(); line('#ffddaf',10);
    }
    c.save(); c.translate(1040, 3270); c.rotate(-.26);
    c.beginPath(); c.arc(0, 0, 919, -2.6, 2.6);
    for (let w = 275; w > 57; w -= 10) line('#62fff916', w);
    line('#d2fff1', 78); line('#ffdda4', 70); line('#bd926a', 35); line('#fff0c9', 20);
    for (const side of [-1, 1]) for (let j = 0; j < 8; j++) {
      const x = -545 + j * 156, y = Math.sqrt(814 ** 2 - x ** 2);
      c.beginPath(); c.moveTo(x - 113, 0); c.quadraticCurveTo(x + 150, side * y * .67, x - 85, side * y);
      line('#32d1cb', 107); line('#adf0d9', 80); line('#fbd9a1', 71); line('#89a777', 41);
      line('#f5d3a2', 25); c.setLineDash([7, 6]); line('#fff8de', 33); c.setLineDash([]); line('#998f78', 6);
    }
    c.beginPath(); c.moveTo(-1590, 0); c.lineTo(780, 0); line('#e9c593', 102); line('#fff4d5', 67); line('#877c6d', 22); line('#e6ddd1', 8);
    // Villas and planted lots along the fronds.
    for(const side of [-1,1]) for(let j=0;j<8;j++) {
      const x=-545+j*156, y=Math.sqrt(814**2-x**2);
      for(let i=0;i<34;i++) {
        const t=(i+1)/36;
        const px=(1-t)**2*(x-113)+2*t*(1-t)*(x+150)+t*t*(x-85);
        const py=(1.34*t*(1-t)+t*t)*side*y;
        for(const row of [-1,1]) {
          c.fillStyle=rand()<.33?'#64876c':'#f5f6e8'; c.fillRect(px+row*17-5,py-7,11,12);
        }
      }
    }
    c.restore();
    for (let i = 0; i < 100; i++) {
      c.save(); c.translate(shore(3000) + 80 + rand() * 2600, 1100 + rand() * 4200); c.rotate(rand() * TAU);
      c.beginPath(); c.moveTo(-11, 110); c.lineTo(0, 0); c.lineTo(11, 110); line('#ebffff80', 3);
      c.fillStyle = '#fff'; c.fillRect(-3, -10, 6, 21); c.restore();
    }
  });
  map.flipY = false; map.anisotropy = 4; return map;
}

const facadeVS = `varying vec3 world; varying vec3 norm; varying vec3 tint; varying vec2 coord;
void main(){
  vec4 p=instanceMatrix*vec4(position,1.);
  world=p.xyz;
  norm=normalize(mat3(instanceMatrix)*normal);
  tint=instanceColor;
  coord=uv*vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));
  gl_Position=projectionMatrix*viewMatrix*p;
}`;
const facadeFS = haze + `varying vec3 norm; varying vec3 tint; varying vec2 coord;
float band(float x,float width){
  float a=min(.48,fwidth(x)*.55+.002);
  return 1.-smoothstep(width-a,width+a,abs(fract(x)-.5));
}
void main(){
  vec3 n=normalize(norm), ray=normalize(world-cameraPosition), reflected=reflect(ray,n);
  float glow=pow(max(0.,dot(sun,reflected)),30.);
  float light=.40+.65*max(0.,dot(n,normalize(vec3(.65,.8,.27))));
  vec2 cell=coord/vec2(2.5,3.7);
  vec2 tile=floor(cell);
  float shade=fract(52.982*fract(dot(tile,vec2(.06711,.00584))));
  float ref=fbm(reflected.xy*.32+world.xy*.0007);
  vec3 glass=tint*(.69+ref*.58+ray.y*.28)+vec3(1.,.84,.61)*glow;
  glass+=.105*shade+.12*pow(1.-abs(dot(n,ray)),3.);
  glass*=.74+.41*smoothstep(.19,.69,noise2d(vec2(tile.x,17.)*.0078125));
  vec3 panel=vec3(.99,.89,.739)*light;
  float floorLine=band(cell.y,.057+.04*step(.3,tint.r));
  float girder=band(cell.x*.25,.038);
  float grid=max(floorLine,max(girder,band(cell.x,.036)*.49));
  vec3 c=mix(glass,panel,grid);
  c=mix(c,panel*.63,band(cell.y*.115,.021));
  c*=.61+.39*smoothstep(.0,390.,world.y);
  c+=vec3(.62,.51,.35)*pow(max(0.,dot(reflected,vec3(.1,-.35,.93))),97.);
  c+=vec3(1.,.91,.7)*pow(glow,10.)*(1.1+shade);
  if(abs(n.y)>.7) c=vec3(.83,.791,.72)+shade*.09;
  gl_FragColor=vec4(aerial(c,world),1.);
}`;
function city(scene, uniforms) {
  const rng = random(904), material = new T.ShaderMaterial({ uniforms, vertexShader: facadeVS, fragmentShader: facadeFS });
  const boxes = new T.InstancedMesh(new T.BoxGeometry(), material, 5400);
  const drums = new T.InstancedMesh(new T.CylinderGeometry(.5,.5,1,16), material, 960);
  scene.add(boxes, drums); boxes.count = drums.count = 0;
  const obj = new T.Object3D(), metal = new Parts();
  const palette = [0x418cb3,0x345878,0x226680,0x184265,0x6289a3,0xb49f90,0x819ba8,0x5b6a83];
  function block(x, s, base, w, h, d, color, yaw = 0, round = false) {
    const m = round ? drums : boxes;
    obj.position.set(x, base + h / 2, -s); obj.rotation.y = yaw; obj.scale.set(w, h, d); obj.updateMatrix();
    m.setMatrixAt(m.count, obj.matrix); m.setColorAt(m.count++, new T.Color(color).convertLinearToSRGB());
  }
  function tower(x, s, h, w, yaw, kind, special = false) {
    const c = palette[Math.floor(rng() * palette.length)];
    const tiers = kind === 1 ? 6 : kind === 2 ? 3 : 1;
    for (let j = 0; j < tiers; j++) {
      const k = kind === 2 ? 1 - j * .13 : 1;
      block(x, s, j * h / tiers, w * k, h / tiers + .2, w * k, c, yaw + (kind === 1 ? j * .115 : 0), kind === 3);
    }
    block(x, s, h, w * .72, w * .14, w * .72, c, yaw, kind === 3);
    if (h > 170) {
      block(x, s, h + w * .14, w * .31, w * .24, w * .36, c, yaw);
      if (kind === 2 || special) metal.drum(0xeee1cd, x, h + w * .55, -s, 1, w * .89, 1);
    }
    if (special || (h > 220 && kind === 0)) for (const a of [-1,1]) for (const b of [-1,1]) {
      metal.box(0xfff1db, x + a * w * .48, h / 2, -s + b * w * .48, 3, h + 8, 3);
      metal.box(0xcbdef0, x + a * w * .50, h / 2, -s + b * w * .33, 1.5, h, 1.4);
    }
  }
  for (let s = 40; s < 6650; s += 78) for (let x = -2570; x < shore(s) - 54; x += 79) {
    if (Math.abs(x) < 146 || rng() < .46) continue;
    const edge = shore(s) - x, beach = edge < 560;
    const h = (beach ? 68 : 18) + rng() ** 3 * (beach ? 338 : 161);
    tower(x + rng() * 15, s + rng() * 18, h, 29 + rng() * 32, -.2, h < 100 ? 0 : Math.floor(rng() * 4));
  }
  // Stepped, three-lobed spire, with vertical silver ribs converging on the mast.
  for (let j = 0; j < 18; j++) {
    const r = 48 - j * 2.42, y = j * 47;
    block(-305, 3380, y, r * 2, 47, r * 2, 0x649aba, 0, true);
    for (let k = 0; k < 3; k++) {
      const a = k * TAU / 3, dx = Math.cos(a), dz = Math.sin(a), l = r * (1.18 + .38 * ((k + j) % 3));
      block(-305 + dx * l, 3380 + dz * l, y, r * 1.6, 47, r * 1.6, 0x5384a6, 0, true);
      metal.drum(0xffefdb, -305 + dx * (l + r * .79), y + 24, -3380 - dz * (l + r * .79), 1.68, 48, 1.68);
    }
  }
  metal.drum(0xd1e8ef, -305, 898, -3380, 2.2, 171);
  for (const g of GATES) if (g.kind === 'tower') for (const side of [-1,1]) {
    tower(g.x + side * (g.r + 28), g.s, g.h + 72, 50, 0, 0, true);
    for (const a of [-1, 1]) {
      const x = g.x + side * (g.r + 3);
      metal.box(0xff5820, x, g.h, -g.s + 22 * a, 2.7, 102, 4);
      for (let k = -3; k <= 3; k++) metal.box(0xfff6db, x, g.h + k * 15, -g.s + 22 * a, 3.1, 5, 4.5);
    }
  }
  // Beachfront skyline and piers, spaced clear of the landing approach.
  for (let i = 0; i < 34; i++) {
    const s = 2270 + i * 64, x = shore(s);
    metal.box(0xcab496, x + 51, -1.7, -s, 125, 2, 6);
    for (let j = 0; j < 6; j++) {
      metal.box(0xffffff, x + 24 + j * 16, -1.15, -s + 14, 7, 3, 17 + rng() * 7);
      metal.box(0x275978, x + 24 + j * 16, .54, -s + 14, 4, 1, 9);
    }
  }
  metal.build(scene);
}

// Layered soft cumulus billboards. Leave a clearing along the racing line;
// peripheral banks pass above the lens as the pilots dive beneath them.
function clouds(scene) {
  const rng = random(91);
  const map = canvasMap(512, c => {
    for (let j = 0; j < 220; j++) {
      const x = 98 + rng() * 316, y = 296 - rng() * (195 - Math.abs(x - 256) * .95), r = 16 + rng() * 73;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, y > 246 ? '#bbd7e7c9' : '#fffef8dc'); g.addColorStop(.66, '#ffffff46'); g.addColorStop(1, '#ffffff00');
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  const mat = new T.SpriteMaterial({map, transparent: true, opacity: .73, depthWrite: false});
  for (let j = 0; j < 40; j++) {
    const cloud = new T.Sprite(mat), w = 300 + rng() * 650;
    const side = j % 2 ? 1 : -1;
    cloud.position.set(side * (w * .46 + rng() * 1830), 644 + rng() * 492, -rng() * 5200);
    cloud.scale.set(w * 1.5, w * .68, 1); scene.add(cloud);
  }
  const wisps=[];
  for (const s of [696, 1003, 1334]) for (const side of [-1,1]) {
    const puff=new T.Sprite(mat.clone());
    puff.position.set(side*109,1200-s*.36+26,-s);
    puff.scale.set(296,130,1); scene.add(puff); wisps.push(puff);
  }
  return camera=>{
    for(const puff of wisps) {
      const distance=camera.position.z-puff.position.z;
      puff.visible=distance>0 && distance<570;
      puff.material.opacity=.66*clamp(distance/48)*clamp((570-distance)/150);
    }
  };
}
export function gulf(scene) {
  const rng = random(269);
  const grain = canvasMap(64, (c, n) => {
    for (let i = 0; i < n * n; i++) { c.fillStyle = `rgb(${rng()*255},0,0)`; c.fillRect(i % n, Math.floor(i / n), 1, 1); }
  });
  const uniforms = { time: {value: 0}, sun: {value: V(.153,.107,-1).normalize()}, grain: {value: grain}, coast: {value: chart()} };
  scene.fog = new T.FogExp2(0xb4d7ea, .00066);
  const key = new T.DirectionalLight(0xfff1d6, 2.24); key.position.set(6, 8, 1);
  scene.add(key, new T.HemisphereLight(0xf4faff,0xbdd4f2,1.78));
  const dome = mesh(scene, new T.SphereGeometry(13400, 32, 20), new T.ShaderMaterial({
    uniforms, vertexShader, fragmentShader: sky, side: T.BackSide, depthWrite: false,
  }));
  dome.renderOrder = 5;
  const water = mesh(scene, new T.PlaneGeometry(24000,24000), new T.ShaderMaterial({uniforms, vertexShader, fragmentShader: sea}));
  water.rotation.x = -Math.PI / 2; water.position.y = -2.5;
  city(scene, uniforms);
  const drift=clouds(scene);
  return (camera, time) => {
    drift(camera);
    uniforms.time.value = time; dome.position.copy(camera.position);
  };
}
