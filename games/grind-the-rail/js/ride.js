import { clamp, mix } from './art.js';
import { launch, lean, timing } from './tuning.js';

const runwayLength = 34;
const pipeTop = 1.28;
export const sweet = [launch.perfectStartRatio, launch.perfectEndRatio];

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
    this.steerVelocity = this.crouch = this.kick = this.bump = this.altitude = 0;
    this.notice = '';
    this.noticeTime = 0;
    this.clean = this.finished = false;
    this.resetInput();
    this.remainderSec = 0;
    this.previousZ = this.z;
    this.previousTilt = this.previousAltitude = 0;
  }
  // Only interpolate the chase view. Input, the gauge and scoring always
  // use the latest simulation state, even between two physics ticks.
  get pose() {
    const t = timing.fixedStepEnabled ? this.remainderSec / timing.physicsStepSec : 1;
    return {
      z: mix(this.previousZ, this.z, t),
      tilt: mix(this.previousTilt, this.tilt, t),
      altitude: mix(this.previousAltitude, this.altitude, t),
    };
  }
  get progress() {
    return clamp(1 + this.z / runwayLength);
  }
  get inGreen() {
    return this.progress >= sweet[0] && this.progress <= sweet[1];
  }
  get runwaySpeedLimit() {
    return this.upgrades.runway ? launch.upgradedMaxSpeedFtPerSec : launch.maxSpeedFtPerSec;
  }
  get moving() {
    return this.phase !== 'runway' || this.speed > 0;
  }
  get over() {
    return this.phase === 'clear' || this.phase === 'bail';
  }
  resetInput() {
    this.pushing = false;
    this.heldLean = this.tapLean = this.tapUntilSec = this.queuedLean = 0;
  }
  get acceptingLean() {
    // The arc can be longer than the minimum flight when popping early.
    if (!lean.landingBufferEnabled || this.phase !== 'ollie') return false;
    const untilContactSec = (this.landing - this.z) / this.speed - this.remainderSec;
    return untilContactSec <= lean.landingBufferSec + timing.clockToleranceSec;
  }
  get input() {
    if (this.acceptingLean) return this.heldLean || this.queuedLean;
    return this.phase === 'grind' ? this.leanAt(this.age + this.remainderSec) : 0;
  }
  leanAt(ageSec) {
    return this.heldLean || (ageSec < this.tapUntilSec ? this.tapLean : 0);
  }
  steer(value, action) {
    if (this.over) return;
    this.heldLean = value;
    // Only an actual lift can leave a short tap behind. A new direction,
    // drag, fallback or cancellation replaces it rather than adding force.
    if (action === 'release') return;
    this.queuedLean = this.tapLean = this.tapUntilSec = 0;
    if (action !== 'press') return;
    if (this.acceptingLean) this.queuedLean = value;
    if (this.phase === 'grind' && lean.minTapEnabled) {
      this.tapLean = value;
      this.tapUntilSec = this.age + this.remainderSec + lean.minTapSec;
    }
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
    if (!this.speed) this.speed = launch.initialSpeedFtPerSec;
    this.speed = Math.min(this.runwaySpeedLimit, this.speed + launch.pushSpeedFtPerSec);
    this.kick = 1;
  }
  release(canceled = false) {
    if (!this.pushing) return;
    this.pushing = false;
    if (canceled) return;
    // Short taps push; riders can re-press and time a release before the lip.
    if (this.phase === 'runway' && this.progress >= launch.manualStartRatio) this.jump(false);
  }
  jump(assist) {
    this.pushing = false;
    this.transition('ollie');
    this.clean = !assist && this.inGreen;
    if (this.clean) this.speed += launch.boostFtPerSec;
    this.jumpStart = this.z;
    this.landing = Math.max(0, this.z + this.speed * launch.minFlightSec);
    this.kick = 0;
    this.sound.pop();
    this.say(this.clean ? 'Perfect Ollie!' : 'Ollie!', launch.ollieCueSec);
  }
  lock() {
    this.transition('grind');
    // A released pre-lean is one nudge, never a latched hold. A still-held
    // source takes precedence without doubling the size of the correction.
    this.tapLean = this.queuedLean;
    this.tapUntilSec = this.queuedLean ? lean.minTapSec : 0;
    this.queuedLean = 0;
    this.ft = this.z;
    this.altitude = pipeTop;
    this.tilt = this.wind * (this.clean ? lean.perfectTiltRatio : lean.landingTiltRatio);
    this.velocity = this.wind * (this.clean ? lean.perfectTiltPerSec : lean.landingTiltPerSec);
    this.bump = 1;
    this.sound.clank();
    if (this.clean) this.sound.chime();
  }
  finish(clear) {
    this.transition(clear ? 'clear' : 'bail');
    this.noticeTime = 0;
    this.resetInput();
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
      this.velocity += this.wind * lean.segmentKickTiltPerSec;
      this.sound.clank();
    }
    if (Math.floor(old / 16) < Math.floor(z / 16)) {
      this.velocity += Math.cos(z * 1.3) * lean.jointKickTiltPerSec;
      this.bump = 0.83;
      this.sound.joint();
    }
    if (Math.floor(old / 50) < Math.floor(z / 50)) {
      this.sound.chime();
      this.say(Math.floor(z / 50) * 50 + ' FT', timing.milestoneCueSec);
    }
    const speed = this.speed;
    // Downhill acceleration is opposed by drag and contact friction.
    this.speed += (2.95 - (this.upgrades.wax ? 0.57 : 1.36) - speed * speed * 0.0046) * dt;
    const pull = rail.curve(z) * speed * speed * 0.042;
    const wobble = this.wind * (0.125 + 0.198 * Math.sin(z * 0.116) + 0.092 * Math.sin(z * 0.318));
    const drift = this.tilt * (0.345 + Math.min(0.22, z * 0.00035)) + wobble;
    // Brake the rider's correction, not the wind, joints or curve forces.
    const response = Math.min(1, dt * lean.railResponsePerSec);
    this.velocity += (drift - pull - this.velocity) * response;
    const target = steer * lean.maxTiltPerSec;
    const before = this.steerVelocity;
    if (lean.quickSteeringEnabled) {
      const reversing = target * before < 0;
      const rampSec = reversing ? lean.reverseSec : Math.abs(target) < Math.abs(before) ? lean.stopSec : lean.startSec;
      const delta = lean.maxTiltPerSec * dt / rampSec;
      this.steerVelocity += clamp(target - before, -delta, delta);
    } else {
      this.steerVelocity += (target - before) * response;
    }
    this.tilt += (this.velocity + this.steerVelocity) * dt;
    if (Math.abs(this.tilt) >= 1) {
      this.tilt = Math.sign(this.tilt);
      this.finish(false);
    }
    this.altitude = pipeTop + this.bump * 0.097;
    this.crouch = mix(this.crouch, 0.09 + this.bump * 0.24, dt * 8);
  }
  update(dt) {
    if (!this.moving) return;
    this.remainderSec += clamp(dt, 0, timing.maxCatchUpSec);
    const step = timing.physicsStepSec;
    while (this.remainderSec + timing.clockToleranceSec >= step) {
      this.previousZ = this.z;
      this.previousTilt = this.tilt;
      this.previousAltitude = this.altitude;
      this.remainderSec = Math.max(0, this.remainderSec - step);
      this.step(step);
    }
    if (!timing.fixedStepEnabled && this.remainderSec > 0) {
      this.step(this.remainderSec);
      this.remainderSec = 0;
    }
  }
  step(dt) {
    this.age += dt;
    this.bump = Math.max(0, this.bump - dt * timing.contactDecayPerSec);
    this.noticeTime -= dt;
    if (this.phase === 'runway') {
      const acceleration = this.upgrades.runway ? launch.upgradedAccelerationFtPerSec2 : launch.accelerationFtPerSec2;
      this.speed = Math.min(this.runwaySpeedLimit, this.speed + dt * (this.pushing ? acceleration : launch.coastFtPerSec2));
      const prev = this.z;
      this.z += this.speed * dt;
      if (Math.floor(prev / 4) < Math.floor(this.z / 4)) this.sound.plank();
      this.kick = Math.max(0, this.kick - dt * launch.kickDecayPerSec);
      this.crouch = mix(this.crouch, this.pushing ? 0.82 : 0.21, dt * launch.crouchResponsePerSec);
      if (this.progress > launch.autoOllieRatio) this.jump(true);
    } else if (this.phase === 'ollie') {
      this.z += this.speed * dt;
      const t = clamp((this.z - this.jumpStart) / (this.landing - this.jumpStart));
      this.altitude = pipeTop * t + launch.arcHeightFt * 4 * t * (1 - t);
      this.crouch = 0.44 + 0.38 * Math.sin(t * Math.PI);
      if (t >= 1) this.lock();
    } else if (this.phase === 'grind') {
      this.z += this.speed * dt;
      this.balance(dt, this.leanAt(this.age - dt / 2));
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
      this.finished = t > timing.summaryDelaySec;
    }
  }
}
