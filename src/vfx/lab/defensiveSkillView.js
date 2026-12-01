import { createWardVisual } from './wardVisual.js';
import { createObstacleVisual } from './obstacleVisual.js';

const white=0xf5ffff,cyan=0x8bf2eb,violet=0xcab5ff;
const tau=Math.PI*2;
const clamp01=n=>Math.max(0,Math.min(1,n));
const polygon=(x,y,n,r,rotation=0)=>Array.from({length:n},(_,i)=>({
  x:x+Math.cos(rotation+i*tau/n)*r,y:y+Math.sin(rotation+i*tau/n)*r,
}));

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

const painters={'projectile-reflection':mirror,'null-bell':bell};

export function createDefenseView(scene,a,player,variant){
  const {skill}=a,id=skill.id;
  if(id==='defensive-ground')return createWardVisual(scene,a,variant);
  if(id==='temporary-obstacle'||id==='ice-pillar')return createObstacleVisual(scene,a,variant);
  const g=scene.add.graphics();
  return {update(){
    const charge=clamp01(a.age/skill.cast),remaining=skill.cast+skill.durationMs-a.age;
    const k=0.15+0.85*Math.min(charge,clamp01(remaining/160));
    const reflected=id==='projectile-reflection';
    const pos=reflected?player:a.anchor;
    g.clear().setRotation(0).setPosition(pos.x,pos.y-(reflected?22:0))
      .setDepth(reflected?player.y+6:-0.35);
    painters[id](g,a,player,variant,k);
  },destroy(){g.destroy();}};
}
