// Every slot is listed at once, so the whole outfit can be read and changed in one place.
const wardrobeCatalog=fittedCatalog.items;
const garmentByNode=new Map(wardrobeCatalog.map(part=>[part.node,part]));
const clothingSlots=new Map(Object.entries({head:'Headwear',face:'Eyewear and masks',top:'Top',suit:'Full suit',
  legs:'Trousers and shorts',hands:'Gloves',belt:'Belt',feet:'Footwear',back:'Back',shoulders:'Shoulders',wrist:'Wrist'}));
const roleNames={primary:'Main',secondary:'Second',trim:'Trim',accent:'Accent',dark:'Dark',glow:'Glow',lens:'Lens',metal:'Metal',visor:'Visor',light:'Light',strap:'Strap'};
const roleName=r=>roleNames[r]||r[0].toUpperCase()+r.slice(1);
const outfit=new Map();
const locks=new Set();
const wearStatus=document.getElementById('wear-status'),wearClear=document.getElementById('wardrobe-clear');
const slotsHost=document.getElementById('slots');
const lockIcon='<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const openIcon='<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/></svg>';
function paintLock(b){const on=locks.has(b.dataset.lock);b.setAttribute('aria-pressed',String(on));b.innerHTML=on?lockIcon:openIcon;}
function bindLock(b){paintLock(b);b.addEventListener('click',()=>{const k=b.dataset.lock;locks.has(k)?locks.delete(k):locks.add(k);paintLock(b);});}
const slotRows=new Map();
for(const [slot,label] of clothingSlots){
  const row=document.createElement('div');row.className='slot';
  const id='wear-'+slot;
  row.innerHTML='<label for="'+id+'">'+label+'</label><select id="'+id+'"></select><button type="button" class="lock" data-lock="slot:'+slot+'" title="Keep when generating" aria-label="Keep '+label.toLowerCase()+' when generating"></button><div class="roles"></div>';
  const sel=row.querySelector('select');
  sel.add(new Option('None',''));
  for(const part of wardrobeCatalog.filter(p=>p.slot===slot).sort((a,b)=>a.label.localeCompare(b.label)))sel.add(new Option(part.label,part.node));
  sel.addEventListener('change',()=>{remember();selectGarment(slot,sel.value).catch(()=>{});});
  bindLock(row.querySelector('.lock'));
  slotRows.set(slot,{row,sel,roles:row.querySelector('.roles')});
  slotsHost.append(row);
}
for(const b of document.querySelectorAll('aside .group .lock'))bindLock(b);
function partColors(part){return {...part.colors,...(wearColors.get(part.node)||{})};}
function showItems(){
  for(const [slot,{row,sel,roles}] of slotRows){
    const part=outfit.get(slot);
    sel.value=part?.node||'';
    row.classList.toggle('empty',!part);
    roles.replaceChildren();
    if(!part)continue;
    const used=new Set(part.groups.map(([, ,name])=>name.split('.')[0]));
    for(const [role,color] of Object.entries(partColors(part))){
      if(!used.has(role))continue;
      const chip=document.createElement('label');chip.className='role';
      chip.innerHTML='<span></span>'+roleName(role)+'<input type="color">';
      chip.querySelector('span').style.background=color;
      const input=chip.querySelector('input');input.value=color;input.setAttribute('aria-label',roleName(role)+' colour of '+part.label);
      input.addEventListener('input',()=>{chip.querySelector('span').style.background=input.value;recolour(part,role,input.value);});
      input.addEventListener('click',()=>remember());
      roles.append(chip);
    }
  }
}
function recolour(part,role,color){
  wearColors.set(part.node,{...(wearColors.get(part.node)||{}),[role]:color});
  for(const actor of actors){
    const fitted=actor.wearables?.get(part.node);
    if(fitted)fitted.mesh.material=part.groups.map(([, ,name])=>wardrobeMaterial(part,name));
    if(actor.fitted)maskBody(actor,actor.fitted);
  }
}
function hideHairForClothes(){
  const head=outfit.get('head');
  const tuck=[...outfit.values()].some(p=>p.hidesSlots.includes('hair'))||head?.tags.includes('hat')||head?.id==='bubble';
  for(const a of actors)if(a.hair)a.hair.visible=!tuck;
}
function refreshOutfitStatus(){
  wearClear.disabled=!outfit.size;
  wearStatus.textContent=outfit.size===0?'empty':outfit.size===1?'1 item':outfit.size+' items';
}
// Wearing an item removes anything it replaces or hides, and anything that replaces or hides it.
function wear(map,item){
  for(const occupied of [...map.values()]){
    if(occupied.replaces.includes(item.slot)||item.replaces.includes(occupied.slot)||
       occupied.hidesSlots.includes(item.slot)||item.hidesSlots.includes(occupied.slot))map.delete(occupied.slot);
  }
  map.set(item.slot,item);
}
function selectGarment(slot,node){
  const item=garmentByNode.get(node);
  if(node&&item?.slot!==slot)throw Error('Unknown garment in '+slot);
  if(item)wear(outfit,item);else outfit.delete(slot);
  return applyOutfitToModels();
}
let outfitChange=0;
async function applyOutfitToModels(){
  const change=++outfitChange;
  showItems();hideHairForClothes();refreshOutfitStatus();describeCharacter();
  const selected=[...outfit.values()];
  try{
    if(selected.length)wearStatus.textContent='fitting…';
    await Promise.all(actors.map(async actor=>{
      const fitted=await Promise.all(selected.map(part=>getFittedWearable(actor,part)));
      if(change!==outfitChange)return;
      for(const mesh of actor.worn||[])actor.group.remove(mesh);
      actor.worn=fitted.map(result=>result.mesh);
      for(const [k,mesh] of actor.worn.entries()){
        const part=selected[k];mesh.material=part.groups.map(([, ,name])=>wardrobeMaterial(part,name));
        actor.group.add(mesh);
      }
      maskBody(actor,fitted);
    }));
    if(change===outfitChange)refreshOutfitStatus();
  }catch(error){
    if(change===outfitChange)wearStatus.textContent='could not load';
    console.error(error);
    throw error;
  }
}
wearClear.addEventListener('click',()=>{remember();outfit.clear();applyOutfitToModels().catch(()=>{});});
showItems();refreshOutfitStatus();
