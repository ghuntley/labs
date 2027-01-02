# Turns written text, including technical shorthand, into words a voice can read.
import re

ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split()

def num(n):
    if n < 20: return ONES[n]
    if n < 100: return TENS[n // 10] + ('' if n % 10 == 0 else '-' + ONES[n % 10])
    if n < 1000: return ONES[n // 100] + ' hundred' + ('' if n % 100 == 0 else ' ' + num(n % 100))
    return num(n // 1000) + ' thousand' + ('' if n % 1000 == 0 else ' ' + num(n % 1000))

def year(n):
    if 2000 <= n < 2010: return num(n)
    return num(n // 100) + ' ' + (num(n % 100) if n % 100 >= 10 else 'oh ' + num(n % 100) if n % 100 else 'hundred')

LIT = [
 ('Where to go first. ', ''), ('1 Kings 6:21 ', ''), ('1969-2018', 'nineteen sixty-nine to twenty eighteen'), ('1980s', 'nineteen eighties'),
 ('Terry A. Davis', 'Terry A Davis'), ('CAD/CAM', 'cad cam'), ('FPGA', 'F P G A'), ('VAX', 'vax'), ('FreeDOS', 'Free Doss'), ('LZW', 'L Z W'),
 ('Runge-Kutta', 'Roonguh Koota'), ("Knuth's", "Kuh-nooth's"), ('Ring-0', 'Ring zero'), ('640x480', 'six forty by four eighty'), ('640 by 480', 'six forty by four eighty'),
 ('640 KB', 'six hundred and forty kilobytes'), ('512 MB', 'five hundred and twelve megabytes'), ('2 GB', 'two gigabytes'), ('x86-64', 'x eighty-six sixty-four'),
 ('BootHDIns', 'Boot H D Ins'), ("':' is", 'A colon is'), ("'~' is", 'a tilde is'), ('.BIN', 'dot bin'),
 ('"Score:%d\\n",score;', 'quote, score, percent D, end quote, comma, score.'), ("'ABC'", 'A B C'), ('Test(,3)', 'Test, comma, three'), ('&Fun', 'ampersand Fun'),
 ('& ^ | bind tighter than + and -', 'the bitwise operators bind tighter than plus and minus'), ('if (13<=age<20)', 'if thirteen is less than or equal to age, less than twenty'),
 ('?: operator', 'ternary operator'), ('case 4...7:', 'Case four to seven'), ('case:', 'case'), ('start: and end:', 'Start and end'), ('p(U8 *)', 'P, U eight pointer'),
 ("try { throw('Oops'); } catch PutExcept;", 'Try, throw Oops, catch Put Except.'), ('Fs->except_ch', 'F S, except char'), ('Fs->draw_it', 'F S, draw it'),
 ('#exe { }', 'Hash exe'), ('__LINE__ and __FILE__', 'line and file'), ('#include', 'include'), ('#help_index', 'help index'),
 ('asm { } blocks', 'assembly blocks'), ('MOV RAX,U64 [RBP]', 'move R A X, U sixty-four, R B P'), ('@@labels', 'double-at labels'), ('DU8', 'D U eight'), ('IMPORT', 'Import'),
 ('%d integer %X hex %c characters %s string %f float', 'Percent D, integer. Percent X, hex. Percent C, characters. Percent S, string. Percent F, float'),
 ('%,d', 'Percent comma D'), ('%5hc', 'Percent five H C'), ('%D and %T', 'Percent capital D and percent T'), ('%z', 'Percent Z'), ('%p', 'Percent P'),
 ('G;', 'G'), ('Uf("Name")', 'U F'), ('S;', 'S'), ('Prof;', 'Prof'), ('ProfRep;', 'Prof Rep'), ('TaskRep;', 'Task Rep'),
 ('::/StartOS.HC', 'Start O S'), ('~/MakeHome.HC', 'Make Home'), ('ms.pos.x, ms.pos.y and ms.pos.z', 'Mouse pos X, Y and Z'), ("File { Save(,'S'); }.", 'File, Save, S.'),
 ('Shift-Esc', 'Shift Escape'), ("'r' renames, 'd' makes", 'R renames, D makes'), ('4x4', 'four by four'), ('ROP_COLLISION', 'R O P collision'), ('CCtrl', 'C Control'), ('CD3', 'C D three'),
 ('CMathODE', 'C Math O D E'), ('DCAlias', 'D C Alias'), ('Sprite3', 'Sprite three'),
 ('Masks accept * and ?, several patterns split by \';\', and \'!\' to exclude: "/Demo/*.HC*;*.DD*". Flags such as +r recurse.',
  'Masks accept star and question mark, several patterns split by semicolons, and an exclamation mark to exclude. Flags such as plus R recurse.'),
 ('Snd(ona)', 'Sound, with an ohna,'), ('An ona', 'An ohna'), ('440 Hz', 'four hundred and forty hertz'), ('w h q e s for lengths, t for triplets', 'W, H, Q, E and S for lengths, T for triplets'),
 ('# and b, R for rest', 'sharp and flat, R for rest'), ('music.tempo', 'Music tempo'), ('tS', 'T S'), ('I/O', 'I O'), ('::/Demo', 'the Demo folder'),
 ('5.03', 'five point oh three'), ('5.00', 'five point oh'), ('2.5 by 1.5 by 1.5', 'two and a half by one and a half by one and a half'),
 ('AOT ahead of time · JIT just in time · AC AutoComplete · Bttn button · Cnt count · Dbg debug · DC device context · Dft default · Drv drive · Dsk disk · Glbl global · Gr graphics · Que queue · Scrn screen · Src source · Stk stack · Snd sound · Win window.',
  'A O T, ahead of time. Jit, just in time. A C, autocomplete. D C, device context. And the rest are clipped words for button, count, debug, default, drive, disk, global, graphics, queue, screen, source, stack, sound and window.'),
 ('LoseThos', 'Lose Thoss'), ('C++', 'C plus plus'), ('MAlloc', 'M alloc'), ('MSize', 'M size'), ('CDate', 'C date'), ('MemCpy', 'mem copy'), ('JobQue', 'Job Queue'),
 ('GetMsg', 'Get Message'), ('Dbg', 'Debug'), ('GrRect', 'G R Rect'), ('InFiles', 'In Files'), ('DolDoc', 'Doll Doc'), ('TOSZ', 'T O S Z'), ('HPET', 'H P E T'),
 ('Fs', 'F S'), ('Gs', 'G S'), ('Bts', 'B T S'), ('Btr', 'B T R'), ('Btc', 'B T C'), ('Bt', 'B T'), ('JIT', 'jit'), ('DOS', 'doss'), ('MIDI', 'middy'), ('FAT', 'fat'),
 ('goto', 'go-to'), ('Cd', 'C D'), ('No main().', 'No main function.'), ('typedef', 'type def'), ('struct', 'struct'), ('diff and', 'diff and'), ('Psalmody', 'Salmody'), ('GrModels', 'G R Models'), ('DunGen', 'Dun Gen'),
 ('X-Caliber', 'Excalibur'), ('Varoom', 'Vroom'), ('Giotto', 'Jotto'), ('Jachin', 'Jaykin'), ('shew', 'show'), ('subtilty', 'subtlety'), ('intreat', 'entreat'),
 ('fulness', 'fullness'), ('enquired', 'inquired'), ('conies', 'coneys'), ('lovingkindness', 'loving kindness'), ('for ever', 'forever'), ('LORD', 'Lord'), ('GOD', 'God'),
 ('OKAY', 'okay'),
]
CAPS = {'GPU', 'CPU', 'VGA', 'ATA', 'USB', 'GCC', 'CDC', 'PCI', 'PC', 'CD', 'FS', 'ISO', 'BIOS', 'RAM'}
KEEP = {'RAM': 'ram', 'BIOS': 'bios', 'ISO': 'I S O'}

def keys(m):
    names = {'CTRL': 'Control', 'ALT': 'Alt', 'SHIFT': 'Shift', 'ESC': 'Escape', 'SPACE': 'Space', 'ENTER': 'Enter'}
    return ' '.join(names.get(k, 'F ' + num(int(k[1:])) if re.fullmatch(r'F\d+', k) else k.upper()) for k in m.group(1).split('-'))

def speak(t):
    t = t.replace('…', '...').replace('·', ',') if 'AOT' not in t else t
    t = re.sub(r'(?<!I/)\bO (?=[a-zA-Z]{2})', 'Oh ', t)
    t = re.sub(r'(?<!an)(?<! o)(?<!Pres)(\w) <', r'\1, <', t)
    t = re.sub(r'\. \(([^)]*)\)', r'. \1', t)
    t = re.sub(r'<([A-Za-z0-9-]+)>', keys, t)
    t = re.sub(r'\b(20[01]\d) (?=[A-Z])', lambda m: 'In ' + year(int(m.group(1))) + ', ', t)
    t = re.sub(r'(^|\. )/(Kernel|Compiler|Adam|Apps|Demo|Doc|Home) ', r'\1\2: ', t)
    for a, b in LIT:
        if re.fullmatch(r'[A-Za-z]+', a): t = re.sub(r'\b' + a + r'\b', b, t)
        elif a in ('shew', 'intreat'): t = t.replace(a, b)
        else: t = t.replace(a, b)
    t = re.sub(r'(?<![\w.])\.Z\b', 'dot Z', t)
    t = t.replace('()', '')
    t = re.sub(r'\b([IUF])(0|8|64)\b', lambda m: m.group(1) + ' ' + num(int(m.group(2))), t)
    t = re.sub(r'\b([23])D\b', lambda m: num(int(m.group(1))) + ' D', t)
    t = re.sub(r'\b(Temple|Sparrow)OS\b', r'\1 O S', t)
    t = re.sub(r'\bHolyC\b', 'Holy C', t)
    t = re.sub(r'\bGr([A-Z])', r'G R \1', t)
    t = re.sub(r'\b([A-Z][a-z]+(?:[A-Z][a-z]+)+)\b', lambda m: m.group(1) if m.group(1) in ('BitTorrent',) else re.sub(r'(?<=[a-z])(?=[A-Z])', ' ', m.group(1)), t)
    t = re.sub(r'\b[A-Z]{2,4}\b', lambda m: KEEP.get(m.group(), ' '.join(m.group())) if m.group() in CAPS else m.group(), t)
    t = re.sub(r'\b(19\d\d|20[0-2]\d)\b', lambda m: year(int(m.group())), t)
    t = re.sub(r'\d[\d,]*\d|\d', lambda m: num(int(m.group().replace(',', ''))), t)
    t = re.sub(r'\s*\(([^)]*)\)', r', \1,', t).replace(',.', '.').replace(',,', ',')
    t = t.replace('&', 'and').replace('"', '')
    t = re.sub(r'\s+', ' ', t).strip()
    if t and t[-1] not in '.!?,': t += '.'
    t = re.sub(r'(^|[.!?] )([a-z])', lambda m: m.group(1) + m.group(2).upper(), t)
    return t
