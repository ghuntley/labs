// What the world sounds like without being asked: emitters, vehicles.
// Emitter -> [loop clip, gain] or [clip, gain, 'wide'] for weather that fills the stage.
export const EMITTERS = {
  fire: ['amb_fire', 0.7], torch: ['amb_fire', 0.25], embers: ['amb_fire', 0.3], waterfall: ['amb_waterfall', 0.9], cauldron: ['amb_bubbles', 0.6],
  bubbles: ['amb_bubbles', 0.35], lava_bubbles: ['amb_lava', 0.6], potion_flow: ['amb_flow', 0.5], milk_pour: ['amb_flow', 0.6], steam: ['amb_steam', 0.4],
  drip: ['amb_drip', 0.5], flies: ['amb_flies', 0.4], magic_aura: ['amb_magic', 0.35], fairies: ['amb_magic', 0.25], sea_spray: ['amb_surf', 0.4],
  rain: ['amb_rain', 0.6, 'wide'], blizzard: ['amb_wind', 0.6, 'wide'], sand_blow: ['amb_wind', 0.35, 'wide'], fireworks: ['firework', 0.5, 'spot'],
};
// Ambiences that already contain an emitter's sound.
export const COVERED = { amb_rain: /rain|storm/, amb_wind: /wind|blizzard|desert|storm/, amb_lava: /lava/, amb_surf: /beach/, amb_magic: /magic/, amb_steam: /factory/ };

export const vehicle = p => {
  const k = `${p.model || ''} ${p.kind || ''} ${p.id || ''}`.toLowerCase();
  if (/fairy/.test(k) && /arr-fairy|carriage|coach/.test(k)) return 'fly';
  if (/carriage|coach|limo|wagon|(arr|pot|bal)[-_]onion|(^|[\s_-])cart($|[\s_\d-])|chariot|buggy/.test(k) && !/sign|wheel_?$/.test(k)) return /cart/.test(k) ? 'cart' : 'roll';
  return null;
};

// Sounds that push the music down for a moment.
export const BIG = /^(explosion|explosion_big|roar|roar_giant|dragon_roar|thunder|boom_low|sting|sting_drama|sting_comic|record_scratch|fanfare|fanfare_fail|success|fail|secret|transform|crash|wall_break|giant_step|crowd_gasp)$/;
// Interface sounds: dry, unplaced, audible while paused.
export const UI = /^(ui_|prompt_|objective|checkpoint|success|fail|secret|tick|coin|pickup)/;
// Pitched cues that follow the key of the music.
export const TUNED = /^(coin|pickup|prompt_hit|prompt_ready|objective|checkpoint)$/;
// Signature sounds never vary.
export const FIXED = /^(ui_|prompt_|objective|checkpoint|success|fail|secret|coin|pickup|sting|fanfare|music_box|clock_chime|cuckoo|record_scratch|riser|boom_low|slow_|cash|intercom|rewind|alarm)/;
