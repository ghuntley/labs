// Run separately against an empty local serve-realtime, with CHROME and
// NODE_PATH pointing at Chromium and an external playwright-core installation.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium }=createRequire(import.meta.url)('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']});
const url=process.env.RAILWING_URL || 'http://localhost:8766/games/railwing/';
const errors=[];
async function device(viewport, offline=false) {
  const page=await browser.newPage({viewport,hasTouch:true,isMobile:true,deviceScaleFactor:1});
  page.on('pageerror',err=>errors.push(err.message));
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  const center=id=>page.evaluate(id=>{
    const node=document.getElementById(id);
    const r=node.getBoundingClientRect(), x=r.left+r.width/2, y=r.top+r.height/2;
    if (r.width<44 || r.height<44 || !node.contains(document.elementFromPoint(x,y))) throw Error(`Unreachable ${node.id}: ${r.width}×${r.height}, ${document.body.dataset.screen}, ${document.elementFromPoint(x,y)?.id}`);
    return {x,y};
  },id);
  async function tap(id) { await touch('touchStart',await center(id)); await touch('touchEnd'); }
  let epoch;
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const {view}=JSON.parse(payload);
    if (view?.mode==='strip-v1') epoch=view.startsAt;
  }));
  if (offline) await page.route('**/sdk/labs.js',route=>route.abort());
  await page.goto(url);
  await page.waitForSelector('#scene[data-engine]');
  async function final(pass) {
    await page.waitForFunction(n=>document.body.dataset.screen==='play' &&
      Number(document.getElementById('pass').textContent)===n && document.getElementById('hud').dataset.phase==='air',pass);
    assert.equal(await page.getAttribute('#hud','data-camera'),'chase');
    assert.equal(await page.getAttribute('#boost','aria-pressed'),'false');
  }
  async function launch() {
    await page.waitForSelector('#hud[data-phase="roll"] #boost.ready');
    await tap('boost'); await page.waitForSelector('#hud[data-phase="climb"]');
  }
  return {page,tap,center,touch,final,launch,epoch:()=>epoch};
}
try {
  const small=await device({width:320,height:568},true);
  const {page,tap,center,touch}=small;
  await tap('help'); await page.waitForSelector('#helpSheet[open]');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForSelector('body[data-motion="reduced"] #motion[aria-pressed="true"]:disabled');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForSelector('body[data-motion="full"] #motion:enabled');
  await tap('motion');
  await page.waitForFunction(()=>localStorage.getItem('railwing.reducedMotion')==='yes');
  await page.reload();
  await page.waitForSelector('body[data-motion="reduced"] #scene[data-engine]');
  await tap('mode'); await tap('solo');
  await tap('sound'); assert.equal(await page.getAttribute('#sound','aria-pressed'),'false');
  await tap('play'); await page.waitForSelector('#hud:visible');
  assert.match(await page.textContent('#live'),/Ghosts/);
  assert.match(await page.textContent('#callout'),/Bird flock ahead/i);
  assert.equal(await page.evaluate(()=>document.getElementById('callout').getAnimations().length),0);
  await tap('pause'); await tap('guide'); await tap('motion');
  assert.equal(await page.getAttribute('#motion','aria-pressed'),'false');
  await tap('closeHelp'); await tap('resume');
  for (const viewport of [{width:390,height:844},{width:844,height:390}]) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(150);
    const [stick,boost]=await Promise.all([center('stick'),center('boost')]);
    const lever=await page.evaluate(()=>{
      const r=document.getElementById('track').getBoundingClientRect();
      return {x:r.left+r.width/2,y:r.top+r.height*.45};
    });
    await touch('touchStart',{...stick,id:1});
    const move={x:stick.x+8,y:stick.y-5,id:1};
    await touch('touchMove',move);
    await touch('touchStart',move,{...boost,id:2},{...lever,id:3});
    await page.waitForFunction(()=>document.getElementById('boost').getAttribute('aria-pressed')==='true' &&
      document.getElementById('knob').style.transform && Number(document.getElementById('lever').getAttribute('aria-valuenow'))>52);
    await touch('touchCancel');
    assert.ok(await page.evaluate(()=>visualViewport.scale===1 && !document.getElementById('knob').style.transform &&
      document.getElementById('boost').getAttribute('aria-pressed')==='false'));
    await tap('camera'); await tap('camera');
    await page.waitForSelector('#hud[data-camera="wheel"]');
    await tap('pause'); await tap('restart');
  }
  await tap('camera'); await small.launch(); await small.final(2);
  const bank=await page.textContent('#score');
  await tap('camera'); await tap('pause'); await tap('restart'); await small.final(2);
  assert.equal(await page.textContent('#train'),'104');
  await page.keyboard.down('s'); await page.waitForSelector('#result:visible'); await page.keyboard.up('s');
  assert.equal(await page.textContent('#againLabel'),'Retry pass 2');
  await tap('again'); await small.final(2);
  assert.equal(await page.textContent('#score'),bank);
  await small.launch(); await small.final(3);
  assert.equal(await page.textContent('#train'),'112');
  await tap('pause'); await tap('quit'); await page.close();
  console.log('Portrait, landscape, offline touch, cancellation, pass 2 restart, crash, retry and pass 3 passed');

  const [a,b]=await Promise.all([device({width:390,height:844}),device({width:844,height:390})]);
  await a.tap('play'); await a.page.waitForSelector('#live.online');
  await a.page.waitForTimeout(1250);
  await b.tap('play');
  for (const d of [a,b]) await d.page.waitForFunction(()=>document.getElementById('live').textContent==='Live · 2 pilots' && document.querySelectorAll('#pilots li').length===2);
  assert.ok(a.epoch()>0); assert.equal(a.epoch(),b.epoch());
  assert.equal(await a.page.textContent('#train'),await b.page.textContent('#train'));
  await b.page.waitForFunction(()=>Array.from(document.querySelectorAll('#labels span:not([hidden])')).some(s=>/Guest-.+ · (Touchdown|Rollout)/.test(s.textContent)));
  await a.launch();
  await b.page.waitForFunction(()=>document.querySelector('#pilots li:not(.me) b')?.textContent!=='0' && document.querySelector('#pilots li:not(.me) b'));
  await a.final(2);
  assert.equal(await a.page.locator('#pilots li').count(),2);
  assert.equal(await a.page.locator('#labels span:visible').filter({hasText:'Guest-'}).count(),0);
  await b.tap('pause'); await a.page.waitForFunction(()=>document.getElementById('live').textContent==='Live · 1 pilot');
  await a.tap('camera'); await a.page.keyboard.press('r'); await a.final(2);
  assert.equal(a.epoch(),b.epoch());
  await a.launch(); await a.final(3);
  await a.tap('pause'); await a.tap('bank'); await a.page.waitForSelector('#result:visible');
  assert.equal(await a.page.textContent('#chain'),'2');
  await a.page.close(); await b.page.close();
  console.log('Independent room seats, shared train clock, rival rollout, liftoff, score and pause passed');

  const film=await browser.newPage({viewport:{width:1920,height:1080}});
  await film.goto(url+'?trailer=1'); await film.waitForFunction(()=>!!window.__TRAILER__);
  assert.equal(await film.locator('#game section:visible').count(),0);
  const checks=await film.evaluate(()=>{
    const api=window.__TRAILER__, c=document.querySelector('canvas');
    api.spawnRivals(2); api.seek(5);
    const shots=['chase','tail','underbelly','side-profile'].map(mode=>{
      api.camera(mode); api.step(1/60); return c.toDataURL('image/jpeg',.62);
    });
    const replay=api.seek(5+4/60);
    const matched=shots[3]===c.toDataURL('image/jpeg',.62);
    api.camera('chase');
    const ring=api.seek(1.5), burst=c.toDataURL('image/jpeg',.62);
    const second=api.seek(18).course;
    api.seek(1); api.step(.5);
    const burstMatch=burst===c.toDataURL('image/jpeg',.62);
    return [c.width,c.height,new Set(shots).size,matched,replay.rivals,api.seek(12).phase,
      ring.gates[0],ring.course.flocks[0].birds.length>4,!!second.gantry && !!second.cargo && !!second.devils.length,burstMatch];
  });
  assert.deepEqual(checks,[1920,1080,4,true,2,'climb',true,true,true,true]);
  assert.deepEqual(errors,[]);
  console.log('1080p deterministic film replay passed');
} finally { await browser.close(); }
