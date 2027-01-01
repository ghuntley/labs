// The nine holes of the Event Horizon Open. Coordinates: x right, y up.
const rad = d => (d * Math.PI) / 180;
const r1 = v => Math.round(v);

// Wall segments along an arc.
function arc(cx, cy, r, a0, a1, w = 12, kind = 'wall', n = 0) {
  n ||= Math.max(2, Math.ceil(Math.abs(a1 - a0) / 15));
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = rad(a0 + ((a1 - a0) * i) / n), e = rad(a0 + ((a1 - a0) * (i + 1)) / n);
    out.push([r1(cx + Math.cos(s) * r), r1(cy + Math.sin(s) * r), r1(cx + Math.cos(e) * r), r1(cy + Math.sin(e) * r), w, kind]);
  }
  return out;
}
function ring(cx, cy, radius, period, count, r, phase = 0, extra = {}) {
  return Array.from({ length: count }, (_, i) => ({ r, orbit: { cx, cy, radius, period, phase: phase + i / count }, ...extra }));
}
const at = (cx, cy, r, a) => [r1(cx + Math.cos(rad(a)) * r), r1(cy + Math.sin(rad(a)) * r)];

export const COURSE = [
  {
    name: 'First Light', par: 3, theme: 'amber',
    tip: 'Gravity bends every shot. Aim wide of the black hole and let it curve you home.',
    size: [1600, 1000], tee: [-540, -120], cup: [500, 60],
    bodies: [{ x: -20, y: 10, r: 62, pull: 220, reach: 900 }],
    drift: [[-560, -120, 520, 40, 330], [-60, -250, 200, -230, 230]],
    islands: [
      { surface: 'tee', shape: [[-540, -120, 60], [-590, -90, 42]] },
      { surface: 'fairway', shape: [[-60, -370, 120, -360, 58]] },
      { surface: 'green', shape: [[500, 60, 135], [560, -30, 95], [470, 150, 80]], patches: [{ surface: 'sand', shape: [[560, 190, 600, 150, 24]] }] },
    ],
    motes: [[-330, -215], [-60, -235], [220, -150]],
    comet: at(-20, 10, 135, 95),
  },
  {
    name: 'Hairpin', par: 3, theme: 'amber',
    tip: 'No way over the reef. Swing under the black hole and let it throw you back.',
    size: [1600, 1150], tee: [-200, -340], cup: [-230, 290],
    bodies: [{ x: 150, y: 0, r: 56, pull: 320, reach: 1100 }],
    walls: [[-640, -20, -60, -20, 18, 'rock']],
    drift: [[150, 0, 560], [-250, -330, 200], [-250, 290, 230]],
    islands: [
      { surface: 'tee', shape: [[-200, -340, 58], [-250, -360, 40]] },
      { surface: 'fairway', shape: [[600, -180, 610, 60, 60]] },
      { surface: 'green', shape: [[-230, 290, 120], [-110, 320, 90], [-330, 220, 80]], patches: [{ surface: 'sand', shape: [[-300, 390, -250, 410, 22]] }] },
    ],
    motes: [at(150, 0, 190, -75), at(150, 0, 180, -15), at(150, 0, 200, 50)],
    comet: at(150, 0, 125, 15),
  },
  {
    name: 'Rush Hour', par: 4, theme: 'amber',
    tip: 'Asteroids circle this one. Thread a gap for the bold line, or play safe around the top.',
    size: [1900, 1250], tee: [-720, -300], cup: [700, 250],
    bodies: [{ x: 30, y: -20, r: 62, pull: 235, reach: 1000 }],
    drift: [[-720, -300, -560, 250, 190], [-560, 300, 100, 470, 150], [100, 470, 700, 250, 170], [30, -20, 380], [300, -300, 640, -150, 150], [640, -150, 700, 250, 150]],
    rocks: [...ring(30, -20, 290, 34, 5, 32)],
    walls: [[440, 330, 520, 150, 16, 'rock']],
    islands: [
      { surface: 'tee', shape: [[-720, -300, 60]] },
      { surface: 'fairway', shape: [[-250, 440, -60, 480, 58]], patches: [{ surface: 'sand', shape: [[-130, 470, 24]] }] },
      { surface: 'fairway', shape: [[560, -260, 660, -160, 62]] },
      { surface: 'green', shape: [[700, 250, 118], [760, 160, 78], [650, 340, 70]], patches: [{ surface: 'sand', shape: [[640, 150, 670, 135, 22]] }] },
    ],
    motes: [[-420, -250], [-120, -200], [190, -120]],
    comet: at(30, -20, 140, 200),
  },
  {
    name: 'Spin Cycle', par: 4, theme: 'violet', flora: [2, 3, 2, 0],
    tip: 'This black hole spins and drags space around with it. Ride the current; don’t fight it.',
    size: [2000, 1250], tee: [-760, -200], cup: [740, 290],
    bodies: [{ x: -260, y: 60, r: 62, pull: 250, reach: 1050, spin: 1 }],
    drift: [[-760, -200, 210], [-260, 60, 400], [-200, -360, 330, -330, 190], [330, -330, 700, -60, 210], [700, -60, 740, 290, 210], [150, 0, 200]],
    walls: [[200, 480, 330, 180, 16, 'rock']],
    islands: [
      { surface: 'tee', shape: [[-760, -200, 60]] },
      { surface: 'fairway', shape: [[150, -420, 330, -400, 62]], patches: [{ surface: 'sand', shape: [[260, -410, 26]] }] },
      { surface: 'fairway', shape: [[640, -230, 700, -150, 58]] },
      { surface: 'green', shape: [[740, 290, 120], [790, 190, 80], [670, 360, 68]], patches: [{ surface: 'sand', shape: [[660, 215, 680, 190, 22]] }] },
    ],
    motes: [at(-260, 60, 210, -115), at(-260, 60, 200, -70), at(-260, 60, 215, -28)],
    comet: at(-260, 60, 135, -50),
  },

  {
    name: 'Wormhole', par: 3, theme: 'violet', flora: [2, 0, 3],
    tip: 'Cut off by the great wall? The orange wormhole flings you out beside the green.',
    size: [1800, 1200], tee: [-620, -280], cup: [560, -200],
    bodies: [{ x: -200, y: 20, r: 58, pull: 240, reach: 950 }],
    walls: [[250, -520, 250, 300, 16, 'wall']],
    drift: [[-620, -280, 190], [-200, 20, 400], [-300, 380, 250, 440, 130], [250, 440, 560, 300, 150], [560, 300, 560, -200, 190]],
    portals: [{ a: [60, -330], b: [470, 250], r: 46, enter: 10, exit: -78 }],
    islands: [
      { surface: 'tee', shape: [[-620, -280, 60]] },
      { surface: 'fairway', shape: [[-80, 450, 60, 455, 50]] },
      { surface: 'green', shape: [[560, -200, 122], [610, -100, 80], [480, -270, 70]], patches: [{ surface: 'sand', shape: [[650, -300, 680, -260, 24]] }] },
    ],
    motes: [[-420, -330], [-180, -350], [520, 60]],
    comet: at(-200, 60, 135, 60),
  },
  {
    name: 'Cold Shoulder', par: 4, theme: 'violet', flora: [3, 1, 3],
    tip: 'The white hole pushes everything away. Brave the icy high road or wade through the dust below.',
    size: [2000, 1300], tee: [-780, 0], cup: [770, -40],
    bodies: [
      { kind: 'white', x: -300, y: 0, r: 42, pull: 170, reach: 520 },
      { x: 300, y: 0, r: 58, pull: 240, reach: 900, look: 1 },
    ],
    walls: [[-120, -190, -120, 190, 18, 'rock']],
    drift: [[-780, 0, 210], [-700, 100, -350, 420, 160], [-350, 430, 350, 430, 150], [350, 430, 770, 0, 170], [-700, -100, -350, -420, 170], [-350, -430, 350, -430, 160], [350, -430, 770, 0, 170], [300, 0, 330]],
    dust: [{ shape: [[-250, -440, 50, -440, 120]] }],
    islands: [
      { surface: 'tee', shape: [[-780, 0, 60]] },
      { surface: 'ice', shape: [[-260, 450, 60, 450, 55]] },
      { surface: 'fairway', shape: [[260, -450, 400, -420, 60]], patches: [{ surface: 'sand', shape: [[340, -440, 24]] }] },
      { surface: 'green', shape: [[770, -40, 122], [800, 80, 80], [790, -150, 75]], patches: [{ surface: 'sand', shape: [[880, -60, 885, -20, 20]] }] },
    ],
    rocks: [{ x: 560, y: 250, r: 34 }, { x: 590, y: 300, r: 22 }],
    motes: [[-560, 300], [-330, 250], [330, 250]],
    comet: at(300, 0, 140, -90),
  },

  {
    name: 'Twin Paradox', par: 4, theme: 'crimson', flora: [1, 0, 3],
    tip: 'Two black holes waltz. Slip between them when the gap swings open.',
    size: [2000, 1300], tee: [-780, 0], cup: [770, 0],
    bodies: [
      { r: 50, pull: 195, reach: 850, orbit: { cx: 0, cy: 0, radius: 200, period: 36, phase: 0.25 } },
      { r: 50, pull: 195, reach: 850, look: 1, orbit: { cx: 0, cy: 0, radius: 200, period: 36, phase: 0.75 } },
    ],
    drift: [[0, 0, 590], [-780, 0, 0, 0, 200], [0, 0, 770, 0, 210]],
    islands: [
      { surface: 'tee', shape: [[-780, 0, 60]] },
      { surface: 'fairway', shape: [[-130, 500, 130, 500, 52]], patches: [{ surface: 'sand', shape: [[50, 500, 24]] }] },
      { surface: 'fairway', shape: [[-130, -500, 130, -500, 52]] },
      { surface: 'green', shape: [[770, 0, 122], [790, -120, 80], [790, 120, 75]], patches: [{ surface: 'sand', shape: [[880, 60, 885, 20, 20]] }] },
    ],
    walls: [...arc(790, 0, 200, 160, 200, 14, 'rock')],
    motes: [[-430, 0], [0, 0], [430, 0]],
    comet: [0, 390],
  },
  {
    name: 'Lighthouse', par: 4, theme: 'crimson', flora: [3, 1],
    tip: 'Pulsar beams vaporise anything they touch. Cross behind the sweep; green gates add boost.',
    size: [2000, 1250], tee: [-760, -330], cup: [760, 320],
    bodies: [
      { kind: 'pulsar', x: -300, y: 60, r: 26, pull: 80, ref: 200, reach: 420, noGrip: true },
      { x: 380, y: -120, r: 60, pull: 245, reach: 950 },
    ],
    drift: [[-760, -330, 190], [-300, 60, 440], [-700, -380, 0, -420, 140], [0, 400, 760, 330, 150], [380, -120, 360], [0, -400, 200, 380, 150]],
    jets: [{ x: -300, y: 60, len: 400, width: 14, period: 16 }],
    gates: [[-440, -395, 46], [180, 400, 46]],
    islands: [
      { surface: 'tee', shape: [[-760, -330, 60]] },
      { surface: 'fairway', shape: [[-180, -450, -20, -440, 58]], patches: [{ surface: 'sand', shape: [[-80, -445, 24]] }] },
      { surface: 'green', shape: [[760, 320, 120], [820, 220, 80], [680, 390, 65]], patches: [{ surface: 'sand', shape: [[690, 235, 712, 212, 22]] }] },
    ],
    rocks: [{ x: 560, y: 170, r: 32, kind: 'bumper' }],
    motes: [[-600, -370], [-480, 330], [-150, 470]],
    comet: at(380, -120, 145, 110),
  },
  {
    name: 'The Last Light', par: 5, theme: 'crimson', flora: [0, 3, 1],
    tip: 'The giant at the end of everything. Slingshot around it, or ride the gates the long way round the rim.',
    size: [2300, 1450], tee: [-930, -430], cup: [880, 420],
    bodies: [
      { x: -40, y: 40, r: 96, pull: 300, ref: 420, reach: 1400, spin: 0.5 },
      { kind: 'moon', x: 640, y: -180, r: 62, pull: 90, ref: 150, reach: 300, look: 0 },
    ],
    drift: [[-930, -430, 210], [-40, 40, 540], [-900, -480, 500, -560, 160], [500, -560, 930, -400, 180], [940, -400, 930, 400, 190], [880, 420, 240], [560, 180, 170]],
    rocks: ring(-40, 40, 490, 64, 5, 32, 0.05),
    gates: [[-600, -500, 48], [700, 60, 50]],
    walls: [...arc(880, 420, 235, 200, 262, 15, 'wall'), [380, -330, 560, -330, 16, 'rock']],
    islands: [
      { surface: 'tee', shape: [[-930, -430, 62]] },
      { surface: 'fairway', shape: [[-180, -610, 60, -615, 54]], patches: [{ surface: 'sand', shape: [[-40, -612, 24]] }] },
      { surface: 'fairway', shape: [[560, -570, 720, -530, 62]] },
      { surface: 'fairway', shape: [[960, -120, 960, 20, 62]], patches: [{ surface: 'sand', shape: [[960, -40, 24]] }] },
      { surface: 'green', shape: [[880, 420, 128], [960, 340, 85], [820, 500, 70]], patches: [{ surface: 'sand', shape: [[800, 350, 815, 330, 22]] }] },
    ],
    motes: [at(-40, 40, 310, -115), at(-40, 40, 300, -65), at(-40, 40, 320, -15)],
    comet: at(-40, 40, 205, -85),
  },

];
