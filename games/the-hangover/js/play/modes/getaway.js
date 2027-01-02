export default {
  id: 'getaway', side: true, lines: {}, places: ['highway'], cast: ['phil', 'stu', 'alan', 'doug:sunburnt'], props: ['classic', 'suv', 'sedan', 'truck', 'pickup', 'cone', 'barrier'],
  scenes: [{ id: 'run', title: 'Desert Dash', place: 'highway', with: { variant: 'dawn' }, async run(g) {
    const car = g.car('car', 'classic', [3.6, 0, -40, Math.PI], { state: 'ruined' });
    g.car('suv', 'suv', [3.6, 0, -10, Math.PI]);
    g.pack(['phil', 'stu', 'alan', 'doug:sunburnt'], 'start'); g.music('race');
    const r = await g.play('drive', { car, text: 'Lose the SUV', distance: 1800, traffic: 0.45, flee: 'suv', maxSpeed: 42, limit: 110, hazards: 5 });
    g.points(Math.max(0, Math.round((100 - r.time) * 50)) + r.near * 60 - r.bumps * 150 + 1000, 'run');
  } }],
};
