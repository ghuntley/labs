// Non-musical vehicle, water and impact effects. Created on the first
// gesture only. A blocked audio context never holds up the simulation.
export function audio() {
  let ctx, master, noise, engine, exhaust, rev, hiss, wash, sub, nextBubble = 0;
  let enabled = true;
  function gain(parent, value) {
    const g = ctx.createGain();
    g.gain.value = value;
    g.connect(parent);
    return g;
  }
  function oscillator(parent, type, frequency) {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.value = frequency; o.connect(parent); o.start();
    return o;
  }
  function filtered(parent, type, frequency) {
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = frequency; f.connect(parent);
    return f;
  }
  function white(parent, duration) {
    const source = ctx.createBufferSource();
    source.buffer = noise; source.loop = !duration; source.connect(parent); source.start();
    if (duration) source.stop(ctx.currentTime + duration);
  }
  function init() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = gain(ctx.destination, 0);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    rev = gain(master, 0);
    const block = filtered(rev, 'lowpass', 940);
    engine = oscillator(block, 'sawtooth', 50);
    exhaust = oscillator(gain(block, .48), 'triangle', 112);
    wash = gain(master, 0); hiss = filtered(wash, 'bandpass', 1800); white(hiss);
    sub = gain(master, 0); white(filtered(sub, 'lowpass', 190));
  }
  function discard() {
    // WebKit can fail halfway through graph construction or after an interruption.
    enabled = false;
    try { ctx?.close?.()?.catch(() => {}); } catch { /* already closed */ }
    ctx = master = noise = engine = exhaust = rev = hiss = wash = sub = null;
  }
  function resume() {
    if (!enabled) return;
    try {
      if (!ctx) init();
      // An early queued click can lack user activation. Retry on the next gesture.
      ctx.resume()?.catch(() => {});
    } catch { discard(); }
  }
  function stop() {
    try { if (master) master.gain.setTargetAtTime(0, ctx.currentTime, .018); }
    catch { discard(); }
  }
  function burst(volume, seconds, frequency, end = 0) {
    const g = gain(master, volume), t = ctx.currentTime;
    g.gain.exponentialRampToValueAtTime(.0001, t + seconds);
    if (end) {
      const o = oscillator(g, 'sine', frequency);
      o.frequency.exponentialRampToValueAtTime(end, t + seconds);
      o.stop(t + seconds);
    } else white(filtered(g, 'bandpass', frequency), seconds);
  }
  function update(s, gas, impact, splash) {
    if (!enabled || !master) return;
    try { mix(s, gas, impact, splash); } catch { discard(); }
  }
  function mix(s, gas, impact, splash) {
    const t = ctx.currentTime, car = s.car, wet = s.phase === 'skim', underwater = s.phase === 'sink' && s.age > .25;
    const on = s.phase === 'pier' || wet || s.phase === 'ramp';
    const ev = car.motor === 'EV';
    const speed = Math.max(0, s.speed) / car.top;
    const rpm = car.hz * (ev ? 1 + speed * 6 : 1 + speed * 1.9 + (speed * 5 % 1) * .74 + (gas ? .5 : 0));
    master.gain.setTargetAtTime(.58, t, .025);
    engine.type = ev ? 'sine' : car.motor.startsWith('V') ? 'sawtooth' : 'triangle';
    engine.frequency.setTargetAtTime(rpm, t, .045);
    exhaust.frequency.setTargetAtTime(rpm * (ev ? 1.52 : 2.04 + Number(car.motor.slice(1)) / 16), t, .025);
    rev.gain.setTargetAtTime(on ? (gas ? .29 : .15) * (ev ? .32 : 1) : 0, t, .048);
    hiss.frequency.setTargetAtTime(underwater ? 150 : 1200 + speed * 3000, t, .08);
    wash.gain.setTargetAtTime(underwater ? 0 : wet ? .27 + s.wet * .45 : s.boosting ? .32 : .05 * speed, t, .04);
    sub.gain.setTargetAtTime(underwater ? 1.2 : 0, t, .075);
    if (underwater && t > nextBubble) {
      burst(.14, .136, 150 + Math.random() * 170, 610);
      nextBubble = t + Math.random() * .105;
    }
    if (splash) burst(.9, .65, 840);
    if (impact) {
      burst(2.4, .8, 472); burst(.91, .42, 126, 28); burst(.61, .46, 7400);
      for (let i = 0; i < 13; i++) burst(.093, .14 + Math.random() * .42, 2700 + Math.random() * 5100, 1900 + Math.random() * 6000);
    }
  }
  return { resume, stop, update, set(value) { enabled = value; if (!enabled) stop(); else resume(); } };
}
