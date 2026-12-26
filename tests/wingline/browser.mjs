// Against an otherwise empty serve-realtime, with CHROME and playwright-core on NODE_PATH.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium }=createRequire(import.meta.url)('playwright-core');
const url=process.env.WINGLINE_URL || 'http://localhost:8766/games/wingline/';
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']});
const errors=[],posts=[];
async function open(width,height,offline=false) {
  const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width,height}});
  if(offline) await page.route('**/sdk/labs.js',r=>r.abort());
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/shader error|VALIDATE_STATUS/i.test(m.text())) errors.push(m.text());});
  page.on('request',r=>{if(r.method()==='POST' && r.url().endsWith('/scores')) posts.push(r.postDataJSON().score);});
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  const wait=(selector,timeout=45000)=>page.waitForSelector(selector,{timeout});
  async function center(id) {
    await wait('#'+id);
    return page.locator('#'+id).evaluate(n=>{
      const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      if(r.width<44 || r.height<44 || !n.contains(document.elementFromPoint(x,y))) throw Error(`Unreachable ${n.id}`);
      return {x,y};
    });
  }
  async function tap(id) {await touch('touchStart',await center(id));await touch('touchEnd');}
  await page.goto(url); await wait('#scene[data-engine=webgl2]');
  return {page,touch,tap,wait,center};
}
try {
  const {page,touch,tap,wait,center}=await open(390,844);
  await tap('sound');await wait('#sound[aria-pressed=false]');
  await tap('sound');await wait('#sound[aria-pressed=true]');
  await tap('help');await wait('#guide[open]');
  await tap('motion');await wait('#motion[aria-pressed=true]');await tap('close');
  await tap('records');await wait('#labs-feed:text("Live")');
  await page.locator('#labs-publish').check();await tap('labs-progress');
  await page.locator('#labs-devices summary').tap();
  await page.locator('#labs-code').tap();await page.keyboard.type('test');
  assert.equal(await page.inputValue('#labs-code'),'test');
  await tap('labs-close');
  await tap('play');await wait('#live.online');
  await tap('pull');await wait('#prompt:text("Chute unlocks after gate 18")');
  assert.equal(await page.locator('#flash').isVisible(),false);
  const [pad,boost]=await Promise.all([center('stick'),center('boost')]);
  await touch('touchStart',{...pad,id:1},{...boost,id:2});
  await touch('touchMove',{x:pad.x+24,y:pad.y-13,id:1},{...boost,id:2});
  await wait('#boost[aria-pressed=true]');
  assert.match(await page.getAttribute('#knob','style'),/translate\(24px, -13px\)/);
  await touch('touchCancel');await wait('#boost[aria-pressed=false]');
  assert.equal(await page.evaluate(()=>document.querySelector('#knob').style.transform),'');
  await touch('touchStart',{x:81,y:355,id:1},{x:230,y:390,id:2});
  await touch('touchMove',{x:39,y:278,id:1},{x:316,y:484,id:2});await touch('touchEnd');
  assert.equal(await page.evaluate(()=>visualViewport.scale),1);
  await tap('pause');await wait('#paused');
  const b=await open(844,390);
  await b.page.emulateMedia({reducedMotion:'reduce'});
  await b.tap('help');await b.wait('#motion:disabled[aria-pressed=true]');
  await b.touch('touchStart',{x:330,y:290});
  for(const y of [250,195,130,85]) await b.touch('touchMove',{x:330,y});
  await b.touch('touchEnd');
  await b.page.waitForFunction(()=>document.getElementById('guide').scrollTop>0);
  await b.page.keyboard.press('Escape');
  await b.tap('play');await b.wait('#live.online');
  await tap('resume');await wait('#live:text("2 live")');await b.wait('#live:text("2 live")');
  await tap('retry');await wait('#labels span:visible');
  assert.notEqual(await page.locator('#labels span:visible').first().textContent(),'');
  await b.tap('pause');await wait('#live:text("1 live")');await b.page.close();
  await tap('retry');await wait('#hud[data-phase=chute]',100000);
  await wait('#pull.ready',20000);await touch('touchStart',await center('pull'));
  await wait('#result');await touch('touchEnd');
  const score=parseInt(await page.textContent('#total'));assert.ok(score>1800);
  await tap('scores');await wait('#labs-rows li[data-mine=true]');
  assert.deepEqual(posts,[score]);await tap('labs-close');await tap('home');
  await page.reload();await wait('#scene[data-engine]');assert.match(await page.textContent('#record'),/Best/);
  assert.equal(await page.getAttribute('body','data-reduced-motion'),'true');
  await page.close();
  const c=await open(375,667,true);
  await c.tap('play');await c.wait('#ticks .made');assert.equal(await c.page.textContent('#live'),'Solo');
  await c.tap('pause');await c.tap('quit');await c.wait('#title');
  assert.deepEqual(posts,[score]);assert.deepEqual(errors,[]);
  console.log('Touch, stick + tuck, zoom, scrolling, text entry, motion settings, live peers, pause, retry, chute, score, local best and offline play passed.');
} finally {await browser.close();}
