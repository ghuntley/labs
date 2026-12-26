import { pens, random, TAU, clamp, INK as K, CREAM as F, MINT, SUN, buffer } from './ink.js';
import { Lighting } from './lighting.js';
import { LOOT } from './levels.js';
import { tuning } from './tuning.js';

const labelFont=(size,weight=900)=>`${weight} ${size}px 'Trebuchet MS',Arial,sans-serif`;
function text(c,str,x,y,size,color=F,outline=3.5){
  c.font=labelFont(size);c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';c.lineWidth=outline;
  if(outline){c.strokeStyle='#070d22';c.strokeText(str,x,y);}
  c.fillStyle=color;c.fillText(str,x,y);
}
function shadow(c,x,y,w,h){pens(c).oval(x+3,y+4,w,h,'#03091e91');}

function loot(c,id){
  const {oval:o,box:b,path:p,line:l,star}=pens(c);
  switch(id){
    case 'donut':o(0,0,12,11,'#ffbd66',K,3);o(0,-2,10,8,'#ff87a6');o(0,-2,4,4,'#643955');for(let i=0;i<5;i++)o(8*Math.cos(i*1.3),-2+6*Math.sin(i*1.3),1.3,1,F);break;
    case 'pizza':p('M-10 -9L12 -6L-4 14Z','#ffd544',K,3);l([-10,-10,12,-7],'#db7933',5);o(-5,-4,3,3,'#da3629');o(2,1,2.5,2.5,'#da3629');break;
    case 'burger':b(-13,-9,26,20,8,'#f7ac4e',K,3);b(-12,0,24,5,2,'#773524');p('M-13 -2H12L4 4L1 0H-12','#ffde53');l([-12,-2,12,-2],'#83c144',3);o(10,-7,4,5,K);l([-6,-6,-4,-6],F,2);break;
    case 'sushi':b(-11,-12,22,24,8,K,F,1);o(0,-5,11,8,F,K,2);o(0,-5,6,4,'#ff765e');b(-9,-3,2,9,1,'#506a72');break;
    case 'bread':c.rotate(-.7);b(-16,-6,32,13,7,SUN,K,2);for(let i=-8;i<10;i+=7)l([i,-5,i+2,0],'#b86824',2.6);break;
    case 'lobster':p('M-6 -1Q-16 -9 -7 -14L-3 -8L1 -15Q9 -10 4 -5Q15 -1 10 9Q2 16 -9 6Z','#ff5a3b',K,3);l([-4,0,8,-2,-5,5,6,6],'#ffa762',2);break;
    case 'caps':o(0,0,11,11,'#ff9a23',K,3);o(0,0,8,8,SUN,'#fff8b9',1.5);star(0,0,8,'#fff8c9');break;
    case 'foil':p('M-13 1L-8 -9L5 -12L12 -3L10 8L-4 12Z','#9ab5da',K,2);p('M-10 0L0 -7L6 5L-3 0L-5 8Z','#e1fdff');star(6,-6,8);break;
  }
}
function canIcon(c){
  const {box:b,oval:o}=pens(c);b(-7,-10,14,21,2,'#93a6bc',K,2);b(-6,-6,12,12,2,'#c6344c');b(-5,-7,3,15,1,'#fff6ee93');o(0,-9,7,2.4,K,'#ecf5ff',1.5);
}

// Ground is drawn only on map or pixel-density changes. The layout seed keeps detail stationary.
function terrain(c,level){
  const {width:w,height:h,theme}=level;
  const {grad,box:b,oval:o,line:l,path:p,glow,star}=pens(c),rng=random(level.seed);
  const pavement=theme===3,base=pavement?'#343659':theme===2?'#244052':'#19434e';
  b(0,0,w,h,0,base);
  for(let i=0;i<310;i++){
    const x=rng()*w,y=rng()*h;
    o(x,y,18+rng()*63,8+rng()*20,i%3?'#6cccb50c':'#040d2922');
  }
  if(theme===2){
    for(let y=180;y<968;y+=18)for(let x=(y%36)-32;x<w;x+=37){
      b(x,y,36,17,2,rng()<.42?'#42415c':'#373b58');
      l([x+2,y+2,x+25,y+2],'#dac6f214',1.4);
    }
    for(const x of [92,733,1306]){
      b(x,218,112,128,1,null,'#eeb06b66',3);
      for(let i=0;i<5;i++)l([x+8,233+24*i,x+104,220+24*i],'#eeb06b40',6);
    }
  }else if(pavement){
    for(let i=0;i<12;i++)for(const y of [266,678]){
      l([i*127,y,i*127,y+125],'#8388ad',4);b(i*127+28,y+7,70,10,3,'#cec596',K,2);
    }
  }else{
    for(let i=0;i<2240;i++){
      const x=rng()*w,y=rng()*h,r=1+rng()*4;
      l([x-r,y-r,x,y,x+r*.28,y-r*1.4,x+r*.38,y-.4,x+r*1.2,y-r*.9],i%4?'#34717a8c':'#0c223b9c',1.2);
      if(i%15===0)o(x,y,1.7,1.3,i%3?'#ba9bc1':'#ffdf89');
    }
  }
  for(const x of level.drives){
    b(x-44,168,88,214,0,'#565879');
    for(let i=0;i<5;i++)b(x-42,174+42*i,84,39,3,'#68688a','#383650',1);
    for(let i=0;i<3;i++)b(x-57+i*3,178+i*10,114-i*6,10,2,'#9892a3','#2b304f',1.6);
  }
  for(const x of [262,737,1212])for(let i=0;i<7;i++)b(x-34+(i%2)*7,653+i*47,65,38,7,'#536380','#0d2845',1.8);
  // Curb stones, asphalt, dashed centerline, repaired cracks and speckles.
  for(const y of [379,597]){
    b(0,y,w,55,1,'#192643');
    for(let x=0;x<w;x+=65){
      b(x+1,y+1,63,52,2,grad(x,y,x+61,y+53,'#697296','#414f74'));
      l([x+4,y+2,x+61,y+2],'#97a4b967',2);
      for(let i=0;i<8;i++)o(x+3+rng()*55,y+7+rng()*39,rng()*2,1,'#acc5de30');
    }
  }
  b(0,432,w,172,0,grad(0,432,0,604,'#1a294d','#334364','#2d3c60','#202c50'));
  for(let i=0;i<200;i++){
    const x=rng()*w,y=436+rng()*163;
    l([x,y,x+16+rng()*68,y-.5],i%2?'#101b3519':'#8185ba14',1+rng()*5);
  }
  if(theme===1)for(let x=0;x<w;x+=78)b(x,514,43,5,1,'#e6ba6a8c');
  if(theme===2){
    for(let x=0;x<w;x+=33)for(const y of [443,579])l([x,y,x+10,y+9],'#eaae6b7a',8);
    for(const x of [214,750,1292]){
      c.save();c.translate(x,514);c.rotate(-.08);c.globalAlpha=.4;
      o(-67,0,28,27,'#eb907e','#ffe3bb',3);o(-67,0,11,11,'#384966','#fee4bf',2);
      for(let i=0;i<10;i++){
        const u=-67+19*Math.cos(i*.628),v=19*Math.sin(i*.628);
        l([u-2,v+2,u+2,v-2],i%2?F:SUN,3);
      }
      text(c,'CRUMB',25,-6,26,'#ffdfb4',0);text(c,'B A K E R Y',24,15,14,'#ffc69a',0);c.restore();
    }
  }
  if(theme===3){
    for(let i=0;i<6;i++)b(638+i*38,450,23,132,2,'#bbc5ff52');
    for(const x of [340,1072]){
      l([x,519,x+107,519],'#bcaaf36a',13);l([x+82,493,x+110,519,x+82,546],'#bcaaf36a',13);
    }
    for(const [x,col] of [[249,'#ff469c'],[677,'#29eaff'],[1123,'#b471ff']]){
      glow(x,448,212,col+'60',245);
      for(let j=0;j<42;j++){
        const v=375+245*rng(),u=x+(rng()-.5)*152;
        l([u,v,u+rng()*52,v],col+'35',1+rng()*2);
      }
    }
  }
  if(theme===4){
    for(let x=0;x<w;x+=49)for(let y=438;y<593;y+=39){
      b(x,y,47,37,3,'#85819766','#151c3b48',1.5);
      l([x-6,y,x,y-6,x+6,y,x,y+6],null,0,'#d8ac6f9e');
    }
    for(const y of [443,580])l([0,y,w,y],'#eab470a3',3);
    c.save();c.translate(740,515);
    o(0,0,93,72,'#273450','#c49c62',4);o(0,0,85,65,'#414464','#dcc085',1.5);
    for(let i=0;i<12;i++)star(69*Math.cos(i*TAU/12),52*Math.sin(i*TAU/12),6,'#ddbe71');
    p('M-42 -23L-19 -8L0 -30L19 -8L42 -23L31 14H-31Z M-30 19H30V25H-30Z','#cca867');
    star(0,-4,11,'#6d5362');c.restore();
  }
  for(let i=0;i<1600;i++)o(rng()*w,432+rng()*169,rng()*2,.8,i%2?'#bfcbfb38':'#0c132956');
  for(let i=0;i<16;i++){
    const x=rng()*w,y=461+rng()*94;
    l([x-8,y-8,x+1,y-4,x-3,y+2,x+14,y+6,x+17,y+12],'#111d3994',1.5);
    l([x+1,y-4,x+4,y-9,x+12,y-10],'#17213f8a',1);
  }
  for(const y of [423,594]){
    b(0,y,w,9,0,'#252f50');for(let x=0;x<w;x+=45)b(x+1,y,43,6,1,'#8793ae');
  }
  for(const x of theme===4?[]:[160,798,1314]){
    const y=x===798?553:467;
    o(x,y,25,17,'#17203c','#526383',1.8);o(x,y,21,14,'#2f3b55','#111d38',1.3);
    for(let i=-2;i<=2;i++)l([x-14,y+i*4,x+14,y+i*4],'#10182f',2);
  }
  for(const x of [302,673,1223]){
    b(x,418,44,11,2,'#080f23','#45506b',1);
    for(let i=0;i<8;i++)l([x+4+i*5,419,x+4+i*5,426],'#737993',1.8);
  }
  for(const z of level.zones){
    const {x,y,w,h}=z;
    if(z.kind==='gravel'){
      b(x-w/2,y-h/2,w,h,20,'#746579b3');
      for(let i=0;i<w*h/45;i++){
        const a=x+(rng()-.5)*w,d=y+(rng()-.5)*h,r=1+rng()*4;
        l([a-r,d,a,d-r,a+r,d,a+.5,d+r*.6],'#342c47',.8,['#818098','#aea2a1','#635e78'][i%3]);
      }
    }else{
      o(x,y,w*.5,h*.45,'#214c76','#819fce',1.4);o(x-w*.28,y+4,w*.32,h*.41,'#214c76');
      o(x+w*.28,y+h*.58,w*.09,h*.09,'#7294bc');
      for(let i=0;i<7;i++){
        const u=x+rng()*w*.61-w*.41,v=y+(rng()-.5)*h*.56;
        l([u,v,u+w*rng()*.23,v-1],'#73bffeaa',1.5);
      }
    }
  }
  for(let i=0;i<310;i++){
    const x=rng()*w,y=rng()*h;
    c.save();c.translate(x,y);c.rotate(rng()*TAU);
    p('M-5 0Q0 -5 6 0Q0 5 -5 0',i%3?'#c886556e':'#e7ba7596');c.restore();
  }
  for(const obj of level.blocks){
    c.save();c.translate(obj.x,obj.y);
    b(-obj.w/2+4,-obj.h/2+8,obj.w+6,obj.h+7,9,'#04091d73');
    if(obj.kind==='house'||obj.kind==='roof')house(c,obj,theme);
    else if(obj.kind==='wall'||obj.kind==='fence')fence(c,obj);
    else if(obj.kind==='car')car(c,obj);
    else if(obj.kind==='bush')shrub(c,obj,rng);
    c.restore();
  }
  for(const obj of level.decor)if(obj.kind==='hydrant'){
    c.save();c.translate(obj.x,obj.y);
    b(-10,-21,20,29,5,'#bb394b',K,2);b(-16,-14,32,9,2,'#ee6655',K,2);o(0,-22,12,7,'#eb5d55',K,2);b(-3,-31,6,5,1,'#ffc973');c.restore();
  }
  if(theme===3)for(const [x,col] of [[252,'#ff497954'],[740,'#76ebfc4a'],[1222,'#cd6fff66']])glow(x,227,245,col,163);
  // Extra scenery beyond the collision boundary lets the camera follow a player
  // safely above the touchscreen controls, even in the southernmost gardens.
  for(const y of [-55,h+166])for(let x=10;x<w;x+=73){
    const r=42+rng()*33;
    o(x,y+8,r,r,'#09192e');o(x-6,y-6,r*.9,r*.8,'#123044');
    for(let i=0;i<12;i++)o(x+rng()*r-r*.6,y+rng()*r-r*.67,18,13,'#1a4556');
  }
  b(0,-145,w,158,0,grad(0,-145,0,13,'#060e23','#060e2300'));
  b(0,h-64,w,393,0,grad(0,h-64,0,h+238,'#060e2300','#060e23'));
}
function house(c,b,theme){
  const {box:r,line:l,path:p,glow}=pens(c),w=b.w/2;
  r(-w,-100,b.w,200,5,'#694f65',K,5);
  for(let i=0;i<8;i++)l([-w,20+i*10,w,20+i*10],'#353e59',2);
  r(-w-7,-100,b.w+14,146,8,'#17213b',K,6);
  for(let i=-4;i<6;i++)for(let x=-w+3;x<w-24;x+=32)r(x,i*15-55,31,14,2,i%2?'#35486c':'#364564');
  r(-w-6,24,b.w+12,10,2,'#68779a',K,2);
  r(-26,34,52,66,2,'#32355a',K,4);r(-17,44,34,26,2,'#ffbb69',K,2);r(15,78,5,5,3,SUN);
  for(const side of [-1,1])for(let x=75;x<w-26;x+=72){
    const u=side*x;r(u-23,41,46,44,3,'#ffbc67',K,4);r(u-21,44,42,10,2,'#fff19d');
    l([u,42,u,82],K,3);l([u-22,66,u+20,66],K,3);glow(u,60,64,'#ffb54966');
  }
  if(b.kind==='roof'){
    r(-w+49,-76,42,46,4,'#713c47',K,3);r(-w+43,-85,54,26,3,'#b17870',K,3);
    r(-w+52,-79,36,12,1,'#141d37');r(54,-69,62,47,2,'#364d69',K,3);
    r(58,-65,54,39,2,'#e8ab5c');l([85,-65,85,-26],K,3);l([58,-45,112,-45],K,3);
    return;
  }
  if(b.sign){
    const col=theme===3?(b.x<600?'#ff688d':b.x>800?'#ed8eff':'#4ee6ff'):'#ffd973';
    r(-117,-2,234,52,9,'#141634',col,3);c.shadowBlur=9;c.shadowColor=col;
    text(c,b.sign,0,25,24,col,0);c.shadowBlur=0;
    if(theme===2){
      for(let i=0;i<16;i++){
        const x=-w+i*w/8;
        r(x,51,w/8,27,5,i%2?'#e88f7b':'#ffe7c9',K,1.2);
        r(x,69,w/8,12,5,i%2?'#ad5057':'#ccaf9e',K,1.2);
      }
    }else if(theme===3){
      for(const y of [37,93])l([-w+3,y,w-3,y],col,2.5);
    }else if(theme===4){
      for(const x of [-294,-135,135,294]){
        r(x-16,31,32,68,2,'#a8abb7',K,2);r(x-19,90,38,13,2,'#ddd1ad',K,2);
        l([x-6,33,x-6,88],'#fff2d3',5);
      }
    }
  }else p('M-78 41L0 -14L78 41Z','#394f71',K,3);
}
function fence(c,b){
  const {box:r,line:l}=pens(c),len=Math.max(b.w,b.h),thick=Math.min(b.w,b.h),brick=b.kind==='wall';
  if(b.w<b.h)c.rotate(Math.PI/2);
  r(-len/2,-thick/2-8,len,thick+11,2,brick?'#3d415d':'#78475b',K,3);
  for(let i=-len/2;i<len/2-4;i+=brick?32:18){
    r(i,-thick/2-8,Math.min(len/2-i,brick?32:17),thick+10,2,brick?'#8185a1':'#a16b66','#29203e',1.6);
    l([i+3,-thick/2-5,i+12,-thick/2-5],brick?'#c7c4ca':'#ddb18b',2);
    if(!brick)l([i+6,-thick/2+1,i+6,3],'#864f55',1.5);
  }
  for(const x of [-len/2,len/2])r(x-10,-thick/2-8,19,23,3,brick?'#aca1ac':'#805260',K,3);
}
function shrub(c,b,rng){
  const {box:r,oval:o,path:p}=pens(c),{w,h}=b;
  r(-w/2,-h/2,w,h,16,'#0b293b',K,3);
  for(let i=0;i<Math.ceil(w/21);i++)for(let j=0;j<Math.ceil(h/21);j++){
    const u=-w/2+7+i*21+rng()*8,v=-h/2+1+j*21+rng()*9,rad=rng()*9+15;
    o(u,v,rad,rad*.83,'#103b45');o(u,v-5,rad*.94,rad*.72,rng()<.5?'#1b6160':'#1e565b');
    o(u-5,v-11,9,6,'#327978');
    c.save();c.translate(u-5,v-10);c.rotate(rng()*1.8-.9);c.scale(.55+rng()*.55,.48+rng()*.65);
    p('M0 2Q-8 2 -10 -5Q-4 -7 0 2M0 3Q-1 -6 6 -8Q8 -4 0 3','#63a497');c.restore();
    if(rng()<.34){o(u+3,v+5,3,3,'#c84c70');o(u+9,v+3,2,2,'#ff9878');}
  }
}
function car(c,b){
  const {box:r,oval:o,grad,path:p,line:l,glow}=pens(c),color=[['#6cb5c7','#2b6998'],['#e38279','#874762'],['#918bd7','#464383']][b.color];
  if(b.vertical)c.rotate(Math.PI/2);
  for(const y of [-24,24]){
    l([80,y-5,155,y-24,155,y+24,80,y+5],null,0,grad(80,0,155,0,'#ffdc8380','#ffde9400'));
  }
  for(const y of [-35,35])for(const x of [-57,53])r(x-14,y-7,28,15,5,K);
  r(-85,-39,170,78,21,grad(0,-38,0,38,color[0],color[1]),K,4);
  r(-78,8,158,29,12,'#0c234b32');
  p('M-52 -22Q-55 -30 -36 -33L24 -33Q49 -32 50 -16L50 17Q46 32 22 33H-42Q-52 32 -52 22Z','#101f3a',K,2);
  r(-34,-24,56,48,8,grad(-24,-24,22,24,...color),K,2);
  l([-30,-20,13,-20,18,-16],'#ffffff67',2.4);
  p('M25 1L46 -13V-4L25 12ZM-49 -3L-37 -12V0L-49 10Z','#44658c');
  for(const y of [-24,24]){
    r(-85,y-5,7,14,2,'#f05662',K,1.5);r(76,y-6,8,16,3,'#ffdc8b',K,1.5);glow(83,y,27,'#ffcf6d88');
    r(24,y*1.6-3,11,8,3,color[0],K,1.5);
  }
  r(-87,-13,5,24,1,'#8489a2',K,1);l([54,-24,68,-21,70,-15],'#ffffff6b',2.5);
  o(67,0,4.5,3,'#aecedb');
}
function bin(c,b,t,near,reduced){
  const {box:r,oval:o,grad,line:l,path:p,glow,star}=pens(c);
  const big=b.kind==='dumpster',metal=b.kind==='can',gold=b.kind==='gold',w=big?50:21;
  const [top,front,side]=gold?['#ffdd73','#c7872e','#754830']:metal?['#d0dee3','#8599b1','#465778']:big?['#52bd8d','#277b65','#124953']:['#57baa5','#227776','#13415a'];
  c.save();c.translate(b.x,b.y);shadow(c,1,9,w+6,b.h*.44);
  if(near||b.pry){glow(0,-5,w+39,'#ffda5491');o(0,6,w+7,18,null,SUN,2);}
  if(!metal)for(const x of [-w+8,w-8])r(x-5,9,10,11,4,K);
  r(-w,-25,w*2,39,metal?9:4,grad(-w,0,w,0,front,side),K,3);
  for(let x=-w+6;x<w-2;x+=metal?6:13)l([x,-17,x,9],metal?'#c0d0da96':'#101f3d82',metal?2:3);
  if(big){r(-15,-14,31,21,3,'#d7cd97',K,1.5);l([-10,-7,8,-7],side,2);l([-10,-1,3,-1],side,2);}
  if(!metal&&!big){
    c.save();c.translate(0,-5);for(let i=0;i<3;i++){
      p('M-9 5L-5 -2L-8 -3L-2 -5L0 1L-3 0L-7 6Z',top);c.rotate(TAU/3);
    }c.restore();
  }
  if(metal)o(0,-25,w+1,10,K,front,3);else r(-w-1,-39,w*2+2,21,5,K,front,3);
  if(!b.open||(b.wobble&&!reduced)){
    c.save();const jump=b.wobble/.62;
    c.translate(0,-29-Math.sin(jump*Math.PI)*53);c.rotate(jump?(1-jump)*4:Math.sin(t*60)*b.pry*.24);
    if(metal){o(0,3,w+3,9,side,K,3);o(0,-1,w+3,9,top,K,2);o(0,-1,16,6,front);r(-6,-6,12,5,1,side,K,1.6);}
    else {r(-w-3,-13,w*2+6,24,4,top,K,3);r(-w-1,3,w*2+2,6,1,side);
      for(let x=-w+8;x<w;x+=11)l([x,-9,x,0],front,3);
      r(-10,4,21,5,2,front,K,1.4);l([-w+1,-10,w-1,-10],'#d4fbdd99',2);}
    c.restore();
  }
  if(b.open){r(-w,-19,w*2,31,4,'#07182a4d');if(!b.wobble&&!big)l([-7,-2,-2,3,7,-7],'#a5c6cc',2.4);}
  else if(!b.pry){
    const pulse=Math.sin(t*3+b.x);
    glow(12,-44,17,'#ffbf3987');star(12,-44,8+pulse*2,'#ffe36f',.14);star(22,-37,5-pulse*2,F);
  }
  c.restore();
}
function drain(c,d,t,carrying){
  const {box:b,oval:o,line:l,path:p,glow,star}=pens(c);
  c.save();c.translate(d.x,d.y);const pulse=Math.sin(t*3)*.12;
  glow(0,-3,121+pulse*90,'#25ffd28a',82);o(0,4,56,31,null,'#7fffe37a',2);
  b(-45,-22,90,48,12,'#35617a',MINT,3);b(-39,-17,78,37,8,K,'#0c2a3d',3);
  for(let i=-3;i<4;i++)l([i*11,-15,i*11,16],'#244759',5);
  for(const i of [-1,1]){
    c.save();c.translate(i*15,4+3*Math.sin(t*2+i));c.scale(.9,.9);
    p('M-14 0L-13 -14L-5 -9Q0 -12 5 -9L13 -14L14 0Q16 14 0 12Q-16 13 -14 0','#9aa8ba',K,2);
    o(0,1,14,7,K);o(0,7,7,4,F);o(0,5,3,2,K);
    for(const j of [-1,1])o(j*6,0,2.4,3,SUN);
    c.restore();
  }
  l([-34,17,34,17],'#64c9c3',4);
  for(let i=0;i<5;i++)star(-52+i*26,14-(t*13+i*37)%56,2+i%3,MINT);
  const word=carrying?'BANK':'DEN';b(-25,-43,50,21,6,'#0c2433',MINT,1.7);text(c,word,0,-32,13,MINT,0);
  c.restore();
}
function streetLight(c,l){
  const {box:b,oval:o,glow,line}=pens(c);
  c.save();c.translate(l.x,l.y);
  if(l.kind==='lamp'){
    shadow(c,-1,0,14,8);b(-6,-89,12,91,5,'#4e4f65',K,3);b(-9,-17,18,22,4,'#3d4560',K,2);
    line([-2,-76,-2,-21],'#ffd282',2);b(-14,-103,28,33,6,'#ffdc6e',K,4);
    line([0,-99,0,-75],'#ad7345',2);b(-19,-108,38,10,5,'#384566',K,3);b(-6,-115,12,9,3,K);
    glow(0,-84,65,'#ffab3cbe');o(0,-86,9,12,'#fff9bd');
  }else{
    b(-13,-11,26,16,4,'#405471',K,3);b(-10,-7,20,8,3,l.on?l.kind==='porch'?SUN:'#e4ffff':'#808893');
    if(l.on)glow(0,-3,41,l.kind==='porch'?'#ffe783b2':'#b6f5ffc7');
    else o(-7,-5,2,2,'#ff3857');
  }
  c.restore();
}

function raccoon(c,a,t,rival=false,reduced=false){
  const {oval:o,box:b,path:p,line:l,glow,star}=pens(c);
  const dir=Math.cos(a.angle)<-.05?-1:1, stride=a.speed>0||rival?Math.sin(a.walk):0;
  const gray=rival?'#b389a6':'#98adbf', scarf=rival?'#bd73ff':'#ff5246';
  c.save();
  if(a.hidden){
    const h=a.hidden;
    c.translate(h.x,h.y+(h.kind==='dumpster'?-29:h.h*.24));
    o(0,0,21,9,'#060c20dc');glow(0,0,32,'#ffbb535e');
    for(const i of [-1,1]){o(i*9,-1,4.4,4.5-4*Math.pow(Math.max(0,Math.sin(t*2.8)),33),SUN);o(i*9+1,-3,1.4,1.4,F);}
    text(c,'HIDDEN',0,-25,11,MINT);c.restore();return;
  }
  c.translate(a.x,a.y);if(!rival)c.scale(1.11,1.11);shadow(c,0,4,24,11);
  if(a.inv&&(reduced||Math.sin(t*TAU*tuning.invulnerablePulseHz)<0))c.globalAlpha=.53;
  if(a.dash&&!reduced){
    const roll=a.dash/tuning.dashDurationSec;
    c.translate(0,-Math.sin(roll*Math.PI)*16);c.rotate(-roll*TAU*dir);
  }
  c.save();c.translate(0,0);c.rotate((a.tail??a.angle+Math.PI)+.12*Math.sin(t*5));c.scale(1,Math.cos(a.tail??a.angle)>0?-1:1);
  const tail=p('M5 -5Q17 -10 29 1Q39 10 51 2Q54 18 44 25Q32 34 17 21L3 9Z',gray,K,3);
  c.clip(tail);p('M6 3Q21 -9 27 -3Q16 10 18 24L7 18ZM26 29Q23 14 35 1L42 2Q33 16 37 30ZM43 26Q46 12 45 1L57 -4V22Z','#101931');
  p('M6 -6Q23 -9 29 0Q38 6 53 -2L50 5Q39 14 25 4L9 0Z','#d7f1f777');c.restore();
  c.scale(dir,1);
  if(!rival)glow(0,-19,47,'#a5f9fd38');
  for(const side of [-1,1])o(side*10+stride*3,6+side*stride*3,7,5,K);
  o(0,-4,17+(a.load||0)*.32,17,'#3c526e',K,3);o(3,0,10,9,'#dadcce');
  if(a.load){
    c.save();c.translate(-15,-3);c.scale(.75+a.load*.11,.75+a.load*.11);c.rotate(-.34);
    p('M-5 -4L-9 -12L6 -12L4 -6Q18 12 1 12Q-16 12 -5 -4Z','#ed9845',K,2);l([-6,-6,6,-6],K,3);star(0,3,5);c.restore();
  }
  p('M-11 -13L-29 -10L-21 -4L-25 2L-8 -5L1 -1L14 -10Z',scarf,K,2);
  for(const side of [-1,1])o(side*15,-5+side*stride*5-(a.prying?6+4*Math.sin(t*40+side):0),5,6,K);
  c.translate(2,-21+Math.abs(stride)*2+Math.sin(t*3)*.8);c.rotate(.04*stride);
  for(const side of [-1,1]){
    c.save();c.scale(side,1);c.translate(12,-9);c.rotate(.28*Math.pow(Math.max(0,Math.sin(t*3.9+side)),22));
    p('M-9 1Q-3 -11 6 -12L9 4Z',gray,K,2.7);p('M-2 0L5 -8L6 1Z','#f69984',K,1);c.restore();
  }
  const cheek=1+(a.load||0)*.019;c.scale(cheek,1);
  p('M-22 -1L-26 -6L-20 -5Q-14 -17 -1 -15L3 -18L9 -14Q19 -11 21 -4L26 -5L22 1L27 3Q19 13 3 14Q-15 14 -25 4L-19 3Z',gray,K,2.7);
  p('M-23 3L-15 -7Q-10 -12 -2 -3L5 0Q12 -12 18 -7L23 3Q14 13 3 13Q-11 13 -23 3',F);
  p('M-22 -3Q-11 -9 0 -3L6 -2Q16 -10 24 -2L20 0L22 3Q15 10 6 5L1 5Q-9 10 -20 2L-16 0Z',K);
  const blink=1-.93*Math.pow(Math.max(0,Math.sin(t*2)),75);
  const gaze=2+Math.abs(Math.cos(a.angle))*1.6;
  for(const i of [-1,1]){
    const u=gaze+i*9,v=1+Math.sin(a.angle)*1.5;
    glow(u,v,9,'#ffb92954');o(u,v,4,4.5*blink,SUN);o(u+.9,v-.2,2.1,3*blink,K);if(blink>.6)o(u+.4,v-2.1,1.26,1.26,'#fff');
  }
  o(gaze,7,6.5,4.5,F);o(gaze,5.5,3.6,2.1,K);
  if(a.prying)star(20,11,4+Math.sin(t*28)*2);
  c.restore();
}
function enemy(c,a,t){
  if(a.rival){
    raccoon(c,a,t,true);text(c,'RIVAL',a.x,a.y-56,10,'#e5a5ff');
    if(a.prize){c.save();c.translate(a.x-22,a.y-15);loot(c,a.prize);c.restore();}return;
  }
  const {oval:o,box:b,path:p,line:l,glow}=pens(c);
  c.save();c.translate(a.x,a.y);shadow(c,0,1,22,10);
  const stride=Math.sin(a.walk),dir=Math.cos(a.angle)<0?-1:1;
  if(a.dog){
    c.save();c.scale(dir,1);if(a.kind==='hound')c.scale(1.17,1.17);
    const coat=a.kind==='hound'?'#8d5a43':'#d38645';
    if(a.sleep){
      o(0,0,26,13,'#823c45',K,3);o(-1,-6,22,14,coat,K,3);o(-5,0,17,6,F,K,2);c.translate(-4,7);
    }else{
      p('M-11 -8Q-28 -14 -21 -23',null,K,7);p('M-11 -8Q-28 -14 -21 -23',null,coat,4);
      for(const i of [-1,1])o(11*i,3+stride*i*3,6,5,coat,K,2);
      o(0,-7,20,12,coat,K,2);b(5,-21,6,24,3,'#e03838',K,2);
    }
    c.translate(11,-16);p('M-15 2L-15 -16L-4 -10H7L15 -16L14 5Q8 15 -6 12Z',coat,K,2.6);
    o(6,6,11,7,F,K,1.5);o(11,3,5,3,K);
    for(const i of [-1,1])if(a.sleep)l([i*7-2,-3,i*7+2,-2],K,2);else o(i*7,-3,2.4,3,K);
    c.restore();
  }else{
    const security=a.kind==='security',coat=security?'#4062a3':'#a45465';
    for(const i of [-1,1])o(i*9,2+stride*i*5,7.2,6,K);
    b(-17,-35,34,36,11,coat,K,3);
    for(let x=-12;x<16;x+=10)l([x,-28,x,-4],'#ffefed33',2.4);
    l([-14,-9,14,-9],K,4);b(-4,-11,8,5,1,SUN);
    o(0,-39,17,16,'#e5a073',K,2.7);
    for(const i of [-1,1])o(i*7+dir*2,-39,2.5,3,K);
    o(dir*4,-31,10,4,'#653d3b');o(dir*4,-34,4,3,'#fdba83');
    if(security){b(-18,-61,36,17,8,'#3c5b88',K,3);b(-16,-50,39,6,3,'#161d35',K,2);o(0,-54,4,4,SUN);}
    else {p('M-16 -38Q-21 -56 -5 -57L5 -62L3 -58Q19 -59 16 -44L7 -48Q-5 -43 -12 -48Z','#b9875b',K,2.5);}
    c.save();c.translate(0,-12);c.rotate(a.beam.angle);b(2,-6,24,12,5,coat,K,2);o(17,0,7,7,'#eab083',K,2);
    b(18,-5,12,10,2,'#475269',K,2);b(26,-8,6,16,1,'#fcebaa',K,2);glow(31,0,23,'#ffe06cb5');c.restore();
  }
  if(a.sleep)text(c,'z Z',0,-35+Math.sin(t*2)*4,15,'#bcccf3');
  else if(a.alert||a.interest||a.notice){
    const y=(a.dog?-49:-78)+Math.sin(t*10)*3;
    o(0,y,12,13,a.alert?'#ff4d60':SUN,K,2.5);text(c,a.alert?'!':'?',0,y+1,19,a.alert?F:K,0);
  }
  c.restore();
}
function prompt(c,at,word,dy,color){
  c.font=labelFont(12);const w=c.measureText(word).width+17;
  pens(c).box(at.x-w/2,at.y+dy-10,w,21,7,'#071229eb',color,1.5);text(c,word,at.x,at.y+dy+1,12,color,0);
}
function indicators(c,world,cam,zoom){
  const {player:a,level:l,time:t}=world,{line,box:b,oval:o,star}=pens(c);
  const touch=document.body.classList.contains('touch');
  if(a.prying){
    const bin=a.prying;b(bin.x-32,bin.y-65,64,9,4,K,F,1.5);b(bin.x-30,bin.y-63,60*bin.pry,5,2,SUN);
  }else if(!a.hidden&&!world.texts.length){
    if(world.item)prompt(c,world.item,touch?'GRAB':'E · GRAB',-32,SUN);
    else if(world.bin)prompt(c,world.bin,touch?'RUMMAGE':'E · RUMMAGE',-67,SUN);
    else if(world.hideout)prompt(c,world.hideout,touch?'HIDE':'F · HIDE',-world.hideout.h/2-23,MINT);
  }
  if(!a.hidden&&a.seen>0){
    b(a.x-29,a.y-59,58,9,5,K,'#ffd5ac',1.3);b(a.x-27,a.y-57,a.seen*54,5,3,a.seen>.55?'#ff515d':'#ffc644');
    text(c,'!',a.x,a.y-72,21,'#ff7f5c');
  }
  if(a.cd&&!a.hidden){b(a.x-17,a.y+19,34,5,3,K);b(a.x-16,a.y+20,32*(1-a.cd/tuning.dashCooldownSec),3,2,MINT);}
  if(a.load&&!world.nearDen&&!a.hidden){
    const angle=Math.atan2(l.den.y-a.y,l.den.x-a.x);
    c.save();c.translate(a.x,a.y);c.rotate(angle);c.translate(60+Math.sin(t*5)*4,0);
    line([-7,-10,12,0,-7,10,-3,0],K,2.5,MINT);c.restore();
  }else if(!a.load&&!a.hidden&&t>5&&!world.bin&&!world.item){
    let nearest=null,distance=Infinity;
    for(const bin of [...l.bins,...world.loose]){
      if(bin.open)continue;
      const d=Math.hypot(bin.x-a.x,bin.y-a.y);
      if(d<distance){nearest=bin;distance=d;}
    }
    if(nearest&&distance>Math.min(cam.w,cam.h)*.4){
      c.save();c.translate(a.x,a.y);c.rotate(Math.atan2(nearest.y-a.y,nearest.x-a.x));c.translate(79,0);
      line([-4,-7,8,0,-4,7,0,0],K,1.5,SUN);star(-7,0,5+Math.sin(t*3),SUN);c.restore();
    }
  }
  if(world.streakLeft>0){
    const v=world.streakLeft/22;
    o(l.den.x,l.den.y+31,37,11,K);text(c,`×${1+Math.min(4,world.streak)*.25} NEXT`,l.den.x,l.den.y+31,10,SUN,0);
    b(l.den.x-24,l.den.y+40,48*v,2,1,SUN);
  }
  for(const r of world.rings){
    const radius=(1-r.life*r.life)*r.r;
    c.globalAlpha=r.life*(r.loud?.82:.36);
    o(r.x,r.y,radius,radius*.81,null,r.color,r.loud?2.4:1.2);
    if(r.loud&&radius>14)o(r.x,r.y,radius-13,(radius-13)*.81,null,r.color,1);
    c.globalAlpha=1;
  }
  for(const u of world.bits){
    c.save();c.translate(u.x,u.y);c.rotate(u.spin);c.globalAlpha=clamp(u.life*3,0,1);
    if(u.type==='spark')star(0,0,4+u.i%5,u.i%2?F:SUN);
    else b(-3,-3,u.i%2?6:10,u.i%3?4:8,1,u.type==='leaves'?'#6dbe88':u.i%3===0?'#f3edcf':u.i%2?'#e8963a':'#9db5ca');c.restore();
  }
  for(const u of world.texts){
    c.save();c.globalAlpha=clamp(u.life*4,0,1);
    const size=clamp(16/zoom,13,18);c.font=labelFont(size);
    const pad=c.measureText(u.text).width/2+19;
    const x=clamp(u.x,cam.x+pad,cam.x+cam.w-pad);
    text(c,u.text,x,u.y,size,u.color,4.5);
    if(u.icon){c.translate(x-pad+3,u.y);c.scale(.79,.79);loot(c,u.icon);}
    c.restore();
  }
}

export class Renderer {
  constructor(level){this.level=level;this.lighting=new Lighting(level);this.cam=null;}
  resize(w,h,dpr){
    const {level}=this;
    this.scale=Math.max(w/level.width,h/level.height,w<h?w/425:Math.min(w/1040,h/603),Math.min(.89,w/696,h/495));
    this.w=w;this.h=h;this.cam=null;
    const density=clamp(this.scale*dpr,1,1.75);
    if(this.density!==density){
      this.density=density;const tile=buffer(level.width,level.height+470,density);
      tile.translate(0,145);terrain(tile,level);this.ground=tile.canvas;
    }
    this.lighting.resize(w,h,dpr);
  }
  draw(c,world,dt,reduced=false){
    const {scale:z,w,h,level:l}=this,{player:a}=world;
    // Freeze incidental motion, never the raid clock, noise or detection cues.
    const t=reduced?0:world.time;
    const vw=w/z,vh=h/z,small=h>w;
    const mobile=document.body.classList.contains('touch');
    const lower=mobile?Math.min(325,vh*.415):54;
    const dest={x:clamp(a.x-vw*.5,0,l.width-vw),y:clamp(a.y-vh*(small?.47:.58),-118,l.height+lower-vh)};
    if(!this.cam)this.cam=dest;
    for(const key of ['x','y'])this.cam[key]+=(dest[key]-this.cam[key])*(1-Math.exp(-dt*8.5));
    const cam={x:this.cam.x,y:this.cam.y,w:vw,h:vh};
    if(!reduced&&world.shake){cam.x+=(Math.random()-.5)*world.shake*32;cam.y+=(Math.random()-.5)*world.shake*32;}
    const {box,oval,glow,star}=pens(c);
    c.fillStyle='#0b182e';c.fillRect(0,0,w,h);
    function transform(){c.save();c.scale(z,z);c.translate(-cam.x,-cam.y);}
    transform();c.drawImage(this.ground,0,-145,l.width,l.height+470);c.restore();
    this.lighting.draw(c,world,cam,w,h,z,reduced);
    transform();
    for(const s of l.lights)streetLight(c,s);
    for(const z of l.zones)if(z.kind==='puddle'){
      c.globalAlpha=.29+.27*Math.sin(t*2+z.x);star(z.x+z.w*.2,z.y,5);c.globalAlpha=1;
    }
    drain(c,l.den,t,a.load);
    for(const b of l.bins)bin(c,b,t,world.bin===b&&!a.hidden,reduced);
    for(const obj of world.loose){
      shadow(c,obj.x,obj.y,12,6);glow(obj.x,obj.y,35,'#ffda5b68');
      c.save();c.translate(obj.x,obj.y-14+Math.sin(t*4)*4);loot(c,obj.id);c.restore();
      text(c,LOOT[obj.id].name,obj.x,obj.y+12,11,SUN);
    }
    for(const e of world.actors)enemy(c,e,t);
    if(!reduced)for(const u of world.trails){c.globalAlpha=u.life*1.65;oval(u.x,u.y-8,24,13,'#b2fff6',null,0,u.angle);c.globalAlpha=1;}
    raccoon(c,a,t,false,reduced);
    for(const obj of world.cans){shadow(c,obj.x,obj.y,8,4);c.save();c.translate(obj.x,obj.y-14-obj.z);c.rotate(obj.t*22);canIcon(c);c.restore();}
    for(let i=0;i<56;i++){
      const x=(349*i%1437)+18+Math.sin(i+t)*16,y=(97*i%993)+28+Math.cos(t*.7+i*3)*8;
      c.globalAlpha=.33+.3*Math.sin(t*2+i);glow(x,y,9,'#efff7a94');oval(x,y,1.8,1.8,'#efff92');c.globalAlpha=1;
    }
    indicators(c,world,cam,z);c.restore();
    if(!reduced&&(a.seen||world.flash)){
      const red=c.createRadialGradient(w/2,h/2,h*.1,w/2,h/2,Math.hypot(w,h)*.55);
      red.addColorStop(0,'#ff264500');red.addColorStop(1,'#ff2645f5');c.globalAlpha=clamp(a.seen*.85+world.flash*2,0,1);box(0,0,w,h,0,red);c.globalAlpha=1;
    }
    if(world.left<18){c.globalAlpha=.37*(1-world.left/18);box(0,0,w,h,0,'#ffa55f');c.globalAlpha=1;}
  }
}
