"""Architectural styles as data. Slots name surface ids or (id, overrides)."""
import copy
from . import mat as Mt


def S(id, **o): return (id, o)


BASE = dict(
    name='base', thick=0.25, reveal=0.12, bay=3.0,
    mats=dict(wall='plaster_white', floor='planks_floor', ceiling=S('plaster_white', recolor='#d8d4cc'), trim=S('plaster_white', recolor='#d6d0c4', rough=0.45),
              column='stone_smooth', frame=S('plaster_white', recolor='#d6d0c4', rough=0.4), door=S('wood_oak', recolor='#6a4a30'), metal='metal_iron',
              roof='roof_slate', accent='wood_walnut', wainscot=None, outside='brick_red', sill=None),
    skirt='skirt', crown='crown', rail=None, wainscot=0.0, panels=None, plinth=0.0,
    window='sash', door='panel', arch='flat', casing=0.09, bars=(2, 2),
    ceiling='flat', column_kind='round', pilasters=False, cornice=None, glass=0.12, curtains=False,
    win=(1.2, 1.7, 0.85), doorway=(0.95, 2.15), age=0.25, roofkind='gable',
)

STYLES = {
    'gothic': dict(thick=0.8, reveal=0.4, bay=5.0, mats=dict(wall=S('stone_ashlar', recolor='#8f877a'), floor=S('flagstone', recolor='#6f6a62', rough=0.5), ceiling=S('stone_ashlar', recolor='#9a9284'),
                   trim=S('stone_smooth', recolor='#a39a8a'), column=S('stone_smooth', recolor='#a39a8a'), frame=S('stone_smooth', recolor='#a39a8a'), door=S('wood_rough', recolor='#4a3222'),
                   accent='metal_gold', outside='stone_grey', roof='roof_slate'),
                   skirt='plinth', crown=None, rail='string', wainscot=0, window='gothic', door='gothic', arch='pointed', ceiling='ribbed', column_kind='clustered', pilasters=True,
                   win=(2.0, 5.0, 2.5), doorway=(2.0, 3.6), age=0.5, casing=0.3),
    'classical': dict(thick=0.6, reveal=0.3, bay=4.0, mats=dict(wall='marble_white', floor='marble_floor', ceiling=S('plaster_white', recolor='#d8d0c0'), trim='marble_white', column='marble_white',
                      frame='marble_white', door=S('wood_walnut'), metal='metal_bronze', accent='metal_gold', outside='stone_ashlar', roof='roof_clay'),
                      skirt='plinth', crown='entablature', rail='string', window='arched', door='grand', arch='round', ceiling='coffered', column_kind='ionic', pilasters=True, win=(1.6, 3.2, 1.2), doorway=(1.8, 3.2), age=0.2, casing=0.2),
    'medieval': dict(thick=0.7, reveal=0.4, bay=4.0, mats=dict(wall='stone_grey', floor='flagstone', ceiling='planks_old', trim=S('stone_smooth', recolor='#7d786f'), column=S('stone_smooth', recolor='#7d786f'),
                     frame='wood_rough', door='wood_rough', outside='stone_grey'), skirt='plinth', crown=None, window='slit', door='plank', arch='round', ceiling='beams', column_kind='round',
                     win=(0.8, 1.6, 1.4), doorway=(1.3, 2.4), age=0.6, casing=0.2),
    'temple': dict(thick=1.0, reveal=0.5, bay=4.5, mats=dict(wall='stone_sandstone', floor=S('flagstone', recolor='#9a8468'), ceiling='stone_sandstone', trim=S('stone_smooth', recolor='#b09a78'),
                   column=S('stone_smooth', recolor='#b09a78'), frame=S('stone_smooth', recolor='#b09a78'), door='wood_rough', metal='metal_bronze', accent='metal_gold', outside='stone_temple'),
                   skirt='plinth', crown='cavetto', window='slit', door='grand', arch='flat', ceiling='beams', column_kind='papyrus', win=(0.8, 1.2, 3.0), doorway=(2.0, 3.5), age=0.6, casing=0.25, roofkind='flat'),
    'baroque': dict(thick=0.5, reveal=0.25, bay=3.5, mats=dict(wall=S('plaster_white', recolor='#c9b48e'), floor='parquet_palace', ceiling=S('plaster_white', recolor='#ddd5c5'), trim=S('plaster_white', recolor='#e0d8c8'),
                    column='marble_white', frame=S('plaster_white', recolor='#e0d8c8', rough=0.4), door=S('plaster_white', recolor='#d8d0c0', rough=0.4), accent='metal_gold', metal='metal_brass',
                    outside=S('plaster_rough', recolor='#c9b48e'), wainscot=S('plaster_white', recolor='#d0c6b4', rough=0.45)),
                    skirt='skirt2', crown='crown2', rail='rail', wainscot=0.9, panels='raised', window='french', door='grand', arch='segment', ceiling='flat', column_kind='ionic', pilasters=True,
                    win=(1.4, 2.8, 0.6), doorway=(1.6, 2.8), bars=(2, 5), age=0.25, casing=0.16, roofkind='mansard'),
    'georgian': dict(thick=0.4, reveal=0.22, bay=3.0, mats=dict(wall=S('plaster_white', recolor='#8c9a94'), floor='planks_floor', trim=S('plaster_white', recolor='#d8d2c4', rough=0.4),
                     frame=S('plaster_white', recolor='#d8d2c4', rough=0.4), door=S('plaster_white', recolor='#d8d2c4', rough=0.4), wainscot=S('plaster_white', recolor='#d8d2c4', rough=0.45), metal='metal_brass'),
                     skirt='skirt2', crown='crown2', rail='rail', wainscot=0.85, panels='raised', window='sash', bars=(3, 4), win=(1.2, 1.9, 0.75), doorway=(1.0, 2.3), casing=0.12, curtains=True, picture_rail=0.5, rose=True),
    'victorian': dict(thick=0.35, reveal=0.2, bay=3.0, mats=dict(wall=S('plaster_white', recolor='#737d74'), floor=S('parquet_oak', recolor='#5a3e28', rough=0.5), ceiling=S('plaster_white', recolor='#cfc8b8'),
                      trim=S('plaster_white', recolor='#cfc6b2', rough=0.42), frame=S('plaster_white', recolor='#cfc6b2', rough=0.42), door=S('wood_walnut', recolor='#4e3322'),
                      wainscot=S('plaster_white', recolor='#c4bba6', rough=0.45), metal='metal_brass'),
                      skirt='skirt2', crown='crown2', rail='rail', wainscot=0.9, panels='raised', window='sash', bars=(2, 2), win=(1.3, 1.9, 0.8), doorway=(0.95, 2.3), casing=0.13, curtains=True, age=0.35, picture_rail=0.5, rose=True),
    'midcentury': dict(thick=0.2, reveal=0.1, mats=dict(wall=S('plaster_white', recolor='#b8b09a'), floor='planks_floor', trim='wood_walnut', frame='wood_walnut', door='wood_walnut', metal='metal_brass', outside='brick_red'),
                       skirt='flat', crown=None, window='picture', door='flush', bars=(1, 1), win=(1.8, 1.5, 0.8), casing=0.06, roofkind='flat', curtains=True),
    'suburb': dict(thick=0.2, reveal=0.1, mats=dict(wall=S('plaster_white', recolor='#c4bcae'), floor='carpet_plain', outside='wood_siding', roof='roof_shingle', door=S('plaster_white', recolor='#d8d4cc', rough=0.4)),
                   skirt='skirt', crown=None, window='sash', bars=(2, 2), win=(1.2, 1.4, 0.9), casing=0.08),
    'modern': dict(thick=0.2, reveal=0.1, mats=dict(wall='plaster_white', floor='planks_floor', frame=S('metal_painted', recolor='#2c2e30'), trim=S('plaster_white', recolor='#cfcfcf'), metal='metal_brushed', outside='concrete_wall', roof='roof_bitumen'),
                   skirt='flat', crown=None, window='casement', door='flush', bars=(2, 1), win=(1.6, 1.8, 0.7), casing=0.04, roofkind='flat', age=0.15),
    'brutalist': dict(thick=0.5, reveal=0.35, bay=4.0, mats=dict(wall='concrete_board', floor='concrete_polished', ceiling='concrete_wall', trim='concrete_wall', column='concrete_wall', frame=S('metal_painted', recolor='#26282a'),
                      door=S('metal_painted', recolor='#3a3c3e'), metal='metal_steel', outside='concrete_board', roof='roof_bitumen'),
                      skirt=None, crown=None, window='slot', door='flush', bars=(1, 1), ceiling='coffered', column_kind='square', win=(1.0, 2.4, 0.4), casing=0.0, roofkind='flat', age=0.4),
    'cyberpunk': dict(thick=0.3, reveal=0.15, mats=dict(wall='concrete_worn', floor='concrete_floor', ceiling='concrete_worn', trim=S('metal_painted', recolor='#33363a'), column='concrete_worn', frame='metal_steel',
                      door=S('metal_painted', recolor='#4a5058'), metal='metal_steel', accent='metal_rusted', outside='concrete_worn', roof='roof_bitumen'),
                      skirt='flat', crown=None, window='industrial', door='metal', bars=(3, 2), ceiling='services', column_kind='square', win=(1.8, 1.4, 1.0), casing=0.05, roofkind='flat', age=0.7),
    'utopia': dict(thick=0.3, reveal=0.15, bay=3.0, mats=dict(wall=S('plastic', recolor='#cfd2d4', rough=0.35), floor=S('concrete_polished', recolor='#9a9c9e', rough=0.2), ceiling=S('plastic', recolor='#cfd2d4'),
                   trim=S('metal_brushed'), column=S('plastic', recolor='#cfd2d4'), frame='metal_brushed', door=S('plastic', recolor='#c0c4c8'), metal='metal_brushed', accent=S('plastic', recolor='#3a6a8a'), outside='concrete_wall'),
                   skirt='glowline', crown='cove', window='round', door='slide', arch='rounded', ceiling='cove', column_kind='round', win=(2.4, 1.6, 0.8), doorway=(1.4, 2.4), casing=0.08, age=0.05, roofkind='flat'),
    'scifi': dict(thick=0.4, reveal=0.2, bay=2.4, mats=dict(wall=S('metal_painted', recolor='#8e918f', rough=0.45), floor=S('metal_painted', recolor='#3c3f42', rough=0.5), ceiling=S('metal_painted', recolor='#4a4d50'),
                  trim=S('metal_painted', recolor='#4c5054', rough=0.45), column=S('metal_painted', recolor='#55595c'), frame=S('metal_painted', recolor='#3a3d40'), door=S('metal_painted', recolor='#7c807e'),
                  metal='metal_steel', accent=S('metal_painted', recolor='#b06a24'), outside='hull_panel'),
                  skirt='kick', crown=None, window='port', door='hatch', arch='chamfer', ceiling='services', column_kind='rib', panels='tech', win=(1.6, 1.0, 1.0), doorway=(1.4, 2.3), casing=0.15, age=0.5, roofkind='flat'),
    'dungeon': dict(thick=0.8, reveal=0.4, bay=3.5, mats=dict(wall='stone_blocks', floor=S('flagstone', recolor='#55524c'), ceiling='stone_blocks', trim=S('stone_smooth', recolor='#6a665e'), column=S('stone_smooth', recolor='#6a665e'),
                    frame=S('stone_smooth', recolor='#6a665e'), door='wood_rough', outside='stone_blocks'),
                    skirt=None, crown=None, window='slit', door='plank', arch='round', ceiling='barrel', column_kind='square', win=(0.5, 0.8, 2.0), doorway=(1.2, 2.2), age=0.9, casing=0.2),
}


class Style(dict):
    __getattr__ = dict.get

    def m(s, slot):
        v = s['mats'].get(slot)
        if v is None: return None
        if isinstance(v, Mt.Mat): return v
        if isinstance(v, (tuple, list)):
            o = dict(v[1]); age = s.get('age', 0.25)
            o.setdefault('wear', round(age * 0.8, 2)); o.setdefault('dirt', round(age * 0.8, 2))
            return Mt.surface(v[0], **o)
        return Mt.M(v)


def style(name='modern', mats=None, **over):
    """A style by name, optionally adjusted: style('gothic', mats={'floor': 'marble_floor'}, bay=6)."""
    if isinstance(name, Style): base = copy.deepcopy(dict(name))
    else:
        if name not in STYLES: raise KeyError(f'unknown style {name}; have {", ".join(STYLES)}')
        base = copy.deepcopy(BASE); st = copy.deepcopy(STYLES[name]); base['mats'].update(st.pop('mats', {})); base.update(st); base['name'] = name
    base['mats'].update(mats or {}); base.update(over)
    return Style(base)
