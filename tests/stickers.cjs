// Exercise the actual browser downloads. Verify the archive with a second
// implementation, then decode its PNGs against the four preview canvases.
const assert=require('node:assert/strict')
const {execFileSync,spawnSync}=require('node:child_process')
const fs=require('node:fs')
const path=require('node:path')

// Unpack in Playwright's per-run downloads directory. Use the packaged script
// and its own weights, just as an installed skill would.
function checkSkill(directory,sheet) {
  const root=path.join(__dirname,'..')
  const cwd=fs.mkdtempSync(path.join(directory,'installed-'))
  execFileSync('unzip',['-q',path.join(root,'little-crayon.zip'),'-d',cwd])
  const run=(file,output,...args)=>spawnSync(process.execPath,[
    'little-crayon/scripts/render.cjs',path.join(root,'art/photos/'+file+'.jpg'),output,...args
  ],{cwd,env:{...process.env,NODE_PATH:path.join(root,'node_modules')},encoding:'utf8',timeout:30000})
  const generated=run('dog','all.png','--sheet','--color','60')
  assert.equal(generated.status,0,generated.stderr)
  assert.match(generated.stdout,/animal.*silliness=50.*sheet/)
  const read=()=>fs.readFileSync(path.join(cwd,'all.png'))
  assert.ok(read().equals(sheet),'The packaged CPU renderer and browser worker must save the same PNG')
  assert.match(run('dog','all.png','--sticker').stderr,/already exists/)
  assert.ok(read().equals(sheet))
  for(const [file,args,reason] of [
    ['dog',['--reaction','oops'],/--reaction/],
    ['dog',['--sheet','--reaction','love'],/--sheet/],
    ['dog',['picture','--sticker'],/require auto or imagine/],
    ['dog',['--color','101','--sticker'],/--color/],
    ['lake',['--sticker'],/one clear subject/]
  ]) {
    const failed=run(file,'invalid.png',...args)
    assert.notEqual(failed.status,0)
    assert.match(failed.stderr,reason)
    assert.ok(!fs.existsSync(path.join(cwd,'invalid.png')),'Never save an opaque fallback as a sticker')
  }
}

module.exports=async function checkStickers(page,{bytes,snapshot,name}) {
  const open=page.locator('#sticker-open')
  const target=page.locator('#sticker-target')
  const done=()=>page.waitForSelector('#stickers[open] #sticker-zip:enabled',{timeout:22000})
  const save=async(selector,filename)=>{
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator(selector).click()])
    assert.equal(download.suggestedFilename(),'little-crayon-'+filename)
    return download
  }
  await page.evaluate(()=>{
    const post=Worker.prototype.postMessage
    window.stickerRuns=0
    Worker.prototype.postMessage=function(data,...args) {
      if(data.stickers) window.stickerRuns++
      return post.call(this,data,...args)
    }
    // Cancel before the first frame. A stale worker must not populate the set.
    document.querySelector('#sticker-open').click()
    document.querySelector('#stickers').close()
  })
  await open.click()
  assert.equal(await target.inputValue(),'dog')
  await page.waitForFunction(()=>window.stickerRuns===1)
  await target.selectOption('bird')
  await page.waitForFunction(()=>window.stickerRuns===2)
  await target.selectOption('dog')
  await done()
  const runs=await page.evaluate(()=>window.stickerRuns)
  assert.equal(runs,3)
  const reactions=['wave','love','sleepy','wow']
  assert.deepEqual(await page.locator('#sticker-sheet button:enabled').evaluateAll(list=>list.map(el=>el.dataset.reaction)),reactions)
  await snapshot(page,name+'-stickers')
  const single=await bytes(await save('[data-reaction=love]','love.png'))
  const sheet=await bytes(await save('#sticker-grid','stickers.png'))
  const file=await (await save('#sticker-zip','stickers.zip')).path()
  execFileSync('unzip',['-t',file])
  if(name==='chromium' && await page.locator('#drawing').getAttribute('data-backend')==='cpu') {
    checkSkill(path.dirname(file),sheet)
  }
  const names=execFileSync('unzip',['-Z1',file],{encoding:'utf8'}).trim().split('\n')
  assert.deepEqual(names,reactions.map(r=>r+'.png'))
  const frames=names.map(n=>execFileSync('unzip',['-p',file,n],{maxBuffer:4*1024*1024}))
  assert.ok(frames[1].equals(single),'Individual and zipped Love PNGs differ')
  assert.equal(new Set(frames.map(f=>f.toString('base64'))).size,4)
  for(const [i,png] of [...frames,sheet].entries()) {
    const size=i===4?1600:800
    assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a')
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[size,size])
    const stats=await page.evaluate(async({uri,size,index})=>{
      const img=new Image()
      img.src=uri
      await img.decode()
      const page=document.createElement('canvas')
      page.width=page.height=size
      const ctx=page.getContext('2d',{willReadFrequently:true})
      ctx.drawImage(img,0,0)
      const canvases=document.querySelectorAll('#sticker-sheet canvas')
      let mismatch=0,solid=0,blank=0,edge=0
      for(let k=0;k<(index===4?4:1);k++) {
        const canvas=canvases[index===4?k:index]
        const pixels=ctx.getImageData(k%2*800,Math.floor(k/2)*800,800,800).data
        const expected=canvas.getContext('2d').getImageData(0,0,800,800).data
        for(let i=0;i<pixels.length;i+=4) {
          const alpha=pixels[i+3]
          if(alpha===255) solid++
          if(!alpha) blank++
          if(alpha && (i<3200 || i>=pixels.length-3200 || i%3200===0 || i%3200===3196)) edge++
          if(Math.abs(alpha-expected[i+3])>1 || alpha===255 && (
            Math.abs(pixels[i]-expected[i])>1 || Math.abs(pixels[i+1]-expected[i+1])>1 ||
            Math.abs(pixels[i+2]-expected[i+2])>1)) mismatch++
        }
      }
      return {mismatch,solid,blank,edge}
    },{uri:'data:image/png;base64,'+png.toString('base64'),size,index:i})
    assert.equal(stats.mismatch,0,'Download must match the previews')
    assert.equal(stats.edge,0,'A sticker touches the canvas edge')
    assert.ok(stats.solid>size*size*.1 && stats.blank>size*size*.2,'Expected opaque ink on a clear background')
  }
  await page.keyboard.press('Escape')
  await page.locator('#language').click()
  await page.setViewportSize({width:320,height:640})
  await open.click()
  await done()
  assert.equal(await page.evaluate(()=>window.stickerRuns),runs,'Reopening the same set should be instant')
  assert.equal(await page.locator('#sticker-title').textContent(),'Stickers')
  assert.equal(await page.locator('[data-reaction=love]').getAttribute('aria-label'),'Save Love sticker')
  for(const [width,height] of [[320,640],[390,844],[812,375]]) {
    await page.setViewportSize({width,height})
    assert.ok(await page.locator('#stickers').evaluate(e=>e.scrollWidth<=e.clientWidth && e.scrollHeight<=e.clientHeight),
      'Sticker controls overflow at '+width)
  }
  await page.locator('#stickers .close').click()
  await page.setViewportSize({width:1280,height:800})
  await page.locator('#language').click()
}
