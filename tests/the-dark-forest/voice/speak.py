# Turns subtitle text into the words the voice model should say.
import re
from num2words import num2words

FIX = [
    ('187J3X1', 'one eight seven J three X one'), ('NH558J2', 'N H five five eight J two'), ('275E1', 'two seven five E one'),
    ('Killer 5.2', 'Killer five point two'), ('Hubble II', 'Hubble Two'), ('Tianti III', 'Tyen-tee Three'),
    ('Champs-Elysees', 'Champs Elysees'),
    ('TR317', 'T R three one seven'), ('EM986', 'E M nine eight six'),
]
# Respellings for names the voice model is likely to misread.
SAY = {'Luo': 'Lwoh', 'Ji': 'Jee', 'Ye': 'Yeh', 'Qiang': 'Chyahng', 'Xiaoming': 'Shyow-ming', 'Zhang': 'Jahng',
       'Beihai': 'Bay-high', 'Zhuang': 'Jwahng', 'Xia': 'Shyah', 'Xizi': 'Shee-dzuh', 'Zhao': 'Jow', 'Xin': 'Shin', 'Xiong': 'Shyong',
       'Weisi': 'Way-suh', 'Wenjie': 'Wen-jyeh', 'Yanxu': 'Yen-shoo', 'Yuanchao': 'Ywen-chow', 'Qin': 'Chin', 
       'Mozi': 'Mwaw-dzuh', 'Yue': 'Yweh', 'Xi': 'Shee', 'Guo': 'Gwoh', 'Taihang': 'Tie-hahng',
       'Xibaipo': 'Shee-bye-pwaw',
       'Yuanfang': 'Ywen-fahng', 'Beifang': 'Bay-fahng', 'Kunpeng': 'Koon-pung', 'Wannian': 'Wahn-nyen', 'Inoue': 'Ee-no-way',
       'Tianti': 'Tyen-tee', 'UN': 'U N', 
       'Xiang': 'Shyahng',
       
       'Io': 'Eye-oh', 'Meiji': 'May-jee'}

def num(m):
    s = m.group(0).replace(',', '')
    if '.' in s: return num2words(float(s))
    n = int(s)
    return (num2words(n, to='year') if 1900 <= n <= 2199 and ',' not in m.group(0) else num2words(n)).replace(',', '')

def speak(t):
    for a, b in FIX: t = t.replace(a, b)
    t = re.sub(r'\bDr\b', 'Doctor', t); t = re.sub(r'\bMr\b', 'Mister', t)
    t = re.sub(r'\d[\d,]*\d(\.\d+)?|\d(\.\d+)?', num, t)
    t = re.sub(r"[A-Za-z]+", lambda m: SAY.get(m.group(0), m.group(0)), t)
    t = t.replace('"', '').replace(';', ',')
    return t[0].upper() + t[1:]
