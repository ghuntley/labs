# Cast credits

The files in `assets/cast/` and `assets/anims.bin` are modified derivatives built by `tests/big-lebowski/art/cast_build/` and `tests/big-lebowski/art/build_anims.py`. Garments, hair and skins were refitted, decimated and retextured; motion was retargeted and trimmed. Faces are original: statistical faces, or faces fitted to generated portraits of invented people. The hand textures (`skin/hand*.hi.webp`) derive from a generated photograph of an adult hand. Strand grooms (`groom/`) are grown procedurally.

- **Google GNM v4** (head, body and OpenXR expression models), Copyright 2026 Google LLC, Apache-2.0. https://github.com/google/GNM. Meshes were decimated, re-rigged and reshaped. Licence text: `assets/cast/LICENSE-APACHE-2.0.txt`.
- **GNM Prediction** (GLR and GMR models and fitter), Copyright 2026 Google LLC, Apache-2.0. https://github.com/google/GNM/tree/main/gnm/prediction. Used offline to fit head shapes to generated portraits of invented adults, from which the individual face textures (`skin/dude*`, `skin/walter*`) were projected and de-lit.
- **TrueGaze** `skin_transfer.npz` (UV lookup used to move skin textures), Apache-2.0. https://github.com/akshat333-debug/TrueGaze
- **Microsoft Rocketbox** motion capture, MIT. https://github.com/microsoft/Microsoft-Rocketbox
- **Quaternius Universal Animation Library 1 and 2**, CC0. https://quaternius.com
- **meshoptimizer** decoder (`js/cast/fig/meshopt.js`), Copyright (c) 2016-2025 Arseny Kapoulkine, MIT. https://github.com/zeux/meshoptimizer
- **MakeHuman / MPFB2** base mesh, targets and system assets, CC0. https://static.makehumancommunity.org/assets/assetpacks.html

## MakeHuman community assets, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)

- **culturalibre**: `culturalibre_hair_13` (http://www.makehumancommunity.org/node/2421), `culturalibre_hair_17` (http://www.makehumancommunity.org/node/2481)
- **Elvaerwyn**: `elvs_braid_bun` (http://www.makehumancommunity.org/node/2177), `elvs_daisy_hair` (http://www.makehumancommunity.org/node/1859), `elvs_short_daisy_hair` (http://www.makehumancommunity.org/node/1860), `elvs_short_side_do` (http://www.makehumancommunity.org/node/1479)
- **Mindfront**: `mindfront_m_suit_01` (http://www.makehumancommunity.org/node/390), `mindfront_shoes_oxford_female` (http://www.makehumancommunity.org/node/619), `mindfront_shoes_oxford_male` (http://www.makehumancommunity.org/node/620)
- **punkduck**: `punkduck_female_knee_boots` (http://www.makehumancommunity.org/node/817), `punkduck_female_tight_jeans` (http://www.makehumancommunity.org/node/391)

## MakeHuman community assets, CC0

- **callharvey3d**: `callharvey3d_midtoned_female`
- **Cortu**: `cortu_short_messy_hair`, `cortu_strawberry_cloud_hair`
- **culturalibre**: `culturalibre_hair_05`, `culturalibre_male_boots`
- **MargaretToigo**: `toigo_ankle_boots_female`, `toigo_ankle_boots_male`, `toigo_blunt_bob`, `toigo_curled_under_bob_with_bangs`, `toigo_light_skin_male_bronze`, `toigo_male_double-breasted_suit`, `toigo_mj_cloth_shoes`
- **Mindfront**: `mindfront_skin_male_african_middleage`
- **OnlyTheGhosts**: `onlytheghosts_young_eurasian_female`
