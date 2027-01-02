// How much secondary motion each family of keyed clips gets.
const ARM = { handL: [0], foreArmL: [0], handR: [1], foreArmR: [1] };

export function feelFor(name, group, m) {
  if (m.feel !== undefined) return m.feel;
  if (m.loop || m.gun || m.add === 2) return null;
  const keep = m.hits || [];
  switch (group) {
    case 'strikes': return { k: 1, keep, pin: ARM[m.limb] || [], arms: [0.8, 0.8], freq: 20, zeta: 0.5, head: 0.35, spine: 0.35, hips: 0.3, armMax: 0.05 };
    case 'react':
      if (/^(hit|stagger|guard_break)/.test(name)) return { k: 1.2, arms: [1.2, 1.2], own: 0.6, freq: 15, zeta: 0.4, head: 0.8, spine: 0.5, hips: 0.4, armMax: 0.1, headMax: 0.3 };
      if (/^(block|parry|dodge|duck|sway)/.test(name)) return { k: 0.8, arms: [0.5, 0.5], freq: 20, zeta: 0.5, head: 0.4, spine: 0.4, hips: 0.4 };
      if (/^(knockdown|launched|death)/.test(name)) return { k: 1, arms: [1.2, 1.2], own: 0.5, freq: 13, zeta: 0.45, head: 0.7, spine: 0.3, hips: 0, armMax: 0.1 };
      if (/get_up|kip_up/.test(name)) return { k: 0.7, arms: [0.6, 0.6], freq: 14, head: 0.5, hips: 0.2 };
      return null;
    case 'pairs':
      if (/_v$/.test(name)) return { k: 0.9, after: (m.keep || [0]).at(-1), arms: [0.8, 0.8], freq: 15, zeta: 0.45, head: 0.6, spine: 0.3, hips: 0, armMax: 0.08 };
      return { k: 0.7, after: keep.at(-1) ?? 0, arms: [0.5, 0.5], freq: 18, zeta: 0.5, head: 0.4, spine: 0.25, hips: 0.2 };
    case 'stunts':
      if (/spasm|electro|rise|agent_dodge|matrix_dodge|one_inch/.test(name)) return null;
      if (m.hits?.length) return { k: 0.8, keep, pin: m.hits.length > 1 ? [0, 1] : ARM[m.limb] || [], arms: [0.7, 0.7], freq: 18, zeta: 0.5, head: 0.35, spine: 0.3, hips: m.air ? 0 : 0.3 };
      if (/thrown|wall_slam|stumble/.test(name)) return { k: 1, arms: [1.1, 1.1], freq: 14, zeta: 0.45, head: 0.7, spine: 0.4, hips: 0.2, armMax: 0.1 };
      if (/^(land|jump|leap|dive|roll|vault|slide|backflip|taunt|windup|power_up|burst_out|stop_bullets|takeoff)/.test(name)) return { k: 0.7, arms: /stop_bullets|vault/.test(name) ? [0.5, 0.2] : [0.7, 0.7], freq: 15, zeta: 0.5, head: 0.5, spine: 0.35, hips: m.air ? 0 : 0.35 };
      return null;
    case 'gesture':
      if (m.mask || m.meet || m.pair || m.sip || /glasses|drink|eat|swallow|phone|facepalm|wipe|earpiece|look_hands|salute|inspect/.test(name)) return { k: 0.5, arms: [0, 0], freq: 12, zeta: 0.6, head: 0.35, spine: 0.2, hips: 0 };
      if (/startle|recoil|shove|throw|kick_door|headbutt|collapse|stumble|vomit|cheer/.test(name)) return { k: 1, keep, pin: ARM[m.limb] || [], arms: [0.9, 0.9], freq: 14, zeta: 0.5, head: 0.6, spine: 0.4, hips: 0.35 };
      if (/lie_down|bed_up|chair_up|wake|emerge|pickup|pull_plug|open_door/.test(name)) return { k: 0.6, arms: [0, 0], freq: 12, zeta: 0.6, head: 0.45, spine: 0.2, hips: 0 };
      return { k: 0.8, arms: [0.6, 0.6], own: 0.5, freq: 12, zeta: 0.6, head: 0.4, spine: 0.25, hips: 0.2, armMax: 0.04 };
    default: return null;
  }
}
