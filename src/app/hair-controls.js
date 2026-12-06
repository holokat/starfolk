// All styles share geometry across actors. Each instance selects the fit
// authored against its own scalp and inherits the animated head transform.
let uiReady=false;
const library=await decodeAsset(document.getElementById('hair-library'));
const styles=new Map(library.scene.children.filter(style=>!style.userData.variantOf).map(style=>[style.name,style]));
const hairVariants=new Map(library.scene.children.filter(style=>style.userData.variantOf)
  .map(style=>[style.userData.variantOf+'/'+style.userData.fitFor,style]));
const hairGrid=document.getElementById('hair');
const hairColorGrid=document.getElementById('hair-color');
const hairColors=[0x18141a,0x37272b,0x633f30,0x87543a,0x9c492f,0xc98251,0xd7b277,0xead7ab,0x827c80,0xcac7c6,0x805781,0x456983];
const hairColorNames=['Black','Soft black','Dark brown','Brown','Auburn','Copper','Honey blonde','Platinum','Ash grey','Silver','Plum','Steel blue'];
const selectedHair={female:'ponytail',male:'buzz'};
let currentHairColor=hairColors[2];
const hex=c=>'#'+c.toString(16).padStart(6,'0');
function availableFor(style,family){
  return style && (style.userData.characterSet===family || style.userData.characterSet==='both');
}
function attachHair(actor,style){
  if(actor.hair){
    actor.bones.Head.remove(actor.hair);
    for(const material of actor.hairMaterials)material.dispose();
  }
  actor.hairMaterials=[];
  actor.hair=null;
  if(!style)return;
  const variant=hairVariants.get(style.name+'/'+actor.name);
  const hair=(variant||style).clone(true);
  hair.name=style.name;
  hair.traverse(node=>{
    if(!node.isMesh)return;
    if(node.material.name.endsWith(' hair.hair')){
      node.material=node.material.clone();
      actor.hairMaterials.push(node.material);
      node.material.color.setHex(currentHairColor);
    }
    node.frustumCulled=false;
    if(variant)return;
    node.morphTargetInfluences.fill(0);
    if(actor.name!=='Medium'){
      const index=node.morphTargetDictionary[actor.name];
      if(index===undefined)throw Error('Missing hair fit for '+actor.name);
      node.morphTargetInfluences[index]=1;
    }
  });
  actor.bones.Head.add(hair);
  actor.hair=hair;
}
function hairStylesFor(family){
  return [...styles].filter(([,style])=>availableFor(style,family)).map(([id])=>id);
}
function selectHair(id){
  const style=styles.get(id);
  const allowed=availableFor(style,state.family);
  selectedHair[state.family]=allowed?id:'';
  for(const b of hairGrid.children)b.setAttribute('aria-pressed',String(b.dataset.hair===selectedHair[state.family]));
  for(const b of hairColorGrid.children)b.disabled=!allowed;
  for(const actor of actors){
    if(actor.family===state.family)attachHair(actor,allowed?style:null);
  }
  if(uiReady){hideHairForClothes();describeCharacter();}
}
function updateHairMenu(){
  const make=(id,label)=>{const b=document.createElement('button');b.type='button';b.dataset.hair=id;b.textContent=label;
    b.addEventListener('click',()=>{remember();selectHair(id);canvas.focus({preventScroll:true});});return b;};
  const available=hairStylesFor(state.family).sort((a,b)=>styles.get(a).userData.label.localeCompare(styles.get(b).userData.label));
  hairGrid.replaceChildren(make('','No hair'),...available.map(id=>make(id,styles.get(id).userData.label)));
  selectHair(selectedHair[state.family]);
}
function setHairColor(color){
  currentHairColor=color;
  for(const actor of actors)for(const material of actor.hairMaterials||[])material.color.setHex(color);
  for(const b of hairColorGrid.children)b.setAttribute('aria-pressed',String(Number(b.dataset.color)===color));
}
hairColors.forEach((color,i)=>{
  const b=document.createElement('button');b.type='button';b.dataset.color=color;b.style.background=hex(color);
  b.setAttribute('aria-label',hairColorNames[i]);b.title=hairColorNames[i];
  b.addEventListener('click',()=>{remember();setHairColor(color);canvas.focus({preventScroll:true});});
  hairColorGrid.append(b);
});
updateHairMenu();setHairColor(currentHairColor);
const portraitButton=document.getElementById('portrait'),fullButton=document.getElementById('view-full');
function setPortrait(enabled){
  state.portrait=enabled;
  state.distance=enabled?.9:4.8;
  portraitButton.setAttribute('aria-pressed',String(enabled));
  fullButton.setAttribute('aria-pressed',String(!enabled));
}
portraitButton.addEventListener('click',()=>{setPortrait(true);canvas.focus({preventScroll:true});});
fullButton.addEventListener('click',()=>{setPortrait(false);canvas.focus({preventScroll:true});});
setPortrait(false);
