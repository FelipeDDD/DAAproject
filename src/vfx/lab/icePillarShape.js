// World-space shard faces serve both the painter and missile tracing. Both
// appearances share this solid core; cathedral spires are surface decoration.
export function icePillarShape(skill,growth=1,center={x:0,y:0}){
  const {width:w,height:h}=skill;
  const rise=(12+w*.68)*growth;
  const point=(x,y)=>({x:center.x+x,y:center.y+y});
  const left=point(-w/2,h*.18),keel=point(w*.08,h/2),right=point(w/2,-h*.06);
  const ridge=point(w*.08,h*.28-rise*.7),shoulder=point(-w/2,h*.18-rise*.74);
  const far=point(w/2,-h*.06-rise*.68),peak=point(w*.14,-h*.5-rise);
  return {left,keel,right,ridge,shoulder,far,peak,outline:[left,shoulder,peak,far,right,keel]};
}

// Clip flight against the inward half-planes of the clockwise silhouette.
// Expand each face by missile radius, just like the normal padded hit test.
export function iceProjectileContact(from,to,outline,radius=0){
  let enter=0,exit=1;
  for(let i=0;i<outline.length;i++){
    const a=outline[i],b=outline[(i+1)%outline.length];
    const nx=a.y-b.y,ny=b.x-a.x;
    const start=(from.x-a.x)*nx+(from.y-a.y)*ny+radius*Math.hypot(nx,ny);
    const delta=(to.x-from.x)*nx+(to.y-from.y)*ny;
    if(delta>0)enter=Math.max(enter,-start/delta);
    else if(delta<0)exit=Math.min(exit,-start/delta);
    else if(start<0)return null;
    if(enter>exit)return null;
  }
  return {x:from.x+(to.x-from.x)*enter,y:from.y+(to.y-from.y)*enter};
}
