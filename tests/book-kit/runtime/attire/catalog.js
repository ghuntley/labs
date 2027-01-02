// Catalogue of everything attire can make. Ids are stable. `ready` marks what has been built;
// the rest is planned for the full delivery. tools/attire/catalog.mjs exports this as JSON.

// Hairstyles: id | texture | length | tags
const HAIR = `
buzz|straight|shaved|any military
fade|straight|short|m modern
crop|straight|short|m modern
crop_messy|wavy|short|any modern
side_part|straight|short|m classic
slick_back|straight|short|m classic
quiff|wavy|short|m modern
crew|straight|short|m military
pixie|straight|short|f modern
caesar|straight|short|m classical
undercut|straight|short|any cyber
mohawk|straight|medium|any cyber
bob|straight|chin|f classic
bob_fringe|straight|chin|f modern child
bob_wavy|wavy|chin|f period
lob|wavy|shoulder|f modern
shoulder_straight|straight|shoulder|any
shoulder_wavy|wavy|shoulder|any medieval
long_straight|straight|long|f
long_wavy|wavy|long|f
waist_straight|straight|waist|f fantasy
long_m|wavy|long|m medieval
ponytail|straight|long|f child
ponytail_low|wavy|long|any
pigtails|straight|long|child
bun|straight|updo|f
bun_low|straight|updo|f period
topknot|straight|updo|any
chignon|wavy|updo|f victorian
updo_court|curly|updo|f court
finger_waves|wavy|chin|f 1920s
victory_rolls|wavy|chin|f 1940s
bouffant|wavy|updo|f 1960s
shag|wavy|shoulder|any 1970s
braid|straight|long|any child
braids_twin|straight|long|any child medieval
braid_crown|straight|updo|f medieval
curls_short|curly|short|any
curls_long|curly|long|f
coils_short|coily|short|any
afro|coily|medium|any
afro_puff|coily|updo|f child
locs|coily|long|any
locs_short|coily|chin|any
cornrows|coily|long|any
box_braids|coily|long|f
receding|straight|short|m old
balding|straight|short|m old
thinning_f|wavy|chin|f old
wig_powdered|curly|updo|any court
bowl|straight|short|child
cadet_crop|straight|short|any child scifi
mop_90s|wavy|chin|any teen 1990s
curtains_90s|straight|short|teen 1990s
scrunchie_pony|wavy|long|f teen 1990s
braids_school|straight|shoulder|child teen
space_buns|straight|updo|teen
curls_teen|curly|chin|any teen
locs_tied|coily|updo|any teen
cyber_asym|straight|chin|any cyber
curls_gold|curly|short|m
mane_wild|wavy|long|any
mane_lion|wavy|shoulder|any
spiked|straight|short|any
tied_back|straight|long|any
locs_spiky|coily|short|any
punk_spikes|straight|medium|any cyber
sunburst|straight|medium|any cyber
perm_80s|curly|chin|any 1980s
updo_sticks|straight|updo|f
curls_wild|curly|chin|any
set_60s|wavy|chin|f 1960s
bob_tousled|wavy|chin|any child
crop_boy|straight|short|m child
shaggy_overgrown|wavy|short|any teen child
topknot_sparse|straight|updo|f old
long_grey|straight|long|f old
unkempt|wavy|shoulder|any
`;

const BEARDS = `
stubble|stubble
beard_short|short boxed beard
beard_full|full beard
beard_long|long beard
beard_braided|braided long beard
beard_wild|unkempt beard
goatee|goatee with moustache
chinstrap|chinstrap
mutton_chops|mutton chops
moustache|chevron moustache
moustache_handlebar|handlebar moustache
moustache_pencil|pencil moustache
moustache_walrus|walrus moustache
van_dyke|van dyke
moustache_droop|long drooping moustache
`;


// Garments by setting. Each line: setting | slot | ids.
const WEAR = `
modern|top|tshirt shirt_button shirt_flannel polo blouse tank sweater sweater_turtle hoodie cardigan
modern|bottom|jeans chinos trousers_suit shorts skirt_pencil skirt_midi leggings joggers
modern|outer|jacket_field jacket_denim jacket_leather jacket_bomber blazer coat_wool trenchcoat vest_puffer
modern|full|dress_summer dress_evening dress_knit
modern|acc|tie scarf_knit apron labcoat
period|top|shirt_collarless blouse_high waistcoat vest_knit sweater_cable
period|bottom|trousers_high skirt_long skirt_pleated skirt_a knickerbockers trousers_flared
period|outer|jacket_tweed coat_chesterfield jacket_newsboy coat_swing
period|full|dress_1920s dress_1940s dress_1950s dress_pinafore playsuit
military|top|tunic_1940s jacket_m43 shirt_service shirt_combat
military|bottom|trousers_1940s trousers_cargo breeches_riding
military|outer|greatcoat_1940s jacket_tanker vest_tactical vest_flak coat_officer
military|acc|webbing_1940s belt_sam_browne holster_belt holster_thigh kneepads pack_field
medieval|top|tunic tunic_long chemise jerkin_leather gambeson doublet
medieval|bottom|hose trousers_loose skirt_peasant
medieval|outer|cloak cloak_short cape_shoulder surcoat tabard mantle_fur
medieval|full|gown_medieval kirtle
medieval|armour|mail_shirt mail_coif plate_cuirass plate_pauldrons plate_arms plate_legs plate_gauntlets plate_sabatons plate_gorget plate_tassets leather_cuirass leather_bracers leather_pauldrons
monastic|full|robe_monk robe_avout robe_scholar robe_wizard
monastic|outer|cowl scapular hood_up hood_down
monastic|acc|cord_belt sash
classical|full|toga chiton peplos stola tunic_roman
classical|outer|himation palla paludamentum
classical|acc|belt_cord fibula
court|top|coat_court bodice_court shirt_ruffled doublet_court
court|bottom|breeches_court skirt_court trousers_court
court|outer|cape_court mantle_ermine stole
court|full|gown_court gown_imperial robe_imperial robe_mandarin
victorian|top|shirt_victorian blouse_victorian waistcoat_victorian bodice_victorian
victorian|bottom|trousers_victorian skirt_bustle skirt_edwardian
victorian|outer|frock_coat tailcoat jacket_norfolk coat_ulster capelet
victorian|full|gown_victorian dress_edwardian
victorian|acc|cravat shawl
arctic|top|parka_fur parka_down tunic_hieb sweater_arctic
arctic|bottom|trousers_fur trousers_snow breeches_hieb
arctic|acc|mittens scarf_arctic gaiters
scifi|top|tunic_scifi jacket_flight shirt_crew
scifi|bottom|trousers_scifi trousers_flight
scifi|full|jumpsuit_flight jumpsuit_crew suit_eva suit_pressure bodysuit_scifi
scifi|armour|hardsuit_under hardsuit_torso hardsuit_arms hardsuit_legs hardsuit_pack hardsuit_heavy
scifi|acc|pack_eva belt_utility
worker|full|coveralls overalls rags_tunic fry_suit
worker|top|shirt_work vest_hivis shirt_ragged
worker|bottom|trousers_work trousers_ragged
worker|acc|belt_tool apron_leather
cyber|top|jacket_cyber jacket_moto vest_cyber top_mesh hoodie_tech
cyber|bottom|trousers_tech trousers_leather shorts_cyber
cyber|outer|coat_cyber duster_cyber
cyber|acc|harness_cyber collar_led arm_sleeve
teen|top|tshirt_90s shirt_flannel_open windbreaker_90s jacket_varsity sweater_school shirt_school tunic_cadet jacket_cadet jacket_future top_future
teen|bottom|jeans_baggy trousers_school skirt_school trousers_cadet trousers_future shorts_cargo
teen|full|coverall_cadet suit_flash coverall_courier coverall_miner dress_school jumpsuit_future
teen|armour|flash_pads armour_cadet_torso armour_cadet_limbs gambeson_cadet
teen|head|helmet_flash helmet_cadet
teen|gear|belt_cadet pack_school
teen|feet|boots_flash shoes_hightop
teen|outer|cloak_cadet
scifi|top|tunic_gold
classical|armour|lorica pteruges
classical|head|helmet_galea
modern|top|sweatshirt windbreaker
modern|bottom|sweatpants
modern|full|scrubs pajamas bathrobe
modern|acc|headset badge skullcap_device
period|top|blouse_80s
period|full|dress_house smock
military|top|shirt_police shirt_security
military|full|uniform_conductor
military|outer|coat_turnout
military|armour|armour_riot
military|head|helmet_riot
medieval|outer|cloak_pelt cloak_tattered
medieval|head|hood_pelt
medieval|armour|greaves
monastic|full|habit_nun cassock robe_sheet robe_witch
monastic|head|hat_witch veil_nun
court|full|gown_flowing kimono
court|bottom|hakama
court|head|turban
scifi|outer|coat_officer_scifi
scifi|full|robe_scifi
scifi|armour|armour_ceremonial armour_ceremonial_limbs suit_armoured
scifi|feet|boots_grav
scifi|head|laurel
worker|acc|headband harness_work
worker|full|suit_survival coat_chef
cyber|acc|goggles_wrap goggles_slit rig_wearable collar_airbag
cyber|full|coverall_rider
teen|top|tunic_cadet_formal
teen|full|frysuit_teen pajamas_child sleeper_footed dressing_gown tunic_fur_child
teen|bottom|trousers_corduroy
teen|armour|armour_cadet_ceremonial armour_cadet_ceremonial_limbs pads_sport
teen|feet|boots_grav_cadet
teen|outer|cloak_pelt_cadet
any|base|base_modest
any|feet|shoes_sneaker shoes_oxford shoes_heel shoes_flat boots_work boots_combat boots_riding boots_leather boots_fur boots_scifi sandals sabatons shoes_loafer boots_wellington
any|hands|gloves_leather gloves_work gloves_knit gloves_long gloves_tactical gloves_scifi
any|head|hat_cap hat_beanie hat_fedora hat_bowler hat_top hat_cloche hat_straw hat_wide hat_fur hat_peaked cap_garrison cap_kepi helmet_m1 helmet_brodie helmet_tactical helmet_knight helmet_nasal helmet_roman helmet_flight helmet_hardsuit helmet_eva circlet crown tiara wreath headscarf bandana hat_trucker hat_cowboy scarves_layered
any|face|glasses_round glasses_rect glasses_sun goggles mask_cloth mask_gas mask_half eyepatch visor_cyber mask_demon glasses_thick goggles_up
any|jewel|necklace pendant earrings bracelet ring brooch amulet
any|gear|belt_leather belt_wide belt_sash pouches backpack satchel quiver scabbard holster bandolier scabbard_back briefcase satchel_paper
`;

// Outfits: id | setting | items
const OUTFITS = `
casual_jacket|modern|jacket_field tshirt jeans belt_leather boots_work
casual_hoodie|modern|hoodie jeans shoes_sneaker
casual_summer|modern|dress_summer sandals
business_suit|modern|blazer shirt_button tie trousers_suit shoes_oxford
business_skirt|modern|blouse skirt_pencil shoes_heel
street_winter|modern|coat_wool sweater chinos scarf_knit boots_work
scientist|modern|labcoat shirt_button chinos shoes_oxford
civilian_1920s|period|jacket_tweed waistcoat shirt_collarless trousers_high shoes_oxford
civilian_1940s_f|period|dress_1940s shoes_heel
civilian_1960s|period|shirt_button trousers_high shoes_oxford
child_period|period|sweater_cable knickerbockers shoes_oxford
uniform_1940s|military|tunic_1940s trousers_1940s webbing_1940s boots_combat helmet_m1
officer_1940s|military|coat_officer breeches_riding belt_sam_browne boots_riding hat_peaked
infantry_modern|military|shirt_combat trousers_cargo vest_tactical kneepads gloves_tactical boots_combat helmet_tactical
peasant|medieval|tunic trousers_loose belt_leather boots_leather
ranger|medieval|jerkin_leather tunic trousers_loose leather_bracers cloak hood_down boots_leather
man_at_arms|medieval|gambeson mail_shirt surcoat trousers_loose boots_leather helmet_nasal
plate_knight|medieval|gambeson mail_shirt plate_cuirass plate_gorget plate_pauldrons plate_arms plate_gauntlets plate_legs plate_sabatons plate_tassets tabard cloak belt_leather
noble_medieval|medieval|gown_medieval circlet
monk|monastic|robe_monk hood_up cord_belt sandals
avout|monastic|robe_avout cord_belt sandals
senator|classical|toga tunic_roman sandals
chiton_classical|classical|chiton himation belt_cord sandals
courtier|court|coat_court shirt_ruffled breeches_court cape_court shoes_heel
empress|court|gown_imperial mantle_ermine crown
gentleman_victorian|victorian|frock_coat waistcoat_victorian shirt_victorian cravat trousers_victorian shoes_oxford hat_top
lady_victorian|victorian|gown_victorian gloves_long
parka_arctic|arctic|parka_fur trousers_fur mittens boots_fur scarf_arctic
crew_scifi|scifi|tunic_scifi trousers_scifi boots_scifi
pilot|scifi|jumpsuit_flight belt_utility gloves_scifi boots_scifi
hardsuit|scifi|hardsuit_under hardsuit_torso hardsuit_arms hardsuit_legs hardsuit_pack helmet_hardsuit
eva|scifi|suit_eva pack_eva helmet_eva gloves_scifi boots_scifi
worker|worker|coveralls belt_tool gloves_work boots_work
miner|worker|fry_suit belt_tool boots_work
vagrant|worker|shirt_ragged trousers_ragged cord_belt
street_cyber|cyber|jacket_cyber top_mesh trousers_tech harness_cyber boots_combat visor_cyber
courier_cyber|cyber|bodysuit_scifi jacket_moto gloves_tactical boots_scifi
gold_uniform|scifi|tunic_gold trousers_scifi belt_wide boots_riding cape_shoulder
legionary|classical|tunic_roman lorica pteruges belt_leather sandals helmet_galea
cadet_scifi|teen|tunic_cadet trousers_cadet belt_cadet boots_scifi
cadet_fatigue|teen|coverall_cadet belt_cadet boots_scifi
flash_suit|teen|suit_flash flash_pads helmet_flash gloves_scifi boots_flash
courier_teen|teen|coverall_courier gloves_work boots_work backpack
miner_teen|teen|coverall_miner belt_tool gloves_work boots_work
armour_teen|teen|gambeson_cadet trousers_loose armour_cadet_torso armour_cadet_limbs cloak_cadet boots_leather
casual_90s|teen|tshirt_90s shirt_flannel_open jeans_baggy shoes_hightop
casual_90s_sport|teen|windbreaker_90s tshirt_90s shorts_cargo shoes_hightop pack_school
school_uniform|teen|shirt_school sweater_school trousers_school shoes_oxford
school_uniform_skirt|teen|shirt_school sweater_school skirt_school shoes_flat
casual_future|teen|jacket_future top_future trousers_future shoes_sneaker
future_jumpsuit|teen|jumpsuit_future shoes_sneaker
detective|modern|trenchcoat blazer shirt_button trousers_suit shoes_oxford
police|military|shirt_police trousers_cargo holster_belt boots_combat badge
security|military|shirt_security trousers_cargo shoes_oxford badge
firefighter|military|coat_turnout trousers_cargo boots_combat gloves_work
conductor|military|uniform_conductor hat_peaked shoes_oxford
surgeon|modern|scrubs shoes_sneaker
home_night|modern|pajamas bathrobe
riot_guard|military|armour_riot helmet_riot gloves_tactical boots_combat holster_belt
ceremonial_armour|scifi|armour_ceremonial armour_ceremonial_limbs boots_grav cape_shoulder laurel
miner_sealed|worker|fry_suit harness_work gloves_work boots_work headband
samurai|court|kimono hakama sash sandals scabbard_back
nun|monastic|habit_nun veil_nun shoes_flat
priest|monastic|cassock shoes_oxford
witch|monastic|robe_witch hat_witch boots_leather
housewife_1960s|period|dress_house apron shoes_flat
rider_armoured|cyber|suit_armoured collar_airbag gloves_tactical boots_scifi
cadet_formal|teen|tunic_cadet_formal trousers_cadet belt_cadet boots_riding
cadet_winter|teen|tunic_cadet trousers_cadet armour_cadet_torso leather_bracers cloak_pelt_cadet boots_fur
cadet_ceremonial|teen|armour_cadet_ceremonial armour_cadet_ceremonial_limbs boots_grav_cadet cloak_cadet
miner_sealed_teen|teen|frysuit_teen harness_work gloves_work boots_work headband
courier_skater|teen|coverall_courier pads_sport goggles_up shoes_hightop
child_1960s|teen|sweater_cable trousers_corduroy shoes_sneaker
child_1960s_skirt|teen|cardigan blouse skirt_a shoes_flat
child_bedtime|teen|pajamas_child dressing_gown
child_winter|teen|tunic_fur_child trousers_fur boots_fur mittens
modest_base|any|base_modest
`;

// Items a figure under 18 may wear. Everything in the `teen` setting qualifies; nothing else does unless listed.
const MINOR = `tshirt shirt_button shirt_flannel polo blouse sweater sweater_turtle hoodie cardigan jeans chinos trousers_suit shorts skirt_midi joggers
jacket_field jacket_denim jacket_bomber blazer coat_wool vest_puffer dress_summer dress_knit tie scarf_knit apron labcoat
shirt_collarless blouse_high waistcoat vest_knit sweater_cable trousers_high skirt_long skirt_pleated skirt_a knickerbockers trousers_flared
jacket_tweed coat_chesterfield jacket_newsboy coat_swing dress_pinafore playsuit
tunic tunic_long chemise jerkin_leather gambeson doublet trousers_loose skirt_peasant cloak cloak_short cape_shoulder tabard kirtle leather_bracers
robe_monk robe_avout robe_scholar cowl scapular hood_up hood_down cord_belt sash tunic_roman belt_cord
shirt_victorian blouse_victorian waistcoat_victorian trousers_victorian skirt_edwardian jacket_norfolk capelet
parka_fur parka_down tunic_hieb sweater_arctic trousers_fur trousers_snow breeches_hieb mittens scarf_arctic gaiters
tunic_scifi jacket_flight shirt_crew trousers_scifi trousers_flight jumpsuit_flight jumpsuit_crew suit_eva pack_eva belt_utility
coveralls overalls shirt_work vest_hivis trousers_work belt_tool apron_leather hoodie_tech trousers_tech
shoes_sneaker shoes_oxford shoes_flat boots_work boots_combat boots_riding boots_leather boots_fur boots_scifi sandals
gloves_leather gloves_work gloves_knit gloves_scifi
hat_cap hat_beanie hat_straw hat_wide hat_fur cap_kepi helmet_flight helmet_eva circlet wreath headscarf bandana
glasses_round glasses_rect glasses_sun goggles mask_cloth pendant amulet bracelet
belt_leather belt_wide belt_sash pouches backpack satchel quiver
sweatshirt windbreaker sweatpants scrubs pajamas bathrobe headset badge blouse_80s dress_house smock
cloak_pelt cloak_tattered hood_pelt mantle_fur greaves robe_sheet robe_witch hat_witch gown_flowing kimono hakama turban robe_scifi
laurel headband harness_work suit_survival coat_chef goggles_wrap
shoes_loafer boots_wellington hat_trucker hat_cowboy scarves_layered eyepatch glasses_thick goggles_up ring scabbard briefcase satchel_paper`;

// Modest stand-ins used when a minor is given an item that is not on that list.
export const MINOR_SWAP = {
  tank: 'tshirt', top_mesh: 'tshirt', leggings: 'joggers', hose: 'trousers_loose', skirt_pencil: 'skirt_midi', dress_evening: 'dress_summer',
  bodysuit_scifi: 'coverall_courier', fry_suit: 'frysuit_teen', jacket_leather: 'jacket_denim', jacket_moto: 'jacket_bomber', jacket_cyber: 'jacket_future',
  vest_cyber: 'vest_puffer', trousers_leather: 'jeans', shorts_cyber: 'shorts_cargo', shoes_heel: 'shoes_flat', shirt_ragged: 'shirt_work',
  trousers_ragged: 'trousers_work', rags_tunic: 'tunic_long', hardsuit_under: 'suit_flash', hardsuit_torso: 'flash_pads', helmet_hardsuit: 'helmet_flash',
  suit_pressure: 'suit_flash', hardsuit_heavy: 'suit_flash', plate_cuirass: 'armour_cadet_torso', mail_shirt: 'gambeson_cadet', leather_cuirass: 'armour_cadet_torso',
  plate_arms: 'armour_cadet_limbs', tunic_1940s: 'tunic_cadet', shirt_combat: 'tunic_cadet', shirt_service: 'tunic_cadet', jacket_m43: 'jacket_cadet',
  trousers_1940s: 'trousers_cadet', trousers_cargo: 'trousers_cadet', tunic_gold: 'tunic_cadet_formal', armour_ceremonial: 'armour_cadet_ceremonial', armour_ceremonial_limbs: 'armour_cadet_ceremonial_limbs', boots_grav: 'boots_grav_cadet',
  suit_armoured: 'suit_flash', kneepads: 'pads_sport', coverall_rider: 'coverall_courier', armour_riot: 'flash_pads', helmet_riot: 'helmet_flash', gown_medieval: 'kirtle', chiton: 'tunic_long',
  helmet_m1: 'helmet_cadet', helmet_tactical: 'helmet_cadet', helmet_knight: 'helmet_cadet', gloves_tactical: 'gloves_work',
};
export const MINOR_OUTFIT_SWAP = { hardsuit: 'flash_suit', courier_cyber: 'courier_teen', miner: 'miner_teen', miner_sealed: 'miner_sealed_teen', ceremonial_armour: 'cadet_ceremonial', rider_armoured: 'courier_teen', home_night: 'child_bedtime', plate_knight: 'armour_teen', man_at_arms: 'armour_teen',
  uniform_1940s: 'cadet_scifi', infantry_modern: 'cadet_fatigue', gold_uniform: 'cadet_formal', street_cyber: 'casual_future', crew_scifi: 'cadet_scifi' };

// Built so far. Everything else above is planned.
export const READY = new Set(['casual_jacket', 'jacket_field', 'tshirt', 'jeans', 'belt_leather', 'boots_work', 'monk', 'robe_monk', 'hood_up', 'hood_down', 'cord_belt', 'sandals']);

const rows = s => s.trim().split('\n').map(l => l.split('|'));
const minor = new Set(MINOR.split(/\s+/));
export const CATALOG = {};
for (const [id, texture, length, tags] of rows(HAIR)) { const t = tags.split(' '); CATALOG[id] = { id, kind: 'hair', texture, length, tags: t, minor: !t.includes('old') }; }
for (const [id, name] of rows(BEARDS)) CATALOG[id] = { id, kind: 'beard', name, tags: ['m'], minor: false };
for (const [setting, slot, ids] of rows(WEAR)) for (const id of ids.split(' ')) {
  CATALOG[id] = { id, kind: 'wear', setting, slot, minor: setting === 'teen' || slot === 'base' || minor.has(id), tags: [setting, slot] };
}
for (const [id, setting, items] of rows(OUTFITS)) {
  const it = items.split(' ');
  CATALOG[id] = { id, kind: 'outfit', setting, items: it, minor: it.every(i => CATALOG[i]?.minor), tags: [setting] };
}
for (const id of READY) if (CATALOG[id]) CATALOG[id].ready = true;

/** Adds or updates entries, e.g. grooms described in hair.bin under `catalog`. Accepts a list or a map by id. */
export function extendCatalog(entries) {
  if (!entries) return;
  for (const [k, e] of Array.isArray(entries) ? entries.map(e => [e.id, e]) : Object.entries(entries)) {
    if (!k || !e) continue;
    const cur = CATALOG[k];
    if (cur && cur.kind !== 'hair' && cur.kind !== 'beard') continue;   // garments are defined here only
    const kind = e.kind || cur?.kind || 'hair'; if (kind !== 'hair' && kind !== 'beard') continue;
    const tags = e.tags || cur?.tags || [];
    CATALOG[k] = { ...cur, ...e, id: k, kind, tags, minor: kind === 'beard' ? false : (e.minor ?? cur?.minor ?? !tags.includes('old')) };
  }
}
