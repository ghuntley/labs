import {rank,unrank,machine,spec,size,show,counts,sha} from './vm.js'
const $=id=>document.getElementById(id)
const fmt=n=>n.toLocaleString('en-US')
const html=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const alertUser=err=>{$('error').hidden=false;$('error').textContent=err.message}
const names=[...$('variant').options].map(x=>x.text)
let data,programs,selected=0,input=[[[[]],[]],[[]]],raw=false,full=false,lean,worker
function diagram(t,label,color) {
  const h=t=>t.length?1+Math.max(...t.map(h)):0
  const leaves=t=>t.length===2?leaves(t[0])+leaves(t[1]):1
  const span=leaves(t),depth=h(t),r=Math.min(10,134/span)
  let lines='',dots=''
  function draw(n,x,w,y,px,py) {
    const cx=x+w/2
    if(px!==undefined)lines+='<path d="M'+px+' '+py+' L'+cx+' '+y+'" stroke="'+color+'" stroke-width="2"/>'
    dots+='<circle cx="'+cx+'" cy="'+y+'" r="'+r+'" fill="'+(n.length?'#fff':color)+'" stroke="'+color+'" stroke-width="2.5"/>'
    for(const c of n){
      const part=300*leaves(c)/span
      draw(c,x,part,y+38,cx,y)
      x+=part
    }
  }
  draw(t,14,300,90-19*depth)
  return '<figure><figcaption class="label">'+label+'</figcaption><svg viewBox="0 0 328 180" role="img" aria-label="'+label+' tree with '+size(t)+' nodes">'+lines+dots+'</svg><div class="expr">'+show(t)+'</div></figure>'
}
function code(){
  const v=data.variants[selected]
  $('tree').setAttribute('aria-pressed',raw)
  $('source').setAttribute('aria-pressed',!raw)
  $('code').classList.toggle('raw',raw)
  const original=data.variants[0].source.split('\n')
  const lines=v.source.split('\n').map((l,i)=>{
    if(l.startsWith('#'))return ''
    if(l!==original[i])return '<mark>'+html(l)+'</mark>'
    return html(l).replace(/^\w+/,'<b>$&</b>').replaceAll('△','<i>△</i>')
  })
  $('code').innerHTML=raw?html(v.program):lines.filter(Boolean).join('\n')
  $('code').scrollTop=0
  $('id').textContent='Term  '+v.term
}
function draw(){
  const run=programs[selected],v=data.variants[selected]
  const y=run(input),z=run(y),once=rank(y)===rank(spec(input)),twice=rank(z)===rank(input)
  $('stage').innerHTML=diagram(input,'Input','#243342')+diagram(y,'Once',once?'#244de0':'#bb422b')+diagram(z,'Twice',twice?'#08714f':'#bb422b')
  for(const [id,pass] of [['once',once],['twice',twice]]){
    $(id).className=pass?'ok':'bad';$(id).textContent=pass?'PASS':'FAIL'
  }
  $('number').textContent=size(input)+' nodes · rank '+fmt(rank(input))
  $('explanation').textContent= !once && twice?'It did nothing. The second result looks right even though the first is wrong.':
    !twice?'This program loses information. The original tree cannot be recovered by applying it twice.':
    selected?'Both tests pass on this input. Try the smallest failure.':'The forks swap once, then swap back. Filled nodes are leaves.'
  $('break').textContent=selected?'Restore correct mirror':'Try a broken mirror →'
  $('shrink').disabled=!selected || rank(input)===v.small[1].rank
  $('variant').selectedIndex=selected
  document.querySelectorAll('tbody tr').forEach((r,i)=>r.classList.toggle('chosen',selected===i))
  code()
}
function select(i,small=false){
  selected=i
  const v=data.variants[i]
  if(small && i)input=v.small[1].input
  else if(i && rank(programs[i](input))===rank(spec(input)))input=v.large[1].input
  draw()
}
function proof(){
  const partial=lean.slice(lean.indexOf('def mirror'),lean.indexOf('inductive Term'))
  $('lean').textContent=full?lean:partial.trim()
  $('expand').textContent=full?'Short proof':'Full proof'
  $('lean').scrollTop=0
}
function run(sample) {
  const v=data.variants[sample?0:selected]
  if(worker)return
  $('progress').hidden=false;$('progress').value=0
  $('all').disabled=$('sample').disabled=true
  const finish=message=>{
    $('status').textContent=message
    $('progress').hidden=true
    $('all').disabled=$('sample').disabled=false
    worker?.terminate();worker=null
  }
  $('status').textContent='Starting '+names[sample?0:selected]+'…'
  const name=names[sample?0:selected]
  worker=new Worker('./run.js',{type:'module'})
  worker.onerror=e=>finish('Could not run the evaluator. '+e.message)
  worker.onmessage=({data:msg})=>{
    if(msg.error)return finish(msg.error)
    if(!msg.result){
      $('progress').value=msg.i/msg.n
      $('status').textContent=name+' · '+fmt(msg.i)+' / '+fmt(msg.n)
      return
    }
    const r=msg.result
    const matched=sample? r.n===data.sample.cases&&!r.once&&!r.twice:
      r.digest===v.trace_sha256 && r.n===v.cases && r.once===v.once_failures && r.twice===v.twice_failures
    finish(name+' · '+fmt(r.n)+' cases · '+fmt(r.once)+' once failures · '+fmt(r.twice)+' twice failures. '+
      (matched?(sample?'Sample results match.':'Trace digest matches.'):'Results disagree with the recorded evidence.'))
  }
  worker.postMessage({program:v.program,sample:sample?data.sample:null})
}
async function load(){
  const [res,file]=await Promise.all([fetch('experiment.json'),fetch('Mirror.lean')])
  data=await res.json();lean=await file.text()
  const hash=s=>sha(new TextEncoder().encode(s))
  if(await hash(lean)!==data.proof.source_sha256||await hash(data.variants[0].program)!==data.proof.program_sha256)
    throw Error('The downloaded proof and term do not match the recorded digests.')
  programs=data.variants.map(v=>machine(v.program))
  $('match').textContent='Lean 4.19.0 · Three theorems · Zero axioms reported. The proof source and original term match their recorded file hashes.'
  $('unique').textContent=fmt(data.sample.distinct)
  $('rows').innerHTML=data.variants.map((v,i)=>'<tr><td><button>'+names[i]+'</button></td><td>'+fmt(v.once_failures)+'</td><td>'+fmt(v.twice_failures)+'</td><td>'+(i?v.small[1].nodes+' nodes':'—')+'</td></tr>').join('')
  document.querySelectorAll('tbody button').forEach((b,i)=>b.onclick=()=>{
    select(i,true);$('variant').focus({preventScroll:true});$('stage').scrollIntoView({block:'center'})
  })
  $('variant').disabled=false
  $('variant').onchange=e=>select(e.target.selectedIndex)
  $('break').onclick=()=>select(selected?0:4)
  $('random').onclick=()=>{input=unrank(Math.floor(Math.random()*counts[4]));draw()}
  $('shrink').onclick=()=>select(selected,true)
  $('tree').onclick=()=>{raw=true;code()}
  $('source').onclick=()=>{raw=false;code()}
  $('expand').onclick=()=>{full=!full;proof()}
  $('all').onclick=()=>run(false)
  $('sample').onclick=()=>run(true)
  draw();proof()
}
load().catch(alertUser)
