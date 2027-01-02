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
cyber_asym|straight|chin|any cyber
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
`;

const BROWS = `brows_natural brows_thick brows_thin brows_arched brows_bushy brows_straight`;

// Garments by setting. Each line: setting | slot | ids. '*' after an id marks a children's fit.
const WEAR = `
modern|top|tshirt* shirt_button* shirt_flannel polo blouse tank sweater* sweater_turtle hoodie* cardigan
modern|bottom|jeans* chinos trousers_suit shorts* skirt_pencil skirt_midi* leggings joggers
modern|outer|jacket_field jacket_denim* jacket_leather jacket_bomber blazer coat_wool trenchcoat vest_puffer
modern|full|dress_summer* dress_evening dress_knit
modern|acc|tie scarf_knit* apron labcoat
period|top|shirt_collarless blouse_high waistcoat vest_knit sweater_cable
period|bottom|trousers_high skirt_long skirt_pleated skirt_a knickerbockers* trousers_flared
period|outer|jacket_tweed coat_chesterfield jacket_newsboy* coat_swing
period|full|dress_1920s dress_1940s dress_1950s dress_pinafore* playsuit*
military|top|tunic_1940s jacket_m43 shirt_service shirt_combat
military|bottom|trousers_1940s trousers_cargo breeches_riding
military|outer|greatcoat_1940s jacket_tanker vest_tactical vest_flak coat_officer
military|acc|webbing_1940s belt_sam_browne holster_belt holster_thigh kneepads pack_field
medieval|top|tunic* tunic_long chemise jerkin_leather gambeson doublet
medieval|bottom|hose trousers_loose* skirt_peasant
medieval|outer|cloak* cloak_short cape_shoulder surcoat tabard mantle_fur
medieval|full|gown_medieval kirtle
medieval|armour|mail_shirt mail_coif plate_cuirass plate_pauldrons plate_arms plate_legs plate_gauntlets plate_sabatons plate_gorget plate_tassets leather_cuirass leather_bracers leather_pauldrons
monastic|full|robe_monk robe_avout robe_scholar robe_wizard
monastic|outer|cowl scapular hood_up hood_down
monastic|acc|cord_belt sash
classical|full|toga chiton peplos stola tunic_roman*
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
arctic|top|parka_fur parka_down* tunic_hieb sweater_arctic
arctic|bottom|trousers_fur trousers_snow* breeches_hieb
arctic|acc|mittens* scarf_arctic gaiters
scifi|top|tunic_scifi jacket_flight shirt_crew
scifi|bottom|trousers_scifi trousers_flight
scifi|full|jumpsuit_flight jumpsuit_crew suit_eva suit_pressure bodysuit_scifi
scifi|armour|hardsuit_under hardsuit_torso hardsuit_arms hardsuit_legs hardsuit_pack hardsuit_heavy
scifi|acc|pack_eva belt_utility
worker|full|coveralls overalls* rags_tunic* fry_suit
worker|top|shirt_work vest_hivis shirt_ragged*
worker|bottom|trousers_work trousers_ragged*
worker|acc|belt_tool apron_leather
cyber|top|jacket_cyber jacket_moto vest_cyber top_mesh hoodie_tech
cyber|bottom|trousers_tech trousers_leather shorts_cyber
cyber|outer|coat_cyber duster_cyber
cyber|acc|harness_cyber collar_led arm_sleeve
any|feet|shoes_sneaker* shoes_oxford shoes_heel shoes_flat* boots_work boots_combat boots_riding boots_leather* boots_fur* boots_scifi sandals* sabatons
any|hands|gloves_leather gloves_work gloves_knit* gloves_long gloves_tactical gloves_scifi
any|head|hat_cap* hat_beanie* hat_fedora hat_bowler hat_top hat_cloche hat_straw hat_wide hat_fur* hat_peaked cap_garrison cap_kepi helmet_m1 helmet_brodie helmet_tactical helmet_knight helmet_nasal helmet_roman helmet_flight helmet_hardsuit helmet_eva circlet crown tiara wreath headscarf bandana
any|face|glasses_round* glasses_rect glasses_sun goggles mask_cloth mask_gas mask_half eyepatch visor_cyber
any|jewel|necklace pendant earrings bracelet ring brooch amulet
any|gear|belt_leather* belt_wide belt_sash pouches backpack* satchel quiver scabbard holster bandolier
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
`;

// Built so far. Everything else above is planned.
export const READY = new Set([]);

const rows = s => s.trim().split('\n').map(l => l.split('|'));
export const CATALOG = {};
for (const [id, texture, length, tags] of rows(HAIR)) CATALOG[id] = { id, kind: 'hair', texture, length, tags: tags.split(' ') };
for (const [id, name] of rows(BEARDS)) CATALOG[id] = { id, kind: 'beard', name, tags: ['m'] };
for (const id of BROWS.split(' ')) CATALOG[id] = { id, kind: 'brows', tags: [] };
for (const [setting, slot, ids] of rows(WEAR)) for (let id of ids.split(' ')) {
  const child = id.endsWith('*'); if (child) id = id.slice(0, -1);
  CATALOG[id] = { id, kind: 'wear', setting, slot, child, tags: [setting, slot] };
}
for (const [id, setting, items] of rows(OUTFITS)) CATALOG[id] = { id, kind: 'outfit', setting, items: items.split(' '), tags: [setting] };
for (const id of READY) if (CATALOG[id]) CATALOG[id].ready = true;
