// Draws a few places through the capture hook and reports what the renderer managed.
import assert from 'node:assert/strict';

export async function probeRender(browser, url, q, places, errors) {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 180 } }), f = await ctx.newPage();
  f.on('pageerror', e => errors.push(e.message));
  f.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  await f.goto(`${url}?trailer=1&q=${q}`);
  await f.waitForFunction(() => window.__TRAILER__, null, { timeout: 120000 });
  for (const [env, mood] of places) {
    const r = await f.evaluate(async ([env, mood]) => {
      const A = window.__TRAILER__; await A.setup({ ch: 0, env, mood, until: 'study', warm: 0.1, cam: { from: [1, 2, 8], at: [0, 1, 0], dof: 0.5 } });
      A.step(1 / 30); A.step(1 / 30);
      const R = A.view.R, gl = R.r.getContext(), px = new Uint8Array(R.w * R.h * 4); gl.readPixels(0, 0, R.w, R.h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let sum = 0; for (let i = 0; i < px.length; i += 4) sum += px[i] + px[i + 1] + px[i + 2];
      let relief = 0; A.view.world.root.traverse(o => { if (o.geometry?.attributes.aEdge) relief++; });
      const bad = R.r.info.programs.filter(p => p.diagnostics && !p.diagnostics.runnable).length, D = A.view.world.dressed;
      return { level: R.level, light: sum / (px.length / 4) / 3, relief, bad, dressed: D.items.length + D.decals.length, post: !!R.post };
    }, [env, mood]);
    assert.equal(r.level, q); assert.equal(r.bad, 0, `${q} ${env}`);
    assert.ok(r.post && r.relief > 0 && r.dressed > 0 && r.light > 8, `${q} ${env} ${JSON.stringify(r)}`);
  }
  await ctx.close();
}
