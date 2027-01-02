"""Regenerates story/crown/index.js and lib/model-ids.js from the files present."""
import os,re
d=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../games/shrek-the-third/story/crown')
sets=sorted(f[:-3] for f in os.listdir(d+'/sets') if f.endswith('.js') and not f.endswith('.view.js'))
src=open(d+'/index.js').read()
ch=src[src.index('export const chapters'):]
imp=''.join(f"import s{i} from './sets/{n}.js';\n" for i,n in enumerate(sets))
out=f"""// sets load eagerly (pure data); chapters load on demand.
{imp}import {{ MODEL_IDS }} from './lib/model-ids.js';
import {{ clearStage }} from './lib/dress.js';
const list = [{', '.join(f"['{n}', s{i}]" for i,n in enumerate(sets))}];
export const sets = Object.fromEntries(list.map(([n, s]) => [s.id, {{ view: () => import(`./sets/${{n}}.view.js`), ...clearStage(s) }}]));
// Crown props usable on any set: g.addProp(id, {{ model: 'c-name' }}).
const load = name => async () => {{ const [{{ modelCtx }}, {{ makeProp }}] = await Promise.all([import('./view/stage.js'), import('./view/models.js')]); return async (V, p) => {{ const o = makeProp(name, await modelCtx(V), p); await o.userData.ready; return o; }}; }};
export const models = Object.fromEntries(MODEL_IDS.map(n => ['c-' + n, load('c-' + n)]));
{ch}"""
open(d+'/index.js','w').write(out)
ids=[]
for f in ('view/models.js','view/models2.js','view/models3.js','view/models4.js'):
    ids+=re.findall(r"(?:def|custom|glbDef)\('([\w-]+)'",open(d+'/'+f).read())
open(d+'/lib/model-ids.js','w').write("// Generated from view/models*.js by tests/shrek-the-third/crown/index.py\nexport const MODEL_IDS = ["+', '.join(f"'{i}'" for i in ids)+"];\n")
