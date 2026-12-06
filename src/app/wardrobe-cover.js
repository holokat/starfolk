// Use the fitted hems and cuffs in bind space. Interpolating a signed distance
// across a body triangle lets a cuff cut halfway through a coarse shin facet.
function prepareClothingCoverage(actor){
  if(actor.bodyCrop)return;
  const geometry=actor.mesh.geometry,count=geometry.attributes.position.count;
  const crop=new T.BufferAttribute(new Float32Array(count).fill(-1),1);
  geometry.setAttribute('wearCoverage',crop);
  actor.bodyCrop=crop;
  const names=actor.mesh.skeleton.bones.map(b=>cleanBone(b.name.slice(actor.name.length+1)));
  const joints=geometry.attributes.skinIndex,weights=geometry.attributes.skinWeight;
  const tint=new T.BufferAttribute(new Float32Array(count*4),4);
  geometry.setAttribute('wearTint',tint);actor.bodyTint=tint;
  actor.bodyBones=Array.from({length:count},(_,i)=>names[joints.getComponent(i,weights.getY(i)>weights.getX(i)?1:0)]);
  actor.mesh.material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float wearCoverage; varying float vWearCoverage;\nattribute vec4 wearTint; varying vec4 vWearTint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWearCoverage = wearCoverage;\nvWearTint = wearTint;');
    shader.fragmentShader='varying float vWearCoverage;\nvarying vec4 vWearTint;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif (vWearCoverage > 0.0) discard;').replace('#include <color_fragment>','#include <color_fragment>\nif (vWearTint.a > 0.5) diffuseColor.rgb = vWearTint.rgb;');
  };
  actor.mesh.material.needsUpdate=true;
}
const coverageTints=new WeakMap();
function fittedCoverage(actor,part,mesh){
  const {slot,covers}=part;
  const upper=slot==='top'||slot==='suit';
  if(!['top','suit','legs','feet','hands'].includes(slot)||!covers.length||part.node==='legs_armourlegs')return null;
  prepareClothingCoverage(actor);
  const g=mesh.geometry,coords=g.attributes.position,skin=g.attributes.skinIndex,weight=g.attributes.skinWeight;
  const names=actor.mesh.skeleton.bones.map(b=>cleanBone(b.name.slice(actor.name.length+1)));
  const heights={core:[],arm:[],leg:[],all:[]};
  for(let i=0;i<coords.count;i++){
    const name=names[skin.getComponent(i,weight.getY(i)>weight.getX(i)?1:0)],y=coords.getY(i);
    heights.all.push(y);
    if(/thigh|shin|toe|foot/.test(name))heights.leg.push(y);
    else if(/forearm|upperarm|hand/.test(name))heights.arm.push(y);
    else heights.core.push(y);
  }
  for(const values of Object.values(heights))values.sort((a,b)=>a-b);
  const q=(zone,frac)=>{const a=heights[zone].length?heights[zone]:heights.all;return a[Math.floor(frac*(a.length-1))];};
  const top=q('all',.994),bot=q('all',.006);
  const neckIndex=actor.mesh.skeleton.bones.indexOf(actor.bones.Neck);
  const neck=actor.mesh.skeleton.boneInverses[neckIndex].clone().invert().elements[13];
  const armCuff=q('arm',.02)+.012,legCuff=q('leg',.014)+.012;
  const hem=Math.max(.88,q('core',.017)+.014),waist=q('all',.966)-.008;
  const body=actor.mesh.geometry.attributes.position;
  const field=new Float32Array(body.count).fill(-.045);
  for(let i=0;i<body.count;i++){
    const bone=actor.bodyBones[i],y=body.getY(i),z=body.getZ(i);
    const arm=/upperarm|forearm|hand/.test(bone),leg=/thigh|shin|foot|toe/.test(bone);
    if(bone==='head'||bone==='neck')continue;
    if(slot==='feet'&&leg){
      field[i]=top*.9+.015+Math.max(0,z-.05)*.6-y;
    }else if(slot==='hands'&&arm&&covers.includes('hand')){
      field[i]=top-.017-y;
    }else if(slot==='legs'&&!arm){
      field[i]=Math.min(y-(bot+.013),waist-y);
    }else if(slot==='suit'||slot==='top'){
      if(arm){
        field[i]=y-armCuff;
      }else if(leg){
        if(slot==='suit')field[i]=y-legCuff;
        else field[i]=y-hem;
      }else{
        const lower=slot==='suit'?legCuff:hem;
        field[i]=Math.min(y-lower,neck+.006-y);
      }
    }
  }
  // The height bands only say where a garment is meant to be. Keep the body
  // wherever the real garment surface does not pass over it, so open shoulders
  // and low collars show the body instead of a hole, and skin never pokes out.
  const covered=garmentCover(mesh.geometry);
  const normal=actor.mesh.geometry.attributes.normal,p=new V(),n=new V(),tilted=new V(),side=new V(),across=new V(),tint=[];
  const tilts=[[1,0],[-1,0],[0,1],[0,-1]];
  for(let i=0;i<body.count;i++){
    const bone=actor.bodyBones[i];
    if(bone==='head')continue;
    const collar=bone==='neck'&&upper;
    if(field[i]<=0&&!collar)continue;
    p.fromBufferAttribute(body,i);n.fromBufferAttribute(normal,i).normalize();
    if(covered(p,n)){field[i]=Math.max(field[i],.02);continue;}
    field[i]=-.02;
    // A thin seam (torso piece to sleeve, collar to yoke) leaves body showing.
    // If tilted rays find the garment on both sides, paint that body point in
    // the garment's own colour so the seam reads as cloth, not skin.
    if(collar||bone==='neck')continue;
    let sides=0;
    side.set(Math.abs(n.y)<.9?0:1,Math.abs(n.y)<.9?1:0,0).cross(n).normalize();across.crossVectors(n,side);
    for(const [a,b] of tilts){
      tilted.copy(n).addScaledVector(side,a*.9).addScaledVector(across,b*.9).normalize();
      if(covered(p,tilted))sides++;
    }
    if(sides>=1)tint.push(i);
  }
  coverageTints.set(field,tint);
  return field;
}
// Rays from just inside the body outward along its normal: a hit within reach
// means the garment lies over that point (or the body slightly pokes through it).
function garmentCover(geometry){
  const pos=geometry.attributes.position,tri=geometry.index.array,cell=.06,grid=new Map();
  const key=(x,y,z)=>x+','+y+','+z,a=new V(),box=new T.Box3();
  for(let f=0;f<tri.length/3;f++){
    box.makeEmpty();for(let k=0;k<3;k++)box.expandByPoint(a.fromBufferAttribute(pos,tri[f*3+k]));
    for(let x=Math.floor(box.min.x/cell);x<=Math.floor(box.max.x/cell);x++)
    for(let y=Math.floor(box.min.y/cell);y<=Math.floor(box.max.y/cell);y++)
    for(let z=Math.floor(box.min.z/cell);z<=Math.floor(box.max.z/cell);z++){
      const k=key(x,y,z);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(f);
    }
  }
  const inside=.1,reach=.13,faces=new Uint8Array(tri.length/3),o=new V(),end=new V();
  return (p,n)=>{
    o.copy(p).addScaledVector(n,-inside);end.copy(p).addScaledVector(n,reach);
    box.makeEmpty().expandByPoint(o).expandByPoint(end);
    const list=[];
    for(let x=Math.floor(box.min.x/cell);x<=Math.floor(box.max.x/cell);x++)
    for(let y=Math.floor(box.min.y/cell);y<=Math.floor(box.max.y/cell);y++)
    for(let z=Math.floor(box.min.z/cell);z<=Math.floor(box.max.z/cell);z++)
      for(const f of grid.get(key(x,y,z))||[])if(!faces[f]){faces[f]=1;list.push(f);}
    if(!list.length)return false;
    const hit=rayDistance(o,n,pos,geometry.index,inside+reach,faces);
    for(const f of list)faces[f]=0;
    return Number.isFinite(hit);
  };
}
