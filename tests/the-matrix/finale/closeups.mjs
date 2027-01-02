// Close views of surfaces, edges and light shafts, for judging materials.
//   node tests/the-matrix/finale/shots.mjs tests/the-matrix/finale/closeups.mjs --dir /tmp/close --q medium
const D = (out, set, variant, cam, x = {}) => ({ out, set, variant, cam, settle: 6, ...x });
const quiet = { setup: 'g.fin = { gen: g.gen, rounds: [], rings: [], bursts: [], noCrowd: 1 };' };
const sen = { setup: "const m=await V.model('sentinel',{mode:'open',seed:3}); m.position.set(0,14,-60); V.root.add(m);" };

export default [
  D('sub-tile', 'fin-subway', '', [0.6, 1.5, 21.2, 2.4, 1.3, 24.2, 50]),
  D('sub-wall', 'fin-subway', '', [-3.6, 1.3, 1.5, -5, 1.0, 5, 55]),
  D('sub-stairs', 'fin-subway', '', [-2.2, 1.5, 33.5, -1.2, 2.6, 42, 60]),
  D('sub-track', 'fin-subway', '', [5.0, -0.5, 6, 6.2, -1.2, 2.5, 55]),
  D('sub-train', 'fin-subway', '', [2.2, 1.3, 12, 4.4, 1.0, 6, 55], { eval: "g.prop('train').set({visible:true,pos:[5.75,-1,10]});" }),
  D('hot-boards', 'hotel', 'day', [-0.5, 1.5, -8.5, 1.3, 1.3, -11.5, 55]),
  D('hot-window', 'hotel', 'day', [0.9, 1.5, -3.5, -0.2, 1.2, -13, 60]),
  D('hot-blinds', 'hotel', 'day', [4.5, 1.6, -1.5, 8.2, 1.3, 2.2, 60]),
  D('hot-lift', 'hotel', 'day', [1.2, 1.6, 9.5, -0.8, 1.4, 14, 60]),
  D('hot-brick', 'hotel', 'escape', [1.8, -5.6, -47, 3.5, -5.8, -43, 55]),
  D('hot-escape', 'hotel', 'escape', [0.2, 1.2, -16.6, 1.6, -0.2, -14.8, 60]),
  D('ten-hall', 'fin-tenement', '', [8, 8.2, 8.3, 12, 7.8, 6.5, 60]),
  D('ten-stairs', 'fin-tenement', '', [-0.6, 1.5, 7.6, -1.4, 0.9, 4.5, 60]),
  D('ten-living', 'fin-tenement', '', [20.5, 8.4, 10, 18.5, 7.8, 14.5, 65]),
  D('ten-kitchen', 'fin-tenement', '', [24.6, 8.4, 13.6, 27.5, 7.9, 11.2, 65]),
  D('ten-alley', 'fin-tenement', 'outside', [33.5, 1.6, -2, 31.5, 0.8, -12, 60]),
  D('str-pave', 'fin-street', '', [-27, 1.3, 8.2, -23, 0.3, 11.5, 60], quiet),
  D('str-car', 'fin-street', '', [-38, 1.5, 8.6, -34, 0.7, 5.6, 55], quiet),
  D('str-stall', 'fin-street', '', [7.6, 1.6, -33, 4.6, 1.1, -35.5, 60], quiet),
  D('str-market', 'fin-street', '', [7, 1.7, -36, 9, 3, -60, 65], quiet),
  D('str-yard', 'fin-street', '', [30.4, 1.5, -75, 32, 1.3, -78.5, 60], quiet),
  D('city-booth', 'fin-city', '', [15.2, 1.6, 15.8, 17.6, 1.2, 17.6, 55], quiet),
  D('city-front', 'fin-city', '', [-11.5, 1.7, 20, -15, 3.5, 30, 65], quiet),
  D('city-tower', 'fin-city', '', [-4, 30, -4, -20, 36, -20, 60], quiet),
  D('neb-flank', 'sewer', '', [-6.5, 8.5, 8, -1, 3, 0, 55]),
  D('neb-nose', 'sewer', '', [7, 4, 22, 0, 1, 13, 55]),
  D('sen-head', 'sewer', '', [2.6, 15.2, -56.6, 0, 14, -60, 50], sen),
  D('sew-wall', 'sewer', '', [40, 14, -40, 70, 12, -10, 60]),
  D('sew-shaft', 'sewer', '', [30, -12, 50, 0, 10, 0, 70]),
];
