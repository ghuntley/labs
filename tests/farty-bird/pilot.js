// Test fixture, evaluated inside a page opened with ?debug. It asks the
// game's autopilot what to do and answers with ordinary key events.
export function flyFor(w, { gates = Infinity, greed = 0.8, stopAt = Infinity } = {}) {
  const f = w.farty, world = f.world, me = f.me;
  if (world.__pilot) return;
  const key = (type, code = 'Space') => w.dispatchEvent(new w.KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
  const proxy = Object.create(world);
  proxy.press = () => key('keydown');
  proxy.release = () => key('keyup');
  const bot = new f.Bot(proxy, me, { greed, seed: 3 });
  world.__pilot = bot;
  const step = world.step.bind(world);
  world.step = dt => {
    if (me.gates < gates && world.t < stopAt && world.__pilot) bot.update(dt);
    else if (me.held) key('keyup');
    step(dt);
  };
}
