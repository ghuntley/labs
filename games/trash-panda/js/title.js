// A separate, layered illustration for the attract screen. Static scenery and lettering
// are rasterized once per viewport; the bandit, fireflies and glints stay alive.
import { pens, buffer, random, clamp, INK, CREAM, SUN, TAU } from './ink.js';
const K='#080e22', rim='#98dfff', fur='#8295ae', white='#fff4d7';

// Hand-cut block lettering. The two rows share an ink outline and a deep offset shadow.
const glyphs={
  T:'M-4 1L102 0L98 37L67 37L66 135L27 138L29 37L-4 39Z',
  R:'M3 1L77 0L99 19L99 71L81 85L105 133L62 136L44 92H40V136H2ZM40 32V62H60L64 57V37L59 32Z',
  A:'M-3 136L23 1L78 0L105 136H65L62 115H37L34 136ZM42 85H58L50 36Z',
  S:'M4 19L24 1L91 0L95 34L43 35L41 49L83 56L98 72L96 116L78 135L4 137L2 102L58 101L59 87L18 80L2 63Z',
  H:'M1 1L40 0V51L63 50L62 0L101 2L100 136L62 137L63 86H40L41 136H2Z',
  P:'M1 1L79 0L100 21L99 77L80 96H41L42 136L2 138ZM41 33V64H60L64 60V38L60 33Z',
  N:'M2 1L37 0L68 64L65 0L102 1V136H68L36 74L39 136L2 137Z',
  D:'M2 0L76 1L101 23L100 113L77 136L2 137ZM42 34V103H57L63 96V42L57 34Z'
};
function logo(c) {
  const {path:p,star,grad,line}=pens(c), rng=random(82);
  c.save();c.translate(300,170);c.rotate(-.074);c.transform(1,0,-.065,1,0,0);c.translate(-300,-170);
  const rows=['TRASH','PANDA'].map((word,j)=>{
    const row=new Path2D();
    [...word].forEach((letter,i)=>{
      const m=new DOMMatrix().translate(300+(i-2)*106-51,20+144*j+Math.abs(i-2)*2)
        .rotate((i-2)*1.12+(i%2?1:-1)).scale(1.01,1);
      row.addPath(new Path2D(glyphs[letter]),m);
    });return row;
  });
  c.lineJoin='round';
  for(const [offset,sw,col] of [[14,22,'#050a1b'],[10,13,'#1a2841'],[4,18,'#070e21'],[0,15,'#070e21']]){
    c.save();c.translate(-offset*.23,offset);c.strokeStyle=col;c.lineWidth=sw;for(const row of rows)c.stroke(row);c.restore();
  }
  rows.forEach((row,j)=>{
    const top=20+144*j;
    c.save();c.fillStyle=j?'#c66316':'#94b3ce';c.fill(row,'evenodd'); c.clip(row,'evenodd');
    c.translate(0,-6);c.fillStyle=grad(0,top,0,top+130,...(j?['#ffe069','#ffc52d','#ffac1e']:['#fffdf2','#fff7e0','#ffecc5']));c.fill(row,'evenodd');
    c.translate(0,6);c.strokeStyle=j?'#ffef92':'#fff';c.lineWidth=5;c.stroke(row);
    for(let i=0;i<340;i++){
      const x=rng()*560,y=top+rng()*139,w=.35+rng()**4*3.8;
      line([x,y,x+w,y-w*.86,x+w*.6,y+.65*w],null,0,i%6?'#23182530':'#16122899');
    }
    for(let i=0;i<12;i++){
      const x=40+rng()*520,y=top+(i%2?1:138),d=i%2?1:-1;
      line([x-4,y-d*5,x+7,y-d*5,x-d*8,y+d*13],null,0,'#101329');
    }
    c.restore();
  });
  p('M17 80L-14 60L-9 48L20 71ZM13 98L-18 96L-14 85L14 91ZM31 57L14 29L26 26L37 55Z',SUN,K,4);
  p('M574 234L607 215L611 227L577 242ZM578 253L608 252L605 263L577 259Z',SUN,K,4);
  star(547,6,17,CREAM,.2);star(65,292,18,'#fff8cf',.3);star(482,171,13,'#fff7c9');
  c.restore();
}

function moon(c,x,y,r){
  const {glow,oval:o}=pens(c);
  glow(x,y,r*2.6,'#72d8ff99');glow(x,y,r*1.38,'#fffaddac');
  o(x,y,r*1.12,r*1.12,'#b2faff19');o(x,y,r*1.045,r*1.045,'#e2fdff30');
  o(x,y,r,r,'#fff9d9','#fffde7',2);
  c.save();c.translate(x,y);c.scale(r,r);
  for(const [a,b,z] of [[.45,-.5,.17],[.24,-.65,.07],[-.66,.18,.2],[-.43,.38,.09],[-.69,-.07,.06],[.14,.65,.13],[.68,-.32,.06],[-.5,-.65,.09],[.65,.33,.15]])o(a,b,z,z*.86,'#eddba84d');
  c.restore();
}
function pine(c,x,y,h,col) {
  c.save();c.translate(x,y);c.scale(h/100,h/100);
  pens(c).path('M-2 0V-18L-23 -14L-14 -25L-22 -22L-10 -39L-19 -35L-10 -47L-16 -45L-6 -64L-12 -60L-4 -78L-8 -75L0 -100L8 -73L4 -77L14 -57L7 -63L17 -42L10 -47L20 -34L12 -38L24 -21L15 -26L25 -13L3 -18V0Z',col);c.restore();
}
function house(c,x,y,scale,col,warm) {
  const {path:p,box:b,line:l,glow}=pens(c);
  c.save();c.translate(x,y);c.scale(scale,scale);
  b(-109,-194,25,83,0,col);b(-114,-201,35,8,0,col);
  p('M-134 0V-123L-44 -189H49L140 -121V2Z',col);
  p('M-104 -122H144L56 -197H-59L-153 -119L-126 -120L-58 -174Z','#111e40');
  p('M-142 -130L-60 -200H57L150 -121L51 -192H-56Z','#6386b2');
  p('M-20 0V-115L53 -188L131 -119V0','#14264a');
  l([-34,-113,53,-193,143,-116],'#0c1837',8);l([-38,-115,53,-198,147,-118],'#6e9bc4',3);
  for(let j=0;j<2;j++)for(const u of [-96,-54,48,90]){
    const v=-97+61*j,lit=(u+j+warm)%3!==0;
    if(lit)glow(u,v,41,'#ff943b68');
    b(u-13,v-18,26,37,0,'#0b1630'); b(u-10,v-15,20,30,0,lit?'#ffbb61':'#324b78');
    if(lit)b(u-10,v-14,20,6,0,'#ffe6a0');
    l([u,v-15,u,v+15],col,2);l([u-11,v-2,u+11,v-2],col,3);b(u-15,v+15,30,4,0,'#384871');
  }
  b(-11,-58,33,58,0,'#09132c');b(-5,-52,20,18,0,'#ffcb72');
  c.restore();
}
function foliage(c,x,y,w,h,rng){
  const {oval:o,line:l}=pens(c);
  for(let i=0;i<25;i++){
    const xx=x+(rng()-.5)*w*1.8, yy=y-rng()*h*.65, r=(.13+rng()*.28)*h;
    o(xx,yy,r*1.25,r,'#0a1a32','#21405a',2);
    for(let n=0;n<3;n++){
      const u=xx+rng()*r,v=yy-r*.7;
      l([u,v,u-9,v-6,u+1,v-4,u+7,v-12,u+4,v],null,0,'#246070');
    }
  }
}
function lamp(c,x,y,s){
  const {grad,path:p,glow,box:b,oval:o}=pens(c);
  c.save();c.translate(x,y);c.scale(s,s);
  b(36,-415,13,415,3,'#091329');b(36,-399,3,397,1,'#916750');b(31,-59,24,65,4,'#08142a');
  p('M43 -397 Q41 -432 19 -432 H-38 Q-55 -432 -55 -398',null,'#08132a',10);
  p('M42 -410Q39 -436 18 -436H-37',null,'#7d93ac',3);
  p('M-90 -394Q-88 -412 -55 -412Q-22 -412 -21 -394Z',K);
  p('M-78 -393L-229 3Q-65 42 106 0L-33 -393Z',grad(0,-393,0,20,'#ffc36e9c','#ffaa3135','#ffbd5922'));
  glow(-54,-392,127,'#ff9935c9');glow(-54,-392,54,'#ffda64ed');o(-55,-394,31,6,'#fffbd1');
  glow(-70,1,197,'#ffb7549c',48);
  c.restore();
}
function street(c,w,h,px,py,s,portrait) {
  const {grad,box:b,oval:o,path:p,glow,star,line:l}=pens(c),rng=random(9843);
  const ground=h*(portrait ? .64 : .78), unit=portrait?Math.min(h/820,w/720):h/820;
  b(0,0,w,h,0,grad(0,0,0,h,'#0e1744','#243d80','#4479ac','#1e3954','#060f28'));
  glow(w*.73,h*.5,w*.54,'#5d83db91');
  for(let i=0;i<Math.round(w*h/2500);i++){
    const x=rng()*w,y=rng()*ground,z=.35+rng()**3*1.48;
    if(i%17===0)star(x,y,z*3.1,'#ceeeff');else o(x,y,z,z,i%2?'#97c0feaa':'#f3fbffbd');
  }
  const mx=portrait?px-s*239:px-s*180,my=portrait?py-s*124:py-s*197;
  moon(c,mx,my,s*(portrait?103:116));
  for(let i=0;i<11;i++){
    const u=rng()*w,v=(.11+rng()*.45)*ground,scale=unit*(rng()+.45);
    c.save();c.translate(u,v);c.scale(scale,scale);
    p('M-160 0L-102 -6Q-87 -22 -70 -14Q-42 -50 -11 -30Q32 -25 35 -13L74 -11L147 -5L26 -3L60 1Z','#91c4e729');
    p('M-75 4L121 4L26 7Z','#b8e2ff40');c.restore();
  }
  for(let i=0;i<3;i++){
    c.save();c.translate(mx+(-101+25*i)*s,my+(18-i*18+i*i*4)*s);c.rotate(-.14+i*.15);c.scale(s*(i===1?1:.68),s*.72);
    p('M-16 -7Q-6 -10 0 -1Q5 -10 15 -8Q6 -5 1 5L-2 5Q-5 -3 -16 -7', '#243155');c.restore();
  }
  for(let i=0;i<70;i++)pine(c,rng()*w,ground-unit*30,(rng()*200+118)*unit,'#203767');
  for(let i=0;i<6;i++)house(c,i*w*.217,ground-unit*14,(.73+rng()*.46)*unit,'#152647',i);
  for(let i=0;i<24;i++)pine(c,rng()*w,ground,(rng()*160+116)*unit,'#102142');
  for(const [x,y,z] of [[.025,.72,1.3],[.96,.7,1.12],[.47,.7,.81],[.145,.72,.92]])pine(c,w*x,h*y,unit*z*(portrait?376:492),'#0a1834');
  house(c,w*.427,ground-16*unit,unit*.93,'#152344',1);
  house(c,w*.045,ground-18*unit,unit*1.14,'#162948',2);
  // Sagging telephone wires.
  for(const side of [-1,1]){
    c.save();c.translate(side<0?w*.1:w*.872,ground);c.scale(side*unit,unit);
    l([0,0,4,-382],K,10);l([-33,-355,40,-355],K,7);
    for(let i=0;i<3;i++){
      const x=-25+i*27;b(x,-367,6,15,2,K);
      c.save();c.translate(x,-364);p('M0 0 Q-162 172 -428 168 M0 0Q117 27 300 -128',null,'#0d1834',2.5-i*.55);c.restore();
    }
    c.restore();
  }
  b(0,ground,w,h-ground,0,grad(0,ground,0,h,'#365072','#18294a','#070f25'));
  for(let i=0;i<130;i++){
    const u=rng()*w,v=ground+rng()*(h-ground),z=(rng()**2*86+3)*unit;
    l([u,v,u+z,v-2*unit,u+z*.62,v+2*unit],null,0,i%3?'#85c9ff32':'#080e255e');
  }
  for(let i=0;i<w;i+=unit*22){
    const v=ground-unit*(72+rng()*10);
    l([i,v,i+unit*19,v-4,i+unit*19,ground-18*unit,i,ground-18*unit],null,0,i%3?'#1c253f':'#242e48');
    l([i,v,i+unit*19,v-4],'#64728b',2);
  }
  l([0,ground-45*unit,w,ground-45*unit],'#10182d',9*unit);
  for(let i=0;i<9;i++)foliage(c,w*i/8,ground-9*unit,92*unit,(rng()*86+25)*unit,rng);
  l([0,ground,w,ground],'#090f24',13*unit);l([0,ground-6*unit,w,ground-6*unit],'#546287',3*unit);
  lamp(c,w*.951,ground,unit*1.14);
  for(let i=0;i<32;i++){
    const x=w*.91+(rng()-.5)*unit*135,y=ground+rng()**2*unit*144;
    l([x,y,x+rng()*84*unit,y],'#ffbd6a49',rng()*3+1);
  }
  b(0,0,w,h,0,grad(0,0,w*.56,0,...(portrait?['#07143054','#07143000']:['#060d279c','#0b1535c0','#07112a00'])));
}

function tail(c,t) {
  const {path:p,grad}=pens(c);
  c.save();c.translate(115,185);c.rotate(.045*Math.sin(t*1.8));
  const shape=p('M-22 55C184 116 251 -21 221 -157L238 -151L212 -202L225 -200Q190 -269 113 -278L69 -269L82 -249Q49 -200 90 -123L81 -122Q124 -18 -12 -44Z',grad(90,-239,230,9,'#a8bdcd','#536986','#405576'),K,11);
  c.save();c.clip(shape);
  p('M67 -166Q122 -213 165 -203L152 -212Q197 -213 240 -181L217 -285H75Z M56 -107Q121 -157 179 -148L173 -155Q226 -148 247 -122L256 -58Q222 -88 183 -90L194 -83Q146 -99 65 -45Z M92 -16Q174 -26 231 17L198 75Q144 27 59 33Z','#172039');
  p('M76 -264Q223 -266 214 -58Q204 52 56 67L161 107L286 15L266 -257L97 -320Z','#8cefff55');
  p('M131 -270Q184 -254 210 -196L196 -202L222 -150Q235 -161 226 -221L177 -269Z','#7acefc');
  c.restore(); c.restore();
}
function tin(c){
  const {path:p,grad,box:b,oval:o,line:l}=pens(c);
  // Ribbed galvanized can, drawn in perspective.
  p('M-203 142L-158 525H181L218 137Z',grad(-204,0,214,0,'#192848','#336581','#447d96','#25516f','#163149'),K,11);
  for(let i=-4;i<6;i++){
    c.save();c.translate(i*39-9,214);c.rotate(i*.022);
    b(-9,0,24,282,12,'#0a203d8f');b(-8,0,17,274,9,grad(-10,0,14,0,'#56859c','#274965','#1b3b55'));b(-7,5,4,92,2,'#9ae7f757');c.restore();
  }
  p('M-221 126L-245 133L-245 195L-214 201L-210 163H-230V148H-219ZM220 130L246 133L246 196L215 203L210 163H232V148H218Z','#335777',K,7);
  o(5,136,226,53,'#0c1628','#080e20',11);o(5,136,218,46,K,'#749fb8',7);
  c.save();c.translate(56,312);c.rotate(.17);b(-67,-52,134,106,13,'#e4b643',K,5);b(-60,-45,120,92,10,null,'#72411c',2);
  p('M-33 -3L-53 -18L-51 16L-32 4H22V17Q53 15 54 0Q53 -17 22 -18V-3Z',K);
  for(let i=-21;i<22;i+=15)l([i,-14,i-6,0,i,13],K,6);
  o(37,-4,4,4,SUN);b(-78,-55,61,16,1,'#b2c0a9cd');c.restore();
  c.save();c.translate(-88,289);c.rotate(-.4);l([-25,0,23,0],'#8faab2',17);l([0,-27,0,24],'#97b1b9',16);c.restore();
}
function pizza(c){
  const {path:p,oval:o,grad,line:l}=pens(c);
  c.save();c.translate(-199,36);c.rotate(-.18);
  p('M-98 -71L86 19L-69 55Z','#b74020',K,9);
  p('M-91 -84L91 8Q97 17 83 20L75 23L73 56Q66 68 60 56L58 31L15 42Q12 58 4 54L0 45L-69 54Z',grad(0,-70,0,58,'#ffb62a','#ffdc3d','#ffae21'),K,6);
  p('M-91 -80L79 7L64 6L47 -3L45 1L-59 -45L-50 -36L-82 -47Z','#fff19a');
  p('M-66 43Q-48 30 -27 33L54 15L15 34L2 37Q-37 51 -66 43','#ed791b');
  for(const [x,y,r] of [[-47,-30,17],[-25,14,20],[22,2,13]]){
    o(x,y,r,r*.9,'#d84124','#973020',3);o(x-3,y-5,r*.49,r*.24,'#ff7040');o(x+3,y+4,2.5,2,'#902618');
  }
  p('M-119 -69Q-126 -89 -109 -96Q-89 -103 -79 -86Q-69 -79 -74 -62Q-61 -49 -62 -28Q-47 -15 -52 2Q-40 21 -43 46Q-47 69 -67 65Q-85 63 -85 36Q-84 27 -95 14Q-111 1 -105 -20Q-120 -41 -119 -69Z',grad(-113,0,-58,0,'#ffdb68','#f89c2b','#b9511c'),K,8);
  p('M-113 -58Q-120 -89 -101 -88Q-89 -86 -86 -76Q-108 -80 -107 -54L-104 -38Z M-77 25Q-75 -4 -90 -10Q-100 0 -85 12Z','#ffe58a');
  l([-90,-48,-86,-42],'#a7481c',5);l([-69,16,-65,22],'#a7481c',4);
  c.restore();
}
function head(c,t){
  const {path:p,oval:o,line:l,grad}=pens(c);
  c.save();c.translate(0,Math.sin(t*1.9)*3);c.rotate(-.09+Math.sin(t*1.25)*.017);
  for(const side of [-1,1]){
    c.save();c.scale(side,1);c.translate(98,-70);c.rotate(.14*Math.pow(Math.max(0,Math.sin(t*2+side*1.1)),25));
    p('M-42 -38Q-14 -111 53 -125Q72 -100 69 -60L76 -70Q83 0 43 22Z',grad(7,-129,48,0,'#d7eff3','#809ab5','#52688d'),K,10);
    p('M-18 -39Q2 -85 44 -101Q60 -56 38 -12Z',K);
    p('M-4 -41Q21 -74 40 -78L36 -63L46 -67L35 -21Z','#cf7570');
    p('M4 -55Q27 -71 40 -77L36 -68Z','#ffba87');c.restore();
  }
  const skull='M0 -142Q-46 -150 -106 -116Q-139 -101 -155 -54L-162 -66L-171 -27L-183 -38L-177 -7L-203 -8L-179 20L-194 23Q-163 64 -105 73L-117 84Q-85 88 -50 89Q10 118 67 91L62 99L112 80L108 74Q166 60 190 35L178 30L204 12L181 5L194 -19L169 -15L175 -39L156 -32Q135 -106 78 -123L91 -131L54 -133L45 -150L23 -143L32 -166Z';
  const shape=p(skull,grad(0,-143,0,89,'#9badc4','#8594ac','#405779'),K,10);
  c.save();c.clip(shape);
  p('M-202 -14Q-174 -64 -136 -83Q-92 -102 -47 -64Q-16 -38 -31 2L-14 43L22 24Q19 -20 51 -57Q108 -105 158 -62L190 -16L213 47L96 121H-120L-226 44Z',grad(0,-85,0,102,'#fff9df','#f1efdc','#c3d2d9'));
  p('M-185 29Q-147 64 -89 57L-94 68L-48 64Q5 101 64 67L57 76L108 59L104 68Q155 53 205 16L149 98L4 132L-155 97Z','#889bb6');
  p('M-163 -93L-64 -129L-29 -131L-39 -118L16 -141L6 -127L36 -148L52 -134L100 -129L34 -192L-109 -140Z','#c4dae3');
  p('M-194 -32Q-152 -87 -125 -104L-130 -90Q-106 -116 -44 -136L-66 -151L-162 -116Z','#fff0b8');
  p('M91 -127Q135 -105 154 -40L146 -44L168 -11L188 -14L175 11L192 11L160 30L168 33L122 71L213 54L219 -92Z',rim);
  c.restore();p(skull,null,K,9);
  // Broad black mask, with a raised brow and tufts that echo the striped tail.
  p('M-26 -12Q-73 -87 -133 -49L-127 -41L-175 -31L-158 -22L-180 -15L-153 -4Q-146 27 -115 37L-119 32Q-83 55 -42 23L-26 13L2 21Q43 56 91 41L89 47Q133 38 152 10L172 6L157 -4L180 -11L147 -24L152 -29Q98 -71 49 -42Q25 -29 5 -13Z',grad(0,-56,0,52,'#202842','#080d1d','#101a32'),K,4);
  p('M-131 -49Q-103 -73 -78 -60L-87 -58L-67 -48Q-83 -54 -101 -51L-95 -56Z M40 -54Q71 -88 113 -62L93 -66L100 -60Q70 -66 40 -54Z',K);
  p('M-108 -70Q-91 -82 -78 -71M63 -76Q81 -88 103 -75',null,'#fffbe7',5);
  const blink=1-.96*Math.pow(Math.max(0,Math.sin(t*1.68-3)),165);
  for(const side of [-1,1]){
    c.save();c.translate(-14+side*73,0);c.rotate(-side*.13);c.scale(1,blink);
    o(0,0,33,32,K);o(0,-1,28,27,grad(0,-24,0,21,'#fa8f22','#ffc339','#fff194'));
    o(-5,-4,18.5,22,K);o(-12,-15,8.3,8.3,'#fffef6');o(4,2,3.5,3.5,'#ffeeb7');
    c.scale(side,1);p('M-35 -21Q-7 -44 32 -30Q-8 -35 -35 -5Z',K);c.restore();
  }
  p('M-39 44Q-36 82 -2 80Q23 80 39 45Q-8 64 -39 44',K,K,4);
  p('M-18 72Q-6 55 15 66Q0 83 -18 72','#fc7971');p('M13 52L26 49L18 62Z',white);
  p('M-70 43Q-61 14 -17 11Q28 10 62 38Q49 60 19 56Q1 58 -16 43Q-42 64 -64 47',white);
  p('M-69 39Q-45 61 -15 39Q12 62 56 39M-14 30L-15 41M50 34L60 43',null,K,5);
  p('M-38 21Q-43 9 -16 9Q13 8 7 22Q-2 37 -15 36Q-30 35 -38 21Z',K);
  o(-23,16,9,3.2,'#8fa4c3',null,0,-.14);
  for(const side of [-1,1]){
    for(const [x,y] of [[41,32],[49,28],[51,36]])o(-14+side*x,y,1.9,1.9,'#917879');
    c.save();c.scale(side,1);p('M122 21Q155 12 212 19M135 31Q177 29 201 40',null,K,3.7);c.restore();
  }
  l([15,-114,18,-104,32,-113],'#6d819d',4);
  c.restore();
}
function mascot(c,t) {
  const {path:p,oval:o,grad,star,line:l}=pens(c);
  tail(c,t);tin(c);
  const bounce=Math.sin(t*1.9)*3;
  c.save();c.translate(0,bounce);
  p('M-129 175Q-136 106 -86 53L91 60Q158 93 160 174Q21 206 -129 175Z',grad(0,73,0,180,'#53657e','#243554'),K,9);
  p('M-67 172Q-55 87 26 97L80 111L90 177Z','#ccd4d6');
  // A flying red kerchief.
  c.save();c.rotate(.023*Math.sin(t*3));
  p('M94 83Q181 32 246 73L208 80L228 103Q154 83 118 112L194 116L170 130L172 154Q133 150 100 111Z','#dd3942',K,8);
  p('M131 78Q176 68 208 80L154 84L163 80L119 92Z M137 110L171 129L146 125Z','#902337');c.restore();
  p('M-106 56Q-12 103 117 58L113 106Q40 136 -24 158L-88 108Z','#f14642',K,7);
  p('M-89 84Q-12 116 103 81Q55 116 -13 123L23 122L-22 147Z','#b12739');l([-65,107,-23,143,25,126],'#ff9966',3);
  head(c,t);
  p('M-92 138Q-127 83 -172 83L-208 106Q-182 183 -103 166Z','#192941',K,7);
  c.save();c.translate(0,3*Math.sin(t*2.5));pizza(c);
  p('M-225 127Q-252 120 -259 92Q-268 84 -262 73Q-260 56 -246 56Q-244 41 -228 47Q-218 25 -204 37Q-186 54 -198 76L-178 80Q-164 96 -187 119Z','#182439',K,8);
  p('M-246 55Q-232 59 -237 81M-227 48Q-208 49 -219 77M-205 72Q-195 96 -223 104',null,K,5);
  p('M-239 50L-237 36Q-221 39 -226 49M-262 68L-265 52Q-250 52 -250 60M-216 36L-209 24L-201 36','#fff3d7',K,3.5);c.restore();
  c.restore();
  // Front lip goes over the body, under the gripping paw.
  p('M-220 133Q-196 171 1 173Q184 172 230 134L226 174Q192 208 1 209Q-194 206 -217 167Z',grad(-194,0,216,0,'#347089','#76afbc','#426e88','#253a5b'),K,8);
  p('M-213 143Q-162 177 12 178Q156 177 212 149Q165 186 27 188Q-173 187 -213 143','#9fe0de');
  p('M74 152Q94 99 142 114Q172 119 176 160Q180 185 162 188Q156 210 135 200Q119 216 104 202Q76 213 76 183Q50 180 74 152Z',grad(130,116,130,205,'#516481','#1a2742','#0b142b'),K,8);
  p('M70 161Q88 119 122 119Q158 119 166 144Q122 118 70 161','#6c87a3');
  p('M78 185Q72 161 97 156M103 202Q95 177 114 161M135 199Q127 174 143 163M161 188L158 172',null,K,6);
  for(const [x,y] of [[90,193],[119,197],[149,191]]){
    c.save();c.translate(x,y);p('M-6 0Q-1 -9 6 0L1 15Z','#b2cad9',K,3);c.restore();
  }
  star(-155,155,10,'#fff8ce');star(205,164,9,rim);
}

// Geometry is shared by the DOM controls and painting, including devices with a notch.
export function titleLayout(w,h){
  const nav=document.getElementById('title-nav').getBoundingClientRect();
  const foot=document.getElementById('title-footer').getBoundingClientRect();
  // On short landscape screens the mixer sits to the right of the menu.
  // Leave room for three 44px targets even when the artwork scales down.
  const portrait=w/h<.8, top=nav.bottom, bottom=!portrait&&h<=450?foot.bottom:foot.top, avail=bottom-top;
  let unit,ls,lx,ly,py,px,s,menuY;
  if(portrait){
    unit=Math.min(w/22.7,avail/41,21);ls=Math.min(w/675,avail/1210);
    lx=px=w/2;ly=top+avail*.023;menuY=bottom-Math.max(160,14.8*unit);
    s=Math.min(w/726,(menuY-ly-324*ls)/388);py=ly+330*ls+207*s;
  } else {
    unit=clamp(Math.min(w/68,avail/38),Math.min(10,avail/32),24);
    const menuHeight=Math.max(160,14.4*unit);
    ls=Math.min(w/1460,avail/710,Math.max(0,(avail-menuHeight)/354));lx=Math.max(w*.261,nav.left+ls*321);
    menuY=top+(avail+ls*342-menuHeight)/2;ly=menuY-ls*354;
    px=w*.711;py=h*.48;s=Math.min(w/1340,h/727);
  }
  const menu=document.getElementById('menu');
  menu.style.cssText=`--x:${lx}px;--y:${menuY}px;--unit:${unit}px;--width:${20.6*unit}px`;
  return {w,h,portrait,px,py,s,lx,ly,ls,menuY};
}
export class TitleScene {
  resize(layout,dpr){
    Object.assign(this,layout); const {w,h,px,py,s,portrait,lx,ly,ls,menuY}=layout;
    const bg=buffer(w,h,dpr);street(bg,w,h,px,py,s,portrait);this.bg=bg.canvas;
    const fg=buffer(w,h,dpr), {grad,box:b,glow}=pens(fg);
    if(portrait)b(0,menuY-h*.09,w,h*.62,0,grad(0,menuY-h*.09,0,menuY+h*.13,'#070e2200','#070e22f5','#060c20'));
    else glow(lx,menuY+80,ls*426,'#050d26d9',ls*343);
    b(0,h*.78,w,h*.22,0,grad(0,h*.78,0,h*.98,'#050b1f00','#050b1ff7'));
    if(h<540)glow(w*.84,h*.94,w*.33,'#060d24ed',h*.18);
    fg.save();fg.translate(lx-300*ls,ly);fg.scale(ls,ls);logo(fg);fg.restore();
    this.fg=fg.canvas;
  }
  draw(c,t){
    const {w,h,px,py,s}=this, {star,oval,glow}=pens(c);c.drawImage(this.bg,0,0,w,h);
    c.save();c.translate(px,py);c.scale(s,s);mascot(c,t);
    for(const [x,y,z] of [[-313,-122,17],[-242,-73,10],[-354,55,12],[221,-115,22],[249,-135,9],[-174,-174,10],[254,8,12]]){
      const pulse=1+Math.sin(t*3+x)*.23;glow(x,y,z*1.8,'#ffcf535c');star(x,y,z*pulse,SUN,.17);
    }
    for(const [x,y,r] of [[-324,59,6],[-262,117,4],[-277,137,6],[-329,31,4]]){
      oval(x,y+Math.sin(t*2+x)*6,r,r*.7,'#ffb337',INK,2,t*.4+x);
    }
    c.restore();c.drawImage(this.fg,0,0,w,h);
    const rng=random(762);
    for(let i=0;i<38;i++){
      const x=rng()*w+Math.cos(i+t*.45)*16,y=rng()*h*.8+Math.sin(i+t*.58)*16;
      if(Math.abs(x-px)<s*208&&Math.abs(y-py)<s*160)continue;
      c.globalAlpha=.48+.44*Math.sin(t*2+i);star(x,y,1.5+3*rng(),i%2?'#ffda65':'#d8f4ff');
    }c.globalAlpha=1;
  }
}
