// Plant a sole marker in world space, then rotate the thigh and shin to bring
// the ankle to the compensated target while preserving the authored foot roll.
function makeLeg(bones,suffix,markers) {
  return {
    upper:bones['Thigh.'+suffix], shin:bones['Shin.'+suffix],
    foot:bones['Foot.'+suffix], toe:bones['Toe.'+suffix],
    heelLocal:new V(...markers.heel),toeLocal:new V(...markers.toe),
    side:suffix,runPole:null,lock:null,weight:0,held:0,previous:null
  };
}
const markerPosition=(bone,local)=>bone.localToWorld(local.clone());
function rotateSegment(bone,from,to) {
  if(from.lengthSq()<1e-10||to.lengthSq()<1e-10) return;
  const delta=new Q().setFromUnitVectors(from.normalize(),to.normalize());
  const parent=bone.parent.getWorldQuaternion(new Q());
  bone.quaternion.premultiply(parent.clone().invert().multiply(delta).multiply(parent)).normalize();
  bone.updateWorldMatrix(false,true);
}
function solveLeg(leg,offset,weight) {
  const hip=leg.upper.getWorldPosition(new V()),knee=leg.shin.getWorldPosition(new V()),ankle=leg.foot.getWorldPosition(new V());
  const goal=ankle.clone().addScaledVector(offset,weight),ax=goal.clone().sub(hip);
  const a=hip.distanceTo(knee),b=knee.distanceTo(ankle),distance=clamp(ax.length(),Math.abs(a-b)+.0002,a+b-.00025);
  ax.normalize();
  const oldAxis=ankle.clone().sub(hip).normalize();
  const bend=knee.clone().sub(hip);
  bend.addScaledVector(oldAxis,-bend.dot(oldAxis));
  if(leg.runPole) bend.copy(leg.runPole);
  else if(bend.lengthSq()<1e-8) bend.set(0,0,1).applyQuaternion(leg.upper.getWorldQuaternion(new Q()));
  bend.addScaledVector(ax,-bend.dot(ax));
  bend.normalize();
  const along=(a*a+distance*distance-b*b)/(2*distance);
  const newKnee=hip.clone().addScaledVector(ax,along).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-along*along)));
  const footQ=leg.foot.getWorldQuaternion(new Q());
  rotateSegment(leg.upper,knee.clone().sub(hip),newKnee.clone().sub(hip));
  const actualKnee=leg.shin.getWorldPosition(new V());
  rotateSegment(leg.shin,leg.foot.getWorldPosition(new V()).sub(actualKnee),goal.clone().sub(actualKnee));
  leg.foot.quaternion.copy(leg.foot.parent.getWorldQuaternion(new Q()).invert().multiply(footQ));
  leg.foot.updateWorldMatrix(false,true);
}
function groundLegs(actor,dt,mode,turnRate) {
  const steady=['Idle','Walk','Run','Crouch walk','Crouch idle'].includes(mode);
  const canLock=steady && !jump.phase && Math.abs(turnRate)<3.4;
  for(const leg of actor.legs) {
    leg.runPole=mode==='Run' ? new V(leg.side==='L' ? .09 : -.09,0,1).applyQuaternion(actor.wrapper.quaternion) : null;
    const heel=markerPosition(leg.foot,leg.heelLocal),toe=markerPosition(leg.toe,leg.toeLocal);
    const type=heel.y<toe.y?'heel':'toe',low=type==='heel'?heel:toe;
    const verticalSpeed=leg.previous===null?0:(low.y-leg.previous)/Math.max(dt,.0001);
    leg.previous=low.y;
    if(!canLock) {leg.lock=null;leg.weight=0;leg.held=0;continue;}
    if(leg.lock) {
      const mark=leg.lock.type==='heel'?heel:toe;
      const dist=Math.hypot(mark.x-leg.lock.point.x,mark.z-leg.lock.point.z);
      if(mark.y>.095||dist>.19||(low.y>.05&&verticalSpeed>.7)||
         (type!==leg.lock.type && mark.y-low.y>.027)) leg.lock=null;
    }
    if(!leg.lock && low.y<.045 && verticalSpeed<.38) {
      leg.lock={type,point:new V(low.x,.006,low.z)};leg.weight=0;leg.held=0;
    }
    if(leg.lock) {
      leg.held+=dt;leg.weight=1-Math.exp(-leg.held*32);
      const marker=leg.lock.type==='heel'?heel:toe;
      solveLeg(leg,leg.lock.point.clone().sub(marker),leg.weight);
    } else if(low.y<-.003) solveLeg(leg,new V(0,-low.y,0),1);
  }
}
