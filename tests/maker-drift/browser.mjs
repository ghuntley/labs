// Run separately against an empty serve-realtime. CHROME from devenv,
// playwright-core on NODE_PATH. Inputs go through Chromium's touch pipeline.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.MAKER_URL || 'http://localhost:8766/games/maker-drift/';
const browser = await chromium.launch({ executablePath:process.env.CHROME, args:['--enable-unsafe-swiftshader'] });
const errors=[], posts=[];
async function open(width,height,offline=false) {
  const page=await browser.newPage({ viewport:{width,height}, hasTouch:true, isMobile:true });
  if (offline) await page.route('**/sdk/labs.js',r=>r.abort());
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{ if (/shader error|VALIDATE_STATUS/i.test(m.text())) errors.push(m.text()); });
  page.on('request',r=>{ if (r.method()==='POST' && r.url().endsWith('/scores')) posts.push(r.postDataJSON().score); });
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  const wait=selector=>page.waitForSelector(selector,{timeout:45000});
  async function center(id) {
    await wait('#'+id);
    return page.locator('#'+id).evaluate(n=>{
      const box=n.getBoundingClientRect(), x=box.x+box.width/2, y=box.y+box.height/2;
      if (box.width<44 || box.height<44 || !n.contains(document.elementFromPoint(x,y))) throw Error(`Unreachable ${n.id}`);
      return {x,y};
    });
  }
  async function tap(id) { await touch('touchStart',await center(id)); await touch('touchEnd'); }
  await page.goto(url); await wait('#scene[data-engine=webgl2]');
  return {page,touch,tap,wait,center};
}
try {
  const a=await open(390,844), {page,tap,wait,touch,center}=a;
  await tap('sound'); await wait('#sound[aria-pressed=false]');
  await tap('sound'); await wait('#sound[aria-pressed=true]');
  await tap('help'); await wait('#guide[open]');
  await page.emulateMedia({reducedMotion:'reduce'});
  await wait('body[data-motion=reduced] #motion[aria-pressed=true]:disabled');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await wait('body[data-motion=full] #motion[aria-pressed=false]:enabled');
  await tap('motion'); await wait('body[data-motion=reduced] #motion[aria-pressed=true]');
  await tap('close');
  await tap('records'); await wait('#labs-panel[open]'); await wait('#labs-feed:text("Live")');
  await page.locator('#labs-publish').check(); await tap('labs-close');
  await tap('play');
  const [pad,boost]=await Promise.all([center('stick'),center('surge')]);
  await touch('touchStart',{...pad,id:1},{...boost,id:2});
  await touch('touchMove',{x:pad.x+21,y:pad.y,id:1},{...boost,id:2});
  await wait('#surge[aria-pressed=true]');
  assert.match(await page.getAttribute('#knob','style'),/translateX\(2/);
  await touch('touchCancel'); await wait('#surge[aria-pressed=false]');
  assert.equal(await page.evaluate(()=>document.querySelector('#knob').style.transform),'');
  await wait('#live.online');
  await page.waitForFunction(()=>+document.querySelector('#points').textContent>0);
  // A cutoff while reaching for Dive clears that touch. Try again only
  // after an actual lost life, not to mask an unresponsive control.
  for (;;) {
    await wait('#hud[data-state=ride]');
    const life=await page.getAttribute('#hud','data-life');
    await tap('dive');
    await page.waitForFunction(l=>{
      const {life,rises}=document.querySelector('#hud').dataset;
      return +rises>0 || life!==l;
    },life);
    if (+await page.getAttribute('#hud','data-rises')) break;
  }
  assert.equal(await page.locator('#flash').isVisible(), false);
  await tap('camera'); await wait('#hud[data-camera=high]');
  for (const id of [6,7]) {
    await touch('touchStart',{x:170,y:410,id}); await touch('touchEnd');
  }
  await touch('touchStart',{x:134,y:390,id:4},{x:202,y:430,id:5});
  await touch('touchMove',{x:65,y:320,id:4},{x:272,y:500,id:5}); await touch('touchEnd');
  assert.equal(await page.evaluate(()=>visualViewport.scale),1);
  const b=await open(844,390);
  await b.tap('play'); await b.wait('#live:text("2 live")'); await wait('#live:text("2 live")');
  await b.tap('ranking'); await b.wait('#places li:nth-child(8)');
  assert.match(await b.page.textContent('#places'),/Kadir/);
  await b.tap('ranking');
  await b.tap('pause'); await wait('#live:text("1 live")');
  await b.tap('guidePlay'); await b.tap('motion'); await b.wait('body[data-motion=reduced] #motion');
  await b.tap('close'); await b.tap('resume'); await wait('#live:text("2 live")');
  await tap('pause'); await tap('end'); await wait('#result');
  const points=parseInt(await page.textContent('#total'));
  assert.ok(points>0);
  await tap('scores'); await wait('#labs-panel[open]'); await wait('#labs-rows li[data-mine=true]');
  assert.deepEqual(posts,[points]);
  await tap('labs-close'); await tap('home');
  await page.reload(); await wait('body[data-motion=reduced] #scene[data-engine]');
  assert.match(await page.textContent('#record'),new RegExp(`Best ${points} pts`));
  await page.close(); await b.page.close();
  const c=await open(375,667,true);
  await c.tap('play'); await c.wait('#hud'); await c.page.waitForFunction(()=>+document.querySelector('#points').textContent>0);
  assert.equal(await c.page.textContent('#live'),'Solo');
  await c.tap('pause'); await c.tap('end'); await c.tap('again'); await c.wait('#hud');
  assert.deepEqual(posts,[points]); assert.deepEqual(errors,[]);
  console.log('Touch, live handoff, records, one publication and offline retry passed.');
} finally { await browser.close(); }
