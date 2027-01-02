// The living backdrop behind the title screen.
export const attract = {
  lines: '',
  scenes: [{
    id: 'attract', set: 'alley', look: 'night', inside: 'lounge', me: null,
    cast: { dude: ['seat1', 'sit', { hold: 'drink' }], walter: ['seat2', 'sitTalk'], donny: ['lane1', 'idle'] },
    cam: () => { const t = performance.now() / 1000; return { pos: [-3 + Math.sin(t * 0.1) * 1.5, 1.3, 11], at: [1.5, 0.8, -6], fov: 50, dof: 0.3 }; },
    *run(g) { for (;;) yield 100; },
  }],
};
