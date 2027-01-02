// Playback rules per sound. Anything unlisted uses DEFAULT.
//  g gain   n max simultaneous   j pitch jitter (0 = fixed)   p priority 0..3   r reverb send
//  ui: bypasses slow motion, ducking and reverb   fix: ignores slow-motion pitch   duck: dips the music
//  far: distance multiplier   floor: minimum gain at any distance   streak: rising pitch on repeats
//  gap: min seconds between starts   cuts: sounds this one silences   sweep: pans across the listener
//  hold: ignore repeats until this share of the playing copy has passed (for sounds that set pieces mash)
export const DEFAULT = { g: 1, n: 4, j: 0.05, p: 1, r: 1 };

const S = {};
const set = (names, o) => { for (const n of names.split(' ')) S[n] = { ...S[n], ...o }; };

set('ui_move ui_ok ui_back ui_error objective checkpoint success fail qte_ready qte_hit qte_miss', { ui: 1, j: 0, n: 2, p: 3, g: 0.7 });
set('ui_move', { g: 0.45 });
set('qte_hit', { streak: 1 });
set('step step_run', { n: 6, j: 0.08, p: 0, g: 0.6, r: 0.7 });
set('cloth jump roll', { n: 3, p: 0, g: 0.7, j: 0.08 });
set('land land_hard body_fall', { n: 3, g: 0.9 });
set('whoosh whoosh_heavy', { n: 4, j: 0.1, g: 0.75, r: 0.5 });
set('punch punch_heavy kick kick_heavy block parry bone', { n: 4, j: 0.07, p: 2, r: 0.8 });
set('punch_heavy kick_heavy ko', { duck: 0.5, p: 2 });
set('grunt hurt', { n: 2, j: 0.06, g: 0.75, gap: 0.18 });
set('grunt', { gap: 0.35 });
set('ko', { n: 2, g: 0.75, gap: 0.25 });
set('pistol deagle smg rifle shotgun minigun', { n: 6, j: 0.04, p: 2, far: 2.2, r: 1.3, g: 0.85 });
set('smg', { g: 0.55, n: 5, gap: 0.05 }); set('rifle', { g: 0.6, n: 5, gap: 0.05 }); set('minigun', { g: 0.6, n: 5, gap: 0.05, j: 0.03, far: 4 }); set('deagle shotgun', { g: 1, duck: 0.4 });
set('minigun_spin reload cock dry_fire', { n: 2, g: 0.8 });
set('shell', { n: 4, p: 0, g: 0.45, j: 0.12, gap: 0.05 });
set('ricochet bullet_by', { n: 3, j: 0.12, g: 0.7, gap: 0.06 });
set('bullet_slow', { n: 4, j: 0.1, fix: 1, p: 3, g: 0.9, sweep: 1 });
set('impact_concrete impact_metal impact_wood impact_glass impact_flesh', { n: 3, j: 0.1, p: 1, g: 0.65, gap: 0.05 });
set('glass_break wall_break wood_break debris', { n: 3, p: 2, far: 1.5 });
set('explosion explosion_big crash', { n: 3, p: 3, duck: 1, far: 3, j: 0.05 });
set('rumble thunder', { n: 2, p: 2, far: 4, r: 0.4 });
set('slow_in slow_out heartbeat breath sting boom_low riser whoosh_cine freeze', { fix: 1, j: 0, n: 2, p: 3, r: 0.3 });
set('heartbeat breath', { g: 0.8, r: 0, j: 0.03 });
set('breath', { hold: 0.8, n: 1 });
set('riser', { n: 1 });
set('sting boom_low', { duck: 0.6 });
set('phone_ring cell_ring', { n: 1, j: 0, p: 3, far: 2.5, floor: 0.3 });
set('phone_pickup phone_hangup dial modem typing beep click monitor_beep flatline elevator_ding metal_detector', { n: 2, j: 0.02, g: 0.8 });
set('typing', { j: 0.06, g: 0.7, n: 1, hold: 0.85 });
set('phone_pickup', { cuts: ['phone_ring', 'cell_ring'] });
set('phone_hangup', { cuts: ['dial', 'modem'] });
set('radio_click', { fix: 1, g: 0.5, r: 0, n: 1 });
set('glitch jack_in jack_out download morph code mirror spoon', { n: 2, j: 0.03, p: 2, fix: 1, r: 0.6 });
set('glitch', { gap: 0.25, g: 0.85 }); set('spoon', { hold: 0.4 }); set('download', { hold: 0.4 });
set('door_open door_close door_kick knock lock lever', { n: 3, g: 0.85 });
set('alarm', { n: 1, j: 0, g: 0.7, far: 3, floor: 0.2 });
set('emp takeoff', { n: 2, j: 0, p: 3, duck: 1, fix: 1, far: 5 });
set('emp', { n: 1, gap: 1.2 });   // one discharge per firing, however it is cued
set('flatline', { n: 1, j: 0 }); set('monitor_beep', { cuts: ['flatline'] });
set('zap sentinel sentinel_attack laser_cut servo cable_snap', { n: 3, p: 2, far: 2 });
set('sentinel sentinel_attack', { far: 4, duck: 0.6, p: 3 });
set('splash goo gulp glass_clink', { n: 3, g: 0.8, j: 0.08 });
set('splash', { gap: 0.12 });
set('car_pass car_door engine skid train train_brake heli', { n: 2, far: 3, p: 2 });
set('lightning_rifle', { n: 2, p: 3, duck: 0.7, far: 3 });
set('bullets_drop', { n: 2, fix: 1, p: 2, gap: 0.6 });
set('loop_fire loop_steam loop_rain loop_electric loop_water loop_wind loop_flies', { n: 4, j: 0.03, g: 0.5, p: 0, far: 0.6, r: 0.5 });

export const ALIAS = { dual_pistol: 'pistol', dual_smg: 'smg', gun: 'pistol', shot: 'pistol', hit: 'punch', hit_heavy: 'punch_heavy', glass_shatter: 'glass_break',
  agent_morph: 'morph', lightning: 'thunder', electric: 'zap', sonic_boom: 'boom_low', footstep: 'step', shockwave: 'boom_low', code_burst: 'code', fists: 'punch' };

const R = {};
export const rule = n => R[n] || (S[n] ? (R[n] = { ...DEFAULT, ...S[n] }) : DEFAULT);

// Looping beds attached to persistent visual emitters (g.emit).
export const EMITTER_LOOPS = { fire: 'loop_fire', steam: 'loop_steam', rain: 'loop_rain', sprinkler: 'loop_rain', electric_arc: 'loop_electric',
  waterfall: 'loop_water', flies: 'loop_flies', wind_debris: 'loop_wind' };
// Emitters already covered by the ambience bed.
export const EMITTER_COVERED = { rain: ['rain', 'storm', 'sprinklers'], sprinkler: ['sprinklers'], wind_debris: ['wind_high', 'wasteland', 'storm'] };

// Spot sounds scattered over an ambience bed: [sound, gain]
export const SPOTS = {
  city_night: [['car_pass', 0.25], ['amb_siren', 0.3], ['amb_dog', 0.15]],
  city_day: [['car_pass', 0.3], ['amb_horn', 0.25], ['amb_siren', 0.15]],
  storm: [['thunder', 0.6]],
  rain: [['thunder', 0.25]],
  hotel: [['amb_creak', 0.35], ['door_close', 0.15]],
  room: [['amb_creak', 0.2]],
  apartment: [['amb_creak', 0.2], ['amb_siren', 0.08]],
  office: [['amb_phone', 0.2], ['typing', 0.2]],
  ship: [['amb_clank', 0.3], ['servo', 0.2], ['beep', 0.12], ['amb_steam', 0.2]],
  ship_alarm: [['amb_clank', 0.35], ['zap', 0.2]],
  sewer: [['amb_drip', 0.5], ['amb_clank', 0.25]],
  pod_field: [['thunder', 0.35], ['servo', 0.3], ['zap', 0.2]],
  wasteland: [['thunder', 0.4]],
  dojo: [['amb_chime', 0.25], ['amb_creak', 0.15]],
  restaurant: [['glass_clink', 0.3]],
  lobby: [['elevator_ding', 0.15]],
  subway: [['amb_drip', 0.3], ['amb_clank', 0.2]],
  market: [['amb_horn', 0.15], ['glass_clink', 0.2]],
  code: [['glitch', 0.15], ['code', 0.2]],
  wind_high: [['amb_gust', 0.4]],
};

// Effects decoded ahead of use, so the first press or hit costs nothing.
export const WARM_UI = ['ui_move', 'ui_ok', 'ui_back'];
export const WARM_PLAY = ['step', 'step_run', 'whoosh', 'whoosh_heavy', 'punch', 'punch_heavy', 'kick', 'kick_heavy', 'block', 'pistol', 'impact_concrete', 'impact_flesh', 'cloth', 'radio_click', 'objective', 'qte_ready', 'qte_hit', 'slow_in'];

// Music cues fetched ahead for each chapter, earliest first.
export const CHAPTER_MUSIC = {
  trace: ['title', 'mystery', 'tension'], rooftops: ['chase', 'bullet_time', 'tension'], 'white-rabbit': ['mystery', 'wonder', 'club'],
  metacortex: ['noir', 'mystery', 'tension'], interrogation: ['dread', 'tension', 'action'], 'adams-street': ['mystery', 'noir', 'tension'],
  'red-pill': ['mystery', 'wonder', 'dread'], pod: ['dread', 'wonder', 'tension'], neb: ['mystery', 'ship'], construct: ['mystery', 'wasteland', 'tension'],
  dojo: ['ship', 'training', 'dojo'], jump: ['wonder', 'training', 'action'], 'red-dress': ['noir', 'tension'], sentinel: ['tension', 'stealth', 'dread'],
  cypher: ['noir', 'betrayal', 'ship'], 'back-in': ['ship', 'mystery', 'wonder'], oracle: ['oracle', 'sorrow', 'mystery'], ambush: ['noir', 'tension', 'dread'],
  walls: ['dread', 'stealth', 'action'], unplugged: ['noir', 'tension', 'chase'], plan: ['dread', 'sorrow', 'tension'], lobby: ['tension', 'lobby', 'action'],
  'bullet-time': ['action', 'tension', 'action_big'], helicopter: ['rescue', 'tension', 'action_big'], subway: ['tension', 'sorrow', 'dread'],
  chase: ['tension', 'dread', 'chase'], 'fire-escape': ['chase', 'dread', 'action_big'], 'the-one': ['death', 'sorrow', 'rebirth'], flight: ['finale'],
  barks: ['dojo', 'action'],
};
