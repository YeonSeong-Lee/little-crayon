// Check the decisions made after both recognition models have run. Masks are
// drawn by hand, so this needs neither the weights nor a browser.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const source=fs.readFileSync(path.join(__dirname,'../.agents/skills/little-crayon/assets/subject.js'),'utf8')
const {foreground,settled,combine}=new Function(source+'\nreturn LittleSubject')()()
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
console.log('Subject decisions passed.')
