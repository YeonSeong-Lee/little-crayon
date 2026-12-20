// Optional command-line front end for agents with an existing local Playwright runtime.
const fs = require('node:fs')
const path = require('node:path')

async function run() {
  const args = process.argv.slice(2)
  const colorIndex = args.indexOf('--color')
  const colorfulness = colorIndex < 0 ? '60' : args[colorIndex+1]
  if (colorIndex >= 0) {
    if (colorIndex !== args.length-2 || !/^\d+$/.test(colorfulness) || +colorfulness>100) {
      throw Error('End the command with --color and an integer from 0 to 100.')
    }
    args.splice(colorIndex)
  }
  const [input, output, mode='auto', detail='45', decoration='on', seed='739', subject='auto', level] = args
  const silliness=level ?? '50'
  const generate=['auto','imagine'].includes(mode)
  const kind = input && path.extname(input).slice(1).toLowerCase().replace(/^jpg$/,'jpeg')
  if (!['jpeg','png','webp','bmp','avif','heic','heif'].includes(kind) || !output?.toLowerCase().endsWith('.png') || !['auto','imagine','dog','cat','picture','focus'].includes(mode)
      || args.length>8 || !Number.isInteger(+seed) || +seed<1 || +seed>4294967295
      || !['auto','dog','cat','bird','scene','object','smile'].includes(subject)
      || !Number.isInteger(+detail) || +detail<0 || +detail>100 || !['on','off'].includes(decoration)) {
    throw Error('Usage: node render.cjs in.jpg out.png [auto|imagine|picture|focus|dog|cat] [0..100] [on|off] [seed] [auto|scene|object|smile|dog|cat|bird] [silliness 0..100] [--color 0..100]')
  }
  if(!/^\d+$/.test(silliness) || +silliness>100) throw Error('Silliness must be an integer from 0 to 100.')
  if(!generate && level!==undefined) throw Error('Silliness requires auto or imagine mode.')
  if (fs.statSync(input).size > 25*1024*1024) throw Error('Input exceeds 25 MB.')
  if (fs.existsSync(output)) throw Error('Choose a new filename. Output already exists.')
  const image = 'data:image/'+kind+';base64,'+fs.readFileSync(input).toString('base64')
  const { chromium } = require('playwright')
  const assets=path.join(__dirname,'../assets')
  const binary=name=>fs.readFileSync(path.join(assets,name)).toString('base64')
  const model=generate || mode==='focus' ? binary('deeplab.bin') : null
  const saliency=model ? binary('saliency.bin') : null
  const sketch=generate ? binary('sketch.bin') : null
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({offline:true})
    if (generate) {
      await page.addScriptTag({path:path.join(assets,'sketch.js')})
      await page.addScriptTag({path:path.join(assets,'imagine.js')})
    }
    await page.addScriptTag({path:path.join(assets,'crayon.js')})
    if (model) await page.addScriptTag({path:path.join(assets,'subject.js')})
    const result = await page.evaluate(async args => {
      const img = new Image()
      img.src = args.image
      try { await img.decode() }
      catch { throw Error('Cannot decode this photo in Chromium. Try a JPEG or PNG copy.') }
      if (img.width*img.height > 48000000) throw Error('Input exceeds 48 megapixels.')
      const scale = 1600/Math.max(img.width,img.height)
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1,Math.round(img.width*scale))
      canvas.height = Math.max(1,Math.round(img.height*scale))
      const ctx = canvas.getContext('2d',{willReadFrequently:true})
      ctx.imageSmoothingQuality='high'
      ctx.drawImage(img,0,0,canvas.width,canvas.height)
      const pixels = ctx.getImageData(0,0,canvas.width,canvas.height)
      if (!pixels.data.some((v,i)=>i%4===3 && v)) throw Error('Input is fully transparent.')
      const decode=base64=>Uint8Array.from(atob(base64),ch=>ch.charCodeAt(0)).buffer
      const analysis=args.model ? await LittleSubject().analyze(pixels,decode(args.model),decode(args.saliency)) : null
      const settings={...args.settings,analysis}
      const result=args.sketch ?
        await LittleImagine().render(canvas,pixels,settings,decode(args.sketch)) :
        LittleCrayon().paint(canvas,pixels,settings)
      return {mode:result.mode,kind:result.kind,silliness:result.silliness,colorfulness:result.colorfulness,backend:result.backend||analysis?.backend||'canvas',
        framing:result.kind==='contour' ? result.subject ? args.settings.subject==='smile'?'smile':'object' : 'scene' : '',
        png:canvas.toDataURL('image/png').split(',')[1]}
    },{image,model,saliency,sketch,settings:{mode,detail:+detail,decorate:decoration==='on',seed:+seed,subject,silliness:+silliness,colorfulness:+colorfulness}})
    fs.writeFileSync(output,Buffer.from(result.png,'base64'),{flag:'wx'})
    console.log(result.mode,result.kind||'',result.framing,result.backend,'seed='+seed,
      result.silliness==null?'':'silliness='+result.silliness,'color='+result.colorfulness,output)
  } finally {
    await browser.close()
  }
}
run().catch(err=>{console.error(err.message);process.exitCode=1})
