# Transcribes a soundtrack and each voice window. asr.py job.json -> JSON on stdout.
import sys, json, subprocess, os
import numpy as np
from faster_whisper import WhisperModel

job = json.load(open(sys.argv[1]))
raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', job['file'], '-vn', '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'], capture_output=True, check=True).stdout
x = np.frombuffer(raw, np.float32)
model = job.get('model') or 'small.en'
lang = job.get('lang') or ('en' if model.endswith('.en') else None)
m = WhisperModel(model, device='cpu', compute_type='int8', cpu_threads=os.cpu_count() or 4)

def hear(a):
    seg, _ = m.transcribe(a, beam_size=5, language=lang, condition_on_previous_text=False, vad_filter=False)
    return [{'t': round(s.start, 2), 'end': round(s.end, 2), 'text': s.text.strip()} for s in seg]

out = {'full': hear(x) if job.get('full', True) else [], 'lines': []}
V = job.get('lines', [])
pad = np.zeros(6000, np.float32)
for i, v in enumerate(V):
    a, b = max(0, v['t'] - 0.15), v['t'] + v['dur'] + 0.2
    if i: a = max(a, min(v['t'], V[i - 1]['t'] + V[i - 1]['dur']))
    if i + 1 < len(V): b = min(b, max(v['t'] + v['dur'], V[i + 1]['t']))
    y = np.concatenate([pad, x[int(a * 16000):int(b * 16000)], pad])
    out['lines'].append(' '.join(s['text'] for s in hear(y)))
print(json.dumps(out))
