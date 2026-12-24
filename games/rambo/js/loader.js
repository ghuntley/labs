// Warm on the title, but put the deadline on the player's wait, not on the
// time spent reading the menu. Only the caller may construct/start a game.
export function warmEngine(load = url => import(url)) {
  let pending = load('./engine.js').catch(() => null);
  let retries = 0;
  return async function engine() {
    let timer;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Engine download timed out')), 15000);
    });
    try {
      const ready = await Promise.race([pending, timeout]);
      if (ready) return ready;
      // A failed or still-pending module URL can stay in the page's module map.
      pending = load(`./engine.js?retry=${++retries}`);
      return await Promise.race([pending, timeout]);
    } catch (err) {
      pending = null;
      throw err;
    } finally {
      clearTimeout(timer);
    }
  };
}
