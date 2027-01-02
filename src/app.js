(() => {
  'use strict'
  const $ = query => document.querySelector(query)
  const all = query => [...document.querySelectorAll(query)]
  const original = $('#original'), drawing = $('#drawing'), preview = $('#preview')
  const scrub = $('#scrub'), intro = $('#intro-hint'), defaultHint = '아이가 그린 듯한 크레용 낙서로!'
  const options = $('#options'), picker = $('#file'), error = $('#error')
  const local = LittleCrayon()
  let photo, previousURL, engine, engineURL, revision = 0, sourceRequest = 0, timer
  const weights={}
  const sliders=all('.adjustment input')
  const styleButtons=all('.levels button')
  const levels={silliness:50,colorfulness:60}
  const comparison=LittleComparison(()=>photo,value=>setLevel('silliness',value))
  const stickers=LittleStickers(createWorker,()=>({image:photo,settings:currentSettings(),sketch:modelBytes('sketch')}),download)
  let watchdog, analysis=null, lastResult, errorMessage
  let seed = 739, mode = 'auto', pending = false
  const defaults = {seed:739, detail:45, mode:'auto',decorate:true}
  const names = {imagine:'AI 낙서',picture:'사진대로',focus:'주인공만',dog:'강아지',cat:'고양이'}
  const subjects = ['','비행기','자전거','새','배','병','버스','자동차','고양이','의자','소','식탁','강아지','말','오토바이','사람','화분','양','소파','기차','텔레비전','주인공']

  function modelBytes(name) {
    if (weights[name]) return weights[name]
    const link=$('[data-weights]')
    const [start,end]=link.dataset[name].split(':').map(Number)
    // Restrict base64 decoding to the ZIP entry, at a three-byte boundary.
    const url=link.getAttribute('href')
    const offset=url.indexOf(',')+1
    const payload=url.slice(offset+Math.floor(start/3)*4,offset+Math.ceil(end/3)*4)
    const data=atob(payload).slice(start%3,start%3+end-start)
    weights[name]=Uint8Array.from(data,ch=>ch.charCodeAt(0)).buffer
    return weights[name]
  }

  // Worker source is embedded so the entire tool can be opened over file://.
  function createWorker() {
    const source=[LittleCrayon,LittleSubject,LittleSketch,LittleImagine].join('\n')
    const code = source + '\n' + String.raw`
      self.onmessage = async event => {
        if (event.data.cancel) return self.close()
        const {image, settings, id, model, saliency, sketch} = event.data
        if (model) {
          try { settings.analysis = await LittleSubject().analyze(image,model,saliency) }
          catch { settings.analysis = null }
        }
        try {
          const painter = LittleImagine()
          if (event.data.stickers) {
            // Yield between frames so a cancel can close this worker without
            // tearing down an active OffscreenCanvas in Firefox.
            self.onmessage = () => self.close()
            const frame = new OffscreenCanvas(800,800)
            await painter.stickers(frame,image,settings,sketch,async ({reaction})=>{
              const pixels = frame.getContext('2d').getImageData(0,0,frame.width,frame.height)
              self.postMessage({reaction,pixels}, [pixels.data.buffer])
              await new Promise(resolve=>setTimeout(resolve,0))
            })
            return
          }
          const target = new OffscreenCanvas(image.width,image.height)
          const result = await painter.render(target,image,settings,sketch)
          const pixels = target.getContext('2d').getImageData(0,0,image.width,image.height)
          self.postMessage({id,result,pixels,analysis:settings.analysis}, [pixels.data.buffer])
          // Keep the input and its analysis in this worker for the small comparison
          // drawings. Only the output canvas size and silliness change.
          self.onmessage = async ({data:{width,height,levels}}) => {
            try {
              const frame = new OffscreenCanvas(width,height)
              for (const silliness of levels) {
                await painter.draw(frame,image,{...settings,silliness},sketch)
                const pixels = frame.getContext('2d').getImageData(0,0,width,height)
                self.postMessage({silliness,pixels}, [pixels.data.buffer])
              }
            } catch { self.postMessage({failed:true}) }
          }
        } catch (error) {
          self.postMessage({id,failed:true,subjectMissing:error.message==='A sticker needs one clear subject'})
        } finally {
          if(event.data.stickers) self.close()
        }
      }`
    const url = URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
    try { return {worker:new Worker(url),url} }
    catch (error) { URL.revokeObjectURL(url); throw error }
  }
  function detachWorker() {
    clearTimeout(watchdog)
    // WebKit fetches the blob asynchronously after the constructor returns.
    const worker = engine
    engine = null
    if (engineURL) URL.revokeObjectURL(engineURL)
    engineURL = null
    return worker
  }
  function stopWorker() {
    detachWorker()?.terminate()
  }
  function setBusy(value) {
    pending = value
    $('#output').classList.toggle('busy',value)
    options.setAttribute('aria-busy',String(value))
    $('#zoom').disabled = $('#sample-reroll').disabled = $('#sticker-open').disabled = value
    $('#save span').textContent = value?littleText('그리는 중…'):littleText('그림 저장하기')
    all('[data-save],[data-compare]').forEach(el => { el.disabled = value })
    // During the first pass, let recognition finish once. After that the
    // slider remains interactive, even while a prior drawing is being painted.
    for(const control of [...sliders,...styleButtons]) control.disabled=value && !analysis
    if (value) $('#status').textContent = littleText('그림을 그리고 있어요.')
  }
  function showError(message) {
    errorMessage = message
    error.textContent = littleText(message)
    error.hidden = false
    if (options.open) options.close()
  }
  function showMode(value) {
    mode = value
    $('input[name=mode][value='+value+']').checked = true
    const portrait=value==='dog' || value==='cat'
    $('#portrait-hint').hidden = !portrait
    $('#sketch-hint').hidden = value!=='imagine'
    $('#style-control').hidden = $('#style-options').hidden = value!=='imagine'
    scrub.classList.toggle('scrubbable',value==='imagine')
    $('.range').hidden = portrait
    updateModeText()
  }
  function updateModeText() {
    intro.textContent=littleText(mode==='imagine'?'그림을 좌우로 밀어 보세요.':defaultHint)
    $('#zoom').title=littleText(mode==='imagine'?'좌우로 밀어 하찮음 바꾸기 · 눌러서 그림 설정':'그림 설정')
  }
  function showRecognition(result) {
    const id=analysis?.subject || 0
    stickers.configure(result,id)
    $('#focus-mode').hidden=!id
    for(const option of all('#subject option[value=object], #subject option[value=smile]')) {
      option.hidden=option.disabled=!id
    }
    for(const field of all('input[name=mode][value=cat], input[name=mode][value=dog]')) {
      field.parentElement.hidden=Boolean(analysis && ![8,12].includes(id) && !['cat','dog'].includes(result.mode))
    }
    const generated=result.mode==='imagine'
    $('#subject-choice').hidden=!generated
    $('#recognition span').hidden=generated
    const backend=result.backend || analysis?.backend || 'canvas'
    updateRecognitionText(result)
    $('#imagine-mode').hidden=!window.Worker || !window.OffscreenCanvas
    drawing.dataset.backend=backend
    drawing.dataset.generator=result.kind || ''
    drawing.dataset.silliness=generated ? String(result.silliness) : ''
    drawing.dataset.colorfulness=String(result.colorfulness)
    drawing.dataset.drawnSubject=subjects[result.subject] || ''
    drawing.dataset.recognition=analysis?.backend || ''
    drawing.dataset.mask=analysis?.source || ''
    drawing.dataset.subject=subjects[id]
  }
  function updateRecognitionText(result) {
    const label=subjects[analysis?.subject || 0]
    const object=label && (label.charCodeAt(label.length-1)-0xac00)%28===0 ? '를' : '을'
    const generated=result.mode==='imagine'
    const animal=result.kind==='animal'
    $('#subject option').textContent=littleText('자동')+' · '+(label && !analysis.full?littleText(label):littleText('사진 전체'))
    $('#recognition span').textContent = result.fallback ? littleText('기본 그림으로 대신 그렸어요') : label ? (littleEnglish ? 'Detected: '+littleText(label) : label+object+' 찾았어요') :
      analysis ? littleText('사진 전체를 그렸어요') : littleText('기본 그림 모드')
    const backend=result.backend || analysis?.backend || 'canvas'
    const runtime=backend==='webgpu'?'WebGPU':'CPU'
    $('#recognition small').textContent = generated ? littleText('기기 내 생성')+' · '+runtime :
      analysis ? littleText('기기 내 인식')+' · '+runtime : littleText('AI 인식 꺼짐')
    $('#sketch-hint').textContent = animal ?
      littleText('사진의 색과 생김새를 보고, 보이지 않는 몸과 발까지 상상해서 그려요.') :
      !result.subject ? littleText('사진 전체의 색과 구도를 살려 삐뚤빼뚤 그려요.') :
      $('#subject').value==='smile' ? littleText('주인공에 눈과 입, 발그레한 두 볼을 그려 줘요.') :
      littleText('그릴 대상에서 ‘웃는 얼굴’을 고르면 눈과 입을 그려 줘요.')
    $('.range span:first-child').textContent=animal?littleText('머리 크게'):littleText('단순하게')
    $('.range span:last-child').textContent=animal?littleText('머리 작게'):littleText('세밀하게')
    $('#detail').setAttribute('aria-label',animal?littleText('머리 크기'):littleText('세밀함'))
  }
  function commit(id,result,canvas) {
    if (id !== revision) return
    drawing.width = preview.width = photo.width
    drawing.height = preview.height = photo.height
    const ctx = drawing.getContext('2d')
    if (canvas instanceof ImageData) ctx.putImageData(canvas,0,0)
    else ctx.drawImage(canvas,0,0)
    preview.getContext('2d').drawImage(drawing,0,0)
    if (result.mode==='imagine') comparison.finishDraft()
    else comparison.reset()
    lastResult=result
    showRecognition(result)
    showMode(result.mode)
    updateResultText()
    setBusy(false)
  }
  function updateResultText() {
    const name=names[lastResult.mode]
    drawing.setAttribute('aria-label',littleEnglish ? littleText(name)+' crayon drawing' : name+' 방식으로 그린 크레용 그림')
    $('#status').textContent = littleEnglish ? littleText(name)+' drawing is ready.' : name+' 방식으로 그림을 완성했어요.'
  }
  document.addEventListener('crayonlanguagechange', () => {
    if (mode !== 'auto') updateModeText()
    if (lastResult) {
      updateRecognitionText(lastResult)
      updateResultText()
    }
    $('#save span').textContent=littleText(pending?'그리는 중…':'그림 저장하기')
    if (pending) $('#status').textContent=littleText('그림을 그리고 있어요.')
    if (!error.hidden) error.textContent=littleText(errorMessage)
    const sample=$('[data-sample][aria-pressed=true] img')
    if (previousURL) original.alt=littleText('내가 선택한 사진')
    else if (sample) original.alt=sample.alt
    const own=$('[data-own]')
    if (own) {
      own.setAttribute('aria-label',littleText('내 사진으로 돌아가기'))
      own.firstChild.alt=littleText('내 사진')
    }
  })
  function currentSettings() {
    return {seed,mode,...levels,subject:$('#subject').value,detail:Number($('#detail').value),
      decorate:$('#decorate').checked,analysis}
  }
  function render(delay=0,levelOnly=false) {
    const id = ++revision
    clearTimeout(timer)
    stopWorker()
    stickers.reset()
    if (levelOnly) comparison.draft(levels.silliness)
    else comparison.reset()
    setBusy(true)
    const settings = currentSettings()
    function fallback() {
      if (id !== revision) return
      stopWorker()
      requestAnimationFrame(() => {
        if (id !== revision) return
        try {
          const c = document.createElement('canvas')
          c.width = photo.width; c.height = photo.height
          const result=local.paint(c,photo,mode==='imagine'?{...settings,mode:'auto'}:settings)
          commit(id,{...result,fallback:mode==='auto'||mode==='imagine'},c)
        } catch {
          comparison.reset()
          setBusy(false)
          all('[data-save],[data-compare], #zoom, #sample-reroll, #sticker-open').forEach(el => {el.disabled=true})
          showError('그림을 완성하지 못했어요. 더 작은 사진을 넣어 주세요.')
        }
      })
    }
    timer = setTimeout(() => {
      comparison.stop()
      if (!window.Worker || !window.OffscreenCanvas) return fallback()
      try {
        const {worker,url}=createWorker()
        engine=worker
        engineURL=url
        worker.onmessage = ({data}) => {
          if (data.id !== revision) return
          if (data.failed) return fallback()
          analysis=data.analysis
          const completed=detachWorker()
          commit(data.id,data.result,data.pixels)
          if (data.result.mode==='imagine') comparison.prepare(completed,data.result.silliness)
          else completed.terminate()
        }
        worker.onerror = event => { event.preventDefault(); fallback() }
        const generate=mode==='auto'||mode==='imagine'
        const model=generate && !analysis ? modelBytes('weights') : null
        const sketch=generate ? modelBytes('sketch') : null
        const saliency=model ? modelBytes('saliency') : null
        worker.postMessage({image:photo,settings,id,model,saliency,sketch})
        // A stalled device must not prevent downloading a regular drawing.
        watchdog=setTimeout(fallback,model ? 24000 : 12000)
      } catch { fallback() }
    },delay)
  }

  async function readPhoto(image) {
    const w = image.naturalWidth, h = image.naturalHeight
    if (!w || !h || w*h > 48000000) throw new Error('크기가 너무 커요. 4,800만 화소 이하 사진을 골라 주세요.')
    const scale = 1600/Math.max(w,h)
    const frame = document.createElement('canvas')
    frame.width = Math.max(1,Math.round(w*scale))
    frame.height = Math.max(1,Math.round(h*scale))
    const ctx = frame.getContext('2d',{willReadFrequently:true})
    ctx.imageSmoothingQuality = 'high'
    // WebKit can resolve decode() before the first paint has any pixels.
    // Leave the backing store transparent to distinguish that from a white
    // photo. The renderer composites alpha onto the paper during sampling.
    for (let attempt=0;attempt<10;attempt++) {
      if (attempt) await new Promise(resolve=>requestAnimationFrame(resolve))
      ctx.drawImage(image,0,0,frame.width,frame.height)
      const pixels=ctx.getImageData(0,0,frame.width,frame.height)
      for (let i=3;i<pixels.data.length;i+=4) {
        if (pixels.data[i]) return pixels
      }
    }
    throw new Error('사진에 보이는 부분이 없어요. 다른 사진을 골라 주세요.')
  }

  async function choose({file,example}) {
    const id=++sourceRequest
    error.hidden = true
    const input = new Image()
    if (file) {
      const format=file.type || 'image/'+file.name.split('.').pop().toLowerCase()
      if (!/^image\/(jpe?g|png|webp|avif|bmp|heic|heif)$/.test(format)) {
        return showError('JPG, PNG, WebP, AVIF, HEIC, HEIF, BMP 사진을 골라 주세요.')
      }
      if (file.size > 25*1024*1024) return showError('25MB 이하 사진을 골라 주세요.')
      input.src = URL.createObjectURL(file)
      input.alt = littleText('내가 선택한 사진')
    } else {
      input.src = example.querySelector('img').src
      input.alt = example.querySelector('img').alt
    }
    try {
      await input.decode()
      const pixels = await readPhoto(input)
      if (id !== sourceRequest) {
        if (file) URL.revokeObjectURL(input.src)
        return
      }
      photo=pixels
    } catch (err) {
      if (file) URL.revokeObjectURL(input.src)
      if (id === sourceRequest) showError(err instanceof Error && err.name==='Error' ? err.message : '이 브라우저에서 사진을 열지 못했어요. JPG나 PNG로 저장해 다시 넣어 주세요.')
      return
    }
    original.src = input.src
    original.alt = file ? littleText('내가 선택한 사진') : example.querySelector('img').alt
    if (previousURL) URL.revokeObjectURL(previousURL)
    previousURL = file ? input.src : null
    $('#choose').hidden = $('.drop-note').hidden = Boolean(file)
    $('#save').hidden = $('.editing').hidden = !file
    $('#sample-reroll').hidden = Boolean(file)
    for (const el of all('[data-sample]')) el.setAttribute('aria-pressed',String(el===example))
    if (file) {
      let own = $('[data-own]')
      if (!own) {
        own=document.createElement('button')
        own.type='button'
        own.dataset.own='true'
        own.setAttribute('aria-label',littleText('내 사진으로 돌아가기'))
        own.append(new Image())
        own.firstChild.alt=littleText('내 사진')
        $('.thumbs').prepend(own)
      }
      if(own.firstChild.src.startsWith('blob:')) URL.revokeObjectURL(own.firstChild.src)
      own.firstChild.src=URL.createObjectURL(file)
      own.onclick=()=>choose({file})
    }
    $('[data-own]')?.setAttribute('aria-pressed',String(Boolean(file)))
    seed=defaults.seed
    mode=defaults.mode
    analysis=null
    lastResult=null
    $('#style-control').hidden=!window.Worker || !window.OffscreenCanvas
    $('#subject').value='auto'
    $('#detail').value=defaults.detail
    $('#decorate').checked=defaults.decorate
    render()
    if (file || example !== $('[data-sample]') || window.scrollY > 0) {
      const board=$('.board')
      const box=board.getBoundingClientRect()
      if (box.top < 0 || box.bottom > innerHeight) board.scrollIntoView({block:'center'})
    }
  }

  function download(blob,name) {
    const link=document.createElement('a')
    link.download=name
    link.href=URL.createObjectURL(blob)
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
  function save() {
    if (pending || !photo) return
    drawing.toBlob(blob => {
      if (!blob) return showError('그림을 저장하지 못했어요. 다시 시도해 주세요.')
      download(blob,littleText('꼬마손-크레용.png'))
    },'image/png')
  }

  for (const button of all('[data-pick]')) button.onclick=()=>picker.click()
  picker.onchange=()=>{
    const file=picker.files[0]
    picker.value=''
    if(file) choose({file})
  }
  for(const example of all('[data-sample]')) example.onclick=()=>choose({example})
  for(const button of all('[data-save]')) button.onclick=save
  for(const button of all('[data-open]')) button.onclick=()=>document.getElementById(button.dataset.open).showModal()
  for(const button of all('[data-close]')) button.onclick=()=>button.closest('dialog').close()
  for (const dialog of all('dialog')) {
    dialog.onclick=event=>{
      if (event.target !== dialog) return
      const rect=dialog.getBoundingClientRect()
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dialog.close()
    }
  }
  $('#zoom').onclick=()=>options.showModal()
  for (const field of all('input[name=mode]')) field.onchange=()=>{
    showMode(field.value)
    render()
  }
  $('#decorate').onchange=()=>render()
  $('#subject').onchange=()=>render()
  $('#detail').oninput=()=>render(130)
  // Both views share levels across photos. Changing either preserves the seed.
  function setLevel(name,value,delay=0) {
    if(value===levels[name]) return
    levels[name]=value
    for(const input of sliders) {
      if(input.name!==name) continue
      input.value=String(value)
      input.style.setProperty('--amount',value+'%')
      input.setAttribute('aria-valuetext',value+'%')
      input.parentNode.querySelector('output').value=value+'%'
    }
    render(delay,name==='silliness')
  }
  for(const input of sliders) input.oninput=()=>setLevel(input.name,Number(input.value),115)
  for(const button of styleButtons) button.onclick=()=>{
    const name=button.parentNode.querySelector('input').name
    setLevel(name,Number(button.dataset.level ?? button.dataset.color))
  }
  // Taps open settings. Let a second swipe start even while the full-size
  // image from the previous gesture is still being drawn.
  let swipe
  scrub.onpointerdown=event=>{
    if (mode!=='imagine' || !event.isPrimary || event.button!==0) return
    if (pending && !$('#output').classList.contains('draft')) return
    swipe={id:event.pointerId,x:event.clientX,y:event.clientY,start:levels.silliness,
      width:$('#zoom').clientWidth}
  }
  window.addEventListener('pointermove',event=>{
    if (event.pointerId!==swipe?.id) return
    const dx=event.clientX-swipe.x
    if (!swipe.active) {
      if (Math.abs(dx)<6) return
      if (Math.abs(dx)<Math.abs(event.clientY-swipe.y)) { swipe=null;return }
      scrub.setPointerCapture(event.pointerId)
      swipe.active=true
    }
    const value=swipe.start+dx*120/swipe.width
    const step=Math.max(0,Math.min(100,Math.round(value/25)*25))
    // Preserve a precise starting value when moving back to the touch point.
    const next=dx<0 ? Math.min(step,swipe.start) : Math.max(step,swipe.start)
    setLevel('silliness',Math.abs(dx)<6 ? swipe.start : next,115)
  })
  function endSwipe(event) {
    if (event.pointerId===swipe?.id) swipe=null
  }
  window.addEventListener('pointerup',endSwipe)
  window.addEventListener('pointercancel',endSwipe)
  $('#reroll').onclick=$('#again-button').onclick=$('#sample-reroll').onclick=()=>{
    seed+=173
    render()
  }
  document.addEventListener('dragover',event=>{
    event.preventDefault()
    if (event.dataTransfer.types.includes('Files') && !$('dialog[open]')) $('#drag').hidden=false
  })
  document.addEventListener('dragleave',event=>{ if (!event.relatedTarget) $('#drag').hidden=true })
  document.addEventListener('drop',event=>{
    event.preventDefault()
    $('#drag').hidden=true
    const file=event.dataTransfer.files[0]
    if (file && !$('dialog[open]')) choose({file})
  })
  document.addEventListener('paste',event=>{
    const file=event.clipboardData?.files[0]
    if (file && !$('dialog[open]')) choose({file})
  })
  // Keep the upload button still while the initial dog example loads.
  $('#sticker-open').hidden=!window.Worker || !window.OffscreenCanvas
  choose({example: $('[data-sample=dog]')})
})()
