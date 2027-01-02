#!/usr/bin/env node
// Contact sheets of clips on a body.
//   node tools/anim/sheet.mjs out.jpg clip,prefix*,... [--n 6] [--view 35] [--cell 240x320] [--who m1] [--zoom 1] [--focus handR] [--hand fist] [--at 0.5] [--pack /lib/anim/x.bin] [--per 6] [--prop sword]
import fs from 'node:fs';
import { open, unb64, args } from './browser.mjs';
const { pos: [out, sel = '*'], opt } = args();
const b = await open({ width: 320, height: 320 });
try {
  await b.harness('./anim-sheet.js', opt.pack ? `pack=${encodeURIComponent(opt.pack)}` : '');
  const all = await b.page.evaluate(() => KIT.demo.list());
  const clips = sel.split(',').flatMap(s => (s.includes('*') ? all.filter(n => new RegExp('^' + s.replace(/\*/g, '.*') + '$').test(n)) : [s]));
  const per = +(opt.per || 6), cell = (opt.cell || '240x320').split('x').map(Number);
  for (let i = 0; i < clips.length; i += per) {
    const o = { clips: clips.slice(i, i + per), n: +(opt.n || 6), view: +(opt.view ?? 35), cell, who: opt.who, zoom: +(opt.zoom || 1), focus: opt.focus, hand: opt.hand, at: opt.at != null ? +opt.at : undefined, prop: opt.prop };
    const d = await b.page.evaluate(o => KIT.demo.sheet(o), o);
    const f = clips.length > per ? out.replace(/(\.\w+)$/, `-${i / per}$1`) : out;
    fs.writeFileSync(f, unb64(d)); console.log(f);
  }
} finally { await b.close(); }
process.exit(b.errors.length ? 1 : 0);
