// One pixel here is one address on a 96 × (20 + 20) display. The same
// original sprites double as the phone's keycaps, without the LED mask.
export function surface(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const c = canvas.getContext('2d');
  c.imageSmoothingEnabled = false;
  return c;
}
export function box(c, x, y, w, h, ink) {
  c.fillStyle = ink;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
export function line(c, x, y, X, Y, ink, size = 1) {
  const n = Math.ceil(Math.max(Math.abs(x - X), Math.abs(y - Y), 1));
  for (let i = 0; i <= n; i++) box(c, x + (X - x) * i/n, y + (Y - y) * i/n, size, size, ink);
}
export function oval(c, x, y, w, h, ink) {
  for (let i = -h; i <= h; i++) {
    const r = Math.round(Math.sqrt(1 - i*i / ((h+.25)*(h+.25))) * w);
    box(c, x - r, y + i, r * 2 + 1, 1, ink);
  }
}
export function star(c, x, y, size, ink) {
  box(c, x - size, y, size * 2 + 1, 1, ink);
  box(c, x, y - size, 1, size * 2 + 1, ink);
  box(c, x, y, 1, 1, '#fff');
}
const sky = '#4cefff', blue = '#1582ff', white = '#fffce8', navy = '#10102f';
const gold = '#ffdf27', amber = '#ff8200', pink = '#ff2197', peach = '#ffb765';

const letters = {
  D: [124,126,103,99,99,103,126,124], O: [62,127,99,99,99,99,127,62],
  F: [127,127,96,126,126,96,96,96], S: [63,127,96,126,63,3,127,126],
  C: [62,127,99,96,96,99,127,62], R: [126,127,99,99,126,124,110,103],
  E: [127,127,96,126,126,96,127,127], N: [99,115,123,127,111,103,99,99],
};
function logo(c) {
  function word(text, y, colors, edge) {
    const x = 49 - text.length * 8;
    for (const depth of [2, 0]) Array.from(text, (char, i) => {
      letters[char].forEach((bits, r) => {
        for (let k = 0; k < 7; k++) if (bits & 64 >> k) {
          box(c, x + 16*i + k*2, y + r*2 + depth, 2, 2, depth ? edge : colors[r]);
        }
      });
    });
  }
  word('DOOF', 1, ['#fffed2','#fff77b','#fffc32','#fff02a','#ffdf1e','#ffca11','#ffae06','#ff9216'], '#f04208');
  word('SCREEN', 21, ['#e1ffff','#87ffff','#25ffff','#27faff','#14e1ff','#13d8ff','#16bcff','#3099ff'], '#3042ef');
  for (const x of [0, 81]) {
    for (let y = 0; y < 16; y++) {
      const w = y < 7 ? 6 : y < 9 ? 12 : 16-y;
      const left = y < 7 ? 7-y : y < 9 ? 1 : 6-Math.floor((y-9)*.65);
      box(c, x+left, y+2, w, 1, y < 8 ? '#ff54c6' : pink);
      if (y < 7) box(c, x+left, y+2, 1, 1, '#ffb6e1');
    }
  }
}

function cherry(c, x, y) {
  line(c,x-4,y+1,x,y-6,'#d4ff32'); line(c,x+4,y+2,x+1,y-6,'#8aff2e');
  box(c,x,y-6,5,2,'#7cff0f'); box(c,x+3,y-5,4,2,'#31c234');
  for (const sign of [-1,1]) {
    const a = x+sign*4, b = y+3+sign;
    oval(c,a,b,3,3,'#ff1d47'); box(c,a-2,b-2,4,3,'#ff554a'); box(c,a-1,b-2,2,2,white);
  }
}
function glass(c, x, y) {
  box(c,x-5,y-7,11,2,white);
  for (let i=0;i<5;i++) {
    box(c,x+1-i,y-i,2*i+1,1,white);
    if (i) box(c,x+2-i,y-i,2*i-1,1,i === 4 ? gold : amber);
  }
  box(c,x+1,y,2,6,sky); box(c,x-2,y+6,8,1,white); box(c,x-5,y-6,1,2,sky); box(c,x+5,y-6,1,2,sky);
  star(c,x-6,y+2,2,gold);
}
function symbol(c, x, y, id) {
  if (!id) cherry(c, x, y);
  if (id === 1) {
    for (const d of [1,0]) {
      const ink = d ? '#e71b11' : '#fff544';
      box(c,x-5+d,y-6+d,11,3,ink); box(c,x-5+d,y-5+d,2,4,ink);
      for (let i=0;i<10;i++) box(c,x+2-Math.floor(i*.65)+d,y-3+i+d,4,1,ink);
    }
    box(c,x-4,y-6,9,1,white);
  }
  if (id === 2) {
    for (let i=-5;i<=6;i++) {
      const w = i < -2 ? i+8 : 7-Math.abs(i);
      box(c,x-w,y+i,2*w,1,i < -2 ? white : i < 0 ? sky : blue);
      box(c,x-1,y+i,2,1,sky);
    }
  }
  if (id === 3) {
    oval(c,x,y+1,6,5,gold); box(c,x-4,y-2,4,2,white);
    box(c,x,y-6,6,2,'#5fff20'); box(c,x-2,y+5,5,1,amber);
  }
  if (id === 4) {
    for (let j=0;j<3;j++) {
      line(c,x-6+6*j,y-4-(j%2)*2,x-4+4*j,y+3,gold,2);
      box(c,x-6+6*j,y-5-(j%2)*2,2,2,white);
    }
    box(c,x-5,y,11,4,amber); box(c,x-5,y+4,11,2,gold); box(c,x-1,y,3,3,pink);
  }
}
function pokies(c, t) {
  const spin = t % 2.8;
  for (let i=0;i<5;i++) {
    const offset = Math.round(60 * Math.max(0, 1-spin/(.82+i*.27)) ** 1.6);
    const x = 10 + i*19;
    box(c,x-9,0,18,40,'#54041b');
    for (let j=-4;j<=2;j++) symbol(c,x,9+20*j+offset,(17+j+2*i+Math.floor(t/2.8))%5);
    box(c,x-10,0,1,40,'#ff4a05');
  }
  for (let x=0;x<96;x++) {
    const flame = 1+Math.round((Math.sin(3*x+.3*t)+Math.cos(x*.3+8*t)+2)*1.2);
    for (let y=0;y<flame;y++) box(c,x,39-y,1,1,y===0 ? gold : y<flame*.55 ? '#ff7000' : '#ff2504');
    box(c,x,0,1,1,(x+Math.floor(12*t))%6<3 ? gold : '#ff4705');
  }
  if (spin>1.95) for (const x of [5,26,63,87]) star(c,x,7+(x*5%23),Math.floor(spin*10)%3,white);
}
function sad(c, x, y) {
  oval(c,x,y,7,7,gold);
  for (const d of [-1,1]) {
    line(c,x+5*d,y-2,x+2*d,y-4,navy);
    box(c,x+3*d-1,y-1,3,2,navy); box(c,x+4*d-1,y+1,3,6,sky);
  }
  oval(c,x,y+4,2,2,navy); box(c,x-1,y+5,3,1,pink);
}
function crying(c,t) {
  const x=48+Math.round(2*Math.sin(14*t)), y=19+Math.round(1.5*Math.sin(t*9));
  for (let i=0;i<12;i++) box(c,(i*37)%96,Math.floor((t*38+i*17)%45)-5,2,5,blue);
  oval(c,x,y,27,23,'#ff6317'); oval(c,x,y-3,25,21,'#ffb02e'); oval(c,x-2,y-5,22,18,gold);
  for (const d of [-1,1]) {
    const a=x+12*d;
    line(c,x+4*d-2,y-13,x+16*d-2,y-8,navy,4);
    oval(c,a,y-3,7,5,white); oval(c,a-d,y-3,4,5,navy); box(c,a-2,y-6,2,2,white);
    for(let k=0;k<24;k++) {
      const start=a-5+Math.round(d*2*Math.sin(k*.4-t*10));
      box(c,start,y+k,11,1,blue); box(c,start+1,y+k,8,1,sky);
      if ((k-Math.floor(t*24))%7<2) box(c,start+3,y+k,2,1,white);
    }
  }
  oval(c,x,y+12,7,Math.round(6+Math.sin(t*9)*2),navy); box(c,x-4,y+7,9,2,white);
  oval(c,x,y+16,5,3,'#ff386e');
}
function heeler(c,x,y) {
  for (const d of [-1,1]) {
    for (let i=0;i<7;i++) box(c,x+5*d-Math.floor(i/2),y-8+i,2+Math.floor(i*.8),1,'#398dff');
    box(c,x+5*d,y-6,1,3,'#ff8c7d');
  }
  oval(c,x,y,7,5,'#68ceff'); oval(c,x-3,y,3,4,'#2254bd');
  for(const d of [-1,1]) {
    box(c,x+3*d-1,y-2,3,4,white); box(c,x+3*d,y-1,2,3,navy);
    box(c,x+4*d-1,y-3,2,1,peach); box(c,x+5*d-1,y+2,3,2,peach);
  }
  oval(c,x+1,y+3,4,2,'#ffd39a'); box(c,x,y+2,3,2,navy); box(c,x,y+5,2,2,'#ff3971');
}
function floss(c,t) {
  const swing=Math.sin(t*9), hip=48-Math.round(swing*4), head=48+Math.round(swing*3), y=Math.round(Math.cos(t*18));
  for (const d of [-1,1]) {
    for (let i=0;i<7;i++) {
      const h=1+Math.floor(5+5*Math.sin(15*t+i*4));
      box(c,47+d*(17+i*4),37-h,2,h,i%2 ? '#9a24f7' : blue);
    }
    star(c,48+d*22,12+y,2,pink); star(c,48+d*37,18-y,1,sky);
    line(c,hip+d*2,27,46+5*d,35,'#316ff1',4); box(c,45+5*d,36,6,3,peach);
  }
  line(c,hip-2,27,hip-12,22+y,blue,3); box(c,hip-13,21+y,3,3,white);
  function paw(d) {
    const tip = hip+d*8+Math.round(swing*10);
    line(c,head+d*5-1,17+y,tip,27+y,'#75dcff',3); box(c,tip,27+y,3,3,peach);
  }
  const front=Math.cos(4.5*t)>0 ? 1 : -1;
  paw(-front);
  for(let i=0;i<13;i++) box(c,head-5+(hip-head)*i/12,16+i+y,11,1,'#3fa9ff');
  oval(c,hip,26+y,3,3,'#b8ffff'); box(c,head-6,16+y,13,2,'#ff2255');
  heeler(c,head,9+y); paw(front);
}
function toast(c,t) {
  for(let i=0;i<6;i++) {
    const age=(t*1.2+i*.36)%1, size=age*16;
    const x=[9,26,65,84,79,15][i], y=[18,9,5,12,30,34][i];
    for(let j=0;j<13;j++) box(c,x+size*Math.cos(.48*j),y+size*Math.sin(.48*j)+age*age*7,age<.55?2:1,2,[gold,sky,pink][(i+j)%3]);
  }
  const y=Math.round(1+Math.cos(5*t));
  oval(c,46,39,20,13,'#343396'); oval(c,46,40,18,13,navy);
  for(let i=0;i<12;i++) box(c,39+i*.5,26+i,15-i,1,white);
  oval(c,46,15+y,11,11,'#e26539'); oval(c,47,14+y,10,10,'#ffbd80');
  oval(c,45,7+y,11,5,'#5f2837'); box(c,36,9+y,3,9,'#7b3920');
  line(c,39,11+y,51,6+y,'#a1482c',2); box(c,54,9+y,3,5,'#6c2519');
  for(const d of [-1,1]) {
    const x=46+5*d;
    box(c,x-2,13+y,5,1,'#712133'); box(c,x-1,14+y,2,d===1&&t%2<.45?1:3,navy);
    box(c,x-3,28,6,5,'#ff1c58');
  }
  box(c,44,29,5,3,'#a50848'); box(c,43,20+y,8,2,white); box(c,44,22+y,6,1,'#ad283e');
  const hand=23+Math.round(5*Math.sin(t*4));
  line(c,30,34,21,hand,'#5853c6',5); box(c,20,hand,6,4,white);
  glass(c,22,hand-6); box(c,19,hand-3,6,4,peach); star(c,28,hand-15,2,white);
}
export function keyArt(canvas,id) {
  const c=canvas.getContext('2d');
  [cherry,sad,heeler,glass][id](c,8,8);
}

// Rasterise each discrete lamp once, then clip each frame of pixel art to
// the array as one composite. The softer copy is spill, not the dot itself.
export function matrix() {
  const pixels=surface(96,40), raster=surface(768,320), mask=surface(768,320);
  mask.beginPath();
  for (let y=4;y<320;y+=8) for(let x=4;x<768;x+=8) {
    mask.moveTo(x+3.52,y); mask.arc(x,y,3.52,0,Math.PI*2);
  }
  mask.fill();
  let lastId, frame;
  return (id,time) => {
    const next=id===4 ? 0 : Math.floor(time*15);
    if (id!==lastId || frame!==next) {
      lastId=id; frame=next;
      box(pixels,0,0,96,40,'#1b1c35');
      [pokies,crying,floss,toast,logo][id](pixels,time);
      raster.globalCompositeOperation='copy';
      raster.imageSmoothingEnabled=false;
      raster.drawImage(pixels.canvas,0,0,768,320);
      raster.globalCompositeOperation='destination-in'; raster.drawImage(mask.canvas,0,0);
      raster.globalCompositeOperation='lighter'; raster.globalAlpha=.26; raster.imageSmoothingEnabled=true;
      raster.drawImage(pixels.canvas,0,0,768,320); raster.globalAlpha=1;
    }
    return raster.canvas;
  };
}
