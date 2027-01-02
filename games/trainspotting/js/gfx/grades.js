// Screen treatments asked for with g.grade(). `motion` (0..1) is the player's comfort setting.
export function applyGrades(u, f, view) {
  const m = view.motion ?? 1, v = k => f[k] || 0;
  u.uFxA.value.set(v('haze'), v('fever') * (0.4 + 0.6 * m), v('drain'), v('freeze'));
  u.uFxB.value.set(v('warp') * m, v('underwater'), v('drunk') * (0.3 + 0.7 * m), v('mono'));
  u.uFxC.value.set(v('grain'), v('scope'));
}
