// Appended to the local game module ONLY in --fixture mode. N advances the
// simulation to its last turn/frame, not the result UI, save or score APIs.
// All starts, real game-over paths and panel interactions remain under test.
if (new URLSearchParams(location.search).get('flow') === 'online') {
  addEventListener('keydown', e => {
    const page = document.body.dataset;
    if (e.key.toLowerCase() !== 'n' || page.stage !== 'setup') return;
    const phase = document.querySelector('#game')?.dataset.screen ?? page.screen ?? page.state;
    if (!['play', 'fight', 'playing', 'flight', 'countdown', 'ride'].includes(phase)) return;
    // First surf a short practice demo with publication enabled. The next
    // click runs the actual 64-second generator, on the same guest profile.
    if (page.game === 'surf' && session.songKey === 'demo:v1:8') {
      session.game.score = 9500;
      session.game.next = session.builder.items.length;
      session.clock = () => 10;
      history.replaceState(null, '', '?flow=online');
      return;
    }
    page.stage = 'cut';
    switch (page.game) {
      case 'bunyip': run.score = 250; run.p.hp = 0; endTurn(); break;
      case 'esky':
        sendWave(); s.lives = 1; s.score = 250;
        for (let i = 0; i < 2; i++) { spawn('fly', 1); s.enemies.at(-1).d = PATH_LEN; }
        break;
      case 'ibis': s.score = 250; s.timeLeft = 0; break;
      case 'roo': P.landed = 12; R.hp = 2; P.round = ROUNDS; P.timer = 0; break;
      case 'thongs':
        run.score = 25000; run.counts.perfect = run.notes.length;
        run.next = run.notes.length; run.t0 = sound.now - run.length - 3; break;
      case 'ute': s.z = -2500; s.fuel = 0; break;
      case 'grind-the-rail':
        ride.transition('grind'); ride.z = rail.length; ride.speed = 20; break;
      case 'skycat':
        if (save.consumables.catnip || combo.supercharge !== 2) page.broken = 'turbo not consumed';
        G.phase = 'freefall'; G.score = 3500; G.pos.y = 9; G.vel.y = -50; break;
      case 'surf':
        session.game.score = 2200; session.game.next = session.builder.items.length;
        session.clock = () => 66; break;
      case 'toward-the-sky':
        if (state.level !== 4 || state.perks.length !== 3 || flight.stats.fuel.id !== 'solid_s' ||
            state.rocket.finPos !== 0.29 || state.fuelQuality.solid_s !== 1.15) page.broken = 'workshop restore';
        Object.assign(flight, { maxAlt: 135.78, fuelLeft: 0, time: 8, y: 0.36, vy: -5 }); break;
      case 'trash-panda':
        world.banked = world.level.goal - 1;
        Object.assign(world.player, world.level.den, { bag: ['pizza'], load: 1 }); break;
    }
  });
}
