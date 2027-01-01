// Deterministic stepping for ?trailer=1 capture. Nothing advances on its own.
import { SITES, siteById } from './sites.js';
import { makeCourse } from './course.js';
import { DEG, dirDeg, headingDir, norm, add, scale } from './geo.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function director(api) {
  const { S, R, terrain, rig } = api;
  terrain.instant = true;
  S.snapExposure = true; S.cues = []; S.handback = false;
  document.body.dataset.screen = 'play';
  const view = () => R.camera(S.cam);
  const D = {
    api,
    // Advance the simulation without drawing.
    tick(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) { D.before?.(dt); api.step(dt); D.after?.(dt); } },
    async settle(maxMs = 60000) {
      const t0 = performance.now(); let calm = 0;
      while (performance.now() - t0 < maxMs) {
        terrain.update(S.cam.pos, view().frustum, 0);
        if (terrain.settled) { if (++calm > 1) break; } else calm = 0;
        await sleep(terrain.settled ? 0 : 15);
      }
      return terrain.settled;
    },
    async frame(dt = 1 / 60, wait = true) {
      if (dt > 0) D.tick(dt);
      if (wait) await D.settle();
      api.draw(dt || 1 / 60);
      return api.state();
    },
    grab(type = 'image/jpeg', q = 0.95) { return R.canvas.toDataURL(type, q); },
    // Place the free camera.
    async look({ lat, lon, site, range, heading, tilt, sun, clouds = 1, focus }) {
      api.closeResult(); api.leaveRun(); S.handback = false; S.camLock = false;
      const s = site && siteById(site);
      const v = s ? api.siteView(s) : { n: dirDeg(lat, lon), heading: 0 };
      if (lat !== undefined) v.n = dirDeg(lat, lon); if (focus !== undefined) v.focus = focus;
      if (range) v.range = range; if (heading !== undefined) v.heading = heading * DEG; if (tilt !== undefined) v.tilt = tilt * DEG;
      rig.shiftX = rig.shiftY = 0;
      rig.set(v); S.cam = rig.cam;
      S.cloudScale = clouds;
      if (sun) D.sun(v.n, sun[0], sun[1]); else if (s) { S.sunDir = null; api.aimSite(s, true); }
      S.clearN = v.n; S.clearNext = null; S.clear = S.clearT = s ? 1 : 0;
      for (let i = 0; i < 4; i++) { await D.settle(); rig.set({}); S.cam = rig.cam; }
      return api.state();
    },
    // Art-directed sun: azimuth and elevation at n.
    sun(n, az, el) {
      if (typeof n === 'string') n = api.siteN(siteById(n)); else if (n.length === 2) n = dirDeg(n[0], n[1]);
      const d = headingDir(n, az * DEG), e = el * DEG;
      S.sunDir = norm(add(scale(n, Math.sin(e)), scale(d, Math.cos(e))));
    },
    // Start a descent at once, optionally part of the way down (0..1).
    async dive(site, { seed, at = 0, bots = 3, boost = false, clouds = 1 } = {}) {
      api.closeResult(); api.leaveRun(); api.enterPlay();
      S.handback = false; S.camLock = false; S.sunDir = null; S.cloudScale = clouds; S.autoBoost = boost;
      const s = siteById(site) || SITES[0], exp = api.exp;
      const course = exp.enlist(s.i);
      if (seed !== undefined) exp.course = makeCourse(s, seed);
      api.aimSite(s, true); S.clearN = api.siteN(s); S.clearNext = null; S.clear = S.clearT = 1;
      api.setMode('approach'); api.launch();
      exp.bots.length = Math.min(exp.bots.length, bots);
      const run = exp.run; run.count = 0; for (const b of exp.bots) { b.run.count = 0; b.delay = 0; }
      S.blendK = 1; rig.shiftX = rig.shiftY = 0;
      D.tick(1 / 60, 2);
      for (let i = 0; i < 6000 && run.progress < at && run.phase === 'dive'; i++) {
        D.tick(1 / 60);
        if (run.progress > at - 0.06) api.scene.draw({ cam: S.cam, S, exp, live: null, heightAt: api.heightAt, sitePos: api.sitePos, dt: 1 / 60 });
      }
      S.cues.length = 0;
      await D.settle();
      return { ...api.state(), course: course.site.id };
    },
    // Guided flight from the current view to a site.
    fly(site, sec = 8) { api.visit(siteById(site)); if (rig.flight) rig.flight.dur = sec; return api.state(); },
    hud(on) { document.getElementById('hud').style.visibility = on ? '' : 'hidden'; document.getElementById('attrib').style.visibility = on ? '' : 'hidden'; S.hideOverlay = !on; },
    get events() { return S.cues; },
    sites: SITES.map((s) => s.id),
  };
  window.__director = window.__TRAILER__ = D;
  api.draw(0.016);
}
