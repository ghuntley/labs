import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {machine,unrank,rank,campaign,sha,counts,spec,size} from '../../srv/plt/verification/vm.js'
const bytes=name=>readFileSync(new URL('../../srv/plt/verification/'+name,import.meta.url))
const {variants,sample,proof}=JSON.parse(bytes('experiment.json'))
test('finite ranking is a bijection through depth four',()=>{
  assert.deepEqual(counts.slice(0,5),[1,3,13,183,33673])
  for(let i=0;i<=33672;i++)assert.equal(rank(unrank(i)),i)
})
test('the displayed term is the one exported by Lean',async()=>{
  assert.equal(await sha(bytes('Mirror.lean')),proof.source_sha256)
  assert.equal(await sha(bytes('mirror.tree')),proof.program_sha256)
  assert.equal(bytes('mirror.tree').toString(),variants[0].program)
  assert.equal(proof.term,variants[0].term)
  assert.equal(proof.audit.length,3)
  assert.ok(proof.audit.every(line=>line.endsWith('does not depend on any axioms')))
})
for(const v of variants)test('cross-VM digest and minimal witnesses for '+v.name,async()=>{
  const r=await campaign(v.program)
  assert.deepEqual(r,{n:33673,twice:v.twice_failures,once:v.once_failures,digest:v.trace_sha256})
  const run=machine(v.program)
  for(const field of [v.small,v.large])for(const w of field)if(w){
    assert.equal(size(w.input),w.nodes)
    assert.deepEqual(run(w.input),w.once)
    assert.deepEqual(run(w.once),w.twice)
    assert.deepEqual(spec(w.input),w.expected)
  }
  if(v.name==='identity'){assert.equal(r.twice,0);assert.equal(r.once,33468)}
  if(v.name==='mirror')assert.equal(r.once+r.twice,0)
  else assert.ok(r.once>0)
})
test('100,000 recorded cases replay',async()=>{
  const bytesIn=bytes('choices.bin')
  assert.equal(await sha(bytesIn),sample.sequence_sha256)
  const result=await campaign(variants[0].program,new DataView(bytesIn.buffer,bytesIn.byteOffset,bytesIn.length))
  assert.equal(result.n,100000)
  assert.equal(result.once+result.twice,0)
})
