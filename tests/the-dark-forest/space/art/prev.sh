#!/bin/sh
# prev.sh name... : quick clay previews
mkdir -p /tmp/df/prev
for n in "$@"; do blender -b --python "$(dirname $0)/bake.py" -- $n /tmp/df/prev 512 preview > /tmp/df/prev_$n.log 2>&1 || true; grep -q Traceback /tmp/df/prev_$n.log && tail -8 /tmp/df/prev_$n.log; grep '##' /tmp/df/prev_$n.log; done
python3 - "$@" <<'P'
import sys
from PIL import Image
n=sys.argv[1:]; im=Image.new('RGB',(1600,250*len(n)))
for j,k in enumerate(n):
  for i in range(4):
    try: im.paste(Image.open(f'/tmp/df/prev/{k}_{i}.png').convert('RGB').resize((400,250)),(i*400,j*250))
    except Exception as e: print(e)
im.save('/tmp/prev.jpg')
P
