// Pixel art: ASCII sprites baked to canvases once, plus a 3x5 pixel font.
const PAL = {
  k: "#1a1c2c", w: "#f4f4f4", s: "#94b0c2", S: "#566c86", d: "#333c57",
  g: "#38b764", G: "#257179", l: "#a7f070", y: "#ffcd75", Y: "#f2a541",
  o: "#ef7d57", r: "#b13e53", R: "#e43b44", b: "#41a6f6", B: "#3b5dc9",
  c: "#73eff7", n: "#8b5a2b", N: "#5d3a1a", p: "#ffaacc", m: "#7a3ea8",
};

function bake(rows, tint) {
  const w = Math.max(...rows.map((r) => r.length)), h = rows.length;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === "." || ch === " ") return;
    g.fillStyle = tint || PAL[ch];
    g.fillRect(x, y, 1, 1);
  }));
  return c;
}

const flipX = (rows) => rows.map((r) => [...r].reverse().join(""));
const rot90 = (rows) => [...rows[0]].map((_, x) => rows.map((r) => r[x]).reverse().join(""));

// Each sprite: frames facing right, plus mirrored and white-flash versions.
function sprite(...frames) {
  return {
    r: frames.map((f) => bake(f)),
    l: frames.map((f) => bake(flipX(f))),
    flash: frames.map((f) => bake(f, "#fff")),
    flashL: frames.map((f) => bake(flipX(f), "#fff")),
    w: frames[0][0].length,
    h: frames[0].length,
  };
}

export const PESTS = {
  fly: sprite(
    ["ss...ss", "sss.sss", ".rkkkr.", ".kGbGk.", "..kGk..", "...k..."],
    [".......", ".rkkkr.", "skGbGks", "sskGkss", "..kGk..", "...k..."],
  ),
  mozzie: sprite(
    ["s.....s", ".s...s.", "..kdk..", "kd.d...", "...dd..", "..d..d."],
    [".......", "sskdkss", "..kdk..", "kd.d...", "...dd..", "..d..d."],
  ),
  toad: sprite(
    ["...kyk.kyk..", "..knnnnnnnk.", ".knNnnnnNnnk", "knnnnNnNnnnk", "knnnnnnnnnnk", ".kyyyyyyyyk.", "kn.k....k.nk", "kk........kk"],
    ["............", "...kyk.kyk..", "..knnnnnnnk.", ".knNnnnnNnnk", "knnnnNnNnnnk", "knyyyyyyyynk", ".knk....knk.", "..kk....kk.."],
  ),
  magpie: sprite(
    ["...ww.....", "...kww....", "....kw..kk", ".kkkkkkkks", "kkwwwkkk..", "....kk....", "....s.s..."],
    ["..........", "........kk", ".kkkkkkkks", "kkwwwkkk..", "...kwwk...", "....ww....", "....s.s..."],
  ),
  dropbear: sprite(
    ["..kk......kk..", ".kssk....kssk.", "kspssk..ksspsk", "kspsskkkksspsk", ".kssSSSSSSssk.", "..kSSSSSSSSk..", "..kSrkSSkrSk..", "..kSSSkkSSSk..", "..kSSkddkSSk..", "..kSSwkkwSSk..", "...kSSSSSSk...", "..kSSssssSSk..", "..kSk....kSk..", "..kk......kk.."],
    ["..............", "..kk......kk..", ".kssk....kssk.", "kspssk..ksspsk", "kspsskkkksspsk", ".kssSSSSSSssk.", "..kSSSSSSSSk..", "..kSrkSSkrSk..", "..kSSSkkSSSk..", "..kSSkddkSSk..", "..kSSwkkwSSk..", "..kSSSSSSSSk..", ".kSSssssssSSk.", ".kSk......kSk."],
  ),
};

export const TOWER_ART = {
  thong: bake([
    "...n....n...", "..nbbbbbbn..", "..nb....bn..", "...n....n...", "....n..n....", ".....nn.....",
    ".....nn.....", "..kkkkkkkk..", "..kNnNnNnk..", "..knNnNnNk..", "..kNnNnNnk..", "..kkkkkkkk..",
  ]),
  spray: bake([
    "....kk....", "...kssk...", "...kkkk...", "..kwwwwk..", "..kggggk..", "..kgwwgk..", "..kgwwgk..",
    "..kggggk..", "..kwwwwk..", "..kggggk..", "..kGGGGk..", "..kssssk..", "...kkkk...",
  ]),
  zap: bake([
    "....kk....", "....ss....", "..kkkkkk..", "..kSSSSk..", ".kBcBcBck.", ".kcBcBcBk.", ".kBcBcBck.",
    ".kcBcBcBk.", "..kSSSSk..", "..kkkkkk..", "....kk....", "...kddk...", "..kddddk..",
  ]),
  snag: bake([
    ".....kk.....", "...kkkkkk...", "..kddddddk..", ".kddsdddddk.", ".kddddddddk.", "kkkkkkkkkkkk",
    ".kddddddddk.", "..kddddddk..", "...kkkkkk...", "...k.kk.k...", "..k..kk..k..", ".k...kk...k.",
  ]),
};

const THONG = ["kbbk", "bbbb", "bwwb", "bbbb", "bbbb", "kbbk"];
export const THONG_FRAMES = [THONG, rot90(THONG), rot90(rot90(THONG)), rot90(rot90(rot90(THONG)))].map((f) => bake(f));
export const SNAG = bake([".oooo.", "orrrro", ".oooo."]);
export const ESKY = bake([
  "..kkkkkkkkkk..", ".kwwwwwwwwwwk.", ".kwssssssssswk", "kkkkkkkkkkkkkk", "kbbbbbbbbbbbbk", "kbBBBBBBBBBBbk",
  "kbbbbwwwwbbbbk", "kbbbbwRRwbbbbk", "kbbbbwwwwbbbbk", "kbbbbbbbbbbbbk", "kBBBBBBBBBBBBk", ".kkkkkkkkkkkk.",
]);
export const ESKY_LID = bake(["..kkkkkkkkkk..", ".kwwwwwwwwwwk.", ".kwssssssssswk", "kkkkkkkkkkkkkk"]);
export const TINNY = bake([".sss.", "kgggk", "kgygk", "kgggk", "kgygk", "kgggk", ".sss."]);
export const COIN = bake([".kkk.", "kyYyk", "kYyYk", "kyYyk", ".kkk."]);
export const GNOME = bake(["..R..", ".RRR.", "RRRRR", ".yky.", ".www.", "bbbbb", ".b.b.", ".n.n."]);
export const MOWER = bake(["k.......", ".k......", "..k.....", "...kRRRR", "..kRRRRR", "..RkkkkR", "..kk..kk", "..kk..kk"]);

// 3x5 font for floating numbers and the odd word.
const GLYPHS = {
  0: "111101101101111", 1: "010110010010111", 2: "111001111100111", 3: "111001111001111", 4: "101101111001001",
  5: "111100111001111", 6: "111100111101111", 7: "111001010010010", 8: "111101111101111", 9: "111101111001111",
  "+": "000010111010000", "-": "000000111000000", "$": "011110010011110", "x": "000101010101000",
};
export function text(g, str, x, y, color, outline = "#1a1c2c") {
  const w = str.length * 4 - 1;
  let cx = Math.round(x - w / 2);
  y = Math.round(y);
  for (const ch of str) {
    const gl = GLYPHS[ch];
    if (gl) for (const pass of [0, 1]) {
      g.fillStyle = pass ? color : outline;
      for (let i = 0; i < 15; i++) {
        if (gl[i] !== "1") continue;
        const px = cx + (i % 3), py = y + ((i / 3) | 0);
        if (pass) g.fillRect(px, py, 1, 1);
        else g.fillRect(px - 1, py - 1, 3, 3);
      }
    }
    cx += 4;
  }
}

export const icon = (c, scale = 4) => {
  const o = document.createElement("canvas");
  o.width = c.width * scale; o.height = c.height * scale;
  const g = o.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.drawImage(c, 0, 0, o.width, o.height);
  return o.toDataURL();
};
