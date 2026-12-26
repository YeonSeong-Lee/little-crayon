// Half the slider is the cutest point and the rest is silly on purpose. Every step
// must show, a landmark must stay modest until 50%, and nothing may fold over itself. No weights or browser needed.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const read=name=>fs.readFileSync(path.join(__dirname,'../.agents/skills/little-crayon/assets',name),'utf8')
const {caricature,temperament,soften,landmark}=new Function(read('crayon.js')+'\n'+read('imagine.js')+'\nreturn LittleImagine()')()
const levels=[0,25,50,75,100]
let cases=0
for(const [bw,bh] of [[120,120],[170,60],[30,150],[182,121]]) for(const kind of ['compact','tall','wide','vehicle','thin','plant','scene','person','cutout'])
for(const [fx,fy,r] of [[.5,.36,.22],[.15,.1,.1],[.8,.9,.4]]) for(const seed of [739,912,4294967295]) {
  if(kind==='tall' ? bh<bw*1.55 : kind==='wide' ? bw<bh*1.3 : kind==='compact' && bw!==bh) continue
  const box=[7,5,bw,bh], size=Math.min(bw,bh)
  const person=kind==='person' || kind==='cutout' // A person drawn alone is still a person.
  const isolated=kind!=='scene' && kind!=='person', steady=person || kind==='vehicle' || kind==='thin'
  const info={kind:person ? 'person' : kind,box,isolated,person,focal:{x:7+fx*bw,y:5+fy*bh,r:r*size}}
  const maps=levels.map(level=>caricature(info,level,seed))
  const step=maps.map(()=>0)
  for(let i=0;i<=40;i++) for(let j=0;j<=40;j++) {
    const x=7+bw*i/40, y=5+bh*j/40
    maps.forEach((map,k)=>{
      const [u,v]=map(x,y), e=.01
      const [a,b]=map(x+e,y), [c,d]=map(x,y+e)
      const area=((a-u)*(d-v)-(b-v)*(c-u))/(e*e)
      assert.ok(area>.05,`${kind} ${bw}x${bh} folds at ${levels[k]}%`)
      if(k) { const [p,q]=maps[k-1](x,y); step[k]+=Math.hypot(u-p,v-q)/size/1681 }
      if(k===0) assert.ok(Math.hypot(u-x,v-y)<1e-9,'0% keeps the photo proportions')
    })
  }
  // The direction turns at 50%, so compare each picture with the one before it.
  for(let k=1;k<5;k++) assert.ok(step[k]>(isolated ? .01 : .004),`${kind}: ${levels[k]}% must differ from ${levels[k-1]}%, ${step[k]}`)
  // Growth of the landmark, whatever happens to the proportions around it.
  const {x,y}=info.focal, grown=map=>{
    const e=.01, [u,v]=map(x,y), [a,b]=map(x+e,y), [c,d]=map(x,y+e)
    return Math.sqrt(((a-u)*(d-v)-(b-v)*(c-u))/(e*e))
  }
  assert.ok(grown(maps[2])<1.27,`${kind}: a bigger landmark stops being cute after 1.2 times`)
  if(!isolated) assert.ok(grown(maps[4])>(kind==='person' ? 1.3 : 1.55),'The landmark must grow')
  if(person) assert.ok(grown(maps[4])<1.45,'People stay recognizable')
  if(isolated) {
    const width=(map,v)=>map(7+bw,5+bh*v)[0]-map(7,5+bh*v)[0]
    const ratio=maps.map(map=>width(map,0)/width(map,1))
    if(steady) assert.ok(ratio[4]<1.6,'Wheels and legs keep their footing')
    else assert.ok(ratio[4]>1.6 && ratio[2]<1.45,'Only a silly object is top-heavy')
  }
  cases++
}

// Every redraw adds 173 to the seed. Objects must not lean the same way each time.
const upright={kind:'compact',box:[0,0,100,100],isolated:true,person:false,focal:{x:50,y:40,r:20}}
const leans=Array.from({length:20},(_,i)=>{
  const map=caricature(upright,50,739+173*i)
  return map(50,0)[0]<map(50,100)[0]
})
const left=leans.filter(Boolean).length
assert.ok(left>=5 && left<=15,`${left} of 20 redraws lean left`)

// The silhouette decides, and a known class refines it.
const block=(w,h)=>({box:[0,0,w,h],isolated:true,outline:[[[0,0],[w,0],[w,h],[0,h]]]})
assert.equal(temperament(block(40,120),21),'tall')
assert.equal(temperament(block(120,60),21),'wide')
assert.equal(temperament(block(100,100),21),'compact')
assert.equal(temperament(block(120,60),7),'vehicle')
assert.equal(temperament(block(100,100),2),'thin')
assert.equal(temperament(block(60,100),16),'plant')
assert.equal(temperament({...block(100,100),outline:[[[0,0],[100,0],[100,100]],[[0,0],[70,70],[70,0]]]},21),'thin')
assert.equal(temperament({...block(100,100),isolated:false,person:true},15),'person')
assert.equal(temperament({...block(60,150),person:true},15),'person')
assert.equal(temperament({...block(100,100),isolated:false},0),'scene')

// The head that grows belongs to one person, even if two stand apart or shoulder to shoulder.
for(const gap of [40,0]) {
  const w=200, h=100, indices=[], people=[[70-gap/2,1],[130+gap/2,.9]]
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(people.some(([cx,s])=>
    Math.hypot(x-cx,y-22)<14*s || y>22 && y<=38 && Math.abs(x-cx)<6 || y>38 && y<98 && Math.abs(x-cx)<=30*s+(gap ? 0 : 3))) indices.push(y*w+x)
  const xs=indices.map(i=>i%w), ys=indices.map(i=>Math.floor(i/w))
  const head=landmark({w,h,person:true,shapes:[],colors:[],grid:[]},{indices,x0:Math.min(...xs),x1:Math.max(...xs),y0:Math.min(...ys),y1:Math.max(...ys)})
  assert.ok(people.some(([cx])=>Math.abs(head.x-cx)<6) && head.y<32,`The gap must not swell: ${head.x},${head.y}`)
}

// A 100x60 box with a chimney: corners go, the chimney stays, nothing leaves the box.
const corners=[[0,20],[60,20],[60,6],[70,6],[70,20],[100,20],[100,80],[0,80]], ring=[]
corners.forEach(([x,y],i)=>{
  const [u,v]=corners[(i+1)%corners.length], steps=Math.hypot(u-x,v-y)
  for(let k=0;k<steps;k++) ring.push([x+(u-x)*k/steps,y+(v-y)*k/steps])
})
assert.deepEqual(soften(ring,0,60),ring)
const round=soften(ring,1,60), nearest=(p,all)=>Math.min(...all.map(q=>Math.hypot(p[0]-q[0],p[1]-q[1])))
assert.ok(nearest([0,80],round)>1.5 && nearest([100,80],round)>1.5,'Corners are rounded')
assert.ok(Math.min(...round.map(p=>p[1]))<9,'The chimney keeps its height')
const inside=([x,y])=>(x>-.6 && x<100.6 && y>19.4 && y<80.6) || (x>59.4 && x<70.6 && y>5.4 && y<20.6)
assert.ok(round.every(inside),'Rounding only cuts, so no gap opens behind the colors')
console.log('Caricature',cases,'cases: every level shows, the landmark stays modest until 50%, no folds.')
