import balance from '../../combat/balance.json' with {type:'json'};

export const LASH={reach:balance.michael.lash.range,radius:balance.michael.lash.radius,crackMs:200,precisionRatio:0.5};
export const DRAIN_ORBS=4;
export const orbArrivalProgress=index=>0.75+index*0.065;
const clamp=t=>Math.max(0,Math.min(1,t));

export function handOf(player){
  const offsetY=player.combatGeometry?.attackOriginY;
  if(offsetY!==undefined)return {x:player.x,y:player.y+offsetY};
  return {x:player.body?.center.x??player.x,y:(player.body?.center.y??player.y)-(player.displayHeight??64)*0.34};
}

export function drawDrainCharge(g,player,age,duration){
  const hand=handOf(player),progress=Math.min(1,age/duration);
  g.clear().setPosition(hand.x,hand.y).setDepth(player.y+5);
  g.fillStyle(0x962131,0.32+progress*0.25).fillCircle(0,0,10+progress*5)
    .fillStyle(0xe34750,0.65+progress*0.35).fillCircle(0,0,3+progress*3)
    .lineStyle(1,0xff8d87,0.5+progress*0.5).strokeCircle(0,0,9-progress*2)
    .fillStyle(0xffd2bf,0.55+progress*0.45).fillCircle(0,0,1+progress*2);
  for(let i=0;i<5;i++){
    const angle=age/170+i*Math.PI*2/5;
    const radius=15-progress*7;
    g.fillStyle(0xff616a,0.45+progress*0.5).fillCircle(Math.cos(angle)*radius,Math.sin(angle)*radius,1+i%2);
  }
}

export function lashTip(hand,aim,reach=LASH.reach){
  // PixelFX whip-crack's native hand-to-tip offset scaled and rotated about the exported pivot.
  const angle=Math.atan2(aim.y-hand.y,aim.x-hand.x);
  const normal=(aim.x<hand.x?-1:1)*2*0.84;
  return {x:hand.x+reach*Math.cos(angle)-normal*Math.sin(angle),
    y:hand.y+reach*Math.sin(angle)+normal*Math.cos(angle)};
}

export function lashPrecisionBox(box){
  const width=box.width*LASH.precisionRatio,height=box.height*LASH.precisionRatio;
  return {x:box.x+(box.width-width)/2,y:box.y+(box.height-height)/2,width,height};
}

export function drainHit(hand,aim,target){
  const dx=aim.x-hand.x,dy=aim.y-hand.y,length=dx*dx+dy*dy;
  if(!length)return false;
  const u=clamp(((target.x-hand.x)*dx+(target.y-hand.y)*dy)/length);
  return Math.hypot(target.x-hand.x-u*dx,target.y-hand.y-u*dy)<=7;
}

export function orbPosition(i,t,source,hand){
  // Burst out, hover briefly, then accelerate towards the current hand position.
  const a=-2.65+i*0.68;
  const remaining=orbArrivalProgress(i)-t;
  const lift=clamp(t/0.24),u=clamp(1-remaining/0.49)**1.7;
  const x=source.x+Math.cos(a)*12*lift,y=source.y+Math.sin(a)*16*lift;
  return {x:x+(hand.x-x)*u,y:y+(hand.y-y)*u-8*Math.sin(Math.PI*u),done:u===1};
}

export const chestOf=sprite=>({x:sprite.x,y:sprite.y-sprite.displayHeight*0.42});

export function precisionView(scene,clip,anchor,player,captureAim,resolveStrike=scene.resolveSandboxStrike?.bind(scene)){
  const g=scene.add.graphics();
  const victim=scene.selectedDummy??scene.target;

  const isLash=clip.precision==='tip';
  const radius=clip.radius??LASH.radius;
  let releasePoint=resolveStrike||!victim?anchor:chestOf(victim);
  let drained=false;
  if(!isLash){
    if(resolveStrike){
      const contact=resolveStrike('drain',anchor);
      if(contact){releasePoint=contact;drained=contact.heal!==0;}
    }else if(victim&&drainHit(handOf(player),anchor,releasePoint)){
      drained=true;
      scene.previewHit?.(victim,releasePoint);
    }
  }
  let impact=null;
  return {draw(t){
    const hand=handOf(player),ms=t*clip.ms;
    const target=isLash&&!resolveStrike&&victim?chestOf(victim):releasePoint;
    g.clear().setDepth(Math.max(player.y,victim&&!resolveStrike?victim.y:target.y)+6);
    if(!resolveStrike&&victim)g.lineStyle(1,0xf3dab0,0.55).strokeCircle(target.x,target.y,6);
    if(isLash){
      if(ms>=LASH.crackMs&&!impact){
        const aim=captureAim?.()??anchor;
        const tip=lashTip(hand,aim,clip.reach);
        const contact=resolveStrike?resolveStrike('lash',aim):null;
        const hit=resolveStrike?Boolean(contact):victim&&Math.hypot(tip.x-target.x,tip.y-target.y)<=radius;
        impact={...tip,hit,contact:contact??target};
        if(hit&&!resolveStrike)scene.previewHit?.(victim,target);
      }
      if(impact&&ms<LASH.crackMs+320){
        const fade=1-(ms-LASH.crackMs)/320;
        g.lineStyle(2,impact.hit?0x90ffbf:0xd2b69c,fade).strokeCircle(impact.x,impact.y,radius);
        if(impact.hit)g.fillStyle(0xfff1b4,fade).fillCircle(impact.contact.x,impact.contact.y,4);
      }
    }else{
      if(ms<160)g.lineStyle(1,drained?0xf68b98:0x957577,1-ms/160)
        .lineBetween(hand.x,hand.y,drained?target.x:anchor.x,drained?target.y:anchor.y);
      if(drained)for(let i=0;i<DRAIN_ORBS;i++){
        const p=orbPosition(i,t,target,hand);
        if(p.done)continue;
        const tail=orbPosition(i,Math.max(0,t-0.035),target,hand);
        g.lineStyle(1,0xbf364d,0.85).lineBetween(tail.x,tail.y,p.x,p.y);
        g.fillStyle(0xd73750).fillCircle(p.x,p.y,2).fillStyle(0xffc8bc).fillRect(p.x,p.y-1,1,1);
      }
    }
  },object:g};
}
