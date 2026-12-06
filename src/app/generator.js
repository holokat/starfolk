// Seeded character generator: one seed gives the same person every time.
// Locked groups and slots keep their current choice when a new seed is rolled.
const looks=JSON.parse(document.getElementById('looks').textContent);
const lookSelect=document.getElementById('look'),seedInput=document.getElementById('seed');
const undoButton=document.getElementById('undo'),who=document.getElementById('who');
for(const look of [...looks].sort((a,b)=>a.label.localeCompare(b.label)))lookSelect.add(new Option(look.label,look.id));
const builds=['Slender','Medium','Broad'];
const longHair=['ponytail','long','bob','bun','spacebuns','braids','afro'];
let currentLook='',currentSeed=0;
function rng(seed){
  let a=seed>>>0;
  return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};
}
function generateCharacter(seed){
  const R=rng(seed),pick=a=>a[Math.floor(R()*a.length)];
  const weighted=list=>{let total=list.reduce((n,[,w])=>n+w,0)*R();for(const [v,w] of list){if((total-=w)<0)return v;}return list[list.length-1][0];};
  if(!locks.has('body')){
    setFamily(R()<.5?'female':'male');
    if(state.selected>=0)selectFigure(Math.floor(R()*3));
  }
  const look=looks.find(l=>l.id===lookSelect.value)||weighted(looks.map(l=>[l,l.weight]));
  currentLook=look.id;
  const next=new Map();
  for(const [slot,part] of outfit)if(locks.has('slot:'+slot))next.set(slot,part);
  for(const slot of clothingSlots.keys()){
    if(locks.has('slot:'+slot))continue;
    const options=[look.slots[slot]??''].flat();
    const node=slot+'_'+pick(options),part=garmentByNode.get(node);
    if(!part)continue;
    const clash=[...next.values()].some(o=>locks.has('slot:'+o.slot)&&(o.replaces.includes(slot)||part.replaces.includes(o.slot)||o.hidesSlots.includes(slot)||part.hidesSlots.includes(o.slot)));
    if(!clash)wear(next,part);
  }
  outfit.clear();for(const [slot,part] of next)outfit.set(slot,part);
  for(const part of next.values())if(!locks.has('slot:'+part.slot))wearColors.delete(part.node);
  if(!locks.has('hair')){
    const all=hairStylesFor(state.family);
    const pool=state.family==='female'?[...all.filter(h=>longHair.includes(h)),...all.filter(h=>longHair.includes(h)),...all]:all;
    selectHair(pool.length?pick(pool):'');
  }
  if(!locks.has('hairColor'))setHairColor(pick(R()<.8?hairColors.slice(0,9):hairColors));
  if(!locks.has('skin'))setSkin(pick(skinPalette));
  currentSeed=seed;seedInput.value=String(seed);
  const url=new URL(location.href);url.searchParams.set('seed',String(seed));history.replaceState(null,'',url);
  return applyOutfitToModels();
}
// Back restores the previous character exactly, colour edits included.
const past=[];
function snapshot(){
  return {family:state.family,selected:state.selected,seed:currentSeed,look:currentLook,hair:selectedHair[state.family],
    hairColor:currentHairColor,skin:currentSkin,outfit:[...outfit.values()].map(p=>p.node),colors:new Map([...wearColors].map(([k,v])=>[k,{...v}]))};
}
function remember(){
  if(!uiReady)return;
  past.push(snapshot());if(past.length>40)past.shift();undoButton.disabled=false;
}
function restore(s){
  setFamily(s.family);selectFigure(s.selected);selectHair(s.hair);setHairColor(s.hairColor);setSkin(s.skin);
  wearColors.clear();for(const [k,v] of s.colors)wearColors.set(k,v);
  outfit.clear();for(const node of s.outfit){const p=garmentByNode.get(node);outfit.set(p.slot,p);}
  currentSeed=s.seed;currentLook=s.look;seedInput.value=String(s.seed);
  applyOutfitToModels().catch(()=>{});
}
function describeCharacter(){
  if(!uiReady)return;
  const look=looks.find(l=>l.id===currentLook);
  const body=(state.family==='female'?'Female':'Male')+', '+(state.selected<0?'all three builds':builds[state.selected].toLowerCase());
  who.textContent=(look?look.label+' · ':'')+body;
}
const newSeed=()=>Math.floor(Math.random()*1e6);
document.getElementById('generate').addEventListener('click',()=>{remember();generateCharacter(newSeed()).catch(()=>{});canvas.focus({preventScroll:true});});
undoButton.addEventListener('click',()=>{const s=past.pop();if(s)restore(s);undoButton.disabled=!past.length;});
seedInput.addEventListener('keydown',e=>{
  if(e.key!=='Enter')return;
  const seed=Number.parseInt(seedInput.value.replace(/\D/g,''),10);
  if(Number.isFinite(seed)){remember();generateCharacter(seed).catch(()=>{});}
});
lookSelect.addEventListener('change',()=>{remember();generateCharacter(newSeed()).catch(()=>{});});
// Narrow screens show one panel at a time under the view.
function showTab(name){
  for(const b of document.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b.dataset.tab===name));
  for(const id of ['character','outfit'])document.getElementById(id).toggleAttribute('data-off',id!==name);
}
for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>showTab(b.dataset.tab));
showTab('character');
window.addEventListener('keydown',e=>{
  if(e.target.closest?.('input,select,textarea')||e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.code==='KeyG'){e.preventDefault();document.getElementById('generate').click();}
  if(e.code==='KeyZ'&&!undoButton.disabled){e.preventDefault();undoButton.click();}
});
function startGenerator(){
  const given=Number.parseInt(new URL(location.href).searchParams.get('seed')||'',10);
  generateCharacter(Number.isFinite(given)?given:newSeed()).catch(()=>{});
}
