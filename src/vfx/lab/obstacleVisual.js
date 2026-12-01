import { icePillarShape } from './icePillarShape.js';

const tau=Math.PI*2;

function frozenGround(g,r,age,alpha){
  g.fillStyle(0x6bbde0,.17*alpha).fillCircle(0,0,r)
    .lineStyle(1,0xbdefff,.64*alpha).strokeCircle(0,0,r);
  // Branched frost grows outward; keep the outer edge readable between cracks.
  for(let i=0;i<11;i++){
    const angle=i*2.4,len=r*(.66+.28*Math.sin(i*8)**2);
    const dx=Math.cos(angle),dy=Math.sin(angle);
    const node={x:len*.67*dx-4*dy,y:len*.67*dy+4*dx};
    const tip={x:dx*len,y:dy*len};
    g.fillStyle(0xd2faff,alpha*.10).fillTriangle(node.x,node.y,tip.x,tip.y,
      tip.x+dy*len*.25,tip.y-dx*len*.25);
    g.lineStyle(1,0xd4faff,alpha*(.35+.14*Math.sin(age/600+i)))
      .strokePoints([{x:dx*len*.3,y:dy*len*.3},node,{x:dx*len,y:dy*len}])
      .lineBetween(node.x,node.y,node.x+len*(dx+dy)*.16,node.y+len*(dy-dx)*.16);
  }
}

function slab(g,x,y,w,h,rise){
  const top=y-rise,back=top-h;
  g.fillStyle(0x505664).fillRect(x,top,w,rise)
    .fillStyle(0x39404d).fillTriangle(x+w*.6,top,x+w,top,x+w,y)
    .fillStyle(0x87909a).fillRect(x,back,w,h)
    .fillStyle(0x697683).fillTriangle(x,back,x+w,back,x+w,top)
    .lineStyle(1,0xc2b7a3,.8).lineBetween(x,top,x+w,top)
    .lineBetween(x,back,x+w,back)
    .lineStyle(1,0xc2b7a3,.7).lineBetween(x+w*.43,top+1,x+w*.31,top+rise*.44)
    .lineBetween(x+w*.31,top+rise*.44,x+w*.43,top+rise*.64);
}

// Shard coordinates are relative to its facets, so taller/deeper footprints
// retain their bevels throughout the rise and melt.
function iceShard(g,{left,right,keel,ridge,shoulder,far,peak}){
  g.fillStyle(0x497eaa).fillPoints([left,keel,ridge,shoulder],true)
    .fillStyle(0x75c7db).fillPoints([keel,right,far,ridge],true)
    .fillStyle(0xc0f4fa).fillPoints([shoulder,ridge,peak],true)
    .fillStyle(0x92d9ed).fillPoints([ridge,far,peak],true)
    .lineStyle(1,0xf2ffff,.95).lineBetween(peak.x,peak.y,ridge.x,ridge.y)
    .lineBetween(ridge.x,ridge.y,keel.x,keel.y)
    .lineStyle(1,0xaceafa,.7).lineBetween(shoulder.x+1,shoulder.y+2,left.x+1,left.y-2);
}

function thornBed(g,w,h,growth,age){
  for(let row=0;row<3;row++){
    const vine=[];
    for(let i=0;i<=16;i++){
      const x=w*(i/16-.5),wave=Math.sin(i*.68+row*2);
      const y=h*((row+.5)/3-.5)+wave*h*.12-2*growth;
      vine.push({x,y});
      if(i%3===1){
        const side=wave>0?1:-1;
        g.fillStyle(0x8caa68).fillTriangle(x,y,x+side*2,y-6*growth,x+3,y)
          .fillStyle(0x566d43).fillTriangle(x,y,x-5,y-3*growth,x-2,y+1);
      }
    }
    g.lineStyle(3,0x423e31).strokePoints(vine)
      .lineStyle(1,0xadb884,.76+.14*Math.sin(age/400+row)).strokePoints(vine);
  }
}

export function createObstacleVisual(scene,a,variant){
  const {skill,anchor}=a,{width:w,height:h}=skill;
  const ice=skill.id==='ice-pillar',briar=variant==='Briar Spire',cathedral=variant==='Rime Cathedral';
  const floor=scene.add.graphics().setPosition(anchor.x,anchor.y).setDepth(-.36);
  const body=scene.add.graphics().setPosition(anchor.x,anchor.y).setDepth(anchor.y+h/2);
  const images=[];
  if(briar||ice){
    const sheet=briar?'pfx-roots':'pfx-prism';
    const count=briar||cathedral?3:1;
    for(let i=0;i<count;i++)images.push(scene.add.image(0,0,'vfx-lab-sheet-'+sheet,0)
      .setOrigin(briar?56/111:29/58,briar?44/61:66/73));
  }
  return {update(){
    const charge=Math.min(1,a.age/skill.cast);
    const k=Math.max(0,Math.min(charge,(skill.cast+skill.durationMs-a.age)/200));
    const growth=k*k*(3-2*k);
    floor.clear();body.clear();
    for(const image of images)image.setVisible(!a.failed);
    if(a.failed){
      floor.lineStyle(1,0xf5a697,.9).strokeRect(-w/2,-h/2,w,h).lineBetween(-4,-4,4,4).lineBetween(-4,4,4,-4);
      return;
    }
    if(ice)frozenGround(floor,skill.radius,a.age,k);
    floor.fillStyle(ice?0x42657c:0x353934,.42*k).fillRect(-w/2,-h/2,w,h)
      .lineStyle(1,ice?0xc1f4ff:0xcfbd9b,.66).strokeRect(-w/2,-h/2,w,h);
    body.setAlpha(k);
    if(ice){
      const shape=icePillarShape(skill,a.released?1:growth);
      iceShard(body,shape);
      if(cathedral){
        for(const side of [-1,1])iceShard(body,icePillarShape({width:w*.4,height:h*.52},
          a.released?.74:.74*growth,{x:w*.28*side,y:h*.12}));
      }
      for(const [i,image] of images.entries()){
        const side=cathedral?i-1:0;
        image.setPosition(anchor.x+side*w*.30,anchor.y+h*.42)
          .setScale(w*(cathedral?.48:.79)/43,-shape.peak.y*(side?.47:.65)*growth/60)
          .setRotation(side*.19).setDepth(body.depth+.1).setAlpha(k)
          .setFrame(Math.floor(a.age/50+i*9)%60);
      }
    }else if(briar){
      thornBed(body,w,h,growth,a.age);
      for(const [i,image] of images.entries()){
        const y=anchor.y+h*(i===1?.26:-.12);
        image.setPosition(anchor.x+(i-1)*w*.28,y).setDepth(body.depth+.1).setFlipX(i===1)
          .setScale(w/100,(h/3+9)*growth/32).setAlpha(k*.88)
          .setFrame(a.released?32+Math.round(4*Math.sin(a.age/230+i)):Math.floor(30*charge));
      }
    }else{
      for(let i=0;i<3;i++)slab(body,-w/2+i*w/3,h/2,w/3,h,(i===1?22:16)*growth);
    }
  },destroy(){floor.destroy();body.destroy();for(const image of images)image.destroy();}};
}
