"""blender -b --python build_models.py -- OUT_DIR [names...]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit, m_hero, m_arch, m_props, m_nature, m_dress
a = sys.argv[sys.argv.index('--') + 1:]
# modelled for scenes that were cut
for k in ['bleacher', 'bush', 'diamond', 'divingboard', 'moneytree', 'blanket', 'watch', 'stage', 'robot']: kit.MODELS.pop(k, None)
# Props seen up close get micro-bevels. Buildings and things strewn by the hundred rely on the shader's rounding instead.
MANY = {'rail', 'fence', 'penfence', 'picket', 'pole', 'sleepers', 'wires', 'garland', 'bunting', 'dragontooth', 'barricade', 'hooks', 'tubes', 'stands',
        'butte', 'block_far', 'shed_far', 'tralf_lo', 'bomb', 'bomber', 'fighter', 'papers', 'litter', 'mine', 'golfflag', 'lamppole', 'trafficlight', 'rug', 'wallpaper', 'dais', 'bookcase', 'shelfunit', 'bunk', 'banquet', 'longtable', 'feast', 'sleepers', 'ironstair', 'stairs'}
near = {k for k, (f, kw) in kit.MODELS.items() if f.__module__ in ('m_props', 'm_dress', 'm_hero') and k not in MANY and kw.get('ao', 1.0) < 2 and kw.get('ao', 1.0) > 0}
kit.build_all(a[0], set(a[1:]) or None, near)
