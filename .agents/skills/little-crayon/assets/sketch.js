// Conditional vector flow. One example produces either a complete character
// (108 pen positions) or the residuals of a closed freehand outline (32 points)
// followed by four pen values learned jointly with the coordinates.
// Training and the binary format are in tools/train_sketch.py.
function LittleSketch() {
  const steps = 12
  // KCF3 animal conditions, in training order. All zero means the original pose.
  const reactions = ['wave','love','sleepy','wow']
  function decode(buffer, kind) {
    const view = new DataView(buffer)
    if (view.getUint32(0) !== 0x4b434633) throw Error('Invalid sketch model')
    let pos = 4, model
    const floats = n => {
      const values = new Float32Array(buffer,pos,n)
      pos += n*4
      return values
    }
    for (const [name,dim,hints,width] of [['animal',220,20,256],['contour',68,72,128]]) {
      if (view.getUint32(pos,true)!==dim || view.getUint32(pos+4,true)!==hints ||
          view.getUint32(pos+8,true)!==width) throw Error('Unexpected sketch layout')
      pos+=12
      const mean=floats(dim), scale=floats(dim)
      const input=dim+hints+4
      const layers=[]
      let count=0, columns=input
      for (const rows of [width,width,width,dim]) {
        const bias=floats(rows), unit=floats(rows)
        const bytes=new Int8Array(buffer,pos,rows*columns)
        pos+=bytes.length
        layers.push({rows,columns,offset:count,bias,unit,bytes})
        count+=rows*(columns+1)
        columns=rows
      }
      if (name!==kind) continue
      const weights=new Float32Array(count)
      for(const {rows,columns,offset,bias,unit,bytes} of layers) {
        weights.set(bias,offset)
        for(let r=0;r<rows;r++) {
          const start=r*columns
          for(let j=start;j<start+columns;j++) weights[offset+rows+j]=bytes[j]*unit[r]
        }
      }
      model={dim,hints,width,input,mean,scale,layers,weights}
    }
    if (!model || pos!==buffer.byteLength) throw Error('Incomplete sketch model')
    return model
  }

  function initial(model,conditions,seed,silliness) {
    // Identical Gaussian starting points and time codes for both backends.
    const {input,dim,hints}=model
    const data=new Float32Array(steps*4+conditions.length*input)
    // This basis is part of the training inputs (tools/sketches.py). It is
    // held fixed alongside the photo features throughout the twelve steps.
    if(!Number.isFinite(silliness) || silliness<0 || silliness>100) throw Error('Invalid silliness')
    const u=silliness/50-1
    const style=[3*u,3*u,2*Math.max(u,0),2*Math.min(u,0)]
    let state=seed|0 || 1
    function random() {
      state ^= state<<13
      state ^= state>>>17
      state ^= state<<5
      return ((state>>>0)+.5)/4294967296
    }
    for(let i=0;i<steps;i++) {
      const t=i/steps
      data.set([t*4-2,Math.sin(Math.PI*t)*2,Math.cos(Math.PI*t)*2,t*t*3],i*4)
    }
    for(let k=0;k<conditions.length;k++) {
      const row=steps*4+k*input
      const c=conditions[k]
      if (c.length+style.length!==hints || !c.every(Number.isFinite)) throw Error('Invalid sketch conditioning')
      data.set(c,row+dim)
      data.set(style,row+dim+c.length)
      for(let j=0;j<dim;j+=2) {
        const r=Math.sqrt(-2*Math.log(random())), a=random()*Math.PI*2
        data[row+j]=r*Math.cos(a)
        data[row+j+1]=r*Math.sin(a)
      }
    }
    return data
  }

  function cpu({input,width,dim,layers,weights}, data, count) {
    const result=new Float32Array(count*dim)
    const a=new Float32Array(width), b=new Float32Array(width)
    for(let k=0;k<count;k++) {
      const row=steps*4+k*input
      const state=data.slice(row,row+input)
      for(let i=0;i<steps;i++) {
        state.set(data.subarray(i*4,i*4+4),input-4)
        let src=state, dst=a
        for (const {columns,rows,offset} of layers) {
          let at=offset+rows
          for(let y=0;y<rows;y++) {
            let sum=weights[offset+y]
            for(let j=0;j<columns;j++) sum+=src[j]*weights[at++]
            dst[y]=rows===dim ? sum : sum/(1+Math.exp(-sum))
          }
          src=dst
          dst=dst===a ? b : a
        }
        for(let j=0;j<dim;j++) state[j]+=(src[j]-state[j])/(steps-i)
      }
      result.set(state.subarray(0,dim),k*dim)
    }
    return result
  }

  // A workgroup owns one drawing. Keep its four dense layers and all Euler
  // steps in shared memory. No per-layer copies or readbacks to JavaScript.
  function shader({input,dim,width,layers}) {
    return `
      @group(0) @binding(0) var<storage,read> data:array<vec4f>;
      @group(0) @binding(1) var<storage,read> weights:array<vec4f>;
      @group(0) @binding(2) var<storage,read_write> result:array<vec4f>;
      var<workgroup> layer:array<vec4f,${Math.max(width,input)/4}>;

      fn dense(i:u32, base:u32, rows:u32, cols:u32) -> vec4f {
        var v=weights[base+i];
        let start=base+rows+i*4u*cols;
        for(var j=0u;j<cols;j++) {
          let a=layer[j];
          v+=vec4f(dot(a,weights[start+j]),dot(a,weights[start+cols+j]),
                   dot(a,weights[start+2u*cols+j]),dot(a,weights[start+3u*cols+j]));
        }
        return v;
      }
      @compute @workgroup_size(${Math.max(width,input)/4})
      fn main(@builtin(local_invocation_index) i:u32, @builtin(workgroup_id) group:vec3u) {
        let row=${steps}u+group.x*${input/4}u;
        var x=vec4f(0.);
        if(i<${input/4}u){x=data[row+i];}
        for(var step=0u;step<${steps}u;step++){
          layer[i]=select(x,data[step],i==${input/4-1}u);
          workgroupBarrier();
          var v=vec4f(0.);
          ${layers.map(({rows,columns,offset},index)=>`
            if(i<${rows/4}u) {
              v=dense(i,${offset/4}u,${rows/4}u,${columns/4}u);
            }
            workgroupBarrier();
            ${index===3 ? '' : 'layer[i]=v/(1.+exp(-v)); workgroupBarrier();'}
          `).join('')}
          if(i<${dim/4}u) { x+=(v-x)/f32(${steps}u-step); }
        }
        if(i<${dim/4}u){result[group.x*${dim/4}u+i]=x;}
      }`
  }

  async function gpu(model,data,count) {
    const adapter=await self.navigator.gpu.requestAdapter()
    if(!adapter || adapter.info?.isFallbackAdapter) throw Error('No hardware adapter')
    const device=await adapter.requestDevice()
    try {
      device.pushErrorScope('validation')
      const module=device.createShaderModule({code:shader(model)})
      const pipeline=await device.createComputePipelineAsync({layout:'auto', compute:{module,entryPoint:'main'}})
      const U=GPUBufferUsage
      const size=count*model.dim*4
      const out=device.createBuffer({size,usage:U.STORAGE|U.COPY_SRC})
      const read=device.createBuffer({size,usage:U.COPY_DST|U.MAP_READ})
      const buffers=[data,model.weights].map(value=>{
        const buf=device.createBuffer({size:value.byteLength,usage:U.STORAGE|U.COPY_DST})
        device.queue.writeBuffer(buf,0,value)
        return buf
      })
      const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
        entries:[...buffers,out].map((buffer,binding)=>({binding,resource:{buffer}}))})
      const encoder=device.createCommandEncoder()
      const pass=encoder.beginComputePass()
      pass.setPipeline(pipeline)
      pass.setBindGroup(0,group)
      pass.dispatchWorkgroups(count)
      pass.end()
      encoder.copyBufferToBuffer(out,0,read,0,size)
      device.queue.submit([encoder.finish()])
      const error=await device.popErrorScope()
      if(error) throw Error(error.message)
      await read.mapAsync(GPUMapMode.READ)
      const values=new Float32Array(read.getMappedRange()).slice()
      read.unmap()
      if(!values.every(Number.isFinite) || !values.some(v=>v!==0)) throw Error('Invalid GPU sketch')
      return values
    } finally { device.destroy() }
  }

  async function generate(buffer,kind,conditions,seed,backend='auto',silliness=50,reaction='auto') {
    if (!conditions.length || conditions.length>128) throw Error('Invalid drawing count')
    if (reaction!=='auto' && (kind!=='animal' || !reactions.includes(reaction))) throw Error('Invalid reaction')
    const model=decode(buffer,kind)
    const pose=reactions.map(name=>name===reaction ? 4 : 0)
    const hints=kind==='animal' ? conditions.map(c=>[...c,...pose]) : conditions
    const data=initial(model,hints,seed,silliness)
    let values
    if(backend!=='cpu' && self.navigator.gpu) {
      try { values=await gpu(model,data,conditions.length) }
      catch(error) { if(backend==='webgpu') throw error }
    }
    if(!values && backend==='webgpu') throw Error('WebGPU unavailable')
    const used=values?'webgpu':'cpu'
    if(!values) values=cpu(model,data,conditions.length)
    const {dim,mean,scale}=model
    for(let j=0;j<values.length;j++) {
      values[j]=values[j]*scale[j%dim]+mean[j%dim]
      if(!Number.isFinite(values[j]) || Math.abs(values[j])>4) throw Error('Invalid pen position')
    }
    // Adjacent regions share the same set of crayons. Pool their predictions
    // so narrow and broad outlines don't get different brush widths.
    const pen=[0,0,0,0]
    const points=conditions.map((_,i)=>{
      const end=(i+1)*dim-4
      for(let j=0;j<4;j++) pen[j]+=values[end+j]/conditions.length
      return values.subarray(i*dim,end)
    })
    const [pressure,wax,face,shortcut]=pen.map(v=>Math.max(.25,Math.min(2.5,v)))
    return {backend:used,points,pen:{pressure,wax,face,shortcut}}
  }
  return {generate,reactions}
}
