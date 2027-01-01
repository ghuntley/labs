// Scripted teaching for the six shifts, plus one-time tips in the rush.
import { OWNERS } from './content.js';

const WHO = 'CONCIERGE';

export class Coach {
  constructor(world, me, hud, { tips = {}, onTip } = {}) {
    Object.assign(this, { w: world, me, hud, tips, onTip });
    this.id = world.cfg.id;
    this.done = new Set();
    const f = world.features;
    if (this.id === 'errand') { world.cfg = { ...world.cfg, slowConsent: 2.2, slowSwap: 2.6 }; }
    if (this.id === 'state' || this.id === 'pkce') { this.saved = f.foes; f.foes = {}; this.stage = 'before'; }
    if (this.id === 'bearer') { this.saved = f.foes; f.foes = {}; this.stage = 'before'; }
    if (this.id === 'scopes') {
      const plan = [{ e: 3, mood: 0, extras: ['photos:read', 'account:admin'] }, { e: 11, mood: 2, extras: ['calendar:read', 'mail:read'] }, { e: 17, mood: 1 }, { e: 7, mood: 2, extras: ['mail:read', 'billing:write'] }];
      world.nextJob = () => ({ ...(plan.shift() ?? {}), bribe: false });
    }
    if (this.id === 'refresh') {
      const plan = [{ e: 14, mood: 0 }, { e: 19, mood: 1 }];
      world.nextJob = () => ({ ...(plan.shift() ?? {}), bribe: false });
    }
    if (this.id === 'state' || this.id === 'pkce' || this.id === 'bearer') {
      let n = 0; const first = { state: 5, pkce: 9, bearer: 1 }[this.id];
      world.nextJob = () => (n++ ? {} : { e: first, mood: 0, bribe: false });
    }
  }
  k(a) { return this.hud.touch ? { dash: 'tap DASH', act: 'tap the button', move: 'Use the stick' }[a] : { dash: `press ${this.hud.keys.dash}`, act: `press ${this.hud.keys.act}`, move: `Move with ${this.hud.keys.move ?? 'WASD'}` }[a]; }
  say(key, s, dur = 5, keep = false) {
    if (this.done.has(key)) return false;
    this.done.add(key);
    const c = this.hud.coach;
    // Lines that explain a new rule get read before chatter replaces them.
    if (c?.keep && c.t < 4.5 && !keep) { this.next = { s, dur, at: this.w.t }; c.dur = Math.min(c.dur, 4.8); return true; }
    this.next = null;
    this.hud.say1(WHO, s, dur);
    if (this.hud.coach) this.hud.coach.keep = keep;
    return true;
  }
  tip(key, s, dur = 4.5) {
    if (this.tips[key]) return;
    this.tips[key] = 1; this.onTip?.();
    this.hud.say1(WHO, s, dur);
  }
  hush() { const c = this.hud.coach; if (c && !c.keep) c.dur = Math.min(c.dur, Math.max(c.t, 1.2) + 0.25); }

  update(dt) {
    const { w, me } = this;
    if (this.id === 'scopes' && me.phase === 'consent' && me.stats.jobs >= 1 && me.verdict.exact && !this.done.has('boost')) {
      this.done.add('boost'); this.next = null;
      this.hud.say1(WHO, `For a flying start, ${this.k('dash')} once, just as the ring at your feet turns green.`, 3.5);
    }
    if (this.next && !this.hud.coach) { const n = this.next; this.next = null; if (w.t - n.at < 6) { this.hud.say1(WHO, n.s, n.dur); } }
    if (this.id === 'errand') {
      if (w.t > 1.2 && me.phase === 'idle' && !me.stats.jobs) this.say('hello', `Welcome, valet! You’re the client, an app called ${me.app.app}. ${this.k('move')} to meet the owner waiting for you.`, 9);
      if (me.phase === 'out' && me.pt > 6 && !me.stats.jobs) this.say('dash', `In a hurry? ${cap(this.k('dash'))} to dash.`, 4);
    }
    if (this.id === 'pkce' && this.stage === 'after' && me.phase === 'out' && !this.demo) {
      this.demo = w.addFoe('snoop', me, { x: 880, y: 345 });
      Object.assign(this.demo, { scripted: true, sight: 420 });
    }
  }

  learn(skipped) {
    const { w } = this;
    if (this.stage !== 'before') return;
    this.stage = 'after';
    w.features.foes = this.saved;
    if (this.id === 'state') {
      w.features.state = true;
      this.hud.announce('state unlocked', 'Every request now carries a one-time secret', 2.6, '#b6ff5a');
      this.say('learn', 'That was a forged code from Mallory’s own account. From now on, attach a random state to each request and reject replies that don’t match it.', 8, true);
    } else if (this.id === 'pkce') {
      w.features.pkce = true;
      this.me.foeCool = { snoop: w.t + 12 };
      this.hud.announce('PKCE unlocked', 'Proof Key for Code Exchange', 2.6, '#7ff0e0');
      this.say('learn', `${skipped ? 'Close one! ' : 'Public apps can’t hide a client secret. '}Now each request makes a one-time code_verifier. It stays at home; only its SHA-256 hash travels.`, 8, true);
    }
  }

  on(e) {
    const { me } = this;
    // Advice about a finished step makes way, unless it was only just shown.
    if (e.v === me && this.hud.coach?.step && ['launch', 'gate', 'code', 'callback', 'granted', 'complete', 'refreshed', 'revoked'].includes(e.type)) this.hush();
    const before = this.hud.coach;
    this.react(e);
    if (this.hud.coach && this.hud.coach !== before) this.hud.coach.step = !['complete', 'refreshed', 'revoked', 'pkceheld', 'statecheck', 'breach', 'denied', 'raid', 'fest', 'vip'].includes(e.type);
  }
  react(e) {
    const { w, me, id } = this;
    if (e.v !== me) {
      if (id === 'rush') this.rushTip(e);
      return;
    }
    const who = me.job ? OWNERS[me.job.who] : e.job ? OWNERS[e.job.who] : '';
    const n = me.stats.jobs;
    switch (id) {
      case 'errand':
        if (e.type === 'launch' && n === 0) this.say('out', `${who} is the resource owner. Escort them along the front channel to the authorization server. Follow the arrows!`, 8);
        if (e.type === 'gate' && n === 0) this.say('gate', `Wait here. ${who} signs in privately and reads your request. Their password never reaches you.`, 5);
        if (e.type === 'code' && n === 0) this.say('code', `Approved! That ticket is an authorization code. The 302 redirect sends it to your registered redirect URI: your door.`, 8);
        if (e.type === 'callback' && n === 0) this.say('swap', 'Your app swaps the code for an access token over the back channel, a direct line the browser never touches.', 5);
        if (e.type === 'granted' && n === 0) this.say('work', 'This is the resource server. Your token opens just one vault. Run through the items to call its API.', 7);
        if (e.type === 'complete' && n === 1) { w.cfg = { ...w.cfg, slowConsent: 1.2, slowSwap: 1 }; this.say('one', `Delivered, and ${OWNERS[e.job.who]}’s password stayed private. Two more!`, 4.5); }
        if (e.type === 'granted' && n === 1) this.say('two', 'A different errand, a different vault. Other vaults answer 403 insufficient_scope.', 5);
        if (e.type === 'code' && n === 2) this.say('three', `${cap(this.k('dash'))} to dash whenever you like.`, 3.5);
        break;
      case 'scopes':
        if (e.type === 'take') this.say('pick', 'Scopes are permissions. Pick only what the errand needs. READ looks, WRITE changes.', 7);
        if (e.type === 'complete' && n === 1) this.say('min', 'Least privilege! Exact requests earn a bonus and build your streak.', 5);
        if (e.type === 'complete' && n === 2) this.say('own', 'No more labels now. Check each owner’s mood: strict ones refuse every extra.', 5);
        if (e.type === 'denied') this.say('den', 'access_denied: owners refuse greedy requests. Strict owners refuse any extra at all.', 5);
        if (e.type === 'granted' && me.extra) this.say('ext', 'They allowed the extra, but it costs your bonus and weighs the token down.', 5);
        break;
      case 'state':
        if (e.type === 'code' && this.stage === 'before') { const f = w.addFoe('forger', me); f.scripted = true; this.say('forge', 'Someone is lurking by your callback…', 2.5); }
        if (e.type === 'statecheck' && !e.ok) { this.learn(); this.relabel(); }
        if (e.type === 'statecheck' && e.ok) this.say('held', 'Rejected at the door. The forged reply didn’t carry your state value. Codes also expire, so keep moving.', 6);
        break;
      case 'pkce':
        if (e.type === 'launch' && this.stage === 'before' && !this.ambush) {
          this.ambush = w.addFoe('snoop', me, { x: 1000, y: 400 });
          Object.assign(this.ambush, { scripted: true, sight: 300 });
        }
        if (e.type === 'code' && this.stage === 'before') this.say('warn', 'Codes travel through the front channel, where thieves listen…', 3);
        if (e.type === 'snatch' && !e.sealed) { e.f.scripted = true; this.say('sn', 'Your code was intercepted! The thief is racing to /token.', 3); }
        if (e.type === 'breach') { this.ambush = null; this.learn(); this.relabel(); }
        if (e.type === 'launch' && this.stage === 'after' && e.pkce) this.say('seal', 'See the key left in your doorway? That’s the verifier. The request carries only its hash, the code_challenge.', 6);
        if (e.type === 'code' && this.stage === 'after') this.say('bait', 'Your code is sealed now. Let a snooper copy it and watch what happens.', 5);
        if (e.type === 'pkceheld') this.say('held', 'invalid_grant! Without the verifier a stolen code is worthless. That’s why modern OAuth calls for PKCE everywhere.', 6);
        break;
      case 'refresh':
        if (e.type === 'granted') this.say('g', `These tokens live ${w.cfg.tokenTtl} seconds (real ones often last an hour). The blue refresh token waits safely at home.`, 6);
        if (e.type === 'chain') this.say('c', 'Same owner, same scopes: reuse the token you already have.', 4);
        if (e.type === 'expiring') this.say('e', `Token running low! ${cap(this.k('act'))} to refresh it over the back channel.`, 5);
        if (e.type === 'lapsed') this.say('l', `Expired: the API says 401 invalid_token. ${cap(this.k('act'))} to refresh.`, 5);
        if (e.type === 'refreshed') this.say('r', 'Fresh access, no second consent. The refresh token rotates too: each one works only once.', 6);
        break;
      case 'bearer':
        if (e.type === 'granted' && this.stage === 'before' && !w.foes.some(f => f.scripted && f.mode !== 'leave')) {
          const f = w.addFoe('bandit', me, { x: 800, y: 560 }); f.scripted = true; f.speedMul = 1.5;
          this.say('b', 'A bearer token works for anyone who holds it. And here comes someone who’d like to.', 5);
        }
        if (e.type === 'windup' && e.kind === 'bandit' && this.stage !== 'before') this.say('wind', `Red lane means a lunge. ${cap(this.k('dash'))} through them to bonk!`, 4);
        if (e.type === 'stolen') {
          if (this.stage === 'before') { this.stage = 'after'; w.features.foes = this.saved; me.foeCool = { bandit: w.t + 14 }; }
          this.say('st', `Stolen! Chase them down with a dash, or ${this.k('act')} to revoke the token everywhere, right now.`, 7);
        }
        if (e.type === 'revoked') this.say('rv', 'POST /revoke killed that token. Your refresh token, safe at home, fetches a new one.', 5);
        break;
      default: this.rushTip(e);
    }
  }
  // The retry re-launched before the lesson landed; launch again properly.
  relabel() {
    const { w, me } = this;
    if (me.phase === 'out' && me.job) { me.phase = 'idle'; me.tries = 0; me.clean = true; me.jobT = Math.min(me.jobT, 6); w.launch(me); }
  }
  rushTip(e) {
    const me = this.me;
    if (e.type === 'vip') return this.tip('vip', 'A VIP! First valet there wins the errand, and it pays double.');
    if (e.type === 'raid') return this.tip('raid', `Raid on the vaults! ${cap(this.k('dash'))} through raiders together to drive them off.`);
    if (e.type === 'fest') return this.tip('fest', 'The plaza hit its shared goal. Festival! Everything scores ×1.5.');
    if (e.v !== me) return;
    if (e.type === 'take' && !this.tips.draft) this.tip('draft', 'Pick the scopes the errand needs, then redirect. Exact picks pay more.', 5);
    else if (e.type === 'expiring') this.tip('refresh', `Access tokens expire. ${cap(this.k('act'))} to refresh over the back channel.`);
    else if (e.type === 'stolen') this.tip('stolen', `Thief! Dash into them or ${this.k('act')} to revoke the token.`);
    else if (e.type === 'windup' && e.kind === 'bandit') this.tip('bandit', `Token thief! ${cap(this.k('dash'))} into them to bonk.`);
    else if (e.type === 'pkceheld') this.tip('pkce', 'PKCE at work: a copied code is useless without your verifier.');
  }
}
const cap = s => s[0].toUpperCase() + s.slice(1);
