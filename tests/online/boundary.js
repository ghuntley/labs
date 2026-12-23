// Appended to the local game module ONLY in --fixture mode. N advances the
// simulation to its last turn/frame, not the result UI, save or score APIs.
// All starts, real game-over paths and panel interactions remain under test.
if (new URLSearchParams(location.search).get('flow') === 'online') {
  addEventListener('keydown', e => {
    const page = document.body.dataset;
    if (e.key.toLowerCase() !== 'n' || page.stage !== 'setup' || !['play', 'fight'].includes(mode)) return;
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
    }
  });
}
