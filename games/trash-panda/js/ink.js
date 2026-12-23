// Shared Canvas drawing primitives. All artwork is in local, resolution-independent units.
export const INK = '#080f24', CREAM = '#fff6da', SUN = '#ffcf40', MINT = '#65ffda';
export const TAU = 2 * Math.PI;
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export function random(seed) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
}
export function buffer(w, h, dpr = 1) {
  const el = document.createElement('canvas');
  el.width = Math.ceil(w * dpr); el.height = Math.ceil(h * dpr);
  const c = el.getContext('2d'); c.scale(dpr, dpr);
  return c;
}
const brushes = new WeakMap(), paths = new Map();
export function pens(c) {
  if (brushes.has(c)) return brushes.get(c);
  function shape(p, fill, stroke, width) {
    if (fill) { c.fillStyle = fill; c.fill(p); }
    if (stroke) {
      c.strokeStyle = stroke; c.lineWidth = width; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(p);
    }
  }
  function path(d, fill, stroke, width = 2) {
    let p = paths.get(d);
    if (!p) { p = new Path2D(d); if (paths.size < 1100) paths.set(d, p); }
    shape(p, fill, stroke, width);
    return p;
  }
  function line(coords, stroke, width = 2, fill) {
    const p = new Path2D(); p.moveTo(coords[0], coords[1]);
    for (let i=2; i<coords.length; i+=2) p.lineTo(coords[i],coords[i+1]);
    if (fill) p.closePath();
    shape(p,fill,stroke,width);
  }
  function oval(x, y, rx, ry, fill, stroke, width = 2, a = 0) {
    const p = new Path2D(); p.ellipse(x,y,rx,ry,a,0,TAU); shape(p,fill,stroke,width);
  }
  function box(x,y,w,h,r,fill,stroke,width=2) {
    if (!r && !stroke) { c.fillStyle = fill; c.fillRect(x,y,w,h); return; }
    const p = new Path2D(); p.roundRect(x,y,w,h,r); shape(p,fill,stroke,width);
  }
  function grad(x,y,u,v,...colors) {
    const g = c.createLinearGradient(x,y,u,v); colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color)); return g;
  }
  function glow(x,y,r,color,ry=r) {
    c.save(); c.translate(x,y); c.scale(1,ry/r);
    const g = c.createRadialGradient(0,0,0,0,0,r); g.addColorStop(0,color); g.addColorStop(1,'transparent');
    c.fillStyle=g; c.fillRect(-r,-r,r*2,r*2); c.restore();
  }
  function star(x,y,r,color=CREAM,angle=0) {
    c.save(); c.translate(x,y); c.rotate(angle); c.scale(r*.73,r);
    path('M0 -1 Q.11 -.1 1 0 Q.11 .1 0 1 Q-.11 .1 -1 0 Q-.11 -.1 0 -1',color); c.restore();
  }
  const pen={path,line,oval,box,grad,glow,star}; brushes.set(c,pen); return pen;
}

export function paintIcon(el, type = el.dataset.icon) {
  if (el.dataset.paint === type) return;
  el.dataset.paint = type;
  el.width = el.height = 96;
  const c = el.getContext('2d'); c.scale(3,3);
  const {path:p,oval:o,box:b,line:l,star:s}=pens(c);
  const f=CREAM, y=SUN, k='#101933', ice='#c2daf9', teal=MINT;
  switch (type) {
    case 'play': p('M6 4Q6 1 10 3L28 14Q31 16 28 18L10 29Q6 31 6 28Z',k); break;
    case 'shop':
      b(5,11,22,18,2,f); b(9,17,6,8,1,k); b(18,17,6,12,1,k);
      p('M2 11L6 3H26L30 11Q30 17 23 14Q19 18 16 14Q13 18 9 14Q2 17 2 11Z',y,k,1.7);
      l([11,4,9,12],k,1.8);l([21,4,23,12],k,1.8); l([16,4,16,12],k,1.7);break;
    case 'cup':
      p('M9 7H3Q3 18 13 18M23 7H29Q29 18 19 18',null,y,3);
      p('M7 3H25L24 13Q24 19 18 21L19 25L24 27V29H8V27L13 25L14 21Q8 19 8 13Z',y);
      s(16,11,5,'#b76a1c'); l([10,5,10,10],f,1.8); break;
    case 'moon':p('M23 26A13 13 0 0 1 14 2Q8 19 29 19Q28 23 23 26','#ffda72');s(22,9,6);s(28,4,3);break;
    case 'cap': {
      const pts=[];for(let i=0;i<28;i++){const a=i*Math.PI/14,r=i%2?13:15.5;pts.push(16+Math.cos(a)*r,16+Math.sin(a)*r);}
      l(pts,'#d17b20',1,y);o(16,16,10,10,'#f59829','#ffef8f',2);s(16,16,8,'#fff5ae',.25);break;
    }
    case 'help':p('M9 11C9 2 24 2 23 11C23 16 16 15 16 20',null,f,4);o(16,26,2.4,2.4,f);break;
    case 'pause':b(7,5,6,22,2,f); b(19,5,6,22,2,f);break;
    case 'music':p('M11 24V8L26 4V21',null,ice,3); l([12,12,25,9],ice,3); o(7,24,5.4,4.1,ice);o(22,21,5.4,4.1,ice);break;
    case 'speaker':case 'sound':case 'mute': {
      const col=type==='speaker'?ice:f;
      p('M3 11H9L16 5V27L9 21H3Z',col,col,1.4);
      if(type==='mute')p('M21 12L29 20M21 20L29 12',null,'#ff8a89',3);
      else p('M21 11Q25 16 21 21M25 6Q34 16 25 26',null,col,2.8);break;
    }
    case 'heart':case 'empty':p('M16 29C6 21 0 15 3 8Q8 0 16 8Q24 0 29 8C32 15 26 21 16 29',type==='heart'?'#ff536d':'#445374',INK,1.5);if(type==='heart')p('M6 13Q6 8 10 8',null,'#ffced0',2.5);break;
    case 'bag':p('M12 10L8 4L14 5L18 2L23 4L20 10C35 24 28 29 16 29C0 29 0 23 12 10Z','#e69447','#ffe297',1.6);l([11,10,21,10],k,3);s(16,20,6);break;
    case 'can':c.translate(16,16);c.rotate(.38);b(-9,-12,18,25,3,'#7797b7',f,1.8); b(-7,-10,6,21,1,ice);l([-9,-6,9,-6],f,1.7);l([-9,8,9,8],f,1.7);o(0,-11,9,2.5,k,ice,1.6);s(4,-1,5);break;
    case 'dash':p('M6 5H14L24 16L14 27H6L16 16ZM19 5H23L32 16L23 27H19L28 16Z',teal);l([2,12,8,12],f,2.6);l([1,19,8,19],f,2.6);break;
    case 'paw':p('M6 24Q6 19 12 15Q16 11 20 15Q26 19 26 24C26 30 19 27 16 27C13 27 6 30 6 24',y);for(const [x,z,a] of [[4,14,-.4],[11,8,-.2],[21,8,.2],[28,14,.4]])o(x,z,3.3,4.8,y,null,0,a);break;
    case 'claw':for(let i=0;i<3;i++){c.translate(i?7:0,0);p('M1 27Q9 22 13 4Q5 11 1 27',f);}break;
    case 'mask':p('M1 6L16 10L31 6Q30 28 16 21Q2 28 1 6','#778bc2',ice,1.7);p('M5 12L13 15Q8 21 5 12M27 12L19 15Q24 21 27 12',y);break;
  }
}
