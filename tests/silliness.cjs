// Evaluate the shipped int8 weights before painting. Inputs are constructed
// independently of the Python sampler. A renderer-only slider cannot pass.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright')

async function test() {
  const assets=path.join(__dirname,'../.agents/skills/little-crayon/assets')
  const weights=fs.readFileSync(process.argv[2] || path.join(assets,'sketch.bin'))
  assert.equal(weights.toString('ascii',0,4),'KCF2')
  const browser=await chromium.launch()
  try {
    const page=await browser.newPage({offline:true})
    await page.addScriptTag({path:path.join(assets,'sketch.js')})
    const results=await page.evaluate(async encoded=>{
      const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)).buffer
      const sketch=LittleSketch(), results=[]
      const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
      const span=(points,start,count)=>{
        const x=points.subarray(2*start,2*(start+count)).filter((_,i)=>i%2===0)
        return Math.max(...x)-Math.min(...x)
      }
      // Vary species, tilt, lifted paw, head size and photo features.
      // For arbitrary objects vary the aspect, corners, phase and detail.
      const animals=[],loops=[]
      for(let i=0;i<72;i++) {
        const t=i/72*2*Math.PI
        const dog=i%3===0,cat=i%3===1,bird=i%3===2
        animals.push([dog?4:0,cat?4:0,bird?4:0,cat||dog&&i%2===0?2:-2,
          2*Math.sin(t),Math.cos(t*3),2*Math.sin(t*5),2*Math.cos(t*2),
          bird?0:3*(Math.floor(i/3)%3-1),Math.sin(t),2*Math.cos(t*5),Math.sin(t*3)])
        const loop=Array.from({length:64},(_,j)=>{
          const a=Math.floor(j/2)*Math.PI/16+t
          const v=j%2 ? Math.sin(a)*(.69+.25*Math.cos(3*t)) : Math.cos(a)
          return 1.8*Math.sign(v)*Math.abs(v)**(.63+.45*Math.sin(t))*(1+.15*Math.sin(3*a))
        })
        loops.push(loop.concat(Array(4).fill(2*Math.cos(5*t))))
      }
      for(const [kind,items] of [['animal',animals],['contour',loops]]) {
        const scores=[],pens=[]
        for(const level of [0,25,50,75,100]) {
          const {points,pen}=await sketch.generate(bytes,kind,items,27001,'cpu',level)
          // Width of head relative to torso, or RMS of the learned offsets.
          scores.push(points.map(p=>kind==='animal'
            ? span(p,0,16)/span(p,16,12)
            : Math.sqrt(mean(p.map(x=>x*x)))))
          pens.push(pen)
        }
        const ordered=items.filter((_,i)=>scores.every((row,j)=>!j || row[i]>scores[j-1][i])).length
        results.push({kind,ordered,means:scores.map(mean),pens})
      }
      return results
    },weights.toString('base64'))
    for(const {kind,ordered,means,pens} of results) {
      console.log(kind,ordered+'/72 increasing at all five levels',means.map(x=>+x.toFixed(3)))
      // Allow small variation on retraining, but reject weak or reversed effects.
      assert.ok(ordered>=68 && means[4]>1.8*means[0])
      for(let i=1;i<pens.length;i++) {
        const a=pens[i-1],b=pens[i]
        assert.ok(b.pressure>a.pressure && b.wax>a.wax && b.face<a.face && b.shortcut>a.shortcut)
      }
    }
  } finally { await browser.close() }
}
test().catch(err=>{console.error(err);process.exitCode=1})
