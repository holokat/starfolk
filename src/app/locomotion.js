(async()=>{
'use strict';
const T=BodyEngine,V=T.Vector3,Q=T.Quaternion,clamp=T.MathUtils.clamp;
const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.045,110);
scene.background=new T.Color(0x0d121f);scene.fog=new T.Fog(0x0d121f,8,35);
const canvas=document.querySelector('#world'), failure=document.querySelector('#failure');
try {
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.8));renderer.outputColorSpace=T.SRGBColorSpace;
scene.add(new T.HemisphereLight(0xf3f4f8,0x5e5860,1.7));  // near-neutral, so garment colours show as designed
const sun=new T.DirectionalLight(0xfff6ec,2.15);sun.position.set(-3.5,6,4);scene.add(sun);
const fill=new T.DirectionalLight(0xc3dbff,.57);fill.position.set(3,3,-4);scene.add(fill);
const floor=new T.Mesh(new T.PlaneGeometry(160,160),new T.MeshBasicMaterial({color:0x151d2b}));
floor.rotation.x=-Math.PI/2;floor.position.y=-.023;scene.add(floor);
const grid=new T.GridHelper(120,120,0x394759,0x273447);grid.position.y=-.021;scene.add(grid);
const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=96;
const sc=shadowCanvas.getContext('2d'),sg=sc.createRadialGradient(48,48,3,48,48,48);
sg.addColorStop(0,'rgba(0,0,0,.65)');sg.addColorStop(.53,'rgba(0,0,0,.32)');sg.addColorStop(1,'rgba(0,0,0,0)');
sc.fillStyle=sg;sc.fillRect(0,0,96,96);
const shadowTex=new T.CanvasTexture(shadowCanvas);
async function decodeAsset(element) {
  const encoded=element.textContent.trim();
  const compressed=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  const bytes=await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return new T.GLTFLoader().parseAsync(bytes,'');
}
async function loadFamily(family) {
  const file=await decodeAsset(document.querySelector('[data-model-family="'+family+'"]'));
  const clips=new Map(file.animations.map((clip,i)=>[clip.name,{clip,...file.parser.json.animations[i].extras}]));
  return {family,file,clips};
}
const families=await Promise.all(['male','female'].map(loadFamily));
const actors=[],keys=new Set(),velocity=new V(),position=new V(),follow=new V();
const state={family:'female',selected:1,preview:'',yaw:.43,pitch:.16,distance:4.8,heading:.13,mode:'Idle',speed:0};
let catalog=families.find(set=>set.family===state.family).clips;
const jump={phase:'',age:0,y:0,vy:0,buffer:0};
let last=performance.now(),visible=true,raf=0,firstFrame=false;
const select=document.getElementById('motion'),status=document.getElementById('motion-status');
const getAngleDiff=a=>Math.atan2(Math.sin(a),Math.cos(a));
CONTACT_CODE
for (const {family,file,clips} of families) {
  for(const [i,group] of file.scene.children.slice().entries()){
    const mesh=group.children.find(n=>n.isSkinnedMesh),name=group.name;
    const bones=Object.fromEntries(mesh.skeleton.bones.map(b=>[b.name.slice(name.length+1),b]));
    // Three sanitizes glTF binding names and removes dots (e.g. Thigh.R).
    for(const b of mesh.skeleton.bones) {
      const short=b.name.slice(name.length+1);
      if(/[RL]$/.test(short)) bones[short.slice(0,-1)+'.'+short.slice(-1)]=b;
    }
    const wrapper=new T.Group();scene.add(wrapper);wrapper.add(group);group.position.set(0,0,0);
    mesh.frustumCulled=false;
    const shadow=new T.Mesh(new T.PlaneGeometry(1.25,.89),new T.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false}));
    shadow.rotation.x=-Math.PI/2;scene.add(shadow);
    const mixer=new T.AnimationMixer(group),actions=new Map();
    for(const [key,{clip}] of clips) {
      const tracks=clip.tracks.filter(t=>t.name.startsWith(name+'_'));
      actions.set(key,mixer.clipAction(new T.AnimationClip(key,clip.duration,tracks)));
    }
    const actor={i,family,name,wrapper,group,mesh,shadow,mixer,actions,bones,current:null,legs:[]};
    for(const s of ['L','R'])actor.legs.push(makeLeg(bones,s,file.parser.json.skins[i].extras.markers[s]));
    actors.push(actor);
  }
}
HAIR_CODE
WARDROBE_CODE
for(const [label,predicate] of [['Motions',()=>true]]) {
  const group=document.createElement('optgroup');group.label=label;
  for(const [name,c] of [...catalog].sort((a,b)=>a[0].localeCompare(b[0]))) if(predicate(c)) {
    const opt=document.createElement('option');opt.value=name;opt.textContent=name;group.append(opt);
  }
  if(group.children.length)select.append(group);
}
function clearContacts(){for(const a of actors)for(const l of a.legs){l.lock=null;l.weight=0;l.previous=null;}}
function selectFigure(index){
  state.selected=index;
  for(const a of actors){a.wrapper.visible=a.shadow.visible=(a.family===state.family && (index<0||a.i===index));}
  for(const b of document.querySelectorAll('[data-body]'))b.setAttribute('aria-pressed',String(Number(b.dataset.body)===index));
  clearContacts();describeCharacter();
}
function setFamily(family){
  state.family=family;
  for(const b of document.querySelectorAll('[data-family]'))b.setAttribute('aria-pressed',String(b.dataset.family===family));
  updateHairMenu();hideHairForClothes();
  catalog=families.find(set=>set.family===state.family).clips;
  selectFigure(state.selected);
}
for(const b of document.querySelectorAll('[data-family]'))b.addEventListener('click',()=>{remember();setFamily(b.dataset.family);canvas.focus({preventScroll:true});});
// Vertex colors contain the original skin and facet shading. Tint the
// material relative to that base so repeated clicks never accumulate color.
const originalSkin = new T.Color(0xffbd91);
const skinPalette = [0xf4d7c5, 0xeac2a5, 0xdcab96, 0xd6a17e, 0xc58f70,
                     0xb47e67, 0xa06b54, 0x8c5d47, 0x784d3d, 0x633c30,
                     0x51372e, 0x422c26];
for (const actor of actors) actor.mesh.material = actor.mesh.material.clone();
const skinNames=['Porcelain','Fair','Rose','Light tan','Tan','Warm tan','Bronze','Caramel','Chestnut','Brown','Deep brown','Ebony'];
const skinGrid=document.getElementById('skin');
let currentSkin=skinPalette[4];
function setSkin(tone){
  currentSkin=tone;const color=new T.Color(tone);
  for(const actor of actors)actor.mesh.material.color.setRGB(color.r/originalSkin.r,color.g/originalSkin.g,color.b/originalSkin.b);
  for(const b of skinGrid.children)b.setAttribute('aria-pressed',String(Number(b.dataset.tone)===tone));
}
skinPalette.forEach((tone,i)=>{
  const b=document.createElement('button');b.type='button';b.dataset.tone=tone;b.style.background=hex(tone);
  b.setAttribute('aria-label',skinNames[i]);b.title=skinNames[i];
  b.addEventListener('click',()=>{remember();setSkin(tone);canvas.focus({preventScroll:true});});
  skinGrid.append(b);
});
setSkin(currentSkin);
function play(a,name,rate,dt){
  const next=a.actions.get(name);
  if(a.current!==name) {
    const old=a.actions.get(a.current);
    const inStride=['Run','Walk','Crouch walk'].includes(name)&&['Run','Walk','Crouch walk'].includes(a.current);
    const phase=inStride?old.time/old.getClip().duration:0;
    next.reset().setEffectiveWeight(1).setEffectiveTimeScale(rate);
    if(['Jump takeoff','Jump landing'].includes(name)&&!state.preview){next.setLoop(T.LoopOnce,1);next.clampWhenFinished=true;}
    else{next.setLoop(T.LoopRepeat,Infinity);next.clampWhenFinished=false;}
    next.time=phase*next.getClip().duration;
    next.play();if(old)old.crossFadeTo(next,jump.phase ? .095 : .20,false);a.current=name;
  }
  next.setEffectiveTimeScale(rate);a.mixer.update(dt);
}
function autoControl(){
  if(state.preview){select.value='';state.preview='';clearContacts();syncMotion();}
}
const recognized=new Set(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','Space','KeyC']);
function input(code,down,repeat=false){
  if(!recognized.has(code))return;
  if(down){autoControl();keys.add(code);if(code==='Space'&&!repeat)jump.buffer=.13;}
  else keys.delete(code);
}
window.addEventListener('keydown',e=>{
  if(!recognized.has(e.code)||e.ctrlKey||e.metaKey||e.altKey||e.target.isContentEditable)return;
  if((e.target.tagName==='SELECT'||e.target.tagName==='BUTTON')&&e.code==='Space')return;
  e.preventDefault();input(e.code,true,e.repeat);
});
window.addEventListener('keyup',e=>{if(recognized.has(e.code)){keys.delete(e.code);}});
function clearKeys(){keys.clear();jump.buffer=0;for(const b of document.querySelectorAll('[data-key]'))b.classList.remove('down');}
window.addEventListener('blur',clearKeys);
for(const b of document.querySelectorAll('[data-body]'))b.addEventListener('click',()=>{selectFigure(Number(b.dataset.body));canvas.focus({preventScroll:true});});
const motionChips=document.getElementById('motion-chips');
for(const [name,label] of [['','Free roam'],['Idle','Idle'],['Walk','Walk'],['Run','Run'],['Dance','Dance'],['Wave','Wave'],['Sitting idle','Sit']]){
  if(name&&!catalog.has(name))continue;
  const b=document.createElement('button');b.type='button';b.dataset.motion=name;b.textContent=label;
  b.addEventListener('click',()=>{select.value=name;select.dispatchEvent(new Event('change'));});
  motionChips.append(b);
}
function syncMotion(){for(const b of motionChips.children)b.setAttribute('aria-pressed',String(b.dataset.motion===select.value));}
syncMotion();
select.addEventListener('change',()=>{syncMotion();state.preview=select.value;clearKeys();velocity.set(0,0,0);Object.assign(jump,{phase:'',age:0,y:0,vy:0});clearContacts();canvas.focus({preventScroll:true});});
document.getElementById('reset').addEventListener('click',()=>{
  setPortrait(false);state.yaw=.43;state.pitch=.16;state.heading=.13;state.preview='';select.value='';syncMotion();
  position.set(0,0,0);follow.set(0,0,0);velocity.set(0,0,0);Object.assign(jump,{phase:'',age:0,y:0,vy:0});clearContacts();clearKeys();canvas.focus();
});
for(const b of document.querySelectorAll('[data-key]')){
  const release=()=>{input(b.dataset.key,false);b.classList.remove('down');};
  b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);input(b.dataset.key,true);b.classList.add('down');});
  for(const event of ['pointercancel','pointerup','lostpointercapture'])b.addEventListener(event,release);
}
const fingers=new Map();let pinch=0;
const separation=()=>{const [a,b]=[...fingers.values()];return Math.hypot(a.x-b.x,a.y-b.y);};
canvas.addEventListener('pointerdown',e=>{canvas.focus();canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(fingers.size===2)pinch=separation();});
canvas.addEventListener('pointermove',e=>{
  const old=fingers.get(e.pointerId);if(!old)return;
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(fingers.size===2){const d=separation();if(d&&pinch)state.distance=clamp(state.distance*pinch/d,state.portrait?.48:2.4,10);pinch=d;return;}
  state.yaw-=(e.clientX-old.x)*.008;state.pitch=clamp(state.pitch+(e.clientY-old.y)*.006,-.06,1.13);
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>fingers.delete(e.pointerId));
canvas.addEventListener('wheel',e=>{e.preventDefault();state.distance=clamp(state.distance*Math.exp(clamp(e.deltaY,-120,120)*.0016),state.portrait?.48:2.4,10);},{passive:false});
function updateJump(dt) {
  jump.buffer=Math.max(0,jump.buffer-dt);
  if(!jump.phase&&jump.buffer>0){jump.phase='takeoff';jump.age=0;jump.buffer=0;clearContacts();}
  if(!jump.phase)return;
  jump.age+=dt;
  if(jump.phase==='takeoff'&&jump.age>=.105){jump.phase='rising';jump.age=0;jump.vy=4.55;}
  if(jump.phase==='rising'||jump.phase==='air'){
    jump.y+=jump.vy*dt-.5*13.1*dt*dt;jump.vy-=13.1*dt;
    if(jump.phase==='rising'&&jump.age>.17){jump.phase='air';jump.age=0;}
    if(jump.y<=0&&jump.vy<0){jump.phase='land';jump.age=0;jump.y=0;jump.vy=0;}
  }else if(jump.phase==='land'&&jump.age>(state.speed>.4?.33:.51)){jump.phase='';jump.age=0;}
}
function locomote(dt){
  const idx=state.selected<0?1:state.selected;
  const strafe=Number(keys.has('KeyD'))-Number(keys.has('KeyA')), forward=Number(keys.has('KeyW'))-Number(keys.has('KeyS'));
  const moving=Boolean(strafe||forward)&&!state.preview;
  const crouch=keys.has('KeyC')&&!jump.phase, sprint=keys.has('ShiftLeft')||keys.has('ShiftRight');
  const gait=crouch?'Crouch walk':sprint?'Run':'Walk';
  const maxSpeed=catalog.get(gait).speed[idx]||1.6;
  const desired=new V(strafe,0,-forward).normalize().applyAxisAngle(new V(0,1,0),state.yaw);
  if(moving)desired.multiplyScalar(maxSpeed);
  else desired.set(0,0,0);
  const oldHeading=state.heading;
  if(moving){
    const angle=Math.atan2(desired.x,desired.z),diff=getAngleDiff(angle-state.heading);
    state.heading+=clamp(diff,-dt*9,dt*9);
    desired.multiplyScalar(.26+.74*Math.max(0,Math.cos(diff)));
  }
  const turnRate=getAngleDiff(state.heading-oldHeading)/dt;
  velocity.lerp(desired,1-Math.exp(-dt*(jump.y>.02?4:moving?9:12)));
  state.speed=velocity.length();if(state.speed<.015)velocity.set(0,0,0);
  position.addScaledVector(velocity,dt);updateJump(dt);
  let mode,rate=1;
  if(state.preview)mode=state.preview;
  else if(jump.phase){mode=({takeoff:'Jump takeoff',rising:'Jump takeoff',air:'Jump airborne',land:'Jump landing'})[jump.phase];rate=jump.phase==='land'?1.65:1.35;}
  else if(state.speed>.12){mode=(sprint&&state.speed>1.65)?'Run':crouch?'Crouch walk':'Walk';rate=clamp(state.speed/(catalog.get(mode).speed[idx]||1),.45,1.35);}
  else mode=crouch?'Crouch idle':'Idle';
  state.mode=mode;
  if(status.textContent!==mode)status.textContent=mode;
  for(const a of actors){
    if(!a.wrapper.visible) continue;
    const spread=state.selected<0?(a.i-1)*1.13:0;
    a.wrapper.position.set(position.x+Math.cos(state.yaw)*spread,jump.y,position.z-Math.sin(state.yaw)*spread);
    a.wrapper.rotation.y=state.heading;
    play(a,mode,rate,dt);
    a.wrapper.updateWorldMatrix(true,true);
    if(!state.preview)groundLegs(a,dt,mode,turnRate);
    const h=jump.y;
    a.shadow.position.set(a.wrapper.position.x,-.015,a.wrapper.position.z);
    a.shadow.material.opacity=.65/(1+h*2);a.shadow.scale.setScalar(1+h*.25);a.shadow.rotation.z=-state.heading;
  }
}
function frame(now){
  raf=0;if(!visible)return;
  const dt=clamp((now-last)/1000,.0001,.045);last=now;locomote(dt);
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(canvas.width!==Math.floor(w*renderer.getPixelRatio())||canvas.height!==Math.floor(h*renderer.getPixelRatio()))renderer.setSize(w,h,false);
  camera.aspect=w/Math.max(h,1);camera.updateProjectionMatrix();
  follow.lerp(position,1-Math.exp(-dt*8));
  const aim=new V(follow.x,.95+jump.y*.22,follow.z);
  if(state.portrait){
    const subject=actors.find(a=>a.family===state.family&&a.i===(state.selected<0?1:state.selected));
    subject.bones.Head.getWorldPosition(aim);
    aim.y+=.13;
  }
  const distance=Math.max(state.distance,(state.selected<0?2.95:state.portrait?.36:1.38)/(2*Math.tan(16*Math.PI/180)*camera.aspect));
  camera.position.set(aim.x+Math.sin(state.yaw)*Math.cos(state.pitch)*distance,aim.y+Math.sin(state.pitch)*distance,aim.z+Math.cos(state.yaw)*Math.cos(state.pitch)*distance);
  camera.lookAt(aim);floor.position.x=grid.position.x=Math.round(follow.x);floor.position.z=grid.position.z=Math.round(follow.z);
  renderer.render(scene,camera);raf=requestAnimationFrame(frame);
  if(!firstFrame){firstFrame=true;requestAnimationFrame(()=>{document.getElementById('loading').hidden=true;});}
}
selectFigure(1);
GENERATOR_CODE
uiReady=true;startGenerator();
document.addEventListener('visibilitychange',()=>{visible=!document.hidden;clearKeys();clearContacts();if(visible&&!raf){last=performance.now();raf=requestAnimationFrame(frame);}});
canvas.focus({preventScroll:true});
raf=requestAnimationFrame(frame);
QA_HOOK
}catch(err){document.getElementById('loading').hidden=true;failure.hidden=false;failure.textContent='The 3D view could not start. '+err.message;console.error(err);}
})();
