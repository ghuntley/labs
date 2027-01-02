"""Assembles a review reel: a timeline for harness/face.js and one audio track.

  python tools/face/reel.py manifest.json dump.json OUTDIR id,id,... [--gap 0.9] [--who a,b,...]
  node tools/face/capture.mjs video OUTDIR/frames --seconds N --query "pack=/lib/face/demo.bin&reel=/lib/face/reel/reel.json"
  python tools/face/reel.py --mux OUTDIR out.mp4 [--fps 30]
"""
import os, re, sys, json, subprocess, argparse
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../py'))
from face import audio, build

ap = argparse.ArgumentParser(); ap.add_argument('args', nargs='*'); ap.add_argument('--gap', type=float, default=0.9); ap.add_argument('--mux', nargs=2); ap.add_argument('--fps', type=int, default=30)
ap.add_argument('--captions', action='store_true'); ap.add_argument('--who', help='figure for each item, in order')
a = ap.parse_args()

if a.mux:
    d, out = a.mux; reel = json.load(open(f'{d}/reel.json')); vf = []
    font = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
    if a.captions and os.path.exists(font):
        for i, it in enumerate(reel['items']):
            open(f'{d}/cap{i}.txt', 'w').write(it['caption'])
            vf.append(f"drawtext=fontfile={font}:textfile={d}/cap{i}.txt:fontsize=h/32:fontcolor=white@0.85:x=(w-tw)/2:y=h-th-h/28:box=1:boxcolor=black@0.45:boxborderw=8:enable='between(t,{it['at']:.2f},{it['at'] + it['dur']:.2f})'")
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(a.fps), '-i', f'{d}/frames/%05d.jpg', '-i', f'{d}/audio.wav', *(['-vf', ','.join(vf)] if vf else []),
                    '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', out], check=True)
    print(out, os.path.getsize(out) // 1024, 'KB'); sys.exit()

man, dump, d, ids = a.args; os.makedirs(d, exist_ok=True)
M = build.read_manifest(man); L = {str(l['id']): build.normalise(l) for l in M['lines']}; D = {str(t['id']): t for t in json.load(open(dump))}
roots = [r for r in (M.get('root'), os.path.dirname(os.path.abspath(man)), build.REPO) if r]
LOOKS = [[0.25, 0.0, 1.4], [0.0, 0.02, 1.3], [0.4, -0.05, 1.4], [-0.15, 0.03, 1.3]]
items, cues, clips, t = [], [], [], 0.7
for n, i in enumerate(ids.split(',')):
    l, tr = L[i], D[i]
    x = audio.load(build.resolve(l['file'], roots), l.get('offset'), l.get('duration'), l.get('byteOffset'), l.get('byteLength'))
    x = x * (0.7 / max(1e-3, np.abs(x).max()))
    look = LOOKS[n % len(LOOKS)]
    turns = ' → '.join([tr['expr']] + [e[2] for e in tr['events'] if e[1] == 'mood'])
    items.append(dict(id=i, at=round(t, 3), dur=tr['dur'], look=look, caption=f"{turns}  ·  {re.sub(r'[{][^}]*[}] *', '', tr['text'])[:80]}"))
    if a.who: w = a.who.split(',')[n % len(a.who.split(','))]; items[-1]['who'] = int(w) if w.isdigit() else w
    cues.append(dict(at=max(0, t - 0.45), look=look, mood=tr['expr'], k=tr['k'] * 0.7, hold=0.6))
    clips.append((t, x)); t += tr['dur'] + a.gap
dur = t + 0.3
mix = np.zeros(int(dur * audio.SR) + 1, np.float32)
for s, x in clips: o = int(round(s * audio.SR)); mix[o:o + len(x)] += x[:len(mix) - o]
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(audio.SR), '-ac', '1', '-i', 'pipe:0', f'{d}/audio.wav'], input=mix.tobytes(), check=True)
json.dump(dict(items=items, cues=cues, dur=round(dur, 2)), open(f'{d}/reel.json', 'w'), indent=1)
print(f'{dur:.2f}')
