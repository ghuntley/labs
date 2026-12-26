import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({document:d, window:w}) => {
  const el = (id:string) => d.getElementById(id);
  const shown = (id:string) => !!el(id)?.getClientRects().length;
  const txt = (id:string) => el(id)?.textContent || '';
  const scene = d.querySelector<HTMLCanvasElement>('#scene'), ready = scene?.dataset.engine==='webgl2';
  const gl = ready && scene?.getContext('webgl2');
  const buttons = Array.from(d.querySelectorAll<HTMLElement>('#game button:enabled,#stick')).filter(b=>shown(b.id));
  const pad = ['stick','dive','surge'].map(el);
  const boxes = pad.filter(n=>n && shown(n.id)).map(n=>n!.getBoundingClientRect());
  const hud = el('hud')?.dataset;
  const map = d.querySelector<HTMLCanvasElement>('#map');
  const pixels = shown('map') && map?.getContext('2d')?.getImageData(0,0,map.width,map.height).data;
  let spice=false;
  if (pixels) for (let i=0;i<pixels.length;i+=4) {
    // The gold of a spice blip, not the warmer orange of a bot bearing.
    if (pixels[i]>250 && pixels[i+1]>215 && pixels[i+2]>=115 && pixels[i+2]<130) { spice=true; break; }
  }
  const links = d.querySelectorAll<HTMLElement>('a[href="/games/maker-drift/"]');
  const click = (n:HTMLElement) => {
    const r=n.getBoundingClientRect(), point={x:r.x+r.width/2,y:r.y+r.height/2};
    return n.contains(d.elementFromPoint(point.x,point.y)) ? {Click:{point,fingerprint:getFingerprint(n)}} : undefined;
  };
  return {
    listed: !['/','/games/'].includes(w.location.pathname) || (links.length===1 && links[0].textContent==='Maker Drift'),
    entry: links.length && click(links[0]), ready, width:w.innerWidth,
    ok: !!(gl && !gl.isContextLost() && gl.drawingBufferWidth && gl.drawingBufferHeight),
    screen: d.body?.dataset.screen, view:['title','hud','paused','result'].filter(shown).join(),
    modal: !!d.querySelector('dialog[open]'), guide: shown('guide'),
    reduced: d.body?.dataset.motion==='reduced', prefersReduced:w.matchMedia('(prefers-reduced-motion: reduce)').matches,
    motionPressed:el('motion')?.getAttribute('aria-pressed')==='true', flash:shown('flash'),
    diveLabel:txt('diveLabel'), below:el('dive')?.classList.contains('below'),
    locked: d.querySelector('meta[name=viewport]')?.getAttribute('content') ===
      'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' &&
      [scene,...pad].every(n=>n && w.getComputedStyle(n).touchAction==='none') &&
      !!el('play') && w.getComputedStyle(el('play')!).touchAction==='manipulation',
    sized:buttons.every(n=>{const r=n.getBoundingClientRect();return r.width>=44 && r.height>=44;}),
    clear:boxes.every((a,i)=>a.left>=0 && a.right<=w.innerWidth && a.bottom<=w.innerHeight &&
      boxes.slice(i+1).every(b=>a.left>=b.right || a.right<=b.left || a.top>=b.bottom || a.bottom<=b.top)),
    clicks:Object.fromEntries(buttons.map(n=>[n.id,click(n)])),
    held:pad.some(n=>n?.getAttribute('aria-pressed')==='true') || !!el('knob')?.style.transform,
    live:txt('live'), score:Number(txt('points')), timer:txt('timer'), length:parseInt(txt('length')),
    kills:parseInt(txt('kills')), charge:parseFloat(el('surge')?.style.getPropertyValue('--fill') || '100'),
    phase:hud?.state, camera:hud?.camera, life:Number(hud?.life), rises:Number(hud?.rises), spice,
    board:(el('labs-category') as HTMLSelectElement|null)?.value,
    result:txt('total'), summary:txt('summary'), duplicate:shown('labs-open'),
  };
});
