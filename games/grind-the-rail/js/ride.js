import { clamp, mix } from './art.js';

const runwayLength = 34;
const pipeTop = 1.28;
export const sweet = [0.72, 0.93];

export class Ride {
  constructor(rail, upgrades, sound, attempt) {
    this.rail = rail;
    this.upgrades = upgrades;
    this.sound = sound;
    this.wind = attempt % 2 ? 1 : -1;
    this.segment = rail.segments[0];
    this.index = 0;
    this.z = -runwayLength;
    this.phase = 'runway';
    this.age = this.ft = this.speed = this.tilt = this.velocity = 0;
    this.input = this.crouch = this.kick = this.bump = this.altitude = 0;
    this.notice = '';
    this.noticeTime = 0;
    this.pushing = this.clean = this.finished = false;
  }
  get progress() {
    return clamp(1 + this.z / runwayLength);
  }
  get moving() {
    return this.phase !== 'runway' || this.speed > 0;
  }
  get over() {
    return this.phase === 'clear' || this.phase === 'bail';
  }
  transition(phase) {
    this.phase = phase;
    this.age = 0;
  }
  say(text, duration) {
    this.notice = text;
    this.noticeTime = duration;
  }
  push() {
    if (this.phase !== 'runway') return;
    this.pushing = true;
    if (!this.speed) this.speed = 8;
    this.speed = Math.min(this.upgrades.runway ? 27 : 23, this.speed + 1.7);
    this.kick = 1;
  }
  release() {
    if (!this.pushing) return;
    this.pushing = false;
    // Short taps push; riders can re-press and time a release before the lip.
    if (this.phase === 'runway' && this.progress >= 0.58) this.jump(false);
  }
  jump(assist) {
    this.transition('ollie');
    this.clean = !assist && this.progress >= sweet[0] && this.progress <= sweet[1];
    this.speed += this.clean ? 4 : 0;
    this.jumpStart = this.z;
    this.landing = Math.max(0, this.z + this.speed * 0.36);
    this.kick = 0;
    this.sound.pop();
    this.say(this.clean ? 'Perfect Ollie!' : 'Ollie!', 0.74);
  }
  lock() {
    this.transition('grind');
    this.ft = this.z;
    this.altitude = pipeTop;
    this.tilt = this.wind * (this.clean ? 0.015 : 0.17);
    this.velocity = this.wind * (this.clean ? 0.06 : 0.32);
    this.bump = 1;
    this.sound.clank();
    if (this.clean) this.sound.chime();
  }
  finish(clear) {
    this.transition(clear ? 'clear' : 'bail');
    this.noticeTime = 0;
    this.input = 0;
    if (clear) this.sound.chime(true);
    else this.sound.crash();
  }
  balance(dt, steer) {
    const old = this.ft;
    const { rail, z } = this;
    this.ft = Math.min(z, rail.length);
    if (z >= rail.length) {
      this.finish(true);
      return;
    }
    if (z >= this.segment.end) {
      this.segment = rail.segments[++this.index];
      this.bump = 1;
      this.velocity += this.wind * 0.21;
      this.sound.clank();
    }
    if (Math.floor(old / 16) < Math.floor(z / 16)) {
      this.velocity += Math.cos(z * 1.3) * 0.17;
      this.bump = 0.83;
      this.sound.joint();
    }
    if (Math.floor(old / 50) < Math.floor(z / 50)) {
      this.sound.chime();
      this.say(Math.floor(z / 50) * 50 + ' FT', 0.62);
    }
    const speed = this.speed;
    // Downhill acceleration is opposed by drag and contact friction.
    this.speed += (2.95 - (this.upgrades.wax ? 0.57 : 1.36) - speed * speed * 0.0046) * dt;
    this.input = steer;
    const pull = rail.curve(z) * speed * speed * 0.042;
    const wobble = this.wind * (0.125 + 0.198 * Math.sin(z * 0.116) + 0.092 * Math.sin(z * 0.318));
    const drift = this.tilt * (0.345 + Math.min(0.22, z * 0.00035)) + wobble;
    this.velocity += (steer * 1.85 + drift - pull - this.velocity) * Math.min(1, dt * 7.6);
    this.tilt += this.velocity * dt;
    if (Math.abs(this.tilt) >= 1) {
      this.tilt = Math.sign(this.tilt);
      this.finish(false);
    }
    this.altitude = pipeTop + this.bump * 0.097;
    this.crouch = mix(this.crouch, 0.09 + this.bump * 0.24, dt * 8);
  }
  update(dt, steer) {
    if (!this.moving) return;
    this.age += dt;
    this.bump = Math.max(0, this.bump - dt * 4.8);
    this.noticeTime -= dt;
    if (this.phase === 'runway') {
      this.speed = Math.min(
        this.upgrades.runway ? 27 : 23,
        this.speed + dt * (this.pushing ? (this.upgrades.runway ? 10 : 7) : 0.92)
      );
      const prev = this.z;
      this.z += this.speed * dt;
      if (Math.floor(prev / 4) < Math.floor(this.z / 4)) this.sound.plank();
      this.kick = Math.max(0, this.kick - dt * 2.2);
      this.crouch = mix(this.crouch, this.pushing ? 0.82 : 0.21, dt * 6);
      if (this.progress > 0.96) this.jump(true);
    } else if (this.phase === 'ollie') {
      this.z += this.speed * dt;
      const t = clamp((this.z - this.jumpStart) / (this.landing - this.jumpStart));
      this.altitude = pipeTop * t + 1.5 * 4 * t * (1 - t);
      this.crouch = 0.44 + 0.38 * Math.sin(t * Math.PI);
      if (t >= 1) this.lock();
    } else if (this.phase === 'grind') {
      this.z += this.speed * dt;
      this.balance(dt, steer);
    } else {
      const clear = this.phase === 'clear',
        t = this.age;
      this.speed *= Math.exp(-dt * (clear ? 0.78 : 3.45));
      this.z += this.speed * dt;
      this.altitude = pipeTop * clamp(1 - 2.45 * t) + (clear ? Math.sin(clamp(t * 2.45) * Math.PI) * 0.86 : 0);
      if (clear) {
        if (t >= 0.41 && t - dt < 0.41) this.sound.plank();
        this.tilt *= Math.exp(-dt * 4);
        this.crouch = 0.15 + 0.62 * Math.exp(-Math.pow((t - 0.42) * 7, 2));
      }
      this.finished = t > 1.27;
    }
  }
}
