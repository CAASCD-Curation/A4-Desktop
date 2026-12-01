import * as THREE from 'three';
import {createChairDrag} from './chair-drag.js?v=4';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {InkRenderer} from 'scene/ink';

const host=document.getElementById('canvas-host'),loading=document.getElementById('loading');
const layout=await (await fetch(new URL('../../data/about/scene-layout.json',import.meta.url))).json();
const assetRoot=new URL('../../',import.meta.url);
const debug=window.exhibitDebug={state:'loading',units:0,sourceFile:layout.sourceFile,environment:'white',orbitSeconds:120,floor:'unbounded-grid'};
let renderer,ink,controls,camera,dirty=true,shadowReady=false,ready=false;
const scene=new THREE.Scene();scene.background=new THREE.Color('#ffffff');
const roots=[],bounds=new THREE.Box3(),center=new THREE.Vector3(),initialDirection=new THREE.Vector3(-10,11,14).normalize();
const orbitCenter=new THREE.Vector3(),upAxis=new THREE.Vector3(0,1,0);
const defaultZoom=2.3;
const orbitRadiansPerSecond=2*Math.PI/120,resumeDelayMs=2200;
let interacting=false,resumeAt=0,previousFrame=0,wasIdle=false;
let baseHalfX=8,baseHalfY=5;
let chairGame=null;
let aboutHeroVisible=true;
new IntersectionObserver(entries=>{aboutHeroVisible=entries[0].isIntersecting;debug.aboutSceneVisible=aboutHeroVisible;previousFrame=0;dirty=true;},{threshold:0.01}).observe(document.getElementById('stage'));

function pauseOrbit(){resumeAt=performance.now()+resumeDelayMs;}

function recolor(root){
 const cache=new Map();
 root.traverse(node=>{if(!node.isMesh)return;node.castShadow=true;node.receiveShadow=true;
  const convert=original=>{
   if(cache.has(original))return cache.get(original);
   const material=original.clone();
   material.color.set(/显示面/.test(original.name)?'#a6a6a6':/边框/.test(original.name)?'#4f4f4f':/封边绿/.test(original.name)?'#b8b8b8':'#ffffff');
   material.roughness=.95;material.metalness=0;material.flatShading=true;
   if(material.transparent){material.depthWrite=false;node.castShadow=false;}
   cache.set(original,material);return material;
  };
  node.material=Array.isArray(node.material)?node.material.map(convert):convert(node.material);
 });
}

function gridMaterial(){
 // The ink pass adds the fine translucent grid after shading this white floor.
 const material=new THREE.MeshStandardMaterial({roughness:1,metalness:0});
 material.color.setRGB(.72,.72,.72);
 return material;
}

function applyFrustum(){
 const width=Math.max(1,host.clientWidth),height=Math.max(1,host.clientHeight),block=width<600?2:3;
 const aspect=Math.ceil(width/block)/Math.ceil(height/block),halfY=Math.max(baseHalfY,baseHalfX/aspect)*1.075;
 camera.left=-halfY*aspect;camera.right=halfY*aspect;camera.top=halfY;camera.bottom=-halfY;camera.updateProjectionMatrix();
 dirty=true;
}

function resetView(pause=true){
 if(!ready)return;
 if(pause)pauseOrbit();
 const damping=controls.enableDamping;controls.enableDamping=false;controls.update();
 center.copy(orbitCenter);controls.target.copy(center);
 camera.position.copy(center).addScaledVector(initialDirection,30);camera.zoom=defaultZoom;camera.lookAt(center);camera.updateMatrixWorld(true);
 baseHalfX=baseHalfY=0;
 for(const x of[bounds.min.x,bounds.max.x])for(const y of[bounds.min.y,bounds.max.y])for(const z of[bounds.min.z,bounds.max.z]){
  const point=new THREE.Vector3(x,y,z).applyMatrix4(camera.matrixWorldInverse);
  baseHalfX=Math.max(baseHalfX,Math.abs(point.x));baseHalfY=Math.max(baseHalfY,Math.abs(point.y));
 }
 // Fit every azimuth so idle rotation keeps the full arrangement in view.
 const radius=Math.max(...[bounds.min.x,bounds.max.x].flatMap(x=>[bounds.min.z,bounds.max.z].map(z=>Math.hypot(x-center.x,z-center.z))));
 baseHalfX=Math.max(baseHalfX,radius);
 baseHalfY=Math.max(baseHalfY,radius*initialDirection.y+Math.max(Math.abs(bounds.min.y-center.y),Math.abs(bounds.max.y-center.y))*Math.hypot(initialDirection.x,initialDirection.z));
 applyFrustum();controls.update();controls.enableDamping=damping;dirty=true;
}

function zoom(factor){
 if(!ready)return;
 pauseOrbit();
 camera.zoom=THREE.MathUtils.clamp(camera.zoom*factor,controls.minZoom,controls.maxZoom);camera.updateProjectionMatrix();controls.update();dirty=true;
}

function resize(){
 if(!renderer)return;
 const width=Math.max(1,host.clientWidth),height=Math.max(1,host.clientHeight);
 renderer.setSize(width,height);ink.setSize(width,height);applyFrustum();
}

async function start(){
 try{
  renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
  renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.NoToneMapping;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;host.appendChild(renderer.domElement);
  renderer.domElement.tabIndex=-1;renderer.domElement.setAttribute('aria-label','原型桌与五类展具，固定俯仰角度自动旋转');
  // Orthographic rays stay parallel: extend the clipping prism behind the eye
  // too, keeping the ground visible at low angles and wide portrait zooms.
  camera=new THREE.OrthographicCamera(-8,8,5,-5,-4096,4096);camera.position.set(-15,16.5,21);
  ink=new InkRenderer(renderer,scene,camera);
  controls=new OrbitControls(camera,renderer.domElement);
  controls.enabled=false;controls.enableRotate=false;controls.enablePan=false;controls.enableZoom=false;
  controls.enableDamping=false;controls.dampingFactor=.075;
  controls.minZoom=.35;controls.maxZoom=6;controls.minPolarAngle=.06;controls.maxPolarAngle=Math.PI*.49;
  controls.rotateSpeed=.75;controls.zoomSpeed=1;controls.panSpeed=.8;controls.screenSpacePanning=true;
  controls.addEventListener('change',()=>{dirty=true;});
  scene.add(new THREE.HemisphereLight('#ffffff','#ffffff',.65));
  const key=new THREE.DirectionalLight('#ffffff',2.6);key.position.set(-5,11,6);key.castShadow=true;key.shadow.mapSize.set(2048,2048);
  Object.assign(key.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:.1,far:40});key.shadow.normalBias=.025;key.shadow.bias=-.0001;scene.add(key);
  const fill=new THREE.DirectionalLight('#ffffff',.25);fill.position.set(8,6,-5);scene.add(fill);
  // This plane extends beyond the camera range; it never contributes to framing.
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(20000,20000).rotateX(-Math.PI/2),gridMaterial());
  ground.position.set(0,-.025,.75);ground.receiveShadow=true;ground.name='exhibition-floor';scene.add(ground);
  resize();
  let complete=0;
  await Promise.all(layout.units.map(async unit=>{
   const gltf=await new GLTFLoader().loadAsync(new URL(unit.model,assetRoot).href),root=gltf.scene;
   root.applyMatrix4(new THREE.Matrix4().fromArray(unit.matrix));recolor(root);scene.add(root);roots.push(root);
   complete++;loading.textContent='正在加载展具 '+complete+' / '+layout.units.length;
  }));
  scene.updateMatrixWorld(true);
  bounds.set(new THREE.Vector3(-6,-.025,-4.25),new THREE.Vector3(6,0,5.75));
  for(const root of roots)bounds.union(new THREE.Box3().setFromObject(root));
  const prototype=roots.find(root=>root.userData.exhibitUnit==='prototype');
  if(!prototype)throw new Error('The orbit center exhibit is missing.');
  new THREE.Box3().setFromObject(prototype).getCenter(orbitCenter);
  ready=true;resetView(false);debug.state='ready';debug.units=roots.length;debug.style='1-bit-live-3d';debug.orbitCenter=orbitCenter.toArray();
  chairGame=await createChairDrag({scene,camera,host,roots,ink,recolor,invalidate:(shadows=false)=>{dirty=true;if(shadows){shadowReady=false;renderer.shadowMap.needsUpdate=true;}}});
  loading.remove();
  new ResizeObserver(resize).observe(host);
  document.addEventListener('visibilitychange',()=>{previousFrame=0;});
  renderer.setAnimationLoop(time=>{
   if(!aboutHeroVisible){previousFrame=0;return;}
   debug.aboutRenderedFrames=(debug.aboutRenderedFrames||0)+1;
   const delta=previousFrame?Math.min(Math.max((time-previousFrame)/1000,0),.25):0;previousFrame=time;
   const idle=!interacting&&!document.hidden&&time>=resumeAt;
   if(delta>0)controls.dampingFactor=1-Math.pow(1-.075,delta*60);
   if(idle&&!wasIdle){
    // Finish the tiny remaining drag/pan inertia before taking over the view.
    controls.enableDamping=false;controls.update();controls.enableDamping=true;
   }
   if(idle&&delta>0){
    const angle=orbitRadiansPerSecond*delta;
    camera.position.sub(orbitCenter).applyAxisAngle(upAxis,angle).add(orbitCenter);
    // Rotating both points preserves a panned view while keeping the actual
    // world-space pivot on the prototype rather than on the pan destination.
    controls.target.sub(orbitCenter).applyAxisAngle(upAxis,angle).add(orbitCenter);
    dirty=true;
   }
   debug.autoRotating=idle;debug.interacting=interacting;
   wasIdle=idle;
   controls.update(delta);
   chairGame?.update(time);
   if(!dirty)return;
   renderer.shadowMap.autoUpdate=!shadowReady;
   Object.assign(debug,ink.render());shadowReady=true;renderer.shadowMap.autoUpdate=false;dirty=false;
  });
  window.exhibitScene={scene,camera,controls,renderer,chairGame,orbitCenter:orbitCenter.clone(),reset:resetView,render:()=>{dirty=true;}};
 }catch(error){
  debug.state='error';debug.error=error.message;loading.textContent='场景加载失败，请刷新重试。';console.error(error);
 }
}
start();

