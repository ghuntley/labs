import {campaign,sha} from './vm.js'
self.onmessage=async ({data:{program,sample}})=>{
  try {
    let choices=null
    if(sample) {
      const bytes=await (await fetch('choices.bin')).arrayBuffer()
      if(await sha(bytes)!==sample.sequence_sha256 || bytes.byteLength!==4*sample.cases)
        throw Error('Input sequence does not match the recorded run.')
      choices=new DataView(bytes)
    }
    const result=await campaign(program,choices,(i,n)=>postMessage({i,n}))
    postMessage({result})
  } catch(e){postMessage({error:e.message})}
}
