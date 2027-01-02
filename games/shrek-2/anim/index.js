// Animator. PLACEHOLDER: the anim owner replaces it, keeping this interface.
export async function createAnim(R) {
  return {
    async preload(moves) {},
    has: () => true,
    bind(fig, actor) {
      const B = fig.bones, k = fig.scale; let ph = 0, t = Math.random() * 9;
      return {
        update(dt, a, ctx) {
          t += dt; const mv = Math.min(1, a.speed / (3 * a.k)); ph += dt * (4 + a.speed * 2.2 / a.k); const sw = Math.sin(ph) * 0.7 * mv, act = a.move && !a.move.ended ? Math.sin((Math.PI * a.move.t) / a.move.dur) : 0;
          fig.mouth(a.mouth, a.line?.viseme); fig.face({ [a.face]: a.faceW });
          if (fig.rig === 'biped' && B.upperarm_l) {
            const down = /^(lie|sleep|knocked_out)/.test(a.pose) || (a.move?.ended && /ko|knock|collapse|faint|launch|toss|flat|trip/.test(a.move.name)), sit = /^(sit|ride$|ride_g)/.test(a.pose);
            B.hips.position.y = fig.rest.hips.y + (down ? -0.8 * k : a.pose.startsWith('ride') && sit ? -0.9 * k : sit ? -0.45 * k : Math.abs(Math.cos(ph)) * 0.04 * mv * k);
            B.hips.rotation.x = down ? -1.5 : 0;
            B.thigh_l.rotation.x = sit ? -1.5 : sw; B.thigh_r.rotation.x = sit ? -1.5 : -sw; B.shin_l.rotation.x = B.shin_r.rotation.x = sit ? 1.5 : 0.1;
            B.upperarm_l.rotation.set(-sw * 0.8, 0, -1.3); B.upperarm_r.rotation.set(sw * 0.8 - act * 1.6 - (a.line ? 0.5 + Math.sin(t * 5) * 0.2 : 0), 0, 1.3);
            B.chest.rotation.x = Math.sin(t * 2) * 0.02 + act * 0.2;
          } else if (fig.rig === 'quad' && B.fleg1_l) {
            B.fleg1_l.rotation.x = B.bleg1_r.rotation.x = sw; B.fleg1_r.rotation.x = B.bleg1_l.rotation.x = -sw; B.head.rotation.x = a.mouth * 0.2 - act * 0.4;
            B.hips.position.y = fig.rest.hips.y * (/^(lie|sleep|knocked_out)/.test(a.pose) || !a.alive ? 0.35 : 1);
          }
        },
        reset() {}, dispose() {},
      };
    },
  };
}
