// The small drawings belong to one photo, seed and set of drawing options.
// Moving the divider only changes the clipping boundary, never the saved PNG.
function LittleComparison(getPhoto,applyLevel) {
  'use strict'
  const $ = id => document.getElementById(id)
  const drawing=$('drawing'), preview=$('preview')
  const dialog=$('compare'), stage=$('comparison'), split=$('split')
  const left=$('compare-left'), right=$('compare-right')
  const photoButton=$('against-photo'), levelButton=$('against-level')
  const steps=[0,100,50,25,75], frames=new Map()
  let worker, timeout, draftLevel, shown, current=null, againstPhoto=true

  function stop() {
    clearTimeout(timeout)
    worker?.terminate()
    worker=null
  }
  function finishDraft() {
    draftLevel=shown=null
    $('output').classList.remove('draft')
    $('options').classList.remove('draft')
  }
  function reset() {
    stop()
    frames.clear()
    current=null
    finishDraft()
    if (dialog.open) dialog.close()
    for (const id of ['left-picture','right-picture']) $(id).width=0
  }
  function draft(value) {
    draftLevel=value
    if (!frames.size) return
    const closest=[...frames.keys()].reduce((a,b)=>Math.abs(value-a)<=Math.abs(value-b)?a:b)
    if (closest===shown) return
    shown=closest
    // Save is disabled until the full-size render at the exact value arrives.
    for (const canvas of [drawing,preview]) {
      canvas.getContext('2d').drawImage(frames.get(closest),0,0,canvas.width,canvas.height)
    }
    $('output').classList.add('draft')
    $('options').classList.add('draft')
  }
  function prepare(completed,level) {
    current=level
    const width=Math.max(1,Math.round(drawing.width*.4))
    const height=Math.max(1,Math.round(drawing.height*.4))
    function remember(value,source) {
      const frame=document.createElement('canvas')
      frame.width=width
      frame.height=height
      const ctx=frame.getContext('2d')
      if (source===drawing) ctx.drawImage(source,0,0,width,height)
      else ctx.putImageData(source,0,0)
      frames.set(value,frame)
    }
    if (steps.includes(level)) remember(level,drawing)
    const levels=steps.filter(value=>!frames.has(value))
    if (!levels.length) {
      completed.terminate()
      return
    }
    // Reuse the worker and its analysis. A new full render takes priority
    // over unfinished previews and resumes the missing levels on commit.
    worker=completed
    function done() {
      if (worker!==completed) return
      stop()
      if (dialog.open && split.disabled) updatePictures()
    }
    worker.onerror=event=>{ event.preventDefault();done() }
    worker.onmessage=({data})=>{
      if (worker!==completed) return
      if (data.failed) return done()
      remember(data.silliness,data.pixels)
      if (draftLevel!=null) draft(draftLevel)
      if (data.silliness===levels.at(-1)) done()
      else if (dialog.open && split.disabled) updatePictures()
    }
    timeout=setTimeout(done,20000)
    try {worker.postMessage({width,height,levels})} catch {done()}
  }

  function moveDivider() {
    stage.style.setProperty('--split',split.value+'%')
    const names=againstPhoto ? [littleText('원본 사진'),littleText('그림')] : [littleText('왼쪽 그림'),littleText('오른쪽 그림')]
    split.setAttribute('aria-valuetext',names[0]+(littleEnglish?' ':' 영역 ')+split.value+'%, '+names[1]+(littleEnglish?' ':' 영역 ')+(100-split.value)+'%')
  }
  function updatePictures() {
    // Use the exact input pixels and finished drawing. Neither depends on
    // cached strength previews or even on the AI model being available.
    const picture=value=>current===null || value===current ? drawing : frames.get(value)
    const a=againstPhoto ? getPhoto() : picture(Number(left.value))
    const b=picture(Number(right.value))
    const ready=Boolean(a && b)
    stage.setAttribute('aria-busy',String(!ready))
    split.disabled=!ready
    updateStatus()
    if (!ready) return
    for (const [id,source] of [['left-picture',a],['right-picture',b]]) {
      const canvas=$(id)
      canvas.width=source.width
      canvas.height=source.height
      const ctx=canvas.getContext('2d')
      if (source instanceof ImageData) ctx.putImageData(source,0,0)
      else ctx.drawImage(source,0,0)
    }
  }
  function updateStatus() {
    $('compare-status').textContent=!split.disabled?'':worker?littleText('비교할 그림을 그리는 중…'):littleText('미리보기를 만들지 못했어요. 아래에서 강도를 골라 직접 그려 보세요.')
  }
  function updatePairLabels() {
    for (const [side,other,id] of [[left,right,'apply-left'],[right,left,'apply-right']]) {
      for (const option of side.options) option.disabled=!againstPhoto && option.value===other.value
      const unchanged=current===null || Number(side.value)===current
      $(id).textContent=againstPhoto && unchanged ? littleText('그림으로 돌아가기') : littleEnglish ? 'Apply '+side.value+'%' : side.value+'% 적용'
    }
  }
  function choosePair() {
    updatePairLabels()
    if (!againstPhoto) split.value=50
    moveDivider()
    updatePictures()
  }
  function setMode(original) {
    againstPhoto=original
    photoButton.setAttribute('aria-pressed',String(original))
    levelButton.setAttribute('aria-pressed',String(!original))
    levelButton.hidden=current===null
    $('photo-name').hidden=!original
    $('left-level').hidden=$('apply-left').hidden=original
    $('right-level').hidden=current===null
    $('picture-name').hidden=current!==null
    $('strength-name').hidden=!original
    $('right-face').hidden=original
    left.value=0
    right.value=original ? current : 100
    split.value=50
    choosePair()
  }
  function open() {
    stage.style.setProperty('--ratio',drawing.width/drawing.height)
    const values=current===null ? [] : [...new Set([...steps,current])].sort((a,b)=>a-b)
    for (const select of [left,right]) {
      select.replaceChildren(...values.map(value=>new Option(value+'%',value)))
    }
    setMode(true)
    dialog.showModal()
    split.focus({preventScroll:true})
  }
  for (const button of document.querySelectorAll('[data-compare]')) button.onclick=open
  photoButton.onclick=()=>{ if (!againstPhoto) setMode(true) }
  levelButton.onclick=()=>{ if (againstPhoto) setMode(false) }
  split.oninput=moveDivider
  left.onchange=right.onchange=choosePair
  for (const [button,select] of [[$('apply-left'),left],[$('apply-right'),right]]) {
    button.onclick=()=>{
      dialog.close()
      if (current!==null && Number(select.value)!==current) applyLevel(Number(select.value))
    }
  }
  document.addEventListener('crayonlanguagechange', () => {
    if (!dialog.open) return
    updatePairLabels()
    moveDivider()
    updateStatus()
  })
  return {prepare,reset,draft,finishDraft,stop}
}
