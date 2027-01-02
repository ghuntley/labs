"""Where each picture sits in the atlases of the `leith` and `mates` acts. Plain Python, so that Blender can read it.
Painters in this folder fill the atlases; builders lay the pictures on with `rect`."""
import os, json

HERE = os.path.dirname(os.path.abspath(__file__))


class Atlas:
    """A packed sheet. sizes: {name: (w, h)} in pixels. Keep the order fixed or rebuild what uses it."""
    def __init__(s, name, W, H, sizes, pad=4):
        s.name, s.W, s.H, s.sizes, s.box = name, W, H, dict(sizes), {}
        free = [(0, 0, W + pad, H + pad)]; s.used = 0
        for k, (w, h) in sorted(s.sizes.items(), key=lambda e: (-max(e[1]), -e[1][0] * e[1][1], e[0])):
            pw, ph = w + pad, h + pad
            fit = [(fy, fx) for fx, fy, fw, fh in free if fw >= pw and fh >= ph]
            assert fit, f'{name} is full at {k}'
            y, x = min(fit); s.box[k] = (x, y, w, h); s.used = max(s.used, y + h); out = []
            for fx, fy, fw, fh in free:
                if x >= fx + fw or x + pw <= fx or y >= fy + fh or y + ph <= fy: out.append((fx, fy, fw, fh)); continue
                if x > fx: out.append((fx, fy, x - fx, fh))
                if x + pw < fx + fw: out.append((x + pw, fy, fx + fw - x - pw, fh))
                if y > fy: out.append((fx, fy, fw, y - fy))
                if y + ph < fy + fh: out.append((fx, y + ph, fw, fy + fh - y - ph))
            out = list(dict.fromkeys(out))
            free = [a for a in out if not any(a != b and b[0] <= a[0] and b[1] <= a[1] and b[0] + b[2] >= a[0] + a[2] and b[1] + b[3] >= a[1] + a[3] for b in out)]

    @classmethod
    def fixed(c, name, W, H, box):
        """A sheet laid out by hand: {name: (x, y, w, h)}."""
        s = c.__new__(c); s.name, s.W, s.H, s.box = name, W, H, dict(box); s.sizes = {k: (b[2], b[3]) for k, b in box.items()}; s.used = max(b[1] + b[3] for b in box.values()); return s

    def rect(s, k, a=0, b=0, c=1, d=1, e=2.):
        """(u0, v0, u1, v1), or a part of it given in 0..1 from the lower left."""
        x, y, w, h = s.box[k]
        u0, u1, v0, v1 = (x + e) / s.W, (x + w - e) / s.W, 1 - (y + h - e) / s.H, 1 - (y + e) / s.H
        return (u0 + (u1 - u0) * a, v0 + (v1 - v0) * b, u0 + (u1 - u0) * c, v0 + (v1 - v0) * d)

    def aspect(s, k): w, h = s.sizes[k]; return w / h


def data(name):
    """Measurements a painter left for the builders."""
    p = os.path.join(HERE, name + '.json')
    return json.load(open(p)) if os.path.exists(p) else {}


# ------------------------------------------------------------ shop interiors
# name: back wall of the room in the picture (left, top, right, bottom, in 0..1 from the top left) and depth over width
ROOMS = {
    'books': (.26, .14, .76, .68, .8), 'cafe': (.24, .17, .78, .60, .9), 'charity': (.23, .12, .80, .68, .8), 'chemist': (.28, .24, .73, .72, .7),
    'chips': (.20, .14, .81, .60, .9), 'fashion': (.22, .16, .80, .72, .8), 'news': (.27, .18, .73, .70, .8), 'offy': (.26, .15, .78, .74, .8),
    'pub': (.22, .30, .80, .72, .8), 'records': (.25, .18, .77, .74, .8), 'shoes': (.19, .15, .82, .63, .9), 'sport': (.24, .19, .75, .64, .9),
    'store': (.21, .23, .82, .56, 1.1), 'tartan': (.26, .17, .75, .76, .7), 'travel': (.23, .18, .77, .66, .9), 'tv': (.22, .16, .80, .70, .8),
    'video': (.32, .23, .70, .66, 1.0), 'picnic': (.13, .02, .88, .76, .45), 'bank': (.28, .27, .75, .64, 1.0), 'jewels': (.29, .15, .71, .60, .9),
    'fruit': (.14, .16, .84, .66, .8), 'hardware': (.31, .12, .72, .73, .8), 'laundry': (.20, .17, .78, .64, .9),
}
MANNEQUINS = 8
SHOPS = Atlas('n_shops', 2048, 2048, {**{k: (406, 340) for k in ROOMS}, **{f'd{i}': (150, 320) for i in range(MANNEQUINS)}, 'white': (32, 32), 'dark': (32, 32), 'warm': (32, 32)}, 4)

# ------------------------------------------------------------ shop signs
# key: (text, ground, letters, face, style, room, sub)
# style: gilt (painted board with gold line), box (back-lit plastic), plain, stripe, script
SIGNS = {
    'chemist': ('Dispensing Chemist', '#1c2f5c', '#f2f2ee', 'playfair', 'box', 'chemist', 'McKAY & SON'),
    'records': ('VINYL FRONTIER', '#8a1c1c', '#f2cc3a', 'bungee', 'stripe', 'records', 'LPs  TAPES  CDs'),
    'modes': ('Claudette', '#232326', '#e8c8d4', 'playfair', 'script', 'fashion', 'FASHIONS'),
    'electrical': ('BRIGHTSIDE ELECTRICAL', '#d8b020', '#1a1a1a', 'archivo', 'box', 'tv', 'TV  VIDEO  RENTALS'),
    'tartan': ('The Tartan House', '#1c4430', '#e6d29a', 'cinzel', 'gilt', 'tartan', 'KILTS  KNITWEAR  CASHMERE'),
    'shoes': ('STRIDE SHOES', '#e6e2d6', '#a82020', 'archivo', 'stripe', 'shoes', 'FOR ALL THE FAMILY'),
    'cards': ('Cards & Gifts', '#5e2a52', '#f0e0c0', 'lobster', 'script', 'news', ''),
    'travel': ('SUNSEEK TRAVEL', '#1e6a8e', '#ffffff', 'righteous', 'box', 'travel', 'HOLIDAYS ABROAD'),
    'books': ('Henderson Books', '#3a2618', '#e0c078', 'dmserif', 'gilt', 'books', 'BOOKSELLERS SINCE 1891'),
    'burgers': ('BIG BITE BURGERS', '#c8501a', '#fbe8b0', 'shrikhand', 'stripe', 'cafe', ''),
    'hifi': ('HI-FI CENTRE', '#161616', '#e8483a', 'righteous', 'box', 'tv', 'STEREO  VIDEO  COMPACT DISC'),
    'sport': ('PENTLAND SPORTS', '#2e5a24', '#f4f4e8', 'archivo', 'stripe', 'sport', ''),
    'jewels': ('Cairncross Jewellers', '#1a1a22', '#d8b868', 'cinzel', 'gilt', 'jewels', 'DIAMONDS  WATCHES  REPAIRS'),
    'society': ('FORTH BUILDING SOCIETY', '#e8e4d8', '#1c4a8a', 'roboto', 'box', 'bank', ''),
    'menswear': ('GILMOUR & HAY', '#2a3440', '#e8e0cc', 'cinzel', 'gilt', 'fashion', 'GENTLEMEN\'S OUTFITTERS'),
    'woollen': ('Caledonian Woollens', '#6a1a1a', '#f0e0b8', 'playfair', 'gilt', 'tartan', 'EST. 1902'),
    'variety': ('VALUE VARIETY STORES', '#b01c1c', '#ffffff', 'archivo', 'box', 'store', ''),
    'tobacco': ('Tobacconist', '#4a1a1a', '#e8d8a0', 'dmserif', 'gilt', 'news', ''),
    'bank': ('BANK', '#1e2a4a', '#e8e8e8', 'cinzel', 'gilt', 'bank', ''),
    'store': ('MACALLAN & ROSS', '#16382c', '#e8c878', 'cinzel', 'gilt', 'store', ''),
    'hotel': ('THE CALTON HOTEL', '#2a2a26', '#d8c088', 'cinzel', 'gilt', 'pub', ''),
    'station': ('WAVERLEY STATION', '#1a2a5a', '#f0f0f0', 'roboto', 'box', '', ''),
    'calton': ('CALTON ROAD', '#ece8dc', '#141414', 'oswald', 'street', '', 'CITY OF EDINBURGH'),
    'newscafe': ('The Copper Kettle', '#5a3a24', '#f0dcb0', 'lobster', 'script', 'cafe', 'TEA ROOM'),
    'video2': ('REEL DEAL VIDEO', '#1a2a7a', '#f0c020', 'bungee', 'box', 'video', ''),
    # Leith Walk
    'volley': ('THE VOLLEY', '#5a1414', '#e8c060', 'cinzel', 'gilt', 'pub', 'ALES  WINES  SPIRITS'),
    'turf': ('TURF ACCOUNTANT', '#1a3a7a', '#f0f0f0', 'archivo', 'box', '', 'LICENSED BETTING OFFICE'),
    'video': ('VIDEO CITY', '#d8a810', '#1a2a7a', 'bungee', 'box', 'video', ''),
    'snooker': ('SNOOKER CLUB', '#0e3a24', '#e8e8d0', 'alfa', 'gilt', '', ''),
    'offsales': ('OFF SALES', '#6a1a1a', '#e8d8a0', 'alfa', 'gilt', 'offy', 'WINES  SPIRITS  BEER'),
    'chippy': ('FISH & CHIPS', '#1e4a6a', '#f0f0e0', 'shrikhand', 'box', 'chips', ''),
    'fruit': ('FRUIT & VEG', '#3a5a2a', '#f0e0a0', 'alfa', 'plain', 'fruit', ''),
    'pawn': ('PAWNBROKER', '#6a4e1a', '#f0e8d0', 'dmserif', 'gilt', 'jewels', 'CASH LOANS'),
    'charity': ('CHARITY SHOP', '#4a2a5a', '#f0f0f0', 'righteous', 'plain', 'charity', ''),
    'laundry': ('LAUNDERETTE', '#1a3a5a', '#f0f0f0', 'righteous', 'box', 'laundry', ''),
    'cafe': ('Caffe Roma', '#8a3a1a', '#f0e0c0', 'lobster', 'script', 'cafe', ''),
    'tolet': ('TO LET', '#e8e8e0', '#b02020', 'archivo', 'plain', '', 'RETAIL UNIT  031 555 0142'),
    'hardware': ('HARDWARE', '#1e3a2e', '#e8d8a0', 'alfa', 'gilt', 'hardware', 'IRONMONGER'),
    'tvrental': ('TV RENTAL', '#4a4a5a', '#f0d040', 'righteous', 'box', 'tv', ''),
    'kebab': ('KEBAB HOUSE', '#8a1a3a', '#f0e0a0', 'shrikhand', 'box', 'chips', ''),
    'newsagent': ('NEWSAGENT', '#5e5e26', '#f0f0e0', 'archivo', 'plain', 'news', 'CONFECTIONERY  TOBACCO'),
    'leithwalk': ('LEITH WALK', '#ece8dc', '#141414', 'oswald', 'street', '', 'CITY OF EDINBURGH'),
    'kiosk': ('NEWSPAPERS', '#1e4a34', '#e8d8a0', 'alfa', 'plain', '', ''),
    'busstop': ('BUS STOP', '#e8e4d8', '#8a1a20', 'archivo', 'plain', '', ''),
}
# square projecting signs and window cards
BLADES = ['chemist', 'records', 'modes', 'electrical', 'tartan', 'shoes', 'travel', 'books', 'burgers', 'hifi', 'sport', 'jewels', 'society', 'video2', 'volley', 'video', 'pawn', 'cafe']
CARDS = ['sale', 'half', 'open', 'closed', 'closing', 'offer', 'summer', 'newin', 'bill1', 'bill2', 'menu', 'prices', 'cards1', 'cards2', 'clock', 'credit']
BOARD = Atlas('n_signs', 2048, 2048, {**{k: (680, 92) for k in SIGNS}, **{'b_' + k: (168, 168) for k in BLADES}, **{'c_' + k: (168, 224) for k in CARDS}}, 2)

# ------------------------------------------------------------ fronts of buildings
FRONTS = Atlas('n_front', 2048, 2048, {'grand': (1020, 1020), 'modern': (1020, 1020), 'stone': (1020, 1020), **{f'w{i}': (250, 340) for i in range(8)},
                                        'blind': (500, 320), 'net': (500, 320)}, 4)
# bays across and storeys up in each front
BAYS = {'grand': (4, 2), 'modern': (10, 4), 'stone': (4, 4)}

# ------------------------------------------------------------ Swanney's room and other squats
DEN = Atlas.fixed('n_den', 1024, 1024, {'chalk': (0, 0, 600, 800), 'mattress': (604, 0, 420, 746), 'tick': (0, 804, 600, 80), 'tick2': (604, 750, 420, 274), 'fizz': (0, 888, 298, 136), 'scrawl': (302, 888, 298, 136)})
# back-lit glazing: red paint on glass, the tenements across the street, plain sky
GLAZE = Atlas.fixed('n_glaze', 1024, 512, {'red': (0, 0, 284, 512), 'across': (288, 0, 736, 414), 'day': (288, 418, 736, 94)})
