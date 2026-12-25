// The silly proportions of objects, scenes and people must grow with the slider
// and must never fold the drawing over itself. No weights or browser needed.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const read=name=>fs.readFileSync(path.join(__dirname,'../.agents/skills/little-crayon/assets',name),'utf8')
const {caricature}=new Function(read('crayon.js')+'\n'+read('imagine.js')+'\nreturn LittleImagine()')()
const levels=[0,25,50,75,100]
let cases=0
for(const [bw,bh] of [[120,120],[170,60],[30,150],[182,121]]) for(const kind of ['object','scene','person'])
for(const [fx,fy,r] of [[.5,.36,.22],[.15,.1,.1],[.8,.9,.4]]) for(const seed of [739,912,4294967295]) {
  const box=[7,5,bw,bh], size=Math.min(bw,bh)
  const info={box,isolated:kind==='object',person:kind==='person',focal:{x:7+fx*bw,y:5+fy*bh,r:r*size}}
  const maps=levels.map(level=>caricature(info,level,seed))
  const moved=maps.map(()=>0)
  for(let i=0;i<=40;i++) for(let j=0;j<=40;j++) {
    const x=7+bw*i/40, y=5+bh*j/40
    maps.forEach((map,k)=>{
      const [u,v]=map(x,y), e=.01
      const [a,b]=map(x+e,y), [c,d]=map(x,y+e)
      const area=((a-u)*(d-v)-(b-v)*(c-u))/(e*e)
      assert.ok(area>.05,`${kind} ${bw}x${bh} folds at ${levels[k]}%`)
      moved[k]+=Math.hypot(u-x,v-y)/size/1681
      if(k===0) assert.ok(Math.hypot(u-x,v-y)<1e-9,'0% keeps the photo proportions')
    })
  }
  for(let k=1;k<5;k++) assert.ok(moved[k]>moved[k-1]*1.2,'Every step must be a visible change')
  // Height is not narrowed by the tiny base, so it shows how much the landmark swells.
  const {x,y}=info.focal, swell=(maps[4](x,y+.5)[1]-maps[4](x,y-.5)[1])
  assert.ok(swell>(kind==='object' ? 1.05 : 1.5),'The landmark must grow')
  if(kind==='object') assert.ok(moved[4]>.1)
  if(kind==='object') {
    const width=(map,v)=>map(7+bw,5+bh*v)[0]-map(7,5+bh*v)[0]
    const ratio=maps.map(map=>width(map,0)/width(map,1))
    assert.ok(ratio[4]>1.6 && ratio[4]>ratio[2],'A silly object is top-heavy')
  }
  cases++
}
console.log('Caricature',cases,'cases: grows at every level, no folds.')
