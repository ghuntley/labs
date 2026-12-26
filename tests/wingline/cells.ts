import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({document:d,window:w})=>{
  const el=(id:string)=>d.getElementById(id);
  const visible=(id:string)=>!!el(id)?.getClientRects().length;
  const text=(id:string)=>el(id)?.textContent||'';
  const click=(b:HTMLElement)=>{
    const r=b.getBoundingClientRect(),point={x:r.x+r.width/2,y:r.y+r.height/2};
    return b.contains(d.elementFromPoint(point.x,point.y)) ? {Click:{point,fingerprint:getFingerprint(b)}} : undefined;
  };
  const links=d.querySelectorAll<HTMLElement>('a[href="/games/wingline/"]');
  const canvas=d.querySelector<HTMLCanvasElement>('#scene');
  const ready=canvas?.dataset.engine==='webgl2';
  const gl=ready && canvas?.getContext('webgl2');
  const buttons=Array.from(d.querySelectorAll<HTMLElement>('#game button:enabled,#stick')).filter(n=>visible(n.id));
  const pad=['stick','pull','boost'].map(el);
  const rects=pad.filter(n=>n && visible(n.id)).map(n=>n!.getBoundingClientRect());
  return {
    listed:!['/','/games/'].includes(w.location.pathname)||(links.length===1 && links[0].textContent==='Wingline'),
    entry:links.length && click(links[0]), ready, engine:!!gl && !gl.isContextLost() && gl.drawingBufferWidth>0 && gl.drawingBufferHeight>0,
    screen:d.body?.dataset.screen, view:['title','hud','paused','result'].filter(visible).join(),
    modal:!!d.querySelector('dialog[open]'), guide:visible('guide'), width:w.innerWidth, duplicate:visible('labs-open'),
    reduced:d.body?.dataset.reducedMotion==='true', systemReduced:w.matchMedia('(prefers-reduced-motion: reduce)').matches,
    motion:el('motion')?.getAttribute('aria-pressed'), flashHidden:!!el('flash') && w.getComputedStyle(el('flash')!).display==='none',
    locked:d.querySelector('meta[name=viewport]')?.getAttribute('content')==='width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' &&
      [canvas,...pad].every(n=>n && w.getComputedStyle(n).touchAction==='none') && !!el('play') && w.getComputedStyle(el('play')!).touchAction==='manipulation',
    sized:buttons.every(n=>{const r=n.getBoundingClientRect();return r.width>=44 && r.height>=44;}),
    separated:rects.every((a,i)=>a.left>=0 && a.right<=w.innerWidth && a.bottom<=w.innerHeight &&
      rects.slice(i+1).every(b=>a.left>=b.right || a.right<=b.left || a.top>=b.bottom || a.bottom<=b.top)),
    held:pad.some(n=>n?.getAttribute('aria-pressed')==='true')||!!el('knob')?.style.transform,
    clicks:Object.fromEntries(buttons.map(b=>[b.id,click(b)])),
    phase:el('hud')?.dataset.phase,score:Number(text('points')),speed:Number(text('speed')),alt:Number(text('alt')),
    total:d.querySelectorAll('#ticks i').length, passed:d.querySelectorAll('#ticks .made').length,missed:d.querySelectorAll('#ticks .miss').length,
    energy:parseFloat(el('boost')?.style.getPropertyValue('--fill')||'100'),live:text('live'),
    pull:text('pullLabel'),prompt:text('prompt'),result:text('total'),summary:text('summary'),landing:text('resultLabel'),
    board:(el('labs-category') as HTMLSelectElement|null)?.value,
  };
});
