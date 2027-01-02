# Cast credits

Everything here was built by the scripts in `tests/gravitys-rainbow/art/cast/`. Third-party sources were modified: meshes were decimated, re-rigged and reshaped, textures were transferred and repainted, and motion was retargeted, trimmed, looped and combined.

## Bodies and faces
- **Google GNM v4** (head, body and OpenXR expression models), Copyright 2026 Google LLC, Apache-2.0. https://github.com/google/GNM. Licence text in `LICENSE-APACHE-2.0.txt`.
- **GNM Head Prediction** (google/glr-v4 and google/gmr-v4), Copyright 2026 Google LLC, Apache-2.0. Used offline to fit head shapes to portraits.
- **Faces** in `face/` and `crowd.webp` come from original portraits of invented adults, made for this game with an image generator from written descriptions. No real person is depicted.
- **CharMorph Vitruvian** by Sean Buckley and Olaf Delgado-Friedrichs, CC0. https://github.com/Upliner/CharMorph-Vitruvian. Skin relief, age lines, roughness, eye detail and the unseen parts of heads.
- **MakeHuman / MPFB2** base mesh, targets and system assets, CC0. https://static.makehumancommunity.org/assets/assetpacks.html

## Clothing and hair
Clothing, hats and hair were modelled and groomed for this game. Footwear comes from the MakeHuman community:
- CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), modified: `mindfront_shoes_oxford_male` (http://www.makehumancommunity.org/node/620) and `mindfront_shoes_oxford_female` (http://www.makehumancommunity.org/node/619) by Mindfront; `punkduck_riding_boots` by punkduck (http://www.makehumancommunity.org/node/1566).
- CC0: `toigo_ankle_boots_male` by MargaretToigo; `shoes01` from the MakeHuman system assets.

## Motion
- **Microsoft Rocketbox** animation library, Copyright (c) 2020 Microsoft, MIT License (below). https://github.com/microsoft/Microsoft-Rocketbox
- **CMU Graphics Lab Motion Capture Database**, http://mocap.cs.cmu.edu. The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. BVH conversion by Bruce Hahne.

## Lip sync
Tracks in `lips.bin` are derived from the game's own recorded lines. Used offline only: wav2vec2-lv-60-espeak-cv-ft by Meta AI (Apache-2.0), the CMU Pronouncing Dictionary (BSD-style licence), and phoneme boundary timings fitted on the LibriSpeech Alignments by ppground (https://huggingface.co/datasets/ppground/librispeech-alignments, CC BY 4.0) from LibriSpeech by Vassil Panayotov et al.

## Microsoft Rocketbox licence

```
MIT License

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
