// Optional offline evaluation on a local Oxford-IIIT Pet test subset. Only
// aggregate counts are printed. No image, filename or prediction is saved.
const fs=require('node:fs')
const path=require('node:path')
const {chromium}=require('playwright')

async function main() {
  const [directory,metadata,assets=path.join(__dirname,'../.agents/skills/little-crayon/assets')]=process.argv.slice(2)
  if(!directory || !metadata) throw Error('Usage: node tools/check_pets.cjs image-directory rows.json [assets-directory]')
  const {features,rows}=JSON.parse(fs.readFileSync(metadata,'utf8'))
  const classes=features.find(feature=>feature.name==='label_cat_dog')?.type.names
  const ids={cat:8,dog:12}
  const seen=new Set()
  const counts={correct:0,otherAnimal:0,outline:0,scene:0}
  const browser=await chromium.launch()
  try {
    const page=await browser.newPage({offline:true})
    await page.addScriptTag({path:path.join(assets,'subject.js')})
    await page.evaluate(encoded=>{
      window.weights=encoded.map(s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer)
    },['deeplab','saliency'].map(name=>fs.readFileSync(path.join(assets,name+'.bin')).toString('base64')))
    for(const {row} of rows) {
      const {image_id:id,label_cat_dog:label}=row
      const expected=ids[classes?.[label]]
      if(!expected || !/^[A-Za-z0-9_-]+$/.test(id) || seen.has(id)) throw Error('Invalid or duplicate test row')
      seen.add(id)
      const file=fs.readFileSync(path.join(directory,id+'.jpg'))
      const result=await page.evaluate(async uri=>{
        const image=new Image()
        image.src=uri
        await image.decode()
        const canvas=document.createElement('canvas')
        const scale=1600/Math.max(image.width,image.height)
        canvas.width=Math.max(1,Math.round(image.width*scale))
        canvas.height=Math.max(1,Math.round(image.height*scale))
        const ctx=canvas.getContext('2d',{willReadFrequently:true})
        ctx.imageSmoothingQuality='high'
        ctx.drawImage(image,0,0,canvas.width,canvas.height)
        const pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
        const {subject,full,backend}=await LittleSubject().analyze(pixels,...window.weights)
        return {subject,full,backend}
      },'data:image/jpeg;base64,'+file.toString('base64'))
      if(result.backend!=='cpu') throw Error('This benchmark requires the CPU inference path')
      if(result.full) counts.scene++
      else if(result.subject===expected) counts.correct++
      else if([3,8,12].includes(result.subject)) counts.otherAnimal++
      else counts.outline++
    }
    console.log({images:seen.size,...counts})
  } finally { await browser.close() }
}
main().catch(error=>{console.error(error.message);process.exitCode=1})
