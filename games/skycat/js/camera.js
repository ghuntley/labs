import { tuning } from "./tuning.js";
import { blend } from "./flight.js";

// Follow the offset, not a point several metres behind a fast-moving cat.
// Shake is applied only to the rendered pose, never fed back into the rig.
export class ChaseCamera {
  orbitRad = 0;

  constructor(camera) {
    this.camera = camera;
    this.offset = camera.position.clone();
    this.target = camera.position.clone();
    this.look = camera.position.clone();
  }

  ramp(pos) {
    const c = this.camera, cfg = tuning.camera;
    this.offset.set(0, cfg.rampHeightM, -cfg.rampDistanceM);
    c.position.copy(pos).add(this.offset);
    c.lookAt(pos.x, pos.y + cfg.rampLookHeightM, pos.z);
    c.fov = cfg.baseFovDeg;
    c.updateProjectionMatrix();
  }

  update(dt, g, pos, speed01, reduced) {
    const c = this.camera, cfg = tuning.camera;
    if (g.state === "menu") {
      if (!reduced) this.orbitRad += dt * cfg.orbitRadPerSec;
      c.position.set(Math.sin(this.orbitRad) * 2.4 + 1.2, 1400.6, 8.8 + Math.cos(this.orbitRad) * 0.8);
      c.lookAt(0, 1399.7, 5.0);
      c.fov = cfg.menuFovDeg;
    } else if (g.phase === "ramp") {
      this.ramp(pos);
      return;
    } else {
      const canopy = g.phase === "canopy";
      const turn = reduced ? 0 : g.steerX;
      this.target.set(turn * cfg.turnOffsetM,
        canopy ? cfg.canopyHeightM : cfg.fallHeightM + (reduced ? 0 : speed01 * cfg.speedHeightM),
        canopy ? -cfg.canopyDistanceM : -cfg.fallDistanceM);
      const follow = blend(cfg.followPerSec, dt);
      if (cfg.enabled) {
        this.offset.lerp(this.target, follow);
        c.position.copy(pos).add(this.offset);
      } else {
        c.position.lerp(this.target.add(pos), follow);
      }
      this.look.set(-turn * cfg.turnLookM, canopy ? cfg.canopyLookHeightM : cfg.fallLookHeightM,
        canopy ? cfg.canopyLookAheadM : cfg.fallLookAheadM);
      c.lookAt(this.look.add(pos));
      if (!reduced) c.rotation.z += g.bankAngle * cfg.tiltRatio;

      const fx = tuning.effects;
      if (!reduced && g.shakeTimer > 0 && fx.shakeSec > 0) {
        const angle = (fx.shakeSec - g.shakeTimer) * fx.shakeHz * Math.PI * 2;
        const distance = fx.shakeM * (g.shakeTimer / fx.shakeSec) ** 2;
        c.position.x += Math.cos(angle) * distance;
        c.position.y += Math.sin(angle) * distance;
        g.shakeTimer = Math.max(0, g.shakeTimer - dt);
      }
      const fov = canopy ? cfg.canopyFovDeg : cfg.baseFovDeg + speed01 * cfg.speedFovDeg + g.momentum * cfg.momentumFovDeg;
      c.fov = reduced ? cfg.baseFovDeg : c.fov + (fov - c.fov) * blend(cfg.lensPerSec, dt);
    }
    c.updateProjectionMatrix();
  }
}
