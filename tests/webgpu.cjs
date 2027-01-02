// Explicit hardware verification. A software adapter or silent fallback is a failure.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

async function test() {
  const browser=await chromium.launch({channel:'chromium'})
  try {
    const page=await browser.newPage({offline:true,reducedMotion:'reduce'})
    const network=[]
    page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())})
    const root=path.join(__dirname,'..')
    await page.goto(pathToFileURL(path.join(root,'index.html')).href)
    await page.waitForFunction(()=>document.getElementById('drawing').dataset.backend)
    assert.equal(await page.locator('#drawing').getAttribute('data-backend'),'webgpu')
    assert.equal(await page.locator('#drawing').getAttribute('data-recognition'),'webgpu')
    assert.equal(await page.locator('#drawing').getAttribute('data-generator'),'animal')
    // Compare both backends against each other using identical inputs read
    // from the built HTML. Store no photos, device identifiers or logits.
    const cases=await page.evaluate(async()=>{
      const link=document.querySelector('[data-weights]')
      const [start,end]=link.dataset.weights.split(':').map(Number)
      const bytes=Uint8Array.from(atob(link.href.split(',')[1]).slice(start,end),ch=>ch.charCodeAt(0))
      const ai=LittleSubject(),model=ai.decode(bytes.buffer)
      const results=[]
      for(const image of document.querySelectorAll('[data-sample] img')) {
        const c=document.createElement('canvas')
        c.width=1600; c.height=1200
        const ctx=c.getContext('2d',{willReadFrequently:true})
        ctx.drawImage(image,0,0,c.width,c.height)
        const input=ai.prepare(ctx.getImageData(0,0,c.width,c.height))
        const gpu=await ai.gpu(model,input)
        const cpu=ai.cpu(model,input)
        const x=ai.segment(gpu),y=ai.segment(cpu)
        const error=Math.max(...gpu.map((v,i)=>Math.abs(v-cpu[i])))
        const disagreement=x.labels.filter((v,i)=>v!==y.labels[i]).length/x.labels.length
        results.push({name:image.parentNode.dataset.sample,id:x.subject,error,disagreement})
      }
      return results
    })
    const expected={dog:12,cat:8,bird:3,cake:0,house:0,camera:0,lake:0,portrait:15}
    assert.equal(cases.length,Object.keys(expected).length)
    for(const sample of cases) {
      assert.equal(sample.id,expected[sample.name])
      assert.ok(sample.error<.005 && sample.disagreement<.001)
      console.log(sample.name,'max logit delta',sample.error,'label disagreement',sample.disagreement)
    }
    // Compare the dense prediction at the same resolution. The camera is
    // absent from the semantic labels and sits in the lower half of the photo.
    const mask=await page.evaluate(async()=>{
      const link=document.querySelector('[data-saliency]')
      const [start,end]=link.dataset.saliency.split(':').map(Number)
      const bytes=Uint8Array.from(atob(link.href.split(',')[1]).slice(start,end),ch=>ch.charCodeAt(0))
      const ai=LittleSubject(),side=160,model=ai.decode(bytes.buffer,side)
      const c=document.createElement('canvas'),ctx=c.getContext('2d')
      const img=document.querySelector('[data-sample=camera] img')
      c.width=img.naturalWidth;c.height=img.naturalHeight
      ctx.drawImage(img,0,0)
      const input=ai.prepareSaliency(ctx.getImageData(0,0,c.width,c.height),side)
      const gpu=await ai.gpu(model,input),cpu=ai.cpu(model,input)
      let error=0,disagree=0,area=0
      for(let i=0;i<gpu.length;i+=4) {
        error=Math.max(error,Math.abs(gpu[i]-cpu[i]))
        if((gpu[i]>0)!==(cpu[i]>0)) disagree++
        if(gpu[i]>0) area++
      }
      return {error,disagree,coverage:area/side**2,inside:gpu[(side*100+80)*4],outside:gpu[(side*15+80)*4]}
    })
    assert.ok(mask.error<.01 && mask.disagree<10)
    assert.ok(mask.coverage>.24 && mask.coverage<.38 && mask.inside>1 && mask.outside< -1)
    console.log('Saliency CPU/WebGPU',mask)
    await page.locator('[data-sample=camera]').click()
    await page.waitForFunction(()=>document.querySelector('#drawing').dataset.mask==='saliency' && !document.querySelector('#zoom').disabled)
    assert.equal(await page.locator('#drawing').getAttribute('data-recognition'),'webgpu')
    assert.equal(await page.locator('#drawing').getAttribute('data-drawn-subject'),'주인공')
    // Compare coordinates and learned pen settings before rasterization.
    const generated=await page.evaluate(async()=>{
      const link=document.querySelector('[data-sketch]')
      const [start,end]=link.dataset.sketch.split(':').map(Number)
      const bytes=Uint8Array.from(atob(link.href.split(',')[1]).slice(start,end),ch=>ch.charCodeAt(0)).buffer
      const sketch=LittleSketch()
      const stats=[]
      const compare=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])))
      const dog=[4,0,0,2,0,0,0,0,0,0,0,0]
      const cat=[0,4,0,2,1,-2,1,-.5,-3,1,0,0]
      const bird=[0,0,4,-2,0,0,0,0,0,0,0,0]
      const loop=Array.from({length:64},(_,j)=>1.8*Math.sin(Math.floor(j/2)*Math.PI/16+(j%2)*Math.PI/2))
      for(const kind of ['animal','contour']) for(const level of [0,50,100])
      for(const reaction of kind==='animal'?['auto',...sketch.reactions]:['auto']) {
        const input=kind==='animal'?[dog,cat,bird]:[loop.concat(2,2,2,2),loop.concat(-2,-2,-2,-2)]
        const predict=(rows,seed=739,backend='cpu')=>sketch.generate(bytes,kind,rows,seed,backend,level,reaction)
        const gpu=await predict(input,739,'webgpu')
        const cpu=await predict(input)
        const next=await predict(input,912)
        const fixed=await predict([input[0]])
        const changed=await predict([input[1]])
        stats.push({
          kind,level,reaction,size:gpu.points[0].length,
          penError:compare(Object.values(gpu.pen),Object.values(cpu.pen)),
          error:Math.max(...gpu.points.map((row,i)=>compare(row,cpu.points[i]))),
          repeat:compare(cpu.points[0],fixed.points[0]),
          seed:compare(fixed.points[0],next.points[0]),
          condition:compare(fixed.points[0],changed.points[0])
        })
      }
      return stats
    })
    for(const row of generated) {
      assert.equal(row.size,row.kind==='animal'?216:64)
      assert.ok(row.error<.0001 && row.penError<.0001)
      assert.equal(row.repeat,0)
      assert.ok(row.seed>.01 && row.condition>.01)
      console.log(row.kind,row.reaction,row.level,'max coordinate delta',row.error,'pen delta',row.penError)
    }
    // Cancel a request in flight, check mode switches reuse the analysis,
    // and force an unavailable adapter in the analyzer without touching the OS.
    await page.evaluate(()=>{
      const send=Worker.prototype.postMessage
      window.modelRuns=0
      Worker.prototype.postMessage=function(message,...rest) {
        if(message.model) window.modelRuns++
        return send.call(this,message,...rest)
      }
      document.querySelector('[data-sample=cat]').click()
    })
    await page.waitForFunction(()=>window.modelRuns===1)
    await page.evaluate(()=>document.querySelector('[data-sample=bird]').click())
    await page.waitForFunction(()=>window.modelRuns===2 && !document.querySelector('#zoom').disabled)
    await page.locator('#zoom').click()
    await page.locator('#silliness-options').fill('12')
    await page.locator('#colorfulness-options').fill('100')
    await page.locator('#silliness-options').fill('93')
    await page.locator('#colorfulness-options').fill('37')
    await page.waitForFunction(()=>!document.querySelector('#zoom').disabled)
    assert.equal(await page.locator('#drawing').getAttribute('data-silliness'),'93')
    assert.equal(await page.locator('#drawing').getAttribute('data-colorfulness'),'37')
    await page.locator('#again-button').click()
    await page.waitForFunction(()=>!document.querySelector('#zoom').disabled)
    assert.equal(await page.evaluate(()=>window.modelRuns),2)
    assert.equal(await page.locator('#drawing').getAttribute('data-silliness'),'93')
    assert.equal(await page.locator('#drawing').getAttribute('data-colorfulness'),'37')
    assert.equal(await page.locator('#drawing').getAttribute('data-subject'),'새')
    assert.equal(await page.locator('#drawing').getAttribute('data-backend'),'webgpu')
    await page.locator('#options [data-close]').click()
    await page.locator('#sticker-open').click()
    await page.waitForSelector('#sticker-zip:enabled')
    assert.equal(await page.locator('#sticker-target').inputValue(),'bird')
    assert.equal(await page.evaluate(()=>window.modelRuns),2,'Stickers should reuse recognition')
    await page.locator('#stickers [data-close]').click()
    const recovery=await page.evaluate(async()=>{
      const link=document.querySelector('[data-weights]')
      const [start,end]=link.dataset.weights.split(':').map(Number)
      const bin=Uint8Array.from(atob(link.href.split(',')[1]).slice(start,end),s=>s.charCodeAt(0))
      const c=document.createElement('canvas')
      c.width=512;c.height=384
      const ctx=c.getContext('2d')
      ctx.drawImage(document.querySelector('[data-sample=cat] img'),0,0,c.width,c.height)
      Object.defineProperty(navigator,'gpu',{value:{requestAdapter(){throw Error('Device lost')}}})
      const ai=await LittleSubject().analyze(ctx.getImageData(0,0,c.width,c.height),bin.buffer)
      const [from,to]=link.dataset.sketch.split(':').map(Number)
      const weights=Uint8Array.from(atob(link.href.split(',')[1]).slice(from,to),s=>s.charCodeAt(0))
      const drawing=await LittleSketch().generate(weights.buffer,'animal',[[4,0,0,2,0,0,0,0,0,0,0,0]],739)
      return [ai.subject,ai.backend,drawing.backend]
    })
    assert.deepEqual(recovery,[8,'cpu','cpu'])
    assert.deepEqual(network,[])
    console.log('Hardware WebGPU, CPU parity, rapid photo changes, cache and GPU failure recovery passed.')
  } finally { await browser.close() }
}
test().catch(e=>{console.error(e);process.exitCode=1})
