import { labSheets } from './sheetCatalog.js';

const silver=0xd6e8f2,white=0xf5ffff,steel=0x71899c,cyan=0x8bf2eb,violet=0xcab5ff;
const tau=Math.PI*2;
const clamp01=n=>Math.max(0,Math.min(1,n));
const polygon=(x,y,n,r,rotation=0)=>Array.from({length:n},(_,i)=>({
  x:x+Math.cos(rotation+i*tau/n)*r,y:y+Math.sin(rotation+i*tau/n)*r,
}));

function shield(g,x,y,k){
  const points=[[-5,-4],[0,-6],[5,-4],[4,2],[0,6],[-4,2]].map(([dx,dy])=>({x:x+dx*k,y:y+dy*k}));
  g.fillStyle(0x415766,0.92).fillPoints(points,true).lineStyle(1,silver).strokePoints(points,true)
    .lineStyle(1,white).lineBetween(x,y-4*k,x,y+3*k);
}

function ward(g,a,p,variant,k){
  const r=a.skill.radius*k,phase=a.age/1400;
  const active=a.containsPlayer?.();
  g.fillStyle(active?0xaacbdf:steel,active?0.17:0.1).fillCircle(0,0,r)
    .lineStyle(1,silver,0.62).strokeCircle(0,0,r);
  if(variant==='Argent Lattice'){
    const cell=r/4;
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      const x=1.5*cell*i,y=Math.sqrt(3)*cell*(j+(Math.abs(i)%2)/2);
      if(Math.hypot(x,y)+cell>r+0.01)continue;
      g.lineStyle(1,silver,0.28+0.22*Math.cos(i-j+phase*3)).strokePoints(polygon(x,y,6,cell),true);
    }
    g.lineStyle(2,silver,0.75).strokePoints(polygon(0,0,6,r,Math.PI/6),true);
  }else if(variant==='Satellite Ward'){
    for(let i=0;i<3;i++){
      const angle=phase+i*tau/3;
      const x=r*0.9*Math.cos(angle),y=r*0.9*Math.sin(angle);
      for(let j=1;j<=6;j++){
        const tail=angle-j*0.065;
        g.fillStyle(silver,(7-j)/10).fillCircle(r*0.9*Math.cos(tail),r*0.9*Math.sin(tail),2-j/5);
      }
      g.fillStyle(steel).fillTriangle(x,y-8*k,x+5*k,y,x,y+6*k)
        .fillStyle(white).fillTriangle(x,y-8*k,x-4*k,y,x,y+6*k);
    }
  }else{
    g.lineStyle(1,steel,0.75).strokePoints(polygon(0,0,4,r*0.9,phase*0.15),true)
      .lineStyle(1,silver,0.62).strokeCircle(0,0,r*0.75);
    for(const point of polygon(0,0,4,r*0.9,phase*0.15))shield(g,point.x,point.y,k);
    shield(g,0,0,1.3*k);
  }
}

function mirror(g,a,p,variant,k){
  const glass=variant==='Prism Break',tint=glass?0xa1dfff:0xc2ffe9;
  const r=22*k,phase=a.age/340;
  if(glass){
    for(const point of polygon(0,0,5,r,phase)){
      const {x,y}=point;
      g.fillStyle(tint,0.5).fillTriangle(x,y-7,x+5,y,x,y+8)
        .lineStyle(1,white,0.9).lineBetween(x,y-7,x-3,y);
    }
  }else{
    for(let i=0;i<3;i++){
      g.lineStyle(i===1?2:1,tint,0.65).strokeEllipse(0,(i-1)*8,r*2.2,r*(0.48+0.15*Math.sin(phase+i)));
    }
  }
  if(!a.flash)return;
  const t=clamp01((a.age-a.flash.at)/200);
  if(t===1)return;
  g.setPosition(a.flash.x,a.flash.y).setRotation(a.flash.angle);
  g.lineStyle(2,white,1-t).strokeCircle(0,0,3+13*t);
  for(let i=-2;i<=2;i++){
    const x=Math.cos(i*0.52),y=Math.sin(i*0.52);
    const d=8+20*t;
    if(glass)g.fillStyle(tint,1-t).fillTriangle(x*d,y*d,x*(d-7)-2*y,y*(d-7)+2*x,x*(d-7)+2*y,y*(d-7)-2*x);
    else g.lineStyle(2,tint,1-t).lineBetween(x*d,y*d,x*(d-7),y*(d-7));
  }
}

function wall(g,a,p,variant,k){
  const w=a.skill.width,h=a.skill.height;
  if(a.failed){
    g.lineStyle(1,0xf5a697,0.75).strokeRect(-w/2,-h/2,w,h).lineBetween(-4,-4,4,4).lineBetween(-4,4,4,-4);
    return;
  }
  g.fillStyle(0x253139,0.34).fillEllipse(0,2,w+5,h+2)
    .lineStyle(1,variant==='Basalt Gate'?0xd4c19b:0x9fe5ae,0.7).strokeRect(-w/2,-h/2,w,h);
  if(variant==='Briar Spire')return; // Baked PixelFX roots occupy this footprint.
  for(let i=0;i<3;i++){
    const x=(i-1)*w/3,base=h/2,peak=base-(i===1?30:23)*k,l=w/6;
    g.fillStyle(0x414858).fillRect(x-l,peak,l*2,base-peak)
      .fillStyle(0x778497).fillTriangle(x-l,peak,x,peak-4*k,x+l,peak)
      .fillStyle(0x596272).fillTriangle(x-l,peak,x+1,peak,x-l,base)
      .lineStyle(1,0xffdb9c,0.85).lineBetween(x,peak+3*k,x-2,peak+9*k)
      .lineBetween(x-2,peak+9*k,x+1,peak+12*k);
  }
}

function bell(g,a,p,variant,k){
  const t=clamp01((a.age-a.skill.cast)/a.skill.durationMs),r=a.skill.radius*t;
  const glass=variant==='Echo Glass',tint=glass?cyan:violet;
  if(!a.released||t<0.44){
    if(glass)g.lineStyle(2,tint,k).strokePoints(polygon(0,-6,4,8*k),true);
    else g.lineStyle(2,tint,k).lineBetween(-4,-12,-4,-4).lineBetween(4,-12,4,-4)
      .lineBetween(-4,-4,0,0).lineBetween(4,-4,0,0).lineBetween(0,0,0,5);
  }
  if(!a.released)return;
  for(let i=0;i<2;i++){
    const size=Math.max(0,r-i*7);
    g.lineStyle(i?1:2,tint,(1-t*0.85)*(i?0.54:1));
    if(glass)g.strokePoints(polygon(0,0,8,size,Math.PI/8),true);
    else g.strokeCircle(0,0,size);
  }
  for(const ripple of a.ripples??[]){
    const f=clamp01((a.age-ripple.at)/220);
    if(f<1)g.lineStyle(2,white,1-f).strokeEllipse(ripple.x-a.anchor.x,ripple.y-a.anchor.y,6+f*20,4+f*13);
  }
}

const painters={'defensive-ground':ward,'projectile-reflection':mirror,'temporary-obstacle':wall,'null-bell':bell};

export function createDefenseView(scene,a,player,variant){
  const {skill}=a,id=skill.id;
  const g=scene.add.graphics();
  let roots;
  if(id==='temporary-obstacle'&&variant==='Briar Spire'){
    const sheet=labSheets['pfx-roots'];
    roots=scene.add.image(a.anchor.x,a.anchor.y,'vfx-lab-sheet-pfx-roots',0)
      .setOrigin(sheet.anchor[0]/sheet.width,sheet.anchor[1]/sheet.height).setDepth(a.anchor.y+1);
  }
  return {update(){
    const charge=clamp01(a.age/skill.cast),remaining=skill.cast+skill.durationMs-a.age;
    const k=0.15+0.85*Math.min(charge,clamp01(remaining/160));
    const reflected=id==='projectile-reflection',pillar=id==='temporary-obstacle';
    const pos=reflected?player:a.anchor;
    g.clear().setRotation(0).setPosition(pos.x,pos.y-(reflected?22:0))
      .setDepth(reflected?player.y+6:pillar?pos.y:-0.35);
    painters[id](g,a,player,variant,k);
    if(roots){
      const frame=a.released?31+Math.floor(4*Math.sin(a.age/230)):Math.floor(30*charge);
      roots.setVisible(!a.failed).setFrame(frame).setScale(skill.width/65,k*0.88).setAlpha(k);
    }
  },destroy(){roots?.destroy();g.destroy();}};
}
