---
name: Steam Store 15s Game Trailer
description: Use this when creating a 15-second 1080p 60fps Steam Store hype promotion trailer MP4 with mastered audio from real playable game footage.
---

# Steam Store 15s Game Trailer

Produce a crisp, 15-second Steam Store hype promotion trailer MP4 captured deterministically from real playable game footage, with mastered audio and visual verification.

## 1. Target Delivery Spec
- **Duration:** `15.000 s` exact (`900` frames at `60 fps`).
- **Video:** `1920×1080` (`16:9`), `60 fps` constant frame rate, H.264 High (`-pix_fmt yuv420p`, `-movflags +faststart`, high-motion quality e.g. `-crf 16` to `18`).
- **Audio:** AAC stereo, `48 kHz`, `≥ 192 kbps`, mastered to approximately `-14 LUFS` integrated loudness with true peak `≤ -1.0 dBTP` (energetic synth/percussion bed + synced gameplay SFX + end-slate sting).
- **Repo hygiene:** Never commit the rendered `.mp4` binary or temporary frames to git. Keep trailer scripts and intermediate files in a dedicated scratch directory outside the repo checkout.

## 2. Deterministic Gameplay Capture
1. **Clean trailer viewport:** Launch the real game at `1920×1080` (`deviceScaleFactor: 1`) in headless Chromium with touch controls, mobile HUD clutter, and debug overlays hidden (e.g., via a trailer mode flag or runtime CSS/state hook).
2. **Fixed-timestep rendering:** Step the simulation deterministically at `1/60 s` per frame (or slow-motion substep for hero moments) so every frame renders cleanly with zero dropped frames or stutter, even on software WebGL.
3. **Multi-shot hype storyboard (15 s total):**
   - **0.0–3.0 s (Hook / Establishing):** High-energy chase-cam or wide drop-in showing the world, speed, and core premise immediately.
   - **3.0–7.0 s (Action / Multiplayer):** Close-up POV or dynamic angle featuring live multiplayer rivals, overtakes, or tight core-mechanic execution.
   - **7.0–11.5 s (Hero Stunt / Slow-Mo Beat):** Signature stunt, gap, or climax with a dramatic speed ramp / camera orbit.
   - **11.5–15.0 s (Climax + Animated End-Slate):** Fast payoff cut into a crisp animated title card (game title, short hook/URL, clean typography).
4. **Audio synthesis & mix:** Generate or mix a tight 15-second stereo audio track (48 kHz WAV) aligned to the exact cut timestamps (risers, impacts, wind/motion, slow-mo bass drop, title sting), normalize to `-14 LUFS` (`loudnorm`), and mux with `ffmpeg`.

## 3. Verification (Required Before Delivery)
1. **Container & stream check (`ffprobe`):** Confirm exact `15.000 s` duration, `1920×1080`, `60 fps`, `h264` (`yuv420p`), `aac` (`48000 Hz`, stereo), and `faststart`.
2. **Loudness check (`ffmpeg` `ebur128`):** Confirm integrated loudness near `-14 LUFS`, true peak below `-1.0 dBTP`, and no dead silence or clipping.
3. **Visual review (`videoReview`):** Run the `videoReview` subagent on the final `.mp4` to verify shot pacing, visual fidelity, multiplayer/stunt beats, readable animated end-slate, and zero broken frames, flicker, or touch UI overlays.

## 4. Delivery
1. Send the verified `.mp4` as a standalone attachment (`SendToUser`, `type: "attachment"`).
2. Follow with a terse technical summary (duration, resolution, fps, codec, loudness, and shot breakdown).
