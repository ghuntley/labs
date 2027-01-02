import sys
from PIL import Image
from sculpt import WORK
ims=[Image.open(f'{WORK}/{n}.png') for n in sys.argv[2:]]
w=max(i.width for i in ims); out=Image.new('RGB',(w,sum(i.height for i in ims)))
y=0
for i in ims: out.paste(i,(0,y)); y+=i.height
out.save(f'{WORK}/{sys.argv[1]}.jpg',quality=88)
