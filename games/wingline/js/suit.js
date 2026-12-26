import { T, V, Parts, group, mesh, patch, canvasMap } from './art.js';
import { clamp, ease, mix } from './flight.js';

const ink = 0x0d1827, grey = 0x283445, white = 0xfcfeff, lemon = 0xedff19, silver = 0xa4b2b9;
const sides = [-1, 1];
const mirror = new T.ShaderMaterial({
  vertexShader: `varying vec3 r;
  void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    r=reflect(normalize(p.xyz),normalize(normalMatrix*normal));
    gl_Position=projectionMatrix*p;
  }`,
  fragmentShader: `varying vec3 r;
  void main(){
    vec3 v=normalize(r);
    vec3 c=mix(vec3(.043,.027,.119),vec3(.989,.204,.019),smoothstep(-.76,.0,v.y));
    c=mix(c,vec3(1.,.786,.116),smoothstep(-.02,.13,v.y));
    c=mix(c,vec3(.99,.254,.031),smoothstep(.16,.8,v.y));
    c+=vec3(.84,.71,.56)*pow(max(dot(v,normalize(vec3(.25,.33,1.))),0.),50.);
    c+=vec3(.24,.13,.052)*step(.0,sin(v.x*57.))*step(v.y,-.05)*step(-.35,v.y);
    gl_FragColor=vec4(c,1.);
  }`,
});
// Procedural race livery. The wing weave, stitched lines and rib scallops
// follow the cloth UVs instead of floating on a decal above the arm.
function textile(leg) {
  const map = canvasMap(512, (c, w) => {
    c.fillStyle = '#edf6ff'; c.fillRect(0,0,w,w);
    const stripe = (color, x, k) => {
      c.fillStyle = color; c.beginPath(); c.moveTo(x,0); c.lineTo(x+k,0); c.lineTo(x+k-274,w); c.lineTo(x-274,w); c.fill();
    };
    if (leg) {
      c.fillStyle = '#141f30'; c.fillRect(0,0,w,w);
      for (const i of [240,300,360]) {
        c.beginPath(); c.moveTo(40,i-92); c.lineTo(256,i); c.lineTo(472,i-92);
        c.lineWidth = 34; c.strokeStyle = i === 240 ? '#f4f7ff' : '#eeff14'; c.stroke();
      }
    } else {
      stripe('#0e192a',270,338); stripe('#edff19',325,230); stripe('#0e192a',579,210);
      stripe('#ecff22',645,12); stripe('#161f30',175,27);
      c.fillStyle = '#0a1423'; c.fillRect(0,0,15,w); c.fillRect(w-16,0,16,w); c.fillRect(0,w-19,w,19);
    }
    for (let i = 0; i < 512; i += 64) {
      const g = c.createLinearGradient(i,0,i+64,0);
      g.addColorStop(0,'#081a3963'); g.addColorStop(.13,'#0015311b'); g.addColorStop(.59,'#ffffff17'); g.addColorStop(1,'#19283f38');
      c.fillStyle=g; c.fillRect(i,0,64,w); c.fillStyle='#ffffff60'; c.fillRect(i+2,0,1,w);
    }
    for (let i=0; i<w; i+=5) { c.fillStyle='#00132b10'; c.fillRect(0,i,w,1); }
  });
  map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  return new T.MeshPhongMaterial({map, side:T.DoubleSide, specular:0x191d26, shininess:19});
}
let legCloth, armCloth;
function head(parent, parts, detailed, color) {
  const h = group(parent); h.position.set(0,.084,-.89);
  const shell = new Parts(!detailed);
  shell.ball(ink,0,-.01,.013,.18,.184,.204);
  shell.ball(white,0,.019,.013,.179,.189,.199);
  shell.ball(ink,0,-.007,-.09,.188,.144,.159);
  shell.ball(white,0,-.108,-.067,.162,.081,.165);
  shell.ball(ink,0,-.154,-.101,.137,.035,.122);
  const glass = mesh(h, new T.SphereGeometry(1,detailed?48:16,detailed?32:12), mirror, 0,-.008,-.116);
  glass.scale.set(.186,.121,.157);
  if (detailed) {
    const stripe = (x,w,col) => {
      const geo = patch(5,36, (u,v)=>{
        const a = -1.07 + 3.3*v, b = x + w*u;
        return V(.181*Math.sin(b),.019+.192*Math.cos(b)*Math.cos(a),.013+.202*Math.cos(b)*Math.sin(a));
      });
      shell.add(geo,col,0,0,0);
    };
    stripe(-.26,.52,ink);
    for (const side of sides) {
      stripe(.33*side,.08*side,ink); stripe(.419*side,.24*side,color);
      shell.drum(ink,.17*side,.006,-.029,.052,.027,.052,0,0,1.57);
      shell.drum(silver,.186*side,.006,-.029,.033,.006,.033,0,0,1.57);
      shell.drum(ink,.191*side,.006,-.029,.016,.006,.016,0,0,1.57);
      shell.box(ink,side*.08,-.115,-.201,.064,.014,.023,.05,-side*.39);
    }
    shell.box(ink,0,.213,.015,.099,.024,.108);
    shell.box(grey,0,.253,.001,.099,.066,.063);
    shell.box(ink,0,.254,-.016,.093,.057,.048);
    shell.drum(0x40708d,-.017,.254,-.044,.023,.015,.023,1.57);
    shell.ball(0xff3915,.034,.273,-.042,.006,.006,.004);
  }
  shell.build(h);
  parts.ball(ink,0,.024,-.67,.145,.147,.178);
  return h;
}
// An arched ram-air foil with rounded noses, individual pressurised cells,
// paired risers and fan lines. The same rig is used by the paramotor teams.
export function foil(parent, color, width, height, simple = false) {
  const g = group(parent), p = new Parts(simple), n = simple ? 9 : 15;
  const arc = x => height - width * .14 * x * x;
  for (let i=0; i<n; i++) {
    const t = 2*(i+.5)/n-1, x = t*width/2;
    const tint = Math.abs(i-n/2+.5) < 1 || i===1 || i===n-2 ? white : i===0 || i===n-1 ? ink : color;
    p.ball(tint,x,arc(t),0,width*.74/n,width*.042,width*.181,0,0,-t*.52);
    p.ball(ink,x,arc(t)-width*.012,width*.146,width*.447/n,width*.014,width*.032,0,0,-t*.52);
    if (i%2===0) for (const side of sides) {
      const hand = V((t<0?-1:1)*width*.045,height*.16,0);
      p.rod(0x526879,hand,V(x,arc(t),side*width*.103),width*.00155);
    }
  }
  for (const s of sides) p.rod(ink,V(s*.038*width,0,0),V(s*.045*width,height*.16,0),width*.004);
  p.build(g); return g;
}
export function suit(scene, elite, color = lemon) {
  const root = group(scene), body = group(root), parts = new Parts(!elite);
  const hat = head(body, parts, elite, color);
  parts.ball(ink,0,0,-.267,.265,.169,.535);
  parts.ball(grey,0,-.004,.096,.221,.153,.282);
  parts.ball(ink,0,.125,-.227,.211,.145,.417);
  parts.ball(0x2a3849,0,.176,-.228,.186,.109,.362);
  parts.ball(ink,0,.187,-.198,.144,.109,.308);
  const wings = [], anchors = [];
  if (elite) {
    legCloth ??= textile(true); armCloth ??= textile(false);
    const patchMap = canvasMap(256,c => {
      c.fillStyle='#131d2b'; c.fillRect(0,0,256,256);
      c.fillStyle='#edff15'; c.fillRect(0,0,256,15); c.fillRect(0,240,256,16);
      c.fillStyle='#ffffff'; c.font='italic 900 156px sans-serif'; c.textAlign='center'; c.fillText('07',123,173);
      c.font='bold 30px sans-serif'; c.fillText('W I N G',128,218);
    });
    patchMap.colorSpace=T.SRGBColorSpace;
    const badge=mesh(body,new T.PlaneGeometry(.185,.218),new T.MeshBasicMaterial({map:patchMap}),0,.299,-.199);
    badge.rotation.x=-Math.PI/2;
  }
  for (const side of sides) {
    const x = side;
    const arm = group(body), sleeve = new Parts(!elite);
    arm.position.set(x*.15,0,-.54); wings.push(arm);
    sleeve.ball(ink,.16*x,0,0,.214,.137,.159,0,-.15*x);
    sleeve.ball(white,.39*x,.002,.066,.287,.109,.124,0,-.296*x);
    sleeve.ball(color,.62*x,-.015,.146,.207,.081,.098,0,-.46*x);
    sleeve.ball(ink,.741*x,-.015,.204,.119,.066,.084,0,-.38*x);
    sleeve.ball(grey,.837*x,-.026,.255,.098,.055,.071,0,-.42*x);
    if (elite) {
      for (let j=0;j<3;j++) {
        sleeve.drum(j===0?ink:lemon,(.298+.047*j)*x,.004,.036+.014*j,.112,.028,.13,0,-.31*x,1.57);
        parts.rod(j===0?color:grey,V(x*(.118+j*.021),.24-j*.012,-.474),V(x*(.12+j*.022),.241-j*.01,-.068),.009);
      }
      for (let j=0;j<4;j++) sleeve.ball(ink,(.884-.014*j)*x,-.037,.22+j*.03,.053,.024,.023,0,-.47*x);
      sleeve.ball(ink,.79*x,-.034,.299,.063,.028,.036,0,-.5*x);
      sleeve.box(0x111820,.676*x,.059,.177,.072,.027,.092,0,-.42*x);
      sleeve.box(0x80b8cb,.676*x,.073,.177,.051,.006,.065,0,-.42*x);
      parts.rod(grey,V(x*.24,.024,-.57),V(x*.175,.17,-.47),.042);
      parts.box(0xadb4bb,x*.196,.153,-.487,.063,.028,.081,.22,.14*x,-.77*x);
      parts.rod(ink,V(x*.226,.018,-.149),V(x*.17,.193,-.095),.031);
      parts.box(0xef3e18,.21*x,.103,-.113,.064,.069,.074,0,0,.34*x);
    }
    sleeve.build(arm);
    const wing = patch(elite?56:10,elite?22:6,(u,v)=>{
      const w = mix(.79,.165,v) - .061*Math.sin(v*Math.PI);
      const z = mix(.15*u+.05*u*u,1.317-.17*u,v);
      const rib = elite ? .013*Math.sin(u*8*Math.PI)**2 : 0;
      return V(x*u*w, (.113*Math.sin(u*Math.PI)+.036*Math.sin(v*Math.PI)+rib)*(.98-.47*v)-.05*u, z);
    });
    if (elite) mesh(arm,wing,armCloth);
    else new Parts().add(wing,color,0,0,0).build(arm);
    // Split legs, knees, reinforced boot and twin pyrotechnic pods.
    parts.ball(ink,.207*x,-.014,.414,.124,.136,.429,0,.245*x);
    parts.ball(white,.282*x,-.008,.648,.09,.101,.26,0,.18*x);
    parts.ball(color,.31*x,.0,.787,.088,.086,.162,0,.19*x);
    parts.ball(ink,.342*x,-.014,.944,.097,.09,.161,.13,.18*x);
    parts.ball(grey,.344*x,-.044,1.053,.084,.064,.067);
    parts.drum(silver,.419*x,.029,.91,.044,.194,.044,Math.PI/2);
    parts.drum(ink,.419*x,.029,.977,.048,.045,.048,Math.PI/2);
    parts.drum(0xff6424,.419*x,.029,1.013,.035,.03,.035,Math.PI/2);
    anchors.push(V(.419*x,.029,1.02));
  }
  const tail = patch(elite?44:10,14,(u,v)=> V((u-.5)*(.343+.366*v),.087-.052*v+.024*Math.sin(u*8*Math.PI)**2,.012+v*(1.024-.082*Math.sin(u*Math.PI))));
  const leg = elite ? mesh(body,tail,legCloth) : new Parts().add(tail,color,0,0,0).build(body);
  parts.build(body);
  const canopy=foil(root,color,6.7,4.65,!elite);
  canopy.position.y=1.24;
  canopy.visible=false;
  function pose(x,h,z,pitch,bank,yaw,tuck,open,t) {
    const pull = ease(clamp(open));
    root.position.set(x,h,z); root.rotation.set(0,yaw,bank*pull*.45,'YXZ');
    body.rotation.set(mix(pitch,1.48,pull),0,bank*(1-pull),'YXZ');
    body.position.y = pull * .99;
    hat.rotation.set(.19+.054*Math.sin(t*2),-.22*bank,0);
    leg.scale.x = 1 - .22*tuck;
    for(let j=0;j<2;j++) {
      const side=j?1:-1;
      wings[j].rotation.set(-.022*tuck,-side*(tuck*.42-pull*1.1),side*(.035*Math.sin(t*5+j)-tuck*.18)+bank*.12);
    }
    canopy.visible=open>0;
    if (canopy.visible) {
      canopy.scale.set(.05+.95*pull,.14+.86*Math.sin(pull*1.74),.21+.79*pull);
      canopy.rotation.x=.73*(1-pull);
    }
    body.updateWorldMatrix(true,false);
  }
  return {root,body,anchors,pose};
}
