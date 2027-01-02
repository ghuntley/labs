#!/usr/bin/env node
// Downloads the CC0 Poly Haven content (and one CC BY head scan) used by harness/render-interior.js and render-exterior.js
// into $KIT_LIB/render (served at /lib/render/). Test content only; nothing here ships in a game.
//   node tests/book-kit/tools/render/fetch-test-assets.mjs
import fs from 'node:fs'; import path from 'node:path';

const LIB = path.join(process.env.KIT_LIB || '/tmp/kit/lib', 'render');
const THREE_DIR = path.join(process.env.KIT_NODE || '/tmp/kit/node_modules', 'three/examples/jsm');
export const TEXTURES = ['herringbone_parquet', 'monastery_stone_floor', 'marble_01', 'floor_tiles_06', 'large_floor_tiles_02', 'terrazzo_tiles', 'large_sandstone_blocks', 'medieval_blocks_03', 'plastered_wall_04', 'painted_plaster_wall', 'dark_wood', 'medieval_wood', 'natural_walnut_veneer', 'cobblestone_05', 'patterned_cobblestone',
  'cobblestone_floor_04', 'castle_brick_02_white', 'yellow_plaster', 'plastered_wall_02', 'beige_wall_001', 'worn_mossy_plasterwall', 'clay_roof_tiles_02', 'roof_slates_02', 'red_brick_03', 'leafy_grass', 'rock_wall_08', 'wood_planks', 'sandstone_blocks_08', 'white_sandstone_blocks_02', 'forest_floor',
  'walnut_veneer', 'oak_veneer_01', 'wood_table_worn', 'old_wooden_floor_02', 'velour_velvet', 'quatrefoil_jacquard_fabric', 'brown_leather', 'white_plaster_02', 'white_stucco', 'clay_plaster', 'red_plaster_weathered', 'worn_plaster_wall', 'wood_shutter', 'square_cobblestone', 'roof_tiles_14'];
export const MODELS = ['WoodenTable_01', 'WoodenTable_03', 'ArmChair_01', 'GreenChair_01', 'WoodenChair_01', 'GothicCabinet_01', 'GothicCommode_01', 'ClassicConsole_01', 'wooden_bookshelf_worn', 'book_encyclopedia_set_01',
  'Chandelier_01', 'Chandelier_03', 'brass_candleholders', 'marble_bust_01', 'fancy_picture_frame_01', 'fancy_picture_frame_02', 'ornate_mirror_01', 'vintage_grandfather_clock_01', 'brass_vase_01', 'antique_ceramic_vase_01',
  'chess_set', 'Sofa_01', 'gothic_coffee_table', 'mantel_clock_01', 'potted_plant_04', 'potted_plant_01', 'desk_lamp_arm_01', 'vintage_oil_lamp', 'wooden_candlestick', 'Lantern_01', 'brass_goblets', 'wine_bottles_01', 'tea_set_01', 'throw_pillows_01',
  'gothic_statue', 'large_castle_door', 'large_iron_gate', 'street_lamp_01', 'street_lamp_02', 'wine_barrel_01', 'wooden_barrels_01', 'wooden_crate_01', 'wooden_crate_02', 'wooden_bucket_01', 'painted_wooden_bench', 'outdoor_table_chair_set_01',
  'planter_box_01', 'planter_box_02', 'ceramic_pot', 'shrub_02', 'shrub_04', 'fern_02', 'rock_face_01', 'rock_moss_set_01', 'modular_fort_01', 'treasure_chest', 'kite_shield', 'wicker_basket_01', 'wooden_ladder', 'gallinera_chair', 'round_wooden_table_01', 'planter_pot_clay', 'horse_statue_01', 'brass_pot_01'];
export const HDRIS = ['kloofendal_48d_partly_cloudy_puresky', 'qwantani_late_afternoon_puresky', 'belfast_sunset_puresky', 'kloofendal_overcast_puresky', 'rogland_clear_night', 'venice_sunset', 'kloppenheim_06_puresky', 'kloofendal_38d_partly_cloudy_puresky', 'qwantani_dusk_2_puresky'];

const get = async (u, tries = 3) => { for (let i = 0; ; i++) { try { const r = await fetch(u, { headers: { 'user-agent': 'book-kit-render-tests' } }); if (!r.ok) throw new Error(`${u}: ${r.status}`); return Buffer.from(await r.arrayBuffer()); } catch (e) { if (i >= tries) throw e; await new Promise(r => setTimeout(r, 1000)); } } };
const save = async (u, f) => { if (fs.existsSync(f)) return; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.part', await get(u)); fs.renameSync(f + '.part', f); };
const files = async id => JSON.parse(await get(`https://api.polyhaven.com/files/${id}`));

async function pool(items, n, fn) { const q = [...items]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) { const i = q.shift(); try { await fn(i); } catch (e) { console.warn('skip', i, e.message); } } })); }

const manifest = fs.existsSync(`${LIB}/manifest.json`) ? JSON.parse(fs.readFileSync(`${LIB}/manifest.json`)) : { textures: {}, models: [], hdris: [] };
const info = JSON.parse(await get('https://api.polyhaven.com/assets?t=textures'));
await pool(TEXTURES, 6, async id => {
  if (manifest.textures[id]) return; const f = await files(id), pick = (...k) => k.map(x => f[x]?.['1k']?.jpg?.url).find(Boolean);
  await save(pick('Diffuse', 'diff'), `${LIB}/tex/${id}_a.jpg`); await save(pick('nor_gl'), `${LIB}/tex/${id}_n.jpg`); await save(pick('arm'), `${LIB}/tex/${id}_r.jpg`);
  manifest.textures[id] = { size: (info[id]?.dimensions?.[0] || 2000) / 1000 };
});
await pool(MODELS, 6, async id => {
  if (manifest.models.includes(id)) return; const g = (await files(id)).gltf['1k'].gltf;
  await Promise.all(Object.entries(g.include || {}).map(([rel, v]) => save(v.url, `${LIB}/models/${id}/${rel}`)));
  await save(g.url, `${LIB}/models/${id}/model.gltf`); manifest.models.push(id);
});
await pool(HDRIS, 4, async id => { await save((await files(id)).hdri['2k'].hdr.url, `${LIB}/hdri/${id}.hdr`); if (!manifest.hdris.includes(id)) manifest.hdris.push(id); });
// Scanned head for judging how characters sit in the light. CC BY 3.0, Infinite Realities / Lee Perry-Smith.
const HEAD = 'https://raw.githubusercontent.com/mrdoob/three.js/r170/examples/models/gltf/LeePerrySmith/';
for (const f of ['LeePerrySmith.glb', 'Map-COL.jpg', 'Infinite-Level_02_Tangent_SmoothUV.jpg', 'LeePerrySmith_License.txt']) await save(HEAD + f, `${LIB}/head/${f}`).catch(e => console.warn('skip head', e.message));
// glTF loader for the harness only
for (const f of ['loaders/GLTFLoader.js', 'utils/BufferGeometryUtils.js', 'utils/SkeletonUtils.js']) {
  const dst = `${LIB}/jsm/${f}`; if (fs.existsSync(dst) || !fs.existsSync(`${THREE_DIR}/${f}`)) continue;
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, fs.readFileSync(`${THREE_DIR}/${f}`, 'utf8').replace(/from\s+['"]three['"]/g, "from '/tests/book-kit/runtime/three.gl.js'"));
}
fs.writeFileSync(`${LIB}/manifest.json`, JSON.stringify(manifest));
console.log(`${Object.keys(manifest.textures).length} textures, ${manifest.models.length} models, ${manifest.hdris.length} hdris in ${LIB}`);
