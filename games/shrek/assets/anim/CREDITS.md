# Animation credits

`clips.bin` holds motion retargeted to this game's skeleton, trimmed and resampled, from:

- **Microsoft Rocketbox Avatar Library**, https://github.com/microsoft/Microsoft-Rocketbox. Copyright (c) 2020 Microsoft. MIT License, see `MIT-rocketbox.txt`.
- **Universal Animation Library** and **Universal Animation Library 2** by Quaternius, https://quaternius.com. CC0 1.0.
- **Open Motion Project** by [ACCAD/The Ohio State University](https://accad.osu.edu/research/motion-lab/mocap-system-and-data), licensed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Fighting clips from the Male 2 set, as retargeted for Freeflow in this repository.

`acts.bin` holds further performed motion, retimed and fitted to this game's clips by `tests/shrek/anim/perform.py`:

- More takes from the **Microsoft Rocketbox Avatar Library** (MIT, above).
- Motion generated with **NVIDIA ARDY** (ARDY-SOMA-RP-30FPS-Horizon60), used under the [NVIDIA Open Model Agreement](https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-open-model-agreement). The model is not distributed here.
- The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. BVH conversion by Bruce Hahne (cgspeed.com). Mapped to a shared skeleton, cleaned and tagged by **Project Motion, Jake Vallens** (https://jakevallens.com/motion), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changed: retargeted, trimmed and retimed.
- More **Open Motion Project** takes by ACCAD/The Ohio State University (CC BY 3.0, above), some as mapped by Project Motion.
- Kyokushin karate motion capture by Agnieszka Szczęsna, Monika Błaszczyszyn and Magdalena Pawlyta, https://doi.org/10.6084/m9.figshare.c.4981073. License: CC0, https://creativecommons.org/publicdomain/zero/1.0/. Mapped to the shared skeleton, cleaned and tagged by Jake Vallens, Project Motion (https://jakevallens.com/motion), CC BY 4.0. Changed: retargeted, trimmed and retimed.
- "Full Body Motion Capture of Single Individuals Following External Perturbations from Different Directions" by Thomas Chatagnon (DeCIMo), https://doi.org/10.5281/zenodo.10512652. License: CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. Mapped to the shared skeleton, cleaned and tagged by Jake Vallens, Project Motion (https://jakevallens.com/motion), CC BY 4.0. Changed: retargeted, trimmed and retimed.
- "100STYLE Dataset" by Ian Mason, Sebastian Starke and Taku Komura, https://doi.org/10.5281/zenodo.8127870. License: CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. Mapped to the shared skeleton, cleaned and tagged by Jake Vallens, Project Motion (https://jakevallens.com/motion), CC BY 4.0. Changed: retargeted, cut into cycles and reshaped.

All other motion was authored for this game in `anim/clips.js`.
