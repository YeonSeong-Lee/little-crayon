// Four already-compressed PNGs. Store them in a standard ZIP without loading a
// library, re-encoding the drawing, or carrying along any source photo metadata.
function stickerZip(files) {
  const chunks=[], directory=[]
  const crcTable=Uint32Array.from({length:256},(_,n)=>{
    for(let i=0;i<8;i++) n=(n>>>1)^((n&1)?0xedb88320:0)
    return n
  })
  let offset=0, size=0
  for(const {name,bytes} of files) {
    const path=new TextEncoder().encode(name)
    let crc=0xffffffff
    for(const byte of bytes) crc=crcTable[(crc^byte)&255]^(crc>>>8)
    const local=new DataView(new ArrayBuffer(30))
    local.setUint32(0,0x04034b50,true)
    local.setUint16(4,20,true)
    local.setUint16(12,33,true) // 1980-01-01
    local.setUint32(14,~crc,true)
    local.setUint32(18,bytes.length,true)
    local.setUint32(22,bytes.length,true)
    local.setUint16(26,path.length,true)
    chunks.push(local,path,bytes)
    const entry=new DataView(new ArrayBuffer(46))
    entry.setUint32(0,0x02014b50,true)
    entry.setUint16(4,20,true)
    new Uint8Array(entry.buffer,6,26).set(new Uint8Array(local.buffer,4))
    entry.setUint32(42,offset,true)
    directory.push(entry,path)
    size+=entry.byteLength+path.length
    offset+=local.byteLength+path.length+bytes.length
  }
  const end=new DataView(new ArrayBuffer(22))
  end.setUint32(0,0x06054b50,true)
  end.setUint16(8,files.length,true)
  end.setUint16(10,files.length,true)
  end.setUint32(12,size,true)
  end.setUint32(16,offset,true)
  return new Blob([...chunks,...directory,end],{type:'application/zip'})
}

function LittleStickers(createWorker,input,download) {
  'use strict'
  const $=query=>document.querySelector(query)
  const dialog=$('#stickers'), open=$('#sticker-open'), target=$('#sticker-target')
  const sheet=$('#sticker-sheet'), status=$('#sticker-status')
  const grid=$('#sticker-grid'), zip=$('#sticker-zip')
  const frames=[...sheet.querySelectorAll('button')].map(button=>({
    button,canvas:button.querySelector('canvas'),reaction:button.dataset.reaction
  }))
  let job, timer, watchdog, message, ready=false, revision=0

  function announce(text,done=false) {
    message=text
    status.classList.toggle('sr-only',done)
    status.textContent=littleText(text)
  }
  document.addEventListener('crayonlanguagechange',()=>{
    if(message) status.textContent=littleText(message)
  })
  function stop(finished=false) {
    clearTimeout(timer)
    timer=null
    if(!job) return
    clearTimeout(watchdog)
    // The worker closes itself after the last frame or when cancelled.
    if(!finished) job.worker.postMessage({cancel:true})
    URL.revokeObjectURL(job.url)
    job=null
  }
  function clear() {
    stop()
    ready=false
    grid.disabled=zip.disabled=true
    for(const {button,canvas} of frames) {
      if(button.disabled) continue
      button.disabled=true
      canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height)
    }
  }
  function draw(delay) {
    const id=++revision
    clear()
    sheet.setAttribute('aria-busy','true')
    announce('스티커를 그리고 있어요.')
    timer=setTimeout(()=>start(id),delay)
  }
  function start(id) {
    if(id!==revision || !dialog.open) return
    function fail(missing=false) {
      if(id!==revision) return
      clear()
      sheet.setAttribute('aria-busy','false')
      announce(missing?'이 사진에서 주인공을 찾지 못했어요. 다른 대상을 골라 보세요.':'스티커를 완성하지 못했어요. 다시 열어 보세요.')
    }
    try {
      job=createWorker()
      const {worker}=job
      worker.onerror=event=>{event.preventDefault(); fail()}
      worker.onmessage=({data})=>{
        if(worker!==job?.worker || !dialog.open) return
        if(data.failed) return fail(data.subjectMissing)
        const frame=frames.find(item=>item.reaction===data.reaction)
        if(!frame) return fail()
        frame.canvas.getContext('2d').putImageData(data.pixels,0,0)
        frame.button.disabled=false
        if(frames.some(item=>item.button.disabled)) return
        stop(true)
        ready=true
        grid.disabled=zip.disabled=false
        sheet.setAttribute('aria-busy','false')
        announce('스티커 네 장을 완성했어요.',true)
      }
      const data=input()
      data.settings.subject=target.value
      worker.postMessage({...data,stickers:true})
      watchdog=setTimeout(()=>{
        if(worker!==job?.worker) return
        worker.terminate()
        fail()
      },20000)
    } catch { fail() }
  }
  open.onclick=()=>{
    dialog.showModal()
    if(!ready) draw(35)
  }
  target.onchange=()=>draw(110)
  dialog.onclose=()=>{
    if(dialog.open) return
    ++revision
    if(!ready) clear()
  }

  function png(canvas) {
    return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(),'image/png'))
  }
  async function save(name,encode) {
    const id=revision
    try {
      const blob=await encode()
      if(dialog.open && id===revision) download(blob,'little-crayon-'+name)
    } catch {
      if(dialog.open && id===revision) announce('스티커를 저장하지 못했어요. 다시 시도해 주세요.')
    }
  }
  for(const {button,canvas,reaction} of frames) button.onclick=()=>save(reaction+'.png',()=>png(canvas))
  grid.onclick=()=>save('stickers.png',()=>{
    const page=document.createElement('canvas')
    const side=frames[0].canvas.width
    page.width=page.height=side*2
    const ctx=page.getContext('2d')
    frames.forEach(({canvas},i)=>ctx.drawImage(canvas,(i%2)*side,Math.floor(i/2)*side))
    return png(page)
  })
  zip.onclick=()=>save('stickers.zip',async()=>{
    const files=await Promise.all(frames.map(async({canvas,reaction})=>({
      name:reaction+'.png',bytes:new Uint8Array(await (await png(canvas)).arrayBuffer())
    })))
    return stickerZip(files)
  })
  return {
    configure(result,subject) {
      open.hidden=!result.canReact
      target.value=result.kind==='animal'?({3:'bird',8:'cat',12:'dog'})[result.subject]:'object'
      const object=target.querySelector('[value=object]')
      object.hidden=object.disabled=!subject || subject===15
    },
    reset() {
      ++revision
      if(dialog.open) dialog.close()
      if(ready || job || timer) clear()
    }
  }
}
