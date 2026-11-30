import { handOf } from './precisionDemo.js';

const colors={
  Brass:0xffbc67,'Copper Filament':0xffa556,
  'Glacier Glass':0x80ccff,'Amber Glass':0xffbb63,'Jade Slipstream':0x73edcf,
};

export function drawTacticalSkill(g,a,player,variant){
  const {skill,age,segment}=a;
  const tint=colors[variant??skill.effect?.defaultVariant]??0xffcc8a;
  g.clear().setPosition(0,0).setRotation(0);
  if(skill.id==='tripwire'){
    g.setDepth(-0.38);
    const {from,to}=segment,snap=age-a.flashAt<160;
    if(!a.released){
      const growth=Math.min(1,age/skill.cast);
      const dx=(to.x-from.x)*0.5,dy=(to.y-from.y)*0.5;
      const x=from.x+dx,y=from.y+dy;
      g.lineStyle(1,tint,0.28).lineBetween(from.x,from.y,to.x,to.y)
        .lineStyle(2,tint,0.86).lineBetween(x-dx*growth,y-dy*growth,x+dx*growth,y+dy*growth);
      for(const sign of [-1,1])g.fillStyle(0xffedb5).fillCircle(x+sign*dx*growth,y+sign*dy*growth,2.5);
      return;
    }
    g.lineStyle(snap?5:3,tint,snap?0.7:0.25).lineBetween(from.x,from.y,to.x,to.y)
      .lineStyle(1,0xfff4db,0.85).lineBetween(from.x,from.y,to.x,to.y);
    for(const p of [from,to]){
      g.fillStyle(0x302b36).fillCircle(p.x,p.y,4).lineStyle(1,tint).strokeCircle(p.x,p.y,4)
        .fillStyle(tint).fillCircle(p.x,p.y,2);
    }
    const t=age%680/680;
    g.fillStyle(0xffffff).fillCircle(from.x+(to.x-from.x)*t,from.y+(to.y-from.y)*t,1.5);
    return;
  }
  g.setDepth(player.y+4);
  if(skill.id==='twin-awl'){
    if(!segment){
      const hand=handOf(player);
      const aim=a.captureAim?.()??a.anchor,k=Math.min(1,age/skill.cast);
      g.setPosition(hand.x,hand.y).setRotation(Math.atan2(aim.y-hand.y,aim.x-hand.x));
      for(const side of [-1,1]){
        const y=side*(8-6*k);
        g.fillStyle(tint,0.55+0.45*k).fillTriangle(-8,y,3+k*7,y*0.35,-4,y+side*2);
      }
      g.fillStyle(0xfff0cf).fillCircle(1,0,1+2*k);
      return;
    }
    const fade=Math.max(0,1-(age-a.flashAt)/160);
    const {from,to}=segment;
    const angle=Math.atan2(to.y-from.y,to.x-from.x),len=Math.hypot(to.x-from.x,to.y-from.y);
    g.setPosition(from.x,from.y).setRotation(angle)
      .fillStyle(tint,fade).fillTriangle(0,-2,len,0,0,3)
      .lineStyle(1,0xfff4e4,fade).lineBetween(len*0.23,-1,len,0);
    return;
  }
  const wind=skill.id==='windstep';
  const strength=a.released?1:age/skill.cast;
  g.setPosition(player.x,player.y-(wind?4:18));
  if(wind){
    const v=player.body?.velocity;
    const angle=v&&(v.x||v.y)?Math.atan2(v.y,v.x):age/520;
    g.setRotation(angle);
    for(let i=0;i<3;i++){
      const t=(age/430+i/3)%1,y=(i-1)*5;
      g.lineStyle(2,tint,(1-t)*strength).lineBetween(-3-t*8,y,-8-t*20,y+2)
        .lineStyle(1,0xf3fff7,(1-t)*strength).lineBetween(-3-t*8,y,-6-t*12,y+1);
    }
    return;
  }
  const shards=Math.ceil(4*(a.shield?.hp??skill.capacity)/skill.capacity);
  g.lineStyle(1,tint,0.3*strength).strokeEllipse(0,0,46,22);
  for(let i=0;i<shards;i++){
    const angle=age/560+i*Math.PI/2;
    const x=22*Math.cos(angle),y=10*Math.sin(angle);
    g.fillStyle(tint,0.9*strength).fillTriangle(x,y-7,x+4,y,x,y+6)
      .fillStyle(0xf4f4ff,0.9*strength).fillTriangle(x,y-7,x-3,y,x,y+6);
  }
}
