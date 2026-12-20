// Exercise a prepared static Space in a cross-origin iframe without starting a server.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {chromium} = require('playwright')

async function test(directory) {
  const bundle=path.resolve(directory)
  const read=file=>fs.readFileSync(path.join(bundle,file),'utf8')
  const card=read('model/README.md'), metadata=read('space/README.md')
  const repo=metadata.match(/models:\s*- ([\w-]+\/[\w-]+)/)?.[1]
  assert.ok(repo && metadata.includes('sdk: static') && metadata.includes('app_file: index.html'))
  assert.ok(card.includes('https://huggingface.co/spaces/'+repo+')'))
  assert.ok(metadata.includes('https://huggingface.co/'+repo+')'))
  const demo='https://demo.test/', container='https://hub.test/'
  const browser=await chromium.launch()
  try {
    const page=await browser.newPage({offline:true,hasTouch:true,acceptDownloads:true,viewport:{width:390,height:844},reducedMotion:'reduce'})
    const errors=[], requests=[]
    page.on('pageerror',err=>errors.push(err.message))
    const embed='<style>body{margin:0} iframe{width:100%;height:100%;border:0}</style>'+
      '<iframe src="'+demo+'" sandbox="allow-scripts allow-same-origin allow-downloads allow-popups"></iframe>'
    await page.route(/^https?:/,route=>{
      const url=route.request().url()
      if(url===container) return route.fulfill({contentType:'text/html',body:embed})
      if(url===demo) return route.fulfill({contentType:'text/html',path:path.join(bundle,'space/index.html')})
      requests.push(url)
      return route.abort()
    })
    await page.goto(container)
    const frame=page.frameLocator('iframe')
    const ready=()=>frame.locator('#zoom:enabled').waitFor({timeout:30000})
    const drawing=frame.locator('#drawing')
    await ready()
    assert.equal(await drawing.getAttribute('data-generator'),'animal')
    const link=frame.locator('footer a')
    assert.equal(await link.getAttribute('href'),'https://huggingface.co/'+repo)
    assert.equal(await link.getAttribute('target'),'_blank')
    for(const width of [320,390,768,1280]) {
      await page.setViewportSize({width,height:844})
      assert.ok(await frame.locator('html').evaluate(el=>el.scrollWidth<=el.clientWidth),'width '+width)
    }
    await frame.locator('#file').setInputFiles(path.join(__dirname,'../art/photos/cake.jpg'))
    await frame.locator('#save:visible').waitFor()
    await ready()
    assert.equal(await drawing.getAttribute('data-generator'),'contour')
    await frame.locator('#silliness').fill('70')
    await frame.locator('#colorfulness').fill('75')
    await ready()
    assert.equal(await drawing.getAttribute('data-silliness'),'70')
    assert.equal(await drawing.getAttribute('data-colorfulness'),'75')
    await page.setViewportSize({width:390,height:844})
    await frame.locator('#compare-open').tap()
    const split=frame.locator('#split:enabled')
    await split.waitFor({timeout:22000})
    assert.equal(await frame.locator('#against-photo').getAttribute('aria-pressed'),'true')
    assert.equal(await frame.locator('#compare-right').inputValue(),'70')
    assert.ok(await frame.locator('#apply-left').isHidden())
    const {width,height}=await split.boundingBox()
    await split.tap({position:{x:Math.round(width*.2),y:Math.round(height*.5)}})
    assert.ok(Math.abs(Number(await split.inputValue())-20)<2)
    await frame.locator('#compare-right').selectOption('75')
    await split.waitFor({timeout:22000})
    assert.ok(Math.abs(Number(await split.inputValue())-20)<2)
    await frame.locator('#apply-right').tap()
    await ready()
    assert.equal(await drawing.getAttribute('data-silliness'),'75')
    assert.equal(await drawing.getAttribute('data-colorfulness'),'75')
    async function download(selector) {
      const [file]=await Promise.all([page.waitForEvent('download'),frame.locator(selector).click()])
      return fs.readFileSync(await file.path())
    }
    const png=await download('#save')
    assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a')
    assert.equal(Math.max(png.readUInt32BE(16),png.readUInt32BE(20)),1600)
    const zip=await download('a[download]')
    assert.ok(zip.equals(fs.readFileSync(path.join(__dirname,'../little-crayon.zip'))))
    assert.deepEqual(requests,[])
    assert.deepEqual(errors,[])
    console.log('Space bundle passed. Reciprocal links, embedded offline rendering, file input, touch comparison, controls, PNG, ZIP, viewport widths.')
  } finally {await browser.close()}
}
test(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1})
