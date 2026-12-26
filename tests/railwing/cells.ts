import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({document:d,window:w}) => {
  const text = (id:string) => d.getElementById(id)?.textContent?.trim().toLowerCase() ?? '';
  const number = (id:string) => Number(text(id).replace(/[^0-9.-]/g,''));
  const visible = (id:string) => !!d.getElementById(id)?.getClientRects().length;
  const style = (id:string) => w.getComputedStyle(d.getElementById(id)!);
  const canvas = d.querySelector<HTMLCanvasElement>('#scene');
  const buttons = Array.from(d.querySelectorAll<HTMLElement>('#game button[id],#lever,#stick')).filter(b=>visible(b.id));
  const controls = buttons.filter(b=>b.closest('#drive'));
  const screen = w.location.pathname.startsWith('/games/railwing/') && d.body?.dataset.screen;
  const hud = d.getElementById('hud')?.dataset;
  const separate = (a:string,b:string) => {
    const r=d.querySelector(a)?.getBoundingClientRect(), s=d.querySelector(b)?.getBoundingClientRect();
    return !r?.width || !s?.width || r.bottom<=s.top || s.bottom<=r.top || r.right<=s.left || s.right<=r.left;
  };
  return {
    listed: !['/','/games/'].includes(w.location.pathname) || d.querySelectorAll('a[href="/games/railwing/"]').length===1,
    screen, modal: !!d.querySelector('dialog[open]'), help:!!d.querySelector('#helpSheet[open]'),
    reduced:d.body?.dataset.motion==='reduced', systemReduced:w.matchMedia('(prefers-reduced-motion: reduce)').matches,
    motionChecked:d.getElementById('motion')?.getAttribute('aria-pressed')==='true',
    popping:['bonus','callout'].some(id=>!!d.getElementById(id)?.getAnimations().length),
    view: ['title','hud','paused','result'].filter(id=>visible(id)).join(','),
    ready: canvas?.dataset.engine==='webgl2', reload: text('play')==='reload',
    surface: !canvas || (canvas.width>0 && canvas.height>0 && canvas.width*canvas.height<=1760000),
    locked: !screen || (d.querySelector('meta[name=viewport]')?.getAttribute('content') ===
      'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' &&
      ['scene','stick','lever','boost'].every(id=>style(id).touchAction==='none') && style('play').touchAction==='manipulation'),
    reachable: buttons.every(b=>b.offsetWidth>=44 && b.offsetHeight>=44),
    round: !visible('stick') || style('stick').borderRadius==='50%' && style('knob').borderRadius==='50%',
    pads: controls.every((b,i)=>{
      const r=b.getBoundingClientRect();
      return r.left>=0 && r.top>=0 && r.bottom<=w.innerHeight && r.right<=w.innerWidth && controls.slice(i+1).every(c=>{
        const a=c.getBoundingClientRect(); return a.right<=r.left || a.left>=r.right || a.top>=r.bottom || a.bottom<=r.top;
      });
    }),
    clicks:Object.fromEntries(buttons.flatMap(b=>{
      const r=b.getBoundingClientRect(), point={x:r.x+r.width/2,y:r.y+r.height/2};
      return b.contains(d.elementFromPoint(point.x,point.y)) ? [[b.id,{Click:{fingerprint:getFingerprint(b),point}}]] : [];
    })),
    camera:hud?.camera, phase:hud?.phase, air:number('speed'), train:number('train'), height:number('alt'),
    throttle:number('pct'), pass:number('pass'), score:number('score'), cue:text('callout'), live:text('live'),
    combo:visible('combo')?text('combo'):'', bonus:visible('bonus')?text('bonus'):'',
    hint:text('hint'), wind:visible('wind')?text('wind'):'',
    banked:number('total'), chain:number('chain'), best:number('best'), reason:text('reason'),
    retry:text('againLabel'), distance:text('distance'), cameraNotice:visible('cameraName'),
    limit:parseFloat(d.getElementById('guideRail')?.style.getPropertyValue('--limit') || '0'),
    clearHud:separate('#field','#cue') && separate('.scorebox','#guideRail'),
    rollReady:d.getElementById('boost')?.classList.contains('ready'),
    action:text('action'), rolled:parseInt(text('sink'),10),
    route:parseFloat(d.getElementById('progress')?.style.width || '0'),
  };
});
