// The publican, the crowd, and one bloke up the back.
const LINES = {
  start: ["Righto, the Royal Hotel, Saturday night. Don't stuff it up.", "Plug in, turn it up, the publican's watching.", "One, two, one two three four!"],
  combo: ["{n} in a row! The bar staff have stopped pouring to watch.", "{n} combo! Someone's crowd-surfing on an esky lid.", "{n}! The mosh pit's spilled into the beer garden."],
  yell: ["PLAY KHE SANH!", "PLAY KHE SANH!!", "FREEBIRD! ...NAH, KHE SANH!", "OI OI OI!", "YOU BEAUTY!"],
  miss: ["Bum note. A thong's incoming.", "Butchered it. The pokies are louder than you.", "That chord went walkabout."],
  low: ["The crowd's turning. Duck.", "They're booing. They're throwing pies. Nice pies, but still.", "Publican's reaching for the jukebox plug."],
  high: ["The crowd's going off!", "Absolute scenes at the Royal.", "The whole pub's jumping. Ceiling fans are wobbling."],
  fail: ["Booed off. The jukebox is back on.", "Pelted with thongs. Tough room, mate."],
  win: ["Encore! The publican's shouting you a schooner.", "Bloody legend. Same time next week?"],
};

export function pick(key, vars = {}) {
  const pool = LINES[key];
  return pool[Math.floor(Math.random() * pool.length)].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}
