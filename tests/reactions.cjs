// Test the quantized flow before it gets a canvas, eyes, a heart or any text.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const assets=path.join(__dirname,'../.agents/skills/little-crayon/assets')
const read=name=>fs.readFileSync(path.join(assets,name+'.js'),'utf8')
const sketch=new Function(read('sketch')+'\nreturn LittleSketch()')()
const file=fs.readFileSync(process.argv[2] || path.join(assets,'sketch.bin'))
const weights=file.buffer.slice(file.byteOffset,file.byteOffset+file.length)

function center(points,first,axis,count=8) {
  let sum=0
  for(let i=first;i<first+count;i++) sum+=points[i*2+axis]
  return sum/count
}

async function poses() {
  const inputs=[]
  for(let i=0;i<72;i++) {
    const t=i*Math.PI/36, bird=i%3===2
    const pointed=i%3===1 || i%3===0 && i%2 // Cats and some dogs. A bird never receives pointed ears.
    inputs.push([i%3===0?4:0,i%3===1?4:0,bird?4:0,pointed?2:-2,
      2*Math.sin(3*t),3*Math.cos(t),2*Math.cos(5*t),2*Math.sin(2*t),
      bird?0:3*(Math.floor(i/3)%3-1),2*Math.sin(t),2*Math.cos(4*t),2*Math.sin(5*t)])
  }
  assert.deepEqual(sketch.reactions,['wave','love','sleepy','wow'])
  await assert.rejects(sketch.generate(weights,'animal',inputs,1,'cpu',50,'unknown'),/Invalid reaction/)
  await assert.rejects(sketch.generate(weights,'contour',[Array(68).fill(0)],1,'cpu',50,'wave'),/Invalid reaction/)
  await assert.rejects(sketch.generate(weights.slice(0,-1),'animal',inputs,1,'cpu',50,'love'))
  const hits={wave:0,love:0,sleepy:0,wow:0}
  let cases=0
  for(const level of [0,25,50,75,100]) {
    const seed=[1,739,912,27001,4294967295][level/25]
    const predict=async (reaction,rows=inputs)=>(await sketch.generate(weights,'animal',rows,seed,'cpu',level,reaction)).points
    const base=await predict()
    for(const reaction of sketch.reactions) {
      const poses=await predict(reaction)
      assert.deepEqual(poses[0],(await predict(reaction,[inputs[0]]))[0])
      for(const [i,p] of poses.entries()) {
        assert.equal(p.length,216)
        const bird=Boolean(inputs[i][2])
        const head=center(p,0,1,16), neutral=center(base[i],0,1,16)
        const left=center(p,44,1), right=center(p,52,1)
        const gap=center(p,52,0)-center(p,44,0)
        const wing=center(base[i],44,1)-left
        // Image y grows down. A wave lifts one paw, surprise raises both.
        const recognized={
          wave:bird ? wing>.13 && wing<.38 :
            (inputs[i][8]<0 ? right-left : left-right)>.14,
          love:head<neutral-.035 && (bird ? center(p,44,0)>center(base[i],44,0)+.08 :
            gap>.33 && gap<.67 && Math.abs(left-right)<.13 && Math.min(left,right)>.39),
          sleepy:head>neutral+.25 && (bird ? wing<-.05 : Math.min(left,right)>.63),
          wow:bird ? wing>.33 : Math.max(left,right)<.46 && gap>.45
        }
        if(recognized[reaction]) hits[reaction]++
      }
    }
    cases+=inputs.length
  }
  for(const [pose,count] of Object.entries(hits)) {
    console.log(pose,count+'/'+cases,'with the expected paw, wing or head position')
    assert.ok(count>=cases*.95,pose+' no longer reliably changes the pose')
  }
}

// A face must fit inside the subject and leave the central lens uncovered.
const {faceSite,animalInput,portraitMarks,primaryObject}=new Function(read('crayon')+'\n'+read('imagine')+'\nreturn LittleImagine()')()
const w=140,h=90,grid=new Uint8Array(w*h)
const info={w,h,box:[0,0,w,h],grid,colors:[[242,216,200],[30,31,35]],focal:{x:79,y:45,r:30}}
assert.equal(faceSite(info),undefined)
for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
  if(x<15 && y<30) continue
  grid[y*w+x]=Math.hypot(x-79,y-45)<30?2:1
}
const face=faceSite(info)
assert.ok(face.x<50 && face.r>=16 && !face.dark)
for(let y=-Math.ceil(face.r*.55);y<=Math.ceil(face.r*.55);y++) {
  for(let x=-face.r;x<=face.r;x++) assert.equal(grid[(Math.floor(face.y)+y)*w+Math.floor(face.x)+x],1)
}

// A weak, narrow shape next to the subject must not turn into its tail.
// Contrast it with a handle attached at both ends and a protruding stem.
for(let turn=0;turn<4;turn++) {
  const side=128, labels=new Uint8Array(side*side), confidence=labels.slice()
  const pos=(x,y)=>{
    for(let k=0;k<turn;k++) [x,y]=[side-1-y,x]
    return y*side+x
  }
  function rect(x,y,w,h,value) {
    for(let j=y;j<y+h;j++) for(let i=x;i<x+w;i++) {
      labels[pos(i,j)]=21
      confidence[pos(i,j)]=value
    }
  }
  const input=()=>({side,labels,confidence,subject:21,source:'saliency',
    coverage:labels.filter(Boolean).length/labels.length})
  rect(30,20,65,53,255)
  rect(59,73,7,46,144)
  const stem=input()
  assert.equal(primaryObject(stem),stem)
  labels.fill(0)
  rect(30,20,65,53,255)
  rect(85,73,7,18,144)
  rect(16,90,76,7,144)
  const joined=input(), saved=labels.slice()
  const face=primaryObject(joined)
  assert.equal(face.labels[pos(31,94)],0)
  assert.equal(face.labels[pos(30,72)],21)
  assert.equal(face.coverage,face.labels.filter(Boolean).length/labels.length)
  assert.deepEqual(joined.labels,saved,'Never edit the cached outline')
  for(const guard of [{source:'alpha'},{subject:16},{full:true}]) {
    const other={...joined,...guard}
    assert.equal(primaryObject(other),other)
  }
  rect(32,73,7,18,144)
  const handle=input()
  assert.equal(primaryObject(handle),handle)
  labels.set(saved)
  rect(16,90,76,7,255)
  const certain=input()
  assert.equal(primaryObject(certain),certain)
}

// Synthetic patches keep the coat checks independent of recognition. A blue
// backdrop must not turn a white cat grey, nor give a black cat stripes.
function coat(color,bib=color) {
  const side=184, labels=new Uint8Array(side*side)
  const data=new Uint8ClampedArray(side*side*4)
  for(let i=0;i<labels.length;i++) {
    const x=i%side, y=Math.floor(i/side)
    if(x>42 && x<142 && y>10 && y<173) labels[i]=8
    data.set([...(labels[i] ? y>110?bib:color : [19,75,154]),255],i*4)
  }
  return animalInput({data,width:side,height:side},
    {side,subject:8,source:'saliency',labels,confidence:labels.map(()=>255)},45,739,8)
}
const black=[25,28,30], white=[236,231,222]
assert.deepEqual(coat(black).coat,black)
assert.equal(coat(black).solidDark,true)
assert.equal(coat(black).whiteBib,false)
assert.equal(coat(black,white).whiteBib,true)
assert.deepEqual(coat(white).coat,white)
for(const color of [white,black,[145,145,145]]) {
  const info=coat(color)
  assert.ok(!info.tabby && !info.spot && !info.blaze)
}
assert.equal(coat([221,128,56]).tabby,true)

// A one-sided lighting change isn't an eye. Preserve small local contrasts
// inside the head only, without adding features to a flat surface.
const values=Uint8Array.from({length:w*h},(_,i)=>i%w<70?74:171)
const marks=()=>portraitMarks({w,h,lum:values,colors:Array.from(values,v=>[v,v,v])},
  {x:70,y:40,r:26},new Uint8Array(w*h).fill(1))
assert.deepEqual(marks(),[])
for(let x=0;x<w;x++) if(x<10 || x>52 && x<61) values[w*41+x]=18
const lines=marks()
assert.ok(lines.length>=7 && lines.every(({x,y})=>x>=52 && x<=61 && y===41.5))
poses().catch(error=>{console.error(error);process.exitCode=1})
