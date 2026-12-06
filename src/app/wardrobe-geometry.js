const fittedCatalog=JSON.parse(document.getElementById('wardrobe-manifest').textContent);
const packedWardrobe=document.getElementById('wardrobe-data').textContent.trim();
const rawGarments=new Map(),wearMaterials=new Map(),wearColors=new Map();
const cleanBone=name=>name.toLowerCase().replace(/[^a-z0-9]/g,'');
const suitFinish={skin:[.62,0],suit:[.8,0],eye:[.3,0],hair:[.78,0],fabric:[.86,0],leather:[.55,.05],rubber:[.75,0],metal:[.32,.9],armor:[.4,.5],composite:[.36,.12],glow:[.5,0],glass:[.28,.2],clear:[.04,0]};
function wardrobeMaterial(part,name){
  const [role,finish]=name.split('.');
  const color=wearColors.get(part.node)?.[role]||part.colors[role]||'#8c939c',key=color+'/'+finish;
  if(!wearMaterials.has(key)){
    const [roughness,metalness]=suitFinish[finish]||[.7,0];
    const m=new T.MeshStandardMaterial({name,color,roughness,metalness,flatShading:true,side:T.DoubleSide});
    if(finish==='glass'){m.transparent=true;m.opacity=.9;m.color.multiplyScalar(.55);}
    if(finish==='clear'){m.transparent=true;m.opacity=.22;m.depthWrite=false;}
    if(finish==='glow'){m.emissive.copy(m.color);m.emissiveIntensity=.95;m.color.multiplyScalar(.5);}
    wearMaterials.set(key,m);
  }
  return wearMaterials.get(key);
}
async function wardrobeBytes(part){
  if(!rawGarments.has(part.node)){
    const slice=packedWardrobe.slice(part.start/3*4,Math.ceil((part.start+part.length)/3)*4);
    const bytes=Uint8Array.from(atob(slice),c=>c.charCodeAt(0)).subarray(0,part.length);
    const promise=new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    rawGarments.set(part.node,promise);
    promise.catch(()=>rawGarments.delete(part.node));
  }
  return rawGarments.get(part.node);
}
async function getFittedWearable(actor,part){
  actor.wearables??=new Map();
  if(actor.wearables.has(part.node))return actor.wearables.get(part.node);
  const buf=await wardrobeBytes(part);
  if(actor.wearables.has(part.node))return actor.wearables.get(part.node);
  const shape=fittedCatalog.shapes.find(s=>cleanBone(s.name)===cleanBone(actor.name));
  if(!shape)throw Error('Missing wearable build for '+actor.name);
  const fit=part.builds[shape.name],n=part.vertices;
  const g=new T.BufferGeometry();
  const pts=Float32Array.from(new Int16Array(buf,fit.p,n*3),x=>x/12000);
  g.setAttribute('position',new T.BufferAttribute(pts,3));
  const skeleton=actor.mesh.skeleton,bones=shape.bones.map(name=>{
    const key=cleanBone(name.replace(actor.name+'_',''));
    const found=skeleton.bones.findIndex(b=>cleanBone(b.name.slice(actor.name.length+1))===key);
    if(found<0)throw Error('Missing '+name+' on '+actor.name);
    return found;
  });
  g.setAttribute('skinIndex',new T.BufferAttribute(Uint8Array.from(new Uint8Array(buf,fit.j,4*n),i=>bones[i]),4));
  g.setAttribute('skinWeight',new T.BufferAttribute(new Uint8Array(buf,fit.w,4*n),4,true));
  g.setIndex(new T.BufferAttribute(new Uint16Array(buf,part.indices,part.indexCount),1));g.computeVertexNormals();
  const materials=part.groups.map(([start,count,name],i)=>{g.addGroup(start,count,i);return wardrobeMaterial(part,name);});
  const mesh=new T.SkinnedMesh(g,materials);
  mesh.name=part.node;mesh.frustumCulled=false;mesh.bind(skeleton,actor.mesh.bindMatrix);
  const coverage=fittedCoverage(actor,part,mesh);
  const result={mesh,coverage,part,mask:coverage?[]:new Uint16Array(buf,fit.mask,fit.maskCount)};
  actor.wearables.set(part.node,result);return result;
}
// Seams take the colour that covers the most of the garment, as the user has it.
function seamColor(part){
  const area={};for(const [, count,name] of part.groups){const r=name.split('.')[0];area[r]=(area[r]||0)+count;}
  const role=Object.entries(area).sort((a,b)=>b[1]-a[1])[0][0];
  return wearColors.get(part.node)?.[role]||part.colors[role]||'#8c939c';
}
function maskBody(actor,fitted){
  actor.fitted=fitted;
  const geometry=actor.mesh.geometry;
  const count=geometry.attributes.position.count;
  if(actor.bodyCrop){
    const dest=actor.bodyCrop.array;dest.fill(-1);
    for(const item of fitted)if(item.coverage)for(let i=0;i<dest.length;i++)dest[i]=Math.max(dest[i],item.coverage[i]);
    actor.bodyCrop.needsUpdate=true;
    const tint=actor.bodyTint.array;tint.fill(0);
    for(const item of fitted){
      const list=item.coverage&&coverageTints.get(item.coverage);
      if(!list?.length)continue;
      const c=new T.Color(seamColor(item.part));
      for(const i of list)if(dest[i]<=0){tint[i*4]=c.r;tint[i*4+1]=c.g;tint[i*4+2]=c.b;tint[i*4+3]=1;}
    }
    actor.bodyTint.needsUpdate=true;
  }
  if(!actor.bodyElements&&!fitted.some(item=>item.mask.length))return;
  if(!actor.bodyElements){
    actor.bodyElements=new T.BufferAttribute(new Uint16Array(count),1);
    geometry.setIndex(actor.bodyElements);
  }
  const hide=new Uint8Array(count/3);
  for(const item of fitted)for(const face of item.mask)hide[face]=1;
  let end=0;
  for(let face=0;face<hide.length;face++)if(!hide[face]){
    const i=face*3;
    actor.bodyElements.array[end++]=i;actor.bodyElements.array[end++]=i+1;actor.bodyElements.array[end++]=i+2;
  }
  actor.bodyElements.needsUpdate=true;
  geometry.setDrawRange(0,end);
}
