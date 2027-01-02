// Check the decisions made after both recognition models have run. Masks are
// drawn by hand, so this needs neither the weights nor a browser.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const source=fs.readFileSync(path.join(__dirname,'../.agents/skills/little-crayon/assets/subject.js'),'utf8')
const {foreground,settled,combine,segment,unsure,middle,closer,needsOutlineLook,outlineInput,nameOutline}=
  new Function(source+'\nreturn LittleSubject')()()
const side=160, map=257

// Fractions of the frame: left, top, width, height.
const inside=([x,y,w,h],u,v)=>u>=x && u<x+w && v>=y && v<y+h
function mask(box,certainty=.95) {
  const out=new Float32Array(side*side)
  for(let i=0;i<out.length;i++) out[i]=inside(box,(i%side+.5)/side,(Math.floor(i/side)+.5)/side) ? certainty : .01
  // Even a doubtful prediction usually has a few certain pixels.
  const middle=Math.floor((box[1]+box[3]/2)*side)*side+Math.floor((box[0]+box[2]/2)*side)
  if(certainty>.5) out[middle]=.97
  return foreground(out,side,'saliency')
}
function semantic(subject,boxes,full=false) {
  const labels=new Uint8Array(map*map)
  for(let i=0;i<labels.length;i++) {
    for(const [id,box] of boxes) if(inside(box,(i%map+.5)/map,(Math.floor(i/map)+.5)/map)) labels[i]=id
  }
  return {side:map,labels,confidence:labels.map(()=>230),subject,full,source:'semantic',backend:'cpu',
    coverage:labels.filter(v=>v===subject).length/labels.length}
}

const centre=[.3,.3,.4,.4]
assert.equal(mask(centre).full,false,'A clear object stands alone')
assert.equal(mask([.45,.3,.07,.3]).full,false,'A distant lighthouse is still the subject')
assert.equal(mask([.45,.45,.11,.11]).full,true,'A speck keeps the composition but can be chosen by hand')
assert.equal(mask(centre,.75).full,true,'A doubtful outline is only offered')
assert.equal(mask(centre,.6),null,'A vague glow is not a subject')
assert.equal(mask([0,.4,1,.3]).full,true,'A ridge crossing the photo is scenery')
assert.equal(mask([0,.4,.6,.3]).full,false,'Touching one side is fine')
assert.equal(mask([0,0,0,0],.4),null,'An empty landscape has no subject')

// One stray pixel at each side is not a ridge.
const stray=new Float32Array(side*side).map((_,i)=>inside(centre,(i%side+.5)/side,(Math.floor(i/side)+.5)/side) ? .95 : .01)
stray[70*side]=stray[90*side-1]=.51
assert.equal(foreground(stray,side,'saliency').full,false,'Stray edge pixels keep the object')

const none=semantic(0,[],true), object=mask(centre)
assert.equal(combine(none,object),object)
assert.equal(combine(none,null),none)

// Same object: keep the name and take the finer outline.
const boat=combine(semantic(4,[[4,[.35,.35,.3,.35]]],true),object)
assert.deepEqual([boat.subject,boat.full,boat.source],[4,false,'saliency'])
assert.ok(boat.labels.every((v,i)=>v===(object.labels[i] ? 4 : 0)))
// The named thing is elsewhere, or only one of several in the outline.
assert.equal(combine(semantic(9,[[9,[0,0,.2,.2]]]),object).subject,21)
assert.equal(combine(semantic(9,[[9,[.3,.3,.4,.25]],[5,[.3,.55,.4,.15]]],true),object).subject,21)
const chair=semantic(9,[[9,centre]])
assert.equal(combine(chair,mask(centre,.75)),chair,'A doubtful mask must not replace a known object')

// People keep the whole composition unless the subject is something else.
const holding=semantic(12,[[12,centre],[15,[.3,.3,.15,.4]]],true)
assert.equal(combine(holding,object),holding)
const beside=semantic(12,[[12,centre],[15,[.75,.2,.2,.6]]],true)
assert.equal(combine(beside,object).full,true,'The owner next to a dog must not disappear')
for(const outline of [object,mask([.3,.3,.65,.4])]) {
  assert.equal(combine(semantic(12,[[12,centre],[8,[.72,.3,.23,.4]]],true),outline).full,true,'A dog and a cat stay together')
}
assert.equal(combine(semantic(9,[[9,centre],[12,[.75,.4,.2,.2]]]),object).full,true,'A dog beside a chair stays')
const posing=semantic(15,[[15,[.5,.5,.12,.12]]],true)
assert.equal(combine(posing,object),posing)
const passerby=semantic(15,[[15,[.8,.6,.12,.3]]],true)
assert.equal(combine(passerby,object).subject,21)

assert.ok(settled(semantic(12,[[12,centre]])),'Animals skip the second model')
assert.ok(!settled(semantic(9,[[9,centre]])),'Objects always get the finer outline')
assert.ok(settled(semantic(15,[[15,centre]],true)))
assert.ok(!settled(none))
// DeepLab's raw 33 x 33 answer. A strength of 9 is certain, 2.5 leaves the
// background ahead of the subject but keeps some probability on it.
function logitsOf(boxes) {
  const out=new Float32Array(33*33*24).fill(-6)
  for(let i=0;i<33*33;i++) {
    out[i*24]=4
    for(const [id,box,strength=9] of boxes) if(inside(box,i%33/32,Math.floor(i/33)/32)) out[i*24+id]=strength
  }
  return out
}
const answer=boxes=>segment(logitsOf(boxes))
const lone=answer([[12,centre]])
assert.deepEqual([lone.subject,lone.full,lone.company],[12,false,false])
assert.equal(answer([[12,centre],[12,[.8,.8,.08,.08]]]).full,false,'A speck is not a second dog')
for(const second of [12,8,17]) {
  const pair=answer([[12,[.05,.2,.4,.6]],[second,[.6,.3,.3,.4]]])
  assert.ok(pair.full && pair.company,'Two animals apart keep the whole photo')
  assert.ok(settled(pair) && !unsure(pair),'A finer look would not separate them')
}
assert.ok(answer([[12,[.1,.2,.4,.6]],[8,[.46,.2,.3,.6]]]).company,'A cat leaning on a dog is company')
assert.equal(answer([[13,[.05,.2,.4,.6]],[13,[.6,.3,.3,.4]]]).full,false,'Horses are cut out together')

// Look again only at what may be one animal that the first look could not name.
const faint=answer([[12,centre,2.5]])
assert.ok(faint.subject===0 && faint.animal>.01 && unsure(faint))
assert.ok(!unsure(lone),'A clear dog needs one look')
assert.ok(!unsure(answer([])),'A landscape needs one look')
assert.ok(!unsure(answer([[13,[.05,.2,.4,.6]],[13,[.6,.3,.3,.4]]])),'The middle would show only a part of two animals')
assert.ok(!unsure(answer([[12,centre,2.5],[15,[.75,.2,.2,.6],2.5]])),'Someone may stand beside the dog')

// The closer look covers the middle 60%. Its answer returns to the same place.
const photo={width:200,height:100,data:new Uint8ClampedArray(200*100*4)}
for(let i=0;i<200*100;i++) photo.data.set([i%200,Math.floor(i/200),0,255],i*4)
const crop=middle(photo)
assert.deepEqual([crop.width,crop.height,...crop.data.slice(0,2),...crop.data.slice(-4,-2)],[120,60,40,20,159,79])
const sheep=answer([[17,[.1,.4,.4,.2],4.5]])
const near=answer([[12,[0,.2,.5,.6]]])
const found=closer(sheep,near)
assert.deepEqual([found.subject,found.full],[12,false])
const at=(u,v)=>found.labels[Math.floor(v*map)*map+Math.floor(u*map)]
assert.deepEqual([at(.3,.5),at(.3,.35),at(.45,.6)],[12,12,12],'Inside the closer look')
assert.deepEqual([at(.6,.5),at(.3,.25),at(.9,.9)],[0,0,0],'Around the animal')
assert.equal(at(.15,.5),12,'The part outside the closer look belongs to the same animal')
assert.equal(found.coverage,found.labels.filter(v=>v===12).length/map**2)
assert.ok(settled(found))
// Anything but one clear pet leaves the first look alone.
assert.ok(closer(faint,answer([[13,centre]]))===faint)
assert.ok(closer(faint,answer([]))===faint)
assert.ok(closer(faint,answer([[12,[0,.2,.5,.6]],[15,[.7,.2,.2,.6]]]))===faint,'Someone in the closer look')
assert.ok(closer(faint,answer([[12,[0,.2,.4,.6]],[12,[.6,.2,.4,.6]]]))===faint)
assert.ok(closer(faint,answer([[12,[.4,.4,.25,.25]]]))===faint)
// A cat too small to settle the first look must not turn into a part of the dog.
const corner=answer([[8,[0,.3,.12,.34]],[12,centre,2.5]])
assert.ok(unsure(corner) && corner.subject===8)
const both=closer(corner,answer([[12,[.3,.2,.5,.6]]]))
assert.ok(both.full && both.labels===corner.labels,'The cat at the edge stays')

// Overlapping class guesses without a confident name can belong to a single
// coat. A second crop follows the foreground instead of the center of the photo.
const uncertain=answer([[12,[.05,.2,.4,.6],3]])
const off=mask([.05,.2,.2,.4])
assert.ok(needsOutlineLook(uncertain,off))
for(const first of [answer([]),{...uncertain,person:.1},{...uncertain,pet:.001},
  {...uncertain,company:true,pair:true},both,answer([[8,centre],[12,[.65,.3,.3,.4]]])]) {
  assert.ok(!needsOutlineLook(first,off))
}
assert.ok(!needsOutlineLook(uncertain,{...off,full:true}))
assert.ok(!needsOutlineLook(uncertain,{...off,subject:12}))
const view=outlineInput(photo,off)
assert.equal(view.rgb.length,map*map*4)
const centerPixel=128*map+128
assert.equal(view.inside[centerPixel],1)
assert.ok(Math.abs((view.rgb[4*centerPixel]+1)*127.5-30)<1)
assert.ok(Math.abs((view.rgb[4*centerPixel+1]+1)*127.5-40)<1)
assert.equal(view.inside[128],0)
assert.ok(Math.abs(view.rgb[128*4])<.16,'Dim the background')
const rect=[.15,.15,.7,.7], outlinePet=nameOutline(off,view.inside,answer([[12,rect]]))
assert.equal(outlinePet.subject,12)
assert.ok(outlinePet.labels.every((v,i)=>v===(off.labels[i]?12:0)))
assert.equal(outlinePet.confidence,off.confidence)
assert.equal(nameOutline(off,view.inside,{...answer([[12,rect]]),certainty:.92}),off)
assert.deepEqual([outlinePet.source,outlinePet.coverage],['saliency',off.coverage])
for(const boxes of [[[13,rect]],[[12,[0,0,.3,.4]]],[[12,centre]],[[12,rect],[15,[.7,.5,.3,.5]]]]) {
  assert.equal(nameOutline(off,view.inside,answer(boxes)),off,'Keep the original outline if the crop disagrees')
}

// Which networks run, and in what order. The answers are drawn by hand.
async function order(first,second,{milliseconds=10,outline=centre}={}) {
  const calls=[]
  let clock=0
  const stub=(text,name)=>{
    assert.equal(text.split(name).length,2,name)
    return text.replace(name,name+' return network(...arguments)\n')
  }
  const network=(model,photo)=>{
    if(typeof photo==='number' || photo===undefined) return {side:model==='outline' ? photo : map}
    calls.push(model.side)
    clock+=milliseconds
    if(model.side===map) return logitsOf(calls.length===1 ? first : second)
    const out=new Float32Array(model.side**2*4).fill(-6)
    for(let i=0;i<model.side**2;i++) if(inside(outline,(i%model.side+.5)/model.side,(Math.floor(i/model.side)+.5)/model.side)) out[i*4]=6
    return out
  }
  const text=stub(stub(source,'function decode(buffer, saliencySide=160) {'),'function cpu(model,rgb) {')
  const {analyze}=new Function('self','performance','network',text+'\nreturn LittleSubject')({navigator:{}},{now:()=>clock},network)()
  const white={width:40,height:40,data:new Uint8ClampedArray(40*40*4).fill(255)}
  const result=await analyze(white,'names','outline')
  return [calls.join(' '),result.subject,result.full,result.source,result.backend].join(', ')
}
async function flow() {
  const faint=[[12,centre,2.5]], clear=[[12,[.2,.2,.6,.6]]]
  assert.equal(await order([[12,centre]],[]),'257, 12, false, semantic, cpu')
  assert.equal(await order(faint,clear),'257 257 160, 12, false, saliency, cpu','The closer look names, the outline model cuts')
  assert.equal(await order(faint,[]),'257 257 160, 21, false, saliency, cpu')
  assert.equal(await order(faint,clear,{milliseconds:2500}),'257 160, 21, false, saliency, cpu','No second look on a slow device')
  assert.equal(await order([[8,[0,.3,.12,.34]],...faint],clear),'257 257, 8, true, semantic, cpu','An outline would erase the cat at the edge')
  assert.equal(await order(faint,clear,{outline:[0,0,0,0]}),'257 257 160, 12, false, semantic, cpu','No outline found')
  assert.equal(await order([[12,[.05,.2,.4,.6]],[12,[.6,.3,.3,.4]]],clear),'257, 12, true, semantic, cpu')
  console.log('Subject decisions passed.')
}
flow().catch(err=>{console.error(err);process.exitCode=1})
