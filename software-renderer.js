// Canvas 2D fallback: project the original 3D mesh and particles with CPU depth testing.
export function createSoftwareRenderer(canvas,mesh,particles){
  const ctx=canvas.getContext('2d',{alpha:true});
  if(!ctx)throw new Error('Canvas rendering unavailable');
  let w,h,img,z;
  const f=1/Math.tan(Math.PI*48/360);
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  const smooth=(a,b,x)=>{const s=clamp((x-a)/(b-a),0,1);return s*s*(3-2*s)};
  // Reusable projected mesh vertices.
  const vs=new Float32Array(mesh.length/7*3);
  let last=-1;
  return function draw(t,reveal,cam,yaw,pitch){
    // Software render at a manageable resolution; CSS scales to device pixels.
    const scale=Math.min(1.25,610/canvas.clientHeight,540/canvas.clientWidth);
    const nw=Math.max(2,Math.round(canvas.clientWidth*scale)),nh=Math.max(2,Math.round(canvas.clientHeight*scale));
    if(w!==nw||h!==nh){
      w=canvas.width=nw;h=canvas.height=nh;img=ctx.createImageData(w,h);z=new Float32Array(w*h);
    }
    if(t-last<.041 && t>=last)return;
    last=t;
    let pix=img.data;pix.fill(0);z.fill(Infinity);
    const cx=Math.cos(pitch),sx=Math.sin(pitch),cy=Math.cos(yaw),sy=Math.sin(yaw),focal=h*f/2;
    // Match the position and depth of the OpenGL renderer.
    for(let a=0,b=0;a<mesh.length;a+=7,b+=3){
      const x=mesh[a],y=mesh[a+1],zz=mesh[a+2],rx=cy*x+sy*zz,rz=-sy*x+cy*zz,ry=cx*y-sx*rz,depth=cam-(sx*y+cx*rz);
      vs[b]=w/2+rx*focal/depth;vs[b+1]=h/2-(ry-.02)*focal/depth;vs[b+2]=depth;
    }
    for(let a=0,b=0;a<mesh.length;a+=21,b+=9){
      let order=(mesh[a+6]+mesh[a+13]+mesh[a+20])/3;
      if(order>reveal)continue;
      let x0=vs[b],y0=vs[b+1],d0=vs[b+2],
          x1=vs[b+3],y1=vs[b+4],d1=vs[b+5],
          x2=vs[b+6],y2=vs[b+7],d2=vs[b+8];
      let minx=Math.max(0,Math.ceil(Math.min(x0,x1,x2))),maxx=Math.min(w-1,Math.floor(Math.max(x0,x1,x2)));
      let miny=Math.max(0,Math.ceil(Math.min(y0,y1,y2))),maxy=Math.min(h-1,Math.floor(Math.max(y0,y1,y2)));
      if(minx>maxx||miny>maxy)continue;
      let den=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2);
      if(Math.abs(den)<.001)continue;
      let fade=1-smooth(reveal-.06,reveal+.01,order);
      let r=255*mesh[a+3]*fade,g=255*mesh[a+4]*fade,bl=255*mesh[a+5]*fade;
      for(let y=miny;y<=maxy;y++){
        for(let x=minx;x<=maxx;x++){
          const l0=((y1-y2)*(x-x2)+(x2-x1)*(y-y2))/den,l1=((y2-y0)*(x-x2)+(x0-x2)*(y-y2))/den,l2=1-l0-l1;
          if(l0<0||l1<0||l2<0)continue;
          const dep=l0*d0+l1*d1+l2*d2,idx=y*w+x;
          if(dep>=z[idx])continue;
          z[idx]=dep;const i=idx*4;pix[i]=r;pix[i+1]=g;pix[i+2]=bl;pix[i+3]=255;
        }
      }
    }
    // Shimmering particles with the same color, order, phase and trail as the source.
    const scalePts=h/960*1.55,head=(t*.14)%1,head2=(head+.5)%1;
    for(let a=0;a<particles.length;a+=11){
      const order=particles[a+7],age=reveal-order;
      if(age<-.015)continue;
      const appear=smooth(-.015,.045,age);
      if(appear<.01)continue;
      const x=particles[a],y=particles[a+1],zz=particles[a+2],rx=cy*x+sy*zz,rz=-sy*x+cy*zz,ry=cx*y-sx*rz,depth=cam-(sx*y+cx*rz);
      const u=w/2+rx*focal/depth,v=h/2-(ry-.02)*focal/depth;
      if(u<0||u>=w||v<0||v>=h)continue;
      const ix=Math.round(u),iy=Math.round(v);
      if(ix<0||ix>=w||iy<0||iy>=h||depth>z[iy*w+ix]+.055)continue;
      const typ=particles[a+9],phase=particles[a+8],tr=particles[a+10];
      const pop=Math.exp(-Math.pow((age-.022)/.032,2));
      let tw=.74+.26*Math.sin(t*3.6+phase);
      if(typ>1.5&&typ<2.5)tw=.52+.48*Math.sin(t*4.4+phase*1.7);
      let pulse=0;
      if(tr>=0){
        let d1=Math.abs(tr-head),d2=Math.abs(tr-head2);
        d1=Math.min(d1,1-d1);d2=Math.min(d2,1-d2);
        pulse=.72*Math.exp(-Math.pow(d1/.068,2))+.50*Math.exp(-Math.pow(d2/.068,2));
      }
      const size=particles[a+6]*scalePts*(13.6/depth)*appear*(1+.60*pop+.50*pulse),rad=Math.max(1.1,size*.67);
      const boost=.88+.34*tw+.90*pop+.95*pulse,alpha=appear*(.88+.12*tw+.25*pop);
      const cr=Math.min(1.65,particles[a+3]*boost),cg=Math.min(1.65,particles[a+4]*boost),cb=Math.min(1.65,particles[a+5]*boost);
      for(let yy=Math.max(0,Math.ceil(v-rad));yy<=Math.min(h-1,Math.floor(v+rad));yy++){
        for(let xx=Math.max(0,Math.ceil(u-rad));xx<=Math.min(w-1,Math.floor(u+rad));xx++){
          const px=(xx-u)/rad,py=(yy-v)/rad,r2=px*px+py*py;
          if(r2>1)continue;
          const idx=yy*w+xx;if(depth>z[idx]+.075)continue;
          let intensity,core=Math.exp(-r2*8);
          if(typ<.5)intensity=(core+Math.exp(-r2*3)*.42)*.86;
          else if(typ<1.5)intensity=Math.pow(1-Math.sqrt(r2),2.4)*.25;
          else if(typ<2.5)intensity=(core+Math.exp(-Math.abs(px)*14)*(1-Math.abs(py))+Math.exp(-Math.abs(py)*14)*(1-Math.abs(px)))*.95;
          else intensity=(core+Math.exp(-r2*3)*.45)*.92;
          const br=255*intensity*intensity*alpha*alpha;
          if(br<2)continue;
          const i=idx*4;
          pix[i]=Math.min(255,pix[i]+br*(cr*(1-.35*core)+.35*core));pix[i+1]=Math.min(255,pix[i+1]+br*(cg*(1-.35*core)+.35*core));pix[i+2]=Math.min(255,pix[i+2]+br*(cb*(1-.35*core)+.35*core));
          pix[i+3]=Math.min(255,Math.max(pix[i+3],Math.max(pix[i],pix[i+1],pix[i+2])*1.7));
        }
      }
    }
    ctx.putImageData(img,0,0);
  };
}
