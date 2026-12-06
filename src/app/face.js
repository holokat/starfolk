// Nearest hit of a ray against a non-indexed or indexed triangle soup, or Infinity.
function rayDistance(o,d,pos,index,maxT,faces){
  let best=maxT;
  const a=new V(),b=new V(),c=new V(),e1=new V(),e2=new V(),p=new V(),t=new V(),q=new V();
  const tri=index?index.array:null,n=tri?tri.length/3:pos.count/3;
  for(let f=0;f<n;f++){
    if(faces&&!faces[f])continue;
    const i=tri?tri[f*3]:f*3,j=tri?tri[f*3+1]:f*3+1,k=tri?tri[f*3+2]:f*3+2;
    a.fromBufferAttribute(pos,i);b.fromBufferAttribute(pos,j);c.fromBufferAttribute(pos,k);
    e1.subVectors(b,a);e2.subVectors(c,a);p.crossVectors(d,e2);
    const det=e1.dot(p);if(Math.abs(det)<1e-9)continue;
    const inv=1/det;t.subVectors(o,a);const u=t.dot(p)*inv;if(u<0||u>1)continue;
    q.crossVectors(t,e1);const v=d.dot(q)*inv;if(v<0||u+v>1)continue;
    const s=e2.dot(q)*inv;if(s>0&&s<best)best=s;
  }
  return best<maxT?best:Infinity;
}
// Two small dark eyes, placed on each body's own face and carried by the head bone.
const eyeGeometry=new T.CircleGeometry(1,12);
const eyeMaterial=new T.MeshStandardMaterial({color:0x08080b,roughness:.3,metalness:0,flatShading:true});
function addEyes(actor){
  const g=actor.mesh.geometry,pos=g.attributes.position,count=pos.count;
  const bones=actor.mesh.skeleton.bones,joints=g.attributes.skinIndex,weights=g.attributes.skinWeight;
  const head=bones.indexOf(actor.bones.Head);
  const bindOf=bone=>new V().setFromMatrixPosition(actor.mesh.skeleton.boneInverses[bones.indexOf(bone)].clone().invert());
  const forward=Math.sign(bindOf(actor.bones['Toe.L']).z-bindOf(actor.bones['Foot.L']).z)||1;
  const faces=new Uint8Array(count/3),box=new T.Box3(),v=new V();
  for(let f=0;f<count/3;f++){
    let n=0;
    for(let k=0;k<3;k++){const i=f*3+k;if(joints.getComponent(i,weights.getY(i)>weights.getX(i)?1:0)===head)n++;}
    if(n===3){faces[f]=1;for(let k=0;k<3;k++)box.expandByPoint(v.fromBufferAttribute(pos,f*3+k));}
  }
  const size=box.getSize(new V()),mid=box.getCenter(new V());
  const r=size.x*.055,y=box.min.y+size.y*.5;
  const toBone=actor.mesh.skeleton.boneInverses[head].clone().multiply(actor.mesh.bindMatrix);
  actor.eyes=[];
  for(const side of [-1,1]){
    const x=mid.x+side*size.x*.2;
    const origin=new V(x,y,mid.z+forward*size.z),dir=new V(0,0,-forward);
    const hit=rayDistance(origin,dir,pos,null,size.z*2,faces);
    if(!Number.isFinite(hit))continue;
    const surface=origin.clone().addScaledVector(dir,hit);
    const eye=new T.Mesh(eyeGeometry,eyeMaterial);
    eye.position.copy(surface.addScaledVector(dir,-r*.35).applyMatrix4(toBone));
    eye.quaternion.setFromUnitVectors(new V(0,0,1),new V(0,0,forward).transformDirection(toBone));
    const k=new V().setFromMatrixScale(toBone).x;eye.scale.set(r*k,r*k*1.2,1);
    eye.name='Eye';eye.frustumCulled=false;
    actor.bones.Head.add(eye);actor.eyes.push(eye);
  }
}
for(const actor of actors)addEyes(actor);
