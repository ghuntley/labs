// Standard views for look.mjs.
const sen = `S.p = g.addProp('hero', {kind:'sentinel', model:'sentinel', pos:[0,14,30], yaw:0, size:[3,3,10], data:{mode:'open', speed:1, eyes:1, seed:3, swarm:false}});`;
const mode = (m, x = '') => `Object.assign(S.p.data, {mode:'${m}', laser:0 ${x}});`;
const S = (out, m, cam, o = {}) => ({ out, setup: sen, eval: mode(m), cam, wait: 2.5, ...o });
const win = `const L = await import('/games/the-matrix/acts/training/lib.js'); S.p = g.addProp('squid', {kind:'sentinel', model:'sentinel', pos:[0.6,3.3,8.2], yaw:Math.PI, size:[3,3,10], data:{mode:'swim', speed:1, eyes:1, seed:3}});
  S.p.rot=[0.15, Math.PI+0.07, 0]; L.ch(g,{emp:1, track:S.p.pos}); g.cam.drive(c=>{c.pos=[0.45,1.42,1.55]; c.look=[0.6,3.1,8.2]; c.fov=55;});
  g.emit('searchlight', { pos: [...S.p.pos], to: [3, -1, 5], color: '#ff2a20', length: 50, angle: 0.07, intensity: 0.8, lag: 3 });`;
const neb = `S.p = g.prop('ship'); S.p.pos=[0,0,0]; S.p.data.hover=0;`;
const N = (out, cam, ev = '') => ({ out, setup: neb, eval: `Object.assign(S.p.data,{power:1,charge:0,lights:1}); ${ev}`, cam, wait: 1.5 });
export default [
  { out: 'c-scan', set: 'neb-cockpit', variant: 'dark', setup: win, wait: 1.5, eval: `return {e:V.R.exposure, s:V.R.steadyExposure};` },
  { out: 'c-alarm', set: 'neb-cockpit', variant: 'dark', setup: win, wait: 1.5, eval: `S.p.data.mode='open';` },
  S('s-open', 'open', [3, 14.5, 37, 0, 13.8, 30, 50]),
  S('s-close', 'open', [1.6, 14.5, 33.4, 0, 13.9, 30.3, 45], { wait: 0.2 }),
  S('s-swim', 'swim', [8, 15.5, 33, 0, 13.6, 27, 50]),
  S('s-back', 'swim', [-4, 17, 20, 0, 14, 28, 50], { wait: 0.2 }),
  S('s-attack', 'attack', [6, 15, 36, 0, 13.8, 30.5, 50]),
  { out: 's-crawl', setup: sen, eval: `S.p.pos=[0,6.4,6]; ${mode('crawl', ', laser:1, reach:1.5')}`, cam: [2, 5.6, 14, 0, 5.8, 6, 55], wait: 2.5 },
  { out: 's-dead', setup: sen, eval: `S.p.pos=[0,-19,-40]; ${mode('dead')}`, cam: [7, -15, -33, 0, -19.5, -42, 50], wait: 3 },
  { out: 's-cheap', setup: `for (let i=0;i<3;i++) g.addProp('c'+i,{model:'sentinel',pos:[i*7-7,14,30],data:{mode:['swim','open','attack'][i],lod:1,seed:i}});`, cam: [6, 17, 46, 0, 14, 28, 55], wait: 1 },
  { out: 'w-river', variant: 'attack', setup: `const L = await import('/games/the-matrix/acts/finale/lib/swarm.js'); S.L = L; S.sw = L.swarm(g, 16, {z:-260, v:30}); g.prop('ship').pos=[0,-10,0];`,
    eval: `T.lens(()=>{const z=S.sw[2].pos[2]; return {pos:[13,11,z+12],look:[0,8,z-10],fov:55,aperture:0};});`, wait: 1.5 },
  { out: 'w-kill', variant: 'attack', setup: `const L = await import('/games/the-matrix/acts/finale/lib/swarm.js'); S.L = L; S.sw = L.swarm(g, 16, {z:-260, v:30}); g.prop('ship').pos=[0,-10,0];`,
    eval: `S.sw.forEach(p=>{p.pos=[...p.sq.to];p.data.mode='attack';});`, cam: [30, 15, 45, 0, -8, 0, 60], wait: 1.5 },
  { out: 'w-kill2', variant: 'attack', setup: `const L = await import('/games/the-matrix/acts/finale/lib/swarm.js'); S.L = L; S.sw = L.swarm(g, 16, {z:-260, v:30}); g.prop('ship').pos=[0,-10,0];`,
    eval: `V.machines.current.kill([0,-10,0]); return V.machines.current.backend;`, cam: [30, 15, 45, 0, -8, 0, 60], wait: 1.2 },
  N('n-front', [18, 4, 30, 0, 0, 0, 50]),
  N('n-flank', [16, 9, 14, 0, 0, 0, 50]),
  N('n-cab', [7, 5, 24, 0, 1, 14, 45]),
  N('n-pad', [13, 3, 4, 5, 1, -2, 50]),
  N('n-rear', [-20, 10, -30, 0, 0, -4, 50]),
  N('n-under', [-16, -12, 18, 0, -1, 0, 55]),
  N('n-off', [16, 9, 14, 0, 0, 0, 50], 'S.p.data.power=0.05; S.p.data.lights=0;'),
  N('n-charge', [16, 12, 14, 0, 2, 0, 50], 'S.p.data.charge=1;'),
];
