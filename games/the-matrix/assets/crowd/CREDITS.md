# Credits: crowd assets

The bodies in `p/`, the heads in `h/` and the motion in `motion.bin` are derived from the [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox/tree/0943055db6ec570bcef9f2c8b41c9e5467c808f9),
released under the MIT licence. Copyright (c) 2020 Microsoft.

Changes: meshes were reduced to a 24-bone skeleton, split at the neck so that heads and bodies combine, and
simplified into levels of detail; textures were resized, re-laid to favour faces,
segmented into garments, retouched and repacked; motion was cut into loops, resampled and in places adjusted.
The scripts that do this are in `tests/the-matrix/crowd/`. Bags, umbrellas and other carried items are original
geometry built in `crowd/shapes.js`; their surfaces come from the CC0 scans listed below.

Gonzalez-Franco et al., "The Rocketbox library and the utility of freely available rigged avatars",
Frontiers in Virtual Reality, 2020. doi:10.3389/frvir.2020.561558

## Avatars

| Body and head | Rocketbox avatar |
| --- | --- |
| `suit1` | Business_Male_01 |
| `suit2` | Business_Male_02 |
| `suit3` | Business_Male_03 |
| `suit4` | Business_Male_05 |
| `vest1` | Business_Male_04 |
| `shirt1` | Business_Male_06 |
| `shirt2` | Business_Male_07 |
| `shirt3` | Male_Adult_08 |
| `fsuit1` | Business_Female_01 |
| `fsuit2` | Business_Female_02 |
| `fsuit3` | Business_Female_03 |
| `fsuit4` | Business_Female_04 |
| `fblazer1` | Female_Adult_09 |
| `fblazer2` | Female_Adult_14 |
| `fblazer3` | Female_Adult_05 |
| `fblazer4` | Female_Adult_15 |
| `fblazer5` | Female_Adult_07 |
| `fdress1` | Female_Adult_11 |
| `fshirt1` | Female_Adult_02 |
| `fshirt2` | Female_Adult_01 |
| `fvest1` | Female_Adult_13 |
| `coat1` | Male_Adult_03 |
| `jacket1` | Male_Adult_07 |
| `jacket2` | Male_Adult_04 |
| `jacket3` | Male_Adult_12 |
| `jacket4` | Male_Adult_05 |
| `knit1` | Male_Adult_02 |
| `knit2` | Male_Adult_20 |
| `knit3` | Male_Adult_06 |
| `knit4` | Male_Adult_13 |
| `shirt4` | Male_Adult_14 |
| `tee1` | Male_Adult_09 |
| `tee2` | Male_Adult_16 |
| `tee3` | Male_Adult_11 |
| `plaid1` | Delivery_Male_01 |
| `work1` | Wood_Male_01 |
| `ftee1` | Female_Adult_08 |
| `ftee2` | Female_Adult_17 |
| `ftop1` | Female_Adult_03 |
| `fjacket1` | Female_Adult_04 |
| `fhood1` | Female_Adult_12 |
| `chef1` | Chef_Female_01 |
| `fparty1` | Female_Party_02 |

| Head only | Rocketbox avatar |
| --- | --- |
| `hm1` | Police_Male_07 |
| `hm2` | Medical_Male_01 |
| `hm3` | Sports_Male_01 |
| `hm4` | Sports_Male_03 |
| `hm5` | Sports_Male_04 |
| `hm7` | Construction_Male_08 |
| `hm9` | Pilot_Male_03 |
| `hf1` | Sports_Female_02 |
| `hf2` | Medical_Female_03 |
| `hf3` | Sports_Female_01 |

## Motion

176 captured clips from the same library, listed in `tests/the-matrix/crowd/clips.py`.

## Surfaces of carried items

`props.webp` is derived from these CC0 1.0 textures, reduced to grey, with drawn creases and newsprint added.

| Surface | Source | From |
| --- | --- | --- |
| leather | [brown_leather](https://polyhaven.com/a/brown_leather) | Poly Haven |
| canvas | [rough_linen](https://polyhaven.com/a/rough_linen) | Poly Haven |
| nylon | [bi_stretch](https://polyhaven.com/a/bi_stretch) | Poly Haven |
| paper | [Cardboard002](https://ambientcg.com/view?id=Cardboard002) | ambientCG |
| news | [Paper001](https://ambientcg.com/view?id=Paper001) | ambientCG |
| film | [Plastic006](https://ambientcg.com/view?id=Plastic006) | ambientCG |
| wicker | [Wicker004](https://ambientcg.com/view?id=Wicker004) | ambientCG |
| wool | [poly_wool_herringbone](https://polyhaven.com/a/poly_wool_herringbone) | Poly Haven |
| wood | [rough_wood](https://polyhaven.com/a/rough_wood) | Poly Haven |

## Licence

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
