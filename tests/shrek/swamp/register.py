# Rewrites realms/<realm>/index.js from its sets/ folder and generated prop list.
import sys,os,re,glob
# reg.py realm [props]
realm=sys.argv[1]; d=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','..','games','shrek','realms',realm)
t=open(d+'/index.js').read()
ch=t[t.index('export const chapters'):]
names=sorted(os.path.basename(f)[:-3] for f in glob.glob(d+'/sets/*.js') if not f.endswith('.view.js'))
ids={}
for n in names:
    src=open(f'{d}/sets/{n}.js').read()
    ids[n]=re.search(r"set\('([^']+)'",src).group(1)
    for g in re.findall(r"gen/(\w+)\.js",src):
        os.makedirs(d+'/gen',exist_ok=True)
        if not os.path.exists(f'{d}/gen/{g}.js'): open(f'{d}/gen/{g}.js','w').write('export default {};\n')
kit='./kit/build.js' if realm=='swamp' else '../swamp/kit/build.js'
out='// sets load eagerly and must be pure data; chapters load on demand.\n'
if os.path.exists(d+'/gen/props.js'): out+=f"import {{ pack }} from '{kit}';\nimport props from './gen/props.js';\n"
for n in names: out+=f"import {n} from './sets/{n}.js';\n"
out+='\nexport const sets = {\n'+''.join(f"  '{ids[n]}': {n},\n" for n in names)+'};\n'
extra=os.path.exists(d+'/live.js')
if extra: out+="import { live } from './live.js';\n"
base=f"pack('assets/{realm}/props.glb', props.names.join(' '))" if os.path.exists(d+'/gen/props.js') else '{}'
out+=f"export const models = {{ ...{base}, ...live }};\n" if extra else f"export const models = {base};\n"
open(d+'/index.js','w').write(out+ch)
