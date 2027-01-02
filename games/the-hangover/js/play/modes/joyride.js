export default {
  id: 'joyride', side: true, lines: {}, places: ['strip'], cast: ['phil', 'stu', 'alan'], props: ['cruiser', 'sedan', 'taxi', 'limo', 'luxury', 'suv', 'hybrid', 'cone', 'barrier'],
  scenes: [{ id: 'run', title: 'Joyride', place: 'strip', with: { variant: 'night' }, async run(g) {
    const car = g.car('car', 'cruiser', 'start', { lights: true });
    g.pack(['phil', 'stu', 'alan'], 'start'); g.music('chase');
    const r = await g.play('drive', { car, text: 'Race down the Strip', distance: 1400, traffic: 0.8, siren: true, limit: 75, maxSpeed: 38, hazards: 8 });
    g.points(Math.max(0, Math.round((75 - r.time) * 60)) + r.near * 60 - r.bumps * 150, 'run');
    g.points(1000, 'finish');
  } }],
};
