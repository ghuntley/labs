import { matrix, box as b, surface } from './pixels.js';
import { venue, glow } from './venue.js';
import { deck, pulse } from './set.js';
import { tuning } from './tuning.js';

// The two boards share the same screw pattern, but have independent edge
// connectors. Draw the case in LED-pitch units at the matrix raster scale.
function casing() {
  const c=surface(864,384);
  c.scale(8,8); c.translate(6,4);
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  for (let j=0;j<2;j++) {
    const y=j*21-1;
    rect(-5,y-1,106,23,'#080613'); rect(-6,y,108,21,'#050510');
    rect(-4,y-.55,104,22,'#454561'); rect(-5.3,y+.4,106.6,20,'#343450');
    rect(-4.9,y+1,105.8,19,'#141324'); rect(-4,y,104,21,'#080916');
    rect(-4,y-.65,104,.34,'#8f85a8');
    for (const side of [0,1]) {
      const x=side?96.6:-4.4;
      rect(x,y+1,3.8,19,'#282739'); rect(x+.45,y+1.2,2.9,18.5,'#112a34');
      for(let i=0;i<16;i++) {
        rect(x+.35,y+2+i*1.08,1,.38,i%3?'#626779':'#d1aa63');
        rect(x+2.45,y+2+i*1.08,.78,.42,i%4?'#8788a1':'#ebdeba');
      }
      for(const top of [y+4,y+12]) {
        rect(x+1,top,1.6,4.35,'#070d1f'); rect(x+1.2,top+.2,.33,3.7,'#6d5974');
      }
      rect(x+1.46,y+9.4,1,1,side?'#27ffbd':'#ff333c');
      for(const z of [y+.9,y+19.7]) {
        rect(x+.9,z-1,2,2,'#0e1120'); rect(x+1.15,z-.75,1.5,1.5,'#908999');
        rect(x+1.25,z-.54,1.2,.32,'#e5dae2'); rect(x+1.52,z-.22,.72,.58,'#252334');
      }
    }
  }
  return c.canvas;
}
function grip() {
  const c=surface(34,42);
  const pixels=(x,y,w,h,color)=>b(c,x,y,w,h,color);
  const edge='#231327', skin='#e67450', light='#ffbc77';
  pixels(12,7,20,20,edge); pixels(15,3,14,20,edge); pixels(9,21,18,21,edge);
  pixels(14,8,16,15,skin); pixels(17,5,10,6,light); pixels(11,21,14,21,skin);
  for(let i=0;i<4;i++) {
    const x=i===3?7:5, y=2+i*6;
    pixels(x-2,y,15,8,edge); pixels(x,y-2,11,10,edge);
    pixels(x,y,12,5,skin); pixels(x,y,10,3,light); pixels(x+7,y,3,1,'#ffedd5');
  }
  pixels(17,9,12,10,edge); pixels(16,8,8,10,edge);
  pixels(18,10,9,6,light); pixels(24,13,5,6,skin); pixels(18,10,4,4,'#ffdbb1');
  pixels(7,27,22,10,edge); pixels(9,29,18,5,'#3bdbde'); pixels(9,29,18,2,'#aeffef');
  pixels(14,29,3,5,'#4848a2'); pixels(21,29,3,5,'#4848a2');
  return c.canvas;
}
function pole(c,u,length,sway,time,ink,tight) {
  const w=Math.max(6,u*2.65), end=length*.44;
  const rect=(x,y,a,l,color)=>{c.fillStyle=color;c.fillRect(x*w,y,a*w,l);};
  rect(-.7,0,1.4,length,'#070716');
  rect(-.49,0,.98,end,'#635885'); rect(-.34,0,.59,end,'#afb7d3'); rect(-.21,0,.29,end,'#f8f1e6');
  rect(-.62,end,1.24,length-end,'#aa5118'); rect(-.47,end,.95,length-end,'#ffba0c'); rect(-.18,end,.4,length-end,'#ffed3f');
  for(const d of [-1,1]) {
    const x=d*u*51;
    c.beginPath(); c.moveTo(x,-3*u);
    c.bezierCurveTo((tight ? .68 : 1.06)*x+sway*15,length*.28,x*(tight ? .33 : .7)+Math.sin(time*2)*9,length*.55,d*w*.32,end);
    c.bezierCurveTo(-x*.12,end-length*.05,d*w*3,end+length*.32,d*w*.6,length);
    c.strokeStyle='#070519'; c.lineWidth=Math.max(2,u*.73); c.stroke();
    c.strokeStyle=d===1?'#774177':'#60428c'; c.lineWidth=Math.max(.65,u*.17); c.stroke();
    rect(x/w-.48,0,.96,u*4,'#171328'); rect(x/w-.37,0,.27,u*3,'#655982');
  }
  for(const y of [0,end-2*u,end+length*.24]) {
    const l=Math.min(5*u,length*.065);
    rect(-1.02,y,2.04,l*1.42,'#0c0a1b'); rect(-.9,y+l*.08,1.8,l,'#252337');
    rect(-.8,y+l*.22,.62,l*.7,'#474360'); rect(-.98,y+l*.87,1.96,l*.15,'#111028');
    rect(-.79,y+l*.52,1.58,l*.12,'#14142a');
  }
  glow(c,0,3*u,u*19,ink,.34);
}
export function createScene(canvas) {
  const c=canvas.getContext('2d',{alpha:false});
  const frame=matrix(), hardware=casing(), hand=grip();
  let w,h,rig,background,mode;
  function resize(view) {
    mode=view;
    w=canvas.clientWidth; h=canvas.clientHeight;
    const scale=Math.min(2,devicePixelRatio || 1,Math.sqrt(1_600_000/(w*h)));
    canvas.width=Math.round(w*scale); canvas.height=Math.round(h*scale);
    c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    const anchor=document.getElementById(view+'Rig').getBoundingClientRect();
    const menu=document.getElementById('launch').getBoundingClientRect();
    const dock=document.getElementById('controls').getBoundingClientRect();
    const floor=view==='hud'?dock.y:h;
    const top = document.getElementById('cue').getBoundingClientRect().bottom + 6;
    rig={x:anchor.x+anchor.width/2,y:anchor.y+anchor.width*.216,width:anchor.width,floor,top};
    const ground=view==='title' ? Math.min(.69*h,menu.y-(w<h?.069:.046)*h) : floor-.105*h;
    background=venue(w,h,ground,view);
  }
  function draw(time,s,upgrades,reduced) {
    if (!w || !h) return;
    // Freeze only decorative movement. Live tilt and meme selection still
    // use the current set, never a snapshot of it.
    if (reduced) time = 0;
    const title=mode==='title', shed=mode==='shed', playing=mode==='hud';
    const id=title?4:shed?2:s.live, color=title?'#20caff':deck[id].color;
    const beat=reduced ? 0 : pulse(time);
    c.imageSmoothingEnabled=false;
    c.drawImage(background(time,beat,playing?s:null,reduced),0,0,w,h);
    const {x,floor,top}=rig;
    const length=floor-rig.y;
    const tilt=playing?s.tilt:0;
    const width=rig.width*(1-(w<h ? .075 : 0)*Math.abs(tilt));
    const angle=tilt*Math.min(.31,w*.22/length);
    const u=width/108;
    // Move the grip as well as the tip on narrow screens, so even a red-zone
    // correction doesn't hide the board behind the cue or outside the viewport.
    const leftRoom = Math.max(0, w/2 - width*(.5*Math.cos(angle)+.22*Math.abs(Math.sin(angle))) - 4);
    const dx = Math.sign(angle)*Math.min(Math.abs(Math.sin(angle)*length),leftRoom);
    const limit = top + width*(.22+.5*Math.abs(Math.sin(angle)));
    const y=playing ? Math.max(limit,rig.y-upgrades.pole*length*.026) : rig.y;
    c.save(); c.translate(x+dx,y); c.rotate(angle);
    c.globalCompositeOperation='lighter';
    glow(c,0,-7*u,62*u,title?'#ff306e':color,.22+.045*beat);
    glow(c,0,15*u,54*u,color,.18);
    if(!shed) glow(c,0,(floor-y)*.78,width*.37,color,.10+.05*beat);
    c.globalCompositeOperation='source-over';
    c.save(); c.translate(0,u*21);
    const exposed=(floor-y)/Math.cos(angle)-u*21;
    pole(c,u,exposed*1.12,tilt,time,color,w<h && title);
    if (playing) {
      const scale=Math.min(2.2,exposed/89);
      const wrist=exposed-22*scale;
      // Continue the sleeve behind the deck instead of cutting the hand off
      // at the point where the balance bar starts.
      b(c,-4*scale,wrist+36*scale,18*scale,h,'#231327');
      b(c,-2*scale,wrist+37*scale,14*scale,h,'#b14c44');
      b(c,-2*scale,wrist+37*scale,8*scale,h,'#e67450');
      c.drawImage(hand,-13*scale,wrist,34*scale,42*scale);
    }
    c.restore();
    c.imageSmoothingEnabled=true; c.imageSmoothingQuality='low';
    c.drawImage(hardware,-54*u,-24*u,width,48*u);
    const source=frame(id,time);
    for(const j of [0,1]) {
      const Y=(j===0?-20.45:.45)*u;
      c.drawImage(source,0,j*160,768,160,-48*u,Y,96*u,20*u);
      if(playing && upgrades.panels) {
        c.globalCompositeOperation='lighter'; c.globalAlpha=.11*upgrades.panels;
        c.drawImage(source,0,j*160,768,160,-48*u,Y,96*u,20*u);
        c.globalCompositeOperation='source-over'; c.globalAlpha=1;
      }
    }
    if (playing && !reduced && s.recoverySec > 0) {
      const alpha = tuning.bonkFlashOpacityRatio * s.recoverySec / tuning.bonkRecoverySec;
      b(c,-54*u,-24*u,width,48*u,`rgba(255,20,75,${alpha})`);
    }
    c.restore();
    if (playing) {
      const fade=c.createLinearGradient(0,floor+16,0,floor+50);
      fade.addColorStop(0,'#09071e00'); fade.addColorStop(1,'#09071e');
      b(c,0,floor,w,h-floor,fade);
    }
  }
  return {resize,draw};
}
