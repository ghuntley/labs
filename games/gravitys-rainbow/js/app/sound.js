// Turns what happens in the game into sound and speech.
import { createAudio } from '../audio/index.js';
import { Voices } from './voice.js';
import { T } from '../core/tuning.js';

const FLOOR = { roof: 'wood', london: 'stone', visitation: 'wood', riviera: 'sand', zurich: 'stone', tunnels: 'stone', ride: 'metal', sky: 'wood', berlin: 'stone', grid: 'metal', heath: 'grass', theatre: 'wood' };
const KEY = { banana: 60, riviera: 65, rocketman: 67, byron: 67, hymn: 63 };
const STORY = { strike: 'strike', trail: 'rumble', octopus: 'splash', rainbow: 'success', filmsnaps: 'rumble', blackout: 'rumble', costume: 'cheer' };
export const CAPTION = { phone: 'Telephone ringing', strike: 'A distant explosion, then the rush of its arrival', alarm: 'Alarm sounding', gust: 'A cold gust', crash: 'Crash', bell: 'Church bell', snap: 'Film snaps', plane: 'Aeroplane approaching', burner: 'Burner roaring', uke: 'Ukulele', harp: 'Harmonica' };

// [name, volume, rate] for one event.
export function cuesFor(g, e) {
  const one = (n, v = 1, r = 1) => [[n, v, r]], t = g.task;
  switch (e.type) {
    case 'sfx': return one(e.name, 0.8);
    case 'event': return !e.quiet && STORY[e.name] ? one(STORY[e.name], 0.8) : [];
    case 'footstep': return one('step_' + (g.floor || FLOOR[g.scene.set] || 'stone'), 0.8, 0.85 + Math.random() * 0.3);
    case 'take': return e.take ? one('pickup', 0.8, t?.n || 0) : [['paper', 0.8, 1], ['pickup', 0.4, t?.n || 0]];
    case 'reveal': return one('reveal', 0.7);
    case 'dossier': return one('typewriter', 0.5);
    case 'tie': return one('thread', 0.8);
    case 'untie': return one('thread', 0.5, 0.7);
    case 'focus': return one('ui_move');
    case 'link': return one('right');
    case 'cut': return one('cut');
    case 'wrong': return one('wrong', 0.8);
    case 'nope': case 'far': return one('nope', 0.7);
    case 'suspectIn': return one('suspect_in', 0.8);
    case 'suspectOut': return one('suspect_out', 0.6);
    case 'noticed': return one('spotted', 0.8);
    case 'decoy': return one('coin');
    case 'dash': case 'duck': return one('whoosh', 0.6, 0.8);
    case 'hurt': return one('hit', 0.8);
    case 'near': return one('whoosh', 0.5, 1.4);
    case 'fail': return one('fail', 0.8);
    case 'taskDone': return one(e.kind === 'song' && g.scene.set !== 'theatre' ? 'cheer' : 'done', 0.7);
    case 'note': return [['beat', e.perfect ? 0.7 : 0.5, e.lane], ['strum', 0.5, (KEY[t?.d.song] || 60) + [0, 5, 7][e.lane]]];
    case 'strum': return one('strum', 0.3, KEY[t?.d.song] || 60);
    case 'miss': return one('miss', 0.6);
    case 'strikeMark': return one('tick', 0.8);
    case 'plot': return one('pin', 0.8, (t?.plotted || 0) % 7);
    case 'histogram': return one('typewriter');
    case 'attune': return one('ghost');
    case 'lured': return one('splash', 0.3);
    case 'warn': return one('warn', 0.7);
    case 'lunge': return one('splash');
    case 'leg': return [['splash', 0.5, 1], ['done', 0.6, 1]];
    case 'switch': return one('switch', 0.6);
    case 'pickup': return one('paper', 0.5);
    case 'throw': return one('throw', 0.8);
    case 'splat': return one('splat', 0.9);
    case 'strafe': return one('plane', 0.8);
    case 'hop': return one('zap', 0.6, 1 + Math.random() * 0.3);
    case 'light': return one('light', 0.8);
    case 'inspect': return one('tick', 0.6);
    case 'impact': return e.search ? one('zap', 0.5, 0.5) : one('thud', 0.7);
    case 'wireStart': return one('thread');
    case 'wired': return one(e.mine ? 'light' : 'done', e.mine ? 1 : 0.5);
    case 'wave': return one('wave');
    case 'roundOver': return one(e.won ? 'success' : 'fail');
  }
  return [];
}

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.voices = new Voices();
    this.A = createAudio({ muted: prefs.muted, onReady: () => { this.apply(); if (this.pending && performance.now() - this.pending.t < 5000) this.say(this.pending.l); this.pending = null; } });
  }
  get c() { return this.A.ctx; }
  apply() { this.A.mute(this.prefs.muted); for (const b of ['voice', 'music', 'sfx']) this.A.volume(b, this.prefs[b]); }
  music(n) { this.A.music(n); }
  play(n, vol = 1, rate = 1) { if (!this.prefs.muted) this.A.sfx(n, { vol, rate }); }
  say(l) {
    if (!l) { this.pending = null; this.voices.held = null; this.voices.stop(); return; }
    if (!this.c) { this.pending = { l, t: performance.now() }; return; }
    if (this.prefs.voice > 0) this.voices.play(this.c, this.A.out.voice, l);
  }
  warm(lines) { if (this.c) this.voices.warm(this.c, lines); }
  pause() { this.voices.pause(); this.A.ambience(null); this.A.update(0); if (this.song) { this.song.stop(); this.song = null; } }
  resume(g) { if (this.c) this.voices.resume(this.c, this.A.out.voice); if (g) { this.A.ambience(g.scene.set); if (g.task?.kind === 'song') this.sing(g.task); } }
  sing(t) { this.song?.stop(); this.song = this.A.song(t.d.song); const lead = T.songLeadS + t.spb * 2; this.song.start(() => t.t - lead); }
  stop() { this.say(null); this.song?.stop(); this.song = null; this.A.ambience(null); this.A.intensity(0); this.A.update(0); this.A.duck(false); }
  update(g, evs, dt, inside) {
    for (const e of evs) {
      if (e.type === 'line' || e.type === 'bark') this.say(e.line);
      else if (e.type === 'lineEnd' || e.type === 'ask' || e.type === 'done') this.say(null);
      else if (e.type === 'task' && e.task.kind === 'song') this.sing(e.task);
      else if (e.type === 'songEnd') { this.song?.stop(); this.song = null; }
      for (const [n, v, r] of cuesFor(g, e)) this.play(n, v, r);
    }
    this.A.duck(this.voices.speaking);
    this.A.intensity(Math.max(g.task?.alert || 0, g.paranoia * 0.8));
    this.A.update(dt, inside);
  }
}
