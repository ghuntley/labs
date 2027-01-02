"""Builds the cast's bodies, faces, clothes and hair into games/big-lebowski/assets/cast.

  python cast_build/fetch.py /tmp/bl/src          # once
  python build_cast.py [SRC] [OUT] [step ...]     # steps: kit skin wear (default all)

Bodies and heads are described in cast_build/people.py, garments in cast_build/wardrobe.py, hair in
cast_build/hairstyles.py. Who wears what is in games/big-lebowski/js/cast/fig/roster.js.
To rebuild single garments or hairstyles: python cast_build/wear.py NAME ..."""
import os, sys, subprocess

here = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cast_build')
args, env = sys.argv[1:], dict(os.environ)
if args and args[0] not in ('kit', 'skin', 'wear'): env['CAST_SRC'] = os.path.abspath(args.pop(0))
if args and args[0] not in ('kit', 'skin', 'wear'): env['CAST_OUT'] = os.path.join(os.path.abspath(args.pop(0)), 'cast')
sys.exit(subprocess.call([sys.executable, 'build.py', *args], cwd=here, env=env))
