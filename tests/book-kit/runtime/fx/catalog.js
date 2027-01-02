// Every named effect. `kind`: once (plays out), loop (runs until stopped), beam (pos -> to),
// trail (follows an attachment), weather (fills the space around the camera).
// `size` is the characteristic radius or height in metres at scale 1, `dur` the default seconds.
// `params` lists effect-specific options beyond the common ones.

const T = {
  fire: `
candle loop 0.04 - | single candle flame, pos at the wick
candles loop 0.3 count,radius | cluster of candle flames
torch loop 0.35 smoke,embers | hand or wall torch
brazier loop 0.6 radius,smoke,embers | wide fire in a bowl
hearth loop 0.7 width,smoke | fireplace fire
campfire loop 0.6 radius,smoke,embers,bed | campfire with ember bed and smoke
bonfire loop 2 radius,height,smoke,embers | large stacked fire
fire loop 1 radius,height,area,smoke,embers | general fire over a disc or box
fire_wall loop 3 width,height | line of flame across dir
burning_ground loop 2 radius | low flames over the ground
burning_building loop 8 area,height,smoke | fire over a structure with a heavy plume
burning_wreck loop 1.5 radius,smoke | oily fire on wreckage
gas_flame loop 0.3 length | blue jet along dir
embers loop 1 radius,count | rising embers
smoulder loop 0.5 radius | glowing coals and thin smoke
heat_haze loop 1 radius,height | shimmering air
fire_burst once 1.5 1.2 radius | short bloom of flame
flamethrower loop 6 length,width | jet of fire along dir`,
  smoke: `
smoke_column loop 12 height,radius,opacity | tall dark column bending in wind
smoke loop 3 radius,height,opacity | general smoke source
chimney_smoke loop 6 height,radius | thin pale chimney smoke
smoke_plume loop 150 height,radius | distant battlefield or city plume
smoke_puff once 0.8 2 count,radius,opacity | single puff
smoke_screen once 4 10 radius | dense concealing cloud
incense loop 0.6 height | thin curling thread
steam_vent loop 2.5 speed,length,pulse | pressurised steam along dir
steam loop 2 radius,height | gentle rising steam
steam_puff once 1 1.5 count | burst of steam
breath once 0.3 1.4 - | cold breath vapour along dir
exhaust loop 1.5 - | vehicle exhaust
gas_leak loop 2 length | coloured gas jet`,
  dust: `
dust_burst once 2 3 radius,count | burst of dust
dust_puff once 0.6 1.5 count | small puff of dust
dust_ring once 3 2 radius | dust rolling outward over the ground
land_dust once 1 1.5 force | dust from a landing
footstep once 0.2 1 surface,force | footfall dust, splash or snow by surface
vehicle_dust loop 3 width | dust trail behind a vehicle
collapse_dust once 8 8 area | dust from a collapse
debris once 2 4 count,surface,speed | chunks of rubble
rock_fall once 4 4 area,count | falling rocks and dust
glass_shatter once 1 2.5 area,count | breaking glass
splinters once 0.6 1.5 count | flying wood splinters
ground_crack once 3 3 radius | cracking ground with debris
confetti once 2 4 count | paper confetti
feathers once 0.6 3 count | drifting feathers`,
  ambient: `
dust_motes loop 4 area,count | motes hanging in light
fireflies loop 6 area,count | blinking fireflies
spores loop 5 area,count | drifting glowing spores
flies loop 0.6 count,radius | buzzing insects
fog_bank loop 10 area,opacity | low drifting fog
mist loop 6 area,opacity | thin mist
light_shaft loop 8 length,radius,opacity | soft cone of light along dir or to
falling_leaves loop 5 area,count | leaves falling in a box
petals loop 5 area,count | drifting petals
sparkles loop 1 radius,count | twinkling glints`,
  weather: `
rain weather 30 - splashes,shelter | rain with splashes and ripples
storm weather 30 - splashes,shelter | heavy wind-driven rain and distant lightning
drizzle weather 24 - splashes,shelter | fine rain
snow weather 24 - shelter | falling snow
blizzard weather 24 - shelter | driving snow
spindrift weather 24 - - | snow blown along the ground
ash weather 24 - - | falling ash
ember_storm weather 24 - - | embers carried on the wind
sandstorm weather 30 - - | blowing sand
dust_storm weather 30 - - | blowing dust
motes weather 16 - - | ambient motes
leaves weather 20 - - | wind-blown leaves
firefly_field weather 24 - - | fireflies around the camera
spore_field weather 20 - - | spores around the camera
star_motes weather 40 - - | glinting motes
data_motes weather 20 - - | digital fragments
fog weather 30 - - | drifting fog around the camera
speed_lines weather 40 - speed | streaks rushing past along -dir`,
  weapons: `
muzzle_flash once 0.4 0.6 - | pistol or rifle flash along dir
muzzle_heavy once 2 1.5 - | cannon flash and smoke
muzzle_energy once 0.4 0.3 - | energy weapon flash
tracer once 2 0.3 to,speed,length | bullet tracer from pos to to
shell_casing once 0.03 3 - | ejected casing
impact once 0.5 1.5 surface | bullet impact chosen by surface
impact_stone once 0.5 1.5 - | chips, dust and a hole
impact_metal once 0.5 0.8 - | sparks and a dent
impact_wood once 0.5 1.2 - | splinters
impact_dirt once 0.7 1.8 - | spurt of soil
impact_flesh once 0.3 0.8 - | restrained hit
impact_glass once 0.4 1 - | glinting shards
impact_snow once 0.6 1.5 - | snow spray
impact_water once 0.6 1.2 - | small spout
blaster_impact once 0.8 1.5 surface | energy bolt hit with a cooling scorch
sparks once 1 1 count,speed,spread | burst of hot sparks
spark_shower loop 2 interval,speed | intermittent sparks from damage
rocket_trail trail 0.5 - - | smoke and flame behind a rocket`,
  blasts: `
explosion once 4 6 radius,debris,wave,mark | ground or air explosion
explosion_small once 1.5 3 radius | grenade
explosion_large once 12 10 radius,debris,wave,mark | heavy blast
explosion_air once 4 5 radius | mid-air burst
explosion_space once 10 4 radius | vacuum burst with debris
explosion_dirt once 5 7 radius | shell burst throwing soil
explosion_energy once 4 3 radius | coloured energy detonation
fireball once 3 4 radius | rolling fireball
shockwave once 6 1 radius,strength | pressure ring
emp once 10 2 radius | electromagnetic pulse
vehicle_damage loop 1.5 level | smoke, sparks and fire by level 0..1
hull_breach loop 3 level,length | venting gas and sparks on a spacecraft
nuke once 200 30 radius | distant colossal blast`,
  space: `
thrust loop 4 radius,length,throttle | engine plume along dir
thrust_ion loop 3 radius,length,throttle | blue ion drive
thrust_rocket loop 8 radius,length,throttle | chemical rocket with smoke
rcs once 1 0.6 - | attitude thruster puff
reentry loop 5 radius,length,throttle | re-entry plasma sheath
warp_in once 10 1.5 radius | arrival flash and streak
warp_out once 10 1.5 radius | departure streak
warp_tunnel loop 20 speed,length | tunnel of streaking light`,
  energy: `
laser beam 0.03 - width,to | thin laser beam
energy_beam beam 0.3 - width,to | thick energy beam
blaster_bolt once 0.1 0.5 to,speed,length | bolt flying from pos to to
plasma_bolt once 0.3 0.8 to,speed | slower plasma bolt
projectile loop 0.2 - radius | glowing projectile head to attach
lightning once 30 0.8 to,height,branches | strike from the sky at pos, or pos to to
arc beam 0.05 - to,count,width | electric arc
crackle loop 0.6 radius,count | crawling electricity
charge loop 0.5 radius,progress | energy gathering inward
flash once 2 0.4 - | burst of light
glow loop 0.5 radius,pulse | steady glow
light_pillar loop 10 radius,height | column of light
energy_ring once 4 0.8 radius | expanding ring
energy_burst once 1.5 1 count,speed | burst of glowing motes`,
  melee: `
sword_trail trail 1 - base,tip,width | arc swept between base and tip
trail trail 0.1 - width,life | ribbon behind a moving point
slash once 1.2 0.4 radius,arc | crescent slash
block_sparks once 0.8 0.8 count | parry sparks
hit once 0.5 0.5 - | melee hit
hit_heavy once 1.2 1 - | heavy melee hit
blood once 0.4 0.8 count | modest spray
blood_drip once 0.1 1 - | few drops`,
  magic: `
fire_cast once 0.6 0.8 - | fire gathering at the hand
fire_bolt once 0.4 0.8 to,speed | fire projectile
fire_impact once 2 2 radius | fire burst
fire_zone loop 3 radius | burning area
frost_cast once 0.6 0.8 - | frost gathering
frost_bolt once 0.4 0.8 to,speed | ice projectile
frost_impact once 2 2.5 radius | shattering ice and mist
frost_zone loop 3 radius | freezing ground
shock_cast once 0.6 0.6 - | crackling hand
shock_bolt beam 0.1 0.5 to | chain lightning
shock_impact once 1.5 1 radius | electric burst
shock_zone loop 3 radius | electrified ground
arcane_cast once 0.6 0.8 - | arcane sigils at the hand
arcane_bolt once 0.3 0.8 to,speed | arcane missile
arcane_impact once 1.5 1.2 radius | arcane burst
arcane_zone loop 3 radius | arcane circle
necrotic_cast once 0.6 0.8 - | dark gathering
necrotic_bolt once 0.4 0.8 to,speed | necrotic projectile
necrotic_impact once 1.5 1.8 radius | withering burst
necrotic_zone loop 3 radius | blighted ground
holy_cast once 0.6 0.8 - | golden gathering
holy_bolt once 0.4 0.8 to,speed | holy projectile
holy_impact once 2 1.5 radius | radiant burst
holy_zone loop 3 radius | consecrated ground
poison_cast once 0.6 0.8 - | venom gathering
poison_bolt once 0.4 0.8 to,speed | venom projectile
poison_impact once 1.5 2 radius | venom splash
poison_zone loop 3 radius | toxic cloud
heal once 1 2 radius,height | healing on a figure
heal_zone loop 3 radius | healing ground
drain beam 0.2 - to | life drawn from to toward pos
portal loop 1.5 radius | upright portal facing dir
runes loop 2 radius | rune circle on the ground
aura loop 1 radius,height | aura around a figure
telekinesis loop 1 radius | held object shimmer
summon once 1.5 2.5 radius | summoning circle and arrival
buff once 1 1.5 - | rising empowerment
pickup once 0.6 1 - | collected item
ward loop 1.2 radius | magical barrier`,
  tech: `
hologram_flicker once 1 1 object | glitch on a hologram
glitch once 1 0.6 area | local digital glitch
digital_dissolve once 1 1.5 object,area | object breaking into fragments
digital_build once 1 1.5 object,area | object assembling from fragments
force_field loop 2 radius,shape | shield bubble or dome
shield_hit once 0.8 0.8 radius,center | ripple where a shot meets a shield
shield_break once 2 1.5 radius | collapsing shield
scan once 6 1.5 radius | scanning sweep
teleport_out once 1 1.2 height,object | departure
teleport_in once 1 1.2 height,object | arrival
cloak once 1 1 object | shimmer into invisibility
dissolve once 1 1.5 object | burn-away dissolve of an object
materialize once 1 1.5 object | reverse dissolve`,
  water: `
splash once 1 1.8 - | splash on water
splash_big once 4 3 - | heavy splash
ripple once 1 2 radius,count | rings on water
wake loop 2 width,speed | wake behind a hull
spray loop 2 width | spray thrown up
bubbles loop 0.5 radius,count | rising bubbles
drip loop 0.1 interval,height | dripping water
waterfall_mist loop 4 width | mist at the foot of a fall
foam loop 2 radius | churning foam`,
  gameplay: `
telegraph once 3 1.5 shape,radius,length,width,angle,progress,style | warning area that fills over dur
marker loop 1 - shape,radius,style | selection or objective marker
zone loop 3 - shape,radius,style | persistent area`,
};

export const CATALOG = {};
for (const [group, rows] of Object.entries(T)) {
  for (const row of rows.trim().split('\n')) {
    const [head, desc] = row.split(' | ');
    const w = head.trim().split(/\s+/), name = w[0], kind = w[1], size = +w[2];
    const timed = kind === 'once' || (kind === 'beam' && !isNaN(+w[3]));
    const dur = timed ? +w[3] : Infinity, p = w[timed ? 4 : 3];
    CATALOG[name] = { name, group, kind, size, dur, loop: dur === Infinity, params: p === '-' ? [] : p.split(','), desc };
  }
}

// Names games already use.
export const ALIASES = {
  explode: 'explosion', boom: 'explosion', blast: 'explosion', burst: 'energy_burst', puff: 'dust_puff', dust: 'dust_puff',
  wave: 'energy_ring', ring: 'energy_ring', shock: 'shockwave', glow_at: 'flash', glowAt: 'flash', beam: 'energy_beam',
  bolt: 'shock_bolt', zap: 'arc', electric: 'crackle', muzzle: 'muzzle_flash', plume: 'smoke_plume', chimney: 'chimney_smoke',
  sparkle: 'sparkles', pillar: 'light_pillar', shaft: 'light_shaft', engine: 'thrust', engine_thrust: 'thrust',
  magic_portal: 'portal', shield: 'force_field', flame: 'fire', teleport: 'teleport_in', rubble: 'debris',
  ember: 'embers', mote: 'motes', stars: 'star_motes', data: 'data_motes', gossamer: 'motes', sleet: 'rain',
};
// Weather names that differ from the effect of the same name.
export const WEATHER_ALIASES = {
  embers: 'ember_storm', ember: 'ember_storm', fireflies: 'firefly_field', flies: 'firefly_field', spores: 'spore_field',
  dust: 'dust_storm', sand: 'sandstorm', sparkle: 'star_motes', sparkles: 'star_motes', petals: 'leaves', mist: 'fog',
};
export const resolve = n => (CATALOG[n] ? n : ALIASES[n] || null);
export const resolveWeather = n => { const r = WEATHER_ALIASES[n] || resolve(n); return CATALOG[r]?.kind === 'weather' ? r : null; };
