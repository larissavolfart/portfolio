/*
 * Liquid glass carousel engine.
 * Adapted from the Liquid Glass Carousel component by Componentry (https://componentry.dev),
 * MIT License. Ported from React/TypeScript to plain JavaScript (Three.js + GSAP),
 * with portfolio-specific changes: lens scaled to the band width, all row copies
 * animated during the entry, and a pause hook for overlay pages.
 */
(function(){
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const LENS={sizeX:.565,sizeY:1,posX:.5,posY:.5,rotation:65,spin:0,zoom:0,dispersion:5,blur:0,glow:4.2,whiteGlow:.24,novaSize:12,blueRing:0,ringRadius:.49,ringWidth:.014,shimmer:true,shimmerFreq:12,shimmerSpeed:3.5,shimmerDepth:.12,rimStart:.578,rimTangential:.6,rimInward:0,rimFreq1:2,rimFreq2:1,blueColor:'#ffffff',rimLine:1.4,rimLinePos:.488,rimLineWidth:.003,vignette:0,vignetteSize:.3,samples:16};
const FOCUS={cardDuration:.7,focusDuration:.9,cardEase:'power4.out',focusEase:'power3.out',stagger:.06,dropDist:1.4,centerScale:1.18,lensFade:.85};
const ENTRY={delay:.2,startH:80,riseDuration:1,stagger:.07,riseEase:'power3.out',fromBelow:.9,growDelay:.25,growDuration:2.15,growEase:'expo.inOut',growStagger:.085,lensBloom:1.4,lensBloomEase:'power2.inOut'};
const VERT=`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const FRAG=`#define PI 3.14159265
precision highp float;varying vec2 vUv;uniform sampler2D uTex;uniform vec2 uRes,uCenter;
uniform float uSizeX,uSizeY,uAspect,uZoom,uDispersion,uBlur,uGlow,uWhiteGlow,uNovaSize,uBlueRing,uRingRadius,uRingWidth,uShimmer,uShimmerFreq,uShimmerSpeed,uShimmerDepth,uTime,uRimStart,uRimTangential,uRimInward,uRimFreq1,uRimFreq2,uRimLine,uRimLinePos,uRimLineWidth,uVignette,uVignetteSize,uRotation;
uniform vec3 uBlueColor;uniform int uSamples;const int MAX_SAMPLES=16;
vec3 discLens(vec2 center,float ac,out float outA){
  vec2 p=vUv-center;p.x*=ac;float ca=cos(uRotation),sa=sin(uRotation);p=mat2(ca,-sa,sa,ca)*p;
  vec2 hs=vec2(uSizeX,uSizeY);float dist=length(p/hs);outA=0.;float maskND=dist;if(maskND>1.)return vec3(0.);
  float shapeND=clamp(maskND,0.,1.),nd=clamp(dist,0.,1.);vec2 off=vUv-center;vec2 rd=normalize(off+1e-6);vec2 td=vec2(-rd.y,rd.x);float ang=atan(p.y,p.x);
  float pull=uZoom*.30*(nd*nd);float rimS=smoothstep(uRimStart,1.,nd);float wave=sin(ang*uRimFreq1)*.55+sin(ang*uRimFreq2)*.25;float rS=(uSizeX+uSizeY)*.5;
  vec2 baseUV=center+off*(1.-pull)+td*wave*rimS*rS*uRimTangential-rd*rimS*rS*uRimInward;
  float rimMask=smoothstep(.55,1.,nd);vec2 dd=off*uDispersion*.004*rimMask;int N=uSamples;
  vec3 col=vec3(0.),caW=vec3(0.);
  for(int i=0;i<MAX_SAMPLES;i++){if(i>=N)break;float t=float(i)/float(N-1);vec3 s=texture2D(uTex,baseUV+dd*(t-.5)).rgb;
    vec3 w=vec3(exp(-pow(t/.38,2.)),exp(-pow((t-.5)/.38,2.)),exp(-pow((t-1.)/.38,2.)));col+=s*w;caW+=w;}
  col/=max(caW,vec3(.001));col*=mix(.91,1.,smoothstep(0.,.38,shapeND));
  float r2=shapeND*shapeND*.25;float gs=max(uNovaSize*uGlow*.003,.004);float nova=exp(-r2/gs)+exp(-r2/(gs*7.))*.18;nova*=uWhiteGlow*(uGlow/17.)*1.15;col+=vec3(nova);
  float dC=shapeND*.5;float tR=clamp(uRingRadius,.1,.49);float rW=max(uRingWidth,.003);float ring=exp(-pow((dC-tR)/rW,2.))*uBlueRing*(uGlow/17.)*1.8;
  if(uShimmer>.5)ring*=sin(ang*uShimmerFreq+uTime*uShimmerSpeed)*uShimmerDepth+(1.-uShimmerDepth);
  float aura=exp(-pow((dC-tR)/(rW*6.),2.))*.28*uBlueRing*(uGlow/17.);col+=uBlueColor*(ring+aura);
  col+=vec3(exp(-pow((dC-uRimLinePos)/max(uRimLineWidth,.0001),2.))*uRimLine);
  outA=smoothstep(1.,.93,maskND);return col;}
void main(){vec3 base=texture2D(uTex,vUv).rgb;float a=0.;vec3 c=discLens(uCenter,uAspect,a);gl_FragColor=vec4(mix(base,c,a),1.);}`;
const FXK=['uDispersion','uBlueRing','uRimLine','uVignette','uZoom','uRimTangential','uRimInward'];
const REPEATS=4,CLICK_SLOP=6,TOUCH_CLICK_SLOP=12,FLICK_IDLE_MS=90;

function createCarousel(mount,cursor,opt){
  const entryOn=opt.entry&&!reduced,items=opt.items;
  let W=Math.max(1,mount.clientWidth),H=Math.max(1,mount.clientHeight);
  /* panel height: capped by the band and by the width (about 4 panels fit side by side on phones) */
  const panelHFor=()=>Math.max(80,Math.min(opt.panelHeight,Math.round(H*.6),Math.round(W*.28)));let PANEL_H=panelHFor();
  const GAP=opt.gap,EASE=reduced?.28:.09,SNAP_EASE=reduced?.22:.05,WHEEL=1.4,DRAG=1.6,TOUCH_DRAG=1,TOUCH_EASE=.22,FRICTION=.865,SNAP_IDLE_MS=120,SHRINK_MAX=60,SHRINK_ATTACK=.25,SHRINK_DECAY=.06;
  let renderer;try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false})}catch(e){return null}
  const dpr=Math.min(devicePixelRatio||1,2);renderer.setPixelRatio(dpr);renderer.setSize(W,H);renderer.setClearColor(new THREE.Color(opt.background),1);
  const el=renderer.domElement;el.setAttribute('aria-hidden','true');el.style.touchAction='none';mount.appendChild(el);
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-W/2,W/2,H/2,-H/2,-100,100);camera.position.z=10;
  const loader=new THREE.TextureLoader();
  const sources=items.map(img=>{const s={tex:null,aspect:img.aspect||.75};
    loader.load(img.src,tex=>{tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;tex.generateMipmaps=true;tex.anisotropy=renderer.capabilities.getMaxAnisotropy();s.tex=tex;recompute();if(!userInteracted){scroll=centerFor(0);target=scroll}});return s});
  const slotW=i=>sources[i].aspect*PANEL_H+GAP;
  let offsets=[],total=0;function recompute(){offsets=[];let a=0;for(let i=0;i<sources.length;i++){offsets.push(a);a+=slotW(i)}total=a}recompute();
  const N=sources.length;
  function centerFor(idx){const loop=Math.floor(idx/N),s=((idx%N)+N)%N;return offsets[s]+slotW(s)/2-GAP/2+loop*total}
  function nearest(v){let best=0,bd=1e9;for(let i=0;i<N;i++){const c=offsets[i]+slotW(i)/2-GAP/2,k=Math.round((v-c)/total),d=Math.abs(c+k*total-v);if(d<bd){bd=d;best=i+k*N}}return best}
  function centerIdx(v){return((nearest(v)%N)+N)%N}
  let lastCenter=-1;const pool=[];
  for(let r=0;r<REPEATS;r++)for(let i=0;i<N;i++){const mat=new THREE.MeshBasicMaterial({color:0xdddddd,transparent:true}),mesh=new THREE.Mesh(new THREE.PlaneGeometry(1,1),mat);mesh.visible=false;scene.add(mesh);pool.push({mesh,mat,srcIndex:i,bound:false})}
  let scroll=centerFor(0),target=scroll,userInteracted=false,velocity=0,prevScroll=0,energy=0,pendingFocus=null,lastInput=performance.now(),snapped=false;
  const rt=new THREE.WebGLRenderTarget(W*dpr,H*dpr),lensScene=new THREE.Scene(),lensCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const U={uTex:{value:rt.texture},uRes:{value:new THREE.Vector2(W*dpr,H*dpr)},uCenter:{value:new THREE.Vector2(.5,.5)},uSizeX:{value:LENS.sizeX},uSizeY:{value:LENS.sizeY},uRotation:{value:0},uAspect:{value:W/H},uZoom:{value:LENS.zoom},uDispersion:{value:LENS.dispersion},uBlur:{value:LENS.blur},uGlow:{value:LENS.glow},uWhiteGlow:{value:LENS.whiteGlow},uNovaSize:{value:LENS.novaSize},uBlueRing:{value:LENS.blueRing},uRingRadius:{value:LENS.ringRadius},uRingWidth:{value:LENS.ringWidth},uShimmer:{value:reduced||!LENS.shimmer?0:1},uShimmerFreq:{value:LENS.shimmerFreq},uShimmerSpeed:{value:LENS.shimmerSpeed},uShimmerDepth:{value:LENS.shimmerDepth},uTime:{value:0},uRimStart:{value:LENS.rimStart},uRimTangential:{value:LENS.rimTangential},uRimInward:{value:LENS.rimInward},uRimFreq1:{value:LENS.rimFreq1},uRimFreq2:{value:LENS.rimFreq2},uBlueColor:{value:new THREE.Color(LENS.blueColor)},uRimLine:{value:LENS.rimLine},uRimLinePos:{value:LENS.rimLinePos},uRimLineWidth:{value:LENS.rimLineWidth},uVignette:{value:LENS.vignette},uVignetteSize:{value:LENS.vignetteSize},uSamples:{value:LENS.samples}};
  lensScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({uniforms:U,vertexShader:VERT,fragmentShader:FRAG})));
  const fs={active:false,srcIndex:-1,poolIdx:-1,lensFx:entryOn?0:1,anim:null};
  const drop=new Array(REPEATS*N).fill(0),lastX=new Array(REPEATS*N),pEntry=new Array(REPEATS*N).fill(entryOn?0:1),grow=new Array(REPEATS*N).fill(entryOn?0:1);
  let focusScale=1,entryActive=entryOn,entrySettled=false,entryAnim=null;const fxFull={};FXK.forEach(k=>fxFull[k]=U[k].value);
  let rects=[],centered=null;
  function layout(){
    rects=[];centered=null;let cd=1e9;const half=W/2,buf=PANEL_H,inEntry=entryActive||entrySettled,midRep=Math.floor(REPEATS/2);
    pool.forEach((p,pi)=>{
      const rep=Math.floor(pi/N),i=p.srcIndex,src=sources[i];
      let x=offsets[i]+slotW(i)/2-GAP/2-scroll;x=((x%total)+total)%total;x+=(rep-midRep)*total;if(x>half+total)x-=total*REPEATS;
      const cx=x;if(!inEntry&&(cx<-half-buf||cx>half+buf)){p.mesh.visible=false;lastX[pi]=undefined;return}
      lastX[pi]=cx;const sh=1-.25*energy,h=PANEL_H*sh,w=src.aspect*PANEL_H*sh;
      if(src.tex&&!p.bound){p.mat.map=src.tex;p.mat.color.set(0xffffff);p.mat.needsUpdate=true;p.bound=true}
      let y=0;const isF=fs.active&&fs.poolIdx===pi,d=drop[pi]||0;let dw=w,dh=h;
      if(isF){dw=w*focusScale;dh=h*focusScale}else if(d>0)y=-d*H*FOCUS.dropDist;
      p.mesh.visible=true;let fx=cx,fy=y,fw=dw,fh=dh;
      if(inEntry){
        const pe=pEntry[pi]||0,g=grow[pi]||0,curH=ENTRY.startH+(dh-ENTRY.startH)*g;fh=curH;fw=curH*src.aspect;
        /* every copy of the row enters together (global index = copy*N + image), so nothing pops in at the end */
        const cg=midRep*N+centerIdx(scroll),di=pi-cg;
        const sH=q=>ENTRY.startH+(PANEL_H-ENTRY.startH)*(grow[q]||0),asp=q=>sources[((q%N)+N)%N].aspect;let off=0;
        if(di>0)for(let k=0;k<di;k++){const a=cg+k,b=a+1;off+=(asp(a)*sH(a)+asp(b)*sH(b))/2+GAP}
        else if(di<0)for(let k=0;k<-di;k++){const a=cg-k,b=a-1;off-=(asp(a)*sH(a)+asp(b)*sH(b))/2+GAP}
        fx=off;if(fx<-half-buf||fx>half+buf){p.mesh.visible=false;lastX[pi]=undefined;return}
        const below=-H*ENTRY.fromBelow;fy=below+(y-below)*pe}
      p.mesh.position.set(fx,fy,0);p.mesh.scale.set(fw,fh,1);
      const sx=cx+W/2,sy=H/2-y;rects.push({l:sx-dw/2,r:sx+dw/2,t:sy-dh/2,b:sy+dh/2,poolIdx:pi,srcIndex:i,centerX:cx});
      if(Math.abs(cx)<cd){cd=Math.abs(cx);centered={srcIndex:i,centerX:cx,poolIdx:pi}}});
  }
  const hit=(x,y)=>rects.find(r=>x>=r.l&&x<=r.r&&y>=r.t&&y<=r.b)||null;
  const local=e=>{const r=el.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}};
  let dragging=false,dpid=null,dLastX=0,dDist=0,dVel=0,dT=0,suppress=false,dType='mouse',lpx=NaN,lpy=NaN,inside=false,lpt='mouse',over=false,hover=false;
  const locked=()=>fs.active||entryActive||entrySettled;
  function cur(){el.style.cursor=(fs.active||entryActive||entrySettled)?'':dragging?'grabbing':hover?'grab':''}
  function setView(on){if(entryActive||entrySettled||dragging)on=false;if(on!==over){over=on;cursor&&cursor.classList.toggle('on',on)}cur()}
  function setHover(on){hover=on;setView(on)}
  function refreshHover(){if(!inside||lpt!=='mouse'||!Number.isFinite(lpx))return;if(fs.active)return setHover(false);setHover(hit(lpx,lpy)!==null)}
  const moveX=cursor?gsap.quickTo(cursor,'x',{duration:.5,ease:'power3.out'}):null,moveY=cursor?gsap.quickTo(cursor,'y',{duration:.5,ease:'power3.out'}):null;
  function onWheel(e){e.preventDefault();if(locked())return;userInteracted=true;pendingFocus=null;target+=(e.deltaY||e.deltaX)*WHEEL;lastInput=performance.now();snapped=false}
  function onDown(e){suppress=false;if(locked()||dragging)return;if(e.button!==0&&e.pointerType==='mouse')return;dragging=true;dpid=e.pointerId;dType=e.pointerType||'mouse';
    try{el.setPointerCapture(e.pointerId)}catch(_){}const p=local(e);dLastX=p.x;lpx=p.x;lpy=p.y;dDist=0;dVel=0;dT=performance.now();setView(false);velocity=0;pendingFocus=null;userInteracted=true;snapped=false;lastInput=dT}
  function onMove(e){const p=local(e);if(dragging&&e.pointerId===dpid){const sens=dType==='mouse'?DRAG:TOUCH_DRAG,dx=p.x-dLastX;dLastX=p.x;dDist+=Math.abs(dx);target-=dx*sens;dVel=dVel*.6+-dx*sens*.4;dT=performance.now();lastInput=dT;snapped=false}
    lpx=p.x;lpy=p.y;lpt=e.pointerType||'mouse';inside=true;if(e.pointerType!=='mouse')return;moveX&&moveX(p.x);moveY&&moveY(p.y);if(fs.active)return setHover(false);setHover(hit(p.x,p.y)!==null)}
  function onUp(e){if(!dragging)return;if(e&&dpid!==null&&e.pointerId!==dpid)return;dragging=false;if(dpid!==null){try{el.releasePointerCapture(dpid)}catch(_){}dpid=null}
    velocity=performance.now()-dT>FLICK_IDLE_MS?0:dVel;dVel=0;lastInput=performance.now();snapped=false;suppress=dDist>(dType==='mouse'?CLICK_SLOP:TOUCH_CLICK_SLOP);
    if(dType==='mouse')setHover(hit(lpx,lpy)!==null);else cur()}
  function onClick(e){if(suppress){suppress=false;return}if(locked())return;const p=local(e),h=hit(p.x,p.y);if(!h)return;
    if(centered&&h.poolIdx===centered.poolIdx){pendingFocus=null;openFocus();return}
    userInteracted=true;velocity=0;target=centerFor(nearest(scroll+h.centerX));snapped=true;pendingFocus={srcIndex:h.srcIndex};setView(false)}
  function ranked(list,desc){let rank=0,prev=-1;return list.map(o=>{if(prev>=0&&(desc?prev-o.dist:o.dist-prev)>1)rank++;prev=o.dist;return{idx:o.idx,rank}})}
  function openFocus(){
    if(fs.active||!centered||!sources[centered.srcIndex].tex)return;fs.active=true;fs.srcIndex=centered.srcIndex;const fp=centered.poolIdx;fs.poolIdx=fp;target=centerFor(nearest(scroll));
    const fx=lastX[fp]||0;const others=ranked(pool.map((_,i)=>({idx:i,x:lastX[i]})).filter(o=>o.idx!==fp&&o.x!==undefined).map(o=>({idx:o.idx,dist:Math.abs(o.x-fx)})).sort((a,b)=>a.dist-b.dist));
    /* full lens values stay fixed in fxFull; U is not read back here because tick() rescales it every frame */
    fs.anim&&fs.anim.kill();const sp={v:focusScale},tl=gsap.timeline();
    tl.to(fs,{lensFx:0,duration:FOCUS.lensFade,ease:'power3.out'},0);
    tl.to(sp,{v:FOCUS.centerScale,duration:FOCUS.focusDuration,ease:FOCUS.focusEase,onUpdate(){focusScale=sp.v}},0);
    others.forEach(o=>tl.to(drop,{[o.idx]:1,duration:FOCUS.cardDuration,ease:FOCUS.cardEase},o.rank*FOCUS.stagger));
    fs.anim=tl;setView(false);opt.onFocusChange(true)}
  function closeFocus(){
    if(!fs.active)return;fs.anim&&fs.anim.kill();const fx=lastX[fs.poolIdx]||0;
    const others=ranked(pool.map((_,i)=>({idx:i,x:lastX[i]})).filter(o=>o.x!==undefined&&(drop[o.idx]||0)>0).map(o=>({idx:o.idx,dist:Math.abs(o.x-fx)})).sort((a,b)=>b.dist-a.dist),true);
    opt.onFocusChange(false);const sp={v:focusScale},tl=gsap.timeline({onComplete(){fs.active=false;fs.srcIndex=-1;cur()}});
    tl.to(fs,{lensFx:1,duration:FOCUS.lensFade*.8,ease:'power3.inOut'},0);
    tl.to(sp,{v:1,duration:FOCUS.focusDuration*.85,ease:FOCUS.focusEase,onUpdate(){focusScale=sp.v}},0);
    others.forEach(o=>tl.to(drop,{[o.idx]:0,duration:FOCUS.cardDuration*.85,ease:FOCUS.cardEase},o.rank*FOCUS.stagger*.7));fs.anim=tl}
  function playEntry(){
    if(!entryOn){opt.onEntryDone(true);return}entryAnim&&entryAnim.kill();pEntry.fill(0);grow.fill(0);entryActive=true;entrySettled=false;opt.onEntryDone(false);
    fs.lensFx=0;target=centerFor(nearest(scroll));scroll=target;velocity=0;snapped=true;layout();
    const vis=[];lastX.forEach((v,k)=>{if(v!==undefined)vis.push(k)});const tl=gsap.timeline({delay:ENTRY.delay}),spread=ENTRY.stagger*Math.max(vis.length-1,1);let riseEnd=0;
    vis.forEach(idx=>{const at=Math.random()*spread;riseEnd=Math.max(riseEnd,at+ENTRY.riseDuration);tl.to(pEntry,{[idx]:1,duration:ENTRY.riseDuration,ease:ENTRY.riseEase},at)});
    tl.call(()=>{entryActive=false;entrySettled=true},[],riseEnd);
    const c=centerIdx(scroll),midRep=Math.floor(REPEATS/2),gl=[];let maxR=0;
    lastX.forEach((v,k)=>{if(v===undefined)return;const r=Math.abs(k-(midRep*N+c));maxR=Math.max(maxR,r);gl.push({idx:k,rank:r})});
    const gs0=riseEnd+ENTRY.growDelay;let ge=gs0;tl.to(fs,{lensFx:1,duration:ENTRY.lensBloom,ease:ENTRY.lensBloomEase},gs0);
    gl.forEach(o=>{const at=gs0+(maxR-o.rank)*ENTRY.growStagger;ge=Math.max(ge,at+ENTRY.growDuration);tl.to(grow,{[o.idx]:1,duration:ENTRY.growDuration,ease:ENTRY.growEase},at)});
    tl.call(()=>{entrySettled=false;grow.fill(1);opt.onEntryDone(true);cur()},[],ge);entryAnim=tl}
  function step(d){if(locked())return;userInteracted=true;velocity=0;pendingFocus=null;target=centerFor(nearest(scroll)+d);snapped=true;lastInput=performance.now()}
  function goTo(src){if(fs.active)closeFocus();const base=nearest(scroll),c=((base%N)+N)%N;let d=src-c;if(d>N/2)d-=N;if(d<-N/2)d+=N;userInteracted=true;velocity=0;target=centerFor(base+d);snapped=true;lastInput=performance.now()}
  el.addEventListener('wheel',onWheel,{passive:false});el.addEventListener('pointerdown',onDown);el.addEventListener('pointermove',onMove);el.addEventListener('pointerup',onUp);el.addEventListener('pointercancel',onUp);
  el.addEventListener('pointerenter',e=>{inside=true;lpt=e.pointerType||'mouse'});el.addEventListener('pointerleave',()=>{inside=false;setHover(false)});el.addEventListener('click',onClick);
  let raf=0,visible=true,paused=false;
  function tick(){
    if(!visible||paused||document.hidden){raf=0;return}
    if(!dragging){target+=velocity;velocity*=FRICTION;if(Math.abs(velocity)<.05)velocity=0;if(!snapped&&!fs.active&&performance.now()-lastInput>SNAP_IDLE_MS){target=centerFor(nearest(scroll));snapped=true}}
    scroll+=(target-scroll)*(dragging&&dType!=='mouse'?TOUCH_EASE:snapped&&!pendingFocus?SNAP_EASE:EASE);
    const ci=centerIdx(scroll);if(ci!==lastCenter){lastCenter=ci;opt.onActiveChange(ci)}
    const sp=scroll-prevScroll;prevScroll=scroll;const nm=Math.min(1,Math.abs(sp)/SHRINK_MAX);energy+=(nm-energy)*(nm>energy?SHRINK_ATTACK:SHRINK_DECAY);
    layout();refreshHover();
    if(pendingFocus&&!fs.active&&Math.abs(target-scroll)<.5){const pf=pendingFocus;pendingFocus=null;if(centered&&centered.srcIndex===pf.srcIndex)openFocus()}
    U.uAspect.value=W/H;U.uTime.value=performance.now()*.001;U.uRotation.value=LENS.rotation*Math.PI/180;FXK.forEach(k=>U[k].value=fxFull[k]*fs.lensFx);
    /* scale the lens with the band's width so the fold sits at the edges, not in the middle */
    const ls=Math.max(1,.56*W/H);U.uSizeX.value=LENS.sizeX*ls;U.uSizeY.value=LENS.sizeY*ls;U.uRimTangential.value/=ls;
    renderer.setRenderTarget(rt);renderer.render(scene,camera);renderer.setRenderTarget(null);renderer.render(lensScene,lensCam);raf=requestAnimationFrame(tick)}
  const start=()=>{if(!raf)raf=requestAnimationFrame(tick)};start();
  let entryPlayed=!entryOn;if(!entryOn)opt.onEntryDone(true);
  function onResize(){W=Math.max(1,mount.clientWidth);H=Math.max(1,mount.clientHeight);PANEL_H=panelHFor();recompute();renderer.setSize(W,H);
    camera.left=-W/2;camera.right=W/2;camera.top=H/2;camera.bottom=-H/2;camera.updateProjectionMatrix();rt.setSize(W*dpr,H*dpr);U.uRes.value.set(W*dpr,H*dpr);if(!userInteracted){scroll=centerFor(0);target=scroll}}
  const ro=new ResizeObserver(onResize);ro.observe(mount);
  const io=new IntersectionObserver(([en])=>{visible=en.isIntersecting;if(visible)start();
    if(!entryPlayed&&en.intersectionRatio>.35&&sources.every(s=>s.tex)){entryPlayed=true;playEntry()}},{threshold:[0,.35,.6]});io.observe(mount);
  const waitTex=setInterval(()=>{if(entryPlayed){clearInterval(waitTex);return}if(sources.every(s=>s.tex)){const r=mount.getBoundingClientRect();if(r.top<innerHeight*.65&&r.bottom>0){entryPlayed=true;playEntry();clearInterval(waitTex)}}},150);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)start()});
  function goToNow(src){const base=nearest(scroll),c=((base%N)+N)%N;let d=src-c;if(d>N/2)d-=N;if(d<-N/2)d+=N;if(!d)return;userInteracted=true;velocity=0;scroll=target=centerFor(base+d);snapped=true}
  return{closeFocus,next:()=>step(1),previous:()=>step(-1),goTo,goToNow,setPaused:v=>{paused=v;if(!v)start()}};
}
window.createCarousel=createCarousel;
})();
