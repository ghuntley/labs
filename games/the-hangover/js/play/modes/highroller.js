export default {
  id: 'highroller', side: true, lines: {}, places: ['casino'], cast: ['alan:gambler', 'phil', 'dealer', 'pitboss'], props: [],
  scenes: [{ id: 'table', title: 'High Roller', place: 'casino', async run(g) {
    const me = g.pack(['alan:gambler', 'phil'], 'seat2', { spots: ['a'], swap: false });
    me.sit('seat2', { seat: 0.6, pose: 'sit_table' }); const d = g.add('dealer', 'dealer', { pose: 'deal' }); g.add('pitboss', 'pit', { pose: 'arms_crossed' }); g.find('phil').stay = true;
    g.music('heist');
    const r = await g.play('blackjack', { stake: 10000, target: 80000, hands: 20, scripted: g.auto, dealer: d, table: [0, 0, 0], text: 'Reach $80,000 in 20 hands' });
    g.points(Math.round(r.cash / 20) + (r.cash >= 80000 ? 2000 + (20 - r.hands) * 100 : 0), 'run');
  } }],
};
