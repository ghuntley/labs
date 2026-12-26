import { T, group, bake, box, cyl, panel, surface, rng, polygon, insignia } from './art.js';
import { WIDTH, LENGTH, DECK, clamp } from './flight.js';

function deckPaint() {
  // 2 cars per tile. Dedicated threshold and departure ends keep narrow
  // markings legible even on devices limited to 2048px textures.
  return [0,1,2].map(end => {
    const tex = surface(320,2048, (c,w,h) => {
      const r = rng(29);
      c.fillStyle = '#1253e1'; c.fillRect(0,0,w,h);
      for(let y = 0; y < h; y+=128) {
        c.fillStyle = `rgba(10,19,116,${r()*.14})`; c.fillRect(0,y,w,128);
        c.fillStyle = '#06164272'; c.fillRect(0,y,w,2);
        c.fillStyle = '#8aceff88'; c.fillRect(0,y+2,w,1);
        for(let x=6;x<w;x+=34) {
          c.fillStyle = '#00185866'; c.fillRect(x,y+4,3,3);
        }
      }
      c.fillStyle = '#fcffff';
      for (const x of [13,299]) c.fillRect(x,0,8,h);
      for(let y=0;y<h;y+=256) {
        if (end === 1 && y>=1280 || end === 2 && y<768) continue;
        c.fillRect(152,y+51,16,132);
      }
      if (end === 1) {
        c.fillRect(19,2015,282,14);
        for(let x=35;x<285;x+=32) c.fillRect(x,1578,23,398);
        c.save(); c.translate(160,1420); c.scale(.83,1.26);
        c.textAlign='center'; c.textBaseline='middle'; c.font='900 174px sans-serif'; c.fillText('07',0,0); c.restore();
      }
      if (end === 2) {
        for (let y=0;y<685;y+=226) polygon(c,'#ffcf08',39,196+y,160,56+y,281,196+y,281,260+y,160,120+y,39,260+y);
        for (const x of [28,248]) for (let y=830;y<2020;y+=310) c.fillRect(x,y,44,190);
      }
      for(let i=0;i<13600;i++) {
        c.fillStyle = r() < .5 ? '#c8ddff32' : '#08194023'; c.fillRect(r()*w,r()*h,r()*2,1+r()*3);
      }
      for(let i=0;i<85;i++) {
        const x=(r() < .5 ? 74 : 246)+r()*18-9;
        c.fillStyle='#0a17410c'; c.fillRect(x,r()*h,1+r()*7,24+r()*781);
      }
    });
    tex.anisotropy = 8;
    return new T.MeshLambertMaterial({ map:tex });
  });
}
function corrugated() {
  const tex=surface(1024,256, (c,w,h) => {
    c.fillStyle='#123694'; c.fillRect(0,0,w,h);
    c.fillStyle='#e1edff'; c.font='italic 900 56px sans-serif'; c.fillText('AEROFREIGHT',472,142);
    for(let i=0;i<3;i++) polygon(c,'#ffd034',378+i*24,105,396+i*24,105,412+i*24,122,396+i*24,140,378+i*24,140,394+i*24,122);
    c.font='bold 13px monospace';
    for(const [i,text] of ['RWLU  007  463','22G1','MAX. 30 480 KG','TARE  2 250 KG'].entries()) c.fillText(text,43,46+i*17);
    c.fillRect(47,141,33,23);
    c.fillStyle='#ffb624'; c.fillRect(47,175,33,19);
    for(let x=12;x<1014;x+=24) {
      c.fillStyle='#00083333'; c.fillRect(x,10,10,236);
      c.fillStyle='#00082777'; c.fillRect(x,10,4,236);
      c.fillStyle='#8fceff55'; c.fillRect(x+10,10,3,236);
    }
    c.fillStyle='#001358'; c.fillRect(0,243,1024,10); c.fillRect(0,1,1024,9);
  });
  return new T.MeshLambertMaterial({map:tex});
}
export function freight(scene) {
  const train = group(scene), bed = group(train), paint = deckPaint(), wall = corrugated();
  const ink = 0x152138, turquoise = 0x1699b9;
  let length = 0;
  const flag = new T.MeshBasicMaterial({ map:surface(128,128,c => {
    c.fillStyle='#113376'; c.fillRect(0,0,128,128); insignia(c,64,64,48);
  }) });
  const sign = new T.MeshBasicMaterial({ map:surface(256,64,c => {
    c.fillStyle='#151d34'; c.fillRect(0,0,256,64);
    for (let i=-1;i<8;i++) polygon(c,'#ffb615',i*44,0,i*44+22,0,i*44-10,64,i*44-32,64);
  }) });
  const shade = new T.MeshBasicMaterial({color:0x231b31,transparent:true,opacity:.48,depthWrite:false});
  for (let i=0;i<28;i++) {
    const runway = i<8, z=-length-6, l=runway ? 11.91 : i%3 ? 11.73 : 7.7;
    const w = runway ? WIDTH : 3.12;
    length += runway ? 12 : 14.2;
    box(bed,0x0d2f81,0,-1.305,z,w,2.54,l);
    for (const s of [-1,1]) {
      panel(bed,wall,s*(w/2+.005),-1.325,z,l,2.45).rotation.y=s*Math.PI/2;
      for(const side of [-1,1]) {
        const k = z+side*(l/2-.04);
        box(bed,0x174cba,s*w/2,-1.31,k,.065,2.55,.096);
        box(bed,0x6e8daa,s*(w/2-.04),-.12,k,.142,.13,.12);
        box(bed,0x112446,s*(w/2-.039),-.12,k+.06*side,.066,.071,.04);
      }
    }
    if (!runway) {
      for (let j=0;j<36;j++) box(bed,0x16409f,0,-.018,z+(j-17.5)*l/36,w-.16,.045,.162);
      panel(bed,flag,0,-1.32,z+l/2+.01,1.72,1.72);
    }
    box(bed,turquoise,0,-2.71,z,3.54,.28,11.97);
    box(bed,0x164467,0,-2.915,z,3.13,.17,12);
    box(bed,ink,0,-3.04,z,1.27,.225,14.2);
    for (const side of [-1,1]) {
      for (let j=-4;j<=4;j+=2) {
        box(bed,0x40c6cb,side*1.78,-2.694,z+j,.081,.28,.14);
        box(bed,0xffc747,side*1.784,-2.707,z+j+.34,.085,.1,.4);
      }
      for (const sideZ of [-1,1]) {
        const k = z+sideZ*4.25;
        box(bed,0x313546,side*.92,-3.18,k,.5,.403,2.58);
        for(const d of [-.724,.724]) {
          cyl(bed,ink,side*.843,-3.32,k+d,.467,.358,'x',14);
          cyl(bed,0x454754,side*1.039,-3.32,k+d,.298,.126,'x');
          box(bed,0x262c39,side*1.11,-3.36,k+d,.12,.3,.36);
        }
      }
    }
    panel(bed,shade,1.79,-DECK+.062,z-1.16,5.25,12.04).rotation.x=-Math.PI/2;
  }
  for (let i=0;i<LENGTH/24;i++) {
    panel(bed,paint[i===0?1:0],0,0,-12-i*24,WIDTH,24).rotation.x=-Math.PI/2;
  }
  // The departure arrows belong on the last clear car, not under the stack.
  paint[2].polygonOffset=true; paint[2].polygonOffsetUnits=-2;
  const end = panel(train,paint[2],0,0,-LENGTH+12,WIDTH,24);
  end.rotation.x=-Math.PI/2;
  // End doors, locking rods and rear stop lamps.
  for (const s of [-1,1]) {
    box(bed,0x123688,.81*s,-1.348,.007,1.54,2.34,.069);
    for(const y of [-.36,-1.02,-1.7,-2.29]) box(bed,0x10286b,.82*s,y,.051,1.41,.16,.017);
    for(const x of [.3,1.24]) {
      cyl(bed,0x94aabb,x*s,-1.322,.106,.031,2.33);
      box(bed,0x8798b4,x*s,-1.80,.14,.4,.06,.08);
    }
    box(bed,0xeff7ff,1.498*s,-.078,.093,.21,.083,.083);
    box(bed,0xff321a,1.61*s,-2.662,.112,.22,.184,.17);
    box(bed,0x142747,1.17*s,-2.984,.18,.48,.23,.42);
  }
  panel(bed,sign,0,-2.68,.19,2.6,.23);
  box(bed,0x112235,0,-3.11,.65,.48,.44,1.28);
  box(bed,0x152232,0,-2.56,-length-9,3.32,1.7,18);
  box(bed,0xde4226,0,-1.24,-length-9,2.75,2.44,17);
  box(bed,0xffb418,0,-.65,-length-15,3.28,2.44,4);
  box(bed,0x17334a,0,.05,-length-15,3.31,.62,4.02);
  bake(bed);
  return f=>{
    train.position.z=f.s;
    end.position.z=12-(f.course.cargo?.s ?? LENGTH);
  };
}

// Two receivers for the same projected silhouette. A wing can shade the
// sleepers and a tyre the deck in one frame, including across the rear edge.
export function aircraftShadow(scene) {
  const map=surface(256,256,c=>{
    c.translate(128,116);
    c.fillStyle='#0d1228';
    for (const s of [-1,1]) {
      c.save(); c.scale(s,1);
      polygon(c,'#0d1228',0,-34,116,-21,121,-13,120,4,0,9);
      polygon(c,'#0d1228',0,67,42,78,43,94,0,97); c.restore();
    }
    polygon(c,'#0d1228',0,-73,13,-59,15,-3,4,87,1,106,-4,87,-15,-3,-13,-59);
  });
  const clip = [new T.Plane(new T.Vector3(-1,0,0),WIDTH/2),new T.Plane(new T.Vector3(1,0,0),WIDTH/2),
    new T.Plane(new T.Vector3(0,0,-1)), new T.Plane(new T.Vector3(0,0,1))];
  const shadows = [0,1].map(i=>{
    const mat = new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,clippingPlanes:i ? null : clip});
    const m = panel(scene,mat,0,0,0,10,10); m.rotation.x=-Math.PI/2;
    return m;
  });
  return f=>{
    clip[2].constant=f.s; clip[3].constant=LENGTH-f.s;
    for (let i=0;i<2;i++) {
      const d=f.h+1.28+i*DECK, m=shadows[i];
      m.position.set(f.x+d*.76,i ? -DECK+.081 : .022,-d*.41);
      m.material.opacity=clamp(.62-d*.024,.09,.63);
      m.scale.x=10*Math.cos(f.bank);
    }
  };
}
