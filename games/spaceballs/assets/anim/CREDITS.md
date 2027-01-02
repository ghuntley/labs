# Animation credits

`anim.bin` is built by `tests/spaceballs/anim/anim.py`. Authored poses, actions and gestures in `js/anim/` were made for this game.

- Speaking, listening, walking and idle motion capture: Microsoft Rocketbox Avatar Library, https://github.com/microsoft/Microsoft-Rocketbox. Copyright (c) 2020 Microsoft. MIT License, see `../cast/MIT-rocketbox.txt`.
- Universal Animation Library and Universal Animation Library 2 by Quaternius, https://quaternius.com. CC0 1.0 Universal.
- Some combat and jumping motion capture, carried over from the shared clip library: The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. (BVH conversion by Bruce Hahne.)

`more.bin` is built by `tests/spaceballs/anim/more.py`. Its motion was retargeted, trimmed, retimed and mirrored for this game.

- More sitting, speaking, listening and idle motion capture from the Microsoft Rocketbox Avatar Library, Copyright (c) 2020 Microsoft. MIT License, see `../cast/MIT-rocketbox.txt`.
- Falls, reactions, some held poses and actions were generated with NVIDIA ARDY (ARDY-SOMA-RP-30FPS-Horizon60), used under the NVIDIA Open Model Agreement, https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-open-model-agreement. Prompts were encoded with the kimodo-qwen3-0.6b-adapter (Apache-2.0). Neither model is distributed here.
