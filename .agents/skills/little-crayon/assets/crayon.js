// Standalone browser renderer. The page and its worker use the same factory.
function LittleCrayon() {
  const clamp = (a, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, a))
  const mix = (x, y, t) => x + (y - x) * t
  const rgb = c => 'rgb(' + c.map(Math.round).join(',') + ')'
  function random(seed) {
    let s = (seed | 0) || 1
    return () => {
      s ^= s << 13
      s ^= s >>> 17
      s ^= s << 5
      return (s >>> 0) / 4294967296
    }
  }

  // Continuous variations for hand pressure and deviations, indexed without trig.
  function noiseField(rand) {
    const grid = Float32Array.from({length: 256 * 256}, () => rand() * 2 - 1)
    return (x, y) => {
      const i = Math.floor(x), j = Math.floor(y)
      const u = x - i, v = y - j
      const a = (j & 255) << 8, b = ((j + 1) & 255) << 8
      const l = i & 255, r = (i + 1) & 255
      return mix(mix(grid[a + l], grid[a + r], u), mix(grid[b + l], grid[b + r], u), v)
    }
  }

  // Split one source color into three crayons, the way a child reaches for a
  // second stick: a sunlit neighbor leaning toward yellow and a shaded
  // neighbor leaning toward violet. Hues turn in OKLCH so lightness, and with
  // it every contour, stays where the photo put it. Grays, which have no hue
  // to turn, get warm lights and cool shadows chosen by their brightness.
  // colorfulness 0 hands every color back untouched.
  function tones(colorfulness = 60, guard = .7) {
    const k = clamp(colorfulness / 100)
    if (!k) return c => [Array.isArray(c) ? rgb(c) : c]
    const parse = c => Array.isArray(c) ? c : c[0] === '#' ?
      [1,3,5].map(i => parseInt(c.slice(i,i+2),16)) : c.match(/[\d.]+/g).map(Number)
    function lch(c) {
      const [r,g,b] = c.map(v => (v = clamp(v/255)) <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4)
      const l = Math.cbrt(.4122214708*r + .5363325363*g + .0514459929*b)
      const m = Math.cbrt(.2119034982*r + .6806995451*g + .1073969566*b)
      const s = Math.cbrt(.0883024619*r + .2817188376*g + .6299787005*b)
      const A = 1.9779984951*l - 2.4285922050*m + .4505937099*s
      const B = .0259040371*l + .7827717662*m - .8086757660*s
      return [.2104542553*l + .7936177850*m - .0040720468*s, Math.hypot(A,B),
        (Math.atan2(B,A)*180/Math.PI + 360) % 360]
    }
    function ink(L, C, h) {
      L = clamp(L)
      // Hold the hue and give up chroma when a color leaves the sRGB gamut.
      for (let t = 0; t < 30; t++, C *= .92) {
        const A = C*Math.cos(h*Math.PI/180), B = C*Math.sin(h*Math.PI/180)
        const l = (L + .3963377774*A + .2158037573*B)**3
        const m = (L - .1055613458*A - .0638541728*B)**3
        const s = (L - .0894841775*A - 1.2914855480*B)**3
        const out = [4.0767416621*l - 3.3077115913*m + .2309699292*s,
          -1.2684380046*l + 2.6097574011*m - .3413193965*s,
          -.0041960863*l - .7034186147*m + 1.7076147010*s]
        if (t === 29 || out.every(v => v > -.002 && v < 1.002)) {
          return rgb(out.map(v => 255*((v = clamp(v)) <= .0031308 ? v*12.92 : 1.055*v**(1/2.4) - .055)))
        }
      }
    }
    const step = (a, b, v) => clamp((v-a)/(b-a))
    // Travel part of the shorter way round the wheel, never past the target.
    const hueDelta = (h, target) => ((target - h + 540) % 360) - 180
    const toward = (h, target, most) => {
      const d = hueDelta(h,target)
      return h + Math.sign(d)*Math.min(most, Math.abs(d)*.55)
    }
    const cache = new Map()
    return c => {
      const key = String(c)
      if (cache.has(key)) return cache.get(key)
      const [L, C, h] = lch(parse(c))
      // Near-white neutral fills also represent transparency composited on paper.
      if (L > .975 && C < .025) return [Array.isArray(c) ? rgb(c) : c]
      const gray = 1 - step(.014,.05,C)
      // Faces keep their complexion: warm, moderately saturated mid tones
      // only lean toward gold and rose and take much less of either.
      const skin = guard * step(18,34,h) * (1-step(72,92,h)) * step(.02,.04,C) *
        (1-step(.17,.22,C)) * step(.2,.3,L) * (1-step(.9,.96,L))
      const calm = 1 - .62*skin
      const paper = step(.9,.965,L), night = 1 - step(.2,.33,L)
      const sun = gray > .5 ? (L < .42 ? 215 : mix(62,98,step(.42,1,L))) : toward(h,100,(16+30*k)*calm)
      // In portraits, bright neutral patches can also be highlights on a face.
      // Use a soft rose pencil there to avoid blue bands on a nose or cheek.
      const highlight = guard === 1 ? gray*step(.67,.86,L) : 0
      // Violet shading turns brown into plum, so wood and chocolate take little of it.
      const earth = step(15,30,h) * (1-step(85,105,h)) * (1-step(.66,.78,L))
      const dusk = gray > .5 ? mix(L < .42 ? 305 : L < .76 ? 285 : 248, 350, highlight) :
        toward(h,295,mix(16+34*k,8,earth)*calm)
      const body = paper || night > .99 ? (Array.isArray(c) ? rgb(c) : c) :
        ink(L, C*(1 + .2*k*calm*(1-step(.08,.2,C))) + .012*k*gray,
          gray > .5 ? h + hueDelta(h,L > .6 ? 80 : 280)*k :
            toward(h, L > .62 ? 100 : 295, 11*k*calm*step(0,.25,Math.abs(L-.62))))
      const light = ink(mix(L,1,.3+.1*k) + .05*night, Math.max(C*(1+.25*k*calm), (.035+.05*k)*gray)*(1-.45*paper) + .02*k*calm, sun)
      const shade = ink(L*(.9-.07*k) - .03*paper + .055*highlight,
        (Math.max(C*(1+.12*k), (.04+.055*k)*gray) + .025*k*calm)*(1-.56*highlight), dusk)
      // Ease up from zero pigment. Fade shadows on whites and glints on blacks.
      const result = [body, {light, shade, gain:k*(1.22-.5*k)*(1-.4*skin),
        lit:(1-.85*paper)*(1-.55*night), dim:(1-.93*paper)*(1-.9*night)}]
      cache.set(key,result)
      return result
    }
  }

  // A textured wax film. On transparent UI art, expose the page beneath it.
  function finish(ctx, seed, {scale = 1, wobble = 1, grain = 1, transparent = false, cutout = false} = {}) {
    const {width: w, height: h} = ctx.canvas
    const page = ctx.getImageData(0, 0, w, h)
    const out = page.data, ink = out.slice()
    const rand = random(seed + 2231), n = noiseField(rand)
    const paper = [255, 253, 245]
    for (let y = 0; y < h; y++) {
      const v = y / scale
      for (let x = 0; x < w; x++) {
        const u = x / scale
        const grit = rand(), tooth = n(u * .65, v * .65)
        const dx = n(u / 31, v / 28) * 3.1 + n(u / 7, v / 8) * 1.25 + tooth * 1.25
        const dy = n(v / 25, u / 33 + 51) * 3 + n(v / 7, u / 8 + 15) * 1.2 + (grit - .5) * 1.65
        const sx = clamp(Math.round(x + dx * wobble * scale), 0, w-1)
        const sy = clamp(Math.round(y + dy * wobble * scale), 0, h-1)
        const i = (x + y * w) * 4, j = (sx + sy * w) * 4
        const pressure = n(u / 4.1, v / 4) * .38 + tooth * .52 + grit * .62 + rand() * .44
        const gaps = clamp((pressure - .81) * 2.2) * .83
        const reveal = clamp((gaps + (rand() - .38) * .19) * grain, -.05, .98)
        if (transparent) {
          out[i] = ink[j]
          out[i+1] = ink[j+1]
          out[i+2] = ink[j+2]
          out[i+3] = ink[j+3] * (1 - reveal)
        } else {
          const fiber = (rand() - .62) * 10 + tooth * 3 + n(u / 15, v / 11) * 2
          for (let k = 0; k < 3; k++) out[i+k] = mix(ink[j+k], paper[k], reveal) + fiber
          // A sticker keeps the paper grain *inside* the ink even on a dark
          // background. Only the unpainted canvas should show through.
          out[i+3] = cutout ? ink[j+3] : 255
        }
      }
    }
    ctx.putImageData(page, 0, 0)
  }

  function brush(ctx, seed) {
    const rand = random(seed)
    // Companion colors draw from their own stream so that turning color up or
    // down never moves a pose, an outline or a single hatch line.
    const hue = random(Math.imul(seed | 0, 40503) + 9173)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    function stroke(path, color, width, alpha = 1) {
      const p = typeof path === 'string' ? new Path2D(path) : path
      ctx.save()
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.globalAlpha = alpha * .89
      ctx.stroke(p)
      for (let i = 0; i < 3; i++) {
        ctx.save()
        ctx.translate((rand()-.5) * width * 1.2, (rand()-.5) * width * 1.1)
        ctx.globalAlpha = alpha * (.15 + rand() * .26)
        ctx.lineWidth = width * (.37 + rand() * .53)
        ctx.stroke(p)
        ctx.restore()
      }
      ctx.restore()
    }
    function oval(x, y, rx, ry, angle = 0) {
      const p = new Path2D()
      p.ellipse(x, y, rx, ry, angle, 0, 2 * Math.PI)
      return p
    }
    function flat(path, color, alpha = 1) {
      ctx.save()
      ctx.fillStyle = color
      ctx.globalAlpha = alpha
      ctx.fill(typeof path === 'string' ? new Path2D(path) : path)
      ctx.restore()
    }
    // Fill with overlapping, imperfect lines that change pressure on every turn.
    function colorIn(path, color, bounds, angle = -.52, size = 11, base = .56, tone = null) {
      const p = typeof path === 'string' ? new Path2D(path) : path
      const [x, y, w, h] = bounds
      const radius = Math.hypot(w,h) / 2 + size
      ctx.save()
      ctx.clip(p)
      ctx.translate(x + w/2, y + h/2)
      ctx.rotate(angle)
      ctx.fillStyle = '#fffdf5'
      ctx.fillRect(-radius, -radius, 2*radius, 2*radius)
      ctx.globalAlpha = base
      ctx.fillStyle = color
      ctx.fillRect(-radius, -radius, 2*radius, 2*radius)
      ctx.strokeStyle = color
      for (let i = 0; i < 2; i++) {
        ctx.rotate(i * .34)
        for (let yy = -radius; yy < radius; yy += size * (.48 + rand() * .50)) {
          ctx.lineWidth = size * (.38 + rand() * .87)
          ctx.globalAlpha = (.24 + rand() * .74) * (i ? .64 : 1)
          ctx.beginPath()
          let xx = -radius, offset = 0
          ctx.moveTo(xx, yy)
          while (xx < radius) {
            xx += size * (2 + rand() * 9)
            offset = .65 * offset + (rand() - .5) * size * 1.5
            ctx.lineTo(xx, yy + offset)
          }
          ctx.stroke()
        }
      }
      if (tone) {
        // A third, crossing layer of short strokes: the shaded stick gathers
        // toward the lower right, the sunlit one toward the upper left, and
        // slow blotches keep either from covering the base evenly.
        const {light, shade, gain, lit, dim} = tone
        const turn = angle + 1.21, cos = Math.cos(turn), sin = Math.sin(turn)
        const f = 1 / (size * (4.5 + hue()*4)), a = hue()*6.3, b = hue()*6.3, c = hue()*6.3
        ctx.rotate(.87)
        for (let yy = -radius; yy < radius; yy += size * (.62 + hue()*.7)) {
          let xx = -radius, offset = 0
          while (xx < radius) {
            const next = xx + size * (2.4 + hue()*6), drift = .6*offset + (hue() - .5)*size*1.3
            const mx = (xx + next)/2
            const side = ((mx*cos - yy*sin)*.5 + (mx*sin + yy*cos)*.85) / radius
            const blot = Math.sin(mx*f + a) + Math.sin(yy*f*1.3 + b) + Math.sin((mx - yy)*f*.7 + c)
            const s = side*.85 + blot*.62
            const alpha = clamp(Math.abs(s)*1.25 - .12) * gain * (s > 0 ? dim : lit) * (.45 + hue()*.55)
            // Keep the next mark in place even if this one is too faint to draw.
            const width = size * (.55 + hue()*.75)
            if (alpha > .01) {
              ctx.strokeStyle = s > 0 ? shade : light
              ctx.globalAlpha = Math.min(alpha,.8)
              ctx.lineWidth = width
              ctx.beginPath()
              ctx.moveTo(xx, yy + offset)
              ctx.lineTo(next, yy + drift)
              ctx.stroke()
            }
            xx = next
            offset = drift
          }
        }
      }
      ctx.restore()
      stroke(p, color, size * .4, .7)
    }
    return {stroke, flat, colorIn, oval, rand}
  }

  // Sample a small analysis image. Large photos still get fine wax texture on output.
  function sample(image, resolution) {
    const sw = image.width, sh = image.height, pixels = image.data
    const w = Math.max(2, Math.round(resolution * sw / Math.max(sw, sh)))
    const h = Math.max(2, Math.round(resolution * sh / Math.max(sw, sh)))
    const colors = new Array(w*h)
    const lum = new Float32Array(w*h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let r = 0, g = 0, b = 0, count = 0
        const x0 = Math.floor(x*sw/w), y0 = Math.floor(y*sh/h)
        const x1 = Math.max(x0 + 1, Math.floor((x+1)*sw/w))
        const y1 = Math.max(y0 + 1, Math.floor((y+1)*sh/h))
        for (let j = y0; j < y1; j++) {
          for (let i = x0; i < x1; i++) {
            const ix = (j * sw + i) * 4
            const a = pixels[ix+3]/255
            r += mix(255, pixels[ix], a)
            g += mix(253, pixels[ix+1], a)
            b += mix(245, pixels[ix+2], a)
            count++
          }
        }
        colors[y*w+x] = [r/count, g/count, b/count]
        lum[y*w+x] = (.299*r + .587*g + .114*b) / count
      }
    }
    return {w, h, colors, lum}
  }

  // Find dark, compact features with a lighter rim. This is a geometric hint,
  // not a species classifier. A user can always choose a different subject.
  function features({w, h, lum}) {
    const dark = []
    const size = w*h
    const queue = new Uint32Array(size)
    for (let cutoff = 32; cutoff <= 104; cutoff += 18) {
      const seen = new Uint8Array(size)
      for (let start = 0; start < size; start++) {
        if (seen[start] || lum[start] > cutoff) continue
        let x0 = w, x1 = 0, y0 = h, y1 = 0, xsum = 0, ysum = 0, sum = 0
        let len = 1
        queue[0] = start
        seen[start] = 1
        for (let j = 0; j < len; j++) {
          const i = queue[j], x = i%w, y = (i-x)/w
          x0 = Math.min(x0,x); x1 = Math.max(x1,x)
          y0 = Math.min(y0,y); y1 = Math.max(y1,y)
          xsum += x; ysum += y; sum += lum[i]
          for (const k of [i-1,i+1,i-w,i+w]) {
            if (!seen[k] && lum[k] <= cutoff && Math.abs(k%w-x) <= 1) {
              seen[k] = 1
              queue[len++] = k
            }
          }
        }
        const dx = x1 - x0 + 1, dy = y1 - y0 + 1
        if (len < 6 || len > size*.023 || dx/dy < .55 || dx/dy > 3 ||
            x0 <= 1 || x1 >= w-2 || y0 <= 1 || y1 >= h-2 || len/(dx*dy) < .36) continue
        const x = xsum/len, y = ysum/len
        let rim = 0
        for (let i = 0; i < 12; i++) {
          const xx = clamp(Math.round(x + Math.cos(i*Math.PI/6)*dx*.97),0,w-1)
          const yy = clamp(Math.round(y + Math.sin(i*Math.PI/6)*dy*1.1),0,h-1)
          rim += lum[yy*w+xx]/12
        }
        if (rim - sum/len < 34) continue
        const item = {x,y,len, contrast: rim - sum/len}
        const duplicate = dark.findIndex(p => Math.hypot(p.x-x,p.y-y) < Math.sqrt(len)*.55)
        if (duplicate < 0) dark.push(item)
        else if (dark[duplicate].contrast < item.contrast) dark[duplicate] = item
      }
    }
    return dark.sort((a,b) => b.contrast - a.contrast).slice(0,36)
  }

  function portrait(src) {
    const {w, h, colors} = src
    const pts = features(src)
    let best = 0, face = null
    for (const a of pts) for (const b of pts) {
      const span = b.x - a.x, mx = (a.x+b.x)/2, my = (a.y+b.y)/2
      if (span < w*.105 || span > w*.47 || Math.abs(b.y-a.y) > span*.36 ||
          mx < w*.21 || mx > w*.79 || my < h*.16 || my > h*.70) continue
      const delta = Math.abs(Math.log(a.len/b.len))
      const wide = Math.sqrt(a.len+b.len) / span
      if (delta > 1.25 || wide < .18 || wide > .72) continue
      for (const c of pts) {
        const x = (c.x-mx)/span, y = (c.y-my)/span
        const ratio = c.len*2/(a.len+b.len)
        if (Math.abs(x) > .44 || y < .32 || y > 1.17 || ratio < .25 || ratio > 6) continue
        const strength = a.contrast+b.contrast+c.contrast - 115*delta - 55*Math.abs(x)
          - 90*Math.abs(y-.67) - 65*Math.abs((b.y-a.y)/span)
        if (strength > best) {
          face = {mx,my,span,x,y,ratio,angle: Math.atan2(b.y-a.y,span)}
          best = strength
        }
      }
    }
    const {mx, my, span, angle, ratio, x, y} = (best > 135 && face) || {
      mx:w*.5, my:h*.44, span:Math.min(w,h)*.23, angle:0, ratio:1, x:0, y:.65
    }
    function patch(cx, cy, radius = .24) {
      const pixels = []
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
        const xx = clamp(Math.round(mx + (cx + i*radius/3)*span),0,w-1)
        const yy = clamp(Math.round(my + (cy + j*radius/3)*span),0,h-1)
        pixels.push(colors[yy*w+xx])
      }
      return [0,1,2].map(k => pixels.map(c => c[k]).sort((a,b) => a-b)[24])
    }
    let pink = 0
    for (let j = 0; j < 6; j++) for (let i = -2; i <= 2; i++) {
      const [r,g,b] = patch(x + i*.115, y+.33+j*.13, .07)
      if (r > 98 && r > g*1.39 && b > g*.95) pink++
    }
    const coat = patch(0,-.5,.33)
    const ear = patch(-.71,-.95)
    const cheek = patch(.7,.49)
    const accent = patch(0,-.21,.12)
    const earDistance = Math.hypot(...ear.map((c,k) => c-coat[k]))
    const pale = coat[0] > 164 && coat[0] - coat[2] < 55
    const warm = coat[0] > coat[1]+11 && coat[1] > coat[2]+9
    let suggested = 'picture'
    if (best > 245 && y > .52 && (warm || pale || pink > 3)) {
      if (pink > 2 || (ratio > 1.6 && best > 325)) suggested = 'dog'
      else if (y > .88 || ratio < .74) suggested = 'cat'
    }
    return {mx:mx/w, my:my/h, x,y,angle,coat,ear,cheek,accent, pink,
      pointed: earDistance < 92 || (ear[0] > ear[1]+12 && ear[0] > ear[2]+10),
      suggested, detected:best>135, span:span/w}
  }

  function coatColor([r,g,b]) {
    const v = (r + 2*g + b)/4
    if (v < 55) return '#514c51'
    if (v > 174 && r-b < 40) return '#fff0cd'
    if (r-b > 29 && r > g+8) {
      if (v < 81 || (v < 105 && r-b < 66)) return '#a46940'
      if (r < 222 || r-b > 70) return '#f69832'
      return '#ffc56a'
    }
    return v > 123 ? '#c3bdb6' : '#817e80'
  }

  function pet(ctx, f, cat, seed, decorate, wax) {
    const {stroke, flat, colorIn, oval, rand} = brush(ctx,seed)
    const ink = '#44322b', dark = '#2b2120', cream = '#fff6d9', rose = '#fa6b78'
    const orange = coatColor(f.coat), trim = coatColor(f.ear)
    const edge = orange === '#514c51' ? '#302935' : ink
    const {width:w, height:h} = ctx.canvas
    const unit = Math.min(w/800,h/600)
    const width = w/unit, height = h/unit
    // Only the fur takes companion crayons. Garden, cheeks and face stay put.
    const coloring = colorIn
    const fill = (path, color, bounds, angle, size, base) => {
      const [body, tone] = wax(color)
      coloring(path, body, bounds, angle, size, base, tone)
    }
    ctx.save()
    ctx.scale(unit,unit)
    ctx.translate(width/2, height/2)
    // Leave breathing room around the portrait even for a very close crop.
    const tx = clamp((f.mx-.5)*width*.63,-110,110)
    const ty = clamp((f.my-.45)*height*.43,-27,23)
    ctx.translate(tx,ty)
    const tall = height > 775
    const size = clamp(.89 + f.span*.66, .96, 1.1) * (tall ? 1.08 : 1)
    ctx.scale(size,size)
    if (decorate) {
      ctx.save()
      if (tall) ctx.translate(0,95)
      for (let band = 0; band < 2; band++) {
        for (let i = 0; i < 155; i++) {
          const x = (rand()-.5) * Math.min(width*1.08,1600) - tx
          const y = 222 + rand()*102 - Math.abs(x)*.10 + band*24
          stroke('M'+x+' '+y+' q21 -17 '+(rand()*68+20)+' '+(-8-rand()*42),
            ['#9ac83a','#82be3e','#55a448','#c9d942'][i%4], 6+rand()*13, .35+rand()*.46)
        }
      }
      for (const [x,y,s] of [[-314,147,1],[302,108,.85],[-240,212,.55]]) {
        ctx.save()
        ctx.translate(x,y)
        ctx.scale(s,s)
        stroke('M0 44 Q7 5 0 -11 M0 36 Q-16 8 -37 11 Q-34 29 0 36 M4 25 Q9 7 29 7 Q22 22 4 25','#43964e',6)
        const color = x < -270 ? '#fc5a4f' : '#ffbf25'
        for (let i=0;i<5;i++) {
          ctx.rotate(1.257)
          stroke(oval(0,-18,11,13),color,8)
          flat(oval(0,-18,12,14),color,.84)
        }
        flat(oval(0,0,10,11),'#ffdf45')
        ctx.restore()
      }
      ctx.restore()
    }
    // Turn the shoulders away from the nose, following the source pose.
    const turn = clamp(-f.x * 262, -77,77)
    ctx.save()
    ctx.translate(turn,0)
    const body = tall
      ? 'M-171 322 Q-198 135 -85 87 Q20 44 134 113 Q234 189 196 353 Q146 407 -38 393 Q-158 388 -171 322Z'
      : 'M-175 405 Q-208 135 -85 87 Q20 44 134 113 Q232 169 212 411Z'
    fill(body,orange,[-200,50,435,365], .69,17)
    fill('M-129 151 Q-138 234 -81 261 L-75 242 Q-40 308 -12 325 L-4 297 Q9 319 31 317 Q92 268 125 139Z',cream,[-139,115,290,238],1.15,14)
    stroke(body,edge,9)
    if (tall) {
      for (const side of [-1,1]) {
        ctx.save()
        ctx.scale(side,1)
        const paw = 'M38 339 Q17 406 68 413 Q127 422 127 367 Q121 332 99 326 Q56 312 38 339Z'
        fill(paw,cream,[12,300,132,140],1.3,9)
        stroke(paw,edge,8)
        stroke('M68 408 L66 387 M96 409 L94 385',edge,6)
        ctx.restore()
      }
    }
    ctx.restore()
    ctx.rotate(f.angle*.86 + (rand()-.5)*.048)
    const pointy = cat || f.pointed
    for (const side of [-1,1]) {
      ctx.save()
      ctx.scale(side,1)
      ctx.rotate(side*.03)
      if (pointy) {
        const ear = 'M58 -112 Q93 -194 149 -235 Q164 -249 176 -213 Q199 -139 179 -48Z'
        fill(ear,orange,[44,-251,169,225],-1.21,13)
        stroke(ear,edge,10)
        colorIn('M98 -115 Q118 -163 150 -196 Q169 -146 155 -80Z','#ff9a8d',[83,-208,97,150],-1.0,9)
        stroke('M103 -123 L148 -196 Q156 -188 160 -151','#b96745',5)
      } else {
        const ear = 'M78 -112 Q207 -186 246 -58 Q263 30 212 71 Q174 86 159 52Z'
        fill(ear,trim,[55,-186,223,280],1.19,9)
        stroke(ear,edge,10)
      }
      ctx.restore()
    }
    const head = 'M-155 -93 Q-90 -154 12 -143 Q148 -148 190 -36 Q225 31 205 82 Q179 149 67 172 Q-26 190 -129 148 Q-227 107 -207 22 Q-194 -51 -155 -93Z'
    fill(head,orange,[-226,-156,463,373],-.68,13,.42)
    const white = cat && f.cheek[0] < 132 ? '#ffe5b7' : cream
    const muzzle = 'M-195 21 Q-168 15 -147 38 Q-119 68 -84 58 Q-15 33 8 50 Q82 75 127 39 Q175 -3 200 33 Q213 113 78 156 Q-116 199 -195 76Z'
    fill(muzzle,white,[-206,0,433,220],.62,12)
    if ((f.accent[2] > f.coat[2]+40 || orange === '#514c51') && !cat) {
      fill('M-26 -133 Q-6 -143 15 -134 L30 58 L-43 58Z',cream,[-50,-146,93,240],1.44,11)
    }
    stroke(head,edge,9)
    if (cat) {
      for (const i of [-1,0,1]) {
        stroke('M'+(i*41)+' -128 l'+(-i*9)+' '+(i ? 48 : 61),'#a5582d',15,.81)
      }
      for (const side of [-1,1]) {
        ctx.save()
        ctx.scale(side,1)
        stroke('M139 61 Q194 42 268 30 M144 76 L269 83 M139 90 L237 123',ink,5)
        ctx.restore()
      }
    } else {
      stroke('M-128 -46 Q-113 -62 -91 -53 M64 -57 Q82 -72 104 -60',cream,14)
    }
    const noseX = f.x*119
    const smileY = clamp((f.y-.61)*47,-9,11)
    for (const i of [-1,1]) {
      const x = i * (cat? 94 : 91) + noseX*.56
      const y = -1 + i*2 + rand()*5
      const cheekX = x+i*39
      colorIn(oval(cheekX,46,32,20,-i*.19),'#ff827b',[cheekX-39,18,79,58],-.75,7,.25)
      for (let j=-1; j<2; j++) stroke('M'+(cheekX+j*12)+' 39 l-7 14','#fb5c56',4,.8)
      const eye = oval(x,y,cat? 18:14,cat? 23:18,-.14*i)
      flat(eye,dark)
      stroke(eye,dark,4)
      flat(oval(x-4,y-6,4,5),'#fffff9')
    }
    ctx.save()
    ctx.translate(noseX,smileY)
    if (cat || f.pink < 2) {
      stroke('M-46 74 Q-22 99 0 68 Q22 95 44 71 M0 69 L0 52',dark,7)
    } else {
      const smile = 'M-47 66 Q0 92 60 57 Q52 130 5 136 Q-37 129 -47 66Z'
      flat(smile,dark)
      stroke(smile,dark,6)
      const tongue = 'M-29 97 Q-8 86 28 93 Q39 137 5 149 Q-31 146 -29 97Z'
      colorIn(tongue,rose,[-34,74,80,82],1,8)
      stroke(tongue,ink,6)
      stroke('M2 94 Q5 103 1 116','#c63646',4)
      stroke('M-63 62 Q-45 78 -28 74 M44 67 Q62 62 70 49',dark,6)
    }
    const nose = cat ? 'M-16 41 Q2 34 16 41 Q13 52 0 59 Q-19 49 -16 41Z' :
      'M-33 30 Q-22 20 4 22 Q41 22 34 38 Q24 63 0 64 Q-37 58 -33 30Z'
    flat(nose,cat ? '#e87971' : dark)
    stroke(nose,dark,cat? 4:6)
    if (!cat) stroke('M-16 33 l12 -2','#fff8ee',5,.85)
    ctx.restore()
    if (decorate) {
      stroke('M236 -114 C190 -173 211 -205 243 -165 C272 -215 309 -170 236 -114Z','#f43f45',9)
      stroke('M-293 -126 L-284 -97 L-251 -87 L-283 -78 L-291 -47 L-301 -78 L-330 -82 L-302 -95Z','#ffb316',7)
      stroke('M-238 -149 l1 30 M-253 -135 l30 -3 M301 -49 l-1 28 M286 -34 l27 -3','#ffc127',7)
    }
    ctx.restore()
  }

  // Smooth within color regions, keeping strong transitions in place.
  const distance = (a,b) => (a[0]-b[0])**2 + (a[1]-b[1])**2 + (a[2]-b[2])**2
  function simplify({w,h,colors}, passes) {
    let src = colors
    for (let t = 0; t < passes; t++) {
      const dst = new Array(w*h)
      for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
        const current = src[y*w+x]
        let r=0, g=0, b=0, total=0
        for (let j=Math.max(0,y-2); j<=Math.min(h-1,y+2); j++) {
          for (let i=Math.max(0,x-2); i<=Math.min(w-1,x+2); i++) {
            const next = src[j*w+i]
            const weight = 1 / (1 + (distance(current,next)/5400)**2)
            r += next[0]*weight
            g += next[1]*weight
            b += next[2]*weight
            total += weight
          }
        }
        dst[y*w+x] = [r/total,g/total,b/total]
      }
      src = dst
    }
    return src
  }

  // Choose pencils from the source itself. Start with widely separated colors
  // so small, colorful details survive even when most of the photo is neutral.
  function palette(colors, count) {
    const centers = [colors[colors.length >> 1]]
    const nearest = new Float32Array(colors.length).fill(Infinity)
    while (centers.length < count) {
      const last = centers[centers.length-1]
      let far = 0
      for (let i=0;i<colors.length;i++) {
        nearest[i] = Math.min(nearest[i],distance(colors[i],last))
        if (nearest[i] > nearest[far]) far = i
      }
      if (nearest[far] < 900) break
      centers.push(colors[far])
    }
    const labels = new Uint8Array(colors.length)
    for (let round=0;round<5;round++) {
      const sums = centers.map(() => [0,0,0,0])
      for (let i=0;i<colors.length;i++) {
        const col = colors[i]
        let best = Infinity
        for (let c=0;c<centers.length;c++) {
          const d = distance(centers[c],col)
          if (d < best) { labels[i]=c; best=d }
        }
        const acc = sums[labels[i]]
        acc[0]+=col[0]; acc[1]+=col[1]; acc[2]+=col[2]; acc[3]++
      }
      for (let c=0;c<centers.length;c++) {
        const [r,g,b,n] = sums[c]
        if (n) centers[c] = [r/n,g/n,b/n]
      }
    }
    return {labels,centers}
  }

  function pigment([r,g,b]) {
    const val = .27*r+.58*g+.15*b
    if (val < 31) return [43,36,44]
    if (val > 240 && Math.max(r,g,b)-Math.min(r,g,b) < 17) return [255,253,245]
    const light = val * .96 + 17
    const warm = r > b+29 && r > g+9
    const sat = Math.max(r,g,b) - Math.min(r,g,b)
    const vivid = sat < 12 ? .86 : sat < 48 ? 1.91 : 1.53
    const color = [r,g,b].map((v,k) => clamp(light+(v-val)*vivid, [33,35,40][k], [255,247,241][k]))
    // Lifting the blue of a dark warm color would make brown crimson.
    if (warm) color[2]=clamp(light+(b-val)*vivid,16,241)
    if (g > b*1.21 && g > r*.93) {
      color[1]=Math.min(219,color[1]+16)
      color[0]=Math.max(50, color[0]-11)
    }
    if (b > r*1.14 && b > g+10) {
      color[2]=Math.min(249,color[2]+10)
      color[0]=Math.max(57,color[0]-15)
    }
    return color
  }

  // Long hatch strokes run across adjacent pixels of one color. Changing their
  // angle between passes and overshooting borders leaves visible pencil ends.
  function picture(ctx, image, seed, detail, decorate, wax) {
    const src = sample(image, Math.round(102+detail*1.28))
    const {w, h} = src, rand = random(seed)
    const colors = simplify(src,detail<35? 4:2)
    const {labels,centers} = palette(colors,Math.round(9+detail*.18))
    const pencils = centers.map(pigment)
    const sticks = pencils.map(wax)
    const inks = sticks.map(s => s[0])
    const hue = random(Math.imul(seed | 0, 40503) + 9173)
    const blots = [hue()*6.3, hue()*6.3, hue()*6.3]
    const contours = pencils.map(c => rgb(c.map((v,k)=>v*.34+[45,35,33][k]*.66)))
    for (let t=0;t<2;t++) {
      const old=labels.slice()
      for (let y=1; y<h-1; y++) for (let x=1;x<w-1;x++) {
        const i=y*w+x
        // Remove single-pixel islands but retain strongly contrasting landmarks.
        const neighbors=[old[i-1],old[i+1],old[i-w],old[i+w]]
        if (neighbors.includes(old[i])) continue
        const winner = neighbors.find(c => neighbors.indexOf(c) !== neighbors.lastIndexOf(c))
        if (winner !== undefined && (distance(centers[winner],colors[i]) < 22000 || t)) labels[i]=winner
      }
    }
    ctx.save()
    ctx.scale(ctx.canvas.width/w,ctx.canvas.height/h)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const noise = noiseField(rand)
    const swing = 1.75 - detail*.012
    const index = (x,y) => {
      const a = clamp(Math.floor(x + swing*noise(x/9,y/8)),0,w-1)
      const b = clamp(Math.floor(y + swing*noise(y/9,x/8+23)),0,h-1)
      return labels[b*w+a]
    }
    const jitter = () => rand()-.5
    for (const [slope,opacity,step,width,share] of [[.03,.38,.78,1.1,.3],[-.67,.98,1.65,1.95,.34],[.54,.55,1.1,1.2,1]]) {
      const len = Math.round(h+Math.abs(slope)*w)
      for (let line=0;line<len;line+=step*(1+jitter()*.5)) {
        const start = line - Math.max(0,slope*w)
        let x0 = 0, y0 = start, prev = -1
        for (let x=0;x<=w;x+=.5) {
          const y = start + slope*x
          const next = y < 0 || y >= h || x===w ? -1 : index(x,y)
          if (next === prev) continue
          if (prev>=0) {
            ctx.strokeStyle = inks[prev]
            ctx.globalAlpha = opacity * (.49+rand()*.51)
            ctx.lineWidth = width*(.6+rand()*.78)
            const over = (rand()-.23)*1.55
            ctx.beginPath()
            ctx.moveTo(x0-over+jitter()*.5,y0-slope*over+jitter()*.45)
            ctx.quadraticCurveTo((x0+x)*.5, (y0+y)*.5+jitter()*2.5, x+over, y+slope*over+jitter()*.5)
            ctx.stroke()
            const tone = sticks[prev][1]
            if (tone) {
              // Go back over part of the stroke with a companion stick,
              // mostly in the top pass, so the layers read as wax over wax.
              const run = x-x0, part = Math.min(1,(4+hue()*10)/run), xa = x0 + run*(1-part)*hue()
              const mx = xa + run*part/2, my = start + slope*mx
              const s = ((mx/w-.5)*.5 + (my/h-.5)*.85)*1.1 + .62*(Math.sin(mx/6+blots[0]) +
                Math.sin(my/5+blots[1]) + Math.sin((mx-my)/10+blots[2]))
              const strength = clamp(Math.abs(s)*1.25-.12) * tone.gain * (s > 0 ? tone.dim : tone.lit) * share * 1.7
              // Draw the same segment at each level, changing only its pressure.
              const pressure = clamp((strength-hue()*.8)*5)
              const alpha = opacity * (.5+hue()*.45), size = width*(.7+hue()*.75)
              const startY = (hue()-.5)*.6, endY = (hue()-.5)*.6
              if (pressure > 0) {
                ctx.strokeStyle = s > 0 ? tone.shade : tone.light
                ctx.globalAlpha = alpha * pressure
                ctx.lineWidth = size
                ctx.beginPath()
                ctx.moveTo(xa, start + slope*xa + startY)
                ctx.lineTo(xa + run*part, start + slope*(xa + run*part) + endY)
                ctx.stroke()
              }
            }
          }
          prev=next; x0=x; y0=y
        }
      }
    }
    const grid = new Uint8Array(w*h)
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) grid[y*w+x]=index(x+.5,y+.5)
    function boundary(i,j,x,y,dx,dy) {
      const a=grid[i], b=grid[j]
      if (a===b) return
      const contrast=Math.sqrt(distance(centers[a],centers[b]))
      if (contrast < 42) return
      const darker = src.lum[i]<src.lum[j]?a:b
      ctx.strokeStyle=contours[darker]
      ctx.lineWidth=(.63+rand()*.41)*clamp(contrast/124,.82,1.6)
      ctx.globalAlpha=clamp((contrast-33)/94,.14,.9)*(.7+rand()*.30)
      ctx.beginPath()
      ctx.moveTo(x+jitter()*.44-dx*.2,y+jitter()*.44-dy*.2)
      ctx.lineTo(x+dx*1.2+jitter()*.47,y+dy*1.2+jitter()*.47)
      ctx.stroke()
    }
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
      const i=y*w+x
      if (x+1<w) boundary(i,i+1,x+1,y,0,1)
      if (y+1<h) boundary(i,i+w,x,y+1,1,0)
    }
    ctx.restore()
    if (decorate) {
      const {stroke} = brush(ctx,seed+280)
      const u=Math.min(ctx.canvas.width/800,ctx.canvas.height/600)
      ctx.save()
      ctx.scale(u,u)
      ctx.translate(92,91)
      stroke('M-24 -23 L-13 -2 L7 1 L-11 14 L-14 38 L-29 19 L-51 22 L-40 2 L-49 -19 L-30 -12Z','#ffc11c',7)
      stroke('M15 -33 L13 -7 M2 -19 L25 -20','#ffbe13',6)
      ctx.translate(ctx.canvas.width/u-186,0)
      stroke('M0 30 C-91 -17 -23 -60 -4 -20 C22 -67 67 -30 0 30Z','#f8475a',8)
      ctx.restore()
    }
  }

  // A distant subject covers only a few cells of the drawing grid. Step closer
  // before sampling so a small boat keeps its windows instead of one gray blob.
  function closeup(image, analysis) {
    if (!analysis?.subject) return [image,analysis]
    const {labels,confidence,subject,side} = analysis
    let x0=side, x1=0, y0=side, y1=0
    for (let i=0;i<labels.length;i++) {
      if (labels[i]!==subject) continue
      const x=i%side, y=Math.floor(i/side)
      x0=Math.min(x0,x); x1=Math.max(x1,x+1)
      y0=Math.min(y0,y); y1=Math.max(y1,y+1)
    }
    if (x1<=x0 || Math.max(x1-x0,y1-y0)>side*.5) return [image,analysis]
    const sx=image.width/side, sy=image.height/side
    const pad=Math.max((x1-x0)*sx,(y1-y0)*sy)*.3
    const left=Math.max(0,Math.floor(x0*sx-pad)), top=Math.max(0,Math.floor(y0*sy-pad))
    const width=Math.min(image.width,Math.ceil(x1*sx+pad))-left
    const height=Math.min(image.height,Math.ceil(y1*sy+pad))-top
    const data=new Uint8ClampedArray(width*height*4)
    for (let y=0;y<height;y++) {
      const start=((top+y)*image.width+left)*4
      data.set(image.data.subarray(start,start+width*4),y*width*4)
    }
    // Blend the enlarged mask between its cells to avoid a staircase outline.
    const near={side,subject,source:analysis.source,labels:new Uint8Array(side*side),confidence:new Uint8Array(side*side)}
    const vote=(x,y)=>{
      const k=Math.min(side-1,Math.max(0,y))*side+Math.min(side-1,Math.max(0,x))
      return labels[k]===subject ? confidence[k]+1 : -confidence[k]-1
    }
    let count=0
    for (let y=0;y<side;y++) for (let x=0;x<side;x++) {
      const u=(left+(x+.5)*width/side)/sx-.5, v=(top+(y+.5)*height/side)/sy-.5
      const i=Math.floor(u), j=Math.floor(v)
      const sum=mix(mix(vote(i,j),vote(i+1,j),u-i),mix(vote(i,j+1),vote(i+1,j+1),u-i),v-j)
      if (sum>0) {near.labels[y*side+x]=subject; count++}
      near.confidence[y*side+x]=Math.min(255,Math.abs(sum))
    }
    return [{width,height,data},{...analysis,...near,coverage:count/(side*side)}]
  }

  // Resample the semantic map in the photo's aspect ratio. At the edge,
  // nearby pixels of similar color get a stronger vote than dissimilar ones.
  function subjectMask(src, analysis) {
    const {w,h,colors} = src
    const {labels,confidence,subject,side} = analysis
    const votes = new Float32Array(w*h)
    const mask = new Uint8Array(w*h)
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
      const u=Math.round((x+.5)/w*(side-1)), v=Math.round((y+.5)/h*(side-1))
      const k=v*side+u
      votes[y*w+x] = (labels[k]===subject?1:-1)*(.25+confidence[k]/255)
    }
    // Semantic labels are coarse. Dense masks already follow thin details
    // like stems and fork handles and need much less edge refinement.
    const radius = analysis.source==='alpha' ? 0 :
      Math.round(Math.max(w,h)*(analysis.source==='saliency' ? .019 : .047))
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
      const p=y*w+x
      let score=0, bg=0, fg=0
      for (let j=Math.max(0,y-radius);j<=Math.min(h-1,y+radius);j+=2) {
        for (let i=Math.max(0,x-radius);i<=Math.min(w-1,x+radius);i+=2) {
          const q=j*w+i
          const weight=1/(1+distance(colors[p],colors[q])/780)**2
          const v=votes[q]
          score+=weight*v*v*v
          if (v>0) fg++
          else bg++
        }
      }
      if (score+votes[p]*1.6>0 && fg*10>bg) mask[p]=1
    }
    // Seal pinholes and remove isolated brush flecks before tracing the edge.
    for (let pass=0;pass<2;pass++) {
      const old=mask.slice()
      for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++) {
        const p=y*w+x
        let sum=0
        for(let j=p-w;j<=p+w;j+=w) sum+=old[j-1]+old[j]+old[j+1]
        mask[p]=sum>=5?1:0
      }
    }

    // Discard small detached fragments, retaining multiple substantial subjects.
    let x0=w, x1=0, y0=h, y1=0
    const queue = new Uint32Array(w*h)
    const indices=[]
    for (let i=0;i<mask.length;i++) {
      if (mask[i]!==1) continue
      queue[0]=i
      mask[i]=2
      let count=1
      for (let t=0;t<count;t++) {
        const p=queue[t]
        for (const q of [p-w,p+w,p-1,p+1]) {
          if (mask[q]===1 && Math.abs(q%w-p%w)<2) {
            queue[count++]=q
            mask[q]=2
          }
        }
      }
      for (let t=0;t<count;t++) {
        const p=queue[t]
        if (count<Math.max(7,w*h*analysis.coverage*(subject===21 ? .009 : .042))) {mask[p]=0; continue}
        indices.push(p)
        x0=Math.min(x0,p%w);x1=Math.max(x1,p%w)
        y0=Math.min(y0,Math.floor(p/w));y1=Math.max(y1,Math.floor(p/w))
      }
    }
    // A stray patch of background inside a coat is often a segmentation hole.
    // Preserve openings between spokes, arms and other non-animal shapes.
    if ([3,8,10,12,13,17].includes(subject)) {
      const seen=new Uint8Array(w*h)
      for (let i=0;i<mask.length;i++) {
        if (mask[i] || seen[i]) continue
        let count=1, border=false
        queue[0]=i
        seen[i]=1
        for (let j=0;j<count;j++) {
          const p=queue[j]
          if (p%w===0 || p%w===w-1 || p<w || p>=w*(h-1)) {border=true;continue}
          for (const q of [p-w,p+w,p-1,p+1]) {
            if(!seen[q] && !mask[q]) {seen[q]=1;queue[count++]=q}
          }
        }
        if (!border && count<indices.length*.12) {
          for (let j=0;j<count;j++) {mask[queue[j]]=2;indices.push(queue[j])}
        }
      }
    }
    return {mask,indices,x0,x1:x1+1,y0,y1:y1+1}
  }

  // Walk directed boundary edges (including holes) and round the stair steps.
  // Use exactly the same contour routine for the whole subject and its colors.
  function contours(grid,w,h,label) {
    const edges=new Map(), pitch=w+1
    function link(a,b) {
      if (edges.has(a)) edges.get(a).push(b)
      else edges.set(a,[b])
    }
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
      const p=y*w+x
      if (grid[p]!==label) continue
      const a=y*pitch+x
      if (!y || grid[p-w]!==label) link(a,a+1)
      if (x===w-1 || grid[p+1]!==label) link(a+1,a+1+pitch)
      if (y===h-1 || grid[p+w]!==label) link(a+1+pitch,a+pitch)
      if (!x || grid[p-1]!==label) link(a+pitch,a)
    }
    const rings=[]
    for (const start of edges.keys()) {
      while (edges.get(start).length) {
        let v=start
        const ring=[]
        do {
          ring.push([v%pitch,Math.floor(v/pitch)])
          v=edges.get(v).pop()
        } while (v!==start)
        if (ring.length>=6) rings.push(ring)
      }
    }
    return rings
  }

  function roundLoop(points,path=new Path2D()) {
    let [x,y]=points.at(-1)
    for(let j=0;j<=points.length;j++) {
      const [nx,ny]=points[j%points.length]
      if (!j) path.moveTo((x+nx)/2,(y+ny)/2)
      else path.quadraticCurveTo(x,y,(x+nx)/2,(y+ny)/2)
      x=nx;y=ny
    }
    path.closePath()
    return path
  }

  function trace(grid,w,h,label,project,step) {
    const path=new Path2D()
    for (const ring of contours(grid,w,h,label)) {
      const count=Math.max(4,Math.round(ring.length/step))
      roundLoop(Array.from({length:count},(_,i)=>project(...ring[Math.floor(i*ring.length/count)])),path)
    }
    return path
  }

  // Paint only the subject, with a paper margin, retaining its real silhouette.
  function focus(ctx,photo,recognized,seed,detail,decorate,wax) {
    const [image,analysis]=closeup(photo,recognized)
    const src=sample(image,Math.round(128+detail*1.22))
    const {w,h}=src
    const {mask,indices,x0,x1,y0,y1}=subjectMask(src,analysis)
    if (indices.length<24) return false
    const {stroke,flat,colorIn,oval,rand}=brush(ctx,seed)
    const field=noiseField(rand)
    const unit=Math.min(ctx.canvas.width/800,ctx.canvas.height/600)
    const width=ctx.canvas.width/unit,height=ctx.canvas.height/unit
    const scale=Math.min(width*.77/(x1-x0),height*.82/(y1-y0))
    const dx=(width-(x1+x0)*scale)/2,dy=(height-(y1+y0)*scale)/2
    const project=(x,y)=>[dx+x*scale+field(x/7,y/7)*3.8,dy+y*scale+field(y/6,x/6+31)*3.8]
    const silhouette=trace(mask,w,h,2,project,4.6-detail*.022)
    const clean=simplify(src,detail<35?4:2)
    // A short box of crayons merges fine tonal variations in fur or feathers.
    const person=analysis.subject===15
    const {labels,centers}=palette(indices.map(i=>clean[i]),Math.round(person?9+detail*.15:4+detail*.072))
    const pencils=centers.map(c=>rgb(person ? pigment(c).map((v,k)=>mix(c[k],v,.27)) : pigment(c)))
    let yellowBird=false
    if (analysis.subject===3) {
      const yellow=indices.filter(i=>{
        const [r,g,b]=clean[i]
        return r>145 && r>g && g>b+32 && r-g<68
      }).length/indices.length
      if (yellow>.32) {
        yellowBird=true
        centers.forEach(([r,g,b],i)=>{
          pencils[i]=r<73 && g<73 ? '#493931' : r>g+57 ? '#ff912c' :
            b>160 && r>220 ? '#fff2bb' : g<130 ? '#ebad42' : '#ffce2b'
        })
      }
    }
    const group=pencils.map(c=>pencils.indexOf(c))
    const grid=new Uint8Array(w*h)
    const area=new Uint32Array(centers.length)
    for(let i=0;i<indices.length;i++) {
      const id=group[labels[i]]
      grid[indices[i]]=id+1
      area[id]++
    }
    const order=centers.map((_,i)=>i).sort((a,b)=>area[b]-area[a])
    const ink='#423029'
    ctx.save()
    ctx.scale(unit,unit)
    if (decorate) {
      const base=Math.min(height-24,dy+y1*scale)
      for (let k=0;k<31;k++) {
        const x=width/2+(rand()-.5)*Math.min((x1-x0)*scale,450)
        stroke('M'+(x-33)+' '+(base+rand()*25)+' l'+(36+rand()*61)+' '+(-6-rand()*21),
          k%3===0?'#62aa50':'#a6d64b',8+rand()*9,.56)
      }
      if (yellowBird && y1<h-2 && x1-x0>(y1-y0)*.66) {
        for (const x of [width/2-36,width/2+46]) {
          stroke('M'+x+' '+(base-55)+' l0 74 l-29 2','#f18e26',12)
          stroke('M'+x+' '+(base+18)+' l-15 11','#f18e26',8)
        }
      }
      // Keep the marks outside the subject's fitted bounds.
      ctx.save()
      ctx.translate(width*.075,height*(yellowBird ? .48 : .31))
      stroke('M0 33 L-8 8 L-33 -1 L-8 -9 L-2 -36 L9 -9 L31 -4 L8 8 Z M27 -45 l2 22 M17 -32 l22 -4','#ffb313',6.5)
      ctx.translate(width*.85,-height*(yellowBird ? .27 : .10))
      stroke('M0 25 C-75 -30 -22 -56 -5 -20 C16 -70 70 -41 0 25Z','#fa414d',8.5)
      ctx.translate(-width*.85,height*.47)
      stroke('M-7 7 l-18 -8 M-1 -15 l-14 -19 M-7 26 l-15 5','#519cec',6)
      ctx.restore()
    }
    ctx.save()
    ctx.clip(silhouette)
    const bounds=[width*.05,0,width*.9,height]
    const fill=(path,color,angle,size)=>{
      const [body,tone]=wax(color)
      colorIn(path,body,bounds,angle,size,.54,tone)
    }
    fill(silhouette,pencils[order[0]],-.68,13)
    for (const i of order.slice(1)) {
      if (area[i]<4) continue
      const shape=trace(grid,w,h,i+1,project,person?2:3.8-detail*.018)
      fill(shape,pencils[i],rand()*1.5-.83,8+rand()*5)
      if (person && Math.max(...centers[i])<93) stroke(shape,ink,2.2,.75)
    }
    ctx.restore()
    stroke(silhouette,ink,7.8)
    // A single high-contrast eye gives small birds a drawn expression.
    if (analysis.subject===3) {
      const eye=features(src).find(p=>p.contrast>68 && p.y<y0+(y1-y0)*.48 &&
        mask[Math.round(p.y)*w+Math.round(p.x)] && p.len<indices.length*.018)
      if (eye) {
        const [x,y]=project(eye.x+.5,eye.y+.5)
        const r=clamp(Math.sqrt(eye.len)*scale*.8,12,22)
        let direction=x>width/2?1:-1
        if (yellowBird) {
          // Use the outline below the eye to find the bill, even when the
          // small tip of the beak was missed in the 33x33 prediction.
          const plumage=indices.filter(i=>Math.floor(i/w)>eye.y)
          const center=plumage.reduce((sum,p)=>sum+p%w,0)/plumage.length
          direction=eye.x>center?1:-1
          let row=Math.round(eye.y+(y1-y0)*.095),edge=Math.round(eye.x)
          for(let j=Math.ceil(eye.y+(y1-y0)*.06);j<eye.y+(y1-y0)*.21;j++) {
            let k=Math.round(eye.x)
            while(k+direction>=x0 && k+direction<x1 && mask[j*w+k+direction]) k+=direction
            if ((k-edge)*direction>0) {edge=k;row=j}
          }
          const billX=dx+edge*scale-direction*11
          const reach=clamp(Math.abs(x-billX)*.65,25,43)
          ctx.save()
          ctx.translate(billX,dy+row*scale)
          ctx.scale(direction*reach/35,reach/35)
          const bill='M-28 -13 Q-6 -11 23 -16 Q49 -19 38 -4 Q22 21 -23 16 Q-33 0 -28 -13Z'
          colorIn(bill,'#ff861f',[-36,-26,88,52],-.42,7)
          stroke(bill,ink,5)
          stroke('M-18 1 Q8 6 35 -5','#b95c1f',3)
          ctx.restore()
        }
        flat(oval(x,y,r,r*1.1),'#332622')
        flat(oval(x-r*.27,y-r*.34,r*.25,r*.28),'#fffdf5')
        if (decorate) {
          const cx=x-direction*r*1.7,cy=y+r*1.84
          for(let k=-2;k<=2;k++) stroke('M'+(cx+k*8)+' '+cy+' l-7 14','#f36c65',7,.82)
        }
      }
    }
    ctx.restore()
    return true
  }


  // canvas is a writable HTMLCanvasElement or OffscreenCanvas. Input is ImageData.
  function paint(canvas, image, {mode='auto',seed=739,detail=45,decorate=true,analysis=null,colorfulness=60}={}) {
    const ctx = canvas.getContext('2d',{willReadFrequently:true})
    detail=clamp(detail,0,100)
    colorfulness=clamp(+(colorfulness ?? 60) || 0,0,100)
    const wax=tones(colorfulness,analysis?.subject===15 ? 1 : .7)
    let actual=mode
    if (actual==='auto' && analysis) {
      const petMode=analysis.subject===12?'dog':analysis.subject===8?'cat':null
      actual=analysis.full ? 'picture' : petMode && analysis.coverage>=.16 ? petMode : analysis.subject?'focus':'picture'
    }
    const face = ['auto','dog','cat'].includes(actual) ? portrait(sample(image,184)) : null
    if (actual==='auto') actual=face.suggested
    ctx.fillStyle = '#fffdf5'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    if (actual==='focus' && (!analysis?.subject || !focus(ctx,image,analysis,seed,detail,decorate,wax))) actual='picture'
    if (actual==='dog' || actual==='cat') pet(ctx,face,actual==='cat',seed,decorate,tones(colorfulness,0))
    else if (actual==='picture') picture(ctx,image,seed,detail,decorate,wax)
    finish(ctx,seed,{scale:clamp(Math.max(canvas.width,canvas.height)/800,.72,3.5),
      wobble: actual==='picture' ? .82-detail*.004 : 1.19, grain: actual==='picture' ? .81 : 1.08})
    return {mode:actual,colorfulness}
  }
  return {paint,brush,finish,random,roundLoop,tones,
    photo:{sample,portrait,closeup,subjectMask,features,simplify,palette,pigment,contours}}
}
