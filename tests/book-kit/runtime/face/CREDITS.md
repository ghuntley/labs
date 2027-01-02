# face credits

The runtime code and the authored expressions are original to this kit. Performance tracks are derived from each game's own audio.

## Used offline to build tracks (not shipped)

| Source | Author | Licence | Use |
| --- | --- | --- | --- |
| [wav2vec2-lv-60-espeak-cv-ft](https://huggingface.co/facebook/wav2vec2-lv-60-espeak-cv-ft) | Meta AI (Qiantong Xu, Alexei Baevski, Michael Auli) | Apache-2.0 | phoneme alignment |
| [wav2vec2-base-960h](https://huggingface.co/facebook/wav2vec2-base-960h) | Meta AI (Alexei Baevski, Henry Zhou, Abdelrahman Mohamed, Michael Auli) | Apache-2.0 | optional character alignment |
| [CMU Pronouncing Dictionary](https://github.com/cmusphinx/cmudict) | Carnegie Mellon University | BSD-2-Clause style (below) | pronunciations |
| [LibriSpeech Alignments](https://huggingface.co/datasets/ppground/librispeech-alignments), from [LibriSpeech](https://www.openslr.org/12/) | ppground; Vassil Panayotov et al. | CC BY 4.0 | fitting the phoneme boundary table in `py/face/perform.py` and measuring accuracy |
| [FLEURS](https://huggingface.co/datasets/google/fleurs) | Google (Alexis Conneau et al.) | CC BY 4.0 | measuring alignment of mixed-language lines |
| [MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) | Google | Apache-2.0 | measuring lip and brow motion in reference footage while tuning |

## Development head only (harness, not shipped)

| Source | Author | Licence |
| --- | --- | --- |
| [Google GNM v4](https://github.com/google/GNM) | Google LLC | Apache-2.0 |
| [MakeHuman skin textures](https://static.makehumancommunity.org/assets/assetpacks.html), including `mindfront_skin_male_african_middleage` by Mindfront | MakeHuman team and community | CC0 |
| [TrueGaze](https://github.com/akshat333-debug/TrueGaze) UV lookup used in preparing those textures | akshat333-debug | Apache-2.0 |

## Method

Articulator blending follows M. M. Cohen and D. W. Massaro, "Modeling coarticulation in synthetic visual speech" (1993).

## CMU Pronouncing Dictionary licence

```
Copyright (C) 1993-2015 Carnegie Mellon University. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions
are met:

1. Redistributions of source code must retain the above copyright
   notice, this list of conditions and the following disclaimer.
   The contents of this file are deemed to be source code.

2. Redistributions in binary form must reproduce the above copyright
   notice, this list of conditions and the following disclaimer in
   the documentation and/or other materials provided with the
   distribution.

This work was supported in part by funding from the Defense Advanced
Research Projects Agency, the Office of Naval Research and the National
Science Foundation of the United States of America, and by member
companies of the Carnegie Mellon Sphinx Speech Consortium. We acknowledge
the contributions of many volunteers to the expansion and improvement of
this dictionary.

THIS SOFTWARE IS PROVIDED BY CARNEGIE MELLON UNIVERSITY ``AS IS'' AND
ANY EXPRESSED OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO,
THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR
PURPOSE ARE DISCLAIMED.  IN NO EVENT SHALL CARNEGIE MELLON UNIVERSITY
NOR ITS EMPLOYEES BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```
