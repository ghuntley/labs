// The plaza simulation. Fixed step, no DOM. Rendering and audio listen to `events`.
import { T, F } from './tuning.js';
import { clamp, rng, TAU, angleDiff } from './util.js';
import { AuthServer, callApi, makePkce, randomString, query } from './oauth.js';
import { SCOPES, WORK_SCOPES, WILD_SCOPES, ERRANDS, OWNERS, VALETS, judge, sibling, RUSH } from './content.js';
import * as A from './arena.js';

export const PHASES = ['idle', 'draft', 'out', 'consent', 'back', 'swap', 'work'];
const redirectOf = slot => `https://${VALETS[slot].host}/callback`;
const short = s => (s && s.length > 14 ? s.slice(0, 12) + '…' : s);

export function makeStats() {
  return { jobs: 0, exact: 0, denied: 0, units: 0, bonks: 0, pkce: 0, states: 0, refreshes: 0, revokes: 0, leaks: 0, assists: 0, expired: 0, perfects: 0, best: 0, vips: 0 };
}

export class World {
  constructor({ seed = 1, cfg = RUSH, manual = false } = {}) {
    this.seed = seed;
    this.rand = rng(seed);
    this.cfg = cfg;
    this.t = 0;
    this.left = cfg.time || 0;
    this.over = false;
    this.valets = [];
    this.jobs = [];
    this.foes = [];
    this.units = [];
    this.events = [];
    this.serial = 0;
    this.manual = manual; // a director outside spawns jobs and foes
    this.spawnT = 0;
    this.foeT = 4;
    this.served = 0;
    this.fest = 0;
    this.auth = new AuthServer({ rand: rng(seed ^ 0x5bd1e995), codeTtl: cfg.codeTtl, accessTtl: cfg.tokenTtl, refreshTtl: 900, issueRefresh: cfg.refresh });
    VALETS.forEach((v, i) => this.auth.register(v.host, [redirectOf(i)]));
    this.script = cfg.script ? [...cfg.script] : null;
    this.features = { pkce: cfg.pkce && !cfg.pkceLesson, state: cfg.state && !cfg.stateLesson, foes: { ...cfg.foes } };
    this.sweepT = 30;
  }

  emit(type, v, o = {}) { const e = { type, v, x: v?.x ?? 0, y: v?.y ?? 0, t: this.t, ...o }; this.events.push(e); return e; }
  wire(v, dir, line, kind = 'info') { if (v && !v.bot && !v.remote) this.emit('wire', v, { dir, line, kind }); }

  // ---------- cast ----------
  addValet({ slot = this.valets.length, name = 'You', bot = false, remote = false, id, look = 0 } = {}) {
    const s = A.SPAWNS[slot % 4];
    const v = {
      id: id ?? `v${slot}`, slot, name, bot, remote, look, app: VALETS[slot], door: A.DOORS[slot % 4],
      clientId: VALETS[slot].host, redirect: redirectOf(slot),
      x: s.x, y: s.y, vx: 0, vy: 0, fx: 1, fy: 0, ix: 0, iy: 0,
      dashT: 0, dashCd: 0, dashBuf: 0, dashEnd: -9, dx: 1, dy: 0, boostT: 0, stunT: 0, mercyT: 0,
      phase: 'idle', pt: 0, job: null, offer: [], asked: [], verdict: null,
      pkce: null, state: '', code: null, codeExp: 0, launchT: -9,
      access: null, accessExp: 0, accessTtl: 1, refresh: null, gen: 0, granted: [], grant: 0,
      refreshT: 0, refreshCd: 0, stolen: null, revokeT: 0, nagT: 0, warned: false,
      need: 0, got: 0, jobT: 0, extra: 0, bribe: 0, clean: true,
      score: 0, combo: 0, stats: makeStats(), ox: s.x, oy: s.y,
    };
    this.valets.push(v);
    return v;
  }
  removeValet(v) {
    this.clearJob(v, false);
    this.foes = this.foes.filter(f => f.target !== v);
    this.jobs = this.jobs.filter(j => j.owner !== v || j.vip);
    for (const j of this.jobs) if (j.by === v) j.by = null;
    this.valets = this.valets.filter(o => o !== v);
  }

  // ---------- jobs ----------
  pickErrand(tier) {
    if (this.script?.length) return this.script.shift();
    tier ??= this.rand.pick(this.cfg.tiers);
    const open = new Set(this.jobs.map(j => j.e));
    for (const v of this.valets) if (v.job) open.add(v.job.e);
    const pool = ERRANDS.map((e, i) => i).filter(i => ERRANDS[i].scopes.length === tier && !open.has(i));
    return pool.length ? this.rand.pick(pool) : this.rand.int(0, 16);
  }
  addJob({ e, mood, spot, vip = false, owner = null, who, id, bribe, ...more } = {}) {
    e ??= this.pickErrand(vip ? 2 : undefined);
    if (spot === undefined) {
      const waiting = this.jobs.filter(j => !j.vip);
      let free = A.SPOTS.map((_, i) => i).filter(i => !waiting.some(j => j.spot === i));
      if (!free.length) return null;
      // Keep each valet's own customers apart so nobody is grabbed by accident.
      const gap = i => Math.min(400, ...waiting.filter(j => j.owner === owner).map(j => Math.hypot(j.x - A.SPOTS[i].x, j.y - A.SPOTS[i].y)));
      const crowd = i => this.valets.some(v => !v.remote && Math.hypot(v.x - A.SPOTS[i].x, v.y - A.SPOTS[i].y) < 110) ? 300 : 0;
      free = free.map(i => [i, gap(i) - crowd(i) - i * 12 + this.rand() * 60]).sort((a, b) => b[1] - a[1]);
      spot = free[0][0];
    }
    const at = vip ? A.VIP_SPOTS[spot % A.VIP_SPOTS.length] : A.SPOTS[spot];
    const job = {
      id: id ?? ++this.serial, e, errand: ERRANDS[e], spot, vip, owner, by: null, x: at.x, y: at.y, born: this.t,
      mood: mood ?? (this.cfg.draft ? this.rand.int(0, 2) : 0),
      who: who ?? this.rand.int(0, OWNERS.length - 1),
      bribe: bribe ?? (!vip && this.cfg.draft && this.cfg.id !== 'scopes' && this.rand() < 0.3),
      cool: 0, ...more,
    };
    this.jobs.push(job);
    return job;
  }

  // The needed scopes plus near misses. Sometimes the growth team dangles a
  // bribe for one scope the errand doesn't need.
  makeOffer(job) {
    const need = job.errand.scopes;
    const opts = need.map(scope => ({ scope, on: false, need: true }));
    const n = Math.max(3, Math.min(4, need.length + 2));
    const fams = need.map(s => SCOPES[s].fam);
    const sibs = this.rand.shuffle(need.map(sibling).filter(s => !need.includes(s)));
    const others = this.rand.shuffle(WORK_SCOPES.filter(s => !fams.includes(SCOPES[s].fam)));
    const extras = [];
    if (job.bribe) extras.push({ scope: this.rand() < 0.25 ? this.rand.pick(WILD_SCOPES) : others.find(s => SCOPES[s].weight <= 2) ?? others[0], bribe: true });
    const wild = { scope: this.rand.pick(WILD_SCOPES) };
    const pool = [...sibs.slice(0, 1).map(scope => ({ scope })), ...(this.rand() < 0.65 ? [wild] : []), ...others.map(scope => ({ scope }))];
    if (job.extras) pool.unshift(...job.extras.map(scope => ({ scope })));
    for (const e of pool) {
      if (opts.length + extras.length >= n) break;
      if (extras.some(x => x.scope === e.scope || (SCOPES[x.scope].wild && SCOPES[e.scope].wild))) continue;
      extras.push(e);
    }
    return this.rand.shuffle([...opts, ...extras.map(e => ({ ...e, on: false, need: false }))]);
  }

  canTake(v, job) { return !job.by && job.cool <= this.t && (!job.owner || job.owner === v) && !job.pending; }

  take(v, job) {
    job.by = v;
    this.jobs = this.jobs.filter(j => j !== job);
    Object.assign(v, { follow: null, links: 0, chain: 0, job, jobT: 0, got: 0, need: 0, extra: 0, bribe: 0, clean: true, tries: 0 });
    v.ox = job.x; v.oy = job.y;
    this.emit('take', v, { job });
    if (!this.cfg.draft) {
      v.offer = job.errand.scopes.map(scope => ({ scope, on: true, need: true }));
      this.launch(v);
    } else {
      v.offer = this.makeOffer(job);
      this.setPhase(v, 'draft');
      v.redraft = false;
    }
  }
  drop(v) { // put an errand back before sending anything
    if (v.phase !== 'draft' || !v.job) return false;
    const job = v.job;
    if (v.redraft) return false;
    job.by = null; job.cool = this.t + 1.5;
    if (!job.vip) this.jobs.push(job); else this.emit('unclaim', v, { job });
    v.job = null; v.offer = [];
    this.setPhase(v, 'idle');
    this.emit('drop', v, { job });
    return true;
  }
  toggle(v, i) {
    const o = v.offer[i];
    if (v.phase !== 'draft' || !o) return false;
    o.on = !o.on;
    this.emit('toggle', v, { i, on: o.on, scope: o.scope });
    return true;
  }
  get guided() { return this.served < (this.cfg.hints || 0); }
  hinted(v) { return !!(this.assist || v.redraft || this.served < (this.cfg.hints || 0) * 2); }

  launch(v) {
    if (!v.job || (v.phase !== 'draft' && v.phase !== 'idle')) return false;
    const asked = v.offer.filter(o => o.on).map(o => o.scope);
    if (!asked.length) { this.emit('refuse', v, { why: 'empty' }); return false; }
    const verdict = judge(v.job.errand, asked, v.job.mood);
    if (this.guided && !v.bot && !verdict.exact) { this.emit('refuse', v, { why: verdict.extra.length ? 'extra' : 'missing', verdict }); return false; }
    v.asked = asked; v.verdict = verdict;
    v.state = this.features.state ? randomString(this.rand, 8) : '';
    v.pkce = this.features.pkce ? makePkce(this.rand) : null;
    v.req = {
      response_type: 'code', client_id: v.clientId, redirect_uri: v.redirect, scope: asked.join(' '),
      ...(v.state ? { state: v.state } : {}),
      ...(v.pkce ? { code_challenge: v.pkce.challenge, code_challenge_method: 'S256' } : {}),
    };
    this.wire(v, 'front', `GET /authorize?${query({ ...v.req, code_challenge: short(v.req.code_challenge) })}`);
    this.setPhase(v, 'out');
    this.emit('launch', v, { pkce: !!v.pkce, asked });
    return true;
  }

  setPhase(v, p) { v.phase = p; v.pt = 0; }

  // ---------- per-step ----------
  press(v, act, arg) {
    if (this.over) return false;
    switch (act) {
      case 'dash':
        if (v.phase === 'draft') return this.launch(v);
        if (v.phase === 'consent') { if (v.launchT < 0) v.launchT = this.t; return true; } // first press counts
        return this.tryDash(v);
      case 'act': return this.act(v);
      case 'toggle': return this.toggle(v, arg);
      case 'launch': return v.phase === 'draft' && this.launch(v);
      case 'drop': return this.drop(v);
    }
    return false;
  }

  tryDash(v) {
    if (v.phase === 'swap' || v.stunT > 0) { if (F.dashBuffer && v.phase !== 'swap') v.dashBuf = T.dashBufferSec; return false; }
    if (v.dashCd > 0 || v.dashT > 0) {
      if (F.dashBuffer) v.dashBuf = T.dashBufferSec;
      if (v.dashCd > T.dashBufferSec) this.emit('refuse', v, { why: 'dash' });
      return false;
    }
    let dx = v.ix, dy = v.iy, m = Math.hypot(dx, dy);
    if (m < 0.2) { dx = v.fx; dy = v.fy; m = Math.hypot(dx, dy) || 1; }
    dx /= m; dy /= m;
    if (F.bonkMagnet) {
      let best = null, bd = T.bonkMagnetR;
      for (const f of this.targets()) {
        if (f.target && f.target !== v && !this.helps(f)) continue;
        const d = Math.hypot(f.x - v.x, f.y - v.y);
        if (d < bd && d > 1 && Math.abs(angleDiff(Math.atan2(dy, dx), Math.atan2(f.y - v.y, f.x - v.x))) < (T.bonkMagnetDeg * Math.PI) / 180) { bd = d; best = f; }
      }
      if (best) { dx = (best.x - v.x) / bd; dy = (best.y - v.y) / bd; }
    }
    Object.assign(v, { dx, dy, fx: dx, fy: dy, dashT: T.dashSec, dashCd: T.dashCooldownSec + T.dashSec, dashBuf: 0, dashAt: this.t });
    this.emit('dash', v, { dx, dy });
    return true;
  }
  dashing(v) { return v.dashT > 0 || this.t - v.dashEnd < T.dashGraceSec; }
  targets() { return this.foes.filter(f => !f.scripted && f.mode !== 'ko' && f.mode !== 'gone' && f.mode !== 'leave'); }

  // What the context button does right now.
  actFor(v) {
    if (v.phase !== 'work') return null;
    if (v.stolen) return v.revokeT > 0 ? null : 'revoke';
    if (v.refresh) return 'refresh';
    return null;
  }
  act(v) {
    const a = this.actFor(v);
    if (a === 'revoke') {
      v.revokeT = T.revokeSec;
      this.wire(v, 'back', `POST /revoke token=${short(v.access)}&token_type_hint=access_token`, 'warn');
      this.emit('revoking', v);
      return true;
    }
    if (a === 'refresh') {
      if (v.refreshT > 0 || v.refreshCd > 0) { this.emit('refuse', v, { why: 'wait' }); return false; }
      if (v.accessExp - this.t > v.accessTtl * 0.8) { this.emit('refuse', v, { why: 'fresh' }); return false; }
      this.startRefresh(v);
      return true;
    }
    this.emit('refuse', v, { why: 'nothing' });
    return false;
  }
  startRefresh(v) {
    v.refreshT = T.refreshSec;
    this.wire(v, 'back', `POST /token grant_type=refresh_token&refresh_token=${short(v.refresh)}`);
    this.emit('refreshing', v);
  }

  step(dt = T.stepSec) {
    if (this.over) return;
    this.t += dt;
    this.auth.now = this.t;
    if (this.cfg.time) {
      this.left -= dt;
      if (this.left <= 0) { this.left = 0; this.finish(false); return; }
    }
    if ((this.sweepT -= dt) < 0) { this.sweepT = 30; this.auth.sweep(); }
    if (!this.manual) this.direct(dt);
    for (const v of this.valets) if (!v.remote) this.stepValet(v, dt);
    this.stepFoes(dt);
    this.after?.(dt);
  }

  finish(won) {
    if (this.over) return;
    this.over = true; this.won = won;
    for (const v of this.valets) { v.ix = v.iy = 0; v.dashBuf = 0; }
    this.emit('over', this.valets[0], { won });
  }

  // Campaign pacing.
  direct(dt) {
    const cfg = this.cfg, me = this.valets[0];
    if (!me) return;
    const want = cfg.time ? 3 : 1;
    const open = this.jobs.length + (me.job ? 1 : 0);
    const remaining = cfg.goal ? cfg.goal - me.stats.jobs + (cfg.time ? 2 : 0) : 99;
    if (open < Math.min(want, remaining)) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) { const j = this.addJob(this.nextJob?.() ?? {}); if (j) this.emit('arrive', null, { job: j, x: j.x, y: j.y }); this.spawnT = open ? 0.5 : T.respawnJobSec * 0.5; }
    }
    this.directFoes(dt);
  }

  directFoes(dt) {
    this.foeT -= dt;
    if (this.foeT > 0) return;
    this.foeT = 0.5;
    for (const v of this.valets) {
      if (v.remote) continue;
      const mine = this.foes.filter(f => f.target === v && f.mode !== 'ko');
      for (const [kind, max] of Object.entries(this.features.foes)) {
        const cap = typeof max === 'function' ? max(v) : max;
        if (mine.filter(f => f.kind === kind).length >= cap) continue;
        if ((v.foeCool?.[kind] ?? 0) > this.t) continue;
        const want = kind === 'bandit' ? (v.phase === 'work' || v.phase === 'swap') && !v.stolen
          : kind === 'snoop' ? v.phase === 'out' || v.phase === 'consent' || (v.phase === 'back' && v.pt < 0.5)
          : v.phase === 'back' && v.pt < 1.5;
        if (!want) continue;
        this.addFoe(kind, v);
        (v.foeCool ??= {})[kind] = this.t + (kind === 'bandit' ? T.foeSpawnGapSec : 1.2);
        break;
      }
    }
  }

  speedOf(v) {
    let s = T.runSpeed;
    if (v.phase === 'out') s *= T.escortSpeedMul;
    if (v.phase === 'work') s *= 1 - T.heavyPerExtra * Math.min(3, v.extra);
    if (v.refreshT > 0) s *= T.refreshSlowMul;
    if (v.boostT > 0) s *= T.boostMul;
    if (v.slow) s *= v.slow;
    return s;
  }

  move(v, dt) {
    v.dashCd = Math.max(0, v.dashCd - dt);
    v.boostT = Math.max(0, v.boostT - dt);
    v.mercyT = Math.max(0, v.mercyT - dt);
    if (v.dashBuf > 0) {
      v.dashBuf -= dt;
      if (v.dashCd <= 0 && v.dashT <= 0 && v.stunT <= 0) this.tryDash(v);
    }
    const locked = v.phase === 'draft' || v.phase === 'consent' || v.phase === 'swap';
    if (v.stunT > 0) {
      v.stunT -= dt;
      const k = Math.exp(-8 * dt); v.vx *= k; v.vy *= k;
    } else if (v.dashT > 0) {
      v.dashT -= dt;
      v.vx = v.dx * T.dashSpeed; v.vy = v.dy * T.dashSpeed;
      if (v.dashT <= 0) { v.dashT = 0; v.dashEnd = this.t; const s = this.speedOf(v) * T.dashExitMul; v.vx = v.dx * s; v.vy = v.dy * s; }
    } else {
      let ix = locked ? 0 : v.ix, iy = locked ? 0 : v.iy;
      const m = Math.hypot(ix, iy);
      if (m > 1) { ix /= m; iy /= m; }
      const sp = this.speedOf(v), tx = ix * sp, ty = iy * sp;
      const cur = Math.hypot(v.vx, v.vy);
      let rate;
      if (m < 0.05) rate = T.runSpeed / T.brakeSec;
      else {
        rate = T.runSpeed / T.accelSec;
        if (v.vx * tx + v.vy * ty < 0) rate *= T.turnBoost;
        const fm = Math.hypot(ix, iy); v.fx = ix / fm; v.fy = iy / fm;
      }
      if (cur > sp * 1.05 && m >= 0.05 && v.vx * tx + v.vy * ty > 0) {
        // Earned speed bleeds off slowly while steering stays live.
        const ns = Math.max(sp, cur - (T.runSpeed * dt) / T.overspeedDecaySec * 1.5);
        const k = Math.min(1, dt * 10);
        let nx = v.vx / cur + (ix - v.vx / cur) * k, ny = v.vy / cur + (iy - v.vy / cur) * k;
        const nm = Math.hypot(nx, ny) || 1;
        v.vx = (nx / nm) * ns; v.vy = (ny / nm) * ns;
      } else {
        if (m < 0.05 && cur > sp * 1.05) rate *= 0.45;
        const ex = tx - v.vx, ey = ty - v.vy, el = Math.hypot(ex, ey), st = rate * dt;
        if (el <= st) { v.vx = tx; v.vy = ty; } else { v.vx += (ex / el) * st; v.vy += (ey / el) * st; }
      }
    }
    if (v.phase === 'swap') return;
    v.x += v.vx * dt; v.y += v.vy * dt;
    A.collide(v, T.bodyR);
  }

  stepValet(v, dt) {
    v.pt += dt;
    if (v.job) v.jobT += dt;
    v.nagT -= dt;
    this.move(v, dt);
    switch (v.phase) {
      case 'idle': {
        let best = null, bd = T.ownerR;
        for (const j of this.jobs) {
          if (!this.canTake(v, j)) continue;
          const d = Math.hypot(j.x - v.x, j.y - v.y);
          if (d < bd) { bd = d; best = j; }
        }
        if (best) {
          if (best.vip && this.claim) { if (!v.claiming) { v.claiming = best; best.pending = v; this.claim(v, best); } }
          else if (!v.claiming) this.take(v, best);
        }
        break;
      }
      case 'out':
        if (Math.hypot(A.GATE.x - v.x, A.GATE.y - v.y) < T.gateR) {
          this.setPhase(v, 'consent');
          v.vx = v.vy = 0; v.dashT = 0; v.dashBuf = 0; v.launchT = -9;
          v.consentLen = (this.cfg.slowConsent ?? 1) * (T.signInSec + T.consentSec);
          this.emit('gate', v);
        }
        break;
      case 'consent': {
        const k = Math.min(1, dt * 12);
        const wi = this.valets.length > 1 ? v.slot : 0;
        v.x += (A.GATE.x - 70 - (wi % 2) * 56 - v.x) * k; v.y += (A.GATE.y + 50 + (wi >> 1) * 52 + (wi % 2) * 14 - v.y) * k;
        const sign = T.signInSec * (this.cfg.slowConsent ?? 1);
        if (!v.signed && v.pt >= sign) { v.signed = true; this.emit('consent', v, { verdict: v.verdict }); }
        if (v.pt >= v.consentLen) { v.signed = false; this.decide(v); }
        break;
      }
      case 'back':
        if (this.t >= v.codeExp) { this.failCode(v, 'expired'); break; }
        if (Math.hypot(v.door.x - v.x, v.door.y - v.y) < T.doorR) this.callback(v);
        break;
      case 'swap': {
        const u = v.pt / (v.swapLen ?? T.exchangeSec);
        if (!v.swapped && u >= 0.5) { v.swapped = true; this.exchange(v); if (v.phase !== 'swap') break; }
        if (u >= 1) this.arriveHome(v);
        break;
      }
      case 'work': this.stepWork(v, dt); break;
    }
    // Escorting owner trails the valet.
    if (v.phase === 'out' || v.phase === 'draft') {
      const tx = v.x - v.fx * 44 - v.fy * 16, ty = v.y - v.fy * 44 + 10;
      const k = Math.min(1, dt * 9);
      v.ox += (tx - v.ox) * k; v.oy += (ty - v.oy) * k;
    }
  }

  decide(v) {
    const { job, verdict } = v;
    if (verdict.allow && verdict.missing.length) {
      // The owner spots the gap and hands the request back.
      v.clean = false; v.combo = 0;
      this.emit('missing', v, { missing: verdict.missing });
      v.redraft = true;
      v.x = A.GATE.x - 90; v.y = A.GATE.y + 70; v.ox = v.x + 40; v.oy = v.y;
      this.setPhase(v, 'draft');
      return;
    }
    const res = this.auth.authorize(v.req, OWNERS[job.who], verdict.allow ? v.asked : null);
    this.wire(v, 'front', `302 ${res.redirect}?${query({ ...res.params, error_description: undefined })}`, res.params.code ? 'good' : 'bad');
    if (!res.params.code) {
      v.stats.denied++; v.combo = 0;
      this.award(v, -T.penaltyDeny, 'denied');
      this.emit('denied', v, { job, extra: verdict.extra });
      this.clearJob(v, true);
      v.x = A.EXIT.x; v.y = A.EXIT.y; v.vx = -300; v.vy = 60;
      return;
    }
    v.code = res.params.code; v.gotState = res.params.state ?? '';
    v.codeExp = this.t + this.cfg.codeTtl; v.codeTtl = this.cfg.codeTtl;
    this.setPhase(v, 'back');
    v.x = A.EXIT.x; v.y = A.EXIT.y; v.fx = -1; v.fy = 0.1;
    v.vx = -620; v.vy = 40;
    const perfect = F.launchBoost && this.t - v.launchT <= T.launchWindowSec;
    if (perfect) { v.boostT = T.launchBoostSec; v.vx = -900; this.award(v, T.ptsLaunch, 'launch'); }
    this.emit('code', v, { perfect, sealed: !!v.pkce });
    this.foeT = Math.min(this.foeT, 0.05);
  }

  failCode(v, why) {
    if (why === 'expired') { v.stats.expired++; this.wire(v, 'back', '400 invalid_grant (code expired)', 'bad'); }
    this.emit('codefail', v, { why });
    this.retry(v);
  }

  // Start this errand's authorization again, keeping the chosen scopes.
  retry(v) {
    this.wipeGrant(v);
    v.combo = 0; v.clean = false; v.tries++;
    for (const o of v.offer) o.on = v.asked.includes(o.scope);
    v.phase = 'idle';
    v.ox = v.x - 30; v.oy = v.y + 10;
    if (v.tries > 2) { this.emit('gaveup', v, { job: v.job }); this.clearJob(v, true); return; }
    this.launch(v);
  }

  // A forged code reaches the callback (authorization code injection / CSRF).
  inject(v, f) {
    if (this.features.state && v.state && f.forged.state !== v.state) {
      v.stats.states++;
      this.wire(v, 'front', `GET /callback?code=${short(f.forged.code)}&state=${f.forged.state} ≠ ${v.state} → rejected`, 'good');
      this.award(v, T.ptsState, 'state', v.door.x, v.door.y);
      this.mode(f, 'ko'); f.vx = 300; f.vy = 300;
      this.emit('statecheck', v, { ok: true, f, x: v.door.x, y: v.door.y });
      return;
    }
    this.wire(v, 'front', `GET /callback?code=${short(f.forged.code)} (state not checked)`, 'bad');
    this.mode(f, 'leave');
    v.stats.leaks++;
    this.emit('statecheck', v, { ok: false, f, x: v.door.x, y: v.door.y });
    this.retry(v);
  }

  callback(v) {
    // In a lesson the thief always gets there first.
    for (const f of this.foes) if (f.scripted && f.target === v && f.kind === 'snoop' && !v.pkce && f.mode !== 'ko') { f.loot = { code: v.code, sealed: false }; this.snoopRedeem(f, v); return; }
    for (const f of this.foes) if (f.target === v && f.kind === 'forger' && ['enter', 'lurk', 'wind', 'throw'].includes(f.mode)) {
      f.forged ??= { state: randomString(this.rand, 8), code: this.auth.id('code') };
      this.mode(f, 'leave'); this.inject(v, f);
      if (v.phase !== 'back') return;
    }
    if (v.state && v.gotState !== v.state) { this.retry(v); return; }
    if (v.state) this.wire(v, 'front', `GET /callback?code=${v.code}&state=${v.gotState} ✓`);
    this.setPhase(v, 'swap');
    const rec = this.auth.codes.get(v.code); if (rec) rec.exp = Math.max(rec.exp, this.t + 10); // home in time is in time
    v.swapLen = T.exchangeSec * (this.cfg.slowSwap ?? 1); v.swapped = false; v.vx = v.vy = 0; v.dashT = 0; v.dashBuf = 0; v.x = v.door.x; v.y = v.door.y + 6;
    this.wire(v, 'back', `POST /token ${query({ grant_type: 'authorization_code', code: v.code, code_verifier: v.pkce ? short(v.pkce.verifier) : undefined })}`);
    this.emit('callback', v, { pkce: !!v.pkce });
  }

  exchange(v) {
    const r = this.auth.token({ grant_type: 'authorization_code', code: v.code, redirect_uri: v.redirect, client_id: v.clientId, ...(v.pkce ? { code_verifier: v.pkce.verifier } : {}) });
    if (r.error) {
      this.wire(v, 'back', `400 ${r.error}: ${r.error_description}`, 'bad');
      v.y = v.door.y + 40;
      this.failCode(v, r.error_description.includes('used') ? 'used' : 'expired');
      return;
    }
    this.accept(v, r);
    v.code = null;
    this.emit('issued', v, { x: A.HATCH.x, y: A.HATCH.y, refresh: !!r.refresh_token });
  }
  accept(v, r) {
    v.access = r.access_token; v.accessTtl = r.expires_in; v.accessExp = this.t + r.expires_in;
    v.refresh = r.refresh_token ?? null; v.granted = r.scope.split(' ');
    v.grant = this.auth.grantOf(r.access_token); v.gen = this.auth.grants.get(v.grant).gen; v.warned = false;
    this.wire(v, 'back', `200 {access_token:${short(r.access_token)}, expires_in:${r.expires_in}${r.refresh_token ? `, refresh_token:${short(r.refresh_token)}` : ''}}`, 'good');
  }
  arriveHome(v) {
    this.setPhase(v, 'work');
    // The ride home is on the house.
    const a = this.auth.access.get(v.access);
    a.exp = v.accessExp = this.t + v.accessTtl;
    v.x = v.door.x; v.y = v.door.y + 30; v.vx = 0; v.vy = 500; v.fx = 0; v.fy = 1;
    v.extra = v.verdict.extra.length;
    v.bribe = v.offer.some(o => o.bribe && o.on) ? 1 : 0;
    v.refreshCd = 0; v.mercyT = 1;
    const ch = this.cfg.chain ?? 0;
    v.chain = v.job.chain ?? (Math.floor(ch) + (this.rand() < ch % 1 ? 1 : 0));
    v.links = 0; v.follow = null;
    this.spawnUnits(v);
    this.emit('granted', v);
  }

  spawnUnits(v, scopes = v.job.errand.scopes, scale = 1) {
    this.units = this.units.filter(u => u.v !== v);
    const per = Math.max(2, Math.round((this.cfg.units - (scopes.length > 2 ? 1 : 0) - (scopes.length > 1 ? 1 : 0) + (v.job.vip ? 1 : 0)) * scale));
    v.need = per * scopes.length; v.got = 0;
    v.queue = {};
    for (const scope of scopes) { v.queue[scope] = per; this.wave(v, scope); }
  }
  // Each vault answers one page at a time.
  wave(v, scope) {
    const S = SCOPES[scope], c = A.VAULTS[S.fam];
    const n = Math.min(v.queue[scope], T.waveSize);
    v.queue[scope] -= n;
    v.side = (v.side ?? this.rand() * TAU) + 2.2 + this.rand();
    let placed = 0;
    for (let i = 0; i < 40 && placed < n; i++) {
      const ring = (S.write ? T.unitRingR - 10 : T.unitRingR + 30 + ((placed + i) % 2) * 60) + (i > 20 ? 40 : 0);
      const ang = v.side + placed * (S.write ? 0.95 : 1.15) + i * 0.37 * (i >= n ? 1 : 0);
      const p = { x: c.x + Math.cos(ang) * ring * 1.2, y: c.y + Math.sin(ang) * ring * 0.8 };
      if (p.y < A.DIV_Y + 44 || p.x < 450 || A.blocked(p.x, p.y, 28)) continue;
      if (i < 30 && A.VAULTS.some(o => p.y < o.y - 10 && p.y > o.y - 150 && Math.abs(p.x - o.x) < 62)) continue; // hidden behind a roof
      if (this.units.some(u => u.v === v && !u.done && Math.hypot(u.x - p.x, u.y - p.y) < 80)) continue;
      this.units.push({ v, scope, fam: S.fam, write: S.write, x: p.x, y: p.y, hx: p.x, hy: p.y, i: placed++, born: this.t, id: ++this.serial });
    }
    for (; placed < n; placed++) {
      const p = { x: c.x - 80 + placed * 70, y: c.y > 760 ? c.y - 100 : c.y + 100 };
      this.units.push({ v, scope, fam: S.fam, write: S.write, x: p.x, y: p.y, hx: p.x, hy: p.y, i: placed, born: this.t, id: ++this.serial });
    }
  }

  tokenLeft(v) { return v.access ? Math.max(0, v.accessExp - this.t) : 0; }

  stepWork(v, dt) {
    v.refreshCd = Math.max(0, v.refreshCd - dt);
    if (v.revokeT > 0) {
      v.revokeT -= dt;
      if (v.revokeT <= 0) { v.revokeT = 0; this.revoke(v, false); }
    }
    if (v.refreshT > 0) {
      v.refreshT -= dt;
      if (v.refreshT <= 0) {
        v.refreshT = 0;
        const old = v.access;
        const r = this.auth.token({ grant_type: 'refresh_token', refresh_token: v.refresh, client_id: v.clientId });
        if (r.error) { this.wire(v, 'back', `400 ${r.error}`, 'bad'); this.emit('codefail', v, { why: 'revoked' }); this.retry(v); return; }
        if (v.stolen) { this.releaseThief(v); }
        this.auth.revoke(old);
        this.accept(v, r);
        v.refreshCd = T.refreshCooldownSec; v.stats.refreshes++;
        this.emit('refreshed', v, { gen: v.gen });
      }
    }
    const left = this.tokenLeft(v);
    if (v.refresh && !v.stolen) {
      if (!v.warned && left < Math.min(T.warnExpirySec, v.accessTtl * 0.4)) { v.warned = true; this.emit('expiring', v); }
      if (left <= 0 && !v.lapsed) { v.lapsed = true; this.emit('lapsed', v); }
      if (left > 0) v.lapsed = false;
      if (v.autoRefresh && left <= 0 && !v.refreshT) this.startRefresh(v);
    }
    if (!v.refresh && left <= 0 && !v.stolen) { this.failCode(v, 'expired'); return; }

    for (const u of this.units) {
      if (u.v !== v || u.done) continue;
      const d = Math.hypot(u.x - v.x, u.y - v.y);
      if (d > T.unitMagnetR + 20) { u.x += (u.hx - u.x) * Math.min(1, dt * 5); u.y += (u.hy - u.y) * Math.min(1, dt * 5); continue; }
      const res = v.stolen ? { status: 401, error: 'invalid_token' } : callApi(this.auth, v.access, u.scope);
      if (res.status !== 200) {
        if (d < T.unitR + 10 && v.nagT <= 0) {
          v.nagT = 1.6;
          this.wire(v, 'api', `401 WWW-Authenticate: Bearer error="invalid_token"`, 'bad');
          this.emit('apierr', v, { status: 401, error: 'invalid_token', x: u.x, y: u.y, fam: u.fam });
        }
        continue;
      }
      if (F.unitMagnet && !u.write && d < T.unitMagnetR) { const k = Math.min(1, dt * 14); u.x += (v.x - u.x) * k; u.y += (v.y - u.y) * k; }
      if (d < T.unitR) {
        u.done = true; v.got++; v.stats.units++;
        this.wire(v, 'api', `${u.write ? 'POST' : 'GET'} /${u.scope.split(':')[0]} → ${u.write ? '201' : '200'}`, 'good');
        this.award(v, T.ptsUnit, 'unit', u.x, u.y, true);
        this.emit('unit', v, { x: u.x, y: u.y, fam: u.fam, write: u.write, n: v.got, scope: u.scope });
        if (v.queue[u.scope] > 0 && !this.units.some(o => o.v === v && !o.done && o.scope === u.scope)) {
          this.wave(v, u.scope);
          this.emit('page', v, { fam: u.fam, x: A.VAULTS[u.fam].x, y: A.VAULTS[u.fam].y });
          break;
        }
      }
    }
    // Brushing a vault your token doesn't cover.
    if (v.nagT <= 0 && !v.stolen && left > 0) {
      for (let i = 0; i < 4; i++) {
        const c = A.VAULTS[i];
        if (Math.hypot(c.x - v.x, c.y - v.y) < A.VAULT_R + T.bodyR + 8 && !v.granted.some(s => SCOPES[s].fam === i)) {
          const r = callApi(this.auth, v.access, WORK_SCOPES[i * 2]);
          v.nagT = 4;
          this.wire(v, 'api', `403 WWW-Authenticate: Bearer error="${r.error}"`, 'warn');
          this.emit('apierr', v, { status: 403, error: r.error, x: c.x, y: c.y, fam: i });
        }
      }
    }
    if (v.got >= v.need) {
      if (v.chain > 0) {
        // Same owner, same grant, another errand: no second consent needed.
        v.chain--; v.links++;
        const pool = ERRANDS.filter(e => e !== v.job.errand && e.scopes.every(s => v.granted.includes(s)));
        const next = pool.length ? this.rand.pick(pool) : v.job.errand;
        const bonus = this.award(v, T.ptsChain, 'chain');
        this.spawnUnits(v, next.scopes, 0.75);
        v.follow = next;
        this.emit('chain', v, { errand: next, bonus });
        return;
      }
      this.complete(v);
    }
  }

  mult(v) { return 1 + T.comboStep * Math.min(T.comboMax, v.combo); }
  award(v, n, why, x = v.x, y = v.y, quiet = false) {
    if (n > 0 && this.fest > 0) n = Math.round(n * T.festMul);
    v.score = Math.max(0, Math.round(v.score + n));
    if (!quiet) this.emit('pts', v, { n, why, x, y });
    return n;
  }

  complete(v) {
    const job = v.job, n = job.errand.scopes.length;
    const exact = v.verdict.exact;
    const par = T.speedParSec + (n - 1) * 4 + v.links * 5;
    const speed = this.cfg.time || this.cfg.rush ? Math.round(T.ptsSpeedMax * clamp(1 - (v.jobT - par) / (T.speedWorstSec - T.speedParSec), 0, 1) / 10) * 10 : T.ptsSpeedMax / 2;
    const parts = { base: T.ptsJob + T.ptsPerScope * (n - 1), exact: exact ? T.ptsExact : 0, speed, bribe: v.bribe ? T.ptsBribe : 0 };
    let sum = parts.base + parts.exact + parts.speed + parts.bribe;
    if (job.vip) sum *= T.vipMul;
    const mult = this.mult(v);
    sum = Math.round((sum * mult) / 10) * 10;
    const total = this.award(v, sum, 'job', v.x, v.y, true);
    v.stats.jobs++; if (exact) v.stats.exact++; if (job.vip) v.stats.vips++;
    if (v.clean && exact) v.combo = Math.min(T.comboMax, v.combo + 1); else if (!exact) v.combo = 0;
    v.stats.best = Math.max(v.stats.best, v.combo);
    if (!v.bot) this.served++;
    this.emit('complete', v, { job, total, parts, mult, exact });
    this.clearJob(v, false);
    if (this.cfg.goal && !v.bot && v.stats.jobs >= this.cfg.goal) {
      if (this.cfg.time) { this.timeBonus = Math.round(this.left) * T.ptsPerSecLeft; this.award(v, this.timeBonus, 'time'); }
      this.finish(true);
    }
  }

  wipeGrant(v) {
    if (v.grant) this.auth.revokeGrant(v.grant);
    this.releaseThief(v);
    Object.assign(v, { access: null, refresh: null, grant: 0, granted: [], code: null, refreshT: 0, revokeT: 0, stolen: null, gen: 0, signed: false, lapsed: false });
    this.units = this.units.filter(u => u.v !== v);
    for (const f of this.foes) if (f.target === v && ((f.loot && f.kind === 'bandit') || (f.kind === 'forger' && !['ko', 'leave'].includes(f.mode)))) { f.loot = null; this.ko(f, null); }
  }
  clearJob(v, back) {
    this.wipeGrant(v);
    const job = v.job;
    v.job = null; v.offer = []; v.need = v.got = 0; v.redraft = false;
    this.setPhase(v, 'idle');
    if (job && back) {
      if (job.vip) this.emit('unclaim', v, { job });
      else {
        job.by = null; job.cool = this.t + 2.5; job.born = this.t;
        if (this.jobs.some(j => !j.vip && j.spot === job.spot)) job.spot = A.SPOTS.findIndex((_, i) => !this.jobs.some(j => !j.vip && j.spot === i));
        if (job.spot >= 0) { Object.assign(job, A.SPOTS[job.spot]); this.jobs.push(job); }
      }
    }
  }

  // ---------- foes ----------
  addFoe(kind, target, at) {
    let p = at;
    if (!p) {
      if (kind === 'bandit') {
        const c = A.VAULTS[SCOPES[target.job?.errand.scopes[0] ?? 'photos:read'].fam];
        const opts = A.DENS_S.filter(d => { const k = Math.hypot(d.x - c.x, d.y - c.y); return k > 250 && k < 700; });
        p = this.rand.pick(opts.length ? opts : A.DENS_S);
      } else if (kind === 'forger') {
        p = { x: Math.max(560, target.door.x + 150) + this.rand() * 60, y: 440 };
      } else {
        const used = this.foes.filter(f => f.kind !== 'bandit');
        const opts = A.DENS_N.filter(d => !used.some(f => Math.hypot(f.hx - d.x, f.hy - d.y) < 60));
        p = this.rand.pick(opts.length ? opts : A.DENS_N);
      }
    }
    const f = { id: ++this.serial, kind, target, x: p.x, y: p.y, hx: p.x, hy: p.y, vx: 0, vy: 0, mode: 'enter', mt: 0, dx: 0, dy: 1, loot: null, cd: kind === 'forger' ? 1 : 0.4, born: this.t, sips: 0, hitDone: false };
    A.collide(f, T.foeR); f.hx = f.x; f.hy = f.y;
    this.foes.push(f);
    this.emit('foe', target, { f, x: f.x, y: f.y });
    return f;
  }
  mode(f, m) { f.mode = m; f.mt = 0; }
  ko(f, by) {
    if (f.mode === 'ko') return;
    this.mode(f, 'ko');
    if (by) {
      f.vx = by.dx * 500; f.vy = by.dy * 500;
      this.emit('bonk', by, { f, x: f.x, y: f.y, kind: f.kind });
    } else this.emit('poof', f.target, { f, x: f.x, y: f.y });
  }
  attackers(v) { return this.foes.filter(f => f.target === v && (f.mode === 'wind' || f.mode === 'lunge')).length; }

  seek(f, tx, ty, sp, dt) {
    const w = A.route(f.x, f.y, tx, ty);
    const dx = w.x - f.x, dy = w.y - f.y, d = Math.hypot(dx, dy);
    const k = Math.min(1, dt * 8);
    const gx = d > 4 ? (dx / d) * sp : 0, gy = d > 4 ? (dy / d) * sp : 0;
    f.vx += (gx - f.vx) * k; f.vy += (gy - f.vy) * k;
    return Math.hypot(tx - f.x, ty - f.y);
  }

  stepFoes(dt) {
    for (const f of this.foes) {
      f.mt += dt; f.cd -= dt;
      const v = f.target;
      if (f.mode === 'ko') {
        f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.9; f.vy *= 0.9;
        if (f.mt > T.koSec) f.mode = 'gone';
        continue;
      }
      if (f.remoteStep) { f.remoteStep(f, dt); }
      else if (f.kind === 'snoop') this.stepSnoop(f, v, dt);
      else if (f.kind === 'bandit') this.stepBandit(f, v, dt);
      else if (f.kind === 'forger') this.stepForger(f, v, dt);
      if (f.mode === 'ko' || f.mode === 'gone') continue;
      if (!f.fixed) {
        f.x += f.vx * dt; f.y += f.vy * dt;
        if (A.collide(f, T.foeR) && f.mode === 'lunge' && !f.scripted) f.mt = 9;
      }
      // Bonks
      if (f.scripted) continue;
      for (const o of this.valets) {
        if (o.remote || !this.dashing(o) || o.phase === 'swap' || f.mode === 'leave') continue;
        if (f.target && f.target !== o && !this.helps(f)) continue;
        if (Math.hypot(o.x - f.x, o.y - f.y) < T.bonkR + (f.kind === 'raider' ? 10 : 0)) { this.bonk(f, o); break; }
      }
    }
    if (this.foes.some(f => f.mode === 'gone')) this.foes = this.foes.filter(f => f.mode !== 'gone');
  }

  // Whether knocking out someone else's pursuer actually helps them.
  helps(f) { return f.kind === 'bandit' || (f.kind === 'snoop' && !(f.loot ? f.loot.sealed : f.target?.pkce)); }
  bonk(f, by) {
    if (f.onBonk) return f.onBonk(f, by);
    const v = f.target;
    by.stats.bonks++;
    const loot = f.loot;
    f.loot = null;
    this.ko(f, by);
    if (by !== v && v) { by.stats.assists++; this.award(by, T.ptsAssist, 'assist', f.x, f.y); this.emit('assist', by, { to: v, x: f.x, y: f.y }); }
    else this.award(by, T.ptsBonk, 'bonk', f.x, f.y);
    (v.foeCool ??= {})[f.kind] = this.t + T.foeSpawnGapSec + (f.kind === 'bandit' ? 3 : 0);
    if (loot && f.kind === 'bandit' && v.stolen === f) { v.revokeT = 0; this.revoke(v, true); }
  }

  // Returns true when the lunge connects with its target.
  lunge(f, v, dt, speed, dur, onHit) {
    if (f.scripted) { // lessons always land
      this.aim(f, v, 0);
      f.vx = f.dx * speed * 1.3; f.vy = f.dy * speed * 1.3;
      if (Math.hypot(v.x - f.x, v.y - f.y) < 44 || f.mt > 0.6) { f.hitDone = true; onHit(); if (f.mode === 'lunge') this.mode(f, 'rest'); return true; }
      return false;
    }
    f.vx = f.dx * speed; f.vy = f.dy * speed;
    const d = Math.hypot(v.x - f.x, v.y - f.y);
    if (!f.hitDone && d < T.foeR + T.bodyR + 6) {
      if (this.dashing(v)) return false; // the bonk resolves it
      if (v.mercyT <= 0) { f.hitDone = true; onHit(); return true; }
    }
    if (f.mt >= dur) {
      // Slipping out of a lunge at the last moment.
      const lead = this.t - f.mt - (v.dashAt ?? -9);
      if (F.perfectDodge && f.kind === 'bandit' && !f.hitDone && lead < T.perfectDodgeSec && v.phase === 'work') {
        v.stats.perfects++; this.award(v, T.ptsPerfect, 'perfect'); this.emit('perfect', v);
      }
      this.mode(f, 'rest'); f.vx *= 0.3; f.vy *= 0.3;
    }
    return false;
  }
  aim(f, v, lead = 0.12) {
    const dx = v.x + v.vx * lead - f.x, dy = v.y + v.vy * lead - f.y, d = Math.hypot(dx, dy) || 1;
    f.dx = dx / d; f.dy = dy / d;
  }
  windUp(f, v) { this.mode(f, 'wind'); f.hitDone = false; this.aim(f, v); this.emit('windup', v, { f, x: f.x, y: f.y, kind: f.kind }); }

  stepSnoop(f, v, dt) {
    const live = v.phase === 'back';
    switch (f.mode) {
      case 'enter': f.vx = f.vy = 0; if (f.mt > 0.5) this.mode(f, 'lurk'); break;
      case 'lurk': {
        this.seek(f, f.hx, f.hy, 160, dt);
        if (!live && v.phase !== 'out' && v.phase !== 'consent' && f.mt > 0.5) { this.mode(f, 'leave'); break; }
        if (live && f.cd <= 0 && Math.hypot(v.x - f.x, v.y - f.y) < (f.sight ?? T.snoopSight) && this.attackers(v) < T.maxAttackers) this.windUp(f, v);
        break;
      }
      case 'wind':
        f.vx *= 0.8; f.vy *= 0.8;
        if (f.mt < T.snoopWindSec * 0.6) this.aim(f, v);
        if (f.mt >= T.snoopWindSec) { this.mode(f, 'lunge'); this.emit('lunge', v, { f, x: f.x, y: f.y }); }
        break;
      case 'lunge':
        this.lunge(f, v, dt, T.snoopLunge, T.snoopLungeSec, () => {
          if (v.phase !== 'back') return;
          f.loot = { code: v.code, sealed: !!v.pkce };
          this.mode(f, 'flee');
          this.emit('snatch', v, { f, sealed: !!v.pkce, x: f.x, y: f.y });
          if (!v.pkce) { v.mercyT = T.mercySec; }
        });
        break;
      case 'rest':
        f.vx *= 0.85; f.vy *= 0.85;
        if (f.mt > T.snoopRestSec) { this.mode(f, 'lurk'); f.cd = 0.5; }
        break;
      case 'flee': {
        if (f.mt < 0.35) { f.vx *= 0.9; f.vy *= 0.9; break; }
        const d = this.seek(f, A.THIEF_HATCH.x, A.THIEF_HATCH.y, f.loot.sealed ? T.snoopFlee * 1.9 : f.scripted ? 620 : T.snoopFlee, dt);
        if (d < 26) this.snoopRedeem(f, v);
        break;
      }
      case 'leave':
        f.vx = f.vy = 0;
        if (f.mt > 0.4) f.mode = 'gone';
        break;
    }
  }
  snoopRedeem(f, v) {
    const { code, sealed } = f.loot;
    f.loot = null;
    if (!sealed && this.auth.codes.get(code)?.used) { // lost the race
      this.mode(f, 'ko'); this.emit('tooslow', v, { f, x: f.x, y: f.y });
      this.wire(v, 'thief', `POST /token code=${short(code)} → 400 invalid_grant`, 'good');
      return;
    }
    // A public client has no secret, so the thief can pose as it.
    const r = this.auth.token({ grant_type: 'authorization_code', code, redirect_uri: v.redirect, client_id: v.clientId });
    (v.foeCool ??= {}).snoop = this.t + 2;
    if (r.error) {
      this.mode(f, 'ko');
      if (r.error_description.includes('PKCE')) {
        v.stats.pkce++;
        this.wire(v, 'thief', `POST /token code=${short(code)} → 400 invalid_grant (PKCE)`, 'good');
        this.award(v, T.ptsPkce, 'pkce', f.x, f.y);
        this.emit('pkceheld', v, { f, x: f.x, y: f.y });
      } else this.emit('poof', v, { f, x: f.x, y: f.y });
      return;
    }
    this.auth.revokeGrant(this.auth.grantOf(r.access_token));
    this.mode(f, 'leave');
    v.stats.leaks++;
    this.wire(v, 'thief', `POST /token code=${short(code)} → 200 (attacker has tokens)`, 'bad');
    this.emit('breach', v, { f, x: f.x, y: f.y });
    if (v.code === code) this.failCode(v, 'used');
  }

  // Lobs an attacker's own code at your callback just ahead of you.
  stepForger(f, v, dt) {
    f.vx = f.vy = 0;
    f.forged ??= { state: randomString(this.rand, 8), code: this.auth.id('code') };
    if (f.mode === 'leave') { if (f.mt > 0.5) f.mode = 'gone'; return; }
    if (v.phase !== 'back') { if (f.mt > 0.2) this.ko(f, null); return; }
    const d = Math.hypot(v.x - v.door.x, v.y - v.door.y);
    if (f.mode === 'enter' && f.mt > 0.3) this.mode(f, 'lurk');
    else if (f.mode === 'lurk' && d < 620) { this.mode(f, 'wind'); this.emit('windup', v, { f, x: f.x, y: f.y, kind: 'forger' }); }
    else if (f.mode === 'wind' && (f.mt > 0.45 || d < 260)) { this.mode(f, 'throw'); this.emit('forge', v, { f, x: f.x, y: f.y }); }
    else if (f.mode === 'throw' && f.mt > 0.4) { this.mode(f, 'leave'); this.inject(v, f); }
  }

  stepBandit(f, v, dt) {
    const live = v.phase === 'work' && !v.stolen && this.tokenLeft(v) > 0;
    switch (f.mode) {
      case 'enter': f.vx = f.vy = 0; if (f.mt > 0.7) this.mode(f, 'stalk'); break;
      case 'stalk': {
        if ((v.phase !== 'work' && v.phase !== 'swap') || (this.t - f.born > T.banditLifeSec && !f.scripted)) { this.mode(f, 'leave'); break; }
        const d = Math.hypot(v.x - f.x, v.y - f.y);
        const sp = T.banditSpeed * (1 + 0.12 * Math.min(3, v.extra)) * (f.speedMul ?? 1);
        if (this.attackers(v) >= T.maxAttackers + (v.extra > 1 ? 1 : 0) || !live) {
          const a = this.t * 1.3 + f.id;
          this.seek(f, v.x + Math.cos(a) * 230, v.y + Math.sin(a) * 180, sp * 0.7, dt);
          break;
        }
        this.seek(f, v.x, v.y, sp, dt);
        if (d < (f.scripted ? 260 : T.banditReach) && f.cd <= 0 && (v.mercyT <= 0 || f.scripted)) this.windUp(f, v);
        break;
      }
      case 'wind':
        f.vx *= 0.8; f.vy *= 0.8;
        if (f.mt < T.banditWindSec * 0.65) this.aim(f, v, 0.15);
        if (f.mt >= T.banditWindSec) { this.mode(f, 'lunge'); this.emit('lunge', v, { f, x: f.x, y: f.y }); }
        break;
      case 'lunge':
        this.lunge(f, v, dt, T.banditLunge, T.banditLungeSec, () => {
          if (!live) return;
          f.loot = { token: v.access };
          if (!f.scripted) v.combo = Math.max(0, v.combo - 1);
          f.scripted = false; f.speedMul = 1;
          const fams = v.granted.map(s => SCOPES[s].fam).filter(i => i >= 0);
          f.vault = fams.sort((a, b) => Math.hypot(A.VAULTS[b].x - f.x, A.VAULTS[b].y - f.y) - Math.hypot(A.VAULTS[a].x - f.x, A.VAULTS[a].y - f.y))[0] ?? 0;
          f.sips = 0; f.sipT = 0.4;
          v.stolen = f; v.stunT = T.stunSec * 0.7; v.vx = f.dx * 300; v.vy = f.dy * 300; v.dashBuf = 0;
          if (v.refreshT > 0) v.refreshT = 0;
          this.mode(f, 'flee');
          this.emit('stolen', v, { f, x: f.x, y: f.y });
        });
        break;
      case 'rest':
        f.vx *= 0.85; f.vy *= 0.85;
        if (f.mt > T.banditRestSec) { this.mode(f, 'stalk'); f.cd = 0.6; }
        break;
      case 'flee': {
        const c = A.VAULTS[f.vault];
        const a = Math.atan2(f.y - c.y, f.x - c.x);
        const d = this.seek(f, c.x + Math.cos(a) * 80, c.y + Math.sin(a) * 80, f.mt < 0.5 ? T.banditFlee * 1.5 : T.banditFlee, dt);
        if (d < 40 || f.mt > 5) { this.mode(f, 'siphon'); }
        break;
      }
      case 'siphon': {
        f.vx *= 0.8; f.vy *= 0.8;
        f.sipT -= dt;
        if (f.sipT <= 0) {
          f.sipT = T.siphonSec;
          const r = this.auth.introspect(f.loot.token);
          if (!r.active) { this.emit('dud', v, { f, x: f.x, y: f.y }); f.loot = null; v.stolen = null; this.mode(f, 'leave'); v.revokeT = 0; if (v.refresh && !v.refreshT) this.startRefresh(v); break; }
          f.sips++; v.stats.leaks++;
          this.wire(v, 'thief', `GET /${r.scope.split(':')[0]} Authorization: Bearer ${short(f.loot.token)} → 200`, 'bad');
          this.award(v, -T.penaltyLeak, 'leak', f.x, f.y);
          this.emit('leak', v, { f, x: f.x, y: f.y, fam: f.vault });
          if (f.sips >= T.siphonMax) { f.loot = null; this.mode(f, 'leave'); v.escaped = true; }
        }
        break;
      }
      case 'leave': {
        this.seek(f, f.hx, f.hy, 300, dt);
        if (f.mt > 1) f.mode = 'gone';
        break;
      }
    }
  }

  releaseThief(v) {
    const f = v.stolen;
    v.stolen = null; v.escaped = false;
    if (f && f.loot) { f.loot = null; this.ko(f, null); }
  }
  revoke(v, caught) {
    if (!v.stolen) return;
    const f = v.stolen;
    this.auth.revoke(v.access);
    if (caught) this.wire(v, 'back', `POST /revoke token=${short(v.access)} → 200`, 'good');
    else this.wire(v, 'back', '200 (token revoked)', 'good');
    v.stolen = null; v.escaped = false; v.stats.revokes++;
    if (f.loot) { f.loot = null; this.mode(f, 'ko'); }
    (v.foeCool ??= {}).bandit = this.t + T.foeSpawnGapSec + 2;
    if (!caught) this.award(v, T.ptsRevoke, 'revoke');
    this.emit('revoked', v, { f, caught, x: f.x, y: f.y });
    v.mercyT = T.mercySec + T.refreshSec;
    if (v.refresh) this.startRefresh(v); else this.retry(v);
  }
}
