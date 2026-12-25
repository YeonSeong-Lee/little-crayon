// All the marks around the desk are made with the same wax brush as the drawings.
async function decoratePage() {
  const {brush,finish,random} = LittleCrayon()
  const ink = '#282521', blue = '#2773e9', red = '#fa453a', yellow = '#ffb709', green = '#47a14e'
  const paper = document.createElement('canvas')
  paper.width = paper.height = 340
  const sheet = paper.getContext('2d')
  const texture = sheet.createImageData(340,340), rand = random(1181)
  for (let i=0; i<texture.data.length; i+=4) {
    const n=rand()
    texture.data[i]=88;texture.data[i+1]=58;texture.data[i+2]=22
    texture.data[i+3]=n>.998 ? rand()*40 : rand()**3*12
  }
  sheet.putImageData(texture,0,0)
  sheet.lineWidth=.52
  for (let i=0;i<860;i++) {
    const x=rand()*340,y=rand()*340
    sheet.strokeStyle='rgba(99,69,33,'+rand()*.13+')'
    sheet.beginPath()
    sheet.moveTo(x,y);sheet.lineTo(x+rand()*10-5,y+rand()*9-4);sheet.stroke()
  }
  document.documentElement.style.backgroundImage='url('+paper.toDataURL()+')'
  await document.fonts.load('700 98px Hand','일단, 하찮게.')
  for (const canvas of document.querySelectorAll('[data-art]')) {
    const kind = canvas.dataset.art, scale = 2
    const width = canvas.width, height = canvas.height
    canvas.width *= scale
    canvas.height *= scale
    const ctx = canvas.getContext('2d',{willReadFrequently:true})
    ctx.scale(scale,scale)
    const seed = 259 + width
    let wobble = .47, grain = 1.17
    const {flat,stroke,oval,colorIn,rand} = brush(ctx,seed)
    function smile(cx,cy,k) {
      ctx.save()
      ctx.translate(cx,cy)
      ctx.scale(k,k)
      for(const i of [-1,1]) {
        flat(oval(18*i,0,3.1,5.1,-i*.1),ink)
        flat(oval(27*i,10,6.3,3.7,i*.14),'#fb7773',.91)
      }
      stroke('M-7 8 Q1 18 9 7',ink,3.5)
      ctx.restore()
    }
    function crayon(x,y,angle,k,color,paper,shade,eyes=false) {
      ctx.save()
      ctx.translate(x,y)
      ctx.rotate(angle)
      ctx.scale(k,k)
      const wax = 'M-21 0 L-20 -135 L-12 -166 Q-10 -170 8 -168 L22 -137 L21 -1 Q0 6 -21 0Z'
      const cover = 'M-21 -20 L-21 -120 Q-1 -116 21 -122 L22 -19 Q3 -14 -21 -20Z'
      colorIn(wax,color,[-25,-173,53,190],-1.46,7,.81)
      stroke(wax,shade,3)
      stroke('M-18 -134 Q3 -130 21 -136',shade,3.5)
      colorIn(cover,paper,[-22,-127,46,114],1,8,.78)
      stroke(cover,color,3)
      for (const d of [0,6,78,84]) {
        ctx.save();ctx.translate(0,d)
        stroke('M-19 -112 Q1 -107 19 -113',shade,4.3,.98);ctx.restore()
      }
      if (eyes) smile(0,-71,.64)
      else {
        flat(oval(0,-69,11,24,-.024),color)
        stroke(oval(0,-69,11,24,-.024),shade,1.8,.72)
        stroke('M-12 -87 L-12 -68', '#fff6dd',3,.73)
      }
      stroke('M-11 -141 L-7 -157','#fff1d0',3.5,.65)
      ctx.restore()
    }
    function flower(x,y,k,petals,tilt) {
      ctx.save()
      ctx.translate(x,y)
      ctx.rotate(tilt)
      ctx.scale(k,k)
      stroke('M0 23 Q-4 71 2 105',green,7)
      colorIn('M-1 92 Q8 63 46 62 Q36 91 -1 92Z','#72b647',[-10,55,65,44],-.5,6)
      stroke('M2 92 Q9 64 46 62 Q36 91 -1 92Z',green,4)
      colorIn('M-4 77 Q-28 78 -41 48 Q-12 50 -4 77Z','#67b743',[-46,37,53,50],.7,8)
      stroke('M-3 78 Q-28 78 -41 48 Q-12 50 -4 77Z',green,4)
      for(let i=0;i<6;i++) {
        const p=oval(0,-25,14+rand()*4,18+rand()*2)
        colorIn(p,petals,[-21,-51,52,55],-1,6,.63)
        stroke(p,petals,4.5)
        ctx.rotate(1.047)
      }
      flat(oval(-1,1,19,18),'#ffca15')
      stroke(oval(-1,1,18,18),'#ffac0f',3)
      smile(-1,0,.48)
      ctx.restore()
    }
    if (kind === 'title') {
      const letters='일단,하찮게.'
      const colors=[ink,ink,ink,red,'#2876df',green,ink]
      const angles=[-.02,.022,.05,-.075,.07,-.095,.1]
      const heights=[90,88,30,90,99,92,17]
      const ys=[58,59,96,58,56,59,95]
      const widths=[102,104,17,108,112,108,17]
      let cursor=72
      for(const [i,letter] of [...letters].entries()) {
        if(i===3) cursor+=36
        const size=widths[i]
        ctx.save()
        ctx.translate(cursor+size/2,ys[i])
        ctx.rotate(angles[i])
        ctx.font='700 110px Hand'
        ctx.textAlign='center'
        ctx.textBaseline='middle'
        const m=ctx.measureText(letter)
        const sx=size/(m.actualBoundingBoxLeft+m.actualBoundingBoxRight)
        const sy=heights[i]/(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent)
        ctx.scale(sx,sy)
        const dx=(m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/2
        const dy=(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2
        ctx.fillStyle=ctx.strokeStyle=colors[i]
        ctx.lineWidth=1.45
        ctx.fillText(letter,dx,dy)
        ctx.strokeText(letter,dx,dy)
        ctx.restore()
        cursor+=size+(i===1||i===5?7:11)
      }
      stroke('M366 115 Q500 104 690 113 Q520 111 420 121','#ffbb08',6.6)
      stroke('M378 112 Q510 104 676 116','#ffbf19',3)
      stroke('M741 31 l17 -20 M748 46 l25 -8 M748 63 l19 6',blue,6.5)
      grain=1.12
      wobble=.56
    } else if (kind === 'brand') {
      crayon(16,47,.65,.31,'#ff4838','#ff8b75','#bc2927',true)
      stroke('M16 47 Q-1 53 7 55 Q15 57 38 51 L20 60',red,3.3)
      stroke('M12 19 l-5 -8 M20 14 l-2 -8',yellow,3)
      wobble=.21
      grain=.72
    } else if (kind==='sun') {
      for(let i=0;i<13;i++) {
        const a=Math.PI*2*i/13
        const l=57+rand()*15
        stroke('M'+(84+Math.cos(a)*51)+' '+(80+Math.sin(a)*51)+' L'+(84+Math.cos(a)*l)+' '+(80+Math.sin(a)*l),i%3===0?'#ff9510':yellow,6.7)
      }
      colorIn(oval(84,80,42,41),'#ffce19',[39,34,98,94],-.83,8,.58)
      stroke('M86 37 Q121 40 126 73 C130 104 103 128 72 119 C31 114 30 43 82 37Z',yellow,5)
      smile(84,78,1)
      wobble=.65
    } else if (kind==='cloud') {
      const d='M35 89 C-3 86 2 40 36 42 C27 15 73 -2 88 27 C103 3 139 16 136 43 C176 27 185 82 155 88 Q138 96 109 91 Q98 99 62 94 Q40 98 32 88Z'
      colorIn(d,'#a8dafa',[0,0,183,120],-.5,11,.12)
      stroke(d,'#60afe5',5.5)
      smile(85,55,1)
      stroke('M46 44 Q41 31 59 23 M112 29 Q125 27 126 41','#fffffb',6)
      wobble=.52
    } else if(kind==='heart'||kind==='love') {
      if(kind==='love')ctx.scale(.5,.5)
      const path='M42 73 Q20 55 11 38 Q-1 12 19 9 Q34 6 42 30 C66 -21 113 18 42 73Z'
      if(kind==='heart')colorIn(path,'#fd6055',[3,0,85,80],-.87,8,.19)
      stroke(path,red,7)
      wobble=.62
    } else if(kind==='stars') {
      stroke('M36 7 L45 32 L70 39 L47 49 L40 75 L30 49 L8 41 L29 33Z','#ffb80c',6)
      stroke('M84 60 Q85 76 99 80 Q85 82 81 100 Q80 88 66 82 Q80 79 84 60Z','#ffbd0c',5.5)
    } else if(kind==='flowers') {
      flower(56,58,1,'#fc5647',-.09)
      flower(127,97,.64,'#5599ee',.19)
      stroke('M9 172 Q33 165 60 171 Q115 176 159 164 M34 179 Q95 174 129 180','#7abd43',5,.84)
      stroke('M27 167 l-12 -13 M36 166 l-2 -18 M143 163 l12 -17 M141 161 l-1 -15',green,5)
      wobble=.63
    } else if(kind==='sticks') {
      stroke('M94 25 Q69 26 79 46 Q94 66 124 44 M102 14 Q81 9 67 21 T64 43','#fa4c45',4,.79)
      stroke('M61 93 Q10 107 20 135 Q26 150 49 138 Q58 133 51 130 Q40 128 32 156 Q30 166 58 171',blue,4.9,.87)
      crayon(226,75,-1.15,.94,'#fb4c3b','#ff978a','#ae342a')
      crayon(168,163,-.89,1.03,'#2473e8','#87bef5','#194caa')
      crayon(206,187,-1.49,.75,'#ffbc14','#ffdf67','#ce7d12')
      wobble=.43
    } else if(kind==='arrow') {
      stroke('M9 57 Q26 29 66 37 Q103 41 127 63 M104 61 L130 66 L125 40',ink,6.3)
      stroke('M14 55 Q51 8 120 60',ink,2.2,.79)
      wobble=.43
      grain=.92
    } else if(kind==='curl') {
      stroke('M6 30 C32 -12 48 10 35 21 C19 31 25 -12 62 26 M51 27 L63 28 L61 16',ink,2.8)
      grain=.6
      wobble=.24
    } else if(kind==='soft' || kind==='vivid') {
      const [outer,middle,inner]=kind==='soft' ? ['#cf9483','#efcb7b','#89adc6'] : [red,yellow,blue]
      ctx.translate(2,3);ctx.scale(.94,.94)
      stroke('M6 46 C6 5 61 3 62 45',outer,8.8)
      stroke('M15 46 C15 16 51 14 53 46',middle,8.5)
      stroke('M24 46 C24 29 43 26 44 46',inner,8)
      grain=.5
      wobble=.48
    } else if(kind==='neat' || kind==='wonky') {
      const wonky=kind==='wonky'
      const path=wonky ? 'M5 30 Q2 4 29 10 C43 3 72 27 60 45 Q52 58 24 50 Q2 48 5 30Z' : oval(34,31,25,25)
      colorIn(path,wonky?'#ffcd40':'#ffe38c',[4,6,60,51],-.8,6,.68)
      stroke(path,ink,wonky?3.8:3.2)
      if(wonky) {
        flat(oval(14,26,2.8,3),ink)
        flat(oval(52,34,2.7,3),ink)
        stroke('M29 31 q0 6 6 2',ink,3.1)
        stroke('M11 34 l5 1 M47 41 l6 2','#f77453',5)
      } else smile(34,29,.59)
      grain=.62
      wobble=wonky ? .48 : .22
    } else if(kind==='blue') {
      ctx.translate(3,3);ctx.scale(.98,.95)
      const d='M42 6 Q135 3 248 7 Q287 6 289 39 Q292 74 252 77 Q174 79 44 77 Q6 78 7 41 Q8 9 42 6Z'
      colorIn(d,'#2063de',[0,0,296,84],-.29,7,.95)
      stroke(d,'#1f61df',5)
      stroke('M9 33 Q17 -1 64 7 M260 7 Q299 18 289 53 M236 79 L105 77','#3373e4',3.9)
      wobble=.62
      grain=.46
    }
    finish(ctx,seed,{scale,wobble,grain,transparent:true})
  }
}
decoratePage()
