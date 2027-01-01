// Hand-painted signboards, truck art and posters, drawn once into one canvas.
import * as THREE from 'three';
import { WHITE } from './geo.js';
import { rng } from '../util.js';

const SIZE = 2048, TALL = 4096, PAD = 6;
export const FONT = {
  sign: '"Baloo", "Noto Sans Devanagari", sans-serif',
  hand: '"Kalam", "Noto Sans Devanagari", cursive',
  deco: '"Shrikhand", Georgia, serif',
  tall: '"Teko", Impact, sans-serif',
};

export const SHOPS = [
  ['SHARMA SWEETS', 'शर्मा स्वीट्स', '#c8102e', '#ffe14d'],
  ['GUPTA GENERAL STORE', 'गुप्ता जनरल स्टोर', '#0b5cad', '#ffffff'],
  ['NEW LUCKY TAILORS', 'न्यू लकी टेलर्स', '#ffd21f', '#b3121f'],
  ['ANNAPURNA BHOJANALAYA', 'अन्नपूर्णा भोजनालय', '#127a3e', '#fff3c4'],
  ['MOBILE POINT', 'मोबाइल रिपेयर', '#16161a', '#35e0ff'],
  ['IRANI CHAI & BUN MASKA', 'चाय • बन मस्का', '#f4ead2', '#7a2e12'],
  ['LAXMI JEWELLERS', 'लक्ष्मी ज्वेलर्स', '#7a0f2e', '#ffcf4a'],
  ['PATEL MEDICAL', 'पटेल मेडिकल', '#ffffff', '#0a8a4a'],
  ['STAR XEROX & STD', 'ज़ेरॉक्स', '#ff7a00', '#1b1b6e'],
  ['BOMBAY HARDWARE', 'हार्डवेयर', '#233a7a', '#ffd21f'],
  ['KAVERI SILKS', 'कावेरी सिल्क्स', '#b0127a', '#fff0a0'],
  ['PUNJAB DA DHABA', 'पंजाब दा ढाबा', '#e8401c', '#ffffff'],
  ['UDUPI TIFFIN CENTRE', 'इडली • डोसा • वड़ा', '#1f8a70', '#ffffff'],
  ['FRIENDS AUTO PARTS', 'ऑटो पार्ट्स', '#ffcc00', '#111111'],
  ['ROYAL BAKERY', 'रॉयल बेकरी', '#5a2d82', '#ffd9f0'],
  ['KHAN OPTICALS', 'चश्मा घर', '#00a0c6', '#ffffff'],
  ['AGARWAL KIRANA', 'किराना स्टोर', '#f26a1b', '#fffbe0'],
  ['MODERN HAIR SALOON', 'हेयर सैलून', '#202060', '#ff8fb0'],
  ['BHARAT ELECTRICALS', 'भारत इलेक्ट्रिकल्स', '#d9f2ff', '#c01818'],
  ['MADRAS FILTER COFFEE', 'फ़िल्टर कॉफ़ी', '#4a2a16', '#ffd27a'],
  ['CHAWLA PANEER BHANDAR', 'पनीर भंडार', '#fff200', '#0a3d91'],
  ['DELUXE FOOTWEAR', 'जूते • चप्पल', '#00897b', '#ffffff'],
  ['SINGH MOTOR WORKS', 'पंचर • डेंटिंग • पेंटिंग', '#c62828', '#ffffff'],
  ['AMRIT TUTORIALS', 'IIT • NEET • SPOKEN ENGLISH', '#ffffff', '#d4145a'],
  ['NOORANI BIRYANI HOUSE', 'बिरयानी', '#0d4d2c', '#ffd54a'],
  ['RAJU PAAN BHANDAR', 'पान भंडार', '#7cb518', '#5a0000'],
  ['CITY TRAVELS', 'टूर्स एंड ट्रेवल्स', '#3f51b5', '#ffffff'],
  ['GOKUL DAIRY', 'शुद्ध दूध • दही', '#e3f2fd', '#0d47a1'],
  ['APNA BAZAAR', 'अपना बाज़ार', '#ff4081', '#ffffff'],
  ['VIJAY SPORTS', 'क्रिकेट किट', '#ff9800', '#ffffff'],
  ['MEENAKSHI FLOWER MART', 'फूल वाले', '#ad1457', '#c5ff9e'],
  ['HOTEL SEA VIEW', 'लॉजिंग • बोर्डिंग', '#006064', '#ffe082'],
];

export const POSTERS = [
  ['THUMKA', 'THUNDER', '#ff3d00', '#ffd600', 'A RAZZMATAZZ MUSICAL'],
  ['PYAAR KA', 'PUNCTURE', '#d500f9', '#00e5ff', 'LOVE. LOSS. LOW TYRE PRESSURE.'],
  ['INSPECTOR', 'CHILLI', '#b71c1c', '#ffab00', 'TOO HOT TO HANDLE'],
  ['METER', 'DOWN', '#004d40', '#ffee58', 'THIS AUTO STOPS FOR NO ONE'],
  ['ONCE MORE', 'IN MONSOON', '#1a237e', '#80d8ff', 'IN CINEMAS THIS FRIDAY'],
  ['JALEBI', 'JUNCTION', '#e65100', '#fff59d', 'SWEETER. STICKIER. LOUDER.'],
];
const ADS = [
  ['BHATIA TOW & CLAMP', 'We park. You pay.', '#5b1f99', '#ffd400'],
  ['CHAI-O-CLOCK', 'Cutting chai, full power', '#bf360c', '#fff8e1'],
  ['SKYLINE HEIGHTS', '2 & 3 BHK • 40 min from the city*', '#0d2b52', '#7fe3ff'],
  ['GULAB OIL', 'For hair that overtakes', '#880e4f', '#ffeb3b'],
  ['ZOOMTEL 5G', 'Faster than the flyover', '#d50000', '#ffffff'],
  ['DR. TUTOR CLASSES', 'Sharma ji ka beta studied here', '#1b5e20', '#ffffff'],
];

export const cells = {};

export function buildAtlas() {
  const cv = document.createElement('canvas');
  cv.width = SIZE; cv.height = TALL;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, SIZE, TALL);
  const R = rng(77);
  let cx = 0, cy = 0, rowH = 0;
  const alloc = (name, w, h, draw) => {
    if (cx + w + PAD * 2 > SIZE) { cx = 0; cy += rowH; rowH = 0; }
    const x = cx + PAD, y = cy + PAD;
    cx += w + PAD * 2; rowH = Math.max(rowH, h + PAD * 2);
    if (cy + rowH > TALL) console.warn('atlas full', name);
    g.save();
    g.beginPath(); g.rect(x - PAD, y - PAD, w + PAD * 2, h + PAD * 2); g.clip();
    g.translate(x, y);
    draw(g, w, h);
    g.restore();
    // flipY canvas textures: v up
    const c = { u0: (x + 1) / SIZE, u1: (x + w - 1) / SIZE, v0: 1 - (y + h - 1) / TALL, v1: 1 - (y + 1) / TALL, aspect: w / h };
    cells[name] = c;
    return c;
  };
  const fill = (g, col, w, h) => { g.fillStyle = col; g.fillRect(-PAD, -PAD, w + PAD * 2, h + PAD * 2); };
  const text = (g, s, x, y, size, maxW, col, font = FONT.sign, o = {}) => {
    g.font = `${o.weight || ''} ${size}px ${font}`;
    const m = g.measureText(s).width;
    const k = Math.min(1, maxW / m);
    g.save(); g.translate(x, y); g.scale(o.squash === false ? 1 : k, o.squash === false ? k : Math.min(1, k * 1.5));
    g.textAlign = o.align || 'center'; g.textBaseline = 'middle';
    if (o.shadow) { g.fillStyle = o.shadow; g.fillText(s, size * 0.06, size * 0.07); }
    if (o.stroke) { g.lineJoin = 'round'; g.lineWidth = o.lw || size * 0.14; g.strokeStyle = o.stroke; g.strokeText(s, 0, 0); }
    g.fillStyle = col; g.fillText(s, 0, 0);
    g.restore();
  };
  const grime = (g, w, h, n = 30, a = 0.08) => {
    for (let i = 0; i < n; i++) { g.fillStyle = `rgba(60,40,20,${R() * a})`; g.fillRect(R() * w, R() * h, R() * w * 0.2, 1 + R() * h * 0.3); }
  };

  const wc = alloc('white', 16, 16, (g, w, h) => fill(g, '#fff', w, h));
  WHITE.u0 = (wc.u0 + wc.u1) / 2; WHITE.v0 = (wc.v0 + wc.v1) / 2;

  // ---- big posters first so rows pack well
  cells.posters = POSTERS.map(([a, b, c1, c2, tag], i) => alloc('poster' + i, 384, 192, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, c1); gr.addColorStop(1, '#120018');
    fill(g, gr, w, h);
    g.save(); g.translate(w * 0.76, h * 0.55);
    for (let k = 0; k < 18; k++) { g.rotate(Math.PI / 9); g.fillStyle = k % 2 ? c2 + '55' : '#ffffff18'; g.beginPath(); g.moveTo(0, 0); g.lineTo(400, -40); g.lineTo(400, 40); g.fill(); }
    g.restore();
    // hero silhouette with flares and shades
    g.save(); g.translate(w * 0.77, h);
    g.fillStyle = '#150a14';
    g.beginPath(); g.moveTo(-70, 0); g.quadraticCurveTo(-62, -78, 0, -84); g.quadraticCurveTo(62, -78, 70, 0); g.fill();
    g.fillStyle = ['#e53935', '#fdd835', '#8d6e63', '#fafafa', '#26a69a', '#ff7043'][i];
    g.beginPath(); g.moveTo(-58, 0); g.quadraticCurveTo(-54, -70, 0, -76); g.lineTo(0, 0); g.fill();
    g.beginPath(); g.moveTo(58, 0); g.quadraticCurveTo(54, -70, 0, -76); g.lineTo(0, 0); g.fill();
    g.fillStyle = '#150a14'; g.beginPath(); g.moveTo(-16, -76); g.lineTo(0, -36); g.lineTo(16, -76); g.fill();
    g.fillStyle = '#b97a50'; g.beginPath(); g.ellipse(0, -108, 27, 33, 0, 0, 7); g.fill();
    g.fillStyle = '#150a14'; g.beginPath(); g.ellipse(2, -132, 34, 22, -0.1, Math.PI * 0.9, Math.PI * 2.15); g.fill();
    g.fillRect(-24, -118, 20, 12); g.fillRect(4, -118, 20, 12); g.fillRect(-6, -116, 12, 3);
    g.fillStyle = '#fff8'; g.fillRect(-20, -116, 7, 3); g.fillRect(8, -116, 7, 3);
    if (i % 2 === 0) { g.fillStyle = '#150a14'; g.fillRect(-13, -98, 26, 5); }
    g.strokeStyle = '#5a1a10'; g.lineWidth = 3; g.beginPath(); g.arc(4, -94, 8, 0.2, 1.6); g.stroke();
    g.restore();
    text(g, a, 118, 62, 50, 210, c2, FONT.deco, { stroke: '#000', shadow: '#000', lw: 7 });
    text(g, b, 118, 112, 50, 220, '#fff', FONT.deco, { stroke: '#000', shadow: c1, lw: 7 });
    text(g, tag, 118, 160, 17, 210, c2, FONT.sign);
    g.strokeStyle = c2; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
  }));
  cells.ads = ADS.map(([a, b, c1, c2], i) => alloc('ad' + i, 384, 160, (g, w, h) => {
    fill(g, c1, w, h);
    g.fillStyle = c2 + '30'; g.beginPath(); g.arc(w - 40, h / 2, 110, 0, 7); g.fill();
    g.beginPath(); g.arc(w - 40, h / 2, 70, 0, 7); g.fill();
    g.fillStyle = c2; g.fillRect(0, h - 16, w, 16);
    text(g, a, w / 2, 62, 62, w - 36, c2, FONT.tall, { shadow: '#0008' });
    text(g, b, w / 2, 112, 24, w - 50, '#fff', FONT.sign);
  }));

  // ---- truck art
  const truckPal = [['#d7261e', '#ffd000', '#0a7d3c', '#1565c0'], ['#f57c00', '#fff176', '#6a1b9a', '#00838f'], ['#0d47a1', '#ff4081', '#ffea00', '#00c853'], ['#1b7f3b', '#ffcc00', '#e53935', '#ffffff']];
  const flower = (g, x, y, r, c1, c2) => {
    g.fillStyle = c1;
    for (let k = 0; k < 8; k++) { g.beginPath(); g.ellipse(x + Math.cos(k * 0.785) * r * 0.6, y + Math.sin(k * 0.785) * r * 0.6, r * 0.45, r * 0.25, k * 0.785, 0, 7); g.fill(); }
    g.fillStyle = c2; g.beginPath(); g.arc(x, y, r * 0.35, 0, 7); g.fill();
  };
  const zigzag = (g, y, w, s, c1, c2) => {
    g.fillStyle = c1; g.fillRect(0, y, w, s);
    g.fillStyle = c2;
    for (let x = 0; x < w; x += s * 2) { g.beginPath(); g.moveTo(x, y + s); g.lineTo(x + s, y); g.lineTo(x + s * 2, y + s); g.fill(); }
  };
  const slogans = ['बुरी नज़र वाले तेरा मुँह काला', 'देखो मगर प्यार से', 'फिर मिलेंगे', 'माँ का आशीर्वाद'];
  cells.truckBack = truckPal.map((p, i) => alloc('tback' + i, 256, 224, (g, w, h) => {
    fill(g, p[0], w, h);
    zigzag(g, 0, w, 14, p[2], p[1]); zigzag(g, h - 14, w, 14, p[2], p[1]);
    g.strokeStyle = '#0003'; g.lineWidth = 2;
    for (let y = 30; y < h; y += 26) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = p[3]; g.fillRect(14, 24, w - 28, 44);
    g.strokeStyle = p[1]; g.lineWidth = 4; g.strokeRect(14, 24, w - 28, 44);
    text(g, slogans[i], w / 2, 47, 28, w - 44, i === 2 ? '#c62828' : '#fff', FONT.hand, { weight: 'bold' });
    text(g, 'HORN', 62, 104, 44, 100, p[1], FONT.deco, { stroke: '#000', lw: 6 });
    text(g, 'PLEASE', 128, 180, 40, 200, '#fff', FONT.deco, { stroke: '#000', lw: 6 });
    g.fillStyle = '#fff'; g.beginPath(); g.arc(196, 108, 34, 0, 7); g.fill();
    g.strokeStyle = p[2]; g.lineWidth = 6; g.stroke();
    text(g, 'OK', 196, 110, 36, 56, '#d50000', FONT.deco);
    flower(g, 40, 142, 13, p[1], '#fff'); flower(g, 128, 108, 20, '#fff', p[3]);
    flower(g, 92, 142, 10, '#fff', p[2]);
  }));
  cells.truckSide = truckPal.map((p, i) => alloc('tside' + i, 512, 128, (g, w, h) => {
    fill(g, p[i % 2 ? 0 : 2], w, h);
    zigzag(g, 0, w, 12, '#111', p[1]); zigzag(g, h - 12, w, 12, '#111', '#fff');
    for (let k = 0; k < 6; k++) {
      const x = 8 + k * 84;
      g.fillStyle = p[(k + i) % 4]; g.fillRect(x, 18, 76, h - 36);
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(x + 3, 21, 70, h - 42);
      if (k % 3 === 1) {
        // lotus / peacock eye
        g.fillStyle = '#00897b'; g.beginPath(); g.ellipse(x + 38, 64, 26, 34, 0, 0, 7); g.fill();
        g.fillStyle = '#ffd54f'; g.beginPath(); g.ellipse(x + 38, 66, 17, 22, 0, 0, 7); g.fill();
        g.fillStyle = '#1a237e'; g.beginPath(); g.arc(x + 38, 68, 11, 0, 7); g.fill();
      } else if (k % 3 === 2) {
        g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x + 38, 28); g.lineTo(x + 66, 64); g.lineTo(x + 38, 100); g.lineTo(x + 10, 64); g.fill();
        flower(g, x + 38, 64, 16, '#e91e63', '#ffeb3b');
      } else flower(g, x + 38, 64, 28, k ? '#fff' : p[1], '#d50000');
    }
  }));
  cells.truckTop = ['ALL INDIA PERMIT', 'GOODS CARRIER', 'JAI KESARABAD', 'ROAD KING'].map((s, i) => alloc('ttop' + i, 256, 64, (g, w, h) => {
    const p = truckPal[i]; fill(g, p[1], w, h); zigzag(g, h - 10, w, 10, p[0], p[2]);
    text(g, s, w / 2, 28, 34, w - 20, p[0] === '#f57c00' ? '#6a1b9a' : '#b71c1c', FONT.deco);
  }));

  // ---- shop signs
  cells.shops = SHOPS.map(([en, hi, bg, fg], i) => alloc('shop' + i, 320, 80, (g, w, h) => {
    fill(g, bg, w, h);
    g.strokeStyle = fg; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8);
    const f = [FONT.sign, FONT.hand, FONT.tall, FONT.sign][i % 4];
    const dark = 'rgba(0,0,0,0.35)';
    if (i % 3 === 0) {
      text(g, hi, w / 2, 30, 38, w - 30, fg, FONT.hand, { weight: 'bold', shadow: dark });
      text(g, en, w / 2, 62, 20, w - 40, fg, FONT.sign);
    } else {
      text(g, en, w / 2, 32, f === FONT.tall ? 46 : 34, w - 28, fg, f, { shadow: dark, weight: f === FONT.hand ? 'bold' : '' });
      text(g, hi, w / 2, 62, 20, w - 60, fg, FONT.sign);
    }
    grime(g, w, h, 14, 0.1);
  }));

  // ---- named boards
  const board = (name, w, h, bg, fg, a, b, font = FONT.sign) => alloc(name, w, h, (g) => {
    fill(g, bg, w, h); g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10);
    if (b) { text(g, a, w / 2, h * 0.36, h * 0.42, w - 30, fg, font); text(g, b, w / 2, h * 0.74, h * 0.26, w - 30, fg); }
    else text(g, a, w / 2, h * 0.54, h * 0.6, w - 24, fg, font);
  });
  board('stationSign', 512, 96, '#ffd200', '#111', 'केसराबाद जंक्शन', 'KESARABAD JUNCTION');
  board('studioSign', 512, 110, '#8e0f3a', '#ffd76a', 'Razzmatazz Studios', 'रज़माटाज़ स्टूडियो', FONT.deco);
  board('towSign', 384, 128, '#5b1f99', '#ffd400', 'BHATIA TOW & CLAMP', 'NO PARKING • NO MERCY • NO CHANGE', FONT.tall);
  board('dhabaSign', 384, 110, '#d84315', '#fff3c4', 'Sher-e-Highway Dhaba', '24 घंटे • देसी घी', FONT.hand);
  board('gauSign', 320, 90, '#fff3e0', '#c2410c', 'गौशाला', 'PREM GAUSHALA');
  board('policeSign', 320, 90, '#0d3b8c', '#fff', 'TRAFFIC POLICE', 'यातायात पुलिस');
  board('paintSign', 320, 90, '#111', '#39ff88', 'USTAD PAINT & DENT', 'NEW COLOUR • CLEAN RECORD', FONT.tall);
  board('hospSign', 320, 90, '#fff', '#d32f2f', '+ CITY HOSPITAL', 'शहर अस्पताल');
  board('wedSign', 320, 90, '#b71c1c', '#ffd54f', 'शुभ विवाह', 'MEERA WEDS GOLU');
  board('tiffinSign', 320, 90, '#00695c', '#fff', "USHA AUNTY'S TIFFIN", 'घर का खाना');
  board('stage1', 256, 64, '#eee', '#b71c1c', 'STAGE 1', null, FONT.tall);
  board('stage2', 256, 64, '#eee', '#b71c1c', 'STAGE 2', null, FONT.tall);
  board('works', 320, 80, '#f9a825', '#111', 'WORK IN PROGRESS', 'INCONVENIENCE REGRETTED');
  board('metroSign', 256, 64, '#1565c0', '#fff', 'M  KESARABAD METRO');
  board('chai', 192, 64, '#bf360c', '#fff', 'चाय CHAI ₹10');
  board('autoStand', 256, 64, '#ffd200', '#111', 'AUTO STAND • ऑटो स्टैंड');

  // ---- vehicle decals
  cells.busDest = ['42 SEA FACE', '108 STATION', '7 CYBER CHOWK', '221 FORT'].map((s, i) => alloc('bus' + i, 192, 40, (g, w, h) => {
    fill(g, '#111', w, h); text(g, s, w / 2, 22, 30, w - 12, '#ffb300', FONT.tall);
  }));
  cells.autoBack = [['पप्पू की परी', '#ffeb3b', '#c62828'], ['DEKHO MAGAR...', '#111', '#ffeb3b'], ['बस कर पगले', '#1b5e20', '#fff'], ['MY AUTO MY RULES', '#c62828', '#fff']].map(([s, bg, fg], i) => alloc('aback' + i, 128, 48, (g, w, h) => {
    fill(g, bg, w, h); text(g, s, w / 2, 26, 24, w - 10, fg, FONT.hand, { weight: 'bold' });
  }));
  alloc('plateY', 96, 28, (g, w, h) => { fill(g, '#ffd200', w, h); text(g, 'KB 01 T 4242', w / 2, 16, 22, w - 8, '#111', FONT.tall); });
  alloc('plateW', 96, 28, (g, w, h) => { fill(g, '#fafafa', w, h); text(g, 'KB 05 HK 0007', w / 2, 16, 22, w - 8, '#111', FONT.tall); });
  alloc('police', 192, 48, (g, w, h) => { fill(g, '#f4f4f0', w, h); g.fillStyle = '#d32f2f'; g.fillRect(0, 38, w, 10); text(g, 'POLICE', w / 2, 21, 40, w - 20, '#0d3b8c', FONT.tall); });
  alloc('towSide', 256, 64, (g, w, h) => { fill(g, '#5b1f99', w, h); text(g, 'BHATIA TOWING', w / 2, 34, 46, w - 16, '#ffd400', FONT.tall); });
  alloc('busSide', 384, 56, (g, w, h) => { fill(g, '#fff8e1', w, h); text(g, 'केसराबाद परिवहन • CITY BUS', w / 2, 30, 30, w - 20, '#b71c1c'); });
  alloc('taxiTop', 96, 32, (g, w, h) => { fill(g, '#ffd200', w, h); text(g, 'TAXI', w / 2, 18, 28, w - 10, '#111', FONT.tall); });

  // ---- surfaces
  cells.interior = [0, 1, 2, 3, 4, 5].map((i) => alloc('int' + i, 128, 96, (g, w, h) => {
    const bg = ['#5d4037', '#37474f', '#4e342e', '#263238', '#6d4c41', '#3e2723'][i];
    fill(g, bg, w, h);
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#fff6d088'); gr.addColorStop(1, '#0000');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const pal = [['#e53935', '#fdd835', '#43a047', '#fb8c00', '#1e88e5'], ['#ec407a', '#ab47bc', '#ffa726', '#26c6da'], ['#ffb300', '#ff7043', '#fff176', '#d84315'], ['#90a4ae', '#cfd8dc', '#ff7043', '#42a5f5'], ['#212121', '#eeeeee', '#29b6f6'], ['#ffca28', '#ff8f00', '#fff8e1']][i];
    if (i === 1) { // hanging cloth
      for (let x = 0; x < w; x += 10) { g.fillStyle = R.pick(pal); g.fillRect(x, 8, 9, 50 + R() * 20); g.fillStyle = '#0002'; g.fillRect(x + 6, 8, 3, 60); }
    } else {
      for (let s = 0; s < 4; s++) {
        const y = 10 + s * 17;
        for (let x = 4; x < w - 8; x += 7 + R() * 5) { g.fillStyle = R.pick(pal); const hh = 7 + R() * 8; g.fillRect(x, y + 14 - hh, 6 + R() * 3, hh); }
        g.fillStyle = '#2b1a10'; g.fillRect(0, y + 14, w, 3);
      }
    }
    // hanging snack strips
    if (i === 0 || i === 2) for (let x = 8; x < w; x += 22) for (let y = 0; y < 40; y += 8) { g.fillStyle = R.pick(pal); g.fillRect(x, y, 7, 7); }
    g.fillStyle = '#8d6e63'; g.fillRect(10, h - 24, w - 20, 24);
    g.fillStyle = '#d7ccc8'; g.fillRect(8, h - 26, w - 16, 5);
    for (let x = 14; x < w - 20; x += 12) { g.fillStyle = R.pick(pal); g.beginPath(); g.arc(x + 4, h - 28, 6, Math.PI, 0); g.fill(); }
    g.fillStyle = '#ffffff'; g.fillRect(30, 2, 68, 3);
  }));
  alloc('shutter', 64, 64, (g, w, h) => {
    fill(g, '#b0b6ba', w, h);
    for (let y = 0; y < h; y += 6) { g.fillStyle = '#7d8488'; g.fillRect(0, y, w, 2); }
    grime(g, w, h, 20, 0.25);
  });
  alloc('tin', 64, 64, (g, w, h) => {
    fill(g, '#d0d0d0', w, h);
    for (let x = 0; x < w; x += 8) { g.fillStyle = '#9a9a9a'; g.fillRect(x, 0, 3, h); }
    for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(140,60,20,0.25)'; g.fillRect(R() * w, R() * h, 4, 10 + R() * 30); }
  });
  alloc('grille', 64, 64, (g, w, h) => {
    fill(g, '#2a2f36', w, h);
    g.fillStyle = '#e8d9a8'; g.fillRect(6, 6, 22, 52); g.fillStyle = '#c97'; g.fillRect(36, 6, 22, 52);
    g.fillStyle = '#3b4a55'; g.fillRect(14, 6, 36, 52);
    g.strokeStyle = '#ddd'; g.lineWidth = 2.5;
    g.strokeRect(3, 3, 58, 58);
    for (let x = 13; x < 60; x += 10) { g.beginPath(); g.moveTo(x, 3); g.lineTo(x, 61); g.stroke(); }
    g.beginPath(); g.moveTo(3, 32); g.lineTo(61, 32); g.stroke();
  });
  alloc('jali', 64, 64, (g, w, h) => {
    fill(g, '#f0e0c0', w, h); g.fillStyle = '#4a3020';
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.beginPath(); g.arc(x * 16 + 8, y * 16 + 8, 5.5, 0, 7); g.fill(); }
  });
  alloc('clock', 96, 96, (g, w, h) => {
    fill(g, '#e8d5b0', w, h);
    g.fillStyle = '#fffbe8'; g.beginPath(); g.arc(48, 48, 44, 0, 7); g.fill();
    g.strokeStyle = '#3e2723'; g.lineWidth = 5; g.stroke();
    for (let k = 0; k < 12; k++) { const a = k * 0.5236; g.fillStyle = '#3e2723'; g.fillRect(46 + Math.cos(a) * 36, 46 + Math.sin(a) * 36, 4, 4); }
    g.lineWidth = 5; g.beginPath(); g.moveTo(48, 48); g.lineTo(48, 18); g.moveTo(48, 48); g.lineTo(66, 58); g.stroke();
  });
  cells.wallArt = [0, 1, 2].map((i) => alloc('wart' + i, 192, 96, (g, w, h) => {
    fill(g, ['#f5f0e1', '#ffe0b2', '#e1f5fe'][i], w, h);
    const [a, b, c] = [['चाय गरम!', 'FRESH CUTTING CHAI', '#c62828'], ['स्वच्छ शहर', 'सुंदर शहर', '#2e7d32'], ['धीरे चलो', 'घर पे कोई इंतज़ार कर रहा है', '#0d47a1']][i];
    text(g, a, w / 2, 36, 40, w - 20, c, FONT.hand, { weight: 'bold' });
    text(g, b, w / 2, 74, 18, w - 20, '#333', FONT.hand, { weight: 'bold' });
    grime(g, w, h, 30, 0.18);
  }));
  alloc('leaves', 64, 64, (g, w, h) => {
    fill(g, '#c8c8c8', w, h);
    for (let i = 0; i < 90; i++) { const v = 150 + R() * 105 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(R() * w, R() * h, 5, 3, R() * 3, 0, 7); g.fill(); }
  });
  alloc('marigold', 64, 16, (g, w, h) => {
    fill(g, '#ff9800', w, h);
    for (let x = 0; x < w; x += 8) { g.fillStyle = (x / 8) % 2 ? '#ffc107' : '#f4511e'; g.beginPath(); g.arc(x + 4, 8, 6, 0, 7); g.fill(); }
  });

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}
