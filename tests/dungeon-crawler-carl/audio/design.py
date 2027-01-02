# Queues candidate reference clips for every cast member. studio.py renders them with
# Qwen3-TTS 1.7B VoiceDesign.   python design.py QUEUE PHASE [name ...]
import json, sys
from cast import CAST

q, phase, only = sys.argv[1], sys.argv[2], sys.argv[3:]
jobs = []
for i, (name, c) in enumerate(CAST.items()):
    if only and name not in only: continue
    for k in range(c['takes']):
        d = c['alt'] if c['alt'] and k % 2 else c['design']
        jobs.append({'id': f'{name}_{k}', 'kind': 'design', 'text': c['ref'], 'design': d + ' Clean, dry, close-miked studio recording.',
                     'seed': 2000 + i * 31 + k * 7, 'lang': 'Spanish' if c['lang'] == 'es' else 'English', 'run': name})
json.dump(jobs, open(f'{q}/jobs/{phase}.json', 'w'))
print(len(jobs), 'candidates queued')
