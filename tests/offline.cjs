// Run with Node and an existing Playwright/browser installation.
// An optional OUTPUT_DIR saves screenshots during a test run.
const {chromium, firefox, webkit} = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const {execFileSync} = require('node:child_process')
const checkStickers = require('./stickers.cjs')
const root = path.join(__dirname,'..')
const open = pathToFileURL(path.join(root,'index.html')).href
const file = name => path.join(root,'art','photos',name+'.jpg')
const scratch = process.env.OUTPUT_DIR
const engines = {chromium, firefox, webkit}
const ready = p => p.waitForFunction(() => Math.max(document.getElementById('drawing').width,document.getElementById('drawing').height) === 1600 &&
  !document.getElementById('zoom').disabled && !document.getElementById('output').classList.contains('busy'),
  null, {timeout:27000})
async function snapshot(page,name) {
  if(scratch) await page.screenshot({path:path.join(scratch,name+'.png')})
}
async function fingerprint(page,source='drawing') {
  return page.evaluate(id=>{
    const canvas=document.createElement('canvas')
    canvas.width=100;canvas.height=100
    canvas.getContext('2d').drawImage(document.getElementById(id),0,0,100,100)
    return canvas.toDataURL()
  },source)
}
async function dragAcross(page,selector,from,to) {
  const {x,y,width,height}=await page.locator(selector).boundingBox()
  await page.mouse.move(x+from*width,y+height/2)
  await page.mouse.down()
  await page.mouse.move(x+to*width,y+height/2,{steps:12})
  await page.mouse.up()
}
async function originalComparison(page,opener='#compare-open') {
  await page.locator(opener).click()
  assert.equal(await page.locator('#against-photo').getAttribute('aria-pressed'),'true')
  assert.ok(await page.locator('#split').isEnabled(),'Comparing the original must not wait for cached levels')
  assert.ok(await page.locator('#apply-left').isHidden(),'The input photo must never be applied as a drawing')
  const level=await page.locator('#drawing').getAttribute('data-silliness')
  assert.equal(await page.locator('#against-level').isVisible(),level!=='')
  assert.equal(await page.locator('#compare-right').isVisible(),level!=='')
  if (level!=='') assert.equal(await page.locator('#compare-right').inputValue(),level)
  assert.ok(await fingerprint(page,'right-picture')===await fingerprint(page),'The right side must start at the finished drawing')
  const matchesPhoto=await page.evaluate(()=>{
    const left=document.getElementById('left-picture'), right=document.getElementById('right-picture')
    const {width,height}=left
    if (width!==right.width || height!==right.height) return false
    const ref=document.createElement('canvas')
    ref.width=width;ref.height=height
    const ctx=ref.getContext('2d',{willReadFrequently:true})
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(document.getElementById('original'),0,0,width,height)
    const source=ctx.getImageData(0,0,width,height).data
    const out=left.getContext('2d').getImageData(0,0,width,height).data
    return source.every((value,i)=>Math.abs(value-out[i])<=1)
  })
  assert.ok(matchesPhoto,'Left side must match the photo input, including transparency')
}
async function compareLevels(page) {
  await page.locator('#against-level').click()
  await page.waitForSelector('#compare[open] #split:enabled',{timeout:22000})
  const pictures=await Promise.all(['left-picture','right-picture'].map(id=>fingerprint(page,id)))
  assert.ok(pictures[0]!==pictures[1],'Comparison needs two different drawings')
  return pictures
}
// Neutral swatches cannot acquire both warm and cool strokes from saturation
// alone. Leave a transparent margin to catch an accidental full-page tint.
async function checkPigments(page) {
  const stats=await page.evaluate(()=>{
    const canvas=document.createElement('canvas')
    canvas.width=480;canvas.height=360
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    for(let i=0;i<6;i++) {
      const gray=40+35*i
      ctx.fillStyle='rgb('+gray+','+gray+','+gray+')'
      ctx.fillRect(80*i,80,80,280)
    }
    const source=ctx.getImageData(0,0,480,360), renderer=LittleCrayon()
    let paper,last
    return [0,1,60,61,100].map(colorfulness=>{
      renderer.paint(canvas,source,{mode:'picture',colorfulness,decorate:false})
      const margin=ctx.getImageData(0,0,480,40).data
      paper ??= margin
      const data=ctx.getImageData(0,100,480,240).data
      let warm=0,cool=0,spread=0,delta=0
      for(let i=0;i<data.length;i+=4) {
        const shift=data[i]-data[i+2]
        if(shift>18) warm++
        if(shift< -18) cool++
        spread+=Math.abs(shift)
        if(last) delta+=Math.abs(data[i]-last[i])+Math.abs(data[i+1]-last[i+1])+Math.abs(data[i+2]-last[i+2])
      }
      last=data
      return {paper:margin.every((v,i)=>v===paper[i]),warm,cool,spread,delta}
    })
  })
  const [base,low,medium,next,high]=stats
  assert.ok(stats.every(row=>row.paper),'The transparent margin should stay paper-colored')
  assert.ok(medium.warm>1000 && medium.cool>1000,'Gray swatches should gain both warm and cool strokes')
  assert.ok(base.spread<medium.spread && medium.spread<high.spread)
  assert.ok(low.delta<medium.delta*.15 && next.delta<medium.delta*.15,'Single color steps should not reshuffle strokes')
}
async function bytes(download) {
  const data=[]
  for await(const chunk of await download.createReadStream()) data.push(chunk)
  return Buffer.concat(data)
}
async function test(browserType) {
  const name = browserType.name()
  const browser=await browserType.launch()
  const errors=[],requests=[]
  try {
    // WebKit's offline flag blocks even file: and blob: URLs. Intercept all
    // HTTP(S) instead, and still fail if a network request is attempted.
    const page=await browser.newPage({offline:name!=='webkit',acceptDownloads:true,viewport:{width:1280,height:800},reducedMotion:'reduce'})
    await page.route(/^https?:/,route=>route.abort())
    page.setDefaultTimeout(12000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',r=>{if(!r.url().startsWith('blob:') && r.url()!==open && !r.url().startsWith('data:')) requests.push(r.url())})
    await page.goto(open,{waitUntil:'load'})
    await ready(page)
    if (name!=='webkit') assert.equal(await page.evaluate(()=>navigator.onLine),false)
    const selected=()=>page.locator('input[name=mode]:checked').getAttribute('value')
    const sample=async id=>{
      await page.locator('[data-sample='+id+']').click()
      await page.waitForSelector('[data-sample='+id+'][aria-pressed=true]')
      await ready(page)
    }
    assert.equal(await selected(),'imagine')
    const generator=()=>page.locator('#drawing').getAttribute('data-generator')
    assert.equal(await generator(),'animal')
    const recognition=()=>page.locator('#drawing').evaluate(el=>[el.dataset.subject,el.dataset.backend])
    const [subject,backend]=await recognition()
    assert.equal(subject,'강아지')
    assert.ok(['cpu','webgpu'].includes(backend))
    const dog=await fingerprint(page)
    await snapshot(page,name+'-home')
    await checkStickers(page,{bytes,snapshot,name})
    assert.ok(await fingerprint(page)===dog,'Sticker choices must not change the drawing')
    async function checkLevel(value,control='silliness') {
      await ready(page)
      assert.equal(await page.locator('#drawing').getAttribute('data-'+control),String(value))
      for(const selector of ['#'+control,'#'+control+'-options']) {
        assert.equal(await page.locator(selector).inputValue(),String(value))
        assert.equal(await page.locator(selector).getAttribute('aria-valuetext'),value+'%')
        assert.equal(await page.locator('output[for='+selector.slice(1)+']').textContent(),value+'%')
      }
    }
    const checkColor=value=>checkLevel(value,'colorfulness')
    await checkLevel(50)
    await checkColor(60)
    const newWorkers=[]
    const count=worker=>newWorkers.push(worker)
    page.on('worker',count)
    await originalComparison(page)
    const split=page.locator('#split')
    assert.equal(await split.inputValue(),'50')
    await snapshot(page,name+'-original')
    const source=await fingerprint(page,'left-picture')
    await dragAcross(page,'#split',.5,.8)
    assert.ok(Math.abs(Number(await split.inputValue())-80)<2)
    await split.press('Home')
    assert.equal(await page.locator('#comparison').evaluate(el=>el.style.getPropertyValue('--split')),'0%')
    await split.press('End')
    assert.equal(await page.locator('#comparison').evaluate(el=>el.style.getPropertyValue('--split')),'100%')
    assert.match(await split.getAttribute('aria-valuetext'),/원본 사진 영역 100%/)
    await split.fill('38')
    await page.locator('#compare-right').selectOption('0')
    await page.waitForSelector('#split:enabled',{timeout:22000})
    assert.equal(await split.inputValue(),'38')
    assert.ok(await fingerprint(page,'left-picture')===source)
    const neatPreview=await fingerprint(page,'right-picture')
    assert.ok(neatPreview!==dog && neatPreview!==source)
    const [low,high]=await compareLevels(page)
    assert.ok(low===neatPreview,'0% must be a crayon drawing even when switching comparisons')
    assert.equal(await page.locator('#compare-left').inputValue(),'0')
    assert.equal(await page.locator('#compare-right').inputValue(),'100')
    await snapshot(page,name+'-compare')
    await page.locator('#compare-left').selectOption('25')
    await page.locator('#compare-right').selectOption('75')
    await page.waitForSelector('#split:enabled',{timeout:22000})
    assert.equal(new Set([low,high,await fingerprint(page,'left-picture'),await fingerprint(page,'right-picture')]).size,4)
    assert.equal(await split.inputValue(),'50')
    await page.locator('#against-photo').click()
    assert.ok(await fingerprint(page,'left-picture')===source)
    assert.ok(await fingerprint(page,'right-picture')===dog)
    assert.equal(newWorkers.length,0,'Revealing or selecting cached images must not start another inference worker')
    page.off('worker',count)
    await page.keyboard.press('Escape')
    assert.ok(await page.locator('#compare').isHidden())
    assert.ok(await fingerprint(page)===dog,'Closing without applying should keep the original drawing')
    await checkLevel(50)
    // The cached drawing is shown synchronously, but must not be saved.
    const draft=await page.evaluate(()=>{
      const slider=document.getElementById('silliness')
      slider.value='100'
      slider.dispatchEvent(new Event('input'))
      return [document.getElementById('output').classList.contains('draft'),
        document.getElementById('save').disabled,document.getElementById('compare-open').disabled]
    })
    assert.deepEqual(draft,[true,true,true])
    await dragAcross(page,'#scrub',.5,.05)
    await checkLevel(50)
    await dragAcross(page,'#zoom',.5,.95)
    await checkLevel(100)
    assert.ok(await page.locator('#options').isHidden(),'Sliding the picture should not open settings')
    await page.locator('#silliness').fill('50')
    await checkLevel(50)
    assert.ok(await fingerprint(page)===dog)
    await page.locator('[data-color="0"]').click()
    await checkColor(0)
    const plain=await fingerprint(page)
    await page.locator('[data-color="100"]').click()
    await checkColor(100)
    assert.equal(new Set([plain,dog,await fingerprint(page)]).size,3)
    await originalComparison(page)
    const [colorLow,colorHigh]=await compareLevels(page)
    assert.ok(colorLow!==low && colorHigh!==high,'A color change must invalidate both comparisons')
    await page.locator('#compare [data-close]').click()
    await page.locator('#colorfulness').fill('60')
    await checkColor(60)
    await checkLevel(50)
    assert.equal(await fingerprint(page),dog,'Switching colors must preserve the seed')
    await page.locator('[data-level="0"]').click()
    await checkLevel(0)
    const neat=await fingerprint(page)
    await originalComparison(page)
    await compareLevels(page)
    await page.locator('#apply-right').click()
    await checkLevel(100)
    const wonky=await fingerprint(page)
    assert.equal(new Set([dog,neat,wonky]).size,3)
    await page.locator('[data-level="0"]').click()
    await checkLevel(0)
    await page.locator('[data-level="100"]').click()
    await checkLevel(100)
    assert.ok(await fingerprint(page)===wonky,'Applying an image must render the same full-size result as its level')
    await page.locator('#silliness').fill('50')
    await checkLevel(50)
    assert.equal(await fingerprint(page),dog,'Returning to a level must retain the pose and seed')
    await page.locator('#sample-reroll').click()
    await ready(page)
    assert.notEqual(await fingerprint(page),dog,'New animal drawing for the next seed')
    await originalComparison(page)
    const [againLow,againHigh]=await compareLevels(page)
    assert.ok(againLow!==low && againHigh!==high,'A new seed needs fresh previews')
    await page.keyboard.press('Escape')
    await sample('bird')
    assert.equal(await selected(),'imagine')
    assert.equal(await generator(),'animal')
    assert.deepEqual(await recognition(),['새',backend])
    const bird=await fingerprint(page)
    await page.locator('#zoom').click()
    await page.locator('label:has(input[value=picture])').click()
    await ready(page)
    assert.ok(await page.locator('#style-options').isHidden())
    await originalComparison(page,'#options [data-compare]')
    await page.locator('#apply-right').click()
    assert.equal(await selected(),'picture')
    const picture=await fingerprint(page)
    assert.notEqual(picture,bird)
    await page.locator('#colorfulness-options').fill('0')
    await checkColor(0)
    assert.notEqual(await fingerprint(page),picture)
    await page.locator('#focus-mode').click()
    await ready(page)
    assert.equal(await selected(),'focus')
    await checkColor(0)
    assert.notEqual(await fingerprint(page),bird)
    await page.locator('#colorfulness-options').fill('60')
    await checkColor(60)
    await page.locator('#imagine-mode').click()
    await ready(page)
    assert.ok(await page.locator('#style-options').isVisible())
    assert.equal((await fingerprint(page))===bird,true)
    assert.equal(await page.locator('#drawing').getAttribute('data-drawn-subject'),'새')
    await page.locator('#subject').selectOption('cat')
    await ready(page)
    assert.equal(await page.locator('#drawing').getAttribute('data-drawn-subject'),'고양이')
    assert.notEqual(await fingerprint(page),bird)
    await page.locator('#subject').selectOption('scene')
    await ready(page)
    assert.equal(await generator(),'contour')
    await page.locator('#options [data-close]').click()
    const mask=()=>page.locator('#drawing').getAttribute('data-mask')
    const drawn=()=>page.locator('#drawing').getAttribute('data-drawn-subject')
    for(const [id,kind,label] of [
      ['cat','animal','고양이'],['house','contour','주인공'],['portrait','contour','사람'],
      ['lake','contour',''],['camera','contour','주인공'],['cake','contour','주인공']
    ]) {
      await sample(id)
      assert.equal(await selected(),'imagine',id)
      assert.equal(await page.locator('#subject').inputValue(),'auto')
      assert.equal(await generator(),kind)
      assert.deepEqual(await recognition(),[label,backend])
      assert.equal(await page.locator('#focus-mode').evaluate(el=>el.hidden),!label)
      assert.equal(await mask(),label==='주인공'?'saliency':'semantic')
      assert.equal(await drawn(),id==='portrait'?'':label)
      assert.equal(await page.locator('#sticker-open').isVisible(),!['portrait','lake'].includes(id))
      assert.equal(await page.locator('#subject option[value=smile]').evaluate(el=>el.disabled),!label)
      assert.equal(await fingerprint(page)===dog,false)
    }
    const cake=await fingerprint(page)
    await page.locator('#sticker-open').click()
    await page.waitForSelector('#sticker-grid:enabled',{timeout:22000})
    assert.equal(await page.locator('#sticker-target').inputValue(),'object')
    assert.equal(await page.evaluate(()=>window.stickerRuns),4,'Changing photo must clear old stickers')
    await page.locator('#stickers [data-close]').click()
    await page.locator('#zoom').click()
    await page.locator('#silliness-options').fill('95')
    await checkLevel(95)
    const sillyCake=await fingerprint(page)
    await originalComparison(page,'#options [data-compare]')
    await compareLevels(page)
    await page.locator('#compare-right').selectOption('95')
    assert.ok(await fingerprint(page,'right-picture')===sillyCake,'The exact current strength should also be selectable')
    await page.locator('#compare [data-close]').click()
    assert.ok(await page.locator('#options').isVisible())
    await page.locator('#colorfulness-options').fill('93')
    await checkColor(93)
    await checkLevel(95)
    assert.notEqual(await fingerprint(page),sillyCake)
    await page.locator('#colorfulness-options').fill('60')
    await checkColor(60)
    assert.equal(await page.locator('#detail').inputValue(),'45')
    assert.equal(await fingerprint(page),sillyCake)
    assert.notEqual(await fingerprint(page),cake)
    await page.locator('#silliness-options').fill('50')
    await checkLevel(50)
    assert.equal(await fingerprint(page),cake)
    await page.locator('#subject').selectOption('smile')
    await ready(page)
    assert.equal(await generator(),'contour')
    assert.equal(await drawn(),'주인공')
    assert.notEqual(await fingerprint(page),cake,'Facial marks should change the picture')
    await page.locator('#subject').selectOption('scene')
    await ready(page)
    assert.equal(await drawn(),'')
    assert.notEqual(await fingerprint(page),cake,'Full composition should include the background')
    await page.locator('#subject').selectOption('object')
    await ready(page)
    assert.equal(await fingerprint(page),cake,'Returning to the foreground must preserve the seed')
    await page.locator('#options [data-close]').click()
    await page.locator('#file').setInputFiles(file('dog'))
    await page.waitForSelector('#save:visible')
    await ready(page)
    assert.equal(await selected(),'imagine')
    assert.equal(await fingerprint(page)===dog,true,'Sample must pass through the same renderer as a user file')
    await page.locator('#reroll').click()
    await ready(page)
    assert.equal(await fingerprint(page)===dog,false,'Redraw should change strokes')
    await page.locator('#zoom').click()
    for(const id of ['dog','cat']) {
      await page.locator('label:has(input[value='+id+'])').click()
      await ready(page)
      assert.equal(await selected(),id)
      assert.equal(await generator(),'')
    }
    await page.locator('label:has(input[value=picture])').click()
    await ready(page)
    assert.equal(await selected(),'picture')
    assert.ok(await page.locator('#sticker-open').isHidden())
    const coarse = await fingerprint(page)
    await page.locator('#detail').fill('78')
    await ready(page)
    assert.equal(await fingerprint(page)===coarse,false)
    await page.locator('#decorate').uncheck()
    await ready(page)
    await snapshot(page,name+'-options')
    await page.keyboard.press('Escape')
    await page.waitForSelector('#options',{state:'hidden'})
    const [pngDownload]=await Promise.all([page.waitForEvent('download'),page.locator('#save').click()])
    const png=await bytes(pngDownload)
    assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a')
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1600,1200])
    await page.setViewportSize({width:390,height:844})
    await page.evaluate(()=>scrollTo(0,0))
    await snapshot(page,name+'-photo')
    await page.locator('#file').setInputFiles({name:'bad.txt',mimeType:'text/plain',buffer:Buffer.from('x')})
    await page.locator('#error:visible').waitFor()
    await page.locator('#file').setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('x')})
    await page.waitForFunction(()=>document.querySelector('#error').innerText.includes('열지'))
    // A tall, partly transparent PNG. Trigger the same drop and paste events as a user.
    await page.evaluate(async()=>{
      const c=document.createElement('canvas');c.width=100;c.height=200
      const ctx=c.getContext('2d');ctx.fillStyle='#34a43b';ctx.fillRect(16,90,65,90)
      ctx.fillStyle='#fb5642';ctx.beginPath();ctx.arc(50,70,32,0,2*Math.PI);ctx.fill()
      const blob=await new Promise(done=>c.toBlob(done,'image/png'))
      const data=new DataTransfer();data.items.add(new File([blob],'flower.png',{type:'image/png'}))
      const event=new Event('drop',{bubbles:true,cancelable:true})
      Object.defineProperty(event,'dataTransfer',{value:data})
      document.dispatchEvent(event)
    })
    // Wait for the new input before waiting for inference. Canvas dimensions
    // are committed only when the worker has finished on that photo.
    await page.waitForFunction(()=>document.querySelector('#original').naturalHeight===200)
    await ready(page)
    assert.equal(await page.locator('#drawing').getAttribute('width'),'800')
    assert.equal(await page.locator('#drawing').getAttribute('height'),'1600')
    assert.equal(await page.locator('#error').isVisible(),false)
    assert.equal(await mask(),'alpha')
    assert.equal(await drawn(),'주인공')
    await originalComparison(page)
    assert.equal(await page.locator('#left-picture').evaluate(el=>el.height/el.width),2)
    assert.equal(await page.locator('#left-picture').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 253, 245)')
    await snapshot(page,name+'-phone-original')
    await compareLevels(page)
    await snapshot(page,name+'-phone-compare')
    await page.setViewportSize({width:844,height:390})
    assert.ok(await page.locator('#compare').evaluate(el=>
      el.scrollHeight<=el.clientHeight+1 && el.scrollWidth<=el.clientWidth+1))
    await page.setViewportSize({width:390,height:844})
    await page.locator('#apply-left').click()
    await checkLevel(0)
    await checkColor(60)
    await page.locator('#silliness').fill('50')
    await checkLevel(50)
    await page.evaluate(async()=>{
      const image=document.querySelector('[data-sample=house] img')
      const c=document.createElement('canvas');c.width=136;c.height=136
      c.getContext('2d').drawImage(image,0,0,136,136)
      const blob=await new Promise(done=>c.toBlob(done,'image/webp'))
      const event=new Event('paste',{bubbles:true,cancelable:true})
      Object.defineProperty(event,'clipboardData',{value:{files:[new File([blob],'house.'+blob.type.split('/')[1],{type:blob.type})]}})
      document.dispatchEvent(event)
    })
    await page.waitForFunction(()=>document.querySelector('#original').naturalWidth===136)
    await ready(page)
    assert.equal(await page.locator('#drawing').getAttribute('width'),'1600')
    assert.equal(await page.locator('#drawing').getAttribute('height'),'1600')
    assert.equal(await generator(),'contour')
    await page.locator('[data-open=options]').click()
    await snapshot(page,name+'-phone-options')
    await page.locator('#options [data-close]').click()
    await sample('house')
    await page.locator('[data-own]').click()
    await page.locator('[data-own][aria-pressed=true]').waitFor()
    await ready(page)
    const currentDrawing = () => page.evaluate(() => ({
      photo: document.querySelector('#original').src,
      pixels: document.querySelector('#drawing').toDataURL(),
      silliness: document.querySelector('#silliness').value,
      colorfulness: document.querySelector('#colorfulness').value,
    }))
    const beforeLanguageChange = await currentDrawing()
    await page.getByRole('link',{name:'English'}).click()
    assert.equal(await page.locator('html').getAttribute('lang'),'en')
    assert.deepEqual(await currentDrawing(),beforeLanguageChange)
    await page.getByRole('link',{name:'한국어'}).click()
    assert.equal(await page.locator('html').getAttribute('lang'),'ko')
    assert.deepEqual(await currentDrawing(),beforeLanguageChange)
    await page.locator('[data-open=help]').click()
    assert.equal(await page.locator('#help').isVisible(),true)
    await page.locator('#help .solid').click()
    await page.locator('nav a[href="#skill"]').click()
    await page.locator('[data-open=install]').click()
    await page.locator('#install .solid').click()
    const [zip]=await Promise.all([page.waitForEvent('download'),page.locator('a[download]').click()])
    assert.equal((await bytes(zip)).equals(fs.readFileSync(path.join(root,'little-crayon.zip'))),true,'Embedded skill must match the package')
    // Switching languages relabels the page without losing the drawing.
    const beforeSwitch=await fingerprint(page), level=await page.locator('#silliness').inputValue()
    await page.locator('#language').click()
    assert.equal(await page.locator('html').getAttribute('lang'),'en')
    assert.equal(await page.locator('#title .sr-only').innerText(),'First, make it silly.')
    assert.equal(await page.locator('#save span').innerText(),'Save drawing')
    for(const width of [320,390,768,1440]) {
      await page.setViewportSize({width,height:850})
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'English overflow '+width)
    }
    await page.locator('#language').click()
    assert.equal(await page.locator('html').getAttribute('lang'),'ko')
    assert.equal(await page.locator('#silliness').inputValue(),level)
    assert.ok(await fingerprint(page)===beforeSwitch,'Switching languages must keep the drawing')
    for(const width of [320,390,490,620,691,768,921,1024,1440]) {
      await page.setViewportSize({width,height:850})
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'overflow '+width)
    }
    assert.deepEqual(requests,[])
    assert.deepEqual(errors,[])
    if (name==='chromium') {
      await checkPigments(page)
      await page.locator('#silliness').fill('86')
      await checkLevel(86)
      await page.locator('#colorfulness').fill('27')
      await checkColor(27)
      await sample('cake')
      await checkLevel(86)
      await checkColor(27)
      await page.locator('#zoom').click()
      await page.locator('#subject').selectOption('dog')
      await ready(page)
      assert.equal(await generator(),'animal')
      assert.equal(await page.locator('#drawing').getAttribute('data-drawn-subject'),'강아지')
      await page.locator('#options [data-close]').click()
      // A broken generator must not strand the user or mislabel the output.
      await page.evaluate(()=>{
        const worker=Worker.prototype.postMessage
        Worker.prototype.postMessage=function(data,...rest) {
          if(data.sketch) data.sketch=new ArrayBuffer(16)
          return worker.call(this,data,...rest)
        }
      })
      await sample('cat')
      assert.equal(await selected(),'cat')
      assert.equal(await generator(),'')
      assert.ok(await page.locator('#sticker-open').isHidden())
      assert.ok(await page.locator('#style-control').isHidden())
      await originalComparison(page)
      await page.locator('#compare [data-close]').click()
      assert.equal(await page.locator('#drawing').getAttribute('data-silliness'),'')
      await sample('cake')
      assert.equal(await selected(),'focus')
      await page.evaluate(()=>{
        const worker=Worker.prototype.postMessage
        Worker.prototype.postMessage=function(data,...rest) {
          if(data.saliency) data.saliency=new ArrayBuffer(16)
          return worker.call(this,data,...rest)
        }
      })
      await sample('camera')
      assert.equal(await selected(),'picture')
      assert.equal(await drawn(),'')
      await page.addInitScript(()=>{window.Worker=undefined;window.OffscreenCanvas=undefined})
      await page.goto(open)
      await ready(page)
      assert.equal(await selected(),'dog')
      assert.equal(await page.locator('#imagine-mode').evaluate(el=>el.hidden),true)
      await originalComparison(page)
      await page.locator('#apply-right').click()
      assert.equal((await recognition())[1],'canvas')
      const fallbackDog=await fingerprint(page)
      await page.locator('#colorfulness').fill('100')
      await checkColor(100)
      assert.notEqual(await fingerprint(page),fallbackDog)
      await sample('house')
      await checkColor(100)
      assert.equal(await selected(),'picture')
    }
    assert.deepEqual(errors,[])
    assert.deepEqual(requests,[])
    console.log(name+' ('+backend+') passed. Offline inference, swipes, comparison, colors, isolation, sample parity, image input, stickers, controls, PNG, ZIP, responsive widths.')
  } catch (err) {
    console.log(name,errors,requests)
    throw err
  } finally {await browser.close()}
}
;(async()=>{
  execFileSync('unzip',['-t',path.join(root,'little-crayon.zip')])
  const tests=process.argv.slice(2).length?process.argv.slice(2):Object.keys(engines)
  const results=await Promise.allSettled(tests.map(name=>test(engines[name])))
  for (const result of results) if(result.status==='rejected') {
    console.error(result.reason);process.exitCode=1
  }
})()
