// 3D karambit viewer for the "Обери свій ніж" block. Loaded lazily by the page, only when the block is near the screen.
import {WebGLRenderer,Scene,PerspectiveCamera,DirectionalLight,Object3D,MeshStandardMaterial,PMREMGenerator,
  ACESFilmicToneMapping,SRGBColorSpace,MathUtils} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {toCreasedNormals} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function mountKnife(el, url, onProgress){
  const small=Math.min(innerWidth,innerHeight)<700;
  const r=new WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
  r.setPixelRatio(Math.min(devicePixelRatio, 1.25));
  r.toneMapping=ACESFilmicToneMapping; r.outputColorSpace=SRGBColorSpace;
  r.domElement.className='k3d-canvas';
  const s=new Scene(); const pm=new PMREMGenerator(r);
  s.environment=pm.fromScene(new RoomEnvironment(),0.04).texture; s.environmentIntensity=0.45; pm.dispose();
  const cam=new PerspectiveCamera(22,1,1,5000);
  const L=(c,i,x,y,z,par)=>{const l=new DirectionalLight(c,i);l.position.set(x,y,z);(par||s).add(l);return l;};
  L(0xFFF1E8,2.4,-200,250,300); L(0xFF8A57,1.0,-300,-100,150); L(0x3DD6C4,2.2,250,120,-250); L(0x3DD6C4,1.2,-250,120,-250);
  const fill=L(0xffffff,0.9,100,50,400,cam); fill.target=new Object3D(); fill.target.position.set(0,0,-1); cam.add(fill.target); s.add(cam);
  const blade=new MeshStandardMaterial({color:'#FF6B2C',metalness:0.35,roughness:0.3});
  const handle=new MeshStandardMaterial({color:'#1A1C22',metalness:0,roughness:0.5});
  const ctl=new OrbitControls(cam,r.domElement);
  ctl.enableZoom=false; ctl.enablePan=false; ctl.enableDamping=true;
  ctl.dampingFactor=0.1;   // default 0.05 is tuned for 60 fps; at our 30 fps it kept rendering ~8 s after every drag
  // renders only on demand: a short intro spin, then frames only while dragging or easing out
  const motion=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  ctl.autoRotate=false; ctl.autoRotateSpeed=10; let spinLeft=0;   // speed 10 = one full turn in 6 s
  let ready=false, visible=true, raf=0, dragging=false;
  const resize=()=>{const w=el.clientWidth,h=el.clientHeight; if(!w||!h) return; r.setSize(w,h,false); cam.aspect=w/h; cam.updateProjectionMatrix();
    const d=(Math.max(200/cam.aspect,72)/2*1.25)/Math.tan(MathUtils.degToRad(11)); cam.position.setLength(d); draw();};
  const draw=()=>{ if(ready) r.render(s,cam); };
  // render loop runs only while the block is on screen and the tab is visible
  // one loop at most: controls fire 'change' from inside update(), which calls kick(); the raf guard stops a second loop
  let last=0;
  const loop=(t)=>{raf=0; if(!ready||!visible||document.hidden) return;
        if(t-last<(dragging?15:33)){ raf=requestAnimationFrame(loop); return; }   // ~30 fps, ~60 fps while dragging (not 120+ on fast screens)
    const dt=last?Math.min((t-last)/1000,0.1):0; last=t;
    const step=spinLeft>0?Math.min(dt,spinLeft):0; spinLeft-=step;
    ctl.autoRotate=step>0; ctl.enableDamping=step===0;   // no damping during the intro spin, so it stops dead instead of easing out for seconds
    const moved=ctl.update(step); draw();
    if((moved||spinLeft>0) && !raf) raf=requestAnimationFrame(loop);};
  const kick=()=>{ if(!raf) raf=requestAnimationFrame(loop); };
  new IntersectionObserver(es=>{visible=es[0].isIntersecting; if(visible) kick();}).observe(el);
  document.addEventListener('visibilitychange',kick);
  ctl.addEventListener('start',()=>{dragging=true;kick();}); ctl.addEventListener('end',()=>{dragging=false;}); ctl.addEventListener('change',kick);
  new ResizeObserver(resize).observe(el);
  const loader=new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  loader.load(url,g=>{
    g.scene.traverse(o=>{ if(!o.isMesh) return;
      const isB=(o.material&&o.material.name==='blade')||o.name.includes('blade');
      o.geometry=toCreasedNormals(o.geometry,MathUtils.degToRad(35)); o.material=isB?blade:handle; });
    s.add(g.scene); cam.position.set(-0.35,0.25,1); ready=true; resize(); el.appendChild(r.domElement);
    el.classList.add('ready'); spinLeft=motion?6:0; kick();
  }, e=>{ if(onProgress&&e.total) onProgress(e.loaded/e.total); }, ()=>el.classList.add('failed'));
  return {setBlade:c=>{blade.color.set(c);draw();}, setHandle:c=>{handle.color.set(c);draw();}};
}
window.CSKnife3D={mount:mountKnife};
