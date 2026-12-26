import { box as b, line, oval, star, surface } from './pixels.js';
import { HZ, END, timeSec } from './set.js';

const dark = '#09071e', mint = '#44ffed', violet = '#ac65ff', pink = '#ff37be', lemon = '#ffe541';
const lights = [mint, pink, lemon, violet];
const sin = Math.sin, cos = Math.cos, round = Math.round;
function random(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}
export function glow(c, x, y, r, color, alpha = 1) {
  const g = c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color); g.addColorStop(1,color+'00');
  const a = c.globalAlpha;
  c.globalAlpha *= alpha; b(c,x-r,y-r,r*2,r*2,g); c.globalAlpha = a;
}
function gradient(c,y,Y,colors) {
  const g=c.createLinearGradient(0,y,0,Y);
  colors.forEach((color,i) => g.addColorStop(i/(colors.length-1),color));
  return g;
}
function triangle(c,x,y,X,Y,end,top,fill) {
  c.beginPath(); c.moveTo(x,y); c.lineTo(X,Y); c.lineTo(end,top); c.fillStyle=fill; c.fill();
}

function sky(c,w,h,ground,rand,title) {
  b(c,0,0,w,h,gradient(c,0,ground,[dark,'#100d3b','#211055','#551881','#bf249c','#ff6c76']));
  glow(c,w/2,ground*.85,ground*.68,'#f13cff',.39);
  for(let i=0;i<w*ground/420;i++) {
    const x=rand()*w, y=rand()*ground*.85;
    const tint=['#74679f','#eaabff','#a48cdb','#539efe','#fffbe9'][i%5];
    if (i%12===1) { glow(c,x,y,6,'#bb7cff',.4); star(c,x,y,i%4+1,tint); }
    else b(c,x,y,1,1,tint);
  }
  const moonX=round(w*(w<h ? (title ? .53 : .08) : .16));
  const moonY=round(ground*(w<h ? (title ? .13 : .2) : .34));
  glow(c,moonX,moonY,32,'#8678ff',.46);
  for(let y=-10;y<=10;y++) {
    const r=round(Math.sqrt(107-y*y)), cut=round(Math.sqrt(Math.max(0,107-(y+4)**2)));
    b(c,moonX-r,moonY+y,Math.min(2*r,Math.max(0,6+r-cut)),1,'#fff6bd');
  }
  star(c,moonX+6,moonY-6,2,lemon);
  // Thin, broken sunset clouds with a lit lower edge.
  for(let i=0;i<28;i++) {
    const x=rand()*w, y=round((.46+.46*rand())*ground), size=round(5+rand()*21);
    const base = y>ground*.72 ? '#ab2ca4' : '#512087';
    c.globalAlpha=.32+rand()*.5;
    for(let k=0;k<6;k++) {
      const a=x+rand()*size*2, n=round(rand()*size*.48);
      for(let j=0;j<n;j+=2) b(c,a-size*.6-j,y-n+j,size+j*2,n-j,base);
    }
    b(c,x-size,y,size*3,1,y>ground*.7?'#ff7aba':'#aa50ef');
    b(c,x+size*2,y+2,size*.7,1,'#ff91c8'); c.globalAlpha=1;
  }
  for(let j=0;j<3;j++) {
    for(let x=0;x<w;x++) {
      const y=round(ground-(.14-j*.045)*ground+sin(.051*x+2*j)*4+sin(.094*x+j)*2+sin(x*.016+j)*6-rand()*(2+j));
      b(c,x,y,1,h-y,['#752081','#4e1a75','#26114d'][j]);
    }
  }
  // Scraggly gum trees above the ridge, silhouetted against the haze.
  for (let i=0;i<32;i++) {
    const x=rand()*w, height=(.06+rand()*.15)*ground, y=ground-height, ink=i<22?'#210e43':'#100c31';
    line(c,x,ground,x+2,y,ink,2);
    for(let k=0;k<6;k++) {
      const a=x+(rand()-.5)*height, z=y+rand()*height*.5;
      line(c,x+1,y+height*.62,a,z,ink);
      for(let j=0;j<6;j++) oval(c,a+(rand()-.5)*12,z+rand()*5,round(1+rand()*6),round(1+rand()*3),ink);
    }
  }
}

function truss(c,x,y,n,horizontal=false) {
  c.save(); c.translate(round(x),round(y)); if (horizontal) { c.rotate(-Math.PI/2); }
  b(c,0,0,6,n,'#150c33');
  b(c,0,0,1,n,'#845694'); b(c,5,0,1,n,'#b478c9');
  for(let i=0;i<n-4;i+=5) line(c,1,i,4,i+4,'#754e95');
  c.restore();
}
function stage(c,m,g,r) {
  const y=g-r;
  glow(c,m,y+4,1.85*r,'#ff1dce',.88);
  // The main stage is an enormous segmented rising sun, framed by trusses.
  for(let i=-r;i<=r;i++) {
    const x=round(Math.sqrt(r*r-i*i));
    if(i<0 || i%5>Math.floor(i*2/r)) b(c,m-x,g+i*.85-r*.6,x*2,1,`hsl(${47-41*i/r}deg 100% ${62-9*i/r}%)`);
  }
  for(const d of [-1,1]) {
    for(let j=0;j<3;j++) {
      const x=m+d*round((.98+j*.54)*r), height=round(r*(1.16-.19*j));
      b(c,x-r*.23,g-height,r*.46,height,'#1d0c3d');
      for(let k=0;k<height-1;k+=2) {
        const z=g-height+k;
        b(c,x-r*.19,z+1,r*.38,1,['#ff75cf','#b163ff','#408dfb'][j]);
        b(c,x+sin(k*.32)*r*.11-2,z+1,4,1,'#fff6eb');
      }
      for(const side of [-1,1]) b(c,x+side*round(r*.23),g-height,1,height,'#3cf6ff');
    }
    truss(c,m+d*round(1.48*r)-3,g-round(1.55*r),round(1.55*r));
    truss(c,m+d*round(2.5*r)-3,g-r,r);
    const x=m+d*round(1.48*r);
    line(c,x,y-r*.55,x,y-r*.98,'#29134c');
    for(let j=0;j<16;j++) b(c,x+j+1,y-r*.98+sin(j*.5),1,6-j*.3,d<0?mint:pink);
    for(let i=0;i<5;i++) b(c,x-1,y-r*.4+i*7,3,2,lemon);
    for(let j=0;j<3;j++) {
      const a=m+d*(r+5+j*4);
      line(c,a,g,m+d*(3+j*4),y-r*.34,d<0?pink:mint,2);
    }
  }
  truss(c,m-round(r*.88),g-5,round(r*1.76),true);
  b(c,m-r*.55,g-14,r*1.1,14,dark); b(c,m-r*.55,g-13,r*1.1,2,lemon);
  for(let j=-4;j<=4;j++) b(c,m+j*4,g-9,2,8,pink);
}
function speaker(c,x,y,size,beat) {
  b(c,x-2,y-1,size+4,size*2+2,dark);
  b(c,x-1,y,size+2,size*2,'#522262');
  for(let i=0;i<2;i++) {
    const r=Math.floor(size/2), z=y+r+i*size;
    b(c,x,y+i*size,size,size,'#170e30');
    oval(c,x+r,z,r-1,r-1,'#42144d');
    const pulse=r-3+round(beat);
    oval(c,x+r,z,pulse,pulse,i?pink:violet);
    oval(c,x+r,z,pulse-1,pulse-1,dark);
    oval(c,x+r,z,round(r*.4),round(r*.4),'#643671');
  }
}
function lasers(c,w,m,g,r,t,beat) {
  c.save(); c.globalCompositeOperation='lighter';
  for(const d of [-1,1]) for(let j=0;j<4;j++) {
    const x=m+d*round((j%2===0?1.48:2.5)*r), y=g-round((j%2===0?1.5:1)*r);
    const color=[mint,pink,'#6731ff','#f5258f'][j];
    const a=.22+.45*j+sin(t*.87+j*1.8+d*.28)*.32;
    const distance=Math.max(w,g), X=x+sin(a)*distance*d, Y=y-cos(a)*distance;
    const cone=c.createLinearGradient(x,y,X,Y);
    cone.addColorStop(0,color+'80'); cone.addColorStop(.53,color+'0a'); cone.addColorStop(1,color+'00');
    triangle(c,x,y,X,Y,X-d*distance*.23,Y-distance*.08,cone);
    c.strokeStyle=color; c.lineWidth=1;
    for(let k=0;k<3;k++) {
      c.globalAlpha=(.61+.24*beat)/(k+1);
      c.beginPath(); c.moveTo(x,y); c.lineTo(X-k*d*distance*.05,Y-k*distance*.024); c.stroke();
    }
    c.globalAlpha=1; glow(c,x,y,14+beat*7,color,.9); star(c,x,y,3,'#fff');
  }
  c.restore();
}
function cardboard(c,x,y,kind,sway,scale) {
  c.save(); c.translate(round(x),round(y)); c.scale(scale,scale); c.rotate(sway);
  b(c,-1,-48,2,58,'#37203d'); b(c,-1,-48,1,58,'#a9766b');
  c.translate(0,-45);
  if (kind===1) {
    oval(c,0,0,14,14,'#402039'); oval(c,0,0,13,13,'#ff9d21'); oval(c,0,-1,12,12,'#ffe441');
    oval(c,-5,-4,1,3,dark); line(c,3,-3,5,-5,dark,2); line(c,5,-5,7,-3,dark,2);
    for(let i=-7;i<8;i++) b(c,i,2-i*i*.03,1,5-i*i*.07,dark);
    oval(c,1,6,3,3,'#ff3971'); b(c,1,4,1,3,'#952155');
  } else if(kind===2) {
    oval(c,0,-2,11,12,'#6def74');
    for (const d of [-1,1]) {
      line(c,d*7,-5,d*3,-1,dark,3); b(c,d*5,-3,3,2,dark);
    }
    b(c,-2,5,4,1,dark);
  } else {
    b(c,-19,-13,38,26,'#512339'); b(c,-18,-12,36,24,'#cc824c'); b(c,-18,-12,35,23,'#e4ae6d');
    for(let j=-9;j<12;j+=5) b(c,-18,j,35,1,'#dba463');
    for (const d of [-1,1]) b(c,13*d-3,-13,6,3,'#f7e0b1');
    c.font='10px Doof, monospace'; c.textAlign='center'; c.fillStyle='#361a33';
    c.fillText(kind===0?'YEAH':'HI',0,-1); c.fillText(kind===0?'NAH':'MUM',0,9);
  }
  c.restore();
}
function hand(c,x,y,d,size,tint,kind) {
  c.save(); c.translate(round(x),round(y)); c.scale(d*size,size);
  line(c,0,0,6,-8,dark,4); line(c,6,-8,4,-18,dark,3);
  b(c,3,-19,5,2,tint); b(c,3,-22,5,3,dark); b(c,2,-23,2,3,dark);
  if(kind===1) {
    glow(c,7,-29,7,tint,.48); line(c,5,-22,9,-35,tint,2);
  } else if(kind===2) {
    b(c,3,-27,2,6,dark); b(c,7,-26,1,5,dark);
  } else if(kind===3) {
    b(c,2,-27,7,10,dark); b(c,3,-26,5,7,'#ad67ff'); b(c,4,-26,3,4,mint);
  } else b(c,4,-26,2,6,dark);
  c.restore();
}
function dancer(c,p,t,beat,layer) {
  const {x,y,a,k,s,ink,tint}=p;
  const z=round(y+(sin(a+t*6)*2-beat*2)*s), X=round(x+sin(t*3+a)*s*1.7);
  c.save(); c.translate(X,z); c.scale(s,s);
  if(layer<2 && k%3===0) line(c,0,1,5+sin(t*4+a)*4,-12,ink,2);
  b(c,-6,4,13,20,ink); b(c,-8,6,17,18,ink);
  oval(c,0,0,4,5,ink); b(c,-2,3,5,4,ink);
  if (layer===2) {
    b(c,-2,-5,5,1,'#492562'); b(c,-4,-3,1,3,'#4b2464');
    if(k%4===1) { b(c,-5,-6,11,5,ink); b(c,-7,-3,15,2,ink); b(c,-5,-4,11,1,tint); }
    if(k%4===2) { oval(c,-3,-5,2,2,ink); oval(c,4,-5,2,2,ink); }
    if(k%4===3) b(c,-4,-2,9,1,tint);
    if (k%2===0) hand(c,6,7,1,.8,tint,k%5);
    if (k%3!==0) hand(c,-6,7,-1,.9,tint,k%4);
  }
  c.restore();
}

function punters(c,m,g,w,s,reduced) {
  const now=timeSec(s), mateAge=now-s.lastMateSec, bonkAge=now-s.lastBonkSec;
  for (let i=0;i<s.mates;i++) {
    const d=i%2?1:-1, newest=!reduced && i===s.mates-1, a=(reduced?0:now*8)+i;
    const x=m+d*(16+10*Math.floor(i/2)+(newest?w*.36*Math.max(0,1-mateAge)**2:0));
    const y=g+26+sin(a)*3;
    oval(c,x,y,5,6,'#120b25'); b(c,x-5,y,10,2,lights[i%4]);
    b(c,x-2,y+1,1,1,'#fff'); b(c,x+2,y+1,1,1,'#fff');
    if(newest && mateAge<1.4) {
      const z=y-14+Math.sin(a);
      b(c,x-3,z,3,2,pink); b(c,x+1,z,3,2,pink);
      for(let k=0;k<4;k++) b(c,x-3+k,z+2+k,7-k*2,1,pink);
    }
  }
  if(reduced) return;
  if(bonkAge<1) {
    const x=m+s.victim*w*.32, y=g+25-round(17*sin(Math.PI*bonkAge));
    oval(c,x,y,9,10,dark); oval(c,x,y,7,8,'#ef825a');
    b(c,x-8,y-8,16,6,'#ee3fa6'); b(c,x-11,y-4,22,2,'#ffe551');
    for(const d of [-1,1]) {
      const a=x+d*4;
      line(c,a-1,y,a+1,y+2,dark); line(c,a-1,y+2,a+1,y,dark);
    }
    b(c,x-1,y+4,3,3,dark);
    for(let k=0;k<3;k++) star(c,x+10*sin(bonkAge*9+k*2.1),y-12+cos(bonkAge*9+k*2.1)*2,2,lemon);
  }
  const age=now-s.lastHitSec;
  if(age<.76) for(let i=0;i<26;i++) {
    const x=m+(i%2?1:-1)*(age+.2)*w*(.14+i*.01);
    const y=g-(16+i*2)*sin(age*4)+age*18;
    b(c,x,y,2,2,lights[i%4]);
  }
}

// Timber and corrugated iron, seen from the open roller door at the title
// and from inside the workshop between sets.
function rafters(c,w,h,inside) {
  const m=w/2, depth=inside ? .26*h : Math.min(.105*h,.095*w);
  for(let x=0;x<w;x++) {
    const y=round((inside ? depth*.4 : -depth*.55)+depth*Math.abs(m-x)/m);
    b(c,x,0,1,y,['#46334f','#513958','#39283f','#27203a','#39253e'][x%5]);
    b(c,x,y-4,1,7,'#151026'); b(c,x,y-4,1,4,'#663b3f'); b(c,x,y-4,1,1,'#a35a4d');
  }
  if(inside) {
    for(let i=0;i<3;i++) {
      const x=m+(i-1)*w*.34;
      line(c,x,0,x+(m-x)*.15,h*.34,'#412536',7);
      line(c,x,0,x+(m-x)*.15,h*.34,'#98543c',2);
    }
    b(c,0,h*.27,w,9,'#291534'); b(c,0,h*.27,w,5,'#874639'); b(c,0,h*.27,w,1,'#ff925c');
    for(const d of [-1,1]) {
      const x=m+d*w*.29;
      b(c,x-30,h*.28,60,4,'#fffde3'); glow(c,x,h*.28,54,'#ffc987',.47);
    }
  }
}
function crate(c,x,y,beer=false) {
  b(c,x-1,y-1,37,28,dark); b(c,x,y,35,26,beer?'#126247':'#aa5640');
  b(c,x,y,27,25,beer?'#248d53':'#d78c53'); b(c,x,y,35,2,beer?'#6aff71':'#ffc963');
  b(c,x+28,y+4,5,2,'#391933');
  if(beer) {
    oval(c,x+13,y+13,10,8,'#ffe08d'); oval(c,x+13,y+13,9,7,'#116342');
    c.font='5px Doof, monospace'; c.fillStyle='#fff'; c.textAlign='center'; c.fillText('BEER',x+13,y+15);
    b(c,x,y+21,27,1,'#fbb653');
  } else {
    b(c,x+9,y,7,12,'#ffbc70'); b(c,x+2,y+16,12,6,'#ffe4a5'); b(c,x+3,y+17,8,1,'#713935'); b(c,x+3,y+19,5,1,'#713935');
    b(c,x+19,y+22,5,1,'#482330'); b(c,x+19,y+18,1,3,'#482330'); b(c,x+22,y+18,1,3,'#482330');
  }
}
function tub(c,x,y) {
  b(c,x,y+3,54,27,dark); b(c,x+3,y+5,36,22,'#201b35'); b(c,x+5,y+10,33,15,'#100f22');
  b(c,x-2,y,58,5,'#130e26'); b(c,x-2,y,58,2,'#554662'); b(c,x+41,y+4,9,4,'#3b3349');
  b(c,x+14,y+5,12,3,'#40344e');
}
function workshop(c,w,h,rand) {
  const floor=round(h*.72);
  for(let x=0;x<w;x++) b(c,x,0,1,h,['#352238','#42283b','#382439','#302035','#221a33','#22182c'][x%6]);
  for(let i=0;i<8;i++) b(c,w*i/7-4,0,7,h,'#371c27');
  for(let i=0;i<2;i++) {
    b(c,0,h*(.5+i*.15),w,6,'#191124'); b(c,0,h*(.5+i*.15),w,2,'#78504b');
    for(let j=0;j<w/23;j++) {
      const x=j*23, y=h*(.5+i*.15);
      if(j%4===2) tub(c,x,y-30);
      else if(j%4===0) crate(c,x,y-26);
      else { b(c,x,y-8,5,8,'#4e6968'); b(c,x,y-9,5,2,lemon); }
    }
  }
  b(c,0,0,w,h,'#190e2b66');
  b(c,0,floor,w,h-floor,gradient(c,floor,h,['#594050','#8b6870','#3b2c47']));
  for(let j=0;j<w;j++) b(c,rand()*w,floor+rand()*(h-floor),2+rand()*6,1,'#4d33494f');
  rafters(c,w,h,true);
  for(const d of [0,w-62]) {
    tub(c,d,floor-24); crate(c,d+5,floor-51); crate(c,d+32,floor-15); tub(c,d+12,floor+9);
  }
}
function clutter(c,w,h,inside) {
  const y=h-(inside ? 51 : 30);
  b(c,0,y+10,w,h-y,inside?'#1d102320':gradient(c,y,h,['#29203c','#130e28']));
  if(w>305 || inside) {
    tub(c,4,y+4); crate(c,-3,y-22); crate(c,31,y-11);
    tub(c,w-54,y); crate(c,w-62,y-25); tub(c,w-44,y-30);
  }
  crate(c,inside?40:-10,y+14); crate(c,w-(inside?80:30),y+9,true);
  if(!inside) b(c,0,y-32,w,90,gradient(c,y-32,h,['#130b2600','#150a2644','#08071980']));
}

// Static scenery is painted once at an integer pixel scale. Only the
// moving layers and lighting change during a frame.
export function venue(width,height,ground,mode) {
  const title=mode==='title', inside=mode==='shed';
  const unit=Math.max(1.4,Math.min(width/210,height/314,3.5));
  const w=round(width/unit), h=round(height/unit), m=round(w/2), g=round(ground/unit);
  const scene=surface(w,h), front=surface(w,h), c=surface(w,h), rand=random(378);
  const r=round(Math.min(w*.149,h*.128,g*.225));
  if(inside) workshop(scene,w,h,rand);
  else { sky(scene,w,h,g,rand,title); stage(scene,m,g,r); }
  if(title) rafters(front,w,h,false);
  if(inside || title) clutter(front,w,h,inside);
  const crowd=Array.from({ length:3 },(_,j)=>{
    const size=[.75,1,1.55][j];
    return Array.from({length:Math.ceil(w/(size*8))+2},(_,k)=>({
      x:round((k-.4)*size*8+rand()*5), y:round(g+[0,10,25][j]+rand()*(5+j*4)), a:rand()*7,
      s:size,k:Math.floor(rand()*30),ink:['#551257','#2a0a40',dark][j], tint:lights[Math.floor(rand()*4)],
    }));
  });
  const confetti=Array.from({length:round(w/4)},()=>({x:rand()*w,y:rand()*g,v:4+rand()*12,a:rand()*8}));
  let lastFrame=-1;
  return (t,beat,s,reduced) => {
    // Pixel scenery updates at 30 Hz; with motion off only a new mate
    // invalidates the static scene. The rig is composited independently.
    const frame=inside ? 0 : reduced ? (s?.mates ?? 0) : Math.floor(t*30);
    if (frame===lastFrame) return c.canvas;
    lastFrame=frame;
    c.drawImage(scene.canvas,0,0);
    if(!inside) {
      if(!reduced && s?.tick>END-8*HZ) b(c,0,0,w,g,gradient(c,0,g,['#ff4a7a00',`rgba(255,167,64,${.57*(1-(END-s.tick)/(8*HZ))})`]));
      lasers(c,w,m,g,r,t,beat);
      for(const d of [-1,1]) {
        const size=round(r*.57);
        speaker(c,round(m+d*r*1.24)-Math.floor(size*.5),g-2*size,size,beat);
        speaker(c,round(m+d*r*2.2)-Math.floor(size*.5),g-2*size+8,size,beat);
      }
      b(c,0,g+27,w,h,dark);
      for(const p of crowd[0]) dancer(c,p,t,beat,0);
      const age=s && !reduced ? t-s.lastHitSec : Infinity, droop=Math.max(0,1-age/1.6);
      for(const d of [-1,1]) {
        const side=round(Math.min(w*.368,r*3.48));
        const a=.13+sin(2*t+d)*.077+droop*.97;
        cardboard(c,m+d*side,g+(w<h?-10:10),d===-1?0:1,d*a,Math.min(1.2,w/254));
        if(w>440) cardboard(c,m+d*round(w*.42),g+21,d===1?2:3,d*(a-.24),.94);
      }
      for(const p of crowd[1]) dancer(c,p,t,beat,1);
      glow(c,m,g-5,r*2.3,pink,.14+.15*beat);
      for(const p of crowd[2]) dancer(c,p,t,beat,2);
      for(const d of [-1,1]) {
        const x=m+d*round(w*.326)+sin(t*3.2)*4, y=g+43+4*sin(t*6+d);
        hand(c,x,y,d,1.93,d<0?mint:pink,d<0?2:1);
      }
      if (s) punters(c,m,g,w,s,reduced);
      for(let i=0;i<confetti.length;i++) {
        const p=confetti[i], x=(p.x+sin(t+p.a)*9+w)%w, y=((p.y+p.v*t)%(g*.96))+g*.1;
        c.globalAlpha=.52+.45*sin(t*2+p.a);
        if(i%11===0) star(c,x,y,1,lemon);
        else b(c,x,y,i%3===0?2:1,i%3===1?2:1,lights[i%4]);
      }
      c.globalAlpha=1;
    }
    c.drawImage(front.canvas,0,0);
    return c.canvas;
  };
}
