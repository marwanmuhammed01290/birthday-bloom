import {shaders} from './shaders.js';
import {createSoftwareRenderer} from './software-renderer.js';
const $=id=>document.getElementById(id);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const ease=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const demoData={name:'',msg:'كل سنة وأنت طيب، وعقبال سنين مليانة فرحة ونجاح وأيام حلوة.\n\nيا رب كل اللي بتتمناه يتحقق، وتفضل دايمًا مبسوط. ❤️',from:''};
function encodeGift(data){
  const bytes=new TextEncoder().encode(JSON.stringify(data));
  let str='';for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(str).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
function decodeGift(hash){
  if(!hash.startsWith('#gift='))return null;
  try{
    let s=hash.slice(6).replaceAll('-','+').replaceAll('_','/');
    let d=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s),c=>c.charCodeAt(0))));
    if(typeof d.msg!=='string'||!d.msg.trim())return null;
    return {name:typeof d.name==='string'?d.name.slice(0,80):'',msg:d.msg.slice(0,6000),from:typeof d.from==='string'?d.from.slice(0,100):''};
  }catch{return null}
}
function makeLink(data){
  const url=new URL(location.href);url.search='';url.hash='gift='+encodeGift(data);return url.href;
}
const data=decodeGift(location.hash);
if(!data && location.hash!=='#demo'){
  $('composer').hidden=false;
  $('gift-form').addEventListener('submit',e=>{
    e.preventDefault();
    const d={name:$('recipient').value.trim(),msg:$('message').value.trim(),from:$('sender').value.trim()};
    if(!d.msg){$('message').focus();return;}
    const href=makeLink(d);$('gift-url').value=href;$('preview').href=href;$('share-panel').hidden=false;$('copy-result').textContent='';
    $('share-panel').scrollIntoView({behavior:reduced?'instant':'smooth',block:'nearest'});
  });
  $('copy').addEventListener('click',async()=>{
    const field=$('gift-url');try{await navigator.clipboard.writeText(field.value);$('copy-result').textContent='تم نسخ لينك الهدية.'}
    catch{field.focus();field.select();$('copy-result').textContent='حددنا اللينك، انسخه من هنا.'}
  });
  $('demo').addEventListener('click',()=>{const u=new URL(location.href);u.hash='demo';window.open(u.href,'_blank','noopener')});
}else{
  runGift(data||demoData);
}
async function runGift(gift){
  $('gift').hidden=false;
  if(gift.name)$('birthday-title').textContent='Happy Birthday, '+gift.name;
  $('letter-to').textContent=gift.name?'إلى '+gift.name+'،':'كل سنة وأنت بخير';
  $('letter-signature').textContent=gift.from;
  $('accessible-letter').textContent=gift.msg;
  const dialog=$('letter-dialog'),paper=$('letter-text');
  let timer=0;
  let chunks=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(gift.msg)].map(x=>x.segment):Array.from(gift.msg);
  function stopTyping(){clearTimeout(timer);paper.textContent=gift.msg;$('skip-type').hidden=true;}
  function openLetter(){
    if(dialog.open)return;
    clearTimeout(timer);$('surprise').hidden=true;paper.textContent='';$('skip-type').hidden=false;dialog.showModal();$('close-letter').focus();
    if(reduced){stopTyping();return}
    let i=0;
    const start=performance.now()+1450;
    function tick(){
      if(!dialog.open)return;
      i=Math.min(chunks.length,Math.max(0,Math.floor((performance.now()-start)/30)));
      paper.textContent=chunks.slice(0,i).join('');
      if(i<chunks.length)timer=setTimeout(tick,36);else $('skip-type').hidden=true;
    }
    timer=setTimeout(tick,1450);
  }
  $('open-letter').onclick=openLetter;$('fallback-open').onclick=openLetter;$('skip-type').onclick=stopTyping;
  $('close-letter').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
  dialog.addEventListener('close',()=>{clearTimeout(timer);if($('unsupported').hidden)$('surprise').hidden=false;});
  try{await renderer()}catch(err){console.error(err);$('loading').hidden=true;$('unsupported').hidden=false;$('hint').hidden=true;$('growing').hidden=true;}
  async function renderer(){
    const canvas=$('bouquet');

    const res=await fetch('./bouquet.bin');
    if(!res.ok)throw Error('Could not load bouquet');
    let buf=await res.arrayBuffer();
    const head=new Uint8Array(buf,0,2);
    if(head[0]===31&&head[1]===139){
      if(!('DecompressionStream' in window))throw Error('Browser decompression unavailable');
      buf=await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    }
    const header=new Uint32Array(buf,0,2),nP=header[0],nM=header[1];
    if(buf.byteLength!==8+nM*28+nP*44)throw Error('Invalid scene buffer');
    const mesh=new Float32Array(buf,8,nM*7),particles=new Float32Array(buf,8+nM*28,nP*11);
    const gl=canvas.getContext('webgl',{alpha:true,antialias:false,premultipliedAlpha:true,powerPreference:'high-performance',depth:true});
    function compile(src,type){
      const sh=gl.createShader(type);gl.shaderSource(sh,'precision highp float;\n'+src);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;
    }
    function program(vert,frag,attrs,stride,data){
      const p=gl.createProgram();let v=compile(vert,gl.VERTEX_SHADER),f=compile(frag,gl.FRAGMENT_SHADER);
      gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);
      if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
      const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
      const attributes=attrs.map(([name,num,offset])=>[gl.getAttribLocation(p,name),num,offset]);
      const uniforms=Object.fromEntries(['uProj','uView','uModel','uReveal','uTime','uPointScale'].map(name=>[name,gl.getUniformLocation(p,name)]));
      return {p,buffer,attributes,stride,uniforms};
    }
    let m,p,software;
    if(gl){
    m=program(shaders.VELVET_VERT,shaders.VELVET_FRAG,[['aPos',3,0],['aCol',3,12],['aOrder',1,24]],28,mesh);
    p=program(shaders.PARTICLE_VERT,shaders.PARTICLE_FRAG,[['aPos',3,0],['aCol',3,12],['aSize',1,24],['aOrder',1,28],['aPhase',1,32],['aType',1,36],['aTrail',1,40]],44,particles);
    gl.clearColor(0,0,0,0);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
    }else software=createSoftwareRenderer(canvas,mesh,particles);
    const proj=new Float32Array(16),view=new Float32Array(16),model=new Float32Array(16);
    view[0]=view[5]=view[10]=view[15]=1;view[13]=-.02;
    const f=1/Math.tan(48*Math.PI/360);
    let yaw=0,pitch=0,zoom=0,previous=performance.now(),elapsed=reduced?10:0,finished=false;
    let touches=new Map();
    canvas.addEventListener('pointerdown',e=>{e.preventDefault();canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,{x:e.clientX,y:e.clientY})});
    canvas.addEventListener('pointermove',e=>{
      if(!touches.has(e.pointerId))return;
      let old=touches.get(e.pointerId);
      if(touches.size===1){yaw+=.0085*(e.clientX-old.x);pitch=clamp(pitch+.006*(e.clientY-old.y),-.55,.55)}
      else {
        const other=[...touches.entries()].find(([id])=>id!==e.pointerId)?.[1];
        if(other){const oldDist=Math.hypot(old.x-other.x,old.y-other.y),newDist=Math.hypot(e.clientX-other.x,e.clientY-other.y);zoom=clamp(zoom-(newDist-oldDist)*.025,-3,7);}
      }
      touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>touches.delete(e.pointerId));
    canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom+e.deltaY*.012,-3,7)},{passive:false});
    $('loading').hidden=true;$('hint').hidden=false;$('growing').hidden=false;
    function draw(obj,mode,count,reveal,t,scale){
      gl.useProgram(obj.p);const u=obj.uniforms;
      gl.uniformMatrix4fv(u.uProj,false,proj);gl.uniformMatrix4fv(u.uView,false,view);gl.uniformMatrix4fv(u.uModel,false,model);
      gl.uniform1f(u.uReveal,reveal);if(u.uTime!==null)gl.uniform1f(u.uTime,t);if(u.uPointScale!==null)gl.uniform1f(u.uPointScale,scale);
      gl.bindBuffer(gl.ARRAY_BUFFER,obj.buffer);
      for(const [loc,num,off] of obj.attributes)if(loc>=0){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,num,gl.FLOAT,false,obj.stride,off)}
      gl.drawArrays(mode,0,count);
      for(const [loc] of obj.attributes)if(loc>=0)gl.disableVertexAttribArray(loc);
    }
    let lost=false;canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;$('unsupported').hidden=false;$('growing').hidden=true;$('surprise').hidden=true});
    function frame(now){
      if(lost)return;
      elapsed+=Math.max(0,(now-previous)/1000);previous=now;
      const t=elapsed, reveal=ease(0,9.5,t)*1.15;
      const dpr=Math.min(devicePixelRatio||1,1.7);
      const w=Math.max(2,Math.round(canvas.clientWidth*dpr)),h=Math.max(2,Math.round(canvas.clientHeight*dpr));
      if(gl&&(canvas.width!==w||canvas.height!==h)){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}
      const aspect=w/h;
      proj.fill(0);proj[0]=f/aspect;proj[5]=f;proj[10]=-(80+.2)/(80-.2);proj[11]=-1;proj[14]=-2*80*.2/(80-.2);
      // Fit the original geometry even on narrow screens; allow manual zoom after assembly.
      const fit=Math.max(14.3,8.15*f/(2*aspect)+1.55);
      view[14]=-Math.max(5,fit+1.0*(1-ease(0,9.5,t))+zoom);
      const y=yaw+(reduced?0:Math.sin(t*.45)*.25),x=pitch+(reduced?0:Math.sin(t*.30)*.045);
      let cy=Math.cos(y),sy=Math.sin(y),cx=Math.cos(x),sx=Math.sin(x);
      model.set([cy,sx*sy,-cx*sy,0,0,cx,sx,0,sy,-sx*cy,cx*cy,0,0,0,0,1]);
      const pointScale=h/960*1.55;
      if(software)software(t,reveal,-view[14],y,x);else{
      gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.BLEND);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(2.5,2.5);draw(m,gl.TRIANGLES,nM,reveal,t,pointScale);gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.depthMask(false);draw(p,gl.POINTS,nP,reveal,t,pointScale);gl.depthMask(true);gl.disable(gl.BLEND);}
      if(!finished && t>=9.8){finished=true;$('growing').hidden=true;$('hint').hidden=true;$('surprise').hidden=false;}
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
}
