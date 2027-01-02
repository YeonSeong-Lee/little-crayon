// Shared inference engine for DeepLab-v3 and the small U²-NetP graph.
// Keep the factory self-contained so it can run in a file:// worker as well.
function LittleSubject() {
  const ops = ['stem', 'depth', 'point', 'add', 'mean', 'concat', 'pool', 'resize']
  const up4 = c => (c + 3) & ~3

  // Expand per-filter int8 weights once into groups of four output channels.
  // Both backends use the same NHWC layout, with zeroes in unused lanes.
  function decode(buffer, saliencySide=160) {
    const view = new DataView(buffer)
    const salient=view.getUint32(0)===0x4b534d32
    if (!salient && view.getUint32(0)!==0x4b534d31) throw Error('Invalid image model')
    const inputSide=salient ? saliencySide : 257
    if (salient && (inputSide%32 || inputSide<64 || inputSide>320)) throw Error('Invalid saliency size')
    const input={side:inputSide,c:3,channels:4,slot:0}
    const size = view.getUint32(4,true)
    const layers = [input, ...JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,8,size)))]
    const lastUse = layers.map((_,i)=>i)
    let floats = 0
    for (let i=1;i<layers.length;i++) {
      const layer = layers[i], x = layers[layer.x]
      if (salient) layer.side*=inputSide/32
      lastUse[layer.x] = i
      if (layer.other != null) lastUse[layer.other] = i
      layer.channels = up4(layer.c)
      layer.length = layer.side**2 * layer.channels
      layer.opId = ops.indexOf(layer.op)
      if (layer.opId < 0) throw Error('Unknown image model operation')
      if (layer.opId > 2) continue
      const depth = layer.op === 'depth'
      const area = layer.op === 'point' ? 1 : 9
      layer.kernel = depth ? area : area*x.channels
      layer.bias = floats
      layer.weights = floats + layer.channels
      floats = layer.weights + layer.kernel*layer.channels
    }
    const weights = new Float32Array(floats)
    const capacity = [inputSide*inputSide*4]
    const occupied = [0]
    let cursor = 8 + size
    for (let i=1;i<layers.length;i++) {
      const layer = layers[i], x = layers[layer.x]
      // Never alias a source with its output in the same dispatch.
      let slot = occupied.findIndex(old=>lastUse[old]<i)
      if (slot<0) slot=occupied.length
      layer.slot = slot
      occupied[slot]=i
      capacity[slot]=Math.max(capacity[slot]||0,layer.length)
      if (layer.opId>2) continue
      const {op,c,channels,kernel} = layer
      weights.set(new Float32Array(buffer,cursor,c),layer.bias)
      const scale = new Float32Array(buffer,cursor+c*4,c)
      const row = op==='stem' ? x.c*9 : kernel
      const bytes = new Int8Array(buffer,cursor+c*8,c*row)
      for (let co=0;co<c;co++) {
        const base = layer.weights+(co>>2)*kernel*4+(co&3)
        for (let j=0;j<row;j++) {
          const k = op==='stem' && x.c===3 ? Math.floor(j/3)*4+j%3 : j
          const at = op==='depth' ? layer.weights+j*channels+co : base+k*4
          const q=bytes[co*row+j]
          weights[at] = (salient ? q*q*q : q)*scale[co]
        }
      }
      cursor += c*(8+row)
    }
    if (cursor !== buffer.byteLength || layers.at(-1).c!==(salient?1:21)) throw Error('Incomplete image model')
    return {layers,capacity,weights}
  }

  function prepare(image,inputSide=257) {
    const {data,width,height} = image
    const out = new Float32Array(inputSide*inputSide*4)
    for (let y=0;y<inputSide;y++) for(let x=0;x<inputSide;x++) {
      // Bilinear RGB sampling with the same warm paper beneath transparent pixels.
      const u = Math.max(0,(x+.5)*width/inputSide-.5)
      const v = Math.max(0,(y+.5)*height/inputSide-.5)
      const x0=Math.floor(u), y0=Math.floor(v)
      const ix=(y*inputSide+x)*4
      for (let j=0;j<2;j++) for (let i=0;i<2;i++) {
        const k=(Math.min(y0+j,height-1)*width+Math.min(x0+i,width-1))*4
        const w=(i?u-x0:1-u+x0)*(j?v-y0:1-v+y0)
        const a=data[k+3]/255
        out[ix]   += w*((a*data[k]   +(1-a)*255)/127.5-1)
        out[ix+1] += w*((a*data[k+1] +(1-a)*253)/127.5-1)
        out[ix+2] += w*((a*data[k+2] +(1-a)*245)/127.5-1)
      }
    }
    return out
  }

  function prepareSaliency(image,side) {
    const rgb=prepare(image,side)
    const mean=[.485,.456,.406], std=[.229,.224,.225]
    let peak=.08
    for(let i=0;i<rgb.length;i+=4) peak=Math.max(peak,rgb[i]+1,rgb[i+1]+1,rgb[i+2]+1)
    for(let i=0;i<rgb.length;i+=4) {
      for(let c=0;c<3;c++) rgb[i+c]=((rgb[i+c]+1)/peak-mean[c])/std[c]
    }
    return rgb
  }

  function conv(layer,x,src,dst,weights) {
    const {side,channels,bias,kernel,op,stride,dilation} = layer
    const first = op==='stem'
    const patch = first ? new Float32Array(kernel) : null
    // Interior 3x3 layers see many exact zeros after ReLU. Share their
    // nonzero offsets across every output channel at this pixel.
    const nonzero = first && x.c>=16 ? new Uint16Array(kernel) : null
    const depth = op==='depth'
    const ic = x.channels
    for (let pixel=0; pixel<side*side; pixel++) {
      const base=pixel*channels
      if (first || depth) {
        if (depth) {
          for(let c=0;c<ic;c++) dst[base+c]=weights[bias+c]
        } else patch.fill(0)
        const x0=(pixel%side)*stride-dilation
        const y0=Math.floor(pixel/side)*stride-dilation
        for(let ky=0;ky<3;ky++) for(let kx=0;kx<3;kx++) {
          const sx=x0+kx*dilation, sy=y0+ky*dilation
          if (sx<0 || sy<0 || sx>=x.side || sy>=x.side) continue
          const p=(sy*x.side+sx)*ic, k=(ky*3+kx)*ic
          if(depth) {
            const wi=layer.weights+k
            for(let c=0;c<ic;c++) dst[base+c]+=weights[wi+c]*src[p+c]
          } else {
            for(let c=0;c<ic;c++) patch[k+c]=src[p+c]
          }
        }
        if(depth) continue
      }
      const data=first ? patch : src, start=first ? 0 : pixel*ic
      let count=0
      if(nonzero) {
        for(let j=0;j<kernel;j++) if(data[j]!==0) nonzero[count++]=j
      }
      for(let co=0;co<channels;co+=4) {
        let a=weights[bias+co], b=weights[bias+co+1], c=weights[bias+co+2], d=weights[bias+co+3]
        let wi=layer.weights+co*kernel
        if(nonzero) {
          for(let k=0;k<count;k++) {
            const j=nonzero[k], value=data[j], at=wi+j*4
            a+=value*weights[at]; b+=value*weights[at+1]
            c+=value*weights[at+2]; d+=value*weights[at+3]
          }
        } else for(let j=0;j<kernel;j++,wi+=4) {
          const value=data[start+j]
          a+=value*weights[wi]; b+=value*weights[wi+1]
          c+=value*weights[wi+2]; d+=value*weights[wi+3]
        }
        dst[base+co]=a; dst[base+co+1]=b
        dst[base+co+2]=c; dst[base+co+3]=d
      }
    }
    if(layer.act) {
      const limit=layer.act===3 ? 6 : Infinity
      for(let i=0;i<layer.length;i++) dst[i]=Math.max(0,Math.min(limit,dst[i]))
    }
  }

  function resize(src,dst,side,channels) {
    const width=side*2, step=side*channels
    for(let y=0;y<width;y++) for(let x=0;x<width;x++) {
      const i=(x>>1)*channels, j=(y>>1)*step
      const u=x===0||x===width-1 ? i : i+(x%2?channels:-channels)
      const v=y===0||y===width-1 ? j : j+(y%2?step:-step)
      const base=(y*width+x)*channels
      for(let c=0;c<channels;c++) {
        dst[base+c]=(9*src[j+i+c]+3*src[j+u+c]+3*src[v+i+c]+src[v+u+c])/16
      }
    }
  }

  // CPU fallback runs inside the image worker on devices without WebGPU.
  function cpu(model,rgb) {
    const {layers,capacity,weights} = model
    const pool=capacity.map(n=>new Float32Array(n))
    pool[0].set(rgb)
    for (const layer of layers.slice(1)) {
      const x=layers[layer.x], src=pool[x.slot], dst=pool[layer.slot]
      const other=layer.other==null ? null : pool[layers[layer.other].slot]
      switch (layer.op) {
        case 'add':
          for(let i=0;i<layer.length;i++) dst[i]=src[i]+other[i]
          break
        case 'mean':
          for(let c=0;c<x.channels;c++) {
            let sum=0
            for(let i=c;i<x.length;i+=x.channels) sum+=src[i]
            dst[c]=sum/(x.side*x.side)
          }
          break
        case 'concat':
          for(let i=0;i<layer.side**2;i++) {
            const a=x.side===1?0:i*x.channels, b=i*x.channels
            for(let c=0;c<x.channels;c++) {
              dst[b*2+c]=src[a+c]
              dst[b*2+x.channels+c]=other[b+c]
            }
          }
          break
        case 'pool': {
          const ic=x.channels,step=x.side*ic
          for(let i=0;i<layer.side**2;i++) {
            const p=(Math.floor(i/layer.side)*x.side+i%layer.side)*2*ic
            for(let c=0;c<ic;c++) {
              dst[i*ic+c]=Math.max(src[p+c],src[p+ic+c],src[p+step+c],src[p+step+ic+c])
            }
          }
          break
        }
        case 'resize': resize(src,dst,x.side,x.channels); break
        default: conv(layer,x,src,dst,weights)
      }
    }
    const last=layers.at(-1)
    return pool[last.slot].slice(0,last.length)
  }

  // One invocation produces four channels at a spatial location. The only
  // branch in the inner loop is the same for every lane in a workgroup.
  const shader=`
    struct Params {
      kind:u32, side:u32, cin:u32, cout:u32,
      destSide:u32, stride:u32, dilation:u32, activation:u32,
      bias:u32, matrix:u32, count:u32, unused:u32,
    }
    @group(0) @binding(0) var<uniform> p: Params;
    @group(0) @binding(1) var<storage,read> a:array<vec4f>;
    @group(0) @binding(2) var<storage,read> b:array<vec4f>;
    @group(0) @binding(3) var<storage,read> w:array<vec4f>;
    @group(0) @binding(4) var<storage,read_write> outData:array<vec4f>;

    fn project(src:vec4f, i:u32) -> vec4f {
      return src.x*w[i] + src.y*w[i+1u] + src.z*w[i+2u] + src.w*w[i+3u];
    }
    @compute @workgroup_size(64)
    fn main(@builtin(global_invocation_id) id:vec3u) {
      let i=id.x;
      if (i>=p.count) { return; }
      let pix=i/p.cout;
      let c=i%p.cout;
      if (p.kind==3u) { outData[i]=a[i]+b[i]; return; }
      if (p.kind==4u) {
        var sum=vec4f(0.);
        for(var j=0u;j<p.side*p.side;j++) { sum+=a[j*p.cin+c]; }
        outData[i]=sum/f32(p.side*p.side);
        return;
      }
      if (p.kind==5u) {
        if (c<p.cin) { outData[i]=a[select(pix*p.cin,0u,p.side==1u)+c]; }
        else { outData[i]=b[pix*p.cin+c-p.cin]; }
        return;
      }
      if(p.kind==6u) {
        let q=(pix/p.destSide*p.side+pix%p.destSide)*2u*p.cin+c;
        let r=q+p.side*p.cin;
        outData[i]=max(max(a[q],a[q+p.cin]),max(a[r],a[r+p.cin]));
        return;
      }
      if(p.kind==7u) {
        let x=pix%p.destSide;
        let y=pix/p.destSide;
        let x0=x/2u;
        let y0=y/2u;
        let x1=(max(x,1u)-1u)/2u;
        let y1=(max(y,1u)-1u)/2u;
        let u=select(x1,min(x0+1u,p.side-1u),x%2u==1u);
        let v=select(y1,min(y0+1u,p.side-1u),y%2u==1u);
        outData[i]=(9.*a[(y0*p.side+x0)*p.cin+c]+3.*a[(y0*p.side+u)*p.cin+c]+
                    3.*a[(v*p.side+x0)*p.cin+c]+a[(v*p.side+u)*p.cin+c])/16.;
        return;
      }
      var acc=w[p.bias+c];
      if (p.kind==2u) {
        let base=p.matrix+c*p.cin*4u;
        for(var j=0u;j<p.cin;j++) {
          acc+=project(a[pix*p.cin+j],base+j*4u);
        }
      } else {
        let x0=(pix%p.destSide)*p.stride;
        let y0=(pix/p.destSide)*p.stride;
        for(var k=0u;k<9u;k++) {
          // An offset of -1 wraps to a large unsigned value and fails the bound.
          let x=x0+(k%3u)*p.dilation-p.dilation;
          let y=y0+(k/3u)*p.dilation-p.dilation;
          if (x>=p.side || y>=p.side) { continue; }
          let off=(y*p.side+x)*p.cin;
          if (p.kind==1u) { acc+=a[off+c]*w[p.matrix+k*p.cin+c]; }
          else {
            let row=p.matrix+(c*9u+k)*p.cin*4u;
            for(var j=0u;j<p.cin;j++) {
              acc+=project(a[off+j],row+j*4u);
            }
          }
        }
      }
      if (p.activation>0u) { acc=max(acc,vec4f(0.)); }
      if (p.activation==3u) { acc=min(acc,vec4f(6.)); }
      outData[i]=acc;
    }`

  async function gpu(model, rgb) {
    const adapter=await self.navigator.gpu.requestAdapter()
    if (!adapter || adapter.info?.isFallbackAdapter) throw Error('No hardware adapter')
    const device=await adapter.requestDevice()
    const {layers,capacity,weights}=model
    const usage=GPUBufferUsage
    const buffer=(size,usage)=>device.createBuffer({size,usage})
    try {
      device.pushErrorScope('validation')
      const module=device.createShaderModule({code:shader})
      const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}})
      const pool=capacity.map(n=>buffer(n*4,usage.STORAGE|usage.COPY_SRC|usage.COPY_DST))
      const params=new Uint32Array(layers.length*64) // 256-byte aligned offsets
      const config=buffer(params.byteLength,usage.UNIFORM|usage.COPY_DST)
      const matrix=buffer(weights.byteLength,usage.STORAGE|usage.COPY_DST)
      const last=layers.at(-1), bytes=last.length*4
      const read=buffer(bytes,usage.COPY_DST|usage.MAP_READ)
      device.queue.writeBuffer(matrix,0,weights)
      device.queue.writeBuffer(pool[0],0,rgb)
      const encoder=device.createCommandEncoder()
      const pass=encoder.beginComputePass()
      pass.setPipeline(pipeline)
      const layout=pipeline.getBindGroupLayout(0)
      for (let i=1;i<layers.length;i++) {
        const layer=layers[i], x=layers[layer.x]
        params.set([layer.opId, x.side, x.channels/4, layer.channels/4, layer.side,
          layer.stride||1,layer.dilation||1,layer.act||0,layer.bias/4||0,layer.weights/4||0,
          layer.length/4,0],i*64)
        const sources=[pool[x.slot],pool[layers[layer.other??layer.x].slot],matrix,pool[layer.slot]]
        const entries=[{binding:0,resource:{buffer:config,offset:i*256,size:48}},
          ...sources.map((buffer,index)=>({binding:index+1,resource:{buffer}}))]
        pass.setBindGroup(0,device.createBindGroup({layout,entries}))
        pass.dispatchWorkgroups(Math.ceil(layer.length/256))
      }
      pass.end()
      encoder.copyBufferToBuffer(pool[last.slot],0,read,0,bytes)
      device.queue.writeBuffer(config,0,params)
      device.queue.submit([encoder.finish()])
      const error=await device.popErrorScope()
      if (error) throw Error(error.message)
      await read.mapAsync(GPUMapMode.READ)
      const logits=new Float32Array(read.getMappedRange()).slice()
      read.unmap()
      if (!logits.every(Number.isFinite) || !logits.some(v=>v!==0)) throw Error('Invalid GPU output')
      return logits
    } finally {
      device.destroy()
    }
  }

  // The animal generator draws one dog, cat or bird. DeepLab also knows horses,
  // sheep and cows, and sometimes takes a dog for one of them.
  const pets=[3,8,12], animals=[3,8,10,12,13,17]

  // Two animals that do not touch: drawing one of them would erase the other.
  function apart(labels,side) {
    const seen=new Uint8Array(labels.length), queue=new Uint32Array(labels.length)
    let bodies=0
    for(let i=0;i<labels.length;i++) {
      if(seen[i] || !animals.includes(labels[i])) continue
      queue[0]=i
      seen[i]=1
      let count=1
      for(let t=0;t<count;t++) {
        const p=queue[t]
        for(const q of [p-side,p+side,p-1,p+1]) {
          if(seen[q] || !animals.includes(labels[q]) || Math.abs(q%side-p%side)>1) continue
          seen[q]=1
          queue[count++]=q
        }
      }
      if(count>labels.length*.026) bodies++
    }
    return bodies>1
  }

  // Match DeepLab's final align_corners interpolation before choosing a class.
  // Only a small class map and a confidence map need to travel back to the UI.
  function segment(logits) {
    const side=257, labels=new Uint8Array(side*side), confidence=new Uint8Array(side*side)
    const scores=new Float32Array(21)
    const counts=new Uint32Array(21), totals=new Float32Array(21)
    let animal=0, pet=0, person=0
    for(let y=0;y<side;y++) for(let x=0;x<side;x++) {
      const x0=Math.min(31,x>>3), y0=Math.min(31,y>>3)
      const u=x/8-x0, v=y/8-y0, start=(y0*33+x0)*24
      let max=-Infinity, best=0
      for(let c=0;c<21;c++) {
        const i=start+c,j=i+33*24
        const a=logits[i]+u*(logits[i+24]-logits[i])
        const b=logits[j]+u*(logits[j+24]-logits[j])
        const s=a+v*(b-a)
        scores[c]=s
        if(s>max) { max=s;best=c }
      }
      let total=0
      for(let c=0;c<21;c++) total+=Math.exp(scores[c]-max)
      const prob=1/total
      for(const c of animals) {
        const p=Math.exp(scores[c]-max)*prob
        animal+=p
        if(pets.includes(c)) pet+=p
      }
      person+=Math.exp(scores[15]-max)*prob
      labels[y*side+x]=best
      confidence[y*side+x]=Math.round(255*prob)
      counts[best]++
      totals[best]+=prob
    }
    let subject=0
    for (let c=1;c<21;c++) {
      // A dining table is usually the support under the actual subject.
      if (c===11 || counts[c]<side*side*.027 || totals[c]/counts[c]<.68) continue
      if (!subject || totals[c]>totals[subject]) subject=c
    }
    const coverage=subject?counts[subject]/(side*side):0
    const certainty=subject?totals[subject]/counts[subject]:0
    const others=subject ? side*side-counts[0]-counts[subject]-counts[11] : 0
    // Keep the composition when more than one subject shares the frame.
    const pair=apart(labels,side)
    const full=!subject || subject===15 || others>side*side*.07 ||
      counts[15]>side*side*.026 || coverage<.045 || pets.includes(subject) && pair
    const company=pair || animals.filter(c=>counts[c]>side*side*.026).length>1
    // Average probabilities also reveal what no single pixel is sure about.
    animal/=side*side
    pet/=side*side
    person/=side*side
    return {side,labels,confidence,subject,coverage,certainty,full,source:'semantic',company,pair,animal,pet,person}
  }

  // A pet on a sofa may fill too little of 257 pixels to be named. Look again at
  // the middle of the photo, but only at a likely lone animal without its owner.
  const inset=.2
  function unsure(known) {
    return !settled(known) && !known.company && known.animal>=.01 && known.person<=.01
  }
  function middle({data,width:w,height:h}) {
    const left=Math.floor(w*inset), top=Math.floor(h*inset)
    const width=Math.max(1,w-2*left), height=Math.max(1,h-2*top)
    const out=new Uint8ClampedArray(width*height*4)
    for(let y=0;y<height;y++) {
      const start=((top+y)*w+left)*4
      out.set(data.subarray(start,start+width*4),y*width*4)
    }
    return {data:out,width,height}
  }

  // Put the closer look back where it was taken. Beyond its border, whatever
  // looked like any animal at first belongs to the same one.
  function closer(known,near) {
    const {side,subject}=near
    if(!pets.includes(subject) || near.full || near.coverage<.1) return known
    const labels=new Uint8Array(side*side), confidence=new Uint8Array(side*side)
    let count=0
    for(let y=0;y<side;y++) for(let x=0;x<side;x++) {
      const i=y*side+x
      const u=Math.floor(((x+.5)/side-inset)/(1-2*inset)*side)
      const v=Math.floor(((y+.5)/side-inset)/(1-2*inset)*side)
      const inside=u>=0 && u<side && v>=0 && v<side
      const from=inside?near:known, k=inside?v*side+u:i
      labels[i]=!inside && animals.includes(from.labels[k]) ? subject : from.labels[k]
      confidence[i]=from.confidence[k]
      if(labels[i]===subject) count++
    }
    // An animal seen at first may still stand apart from the one in the middle.
    if(apart(labels,side)) return {...known,full:true,company:true}
    return {...near,labels,confidence,coverage:count/(side*side),backend:known.backend}
  }

  // Class 21 means a foreground with no assigned name. A low-contrast or
  // nearly empty prediction must never erase a landscape or a group photo.
  // Judge the mask by its average certainty more than by its size: a lighthouse
  // filling 2% of the frame is as much a subject as a cake filling 40%.
  function foreground(probability,side,source) {
    const n=side*side, labels=new Uint8Array(n), confidence=new Uint8Array(n)
    const edge=Math.round(side*.012)
    let count=0, total=0, clear=0, peak=0, left=0, right=0
    for(let i=0;i<n;i++) {
      const p=probability[i]
      peak=Math.max(peak,p)
      confidence[i]=Math.round(Math.abs(2*p-1)*255)
      if(p<.1) clear++
      if(p<.5) continue
      labels[i]=21
      count++
      total+=p
      if(i%side<edge) left++
      if(i%side>=side-edge) right++
    }
    const coverage=count/n, certainty=total/Math.max(1,count)
    const alpha=source==='alpha'
    if(alpha ? coverage<.003 || coverage>.97 :
      peak<.85 || coverage<.008 || coverage>.87 || certainty<.7 || clear<n*.09) return null
    // Ridges, shorelines and fields run off both sides of the photo. Objects
    // rarely do; a few stray pixels do not count. The outline of a mere
    // speck is too coarse to enlarge.
    const crossing=Math.min(left,right)>edge*side*.005
    const full=!alpha && (certainty<.8 || coverage<.016 || coverage>.8 || crossing)
    return {side,labels,confidence,subject:21,coverage,full,source}
  }

  // DeepLab knows names and U²-NetP knows outlines. A clearly named animal goes
  // straight to the animal generator and a large person keeps the composition,
  // so neither needs the second model. Nor does a pet with company: a finer
  // outline would not change the decision to draw the whole photo.
  function settled({subject,full,coverage,company}) {
    return subject===15 ? coverage>=.12 : pets.includes(subject) && (!full || !!company)
  }

  // Keep the finer outline, and the name too if both models mean the same thing.
  function combine(known,found) {
    if(!found || !known.subject) return found || known
    const {side,labels}=found
    const inside=new Uint32Array(21)
    let count=0
    for(let i=0;i<labels.length;i++) {
      if(!labels[i]) continue
      const x=Math.floor((i%side+.5)*known.side/side)
      const y=Math.floor((Math.floor(i/side)+.5)*known.side/side)
      inside[known.labels[y*known.side+x]]++
      count++
    }
    const {subject}=known
    // The outline may miss the owner next to a dog, or merge a dog and a cat.
    // Cutting out one would erase the other, so draw the whole photo.
    const area=new Uint32Array(21)
    for(const v of known.labels) area[v]++
    const company=[3,8,10,12,13,15,17].some(c=>c!==subject && area[c]>known.labels.length*.026)
    if(company) return known.full ? known : {...known,full:true}
    // A person who belongs to the subject still keeps the whole composition.
    const posed=subject===15 && inside[15]/labels.length>known.coverage*.4
    if(found.full || inside[15]>count*.2 || posed) return known
    const named=inside[subject]
    const others=count-named-inside[0]-inside[11]
    if(subject===15 || named<count*.5 || others>count*.2) return found
    return {...found,subject,labels:labels.map(v=>v && subject)}
  }

  // Multiple uncertain class labels sometimes belong to one coat. Ask about
  // the full silhouette, including subjects outside the central crop. Never
  // replace a settled pet, a group or an owner with a single new character.
  function needsOutlineLook(first,found) {
    return found.source==='saliency' && !found.full && !pets.includes(found.subject) &&
      !first.pair && !(first.company && first.subject) && first.subject!==15 &&
      first.animal>=.045 && first.pet>=.01 && first.person<=.01
  }
  function outlineInput({width,height,data},{side,labels}) {
    let l=side,r=0,t=side,b=0
    for(let i=0;i<labels.length;i++) if(labels[i]) {
      const x=i%side,y=Math.floor(i/side)
      l=Math.min(l,x);r=Math.max(r,x+1)
      t=Math.min(t,y);b=Math.max(b,y+1)
    }
    // Square padding preserves the animal's proportions. Suppress distracting
    // backgrounds but retain context just beyond the imperfect mask edge.
    const size=1.4*Math.max((r-l)*width,(b-t)*height)/side
    const left=(l+r)*width/(2*side)-size/2, top=(t+b)*height/(2*side)-size/2
    const step=size/257, samples=Math.max(1,Math.min(6,Math.round(step)))
    const rgb=new Float32Array(257*257*4), inside=new Uint8Array(257*257)
    for(let y=0;y<257;y++) for(let x=0;x<257;x++) {
      const u=left+x*step, v=top+y*step, i=y*257+x
      const a=Math.floor((u+step*.5)*side/width), d=Math.floor((v+step*.5)*side/height)
      if(a<0 || d<0 || a>=side || d>=side) continue
      inside[i]=labels[d*side+a]!==0
      const weight=(inside[i]?1:.15)/(samples*samples)
      for(let j=0;j<samples;j++) for(let k=0;k<samples;k++) {
        const px=Math.floor(u+(k+.5)*step/samples),py=Math.floor(v+(j+.5)*step/samples)
        if(px<0 || py<0 || px>=width || py>=height) continue
        const index=(py*width+px)*4
        for(let c=0;c<3;c++) rgb[4*i+c]+=weight*(data[index+c]/127.5-1)*data[index+3]/255
      }
    }
    return {rgb,inside}
  }
  function nameOutline(found,inside,look) {
    const {subject,labels,full,company,coverage}=look
    // Overriding an unnamed shape needs stronger agreement than the first
    // pass. Confusing two species changes the entire drawing, including ears.
    if(full || company || !pets.includes(subject) || coverage<.09 || look.certainty<.95) return found
    let area=0,match=0,count=0
    for(let i=0;i<inside.length;i++) {
      area+=inside[i]
      if(labels[i]!==subject) continue
      count++
      match+=inside[i]
    }
    if(match<count*.7 || match<area*.5) return found
    return {...found,subject,labels:found.labels.map(v=>v && subject)}
  }

  function alphaMask(image) {
    const {data,width,height}=image, side=256
    const alpha=new Float32Array(side*side)
    let empty=0
    for(let y=0;y<side;y++) for(let x=0;x<side;x++) {
      const i=Math.floor((y+.5)*height/side)*width+Math.floor((x+.5)*width/side)
      const p=data[4*i+3]/255
      alpha[y*side+x]=p
      if(p<.08) empty++
    }
    return empty>alpha.length*.03 ? foreground(alpha,side,'alpha') : null
  }

  async function findForeground(image,buffer,hardware) {
    async function look(side,run,backend) {
      const logits=await run(decode(buffer,side),prepareSaliency(image,side))
      const probability=new Float32Array(side*side)
      let peak=0
      for(let i=0;i<probability.length;i++) {
        probability[i]=1/(1+Math.exp(-logits[i*4]))
        peak=Math.max(peak,probability[i])
      }
      const result=foreground(probability,side,'saliency')
      return {peak,result:result && {...result,backend}}
    }
    if(hardware) {
      try { return (await look(256,gpu,'webgpu')).result } catch { /* Try the CPU. */ }
    }
    // CPU inference stays in the worker. Start with a small mask. Take a closer
    // look only if something is there but unclear, and only on a device fast
    // enough to finish well before the page falls back to the plain drawing.
    const start=performance.now()
    const first=await look(160,cpu,'cpu')
    if(first.result && !first.result.full || first.peak<.3 || performance.now()-start>4000) return first.result
    try { return (await look(224,cpu,'cpu')).result || first.result }
    catch { return first.result }
  }

  async function analyze(image,buffer,saliency) {
    const start=performance.now()
    const model=decode(buffer)
    const rgb=prepare(image)
    let logits,backend='cpu'
    if (self.navigator.gpu) {
      try {
        logits=await gpu(model,rgb)
        backend='webgpu'
      } catch { /* Device unavailable or lost. Keep the image local. */ }
    }
    if (!logits) logits=cpu(model,rgb)
    const first={...segment(logits),backend}
    let known=first
    // A slow device needs the rest of its time for the outline and the drawing.
    if(unsure(known) && performance.now()-start<2500) {
      try {
        const crop=prepare(middle(image))
        const near=segment(backend==='webgpu' ? await gpu(model,crop) : cpu(model,crop))
        known=closer(first,near)
      } catch { /* Keep the first look. */ }
    }
    // The closer look ends at its border, so its animal still needs an outline.
    // If it found company instead, an outline would leave only one of the two.
    if(!saliency || settled(first) || known!==first && known.full) return known
    const alpha=alphaMask(image)
    if(alpha) return combine(known,{...alpha,backend})
    let result=known
    try {
      result=combine(known,await findForeground(image,saliency,backend==='webgpu'))
      if(needsOutlineLook(first,result) && performance.now()-start<3500) {
        const {rgb,inside}=outlineInput(image,result)
        const look=segment(backend==='webgpu' ? await gpu(model,rgb) : cpu(model,rgb))
        result=nameOutline(result,inside,look)
      }
    } catch { /* Keep the last valid result if an optional pass fails. */ }
    return result
  }
  return {analyze,decode,prepare,prepareSaliency,cpu,gpu,segment,foreground,settled,combine,unsure,middle,closer,
    needsOutlineLook,outlineInput,nameOutline}
}
