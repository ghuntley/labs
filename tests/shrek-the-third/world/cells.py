"""Atlas layouts shared by the model scripts, foliage.py and pictures.py. Values are cell indices or (x, y, w, h)."""
LEAF_GRID = (4, 4)
LEAF = {n: i for i, n in enumerate(['oak', 'birch', 'pine', 'willow', 'palm', 'fern', 'bush', 'cypress',
                                    'grass', 'flowers', 'reeds', 'ivy', 'blossom', 'twigs', 'broad', 'hangmoss'])}
PIC_GRID = (8, 8)
_SMALL = ['portrait1', 'portrait2', 'portrait3', 'portrait4', 'landscape', 'still', 'seascape', 'poster1',
          'poster2', 'poster3', 'news', 'page', 'letter', 'script', 'ticket', 'chart',
          'sign_mug', 'sign_bread', 'sign_shoe', 'sign_potion', 'sign_crown', 'sign_sword', 'sign_apple', 'sign_boot',
          'target', 'clock', 'crest1', 'crest2', 'crest3', 'keys', 'endgrain', 'swirl',
          'blank', 'notice', 'runes', 'label', 'cards', 'moon', 'keepout', 'fruit',
          'ship', 'flowers', 'darts', 'menu', 'crest4', 'wanted', 'stars', 'gingham']
PIC = {n: i for i, n in enumerate(_SMALL)}
for _i, _n in enumerate(['rug1', 'rug2', 'rug3', 'quilt']):
    PIC[_n] = (_i * 2, 6, 2, 2)
