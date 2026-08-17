import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const $ = s => document.querySelector(s);
const canvas=$('#stage'), statusEl=$('#status'), marker=$('#touchMarker');
const ui={
 contact:$('#contact'),duration:$('#duration'),samples:$('#samples'),episodes:$('#episodes'),
 memoryState:$('#memoryState'),traceEnergy:$('#traceEnergy'),intensity:$('#intensity'),
 intensityValue:$('#intensityValue'),log:$('#eventLog')
};

const DBKEY='metis_body_memory_v02';
const defaultMemory=()=>({
 version:'0.2',
 createdAt:Date.now(),
 updatedAt:Date.now(),
 episodes:[],
 // Non-linguistic learned trace: sparse bins in normalized local hand space.
 trace:{},
 session:{id:crypto.randomUUID?.()||String(Date.now()),startedAt:Date.now(),contacts:0}
});
let memory=loadMemory();

function loadMemory(){
 try{
   const x=JSON.parse(localStorage.getItem(DBKEY));
   return x?.version==='0.2'?x:defaultMemory();
 }catch{return defaultMemory();}
}
function saveMemory(){
 memory.updatedAt=Date.now();
 localStorage.setItem(DBKEY,JSON.stringify(memory));
 updateMemoryUI();
}
function updateMemoryUI(){
 ui.episodes.textContent=memory.episodes.length;
 ui.memoryState.textContent=memory.episodes.length?'persistente':'vuota';
 const energy=Object.values(memory.trace).reduce((a,b)=>a+b,0);
 ui.traceEnergy.textContent=energy.toFixed(3);
}

const scene=new THREE.Scene(); scene.background=new THREE.Color(0x09080d);
const camera=new THREE.PerspectiveCamera(32,1,.01,100); camera.position.set(0,.1,3.8);
const renderer=new THREE.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
scene.add(new THREE.HemisphereLight(0xffffff,0x241d2c,2.1));
const key=new THREE.DirectionalLight(0xffffff,3);key.position.set(2.5,3.5,4);scene.add(key);
const rim=new THREE.DirectionalLight(0xa783c4,1.8);rim.position.set(-3,1,-2);scene.add(rim);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;

let hand=null,meshes=[],mode='view',active=null,last=null;
let handBounds=null;
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();

function fit(obj){
 const box=new THREE.Box3().setFromObject(obj),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
 obj.position.sub(center);
 handBounds=new THREE.Box3().setFromObject(obj);
 const d=Math.max(size.x,size.y,size.z),f=camera.fov*Math.PI/180;
 const dist=(d/2)/Math.tan(f/2)*1.35;
 camera.position.set(0,0,dist);camera.near=Math.max(.001,dist/100);camera.far=dist*100;camera.updateProjectionMatrix();
 controls.target.set(0,0,0);controls.update();
}
new GLTFLoader().load('./metis_hand.glb',g=>{
 hand=g.scene;scene.add(hand);
 hand.traverse(o=>{if(o.isMesh){meshes.push(o);o.frustumCulled=false;if(o.material?.map)o.material.map.colorSpace=THREE.SRGBColorSpace;}});
 fit(hand);statusEl.textContent=`mano pronta · memoria ${memory.episodes.length} episodi`;updateMemoryUI();
},undefined,e=>{statusEl.textContent='errore GLB';ui.log.textContent=String(e)});

function setMode(m){
 mode=m;controls.enabled=m==='view';
 $('#viewMode').classList.toggle('active',m==='view');$('#touchMode').classList.toggle('active',m==='touch');
 statusEl.textContent=m==='touch'?'modalità tatto · memoria attiva':'modalità vista';
 if(m==='view')marker.hidden=true;
}
$('#viewMode').onclick=()=>setMode('view');$('#touchMode').onclick=()=>setMode('touch');$('#resetView').onclick=()=>hand&&fit(hand);
ui.intensity.oninput=()=>{ui.intensityValue.textContent=(+ui.intensity.value).toFixed(2);if(active)active.intensity=+ui.intensity.value};

function hit(e){
 const r=canvas.getBoundingClientRect();pointer.x=((e.clientX-r.left)/r.width)*2-1;pointer.y=-((e.clientY-r.top)/r.height)*2+1;
 raycaster.setFromCamera(pointer,camera);const h=raycaster.intersectObjects(meshes,false)[0];if(!h)return null;
 const lp=h.object.worldToLocal(h.point.clone());
 return {mesh:h.object.name||'mesh',face:h.faceIndex??null,uv:h.uv?[h.uv.x,h.uv.y]:null,local:[lp.x,lp.y,lp.z]};
}
function normPoint(local){
 if(!handBounds)return [0,0,0];
 const min=handBounds.min,max=handBounds.max;
 return local.map((v,i)=>{
   const lo=[min.x,min.y,min.z][i], hi=[max.x,max.y,max.z][i];
   return Math.max(0,Math.min(1,(v-lo)/(hi-lo||1)));
 });
}
function binKey(n){return n.map(v=>Math.max(0,Math.min(11,Math.floor(v*12)))).join(':');}
function reinforce(sample,amount){
 const n=normPoint(sample.local),k=binKey(n);
 memory.trace[k]=(memory.trace[k]||0)+amount;
 // gentle global decay: experience persists but old trace does not grow without bound
 for(const key in memory.trace){
   if(key!==k)memory.trace[key]*=.9995;
   if(memory.trace[key]<.0001)delete memory.trace[key];
 }
}
function markerAt(e,on=true){
 if(!on){marker.hidden=true;return}
 const r=canvas.parentElement.getBoundingClientRect();marker.hidden=false;
 marker.style.left=`${e.clientX-r.left}px`;marker.style.top=`${e.clientY-r.top}px`;
}
function begin(e,h){
 active={id:crypto.randomUUID?.()||String(Date.now()),startedAt:Date.now(),startPerf:performance.now(),
 intensity:+ui.intensity.value,samples:[]};sample(e,h);update();
}
function sample(e,h){
 if(!active||!h)return;
 const t=Math.round(performance.now()-active.startPerf);
 const s={t_ms:t,mesh:h.mesh,face:h.face,uv:h.uv,local:h.local,intensity:active.intensity};
 active.samples.push(s);
 reinforce(s,Math.max(.001,active.intensity*.01));
}
function end(){
 if(!active)return;
 active.endedAt=Date.now();active.duration_ms=Math.round(performance.now()-active.startPerf);
 // Episodic memory stores geometry/time, not human semantic labels.
 const episode={
   id:active.id,startedAt:active.startedAt,endedAt:active.endedAt,duration_ms:active.duration_ms,
   intensity:active.intensity,sampleCount:active.samples.length,
   path:active.samples.filter((_,i)=>i%Math.max(1,Math.floor(active.samples.length/40))===0)
                 .map(s=>({t_ms:s.t_ms,norm:normPoint(s.local),intensity:s.intensity}))
 };
 memory.episodes.push(episode);
 if(memory.episodes.length>500)memory.episodes.shift();
 memory.session.contacts++; last=episode;active=null;markerAt(null,false);saveMemory();
 ui.log.textContent=`Nuovo episodio sensoriale salvato.\nID ${episode.id}\nDurata ${episode.duration_ms} ms\nCampioni ${episode.sampleCount}\nNessuna etichetta emotiva/semantica aggiunta.`;
}
function update(){
 ui.contact.textContent=active?'1':'0';
 const c=active;
 if(c){ui.duration.textContent=`${Math.round(performance.now()-c.startPerf)} ms`;ui.samples.textContent=c.samples.length}
 updateMemoryUI();
}
canvas.addEventListener('pointerdown',e=>{if(mode!=='touch')return;e.preventDefault();const h=hit(e);if(!h)return;canvas.setPointerCapture?.(e.pointerId);markerAt(e);begin(e,h)});
canvas.addEventListener('pointermove',e=>{if(mode!=='touch'||!active)return;e.preventDefault();const h=hit(e);if(h){markerAt(e);sample(e,h)}});
canvas.addEventListener('pointerup',e=>{if(mode==='touch'){e.preventDefault();end()}});
canvas.addEventListener('pointercancel',end);

function download(name,obj){
 const blob=new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}),a=document.createElement('a');
 a.href=URL.createObjectURL(blob);a.download=name;a.click();URL.revokeObjectURL(a.href);
}
$('#exportMemory').onclick=()=>download(`metis-body-memory-${Date.now()}.json`,memory);

// Blind recall packet deliberately excludes raw episode log.
// It contains the learned non-linguistic trace + current session metadata.
// Future Metis bridge can receive this without being handed the "answer key".
$('#blindRecall').onclick=()=>download(`metis-blind-recall-${Date.now()}.json`,{
 protocol:'METIS_SOMATIC_STATE_V0.2',
 generatedAt:Date.now(),
 trace:memory.trace,
 session:{contacts:memory.session.contacts,startedAt:memory.session.startedAt},
 note:'No semantic touch labels and no raw episodic answer key in this packet.'
});
$('#clearSession').onclick=()=>{
 memory.session={id:crypto.randomUUID?.()||String(Date.now()),startedAt:Date.now(),contacts:0};saveMemory();
 ui.log.textContent='Sessione chiusa. Memoria sensoriale storica conservata.';
};
$('#wipeMemory').onclick=()=>{
 if(confirm('Cancellare davvero tutta la memoria sensoriale locale?')){
   memory=defaultMemory();saveMemory();ui.log.textContent='Memoria sensoriale cancellata.';
 }
};

function resize(){const r=canvas.getBoundingClientRect(),w=Math.max(1,r.width|0),h=Math.max(1,r.height|0);if(canvas.width!==w||canvas.height!==h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}}
function loop(){resize();controls.update();update();renderer.render(scene,camera);requestAnimationFrame(loop)}loop();
