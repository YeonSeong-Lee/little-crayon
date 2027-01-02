// Offline build. Only core Node.js modules and the system 'zip' command are needed.
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const text = path => readFileSync(path,'utf8')
const dataURL = (path,type) => 'data:' + type + ';base64,' + readFileSync(path).toString('base64')
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const skill = 'little-crayon'
const assets = '.agents/skills/'+skill+'/assets/'
// Store each model only once. The page reads the original binary directly
// from the offline download, which uses the ZIP "store" method.
const archive = execFileSync('zip', ['-Xq0','-', ...[
  'SKILL.md','agents/openai.yaml','assets/crayon.js','scripts/render.cjs',
  'assets/sketch.js','assets/sketch.bin','assets/imagine.js','assets/SKETCH.txt',
  'assets/subject.js','assets/deeplab.bin','assets/MODEL.txt','assets/Apache-2.0.txt',
  'assets/saliency.bin','assets/SALIENCY.txt'
].map(name => skill+'/'+name)],{cwd:'.agents/skills',maxBuffer:4*1024*1024})
function range(name) {
  const model = readFileSync(assets+name)
  const start = archive.indexOf(model)
  if (start < 0) throw Error('Model missing from stored ZIP')
  return start+':'+(start+model.length)
}
writeFileSync(skill+'.zip',archive)
const english = Object.fromEntries(text('src/english.txt').trimEnd().split('\n').map(line => line.split('|')))
const replacements = new Map([
  ['/*LANGUAGE*/',text('src/language.js').replace('/*ENGLISH*/',JSON.stringify(english))],
  ['/*STYLES*/',text('src/style.css')],
  ['/*RENDERER*/',text(assets+'crayon.js')],
  ['/*SUBJECT*/',text(assets+'subject.js')],
  ['/*SKETCH*/',text(assets+'sketch.js')],
  ['/*IMAGINE*/',text(assets+'imagine.js')],
  ['/*ART*/',text('src/doodles.js')],
  ['/*COMPARE*/',text('src/compare.js')],
  ['/*STICKERS*/',text('src/stickers.js')],
  ['/*APP*/',text('src/app.js')],
  ['__GAEGU__',dataURL('art/fonts/hand.woff2','font/woff2')],
  ['__JUA__',dataURL('art/fonts/round.woff2','font/woff2')],
  ['__GAEGU_OFL__',escape(text('art/fonts/Gaegu-OFL.txt'))],
  ['__JUA_OFL__',escape(text('art/fonts/Jua-OFL.txt'))],
  ['__MODEL_LICENSE__',escape(text(assets+'MODEL.txt')+'\n'+text(assets+'SALIENCY.txt')+'\n'+text(assets+'Apache-2.0.txt'))],
  ['__SKETCH_NOTE__',escape(text(assets+'SKETCH.txt'))],
  ['__WEIGHTS_RANGE__',range('deeplab.bin')],
  ['__SALIENCY_RANGE__',range('saliency.bin')],
  ['__SKETCH_RANGE__',range('sketch.bin')],
  ['__ZIP__','data:application/zip;base64,'+archive.toString('base64')]
])
for (const name of ['dog','cat','bird','house','cake','camera','portrait','lake']) {
  replacements.set('__'+name.toUpperCase()+'__',dataURL('art/photos/'+name+'.jpg','image/jpeg'))
}
let html=text('src/page.html')
for (const [token,value] of replacements) {
  if(!html.includes(token)) throw Error('Missing token '+token)
  html=html.replace(token,()=>value)
}
writeFileSync('index.html',html)
console.log('index.html',Buffer.byteLength(html),'bytes | little-crayon.zip',archive.length,'bytes')
