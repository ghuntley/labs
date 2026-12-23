// Tree shapes are arrays of 0, 1 or 2 children. Ranks enumerate without rejection.
export const counts = [1]
while (counts.length <= 5) {
  const n = counts.at(-1)
  counts.push(1 + n + n*n)
}
export function unrank(i,d=4) {
  if (!Number.isInteger(i) || i<0 || i>=counts[d]) throw Error('bad rank')
  if (!i) return []
  const n = counts[d-1]
  if (i<=n) return [unrank(i-1,d-1)]
  const j=i-n-1
  return [unrank(Math.floor(j/n),d-1),unrank(j%n,d-1)]
}
export function rank(t,d=4) {
  if (!t.length) return 0
  if (!d || t.length>2) throw Error('tree exceeds bound')
  const n=counts[d-1]
  if (t.length===1) return rank(t[0],d-1)+1
  return 1+n+rank(t[0],d-1)*n+rank(t[1],d-1)
}
export const spec=t=>t.map(spec).reverse()
export const size=t=>1+t.reduce((n,c)=>n+size(c),0)
export const show=t=>'△'+t.map(c=>c.length?' ('+show(c)+')':' △').join('')

// Independent lazy implementation. IDs represent immutable applications.
// A recursive program can have an infinite normal form before it receives its input.
export function machine(text) {
  let f,a,ids,head,norm,root,fuel
  function app(l,r) {
    const k=l*1048576+r
    let id=ids.get(k)
    if (id===undefined) {
      id=f.length
      if (id>=1048576) throw Error('arena full')
      f.push(l);a.push(r);ids.set(k,id)
    }
    return id
  }
  function reset() {
    f=[0];a=[0];ids=new Map();head=[0];norm=[0]
    const tokens=text.replace(/\s/g,'')
    let i=0
    function term() {
      if (tokens[i++]!=='△') throw Error('invalid term')
      let t=0
      while (i<tokens.length && tokens[i]!==')') {
        const c=tokens[i++]
        if (c==='△') t=app(t,0)
        else if (c==='(') {
          t=app(t,term())
          if(tokens[i++]!==')') throw Error('missing parenthesis')
        } else throw Error('unexpected character')
      }
      return t
    }
    root=term()
    if (i!==tokens.length) throw Error('trailing input')
  }
  function wh(t) {
    if (head[t]!==undefined) return head[t]
    if (--fuel<0) throw Error('budget exhausted')
    const h=wh(f[t]),z=a[t]
    if (!f[h]) return head[t]=app(h,z)
    const p=wh(a[f[h]]),y=a[h]
    let next
    if (!p) next=y
    else if (!f[p]) next=app(app(a[p],z),app(y,z))
    else {
      const q=wh(z)
      next=!q?a[f[p]]:!f[q]?app(a[p],a[q]):app(app(y,a[f[q]]),a[q])
    }
    return head[t]=wh(next)
  }
  function normal(t) {
    if (norm[t]!==undefined) return norm[t]
    const h=wh(t)
    return norm[t]=h?app(normal(f[h]),normal(a[h])):0
  }
  const encode=t=>t.reduce((v,c)=>app(v,encode(c)),0)
  const decode=t=>!t?[]:!f[t]?[decode(a[t])]:[decode(a[f[t]]),decode(a[t])]
  reset()
  return t=>{
    if (f.length>60000) reset()
    fuel=50000
    return decode(normal(app(root,encode(t))))
  }
}

export async function campaign(program,choices,progress=()=>{}) {
  const run=machine(program)
  const n=choices?choices.byteLength/4:counts[4],d=choices?5:4
  const trace=new DataView(new ArrayBuffer(n*12))
  let once=0,twice=0
  for(let i=0;i<n;i++) {
    const r=choices?choices.getUint32(i*4):i
    const t=unrank(r,d),y=run(t),z=run(y)
    const a=rank(y,d), b=rank(z,d)
    if(a!==rank(spec(t),d)) once++
    if(b!==r) twice++
    trace.setUint32(12*i,r);trace.setUint32(12*i+4,a);trace.setUint32(12*i+8,b)
    if(i%2000===0) progress(i,n)
  }
  return {once,twice,n,digest:await sha(trace.buffer)}
}
export async function sha(bytes) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
    v=>v.toString(16).padStart(2,'0')).join('')
}
