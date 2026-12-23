import { random } from './ink.js';

export const LOOT = {
  pizza:   {name:'Cold Pizza', value:45, weight:1, caps:1},
  donut:   {name:'Glazed Donut', value:35, weight:1, caps:1},
  burger:  {name:'Half-Eaten Burger', value:95, weight:2, caps:2},
  sushi:   {name:'Midnight Sushi', value:85, weight:1, caps:2},
  foil:    {name:'Shiny Foil Ball', value:55, weight:1, caps:2},
  bread:   {name:'Golden Baguette', value:155, weight:2, caps:3},
  lobster: {name:'Legendary Lobster Tail', value:250, weight:2, caps:5},
  caps:    {name:'Shiny Bottlecaps', value:30, weight:1, caps:5}
};
export const UPGRADES = [
  {id:'paws',name:'Silent Paws',icon:'paw',desc:'22% quieter steps',prices:[4,10,16]},
  {id:'pouch',name:'Stretch Pouch',icon:'bag',desc:'+1 pouch capacity',prices:[4,8,14,21]},
  {id:'claws',name:'Nimble Claws',icon:'claw',desc:'Pry lids 20% faster',prices:[5,9,15]},
  {id:'cans',name:'Extra Tin Cans',icon:'can',desc:'+1 can each night',prices:[3,6,12]},
  {id:'fur',name:'Shadow Fur',icon:'mask',desc:'16% slower detection',prices:[6,12,20]}
];
export const raidBoard=n=>n<=4?`night-${n}-v1`:'endless-night-v1';
export const raidScore=(night,result,loot)=>night<=4?loot:result==='clear'&&night<100_000?night:null;
export const nightName=n=>['Maple Cul-de-Sac','Crumb Alley Bakery','Neon Strip-Mall',"Mayor’s Mansion"][n-1] || 'Endless Midnight Raids';

// Blocks use centered footprints. Paths, lighting, noise and collision share world units.
export function makeLevel(night, seed = Math.floor(Math.random()*1e7)) {
  const rng=random(seed), pick=list=>list[Math.floor(rng()*list.length)];
  const endless=night>=5, theme=endless?pick([1,2,3,4]):night;
  const level={night,theme,name:nightName(night),seed:night<5?night*139:seed,
    width:1480,height:1060,den:{x:740,y:724},start:{x:740,y:638},
    seconds:Math.max(100,145-night*5),goal:Math.min(12,[4,6,7,8][night-1]||night+4),
    blocks:[],bins:[],zones:[],patrols:[],lights:[],drives:[],decor:[]};
  const {blocks,bins,zones,patrols,lights,drives,decor}=level;
  function block(kind,x,y,w,h,extra={}) {
    const obj={kind,x,y,w,h,...extra};blocks.push(obj);return obj;
  }
  const bin=(x,y,kind,...stock)=>{
    const large=kind==='dumpster';
    const b=block(kind,x,y,large?98:42,large?51:36,{stock,open:false,pry:0,wobble:0});
    bins.push(b);
  };
  const bush=(x,y,w=82,h=56)=>block('bush',x,y,w,h,{hide:true});
  const wall=(x,y,w,h=15)=>block(theme===4?'wall':'fence',x,y,w,h);
  const car=(x,y,vertical=false,color=0)=>block('car',x,y,vertical?81:166,vertical?166:81,{vertical,color,hide:true});
  const zone=(kind,x,y,w,h)=>zones.push({kind,x,y,w,h});
  const gravel=(x,y,w=145,h=84)=>zone('gravel',x,y,w,h);
  const light=(kind,x,y,angle,r,arc)=>lights.push({kind,x,y,angle,r,arc,on:kind!=='flood',timer:0});
  const flood=(x,y,a=Math.PI*.5)=>light('flood',x,y,a,265,1.48);
  const patrol=(kind,...route)=>patrols.push({kind,route:route.map(([x,y])=>({x,y}))});
  const guard=night===3||endless?'security':'neighbor';
  const building=(x,w,sign='')=>{
    block('house',x,80,w,200,{sign});drives.push(x);
    light('porch',x,184,Math.PI*.5,166,1.13);
  };
  if(theme===1){building(237,352);building(728,368);building(1240,370);}
  if(theme===2){building(260,430,'COFFEE');building(918,722,'CRUMB BAKERY');}
  if(theme===3){building(258,472,'PIZZA');building(740,418,'OPEN 24H');building(1222,468,'SUSHI');}
  if(theme===4){building(738,816,'MAYOR');wall(180,172,294,32);wall(1300,172,294,32);}
  // A street, a north row of porches, and back gardens bordering the drain.
  for(const x of [0,1480])block('bush',x,515,74,1060);
  for(const y of [0,1060])block('bush',740,y,1480,88);
  for(const x of [262,737,1212])block('roof',x,1036,387,135);
  for(const [x,y] of [[142,392],[976,389],[469,630],[1380,633]]){
    light('lamp',x,y,0,165,Math.PI*2);decor.push({kind:'lamp',x,y});
  }
  for(const [x,y,w,h] of [[390,487,142,51],[1098,569,95,28],[652,415,76,22],[294,834,62,32],[1300,299,58,33]])zone('puddle',x,y,w,h);
  for(const x of [115,1264])decor.push({kind:'hydrant',x,y:642});
  switch(night){
    case 1:
      bin(846,638,'wheelie','pizza');bin(482,736,'can','foil');bin(1120,717,'wheelie','burger');
      bin(188,731,'can','caps');bin(1313,886,'wheelie','pizza');bin(334,361,'wheelie','donut');
      bin(618,308,'can','burger');bin(842,242,'wheelie','sushi');bin(1167,357,'can','foil');bin(1367,252,'wheelie','pizza');
      bush(595,651,104);bush(987,778,121);bush(1250,777,83);bush(277,680);bush(530,328);bush(1018,263,128);bush(150,263);
      wall(360,808,16,211);wall(614,855,288);wall(1032,905,16,122);wall(470,234,16,160);wall(914,347,153);
      car(380,560,false,1);car(1185,470);gravel(939,714,102,82);
      patrol('neighbor',[563,373],[1029,391],[1028,514],[577,504],[577,373]);break;
    case 2:
      wall(505,265,18,232);wall(810,298,248);wall(369,845,550);wall(1109,759,16,220);wall(985,860,255);
      bush(204,743);bush(479,780,146);bush(912,660);bush(1134,351);bush(586,281);bush(1325,859);
      bin(559,638,'can','donut');bin(957,756,'dumpster','donut','pizza');bin(293,772,'wheelie','caps');bin(1244,723,'can','burger');
      bin(273,288,'dumpster','donut','foil');bin(619,352,'dumpster','bread','donut');bin(1055,234,'dumpster','bread','donut');bin(1339,354,'can','foil');
      car(1190,541,false,2);car(290,479);flood(936,844,-1.7);flood(1168,186);gravel(718,352);
      patrol('neighbor',[723,414],[1272,416],[1272,272],[990,273],[998,414]);
      patrol('dog',[330,688],[580,704],[234,799]);break;
    case 3:
      wall(132,862,184);wall(588,836,230);wall(970,839,224);wall(1338,783,16,194);
      car(626,293,true);car(1041,298,true,1);car(340,541,false,2);car(1110,542);
      bush(275,734,133);bush(573,634);bush(1181,802);bush(437,279);bush(812,283);bush(1340,287);
      bin(881,659,'wheelie','sushi');bin(1190,693,'dumpster','pizza','burger');bin(398,776,'can','caps');bin(744,906,'can','foil');
      bin(179,334,'dumpster','pizza','pizza');bin(539,221,'wheelie','donut');bin(906,246,'can','burger');bin(1176,323,'dumpster','sushi','sushi');bin(1390,872,'can','bread');
      gravel(972,645);gravel(510,367,135,98);gravel(753,786,151,60);gravel(264,264);gravel(1252,369);
      patrol('security',[661,439],[1272,439],[1310,530],[1285,636],[730,561],[478,462],[183,387],[214,220],[326,384]);
      patrol('rival',[320,341],[1290,616],[180,801]);break;
    case 4:
      wall(528,365,435,24);wall(1124,365,435,24);wall(191,536,22,357);wall(1341,536,22,357);
      wall(382,728,401,23);wall(1164,728,380,23);wall(988,817,19,167);wall(512,817,19,167);
      bush(282,523,61,164);bush(1230,531,68,146);bush(624,661);bush(893,826);bush(360,829,174);bush(424,286);bush(1047,294);bush(1226,824,149);
      bin(868,632,'gold','bread');bin(1068,826,'gold','lobster');bin(410,635,'gold','sushi');bin(1141,459,'gold','donut');
      bin(298,264,'gold','sushi');bin(586,284,'gold','caps');bin(720,222,'gold','lobster');bin(930,235,'gold','bread');
      bin(1256,291,'gold','burger');bin(360,912,'gold','foil');bin(224,797,'can','pizza');bin(682,900,'gold','sushi');
      flood(369,707,-1.28);flood(1191,710,-1.94);flood(806,187);gravel(777,332,197,64);gravel(713,835);
      patrol('neighbor',[771,417],[491,428],[479,589],[987,563],[975,427]);
      patrol('security',[979,231],[506,231],[535,321],[862,315]);patrol('hound',[1103,619],[1023,489],[744,536]);break;
    default: {
      // Choose footprints in disjoint lots, leaving the central road and garden gates clear.
      const pool=['lobster','donut','sushi','caps','foil','bread','pizza','burger'];
      for(let i=0;i<6;i++){
        const x=136+239*i;
        for(const row of [0,1]){
          const center=row&&(i===2||i===3),y=row?(center?876:715+rng()*118):266+rng()*67;
          const kind=pick(['can','wheelie','gold','dumpster']);
          bin(x+Math.round(34*rng()),y,kind,pick(pool),...(kind==='dumpster'?[pick(pool)]:[]));
          if(i<5&&!center){
            const u=x+133;
            if(rng()<.55)bush(u,y,78,76);else wall(u,y,17,102+rng()*62);
          }
          if(rng()<.37)gravel(x,row?y-58:y+42,111,73);
        }
      }
      bush(600,666);bush(891,782);car(325+rng()*141,555,false,pick([0,1,2]));car(1120+rng()*95,473);
      for(let i=0;i<Math.min(5,night-2);i++)flood(226+245*i,i%2?937:192,i%2?-1.47:1.46);
      patrol(guard,[642,409],[1300,406],[1336,559],[717,519]);patrol('neighbor',[248,432],[874,411],[1020,558],[248,450]);
      patrol('hound',[1147,649],[796,629],[1137,600]);
      if(night>=6)patrol('rival',[430,409],[1248,571],[348,645]);
      if(night>=7)patrol('dog',[218,639],[533,641],[218,497]);
      if(night>=9)patrol('security',[233,933],[1397,933],[1299,547]);
    }
  }
  return level;
}
