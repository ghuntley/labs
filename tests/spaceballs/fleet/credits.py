"""Rewrites the list of scanned props in assets/<owner>/CREDITS.md from the built models.
  python3 tests/spaceballs/fleet/credits.py [owner]"""
import sys, os, glob, re
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../art'))
from pack import load, GAME
for owner in sys.argv[1:] or ['fleet', 'sets']:
    src = sorted({s for f in glob.glob(f'{GAME}/assets/{owner}/*.bin') for s in (load(f)[0].get('scan') or {}).get('src', [])})
    p = f'{GAME}/assets/{owner}/CREDITS.md'; t = open(p).read()
    t = re.sub(r'\n## Scanned props.*?(?=\n## |\Z)', '', t, flags=re.S).rstrip() + '\n'
    if src: t += '\n## Scanned props (CC0 1.0, Poly Haven, https://polyhaven.com)\n' + ', '.join(src) + '.\n'
    open(p, 'w').write(t)
