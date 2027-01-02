// Convert photo features to model inputs, then lay wax over the generated paths.
// This factory is shared by the file:// page worker and the offline skill.
function LittleImagine() {
  const painter=LittleCrayon()
  const {sample,portrait,features,closeup,subjectMask,simplify,palette,pigment,contours}=painter.photo
  const {roundLoop,brush,tones}=painter
  const limit=(x,min=-1,max=1)=>Math.max(min,Math.min(max,x))
  const mix=(a,b,t)=>a+(b-a)*t
  const rgb=c=>'rgb('+c.map(Math.round).join(',')+')'
  const mid=points=>[0,1].map(k=>points.reduce((v,p)=>v+p[k],0)/points.length)
  function bounds(points) {
    let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
    for(const [x,y] of points) {l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
    return [l,t,r-l,b-t]
  }

  function animalInput(image,analysis,detail,seed,subject) {
    const src=sample(image,184), {w,h,colors}=src
    // On a manual correction reuse the original foreground. If segmentation
    // found nothing, sample the center of the photo and the user's chosen kind.
    let fg=analysis?.subject ? subjectMask(src,analysis) : null
    if(!fg || fg.indices.length<32) {
      const mask=new Uint8Array(w*h), indices=[]
      const x0=Math.floor(w*.18),y0=Math.floor(h*.09),x1=w-x0,y1=h-y0
      for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++) {
        mask[y*w+x]=1
        indices.push(y*w+x)
      }
      fg={mask,x0,x1,y0,y1,indices}
    }
    const {mask,x0,x1,y0,y1,indices}=fg
    const dog=subject===12,cat=subject===8,bird=subject===3
    const f=portrait(src), bw=x1-x0, bh=y1-y0
    const at=(u,v)=>mask[limit(Math.floor(v),0,h-1)*w+limit(Math.floor(u),0,w-1)]
    const faceOK=!bird && f.detected && at(f.mx*w,f.my*h) && f.my*h<y0+bh*.8
    const part=indices.filter(i=>i/w<y0+bh*.49)
    const center=ids=>ids.reduce((s,i)=>s+i%w,0)/Math.max(1,ids.length)
    const average=center(indices)
    const eye=bird && features(src).find(p=>p.y<y0+bh*.49 && p.contrast>55 && at(p.x,p.y))
    const cx=eye?eye.x:faceOK?f.mx*w:part.length?center(part):average
    const cy=eye?eye.y:faceOK?f.my*h:y0+.35*bh
    const lean=limit((cx-average)/bw*3.3)
    const mirror=bird ? lean<0 : lean<-.15
    const sign=mirror?-1:1
    const aspect=limit((bw/bh-.93)*1.56)
    const eyeSpan=faceOK?f.span*w/bw:.3
    const tilt=faceOK?limit(f.angle/.35):0
    const scale=limit((eyeSpan-.28)*3.8+(50-detail)*.019)
    // A visible dip between two peaks is more reliable than color alone
    // when a dog's ears stand up. Ignore the gap above someone else's head.
    const top=part.filter(i=>i/w<y0+bh*.145)
    const peaks=top.filter(i=>i%w<cx-bw*.075).length>3 &&
      top.filter(i=>i%w>cx+bw*.075).length>3 &&
      top.filter(i=>Math.abs(i%w-cx)<bw*.045).length<top.length*.075
    const stand=cat || (dog && (peaks || (faceOK && f.pointed && Math.abs(f.y-.67)<.25)))
    const roll=painter.random(Math.imul(seed,65537)+Math.round(cx*cy))()
    const gesture=bird?0:roll<.215?-1:roll>.785?1:0
    const hints=[dog?4:0,cat?4:0,bird?4:0,stand?2:-2,
      faceOK?limit(f.x*3.2)*sign*2:lean*sign,tilt*3*sign,
      aspect*2,scale*2,gesture*3,lean*sign*2,
      limit((eyeSpan-.28)*4)*2,faceOK?limit((f.y-.72)*2.8)*2:0]
    // Use the actual fur or feather colors, excluding the background, even
    // if eye detection was inconclusive. Avoid copying a grass-colored ear.
    const histogram=new Uint32Array(256)
    function patch(ids,fallback) {
      if(!ids.length) return fallback
      return [0,1,2].map(k=>{
        histogram.fill(0)
        for(const i of ids) histogram[Math.round(colors[i][k])]++
        let rank=ids.length>>1, value=0
        while(rank>=histogram[value]) rank-=histogram[value++]
        return value
      })
    }
    const main=patch(indices)
    const crown=patch(indices.filter(i=>i/w<cy && Math.abs(i%w-cx)<bw*.25),main)
    const ear=patch(part.filter(i=>Math.abs(i%w-cx)>bw*.18),crown)
    const shade=patch(indices.filter(i=>i/w>y0+.48*bh && i/w<y0+.84*bh),main)
    const info={hints,gesture,cat,bird,stand,mirror,main,shade,ear,pink:faceOK && f.pink>2}
    if(bird) return {...info,coat:crown}

    // Use *areas* of fur, not individual dark pixels from the eyes or nose.
    // Measure in photo space, independently of the new pose and the seed.
    const radius=faceOK ? limit(f.span*w,bw*.16,bw*.47) : Math.min(bw*.4,bh*.37)
    function zone(x,y,rx,ry) {
      const ids=indices.filter(i=>Math.abs((i%w-cx)/radius-x)<rx &&
        Math.abs((Math.floor(i/w)-cy)/radius-y)<ry)
      return ids.length>radius*radius*rx*ry ? patch(ids) : crown
    }
    const bridge=zone(0,-.31,.14,.39), chin=zone(0,.44,.53,.31)
    const sides=[-1,1].map(side=>zone(side*.58,-.12,.28,.49))
    const light=([r,g,b])=>(r+2*g+b)/4
    const warm=indices.filter(i=>{
      const [r,g,b]=colors[i]
      return r>g+19 && g>b+14 && r>100
    })
    const pale=indices.filter(i=>Math.min(...colors[i])>153 && Math.max(...colors[i])-Math.min(...colors[i])<48)
    const paleShare=pale.length/indices.length
    const darkShare=indices.filter(i=>src.lum[i]<76).length/indices.length
    const ginger=warm.length>indices.length*.18 && darkShare<.53
    const coat=ginger ? patch(warm) : paleShare>.52 ? patch(pale) :
      darkShare>.68 ? main : crown
    const dark=light(coat)<82
    // A white blaze, one contrasting eye patch and a dark muzzle are different
    // markings. Do not give every black pet a white face or every cat stripes.
    const blaze=light(bridge)>158 && light(bridge)>Math.max(...sides.map(light))+37
    const maskColor=!info.pink && light(chin)<85 && light(chin)+53<light(coat) && darkShare>.12 ? fur(chin) : null
    const sideGap=light(sides[1])-light(sides[0])
    const spot=faceOK && !maskColor && !dark && darkShare>.08 && Math.abs(sideGap)>59 &&
      Math.min(...sides.map(light))+35<light(coat) ? Math.sign(sideGap) : 0
    const tabby=cat && !dark && !maskColor && (ginger || (darkShare>.12 && paleShare<.2 && light(coat)<158))
    return {...info,coat,blaze,tabby,maskColor,spot,spotColor:fur(sides[spot===1?0:1]),
      solidDark:dark && paleShare<.075 && darkShare>.5,
      whiteBib:(paleShare>.14 || dark) && light(shade)>light(coat)+37}
  }

  function fur([r,g,b],bird=false) {
    const light=.3*r+.6*g+.1*b
    if(light<54) return '#494651'
    if(light<81 && r-b<31) return '#686675'
    if(light>165 && r-b<45) return '#fff2d6'
    if(bird && g-b>29 && r>g-5 && r-g<68) return '#ffce34'
    if(bird && Math.max(r,g,b)-Math.min(r,g,b)>55 && r<b+20) return rgb(pigment([r,g,b]))
    if(r>b+27 && r>g+8) {
      if(light<93) return '#935833'
      if(r-b<52) return light<144?'#b6815c':'#e9b77b'
      if(r-b<72 || light<105) return '#d88440'
      return r>199 && g>149 ? '#ffb64d' : '#f69538'
    }
    return light>128?'#c2bbba':'#8d8484'
  }

  function garden(ctx,seed,w,h,ground=h*.883,subjectWidth=0) {
    const {stroke,flat,colorIn,oval,rand}=brush(ctx,seed+321)
    const margin=subjectWidth ? Math.min(w*.5-55,subjectWidth*.5+57) : 0
    for(let i=0;i<66;i++) {
      const x=w*.5+(rand()-.5)*Math.min(w*.72,615)
      const y=ground+29*rand()-Math.abs(x-w/2)*.037
      stroke('M'+(x-31)+' '+y+' l'+(27+rand()*61)+' '+(-4-rand()*21),
        ['#9ac939','#5cbb57','#bddc3b','#76b348'][i%4],7+rand()*11,.4+rand()*.43)
    }
    for(const side of [-1,1]) {
      ctx.save()
      ctx.translate(w/2+side*Math.max(margin,Math.min(.378*w,308)),ground-16-rand()*9)
      ctx.rotate(.21*side)
      if(side===-1) {
        stroke('M0 6 Q-8 -25 0 -61 M-2 -11 Q-39 -23 -31 -35 Q-14 -40 -2 -11 M-4 -10 Q22 -42 31 -26 Q30 -17 -4 -10','#40964c',6)
        ctx.translate(0,-68)
        const petals=rand()>.5?'#fc6553':'#ffb521'
        for(let j=0;j<5;j++){
          ctx.rotate(1.257)
          colorIn(oval(0,-16,10,13),petals,[-14,-31,28,28],1,7)
          stroke(oval(0,-16,10,13),petals,4)
        }
        flat(oval(0,0,10,11),'#ffdc35')
      } else {
        stroke('M-28 8 l-21 -34 M-20 4 L-25 -39 M-9 0 L0 -21 M8 -4 L17 -47 M18 -6 L46 -26','#73b939',8)
      }
      ctx.restore()
    }
    ctx.save()
    ctx.translate(w/2+Math.max(margin,Math.min(.364*w,320)),h*.22)
    ctx.rotate(.3*rand())
    stroke('M0 34 C-59 5 -40 -37 -8 -11 C24 -60 70 -9 0 34 Z','#fa424f',8)
    ctx.restore()
    ctx.save()
    ctx.translate(w/2-Math.max(margin,Math.min(.36*w,319)),h*.295)
    stroke('M0 -38 L10 -9 L37 -3 L11 8 L3 35 L-8 9 L-34 3 L-9 -8 Z M34 -57 l0 29 M20 -41 l27 -3','#ffb313',7)
    ctx.translate(1,h*.17)
    stroke('M0 0 l-27 -14 M14 -17 l-14 -27 M-2 19 l-26 4','#418df5',6)
    ctx.restore()
  }

  function heart(ctx,pen,x,y,size,angle=0) {
    ctx.save()
    ctx.translate(x,y)
    ctx.rotate(angle)
    ctx.scale(size/100,size/100)
    const path='M-1 46 C-21 31 -66 -2 -45 -31 Q-27 -54 -1 -24 C22 -60 61 -35 46 -4 Q37 19 -1 46 Z'
    pen.colorIn(path,'#ff4b65',[-54,-50,108,100],-.71,8,.74)
    pen.stroke(path,'#b32944',5)
    pen.stroke('M-35 -12 Q-34 -23 -24 -25','#fff2dc',6)
    ctx.restore()
  }

  // Keep emotion marks separate from the garden and from the pet's strokes.
  function accents(ctx,seed,reaction,w,h,side,rim,silhouette) {
    const pen=brush(ctx,seed+331), {stroke,flat,oval}=pen
    // Find an empty corner. A tilted ear or a chimney can occupy the usual one.
    const unit=ctx.canvas.width/w
    let best=-Infinity, position
    for(const sign of [side,-side]) for(const u of [.36,.4,.31,.24]) for(const v of [.23,.11,.34,.45]) {
      const x=w*.5+sign*Math.min(w*u,400), y=h*.5-Math.min(h*(.5-v),332)
      if(silhouette && ctx.isPointInPath(silhouette,x*unit,y*unit)) continue
      let room=Infinity
      for(const [a,b] of rim) room=Math.min(room,Math.hypot(x-a,y-b))
      const score=Math.min(room,109)-Math.abs(u-.36)*130-Math.abs(v-.23)*90-(sign!==side?22:0)
      if(score>best) {best=score;position=[x,y,sign,limit(room/105,.4,1)]}
    }
    if(!position) return
    const [x,y,sign,k]=position
    ctx.save()
    ctx.translate(x,y)
    ctx.scale(k,k)
    if(reaction==='love') {
      heart(ctx,pen,0,9,80,sign*.23)
      heart(ctx,pen,-sign*54,-43,39,-sign*.22)
    } else if(reaction==='wave') {
      ctx.scale(sign,1)
      stroke('M-26 21 Q-5 -1 -20 -34 M-6 36 Q27 -3 4 -49','#4286e9',10)
    } else if(reaction==='sleepy') {
      ctx.rotate(-.15)
      stroke('M-49 17 L-16 14 L-49 46 L-16 45 M-6 -43 L40 -47 L-3 -4 L42 -7','#6559bf',9)
    } else if(reaction==='wow') {
      ctx.rotate(sign*.21)
      stroke('M-15 -41 L-11 9 M19 -56 L12 5','#f4523b',15)
      flat(oval(-11,31,9,10),'#f4523b')
      flat(oval(10,27,9,10),'#f4523b')
    }
    ctx.restore()
  }

  // Pull an outlying limb just far enough into its parent to survive the
  // smoothing of both paths. Keep the original tilt and length of each limb.
  function attach(part,parent) {
    const [cx,cy]=mid(parent), [,,w,h]=bounds(parent)
    let nearest=Infinity, anchor
    for(const point of part) {
      const d=Math.hypot((point[0]-cx)/w,(point[1]-cy)/h)
      if(d<.4) return
      if(d<nearest) {nearest=d;anchor=point}
    }
    const dx=(cx-anchor[0])*(1-.4/nearest), dy=(cy-anchor[1])*(1-.4/nearest)
    for(const p of part) {p[0]+=dx;p[1]+=dy}
  }

  // The network emits whole closed strokes in one shared coordinate frame.
  // The renderer supplies pigment, pencil pressure, facial marks and paper.
  function character(ctx,points,info,seed,decorate,detail,pen,wax,reaction,sticker) {
    const {cat,bird,stand,mirror,pink}=info
    const wave=reaction==='wave', love=reaction==='love', sleepy=reaction==='sleepy', wow=reaction==='wow'
    const {stroke,flat,colorIn:coloring,oval}=brush(ctx,seed+21)
    // Fur, feathers and cream take companion crayons; ink, cheeks and the
    // garden keep their own colors.
    const colorIn=(path,color,box,angle,size,base)=>{
      const [body,tone]=wax(color)
      coloring(path,body,box,angle,size,base,tone)
    }
    // Changing hatching density must not randomly switch expressions.
    const expression=painter.random(Math.imul(seed,31337)+251)
    const unit=Math.min(ctx.canvas.width/800,ctx.canvas.height/600)
    const w=ctx.canvas.width/unit,h=ctx.canvas.height/unit
    const ink='#422f2a',dark='#2b2222',rose='#ff716b'
    const coat=fur(info.coat,bird)
    const cream=info.solidDark?'#86818b':coat==='#fff2d6'?'#fffaf0':'#fff3ce'
    const feather=fur(info.shade,bird)
    const base=bird ? fur(info.main,true):info.whiteBib ? feather : coat
    const stripes=info.coat[0]-info.coat[2]>30?'#a95729':'#5a5155'
    const coords=Array.from({length:108},(_,i)=>[points[i*2],points[i*2+1]])
    // Keep the raised paw clear of the tail. Re-anchor outlying bird heads
    // as a group so the beak, crest and eyes stay in the same coordinate frame.
    if(info.gesture===-1 && (wave || reaction==='auto')) {
      for(const p of coords.slice(76,88)) p[0]*=-1
    }
    if(bird) {
      const [hx,hy]=mid(coords.slice(0,16)), [bx,by]=mid(coords.slice(16,28))
      const [, ,headWidth,headHeight]=bounds(coords.slice(0,16))
      const factor=Math.min(1,.95/Math.hypot((hx-bx)/(.43+headWidth*.46),(hy-by)/(.32+headHeight*.46)))
      for(const p of [...coords.slice(0,16),...coords.slice(28,44),...coords.slice(88,100)]) {
        p[0]+=(bx-hx)*(1-factor)
        p[1]+=(by-hy)*(1-factor)
      }
    }
    const belly=coords.slice(16,28)
    for(const i of [44,52]) attach(coords.slice(i,i+8),!bird && sleepy ? coords.slice(0,16) : belly)
    if(!bird) for(const i of [60,68]) attach(coords.slice(i,i+8),belly)
    attach(coords.slice(76,88),belly)
    const [x0,y0,bw,bh]=bounds(coords)
    if(bw<.6 || bh<.75) throw Error('Degenerate character')
    const scale=Math.min(w*(sticker ? .78 : .68)/bw,h*(sticker ? .78 : .83)/bh)
    const pts=coords.map(([x,y])=>[w*.5+(x-x0-bw/2)*scale*(mirror?-1:1),h*.486+(y-y0-bh/2)*scale])
    const head=pts.slice(0,16),body=pts.slice(16,28),ears=[pts.slice(28,36),pts.slice(36,44)]
    const arms=[pts.slice(44,52),pts.slice(52,60)], feet=[pts.slice(60,68),pts.slice(68,76)]
    const tail=pts.slice(76,88),muzzle=pts.slice(88,96),bib=pts.slice(100)
    const [left,right,nose,mouth]=pts.slice(96,100)
    const line=limit((8.7-detail*.023)*pen.pressure,4,13), direction=mirror?-1:1
    const ring=(list,c,weight=line,s=12,angle=-.64)=>{
      const p=roundLoop(list)
      colorIn(p,c,bounds(list),angle,s*pen.wax,limit(.68-.17*pen.shortcut,.26,.68))
      if(weight) stroke(p,ink,weight)
      return p
    }
    const inside=(list,factor,origin=mid(list))=>list.map(([x,y])=>[mix(origin[0],x,factor),mix(origin[1],y,factor)])
    ctx.save()
    ctx.scale(unit,unit)
    const baseline=bird ? Math.max(...feet.map(f=>mid(f)[1]))+12 :
      Math.max(...feet.flat().map(p=>p[1]))-7
    if(decorate && reaction==='auto' && !sticker) garden(ctx,seed,w,h,baseline,bw*scale)
    const footInk=bird?'#e7782a':ink
    ring(tail,base,line,11,.52)
    if (bird && !sleepy) {
      for(const [x,y] of feet.map(mid)) {
        stroke('M'+x+' '+mid(body)[1]+' L'+x+' '+(y+12)+' l'+direction*29+' -3 M'+x+' '+(y+11)+' l'+direction*16+' 10',footInk,10)
      }
    } else if(!bird) {
      const tip=mid(tail.slice(4,8))
      ctx.save()
      ctx.clip(roundLoop(tail))
      if(info.tabby) {
        for(let j=1;j<=3;j++) {
          const [x,y]=tail[j], [u,v]=tail[11-j]
          stroke('M'+x+' '+y+' L'+u+' '+v,stripes,12,.78)
        }
      }
      flat(oval(...tip,31,36),cream,.87)
      ctx.restore()
    }
    ring(body,base)
    ctx.save()
    ctx.clip(roundLoop(body))
    ring(bib,cream,0,10,.52)
    ctx.restore()
    // The leading paws go over a heart or a chin, the other limbs behind it.
    function frontPaws() {
      if(love) {
        const [[x,y],[u,v]]=arms.map(mid)
        heart(ctx,brush(ctx,seed+48),(x+u)/2,(y+v)/2,Math.hypot(x-u,y-v)*1.36,-.08)
      }
      for(const [i,arm] of arms.entries()) {
        const up=wave && i===(info.gesture<0 ? 0 : 1)
        const p=ring(arm,coat,line*.83,10,1.04)
        const [x,y]=mid(up || wow ? arm.slice(5) : arm.slice(1,4))
        ctx.save()
        ctx.clip(p)
        flat(oval(x,y,27,17),cream,.94)
        if(up || wow) {
          const [u,v]=mid(arm)
          const r=limit(scale*.044,5,11)
          ctx.translate(mix(u,x,.57),mix(v,y,.57))
          ctx.rotate(Math.atan2(y-v,x-u)+Math.PI*.5)
          flat(oval(0,2,r,r*.77),rose)
          for(const j of [-1,0,1]) flat(oval(j*r,-r*(j ? .83 : 1.2),r*.34,r*.44),rose)
        } else if(pen.shortcut<1.6) stroke('M'+(x-5)+' '+(y+1)+' l0 10 M'+(x+5)+' '+(y+1)+' l0 10',ink,3.4)
        ctx.restore()
        stroke(p,ink,line*.62)
      }
    }
    if(!bird) {
      for(const foot of sleepy ? [] : feet) {
        ring(foot,cream,line*.82,8)
        const [x,y]=mid(foot)
        if(pen.shortcut<1.6) stroke('M'+(x-6)+' '+y+' l0 11 M'+(x+7)+' '+y+' l-2 10',ink,4)
      }
      if(reaction==='auto') frontPaws()
    } else {
      const wing=arms[0]
      if(love) {
        const [x,y]=mid(wing)
        heart(ctx,brush(ctx,seed+48),x+direction*scale*.295,y+.033*scale,.53*scale,-.13)
      }
      ring(wing,feather===base?'#f5a638':feather,line*.68,11,.27)
      const [x,y]=mid(wing)
      stroke('M'+x+' '+y+' q14 20 26 0','#a45821',4,.76)
    }
    const earColor=bird?base:cat && info.maskColor ? info.maskColor : stand?coat:fur(info.ear)
    for(const ear of ears) {
      ring(ear,earColor,bird?5:line,11,-1.15)
      if(stand) ring(inside(ear,.53),'#ff9182',0,7)
    }
    const headPath=ring(head,coat,0,15,-.61)
    ctx.save()
    ctx.clip(headPath)
    const [hx,hy]=mid(head)
    const gap=Math.hypot(left[0]-right[0],left[1]-right[1])
    const a=Math.atan2(direction*(right[1]-left[1]),direction*(right[0]-left[0]))
    const factor=limit(gap/163,.69,1.21)
    const [mx,my]=mid(muzzle)
    if(!bird) {
      ctx.save()
      ctx.translate(mx,my)
      ctx.rotate(a)
      ctx.scale(factor,factor)
      if(info.spot) {
        const x=-info.spot*80
        colorIn(oval(x,-58,74,102,info.spot*.24),info.spotColor,[x-90,-176,180,235],-.62,12)
      }
      if(info.tabby) {
        for(const side of [-1,0,1]) {
          const x=side*42+(hx-mx)*.57
          stroke('M'+x+' -224 l'+(-side*11)+' '+(side===0?129:109),stripes,14,.84)
        }
      }
      if(info.blaze) {
        colorIn('M-26 -158 L21 -163 L9 -86 L36 -18 L-24 -12 L-17 -78 Z',cream,[-38,-175,78,183],1.2,10)
      }
      if(!info.solidDark && !info.maskColor) colorIn('M-303 8 Q-181 -61 -128 -21 Q-76 15 -41 -18 Q6 -57 68 -12 Q117 12 168 -28 Q220 -49 295 -23 L272 164 L-275 168Z',
        cream,[-306,-69,610,250],.68,12,.5)
      ctx.restore()
      if(cat && info.maskColor) {
        const mask=oval(hx,hy+gap*.14,gap*.77,gap*.57,a)
        colorIn(mask,info.maskColor,[hx-gap,hy-gap,gap*2,gap*2],-.32,12)
      } else ring(inside(muzzle,info.maskColor?1.36:1.05),info.maskColor || cream,0,8,.54)
    }
    ctx.restore()
    stroke(headPath,ink,line)
    if(bird) {
      ring(muzzle,'#ff8724',line*.77,9)
      const [x,y]=muzzle[2]
      stroke('M'+mx+' '+my+' L'+x+' '+y,'#b84f26',4)
    }
    const eyeRadius=limit((bird?gap*.126:gap*.073),10.5,14)*(reaction==='auto' ? pen.face : Math.max(.93,pen.face)*(wow?1.49:1.14))
    const closed=wave || sleepy || (reaction==='auto' && expression()>.83)
    for(const [j,[x,y]] of [left,right].entries()) {
      if(bird && j===0) continue
      const side=(j?1:-1)*direction, r=eyeRadius*(.88+expression()*.21)
      ctx.save()
      ctx.translate(x,y)
      ctx.rotate(a)
      const dx=bird?-direction*21:side*26*factor,dy=(bird?30:33)*factor
      flat(oval(dx,dy,23*factor,13*factor,.04),rose,.39)
      for(let k=-1;k<=1;k++) stroke('M'+(dx+k*9*factor+4)+' '+(dy-6)+' l-7 13',rose,5.5,.85)
      const contrast=info.solidDark || info.maskColor || info.spot || (bird && info.coat[1]<88)
      if(closed) {
        ctx.save()
        const eyelid=reaction==='auto'?Math.max(.74,pen.face):1.36
        ctx.scale(eyelid,eyelid)
        const lid=sleepy?'M-16 -2 Q-4 11 15 -1':'M-13 4 Q-1 -14 13 4'
        if(contrast) stroke(lid,'#fff6dc',12)
        stroke(lid,dark,7)
        ctx.restore()
      }
      else {
        if(contrast) stroke(oval(0,0,r,r*1.17),'#fff6dc',10)
        flat(oval(0,0,r,r*1.17,-.06),dark)
        stroke(oval(0,0,r,r*1.11),dark,3)
        if(r>8) flat(oval(-r*.26,-r*.31,r*.25,r*.31),'#fffef7')
      }
      if(!cat && !bird && !sleepy) stroke(wow?'M-12 -39 Q-3 -47 9 -39':'M-12 -29 Q-3 -34 9 -29',cream,9)
      if(cat) {
        ctx.scale(side*factor,factor)
        stroke('M53 13 l49 -13 M56 24 l52 4 M52 35 l44 19',ink,4.9)
      }
      ctx.restore()
    }
    if(!bird) {
      ctx.save()
      ctx.translate(...nose)
      ctx.rotate(a)
      const muzzleScale=factor*Math.max(reaction!=='auto' ? .87 : cat ? .61 : .52,pen.face)
      ctx.scale(muzzleScale,muzzleScale)
      const lip=limit(Math.hypot(nose[0]-mouth[0],nose[1]-mouth[1])/factor,16,30)
      stroke('M0 3 L0 '+lip,dark,5.5)
      ctx.save()
      ctx.translate(0,lip)
      if(wow) {
        flat(oval(0,11,14,19),dark)
        flat(oval(0,20,8,6),'#ff8291')
      } else if(wave || (pink && reaction==='auto')) {
        flat('M-32 -2 Q-1 11 35 -4 Q31 37 3 37 Q-28 35 -32 -2Z',dark)
        const tongue='M-18 15 Q0 8 20 16 Q22 47 1 49 Q-18 49 -18 15Z'
        coloring(tongue,'#ff7880',[-23,7,47,52],1,7)
        stroke(tongue,ink,4.7)
        stroke('M0 16 L-1 30','#d74c54',3)
      }
      if(!wow) stroke(sleepy?'M-17 -1 Q-8 6 0 -1 Q9 6 16 -1':'M-35 -4 Q-18 14 0 -1 Q18 13 34 -5',dark,6)
      ctx.restore()
      const snout=cat?'M-11 -3 Q-4 -8 12 -4 Q13 0 1 8 Q-5 8 -11 -3Z':
        'M-20 -8 Q-14 -15 8 -13 Q30 -13 16 3 Q0 23 -14 6 Q-22 -1 -20 -8Z'
      if(info.maskColor) stroke(snout,'#fff3ce',10)
      flat(snout,cat?'#eb726b':dark)
      stroke(snout,dark,cat?3:5)
      if(!cat) stroke('M-11 -6 l7 -1','#fff2db',3)
      ctx.restore()
    }
    if(!bird && reaction!=='auto') frontPaws()
    if(decorate && reaction!=='auto') {
      const side=wave ? (bird || info.gesture<0 ? -1 : 1) : sleepy ? -1 : 1
      accents(ctx,seed,reaction,w,h,direction*side,pts)
    }
    ctx.restore()
  }

  // For everything else, condition the contour model on equidistant points
  // around large color islands. Small marks stay tied to their photo locations.
  function sceneInput(image,analysis,detail,isolate) {
    const person=analysis?.subject===15
    const src=sample(image,Math.round((person?172:121)+detail*1.35))
    const {w,h}=src
    const focus=isolate && analysis?.subject ? subjectMask(src,analysis) : null
    const isolated=Boolean(focus && focus.indices.length>48)
    const ids=isolated ? focus.indices : Array.from({length:w*h},(_,i)=>i)
    const clean=simplify(src,person?1:detail<30?4:2)
    const {labels,centers}=palette(ids.map(i=>clean[i]),Math.round((person?14:8)+detail*.18))
    const grid=new Uint8Array(w*h)
    for(let i=0;i<ids.length;i++) grid[ids[i]]=labels[i]+1
    for(let pass=0;pass<(person?1:2);pass++) {
      const before=grid.slice()
      const counts=new Uint8Array(centers.length+1)
      for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++) {
        const p=y*w+x
        if(!before[p]) continue
        counts.fill(0)
        let best=before[p]
        for(let j=p-w;j<=p+w;j+=w) for(let k=j-1;k<=j+1;k++) {
          const id=before[k]
          if(id && ++counts[id]>counts[best]) best=id
        }
        if(counts[best]>=5 && counts[before[p]]<3) grid[p]=best
      }
    }
    const shapes=[], layers=centers.map(()=>[]), outline=[]
    function add(points,id,silhouette) {
      let area=0
      for(let j=0;j<points.length;j++) {
        const [x,y]=points[j], [u,v]=points[(j+1)%points.length]
        area+=(x*v-y*u)*.5
      }
      // Keep negative-winding rings so handles, windows and gaps between
      // limbs stay open. Only the largest shapes condition the generator.
      if(Math.abs(area)<(person ? 2 : 4)) return
      const rings=silhouette?outline:layers[id]
      rings.push(points)
      if(area<0) return
      const [x,y,dx,dy]=bounds(points)
      const cx=x+dx/2, cy=y+dy/2, r=Math.max(dx,dy)/2
      const xy=i=>points[Math.floor(i*points.length/32)]
      const control=[]
      for(let i=0;i<32;i++) {
        const p=xy(i)
        control.push((p[0]-cx)/r*1.8,(p[1]-cy)/r*1.8)
      }
      const amount=2-detail*.04
      control.push(amount,amount,amount,amount)
      const touches=x===0 || y===0 || x+dx===w || y+dy===h
      shapes.push({points,area,r,control,silhouette,touches,color:id})
    }
    if(isolated) {
      for(const loop of contours(focus.mask,w,h,2)) add(loop,0,true)
    }
    for(let i=0;i<centers.length;i++) {
      for(const loop of contours(grid,w,h,i+1)) add(loop,i,false)
    }
    const order=shapes.sort((a,b)=>b.area-a.area).slice(0,120)
    if(!order.length) throw Error('No visible color regions')
    const box=isolated?[focus.x0,focus.y0,focus.x1-focus.x0,focus.y1-focus.y0]:[0,0,w,h]
    const colors=centers.map(c=>{
      // Near-neutral shadows readily turn green when their saturation is
      // exaggerated. Keep warm grays while allowing saturated wax elsewhere.
      const neutral=Math.max(...c)-Math.min(...c)<29
      const amount=person ? .46 : neutral ? .33 : 1
      return pigment(c).map((v,i)=>mix(c[i],v,amount))
    })
    const info={order,box,isolated,w,h,colors,layers,outline,grid,clean,person}
    const mask=focus || (person ? subjectMask(src,analysis) : null)
    const focal=landmark({...info,shapes:order},mask)
    if(person && mask && focal.r>=7) info.marks=portraitMarks(src,focal,mask.mask)
    return {...info,kind:temperament(info,isolate ? analysis?.subject : 0),focal}
  }

  // A person's expression often fits in a few pixels. Pick out actual narrow
  // lines and highlights before palette merging, including tilted smiles and
  // glasses. Requiring contrast on opposite sides avoids tracing a hard shadow.
  function portraitMarks({w,h,lum,colors},head,mask) {
    const step=limit(Math.round(head.r*.14),2,8), diag=Math.max(1,Math.round(step*.7))
    const offsets=[step,step*w,diag*(w-1),diag*(w+1)]
    const marks=[]
    for(let y=step;y<h-step;y++) for(let x=step;x<w-step;x++) {
      const p=y*w+x
      if(!mask[p]) continue
      const dist=Math.hypot((x-head.x)/head.r,(y-head.y-head.r*.25)/(head.r*1.25))
      if(dist>1.18) continue
      const influence=limit((1.18-dist)*3,0,1)
      const [r,g,b]=colors[p], v=lum[p]
      let dark=0,bright=0
      for(const step of offsets) {
        const a=lum[p-step]-v, b=lum[p+step]-v
        dark=Math.max(dark,Math.min(a,b))
        bright=Math.max(bright,Math.min(-a,-b))
      }
      const red=(r-g)+.9*(b-g)
      const shadow=limit((dark-13)/62,0,1), light=limit((bright-19)/68,0,1)*limit((v-105)/95,0,1)
      const blush=limit((red-36)/57,0,1)
      const strength=Math.max(shadow,light,blush)*influence
      if(strength<.12) continue
      const color=shadow>=Math.max(light,blush)?rgb([r*.79,g*.74,b*.77]):
        light>blush?rgb(colors[p].map(n=>mix(n,255,.3))):rgb([r,g*.9,b])
      marks.push({x:x+.5,y:y+.5,strength,color})
    }
    return marks
  }

  function neighbors(i,w) {
    const x=i%w
    return [i-w,i+w,x ? i-1 : -1,x<w-1 ? i+1 : -1]
  }

  // The largest group of touching pixels.
  function largest(indices,w) {
    const rest=new Set(indices)
    let best=[]
    for(const start of indices) {
      if(!rest.delete(start)) continue
      const group=[start]
      for(let k=0;k<group.length;k++) {
        for(const j of neighbors(group[k],w)) if(rest.delete(j)) group.push(j)
      }
      if(group.length>best.length) best=group
    }
    return best
  }

  // A faint, long object alongside a compact one can end up in the same
  // saliency mask. Keep the main character for faces only. A photo, explicit
  // alpha, named subject or request for the original outline stays intact.
  function primaryObject(analysis) {
    if(analysis?.source!=='saliency' || analysis.subject!==21 || analysis.full) return analysis
    const {side,labels,confidence}=analysis
    const ids=[]
    for(let i=0;i<labels.length;i++) if(labels[i]) ids.push(i)
    // Reject narrow bridges in the high-confidence interior (p >= .98).
    // Grow three radii through foreground only, one to recover the rim
    // and two to keep fine details just beyond the confident region.
    const r=Math.round(Math.sqrt(ids.length)*.04)
    if(r<2) return analysis
    const strong=i=>labels[i] && confidence[i]>=245
    const core=largest(ids.filter(i=>strong(i) && i%side>=r && i%side<side-r &&
      strong(i-r) && strong(i+r) && strong(i-r*side) && strong(i+r*side)),side)
    if(core.length<ids.length*.3) return analysis
    const keep=new Uint8Array(labels.length)
    for(const p of core) keep[p]=21
    let start=0
    for(let step=0;step<3*r;step++) {
      const end=core.length
      for(let k=start;k<end;k++) for(const j of neighbors(core[k],side)) {
        if(labels[j] && !keep[j]) {keep[j]=21;core.push(j)}
      }
      start=end
    }
    if(core.length<ids.length*.65 || core.length>ids.length*.9) return analysis
    const extra=largest(ids.filter(i=>!keep[i]),side)
    if(extra.length<ids.length*.09 || extra.filter(strong).length>extra.length*.5) return analysis
    // It must extend along most of the body but join it only near one end.
    // A stem projects outwards. A handle usually attaches at both ends.
    const box=part=>bounds(part.map(i=>[i%side,Math.floor(i/side)]))
    const body=box(core), ext=box(extra), axis=ext[2]>ext[3]?0:1, length=ext[axis+2]
    const left=ext[axis],right=left+length
    if(extra.length>length*length*.16 || core.length<body[2]*body[3]*.45 ||
      Math.min(right,body[axis]+body[axis+2])-Math.max(left,body[axis])<body[axis+2]*.65) return analysis
    const join=extra.filter(i=>neighbors(i,side).some(j=>keep[j]))
    if(join.length) {
      const edge=box(join)
      if(edge[axis]<right-length/3 && edge[axis]+edge[axis+2]>left+length/3) return analysis
    }
    return {...analysis,labels:keep,coverage:core.length/labels.length}
  }

  // The part a child would remember: a lens, a strawberry, a person's head.
  // Look for a compact island whose color stands out from the whole picture.
  function landmark(info,mask) {
    const {w,h,box,shapes,colors,grid}=info
    if(info.person && mask) {
      // One head, never the gap between two people. Look higher up while
      // shoulders still join what is below the cut into something wide.
      const body=largest(mask.indices,w)
      const [x,y,dx,dy]=bounds(body.map(i=>[i%w,Math.floor(i/w)]))
      let head=[]
      for(const part of [.42,.32,.22,.14]) {
        const above=largest(body.filter(i=>i/w<y+Math.min(dy,dx*1.1)*part),w)
        if(!above.length) break
        head=above
        const [,,a,b]=bounds(head.map(i=>[i%w,Math.floor(i/w)]))
        if(a<b*1.6) break
      }
      if(head.length) return {x:head.reduce((v,i)=>v+i%w,0)/head.length,
        y:head.reduce((v,i)=>v+Math.floor(i/w),0)/head.length,r:Math.sqrt(head.length/Math.PI)}
    }
    const total=[0,0,0]
    let count=0
    for(const id of grid) if(id) {count++; for(let k=0;k<3;k++) total[k]+=colors[id-1][k]}
    let best=0, found={x:box[0]+box[2]/2,y:box[1]+box[3]*.36,r:Math.min(box[2],box[3])*.22}
    for(const {points,area,color,silhouette} of shapes) {
      if(silhouette || area<count*.012 || area>count*.32) continue
      const [x,y,dx,dy]=bounds(points)
      if(!info.isolated && (x<=1 || y<=1 || x+dx>=w-1 || y+dy>=h-1)) continue
      const contrast=Math.hypot(...colors[color].map((v,k)=>v-total[k]/count))
      const score=contrast*Math.sqrt(area)*area/(dx*dy)*Math.min(dx/dy,dy/dx)**.5
      if(score>best) {best=score; found={x:x+dx/2,y:y+dy/2,r:Math.sqrt(area/Math.PI)}}
    }
    return found
  }

  // Most things have no name, so the silhouette picks a temperament and a DeepLab
  // class only refines it. w and h are proportions at the cutest point, base is
  // the width of the foot, and grow is how far a landmark swells there and at 100%.
  const temperaments={
    compact:{w:1.04,h:.96, base:.88,lean:1,  round:1, grow:[.2,.82]},
    tall:   {w:1.22,h:.8,  base:.92,lean:.8, round:1, grow:[.2,.82]},
    wide:   {w:.88, h:1.12,base:.88,lean:.8, round:1, grow:[.2,.82]},
    vehicle:{w:.84, h:1.1, base:1,  lean:.6, round:1, grow:[.2,.7]},
    thin:   {w:1,   h:.94, base:1,  lean:1.4,round:0, grow:[.06,.18]},
    plant:  {w:1.04,h:.94, base:.8, lean:1,  round:.6,grow:[.2,.82]},
    person: {w:1,   h:1,   base:1,  lean:.6, round:0, grow:[.2,.4]},
    scene:  {w:1,   h:1,   base:1,  lean:0,  round:0, grow:[.2,.7]}
  }
  function temperament(info,subject) {
    const [,,bw,bh]=info.box
    if(info.person) return 'person'
    if(!info.isolated) return 'scene'
    if(subject===16) return 'plant'
    let area=0
    for(const ring of info.outline) for(let i=0;i<ring.length;i++) {
      const [x,y]=ring[i], [u,v]=ring[(i+1)%ring.length]
      area+=(x*v-y*u)*.5
    }
    // Spokes, legs and frames would tear apart if one spot were inflated.
    if(subject===2 || subject===9 || area<bw*bh*.34) return 'thin'
    if([1,4,6,7,14,19].includes(subject)) return 'vehicle'
    return bh>bw*1.55 ? 'tall' : bw>bh*1.3 ? 'wide' : 'compact'
  }

  // Up to 50% use short proportions, round corners and a slight tilt. Reserve
  // the top-heavy caricature for the second half. Zero is the identity map.
  function caricature({box,isolated,person,focal,kind},silliness,seed) {
    const t=silliness/100, cute=Math.min(1,2*t), silly=Math.max(0,2*t-1)
    const [left,top,bw,bh]=box, size=Math.min(bw,bh), nature=temperaments[kind]
    // Mix the seed first: nearby seeds otherwise start alike and always lean one way.
    const rand=painter.random(Math.imul(seed,65537)+409), side=rand()<.5 ? -1 : 1, phase=rand()*Math.PI*2
    const reach=limit(focal.r*2.3,size*.2,size*.7)
    const swell=nature.grow[0]*cute+(nature.grow[1]-nature.grow[0])*silly
    // Only what is really long gets shorter; a car seen from the front already is.
    const long=kind==='tall' ? (bh/bw-1)/1.5 : kind==='wide' || kind==='vehicle' ? (bw/bh-1)/.6 : 1
    const squash=(cute+silly*.5)*limit(long,.2,1)
    const wide=1+(nature.w-1)*squash, high=1+(nature.h-1)*squash
    const steady=nature.base===1
    // Stretching the top would enlarge a face well past its limit.
    const sag=person ? 0 : .36
    const crown=1+silly*(person ? 0 : steady ? .06 : .24), foot=1+(nature.base-1)*cute-silly*(steady ? .08 : .38)
    const lean=side*size*nature.lean*(.1*cute+.14*silly)
    return (x,y)=>{
      const near=Math.max(0,1-((x-focal.x)**2+(y-focal.y)**2)/reach**2)**2*swell
      x+=(x-focal.x)*near
      y+=(y-focal.y)*near
      const v=limit((y-top)/bh,0,1), center=left+bw/2
      if(!isolated) {
        const wave=t*size*(person ? .018 : .045)
        return [x+wave*Math.sin(v*5.2+phase),y+wave*Math.sin((x-left)/bw*5.7+phase*2)]
      }
      return [center+(x-center)*wide*mix(crown,foot,v*v*(3-2*v))+lean*(.5-v+.35*Math.sin(v*Math.PI)),
        top+(y-top+silly*bh*sag*v*(1-v))*high]
    }
  }

  // Round the corners of a silhouette. Points only ever move inward, so the
  // colors below always reach the new edge. A chimney or a stem would move far;
  // it is what makes the thing recognizable and stays as it is.
  function soften(ring,amount,size) {
    const n=ring.length, reach=Math.min(Math.round(size*.11*amount),Math.floor(n/8))
    if(reach<1) return ring
    let average=ring
    for(let pass=0;pass<2;pass++) {
      const from=average
      average=from.map((_,i)=>{
        let x=0,y=0
        for(let j=i-reach;j<=i+reach;j++) {const p=from[(j+n)%n]; x+=p[0]; y+=p[1]}
        return [x/(2*reach+1),y/(2*reach+1)]
      })
    }
    return ring.map(([x,y],i)=>{
      const [u,v]=average[i], a=average[(i+n-1)%n], b=average[(i+1)%n]
      const tx=b[0]-a[0], ty=b[1]-a[1], dx=u-x, dy=v-y
      const inward=(dy*tx-dx*ty)/(Math.hypot(tx,ty)||1)
      if(inward<=0) return [x,y]
      const keep=1/(1+(Math.hypot(dx,dy)/(size*.085))**6)
      return [x+dx*keep,y+dy*keep]
    })
  }

  // Interpolate the learned strokes on one grid. Two colors sharing an edge
  // must move together, including any small marks lying inside a larger patch.
  function projection(info,generated,detail,px,py,scale,warp) {
    const step=Math.max(3,Math.max(info.box[2],info.box[3])/(info.isolated?12:17))
    const cols=Math.ceil(info.w/step)+2, rows=Math.ceil(info.h/step)+2
    const dx=new Float32Array(rows*cols), dy=dx.slice(), weight=dx.slice()
    info.order.forEach(({points,r,silhouette,touches},i)=>{
      const strength=(silhouette ? 1.16 : touches ? .48 : .96)*(info.person ? .55 : 1)*(1.25-detail*.008)
      const delta=generated[i], factor=Math.min(r,14+r*.67)*strength
      for(let j=0;j<32;j++) {
        const [x,y]=points[Math.floor(j*points.length/32)]
        const u=x/step,v=y/step
        for(let b=Math.max(0,Math.floor(v)-1);b<=Math.min(rows-1,v+2);b++) {
          for(let a=Math.max(0,Math.floor(u)-1);a<=Math.min(cols-1,u+2);a++) {
            const k=b*cols+a
            const influence=Math.max(0,1-((a-u)**2+(b-v)**2)/4)**2 * r * (silhouette?3:1)
            dx[k]+=influence*limit(delta[2*j]*factor,-step*.84,step*.84)
            dy[k]+=influence*limit(delta[2*j+1]*factor,-step*.84,step*.84)
            weight[k]+=influence
          }
        }
      }
    })
    for(let i=0;i<dx.length;i++) {
      dx[i]/=weight[i]+1
      dy[i]/=weight[i]+1
    }
    return (x,y)=>{
      const u=x/step,v=y/step,a=Math.floor(u),b=Math.floor(v),k=b*cols+a
      const at=field=>mix(mix(field[k],field[k+1],u-a),mix(field[k+cols],field[k+cols+1],u-a),v-b)
      const [i,j]=warp(x+at(dx),y+at(dy))
      return [px+i*scale,py+j*scale]
    }
  }

  // Rank entire face-sized patches, not just the pixel between the eyes.
  // Summed-area tables let us reject holes and measure local contrast in O(1).
  function faceSite({w,h,box,grid,colors,focal}) {
    const [left,top,bw,bh]=box, stride=w+1
    const area=new Uint32Array(stride*(h+1)), light=new Float64Array(area.length), square=light.slice()
    const brightness=colors.map(([r,g,b])=>.3*r+.6*g+.1*b)
    for(let y=0;y<h;y++) {
      let n=0, sum=0, sum2=0
      for(let x=0;x<w;x++) {
        const i=y*w+x, k=(y+1)*stride+x+1
        if(grid[i]) {
          const v=brightness[grid[i]-1]
          n++; sum+=v; sum2+=v*v
        }
        area[k]=area[k-stride]+n
        light[k]=light[k-stride]+sum
        square[k]=square[k-stride]+sum2
      }
    }
    const limitRadius=Math.max(1,Math.round(Math.min(bw*.235,bh*.37)))
    let best=-Infinity, site
    for(let r=limitRadius;r>0;r=Math.floor(r*.82)) {
      const ry=Math.ceil(r*.55), count=(2*r+1)*(2*ry+1)
      if(site && r<site.r*.55) break
      for(let y=top+ry;y<top+bh-ry;y++) for(let x=left+r;x<left+bw-r;x++) {
        const a=(y-ry)*stride+x-r, b=a+2*r+1, c=a+(2*ry+1)*stride, d=c+2*r+1
        if(area[d]-area[b]-area[c]+area[a]!==count) continue
        const mean=(light[d]-light[b]-light[c]+light[a])/count
        const contrast=Math.sqrt(Math.max(0,(square[d]-square[b]-square[c]+square[a])/count-mean*mean))
        // Preserve a distinct landmark (lens, flower, fruit) and favor a
        // surface on which dark marks can be read without a light halo.
        const overlap=Math.max(0,1-Math.hypot(x-focal.x,y-focal.y)/(focal.r+r))
        const score=1.8*r/limitRadius-1.26*Math.abs((x-left)/bw-.5)-1.6*Math.abs((y-top)/bh-.56)
          -Math.min(1.9,contrast/31)-overlap*.95-.52*limit((130-mean)/90,0,1)
        if(score>best) {best=score;site={x:x+.5,y:y+.5,r,dark:mean<130 || contrast>43}}
      }
    }
    return site
  }

  function expression(ctx,site,project,seed,scale,pen,reaction) {
    const face=brush(ctx,seed+11), {stroke,flat,oval,rand}=face
    const {x,y,r,dark}=site
    const ink='#39272a'
    const faceScale=1.12
    const [u,v]=project(x,y)
    const reach=(a,b)=>{
      const [px,py]=project(a,b)
      return Math.hypot(px-u,py-v)
    }
    const size=Math.min(1.85,r*scale/77,reach(x-r,y)/80,reach(x+r,y)/80,reach(x,y-r*.5)/36,reach(x,y+r*.5)/36)
    ctx.save()
    ctx.translate(u,v)
    ctx.rotate((rand()-.5)*.23)
    ctx.scale(size,size)
    const wink=reaction==='auto' && rand()>.66
    for(const side of [-1,1]) {
      const x=side*(44+5*(1-pen.face)),y=-4+rand()*6+side*(1-pen.face)*11
      ctx.save()
      ctx.translate(x,y)
      ctx.scale(faceScale,faceScale)
      if(reaction==='love') {
        heart(ctx,face,0,0,34,side*.15)
      } else if(reaction==='wave' || reaction==='sleepy' || (wink && side===1)) {
        const lid=reaction==='sleepy'?'M-14 -3 Q-1 11 15 -3':'M-14 2 Q-2 -15 15 0'
        if(dark) stroke(lid,'#fff6dd',13)
        stroke(lid,ink,7)
      } else {
        const eye=oval(0,0,reaction==='wow'?14:10,14,side*.09)
        if(dark) stroke(eye,'#fff6dd',12)
        flat(eye,ink)
        stroke(eye,ink,4)
        flat(oval(-3,-4,3.5,4),'#fffef4')
      }
      ctx.restore()
      for(let j=-1;j<=1;j++) stroke('M'+(side*56+7*j)+' 11 l-4 9','#ff666f',6)
    }
    ctx.scale(faceScale,faceScale)
    if(reaction==='wow' || reaction==='wave') {
      const mouth=reaction==='wow' ? oval(0,12,8,11) : 'M-15 5 Q0 9 15 4 Q12 25 0 25 Q-12 25 -15 5Z'
      if(dark) stroke(mouth,'#fff6dd',8)
      flat(mouth,ink)
      flat(oval(0,18,5,3),'#ff8291')
    } else {
      const mouth=reaction==='sleepy'?'M-8 11 Q0 15 8 11':'M-14 7 Q-4 30 15 7'
      if(dark) stroke(mouth,'#fff6dd',12)
      stroke(mouth,ink,6.3)
    }
    ctx.restore()
  }

  // Simplify only after generation. Sampling different islands before the
  // model runs would assign a new noise vector to each surviving outline.
  function pencils(info,shortcut) {
    const {person,colors,grid,w,h}=info
    const simplify=limit((shortcut-.93)*.89,0,1)
    const count=Math.max(5,Math.round(colors.length*(1-simplify*(person ? .48 : .65))))
    if(count>=colors.length) return info
    const {centers,labels}=palette(colors,count)
    const merged=grid.map(id=>id ? labels[id-1]+1 : 0)
    return {grid:merged,colors:centers,layers:centers.map((_,i)=>contours(merged,w,h,i+1))}
  }

  function scene(ctx,info,generated,seed,detail,decorate,smile,pen,wax,silliness,reaction,sticker) {
    const {isolated,clean,person}=info
    const {grid,colors,layers}=pencils(info,pen.shortcut)
    const {stroke,colorIn,rand}=brush(ctx,seed+65)
    // Cap brush work on very wide panoramas and very tall scans.
    const unit=Math.max(Math.min(ctx.canvas.width/800,ctx.canvas.height/600),
      Math.max(ctx.canvas.width,ctx.canvas.height)/2600)
    const w=ctx.canvas.width/unit,h=ctx.canvas.height/unit
    const warp=caricature(info,silliness,seed)
    // Fit the exaggerated shape, not the original one, inside the paper.
    const [left,top,right,bottom]=[info.box[0],info.box[1],info.box[0]+info.box[2],info.box[1]+info.box[3]]
    const rim=isolated ? info.outline.flat() : Array.from({length:41},(_,i)=>i/40).flatMap(t=>[
      [mix(left,right,t),top],[mix(left,right,t),bottom],[left,mix(top,bottom,t)],[right,mix(top,bottom,t)]])
    const [x0,y0,bw,bh]=silliness ? bounds(rim.map(p=>warp(...p))) : info.box
    const scale=Math.min((sticker ? .78 : isolated ? .72 : .93)*w/bw,(isolated ? .77 : .91)*h/bh)
    const px=(w-bw*scale)/2-x0*scale, py=(h-bh*scale)/2-y0*scale
    const project=projection(info,generated,detail,px,py,scale,warp)
    const path=rings=>{
      const outline=new Path2D()
      for(const ring of rings) {
        const stride=(person?1.65:3.65-detail*.021)*pen.shortcut
        const size=Math.max(5,Math.round(ring.length/Math.max(1,stride)))
        roundLoop(Array.from({length:size},(_,i)=>project(...ring[Math.floor(i*ring.length/size)])),outline)
      }
      return outline
    }
    ctx.save()
    ctx.scale(unit,unit)
    const rounding=temperaments[info.kind].round*Math.min(1,silliness/50)
    const silhouette=path(info.outline.map(ring=>soften(ring,rounding,Math.min(info.box[2],info.box[3]))))
    const ink='#453334'
    if(isolated) {
      if(decorate && !sticker && reaction==='auto') garden(ctx,seed,w,h,py+(y0+bh)*scale,bw*scale)
      ctx.save()
      ctx.clip(silhouette)
    }
    for(const [i,rings] of layers.entries()) {
      if(!rings.length) continue
      const shape=path(rings)
      const c=colors[i]
      const width=limit((person?8:11.5)-detail*.046,4,12)*pen.wax
      const [body,tone]=wax(c)
      colorIn(shape,body,[(w-bw*scale)/2,(h-bh*scale)/2,bw*scale,bh*scale],
        rand()*1.64-.88,width,limit(.75-.17*pen.shortcut,.29,.72),tone)
    }
    // Restore small, high-contrast features with the same projected coordinates.
    const difference=(a,b)=>Math.abs((a[0]-b[0])*.3+(a[1]-b[1])*.55+(a[2]-b[2])*.15)
    const edge=(p,q,x,y,dx,dy)=>{
      if(!grid[p] || !grid[q] || grid[p]===grid[q]) return
      const a=clean[p], b=clean[q]
      const contrast=Math.max(difference(a,b),difference(colors[grid[p]-1],colors[grid[q]-1])*.75)
      if(contrast<17+10*pen.shortcut) return
      ctx.strokeStyle=ink
      ctx.lineWidth=limit(scale*.91,2.2,5.1)*pen.pressure*(.86+rand()*.44)
      ctx.globalAlpha=limit((contrast-18)/105,.12,.84)
      ctx.beginPath()
      ctx.moveTo(...project(x,y))
      ctx.lineTo(...project(x+dx,y+dy))
      ctx.stroke()
    }
    ctx.save()
    for(let j=0;j<info.h;j++) for(let i=0;i<info.w;i++) {
      const p=j*info.w+i
      if(i+1<info.w) edge(p,p+1,i+1,j,0,1)
      if(j+1<info.h) edge(p,p+info.w,i,j+1,1,0)
    }
    ctx.restore()
    if(info.marks && !smile) {
      ctx.save()
      ctx.lineCap='round'
      for(const {x,y,strength,color} of info.marks) {
        ctx.strokeStyle=color
        ctx.lineWidth=scale*(.68+strength*.43)
        ctx.globalAlpha=strength*.66
        ctx.beginPath()
        ctx.moveTo(...project(x-.46,y+.1))
        ctx.lineTo(...project(x+.46,y-.1))
        ctx.stroke()
      }
      ctx.restore()
    }
    if(isolated) {
      if(smile && info.face) expression(ctx,info.face,project,seed,scale,pen,reaction)
      ctx.restore()
      stroke(silhouette,ink,(7.5-detail*.018)*pen.pressure)
      if(decorate && reaction!=='auto') accents(ctx,seed,reaction,w,h,1,rim.map(p=>project(...p)),silhouette)
    } else if(decorate) {
      ctx.save()
      ctx.translate(w*.108,h*.145)
      stroke('M-30 0 L-9 -7 L-4 -38 L6 -7 L29 -2 L6 6 L0 32 L-8 7 Z M26 -42 l0 20 M16 -33 l20 -1','#ffac12',7)
      ctx.translate(w*.783,h*.023)
      stroke('M0 25 C-68 -29 -14 -54 -2 -14 C32 -63 67 -17 0 25Z','#fb4f50',8)
      ctx.restore()
    }
    ctx.restore()
  }

  // Make a narrow paper edge around the ink for dark chat backgrounds. Two
  // distance passes keep work linear in pixel count regardless of border width.
  function paperEdge(ctx) {
    const {width:w,height:h}=ctx.canvas, stride=w+2
    const page=ctx.getImageData(0,0,w,h), ink=page.data
    const radius=Math.min(w,h)*.014, dist=new Uint16Array(stride*(h+2)).fill(65535)
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const i=y*w+x, p=(y+1)*stride+x+1
      dist[p]=ink[4*i+3]>96 ? 0 : Math.min(65535,dist[p-1]+10,dist[p-stride]+10,
        dist[p-stride-1]+14,dist[p-stride+1]+14)
    }
    for(let y=h-1;y>=0;y--) for(let x=w-1;x>=0;x--) {
      const i=(y*w+x)*4, p=(y+1)*stride+x+1
      dist[p]=Math.min(dist[p],dist[p+1]+10,dist[p+stride]+10,dist[p+stride-1]+14,dist[p+stride+1]+14)
      if(dist[p]>10*(radius+1) || ink[i+3]===255) continue
      const alpha=ink[i+3]/255
      for(let k=0;k<3;k++) ink[i+k]=mix(255,ink[i+k],alpha)
      ink[i+3]=Math.max(ink[i+3],255*(radius+1-dist[p]/10))
    }
    ctx.putImageData(page,0,0)
  }

  function prepare(photo,settings) {
    const {seed=739,detail=45}=settings
    const target=settings.subject || 'auto'
    const subject=({dog:12,cat:8,bird:3,scene:0})[target] ??
      (target==='auto' && settings.analysis?.full ? 0 : settings.analysis?.subject)
    const animal=[3,8,12].includes(subject) && target!=='object' && target!=='smile'
    const expressive=target==='smile' || settings.sticker || (settings.reaction && settings.reaction!=='auto')
    const mask=subject && !animal && expressive ? primaryObject(settings.analysis) : settings.analysis
    const [image,analysis]=subject ? closeup(photo,mask) : [photo,mask]
    const info=animal ? animalInput(image,analysis,detail,seed,subject) :
      sceneInput(image,analysis,detail,Boolean(subject))
    const kind=animal?'animal':'contour'
    const hints=animal?[info.hints]:info.order.map(shape=>shape.control)
    if(info.isolated) info.face=faceSite(info)
    const canReact=animal || Boolean(info.face && !info.person)
    return {subject,target,animal,info,kind,hints,canReact}
  }

  async function paint(canvas,prepared,settings,weights) {
    const {seed=739,detail=45,decorate=true,silliness=50,reaction='auto',sticker=false}=settings
    const colorfulness=limit(+(settings.colorfulness ?? 60) || 0,0,100)
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    const {subject,target,animal,info,kind,hints,canReact}=prepared
    const sketch=LittleSketch()
    if(reaction!=='auto' && !sketch.reactions.includes(reaction)) throw Error('Invalid reaction')
    if(!canReact && (sticker || reaction!=='auto')) throw Error('A sticker needs one clear subject')
    const prediction=prepared.contour || await sketch.generate(weights,kind,hints,seed,'auto',silliness,animal?reaction:'auto')
    if(!animal) prepared.contour=prediction
    const {backend,points,pen}=prediction
    if(sticker) ctx.clearRect(0,0,canvas.width,canvas.height)
    else {
      ctx.fillStyle='#fffdf5'
      ctx.fillRect(0,0,canvas.width,canvas.height)
    }
    if (animal) character(ctx,points[0],info,seed,decorate,detail,pen,tones(colorfulness,0),reaction,sticker)
    else scene(ctx,info,points,seed,detail,decorate,target==='smile' || reaction!=='auto',pen,tones(colorfulness,info.person ? 1 : .7),silliness,reaction,sticker)
    painter.finish(ctx,seed,{scale:limit(Math.max(canvas.width,canvas.height)/800,.72,3.5),
      wobble:(animal ? 1.1 : info.person ? .64 : .9)*pen.pressure,grain:animal ? 1.1 : .93,cutout:sticker})
    if(sticker) paperEdge(ctx)
    return {mode:'imagine',backend,kind,silliness,colorfulness,subject:animal || info.isolated ? subject : 0,canReact,reaction,sticker}
  }
  async function draw(canvas,photo,settings,weights) {
    return paint(canvas,prepare(photo,settings),settings,weights)
  }
  // A set shares the photo features, seed and contour. Only an animal needs
  // new coordinates for each pose. Copy each frame before reusing the canvas.
  async function stickers(canvas,photo,settings,weights,emit) {
    const prepared=prepare(photo,{...settings,sticker:true})
    for(const reaction of LittleSketch().reactions) {
      const result=await paint(canvas,prepared,{...settings,sticker:true,reaction},weights)
      await emit(result,canvas)
    }
  }
  // Explicit styles stay available even if either model is missing.
  async function render(canvas,image,settings,weights) {
    const generate=settings.mode==='auto' || settings.mode==='imagine'
    // Never present an opaque fallback as a successful sticker.
    if(settings.sticker || (settings.reaction && settings.reaction!=='auto')) {
      if(settings.mode && !generate) throw Error('Stickers and reactions require auto or imagine mode')
      return draw(canvas,image,settings,weights)
    }
    if (generate) {
      if (weights) {
        try { return await draw(canvas,image,settings,weights) }
        catch { /* The original drawing engine can still produce a PNG. */ }
      }
      return {...painter.paint(canvas,image,{...settings,mode:'auto'}),fallback:true}
    }
    return painter.paint(canvas,image,settings)
  }
  return {draw,render,stickers,caricature,temperament,soften,landmark,faceSite,animalInput,portraitMarks,primaryObject}
}
